// echoroom.js: Echo Room, the six ways a studio made space before computers were small. The springs are chains of a hundred
// stretched all-pass filters, which is what makes a spring go "boing" (low notes run ahead, high ones trail); the plate does
// the opposite, its highs arrive first. Strike kicks the tank, Freeze holds the sound, and the KEY input bends the metal.
'use strict';
const EchoRoom = (() => {
  const S = Studio, F = S.F;
  const TYPES = [
    { name: 'Steel plate 140', plate: 'ech-plate', title: 'Plate 140', sub: 'two metres of hanging steel', labels: { tension: 'Damper', drip: 'Splash' } },
    { name: 'Studio spring', plate: 'ech-spring', title: 'Studio Spring', sub: 'two springs, torsion driven', labels: { tension: 'Tension', drip: 'Boing' } },
    { name: 'Surf tank', plate: 'ech-surf', title: 'Surf Tank', sub: 'valve driven, wet as the sea', labels: { tension: 'Tension', drip: 'Drip', drive: 'Dwell' } },
    { name: 'Gold foil 240', plate: 'ech-foil', title: 'Gold Foil 240', sub: 'a sheet of gold in a box', labels: { tension: 'Damper', drip: 'Shimmer' } },
    { name: 'Tiled chamber', plate: 'ech-chamber', title: 'Tiled Chamber', sub: 'a speaker, two mics, a basement', labels: { tension: 'Room size', drip: 'Slap' } },
    { name: 'Electronic 250', plate: 'ech-250', title: 'Electronic 250', sub: 'the one with the levers', labels: { tension: 'Size', drip: 'Chorus' } }
  ];
  function core(sr, L) {
    //        size  top Hz  low cut  dense  mod  early
    const V = [[1, 9500, 90, 1, 0.12, 0], [0, 4600, 120, 0, 0, 0], [0, 3900, 160, 0, 0, 0], [0.62, 7000, 60, 1, 0.1, 0], [1.25, 6800, 70, 0, 0.05, 1], [1.12, 9000, 50, 0, 1, 0]];
    const S = { type: 0, decay: 0.45, pre: 0.01, damp: 0.4, tension: 0.5, drip: 0.4, drive: 0.25, lowcut: 90, width: 1, freeze: 0, out: 0, mix: 0.35, keyed: 0 }, P = L.glide(S, ['type', 'freeze', 'keyed'], 0.05), aw = new L.Awake(9), pre = new L.Delay(0.3), lc = new L.Biquad(), lp = L.pair(), t2 = new L.Twice(), T = L.stage('at7', { Bp: 270, Rp: 47e3, bias: -1.5, swing: 5 });
    const N = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797], ln = N.map(() => ({ d: new L.Delay(0.14), y: 0, h: 0 })), dif = [142, 107, 379, 277, 53, 31].map(k => new L.AllPass(Math.round(k * sr / 44100), 0.6)), disp = Array.from({ length: 24 }, (_, i) => new L.AllPass(1 + i % 2, -0.55)), ear = [[0.0113, 0.7], [0.0191, 0.62], [0.0277, 0.5], [0.0361, 0.42], [0.0487, 0.34], [0.0613, 0.26]], o = new Float64Array(8);
    // one spring: a hundred stretched all-passes in a loop with its delay, and a second quick loop for the splash of highs
    class Spring {
      constructor(sec, n, k) { this.n = n; this.k = Math.max(1, Math.round(k)); this.z = new Float32Array(n * this.k); this.i = 0; this.d = new L.Delay(0.2); this.h = new L.Delay(0.1); this.hz = new Float32Array(40); this.sec = sec; this.lp = new L.Biquad(); this.lp2 = new L.Biquad(); this.hp = new L.Biquad().set('hp', 1800, 0.6); this.dc = 0; this.x = 0; this.m = L.rnd(); this.on = 1; }
      set(fc, fb, ten, drip, a) { this.lp.set('lp', fc, 0.9); this.lp2.set('lp', fc, 0.7); this.fb = fb; this.t = this.sec * (0.6 + ten * 0.9) * sr; this.dr = drip; this.a = a; }
      run(x, bend) {
        this.m += 0.7 / sr; if (this.m > 1) this.m -= 1; const y = this.d.get(this.t * (1 + bend) + L.sin(this.m) * 3); this.dc += (y - this.dc) * 0.004; let v = x - (y - this.dc) * this.fb; const z = this.z, n = this.n, k = this.k, a = this.a; let p = this.i;
        for (let j = 0; j < n; j++, p += k) { const s = z[p], q = a * v + s; z[p] = v - a * q; v = q; } if (++this.i >= k) this.i = 0; v = this.lp.run(v); this.d.put(v);
        let q = this.hp.run(x) - this.h.get(this.t * 0.44) * this.fb * 0.9; const hz = this.hz; for (let j = 0; j < 40; j++) { const s = hz[j], w = -0.6 * q + s; hz[j] = q + 0.6 * w; q = w; } this.h.put(q); return this.lp2.run(y) + q * this.dr * 0.5;
      }
    }
    let sp = null, n = 0, g = 0.8, ga = 0, out = 1, ph = 0, ty = 0, fl = 0.4, lo = 0, bend = 0, kick = 0, kt = 0, hit = 0, e = 0, sz = 1, md = 0, fz = 0; const O = [0, 0];
    const tick = () => {
      P.step(); if (P.type !== ty) { ty = P.type; for (const l of ln) { l.d.b.fill(0); l.y = l.h = 0; } if (sp) for (const s of sp) { s.z.fill(0); s.d.b.fill(0); s.h.b.fill(0); s.hz.fill(0); } }
      const W = V[ty], rt = 0.25 * Math.pow(ty === 5 || ty === 4 ? 40 : 24, P.decay); fz += (P.freeze - fz) * 0.03; sz = ty === 1 || ty === 2 ? 1 : W[0] * (ty === 4 || ty === 5 ? 0.45 + P.tension * 1.1 : 1); g = Math.pow(10, -3 * 0.047 * sz / rt); if (ty === 0 || ty === 3) g = Math.pow(10, -3 * 0.047 * sz / (rt * (0.15 + P.tension * 1.7)));
      fl = L.lp1(W[1] * Math.pow(0.12, P.damp) * (1 - fz) + 16000 * fz); lo = L.lp1(140); lc.set('hp', Math.max(P.lowcut, 20), 0.7); lp[0].set('lp', W[1] * 1.3, 0.6); lp[1].set('lp', W[1] * 1.3, 0.6); out = L.amp(P.out); md = W[4] * (1 + (ty === 5 ? P.drip * 3 : 0));
      if (ty === 1 || ty === 2) { const k = sr / (2 * (ty === 1 ? 4700 : 4100)); if (!sp) sp = [new Spring(0.041, 100, k), new Spring(0.0473, 100, k), new Spring(0.0368, 84, k * 1.12)]; const fb = Math.min(0.97, Math.pow(10, -3 * 0.055 / rt) * (1 - fz) + 0.985 * fz); sp.forEach((s, i) => { s.set(W[1] * (1 - P.damp * 0.7) * (1 - i * 0.05), fb, P.tension, P.drip * (ty === 2 ? 1.6 : 0.8), 0.45 + 0.27 * P.drip); }); }
    };
    return {
      set(o) { Object.assign(S, o); }, on(ev) { if (ev.hit) { kick = ev.hit; kt = 0; hit = 1; aw.n = 0; } }, msg: () => { const r = { e, hit }; hit *= 0.82; return r; },
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR) && e < 1e-4 && !P.freeze) { oL.fill(0, from, to); oR.fill(0, from, to); cv[0].fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); const xl = iL[i], xr = iR[i]; pre.put((xl + xr) * 0.5); bend += ((P.keyed ? kL[i] : 0) - bend) * 0.006; let x = pre.get(1 + P.pre * sr) * (1 - fz);
          if (kick > 0) { const t = kt++ / sr; x += kick * (L.noise() * Math.exp(-t * 160) * 0.8 + Math.sin(t * 6.28 * (70 + 180 * Math.exp(-t * 60))) * Math.exp(-t * 26) * 0.9); if (t > 0.25) kick = 0; }
          x = lc.run(x); if (P.drive > 0.01 && (ty === 1 || ty === 2 || ty === 4)) { const d = 1 + P.drive * (ty === 2 ? 14 : 5); x = L.look(T, x * d) / Math.sqrt(d); } let l, r;
          if (ty === 1 || ty === 2) { const b = bend * 0.12; l = sp[0].run(x * 0.6, b); r = sp[1].run(x * 0.6, b); if (ty === 2) { const m = sp[2].run(x * 0.6, b); l += m * 0.7; r -= m * 0.7; } l *= 1.1; r *= 1.1; }
          else {
            if (V[ty][3]) for (const a of disp) x = a.run(x); for (const a of dif) x = a.run(x); ph += 0.43 / sr; if (ph > 1) ph -= 1; let s = 0; const B = 1 + bend * 0.06;
            for (let k = 0; k < 8; k++) { const q = ln[k], y = q.d.get(N[k] * sr / 44100 * sz * B + L.sin(ph + k * 0.137) * md * 14 + 16); q.y += (y - q.y) * fl; q.h += (q.y - q.h) * lo; const v = q.y - q.h * 0.12 * (1 - fz); o[k] = v; s += v; } s *= 0.25; const G = g * (1 - fz) + 0.9994 * fz;
            for (let k = 0; k < 8; k++) { let v = x * 0.4 * (k & 1 ? -1 : 1) + (o[k] - s) * G; if (v > 1.5 || v < -1.5) v = 1.5 * L.tanh(v / 1.5); ln[k].d.put(v); }
            l = (o[0] - o[2] + o[4] - o[6]) * 0.75; r = (o[1] - o[3] + o[5] - o[7]) * -0.75;
            if (V[ty][5]) for (let k = 0; k < 6; k++) { const [t, a] = ear[k], y = pre.get(1 + (P.pre + t * (0.5 + P.tension)) * sr) * a * P.drip; if (k & 1) l += y; else r += y; } if (ty === 5) { l = Math.round(l * 2048) / 2048; r = Math.round(r * 2048) / 2048; }
            if (ty === 0 && P.drip > 0.01) { const y = x * P.drip * 0.35; l += y; r -= y; } l = lp[0].run(l); r = lp[1].run(r);
          }
          const m = (l + r) * 0.5, d = (l - r) * 0.5 * P.width; l = m + d; r = m - d; const a = Math.abs(l) + Math.abs(r); e += (a - e) * (a > e ? 0.004 : 0.0003); cv[0][i] = Math.min(1, e * 2); cv[1][i] = L.tanh(l * 2 * out); cv[2][i] = L.tanh(r * 2 * out); const w = P.mix; l = l * w * out * 1.3 + xl * Math.min(1, 2 - 2 * w); r = r * w * out * 1.3 + xr * Math.min(1, 2 - 2 * w); if (l > 0.95 || l < -0.95) l = L.tanh(l); if (r > 0.95 || r < -0.95) r = L.tanh(r); oL[i] = l; oR[i] = r;
        }
      }
    };
  }
  const COL = ['#b8d0e0', '#d8dde0', '#5fe0d8', '#ffd35a', '#a8e0c8', '#ff6a4a'];
  function art(m, el) {
    const RP = []; let lastE = 0;
    const c = HW.screen(m, el, 120, (g, w, H, t) => {
      const ty = m.v('type'), s = m.seen, e = Math.min(1, (s.e || 0) * 3), c = COL[ty], ten = m.v('tension'), fz = m.v('freeze'); S.panel(g, w, H, '#12161a', '#07090b'); if (e > lastE * 1.35 + 0.02 && RP.length < 9) RP.push({ t, a: Math.min(1, e + 0.2), x: 0.3 + Math.random() * 0.4, y: 0.35 + Math.random() * 0.3 }); lastE = lastE * 0.7 + e * 0.3; while (RP.length && t - RP[0].t > 1.6) RP.shift();
      if (ty === 1 || ty === 2) { // springs that really shake
        const n = ty === 2 ? 3 : 2; g.fillStyle = '#ffffff0a'; g.fillRect(8, 8, 20, H - 30); g.fillRect(w - 28, 8, 20, H - 30); for (let k = 0; k < n; k++) { const y = 8 + (H - 32) * (k + 0.5) / n + 1, coils = 34 + ten * 26; g.lineWidth = 1.5; g.strokeStyle = c; g.beginPath(); for (let i = 0; i <= 420; i++) { const u = i / 420, wv = e * 9 * Math.sin(u * 19 - t * 31 + k) * Math.sin(u * Math.PI) * (0.5 + 0.5 * Math.sin(u * 7 + t * 13)), a = u * coils * Math.PI * 2, x = 28 + u * (w - 56) + Math.sin(a) * 3.2 + wv * 0.7; g.lineTo(x, y + Math.cos(a) * 8.5 + wv); } g.stroke(); g.fillStyle = '#c9a24a'; g.fillRect(22, y - 5, 7, 10); g.fillRect(w - 29, y - 5, 7, 10); } }
      else if (ty === 4) { const X = w / 2, y0 = 6, h = H - 28; g.lineWidth = 0.7; for (let z = 0; z < 7; z++) { const q = 1 - z / 7 * (0.35 + ten * 0.45), W2 = w * 0.47 * q, h2 = h * q, yy = y0 + (h - h2) * 0.45; g.strokeStyle = `rgba(168,224,200,${0.5 - z * 0.055})`; g.strokeRect(X - W2, yy, W2 * 2, h2); } const q = 1 - (0.35 + ten * 0.45); g.strokeStyle = '#a8e0c844'; for (const a of [-1, 1]) for (const b of [0, 1]) { g.beginPath(); g.moveTo(X + a * w * 0.47, y0 + b * h); g.lineTo(X + a * w * 0.47 * q, y0 + h * (1 - q) * 0.45 + b * h * q); g.stroke(); } g.fillStyle = '#2a2622'; g.fillRect(w * 0.14, h * 0.5, 22, 34); g.fillStyle = '#6a625a'; g.beginPath(); g.arc(w * 0.14 + 11, h * 0.5 + 21, 8 + e * 2, 0, 7); g.fill(); for (const p of RP) { const a = (t - p.t) / 1.6; g.strokeStyle = `rgba(168,224,200,${p.a * (1 - a)})`; g.lineWidth = 1.6; g.beginPath(); g.arc(w * 0.14 + 11, h * 0.5 + 21, a * w * 0.7, -1.1, 0.9); g.stroke(); } g.fillStyle = '#d8d8d0'; g.fillRect(w * 0.82, h * 0.3, 4, 13); g.fillRect(w * 0.88, h * 0.34, 4, 13); }
      else if (ty === 5) { const n = 26; for (let k = 0; k < n; k++) for (let j = 0; j < 7; j++) { const dly = k / n, on = e * Math.exp(-dly * (3.2 - m.v('decay') * 2.8)) * (0.7 + 0.3 * Math.sin(t * 9 + k * 1.7)) > j / 7 - 0.02 && e > 0.02; g.fillStyle = on ? (j > 5 ? '#ffd24a' : '#ff4a2a') : '#2a1210'; if (on) { g.shadowColor = '#ff3a1a'; g.shadowBlur = 5; } g.beginPath(); g.arc(14 + k * (w - 28) / (n - 1), H - 34 - j * 12, 3.2, 0, 7); g.fill(); g.shadowBlur = 0; } }
      else { // a hanging sheet with waves running across it
        const foil = ty === 3, x0 = w * (foil ? 0.2 : 0.08), W2 = w * (foil ? 0.6 : 0.84), y0 = 12, h = H - 38, q = g.createLinearGradient(x0, y0, x0 + W2, y0 + h); q.addColorStop(0, foil ? '#fff0a8' : '#aebccb'); q.addColorStop(0.45, foil ? '#c8921e' : '#5a6874'); q.addColorStop(1, foil ? '#ffe07a' : '#93a3b2'); g.fillStyle = q; g.fillRect(x0, y0, W2, h); g.save(); g.beginPath(); g.rect(x0, y0, W2, h); g.clip();
        for (const p of RP) { const a = (t - p.t) / 1.6; for (let k = 0; k < 4; k++) { const r = (a - k * 0.05) * w * 0.62; if (r <= 0) continue; g.strokeStyle = `rgba(255,255,255,${p.a * (1 - a) * (0.75 - k * 0.15)})`; g.lineWidth = 3 - k * 0.6; g.beginPath(); g.arc(x0 + p.x * W2, y0 + p.y * h, r, 0, 7); g.stroke(); } } g.restore(); g.strokeStyle = '#d8d0c0'; g.lineWidth = 1.2; for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.beginPath(); g.moveTo(x0 + a * W2, y0 + b * h); g.lineTo(x0 + a * W2 + (a ? 12 : -12), y0 + b * h + (b ? 8 : -8)); g.stroke(); } g.fillStyle = '#15120e'; g.fillRect(x0 + W2 * 0.44, y0 + h * 0.4, 14, 14); g.fillStyle = '#c4402a'; g.fillRect(x0 + W2 * 0.16, y0 + h * 0.3, 7, 7); g.fillRect(x0 + W2 * 0.8, y0 + h * 0.62, 7, 7); const d = 1 - ten; g.fillStyle = '#0006'; g.fillRect(x0, y0 + h - d * h * 0.3, W2, d * h * 0.3); }
      const dec = 0.25 * Math.pow(ty > 3 ? 40 : 24, m.v('decay')) * (ty === 0 || ty === 3 ? 0.15 + ten * 1.7 : 1); S.text(g, fz ? 'FROZEN' : dec.toFixed(1) + ' s', 8, H - 6, fz ? '#8ff' : c, 13); S.text(g, 'PRE ' + Math.round(m.v('pre') * 1000) + ' ms', 70, H - 6, '#ffffff80', 10); S.text(g, 'CLICK TO STRIKE', w - 8, H - 6, '#ffffff60', 9, 'right');
    }, 30); c.title = 'Click it to strike it'; c.style.cursor = 'pointer'; c.onclick = () => m.strike(1);
  }
  S.define({
    kind: 'EchoRoom', name: 'Echo Room', label: 'Echo Room (plate, spring, chamber)', prefix: 'ech', sub: 'plates, springs and rooms', width: 440, stripe: '#9fd0e8', types: TYPES, core, art,
    key: 'bends the metal (or the walls): slow voltages detune the tail, audio makes it growl', cvs: [['TAIL', 'the level of the reverb alone, as a voltage'], ['WET L', 'only the reverb, left', true], ['WET R', 'only the reverb, right', true]],
    knobs: [['decay', 'Decay', { def: 0.45, fmt: F.pct }], ['pre', 'Pre-delay', { min: 0, max: 0.25, def: 0.05, fmt: F.secs }], ['damp', 'Damping', { def: 0.4, fmt: F.pct }], ['tension', 'Tension', { def: 0.5, fmt: F.pct }], ['drip', 'Splash', { def: 0.4, fmt: F.pct }], ['drive', 'Drive', { def: 0.25, fmt: F.pct }],
      ['lowcut', 'Low cut', { min: 20, max: 600, curve: 'exp', def: 0.45, fmt: F.hz }], ['width', 'Width', { min: 0, max: 1.6, def: 0.62, fmt: F.pct }], ['freeze', 'Freeze', { steps: ['OFF', 'ON'], small: true }], ['out', 'Wet level', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 0.35, fmt: F.pct }]],
    setup: (m, h) => { m.strike = (v = 1, t) => h.ev({ t: t ?? HW.now(), hit: v }); m.inEvent('STRIKE', e => m.strike(e.vel ?? 0.8, e.time), 'a trigger kicks the tank: a crash of springs, a thump on the plate'); },
    desc: 'reverb from real objects, six kinds (Type): Steel plate 140, Studio spring, Surf tank (wet, drippy), Gold foil 240, Tiled chamber, Electronic 250. Decay, Pre-delay, Damping, Tension (damper, tension or room size), Splash (boing, drip, slap or chorus), Drive, Low cut, Width, Freeze ON holds the tail (takes gates), Wet level, Mix. KEY bends the metal, STRIKE is a trigger that kicks it. Outs OUT, TAIL (CV), WET L, WET R'
  });
  return { core, TYPES };
})();
