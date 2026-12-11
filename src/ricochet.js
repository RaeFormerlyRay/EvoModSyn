// ricochet.js — daily-run module (2026-12-11): Ricochet, a bouncing-ball trigger generator, inspired by SpaceKidLabs
// MARBLE in the VCV Library (Dec 2026: a marble dropped on a surface fires triggers that come faster and softer).
// Drop the ball and it bounces: every hit comes sooner than the last (Bounce sets how much of the height survives) and
// a little quieter (Soften). The hits play a drum of your choice (never the cowbell), a falling or rising scale melody,
// and a CV arc of the ball's height. When does the ball drop?
//   DROP  only on the DROP input or the panel button,
//   BARS  at the end of every 1, 2, 4 or 8 bars,
//   FILLS at the end of every song section (or every Bars when no song plays): the classic roll into the next part,
//   LOOP  again the moment the ball comes to rest.
// In BARS and FILLS the bounce is fitted so the ball lands exactly on the next downbeat, and Grid can snap the hits to
// 32nds or 16ths so a bounce becomes a tight drum roll. RISE plays the bounce backwards: hits that spread out.
// Nothing runs between drops, so it costs nothing at rest.
'use strict';
const Ricochet = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const DRUMS = ['SD', 'LT', 'HT', 'CP', 'RS', 'BD', 'OH']; // no cowbell, no cymbal
  const MODES = ['DROP', 'BARS', 'FILLS', 'LOOP'], EVERY = ['1', '2', '4', '8'], GRID = ['FREE', '1/32', '1/16'], STEP = ['-2', '-1', '0', '+1', '+2'];

  // the hit times (seconds from the drop) of one bounce: first gap T, each next gap times r, until n hits or gaps under 12 ms
  function plan(T, r, n, rise) {
    const gaps = []; let g = T;
    for (let i = 0; i < n && g > 0.012; i++) { gaps.push(g); g *= r; }
    if (rise) gaps.reverse();
    const ts = [0]; gaps.forEach(x => ts.push(ts[ts.length - 1] + x));
    return { ts, gaps, len: ts[ts.length - 1] };
  }

  function RicochetMod(id) {
    const m = new M(id, { name: 'Ricochet', sub: 'bouncing-ball fills', width: 360, stripe: '#e0a85a', family: 'seq' });
    const cv = ctx.createConstantSource(); cv.offset.value = 0; cv.start();
    m.q = []; m.ball = null; m.n = 0; m.pos = -1;
    m.p('mode', { label: 'Drop on', steps: MODES, def: 2 / 3 });
    m.p('every', { label: 'Bars', steps: EVERY, def: 2 / 3, fmt: v => EVERY[v] + ' bar' });
    m.p('height', { label: 'Height', min: 0.06, max: 0.9, curve: 'exp', def: 0.5, fmt: v => Math.round(v * 1000) + 'ms' });
    m.p('bounce', { label: 'Bounce', min: 0.45, max: 0.92, def: 0.55, fmt: pct });
    m.p('count', { label: 'Hits', steps: [3, 4, 6, 8, 12, 16, 24], def: 0.5 });
    m.p('soften', { label: 'Soften', def: 0.5, fmt: pct });
    m.p('grid', { label: 'Grid', steps: GRID, def: 0 });
    m.p('dir', { label: 'Direction', steps: ['FALL', 'RISE'], def: 0 });
    m.p('drum', { label: 'Drum', steps: DRUMS, def: 0 });
    m.p('step', { label: 'Note step', steps: STEP, def: 0.25, small: true, fmt: v => STEP[v] + ' deg' });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('chance', { label: 'Chance', def: 1, fmt: pct, small: true });
    const sh = () => plan(m.v('height'), m.v('bounce'), m.params.count.choice, m.params.dir.choice === 'RISE');
    m.shape = sh;
    m.fire = t => m.drop(t, 0, true); // lets the AI drop the ball as a gesture
    // drop the ball at time t; fit = seconds the whole bounce must last (lands on a downbeat), or 0 for natural timing
    m.drop = function (t, fit = 0, force = false) {
      if (!force && Math.random() > this.v('chance')) return false;
      const p = sh(), k = fit > 0 && p.len > 0 ? fit / p.len : 1, grid = this.params.grid.choice, sd = E.sixteenth();
      const g = grid === '1/32' ? sd / 2 : grid === '1/16' ? sd : 0, soft = this.v('soften'), rise = this.params.dir.choice === 'RISE';
      let ts = p.ts.map(x => x * k); if (g) { ts = ts.map(x => Math.round(x / g) * g); ts = ts.filter((x, i) => i === 0 || x > ts[i - 1] + 1e-4); }
      const st = +this.params.step.choice, base = 60 + this.v('root'), sc = this.params.scale.choice;
      const chord = E.harmony.length ? E.chordAt(Math.max(0, this.pos)) : 0, nH = ts.length - 1;
      this.q = this.q.filter(h => h.t < t); // a new drop replaces the rest of the old bounce
      ts.forEach((x, i) => {
        const j = rise ? nH - i : i, vel = clamp(0.95 * Math.pow(p.gaps.length ? Math.pow(this.v('bounce'), j) : 1, soft * 1.2), 0.12, 1);
        const gap = i < nH ? ts[i + 1] - x : 0;
        this.q.push({ t: t + x, vel, gap, last: i === nH, midi: base + DSP.degreeToSemi(sc, clamp(chord + st * i, -10, 14)) });
      });
      this.ball = { t0: t, ts: ts.map(x => t + x) };
      this.n++; return true;
    };
    // the queue is emitted a little ahead of time, at control rate; an empty queue costs nothing
    m.tick = function (t0, horizon) {
      while (this.q.length && this.q[0].t < horizon) {
        const h = this.q.shift(), t = Math.max(h.t, now() + 0.002);
        this.emit('TRIG', { kind: 'trig', time: t, vel: h.vel });
        this.emit('HIT', { kind: 'trig', time: t, vel: h.vel, inst: this.params.drum.choice });
        this.emit('NOTE', { kind: 'note', time: t, midi: h.midi, dur: Math.max(0.04, Math.min(0.3, h.gap * 0.8 || 0.2)), vel: 0.5 + h.vel * 0.4 });
        // CV: the ball's height, an arc between this hit and the next
        cv.offset.cancelScheduledValues(t); cv.offset.setValueAtTime(0, t);
        if (h.gap > 0) { const pk = clamp(h.gap / Math.max(0.05, this.v('height')), 0, 1); cv.offset.linearRampToValueAtTime(pk, t + h.gap * 0.5); cv.offset.linearRampToValueAtTime(0, t + h.gap); }
        E.at(t, () => this.ui?.hit?.());
        if (h.last) { this.emit('END', { kind: 'trig', time: t, vel: 0.8 }); if (this.params.mode.choice === 'LOOP') this.drop(t + 0.05); }
      }
    };
    // BARS and FILLS: count the clock; when the bounce still fits before the next downbeat, drop it so it lands there
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      const mode = this.params.mode.choice; if (mode !== 'BARS' && mode !== 'FILLS') return;
      const sd = e.dur || E.sixteenth(), bar = Math.floor(step / 16), inBar = step % 16;
      let end = false;
      if (mode === 'FILLS' && typeof Song !== 'undefined' && Song.on && Song.sections?.length) { const sb = bar - (Song.startBar ?? 0); end = Song.sections.some(s => sb === s.start + s.bars - 1); } // song bars count from the song's start
      else end = (bar + 1) % +this.params.every.choice === 0;
      if (!end) return;
      const p = sh(), need = clamp(Math.ceil(p.len / sd), 1, 15); // whole 16ths the bounce needs, at most one bar
      if (16 - inBar === need) this.drop(e.time, need * sd);
    }, 'clock in (16ths): times the drops in BARS and FILLS');
    m.inEvent('DROP', function (e) { this.drop(Math.max(e.time ?? now(), now() + 0.01), 0, true); }, 'trigger: drop the ball now');
    m.inEvent('RST', function () { this.q = []; this.ball = null; }, 'catch the ball (stop the bounce)');
    m.outEvent('TRIG', 'a trigger on every bounce (velocity falls)');
    m.outEvent('HIT', 'every bounce on the chosen drum');
    m.outEvent('NOTE', 'a scale note per bounce, stepping by Note step');
    m.outEvent('END', 'a trigger when the ball comes to rest');
    m.outAudio('CV', cv, "the ball's height as CV (0..1)", true);
    m.layout = [{ custom: 'ricochet' }, { k: ['mode', 'every', 'height', 'bounce', 'count', 'soften', 'grid', 'dir', 'drum', 'step', 'root', 'scale', 'chance'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Ricochet = { label: 'Ricochet bouncing ball', desc: 'a bouncing-ball trigger generator: each drop fires Hits that come faster (Bounce keeps that much of each gap, from Height) and softer (Soften). Drop on DROP (input or button), BARS (end of every 1-8 bars), FILLS (end of every song section: a roll into the next part) or LOOP; in BARS and FILLS the bounce is fitted to land on the downbeat. Grid snaps hits to 1/32 or 1/16 (a drum roll); Direction RISE spreads them out instead. Outs: TRIG, HIT (the chosen Drum, never cowbell), NOTE (a scale melody stepping by Note step), END, CV (ball height). Chance skips some drops', prefix: 'rico', make: id => RicochetMod(id) };

  // panel: the bounce as arcs (height falling), the hits as ticks, a live ball during a drop, and a DROP button
  UI.customs.ricochet = (m, el) => {
    const c = UI.h('canvas', 'scr'), row = UI.h('div', 'row'), b = UI.h('button', 'pb', '● DROP'); b.title = 'drop the ball now';
    b.onclick = () => m.drop(now() + 0.02, 0, true); row.append(b); el.append(c, row);
    let cx = null, glow = 0;
    m.ui = Object.assign(m.ui || {}, { hit: () => { glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 70);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const p = m.shape(), L = Math.max(p.len, 0.05), x = s => 6 + s / L * (w - 12), floor = H - 8, T0 = Math.max(...p.gaps, 0.01);
      g.strokeStyle = '#e0a85a88'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i < p.gaps.length; i++) { const a = p.ts[i], d = p.gaps[i], hh = (d / T0) ** 2 * (H - 22); g.moveTo(x(a), floor); g.quadraticCurveTo(x(a + d / 2), floor - hh * 2, x(a + d), floor); }
      g.stroke(); g.fillStyle = '#e0a85a'; p.ts.forEach(t => g.fillRect(x(t) - 1, floor, 2, 5));
      const bl = m.ball, tn = now();
      if (bl && tn >= bl.t0 && tn <= bl.ts[bl.ts.length - 1] + 0.05) {
        const i = Math.max(0, bl.ts.findIndex((t, k) => tn < (bl.ts[k + 1] ?? Infinity))), a = bl.ts[i], d = (bl.ts[i + 1] ?? a) - a;
        const f = d > 0 ? (tn - a) / d : 0, hh = d > 0 ? (d / Math.max(...bl.ts.slice(1).map((t, k) => t - bl.ts[k]), 0.01)) ** 2 * (H - 22) * 4 * f * (1 - f) : 0;
        const xx = 6 + (tn - bl.t0) / Math.max(0.05, bl.ts[bl.ts.length - 1] - bl.t0) * (w - 12);
        g.fillStyle = `rgba(255,230,180,${0.7 + glow * 0.3})`; g.beginPath(); g.arc(xx, floor - 4 - hh, 4 + glow * 2, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#f6e2c0'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.mode.choice} · ${p.ts.length} hits · ${Math.round(p.len * 1000)}ms · ${m.params.grid.choice} · ${m.params.drum.choice}`, 4, 10);
      glow *= 0.85;
    });
  };
  return { RicochetMod, plan, DRUMS };
})();
