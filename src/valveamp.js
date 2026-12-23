// valveamp.js: Valve Amp, seven amplifiers with the speaker they were bolted to. The tone controls are the real networks
// (three capacitors and four resistors that all pull on each other), solved from the values on the schematics; the supply sags
// when you dig in; and Howl puts the speaker back into the pickup, tuned by whatever note you send it.
'use strict';
const ValveAmp = (() => {
  const S = Studio, F = S.F;
  // R1 R2 R3 R4 (kΩ), C1 (pF), C2 C3 (nF): treble pot, bass pot, middle pot, slope resistor
  const STACK = [[250, 1000, 25, 56, 250, 20, 20], [250, 250, 10, 100, 120, 100, 47], [220, 1000, 25, 33, 500, 22, 22], [1000, 1000, 10, 100, 50, 22, 22], [220, 1000, 50, 47, 330, 47, 47], [250, 250, 25, 47, 330, 100, 47], [500, 500, 10, 100, 250, 10, 10]];
  const TYPES = [
    { name: 'Tweed 59', plate: 'amp-tweed', title: 'Tweed 59', sub: 'four tens and a bad temper' },
    { name: 'Blackface twin', plate: 'amp-twin', title: 'Blackface Twin', sub: 'clean to the back of the hall' },
    { name: 'Plexi hundred', plate: 'amp-plexi', title: 'Plexi 100', sub: 'everything on ten' },
    { name: 'Top boost thirty', plate: 'amp-boost', title: 'Top Boost 30', sub: 'chime and class A' },
    { name: 'Fridge bass 300', plate: 'amp-bass', title: 'Fridge Bass 300', sub: 'eight tens, two people to lift' },
    { name: 'Solid state 120', plate: 'amp-solid', title: 'Solid 120', sub: 'cold, clean, chorus', labels: { trem: 'Chorus', rate: 'Chorus rate', sag: 'Hardness' } },
    { name: 'Kitchen radio', plate: 'amp-radio', title: 'Kitchen Radio', sub: 'one valve, one paper cone' }
  ];
  const core = new Function('return function core(sr, L) { const STACK = ' + JSON.stringify(STACK) + ';' + `
    //         gain  power  negative feedback  speaker: low Hz, thump dB, bark Hz dB, top Hz  open back  tube
    const V = [[1.1, 0.9, 0.5, 85, 4, 2300, 5, 4800, 0.5, 'ax7'], [0.7, 0.55, 0.8, 75, 3, 2700, 4, 5600, 0.6, 'ax7'], [1.7, 1, 0.6, 95, 5, 2500, 6, 4600, 0, 'ax7'], [1.2, 1, 0, 90, 2, 3200, 6, 5400, 0.5, 'ax7'], [0.9, 0.7, 0.8, 48, 4, 1700, 3, 3600, 0, 'au7'], [0.7, 0.3, 1, 70, 2, 3000, 4, 6200, 0.4, null], [1.6, 1.1, 0, 230, 5, 1900, 7, 3300, 0.8, 'ax7']];
    const S = { type: 0, gain: 0.45, bass: 0.5, mids: 0.5, treb: 0.5, pres: 0.4, master: 0.5, sag: 0.4, trem: 0, rate: 5, mic: 0.35, room: 0.2, howl: 0, note: 55, out: 0, mix: 1, keyed: 0 }, P = L.glide(S, ['type', 'keyed', 'note']), aw = new L.Awake(3), tw = [new L.Twice(), new L.Twice(), new L.Twice()], z = new Float64Array(3), B = new Float64Array(4), A = new Float64Array(4);
    const hp = new L.Biquad(), h2 = new L.Biquad(), q1 = new L.Biquad(), q2 = new L.Biquad(), q3 = new L.Biquad(), q4 = new L.Biquad(), q5 = new L.Biquad(), pr = new L.Biquad(), hb = new L.Biquad(), D = new L.Delay(0.2), C = new L.Delay(0.05), ir = new L.Iron(), er = [[0.0031, 0.5], [0.0079, -0.35], [0.0134, 0.3], [0.0227, 0.22], [0.0349, -0.16]], vu = new L.Vu(), T1 = {};
    const solid = x => { const a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * L.tanh((a - 0.6) / 0.35)); }, tab = n => T1[n] || (T1[n] = L.stage(n, { Bp: 300, Rp: 100e3, bias: -1.5, swing: 6 }));
    let n = 0, W = V[0], T = null, g = 1, pw = 1, sg = 0, ph = 0, trm = 1, out = 1, hf = 110, hw = 0, hd = 200, m = 1, eI = 1e-4, eO = 1e-4, zero = 0, ck = '', soft = 0.5, up = 1, chl = 0;
    // the tone network, following D. Yeh and J. Smith (DAFx 2006)
    const stack = (t, md, b) => { const [r1, r2, r3, r4, c1, c2, c3] = STACK[P.type], R1 = r1 * 1e3, R2 = r2 * 1e3, R3 = r3 * 1e3, R4 = r4 * 1e3, C1 = c1 * 1e-12, C2 = c2 * 1e-9, C3 = c3 * 1e-9, l = Math.exp((b - 1) * 3.4), m2 = md * md, K = C1 * C2 * C3;
      const b1 = t * C1 * R1 + md * C3 * R3 + l * (C1 * R2 + C2 * R2) + (C1 * R3 + C2 * R3), b2 = t * (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4) - m2 * (C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + md * (C1 * C3 * R1 * R3 + C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * (C1 * C2 * R1 * R2 + C1 * C2 * R2 * R4 + C1 * C3 * R2 * R4) + l * md * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) + (C1 * C2 * R1 * R3 + C1 * C2 * R3 * R4 + C1 * C3 * R3 * R4);
      const b3 = l * md * K * (R1 * R2 * R3 + R2 * R3 * R4) - m2 * K * (R1 * R3 * R3 + R3 * R3 * R4) + md * K * (R1 * R3 * R3 + R3 * R3 * R4) + t * K * R1 * R3 * R4 - t * md * K * R1 * R3 * R4 + t * l * K * R1 * R2 * R4;
      const a1 = (C1 * R1 + C1 * R3 + C2 * R3 + C2 * R4 + C3 * R4) + md * C3 * R3 + l * (C1 * R2 + C2 * R2), a2 = md * (C1 * C3 * R1 * R3 - C2 * C3 * R3 * R4 + C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * md * (C1 * C3 * R2 * R3 + C2 * C3 * R2 * R3) - m2 * (C1 * C3 * R3 * R3 + C2 * C3 * R3 * R3) + l * (C1 * C2 * R2 * R4 + C1 * C2 * R1 * R2 + C1 * C3 * R2 * R4 + C2 * C3 * R2 * R4) + (C1 * C2 * R1 * R4 + C1 * C3 * R1 * R4 + C1 * C2 * R3 * R4 + C1 * C2 * R1 * R3 + C1 * C3 * R3 * R4 + C2 * C3 * R3 * R4);
      const a3 = l * md * K * (R1 * R2 * R3 + R2 * R3 * R4) - m2 * K * (R1 * R3 * R3 + R3 * R3 * R4) + md * K * (R3 * R3 * R4 + R1 * R3 * R3 - R1 * R3 * R4) + l * K * R1 * R2 * R4 + K * R1 * R3 * R4;
      const c = 2 * sr, x = c * c, y = x * c, a0 = -1 - a1 * c - a2 * x - a3 * y; B[0] = (-b1 * c - b2 * x - b3 * y) / a0; B[1] = (-b1 * c + b2 * x + 3 * b3 * y) / a0; B[2] = (b1 * c + b2 * x - 3 * b3 * y) / a0; B[3] = (b1 * c - b2 * x + b3 * y) / a0; A[1] = (-3 - a1 * c + a2 * x + 3 * a3 * y) / a0; A[2] = (-3 + a1 * c + a2 * x - 3 * a3 * y) / a0; A[3] = (-1 + a1 * c - a2 * x + a3 * y) / a0; };
    const first = x => T ? L.look(T, x) : solid(x), second = x => T ? L.look(T, x * 1.1 - 0.25) - zero : solid(x), power = x => { const u = x * up; return soft * L.tanh(u) + (1 - soft) * (u > 1 ? 1 : u < -1 ? -1 : 1.5 * u - 0.5 * u * u * u); };
    const tick = () => {
      P.step(); W = V[P.type]; T = W[9] ? tab(W[9]) : null; zero = T ? L.look(T, -0.25) : 0; g = Math.pow(60, P.gain) * 0.55 * W[0]; const k = [P.type, P.treb.toFixed(3), P.mids.toFixed(3), P.bass.toFixed(3)].join(); if (k !== ck) { ck = k; stack(P.treb, P.mids, P.bass); }
      hp.set('hp', P.type === 4 ? 28 : 65, 0.6); h2.set('hp', 22, 0.6); pr.set('hs', 2600, 0.6, P.pres * 9 - 1); up = 0.35 + P.master * P.master * 4.4 * W[1]; soft = 1 - W[2] * 0.7; const x = 1 - P.mic;
      q1.set('hp', W[3], 1.1); q2.set('pk', W[3] * 1.35, 1.2, W[4]); q3.set('pk', W[5], 1.3, W[6] * (0.3 + 0.9 * x) - 1.5 * P.mic); q4.set('lp', W[7] * (0.55 + 0.6 * x), 0.9); q5.set('lp', W[7] * (0.7 + 0.6 * x), 0.7); hb.set('bp', hf, 28); out = L.amp(P.out); hw = P.howl * P.howl * 9; hd = sr * Math.max(1, Math.round((0.004 + 0.012 * P.room) * hf)) / hf;
      const want = L.clamp(Math.sqrt((eI + 1e-8) / (eO + 1e-8)), 0.02, 6); m += (want - m) * 0.01; hf += (440 * Math.pow(2, (P.note - 69) / 12) - hf) * 0.05; chl = P.type === 5 ? P.trem : 0;
    };
    return {
      stack: (p, t, md, b) => { const o = P.type; P.type = p; stack(t, md, b); P.type = o; return [B, A]; },
      set(o) { Object.assign(S, o); }, on(e) { if (e.n != null) { let k = e.n; while (k > 76) k -= 12; S.note = k; } }, msg: () => ({ sag: sg, v: vu.v, p: vu.p, trm }),
      render(oL, oR, from, to, iL, iR, kL, cv) {
        if (!aw.on(from, to, iL, iR)) { oL.fill(0, from, to); oR.fill(0, from, to); cv[0].fill(0, from, to); cv[1].fill(0, from, to); return; }
        for (let i = from; i < to; i++) {
          if ((n++ & 15) === 0) tick(); const xl = iL[i], xr = iR[i], x = (xl + xr) * 0.5; ph += P.rate / sr; if (ph > 1) ph -= 1; const s = 0.5 + 0.5 * L.sin(ph); trm = chl ? 1 : 1 - P.trem * s * 0.92; if (P.keyed) trm *= L.clamp(1 + kL[i], 0, 1.5);
          let v = hp.run(x); if (hw > 0.001) v += L.tanh(hb.run(D.get(hd)) * hw) * 0.5; const e = 1 - sg * P.sag * 0.72; v = tw[0].run(v * g, first); v = L.clamp(v, -6, 6); let y = B[0] * v + z[0]; z[0] = B[1] * v - A[1] * y + z[1]; z[1] = B[2] * v - A[2] * y + z[2]; z[2] = B[3] * v - A[3] * y;
          v = tw[1].run(y * 2.4, second); v = pr.run(h2.run(v)) * trm; const a = Math.abs(v) * up; sg += (Math.min(1, a * 0.42) - sg) * (a * 0.42 > sg ? 0.0012 : 0.00016); v = tw[2].run(v * e, power) * (0.55 + 0.45 * e); if (T) v = ir.run(v, 0.5);
          v = q5.run(q4.run(q3.run(q2.run(q1.run(v))))); if (W[8]) v -= C.get(0.0023 * sr) * W[8] * 0.25; C.put(v); D.put(v); eI += (x * x - eI) * 0.0001; eO += (v * v - eO) * 0.0001; v *= m; let l = v, r = v; if (chl) { const q = C.get((0.006 + 0.0028 * L.sin(ph)) * sr) * m; r = v * (1 - chl * 0.6) + q * chl; }
          if (P.room > 0.01) for (let k = 0; k < 5; k++) { const y = D.get(er[k][0] * (0.5 + P.room * 1.6) * sr) * er[k][1] * P.room * m; if (k & 1) l += y; else r += y; } l = l * out * P.mix + xl * (1 - P.mix); r = r * out * P.mix + xr * (1 - P.mix); if (l > 0.95 || l < -0.95) l = L.tanh(l); if (r > 0.95 || r < -0.95) r = L.tanh(r); oL[i] = l; oR[i] = r; vu.run(l); cv[0][i] = L.clamp(sg); cv[1][i] = 1 - 2 * s;
        }
      }
    };
  }`)();
  const NOTE = v => DSP.NOTE_NAMES[Math.round(v) % 12] + (Math.floor(Math.round(v) / 12) - 1);
  const COL = ['#ffb84a', '#8fd0ff', '#ffc94a', '#6ae0c8', '#6aa8ff', '#d8e0e8', '#ffcf8a'];
  function art(m, el) {
    let C = null, sg = 0; HW.screen(m, el, 126, (g, w, H, t) => {
      if (!C) C = core(Engine.ctx.sampleRate, S.Lm); const ty = m.v('type'), s = m.seen, c = COL[ty], lv = Math.min(1, (s.v || 0) * 3.5); sg += ((s.sag || 0) - sg) * 0.3; S.panel(g, w, H, '#16100b', '#070504');
      // the valves (or the heat sink), dimming as the supply sags
      const tint = ty === 1 || ty === 4 ? '90,140,255' : '255,140,50'; if (ty === 5) { for (let k = 0; k < 9; k++) { g.fillStyle = `rgb(${50 + lv * 120},${56 + lv * 30},62)`; g.fillRect(10 + k * 10, 12, 6, 62); } g.fillStyle = '#8a9098'; g.fillRect(10, 76, 86, 6); } else { const n = ty === 6 ? 1 : ty === 4 ? 4 : 3; for (let k = 0; k < n; k++) S.valve(g, 12 + k * (ty === 4 ? 23 : 30), k ? 14 : 24, ty === 4 ? 18 : 22, k ? 56 : 46, (0.35 + 0.65 * lv) * (1 - sg * m.v('sag') * 0.6), k ? tint : '255,150,60'); }
      g.fillStyle = '#ffffff12'; g.fillRect(10, 92, 88, 5); g.fillStyle = sg > 0.6 ? '#ff5a3c' : c; g.fillRect(10, 92, 88 * (1 - sg * m.v('sag') * 0.72), 5); S.text(g, 'SUPPLY', 10, 108, '#ffffff80', 9); S.mono(g, Math.round((ty === 5 ? 48 : ty === 6 ? 220 : 430) * (1 - sg * m.v('sag') * 0.4)) + ' V', 98, 108, c, 9, 'right');
      // the tone stack as it really is
      const x0 = 112, W2 = w - x0 - 106, h = H - 26, [B, A] = C.stack(ty, m.v('treb'), m.v('mids'), m.v('bass')), sr = Engine.ctx.sampleRate; g.fillStyle = '#ffffff07'; g.fillRect(x0, 8, W2, h); g.strokeStyle = '#ffffff16'; g.lineWidth = 0.8; for (const f of [100, 1000, 10000]) { const X = x0 + S.freqU(f) * W2; g.beginPath(); g.moveTo(X, 8); g.lineTo(X, 8 + h); g.stroke(); S.mono(g, f > 999 ? f / 1000 + 'k' : f, X + 2, 8 + h - 3, '#ffffff40', 7.5); }
      g.shadowColor = c; g.shadowBlur = 7; S.line(g, u => { const q = 6.28318 * 20 * Math.pow(1000, u) / sr; let nr = 0, ni = 0, dr = 1, di = 0; for (let k = 0; k < 4; k++) { nr += B[k] * Math.cos(k * q); ni -= B[k] * Math.sin(k * q); if (k) { dr += A[k] * Math.cos(k * q); di -= A[k] * Math.sin(k * q); } } return 1 + 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) + 1e-9) / 32; }, x0, 8, W2, h, c, 2, 70); g.shadowBlur = 0; S.text(g, 'TONE NETWORK', x0, H - 6, '#ffffff70', 9);
      // the speaker, its cone moving, and the microphone where you put it
      const cx = w - 52, cy = 54, R = 42, mv = (s.p || 0) * 3 * Math.sin(t * 60), q = g.createRadialGradient(cx, cy, 4, cx, cy, R); q.addColorStop(0, '#6a5a4a'); q.addColorStop(0.35, '#2c241d'); q.addColorStop(1, '#4a3d31'); g.fillStyle = q; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.strokeStyle = '#8a7a68'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#0005'; g.lineWidth = 1; for (let k = 0.45; k < 1; k += 0.12) { g.beginPath(); g.arc(cx, cy, R * k + mv * (1 - k), 0, 7); g.stroke(); } g.fillStyle = ty === 3 ? '#4a8ad8' : '#1a1512'; g.beginPath(); g.arc(cx, cy, R * 0.3 + mv, 0, 7); g.fill(); g.fillStyle = '#ffffff22'; g.beginPath(); g.arc(cx - 4, cy - 4, R * 0.13, 0, 7); g.fill();
      const mx = cx - R * 0.95 * m.v('mic'), my = cy + 3; g.fillStyle = '#d8dce0'; g.beginPath(); g.roundRect(mx - 5, my - 6, 10, 13, 4); g.fill(); g.fillStyle = '#3a3e44'; g.fillRect(mx - 3, my + 7, 6, 22); if (m.v('howl') > 0.05) S.text(g, 'HOWL ' + NOTE(m.v('note')), cx, H - 6, '#ff7a5a', 10, 'center'); else S.text(g, m.v('mic') < 0.25 ? 'ON THE CAP' : m.v('mic') < 0.65 ? 'ON THE CONE' : 'AT THE EDGE', cx, H - 6, '#ffffff80', 9, 'center');
    }).title = 'Valves and supply voltage, what the tone knobs really do together, and the microphone on the speaker';
  }
  S.define({
    kind: 'ValveAmp', name: 'Valve Amp', label: 'Valve Amp and speaker', prefix: 'amp', sub: 'heads and cabinets', width: 520, stripe: '#d8a040', types: TYPES, core, art, cls: 'eight',
    key: 'moves the volume of the power valves, before they distort: tremolo and ducking that change the dirt', cvs: [['SAG', 'how far the supply has dropped, as a voltage'], ['TREM', 'the tremolo as a voltage']],
    knobs: [['gain', 'Gain', { def: 0.45, fmt: F.pct }], ['bass', 'Bass', { def: 0.5, fmt: F.pct }], ['mids', 'Middle', { def: 0.5, fmt: F.pct }], ['treb', 'Treble', { def: 0.5, fmt: F.pct }], ['pres', 'Presence', { def: 0.4, fmt: F.pct }], ['master', 'Power', { def: 0.45, fmt: F.pct }], ['sag', 'Sag', { def: 0.4, fmt: F.pct }],
      ['trem', 'Tremolo', { def: 0, fmt: F.pct }], ['rate', 'Trem rate', { min: 0.3, max: 14, curve: 'exp', def: 0.72, fmt: F.hz }], ['mic', 'Mic place', { def: 0.35, fmt: F.pct }], ['room', 'Room', { def: 0.2, fmt: F.pct }], ['howl', 'Howl', { def: 0, fmt: F.pct }], ['note', 'Howl note', { min: 33, max: 76, def: 0.5, fmt: v => NOTE(v) }], ['out', 'Output', { min: -18, max: 12, def: 0.6, fmt: F.db }], ['mix', 'Mix', { def: 1, fmt: F.pct }]],
    setup: (m, h) => { m.inEvent('NOTE', e => h.ev({ t: e.time, n: e.midi ?? 55 }), 'the note the feedback sings when Howl is up'); },
    desc: 'amplifier and speaker, seven kinds (Type): Tweed 59, Blackface twin, Plexi hundred, Top boost thirty, Fridge bass 300, Solid state 120 (Tremolo is a stereo chorus), Kitchen radio. Gain, Bass, Middle, Treble (the real tone network), Presence, Power drives the output valves, Sag, Tremolo and Trem rate, Mic place (0 centre, bright; 1 edge, dark), Room, Howl is speaker feedback tuned by Howl note or the NOTE input, Output, Mix. KEY moves the volume of the power valves. Outs OUT, SAG and TREM (CV)'
  });
  return { core, TYPES };
})();
