// augur.js — daily-run module (2026-12-25, Friday VCV Library): Augur, a chord loop that sometimes changes its mind.
// Inspired by Amalgamated Harmonics' Bombe (VCV Library; "a semi-random shift-register chord generator and looper",
// itself after Tom Whitwell's Turing Machine, with its one control split into probability and dissonance).
// Augur is an original design on the same idea:
//   - A loop of 2-16 chords plays one chord every 1, 2 or 4 bars (or on ADV).
//   - Lock: each time a slot comes round, it keeps its chord with this probability; otherwise a new chord is drawn for it
//     (CHANGE fires). Fully right the loop is frozen; fully left it never repeats.
//   - Colour: how far the drawn chords stray. Low gives plain triads of the key; then sevenths, sus and add9; then chords
//     borrowed from the parallel key (bVI, bVII, iv) and secondary dominants; at the top half-diminished, diminished and
//     augmented chords and chromatic mediants. It never draws a bare cluster.
//   - Four voices, voice-led from chord to chord like Dial. Harmony LEAD writes the rack's harmony whenever the chord's
//     root is in the key and no AI song is running, so the parts that follow the song follow Augur.
// No audio, events only.
'use strict';
const Augur = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const NAMES = DSP.NOTE_NAMES;
  // chord qualities as semitones above the root (four notes each)
  const Q = { '': [0, 4, 7, 12], m: [0, 3, 7, 12], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '7': [0, 4, 7, 10], sus2: [0, 2, 7, 12], sus4: [0, 5, 7, 12],
    add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9], aug: [0, 4, 8, 12], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9] };
  const DEG_W = [3, 1.2, 0.8, 2.4, 2.4, 2, 0.5]; // I ii iii IV V vi vii, how often each degree is drawn
  const wpick = arr => { let s = 0; for (const [, w] of arr) s += w; let r = Math.random() * s; for (const [v, w] of arr) { r -= w; if (r <= 0) return v; } return arr[arr.length - 1][0]; };

  function AugurMod(id) {
    const m = new M(id, { name: 'Augur', sub: 'chord loop that changes its mind', width: 420, stripe: '#b9a2e0', family: 'seq' });
    m.loop = []; m.cur = -1; m.prev = null; m.pos = -1; m.fresh = new Set(); m.changes = 0;
    const semi = d => DSP.degreeToSemi(m.params.scale.choice, d);
    // draw one chord: {root: semitones above the key root (0-11), q: quality, deg: scale degree or null if outside the key}
    m.draw = function (colour = this.v('colour')) {
      const c = colour, r = Math.random();
      const diatonic = () => {
        const d = wpick(DEG_W.map((w, i) => [i, w])), third = semi(d + 2) - semi(d), fifth = semi(d + 4) - semi(d), sev = semi(d + 6) - semi(d);
        const minor = third === 3, dim = fifth === 6;
        let q = dim ? 'm7b5' : minor ? 'm' : '';
        if (c > 0.2 && Math.random() < c * 1.2) q = dim ? 'm7b5' : wpick([[minor ? (sev === 10 ? 'm7' : 'm') : (sev === 11 ? 'maj7' : '7'), 2], [minor ? 'madd9' : 'add9', 1.2], [minor ? 'm' : 'sus2', 0.8], [minor ? 'm6' : 'sus4', 0.7], [minor ? 'm7' : '6', 0.5]]);
        return { root: ((semi(d) % 12) + 12) % 12, q, deg: d };
      };
      if (c < 0.45 || r > (c - 0.35) * 1.2) return diatonic();
      // borrowed from the parallel key, or a secondary dominant
      if (c < 0.8 || Math.random() < 0.6) {
        const k = wpick([['bVI', 1], ['bVII', 1.2], ['iv', 1], ['bIII', 0.6], ['V/V', 0.8], ['V/vi', 0.7], ['V/IV', 0.6]]);
        const ch = { bVI: [8, 'maj7'], bVII: [10, ''], iv: [5, 'm'], bIII: [3, 'maj7'], 'V/V': [2, '7'], 'V/vi': [4, '7'], 'V/IV': [0, '7'] }[k];
        return { root: ch[0], q: ch[1], deg: null, tag: k };
      }
      // the far end: half-diminished, diminished, augmented, chromatic mediants
      const k = wpick([['m7b5', 1], ['dim7', 0.8], ['aug', 0.6], ['med', 1.2]]);
      if (k === 'med') return { root: Math.random() < 0.5 ? 4 : 8, q: Math.random() < 0.5 ? '' : 'm', deg: null, tag: 'mediant' };
      return { root: Math.floor(Math.random() * 12), q: k, deg: null };
    };
    const inKey = ch => { for (let d = 0; d < 7; d++) if (((semi(d) % 12) + 12) % 12 === ch.root) return d; return null; };
    m.fill = function (n) { while (this.loop.length < 16) this.loop.push(this.draw(Math.min(this.v('colour'), 0.3))); if (this.loop.length && !this.loop.some(Boolean)) this.loop[0] = { root: 0, q: '', deg: 0 }; };
    m.voice = function (ch) {
      const base = 12 * (this.params.oct.choice + 1) + this.v('root'), raw = Q[ch.q].map(k => base + ch.root + k - (ch.root > 6 ? 12 : 0));
      if (!this.prev) return raw;
      let best = raw, bd = 1e9;
      for (let inv = 0; inv < 4; inv++) for (const o of [-12, 0, 12]) {
        const v = raw.map((n, k) => n + (k < inv ? 12 : 0) + o).sort((a, b) => a - b);
        if (v[0] < base - 7 || v[3] > base + 26) continue;
        const d = v.reduce((s, n, k) => s + Math.abs(n - this.prev[k]), 0); if (d < bd) { bd = d; best = v; }
      }
      return best;
    };
    const this_root = () => m.v('root');
    m.label = i => { const ch = m.loop[i]; return ch ? NAMES[(this_root() + ch.root) % 12] + ch.q : ''; };
    const lead = () => m.params.mode.choice === 'LEAD' && !(typeof Song !== 'undefined' && Song.on);
    m.step = function (t, step) {
      const n = this.params.len.choice; this.fill(); this.cur = (this.cur + 1) % n;
      // the oracle speaks: keep this slot's chord, or draw a new one
      if (Math.random() > this.v('lock')) { this.loop[this.cur] = this.draw(); this.fresh.add(this.cur); this.changes++; this.emit('CHANGE', { kind: 'trig', time: t, vel: 0.9 }); }
      else this.fresh.delete(this.cur);
      const ch = this.loop[this.cur], notes = this.voice(ch); this.prev = notes.slice().sort((a, b) => a - b);
      const bars = { '1 BAR': 1, '2 BARS': 2, '4 BARS': 4, ADV: 2 }[this.params.every.choice] || 1, dur = E.sixteenth() * 16 * bars * this.v('gate');
      this.prev.forEach((nn, k) => { this.emit('NOTE', { kind: 'note', time: t + k * 0.004, midi: nn, dur, vel: 0.68 - k * 0.03 }); this.emit('N' + (k + 1), { kind: 'note', time: t, midi: nn, dur, vel: 0.7 }); });
      this.emit('ROOT', { kind: 'note', time: t, midi: 12 * this.params.oct.choice + this.v('root') + ch.root - (ch.root > 6 ? 12 : 0), dur, vel: 0.75 });
      this.emit('STEP', { kind: 'trig', time: t, vel: 1 });
      const d = ch.deg ?? inKey(ch); if (lead() && d != null) E.setHarmony(step ?? E.step, [d], 999);
      E.at(t, () => this.ui?.flash?.());
    };
    m.setLoop = function (arr) { (arr || []).slice(0, 16).forEach((c, i) => { if (c && Q[c.q] !== undefined) this.loop[i] = { root: ((Math.round(c.root) % 12) + 12) % 12, q: c.q, deg: null }; }); this.loop.forEach(c => { if (c) c.deg = inKey(c); }); };
    m.getData = () => ({ loop: m.loop.map(c => ({ ...c })), cur: m.cur });
    m.setData = d => { if (d?.loop) m.setLoop(d.loop); if (d?.cur != null) m.cur = d.cur; };
    m.p('len', { label: 'Length', steps: [2, 3, 4, 5, 6, 7, 8, 12, 16], def: 2 / 8 });
    m.p('every', { label: 'Every', steps: ['1 BAR', '2 BARS', '4 BARS', 'ADV'], def: 1 / 3 });
    m.p('lock', { label: 'Lock', def: 0.8, fmt: v => v > 0.995 ? 'FROZEN' : Math.round(v * 100) + '%' });
    m.p('colour', { label: 'Colour', def: 0.25, fmt: v => v < 0.2 ? 'PLAIN' : v < 0.45 ? 'RICH' : v < 0.8 ? 'BORROWED' : 'STRANGE' });
    m.p('root', { label: 'Root', steps: NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4, 5], def: 1 / 3, small: true });
    m.p('mode', { label: 'Harmony', steps: ['LEAD', 'OWN'], def: 0, small: true });
    m.p('gate', { label: 'Gate', min: 0.2, max: 1, def: 0.95, fmt: v => Math.round(v * 100) + '%', small: true });
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const ev = this.params.every.choice; if (ev === 'ADV') return;
      const per = 16 * { '1 BAR': 1, '2 BARS': 2, '4 BARS': 4 }[ev]; if (((this.pos % per) + per) % per !== 0) return;
      this.step(e.time, e.step);
    }, 'clock in (16ths): the next chord every 1, 2 or 4 bars');
    m.inEvent('ADV', function (e) { this.step(e.time ?? E.ctx.currentTime, E.step); }, 'trigger: the next chord now');
    m.inEvent('RST', function () { this.cur = -1; }, 'back to the first chord of the loop');
    m.outEvent('NOTE', 'all four notes of each chord (for a chord instrument)');
    for (let i = 1; i <= 4; i++) m.outEvent('N' + i, 'voice ' + i + ' (low to high), one note per chord');
    m.outEvent('ROOT', 'the chord\'s root an octave down (for a bass)');
    m.outEvent('STEP', 'a trigger on every chord');
    m.outEvent('CHANGE', 'a trigger when a new chord is drawn into the loop');
    m.fill();
    m.layout = [{ custom: 'augur' }, { k: ['len', 'every', 'lock', 'colour', 'root', 'scale', 'oct', 'mode', 'gate'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Augur = { label: 'Augur chord oracle', desc: 'a loop of 2-16 chords (Length) that plays one chord every 1, 2 or 4 bars (Every; ADV steps on a trigger). Lock: each time a slot comes round it keeps its chord with this chance, otherwise a new chord is drawn (CHANGE fires); fully right the loop is frozen. Colour: PLAIN triads of the key, RICH sevenths/sus/add9, BORROWED chords from the parallel key and secondary dominants, STRANGE diminished, augmented and chromatic mediants. Four voice-led voices in Root, Scale, Octave; Harmony LEAD sets the rack\'s harmony when no AI song is running. Outs NOTE, N1-N4, ROOT, STEP, CHANGE', prefix: 'augur', make: id => AugurMod(id) };

  // panel: the loop as a ring of chord names; the one playing glows, newly drawn ones are marked, the lock is a dial
  UI.customs.augur = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, glow = 0; const H = 120;
    m.ui = Object.assign(m.ui || {}, { flash: () => { glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const n = m.params.len.choice, ox = 64, oy = H / 2 + 2, R = 44;
      g.strokeStyle = '#b9a2e044'; g.lineWidth = 1; g.beginPath(); g.arc(ox, oy, R, 0, 7); g.stroke();
      g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 - Math.PI / 2, x = ox + Math.cos(a) * R, y = oy + Math.sin(a) * R, on = i === m.cur, nw = m.fresh.has(i);
        g.fillStyle = on ? `rgba(220,200,255,${0.5 + glow * 0.5})` : nw ? '#ffd27a55' : '#ffffff12'; g.beginPath(); g.arc(x, y, on ? 9 : 7, 0, 7); g.fill();
        if (n <= 8) { g.fillStyle = on ? '#1a1424' : '#efe8ff'; g.fillText(m.label(i).slice(0, 6), x, y + (on ? 0 : 0)); }
      }
      const lk = m.v('lock'); g.strokeStyle = lk > 0.995 ? '#ff7a6a' : '#b9a2e0'; g.lineWidth = 3; g.beginPath(); g.arc(ox, oy, 14, -Math.PI / 2, -Math.PI / 2 + lk * Math.PI * 2); g.stroke();
      g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = '10px "JetBrains Mono", monospace'; g.fillStyle = '#efe8ff';
      const x0 = 132, ch = m.loop[m.cur];
      g.font = '16px "JetBrains Mono", monospace'; g.fillText(m.cur >= 0 ? m.label(m.cur) : '—', x0, 30);
      g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`lock ${lk > 0.995 ? 'frozen' : Math.round(lk * 100) + '%'}`, x0, 50);
      g.fillText(`${n} chords · ${m.params.every.choice.toLowerCase()}`, x0, 66);
      g.fillText(`drawn: ${m.changes}`, x0, 82);
      if (ch?.tag) { g.fillStyle = '#ffd27a'; g.fillText(`(${ch.tag})`, x0, 98); }
      
      glow *= 0.93;
    });
  };
  return { AugurMod, Q };
})();
