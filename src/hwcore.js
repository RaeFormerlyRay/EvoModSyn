// hwcore.js — shared parts for the hardware-inspired modules (fathom, brick, knuckle, undertow, murmur, oddling, marrow,
// satchel, petri, dusk, smudge). Each of them does its sound in one small JavaScript core that runs on the audio thread:
//  * Lib: the building blocks the cores share (sine table, band-limited waves, envelopes, filters, chorus/delay/reverb)
//  * HW.host(module, name, core, opts): runs a core in an AudioWorklet, or in a ScriptProcessor where worklets are not
//    available. Notes are sent with their exact time. A core that nothing listens to is switched off (Rae finds the app
//    CPU-heavy), and it stops for good when its module leaves the rack.
// A core is function (sr, L) → { set(values), on(event), render(outL, outR, from, to, inL, inR), idle(), msg() }.
'use strict';
const HW = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP;
  const now = () => ctx.currentTime;

  // ---------- the library (its source text is sent to the audio thread, so it may not use anything outside itself) ----------
  function Lib(sr) {
    const L = {}, N = 4096, SIN = new Float32Array(N + 2), PI = Math.PI;
    for (let i = 0; i < N + 2; i++) SIN[i] = Math.sin(2 * PI * i / N);
    L.sr = sr;
    L.clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
    L.sin = p => { p = (p - Math.floor(p)) * N; const i = p | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (p - i); };
    let seed = 1234567; // a small, quick random generator
    L.rnd = () => { seed = Math.imul(seed, 1664525) + 1013904223 | 0; return (seed >>> 0) / 4294967296; };
    L.noise = () => L.rnd() * 2 - 1;
    L.mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    L.tanh = x => { if (x > 3) return 1; if (x < -3) return -1; const q = x * x; return x * (27 + q) / (27 + 9 * q); };
    // band-limited saw and pulse (polyBLEP): p is the phase 0..1, d the phase step
    const blep = (t, d) => { if (t < d) { t /= d; return t + t - t * t - 1; } if (t > 1 - d) { t = (t - 1) / d; return t * t + t + t + 1; } return 0; };
    L.saw = (p, d) => 2 * p - 1 - blep(p, d);
    L.sqr = (p, d, w = 0.5) => { let q = p + 1 - w; if (q >= 1) q -= 1; return (p < w ? 1 : -1) + blep(p, d) - blep(q, d) - (2 * w - 1); };
    L.tri = p => 1 - 4 * Math.abs(p - 0.5);
    // attack / decay / sustain / release. gate(seconds) holds it that long; hold it open with Infinity
    L.Env = class {
      constructor() { this.v = 0; this.st = 0; this.n = 0; }
      on(a, d, s, r, dur, hard) { this.a = 1 / Math.max(1, a * sr); this.d = 1 - Math.exp(-1 / Math.max(1, d * sr / 4)); this.s = s; this.r = 1 - Math.exp(-1 / Math.max(1, r * sr / 4)); this.n = dur * sr; this.st = 1; if (hard) this.v = 0; }
      off() { if (this.st) this.st = 3; }
      next() {
        if (!this.st) return 0;
        if (this.st < 3 && --this.n <= 0) this.st = 3;
        if (this.st === 1) { this.v += this.a; if (this.v >= 1) { this.v = 1; this.st = 2; } } else if (this.st === 2) this.v += (this.s - this.v) * this.d;
        else { this.v -= this.v * this.r; if (this.v < 0.0002) { this.v = 0; this.st = 0; } }
        return this.v;
      }
    };
    // state-variable filter: run(x) gives the low-pass; .bp and .hp hold the others
    L.SVF = class {
      constructor() { this.a = 0; this.b = 0; this.bp = 0; this.hp = 0; this.set(1000, 0.7); }
      set(f, q) { this.g = Math.tan(PI * L.clamp(f, 16, sr * 0.45) / sr); this.k = 1 / q; this.h = 1 / (1 + this.g * (this.g + this.k)); }
      run(x) { const hp = (x - (this.g + this.k) * this.a - this.b) * this.h, bp = this.g * hp + this.a, lp = this.g * bp + this.b; this.a = this.g * hp + bp; this.b = this.g * bp + lp; this.bp = bp; this.hp = hp; return lp; }
      clear() { this.a = this.b = 0; }
    };
    // four-stage ladder with a soft-clipped feedback path; res 0..1 (it starts to sing near 1)
    L.Ladder = class {
      constructor() { this.s = new Float64Array(4); this.set(1000, 0); }
      set(f, res) { const g = Math.tan(PI * L.clamp(f, 16, sr * 0.42) / sr); this.G = g / (1 + g); this.k = res * 4; this.c = 1 + res * 1.4; }
      run(x) { const s = this.s, G = this.G; let y = L.tanh(x * this.c - this.k * L.tanh(this.last || 0)); for (let i = 0; i < 4; i++) { const v = (y - s[i]) * G, o = v + s[i]; s[i] = o + v; y = o; } this.last = y; return y; }
    };
    // one-pole low-pass
    L.lp1 = f => 1 - Math.exp(-2 * PI * f / sr);
    L.Delay = class { // a delay line read between samples
      constructor(sec) { this.n = 1 << Math.ceil(Math.log2(sec * sr + 4)); this.b = new Float32Array(this.n); this.w = 0; }
      put(x) { this.b[this.w] = x; this.w = (this.w + 1) & (this.n - 1); }
      get(d) { const p = this.w - 1 - d + this.n * 2, i = Math.floor(p), f = p - i, m = this.n - 1; return this.b[i & m] * (1 - f) + this.b[(i + 1) & m] * f; }
    };
    // chorus, ping-pong delay and a hall, fed by three sends. It goes to sleep when the tails have died away
    L.Space = class {
      constructor() {
        this.c = new L.Delay(0.05); this.dl = new L.Delay(3); this.dr = new L.Delay(3); this.ph = 0; this.t = 0.3 * sr; this.T = 0.3 * sr; this.fb = 0.4; this.la = 0; this.lb = 0; this.ha = 0; this.hb = 0;
        this.ln = [1123, 1327, 1559, 1733, 1997, 2239, 2477, 2741].map(n => ({ n: Math.round(n * sr / 44100), b: new Float32Array(Math.round(n * sr / 44100)), i: 0, y: 0 })); this.ap = [142, 107, 379, 277].map(n => ({ b: new Float32Array(Math.round(n * sr / 44100)), i: 0 }));
        this.g = 0.82; this.damp = 0.35; this.quiet = 1e9; this.L = 0; this.R = 0; this.o = new Float64Array(8); this.tone = L.lp1(4200);
      }
      set({ time, fb, size, damp, tone }) { if (time != null) this.T = L.clamp(time, 0.01, 2.8) * sr; if (fb != null) this.fb = fb; if (size != null) this.g = 0.6 + 0.375 * Math.pow(size, 0.6); if (damp != null) this.damp = damp; if (tone != null) this.tone = L.lp1(tone); }
      run(cho, del, rev) {
        const a = Math.abs(cho) + Math.abs(del) + Math.abs(rev); if (a > 1e-5) this.quiet = 0; else if (++this.quiet > sr * 0.05) { if (this.quiet % 512 === 0 && this.e < 1e-5) this.sleep = true; } if (a > 1e-5) this.sleep = false;
        if (this.sleep || this.quiet > 1e8) { this.L = this.R = 0; return; }
        this.ph += 0.6 / sr; if (this.ph > 1) this.ph -= 1;
        this.c.put(cho); const m = L.sin(this.ph), n = L.sin(this.ph + 0.33), c1 = this.c.get((0.009 + 0.0035 * m) * sr), c2 = this.c.get((0.012 + 0.004 * n) * sr);
        this.t += (this.T - this.t) * 0.0004; const x1 = this.dl.get(this.t), x2 = this.dr.get(this.t); this.la += (x1 - this.la) * this.tone; this.lb += (x2 - this.lb) * this.tone; this.ha += (this.la - this.ha) * 0.02; this.hb += (this.lb - this.hb) * 0.02;
        const d1 = this.la - this.ha, d2 = this.lb - this.hb; this.dl.put(L.tanh(del + d2 * this.fb)); this.dr.put(L.tanh(d1 * this.fb * 1.02));
        let x = rev + (d1 + d2) * 0.12; for (const p of this.ap) { const y = p.b[p.i], w = x + y * 0.6; p.b[p.i] = w; x = y - w * 0.6; if (++p.i >= p.b.length) p.i = 0; }
        let s = 0; const o = this.o; for (let i = 0; i < 8; i++) { const l = this.ln[i]; l.y += (l.b[l.i] - l.y) * (1 - this.damp); o[i] = l.y; s += l.y; } s *= 0.25;
        for (let i = 0; i < 8; i++) { const l = this.ln[i]; l.b[l.i] = x * 0.35 + (o[i] - s) * this.g; if (++l.i >= l.n) l.i = 0; }
        const L1 = c1 + d1 + (o[0] - o[2] + o[4] - o[6]) * 0.6, R1 = c2 + d2 + (o[1] - o[3] + o[5] - o[7]) * 0.6; this.e = (this.e || 0) * 0.9995 + (Math.abs(L1) + Math.abs(R1)) * 0.0005; this.L = L1; this.R = R1;
      }
    };
    // a list of voices with stealing: note(e) picks a free one, or the oldest
    L.pick = vs => { let b = vs[0]; for (const v of vs) { if (!v.on) return v; if (v.age < b.age) b = v; } return b; };
    return L;
  }

  // ---------- running a core ----------
  const runner = (sr, make, lib, more) => { // splits every block at the note times, so notes start on their exact sample
    const key = more || lib, c = make(sr, key.made || (key.made = more ? more(sr, lib(sr)) : lib(sr))), q = []; let run = 1; // modules of one kind share the library, which also keeps their code fast
    return {
      c, get run() { return run; },
      take(d) { if (d.run != null) run = d.run; if (d.set) c.set(d.set); if (d.ev) { q.push(d.ev); q.sort((a, b) => a.t - b.t); } if (d.data) c.data?.(d.data); },
      process(oL, oR, iL, iR, n, t0, kL, cv) {
        if (!run) { oL.fill(0); oR.fill(0); if (cv) for (const c of cv) c.fill(0); while (q.length && q[0].t < t0) q.shift(); return; }
        let a = 0;
        while (q.length) { const f = Math.round((q[0].t - t0) * sr); if (f >= n) break; const b = Math.max(a, f); if (b > a) c.render(oL, oR, a, b, iL, iR, kL, cv); a = b; c.on(q.shift()); }
        if (a < n) c.render(oL, oR, a, n, iL, iR, kL, cv);
        for (let i = 0; i < n; i++) { if (!(oL[i] < 8 && oL[i] > -8)) oL[i] = 0; if (!(oR[i] < 8 && oR[i] > -8)) oR[i] = 0; }
      }
    };
  };
  const loads = {};
  function load(name, core, more) {
    return loads[name] || (loads[name] = (async () => {
      if (!ctx.audioWorklet) return false;
      const src = `const run=${runner}, lib=${Lib}, make=${core}, more=${more || 'null'};
        class P extends AudioWorkletProcessor {
          constructor(){super();this.r=run(sampleRate,make,lib,more);this.n=0;this.z=new Float32Array(128);this.port.onmessage=e=>{if(e.data.end)this.end=1;else this.r.take(e.data);};}
          process(i,o){if(this.end)return false;const a=i[0]&&i[0][0]||this.z,b=i[0]&&i[0][1]||a;this.r.process(o[0][0],o[0][1],a,b,o[0][0].length,currentTime,i[1]&&i[1][0]||this.z,o[1]);
            if(++this.n%16===0&&this.r.run&&this.r.c.msg){const m=this.r.c.msg();if(m)this.port.postMessage(m);}return true;}
        } registerProcessor('hw-${name}',P);`;
      try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' }))); return true; }
      catch (e) { console.warn(name + ': no worklet here, using a ScriptProcessor', e); return false; }
    })());
  }
  function host(m, name, core, { input = false, always = false, key = null, cvs = null, more = null } = {}) {
    const inp = ctx.createGain(), out = ctx.createGain(), tap = ctx.createAnalyser(); tap.fftSize = 1024; out.connect(tap);
    inp.channelCount = 2; inp.channelCountMode = 'explicit';
    m.tap = tap; m.seen = {};
    let node = null, sp = null, fall = null, dead = false, wait = [], pend = null, run = -1, bpm = 0, keyed = -1;
    const post = d => { if (dead) return; if (node) node.port.postMessage(d); else if (fall) fall.take(d); else wait.push(d); };
    const flush = () => { if (pend) { const p = pend; pend = null; post({ set: p }); } };
    // key: a second, mono input (a side-chain). cvs: names and descriptions of the extra outputs the core fills (voltages, or sound when a third item says so). more: extra building blocks
    const kin = key ? ctx.createGain() : null, split = cvs ? ctx.createChannelSplitter(cvs.length) : null, ports = cvs ? cvs.map((_, i) => { const g = ctx.createGain(); split.connect(g, i); return g; }) : [];
    if (kin) { kin.channelCount = 1; kin.channelCountMode = 'explicit'; }
    load(name, core, more).then(ok => {
      if (dead || m.disposed) return;
      if (ok) {
        node = new AudioWorkletNode(ctx, 'hw-' + name, { numberOfInputs: key ? 2 : 1, numberOfOutputs: cvs ? 2 : 1, outputChannelCount: cvs ? [2, cvs.length] : [2] });
        node.port.onmessage = e => { Object.assign(m.seen, e.data); m.heard?.(e.data); }; node.onprocessorerror = () => { console.error(name + ': the sound engine stopped'); };
        inp.connect(node); node.connect(out, 0); if (kin) kin.connect(node, 0, 1); if (split) node.connect(split, 1);
      } else {
        fall = runner(ctx.sampleRate, core, Lib, more); const nc = cvs ? cvs.length : 0, sum = ctx.createChannelMerger(3), i2 = ctx.createChannelSplitter(2), o2 = ctx.createChannelSplitter(2 + nc), om = ctx.createChannelMerger(2); sp = ctx.createScriptProcessor(1024, 3, 2 + nc);
        sp.onaudioprocess = e => { const I = e.inputBuffer, O = e.outputBuffer; fall.process(O.getChannelData(0), O.getChannelData(1), I.getChannelData(0), I.getChannelData(1), 1024, e.playbackTime, I.getChannelData(2), Array.from({ length: nc }, (_, k) => O.getChannelData(2 + k))); const x = fall.c.msg?.(); if (x) { Object.assign(m.seen, x); m.heard?.(x); } };
        inp.connect(i2); i2.connect(sum, 0, 0); i2.connect(sum, 1, 1); if (kin) kin.connect(sum, 0, 2); sum.connect(sp); sp.connect(o2); o2.connect(om, 0, 0); o2.connect(om, 1, 1); om.connect(out); ports.forEach((g, k) => { split.disconnect(g); o2.connect(g, 2 + k); });
      }
      const w = wait; wait = []; w.forEach(post);
    });
    m.dispose = () => { if (dead) return; if (node) { node.port.postMessage({ end: 1 }); node.disconnect(); } if (sp) { sp.onaudioprocess = null; sp.disconnect(); } inp.disconnect(); dead = true; wait = []; };
    const h = {
      inp, out, tap,
      send(o) { if (!pend) { pend = {}; queueMicrotask(flush); } Object.assign(pend, o); },
      ev(e) { flush(); post({ ev: e }); },
      data(d) { flush(); post({ data: d }); },
      // called from the module's tick: off when nothing is patched from it, and the tempo is kept up to date
      tick() {
        const on = always || E.cablesFrom(m.id).length > 0 ? 1 : 0; if (on !== run) { run = on; post({ run: on }); }
        if (E.bpm !== bpm) { bpm = E.bpm; h.send({ bpm }); }
        if (kin) { const k = E.findCable(m.id, 'KEY') ? 1 : 0; if (k !== keyed) { keyed = k; m.keyed = !!k; h.send({ keyed }); } }
      }
    };
    m.host = h; m.tick = () => h.tick();
    if (input) m.inAudio('IN', inp, 'audio in');
    if (kin) m.inAudio('KEY', kin, key);
    h.cv = () => cvs?.forEach(([n, d, sound], i) => m.outAudio(n, ports[i], d, !sound)); // the control outputs, listed after the module's own OUT
    return h;
  }

  // ---------- small helpers for the module files ----------
  const F = {
    pct: v => Math.round(v * 100) + '%', bip: v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%',
    secs: v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's', hz: v => v < 10 ? v.toFixed(2) + 'Hz' : v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k', semi: v => (v > 0 ? '+' : '') + v.toFixed(1)
  };
  // a knob whose value goes straight to the core under the same name
  const knob = (m, h, key, label, o = {}) => m.p(key, { label, ...(o.steps ? { def: 0 } : {}), ...o, apply: v => { h.send({ [key]: v }); o.then?.(v); } });
  // the scale and root of the song, for modules that tune themselves
  const pitchIn = (m, deg, oct = 0, pos = 0) => {
    const ch = m.params.follow?.choice === 'ON' && E.harmony.length ? E.chordAt(Math.max(0, pos)) : 0;
    return 48 + m.v('root') + 12 * oct + DSP.degreeToSemi(m.params.scale.choice, deg + ch);
  };
  const keyKnobs = m => { m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true }); m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true }); m.p('follow', { label: 'Chords', steps: ['OFF', 'ON'], def: 1, small: true }); };
  // a panel display: draw(g, w, h, t) runs at most `fps` times a second while it is on the screen
  const FONT = '"JetBrains Mono", monospace';
  function screen(m, el, H, draw, fps = 24) {
    const c = UI.h('canvas', 'scr hwscr'); el.append(c); let cx = null, last = 0;
    UI.anim(() => { const t = performance.now(); if (t - last < 1000 / fps) return; last = t; if (!cx) cx = UI.fitCanvas(c, H); cx.g.clearRect(0, 0, cx.w, H); draw(cx.g, cx.w, H, t / 1000); });
    return c;
  }
  const wave = (m, n = 512) => { const b = m._wb || (m._wb = new Float32Array(1024)); m.tap.getFloatTimeDomainData(b); let z = 0; for (let i = 1; i < 1024 - n; i++) if (b[i - 1] < 0 && b[i] >= 0) { z = i; break; } return b.subarray(z, z + n); };
  const plot = (g, b, x, y, w, h, amp = 1) => { g.beginPath(); for (let i = 0; i < w; i += 1.5) { const v = clamp((b[Math.floor(i / w * b.length)] || 0) * amp, -1, 1); i ? g.lineTo(x + i, y + h / 2 - v * h / 2) : g.moveTo(x, y + h / 2 - v * h / 2); } g.stroke(); };
  // dragging on a canvas: down(x, y, w) may return a target; move(target, dx, dy, x, y) follows it
  function drag(c, down, move, up) {
    let T = null, x0 = 0, y0 = 0; c.style.touchAction = 'none';
    const at = e => { const r = c.getBoundingClientRect(), z = r.width / (c.clientWidth || r.width) || 1; return [(e.clientX - r.left) / z, (e.clientY - r.top) / z, r.width / z]; };
    c.addEventListener('pointerdown', e => { const [x, y, w] = at(e); T = down(x, y, w, e); if (T == null) return; x0 = x; y0 = y; c.setPointerCapture(e.pointerId); e.preventDefault(); });
    c.addEventListener('pointermove', e => { if (T == null) return; const [x, y, w] = at(e); move?.(T, x - x0, y - y0, x, y, w); });
    for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { if (T != null) { const t = T; T = null; up?.(t); } });
  }
  // a wide panel: the display on the left, `cols` columns of knobs on the right. Returns the left side
  function side(m, el, keys, cols, wide) {
    const row = UI.h('div', 'hwside'), l = UI.h('div', 'hwleft'), k = UI.h('div', 'hwknobs'); k.style.gridTemplateColumns = `repeat(${cols},1fr)`; k.style.flex = `0 0 ${wide || cols * 54}px`;
    keys.forEach(x => k.append(UI.makeKnob(m, x))); row.append(l, k); el.append(row); return l;
  }
  const button = (txt, title, fn, cls = '') => { const b = UI.h('button', 'gbb ' + cls, txt); b.type = 'button'; b.title = title; if (fn) b.onclick = fn; return b; };
  return { Lib, runner, side, button, host, knob, pitchIn, keyKnobs, screen, wave, plot, drag, FONT, F, now };
})();
