// webaudio.js: replaces the page's AudioContext with a proxy whose sound is computed by the plugin's native engine
// (vst/engine). Load it before any of PatchMind's own scripts.
//
// Every node, connection and automation event becomes an operation, sent in batches to the backend `__wa`:
//   __wa.send(opsArray)            deliver operations (the plugin: a native function; the tests: a recorder)
//   __wa.time()                    the engine's clock in seconds
//   __wa.analyser(id, size)        the latest `size` samples an analyser saw (Float32Array, may be stale by a frame)
//   __wa.reduction(id)             a compressor's gain reduction in dB
//   __wa.sampleRate                the engine's rate
// and the backend calls window.__waNotice(list) with [{node, kind: 'ended' | 'msg', json}] as they happen.
// OfflineAudioContext is left as the browser's own: the page uses it to render and decode buffers, which this proxy
// accepts like its own.
'use strict';
(() => {
  if (window.__waInstalled) return; window.__waInstalled = true;
  const B = () => window.__wa;
  let nextId = 1, queue = [], flushing = false;
  const live = new Map();          // id -> node, for notices (weak refs so nodes can be collected)
  const send = op => { queue.push(op); if (!flushing) { flushing = true; Promise.resolve().then(flush); } };
  const flush = () => { flushing = false; if (!queue.length) return; const q = queue; queue = []; try { B().send(q); } catch (e) { console.error('webaudio send', e); } };
  const gone = new FinalizationRegistry(id => { send(['free', id]); live.delete(id); });

  // float arrays travel as base64 of little-endian float32
  const b64 = arr => { const f = arr instanceof Float32Array ? arr : Float32Array.from(arr), u = new Uint8Array(f.buffer, f.byteOffset, f.byteLength); let s = ''; const C = 0x8000; for (let i = 0; i < u.length; i += C) s += String.fromCharCode.apply(null, u.subarray(i, i + C)); return btoa(s); };
  const plain = (k, v) => v instanceof Float32Array ? { __f32: b64(v) } : ArrayBuffer.isView(v) ? Array.from(v) : v instanceof ArrayBuffer ? Array.from(new Float32Array(v)) : v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? Array.from(v) : v;
  const json = v => JSON.stringify(v, plain);
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
  const unplain = (k, v) => v && typeof v === 'object' && typeof v.__f32 === 'string' ? unb64(v.__f32) : v;

  // ---------------------------------------------------------------- events
  class Emitter {
    addEventListener(t, f) { (this.__ls || (this.__ls = {}))[t] = (this.__ls[t] || []).concat([f]); }
    removeEventListener(t, f) { if (this.__ls && this.__ls[t]) this.__ls[t] = this.__ls[t].filter(x => x !== f); }
    dispatchEvent(e) { const t = e.type; try { if (typeof this['on' + t] === 'function') this['on' + t](e); } catch (x) { console.error(x); } for (const f of (this.__ls && this.__ls[t]) || []) { try { typeof f === 'function' ? f.call(this, e) : f.handleEvent(e); } catch (x) { console.error(x); } } return true; }
  }

  // ---------------------------------------------------------------- AudioParam
  class AudioParam {
    constructor(node, name, def, min, max, rate) { this.__n = node; this.__name = name; this.defaultValue = def; this.minValue = min; this.maxValue = max; this.__rate = rate || 'a-rate'; this.__v = def; this.__ev = []; }
    get automationRate() { return this.__rate; } set automationRate(v) { this.__rate = v; }
    __op(...a) { send(['ev', this.__n.__id, this.__name, ...a]); }
    __add(e) { const ev = this.__ev; let i = ev.length; while (i > 0 && ev[i - 1].t > e.t) i--; ev.splice(i, 0, e); if (ev.length > 64) { this.__v = this.value; ev.splice(0, ev.length - 32); } }
    // what Chrome reports: the automation's value now (inputs not included)
    get value() {
      const ev = this.__ev; if (!ev.length) return this.__v; const t = this.__n.context.currentTime;
      let k = -1; while (k + 1 < ev.length && ev[k + 1].t <= t) k++;
      const nx = ev[k + 1];
      const end = i => i < 0 ? { v: this.__v, t: 0 } : ev[i].k === 'curve' ? { v: ev[i].c[ev[i].c.length - 1], t: ev[i].t + ev[i].d } : { v: ev[i].k === 'tgt' ? ev[i].v0 : ev[i].v, t: ev[i].t };
      if (nx && (nx.k === 'lin' || nx.k === 'exp')) { const s = end(k), f = Math.max(0, Math.min(1, (t - s.t) / Math.max(1e-9, nx.t - s.t))); return nx.k === 'lin' ? s.v + (nx.v - s.v) * f : (s.v * nx.v > 0 ? s.v * Math.pow(nx.v / s.v, f) : s.v); }
      if (k < 0) return this.__v; const e = ev[k];
      if (e.k === 'tgt') return e.v + (e.v0 - e.v) * Math.exp(-(t - e.t) / Math.max(1e-9, e.tc));
      if (e.k === 'curve') { const c = e.c, f = Math.min(1, (t - e.t) / e.d) * (c.length - 1), i = Math.floor(f); return i >= c.length - 1 ? c[c.length - 1] : c[i] + (c[i + 1] - c[i]) * (f - i); }
      return e.v;
    }
    set value(v) { v = +v; if (!isFinite(v)) return; const now = this.__n.context.currentTime; if (this.__ev.length) this.__add({ k: 'set', v, t: now }); this.__v = v; send(['val', this.__n.__id, this.__name, v]); }
    setValueAtTime(v, t) { v = +v; t = Math.max(0, +t || 0); this.__add({ k: 'set', v, t }); this.__op('set', v, t); return this; }
    linearRampToValueAtTime(v, t) { v = +v; t = Math.max(0, +t || 0); if (!this.__ev.length) this.__add({ k: 'set', v: this.value, t: this.__n.context.currentTime }); this.__add({ k: 'lin', v, t }); this.__op('lin', v, t); return this; }
    exponentialRampToValueAtTime(v, t) { v = +v; t = Math.max(0, +t || 0); if (!this.__ev.length) this.__add({ k: 'set', v: this.value, t: this.__n.context.currentTime }); this.__add({ k: 'exp', v, t }); this.__op('exp', v, t); return this; }
    setTargetAtTime(v, t, tc) { v = +v; t = Math.max(0, +t || 0); const v0 = (() => { const o = this.__n.context; const save = o.__fixT; o.__fixT = t; const x = this.value; o.__fixT = save; return x; })(); this.__add({ k: 'tgt', v, t, tc: +tc, v0 }); this.__op('tgt', v, t, +tc); return this; }
    setValueCurveAtTime(curve, t, d) { const c = Float32Array.from(curve); t = Math.max(0, +t || 0); this.__add({ k: 'curve', v: c[c.length - 1], t, d: +d, c }); this.__op('curve', c[c.length - 1], t, +d, b64(c)); return this; }
    cancelScheduledValues(t) { t = Math.max(0, +t || 0); this.__ev = this.__ev.filter(e => e.t < t); send(['cancel', this.__n.__id, this.__name, t]); return this; }
    cancelAndHoldAtTime(t) { t = Math.max(0, +t || 0); const o = this.__n.context, save = o.__fixT; o.__fixT = t; const v = this.value; o.__fixT = save; this.__ev = this.__ev.filter(e => e.t <= t && !(e.k === 'curve' && e.t + e.d > t)); this.__ev.push({ k: 'set', v, t }); send(['hold', this.__n.__id, this.__name, t]); return this; }
  }

  // ---------------------------------------------------------------- AudioNode
  class AudioNode extends Emitter {
    constructor(ctx, type, opts, nin, nout, chan) {
      super(); this.__id = nextId++; this.context = ctx; this.numberOfInputs = nin; this.numberOfOutputs = nout;
      const c = chan || {}; this.__cc = c.count || 2; this.__cm = c.mode || 'max'; this.__ci = c.interp || 'speakers';
      if (opts) { if (opts.channelCount) this.__cc = opts.channelCount; if (opts.channelCountMode) this.__cm = opts.channelCountMode; if (opts.channelInterpretation) this.__ci = opts.channelInterpretation; }
      if (type) { const o = Object.assign({}, this.__extra || {}, { channelCount: this.__cc, channelCountMode: this.__cm, channelInterpretation: this.__ci }); send(['new', this.__id, type, o]); gone.register(this, this.__id); }
    }
    __param(name, def, min, max, rate) { const p = new AudioParam(this, name, def, min, max, rate); return p; }
    __chan() { send(['chan', this.__id, this.__cc, ['max', 'clamped-max', 'explicit'].indexOf(this.__cm), this.__ci === 'discrete' ? 1 : 0]); }
    get channelCount() { return this.__cc; } set channelCount(v) { this.__cc = v | 0; this.__chan(); }
    get channelCountMode() { return this.__cm; } set channelCountMode(v) { this.__cm = v; this.__chan(); }
    get channelInterpretation() { return this.__ci; } set channelInterpretation(v) { this.__ci = v; this.__chan(); }
    connect(dst, output = 0, input = 0) {
      if (dst instanceof AudioParam) { send(['conp', this.__id, output | 0, dst.__n.__id, dst.__name]); return undefined; }
      if (!dst || dst.__id == null) throw new TypeError('connect: not an AudioNode of this context');
      if (output >= this.numberOfOutputs || input >= dst.numberOfInputs) throw new DOMException('index out of range', 'IndexSizeError');
      send(['con', this.__id, output | 0, dst.__id, input | 0]); return dst;
    }
    disconnect(a, b, c) {
      if (a === undefined) { send(['dis', this.__id, -1, -1, -1]); return; }
      if (typeof a === 'number') { send(['dis', this.__id, -1, a | 0, -1]); return; }
      if (a instanceof AudioParam) { send(['disp', this.__id, a.__n.__id, a.__name, b === undefined ? -1 : b | 0]); return; }
      send(['dis', this.__id, a.__id, b === undefined ? -1 : b | 0, c === undefined ? -1 : c | 0]);
    }
  }
  class AudioDestinationNode extends AudioNode { constructor(ctx) { super(ctx, null, null, 1, 0, { count: 2, mode: 'explicit' }); this.__id = 0; nextId--; this.maxChannelCount = 2; } }

  class GainNode extends AudioNode { constructor(ctx, o = {}) { super(ctx, 'gain', o, 1, 1); this.gain = this.__param('gain', 1, -3.4e38, 3.4e38); if (o.gain !== undefined) this.gain.value = o.gain; } }
  class DelayNode extends AudioNode { constructor(ctx, o = {}) { const max = o.maxDelayTime || 1; DelayNode.__pending = { maxDelayTime: max }; super(ctx, 'delay', o, 1, 1); this.delayTime = this.__param('delayTime', 0, 0, max); if (o.delayTime !== undefined) this.delayTime.value = o.delayTime; }
    get __extra() { return DelayNode.__pending; } }
  const scheduled = Base => class extends Base {
    start(when = 0, offset, duration) { if (this.__started) throw new DOMException('start twice', 'InvalidStateError'); this.__started = true; send(['start', this.__id, +when || 0, +offset || 0, duration === undefined ? -1 : +duration]); live.set(this.__id, new WeakRef(this)); }
    stop(when = 0) { send(['stop', this.__id, +when || 0]); }
    set onended(f) { this.__onended = f; if (f) { send(['ended', this.__id]); live.set(this.__id, new WeakRef(this)); } } get onended() { return this.__onended; }
    addEventListener(t, f) { super.addEventListener(t, f); if (t === 'ended') { send(['ended', this.__id]); live.set(this.__id, new WeakRef(this)); } }
  };
  class AudioScheduledSourceNode extends scheduled(AudioNode) {}
  class OscillatorNode extends AudioScheduledSourceNode {
    constructor(ctx, o = {}) { super(ctx, 'osc', o, 0, 1); this.frequency = this.__param('frequency', 440, -ctx.sampleRate / 2, ctx.sampleRate / 2); this.detune = this.__param('detune', 0, -153600, 153600); this.__type = 'sine';
      if (o.frequency !== undefined) this.frequency.value = o.frequency; if (o.detune !== undefined) this.detune.value = o.detune; if (o.periodicWave) this.setPeriodicWave(o.periodicWave); else if (o.type) this.type = o.type; }
    get type() { return this.__type; } set type(t) { if (t === 'custom') throw new DOMException('use setPeriodicWave', 'InvalidStateError'); if (!['sine', 'square', 'sawtooth', 'triangle'].includes(t)) return; this.__type = t; send(['prop', this.__id, 'type', t]); }
    setPeriodicWave(w) { this.__type = 'custom'; this.__wave = w; send(['prop', this.__id, 'periodicWave', w.__id]); }
  }
  class ConstantSourceNode extends AudioScheduledSourceNode { constructor(ctx, o = {}) { super(ctx, 'const', o, 0, 1); this.offset = this.__param('offset', 1, -3.4e38, 3.4e38); if (o.offset !== undefined) this.offset.value = o.offset; } }
  class AudioBufferSourceNode extends AudioScheduledSourceNode {
    constructor(ctx, o = {}) { super(ctx, 'bufsrc', o, 0, 1); this.playbackRate = this.__param('playbackRate', 1, -3.4e38, 3.4e38, 'k-rate'); this.detune = this.__param('detune', 0, -3.4e38, 3.4e38, 'k-rate'); this.__loop = false; this.__ls = 0; this.__le = 0; this.__buf = null;
      if (o.buffer) this.buffer = o.buffer; if (o.loop) this.loop = o.loop; if (o.loopStart) this.loopStart = o.loopStart; if (o.loopEnd) this.loopEnd = o.loopEnd; if (o.playbackRate !== undefined) this.playbackRate.value = o.playbackRate; if (o.detune !== undefined) this.detune.value = o.detune; }
    get buffer() { return this.__buf; } set buffer(b) { this.__buf = b; send(['prop', this.__id, 'buffer', b ? upload(b) : -1]); }
    get loop() { return this.__loop; } set loop(v) { this.__loop = !!v; send(['prop', this.__id, 'loop', v ? 1 : 0]); }
    get loopStart() { return this.__ls; } set loopStart(v) { this.__ls = +v; send(['prop', this.__id, 'loopStart', +v]); }
    get loopEnd() { return this.__le; } set loopEnd(v) { this.__le = +v; send(['prop', this.__id, 'loopEnd', +v]); }
    start(when = 0, offset, duration) { if (this.__buf) upload(this.__buf, this.__id); super.start(when, offset, duration); }
  }
  const BQ = ['lowpass', 'highpass', 'bandpass', 'lowshelf', 'highshelf', 'peaking', 'notch', 'allpass'];
  class BiquadFilterNode extends AudioNode {
    constructor(ctx, o = {}) { super(ctx, 'biquad', o, 1, 1); const ny = ctx.sampleRate / 2; this.frequency = this.__param('frequency', 350, 0, ny); this.detune = this.__param('detune', 0, -153600, 153600); this.Q = this.__param('Q', 1, -3.4e38, 3.4e38); this.gain = this.__param('gain', 0, -3.4e38, 1541); this.__type = 'lowpass';
      if (o.type) this.type = o.type; for (const k of ['frequency', 'detune', 'Q', 'gain']) if (o[k] !== undefined) this[k].value = o[k]; }
    get type() { return this.__type; } set type(t) { if (!BQ.includes(t)) return; this.__type = t; send(['prop', this.__id, 'type', t]); }
    getFrequencyResponse(fr, mag, ph) {
      const c = biquadCoef(this.__type, this.frequency.value * Math.pow(2, this.detune.value / 1200), this.Q.value, this.gain.value, this.context.sampleRate);
      for (let i = 0; i < fr.length; i++) { const w = Math.PI * fr[i] / (this.context.sampleRate / 2); if (fr[i] < 0 || fr[i] > this.context.sampleRate / 2) { mag[i] = NaN; ph[i] = NaN; continue; }
        const cr = Math.cos(w), ci = -Math.sin(w), c2r = Math.cos(2 * w), c2i = -Math.sin(2 * w);
        const nr = c.b0 + c.b1 * cr + c.b2 * c2r, ni = c.b1 * ci + c.b2 * c2i, dr = 1 + c.a1 * cr + c.a2 * c2r, di = c.a1 * ci + c.a2 * c2i;
        const d = dr * dr + di * di, rr = (nr * dr + ni * di) / d, ri = (ni * dr - nr * di) / d; mag[i] = Math.hypot(rr, ri); ph[i] = Math.atan2(ri, rr); }
    }
  }
  function biquadCoef(type, freq, Q, G, sr) {
    const F = Math.max(0, Math.min(1, freq / (sr / 2))), A = Math.pow(10, G / 40), w0 = Math.PI * F, cs = Math.cos(w0), sn = Math.sin(w0);
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    switch (type) {
      case 'lowpass': case 'highpass': { const lp = type === 'lowpass'; if (F >= 1) { b0 = lp ? 1 : 0; break; } if (F <= 0) { b0 = lp ? 0 : 1; break; } const al = sn / (2 * Math.pow(10, Q / 20)); if (lp) { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break; }
      case 'bandpass': { if (F <= 0 || F >= 1) { b0 = 0; break; } if (Q <= 0) break; const al = sn / (2 * Q); b0 = al; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break; }
      case 'lowshelf': case 'highshelf': { const lo = type === 'lowshelf'; if (F >= 1) { b0 = lo ? A * A : 1; break; } if (F <= 0) { b0 = lo ? 1 : A * A; break; } const al = sn / 2 * Math.SQRT2, k = 2 * Math.sqrt(A) * al;
        if (lo) { b0 = A * ((A + 1) - (A - 1) * cs + k); b1 = 2 * A * ((A - 1) - (A + 1) * cs); b2 = A * ((A + 1) - (A - 1) * cs - k); a0 = (A + 1) + (A - 1) * cs + k; a1 = -2 * ((A - 1) + (A + 1) * cs); a2 = (A + 1) + (A - 1) * cs - k; }
        else { b0 = A * ((A + 1) + (A - 1) * cs + k); b1 = -2 * A * ((A - 1) + (A + 1) * cs); b2 = A * ((A + 1) + (A - 1) * cs - k); a0 = (A + 1) - (A - 1) * cs + k; a1 = 2 * ((A - 1) - (A + 1) * cs); a2 = (A + 1) - (A - 1) * cs - k; } break; }
      case 'peaking': { if (F <= 0 || F >= 1) break; if (Q <= 0) { b0 = A * A; break; } const al = sn / (2 * Q); b0 = 1 + al * A; b1 = -2 * cs; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cs; a2 = 1 - al / A; break; }
      case 'notch': { if (F <= 0 || F >= 1) break; if (Q <= 0) { b0 = 0; break; } const al = sn / (2 * Q); b1 = -2 * cs; b2 = 1; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break; }
      case 'allpass': { if (F <= 0 || F >= 1) break; if (Q <= 0) { b0 = -1; break; } const al = sn / (2 * Q); b0 = 1 - al; b1 = -2 * cs; b2 = 1 + al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; break; }
    }
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
  }
  class IIRFilterNode extends AudioNode {
    constructor(ctx, o = {}) { IIRFilterNode.__p = { feedforward: JSON.stringify(Array.from(o.feedforward || [1])), feedback: JSON.stringify(Array.from(o.feedback || [1])) }; super(ctx, 'iir', o, 1, 1); this.__ff = Array.from(o.feedforward || [1]); this.__fb = Array.from(o.feedback || [1]); }
    get __extra() { return IIRFilterNode.__p; }
    getFrequencyResponse(fr, mag, ph) { const sr = this.context.sampleRate; for (let i = 0; i < fr.length; i++) { const w = 2 * Math.PI * fr[i] / sr; let nr = 0, ni = 0, dr = 0, di = 0; this.__ff.forEach((b, k) => { nr += b * Math.cos(-w * k); ni += b * Math.sin(-w * k); }); this.__fb.forEach((a, k) => { dr += a * Math.cos(-w * k); di += a * Math.sin(-w * k); }); const d = dr * dr + di * di, rr = (nr * dr + ni * di) / d, ri = (ni * dr - nr * di) / d; mag[i] = Math.hypot(rr, ri); ph[i] = Math.atan2(ri, rr); } }
  }
  class WaveShaperNode extends AudioNode {
    constructor(ctx, o = {}) { super(ctx, 'shaper', o, 1, 1); this.__curve = null; this.__os = 'none'; if (o.curve) this.curve = o.curve; if (o.oversample) this.oversample = o.oversample; }
    get curve() { return this.__curve; } set curve(c) { this.__curve = c ? Float32Array.from(c) : null; send(['prop', this.__id, 'curve', c ? b64(this.__curve) : null]); }
    get oversample() { return this.__os; } set oversample(v) { this.__os = v; send(['prop', this.__id, 'oversample', v]); }
  }
  class StereoPannerNode extends AudioNode { constructor(ctx, o = {}) { super(ctx, 'panner', o, 1, 1, { count: 2, mode: 'clamped-max' }); this.pan = this.__param('pan', 0, -1, 1); if (o.pan !== undefined) this.pan.value = o.pan; } }
  class ChannelSplitterNode extends AudioNode { constructor(ctx, o = {}) { const n = o.numberOfOutputs || 6; ChannelSplitterNode.__p = { numberOfOutputs: n }; super(ctx, 'splitter', Object.assign({}, o, { channelCount: n }), 1, n, { count: n, mode: 'explicit', interp: 'discrete' }); } get __extra() { return ChannelSplitterNode.__p; } }
  class ChannelMergerNode extends AudioNode { constructor(ctx, o = {}) { const n = o.numberOfInputs || 6; ChannelMergerNode.__p = { numberOfInputs: n }; super(ctx, 'merger', o, n, 1, { count: 1, mode: 'explicit' }); } get __extra() { return ChannelMergerNode.__p; } }
  class DynamicsCompressorNode extends AudioNode {
    constructor(ctx, o = {}) { super(ctx, 'comp', o, 1, 1, { count: 2, mode: 'clamped-max' }); this.threshold = this.__param('threshold', -24, -100, 0, 'k-rate'); this.knee = this.__param('knee', 30, 0, 40, 'k-rate'); this.ratio = this.__param('ratio', 12, 1, 20, 'k-rate'); this.attack = this.__param('attack', 0.003, 0, 1, 'k-rate'); this.release = this.__param('release', 0.25, 0, 1, 'k-rate');
      for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) if (o[k] !== undefined) this[k].value = o[k]; }
    get reduction() { try { return B().reduction(this.__id) || 0; } catch (e) { return 0; } }
  }
  class ConvolverNode extends AudioNode {
    constructor(ctx, o = {}) { super(ctx, 'convolver', o, 1, 1, { count: 2, mode: 'clamped-max' }); this.__norm = !o.disableNormalization; this.__buf = null; if (o.buffer) this.buffer = o.buffer; }
    get normalize() { return this.__norm; } set normalize(v) { this.__norm = !!v; }
    get buffer() { return this.__buf; } set buffer(b) { this.__buf = b; send(['prop', this.__id, 'buffer', b ? upload(b) : -1, this.__norm ? 1 : 0]); }
  }
  // spectra are worked out here from the engine's latest samples, as the specification describes
  class AnalyserNode extends AudioNode {
    constructor(ctx, o = {}) { super(ctx, 'analyser', o, 1, 1); this.__fft = 2048; this.minDecibels = -100; this.maxDecibels = -30; this.smoothingTimeConstant = 0.8; this.__prev = null; Object.assign(this, { fftSize: o.fftSize || 2048 }); if (o.smoothingTimeConstant !== undefined) this.smoothingTimeConstant = o.smoothingTimeConstant; if (o.minDecibels !== undefined) this.minDecibels = o.minDecibels; if (o.maxDecibels !== undefined) this.maxDecibels = o.maxDecibels; }
    get fftSize() { return this.__fft; } set fftSize(v) { this.__fft = v | 0; this.__prev = null; }
    get frequencyBinCount() { return this.__fft / 2; }
    __time(n) { let d; try { d = B().analyser(this.__id, n); } catch (e) { d = null; } return d && d.length >= n ? d : new Float32Array(n); }
    getFloatTimeDomainData(a) { const d = this.__time(this.__fft); a.set(d.length > a.length ? d.subarray(d.length - a.length) : d); }
    getByteTimeDomainData(a) { const d = this.__time(this.__fft); for (let i = 0; i < Math.min(a.length, d.length); i++) a[i] = Math.max(0, Math.min(255, Math.floor(128 * (1 + d[i])))); }
    __spectrum() {
      const N = this.__fft, x = this.__time(N), re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) { const w = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / N) + 0.08 * Math.cos(4 * Math.PI * i / N); re[i] = x[i] * w; }
      fft(re, im);
      const H = N / 2, out = new Float64Array(H), k = Math.max(0, Math.min(1, this.smoothingTimeConstant)); if (!this.__prev || this.__prev.length !== H) this.__prev = new Float64Array(H);
      for (let i = 0; i < H; i++) { const m = Math.hypot(re[i], im[i]) / N, v = k * this.__prev[i] + (1 - k) * m; this.__prev[i] = isFinite(v) ? v : 0; out[i] = this.__prev[i]; }
      return out;
    }
    getFloatFrequencyData(a) { const s = this.__spectrum(); for (let i = 0; i < Math.min(a.length, s.length); i++) a[i] = s[i] > 0 ? 20 * Math.log10(s[i]) : -Infinity; }
    getByteFrequencyData(a) { const s = this.__spectrum(), lo = this.minDecibels, r = 255 / (this.maxDecibels - lo); for (let i = 0; i < Math.min(a.length, s.length); i++) { const db = s[i] > 0 ? 20 * Math.log10(s[i]) : -1000; a[i] = Math.max(0, Math.min(255, Math.floor((db - lo) * r))); } }
  }
  function fft(re, im) {
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], k = i + j + len / 2, vr = re[k] * cr - im[k] * ci, vi = re[k] * ci + im[k] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[k] = ur - vr; im[k] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  }

  // ---------------------------------------------------------------- AudioWorklet
  const descriptors = {};  // processor name -> parameterDescriptors
  class Port extends Emitter {
    constructor(node) { super(); this.__node = node; }
    postMessage(m) { send(['msg', this.__node.__id, json(m)]); }
    start() {} close() { this.__closed = true; }
  }
  class AudioParamMap extends Map {}
  class AudioWorkletNode extends AudioNode {
    constructor(ctx, name, o = {}) {
      const ni = o.numberOfInputs ?? 1, no = o.numberOfOutputs ?? 1, desc = descriptors[name] || [];
      AudioWorkletNode.__p = { config: json({ name, numberOfInputs: ni, numberOfOutputs: no, outputChannelCount: o.outputChannelCount || [], parameterDescriptors: desc, parameterData: o.parameterData || {}, processorOptionsJson: json(o.processorOptions || {}) }) };
      super(ctx, 'worklet', o, ni, no);
      if (!(name in descriptors)) console.warn('webaudio: no worklet module registered', name);
      this.port = new Port(this); this.parameters = new AudioParamMap();
      for (const d of desc) { const p = this.__param(d.name, d.defaultValue ?? 0, d.minValue ?? -3.4e38, d.maxValue ?? 3.4e38, d.automationRate || 'a-rate'); if (o.parameterData && d.name in o.parameterData) p.__v = o.parameterData[d.name]; this.parameters.set(d.name, p); }
      live.set(this.__id, new WeakRef(this));
    }
    get __extra() { return AudioWorkletNode.__p; }
  }
  // Evaluates a worklet module on the page with a stand-in registerProcessor, to learn each processor's parameters.
  // The sound itself comes from the C++ port of the same processor (vst/engine/proc).
  async function addModule(url) {
    const text = await (await fetch(url)).text();
    const reg = (name, cls) => { if (window.__waKeepSrc) window.__waKeepSrc[name] = text; descriptors[name] = (cls && cls.parameterDescriptors) ? Array.from(cls.parameterDescriptors).map(d => Object.assign({}, d)) : []; };
    class AudioWorkletProcessor { constructor() { this.port = { postMessage() {}, onmessage: null }; } }
    try { new Function('registerProcessor', 'AudioWorkletProcessor', 'sampleRate', 'currentTime', 'currentFrame', text)(reg, AudioWorkletProcessor, B().sampleRate, 0, 0); }
    catch (e) { console.warn('webaudio: worklet module could not be read', e); }
  }

  // ---------------------------------------------------------------- ScriptProcessor (stand-in: passes audio through)
  class ScriptProcessorNode extends AudioNode { constructor(ctx, size, nin, nout) { super(ctx, 'script', null, 1, 1); this.bufferSize = size || 1024; this.onaudioprocess = null; } }

  // ---------------------------------------------------------------- media inputs: the plugin's input buses
  class MediaStreamAudioSourceNode extends AudioNode { constructor(ctx, o = {}) { MediaStreamAudioSourceNode.__p = { bus: (o.mediaStream && o.mediaStream.__bus) | 0 }; super(ctx, 'media', o, 0, 1); this.mediaStream = o.mediaStream; } get __extra() { return MediaStreamAudioSourceNode.__p; } }

  // ---------------------------------------------------------------- buffers and waves
  const bufIds = new WeakMap(); let nextBuf = 1;
  const bufGone = new FinalizationRegistry(id => send(['freebuf', id]));
  // a cheap fingerprint, so a buffer the page refilled is sent again
  const sig = b => { let s = b.length * 31 + b.numberOfChannels; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), step = Math.max(1, Math.floor(d.length / 512)); for (let i = 0; i < d.length; i += step) s = (s * 33 + Math.round(d[i] * 1e6)) | 0; } return s; };
  function upload(b) {
    let rec = bufIds.get(b); const s = sig(b);
    if (rec && rec.sig === s) return rec.id;
    if (!rec) { rec = { id: nextBuf++, sig: s }; bufIds.set(b, rec); bufGone.register(b, rec.id); } else rec.sig = s;
    const ch = []; for (let c = 0; c < b.numberOfChannels; c++) ch.push(b64(b.getChannelData(c)));
    send(['buf', rec.id, b.sampleRate, b.length, ch]); return rec.id;
  }
  // buffers are the browser's own (they also go into its OfflineAudioContext); the engine gets a copy when one is used
  const AudioBuffer = window.AudioBuffer;
  let nextWave = 1;
  class PeriodicWave { constructor(ctx, o = {}) { this.__id = nextWave++; const re = Float32Array.from(o.real || [0, 0]), im = Float32Array.from(o.imag || new Float32Array(re.length)); send(['wave', this.__id, b64(re), b64(im), o.disableNormalization ? 0 : 1]); } }

  // ---------------------------------------------------------------- the context
  let theContext = null;
  class AudioContext extends Emitter {
    constructor() {
      super(); if (theContext) return theContext; theContext = this;
      this.sampleRate = B().sampleRate || 48000; this.state = 'running'; this.baseLatency = 0; this.outputLatency = 0; this.__fixT = null;
      this.destination = new AudioDestinationNode(this); this.listener = { positionX: {}, positionY: {}, positionZ: {} };
      this.audioWorklet = { addModule };
      this.__dec = null;
    }
    get currentTime() { if (this.__fixT != null) return this.__fixT; try { return B().time(); } catch (e) { return 0; } }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
    close() { return Promise.resolve(); }
    getOutputTimestamp() { return { contextTime: this.currentTime, performanceTime: performance.now() }; }
    createGain() { return new GainNode(this); }
    createDelay(max) { return new DelayNode(this, { maxDelayTime: max || 1 }); }
    createOscillator() { return new OscillatorNode(this); }
    createConstantSource() { return new ConstantSourceNode(this); }
    createBufferSource() { return new AudioBufferSourceNode(this); }
    createBiquadFilter() { return new BiquadFilterNode(this); }
    createIIRFilter(ff, fb) { return new IIRFilterNode(this, { feedforward: ff, feedback: fb }); }
    createWaveShaper() { return new WaveShaperNode(this); }
    createStereoPanner() { return new StereoPannerNode(this); }
    createChannelSplitter(n) { return new ChannelSplitterNode(this, { numberOfOutputs: n || 6 }); }
    createChannelMerger(n) { return new ChannelMergerNode(this, { numberOfInputs: n || 6 }); }
    createDynamicsCompressor() { return new DynamicsCompressorNode(this); }
    createConvolver() { return new ConvolverNode(this); }
    createAnalyser() { return new AnalyserNode(this); }
    createScriptProcessor(size, nin, nout) { return new ScriptProcessorNode(this, size, nin, nout); }
    createMediaStreamSource(stream) { return new MediaStreamAudioSourceNode(this, { mediaStream: stream }); }
    createMediaStreamDestination() { const g = new GainNode(this); g.stream = { getTracks: () => [], getAudioTracks: () => [] }; return g; }
    createBuffer(n, len, sr) { return new AudioBuffer({ numberOfChannels: n, length: len, sampleRate: sr }); }  // the browser's own class
    createPeriodicWave(re, im, o = {}) { return new PeriodicWave(this, { real: re, imag: im, disableNormalization: o.disableNormalization }); }
    // decoding is done by the browser's own offline context, at the engine's rate
    decodeAudioData(data, ok, bad) {
      const Off = window.__waRealOffline || window.OfflineAudioContext; if (!this.__dec) this.__dec = new Off(1, 1, this.sampleRate);
      const p = this.__dec.decodeAudioData(data); p.then(b => ok && ok(b), e => bad && bad(e)); return p;
    }
  }
  // the browser's OfflineAudioContext stays, but its buffers must be accepted by the proxy (they are: upload reads any buffer)
  window.__waRealOffline = window.OfflineAudioContext;

  // notices from the engine
  window.__waNotice = list => {
    for (const n of list) {
      const r = live.get(n.node), node = r instanceof WeakRef ? r.deref() : r; if (!node) continue;
      if (n.kind === 'ended') { live.delete(n.node); node.dispatchEvent({ type: 'ended', target: node }); }
      else if (n.kind === 'msg' && node.port && !node.port.__closed) { let d; try { d = JSON.parse(n.json, unplain); } catch (e) { d = n.json; } node.port.dispatchEvent({ type: 'message', data: d, target: node.port }); }
      else if (n.kind === 'done') live.delete(n.node);
    }
  };

  // microphones and line inputs are the plugin's audio inputs; deviceId picks a bus ('bus1'..'bus4')
  const media = { getUserMedia: async c => { const id = c && c.audio && c.audio.deviceId; const want = id && (id.exact || id); const bus = /bus(\d)/.test(want || '') ? +RegExp.$1 - 1 : 0; return { __bus: bus, getTracks: () => [{ stop() {}, kind: 'audio', label: 'Plugin input ' + (bus + 1) }], getAudioTracks() { return this.getTracks(); } }; },
    enumerateDevices: async () => [1, 2, 3, 4].map(i => ({ kind: 'audioinput', deviceId: 'bus' + i, label: i === 1 ? 'Plugin input' : 'Sidechain ' + (i - 1), groupId: 'pm' })), addEventListener() {} };
  try { Object.defineProperty(navigator, 'mediaDevices', { value: media, configurable: true }); } catch (e) {}

  Object.assign(window, { AudioContext, webkitAudioContext: AudioContext, BaseAudioContext: AudioContext, AudioNode, AudioParam, AudioBuffer, PeriodicWave, GainNode, DelayNode, OscillatorNode,
    ConstantSourceNode, AudioBufferSourceNode, AudioScheduledSourceNode, BiquadFilterNode, IIRFilterNode, WaveShaperNode, StereoPannerNode, ChannelSplitterNode, ChannelMergerNode,
    DynamicsCompressorNode, ConvolverNode, AnalyserNode, AudioWorkletNode, ScriptProcessorNode, MediaStreamAudioSourceNode, AudioDestinationNode });
  window.__waFlush = flush;
})();
