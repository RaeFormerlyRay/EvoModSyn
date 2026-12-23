// studio.js: what the studio modules share (leveler, program EQ, preamp, multitrack, echo room, echo machine, rotary, valve
// amp, exciter, harmonizer, transient, meter bridge, parametric EQ and the Mix Desk). They are original designs that follow
// how well-known studio machines of the 1950s to the 80s work. No code was copied; the maths comes from published papers:
//   valves       N. Koren, "Improved vacuum tube models for SPICE simulations" (the load line is solved here, once per setting)
//   tape         Jiles-Atherton hysteresis as used by J. Chowdhury, "Real-time physical modelling for analog tape machines" (DAFx 2019)
//   springs      V. Valimaki, J. Parker, J. Abel, "Parametric spring reverberation effect" (JAES 2010)
//   tone stacks  D. Yeh, J. Smith, "Discretization of the '59 Fender Bassman tone stack" (DAFx 2006)
//   filters      R. Bristow-Johnson's cookbook, and A. Simper's trapezoidal state-variable filter
//   loudness     ITU-R BS.1770
'use strict';
const Studio = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module, TAU = Math.PI * 2;

  // ---------- building blocks for the cores (sent to the audio thread as text, on top of HW.Lib) ----------
  function Lib2(sr, L) {
    const PI = Math.PI;
    L.db = x => 20 * Math.log10(x < 1e-7 ? 1e-7 : x); L.amp = d => Math.pow(10, d / 20);
    L.co = t => 1 - Math.exp(-1 / Math.max(1, t * sr)); // one-pole coefficient for a time in seconds
    // P follows S: numbers glide so that knobs never zip. Names in `hard` jump. step() is called every 16 samples
    L.glide = (S, hard = [], t = 0.02) => { const P = { ...S }, ks = Object.keys(S).filter(k => typeof S[k] === 'number' && !hard.includes(k)), c = 1 - Math.exp(-16 / (t * sr)); P.step = () => { for (const k of ks) { const d = S[k] - P[k]; P[k] = d < 1e-6 && d > -1e-6 ? S[k] : P[k] + d * c; } for (const k of hard) P[k] = S[k]; }; return P; };
    // cookbook biquad; set() does nothing when nothing changed. Types: lp hp bp nt pk ls hs ap, and '6l' '6h' (one pole)
    L.Biquad = class {
      constructor() { this.z1 = this.z2 = 0; this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.k = ''; }
      set(t, f, q = 0.7071, g = 0) {
        f = L.clamp(f, 5, sr * 0.47); if (this.t === t && this.f === f && this.q === q && this.g === g) return this; this.t = t; this.f = f; this.q = q; this.g = g;
        const w = 2 * PI * f / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, g / 40); let b0, b1, b2, a0, a1, a2;
        if (t === '6l' || t === '6h') { const k = Math.tan(w / 2), n = 1 / (1 + k); this.b0 = t === '6l' ? k * n : n; this.b1 = t === '6l' ? k * n : -n; this.b2 = 0; this.a1 = (k - 1) * n; this.a2 = 0; return this; }
        if (t === 'pk') { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
        else if (t === 'ls' || t === 'hs') { const r = 2 * Math.sqrt(A) * al, m = t === 'ls' ? 1 : -1; b0 = A * ((A + 1) - m * (A - 1) * c + r); b1 = m * 2 * A * ((A - 1) - m * (A + 1) * c); b2 = A * ((A + 1) - m * (A - 1) * c - r); a0 = (A + 1) + m * (A - 1) * c + r; a1 = -m * 2 * ((A - 1) + m * (A + 1) * c); a2 = (A + 1) + m * (A - 1) * c - r; }
        else { a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; if (t === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (t === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else if (t === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (t === 'nt') { b0 = b2 = 1; b1 = -2 * c; } else { b0 = 1 - al; b1 = -2 * c; b2 = 1 + al; } }
        this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0; return this;
      }
      run(x) { const y = this.b0 * x + this.z1; this.z1 = this.b1 * x - this.a1 * y + this.z2; this.z2 = this.b2 * x - this.a2 * y; if (this.z1 < 1e-20 && this.z1 > -1e-20) this.z1 = 0; return y; }
      clear() { this.z1 = this.z2 = 0; }
    };
    L.pair = () => [new L.Biquad(), new L.Biquad()]; // left and right
    // first-order all-pass with a stretch of k samples: the piece springs and plates are made of
    L.AllPass = class { constructor(k, a) { this.b = new Float32Array(Math.max(1, k)); this.i = 0; this.a = a; } run(x) { const z = this.b[this.i], y = this.a * x + z; this.b[this.i] = x - this.a * y; if (++this.i >= this.b.length) this.i = 0; return y; } };
    // two samples for every one and back again, through half-band all-pass filters, so a shaper does not alias
    L.Twice = class {
      constructor() { this.u = new Float64Array(8); this.d = new Float64Array(8); }
      ap(s, i, x, a) { const y = a * (x - s[i + 1]) + s[i]; s[i] = x; s[i + 1] = y; return y; }
      run(x, f) {
        const u = this.u, d = this.d, p = this.ap(u, 2, this.ap(u, 0, x, 0.0798664262), 0.545353651), q = this.ap(u, 6, this.ap(u, 4, x, 0.283829345), 0.834411891);
        const a = f(p), b = f(q); return 0.5 * (this.ap(d, 2, this.ap(d, 0, b, 0.0798664262), 0.545353651) + this.ap(d, 6, this.ap(d, 4, a, 0.283829345), 0.834411891));
      }
    };
    // ---------- valves ----------
    L.TUBES = { ax7: [101.24, 1.267, 1002.9, 699.73, 300], at7: [60, 1.35, 460, 300, 300], au7: [21.5, 1.3, 1180, 84, 300], ef: [70, 1.35, 760, 500, 320], dj8: [28, 1.3, 330, 320, 300] };
    // output of one common-cathode stage for grid voltages -8..+4 V: solves the plate voltage on the load line, point by point
    L.stage = (name, { Bp = 280, Rp = 100e3, bias = -1.4, swing = 4 } = {}, N = 513) => {
      const [mu, ex, kg, kp, kvb] = L.TUBES[name], T = new Float32Array(N), ip = (vg, vp) => { if (vp <= 0) return 0; const e = vp / kp * Math.log1p(Math.exp(Math.min(60, kp * (1 / mu + vg / Math.sqrt(kvb + vp * vp))))); return e > 0 ? 2 * Math.pow(e, ex) / kg : 0; };
      const solve = vg => { if (vg > 0) vg = vg / (1 + vg * 2.4); let lo = 0, hi = Bp; for (let i = 0; i < 26; i++) { const v = (lo + hi) / 2; if (Bp - Rp * ip(vg, v) > v) lo = v; else hi = v; } return lo; }; // grid current holds the grid down above 0 V
      const v0 = solve(bias), k = (solve(bias - 0.02) - solve(bias + 0.02)) / 0.04; for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * swing; T[i] = (v0 - solve(bias + x)) / (k || 1); } /* turned the right way up again */ T.swing = swing; T.k = k; return T;
    };
    L.look = (T, x) => { const n = T.length - 1; let p = (x / T.swing + 1) * 0.5 * n; if (p <= 0) return T[0]; if (p >= n) return T[n]; const i = p | 0; return T[i] + (T[i + 1] - T[i]) * (p - i); };
    // transformer: the core saturates on low notes first. amt 0..1
    L.Iron = class { constructor() { this.lo = 0; this.c = L.lp1(90); this.dc = 0; } run(x, amt) { this.lo += (x - this.lo) * this.c; const f = this.lo * (1 + amt * 3), s = L.tanh(f) / (1 + amt * 3 * 0.55) + 0.06 * amt * this.lo * this.lo; const y = x + (s - this.lo) * amt; this.dc += (y - this.dc) * 0.0008; return y - this.dc; } };
    // ---------- tape ----------
    // Jiles-Atherton hysteresis, solved with a second-order Runge-Kutta step. H in, magnetisation out
    const LA = new Float64Array(1002), LD = new Float64Array(1002); for (let i = 0; i < 1002; i++) { const q = i / 50, c = q ? 1 / Math.tanh(q) : 0; LA[i] = q < 0.03 ? q / 3 : c - 1 / q; LD[i] = q < 0.03 ? 1 / 3 : 1 / (q * q) - c * c + 1; } // Langevin's curve and its slope
    L.Hyst = class {
      constructor() { this.M = 0; this.H = 0; this.dH = 0; this.set(0.5, 0.5, 0.5); }
      set(drive, sat, bias) { this.Ms = 0.5 + 1.5 * (1 - sat); this.a = this.Ms / (0.01 + 6 * drive); this.c = Math.max(0.03, Math.sqrt(bias) - 0.01); this.k = 0.47875; this.al = 0.0016; }
      f(M, H, dH) { let Q = (H + this.al * M) / this.a, q = Q < 0 ? -Q : Q; if (q > 19.9) q = 19.9; const p = q * 50, i = p | 0, t = p - i, la = LA[i] + (LA[i + 1] - LA[i]) * t, Ld = LD[i] + (LD[i + 1] - LD[i]) * t, Md = this.Ms * (Q < 0 ? -la : la) - M, d = dH >= 0 ? 1 : -1, c = this.c, x = c * this.Ms / this.a * Ld, t1 = (d > 0) === (Md > 0) ? (1 - c) * Md / ((1 - c) * d * this.k - this.al * Md) : 0; return dH * (t1 + x) / (1 - this.al * x); }
      run(H) { const dH = H - this.H, k1 = this.f(this.M, this.H, dH), k2 = this.f(this.M + k1 * 0.5, this.H + dH * 0.5, dH); let m = this.M + k2; if (!(m < 4 && m > -4)) m = 0; this.M = m; this.H = H; return m; }
    };
    // speed error of a transport: slow drift, wow once per capstan turn, flutter, and scrape. Returns -1..1 parts
    L.Transport = class { constructor() { this.a = L.rnd(); this.b = L.rnd(); this.c = L.rnd(); this.d = 0; this.n = 0; } run(rate = 1) { this.a += 0.63 * rate / sr; this.b += 6.9 * rate / sr; this.c += 11.3 * rate / sr; if ((this.n++ & 255) === 0) this.t = L.noise(); this.d += (this.t - this.d) * 0.00008; this.wow = 0.7 * L.sin(this.a) + 2.2 * this.d; this.flut = 0.6 * L.sin(this.b) + 0.4 * L.sin(this.c); } };
    // true while a module has something to do: input, or a tail of `sec` seconds after it
    L.Awake = class { constructor(sec) { this.n = 0; this.max = sec * sr; } on(a, b, ...bufs) { for (const x of bufs) for (let i = a; i < b; i += 4) if (x[i] > 1e-6 || x[i] < -1e-6) { this.n = 0; return true; } this.n += b - a; return this.n < this.max; } };
    // slow meter for the display
    L.Vu = class { constructor(t = 0.3) { this.v = 0; this.p = 0; this.c = L.co(t / 2.3); this.d = 1 - 1 / (sr * 0.4); } run(x) { const a = x < 0 ? -x : x; this.v += (a - this.v) * this.c; this.p = a > this.p ? a : this.p * this.d; } };
    return L;
  }

  // ---------- making a module ----------
  const F = { ...HW.F, db: v => (v > 0.05 ? '+' : '') + v.toFixed(1) + 'dB', ms: v => v < 1 ? v.toFixed(2) + 'ms' : v < 1000 ? (v < 10 ? v.toFixed(1) : Math.round(v)) + 'ms' : (v / 1000).toFixed(1) + 's', x: v => v.toFixed(2) + '×' };
  // spec: { kind, name, sub, width, stripe, types, core, key, cvs, more, knobs: [[key, label, options]], cls, art, setup, prefix, desc }
  function define(spec) {
    const make = id => {
      const m = new M(id, { name: spec.name, sub: spec.sub, width: spec.width, stripe: spec.stripe, family: 'fx' }), name = spec.kind.toLowerCase();
      const h = HW.host(m, name, spec.core, { input: true, key: spec.key || null, cvs: spec.cvs || null, more: Lib2 });
      m.types = spec.types; m.p('type', { label: 'Type', steps: spec.types.map(t => t.name), def: 0, apply: v => { h.send({ type: v }); spec.typed?.(m, v, h); } });
      for (const [k, label, o = {}] of spec.knobs) HW.knob(m, h, k, label, o);
      const words = spec.types.map(t => t.labels || {}), base = Object.fromEntries(spec.knobs.map(([k, l]) => [k, l]));
      m.onVariant = i => Variants.labels(m, { ...base, ...words[i] });
      spec.setup?.(m, h); m.outAudio('OUT', h.out, spec.out || 'the processed sound'); h.cv(); spec.after?.(m, h);
      m.layout = spec.layout || [{ custom: 'variant' }, { custom: name }, { k: spec.shown || spec.knobs.map(k => k[0]), cls: 'kgrid ' + (spec.cls || 'six') }, ...(spec.rest || [])];
      return m;
    };
    Mods.TYPES[spec.kind] = { label: spec.label || spec.name, desc: spec.desc, prefix: spec.prefix || spec.kind.toLowerCase(), make }; UI.customs[spec.kind.toLowerCase()] = spec.art; return make;
  }

  // ---------- drawing ----------
  const FONT = HW.FONT, cond = (px, w = 600) => `${w} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  // a picture that only changes when `key` does is painted once and copied after that
  function still(m, slot, key, w, h, paint) { const S = m._still || (m._still = {}), c = S[slot] || (S[slot] = {}); if (c.key !== key) { const s = Math.min(2, window.devicePixelRatio || 1); c.key = key; c.cv = document.createElement('canvas'); c.cv.width = Math.max(1, w * s); c.cv.height = Math.max(1, h * s); const g = c.cv.getContext('2d'); g.scale(s, s); paint(g, w, h); } return c.cv; }
  const FACES = {
    cream: ['#fbeec6', '#e6cf93', '#2a1d10', '#c4281c'], blue: ['#3aa0d8', '#0e4c80', '#eaf8ff', '#ff8a6a'], black: ['#26262a', '#0d0d0f', '#f0ece2', '#ff5a3c'], green: ['#c9e8b4', '#7fae74', '#10240f', '#a02818'], amber: ['#ffcf7a', '#e08a24', '#2c1503', '#8f1408'], grey: ['#e6e6e2', '#b9bab6', '#15161a', '#c4281c']
  };
  // a moving-coil meter. v: 0..1 along the scale; marks: [[position, label, red?]]
  function needle(m, slot, g, x, y, w, h, v, { face = 'cream', marks, title = '', lamp = 1 } = {}) {
    const [hi, lo, ink, red] = FACES[face], cx = w / 2, cy = h * 1.28, R = h * 1.02, a = u => -Math.PI / 2 + (u - 0.5) * 1.5 * Math.min(1, w / h * 0.62);
    g.drawImage(still(m, slot, [face, w, h, title].join(), w, h, (q) => {
      q.fillStyle = '#0a0908'; q.beginPath(); q.roundRect(0, 0, w, h, 5); q.fill(); q.beginPath(); q.roundRect(2.5, 2.5, w - 5, h - 5, 3.5); q.clip();
      const gr = q.createRadialGradient(cx, h * 0.95, 4, cx, h * 0.7, w * 0.7); gr.addColorStop(0, hi); gr.addColorStop(1, lo); q.fillStyle = gr; q.fillRect(0, 0, w, h);
      q.strokeStyle = ink; q.lineWidth = 1.2; q.beginPath(); q.arc(cx, cy, R, a(0), a(1)); q.stroke();
      const r0 = marks.find(k => k[2]); if (r0) { q.strokeStyle = red; q.lineWidth = 4; q.beginPath(); q.arc(cx, cy, R + 2.5, a(r0[0]), a(1)); q.stroke(); }
      q.textAlign = 'center'; q.textBaseline = 'middle'; q.font = cond(Math.max(8, h * 0.115));
      for (const [u, t, rd] of marks) { const c = Math.cos(a(u)), s = Math.sin(a(u)); q.strokeStyle = q.fillStyle = rd ? red : ink; q.lineWidth = t === '' ? 0.8 : 1.4; q.beginPath(); q.moveTo(cx + c * R, cy + s * R); q.lineTo(cx + c * (R + (t === '' ? 4 : 7)), cy + s * (R + (t === '' ? 4 : 7))); q.stroke(); if (t !== '') q.fillText(t, cx + c * (R + 13), cy + s * (R + 13)); }
      q.fillStyle = ink; q.font = cond(Math.max(9, h * 0.15)); q.fillText(title, cx, h * 0.66);
    }), x, y, w, h);
    g.save(); g.beginPath(); g.roundRect(x + 2.5, y + 2.5, w - 5, h - 5, 3.5); g.clip();
    const t = a(clamp(v, -0.03, 1.04)), c = Math.cos(t), s = Math.sin(t); g.lineCap = 'round';
    g.strokeStyle = '#0004'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x + cx + 3, y + cy + 3); g.lineTo(x + cx + c * (R + 3) + 3, y + cy + s * (R + 3) + 3); g.stroke();
    g.strokeStyle = face === 'black' ? '#ff5a3c' : '#17100a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + cx, y + cy); g.lineTo(x + cx + c * (R + 4), y + cy + s * (R + 4)); g.stroke();
    g.fillStyle = '#14100c'; g.beginPath(); g.arc(x + cx, y + h + 2, h * 0.11, 0, TAU); g.fill();
    if (lamp < 1) { g.fillStyle = `rgba(8,4,0,${0.5 * (1 - lamp)})`; g.fillRect(x, y, w, h); }
    const gl = g.createLinearGradient(x, y, x + w * 0.5, y + h); gl.addColorStop(0, '#ffffff40'); gl.addColorStop(0.35, '#ffffff0c'); gl.addColorStop(0.36, '#ffffff00'); g.fillStyle = gl; g.fillRect(x, y, w, h); g.restore();
  }
  const VU = [[0, '20'], [0.13, ''], [0.24, '10'], [0.36, '7'], [0.45, '5'], [0.57, '3'], [0.64, ''], [0.71, '0', 1], [0.8, '1', 1], [0.9, '2', 1], [1, '3', 1]], vu = db => { const a = Math.pow(10, clamp(db, -40, 6) / 20); return clamp(0.04 + (a - 0.1) * 0.745, 0, 1.05); };
  const GR = [[0, '20'], [0.2, '14'], [0.36, '10'], [0.5, '7'], [0.62, '5'], [0.76, '3'], [0.88, '1'], [1, '0']], gr = db => 1 - clamp(Math.pow(Math.min(24, Math.max(0, db)) / 20, 0.72), 0, 1.05);
  // a glowing valve: heat 0..1
  function valve(g, x, y, w, h, heat, tint = '255,140,50') {
    const c = x + w / 2; g.save(); const gl = g.createRadialGradient(c, y + h * 0.62, 1, c, y + h * 0.55, h * 0.75); gl.addColorStop(0, `rgba(${tint},${0.18 + 0.55 * heat})`); gl.addColorStop(1, `rgba(${tint},0)`); g.fillStyle = gl; g.fillRect(x - w * 0.7, y - h * 0.2, w * 2.4, h * 1.4);
    g.beginPath(); g.moveTo(x + w * 0.1, y + h); g.lineTo(x, y + h * 0.3); g.quadraticCurveTo(x, y + h * 0.1, c - w * 0.08, y + h * 0.05); g.lineTo(c, y - h * 0.02); g.lineTo(c + w * 0.08, y + h * 0.05); g.quadraticCurveTo(x + w, y + h * 0.1, x + w, y + h * 0.3); g.lineTo(x + w * 0.9, y + h); g.closePath(); g.fillStyle = '#ffffff10'; g.fill(); g.strokeStyle = '#ffffff55'; g.lineWidth = 0.9; g.stroke();
    g.fillStyle = '#5c5f63'; g.fillRect(x + w * 0.22, y + h * 0.28, w * 0.56, h * 0.5); g.fillStyle = '#3a3c40'; g.fillRect(x + w * 0.42, y + h * 0.28, w * 0.16, h * 0.5); g.fillStyle = '#8f9296'; g.fillRect(x + w * 0.14, y + h * 0.25, w * 0.72, 1.6); g.fillRect(x + w * 0.14, y + h * 0.79, w * 0.72, 1.6);
    g.fillStyle = `rgba(255,${Math.round(120 + 90 * heat)},${Math.round(40 + 70 * heat)},${0.55 + 0.45 * heat})`; g.shadowColor = `rgb(${tint})`; g.shadowBlur = 5 + 10 * heat; g.fillRect(c - 1.1, y + h * 0.22, 2.2, h * 0.62); g.fillRect(x + w * 0.24, y + h * 0.84, w * 0.52, 1.8); g.shadowBlur = 0;
    g.fillStyle = '#1b1512'; g.fillRect(x + w * 0.05, y + h, w * 0.9, 4); g.strokeStyle = '#ffffff50'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + w * 0.16, y + h * 0.3); g.lineTo(x + w * 0.2, y + h * 0.85); g.stroke(); g.restore();
  }
  const panel = (g, w, h, a = '#0c0a08', b = '#050404') => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w, h); };
  const text = (g, s, x, y, c, px = 10, al = 'left', w = 600) => { g.font = cond(px, w); g.fillStyle = c; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); g.textAlign = 'left'; };
  const mono = (g, s, x, y, c, px = 9, al = 'left') => { g.font = `${px}px ${FONT}`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(s, x, y); g.textAlign = 'left'; };
  const line = (g, f, x, y, w, h, c, lw = 1.5, n = 96) => { g.strokeStyle = c; g.lineWidth = lw; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= n; i++) { const v = f(i / n), X = x + i / n * w, Y = y + h - clamp(v) * h; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.stroke(); };
  // the spectrum of a node as smooth points on a log scale, 20 Hz to 20 kHz: returns f(u) in dB
  function spectrum(m, node, slot = 'sp') {
    const S = m['_' + slot] || (m['_' + slot] = {}); if (!S.an) { S.an = ctx.createAnalyser(); S.an.fftSize = 4096; S.an.smoothingTimeConstant = 0.78; node.connect(S.an); S.an.connect(E.layers[m.layer || 0].sink); S.b = new Float32Array(2048); S.sr = ctx.sampleRate / 4096; }
    S.an.getFloatFrequencyData(S.b); return u => { const f = 20 * Math.pow(1000, u), a = f / S.sr, z = f * 1.06 / S.sr; let v = -140; if (z - a < 1.5) { const i = Math.floor(a), t = a - i; v = S.b[i] * (1 - t) + S.b[i + 1] * t; } else for (let i = Math.floor(a); i <= z && i < 2048; i++) if (S.b[i] > v) v = S.b[i]; return v > -140 ? v : -140; };
  }
  const freqU = f => Math.log(f / 20) / Math.log(1000);
  // gain in dB of a list of cookbook sections at frequency f (for drawing curves)
  const Lm = Lib2(ctx.sampleRate, HW.Lib(ctx.sampleRate));
  const resp = (q, f) => { const w = TAU * f / ctx.sampleRate, c = Math.cos(w), s = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w), nr = q.b0 + q.b1 * c + q.b2 * c2, ni = q.b1 * s + q.b2 * s2, dr = 1 + q.a1 * c + q.a2 * c2, di = q.a1 * s + q.a2 * s2; return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) + 1e-12); };

  return { Lib2, Lm, define, F, FACES, still, needle, VU, vu, GR, gr, valve, panel, text, mono, line, spectrum, freqU, resp, cond, FONT };
})();
