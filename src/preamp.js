// preamp.js: Preamp, seven input stages. The valve ones are solved from the triode equations: the plate voltage on the load
// line for every grid voltage, at whatever supply voltage the Starve knob leaves. The bias can be moved at audio rate from
// the BIAS input, which turns a gentle warmth into something between tremolo, ring modulation and a dying radio.
'use strict';
const Preamp = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Broadcast valve 72', plate: 'pre-72', title: 'Broadcast 72', sub: 'pentode, transformer, grey steel', labels: { iron: 'Transformer' } },
    { name: 'Beat group valve 47', plate: 'pre-47', title: 'Valve 47', sub: 'the desk behind the sixties', labels: { iron: 'Transformer' } },
    { name: 'Class A 73', plate: 'pre-73', title: 'Class A 73', sub: 'three transistors and a lot of iron', labels: { starve: 'Supply' } },
    { name: 'American 312', plate: 'pre-312', title: 'American 312', sub: 'fast, tight, forward', labels: { starve: 'Supply' } },
    { name: 'Tape machine valve 351', plate: 'pre-351', title: 'Tape Valve 351', sub: 'fat, round, a little slow', labels: { iron: 'Transformer' } },
    { name: 'Germanium 69', plate: 'pre-ge', title: 'Germanium 69', sub: 'warm fuzz, moody in the heat', labels: { bias: 'Heat', starve: 'Battery' } },
    { name: 'Field recorder', plate: 'pre-field', title: 'Field Kit', sub: 'four dying batteries', labels: { starve: 'Battery' } }
  ];
  function core(sr, L) {
    const TB = [['ef', { Bp: 300, Rp: 150e3, bias: -1.8, swing: 6 }], ['ef', { Bp: 250, Rp: 220e3, bias: -1.2, swing: 5 }], null, null, ['ax7', { Bp: 280, Rp: 100e3, bias: -1.3, swing: 5 }], null, null];
    // transistor stages as curves: class A leans to one side, the op-amp is straight until it hits the rail, germanium is soft and crooked
    const FN = [null, null, (x, s) => { const r = 1.35 - s * 0.9; return x > 0 ? r * Math.tanh(x / r) : r * 1.35 * Math.tanh(x / (r * 1.35)); }, (x, s) => { const r = 1.5 - s * 1.1, a = Math.abs(x) / r; return Math.sign(x) * r * (a < 0.8 ? a : 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }, null, (x, s) => { const g = 0.05 + s * 0.22, d = Math.abs(x) < g ? x * Math.abs(x) / g : x; return d > 0 ? 0.8 * (1 - Math.exp(-d / 0.8)) : -1.3 * (1 - Math.exp(d / 1.3)); }, (x, s) => { const r = 0.7 - s * 0.45, q = Math.max(-r, Math.min(r * 0.8, x)); return q + 0.12 * Math.sin(q * 9) * s; }];
    const tables = {}, table = (t, s) => { const k = t + '/' + s; if (tables[k]) return tables[k]; const u = s / 10; if (TB[t]) { const [n, o] = TB[t]; return tables[k] = L.stage(n, { ...o, Bp: o.Bp * (1 - 0.72 * u) }, 193); } const T = new Float32Array(385); T.swing = 5; for (let i = 0; i < 385; i++) T[i] = FN[t]((i / 384 * 2 - 1) * 5, u); return tables[k] = T; };
    //         drive into the curve, iron, top cut Hz, low shelf dB
    const V = [[1.5, 0.7, 15000, 0.5], [1.3, 0.55, 13500, 1], [0.9, 1, 16500, 1.5], [0.9, 0.6, 20000, 0.5], [1.4, 0.65, 9500, 2], [0.8, 0.4, 8000, 0], [0.8, 0.2, 5200, -6]];
    const S = { type: 0, gain: 18, bias: 0, starve: 0, iron: 0.4, low: 0, air: 0, load: 0, auto: 1, out: 0, mix: 1, keyed: 0, hum: 0 }, P = L.glide(S, ['type', 'auto', 'keyed']), aw = new L.Awake(1), tw = [new L.Twice(), new L.Twice()], t2 = [new L.Twice(), new L.Twice()], ir = [new L.Iron(), new L.Iron()], hs = L.pair(), ls = L.pair(), lp = L.pair(), h1 = new L.Biquad().set('hp', 9), h2 = new L.Biquad().set('hp', 9);
    let n = 0, T = table(0, 0), T1 = T, gain = 1, out = 1, off = 0, zero = 0, sagE = 0, eI = 1e-4, eO = 1e-4, m = 1, bk = 0, pk = 0, ph = 0, irn = 0, ty = 0;
    const curve = x => L.look(T, x + off) - zero;
    const tick = () => {
      P.step(); ty = P.type; const v = V[ty], st = Math.min(1, P.starve + sagE * 0.25), i = st * 10; T = table(ty, Math.min(10, Math.round(i))); gain = L.amp(P.gain) * v[0]; off = P.bias * T.swing * 0.42; zero = L.look(T, off); irn = P.iron * v[1]; out = L.amp(P.out);
      for (let c = 0; c < 2; c++) { ls[c].set('ls', 120, 0.6, P.low * 12 + v[3]); hs[c].set('hs', 9000, 0.5, P.air * 12); lp[c].set('lp', Math.max(900, v[2] * Math.pow(0.12, P.load)), 0.62); }
      const want = P.auto ? Math.min(4, Math.max(0.02, Math.sqrt(eI / (eO + 1e-9)))) : 1 / Math.pow(gain, 0.35); m += (want - m) * 0.02;
    };
    return {
      table, V, set(o) { Object.assign(S, o); }, on() {}, msg: () => { const o = { pk, sag: sagE, off }; pk *= 0.3; return o; },
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR)) { oL.fill(0, from, to); oR.fill(0, from, to); cv[0].fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); const x = iL[i], y = iR[i], a0 = Math.max(Math.abs(x), Math.abs(y)) * gain; if (a0 > pk) pk = a0; sagE += (Math.min(1.5, a0 * 0.35) - sagE) * (a0 * 0.35 > sagE ? 0.0009 : 0.00012);
          if (P.keyed) { off = P.bias * T.swing * 0.42 + kL[i] * T.swing * 0.5; zero = P.bias ? zero : 0; } let hum = 0; if (P.hum > 0.001) { ph += 50 / sr; if (ph >= 1) ph -= 1; hum = (L.sin(ph) * 0.6 + L.sin(ph * 3) * 0.3 + L.noise() * 0.5) * P.hum * P.hum * 0.02; }
          for (let c = 0; c < 2; c++) { const s = c ? y : x; let v = ls[c].run(s) * gain + hum; v = tw[c].run(v, curve); if (ty === 1 || ty === 5) v = t2[c].run(v * 0.8, curve); v = c ? h2.run(v) : h1.run(v); if (irn > 0.01) v = ir[c].run(v, irn); v = hs[c].run(lp[c].run(v)); if (!c) { eI += (s * s - eI) * 0.00012; eO += (v * v - eO) * 0.00012; } v = v * m * out * P.mix + s * (1 - P.mix); if (v > 0.95 || v < -0.95) v = L.tanh(v); if (c) oR[i] = v; else oL[i] = v; }
          cv[0][i] = Math.min(1, sagE);
        }
      }
    };
  }
  const TINT = ['255,150,60', '255,130,50', '255,90,60', '120,170,255', '255,160,70', '255,210,90', '140,255,170'], COL = ['#ffb060', '#ff9a4a', '#ff5a4a', '#7fb0ff', '#ffb85a', '#ffd65a', '#8cffaa'];
  function art(m, el) {
    const C = core(Engine.ctx.sampleRate, S.Lm); let heat = 0;
    HW.screen(m, el, 118, (g, w, H) => {
      const t = m.v('type'), s = m.seen, T = C.table(t, Math.min(10, Math.round(m.v('starve') * 10))), c = COL[t], sw = T.swing, off = m.v('bias') * sw * 0.42, z = S.Lm.look(T, off), amp = Math.min(sw, Math.max(0.02, s.pk || 0)); heat += (Math.min(1, (s.pk || 0) * 0.5) - heat) * 0.2; S.panel(g, w, H, '#130f0c', '#060504');
      if (t === 0 || t === 1 || t === 4) { const n = t === 1 ? 2 : 1; for (let k = 0; k < n; k++) S.valve(g, 16 + k * 40, 20, n > 1 ? 30 : 42, 72, 0.3 + 0.7 * heat * (1 - m.v('starve') * 0.4), TINT[t]); }
      else { const x = 18, y = 24; g.fillStyle = `rgba(${TINT[t]},${0.08 + heat * 0.3})`; g.beginPath(); g.arc(x + 30, y + 34, 42, 0, 7); g.fill(); g.fillStyle = t === 3 ? '#26304a' : t === 5 ? '#c9c5b8' : '#3a3d42'; if (t === 6) { for (let k = 0; k < 4; k++) { const lv = 1 - m.v('starve'); g.fillStyle = '#2b2f2c'; g.fillRect(x + k * 15, y + 6, 12, 56); g.fillStyle = lv > 0.3 ? '#8cffaa' : '#ff5a3c'; g.fillRect(x + 2 + k * 15, y + 60 - 50 * lv, 8, 50 * lv); g.fillStyle = '#c8c8c0'; g.fillRect(x + 3 + k * 15, y + 2, 6, 4); } } else if (t === 3) { g.beginPath(); g.roundRect(x, y, 62, 66, 5); g.fill(); g.strokeStyle = '#7fb0ff'; g.stroke(); S.text(g, 'OP AMP', x + 31, y + 30, '#d8e6ff', 13, 'center'); S.text(g, 'TIGHT', x + 31, y + 46, '#7fb0ff', 11, 'center'); } else { for (let k = 0; k < 3; k++) { const X = x + 14 + (k % 2) * 34, Y = y + 14 + k * 20; const q = g.createRadialGradient(X - 4, Y - 4, 1, X, Y, 13); q.addColorStop(0, t === 5 ? '#fffbe8' : '#e8eaec'); q.addColorStop(1, t === 5 ? '#8a8674' : '#55585c'); g.fillStyle = q; g.beginPath(); g.arc(X, Y, 12, 0, 7); g.fill(); g.strokeStyle = `rgba(${TINT[t]},${0.3 + heat * 0.7})`; g.lineWidth = 2; g.stroke(); } } }
      S.text(g, `+${m.v('gain').toFixed(0)} dB`, 10, H - 6, c, 12);
      // the curve of the stage, the part of it in use lit up
      const x0 = 102, bw = Math.min(150, (w - x0) * 0.5), h = H - 14, y = v => 7 + h / 2 - Math.max(-1, Math.min(1, v / (t === 0 || t === 1 || t === 4 ? sw * 0.9 : 1.9))) * h / 2, X = v => x0 + (v / sw + 1) * bw / 2;
      g.fillStyle = '#ffffff07'; g.fillRect(x0, 7, bw, h); g.strokeStyle = '#ffffff20'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x0, 7 + h / 2); g.lineTo(x0 + bw, 7 + h / 2); g.moveTo(x0 + bw / 2, 7); g.lineTo(x0 + bw / 2, 7 + h); g.stroke();
      const draw = (a, b, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (let i = 0; i <= 60; i++) { const v = a + (b - a) * i / 60, Y = y(S.Lm.look(T, v + off) - z); i ? g.lineTo(X(v), Y) : g.moveTo(X(v), Y); } g.stroke(); }; draw(-sw, sw, c + '66', 1.3); g.shadowColor = c; g.shadowBlur = 8; draw(-amp, amp, c, 2.8); g.shadowBlur = 0; S.text(g, 'IN → OUT', x0 + 4, H - 10, '#ffffff66', 8.5);
      // which harmonics that adds to a pure tone at this level
      const N = 64, hx = x0 + bw + 14, hw = (w - hx - 8) / 7, a = Math.max(0.15, amp), H1 = [1, 2, 3, 4, 5, 6, 7].map(k => { let re = 0, im = 0; for (let i = 0; i < N; i++) { const v = S.Lm.look(T, a * Math.sin(i / N * 6.28318) + off) - z; re += v * Math.cos(k * i / N * 6.28318); im += v * Math.sin(k * i / N * 6.28318); } return Math.hypot(re, im); });
      H1.forEach((v, k) => { const d = Math.max(0, 1 + 20 * Math.log10(v / (H1[0] || 1) + 1e-6) / 66), bh = d * (h - 14); g.fillStyle = k ? (k % 2 ? c : '#fff4dc') : '#ffffff38'; g.fillRect(hx + k * hw + 1, 7 + h - 12 - bh, hw - 3, bh); S.text(g, k + 1, hx + k * hw + hw / 2 - 1, 7 + h - 1, '#ffffff88', 9, 'center'); }); S.text(g, 'HARMONICS', w - 8, 14, '#ffffff66', 8.5, 'right');
    }).title = 'The stage itself, its curve with the part in use lit, and the harmonics it is adding right now (white even, coloured odd)';
  }
  S.define({
    kind: 'Preamp', name: 'Preamp', label: 'Preamp (valve and transistor)', prefix: 'pre', sub: 'seven input stages', width: 430, stripe: '#ff9a4a', types: TYPES, core, art,
    key: 'moves the bias at audio rate: an LFO makes tremolo with changing colour, an oscillator makes something like ring modulation', cvs: [['HEAT', 'how hard the stage is working, as a voltage']],
    knobs: [['gain', 'Gain', { min: 0, max: 42, def: 0.36, fmt: F.db }], ['bias', 'Bias', { min: -1, max: 1, def: 0.5, fmt: F.bip }], ['starve', 'Starve', { def: 0.05, fmt: F.pct }], ['iron', 'Iron', { def: 0.4, fmt: F.pct }], ['low', 'Weight', { min: -1, max: 1, def: 0.5, fmt: F.bip }], ['air', 'Air', { min: -1, max: 1, def: 0.5, fmt: F.bip }],
      ['load', 'Load', { def: 0, fmt: F.pct }], ['hum', 'Hum', { def: 0, fmt: F.pct }], ['auto', 'Match level', { steps: ['OFF', 'ON'], def: 1, small: true }], ['out', 'Output', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]],
    desc: 'warm input stage with seven characters (Type): Broadcast valve 72, Beat group valve 47, Class A 73, American 312, Tape machine valve 351, Germanium 69, Field recorder. Gain drives it, Bias leans it to one side (even harmonics), Starve lowers the supply voltage until it sputters, Iron saturates the lows in a transformer, Weight and Air are gentle shelves, Load darkens, Hum, Match level keeps the loudness the same, Output, Mix. KEY moves the bias at audio rate. Outs OUT, HEAT (CV)'
  });
  return { core, TYPES };
})();
