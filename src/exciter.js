// exciter.js: Exciter, the boxes that made records sound expensive and nobody would explain. Harmonics that were never there,
// highs that arrive a moment early, noise reduction used the wrong way round, and an octave below the bass.
'use strict';
const Exciter = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Aural exciter', plate: 'exc-aural', title: 'Aural Exciter', sub: 'rented by the minute in 1976' },
    { name: 'Time aligner 882', plate: 'exc-align', title: 'Time Aligner', sub: 'highs first, lows last', labels: { harm: 'Align', tune: 'Split' } },
    { name: 'Vitaliser', plate: 'exc-vital', title: 'Vitaliser', sub: 'the mids step back, the rest leans in', labels: { harm: 'Mid dip' } },
    { name: 'Noise reduction trick', plate: 'exc-trick', title: 'Encode Trick', sub: 'type A, never decoded', labels: { harm: 'Reach' } },
    { name: 'Air lifter', plate: 'exc-air', title: 'Air Lifter', sub: 'a shelf above your hearing', labels: { harm: 'Silk' } },
    { name: 'Underworld', plate: 'exc-sub', title: 'Underworld', sub: 'an octave below, woven in', labels: { low: 'Octave down', harm: 'Growl', tune: 'Shine from' } }
  ];
  function core(sr, L) {
    const S = { type: 0, amt: 0.4, tune: 3200, harm: 0.5, touch: 0.2, low: 0.25, lowf: 90, solo: 0, wide: 0, out: 0, mix: 1, keyed: 0 }, P = L.glide(S, ['type', 'solo', 'keyed']), aw = new L.Awake(0.6), mk = () => [0, 1].map(() => ({ h: new L.Biquad(), h2: new L.Biquad(), l: new L.Biquad(), l2: new L.Biquad(), a: new L.Biquad(), b: new L.Biquad(), p: new L.Biquad(), t: new L.Twice(), d: new L.Delay(0.01), e: 0, f: 0, s: 1, pol: 0, sub: 0, dc: 0 })), C = mk();
    let n = 0, out = 1, am = 0, k2 = 0, k3 = 0, eh = 0, el = 0, ks = 0;
    const shape = x => { const y = x * (1 + am * 3); return k2 * y * y + k3 * (L.tanh(y * 2.2) - y * 0.6); };
    const tick = () => {
      P.step(); out = L.amp(P.out); am = P.amt; k2 = 1.6 * (1 - P.harm); k3 = 0.9 * P.harm; const t = P.type;
      for (const c of C) { c.h.set('hp', P.tune, 0.75); c.h2.set(t === 4 ? 'hs' : 'hp', t === 4 ? Math.max(9000, P.tune * 3) : P.tune, t === 4 ? 0.4 : 0.6, 16); c.l.set('lp', P.lowf * (t === 1 ? 1.7 : 1.15), 0.7); c.l2.set('lp', P.lowf * 1.2, 0.8); c.a.set('hs', P.tune, 0.6, 12); c.b.set('ls', P.lowf, 0.8, t === 2 ? 11 : 8); c.p.set('pk', 750, 0.45, -8 * P.harm); }
    };
    return {
      set(o) { Object.assign(S, o); }, on() {}, msg: () => ({ h: eh, l: el }),
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR)) { oL.fill(0, from, to); oR.fill(0, from, to); cv[0].fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); if (P.keyed) ks += (Math.min(1, Math.abs(kL[i]) * 1.4) - ks) * 0.004; let l = 0, r = 0, add = 0, sub = 0; const t = P.type;
          for (let k = 0; k < 2; k++) {
            const c = C[k], x = k ? iR[i] : iL[i], hi = c.h.run(x), ah = Math.abs(hi); c.e += (ah - c.e) * (ah > c.e ? 0.02 : 0.0012); c.f += (ah - c.f) * 0.0004; const tr = c.e > 1e-5 ? Math.min(1, Math.max(0, (c.e - c.f) / c.e)) : 0, a = am * (1 - P.touch + P.touch * tr * 2) * (P.keyed ? ks : 1); let hx = 0, lx = 0;
            if (t === 0) { hx = c.h2.run(c.t.run(hi * 1.5, shape)) * a * 1.5 + hi * a * 0.35; lx = c.l.run(x); lx = (L.tanh(lx * 2.4) / 2.4 * 1.6 - lx * 0.4) * P.low * 1.1; }
            else if (t === 1) { const lo = c.l.run(x), md = x - lo - hi, q = P.harm; c.d.put(x); const dl = c.l2.run(c.d.get(0.0025 * q * sr + 1)), dm = c.d.get(0.0005 * q * sr + 1); hx = hi * a * 1.8 * (0.5 + Math.min(1, c.e * 6)) + (dm - x) * 0.25 * q; lx = dl * P.low * 1.3; }
            else if (t === 2) { hx = (c.a.run(x) - x) * a * 0.75 + (c.p.run(x) - x); lx = (c.b.run(x) - x) * P.low * 1.1; const z = c.h2.run(c.t.run(hi, shape)); hx += z * a * 0.6; }
            else if (t === 3) { const lv = 20 * Math.log10(c.e + 1e-6), up = Math.max(0, Math.min(1, (-22 - lv) / (30 + 25 * P.harm))) * Math.min(1, Math.max(0, (lv + 86) / 14)); c.s += (up - c.s) * 0.002; hx = hi * c.s * a * 5; const b = c.l.run(x); lx = b * P.low * 0.7; }
            else if (t === 4) { hx = (c.h2.run(x) - x) * a * 0.62 + c.t.run(hi * 1.2, shape) * a * P.harm * 0.5; lx = (c.b.run(x) - x) * P.low * 0.6; }
            else { const b = c.l2.run(c.l.run(x)), ab = Math.abs(b); if (b > 0.0015 && c.pol < 1) { c.pol = 1; c.s = -c.s || 1; } else if (b < -0.0015 && c.pol > -1) c.pol = -1; c.sub += (c.s * ab - c.sub) * 0.05; lx = c.b.run(c.sub) * P.low * 1.1; lx += L.tanh(lx * 5) * P.harm * 0.12; hx = hi * a * 0.7; }
            c.dc += (hx - c.dc) * 0.002; hx -= c.dc; add += Math.abs(hx); sub += Math.abs(lx); if (P.wide > 0.01) hx *= k ? 1 + P.wide * 0.35 : 1; const y = P.solo ? hx + lx : x + (hx + lx) * P.mix; if (k) r = y; else l = y;
          }
          if (P.wide > 0.01 && !P.solo) { const m = (l + r) * 0.5, q = (l - r) * 0.5; C[0].wd = (C[0].wd || 0) + (q - (C[0].wd || 0)) * 0.03; const s = q + (q - C[0].wd) * P.wide * 1.3; l = m + s; r = m - s; } eh += (add - eh) * 0.0008; el += (sub - el) * 0.0008; cv[0][i] = Math.min(1, eh * 6); cv[1][i] = Math.min(1, el * 3); l *= out; r *= out; if (l > 0.95 || l < -0.95) l = L.tanh(l); if (r > 0.95 || r < -0.95) r = L.tanh(r); oL[i] = l; oR[i] = r;
        }
      }
    };
  }
  const COL = ['#ffd27a', '#7ad8ff', '#ff9ad8', '#9affc0', '#c8e8ff', '#ff6a4a'];
  function art(m, el) {
    const trail = []; let k = 0; HW.screen(m, el, 116, (g, w, H, t) => {
      if (!m.host || !m._pre) return; const ty = m.v('type'), c = COL[ty], h = H - 18, A = S.spectrum(m, m._pre, 'a'), B = S.spectrum(m, m.host.out, 'b'), Y = d => Math.max(0, Math.min(1, (d + 96) / 84)), N = 90; S.panel(g, w, H, '#0c0d14', '#050508'); const d = new Float32Array(N + 1), a = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { a[i] = Y(A(i / N)); d[i] = Y(B(i / N)); } if (k++ % 3 === 0) { trail.unshift(d.map((v, i) => v - a[i])); if (trail.length > 12) trail.pop(); }
      // what was added hangs above the sound like northern lights
      g.globalCompositeOperation = 'lighter'; trail.forEach((q, j) => { const f = 1 - j / 12; for (let i = 0; i < N; i++) { const v = Math.min(0.4, Math.max(0, q[i])); if (v < 0.012) continue; const x = i / N * w, y = h - a[i] * h, L = v * h * 2.6 + 3, y0 = y - j * 3.2, gr = f * Math.min(0.5, v * 4); g.fillStyle = c; g.globalAlpha = gr * 0.5; g.fillRect(x, y0 - L, w / N + 0.8, L); } }); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#1b1d2a'; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= N; i++) g.lineTo(i / N * w, h - a[i] * h); g.lineTo(w, h); g.fill(); S.line(g, u => a[Math.round(u * N)], 0, 0, w, h, '#ffffff50', 1, N); S.line(g, u => d[Math.round(u * N)], 0, 0, w, h, c, 1.8, N);
      for (const [f, l] of [[m.v('tune'), 'SHINE'], [m.v('lowf'), 'WEIGHT']]) { const x = S.freqU(f) * w; g.strokeStyle = '#ffffff50'; g.setLineDash([2, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h); g.stroke(); g.setLineDash([]); S.text(g, l, x + 3, 13, '#ffffff90', 9); } S.text(g, m.v('solo') ? 'ONLY WHAT IS ADDED' : 'ADDED', 6, H - 5, c, 10); g.fillStyle = c; g.fillRect(m.v('solo') ? 120 : 50, H - 11, Math.min(1, (m.seen.h || 0) * 8) * (w * 0.3), 4); g.fillStyle = '#ff7a4a'; g.fillRect(w * 0.6, H - 11, Math.min(1, (m.seen.l || 0) * 4) * (w * 0.35), 4);
    }).title = 'The dark shape is the sound as it came in; the light above it is what this box adds';
  }
  S.define({
    kind: 'Exciter', name: 'Exciter', label: 'Exciter and enhancer', prefix: 'exc', sub: 'shine and weight', width: 400, stripe: '#ffd27a', types: TYPES, core, art,
    key: 'side-chain: the shine follows the level of this sound', cvs: [['SHINE', 'how much is being added on top, as a voltage'], ['WEIGHT', 'how much is being added below, as a voltage']],
    knobs: [['amt', 'Shine', { def: 0.4, fmt: F.pct }], ['tune', 'Shine from', { min: 700, max: 9000, curve: 'exp', def: 0.55, fmt: F.hz }], ['harm', 'Harmonics', { def: 0.4, fmt: F.pct }], ['touch', 'Touch', { def: 0.25, fmt: F.pct }], ['low', 'Weight', { def: 0.2, fmt: F.pct }], ['lowf', 'Weight below', { min: 40, max: 260, curve: 'exp', def: 0.45, fmt: F.hz }],
      ['wide', 'Widen', { def: 0, fmt: F.pct }], ['solo', 'Solo added', { steps: ['OFF', 'ON'], small: true }], ['out', 'Output', { min: -18, max: 12, def: 0.57, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]], cls: 'five',
    after: (m, h) => { m._pre = h.inp; },
    desc: 'enhancer, six kinds (Type): Aural exciter (new harmonics above Shine from), Time aligner 882, Vitaliser, Noise reduction trick (lifts quiet highs), Air lifter, Underworld (adds an octave below). Shine, Shine from, Harmonics (0 even and soft, 1 odd and hard), Touch makes it follow attacks, Weight, Weight below, Widen, Solo added, Output, Mix. Keep Shine modest. KEY is a side-chain. Outs OUT, SHINE and WEIGHT (CV)'
  });
  return { core, TYPES };
})();
