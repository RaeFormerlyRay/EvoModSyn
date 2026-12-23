// leveler.js: Leveler, seven compressors of the studio's golden age behind one set of knobs. What makes them differ is not
// the ratio on the panel but how they let go: the light cell that forgets slowly, the valve pair whose ratio grows with the
// level, the transistor that grabs in twenty millionths of a second. Each type has its own detector, timing and dirt.
'use strict';
const Leveler = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Opto cell 2A', plate: 'lev-opto', title: 'Opto 2A', sub: 'light-cell leveling amplifier', labels: { thr: 'Peak reduction', atk: 'Cell rise', rel: 'Cell memory', warm: 'Tubes' } },
    { name: 'FET limiter 76', plate: 'lev-fet', title: 'FET 76', sub: 'the fastest hands in the rack', labels: { warm: 'FET bite' } },
    { name: 'Vari-mu 670', plate: 'lev-mu', title: 'Vari-Mu 670', sub: 'twenty valves and a big transformer', labels: { atk: 'Time in', rel: 'Time constant', warm: 'Valves' }, cap: 'brightness(.92) contrast(1.05)' },
    { name: 'Diode bridge 54', plate: 'lev-diode', title: 'Diode 54', sub: 'thick, grey and gluey', labels: { warm: 'Bridge' } },
    { name: 'Glue bus G', plate: 'lev-vca', title: 'Glue Bus', sub: 'the console compressor', labels: { warm: 'Colour' } },
    { name: 'Over-easy 160', plate: 'lev-easy', title: 'Over-Easy', sub: 'true RMS, past infinity', labels: { warm: 'Edge' } },
    { name: 'All buttons in', plate: 'lev-nuke', title: 'All Buttons In', sub: 'pushed until it breathes', labels: { warm: 'Destroy' } }
  ];
  function core(sr, L) {
    //        knee  attack ms    release s     slow share, slow ×   h2    h3   slope  rms
    const T = [[14, 4, 60, 0.05, 0.4, 0.55, 14, 0.16, 0.04, 0.9, 1], [4, 0.02, 0.8, 0.05, 1.1, 0.25, 4, 0.05, 0.12, 1, 0], [18, 0.2, 12, 0.3, 5, 0.45, 5, 0.2, 0.05, 0.92, 0], [8, 2, 20, 0.05, 1.5, 0.35, 4, 0.03, 0.2, 0.85, 0], [6, 0.1, 30, 0.1, 1.2, 0.3, 6, 0.02, 0.05, 0.95, 0], [8, 1, 40, 0.04, 0.8, 0, 1, 0.01, 0.08, 1, 1], [3, 0.1, 1.2, 0.04, 0.5, 0.15, 3, 0.18, 0.35, 1.12, 0]];
    const S = { type: 0, input: 0, thr: -20, ratio: 0.55, atk: 0.4, rel: 0.4, hp: 60, make: 0, auto: 1, mix: 1, warm: 0.4, link: 0, keyed: 0 }, P = L.glide(S, ['type', 'auto', 'link', 'keyed']), sc = L.pair(), kf = new L.Biquad(), aw = new L.Awake(1), t1 = new L.Twice(), t2 = new L.Twice(), vi = new L.Vu(), vo = new L.Vu();
    const ch = [0, 1].map(() => ({ f: 0, s: 0, r: 0, g: 0, dc: 0 })); let n = 0, hit = 0, avg = 0, a = 1, rf = 1, rs = 1, slope = 0.7, K = 8, w = 0, make = 1, inp = 1, mem = 0, W = T[0], dr = 0, grMax = 0;
    const tick = () => { P.step(); W = T[P.type] || T[0]; K = W[0]; a = L.co(W[1] * Math.pow(W[2] / W[1], P.atk) / 1000); const r = W[3] * Math.pow(W[4] / W[3], P.rel); rf = L.co(r); rs = L.co(r * W[6] * (P.type === 0 ? 0.3 + mem * 1.4 : 1)); w = W[5]; slope = (P.ratio < 0.85 ? P.ratio / 0.85 : 1 + (P.ratio - 0.85) / 0.15 * 0.5) * W[9]; inp = L.amp(P.input); make = L.amp(P.make + (P.auto ? Math.min(18, avg * 0.75) : 0)); dr = P.warm; sc[0].set('hp', P.hp, 0.6); sc[1].set('hp', P.hp, 0.6); kf.set('hp', P.hp, 0.6); hit *= 1 - rf * 16 > 0 ? 1 - Math.min(0.9, rf * 16) : 0.5; };
    const shape = x => { const z = x * (1 + dr * 1.5), y = z + W[7] * dr * 1.6 * z * z - W[8] * dr * 1.6 * z * z * z; return L.tanh(y * 0.8) * 1.25 / (1 + dr * 1.2); };
    const gain = (c, lv) => {
      if (W[10]) { c.r += (lv * lv - c.r) * 0.0016; lv = Math.sqrt(c.r) * 1.35; } const o = 20 * Math.log10(lv + 1e-7) - P.thr; let g = o <= -K / 2 ? 0 : o < K / 2 ? slope * (o + K / 2) * (o + K / 2) / (2 * K) : slope * o; if (P.type === 2) g *= 0.55 + Math.min(0.6, Math.max(0, o) * 0.03); g = Math.min(40, g) + hit; // a vari-mu valve squeezes harder the louder it gets
      c.f += (g - c.f) * (g > c.f ? a : rf); c.s += (g - c.s) * (g > c.s ? a * 0.5 : rs); return c.f * (1 - w) + c.s * w;
    };
    return {
      set(o) { Object.assign(S, o); }, on(e) { if (e.hit) hit = Math.max(hit, 18 * e.hit); }, msg: () => { const o = { gr: grMax, a: vi.v, b: vo.v, p: vo.p }; grMax *= 0.4; return o; },
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR)) { for (let i = from; i < to; i++) { oL[i] = oR[i] = 0; cv[0][i] = cv[1][i] = 0; } ch[0].f = ch[0].s = ch[1].f = ch[1].s = 0; return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); let l = iL[i] * inp, r = iR[i] * inp; const x0 = l, y0 = r; if (P.link === 2) { const m = (l + r) * 0.5; r = (l - r) * 0.5; l = m; }
          let d1 = Math.abs(sc[0].run(l)), d2 = Math.abs(sc[1].run(r)), g1, g2; if (P.keyed) d1 = d2 = Math.abs(kf.run(kL[i]));
          if (P.link === 0) { g1 = g2 = gain(ch[0], d1 > d2 ? d1 : d2); } else { g1 = gain(ch[0], d1); g2 = gain(ch[1], P.link === 2 ? d2 * 1.6 : d2); }
          const G = (g1 + g2) * 0.5; avg += (G - avg) * 0.00001; mem += (Math.min(1, G / 12) - mem) * 0.000006; if (G > grMax) grMax = G;
          l *= Math.exp(-g1 * 0.115129); r *= Math.exp(-g2 * 0.115129); if (P.link === 2) { const m = l; l = m + r; r = m - r; }
          if (dr > 0.01) { l = t1.run(l, shape); r = t2.run(r, shape); ch[0].dc += (l - ch[0].dc) * 0.0006; ch[1].dc += (r - ch[1].dc) * 0.0006; l -= ch[0].dc; r -= ch[1].dc; }
          l = l * make * P.mix + x0 * (1 - P.mix); r = r * make * P.mix + y0 * (1 - P.mix); if (l > 0.95 || l < -0.95) l = L.tanh(l); if (r > 0.95 || r < -0.95) r = L.tanh(r); oL[i] = l; oR[i] = r; vi.run(x0); vo.run(l); cv[0][i] = Math.min(1.2, G / 20); cv[1][i] = Math.min(1, d1 * 1.5);
        }
      }
    };
  }
  const slope = r => r < 0.85 ? r / 0.85 : 1 + (r - 0.85) / 0.15 * 0.5, ratio = r => { const s = slope(r); return s < 0.985 ? (1 / (1 - s)).toFixed(1) + ':1' : s < 1.03 ? '∞:1' : '−' + (1 / (s - 1)).toFixed(1) + ':1'; };
  const FACE = ['cream', 'black', 'blue', 'grey', 'black', 'amber', 'cream'], INK = ['#ffcf7a', '#6fb4ff', '#7fd4ff', '#c9d3d8', '#e8ecef', '#ffb040', '#ff5a3c'];
  const MARKS = S.GR.map(([u, t]) => [u, t]);
  function art(m, el) {
    let sh = 0; const hist = new Float32Array(90); let hi = 0;
    HW.screen(m, el, 112, (g, w, H) => {
      const t = m.v('type'), s = m.seen, G = s.gr || 0, ink = INK[t]; sh += (G - sh) * (G > sh ? 0.5 : 0.25); hist[hi++ % 90] = sh; S.panel(g, w, H, '#15110e', '#070605');
      const mw = w * 0.46, x = mw + 14, gw = w - x - 8, gh = H - 30;
      if (t === 2) { for (let k = 0; k < 2; k++) S.needle(m, 'n', g, 6 + k * (mw / 2 + 1), 18, mw / 2 - 2, 70, S.gr(sh), { face: 'blue', marks: [[0, '20'], [0.36, '10'], [0.62, '5'], [1, '0']], title: 'dB' }); S.text(g, 'LEFT · MID', 10, 12, '#9fc4d8', 9); S.text(g, 'RIGHT · SIDE', mw / 2 + 11, 12, '#9fc4d8', 9); }
      else if (t === 5) { for (let k = 0; k < 16; k++) { const on = sh > k * 1.6 + 0.4; g.fillStyle = on ? (k > 9 ? '#ff4a2a' : '#ffb040') : '#2a1c0c'; if (on) { g.shadowColor = '#ff8a2a'; g.shadowBlur = 7; } g.fillRect(10 + (15 - k) * (mw - 12) / 16, 30, (mw - 12) / 16 - 2, 26); g.shadowBlur = 0; } S.text(g, 'GAIN REDUCTION', 10, 22, '#ffcf8a', 10); const o = L20(s.a) - m.v('thr'); ['BELOW', 'EASY', 'ABOVE'].forEach((q, k) => { const on = k === (o < -4 ? 0 : o < 4 ? 1 : 2); g.fillStyle = on ? ['#6fe07a', '#ffd84a', '#ff4a2a'][k] : '#2b2622'; g.beginPath(); g.arc(18 + k * 44, 74, 4.5, 0, 7); g.fill(); S.text(g, q, 26 + k * 44, 78, '#e8d8bc', 9); }); }
      else S.needle(m, 'n', g, 6, 8, mw, 84, S.gr(sh), { face: FACE[t], marks: MARKS, title: t === 6 ? 'HELP' : 'GAIN REDUCTION', lamp: 0.85 + 0.15 * Math.min(1, sh / 6) });
      if (t === 0) { const a = Math.min(1, sh / 14), c = g.createRadialGradient(20, 101, 0, 20, 101, 13); c.addColorStop(0, `rgba(180,255,190,${0.15 + a})`); c.addColorStop(1, 'rgba(120,255,140,0)'); g.fillStyle = c; g.fillRect(4, 88, 34, 24); S.text(g, 'LIGHT CELL', 34, 104, '#b8d8b0', 9); } else S.mono(g, `−${sh.toFixed(1)} dB`, 8, 105, ink, 10);
      // the curve, with the sound sitting on it, over a history of the gain
      g.fillStyle = '#ffffff08'; g.fillRect(x, 8, gw, gh); g.fillStyle = ink + '30'; g.beginPath(); g.moveTo(x, 8); for (let k = 0; k < 90; k++) g.lineTo(x + k / 89 * gw, 8 + Math.min(1, hist[(hi + k) % 90] / 24) * gh); g.lineTo(x + gw, 8); g.fill();
      g.strokeStyle = '#ffffff1c'; g.lineWidth = 0.8; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(x + k / 4 * gw, 8); g.lineTo(x + k / 4 * gw, 8 + gh); g.moveTo(x, 8 + k / 4 * gh); g.lineTo(x + gw, 8 + k / 4 * gh); g.stroke(); }
      const thr = m.v('thr'), sl = slope(m.v('ratio')), K = [14, 4, 18, 8, 6, 8, 3][t], out = d => { const o = d - thr; return d - (o <= -K / 2 ? 0 : o < K / 2 ? sl * (o + K / 2) ** 2 / (2 * K) : sl * o); }, U = d => (d + 60) / 60;
      S.line(g, u => U(u * 60 - 60), x, 8, gw, gh, '#ffffff22', 1); S.line(g, u => U(out(u * 60 - 60)), x, 8, gw, gh, ink, 2); const d = clampDb(L20(s.p)); g.fillStyle = '#fff'; g.shadowColor = ink; g.shadowBlur = 9; g.beginPath(); g.arc(x + U(d) * gw, 8 + gh - Math.max(0, U(out(d))) * gh, 3.4, 0, 7); g.fill(); g.shadowBlur = 0;
      S.mono(g, `${ratio(m.v('ratio'))}  ${Math.round(thr)} dB`, x, H - 7, ink, 9); S.mono(g, m.keyed ? 'KEY' : '', w - 8, H - 7, '#fff', 9, 'right');
    }).title = 'The meter shows how much the level is pulled down; the curve is input against output, with the sound as a dot on it';
  }
  const L20 = v => 20 * Math.log10((v || 0) + 1e-6), clampDb = d => Math.max(-60, Math.min(0, d));
  S.define({
    kind: 'Leveler', name: 'Leveler', label: 'Leveler compressor', prefix: 'lev', sub: 'seven classic compressors', width: 440, stripe: '#e0b050', types: TYPES, core, art,
    key: 'side-chain: when patched, this decides the gain (a kick that ducks a pad)', cvs: [['GR', 'gain reduction as a voltage: 0 to 1 is 0 to 20 dB. Patch it into any knob to make something else move when the compressor works'], ['ENV', 'what the detector hears, as a voltage']],
    knobs: [['thr', 'Threshold', { min: -50, max: 0, def: 0.56, fmt: v => Math.round(v) + 'dB' }], ['ratio', 'Ratio', { def: 0.55, fmt: ratio }], ['atk', 'Attack', { def: 0.45, fmt: F.pct }], ['rel', 'Release', { def: 0.4, fmt: F.pct }], ['warm', 'Colour', { def: 0.35, fmt: F.pct }], ['input', 'Input', { min: -12, max: 24, def: 1 / 3, fmt: F.db }],
      ['hp', 'Ignore lows', { min: 10, max: 600, curve: 'exp', def: 0.35, fmt: F.hz }], ['link', 'Channels', { steps: ['LINKED', 'DUAL', 'MID/SIDE'] }], ['auto', 'Auto gain', { steps: ['OFF', 'ON'], def: 1, small: true }], ['make', 'Output', { min: -18, max: 18, def: 0.5, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]],
    setup: (m, h) => { m.inEvent('HIT', e => h.ev({ t: e.time, hit: e.vel ?? 0.8 }), 'a trigger here pushes the gain down once and lets it recover at the release time'); },
    out: 'the levelled sound', desc: 'compressor with seven characters (Type): Opto cell 2A (slow, smooth, release that depends on history), FET limiter 76 (0.02 ms attack), Vari-mu 670 (ratio grows with level), Diode bridge 54, Glue bus G, Over-easy 160 (RMS), All buttons in (crushed). Threshold, Ratio from 1:1 through infinity to negative (louder in becomes quieter out), Attack, Release, Ignore lows (side-chain high-pass), Colour (that circuit\'s distortion), Channels LINKED, DUAL or MID/SIDE, Auto gain, Output, Mix for parallel. KEY is a side-chain, HIT a trigger that ducks once. Outs OUT, GR (gain reduction as CV), ENV'
  });
  return { core, TYPES };
})();
