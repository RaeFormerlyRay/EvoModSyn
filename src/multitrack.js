// multitrack.js: Multitrack, the tape machine everything went through. The magnetisation is computed (Jiles-Atherton), so it
// remembers where it has been: loud things compress and round off the way tape does. Around it sit the transport (wow, flutter,
// a thumb on the flange, a Stop switch that takes gates), the head bump, hiss and print-through, the ghost of the layer beneath.
'use strict';
const Multitrack = (() => {
  const S = Studio, F = S.F, IPS = ['3¾', '7½', '15', '30'];
  const TYPES = [
    { name: 'Swiss two-inch 800', plate: 'mul-swiss', title: 'Swiss 800', sub: 'tight, wide, expensive' },
    { name: 'American valve 351', plate: 'mul-valve', title: 'Valve Deck 351', sub: 'mono hearts, valve heads' },
    { name: 'Mastering half-inch 102', plate: 'mul-master', title: 'Mastering 102', sub: 'the last machine it touched' },
    { name: 'Disco sixteen-track', plate: 'mul-disco', title: 'Disco 16', sub: 'fat bottom, soft top' },
    { name: 'Four-track cassette', plate: 'mul-porta', title: 'Four-Track', sub: 'kitchen-table recording', labels: { print: 'Bleed' } },
    { name: 'Wire recorder 48', plate: 'mul-wire', title: 'Wire 48', sub: 'steel wire, no tape at all', labels: { print: 'Layers' }, cap: 'sepia(.5) brightness(.9)' }
  ];
  function core(sr, L) {
    //         bump Hz, dB   top Hz @15  sat   drive hiss  transport  low cut
    const V = [[48, 1.6, 21000, 0.35, 0.30, 0.25, 0.5, 14], [62, 2.6, 13500, 0.6, 0.5, 0.7, 1.1, 24], [38, 1.2, 22000, 0.3, 0.26, 0.15, 0.35, 12], [70, 3.4, 15000, 0.55, 0.42, 0.4, 0.8, 18], [85, 2.2, 10500, 0.7, 0.55, 1.6, 2.4, 35], [160, 1.5, 5200, 0.85, 0.75, 2.2, 3, 130]];
    const S = { type: 0, drive: 0.4, bias: 0.5, speed: 2, wow: 0.12, flut: 0.12, hiss: 0.1, bump: 0.5, print: 0, thumb: 0, stop: 0, slow: 0.45, out: 0, mix: 1, keyed: 0 }, P = L.glide(S, ['type', 'speed', 'stop', 'keyed']), aw = new L.Awake(2.6), H = [new L.Hyst(), new L.Hyst()], tw = [new L.Twice(), new L.Twice()], D = [new L.Delay(3), new L.Delay(3)], bp = L.pair(), lp = L.pair(), lc = L.pair(), pl = L.pair(), hs = L.pair(), Tr = new L.Transport(), vu = new L.Vu(), cal = new L.Hyst();
    let n = 0, gI = 1, gO = 1, base = 200, thumb = 0, out = 1, v = 1, state = 0, drift = 0, xf = 0, old = 0, hiss = 0, wob = 0, key = '', wa = 0, fa = 0, rs = 1, pg = 0, hz = 0, bend = 0; const M = [0, 0];
    const run = x => M.h.run(x);
    const tick = () => {
      P.step(); const T = V[P.type], ip = Math.pow(2, P.speed - 2), d = L.clamp(T[4] * 0.35 + P.drive * 0.75, 0.02, 1), sat = L.clamp(T[3] * 0.6 + P.drive * 0.35), bi = L.clamp(P.bias, 0.03, 1), k = Math.round(d * 100) + '/' + Math.round(sat * 100) + '/' + Math.round(bi * 60); gI = 0.6 + P.drive * 1.6;
      if (k !== key) { key = k; for (const h of [H[0], H[1], cal]) h.set(d, sat, bi); cal.M = cal.H = 0; let a = 0, b = 0; for (let i = 0; i < 192; i++) { const x = 0.22 * L.sin(i / 96), y = cal.run(x * gI); if (i >= 96) { a += x * x; b += y * y; } } gO = Math.sqrt(a / (b + 1e-9)); }
      const over = (P.bias - 0.5) * 2, top = T[2] * Math.pow(ip, 0.55) * (1 - Math.max(0, over) * 0.5); // too much bias rubs off the highs, too little spits
      for (let c = 0; c < 2; c++) { bp[c].set('pk', T[0] * Math.sqrt(ip) * 1.25, 0.9, T[1] * P.bump * 2); lp[c].set('lp', Math.min(top, sr * 0.45), 0.6); lc[c].set('hp', T[7], 0.6); hs[c].set('hs', 6500, 0.5, Math.max(0, -over) * 4); pl[c].set('lp', 1500, 0.6); }
      wa = P.wow * P.wow * T[6] * 0.0042; fa = P.flut * P.flut * T[6] * 0.00011; base += ((0.0015 + P.wow * P.wow * T[6] * 0.009 + Math.abs(P.thumb) * 0.009 + P.flut * 0.0006) * sr - base) * 0.004; thumb = P.thumb * 0.009 * sr; out = L.amp(P.out); hiss = P.hiss * P.hiss * T[5] * 0.012 / Math.sqrt(ip); rs = 16 / (sr * (0.06 + P.slow * P.slow * 3)); pg = P.print * P.print * 0.16; hz = T[7] > 100 ? 1 : 0;
      if (P.stop && state !== 1) state = 1; if (!P.stop && state === 1) { state = 2; drift = 0; } if (state === 1) v = Math.max(0, v - rs); else if (state === 2) { v = Math.min(1, v + rs * 1.6); if (v >= 1) { state = 3; old = drift; drift = 0; xf = 1; } } else if (state === 3) { xf -= 0.02; if (xf <= 0) { xf = 0; state = 0; } }
    };
    return {
      set(o) { Object.assign(S, o); }, on() {}, msg: () => ({ v: vu.v, p: vu.p, run: v, wob }),
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR) && hiss < 1e-5) { oL.fill(0, from, to); oR.fill(0, from, to); for (const c of cv) c.fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); Tr.run(); bend += ((P.keyed ? kL[i] : 0) - bend) * 0.004; wob = Tr.wow * wa + Tr.flut * fa; const w = (wob + bend * 0.0035) * sr; if (v < 1) drift += 1 - v; if (drift > sr * 2.7) drift = sr * 2.7; const at = Math.max(1, base + w + bend * bend * 0.004 * sr), hv = state === 1 || state === 2 ? Math.min(1, v * 3) : 1;
          for (let c = 0; c < 2; c++) {
            const x = c ? iR[i] : iL[i]; M.h = H[c]; let y = tw[c].run(x * gI, run) * gO; if (hiss > 1e-6) y += L.noise() * hiss * (1 + Math.abs(y) * 3); D[c].put(y);
            y = D[c].get(at + drift); if (xf > 0) y = y * (1 - xf) + D[c].get(at + old) * xf; if (thumb > 1 || thumb < -1) y = (y + D[c].get(Math.max(1, at + thumb + drift))) * 0.62; y *= hv; if (pg > 1e-5) y += pl[c].run(D[c].get(sr * 0.62) + D[c].get(sr * 1.24) * 0.5) * pg;
            y = hs[c].run(lp[c].run(bp[c].run(lc[c].run(y)))) * out; if (P.mix < 0.999) y = y * P.mix + x * (1 - P.mix); if (y > 0.95 || y < -0.95) y = L.tanh(y); if (c) oR[i] = y; else oL[i] = y;
          }
          if (P.type === 1 || hz) { const m = (oL[i] + oR[i]) * 0.5, q = hz ? 1 : 0.35; oL[i] += (m - oL[i]) * q; oR[i] += (m - oR[i]) * q; } vu.run(oL[i]); cv[0][i] = L.clamp(wob * 160 + bend, -1, 1); cv[1][i] = v;
        }
      }
    };
  }
  const HUE = ['#cfd6da', '#e2b46a', '#d8dce0', '#e88a4a', '#8fb8ff', '#c9a874'];
  function art(m, el) {
    let ang = 0, last = 0; const C = new S.Lm.Hyst(), V = [[0.35, 0.3], [0.6, 0.5], [0.3, 0.26], [0.55, 0.42], [0.7, 0.55], [0.85, 0.75]];
    HW.screen(m, el, 128, (g, w, H, t) => {
      const ty = m.v('type'), s = m.seen, sp = Math.pow(2, m.v('speed') - 2), c = HUE[ty], dt = Math.min(0.1, t - last); last = t; ang += dt * (s.run ?? 1) * sp * 3.4 * (1 + (s.wob || 0) * 90); S.panel(g, w, H, '#1a1815', '#0a0908');
      const lw = 92, rw = w - lw - 10, cass = ty === 4, r = cass ? 21 : 45, x1 = cass ? rw * 0.32 : 50, x2 = cass ? rw * 0.68 : rw - 46, y = cass ? 50 : 52, full = 0.55 + 0.4 * ((t / 240) % 1);
      if (cass) { g.fillStyle = '#23252b'; g.strokeStyle = '#6a7080'; g.lineWidth = 1.2; g.beginPath(); g.roundRect(rw * 0.12, 8, rw * 0.76, 92, 6); g.fill(); g.stroke(); g.fillStyle = '#e8e2cf'; g.fillRect(rw * 0.12 + 8, 14, rw * 0.76 - 16, 15); S.text(g, 'kitchen, take 9', rw * 0.12 + 14, 25, '#3a4a8a', 10); g.fillStyle = '#0c0d10'; g.beginPath(); g.roundRect(rw * 0.22, 34, rw * 0.56, 34, 16); g.fill(); }
      const reel = (x, a, f) => {
        const R = r * (0.42 + 0.52 * f); g.fillStyle = ty === 5 ? '#8a6a3c' : '#2a1a10'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.strokeStyle = ty === 5 ? '#d8b070' : '#5a3a22'; g.lineWidth = 0.6; for (let q = r * 0.46; q < R; q += 3) { g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke(); }
        g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(-r, -r, r, r); q.addColorStop(0, c); q.addColorStop(0.5, '#6d6a66'); q.addColorStop(1, c); g.strokeStyle = q; if (!cass) { g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, r - 1, 0, 7); g.stroke(); g.fillStyle = q; const n = ty === 2 ? 6 : 3; for (let k = 0; k < n; k++) { g.rotate(Math.PI * 2 / n); g.beginPath(); g.moveTo(-r * 0.13, 0); g.lineTo(-r * (n > 3 ? 0.08 : 0.2), -r + 2); g.lineTo(r * (n > 3 ? 0.08 : 0.2), -r + 2); g.lineTo(r * 0.13, 0); g.fill(); } }
        g.fillStyle = cass ? '#e8e8e4' : c; g.beginPath(); g.arc(0, 0, r * 0.34, 0, 7); g.fill(); g.fillStyle = '#15130f'; for (let k = 0; k < (cass ? 6 : 3); k++) { g.rotate(Math.PI * 2 / (cass ? 6 : 3)); g.fillRect(-1.6, -r * 0.32, 3.2, r * 0.16); } g.beginPath(); g.arc(0, 0, r * 0.1, 0, 7); g.fill(); g.restore(); };
      reel(x1, -ang, full); reel(x2, -ang * (0.9 + full * 0.3), 1.35 - full);
      // the tape path past the heads, and the thumb on the flange
      const hy = 108, mid = rw / 2; g.strokeStyle = ty === 5 ? '#d8b070' : '#8a5a34'; g.lineWidth = ty === 5 ? 1 : 2.4; g.beginPath(); if (!cass) { g.moveTo(x1 - r * 0.6, y + r * 0.72); g.lineTo(mid - 34, hy); g.lineTo(mid + 34, hy); g.lineTo(x2 + r * 0.6, y + r * 0.72); } else { g.moveTo(rw * 0.16, 92); g.lineTo(rw * 0.84, 92); } g.stroke();
      const hot = Math.min(1, (s.v || 0) * 4); for (let k = -1; k < 2; k++) { g.fillStyle = k === 1 ? `rgb(${170 + 85 * hot},${120 + 60 * hot},70)` : '#8d9195'; g.fillRect(mid + k * 20 - 6, cass ? 92 : hy - 1, 12, 13); g.fillStyle = '#111'; g.fillRect(mid + k * 20 - 0.5, cass ? 92 : hy - 1, 1, 9); }
      if (Math.abs(m.v('thumb')) > 0.02) S.text(g, 'THUMB ' + (m.v('thumb') > 0 ? '→' : '←'), m.v('thumb') > 0 ? x2 : x1, 124, '#ffb4a0', 10, 'center'); S.text(g, (s.run ?? 1) < 0.02 ? 'STOPPED' : IPS[m.v('speed')] + ' ips', 6, 124, c, 11);
      // the loop of the tape: field against magnetisation, at the level you are recording
      const d = m.v('drive'), X = w - lw, W = lw - 6, y0 = 8, h = H - 26, a = Math.min(1.2, 0.08 + (s.p || 0) * 1.2) * (0.6 + d * 1.6); C.set(Math.min(1, V[ty][1] * 0.35 + d * 0.75), Math.min(1, V[ty][0] * 0.6 + d * 0.35), Math.max(0.03, m.v('bias'))); C.M = C.H = 0; g.fillStyle = '#ffffff08'; g.fillRect(X, y0, W, h); g.strokeStyle = '#ffffff18'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(X, y0 + h / 2); g.lineTo(X + W, y0 + h / 2); g.moveTo(X + W / 2, y0); g.lineTo(X + W / 2, y0 + h); g.stroke();
      g.strokeStyle = '#ff9a5a'; g.shadowColor = '#ff7a3a'; g.shadowBlur = 8; g.lineWidth = 1.8; g.beginPath(); for (let k = 0; k < 150; k++) { const f = a * Math.sin(k / 60 * Math.PI * 2), q = C.run(f); if (k < 60) continue; const px = X + W / 2 + f / 2.2 * W / 2, py = y0 + h / 2 - Math.max(-1, Math.min(1, q / (C.Ms * 0.95))) * h / 2; k === 60 ? g.moveTo(px, py) : g.lineTo(px, py); } g.stroke(); g.shadowBlur = 0; S.text(g, 'MAGNETISATION', X + W / 2, H - 7, '#ffffff80', 8.5, 'center');
    }, 30).title = 'The reels turn at the real speed, wobble included. The loop is how the tape is being magnetised: fat means saturated';
  }
  S.define({
    kind: 'Multitrack', name: 'Multitrack', label: 'Multitrack tape machine', prefix: 'mul', sub: 'computed tape', width: 450, stripe: '#e2a05a', types: TYPES, core, art,
    key: 'bends the speed of the transport: an envelope or LFO here makes dives and seasick bends', cvs: [['WOBBLE', 'the speed error as a voltage: let other modules drift together with the tape'], ['SPIN', 'speed of the reels, 1 = full speed, 0 = stopped']],
    knobs: [['drive', 'Record level', { def: 0.4, fmt: F.pct }], ['bias', 'Bias', { def: 0.5, fmt: v => v < 0.42 ? 'under' : v > 0.58 ? 'over' : 'normal' }], ['speed', 'Speed', { steps: IPS, def: 2 / 3 }], ['bump', 'Head bump', { def: 0.5, fmt: F.pct }], ['wow', 'Wow', { def: 0.12, fmt: F.pct }], ['flut', 'Flutter', { def: 0.12, fmt: F.pct }], ['thumb', 'Thumb', { min: -1, max: 1, def: 0.5, fmt: F.bip }],
      ['stop', 'Stop', { steps: ['OFF', 'ON'], small: true }], ['slow', 'Stop time', { def: 0.4, fmt: v => F.secs(0.06 + v * v * 3) }], ['hiss', 'Hiss', { def: 0.08, fmt: F.pct }], ['print', 'Print-through', { def: 0, fmt: F.pct }], ['out', 'Output', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]], cls: 'seven',
    desc: 'tape machine with computed magnetisation and six characters (Type): Swiss two-inch 800, American valve 351, Mastering half-inch 102, Disco sixteen-track, Four-track cassette, Wire recorder 48. Record level saturates, Bias (under spits, over dulls), Speed 3¾ to 30 ips, Head bump, Wow, Flutter, Thumb is a finger on the reel flange (through-zero flanging, -1..1), Stop ON is a real tape stop and OFF spins up again (takes gates; Stop time), Hiss, Print-through is a ghost echo of the layer beneath, Output, Mix. KEY bends the speed. Outs OUT, WOBBLE and SPIN (CV)'
  });
  return { core, TYPES };
})();
