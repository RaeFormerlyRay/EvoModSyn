// harmonizer.js: Harmonizer, pitch without speed. The first one had a keyboard, a red number display and an ugly splice that
// people loved; the second one learned to look for a good place to cut. Here you can have either, play it with notes, feed it
// back into itself until it climbs out of sight, or run it backwards.
'use strict';
const Harmonizer = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Splicer 910', plate: 'har-910', title: 'Splicer 910', sub: 'the ugly first one' },
    { name: 'Deglitcher 949', plate: 'har-949', title: 'Deglitcher 949', sub: 'looks before it cuts', labels: { rough: 'Random' } },
    { name: 'Studio pair 1580', plate: 'har-1580', title: 'Studio Pair', sub: 'two clean voices, side by side', labels: { rough: 'Drift' } },
    { name: 'Crystals', plate: 'har-crystal', title: 'Crystals', sub: 'backwards, climbing', labels: { rough: 'Scatter', grain: 'Shard' } },
    { name: 'Micro pitch', plate: 'har-micro', title: 'Micro Pitch', sub: 'the width on every vocal', labels: { semi: 'Up (cents)', semi2: 'Down (cents)', rough: 'Drift' } },
    { name: 'Tape octaver', plate: 'har-oct', title: 'Octaver', sub: 'half speed, double speed', labels: { rough: 'Dirt' } }
  ];
  function core(sr, L) {
    //        grain ms   search   crossfade  bits
    const V = [[34, 0.4, 0.09, 10], [42, 1, 0.3, 14], [58, 1, 0.5, 16], [260, 0, 0.5, 16], [70, 0, 0.5, 16], [48, 1, 0.35, 12]];
    const S = { type: 0, semi: 7, semi2: 0, fine: 0, dly: 0.02, dly2: 0.1, fb: 0, grain: 0.5, rough: 0.2, tone: 0.7, two: 0.5, width: 0.6, glide: 0.05, out: 0, mix: 0.5, keyed: 0 }, P = L.glide(S, ['type', 'semi', 'semi2', 'keyed']), aw = new L.Awake(5), D = new L.Delay(3), lp = L.pair(), hp = L.pair(), fbl = new L.Biquad(), M = D.n - 1;
    const vo = [0, 1].map(() => ({ r: 1, a: 0, b: 0, x: 1, dx: 0, left: 0 })); let n = 0, note = 0, played = 0, out = 1, bend = 0, fb = 0, e = 0, gl = 1, G = 1000, W = V[0], cut = 0, y0 = 0, y1 = 0, wd = 0;
    const rd = d => { const p = D.w - 1 - d + D.n * 2, i = Math.floor(p), f = p - i; return D.b[i & M] * (1 - f) + D.b[(i + 1) & M] * f; };
    // when a voice has run out of room: jump back to where it should be, at once (910) or at the best-matching spot nearby
    const jump = (v, base) => { let to = base; if (W[1]) { let best = -1e9; const c = v.a, R = Math.round(G * 0.45 * W[1]); for (let o = 0; o < R; o += 7) { let s = 0, q = 1e-9; for (let k = 0; k < 96; k += 4) { const u = D.b[(D.w - 1 - Math.floor(c) - k + D.n * 2) & M], w = D.b[(D.w - 1 - Math.floor(base + o) - k + D.n * 2) & M]; s += u * w; q += w * w; } s /= Math.sqrt(q); if (s > best) { best = s; to = base + o; } } } else if (P.rough > 0.01) to += L.rnd() * P.rough * G * (P.type === 3 ? 3 : 0.5); v.b = v.a; v.a = Math.max(2, to); v.x = 0; v.dx = 1 / Math.max(24, W[2] * G * 0.9); cut = 1; };
    // each voice slides through the memory at its own speed, inside a window that starts at its delay
    const voice = (v, base) => {
      const rv = P.type === 3, q = v.r - 1; v.a += rv ? 1 + v.r : -q; if (v.x < 1) { v.b += rv ? 1 + v.r : -q; v.x += v.dx; } if (v.R === undefined) { v.a = base; v.R = G * 0.3; }
      if (rv ? --v.left <= 0 : v.a < base - 40 || v.a > base + v.R + (W[1] ? G * 0.5 : P.rough * G) + 60) { v.left = G * 0.6 * (1 + (L.rnd() - 0.5) * P.rough); v.R = G * Math.max(Math.abs(q), 0.3) * (1 + (L.rnd() - 0.5) * P.rough * 0.5); jump(v, !rv && q > 0 ? base + v.R * 0.98 : base); }
      const x = v.x < 1 ? v.x : 1; let y = rd(v.a) * (rv ? Math.sqrt(x) : x); if (x < 1) y += rd(v.b) * (rv ? Math.sqrt(1 - x) : 1 - x); return y;
    };
    const tick = () => {
      P.step(); W = V[P.type]; G = W[0] * (0.35 + P.grain * 1.4) * 0.001 * sr; out = L.amp(P.out); const mc = P.type === 4; let a = mc ? P.semi * 0.02 : P.semi + (played ? note : 0), b = mc ? -Math.abs(P.semi2 || P.semi) * 0.02 : P.semi2 + (played ? note : 0); if (P.type === 5) { a = Math.round(a / 12) * 12; b = Math.round(b / 12) * 12; } wd += (L.noise() - wd) * 0.01; const dr = P.type === 1 || P.type === 2 || P.type === 4 ? wd * P.rough * 1.5 : 0; const c = 1 - Math.exp(-16 / (sr * (0.002 + P.glide * P.glide * 1.5)));
      vo[0].t = Math.pow(2, (a + P.fine / 100 + dr + bend * 12) / 12); vo[1].t = Math.pow(2, (b - P.fine / 100 - dr + bend * 12) / 12); for (const v of vo) v.r += (v.t - v.r) * c; const f = 1200 * Math.pow(14, P.tone); lp[0].set('lp', f, 0.65); lp[1].set('lp', f, 0.65); fbl.set('hp', 90, 0.6); fb = P.fb * 1.02;
    };
    return {
      set(o) { Object.assign(S, o); }, on(ev) { if (ev.n != null) { note = ev.n - 60; while (note > 24) note -= 12; while (note < -24) note += 12; played = 1; } if (ev.home) played = 0; }, msg: () => { const o = { r1: vo[0].r, r2: vo[1].r, a: vo[0].a, b: vo[1].a, g: G, cut, e }; cut *= 0.5; return o; },
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR) && e < 1e-4) { oL.fill(0, from, to); oR.fill(0, from, to); for (const c of cv) c.fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); const xl = iL[i], xr = iR[i], x = (xl + xr) * 0.5; if (P.keyed) bend += (kL[i] - bend) * 0.02; else bend = 0; D.put(x + L.tanh(fbl.run((y0 + y1 * P.two) * fb * 0.8))); y0 = lp[0].run(voice(vo[0], P.dly * sr + 8)); y1 = lp[1].run(voice(vo[1], P.dly2 * sr + 8)); if (W[3] < 15) { const q = 1 << (W[3] - 1); y0 = Math.round(y0 * q) / q; y1 = Math.round(y1 * q) / q; } if (P.type === 5 && P.rough > 0.01) { const d = 1 + P.rough * 6; y0 = L.tanh(y0 * d) / Math.sqrt(d); y1 = L.tanh(y1 * d) / Math.sqrt(d); }
          const w = P.width, b2 = y1 * P.two * 1.4, l = y0 + b2 * (1 - w), r = y0 * (1 - w) + b2; e += (Math.abs(y0) - e) * 0.0008; cv[0][i] = y0 * out; cv[1][i] = y1 * out; cv[2][i] = cut; const d = Math.min(1, 2 - 2 * P.mix), g = P.mix * 1.7 * out; let p = xl * d + l * g, q = xr * d + r * g; if (p > 0.95 || p < -0.95) p = L.tanh(p); if (q > 0.95 || q < -0.95) q = L.tanh(q); oL[i] = p; oR[i] = q;
        }
      }
    };
  }
  const COL = ['#ff3a24', '#ff5a2a', '#ffb02a', '#8ad8ff', '#9aff9a', '#ff8a3a'];
  const SEG = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111, '-': 64, ' ': 0 };
  // a seven-segment number
  const led = (g, s, x, y, h, c) => { const w = h * 0.52, t = h * 0.1; for (const ch of s) { if (ch === '.') { g.fillStyle = c; g.beginPath(); g.arc(x - t * 0.2, y + h - t * 0.6, t * 0.75, 0, 7); g.fill(); x += t * 1.6; continue; } const b = SEG[ch] ?? 0; [[t, 0, w - 2 * t, t], [w - t, t, t, h / 2 - t], [w - t, h / 2, t, h / 2 - t], [t, h - t, w - 2 * t, t], [0, h / 2, t, h / 2 - t], [0, t, t, h / 2 - t], [t, h / 2 - t / 2, w - 2 * t, t]].forEach((r, k) => { const on = b >> k & 1; g.fillStyle = on ? c : c + '14'; if (on) { g.shadowColor = c; g.shadowBlur = 6; } g.fillRect(x + r[0], y + r[1], r[2], r[3]); g.shadowBlur = 0; }); x += w + t * 1.6; } return x; };
  function art(m, el) {
    const c = HW.screen(m, el, 118, (g, w, H, t) => {
      const ty = m.v('type'), s = m.seen, c = COL[ty], r1 = s.r1 || 1, r2 = s.r2 || 1; S.panel(g, w, H, '#170c0a', '#070404'); g.fillStyle = '#000'; g.fillRect(8, 8, 118, 40); led(g, (r1 < 10 ? ' ' : '') + r1.toFixed(3).slice(0, 5), 14, 13, 30, c); S.text(g, 'PITCH RATIO', 10, 58, '#ffffff80', 9); const se = 12 * Math.log2(r1); S.mono(g, (se > 0 ? '+' : '') + se.toFixed(1) + ' st', 126, 58, c, 9, 'right'); g.fillStyle = '#000'; g.fillRect(8, 64, 118, 26); led(g, (r2 < 10 ? ' ' : '') + r2.toFixed(3).slice(0, 5), 14, 67, 20, c); S.text(g, 'VOICE TWO', 10, 101, '#ffffff80', 9); if (m.v('fb') > 0.02) S.text(g, `CLIMBS EVERY ${Math.round(m.v('dly') * 1000)} ms`, 10, 113, '#ffffff70', 9);
      // the memory: the sound going past, and the two heads running through it
      const x0 = 138, W2 = w - x0 - 8, h = H - 28, b = m._hb || (m._hb = new Float32Array(1024)); m.tap.getFloatTimeDomainData(b); g.fillStyle = '#ffffff08'; g.fillRect(x0, 8, W2, h); g.strokeStyle = c + '90'; g.lineWidth = 1; HW.plot(g, b, x0, 8, W2, h * 0.5, 1.8); const span = Math.max(s.g || 1, 1) * 2.2; const head = (d, y, lab, r) => { const u = 1 - ((d || 0) % span) / span, x = x0 + u * W2; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 5, y + 9); g.lineTo(x + 5, y + 9); g.fill(); g.shadowBlur = 0; g.fillRect(x - 0.6, 8, 1.2, y - 8); S.text(g, lab, x + 8, y + 9, '#fff', 9); g.strokeStyle = c + '66'; g.beginPath(); g.moveTo(x, y + 12); g.lineTo(x + (r - 1) * 60, y + 12); g.stroke(); }; head(s.a, h * 0.62, '1', r1); head(s.b, h * 0.82, '2', r2); if (s.cut > 0.4) { g.fillStyle = '#ffffff14'; g.fillRect(x0, 8, W2, h); S.text(g, 'SPLICE', x0 + W2, H - 7, '#fff', 10, 'right'); } S.text(g, 'MEMORY', x0, H - 7, '#ffffff70', 9);
    }, 30); c.title = 'The two pitch ratios, and the read heads sliding through the memory. A splice is where a head has to jump back';
  }
  S.define({
    kind: 'Harmonizer', name: 'Harmonizer', label: 'Harmonizer (pitch shifter)', prefix: 'har', sub: 'pitch without speed', width: 430, stripe: '#ff4a2a', types: TYPES, core, art, cls: 'seven',
    key: 'bends the pitch: 1 is an octave up, -1 an octave down', cvs: [['VOICE 1', 'the first voice alone', true], ['VOICE 2', 'the second voice alone', true], ['SPLICE', 'a pulse every time the machine cuts the tape']],
    knobs: [['semi', 'Pitch 1', { min: -24, max: 24, def: 31 / 48, fmt: F.semi }], ['semi2', 'Pitch 2', { min: -24, max: 24, def: 0.25, fmt: F.semi }], ['fine', 'Fine', { min: 0, max: 50, def: 0.1, fmt: v => v.toFixed(0) + 'ct' }], ['dly', 'Delay 1', { min: 0.001, max: 0.8, curve: 'exp', def: 0.4, fmt: F.secs }], ['dly2', 'Delay 2', { min: 0.001, max: 0.8, curve: 'exp', def: 0.45, fmt: F.secs }], ['fb', 'Feedback', { def: 0.1, fmt: F.pct }], ['two', 'Voice 2', { def: 0.4, fmt: F.pct }],
      ['grain', 'Splice size', { def: 0.45, fmt: F.pct }], ['rough', 'Roughness', { def: 0.2, fmt: F.pct }], ['glide', 'Glide', { def: 0.15, fmt: F.pct }], ['tone', 'Tone', { def: 0.65, fmt: F.pct }], ['width', 'Width', { def: 0.6, fmt: F.pct }], ['out', 'Wet level', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 0.4, fmt: F.pct }]],
    setup: (m, h) => { m.inEvent('NOTE', e => h.ev({ t: e.time, n: e.midi ?? 60 }), 'plays the pitch: C4 is no shift. Both voices keep their distance'); m.inEvent('HOME', e => h.ev({ t: e.time, home: 1 }), 'a trigger puts the pitch back to the knobs'); },
    desc: 'pitch shifter with two voices, six kinds (Type): Splicer 910 (rough), Deglitcher 949, Studio pair 1580, Crystals (reversed shards), Micro pitch (Pitch knobs are cents ×2, for width), Tape octaver (octaves only). Pitch 1 and Pitch 2 in semitones (-24..24), Fine detunes them apart, Delay 1 and 2, Feedback climbs in steps of the pitch, Voice 2 level, Splice size, Roughness, Glide, Tone, Width, Wet level, Mix. NOTE plays the pitch (C4 = no shift), HOME returns to the knobs, KEY bends by an octave. Outs OUT, VOICE 1, VOICE 2 (sound), SPLICE (CV)'
  });
  return { core, TYPES };
})();
