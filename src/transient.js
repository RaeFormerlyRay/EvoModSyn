// transient.js: Transient, for the shape of a sound rather than its tone. It always has the two knobs that made the
// differential envelope famous (more or less attack, more or less sustain, whatever the level), and in front of them one of
// six machines that open and close on the sound: gates, an expander, a de-esser, a breather and a rhythm keyed from outside.
'use strict';
const Transient = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Transient designer', plate: 'tra-design', title: 'Transient', sub: 'attack and sustain, at any level', labels: { thr: 'Ignore below', range: 'Depth', hold: 'Attack length' } },
    { name: 'Noise gate 201', plate: 'tra-gate', title: 'Gate 201', sub: 'listens through two filters', labels: { range: 'Floor' } },
    { name: 'Keyed expander', plate: 'tra-kepex', title: 'Keyed Expander', sub: 'pushes quiet things further down', labels: { range: 'Ratio' } },
    { name: 'De-esser 902', plate: 'tra-ess', title: 'De-Esser', sub: 'only the sharp part ducks', labels: { range: 'Amount', lo: 'Sharp from', hi: 'Sharp to' } },
    { name: 'Breather', plate: 'tra-breath', title: 'Breather', sub: 'lifts what hides in the tail', labels: { range: 'Lift', thr: 'Below' } },
    { name: 'Side-chain trance gate', plate: 'tra-key', title: 'Key Gate', sub: 'chopped by another sound', labels: { range: 'Floor' } }
  ];
  function core(sr, L) {
    const S = { type: 0, pa: 0.3, ps: 0, thr: -30, range: 0.8, hold: 0.05, rel: 0.15, lo: 60, hi: 9000, speed: 0.5, out: 0, mix: 1, keyed: 0, listen: 0 }, P = L.glide(S, ['type', 'keyed', 'listen']), aw = new L.Awake(0.6), hp = new L.Biquad(), lp = new L.Biquad(), eh = L.pair(), el = L.pair();
    let n = 0, fa = 0, sa = 0, fs = 0, ss = 0, g = 0, h = 0, open = 0, ga = 0.1, gr = 0.001, floor = 0, out = 1, env = 0, hist = 0, hc = 0, hg = 0, pkI = 0, pkG = 0, ta = 0.0004, ev = 0;
    const tick = () => { P.step(); hp.set('hp', P.lo, 0.7); lp.set('lp', P.hi, 0.7); for (let c = 0; c < 2; c++) eh[c].set('bp', Math.sqrt(P.lo * P.hi), Math.max(0.3, Math.sqrt(P.lo * P.hi) / Math.max(200, P.hi - P.lo))); ga = L.co(0.0002 + 0.02 * P.speed * P.speed); gr = L.co(P.rel / 3); floor = L.amp(-80 * P.range); out = L.amp(P.out); ta = L.co(P.type ? 0.012 + P.speed * 0.06 : 0.006 + P.hold * 0.9); };
    return {
      set(o) { Object.assign(S, o); }, on(e) { if (e.hit) { h = P.hold * sr; ev = 1; } }, msg: () => { const o = { p: pkI, g: pkG, open }; pkI = 0; return o; },
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR)) { oL.fill(0, from, to); oR.fill(0, from, to); cv[0].fill(0, from, to); cv[1].fill(0, from, to); g = 0; open = 0; return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); let l = iL[i], r = iR[i]; const x0 = l, y0 = r, mono = (l + r) * 0.5, a = Math.max(Math.abs(l), Math.abs(r)), t = P.type, det = Math.abs(lp.run(hp.run(P.keyed ? kL[i] : mono))); env += (det - env) * (det > env ? 0.02 : 0.0006); const d = 20 * Math.log10(env + 1e-6); let G = 1;
          if (t === 1 || t === 5) { if (d > P.thr || (open && d > P.thr - 5)) { if (d > P.thr) h = P.hold * sr; open = 1; } else if (--h <= 0) open = 0; if (h > 0) open = 1; g += ((open ? 1 : 0) - g) * (open ? ga : gr); G = floor + (1 - floor) * g; }
          else if (t === 2) { const o = d - P.thr, k = o < 0 ? Math.max(-60, o * P.range * 3) : 0; g += (k - g) * (k > g ? ga : gr); G = Math.exp(g * 0.115129); open = o > 0 ? 1 : 0; }
          else if (t === 4) { const o = P.thr + 8 - d, k = o > 0 && d > -72 ? Math.min(24, o * 0.7) * P.range : 0; g += (k - g) * (k < g ? ga : gr * 0.6); G = Math.exp(g * 0.115129); open = k > 0 ? 1 : 0; }
          if (t === 3) { const o = d - P.thr, k = o > 0 ? Math.min(24, o * 0.85) * P.range : 0; g += (k - g) * (k > g ? 0.01 : gr); G = Math.exp(-g * 0.115129); l += eh[0].run(l) * (G - 1); r += eh[1].run(r) * (G - 1); open = k > 0 ? 1 : 0; pkG = G; G = 1; }
          // two followers that agree about the decay but not about the attack, and two that agree about the attack but not the decay
          fa += (a - fa) * (a > fa ? 0.02 : 0.0007); sa += (a - sa) * (a > sa ? ta : 0.0007); fs += (a - fs) * (a > fs ? 0.01 : 0.0006); ss += (a - ss) * (a > ss ? 0.01 : 0.00006);
          const at = fa > 1e-5 ? Math.min(1, Math.max(0, (fa - sa) / fa)) : 0, su = ss > 1e-5 ? Math.min(1, Math.max(0, (ss - fs) / ss)) : 0; let k = G * Math.exp((P.pa * at * 20 + P.ps * su * 22) * 0.115129 * (t ? 1 : P.range * 1.25 * Math.min(1, Math.max(0, (d - P.thr + 30) / 12)))); if (t !== 3) pkG = k; hg += (k - hg) * 0.04;
          if (P.listen) { l = r = lp.run(0) * 0 + (P.keyed ? kL[i] : mono); } else { l *= hg; r *= hg; } if (a > pkI) pkI = a; l = l * out * P.mix + x0 * (1 - P.mix); r = r * out * P.mix + y0 * (1 - P.mix); if (l > 0.95 || l < -0.95) l = L.tanh(l); if (r > 0.95 || r < -0.95) r = L.tanh(r); oL[i] = l; oR[i] = r; cv[0][i] = t ? open : at > 0.3 ? 1 : 0; cv[1][i] = Math.min(1, fa * 1.5);
        }
      }
    };
  }
  const COL = ['#8fd0ff', '#ffb04a', '#ff6a5a', '#ff9ad0', '#9be8b0', '#c9a6ff'];
  function art(m, el) {
    const N = 150, I = new Float32Array(N), O = new Float32Array(N), Q = new Uint8Array(N); let k = 0;
    HW.screen(m, el, 104, (g, w, H) => {
      const s = m.seen, t = m.v('type'), c = COL[t], mid = H / 2 + 2, sc = H * 0.46; I[k % N] = s.p || 0; O[k % N] = (s.p || 0) * Math.min(4, s.g ?? 1); Q[k % N] = s.open ? 1 : 0; k++; S.panel(g, w, H, '#0f1114', '#060708');
      const X = i => i / (N - 1) * (w - 44), at = (A, i) => Math.min(1.1, Math.pow(A[(k + i) % N], 0.7)); const shape = (A, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < N; i++) g.lineTo(X(i), mid - at(A, i) * sc); for (let i = N - 1; i >= 0; i--) g.lineTo(X(i), mid + at(A, i) * sc); g.fill(); };
      shape(I, '#ffffff2c'); g.globalCompositeOperation = 'lighter'; shape(O, c + 'a0'); g.globalCompositeOperation = 'source-over'; for (let i = 0; i < N; i++) if (Q[(k + i) % N]) { g.fillStyle = c; g.fillRect(X(i), H - 4, w / N + 0.6, 3); }
      if (t) { const y = Math.pow(Math.pow(10, m.v('thr') / 20), 0.7) * sc; g.strokeStyle = '#ffffff80'; g.setLineDash([4, 3]); g.lineWidth = 1; for (const q of [mid - y, mid + y]) { g.beginPath(); g.moveTo(0, q); g.lineTo(w - 44, q); g.stroke(); } g.setLineDash([]); }
      const d = 20 * Math.log10(Math.max(0.01, s.g ?? 1)), bx = w - 32; g.fillStyle = '#ffffff10'; g.fillRect(bx, 14, 12, H - 28); g.fillStyle = d >= 0 ? c : '#ff5a3c'; const bh = Math.min(1, Math.abs(d) / 20) * (H - 28) / 2; g.fillRect(bx, mid - 2 - (d > 0 ? bh : 0), 12, bh); S.mono(g, (d > 0 ? '+' : '') + d.toFixed(0), bx + 6, 10, '#fff', 8.5, 'center'); S.text(g, 'BEFORE', 6, 12, '#ffffff80', 9); S.text(g, 'AFTER', 44, 12, c, 9);
    }, 30).title = 'The sound before (grey) and after (coloured), scrolling by. The strip at the bottom shows when the gate is open';
  }
  S.define({
    kind: 'Transient', name: 'Transient', label: 'Transient shaper and gate', prefix: 'tra', sub: 'attack, sustain and gates', width: 420, stripe: '#8fd0ff', types: TYPES, core, art,
    key: 'side-chain: the gates listen to this instead (drums that chop a pad)', cvs: [['GATE', 'high while the gate is open, or on every attack in the transient designer. It can flip any switch in the rack'], ['ENV', 'the level of the sound, as a voltage']],
    knobs: [['pa', 'Attack', { min: -1, max: 1, def: 0.65, fmt: F.bip }], ['ps', 'Sustain', { min: -1, max: 1, def: 0.5, fmt: F.bip }], ['speed', 'Reaction', { def: 0.4, fmt: F.pct }], ['thr', 'Threshold', { min: -60, max: 0, def: 0.5, fmt: v => Math.round(v) + 'dB' }], ['range', 'Range', { def: 0.8, fmt: F.pct }], ['hold', 'Hold', { min: 0.002, max: 1, curve: 'exp', def: 0.5, fmt: F.secs }],
      ['rel', 'Release', { min: 0.01, max: 2, curve: 'exp', def: 0.5, fmt: F.secs }], ['lo', 'Listen from', { min: 20, max: 8000, curve: 'exp', def: 0.18, fmt: F.hz }], ['hi', 'Listen to', { min: 200, max: 16000, curve: 'exp', def: 0.85, fmt: F.hz }], ['listen', 'Solo key', { steps: ['OFF', 'ON'], small: true }], ['out', 'Output', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]],
    setup: (m, h) => { m.inEvent('OPEN', e => h.ev({ t: e.time, hit: 1 }), 'a trigger or note opens the gate for the Hold time'); },
    desc: 'transient shaper with gates (Type): Transient designer, Noise gate 201, Keyed expander, De-esser 902, Breather (upward compression that lifts tails), Side-chain trance gate. Attack and Sustain (+/-) always work, whatever the level (in the designer Range is their depth and Hold the length of an attack); Reaction, Threshold, Range, Hold, Release, Listen from and Listen to filter what the gate hears. KEY is a side-chain, OPEN a trigger that opens the gate. Outs OUT, GATE (CV high while open: flips switches), ENV'
  });
  return { core, TYPES };
})();
