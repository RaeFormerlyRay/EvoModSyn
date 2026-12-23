// parts.js: the workshop. Small modules that each do one job (an oscillator, a filter, an amplifier, an envelope), to build
// sounds from nothing. This file is their shared engine; what each one does is in partosc.js, partstrange.js, partfilter.js,
// partshape.js and partmod.js, how they look in partplates.js and partscreens.js.
//
//  * A part's sound is a class (its "core") that runs on the audio thread. One object is made for every channel it plays.
//  * Cables between parts carry up to eight voices, and each voice in stereo when a part spreads its sound. A filter or an
//    amplifier simply works on as many channels as reach it, so a chord played by one VCO stays a chord all the way. Any
//    other module gets the voices already added together.
//  * Every knob is an AudioParam, so a cable on a knob works at audio rate. Knobs in the list `fast` are read for every
//    sample, the others every sixteen.
//  * A gate input takes clocks and notes, and also any signal: it opens above +0.3 and closes below +0.15.
//  * The same core can be run on the page with Parts.probe(), which is how the screens draw true curves.
//
// Pitch as a voltage follows the sequencers: 0 is C3 (MIDI 48) and 1.0 is three octaves up.
'use strict';
const Parts = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, VMAX = 8, CH = 16, KINDS = {};

  // ---------- what the cores share (sent to the audio thread as text, so nothing from outside may be used) ----------
  function Kit(sr, base) {
    const L = base(sr), PI = Math.PI, X = new Float64Array(4097); for (let i = 0; i < 4097; i++) X[i] = Math.pow(2, i / 4096);
    L.exp2 = x => { if (x > 20) x = 20; else if (x < -30) return 0; const f = Math.floor(x), r = (x - f) * 4096, i = r | 0, y = X[i] + (X[i + 1] - X[i]) * (r - i); return f >= 0 ? y * (1 << f) : y / (1 << -f); };
    L.note = m => 440 * L.exp2((m - 69) / 12);
    // tan(pi f / sr), good to 0.1% below a fifth of the rate and kept in range above it
    L.tan = (f, r = sr) => { let x = PI * f / r; if (x > 1.4) x = 1.4; else if (x < 0.0005) x = 0.0005; const q = x * x; return x * (945 - 105 * q + q * q) / (945 - 420 * q + 15 * q * q); };
    L.co = tc => tc > 0 ? 1 - Math.exp(-1 / (tc * sr)) : 1;
    L.mix = (a, b, t) => a + (b - a) * t;
    L.asym = (x, b) => L.tanh(x + b) - L.tanh(b); // a clipper that leans to one side
    L.hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
    // the two halves of a smoothed step, for corners that fall between samples (t: how long ago it happened, 0..1)
    L.now = t => 0.5 * t * t; L.next = t => -0.5 * (1 - t) * (1 - t);
    // the five straight pieces of the Buchla 259 timbre circuit (Esqueda, Pöntynen, Parker, Bilbao, DAFx-17)
    L.timbre = x => { const s = x < 0 ? -1 : 1, a = x * s; return s * (5 * a - (a > 0.6 ? 12 * (0.8333 * a - 0.5) : 0) - (a > 2.994 ? 27.777 * (0.3768 * a - 1.1281) : 0) - (a > 5.46 ? 21.428 * (0.2829 * a - 1.5446) : 0) + (a > 1.8 ? 17.647 * (0.5743 * a - 1.0338) : 0) + (a > 4.08 ? 36.363 * (0.2673 * a - 1.0907) : 0)); };
    // Lambert W for x >= 0, used by the diode folders (Esqueda et al., Applied Sciences 2017)
    L.lambert = x => { let w = x < 1 ? x * (1 - x * 0.6) : Math.log(x) - Math.log(Math.log(x) + 1); if (w < 0) w = 0; for (let i = 0; i < 3; i++) { const e = Math.exp(w), p = w * e - x; w -= p / (e * (w + 1)); } return w; };
    // a slow wander between -1 and 1
    L.Wander = class { constructor(hz, seed) { this.a = this.b = 0; this.x = seed == null ? L.rnd() : seed; this.d = hz / sr; this.b = L.noise(); } next(n = 1) { this.x += this.d * n; if (this.x >= 1) { this.x -= 1; this.a = this.b; this.b = L.noise(); } const t = this.x; return this.a + (this.b - this.a) * t * t * (3 - 2 * t); } };
    L.Pink = class { constructor() { this.p = new Float64Array(7); } next() { const p = this.p, w = L.noise(); p[0] = 0.99886 * p[0] + w * 0.0555179; p[1] = 0.99332 * p[1] + w * 0.0750759; p[2] = 0.969 * p[2] + w * 0.153852; p[3] = 0.8665 * p[3] + w * 0.3104856; p[4] = 0.55 * p[4] + w * 0.5329522; p[5] = -0.7616 * p[5] - w * 0.016898; const y = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + w * 0.5362; p[6] = w * 0.115926; return y * 0.16; } };
    // a pair of all-pass chains 90 degrees apart (Olli Niemitalo's coefficients), for shifting frequencies
    L.Hilbert = class {
      constructor() { this.s = new Float64Array(34); this.d = 0; }
      run(x) { const A = [0.4794008655, 0.8762184935, 0.976597589, 0.9974992559], B = [0.1617584983, 0.7330289323, 0.9453497003, 0.9905991566], s = this.s; let u = x, v = x; for (let k = 0; k < 4; k++) { const i = k * 4, y = A[k] * (u + s[i + 3]) - s[i + 1]; s[i + 1] = s[i]; s[i] = u; s[i + 3] = s[i + 2]; s[i + 2] = y; u = y; const j = 16 + i, z = B[k] * (v + s[j + 3]) - s[j + 1]; s[j + 1] = s[j]; s[j] = v; s[j + 3] = s[j + 2]; s[j + 2] = z; v = z; } this.re = this.d; this.d = u; this.im = v; }
    };
    // ---- filter cells. They run at twice the rate (call run() twice per sample), solve their feedback without a delay
    // (Zavalishin's topology-preserving transform) and clip where the circuit does. Levels inside are about ±1.
    const R2 = sr * 2, cap = (f, top) => f < 8 ? 8 : f > top ? top : f;
    // four one-poles in a row. k is 0..4 (it sings at 4). ota > 0 clips every stage (Roland, Curtis), 0 only the input (Moog).
    // The taps p0..p4 are left for pole mixing: high-pass, notch and the rest are sums of them
    L.Lad = class {
      constructor() { this.a = this.b = this.c = this.d = 0; this.p0 = this.p1 = this.p2 = this.p3 = this.p4 = 0; this.k = 0; this.ota = 0; this.bias = 0; this.set(1000, 0); }
      set(f, k) { const g = L.tan(cap(f, R2 * 0.4), R2); this.h = 1 / (1 + g); this.G = g * this.h; this.k = k; }
      run(x) {
        const G = this.G, h = this.h, k = this.k, S = (((this.a * G + this.b) * G + this.c) * G + this.d) * h, G4 = G * G * G * G; let u = x - k * (G4 * x + S) / (1 + k * G4); u = this.bias ? L.tanh(u + this.bias) - L.tanh(this.bias) : L.tanh(u); this.p0 = u; let v; const o = this.ota;
        if (o > 0) { v = L.tanh((u - this.a) * o) * G / o; u = v + this.a; this.a = u + v; this.p1 = u; v = L.tanh((u - this.b) * o) * G / o; u = v + this.b; this.b = u + v; this.p2 = u; v = L.tanh((u - this.c) * o) * G / o; u = v + this.c; this.c = u + v; this.p3 = u; v = L.tanh((u - this.d) * o) * G / o; u = v + this.d; this.d = u + v; }
        else { v = (u - this.a) * G; u = v + this.a; this.a = u + v; this.p1 = u; v = (u - this.b) * G; u = v + this.b; this.b = u + v; this.p2 = u; v = (u - this.c) * G; u = v + this.c; this.c = u + v; this.p3 = u; v = (u - this.d) * G; u = v + this.d; this.d = u + v; }
        return this.p4 = u;
      }
    };
    // Sallen-Key with the clipper in the loop, as in the Korg-35 (after Will Pirkle's model, by way of Faust's vaeffects). k 0..2.2
    L.K35 = class {
      constructor(hp) { this.hp = hp; this.a = this.b = this.c = 0; this.set(1000, 0); this.clip = 1; }
      set(f, k) { const g = L.tan(cap(f, R2 * 0.4), R2); this.h = 1 / (1 + g); this.G = g * this.h; this.k = k < 0.01 ? 0.01 : k; this.al = 1 / (1 - k * this.G + k * this.G * this.G); }
      run(x) {
        const G = this.G, h = this.h, k = this.k, c = this.clip;
        if (!this.hp) { let v = (x - this.a) * G, y = v + this.a; this.a = y + v; let u = this.al * (y + this.c * (k - k * G) * h - this.b * h); u = L.tanh(u * c) / c; v = (u - this.c) * G; const l = v + this.c; this.c = l + v; v = (k * l - this.b) * G; this.b += 2 * v; this.bp = u - l; return l; }
        let v = (x - this.a) * G; const lo = v + this.a; this.a = lo + v; const y1 = x - lo; let u = this.al * (y1 + this.c * h - this.b * G * h); const y = L.tanh(k * u * c) / c; v = (y - this.b) * G; const l = v + this.b; this.b = l + v; v = (y - l - this.c) * G; this.c += 2 * v; this.bp = l; return y / k;
      }
    };
    // the TB-303's diode ladder (Open303's TeeBeeFilter by Robin Schmidt, MIT). r 0..1.1
    L.Acid = class {
      constructor() { this.a = this.b = this.c = this.d = this.x1 = this.y1 = 0; this.set(500, 0); this.hc = Math.exp(-2 * PI * 45 / R2); }
      set(f, r) { const w = cap(f, 16000) / R2 * 0.70710678 * 1, x = w, s = (1 - Math.exp(-3 * (r > 1 ? 1 : r))) / (1 - Math.exp(-3)) * (r > 1 ? r : 1); this.B = (0.00045522346 + 6.192218867 * x) / (1 + 12.358354 * x + 4.4156345 * x * x); let k = x * (x * (x * (x * (x * (x + 7198.69969) - 5837.79171) - 476.47308) + 614.95611) + 213.87126) + 16.998792; const g = (k / 17 - 1) * s + 1; this.g = g * (1 + s); this.k = k * s * 1.12; }
      run(x) { const fb = this.k * this.shape(this.d), y = 0.5 * (1 + this.hc) * (fb - this.x1) + this.hc * this.y1; this.x1 = fb; this.y1 = y; const u = x - y, B = this.B; this.a += 2 * B * (u - this.a + this.b); this.b += B * (this.a - 2 * this.b + this.c); this.c += B * (this.b - 2 * this.c + this.d); this.d += B * (this.c - 2 * this.d); return 2 * this.g * this.d; }
      shape(x) { const q = x > 1.4 ? 1.4 : x < -1.4 ? -1.4 : x; return q - q * q * q / 6; }
    };
    // two integrators with everything on offer (lp, bp, hp). q 0.4..40, soft: how early the resonance is held back
    L.Sv = class {
      constructor() { this.a = this.b = this.lp = this.bp = this.hp = 0; this.soft = 0.3; this.set(1000, 1); }
      set(f, q) { this.g = L.tan(cap(f, R2 * 0.4), R2); this.k = 1 / q; }
      run(x) { const g = this.g, k = this.k + this.soft * this.bp * this.bp, hp = (x - (g + k) * this.a - this.b) / (1 + g * (g + k)), bp = g * hp + this.a, lp = g * bp + this.b; this.a = g * hp + bp; this.b = g * bp + lp; if (this.a > 4) this.a = 4; else if (this.a < -4) this.a = -4; this.hp = hp; this.bp = bp; return this.lp = lp; }
    };
    // how the cutoff is worked out in every filter: knob, note, voltage (seven octaves) and FM
    L.cutoff = (f, note, key, cv, amt) => f * L.exp2((note - 60) / 12 * key + (cv || 0) * amt * 7);
    return L;
  }

  // ---------- one part on the audio thread: channels, events, gates, outputs ----------
  function Runner(def, Core, sr, L) {
    const { ins, gates, outs, pars, fast } = def, chans = [], q = [], S = {}, V = {}, I = {}, O = {}, inv = {}, ist = {}; for (const k of pars) V[k] = 0; for (const [k] of ins) { inv[k] = 1; ist[k] = 0; I[k] = null; }
    // two: the inputs that carry left and right. on: the inputs with a cable in them
    let nv = 1, st = 0, run = 0, AA = [], lead = 0, seen = 0, two = 0, on = null; const none0 = [], arr = pars.filter(k => !fast.includes(k)), spare = outs.map(() => new Float32Array(128));
    const chan = c => chans[c] || (chans[c] = { core: new Core({ v: st ? c >> 1 : c, side: st ? (c & 1 ? 1 : -1) : 0, sr }), hi: {}, id: {} });
    const send = (c, e) => { const h = chan(c); if (e.off) { if (h.id[e.port] !== e.id) return; e = { ...e, on: 0 }; } else if (e.on) h.id[e.port] = e.id; h.core.ev?.(e.port, e, S); };
    const fire = e => { if (e.voice != null) lead = e.voice % nv; for (let c = 0; c < nv * (st + 1); c++) if (e.voice == null || (st ? c >> 1 : c) === e.voice % nv) send(c, e); };
    return {
      S, take(d) {
        if (d.set) { Object.assign(S, d.set); for (const h of chans) h?.core.set?.(S); }
        if (d.ev) { let i = q.length; while (i > 0 && q[i - 1].t > d.ev.t) i--; q.splice(i, 0, d.ev); if (q.length > 600) q.shift(); }
        if (d.shape) { const x = d.shape; if (x.st !== st) chans.length = 0; nv = x.nv; st = x.st; Object.assign(inv, x.inv); Object.assign(ist, x.ist); on = x.inv; chans.length = Math.min(chans.length, nv * (st + 1)); lead %= nv; }
        if (d.run != null) { run = d.run; if (!run) chans.length = 0; }
        if (d.hush) q.length = 0;
      },
      msg() { const h = chans[st ? lead * 2 : lead], x = h?.core.msg ? h.core.msg() : {}; x.two = two; return x; }, // two: which inputs carry left and right
      on() { return run; },
      process(A, B, P, n, t0) {
        if (!run) { while (q.length && q[0].t < t0) q.shift(); return; }
        if (on) { for (let k = 0; k < A.length; k++) AA[k] = on[ins[k]?.[0]] ? A[k] : none0; A = AA; }
        S.now = t0; const N = nv * (st + 1), t1 = t0 + n / sr, now = []; for (const [, k] of ins) { if (A[k]?.length > 1) two |= 1 << k; else if (!A[k]?.length) two &= ~(1 << k); } while (q.length && q[0].t < t1) { const e = q.shift(); now.push([Math.max(0, Math.min(n - 1, Math.round((e.t - t0) * sr))), -1, e]); }
        for (const [name, k] of gates) { const src = A[k]; if (!src || !src.length) { if (seen & (1 << k)) { seen &= ~(1 << k); for (let c = 0; c < N; c++) if (chan(c).hi[name]) { chan(c).hi[name] = 0; now.push([0, c, { port: name, on: 0 }]); } } continue; }
          seen |= 1 << k; for (let c = 0; c < N; c++) { const v = st ? c >> 1 : c, x = src[Math.min(src.length - 1, inv[name] < 2 ? 0 : ist[name] ? v * 2 : v)], h = chan(c); let on = h.hi[name] || 0; for (let i = 0; i < n; i++) if (on ? x[i] < 0.15 : x[i] > 0.3) { on = on ? 0 : 1; now.push([i, c, { port: name, on, vel: 0.8, id: 'sig' }]); } h.hi[name] = on; } }
        if (now.length > 1) now.sort((a, b) => a[0] - b[0]);
        const moving = []; for (const k of arr) { const x = P[k]; V[k] = x[0]; if (x.length > 1) moving.push(k); } for (const k of fast) V[k] = P[k][0];
        let a = 0, e = 0;
        while (a < n) {
          while (e < now.length && now[e][0] <= a) { const [, c, x] = now[e++]; if (c < 0) fire(x); else send(c, x); }
          let b = Math.min(n, (a | 15) + 1); if (e < now.length && now[e][0] < b) b = now[e][0]; if (a) for (const k of moving) V[k] = P[k][a]; if (a) for (const k of fast) if (P[k].length > 1) V[k] = P[k][a];
          for (let c = 0; c < N; c++) {
            const v = st ? c >> 1 : c; for (const [name, k] of ins) { const x = A[k]; I[name] = !x || !x.length ? null : x[Math.min(x.length - 1, ist[name] ? (inv[name] < 2 ? 0 : v * 2) + (st ? c & 1 : 0) : inv[name] < 2 ? 0 : v)]; }
            for (let j = 0; j < outs.length; j++) O[outs[j][0]] = B[j * 2][c] || spare[j]; chan(c).core.run(I, O, V, P, S, a, b);
          }
          a = b;
        }
        const g = Math.pow(nv, -0.3); // a chord is a little louder than one note, never as loud as it adds up to
        for (let j = 0; j < outs.length; j++) {
          const poly = B[j * 2], [l, r] = B[j * 2 + 1], cv = outs[j][1] === 'cv';
          for (let c = 0; c < N; c++) { const x = poly[c]; let bad = false; for (let i = 0; i < n; i++) if (!(x[i] < 9 && x[i] > -9)) { x[i] = 0; bad = true; } if (bad) chans[c] = undefined; }
          if (cv) { const x = poly[st ? lead * 2 : lead]; l.set(x); r?.set(x); continue; }
          for (let c = 0; c < N; c++) { const x = poly[c]; if (!st) { for (let i = 0; i < n; i++) l[i] += x[i] * g; } else { const y = c & 1 ? r || l : l; for (let i = 0; i < n; i++) y[i] += x[i] * g; } }
          if (!st && r) r.set(l);
        }
      }
    };
  }

  // ---------- loading all cores at once ----------
  const slim = D => ({ ins: D.sig.map((x, i) => [x[0], i]), gates: D.sig.map((x, i) => [x[0], i, x[1]]).filter(x => x[2] === 'gate').map(x => [x[0], x[1]]), outs: D.outs.map(o => [o[0], o[1]]), pars: D.pars, fast: D.fast || [] });
  let ready = null;
  const load = () => ready || (ready = (async () => {
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
    const src = `const lib=${HW.Lib},kit=${Kit},runner=${Runner},L=kit(sampleRate,lib);
      const part=(name,def,core)=>{const C=core(L);registerProcessor('part-'+name,class extends AudioWorkletProcessor{
        static get parameterDescriptors(){return def.pars.map(k=>({name:k,defaultValue:0,automationRate:'a-rate'}));}
        constructor(o){super();this.r=runner(def,C,sampleRate,L);this.n=0;this.port.onmessage=e=>{if(e.data.end)this.end=1;else this.r.take(e.data);};}
        process(a,b,p){if(this.end)return false;try{this.r.process(a,b,p,b[0][0].length,currentTime);}catch(e){if(!this.bad){this.bad=1;this.port.postMessage({bad:String(e&&e.stack||e)});}}if(++this.n%12===0&&this.r.on())this.port.postMessage(this.r.msg());return true;}});};
      ${Object.entries(KINDS).map(([k, D]) => `part(${JSON.stringify(k)},${JSON.stringify(slim(D))},${D.core});`).join('\n')}`;
    try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' }))); return true; } catch (e) { console.warn('Parts: no worklet here, using a ScriptProcessor', e); return false; }
  })());

  // ---------- the same cores on the page, for drawing ----------
  const kits = {}, made = {};
  const kitAt = sr => kits[sr] || (kits[sr] = Kit(sr, HW.Lib));
  // Parts.probe('LowPass', { S, V, n, sr, feed(i) → { IN: x }, before(core) }) runs one channel and returns its outputs
  function probe(kind, { S = {}, V = {}, n = 512, sr = 48000, feed, before, events = [], side = 0 }) {
    const D = KINDS[kind], key = kind + sr, C = made[key] || (made[key] = D.core(kitAt(sr))), core = new C({ v: 0, side, sr }), I = {}, O = {}, P = {}, all = {};
    for (const [k] of D.sig) I[k] = null; for (const k of D.pars) P[k] = new Float32Array([V[k] ?? 0]); for (const [k] of D.outs) { all[k] = new Float32Array(n); O[k] = new Float32Array(16); } core.set?.(S); before?.(core);
    const bufs = {}; for (let a = 0; a < n; a += 16) { const m = Math.min(16, n - a); for (const e of events) if (e.at >= a && e.at < a + 16) core.ev?.(e.port, { vel: 0.8, id: 1, ...e }, S); if (feed) for (let i = 0; i < m; i++) { const f = feed(a + i); for (const k in f) { (bufs[k] || (bufs[k] = new Float32Array(16)))[i] = f[k]; I[k] = bufs[k]; } } core.run(I, O, { ...V }, P, S, 0, m); for (const k in all) all[k].set(m < 16 ? O[k].subarray(0, m) : O[k], a); }
    return all;
  }
  // the settings of a module as its core sees them, with the knobs where the cables have pushed them
  const state = m => { const V = {}; for (const k of m.part.pars) { const p = m.params[k]; V[k] = m.part.real(k, p.value); } return { S: { ...m.sent }, V }; };

  // ---------- voices ----------
  // Every note of a phrase gets the next number, and parts take it modulo their number of voices. Parts fed by the same
  // sequencer see the same event and so give a note to the same voice.
  const given = new WeakMap(); let count = 0;
  const voiceOf = ev => { let v = given.get(ev); if (v == null) { v = count; count += ev.midis?.length || 1; if (count > 1e6) count = 0; given.set(ev, v); } return v; };
  const partOf = id => { const m = E.mods[id]; return m?.part ? m : null; };
  function shapeOf(m, deep = 0) { // how many voices a module plays and whether it is in stereo
    if (deep > 9) return { nv: 1, st: 0, inv: {}, ist: {} };
    if (m.D.solo) { const w = m.D.wide?.(m) ? 1 : 0, inv = {}, ist = {}; for (const k of m.sigIx.keys()) { inv[k] = 1; ist[k] = 1; } return { nv: 1, st: w, inv, ist }; } // gets the voices already added up, left and right
    let nv = m.params.voices ? +m.params.voices.choice : 0, st = m.D.wide?.(m) ? 1 : 0; const inv = {}, ist = {}, own = !!nv;
    for (const c of E.cables) {
      if (c.to.mod !== m.id || c.to.port[0] === '@') continue; const src = partOf(c.from.mod), jack = m.ins[c.to.port];
      if (jack.kind === 'ev' && !own) { for (const o of E.cables) if (o.from.mod === c.from.mod && o.from.port === c.from.port && o.to.mod !== m.id) { const x = partOf(o.to.mod); if (x?.params.voices && x.ins[o.to.port].note) nv = Math.max(nv, +x.params.voices.choice); } }
      if (!m.sigIx.has(c.to.port)) continue; if (!src) { inv[c.to.port] = 1; ist[c.to.port] = 1; if (!jack.side && m.stereoIn?.has(c.to.port)) st = 1; continue; } const s = shapeOf(src, deep + 1); inv[c.to.port] = s.nv; ist[c.to.port] = s.st; if (!own) nv = Math.max(nv, s.nv); if (src.outs[c.from.port].jt === 'audio' && !jack.side) st = st || s.st;
    }
    return { nv: clamp(nv || 1, 1, VMAX), st, inv, ist };
  }

  // ---------- a part as a module ----------
  // D: { name, sub, width, family, stripe, ins: [[name, kind, words]], outs: [[name, 'audio' | 'cv', words]], knobs: [[key, options]],
  //      types: [{ name, style, sub, labels }], core, fast, wide(m), solo, screen }
  // input kinds: audio, cv, gate (takes anything), note (events), clock (events)
  function add(kind, D) {
    D.kind = kind; D.sig = D.ins.filter(x => ['audio', 'cv', 'gate'].includes(x[1])); D.pars = D.knobs.filter(([, o]) => !o.steps && !o.data).map(x => x[0]); KINDS[kind] = D;
    D.prefix = D.prefix || kind.toLowerCase(); Mods.TYPES[kind] = { label: D.label, desc: D.desc, prefix: D.prefix, make: id => make(kind, id) };
  }
  function make(kind, id) {
    const D = KINDS[kind], m = new E.Module(id, { name: D.name, sub: D.sub, width: D.width, stripe: D.stripe || '#e8c98a', family: D.family });
    m.D = D; m.sent = {}; m.seen = {}; m.sigIx = new Map(D.sig.map((x, i) => [x[0], i])); m.types = D.types.map(t => ({ ...t, sub: t.sub || D.sub, title: t.title || D.name, ...PartPlates.dress(t.style) }));
    let node = null, sp = null, fall = null, dead = false, wait = [], pend = null, run = -1, shape = '', wide = 0;
    const post = d => { if (dead) return; if (node) node.port.postMessage(d); else if (fall) fall.take(d); else wait.push(d); };
    const flush = () => { if (pend) { const p = pend; pend = null; post({ set: p }); } };
    m.send = o => { Object.assign(m.sent, o); if (!pend) { pend = {}; queueMicrotask(flush); } Object.assign(pend, o); };
    // ---- jacks
    const gi = {}, late = [];
    const event = (name, h, desc, extra) => { const take = ev => { const was = E.evT; E.evT = ev.time; try { if (E.replaying && ev.kind !== 'tick' && ev.time < ctx.currentTime - 0.04) return; h(ev); } finally { E.evT = was; } }; m.ins[name] = { kind: 'ev', jt: 'ev', mod: m, port: name, desc, handler: take, ...extra }; };
    const gate = (port, ev, voice) => { flush(); const dur = ev.dur > 0 ? (ev.kind === 'tick' ? ev.dur / 2 : ev.dur) : 0.012, e = { port, on: 1, vel: ev.vel ?? 0.8, acc: ev.acc ? 1 : 0, slide: ev.slide ? 1 : 0, id: Math.random(), dur }; if (voice != null) e.voice = voice; if (ev.midi != null) e.midi = ev.midi; if (ev.step != null) e.step = ev.step; post({ ev: { ...e, t: ev.time } }); post({ ev: { port, off: 1, id: e.id, voice: e.voice, t: ev.time + dur } }); };
    for (const [name, k, desc] of D.ins) {
      if (k === 'note') event(name, ev => { const v = voiceOf(ev), nv = shapeOf(m).nv; if (ev.midis && nv > 1) ev.midis.forEach((midi, i) => gate(name, { ...ev, midi }, v + i)); else gate(name, ev, nv > 1 ? v : 0); }, desc, { note: true });
      else if (k === 'clock') event(name, ev => gate(name, ev), desc);
      else { const g = gi[name] = ctx.createGain(); g.channelInterpretation = 'discrete';
        if (k === 'gate') { event(name, ev => gate(name, ev, ev.midi != null && shapeOf(m).nv > 1 ? voiceOf(ev) : null), desc, { kind: 'any', node: g, poly: !D.solo, gateIn: true }); }
        else m.ins[name] = { kind: 'sig', jt: k, node: g, desc, poly: !D.solo, side: k === 'cv' }; }
    }
    const go = D.outs.map(([name, k, desc, delay]) => { const sum = ctx.createGain(), poly = delay ? ctx.createDelay(0.1) : ctx.createGain(); let node = sum; if (delay) { poly.delayTime.value = 0.003; node = ctx.createDelay(0.1); node.delayTime.value = 0.003; sum.connect(node); } poly.channelInterpretation = 'discrete'; m.outs[name] = { kind: 'sig', jt: k, node, poly, desc }; return [sum, poly]; });
    m.tap = ctx.createAnalyser(); m.tap.fftSize = 2048; m.tap.smoothingTimeConstant = 0.7; go[0][0].connect(m.tap);
    // ---- knobs
    const real = (k, v) => { const o = D.knobs.find(x => x[0] === k)[1]; return o.real ? o.real(v) : v; };
    m.part = { pars: D.pars, real };
    m.p('type', { label: 'Type', steps: D.types.map(t => t.name), def: 0, apply: v => { m.send({ type: v }); m.stale = true; } });
    for (const [k, o] of D.knobs) {
      if (o.steps) { m.p(k, { def: 0, ...o, apply: v => { m.send({ [k]: o.vals ? o.vals[v] : v }); m.stale = true; } }); continue; }
      const p = m.p(k, o); p.apply = () => { m.stale = true; if (fall) fall.P[k][0] = real(k, p.value); };
    }
    const arm = () => { for (const k of D.pars) { const p = m.params[k], prm = node.parameters.get(k); p.ar = v => [[prm, real(k, v), 0.012]]; p.apply = v => { m.stale = true; prm.cancelScheduledValues(ctx.currentTime); prm.setTargetAtTime(real(k, v), ctx.currentTime, 0.012); }; prm.value = real(k, p.value); if (m.ins['@' + k] && E.within(m.layer || 0, () => E.findCable(m.id, '@' + k))) E.arOn(p); } };
    // The browser spends time on every channel of a worklet's output, used or not. So a part starts with room for two and
    // gets a new node with more when a chord or a stereo sound reaches it.
    const roomFor = m => { const x = shapeOf(m), n = x.nv * (x.st + 1); return n > 8 ? CH : n > 2 ? 8 : 2; };
    const mount = room => {
      const old = node, mod = old && D.pars.filter(k => m.params[k]._ar); if (old) mod.forEach(k => m.params[k]._ar.off()); wide = room;
      node = new AudioWorkletNode(ctx, 'part-' + kind, { numberOfInputs: Math.max(1, D.sig.length), numberOfOutputs: D.outs.length * 2, outputChannelCount: D.outs.flatMap(() => [room, 2]), channelInterpretation: 'discrete' });
      node.port.onmessage = e => { if (e.data.bad) return console.error(kind + ' sound engine: ' + e.data.bad); Object.assign(m.seen, e.data); m.heard?.(e.data); }; node.onprocessorerror = () => console.error(kind + ': the sound engine stopped');
      D.sig.forEach(([name], i) => gi[name].connect(node, 0, i)); go.forEach(([sum, poly], j) => { node.connect(poly, j * 2); node.connect(sum, j * 2 + 1); }); arm();
      if (old) { D.sig.forEach(([name], i) => gi[name].disconnect(old, 0, i)); E.endNode(old); post({ set: { ...m.sent } }); if (run >= 0) post({ run }); } // arm() has put modulated knobs back on their cables
    };
    m.info = () => D.types[m.params.type.value];
    // ---- the engine
    load().then(ok => {
      if (dead || m.disposed) return;
      if (ok) {
        E.within(m.layer || 0, () => mount(roomFor(m)));
      } else { // one voice, in mono
        const L = kitAt(ctx.sampleRate), nI = Math.max(1, D.sig.length), nO = D.outs.length, mg = ctx.createChannelMerger(nI), split = ctx.createChannelSplitter(nO); fall = Runner(slim(D), D.core(L), ctx.sampleRate, L); fall.P = Object.fromEntries(D.pars.map(k => [k, new Float32Array([real(k, m.params[k].value)])]));
        D.sig.forEach(([name], i) => { const one = ctx.createGain(); one.channelCount = 1; one.channelCountMode = 'explicit'; gi[name].connect(one); one.connect(mg, 0, i); }); sp = ctx.createScriptProcessor(1024, nI, nO); mg.connect(sp); sp.connect(split); go.forEach(([sum], j) => { split.connect(sum, j); m.outs[D.outs[j][0]].poly = null; });
        sp.onaudioprocess = e => { for (let a = 0; a < 1024; a += 128) { const A = D.sig.map(([name], i) => E.cables.some(c => c.to.mod === id && c.to.port === name) ? [e.inputBuffer.getChannelData(i).subarray(a, a + 128)] : []), B = D.outs.flatMap(() => [[new Float32Array(128)], [new Float32Array(128)]]); fall.process(A, B, fall.P, 128, e.playbackTime + a / ctx.sampleRate); for (let j = 0; j < nO; j++) e.outputBuffer.getChannelData(j).set(B[j * 2 + 1][0], a); } const x = fall.msg(); if (x) Object.assign(m.seen, x); };
      }
      const w = wait; wait = []; w.forEach(post);
    });
    m.dispose = () => { if (dead) return; E.endNode(node); if (sp) { sp.onaudioprocess = null; sp.disconnect(); } for (const [a, b] of go) { a.disconnect(); b.disconnect(); } Object.values(gi).forEach(g => g.disconnect()); dead = true; wait = []; };
    m.tick = () => {
      const on = E.cablesFrom(m.id).length > 0 ? 1 : 0; if (on !== run) { run = on; post({ run: on }); }
      // a plain module that sends left and right makes this part stereo, for as long as the cable stays
      if (m.seen.two) { m.stereoIn = m.stereoIn || new Set(); for (const [k, i] of m.sigIx) if (m.seen.two & (1 << i)) { const c = E.findCable(id, k); if (c && !partOf(c.from.mod)) m.stereoIn.add(k); } } if (m.stereoIn?.size) for (const k of m.stereoIn) if (!E.findCable(id, k)) m.stereoIn.delete(k);
      const x = shapeOf(m), key = JSON.stringify(x); if (key !== shape) { shape = key; if (node && x.nv * (x.st + 1) > wide) mount(roomFor(m)); m.nv = x.nv; m.st = x.st; post({ shape: x }); }
      D.tick?.(m);
    };
    D.extra?.(m);
    m.onVariant = (i, el) => { const t = D.types[i], map = {}; for (const [k, o] of D.knobs) map[k] = t.labels?.[k] || o.label; Variants.labels(m, map); m.stale = true; for (const [k] of D.knobs) { const kn = el.querySelector(`.knob[data-key="${k}"]`); if (kn) kn.classList.toggle('idle', !!t.off?.includes(k)); } PartPlates.fit?.(m, el, t); };
    m.layout = [{ custom: 'variant' }, { custom: 'part' }, { k: D.knobs.filter(([, o]) => !o.hide).map(x => x[0]), cls: 'kgrid parts c' + (D.cols || 6) }];
    return m;
  }

  const F = { ...HW.F, oct: v => (v > 0 ? '+' : '') + v, cents: v => (v > 0 ? '+' : '') + Math.round(v) + 'c', x: v => v.toFixed(2) + '×', num: v => v.toFixed(2) };
  // knob shorthands used by the part files
  const pct = (label, def = 0, o = {}) => ({ label, def, fmt: F.pct, ...o }), bip = (label, def = 0.5, o = {}) => ({ label, min: -1, max: 1, def, fmt: F.bip, ...o }), exp = (label, min, max, def, fmt, o = {}) => ({ label, min, max, curve: 'exp', def, fmt, ...o }), steps = (label, list, def = 0, o = {}) => ({ label, steps: list, def: def / Math.max(1, list.length - 1), ...o });
  const VOICES = steps('Voices', ['1', '2', '3', '4', '6', '8'], 0, { small: true });
  return { add, make, probe, state, shapeOf, KINDS, F, pct, bip, exp, steps, VOICES, load, kitAt };
})();
