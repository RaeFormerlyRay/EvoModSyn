// programeq.js: Program EQ, seven broad-stroke equalisers. The passive valve one keeps its famous trick: boost and cut the
// lows together and you get a bump with a scoop right above it, because the two circuits do not sit at the same frequency.
// Frequencies move in the steps of each machine. Touch lets the playing itself push the boosts.
'use strict';
const ProgramEQ = (() => {
  const S = Studio, F = S.F;
  // the switch positions of each machine: lows, mids, highs (Hz)
  const STEPS = [
    [[20, 30, 60, 100], [200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000], [3000, 4000, 5000, 8000, 10000, 12000, 16000]],
    [[200, 300, 500, 700, 1000], [200, 300, 500, 700, 1000, 1500, 2000, 3000, 4000, 5000, 7000], [1500, 2000, 3000, 4000, 5000]],
    [[35, 60, 110, 220], [360, 700, 1600, 3200, 4800, 7200], [10000, 12000, 16000]],
    [[50, 100, 200, 300, 400], [400, 800, 1500, 3000, 5000], [5000, 7000, 10000, 12500, 15000]],
    [[30, 60, 100, 200, 330, 450], [200, 400, 800, 1500, 2500, 5000, 7000], [1500, 3000, 6000, 8000, 12000, 16000]],
    [[60, 100, 200, 300], [700, 1000, 1400, 2000, 2800, 3500, 4500, 6000], [8000, 10000, 14000]],
    [[74, 84, 98, 116, 131, 166, 230, 361], [250, 500, 1000, 2000, 4000], [1600, 1800, 2100, 2500, 3400, 4800, 7100, 18000]]
  ];
  const TYPES = [
    { name: 'Valve program EQ 1A', plate: 'peq-valve', title: 'Program EQ 1A', sub: 'passive, with a valve behind it', labels: { mg: 'Mid partner', drive: 'Valve' } },
    { name: 'Valve midrange EQ 5', plate: 'peq-mid', title: 'Midrange EQ 5', sub: 'peak, dip, peak', labels: { lb: 'Low peak', lc: 'Low dip', hb: 'High peak', hc: 'High dip', drive: 'Valve' } },
    { name: 'Class A 73', plate: 'peq-73', title: 'Class A 73', sub: 'inductors and iron', labels: { drive: 'Iron' }, cap: 'saturate(.8) brightness(1.02)' },
    { name: 'American 550', plate: 'peq-550', title: 'American 550', sub: 'narrower the harder you push', labels: { drive: 'Punch' } },
    { name: 'E channel 4K', plate: 'peq-4k', title: 'E Channel 4K', sub: 'the sound of eighties radio', labels: { drive: 'Console' } },
    { name: 'Olympic 69', plate: 'peq-69', title: 'Olympic 69', sub: 'the green desk by the Thames', labels: { drive: 'Germanium' } },
    { name: 'Wide shelves B', plate: 'peq-wide', title: 'Wide Shelves', sub: 'mastering, barely there', labels: { drive: 'Glow' } }
  ];
  const src = JSON.stringify(STEPS);
  const core = new Function('return function core(sr, L) { const STEPS = ' + src + ';' + `
    const S = { type: 0, lf: 0.66, lb: 0, lc: 0, mf: 0.5, mg: 0, mq: 0.4, hf: 0.66, hb: 0, hc: 0, hp: 10, shift: 0, touch: 0, drive: 0.25, out: 0, mix: 1 }, P = L.glide(S, ['type']);
    const Q = Array.from({ length: 6 }, L.pair), aw = new L.Awake(0.5), tw = [new L.Twice(), new L.Twice()], ir = [new L.Iron(), new L.Iron()], T = L.stage('au7', { Bp: 260, Rp: 47e3, bias: -4, swing: 8 }), vo = new L.Vu(); let n = 0, env = 0, out = 1, dr = 0, ty = 0, dc = [0, 0]; const on = [];
    const at = (t, b, u) => { const a = STEPS[t][b], x = u * (a.length - 1); return a[Math.round(x)]; };
    // the filters of one machine for a set of knobs: [type, frequency, q, gain]. The panel draws from the same list
    const sections = (P, e = 0) => {
      const t = P.type, k = Math.pow(2, P.shift), lf = at(t, 0, P.lf) * k, mf = at(t, 1, P.mf) * k, hf = at(t, 2, P.hf) * k, up = 1 + P.touch * e * 1.6, lb = Math.max(0, P.lb * up), lc = P.lc, mg = P.mg * up, hb = Math.max(0, P.hb * up), hc = P.hc, w = P.mq;
      const O = [['hp', P.hp, 0.7, 0]];
      if (t === 0) O.push(['ls', lf * 1.9, 0.5, 13.5 * lb], ['ls', lf * 5.2, 0.52, -17.5 * lc * (1 - 0.55 * lb)], ['pk', mf, 0.7, 10 * mg], ['pk', hf, 0.35 + (1 - w) * 1.5, 18 * hb], ['hs', 9000 * k, 0.5, -16 * hc]);
      else if (t === 1) O.push(['pk', lf, 0.8, 10 * lb], ['pk', lf * 0.7, 0.8, -10 * lc], ['pk', mf, 0.5 + (1 - w), 12 * mg], ['pk', hf, 0.8, 8 * hb], ['pk', hf * 1.3, 0.8, -8 * hc]);
      else if (t === 2) O.push(['ls', lf * 1.3, 0.75, 16 * lb], ['ls', lf * 1.5, 0.6, -16 * lc], ['pk', mf, 0.6 + (1 - w) * 1.4, 18 * mg], ['hs', hf * 0.75, 0.6, 16 * hb], ['hs', hf * 0.6, 0.55, -16 * hc]);
      else if (t === 3) { const q = g => 0.45 + Math.abs(g) * 1.9 * (1.3 - w); O.push(['pk', lf, q(lb), 12 * lb], ['pk', lf, q(lc), -12 * lc], ['pk', mf, q(mg), 12 * mg], ['pk', hf, q(hb), 12 * hb], ['pk', hf, q(hc), -12 * hc]); }
      else if (t === 4) O.push(['ls', lf, 0.9, 15 * lb], ['ls', lf, 0.9, -15 * lc], ['pk', mf, 0.5 + (1 - w) * 2.6, 15 * mg], ['hs', hf, 0.9, 15 * hb], ['hs', hf, 0.9, -15 * hc]);
      else if (t === 5) O.push(['ls', lf, 1.15, 15 * lb], ['ls', 50 * k, 0.7, -15 * lc], ['pk', mf, 0.7 + (1 - w) * 1.1, 14 * mg], ['hs', hf * 0.8, 0.5, 16 * hb], ['hs', hf * 0.8, 0.5, -10 * hc]);
      else O.push(['ls', lf, 0.42, 5 * lb], ['ls', lf, 0.42, -5 * lc], ['pk', mf, 0.35 + (1 - w) * 0.5, 4 * mg], ['hs', hf, 0.42, 5 * hb], ['hs', hf, 0.42, -5 * hc]);
      return O;
    };
    const valve = x => L.look(T, x * (2 + dr * 7)) / (2 + dr * 7) * (1 + dr * 0.35), solid = x => L.tanh(x * (1 + dr * 1.8) + (ty === 5 ? dr * 0.3 * x * x : 0)) / (1 + dr * 1.35);
    const tick = () => { P.step(); ty = P.type; dr = P.drive; out = L.amp(P.out); sections(P, Math.min(1, env * 2.4)).forEach(([t, f, q, g], i) => { Q[i][0].set(t, f, q, g); Q[i][1].set(t, f, q, g); on[i] = t === 'hp' ? f > 11 : g > 0.02 || g < -0.02; if (!on[i]) { Q[i][0].clear(); Q[i][1].clear(); } }); };
    return {
      sections, set(o) { Object.assign(S, o); }, on() {}, msg: () => ({ env, v: vo.v }),
      render(oL, oR, from, to, iL, iR) {
        if (!aw.on(from, to, iL, iR)) { oL.fill(0, from, to); oR.fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); const x = iL[i], y = iR[i], a = Math.abs(x) + Math.abs(y); env += (a * 0.5 - env) * (a * 0.5 > env ? 0.004 : 0.0003);
          for (let c = 0; c < 2; c++) { const s = c ? y : x; let v = s; for (let k = 0; k < 6; k++) if (on[k]) v = Q[k][c].run(v); if (dr > 0.01) { if (ty > 1) v = ir[c].run(v, dr * 0.7); v = tw[c].run(v, ty < 2 ? valve : solid); dc[c] += (v - dc[c]) * 0.0006; v -= dc[c]; } v = v * out * P.mix + s * (1 - P.mix); if (v > 0.95 || v < -0.95) v = L.tanh(v); if (c) oR[i] = v; else oL[i] = v; } vo.run(oL[i]);
        }
      }
    };
  }`)();
  const COL = ['#ffb84a', '#ff8a5c', '#e8433a', '#5fb2ff', '#f2d24a', '#7fdc9a', '#c9b6ff'];
  function art(m, el) {
    const C = core(Engine.ctx.sampleRate, S.Lm), q = new S.Lm.Biquad(), PARTS = [['LOW', 1, 2], ['MID', 3, 3], ['HIGH', 4, 5]];
    HW.screen(m, el, 118, (g, w, H) => {
      const P = Object.fromEntries(['type', 'lf', 'lb', 'lc', 'mf', 'mg', 'mq', 'hf', 'hb', 'hc', 'hp', 'shift', 'touch'].map(k => [k, m.v(k)])), t = P.type, c = COL[t], h = H - 16, sec = C.sections(P, Math.min(1, (m.seen.env || 0) * 2.4)), Y = d => 0.5 + d / 40;
      S.panel(g, w, H, '#16110b', '#080604'); g.strokeStyle = '#ffffff14'; g.lineWidth = 0.8; for (const f of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = S.freqU(f) * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); S.mono(g, f >= 1000 ? f / 1000 + 'k' : f, x + 2, h - 2, '#ffffff3a', 7.5); } for (const d of [-12, 0, 12]) { g.beginPath(); g.moveTo(0, h - Y(d) * h); g.lineTo(w, h - Y(d) * h); g.stroke(); }
      if (m.host) { const sp = S.spectrum(m, m.host.out); g.fillStyle = c + '1e'; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 80; i++) g.lineTo(i / 80 * w, h - Math.max(0, Math.min(1, (sp(i / 80) + 100) / 90)) * h); g.lineTo(w, h); g.fill(); }
      const N = 110, tot = new Float32Array(N + 1), each = sec.map(([ty, f, qq, gg]) => { q.set(ty, f, qq, gg); return Float32Array.from({ length: N + 1 }, (_, i) => { const d = S.resp(q, 20 * Math.pow(1000, i / N)); tot[i] += d; return d; }); });
      each.forEach((e, i) => { if (i && Math.abs(sec[i][3]) < 0.1) return; if (!i && sec[0][1] < 12) return; S.line(g, u => Y(e[Math.round(u * N)]), 0, 0, w, h, c + '55', 1, N); });
      g.shadowColor = c; g.shadowBlur = 10; S.line(g, u => Y(tot[Math.round(u * N)]), 0, 0, w, h, c, 2.4, N); g.shadowBlur = 0;
      PARTS.forEach(([n, a], i) => { const f = [sec[1][1] / (t === 0 ? 1.9 : t === 2 ? 1.3 : 1), sec[3][1], t === 2 ? sec[4][1] / 0.75 : t === 5 ? sec[4][1] / 0.8 : sec[4][1]][i], x = i * w / 3 + 8; S.text(g, n, x, H - 4, '#d8c8a8', 9); S.mono(g, F.hz(f), x + 26, H - 4, c, 9); });
    }).title = 'The curve you hear (bright) and the circuits that make it (faint), over the sound itself';
  }
  const fz = b => function () { const m = this.mod, t = m.params.type ? m.v('type') : 0, a = STEPS[t][b]; return F.hz(a[Math.round(this.nm * (a.length - 1))]); };
  S.define({
    kind: 'ProgramEQ', name: 'Program EQ', label: 'Program EQ (seven classics)', prefix: 'peq', sub: 'broad strokes', width: 470, stripe: '#ffb84a', types: TYPES, core, art, cls: 'seven',
    knobs: [['lf', 'Low freq', { def: 0.66 }], ['lb', 'Low boost', { def: 0.3, fmt: F.pct }], ['lc', 'Low cut', { def: 0, fmt: F.pct }], ['mf', 'Mid freq', { def: 0.5 }], ['mg', 'Mid', { min: -1, max: 1, def: 0.5, fmt: F.bip }], ['mq', 'Width', { def: 0.45, fmt: F.pct }], ['drive', 'Drive', { def: 0.25, fmt: F.pct }],
      ['hf', 'High freq', { def: 0.66 }], ['hb', 'High boost', { def: 0.22, fmt: F.pct }], ['hc', 'High cut', { def: 0, fmt: F.pct }], ['shift', 'Slide all', { min: -2, max: 2, def: 0.5, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + ' oct' }], ['touch', 'Touch', { min: -1, max: 1, def: 0.5, fmt: F.bip }], ['hp', 'Rumble cut', { min: 10, max: 400, curve: 'exp', def: 0, fmt: v => v < 12 ? 'OFF' : F.hz(v) }], ['out', 'Output', { min: -12, max: 12, def: 0.5, fmt: F.db }]],
    setup: m => { [['lf', 0], ['mf', 1], ['hf', 2]].forEach(([k, b]) => { const p = m.params[k]; p.fmt = () => fz(b).call(p); m.params.type.listeners.push(() => p.listeners.forEach(f => f(p))); }); },
    desc: 'broad musical equaliser with seven characters (Type): Valve program EQ 1A (boost and cut the lows together for a bump with a scoop above it), Valve midrange EQ 5, Class A 73, American 550 (narrows as you push), E channel 4K, Olympic 69, Wide shelves B. Low freq, Low boost, Low cut, Mid freq, Mid (+/-), Width, High freq, High boost, High cut; frequencies step through that machine\'s own list. Slide all moves every band by up to 2 octaves, Touch lets the level of the sound push the boosts up (+) or pull them back (-), Drive is that machine\'s saturation, Rumble cut, Output'
  });
  return { core, STEPS, TYPES };
})();
