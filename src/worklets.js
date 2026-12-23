// worklets.js: everything that runs on the browser's audio thread, plus the small main-thread side that talks to it.
//
//  * conductor  keeps the beat. The page works out notes 0.1 to 0.3 s ahead and also sends a plan for the next two bars'
//               worth of steps. If the page stalls (a busy screen, a long AI thought) and a step was never confirmed,
//               the conductor plays it from the plan, on time. When the page comes back it carries on from there.
//  * voice      the note engine of the main voices: pitch with glide, filter envelope, amplifier, wobble LFO, all
//               calculated for every single sample and wired into the voice's oscillators and filters.
//  * drums      plays the drum hits. Synthesised kits are rendered to samples whenever a knob changes.
//  * tap        hands blocks of audio to the page (tape memories, the critic, the recorder).
//
// If a browser cannot load it, AudioThread.ready resolves to false and each module keeps its older main-thread path.
'use strict';
const AudioThread = (() => {
  const E = Engine, ctx = E.ctx;

  // ---------- the code that runs on the audio thread (sent as text) ----------
  const processors = () => {
    const G = globalThis.PatchMind = globalThis.PatchMind || { voices: new Map(), covered: new Map(), committed: -1, epoch: 0 };
    const insert = (q, e) => { let i = q.length; while (i > 0 && q[i - 1].t > e.t) i--; q.splice(i, 0, e); };

    class Conductor extends AudioWorkletProcessor {
      constructor() {
        super(); this.plan = []; this.played = 0; this.beat = 0; this.wall = Date.now(); this.t0 = currentTime; this.drop = 0;
        this.port.onmessage = ({ data: d }) => {
          if (d.ev) for (const e of d.ev) this.take(e);
          if (d.set) for (const s of d.set) G.voices.get(s.v)?.set(s);
          if (d.epoch != null && d.epoch !== G.epoch) { G.epoch = d.epoch; G.covered.clear(); G.committed = -1; this.plan = []; }
          if (d.commit != null) { G.committed = d.commit; for (const k of G.covered.keys()) if (k < d.commit - 64) G.covered.delete(k); }
          if (d.plan) this.plan = d.plan.filter(e => !G.covered.has(e.step));
          if (d.hush) for (const v of G.voices.values()) v.hush();
        };
      }
      take(e) {
        if (e.step >= 0 && G.covered.has(e.step)) return;  // the conductor already played this step from the plan
        if (e.t < currentTime - 0.06) return;              // too late to be musical
        G.voices.get(e.v)?.push(e);
      }
      process() {
        const edge = currentTime + 0.012;
        while (this.plan.length && this.plan[0].t < edge) {
          const e = this.plan.shift(); if (e.step <= G.committed) continue;
          G.covered.set(e.step, 1); if (e.t > currentTime - 0.06) { G.voices.get(e.v)?.push(e); this.played++; }
        }
        // the audio clock should advance exactly as fast as the wall clock; when it falls behind, sound was dropped
        if (++this.beat % 94 === 0) {
          const wall = (Date.now() - this.wall) / 1000, aud = currentTime - this.t0, lost = wall - aud;
          this.port.postMessage({ played: this.played, lost: Math.max(0, lost), wall }); this.played = 0; this.wall = Date.now(); this.t0 = currentTime;
        }
        return true;
      }
    }
    registerProcessor('pm-conductor', Conductor);

    // a voice's control signals: output 0 pitch (Hz), 1 filter envelope, 2 amplifier, 3 wobble LFO
    class Voice extends AudioWorkletProcessor {
      constructor(o) {
        super(); const p = o.processorOptions; this.key = p.key; this.q = []; this.f = this.ft = p.f || 110; this.fa = 1; this.env = 0; this.envT = 0; this.envA = 1; this.amp = 0; this.ampT = 0; this.ampA = 0.001;
        this.st = []; this.ph = 0; this.rate = 1; this.shape = 0; this.arp = null; this.steps = null; this.dead = false; G.voices.set(this.key, this);
      }
      push(e) { insert(this.q, e); }
      set(s) { if (s.rate != null) this.rate = s.rate; if (s.shape != null) this.shape = s.shape; if (s.dispose) { this.dead = true; G.voices.delete(this.key); } }
      hush() { this.q.length = 0; this.st.length = 0; this.arp = null; this.steps = null; this.ampT = 0; this.ampA = this.co(0.02); }
      co(tc) { return tc > 0 ? 1 - Math.exp(-1 / (tc * sampleRate)) : 1; }
      start(e, now) {
        if (e.off) { this.st = []; this.arp = null; this.steps = null; this.ampT = 0; this.ampA = this.co(e.off); return; } // a key was let go
        this.ft = e.f; this.fa = e.gl > 0.0007 ? this.co(e.gl) : 1; this.st = [];
        const at = (d, k, v, tc) => this.st.push({ t: now + d, k, v, a: this.co(tc) });
        this.arp = e.arp ? { iv: e.arp, fr: e.frame, f: e.f, i: 0, t: now, end: now + e.dur } : null;
        if (e.chip) { this.steps = { t0: now, dec: e.chip, pk: e.pk, end: now + e.dur, i: -1 }; return; }
        this.steps = null;
        if (!e.leg) {
          if (e.lfo) this.ph = 0;
          if (e.ea > 0) { this.envT = e.e0; this.envA = this.co(e.ea); } else { this.env = e.e0; this.envT = e.e0; }
          at(e.ed, 'e', 0, e.etc);
          this.ampT = e.pk; this.ampA = this.co(e.at);
          if (e.sus != null) at(e.sd, 'a', e.pk * e.sus, e.stc);
        } else if (e.pk != null) { this.ampT = e.pk; this.ampA = this.co(e.at); }
        at(e.dur, 'a', 0, e.rel);
        this.st.sort((a, b) => a.t - b.t);
      }
      process(_, outs) {
        const F = outs[0][0], V = outs[1][0], A = outs[2][0], L = outs[3][0], n = F.length, dt = 1 / sampleRate; let t = currentTime;
        for (let i = 0; i < n; i++, t += dt) {
          while (this.q.length && this.q[0].t <= t) this.start(this.q.shift(), t);
          while (this.st.length && this.st[0].t <= t) { const s = this.st.shift(); if (s.k === 'e') { this.envT = s.v; this.envA = s.a; } else { this.ampT = s.v; this.ampA = s.a; } }
          const ar = this.arp; if (ar && t >= ar.t && t < ar.end) { this.ft = ar.f * ar.iv[ar.i++ % ar.iv.length]; this.fa = 1; ar.t += ar.fr; }
          this.f += (this.ft - this.f) * this.fa; this.env += (this.envT - this.env) * this.envA;
          const c = this.steps;
          if (c) { if (t >= c.end) { this.amp = this.ampT = 0; this.steps = null; } else { const k = Math.floor((t - c.t0) * 60); if (k !== c.i) { c.i = k; this.amp = this.ampT = Math.round(15 * Math.exp(-k / 60 / c.dec)) / 15 * c.pk; } } }
          else this.amp += (this.ampT - this.amp) * this.ampA;
          if (this.amp < 1e-7 && this.ampT === 0) this.amp = 0;
          this.ph += this.rate * dt; if (this.ph >= 1) this.ph -= Math.floor(this.ph); const p = this.ph;
          F[i] = this.f; V[i] = this.env; A[i] = this.amp;
          L[i] = this.shape === 0 ? Math.sin(p * 2 * Math.PI) : this.shape === 1 ? (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4) : this.shape === 2 ? (p < 0.5 ? 2 * p : 2 * p - 2) : p < 0.5 ? 1 : -1;
        }
        return !this.dead;
      }
    }
    registerProcessor('pm-voice', Voice);

    // drum player: output 0 is the kit mix, outputs 1.. are single drums
    class DrumPlayer extends AudioWorkletProcessor {
      constructor(o) {
        super(); this.key = o.processorOptions.key; this.buf = new Map(); this.q = []; this.on = []; this.dead = false; G.voices.set(this.key, this);
        this.port.onmessage = ({ data: d }) => { if (d.end) return; if (d.keep) for (const k of [...this.buf.keys()]) if (!d.keep.some(x => k.startsWith(x + '/'))) this.buf.delete(k); if (d.key) this.buf.set(d.key, d.ch); };
      }
      push(e) { insert(this.q, e); }
      set(s) { if (s.dispose) { this.dead = true; G.voices.delete(this.key); } }
      hush() { this.q.length = 0; for (const v of this.on) { v.tc = 0.01; v.hold = 0; } }
      process(_, outs) {
        const n = outs[0][0].length, sr = sampleRate, end = currentTime + n / sr;
        while (this.q.length && this.q[0].t < end) {
          const e = this.q.shift(), ch = this.buf.get(e.b), off = Math.max(0, Math.round((e.t - currentTime) * sr));
          if (e.choke) for (const v of this.on) if (v.lane === e.choke) { v.cut = off; }
          if (ch) this.on.push({ ch, p: -off * 1, r: e.r || 1, g: e.g, out: e.o, lane: e.lane, hold: e.hold ?? 1e9, tc: e.tc || 0.01, k: 1, wait: off, age: 0, cut: -1 });
        }
        for (const v of this.on) {
          const o = outs[v.out] || outs[0], l = v.ch[0], r = v.ch[1] || l, len = l.length - 1; let p = v.wait ? 0 : v.p, a = Math.exp(-1 / (v.tc * sr)), cutA = Math.exp(-1 / (0.005 * sr));
          for (let i = v.wait; i < n; i++) {
            if (p >= len) break;
            if (v.cut === i) { v.hold = 0; a = cutA; v.tc = 0.005; v.cut = -1; }
            if (v.age++ / sr > v.hold) v.k *= a;
            const j = p | 0, f = p - j, g = v.g * v.k; o[0][i] += (l[j] + (l[j + 1] - l[j]) * f) * g; o[1][i] += (r[j] + (r[j + 1] - r[j]) * f) * g; p += v.r;
          }
          v.p = p; v.wait = 0; if (p >= len || v.k < 1e-4) v.done = true;
        }
        if (this.on.length) this.on = this.on.filter(v => !v.done);
        if (this.on.length > 40) this.on.splice(0, this.on.length - 40);
        return !this.dead;
      }
    }
    registerProcessor('pm-drums', DrumPlayer);

    // tap: collect `size` frames, then send them to the page with the exact time they ended
    class Tap extends AudioWorkletProcessor {
      constructor(o) {
        super(); const p = o.processorOptions; this.n = p.channels; this.size = p.size; this.w = 0; this.b = this.fresh(); this.live = true;
        this.port.onmessage = ({ data }) => { if (data === 'flush') this.send(); if (data === 'stop') { this.send(); this.live = false; this.port.postMessage({ end: true }); } };
      }
      fresh() { return Array.from({ length: this.n }, () => new Float32Array(this.size)); }
      send() { if (!this.w) return; const ch = this.w === this.size ? this.b : this.b.map(c => c.slice(0, this.w)); this.port.postMessage({ ch, t: currentTime }, ch.map(c => c.buffer)); this.b = this.fresh(); this.w = 0; }
      process(ins) {
        if (!this.live) return false; const x = ins[0]; let i = 0;
        while (i < 128) { const k = Math.min(128 - i, this.size - this.w); for (let c = 0; c < this.n; c++) { const s = x[c] || x[0]; if (s) this.b[c].set(k === 128 ? s : s.subarray(i, i + k), this.w); } this.w += k; i += k; if (this.w >= this.size) this.send(); }
        return true;
      }
    }
    registerProcessor('pm-tap', Tap);
  };

  const T = { on: false, port: null, played: 0, lost: 0, keys: 0, stats: { covered: 0, lostMs: 0 } };
  const out = { ev: [], set: [] };
  T.ready = (async () => {
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
    try {
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`(${processors})()`], { type: 'application/javascript' })));
      const c = new AudioWorkletNode(ctx, 'pm-conductor', { numberOfInputs: 0, numberOfOutputs: 1 }); c.connect(ctx.destination); T.port = c.port; T.node = c;
      c.port.onmessage = ({ data: d }) => { T.stats.covered += d.played; const g = d.lost > 0.02 && d.wall < 2 ? d.lost : 0; T.stats.lostMs += g * 1000; T.recent = g * 1000; if (d.played) E.fire('covered', d.played); };
      T.on = true; E.fire('audiothread', true); return true;
    } catch (e) { console.warn('PatchMind: the audio-thread engine is unavailable, using the page timer', e); return false; }
  })();
  // run fn once the audio thread is up (never straight away, so a module can finish building itself first)
  T.when = fn => T.ready.then(ok => { if (ok) fn(); }).catch(e => console.error('audio thread', e));
  T.newKey = () => 'v' + (++T.keys);
  T.send = e => out.ev.push(e);
  T.set = s => { out.set.push(s); };
  T.flush = extra => { if (!T.on || (!out.ev.length && !out.set.length && !extra)) return; T.port.postMessage({ ev: out.ev.splice(0), set: out.set.splice(0), ...extra }); };
  T.voiceNode = (key, f) => new AudioWorkletNode(ctx, 'pm-voice', { numberOfInputs: 0, numberOfOutputs: 4, outputChannelCount: [1, 1, 1, 1], processorOptions: { key, f } });
  T.drumNode = (key, outs) => new AudioWorkletNode(ctx, 'pm-drums', { numberOfInputs: 0, numberOfOutputs: outs, outputChannelCount: Array(outs).fill(2), processorOptions: { key } });

  // T.tap(source, onBlock(channels, endTime), {channels, size, sink}) sends the source's audio to the page block by
  // block. Returns stop(). Uses the old ScriptProcessor only where the audio thread cannot be reached.
  T.tap = (src, onBlock, { channels = 1, size = 2048, sink = ctx.destination, onEnd } = {}) => {
    let node = null, done = false; const mute = ctx.createGain(); mute.gain.value = 0; mute.connect(sink);
    const unplug = () => { try { src.disconnect(node); } catch (e) { /* gone */ } if (node.port) E.endNode(node); try { node.disconnect(); mute.disconnect(); } catch (e) { /* gone */ } };
    T.ready.then(ok => {
      if (done) { onEnd?.(); return; }
      if (ok) {
        node = new AudioWorkletNode(ctx, 'pm-tap', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: channels, channelCountMode: 'explicit', processorOptions: { channels, size } });
        node.port.onmessage = ({ data: d }) => { if (d.end) { unplug(); onEnd?.(); } else onBlock(d.ch, d.t); };
      } else {
        node = ctx.createScriptProcessor(size, channels, 1);
        node.onaudioprocess = ev => { if (done) return; const ch = []; for (let c = 0; c < channels; c++) ch.push(new Float32Array(ev.inputBuffer.getChannelData(c))); onBlock(ch, ctx.currentTime); };
      }
      src.connect(node); node.connect(mute);
    });
    return () => { if (done) return; done = true; if (node?.port) { node.port.postMessage('stop'); setTimeout(unplug, 400); } else if (node) { node.onaudioprocess = null; unplug(); onEnd?.(); } };
  };
  E.audio = T;
  return T;
})();
