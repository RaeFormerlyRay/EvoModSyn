// flourish.js — daily-run module (2026-12-12): Flourish, a drummer that plays fills and variations on the drum
// machine, inspired by Timo Rozendal's Filler (Dec 2026: a module that learns incoming drum triggers and adds synced
// fills, variation mutes and an always-on "drummer" layer of ghost notes).
// Patch HITS into the drum machine's TRIG2 and the clock into CLK. Flourish reads the machine's own pattern and:
//   FILLS: at the end of every 4, 8 or 16 bars, or of every song section, or when FILL is triggered, it holds the
//          pattern back for the last beat, half bar or bar and plays a fill from its bank instead (ROLL, TOMS, FLAM,
//          STUTTER, TRIPLET, DROPOUT, GHOSTS, BUILD), then lands an accent on the downbeat (kick or open hat, never a
//          cymbal or cowbell). CV rises through the fill and falls on the downbeat, for a filter that opens into the drop.
//   GHOSTS: soft snare notes in the gaps next to the backbeat.
//   VARY: now and then one part (never the kick) sits out for a bar, so the loop breathes.
// It only schedules hits, so it costs almost nothing.
'use strict';
const Flourish = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const STYLES = ['ROLL', 'TOMS', 'FLAM', 'STUTTER', 'TRIPLET', 'DROPOUT', 'GHOSTS', 'BUILD', 'MIX', 'SECTION'];
  // SECTION: the fill suits the part it leads into (into a chorus: a roll or build; into a verse: flams or ghosts; into a break: toms or a dropout)
  const forRole = role => { const r = Math.random(), pk = a => a[Math.floor(r * a.length)]; return /chorus|drop|peak|final/.test(role) ? pk(['ROLL', 'BUILD']) : /verse|intro/.test(role) ? pk(['FLAM', 'GHOSTS', 'TRIPLET']) : /break|bridge/.test(role) ? pk(['TOMS', 'DROPOUT']) : /outro/.test(role) ? 'DROPOUT' : pk(['ROLL', 'TOMS', 'STUTTER']); };
  const LENS = ['1 BEAT', '2 BEATS', '1 BAR'], L16 = [4, 8, 16], WHEN = ['FILL IN', 'BARS', 'SONG'], EVERY = ['4', '8', '16'], ACC = ['OFF', 'BD', 'OH', 'BD+OH'];
  const ALL = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS'];
  // a fill over L sixteenths: hits as [position in 16ths (fractions allowed), drum, velocity]; keep = parts that play on
  function fill(style, L, rnd = Math.random) {
    const h = [], ramp = i => 0.45 + 0.5 * i / Math.max(1, L - 1);
    switch (style) {
      case 'ROLL': for (let i = 0; i < L; i++) { h.push([i, 'SD', ramp(i)]); if (L >= 8 && i >= L - 4) h.push([i + 0.5, 'SD', ramp(i) * 0.8]); } return { h, keep: ['BD'] };
      case 'TOMS': { const seq = ['HT', 'HT', 'LT', 'LT']; for (let i = 0; i < L; i++) h.push([i, i % 4 === 0 && i ? 'SD' : seq[Math.floor(i / Math.max(1, L / 4)) % 4], ramp(i)]); h.push([0, 'BD', 0.8]); return { h, keep: [] }; }
      case 'FLAM': for (let i = 0; i < L; i += 2) { h.push([i, i % 4 ? 'SD' : 'BD', ramp(i)]); if (i % 4) h.push([i - 0.12, 'SD', 0.3]); } return { h, keep: [] };
      case 'STUTTER': { const n = Math.max(2, L / 4); for (let r = 0; r < 4; r++) for (let i = 0; i < n; i += n / 2) h.push([r * n + i, i ? 'SD' : 'BD', 0.55 + r * 0.12]); return { h, keep: [] }; }
      case 'TRIPLET': { const n = Math.round(L * 3 / 4); for (let i = 0; i < n; i++) h.push([i * 4 / 3, i % 3 ? 'SD' : 'LT', ramp(i * 4 / 3)]); return { h, keep: ['BD'] }; }
      case 'DROPOUT': h.push([L - 1, 'SD', 0.35], [L - 0.5, 'SD', 0.5]); return { h, keep: [] };
      case 'GHOSTS': for (let i = 0; i < L; i++) if (i % 4 === 2 || rnd() < 0.4) h.push([i, 'SD', i % 4 === 2 ? 0.8 : 0.25 + rnd() * 0.15]); return { h, keep: ['BD', 'CH'] };
      case 'BUILD': for (let i = 0; i < L; i++) { const d = i < L / 2 ? (i % 2 ? null : 'SD') : 'SD'; if (d) h.push([i, d, ramp(i)]); if (i % 4 === 0) h.push([i, 'BD', 0.7]); } return { h, keep: [] };
      default: return fill(STYLES[Math.floor(rnd() * (STYLES.length - 2))], L, rnd);
    }
  }

  function FlourishMod(id) {
    const m = new M(id, { name: 'Flourish', sub: 'drum fills · ghosts · variations', width: 360, stripe: '#d07a5a', family: 'seq' });
    const cv = ctx.createConstantSource(); cv.offset.value = 0; cv.start();
    m.pos = -1; m.pending = false; m.last = null; m.fills = 0; m.varied = null;
    m.p('when', { label: 'Fill on', steps: WHEN, def: 0.5 });
    m.p('every', { label: 'Every', steps: EVERY, def: 0.5 });
    m.p('style', { label: 'Style', steps: STYLES, def: 1 });
    m.p('len', { label: 'Length', steps: LENS, def: 0.5 });
    m.p('acc', { label: 'Accent', steps: ACC, def: 1 / 3 });
    m.p('ghost', { label: 'Ghosts', def: 0.25, fmt: pct });
    m.p('vary', { label: 'Vary', def: 0.2, fmt: pct });
    m.p('vel', { label: 'Fill level', def: 0.8, fmt: pct });
    // the drum machine Flourish plays: wherever HITS goes
    m.target = function () { const c = E.cablesFrom(this.id, 'HIT').find(c => E.mods[c.to.mod]); return c ? E.mods[c.to.mod] : null; };
    const send = (t, inst, vel) => { m.emit('HIT', { kind: 'trig', time: t, vel: clamp(vel, 0.05, 1), inst }); };
    m.play = function (t, sd, L) {
      let st = this.params.style.choice;
      if (st === 'SECTION') { const S = typeof Song !== 'undefined' && Song.on ? Song : null, nx = S?.sections?.find(s => s.start === (S.bar ?? -9) + 1) || S?.sections?.[S.cur + 1]; st = forRole(nx?.role || ''); }
      const f = fill(st, L), dr = this.target(), k = this.v('vel');
      if (dr?.pat) dr.duck = { from: t - 0.002, until: t + L * sd - 0.004, drop: new Set(ALL.filter(x => !f.keep.includes(x))) };
      f.h.forEach(([p, inst, v]) => send(t + Math.max(0, p) * sd, inst, v * k));
      const down = t + L * sd, ac = this.params.acc.choice;
      if (ac !== 'OFF') ac.split('+').forEach(x => send(down, x, 0.95));
      this.emit('FILL', { kind: 'trig', time: t, vel: 0.9 }); this.emit('ACC', { kind: 'trig', time: down, vel: 0.95 });
      cv.offset.cancelScheduledValues(t); cv.offset.setValueAtTime(0, t); cv.offset.linearRampToValueAtTime(1, down - 0.005); cv.offset.setValueAtTime(0, down);
      this.last = { t, down, st, hits: f.h.length }; this.fills++;
      E.at(t, () => this.ui?.fill?.(f, L));
    };
    m.fire = function () { this.pending = true; }; // the AI's "fill now"
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      const sd = e.dur || E.sixteenth(), bar = Math.floor(step / 16), inBar = step % 16, L = L16[this.params.len.value], when = this.params.when.choice, dr = this.target();
      // VARY: at the bar line, maybe one part (never the kick) sits out this bar
      if (inBar === 0) {
        this.varied = null;
        if (dr?.pat && Math.random() < this.v('vary') * 0.35) {
          const parts = ALL.filter((x, i) => x !== 'BD' && dr.pat[['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS'].indexOf(x)]?.some(v => v));
          if (parts.length > 1) { this.varied = parts[Math.floor(Math.random() * parts.length)]; dr.duck = { from: e.time - 0.002, until: e.time + 16 * sd - 0.004, drop: new Set([this.varied]) }; }
        }
      }
      // GHOSTS: soft snares in the gaps just before and after the backbeat
      if (dr?.pat && this.v('ghost') > 0 && !(this.last && e.time < this.last.down)) {
        const sdRow = dr.pat[1], near = sdRow[(inBar + 1) % 16] || sdRow[(inBar + 15) % 16];
        if (!sdRow[inBar] && near && Math.random() < this.v('ghost') * 0.6) send(e.time, 'SD', 0.16 + Math.random() * 0.12);
      }
      if (inBar !== 16 - L) return;
      let go = this.pending;
      if (when === 'BARS') go = go || (bar + 1) % +this.params.every.choice === 0;
      if (when === 'SONG') { if (typeof Song !== 'undefined' && Song.on && Song.sections?.length) { const sb = bar - (Song.startBar ?? 0); go = go || Song.sections.some(s => sb === s.start + s.bars - 1); } else go = go || (bar + 1) % +this.params.every.choice === 0; }
      if (go) { this.pending = false; this.play(e.time, sd, L); }
    }, 'clock in (16ths)');
    m.inEvent('FILL', function () { this.pending = true; }, 'trigger: play a fill at the end of this bar');
    m.outEvent('HIT', 'the fills, ghosts and accents, each naming its drum (patch to the drum machine\'s TRIG2)');
    m.outEvent('FILL', 'a trigger as each fill starts');
    m.outEvent('ACC', 'a trigger on the downbeat after each fill');
    m.outAudio('CV', cv, 'rises through each fill and drops on the downbeat (0..1)', true);
    m.layout = [{ custom: 'flourish' }, { k: ['when', 'every', 'style', 'len', 'acc', 'ghost', 'vary', 'vel'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Flourish = { label: 'Flourish drum fills', desc: 'a drummer for the drum machine: patch CLK from the clock and HIT into the drums\' TRIG2. Fill on BARS (every 4/8/16), SONG (end of each section) or FILL IN only; the FILL input asks for one at the end of the bar. For the last Length (1 BEAT, 2 BEATS, 1 BAR) it holds the pattern back and plays a Style from its bank (ROLL TOMS FLAM STUTTER TRIPLET DROPOUT GHOSTS BUILD, MIX, or SECTION: suited to the part it leads into) at Fill level, then an Accent (BD or OH, never cymbal or cowbell) on the downbeat. Ghosts adds soft snares around the backbeat; Vary lets one part (never the kick) sit out a bar. Outs: HIT, FILL, ACC, CV (rises through the fill)', prefix: 'flo', make: id => FlourishMod(id) };

  // panel: the current (or last) fill as a small drum grid, with the bar it lands on
  UI.customs.flourish = (m, el) => {
    const c = UI.h('canvas', 'scr'), row = UI.h('div', 'row'), b = UI.h('button', 'pb', '◆ FILL'); b.title = 'play a fill at the end of this bar';
    b.onclick = () => { m.pending = true; }; row.append(b); el.append(c, row);
    let cx = null, shown = null, glow = 0;
    m.ui = Object.assign(m.ui || {}, { fill: (f, L) => { shown = { f, L }; glow = 1; } });
    const ROWS = ['BD', 'SD', 'LT', 'HT', 'OH', 'CH'];
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 70);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const L = shown?.L ?? L16[m.params.len.value], f = shown?.f ?? fill(m.params.style.choice === 'MIX' ? 'ROLL' : m.params.style.choice, L, () => 0.5);
      const top = 14, rh = (H - top - 4) / ROWS.length, cw = (w - 30) / L;
      g.font = '9px "JetBrains Mono", monospace';
      ROWS.forEach((r, i) => { g.fillStyle = '#f3d6c899'; g.fillText(r, 2, top + i * rh + rh - 2); g.fillStyle = '#ffffff10'; g.fillRect(24, top + i * rh + 1, w - 28, rh - 2); });
      for (let k = 0; k <= L; k += 4) { g.fillStyle = '#ffffff22'; g.fillRect(24 + k * cw, top, 1, H - top - 4); }
      f.h.forEach(([p, inst, v]) => { const i = ROWS.indexOf(inst === 'CP' || inst === 'RS' ? 'SD' : inst); if (i < 0) return; g.fillStyle = `rgba(240,160,120,${0.35 + v * 0.6 * (0.6 + glow * 0.4)})`; g.fillRect(24 + Math.max(0, p) * cw + 1, top + i * rh + 2, Math.max(2, cw * 0.7), rh - 4); });
      g.fillStyle = '#fbe6da'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.when.choice} · ${shown ? m.last?.st : m.params.style.choice} · ${m.params.len.choice.toLowerCase()}${m.varied ? ' · ' + m.varied + ' resting' : ''}${m.pending ? ' · fill queued' : ''}`, 4, 10);
      glow *= 0.92;
    });
  };
  return { FlourishMod, fill, STYLES };
})();
