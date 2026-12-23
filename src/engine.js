// engine.js — audio context, clock scheduler, module base class, params and patch cables.
'use strict';
const Engine = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC({ latencyHint: 'interactive' });
  const E = {
    ctx, bpm: 126, swing: 0, running: false,
    noise: null, uiq: [], listeners: { change: [] }, step: 0, nextTime: 0, evT: null, post: [], onStep: []
  };
  // ---------- Layers ----------
  // Two independent modular systems (Layer A and Layer B), each with its own modules, cables, chords and master
  // bus. E.mods / E.order / E.cables / E.harmony always mean the layer in context (E.L). E.V is the layer on
  // screen, which is also the one the hands work on. E.within(L, fn) runs fn with layer L in context.
  E.out = ctx.createGain(); E.out.connect(ctx.destination);
  E.outAn = ctx.createAnalyser(); E.outAn.fftSize = 2048; E.outAn.smoothingTimeConstant = 0.6; E.out.connect(E.outAn);
  // Each layer has a master bus and a silent sink. Every analyser (meters, displays, CV readers) also feeds its
  // layer's sink, so a layer's whole audio graph hangs off its bus. A layer that has been faded all the way out
  // goes to sleep: its bus is unplugged from the output and the browser stops computing any of its audio.
  const mkLayer = i => { const bus = ctx.createGain(), sink = ctx.createGain(); bus.gain.value = i ? 0 : 1; sink.gain.value = 0; sink.connect(bus); if (!i) bus.connect(E.out);
    return { i, name: 'AB'[i], mods: {}, order: [], cables: [], harmony: [], bus, sink, level: i ? 0 : 1, awake: !i, sleepT: 0 }; };
  E.layers = [mkLayer(0), mkLayer(1)]; E.L = 0; E.V = 0;
  { const ca = ctx.createAnalyser.bind(ctx); ctx.createAnalyser = (...a) => { const n = ca(...a); if (E._collect) { n._feeds = []; n.connect(E.layers[E.L].sink); } return n; }; } // only analysers inside modules (never one on the master)
  // An analyser keeps everything in front of it running, heard or not. So the wires into a module's analysers are remembered,
  // and a module with no cable at all sleeps: its analysers are unplugged and the browser stops computing its circuit.
  { const P = AudioNode.prototype, on = P.connect, off = P.disconnect;
    P.connect = function (d, ...a) { if (d?._feeds) { d._feeds.push([this, a]); (this._fed = this._fed || new Set()).add(d); if (d._asleep) return d; } return on.call(this, d, ...a); };
    P.disconnect = function (...a) { if (this._fed) for (const d of a[0] instanceof AudioNode ? (this._fed.has(a[0]) ? [a[0]] : []) : this._fed) { d._feeds = d._feeds.filter(f => f[0] !== this); this._fed.delete(d); if (d._asleep && a[0] === d) return; } return off.apply(this, a); };
    E.sleepMod = (m, yes) => { if (!!m.asleep === yes) return; m.asleep = yes; for (const n of m._srcs?.nodes || []) { if (!n._feeds) continue; n._asleep = yes; for (const [src, a] of n._feeds) { try { if (yes) off.call(src, n); else on.call(src, n, ...a); } catch (e) { /* already apart */ } } } }; }
  E.wakeLayer = L => { const Ly = E.layers[L]; clearTimeout(Ly.sleepT); if (!Ly.awake) { Ly.bus.connect(E.out); Ly.awake = true; E.fire('layersleep', { L, asleep: false }); } };
  const sleepLater = (L, ms) => { const Ly = E.layers[L]; clearTimeout(Ly.sleepT);
    Ly.sleepT = setTimeout(() => { if (Ly.level < 1e-4 && Ly.awake) { Ly.bus.disconnect(); Ly.awake = false; E.fire('layersleep', { L, asleep: true }); } }, ms); };
  ['mods', 'order', 'cables', 'harmony'].forEach(k => Object.defineProperty(E, k, { get: () => E.layers[E.L][k], set: v => { E.layers[E.L][k] = v; } }));
  E.within = (L, fn) => { const o = E.L; E.L = L; try { return fn(); } finally { E.L = o; } };
  E.RACK = 40; // how many modules the performer may put in one layer: a voice built from parts takes five or six
  E.hasLayer = L => E.layers[L].order.length > 0;
  E.layerName = L => 'Layer ' + 'AB'[L];
  // fade a layer's master bus to `to` over `sec` seconds, starting at audio time `at` (default now)
  E.fadeLayer = (L, to, sec = 0.05, at) => {
    const g = E.layers[L].bus.gain, now = ctx.currentTime, t = Math.max(now, at ?? now);
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
    if (to > 1e-4) E.wakeLayer(L);
    g.linearRampToValueAtTime(to, t + Math.max(0.01, sec));
    E.layers[L].level = to;
    if (to <= 1e-4) sleepLater(L, (t - now + Math.max(0.01, sec)) * 1000 + 1500);
    E.fire('layerfade', { L, to, sec, at: t });
  };
  // Record every node a module makes while it is being built, so the module can be removed cleanly later. The browser keeps
  // computing whatever still hangs together (a display's analyser, a delay that feeds itself), so all of it is unplugged.
  // Nodes that belong to a cable are made with E._collect off.
  E._collect = null;
  for (const name of ['Oscillator', 'ConstantSource', 'BufferSource', 'Analyser', 'BiquadFilter', 'ChannelMerger', 'ChannelSplitter', 'Convolver', 'Delay', 'DynamicsCompressor', 'Gain', 'IIRFilter', 'Panner', 'ScriptProcessor', 'StereoPanner', 'WaveShaper']) {
    const key = 'create' + name, orig = ctx[key]?.bind(ctx), source = /Oscillator|Source/.test(name); if (!orig) continue;
    ctx[key] = (...a) => { const n = orig(...a), c = E._collect; if (c) { c.nodes?.push(n); if (source) c.push(n); } return n; };
  }
  // Let go of an AudioWorkletNode for good. Its processor has to stop on { end: 1 }; without that, and with an open message
  // port, the browser keeps the node and everything it points to until the page is closed
  E.endNode = node => { if (!node) return; try { node.disconnect(); } catch (e) { /* not connected */ } node.onprocessorerror = null; node.port.onmessage = null; node.port.postMessage({ end: 1 }); setTimeout(() => node.port.close(), 500); };
  E.noise = DSP.noiseBuffer(ctx, 2);
  E.lfsr = DSP.lfsrBuffer(ctx, false);
  E.lfsrShort = DSP.lfsrBuffer(ctx, true);

  E.on = (ev, fn) => { (E.listeners[ev] = E.listeners[ev] || []).push(fn); (E._heard || E._collect?.heard)?.push([ev, fn]); }; // a module's listeners, and its panel's (E._heard, ui.js), leave with it
  E.off = (ev, fn) => { E.listeners[ev] = (E.listeners[ev] || []).filter(f => f !== fn); };
  E.fire = (ev, d) => (E.listeners[ev] || []).forEach(f => f(d));
  // Run fn when the audio clock reaches time t (for playheads, LEDs)
  E.at = (t, fn) => E.uiq.push({ t, fn });
  E.flushUI = () => {
    const now = ctx.currentTime;
    if (!E.uiq.length) return;
    const keep = [];
    for (const q of E.uiq) { if (q.t <= now) { try { q.fn(); } catch (e) { console.error(e); } } else keep.push(q); }
    E.uiq = keep.length > 400 ? keep.slice(-400) : keep;
  };
  E.sixteenth = () => 60 / E.bpm / 4;

  // ---------- Params ----------
  class Param {
    constructor(mod, key, o) {
      Object.assign(this, { mod, key, label: o.label || key.toUpperCase(), min: o.min ?? 0, max: o.max ?? 1, curve: o.curve || 'lin',
        steps: o.steps || null, unit: o.unit || '', fmt: o.fmt || null, apply: o.apply || null, ar: o.ar || null, color: o.color || null, small: !!o.small });
      this.n = 0; this.listeners = [];
      // modulation (a cable dropped on the knob): an offset in knob units added on top of where the knob sits
      // canMod: a knob the AI may pick for modulation by itself. modable: a knob that takes a cable at all, which is every
      // one of them: stepped knobs and switches too (see "Knob modulation" below)
      this.canMod = o.mod ?? (!o.nomod && !this.steps); this.modable = o.mod !== false; this.slow = !!o.nomod;
      this.isSwitch = !!this.steps && this.steps.length === 2;
      this.mv = 0; this.modDepth = this.isSwitch ? 1 : this.steps ? 0.5 : 0.3;
      let n = DSP.clamp(o.def != null ? o.def : 0.5);
      if (this.steps) n = Math.round(n * (this.steps.length - 1)) / Math.max(1, this.steps.length - 1);
      this.n = this.defN = n;
      // o.ar(value) lists the [AudioParam, value, smoothing time] triples this knob drives. That is all the engine needs
      // to turn the knob smoothly and, when a cable is dropped on it, to run the modulation at audio rate.
      if (this.ar && !this.apply) this.apply = v => { for (const [prm, x, tc] of this.ar(v)) { const t = ctx.currentTime; prm.cancelScheduledValues(t); prm.setTargetAtTime(x, t, tc || 0.02); } };
    }
    at(n) { return this.curve === 'exp' ? this.min * Math.pow(this.max / this.min, n) : this.min + (this.max - this.min) * n; }
    get nm() { // where the knob is, with modulation. While a note or a clock is being handled, that is where it will be when the event sounds
      if (this.gates && E.evT != null) return DSP.clamp(this.n + gateShift(this, E.evT));
      return this.mv ? DSP.clamp(this.n + this.mv) : this.n;
    }
    get value() {
      const n = this.nm;
      if (this.steps) return Math.round(n * (this.steps.length - 1));
      if (this.curve === 'exp') return this.min * Math.pow(this.max / this.min, n);
      return this.min + (this.max - this.min) * n;
    }
    get choice() { return this.steps ? this.steps[this.value] : null; }
    normOf(choice) {
      if (!this.steps) return null;
      const c = String(choice).toUpperCase(), all = this.steps.map(s => String(s).toUpperCase()); let i = all.indexOf(c); if (i < 0) i = all.findIndex(s => s.split(' · ')[0] === c); // 'LADDER 70' is enough for 'LADDER 70 · after Moog'
      return i < 0 ? null : i / Math.max(1, this.steps.length - 1);
    }
    display() {
      if (this.steps) return String(this.choice);
      if (this.fmt) return this.fmt(this.value);
      const v = this.value;
      const s = Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
      return s + this.unit;
    }
    setNorm(n, silent) {
      n = DSP.clamp(n);
      if (this.steps) n = Math.round(n * (this.steps.length - 1)) / Math.max(1, this.steps.length - 1);
      const changed = n !== this.n; this.n = n;
      if (this._ar) this._ar.set(n);
      else if (this.apply && (changed || silent)) { try { this.apply(this.value, this); } catch (e) { console.error(e); } }
      if (!silent || changed) this.listeners.forEach(f => f(this));
    }
  }
  E.Param = Param;

  // ---------- Modules ----------
  class Module {
    constructor(id, o) {
      this.id = id; this.name = o.name; this.sub = o.sub || ''; this.width = o.width || 240; this.stripe = o.stripe || '#888';
      this.family = o.family || ''; this.params = {}; this.ins = {}; this.outs = {}; this.paramOrder = [];
    }
    p(key, o) { const pr = new Param(this, key, o); this.params[key] = pr; this.paramOrder.push(key); return pr; }
    v(key) { return this.params[key].value; }
    // audio input: cables connect into node
    inAudio(name, node, desc) { this.ins[name] = { kind: 'sig', jt: 'audio', node, desc }; }
    // CV input: a scaling gain feeding one or more AudioParams
    inCV(name, targets, scale, desc) {
      const g = ctx.createGain(); g.gain.value = scale;
      (Array.isArray(targets) ? targets : [targets]).forEach(t => g.connect(t));
      this.ins[name] = { kind: 'sig', jt: 'cv', node: g, desc };
      return g;
    }
    // E.replaying: the page was stalled and is catching up on steps whose time has passed. Clocks still count them, but
    // nothing may sound late, so notes and triggers from the past are dropped (the audio thread already played its share).
    inEvent(name, handler, desc) {
      const m = this, clock = name.startsWith('CLK') || name.startsWith('RST');
      const h = ev => { const was = E.evT; E.evT = ev.time; try { take(ev); } finally { E.evT = was; } };
      const take = ev => {
        if (E.replaying && !clock && ev.time < ctx.currentTime - 0.04) return;
        // a chord travels down one cable as ev.midis; modules that can play several notes at once get each of them
        if (ev.midis && m.polyNotes) { const n = ev.midis.length; for (const midi of ev.midis) handler.call(m, { ...ev, midi, midis: null, vel: (ev.vel ?? 0.8) / Math.sqrt(1 + (n - 1) * 0.5) }); return; }
        handler.call(m, ev);
      };
      this.ins[name] = { kind: 'ev', jt: 'ev', handler: h, mod: this, port: name, desc };
    }
    outAudio(name, node, desc, cv) { this.outs[name] = { kind: 'sig', jt: cv ? 'cv' : 'audio', node, desc }; }
    outEvent(name, desc) { this.outs[name] = { kind: 'ev', jt: 'ev', targets: [], desc }; }
    emit(name, ev) { const o = this.outs[name]; if (o) for (const t of o.targets) t.handler(ev); }
    tick() {} // called every scheduler pass: (from, to)
  }
  E.Module = Module;

  // Build a module and remember the sources it started
  E.build = (fn) => { E._collect = Object.assign([], { nodes: [], heard: [] }); let m; try { m = fn(); } finally { m && (m._srcs = E._collect); E._collect = null; } return m; };
  E.newId = (prefix, reserved) => { for (let i = 2; ; i++) { const id = prefix + i; if (!E.mods[id] && !(reserved && reserved.has(id))) return id; } };
  E.remove = (id) => {
    const m = E.mods[id]; if (!m) return false;
    E.cables.filter(c => c.from.mod === id || c.to.mod === id).forEach(c => E.disconnect(c));
    for (const s of m._srcs || []) { try { s.stop(); } catch (e) { /* not started */ } try { s.disconnect(); } catch (e) { /* none */ } }
    if (m.lfo) { try { m.lfo.stop(); } catch (e) { /* stopped */ } }
    if (m.dispose) { try { m.dispose(); } catch (e) { /* gone */ } } // e.g. Duet lets go of the audio interface
    for (const o of Object.values(m.outs)) if (o.node) { try { o.node.disconnect(); } catch (e) { /* none */ } }
    for (const n of m._srcs?.nodes || []) { try { n.disconnect(); } catch (e) { /* none */ } }
    m.disposed = true; m.ui = null;
    delete E.mods[id]; E.order = E.order.filter(x => x !== id);
    E.fire('modules', { type: 'remove', id });
    for (const [ev, f] of [...(m._srcs?.heard || []), ...(m._heard || [])]) E.off(ev, f);
    m._srcs = m._heard = null;
    return true;
  };
  E.add = (mod) => {
    mod.layer = E.L; E.mods[mod.id] = mod; E.order.push(mod.id);
    for (const k of mod.paramOrder) { const p = mod.params[k]; if (p.apply) { try { p.apply(p.value, p); } catch (e) { console.error(mod.id, k, e); } } }
    return mod;
  };

  // ---------- Cables ----------
  const COLORS = ['#e8453c', '#f2b632', '#3e8ef0', '#45c46a', '#ef7d2e', '#a46ff0', '#e9e6dc', '#ff5fa2', '#2fd0c0'];
  let colorIx = 0;
  // ---------- Knob modulation ----------
  // Every knob and switch can take a cable (Massive-style): the cable lands on input "@key", whose gain is the
  // modulation depth. It takes any kind of cable:
  //  * a signal (audio or CV) is read 40 times a second and added on top of where the knob sits. A stepped knob moves
  //    to the nearest position; a switch flips while the signal is above a quarter of full level.
  //  * a gate, note or clock pulse pushes the knob by its depth while it is high. On a switch it flips it for as long
  //    as the gate lasts. A trigger has no length: it flips a switch, and moves a stepped knob on by one position.
  // Gates are kept as a list with their exact times (p.gates), because notes are handled up to 0.3 s before they sound.
  const HIGH = 0.25;
  E.modIn = (id, key) => {
    const m = E.mods[id], p = m?.params[key]; if (!p || !p.modable) return null;
    const name = '@' + key;
    if (!m.ins[name]) {
      const g = ctx.createGain(), an = ctx.createAnalyser(); g.gain.value = p.modDepth; an.fftSize = 32;
      g.connect(an); an.connect(E.layers[E.L].sink); // reaches the speakers through its layer's sink
      m.ins[name] = { kind: 'any', jt: 'cv', node: g, an, buf: new Float32Array(32), key, knob: true, mod: m, port: name, handler: ev => gateIn(p, m.ins[name], ev), desc: p.isSwitch ? `a gate flips ${p.label}` : `modulates ${p.label}` };
    }
    return m.ins[name];
  };
  function gateIn(p, i, ev) {
    const t = ev.time ?? ctx.currentTime, G = p.gates; if (!G || (E.replaying && t < ctx.currentTime - 0.04)) return;
    const dur = ev.dur > 0 ? (ev.kind === 'tick' ? ev.dur / 2 : ev.dur) : 0, last = G[G.length - 1];
    while (G.length > 1 && G[G.length - 1].t >= t) G.pop(); // a new gate cuts off the rest of the old one
    const at = G[G.length - 1] || last;
    if (!dur && p.steps) { G.push({ t, on: 0, add: at.add + 1 }); return; }
    const end = t + (dur || E.sixteenth()); G.push({ t, on: 1, add: at.add }, { t: end, on: 0, add: at.add });
    if (i.src) { const o = i.src.offset; o.cancelScheduledValues(t); o.setValueAtTime(1, Math.max(t, ctx.currentTime)); o.setValueAtTime(0, Math.max(end, ctx.currentTime + 0.001)); }
  }
  function gateShift(p, t) {
    const G = p.gates; let g = G[0]; for (const x of G) if (x.t <= t) g = x; else break;
    if (p.isSwitch) return ((g.on ? 1 : 0) + g.add) % 2 ? 1 - 2 * p.n : 0;
    if (!p.steps) return g.on * p.modDepth;
    const N = p.steps.length, at = Math.round(p.n * (N - 1)), top = Math.round(DSP.clamp(p.n + g.on * p.modDepth) * (N - 1)) - at;
    return ((at + top + g.add) % N) / (N - 1) - p.n;
  }
  function plugKnob(m, i, gate) { // a cable has just landed on a knob
    const p = m.params[i.key]; E.arOn(p); if (!gate) return;
    p.gates = [{ t: -1, on: 0, add: 0 }]; if (p.steps) return;
    const col = E._collect; E._collect = null; i.src = ctx.createConstantSource(); i.src.offset.value = 0; i.src.start(); i.src.connect(i.node); E._collect = col;
  }
  function unplugKnob(m, i) {
    const p = m.params[i.key]; p._ar?.off(); if (i.src) { try { i.src.stop(); i.src.disconnect(); } catch (e) { /* gone */ } i.src = null; }
    p.gates = null; p.mv = 0; p._am = 0; try { p.apply?.(p.value, p); } catch (e) { /* ignore */ } p.listeners.forEach(f => f(p));
  }
  E.setModDepth = (id, key, d) => {
    const m = E.mods[id], p = m?.params[key]; if (!p) return;
    p.modDepth = DSP.clamp(d, -1, 1); const i = m.ins['@' + key]; if (i) i.node.gain.setTargetAtTime(p.modDepth, ctx.currentTime, 0.03);
    E.fire('moddepth', { id, key, d: p.modDepth });
  };
  E.isModPort = port => port && port[0] === '@';
  function modPass() {
    const now = ctx.currentTime;
    for (const Ly of E.layers) for (const c of Ly.cables) {
      if (c.to.port[0] !== '@') continue;
      const m = Ly.mods[c.to.mod], i = m?.ins[c.to.port]; if (!i) continue;
      const p = m.params[i.key]; let v;
      if (p.gates) { const G = p.gates; while (G.length > 1 && G[1].t <= now) G.shift(); v = gateShift(p, now); }
      else {
        i.an.getFloatTimeDomainData(i.buf); v = i.buf[31]; if (!(v === v)) v = 0; v = Math.max(-1.5, Math.min(1.5, v));
        if (p.isSwitch) { const was = p.mv !== 0; v = v > (was ? HIGH * 0.8 : HIGH) ? 1 - 2 * p.n : 0; } // a little slack, so a noisy signal does not chatter
        else if (p.steps) { const N = p.steps.length - 1, x = DSP.clamp(p.n + v) * N, cur = DSP.clamp(p.n + p.mv) * N; v = (Math.abs(x - cur) > 0.62 ? Math.round(x) : Math.round(cur)) / N - p.n; }
      }
      if (p._ar) { p.mv = v; continue; } // already running at audio rate; the reading above only moves the ring on the knob
      // Knobs that take a while to act on (a new reverb room, another model) are turned less often, so that turning them
      // never takes more than a few percent of the time
      if (Math.abs(v - (p._am ?? 0)) > (p.slow ? 0.02 : 0.0015)) {
        if (p._next > now) continue;
        p.mv = p._am = v; const t0 = performance.now();
        E.within(Ly.i, () => { try { p.apply?.(p.value, p); } catch (e) { /* ignore */ } if (p.steps) p.listeners.forEach(f => f(p)); });
        const ms = performance.now() - t0; p._next = ms > 1.5 ? now + ms * 0.02 : 0;
      }
    }
  }
  // Audio-rate modulation. Knob position + cable are summed as signals and pass through a curve that turns "where the
  // knob is" into the real value (Hz, gain, seconds), then straight into the AudioParam. No 40-times-a-second steps.
  const CURVE_N = 4097;
  E.arOn = p => {
    if (!p.ar || p._ar) return; const i = p.mod.ins['@' + p.key]; if (!i) return;
    const col = E._collect; E._collect = null; // these nodes belong to the cable, not to the module
    const base = ctx.createConstantSource(), sum = ctx.createGain(); base.offset.value = p.n; base.start(); base.connect(sum); i.node.connect(sum); E._collect = col;
    const lo = p.ar(p.at(0)), wires = lo.map(([prm], j) => {
      const c = new Float32Array(CURVE_N), half = (CURVE_N - 1) / 2; for (let k = 0; k < CURVE_N; k++) c[k] = p.ar(p.at(Math.max(0, (k - half) / half)))[j][1];
      const sh = ctx.createWaveShaper(); sh.curve = c; sum.connect(sh); const t = ctx.currentTime; prm.cancelScheduledValues(t); prm.setValueAtTime(0, t); sh.connect(prm); return { sh, prm };
    });
    p._ar = {
      set: n => base.offset.setTargetAtTime(n, ctx.currentTime, 0.015),
      off: () => { wires.forEach(w => { try { w.sh.disconnect(); } catch (e) { /* gone */ } }); try { i.node.disconnect(sum); base.stop(); base.disconnect(); } catch (e) { /* gone */ } p._ar = null; const v = p.ar(p.at(p.n)); wires.forEach((w, j) => w.prm.setValueAtTime(v[j][1], ctx.currentTime)); }
    };
  };
  E.findCable = (toMod, toPort) => E.cables.find(c => c.to.mod === toMod && c.to.port === toPort);
  // E.only(m, 'shim', src, dst): plug src into dst only while a knob is above its lowest position or has a cable. For the
  // costly parts of an effect that a knob at zero makes silent. `ring`: seconds it may still be heard after that
  E.only = (m, key, src, dst, ring = 0.5) => {
    const p = m.params[key]; let on = false, idle = 0;
    const need = () => p.n > 0 || !!p._ar || !!p.gates || E.layers.some(Ly => Ly.mods[m.id] === m && Ly.cables.some(c => c.to.mod === m.id && c.to.port === '@' + key));
    const upd = () => { const yes = need(); clearTimeout(idle); if (yes && !on) { on = true; src.connect(dst); } else if (!yes && on) idle = setTimeout(() => { if (on && !need()) { on = false; try { src.disconnect(dst); } catch (e) { /* removed */ } } }, ring * 1000); };
    p.listeners.push(upd); E.on('change', upd); upd();
  };
  E.canConnect = (from, to) => {
    const o = E.mods[from.mod]?.outs[from.port], i = E.mods[to.mod]?.ins[to.port] || (E.isModPort(to.port) && E.modIn(to.mod, to.port.slice(1)));
    if (!o || !i) return false;
    if (i.knob && from.mod === to.mod) return false;
    return i.knob || i.gateIn || (o.kind === 'ev') === (i.kind === 'ev'); // a gateIn takes anything
  };
  const wire = (o, i) => o.poly && i.poly ? o.poly : o.node; // between two workshop parts a cable carries every voice (parts.js)
  E.connect = (from, to, opt = {}) => {
    if (!E.canConnect(from, to)) return null;
    const old = E.findCable(to.mod, to.port); if (old) E.disconnect(old);
    const o = E.mods[from.mod].outs[from.port], i = E.mods[to.mod].ins[to.port];
    if (o.kind === 'ev') o.targets.push(i); else wire(o, i).connect(i.node);
    const c = { id: 'c' + Math.random().toString(36).slice(2, 8), from: { ...from }, to: { ...to }, color: opt.color || COLORS[colorIx++ % COLORS.length], born: performance.now() };
    if (i.knob) plugKnob(E.mods[to.mod], i, o.kind === 'ev');
    E.cables.push(c);
    E.fire('change', { type: 'connect', cable: c, ai: opt.ai });
    return c;
  };
  E.disconnect = (c, opt = {}) => {
    const o = E.mods[c.from.mod].outs[c.from.port], i = E.mods[c.to.mod].ins[c.to.port];
    if (o.kind === 'ev') o.targets = o.targets.filter(t => t !== i);
    else { try { wire(o, i).disconnect(i.node); } catch (e) { /* already gone */ } }
    if (i.knob) unplugKnob(E.mods[c.to.mod], i);
    E.cables = E.cables.filter(x => x !== c);
    E.fire('change', { type: 'disconnect', cable: c, ai: opt.ai });
  };
  E.clearCables = () => [...E.cables].forEach(c => E.disconnect(c));
  E.cablesFrom = (mod, port) => E.cables.filter(c => c.from.mod === mod && (!port || c.from.port === port));

  // ---------- Song harmony ----------
  // Segments of chord roots (scale degrees) laid on the 16th-note grid. Sequencers set to follow the song add the
  // current chord root to every note, so one pattern moves through the progression diatonically.
  E.harmony = [];
  E.setHarmony = (start, chords, barsPer = 1) => { E.harmony = E.harmony.filter(h => h.start < start).slice(-3); E.harmony.push({ start, chords: chords.slice(), barsPer }); E.fire('harmony', E.harmony[E.harmony.length - 1]); };
  E.chordAt = step => {
    let h = null; for (const s of E.harmony) if (s.start <= step) h = s;
    if (!h || !h.chords.length) return 0;
    const i = Math.floor((step - h.start) / (16 * h.barsPer)), n = h.chords.length;
    return h.chords[((i % n) + n) % n];
  };
  // ---------- Scheduler ----------
  // how far ahead events are scheduled: 0.1 s while the page keeps up, so an edit is heard almost at once. The page's own
  // work (AI moves, animations, canvases) can hold up the 25 ms timer for 200 ms or more on a busy machine; events
  // scheduled after their time play late and the groove drags. So every pass measures how late it comes: after a hold-up
  // the scheduler at once looks far enough ahead (0.3 s at most) to ride over another one like it, and after ten calm
  // seconds it comes back down a little at a time. It starts at 0.3 s, because loading is the busiest moment of all.
  // The first hold-up of a kind, and any longer than that, is covered by the audio thread (worklets.js): with every pass
  // it gets the plan for the next PLAN steps of every sequencer and drum machine wired straight to the clock and
  // playing a main voice.
  const NEAR = 0.1, FAR = 0.3, PLAN = 16; let look = FAR, calm = 0, lastPass = 0;
  E.lookahead = FAR;
  // late: ms since the last pass. Returns the lookahead in seconds
  E.lookFor = (late, now) => {
    const need = Math.min(FAR, Math.max(NEAR, late / 1000 * 1.25 + 0.04));
    if (need >= look - 0.01) { look = Math.max(look, need); calm = now; } else if (now - calm > 10000) look = Math.max(need, look - Math.min(late, 50) / 1000 * 0.1);
    return E.lookahead = look;
  };
  // which modules have a cable. m.alwaysOn: the module works without one (it records, or it is heard by itself)
  const naps = () => { for (const Ly of E.layers) { const has = new Set(); for (const c of Ly.cables) { has.add(c.from.mod); has.add(c.to.mod); } for (const id in Ly.mods) { const m = Ly.mods[id]; E.sleepMod(m, !m.alwaysOn && !has.has(id)); } } };
  E.on('change', naps); E.on('modules', naps);
  const swingOf = (step, dur) => E.swingGrid === '8TH' ? [0, 0.6, 1.2, 0.6][((step % 4) + 4) % 4] * E.swing * dur : (step % 2 === 1) ? E.swing * dur * 0.5 : 0;
  E.tickStep = -1; E.replaying = false; let epoch = 0, planT = 0;
  function plan() {
    const dur = E.sixteenth(), ticks = [], ev = [];
    for (let i = 0; i < PLAN; i++) { const step = E.step + i; ticks.push({ step, dur, t: E.nextTime + i * dur + swingOf(step, dur) }); }
    for (const Ly of E.layers) {
      if (!Ly.awake || !Ly.mods.clock) continue;
      E.within(Ly.i, () => { for (const t of Ly.mods.clock.outs.CLK.targets) if (t.mod?.dryRun && t.port === 'CLK') { try { t.mod.dryRun(ticks, (tk, x) => ev.push({ ...x, step: tk.step })); } catch (e) { console.error('plan', t.mod.id, e); } } });
    }
    return ev.sort((a, b) => a.t - b.t);
  }
  let napIn = 0;
  function pass() {
    if (--napIn < 0) { napIn = 20; naps(); }
    const now = ctx.currentTime;
    const wall = performance.now(), horizon = now + E.lookFor(lastPass ? wall - lastPass : 0, wall), on = E.audio?.on; lastPass = wall;
    let ticked = false;
    if (E.running) {
      if (E.nextTime < now - (on ? 8 : 0.2)) E.nextTime = now + 0.02;
      E.replaying = on && E.nextTime < now - 0.04;
      while (E.nextTime < horizon) {
        const t = E.nextTime, dur = E.sixteenth();
        // swing: 16TH delays every other 16th; 8TH (jazz, hip hop shuffle) delays the off-beat 8th toward a triplet feel
        const sw = swingOf(E.step, dur);
        // both layers run on the same transport so they stay in time and can crossfade on the beat
        for (const f of E.onStep) { try { f(E.step, t); } catch (e) { console.error(e); } } // a score's changes land here, before the step they belong to is played (director.js)
        E.tickStep = E.step; ticked = true;
        for (const Ly of E.layers) { const clock = Ly.mods.clock; if (clock) E.within(Ly.i, () => clock.emitTick(t + sw, E.step, dur)); }
        E.tickStep = -1; E.step++;
        E.nextTime += dur;
      }
      E.replaying = false;
    }
    for (const Ly of E.layers) {
      if (!Ly.order.length) continue;
      E.within(Ly.i, () => { for (const id of Ly.order) { const m = Ly.mods[id]; if (!m) continue; if (m.tick !== Module.prototype.tick) m.tick(now, horizon); } });
    }
    // after every module has ticked: hooks such as the logic modules' settle loop (logicmods.js)
    for (const f of E.post) { try { f(now, horizon); } catch (e) { console.error(e); } }
    if (on) {
      const again = E.running && (ticked || now - planT > 0.1); // refresh the plan with every step, and after edits between steps
      if (again) planT = now;
      E.audio.flush(E.running ? { epoch, commit: E.step - 1, ...(again ? { plan: plan() } : {}) } : null);
    }
  }
  // setInterval keeps running when the tab is hidden (throttled), rAF does not
  setInterval(() => { pass(); modPass(); }, 25);
  E.start = () => { if (E.running) return; E.running = true; E.step = 0; epoch++; E.layers.forEach(Ly => { Ly.harmony = []; }); E.nextTime = ctx.currentTime + 0.06; E.fire('transport', true); };
  E.stop = () => { if (!E.running) return; E.running = false; epoch++; E.audio?.flush({ epoch, plan: [] }); E.fire('transport', false); };
  E.setBpm = (b) => { E.bpm = DSP.clamp(b, 40, 220); E.fire('bpm', E.bpm); };
  return E;
})();
