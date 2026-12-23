// cdj.js — CDJ Deck (Rae, 2026-12-04): two decks that play your own audio files and a DJ mixer between them, in the
// spirit of Serato DJ. Load a file (button or drag it onto a deck) and the deck analyses it: BPM and beatgrid, key
// (with its Camelot number for harmonic mixing) and a three-band colour waveform (red lows, green mids, blue highs).
// Each deck has play, CUE (CDJ style: hold to preview), SYNC, KEY LOCK, quantize, reverse, vinyl brake, eight hot
// cues, auto loops, loop in/out, ½ and ×2, loop rolls that slip back into place, beat jumps, a pitch fader (±8, 16 or
// 50%) and key shift. Each channel has trim, a 3-band kill EQ, a one-knob filter, a beat-synced FX unit (echo,
// reverb, flanger, phaser, gate, lo-fi), a headphone cue button and a fader, then the crossfader (smooth, mix or cut).
// The decks can follow the rack clock, follow each other, or lead the rack (the patch locks to your track's tempo and
// beat). OUT carries the mix (into the Mix Desk, or into Duet so the AI can hear it); A, B and CUE carry the
// channels and the headphone cue; CLK, BEAT and BAR are clock events locked to the playing track's beatgrid.
// With no file loaded, REC samples the rack (or whatever is patched into IN A / IN B) onto a deck as a new track.
// The master has a Tame shelf and a limiter, so a loud mastered track never turns shrill or clips the rack.
'use strict';
const CDJ = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime, sr = ctx.sampleRate;
  const pct = v => Math.round(v * 100) + '%';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const bq = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
  const smooth = (p, v, tc = 0.02) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const CAM = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1]; // Camelot number of each major key by pitch class
  const keyName = (pc, minor) => NN[((pc % 12) + 12) % 12] + (minor ? 'm' : '');
  const camelot = (pc, minor) => (minor ? CAM[(((pc + 3) % 12) + 12) % 12] + 'A' : CAM[((pc % 12) + 12) % 12] + 'B');
  const fmtT = s => { s = Math.max(0, s); const m = Math.floor(s / 60), x = s - m * 60; return m + ':' + (x < 10 ? '0' : '') + x.toFixed(1); };
  const FXT = ['ECHO', 'REVERB', 'FLANGER', 'PHASER', 'GATE', 'LOFI'];
  const DRIVE = Float32Array.from({ length: 2048 }, (_, i) => { const x = i / 1023.5 - 1; return Math.tanh(x * 1.5) / Math.tanh(1.5); });
  const FXDRY = { ECHO: 0, REVERB: 0.25, FLANGER: 0.5, PHASER: 0.5, GATE: 1, LOFI: 1 }; // how much the dry signal ducks as the FX comes in
  const BEATS = ['1/8', '1/4', '1/2', '3/4', '1', '2', '4', '8'], BV = [0.125, 0.25, 0.5, 0.75, 1, 2, 4, 8];
  const LOOPB = ['1/8', '1/4', '1/2', '1', '2', '4', '8', '16', '32'], LV = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32];
  const RANGES = ['8%', '16%', '50%'], RV = [0.08, 0.16, 0.5];
  const CUECOL = ['#e8453c', '#ef7d2e', '#f2b632', '#45c46a', '#2fd0c0', '#3e8ef0', '#a46ff0', '#ff5fa2'];

  // ======================= LIBRARY AND ANALYSIS =======================
  // Tracks live here, not in a deck, so they survive the AI wiping the rack and can be loaded again into any deck.
  const lib = [];
  let tid = 0;
  function fft(re, im) { // in-place radix-2
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const u = i + k, v = u + len / 2, tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr; re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; const nc = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nc; } }
    }
  }
  // Krumhansl-Kessler key profiles
  const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], KMIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function corr(a, b) { const ma = a.reduce((x, y) => x + y) / 12, mb = b.reduce((x, y) => x + y) / 12; let n = 0, da = 0, db = 0; for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; } return n / Math.sqrt(da * db + 1e-12); }
  // Analyse a decoded buffer: 3-band waveform, BPM and beatgrid, key. Rendering the bands runs offline (off the main
  // thread) at a low sample rate; the rest is a few cheap passes. o.bpm: a known tempo (a rack take), only the grid is searched.
  async function analyze(buf, o = {}) {
    const SR = 11025, len = Math.max(1, Math.ceil(buf.duration * SR));
    const oc = new OfflineAudioContext(4, len, SR); oc.destination.channelInterpretation = 'discrete';
    const s = oc.createBufferSource(); s.buffer = buf;
    const mono = oc.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; s.connect(mono);
    const mg = oc.createChannelMerger(4); mg.channelInterpretation = 'discrete';
    const f = (type, fr, q) => { const b = oc.createBiquadFilter(); b.type = type; b.frequency.value = fr; b.Q.value = q; return b; };
    const lo = f('lowpass', 200, 0.7), mi = f('bandpass', 1100, 0.6), hi = f('highpass', 3200, 0.7);
    mono.connect(mg, 0, 0); mono.connect(lo); lo.connect(mg, 0, 1); mono.connect(mi); mi.connect(mg, 0, 2); mono.connect(hi); hi.connect(mg, 0, 3);
    mg.connect(oc.destination); s.start();
    const r = await oc.startRendering(), ch = [0, 1, 2, 3].map(i => r.getChannelData(i));
    // frames of 64 samples (~172 a second): band peaks for the waveform, band energies for the onsets
    const HOP = 64, fps = SR / HOP, nF = Math.floor(len / HOP), wf = new Float32Array(nF * 3), en = [new Float32Array(nF), new Float32Array(nF), new Float32Array(nF)];
    for (let k = 0; k < nF; k++) for (let b = 0; b < 3; b++) { const d = ch[b + 1]; let pk = 0, e = 0; for (let i = k * HOP, j = i + HOP; i < j; i++) { const x = d[i]; e += x * x; const a = x < 0 ? -x : x; if (a > pk) pk = a; } wf[k * 3 + b] = pk; en[b][k] = e; }
    const mx = [0, 1, 2].map(b => { let m = 1e-6; for (let k = 0; k < nF; k++) m = Math.max(m, wf[k * 3 + b]); return m; });
    const gmx = Math.max(...mx); for (let k = 0; k < nF; k++) for (let b = 0; b < 3; b++) wf[k * 3 + b] = Math.min(1, wf[k * 3 + b] / (b ? gmx * 0.7 : gmx));
    // onset strength: rises in log band energy, lows and mids weighted most, minus a local average
    const on = new Float32Array(nF), W = [1.2, 1, 0.5];
    for (let k = 1; k < nF; k++) { let v = 0; for (let b = 0; b < 3; b++) { const d = Math.log1p(1000 * en[b][k]) - Math.log1p(1000 * en[b][k - 1]); if (d > 0) v += d * W[b]; } on[k] = v; }
    { const A = Math.round(fps * 0.4), c = new Float32Array(nF + 1); for (let k = 0; k < nF; k++) c[k + 1] = c[k] + on[k]; for (let k = 0; k < nF; k++) { const a = Math.max(0, k - A), b = Math.min(nF, k + A); on[k] = Math.max(0, on[k] - (c[b] - c[a]) / (b - a)); } }
    // tempo: autocorrelation over 60-200 BPM with a gentle preference around 125, then a fine comb search over the
    // whole track that also finds the grid's phase
    let bpm = o.bpm, fb = 0;
    const comb = P => { const H = new Float32Array(64); for (let k = 0; k < nF; k++) H[Math.floor((k % P) / P * 64)] += on[k]; let bi = 0, sm = 0; for (let i = 0; i < 64; i++) { sm += H[i]; if (H[i] > H[bi]) bi = i; } const pk = H[bi] + 0.6 * (H[(bi + 63) % 64] + H[(bi + 1) % 64]); return { s: pk - 2.2 * sm / 64, ph: (bi + 0.5) / 64 * P }; };
    if (!bpm && nF > fps * 4) {
      let best = 0, bl = 0; const N = Math.min(nF, Math.round(fps * 120));
      for (let lag = Math.floor(60 * fps / 200); lag <= Math.ceil(60 * fps / 60); lag++) {
        let a = 0; for (let k = lag; k < N; k++) a += on[k] * on[k - lag];
        const b = 60 * fps / lag, w = Math.exp(-0.5 * Math.pow(Math.log2(b / 125) / 0.9, 2)); a *= w;
        if (a > best) { best = a; bl = lag; }
      }
      const b0 = bl ? 60 * fps / bl : 120; let bs = -1e9;
      for (let b = b0 * 0.96; b <= b0 * 1.04; b += 0.02) { const c = comb(60 * fps / b).s; if (c > bs) { bs = c; bpm = b; } }
      while (bpm < 70) bpm *= 2; while (bpm > 180) bpm /= 2;
      if (Math.abs(bpm - Math.round(bpm)) < 0.15) bpm = Math.round(bpm); else bpm = Math.round(bpm * 10) / 10;
    }
    bpm = bpm || 120;
    { const P = 60 * fps / bpm, c = comb(P); fb = c.ph / fps; const bl = 60 / bpm;
      // which of the four beats is the downbeat: the one with the most low-end onsets
      const lowAt = t => { const k = Math.round(t * fps); let v = 0; for (let j = Math.max(1, k - 2); j <= Math.min(nF - 1, k + 2); j++) { const d = Math.log1p(1000 * en[0][j]) - Math.log1p(1000 * en[0][j - 1]); if (d > 0) v += d; } return v; };
      let bo = 0, bv = -1; for (let o4 = 0; o4 < 4; o4++) { let v = 0; for (let t = fb + o4 * bl; t < buf.duration; t += 4 * bl) v += lowAt(t); if (v > bv) { bv = v; bo = o4; } }
      fb = (fb + bo * bl) % (4 * bl); }
    // key: chroma from a 4096-point FFT every ~0.5 s (at most 400 frames)
    const chroma = new Float64Array(12), N = 4096, mono0 = ch[0], step = Math.max(N, Math.floor(len / 400)), re = new Float32Array(N), im = new Float32Array(N), hann = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    const k0 = Math.floor(60 / SR * N), k1 = Math.ceil(2100 / SR * N), PCB = Int8Array.from({ length: N / 2 }, (_, k) => k ? ((Math.round(69 + 12 * Math.log2(k * SR / N / 440)) % 12) + 12) % 12 : 0);
    for (let st = 0; st + N <= len; st += step) {
      for (let i = 0; i < N; i++) { re[i] = mono0[st + i] * hann[i]; im[i] = 0; }
      fft(re, im);
      const fr = new Float64Array(12); for (let k = k0; k <= k1; k++) fr[PCB[k]] += Math.sqrt(Math.hypot(re[k], im[k]));
      const s2 = fr.reduce((a, b) => a + b) || 1; for (let i = 0; i < 12; i++) chroma[i] += fr[i] / s2;
    }
    let kb = { r: -2, pc: 9, minor: true };
    for (let pc = 0; pc < 12; pc++) for (const minor of [false, true]) { const prof = (minor ? KMIN : KMAJ).map((_, i) => (minor ? KMIN : KMAJ)[((i - pc) % 12 + 12) % 12]); const r = corr(Array.from(chroma), prof); if (r > kb.r) kb = { r, pc, minor }; }
    return { wf, fps, bpm, fb, pc: kb.pc, minor: kb.minor, keyConf: kb.r };
  }
  // decode a file, analyse it, and add it to the library
  async function addBuffer(buf, name, o = {}) {
    const an = await analyze(buf, o);
    const t = { id: ++tid, name, buf, rbuf: null, dur: buf.duration, ...an, cues: Array(8).fill(null), cue: an.fb, user: !!o.user, ov: {} };
    lib.push(t); fireLib(); return t;
  }
  async function addFile(file) {
    const ab = await file.arrayBuffer(), buf = await ctx.decodeAudioData(ab);
    return addBuffer(buf, (file.name || 'track').replace(/\.[a-z0-9]+$/i, ''), { user: true });
  }
  const libL = []; const fireLib = () => { for (let i = libL.length; i--;) if (libL[i]._mod?.disposed) libL.splice(i, 1); return libL.forEach(f => { try { f(); } catch (e) { /* gone */ } }); };
  const revBuf = t => { if (!t.rbuf) { const b = ctx.createBuffer(t.buf.numberOfChannels, t.buf.length, t.buf.sampleRate); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); d.set(t.buf.getChannelData(c)); d.reverse(); } t.rbuf = b; } return t.rbuf; };
  // the shared reverb tail: short, dark and smooth
  let IR = null;
  const irBuf = () => { if (IR) return IR; const n = Math.floor(sr * 2.2); IR = ctx.createBuffer(2, n, sr); for (let c = 0; c < 2; c++) { const d = IR.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += 0.18 * ((Math.random() * 2 - 1) - y); d[i] = y * Math.exp(-3.2 * i / sr) * 2.2; } } return IR; };
  // looping buffers for the keylock shifter and the gate: a 0..1 ramp, a sin² window and a square
  // Sample-rate and bit-depth reduction: a tiny AudioWorklet (128-sample latency, always the same, so the deck stays on
  // the grid). Where a worklet cannot load, a ScriptProcessor stands in, patched in only while the knobs are turned down.
  const CRUSH_SRC = `class PMCrush extends AudioWorkletProcessor {
    static get parameterDescriptors() { return [{ name: 'step', defaultValue: 1, minValue: 1, maxValue: 512, automationRate: 'k-rate' }, { name: 'bits', defaultValue: 16, minValue: 1, maxValue: 16, automationRate: 'k-rate' }]; }
    constructor() { super(); this.ph = 0; this.h = [0, 0]; this.port.onmessage = e => { if (e.data.end) this.end = true; }; }
    process(ins, outs, p) {
      if (this.end) return false;
      const i = ins[0], o = outs[0], st = p.step[0], b = p.bits[0], q = b >= 15.95 ? 0 : Math.pow(2, b - 1); let ph0 = this.ph, ph = ph0;
      for (let c = 0; c < o.length; c++) { const x = i[c] || i[0], y = o[c]; if (!x) { y.fill(0); continue; } let h = this.h[c] || 0; ph = ph0;
        for (let n = 0; n < y.length; n++) { ph += 1; if (ph >= st) { ph -= st; h = q ? Math.round(x[n] * q) / q : x[n]; } y[n] = h; } this.h[c] = h; }
      this.ph = ph; return true;
    }
  }
  registerProcessor('pm-crush', PMCrush);`;
  const crushers = [];
  let crushOK = null; // null: loading, true: worklet ready, false: fall back
  try { ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([CRUSH_SRC], { type: 'application/javascript' }))).then(() => { crushOK = true; crushers.forEach(c => c.wire()); }, () => { crushOK = false; }); } catch (e) { crushOK = false; }
  function Crusher() {
    const inp = gain(1), out = gain(1); let node = null, sp = null, step = 1, bits = 16; inp.connect(out);
    const engaged = () => step > 1.01 || bits < 15.95;
    const wire = () => {
      if (crushOK && !node) { node = new AudioWorkletNode(ctx, 'pm-crush', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }); inp.disconnect(); inp.connect(node); node.connect(out); }
      if (node) { node.parameters.get('step').setValueAtTime(step, now()); node.parameters.get('bits').setValueAtTime(bits, now()); return; }
      if (crushOK === false) { // fallback: in the chain only while engaged
        if (engaged() && !sp) { let ph = 0; const hs = [0, 0]; sp = ctx.createScriptProcessor(1024, 2, 2); sp.onaudioprocess = ev => { const q = bits >= 15.95 ? 0 : Math.pow(2, bits - 1); let p0 = ph; for (let c = 0; c < 2; c++) { const x = ev.inputBuffer.getChannelData(Math.min(c, ev.inputBuffer.numberOfChannels - 1)), y = ev.outputBuffer.getChannelData(c); let h = hs[c]; ph = p0; for (let n = 0; n < y.length; n++) { ph += 1; if (ph >= step) { ph -= step; h = q ? Math.round(x[n] * q) / q : x[n]; } y[n] = h; } hs[c] = h; } }; inp.disconnect(); inp.connect(sp); sp.connect(out); }
        else if (!engaged() && sp) { inp.disconnect(); sp.disconnect(); sp.onaudioprocess = null; sp = null; inp.connect(out); }
      }
    };
    const c = { inp, out, set(st, b) { step = st; bits = b; wire(); }, wire, end() { E.endNode(node); node = null; crushers.splice(crushers.indexOf(c), 1); } }; crushers.push(c); return c;
  }
  let RAMP = null, WIN = null, SQR = null;
  const shapeBufs = () => {
    if (RAMP) return; const n = sr; RAMP = ctx.createBuffer(1, n, sr); WIN = ctx.createBuffer(1, n, sr); SQR = ctx.createBuffer(1, n, sr);
    const a = RAMP.getChannelData(0), w = WIN.getChannelData(0), q = SQR.getChannelData(0);
    for (let i = 0; i < n; i++) { const p = i / n; a[i] = p; w[i] = Math.sin(Math.PI * p) ** 2; q[i] = p < 0.04 ? p / 0.04 : p < 0.5 ? 1 : p < 0.54 ? 1 - (p - 0.5) / 0.04 : 0; }
  };

  // Key lock and key shift: a two-tap delay-line pitch shifter. Each tap sweeps its delay with a ramp and fades in and
  // out with a sin² window half a cycle apart, so the taps hand over smoothly. Cheap, all native nodes.
  function Shifter() {
    shapeBufs();
    const inp = gain(1), out = gain(1), dry = gain(1), wet = gain(0), WS = 0.06; inp.connect(dry); dry.connect(out); wet.connect(out);
    const srcs = [];
    const taps = [0, 0.5].map(off => {
      const dl = ctx.createDelay(0.2), fade = gain(0), depth = gain(0), ramp = ctx.createBufferSource(), win = ctx.createBufferSource();
      ramp.buffer = RAMP; win.buffer = WIN; ramp.loop = win.loop = true; ramp.playbackRate.value = win.playbackRate.value = 0;
      dl.delayTime.value = 0.001; inp.connect(dl); dl.connect(fade); fade.connect(wet); ramp.connect(depth); depth.connect(dl.delayTime); win.connect(fade.gain);
      const t = now() + 0.01; ramp.start(t, off); win.start(t, off); srcs.push(ramp, win);
      return { dl, depth, ramp, win };
    });
    let cur = 1;
    return {
      inp, out,
      set(p) {
        if (!isFinite(p)) p = 1; if (Math.abs(p - cur) < 1e-4) return; cur = p;
        const t = now() + 0.005;
        if (Math.abs(p - 1) < 0.003) { smooth(wet.gain, 0, 0.015); smooth(dry.gain, 1, 0.015); return; }
        const f = Math.abs(p - 1) / WS, up = p > 1;
        taps.forEach(T => { T.ramp.playbackRate.setValueAtTime(f, t); T.win.playbackRate.setValueAtTime(f, t); T.dl.delayTime.setValueAtTime(up ? WS + 0.001 : 0.001, t); T.depth.gain.setValueAtTime(up ? -WS : WS, t); });
        smooth(wet.gain, 1, 0.015); smooth(dry.gain, 0, 0.015);
      }
    };
  }

  // One FX unit: built when first used, torn down when the type changes. upd(beatSec, nextBeatTime) keeps it on the beat.
  function makeFx(type) {
    const inp = gain(1), out = gain(1), srcs = []; let upd = () => {};
    if (type === 'ECHO') {
      const dl = ctx.createDelay(4), fb = gain(0.5), lp = bq('lowpass', 3200, 0.5), hp = bq('highpass', 220, 0.5);
      inp.connect(dl); dl.connect(lp); lp.connect(hp); hp.connect(out); hp.connect(fb); fb.connect(dl);
      upd = bs => smooth(dl.delayTime, clamp(bs, 0.02, 3.9), 0.05);
    } else if (type === 'REVERB') {
      const cv = ctx.createConvolver(), lp = bq('lowpass', 4500, 0.5), pre = bq('highpass', 180, 0.5); cv.buffer = irBuf();
      inp.connect(pre); pre.connect(cv); cv.connect(lp); lp.connect(out);
    } else if (type === 'FLANGER') {
      const dl = ctx.createDelay(0.05), fb = gain(0.55), o = ctx.createOscillator(), og = gain(0.0022); dl.delayTime.value = 0.0035; o.type = 'triangle';
      o.connect(og); og.connect(dl.delayTime); o.start(); srcs.push(o); inp.connect(dl); dl.connect(out); inp.connect(out); dl.connect(fb); fb.connect(dl);
      upd = bs => smooth(o.frequency, 1 / clamp(bs * 4, 0.1, 30), 0.1);
    } else if (type === 'PHASER') {
      const o = ctx.createOscillator(), og = gain(500); o.type = 'sine'; o.connect(og); o.start(); srcs.push(o);
      let last = inp; for (let i = 0; i < 4; i++) { const a = bq('allpass', 700, 0.6); og.connect(a.frequency); last.connect(a); last = a; }
      last.connect(out); inp.connect(out);
      upd = bs => smooth(o.frequency, 1 / clamp(bs * 4, 0.1, 30), 0.1);
    } else if (type === 'GATE') {
      shapeBufs(); const g = gain(0); inp.connect(g); g.connect(out); let s = null, lastBs = 0;
      upd = (bs, tb) => { if (Math.abs(bs - lastBs) < 1e-3 && s) return; lastBs = bs; const t = Math.max(now() + 0.01, tb || 0); const n = ctx.createBufferSource(); n.buffer = SQR; n.loop = true; n.playbackRate.value = 1 / clamp(bs, 0.02, 8); n.connect(g.gain); n.start(t); if (s) { try { s.stop(t); } catch (e) { /* gone */ } } s = n; srcs.push(n); };
    } else if (type === 'LOFI') {
      const n = 4096, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.round(x * 24) / 24; }
      const sh = ctx.createWaveShaper(), lp = bq('lowpass', 3600, 0.6), hp = bq('highpass', 160, 0.5); sh.curve = c; inp.connect(sh); sh.connect(hp); hp.connect(lp); lp.connect(out);
    }
    return { type, inp, out, upd, stop() { srcs.forEach(s => { try { s.stop(); } catch (e) { /* not started */ } }); try { inp.disconnect(); out.disconnect(); } catch (e) { /* gone */ } } };
  }

  // ======================= THE MODULE =======================
  function CDJMod(id) {
    const m = new M(id, { name: 'CDJ Deck', sub: 'two decks · sync · hot cues · loops · fx · crossfader', width: 1000, stripe: '#e0533d', family: 'fx' }); m.alwaysOn = true;
    const master = gain(1), mvol = gain(0.8), tame = ctx.createBiquadFilter(), lim = ctx.createDynamicsCompressor(), out = gain(1), cueBus = gain(1);
    tame.type = 'highshelf'; tame.frequency.value = 7000; lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.15;
    master.connect(mvol); mvol.connect(tame); tame.connect(lim); lim.connect(out);
    const zero = gain(0); zero.connect(ctx.destination); // keeps a recorder pulled while it runs (never part of the mix)
    m.decks = [0, 1].map(i => {
      const L = 'AB'[i], inBus = gain(1), sh = Shifter(), trim = gain(1), low = bq('lowshelf', 180), mid = bq('peaking', 1100, 0.7), high = bq('highshelf', 4000), lp = bq('lowpass', 20000, 0.8), hp = bq('highpass', 10, 0.8);
      const fxDry = gain(1), fxWet = gain(0), fxSum = gain(1), fader = gain(1), xg = gain(1), pfl = gain(0), recIn = gain(1), an = ctx.createAnalyser(); an.fftSize = 256;
      const cr = Crusher(), crLp = bq('lowpass', 20000, 0.5), drvDry = gain(1), drvPre = gain(1), drvSh = ctx.createWaveShaper(), drvWet = gain(0), drvIn = gain(1); drvSh.curve = DRIVE; drvSh.oversample = '2x';
      const wowG = gain(0), wo = ctx.createOscillator(), fl = ctx.createOscillator(), flG = gain(0.25); wo.frequency.value = 0.45 + i * 0.07; fl.frequency.value = 6.3 + i * 0.4; wo.connect(wowG); fl.connect(flG); flG.connect(wowG); wo.start(); fl.start();
      inBus.connect(sh.inp); sh.out.connect(cr.inp); cr.out.connect(crLp); crLp.connect(drvIn); drvIn.connect(drvDry); drvDry.connect(trim); drvIn.connect(drvPre); drvPre.connect(drvSh); drvSh.connect(drvWet); drvWet.connect(trim); trim.connect(low); low.connect(mid); mid.connect(high); high.connect(hp); hp.connect(lp);
      lp.connect(fxDry); fxDry.connect(fxSum); fxWet.connect(fxSum); fxSum.connect(fader); fader.connect(xg); xg.connect(master); fader.connect(an); fxSum.connect(pfl); pfl.connect(cueBus);
      return { i, L, inBus, sh, cr, crLp, drvDry, drvPre, drvWet, wowG, spdMag: 1, trim, low, mid, high, lp, hp, fxDry, fxWet, fxSum, fader, xg, pfl, recIn, an, track: null, playing: false, rev: false, a: { t: 0, pos: 0, r: 1, r1: 1, T: 0 }, src: null, sg: null, loop: null, roll: null, sync: false, keylock: true, quant: true, ratio: 1, bend: 0, scratch: null, fx: null, since: 0, loading: false, rec: null, lastN: null, lastNT: 0, corr: 0, ended: false };
    });
    const D = m.decks;
    // ----- transport -----
    const tempo = d => d.scratch ? d.scratch.v : d.ratio * (1 + d.bend + d.corr) * d.spdMag; // playback rate (magnitude); the Speed knob scales it
    // where the deck is at audio time t: integrates a rate that may ramp linearly (brake, backspin), and wraps in a loop
    const posAt = (d, t, a = d.a, loop = d.loop) => {
      if (!d.track) return 0; if (!d.playing && a === d.a) return a.pos;
      let dt = Math.max(0, t - a.t), mv;
      if (a.T > 0) { const u = Math.min(dt, a.T); mv = a.r * u + (a.r1 - a.r) * u * u / (2 * a.T) + a.r1 * Math.max(0, dt - a.T); } else mv = a.r * dt;
      let p = a.pos + (d.rev ? -mv : mv);
      if (loop) { const len = loop.e - loop.s; if (len > 0.005) { if (!d.rev && p >= loop.e && a.pos < loop.e + 1e-3) p = loop.s + ((p - loop.s) % len); else if (d.rev && p < loop.s && a.pos > loop.s - 1e-3) p = loop.e - ((loop.e - p) % len); } }
      return clamp(p, 0, d.track.dur);
    };
    m.posAt = posAt;
    const beatLen = d => 60 / (d.track?.bpm || 120); // in track seconds
    const bpmNow = d => (d.track?.bpm || 0) * d.ratio * (1 + d.bend) * (d.spdNeg ? 0 : d.spdMag);
    const beatOf = (d, p) => (p - d.track.fb) / beatLen(d); // beat index at a track position (fractional)
    // start a source at audio time t from track position pos (old source fades out in 6 ms, so jumps never click)
    function spawn(d, t, pos) {
      const tr = d.track, dur = tr.dur, s = ctx.createBufferSource(), g = gain(0);
      s.buffer = d.rev ? revBuf(tr) : tr.buf; s.playbackRate.setValueAtTime(Math.max(0, d.a.r), t);
      if (d.a.T > 0) s.playbackRate.linearRampToValueAtTime(Math.max(0, d.a.r1), d.a.t + d.a.T);
      if (d.loop) { s.loop = true; s.loopStart = d.rev ? dur - d.loop.e : d.loop.s; s.loopEnd = d.rev ? dur - d.loop.s : d.loop.e; }
      s.connect(g); g.connect(d.inBus); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.006); d.wowG.connect(s.detune);
      s.start(t, clamp(d.rev ? dur - pos : pos, 0, Math.max(0, dur - 0.002)));
      kill(d, t); d.src = s; d.sg = g;
    }
    function kill(d, t = now()) { const s = d.src, g = d.sg; if (!s) return; d.src = d.sg = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.006); try { s.stop(t + 0.02); } catch (e) { /* stopped */ } s.onended = () => { try { d.wowG.disconnect(s.detune); } catch (e) { /* not wired */ } try { s.disconnect(); g.disconnect(); } catch (e) { /* gone */ } }; }
    const anchor = (d, t, pos, r = tempo(d)) => { d.a = { t, pos, r, r1: r, T: 0 }; };
    const shiftFor = d => d.scratch || d.a.T > 0 ? 1 : Math.pow(2, m.params['key' + d.L].choice / 12) / (d.keylock ? d.ratio * (1 + d.bend + d.corr) : 1);
    const applyShift = d => d.sh.set(d.scratch || d.a.T > 0 ? 1 : shiftFor(d));
    // master deck: the playing deck that others follow (not synced first, then the loudest in the mix, then the earliest)
    const loud = d => m.v('vol' + d.L) * (d.i ? xfB() : xfA());
    m.masterDeck = () => { const p = D.filter(d => d.playing && d.track && !d.scratch); if (!p.length) return null; p.sort((a, b) => (a.sync - b.sync) || (loud(b) - loud(a)) || (a.since - b.since)); return p[0]; };
    // where a synced deck should be: the rack grid (RACK) or the master deck (DECKS, LEAD); returns {bpm, beat(t)}
    const rackBeat = t => (E.step - (E.nextTime - t) / E.sixteenth()) / 4;
    function target(d) {
      const mode = m.params.clock.choice;
      if (mode === 'RACK') return E.running ? { bpm: E.bpm, beat: rackBeat } : { bpm: E.bpm, beat: null };
      const md = m.masterDeck(); if (!md || md === d) return null;
      return { bpm: bpmNow(md), beat: t => beatOf(md, posAt(md, t)) };
    }
    function setRatio(d, r, t = now()) {
      r = clamp(r, 0.3, 2.5); if (Math.abs(r - d.ratio) < 1e-6) return; d.ratio = r; retime(d, t);
    }
    function retime(d, t = now()) { // the rate changed: re-anchor and tell the source
      if (d.playing && !d.scratch && !(d.a.T > 0)) { const p = posAt(d, t); anchor(d, t, p); d.src?.playbackRate.setValueAtTime(d.a.r, t); }
      applyShift(d);
    }
    // line a deck up with its sync target: same tempo, and the same place in the bar
    function align(d, t) {
      const tg = target(d); if (!tg || !d.track) return;
      d.ratio = clamp(tg.bpm / d.track.bpm, 0.3, 2.5);
      if (tg.beat) { const want = tg.beat(t), p = d.playing ? posAt(d, t) : d.a.pos, have = beatOf(d, p); let diff = ((want - have) % 4 + 4) % 4; if (diff > 2) diff -= 4; if (p + diff * beatLen(d) < 0) diff += 4; d.a.pos = clamp(p + diff * beatLen(d), 0, d.track.dur - 0.05); }
    }
    m.play = function (d, t = now() + 0.01) {
      if (!d.track || d.playing || d.loading) return false;
      if (d.ended || d.a.pos >= d.track.dur - 0.05) { d.a.pos = d.track.cues.find(c => c != null) ?? d.track.fb; d.ended = false; }
      if (d.sync) align(d, t);
      d.playing = true; d.since = performance.now(); d.corr = 0; anchor(d, t, d.a.pos); spawn(d, t, d.a.pos); applyShift(d); return true;
    };
    m.pause = function (d, t = now()) { if (!d.playing) return; const p = posAt(d, t); d.playing = false; d.a = { t, pos: p, r: 0, r1: 0, T: 0 }; kill(d, t); d.roll = null; };
    m.seek = function (d, pos, t = now() + 0.005) { if (!d.track) return; pos = clamp(pos, 0, d.track.dur - 0.01); d.ended = false; if (d.playing) { anchor(d, t, pos); spawn(d, t, pos); } else d.a.pos = pos; };
    // keep the beat phase when jumping (quantize): land on the target with the same offset inside the beat
    const qJump = (d, to) => { if (!d.quant || !d.playing) return to; const bl = beatLen(d), ph = ((beatOf(d, posAt(d, now())) % 1) + 1) % 1, tph = ((beatOf(d, to) % 1) + 1) % 1; let dlt = ph - tph; if (dlt > 0.5) dlt -= 1; if (dlt < -0.5) dlt += 1; return to + dlt * bl; };
    const snap = (d, p) => d.quant ? d.track.fb + Math.round(beatOf(d, p)) * beatLen(d) : p;
    m.setLoop = function (d, s, e, t = now() + 0.005) { if (!d.track) return; const p = d.playing ? posAt(d, t) : d.a.pos; d.loop = s == null ? null : { s: clamp(s, 0, d.track.dur), e: clamp(e, 0, d.track.dur) }; if (d.playing) { anchor(d, t, d.loop && (p >= d.loop.e || p < d.loop.s) && !d.roll ? d.loop.s : p); spawn(d, t, d.a.pos); } };
    // ----- deck operations: buttons, event inputs and the AI all go through here -----
    m.djOp = function (di, op, arg) {
      const d = D[di]; if (!d) return '';
      const tr = d.track, t = now() + 0.01;
      switch (op) {
        case 'load': { const x = typeof arg === 'object' ? arg : lib.find(k => k.id === arg) || lib[arg | 0]; if (!x) return ''; this.load(d, x); return 'load ' + x.name; }
        case 'play': if (!tr) return ''; if (d.playing) { this.pause(d); return 'pause'; } this.play(d, t); return 'play';
        case 'start': return tr && !d.playing && this.play(d, arg ?? t) ? 'play' : '';
        case 'stop': this.pause(d); return 'pause';
        case 'cue': if (!tr) return ''; if (d.playing) { this.pause(d); d.a.pos = tr.cue; return 'back to cue'; } tr.cue = snap(d, d.a.pos); return 'set cue';
        case 'sync': d.sync = arg ?? !d.sync; if (d.sync) { if (d.playing) { anchor(d, t, posAt(d, t)); align(d, t); anchor(d, t, d.a.pos); spawn(d, t, d.a.pos); } else align(d, t); applyShift(d); } return d.sync ? 'sync on' : 'sync off';
        case 'keylock': d.keylock = arg ?? !d.keylock; applyShift(d); return d.keylock ? 'key lock on' : 'key lock off';
        case 'quant': d.quant = arg ?? !d.quant; return d.quant ? 'quantize on' : 'quantize off';
        case 'pfl': { const on = arg ?? !(d.pfl.gain.value > 0.5); smooth(d.pfl.gain, on ? 1 : 0); d.pflOn = on; return on ? 'headphone cue on' : 'headphone cue off'; }
        case 'rev': { if (!tr) return ''; const p = posAt(d, t); d.rev = arg ?? !d.rev; if (d.playing) { anchor(d, t, p); spawn(d, t, p); } else d.a.pos = p; return d.rev ? 'reverse' : 'forward'; }
        case 'brake': case 'spin': { // vinyl stop (slow to a halt) or backspin (fast backwards, then stop)
          if (!d.playing) return ''; const p = posAt(d, t), T = op === 'brake' ? (arg || 1.2) : (arg || 1.4);
          if (op === 'spin') d.rev = !d.rev;
          d.a = { t, pos: p, r: op === 'spin' ? 3.2 : tempo(d), r1: 0, T }; d.loop = null; d.roll = null; spawn(d, t, p); applyShift(d);
          d.stopAt = t + T; return op === 'brake' ? 'vinyl brake' : 'backspin';
        }
        case 'hot': { if (!tr) return ''; const n = arg | 0, c = tr.cues[n]; if (c == null) { tr.cues[n] = snap(d, d.playing ? posAt(d, t) : d.a.pos); return `set hot cue ${n + 1}`; } if (d.loop && !d.roll) d.loop = null; this.seek(d, qJump(d, c), t); return `hot cue ${n + 1}`; }
        case 'delhot': if (tr) tr.cues[arg | 0] = null; return `clear hot cue ${(arg | 0) + 1}`;
        case 'loop': { if (!tr) return ''; if (d.loop && !d.roll && arg == null) { this.setLoop(d, null); return 'loop off'; } const b = arg ?? LV[m.v('loopb' + d.L)], bl = beatLen(d), p = d.playing ? posAt(d, t) : d.a.pos, s = d.quant ? tr.fb + Math.floor(beatOf(d, p) / Math.min(1, b)) * Math.min(1, b) * bl : p; d.roll = null; this.setLoop(d, s, s + b * bl, t); return `loop ${LOOPB[LV.indexOf(b)] || b} beats`; }
        case 'loopoff': if (!d.loop) return ''; d.roll = null; this.setLoop(d, null); return 'loop off';
        case 'half': case 'double': { if (!d.loop) { const k = m.params['loopb' + d.L]; k.setNorm(k.n + (op === 'half' ? -1 : 1) / (LOOPB.length - 1)); return 'loop size ' + k.choice; } const len = (d.loop.e - d.loop.s) * (op === 'half' ? 0.5 : 2); this.setLoop(d, d.loop.s, d.loop.s + len, t); return op === 'half' ? 'loop halved' : 'loop doubled'; }
        case 'in': if (!tr) return ''; d.loopIn = snap(d, d.playing ? posAt(d, t) : d.a.pos); return 'loop in';
        case 'out': { if (!tr || d.loopIn == null) return ''; const e = snap(d, d.playing ? posAt(d, t) : d.a.pos); if (e - d.loopIn < 0.05) return ''; this.setLoop(d, d.loopIn, e, t); return 'loop out'; }
        case 'roll': { // a loop that slips: when it ends, the track carries on where it would have been
          if (!tr || !d.playing) return ''; const b = arg || 0.25, bl = beatLen(d), p = posAt(d, t), s = tr.fb + Math.floor(beatOf(d, p) / b) * b * bl;
          d.roll = { slip: { ...d.a }, loop0: d.loop, end: null }; this.setLoop(d, s, s + b * bl, t); return `loop roll ${b < 1 ? '1/' + Math.round(1 / b) : b}`;
        }
        case 'unroll': { if (!d.roll) return ''; const r = d.roll, p = posAt(d, t, r.slip, r.loop0); d.roll = null; d.loop = r.loop0; this.seek(d, p, t); return 'roll released'; }
        case 'jump': { if (!tr) return ''; const b = (arg || 1) * LV[m.v('loopb' + d.L)] * beatLen(d), p = d.playing ? posAt(d, t) : d.a.pos; if (d.loop) d.loop = { s: d.loop.s + b, e: d.loop.e + b }; this.seek(d, p + b, t); return `beat jump ${arg < 0 ? 'back' : 'forward'}`; }
        case 'bend': d.bend = arg || 0; retime(d); return arg ? 'nudge' : '';
        case 'rec': return this.record(d, arg) ? 'record' : '';
        default: return '';
      }
    };
    m.load = function (d, tr) {
      if (d.playing) this.pause(d);
      d.track = tr; d.loop = null; d.roll = null; d.rev = false; d.ended = false; d.loopIn = null; d.lastN = null;
      d.a = { t: now(), pos: tr.cue ?? tr.fb, r: 0, r1: 0, T: 0 };
      if (d.sync) align(d, now()); else setRatio(d, 1 + m.v('pitch' + d.L) * RV[m.params.range.value]);
      applyShift(d); d.ui?.paint?.();
      if (tr.cues.every(c => c == null)) { const bar = 4 * beatLen(d); [0, 16, 32, 64].forEach((b, k) => { const p = tr.fb + b * bar; if (p < tr.dur - bar) tr.cues[k] = p; }); } // phrase starts as the first hot cues
    };
    // REC: sample what is patched into IN A / IN B, or the whole rack when nothing is, onto a deck as a new track.
    // Length in bars at the rack tempo; the grid comes from the rack's own BPM.
    m.takes = 0;
    m.record = function (d, bars) {
      if (d.rec) return false;
      bars = bars || +m.params.recb.choice; const bpm = E.bpm, secs = (bars * 4 + 1) * 60 / bpm + 0.1; // a beat extra, so a whole-bar loop fits after the first beat
      const src = E.findCable(m.id, 'IN' + d.L) ? d.recIn : E.out, n = Math.ceil(secs * sr), L = new Float32Array(n), R = new Float32Array(n);
      let w = 0; d.rec = { t0: now(), secs };
      let done = false;
      const end = AudioThread.tap(src, ([a, b]) => {
        if (done) return; const k = Math.min(a.length, n - w);
        L.set(a.subarray(0, k), w); R.set(b.subarray(0, k), w); w += k;
        if (w >= n || m.disposed) {
          done = true; end();
          if (m.disposed) return;
          const buf = ctx.createBuffer(2, n, sr); buf.getChannelData(0).set(L); buf.getChannelData(1).set(R);
          let pk = 0; for (let i = 0; i < n; i += 32) pk = Math.max(pk, Math.abs(L[i]));
          d.rec = null; if (pk < 0.002) { UI.flashMsg?.('The deck recorded silence: start the clock or patch something into IN ' + d.L); return; }
          addBuffer(buf, `Rack take ${++m.takes} · ${Math.round(bpm)} BPM`, { bpm }).then(tr => { if (!m.disposed) { const f0 = tr.fb % (60 / bpm); tr.fb = f0; tr.cue = f0; tr.cues = Array(8).fill(null); tr.cues[0] = f0; m.load(d, tr); m.setLoop(d, f0, f0 + bars * 4 * 60 / bpm); } });
        }
      }, { channels: 2, size: 4096, sink: zero });
      return true;
    };
    // what the deck is playing, for Duet and other listeners: the master deck (or deck i)
    m.deckInfo = function (i) {
      const d = i == null ? (this.masterDeck() || D.find(x => x.track)) : D[i]; if (!d?.track) return null;
      const t = now(), p = posAt(d, t), b = beatOf(d, p), ks = this.params['key' + d.L].choice, pc = (d.track.pc + ks + 12) % 12;
      return { deck: d.L, name: d.track.name, bpm: bpmNow(d), key: keyName(pc, d.track.minor), camelot: camelot(pc, d.track.minor), root: pc, minor: d.track.minor, playing: d.playing, beat: Math.floor(b), beatPhase: ((b % 1) + 1) % 1, bar: Math.floor(b / 4), pos: p, dur: d.track.dur };
    };
    // Speed knob: centre plays normally, up is faster, down slows to a stop and then plays backwards. Range sets how far
    // the knob reaches (±200% by default, so full left plays backwards at normal speed). It works like a turntable's
    // motor: pitch follows speed. Changing direction swaps to the reversed buffer at the same spot.
    // Speed above centre is exponential: full right = ×(1 + range), so a wide range reaches ×17. Below centre it is linear
    // (stop, then backwards), capped at range 4 so a wide range does not make the stop point twitchy.
    const spdOf = (v, r) => v >= 0 ? Math.pow(1 + r, v) : 1 + v * Math.min(r, 4);
    const setSpeed = d => {
      const s = spdOf(m.v('spd' + d.L), m.v('spr' + d.L)), neg = s < -0.0005, mag = Math.abs(s) < 0.0005 ? 0 : Math.abs(s), t = now() + 0.005;
      if (neg !== !!d.spdNeg) {
        d.spdNeg = neg;
        if (d.track && d.playing && !d.scratch && !(d.a.T > 0)) { const p = posAt(d, t); d.rev = !d.rev; d.spdMag = mag; anchor(d, t, p); spawn(d, t, p); applyShift(d); return; }
        if (d.track) d.rev = !d.rev;
      }
      if (Math.abs(mag - d.spdMag) < 1e-5) return; d.spdMag = mag; retime(d, t);
    };
    m.setSpeed = setSpeed;
    // ----- crossfader and channel gains -----
    const xfA = () => { const x = m.v('xf'), c = m.params.curve.choice; return c === 'CUT' ? clamp((1 - x) * 14) : c === 'MIX' ? clamp(2 * (1 - x)) : Math.cos(x * Math.PI / 2); };
    const xfB = () => { const x = m.v('xf'), c = m.params.curve.choice; return c === 'CUT' ? clamp(x * 14) : c === 'MIX' ? clamp(2 * x) : Math.sin(x * Math.PI / 2); };
    const setXf = () => { smooth(D[0].xg.gain, xfA(), 0.008); smooth(D[1].xg.gain, xfB(), 0.008); };
    const eqDb = v => v < 0.5 ? (v < 0.02 ? -40 : -26 * Math.pow(1 - v / 0.5, 1.4)) : (v - 0.5) * 12; // full left kills, right adds up to +6 dB
    const fmtDb = v => { const db = eqDb(v); return db <= -39 ? 'KILL' : (db > 0 ? '+' : '') + db.toFixed(1) + 'dB'; };
    for (const d of D) {
      const L = d.L;
      m.p('pitch' + L, { label: 'Pitch', min: -1, max: 1, def: 0.5, small: true, fmt: v => (v >= 0 ? '+' : '') + (v * RV[m.params.range?.value ?? 0] * 100).toFixed(1) + '%', apply: v => { if (!d.sync) setRatio(d, 1 + v * RV[m.params.range?.value ?? 0]); } });
      m.p('key' + L, { label: 'Key', steps: [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6], def: 0.5, small: true, apply: () => applyShift(d) });
      m.p('trim' + L, { label: 'Trim', def: 0.5, small: true, fmt: v => ((v - 0.5) * 24 > 0 ? '+' : '') + ((v - 0.5) * 24).toFixed(0) + 'dB', ar: v => [[d.trim.gain, Math.pow(10, (v - 0.5) * 24 / 20) * 0.8, 0.02]] });
      m.p('hi' + L, { label: 'High', def: 0.5, small: true, fmt: fmtDb, ar: v => [[d.high.gain, eqDb(v), 0.02]] });
      m.p('mid' + L, { label: 'Mid', def: 0.5, small: true, fmt: fmtDb, ar: v => [[d.mid.gain, eqDb(v), 0.02]] });
      m.p('low' + L, { label: 'Low', def: 0.5, small: true, fmt: fmtDb, ar: v => [[d.low.gain, eqDb(v), 0.02]] });
      m.p('filt' + L, { label: 'Filter', def: 0.5, small: true, fmt: v => Math.abs(v - 0.5) < 0.02 ? 'OFF' : v < 0.5 ? 'LP' : 'HP', apply: v => {
        const c = Math.abs(v - 0.5) < 0.02 ? 0 : (v - 0.5) * 2; smooth(d.lp.frequency, c < 0 ? 20000 * Math.pow(150 / 20000, -c) : 20000, 0.03); smooth(d.hp.frequency, c > 0 ? 10 * Math.pow(6000 / 10, c) : 10, 0.03); smooth(d.lp.Q, c < 0 ? 0.8 + -c * 3 : 0.7); smooth(d.hp.Q, c > 0 ? 0.8 + c * 3 : 0.7);
      } });
      m.p('vol' + L, { label: 'Fader', def: 0.8, small: true, fmt: pct, ar: v => [[d.fader.gain, Math.pow(v, 1.6), 0.02]] });
      const fxMix = () => { const w = m.v('fxw' + L), ty = m.params['fx' + L].choice; if (w > 0.01 && (!d.fx || d.fx.type !== ty)) { if (d.fx) d.fx.stop(); d.fx = makeFx(ty); d.lp.connect(d.fx.inp); d.fx.out.connect(d.fxWet); d.fx.upd(60 / Math.max(40, bpmNow(d) || E.bpm) * BV[m.v('fxb' + L)]); } smooth(d.fxWet.gain, w * (ty === 'REVERB' ? 0.9 : 1), 0.03); smooth(d.fxDry.gain, 1 - w * FXDRY[ty], 0.03); };
      d.fxMix = fxMix;
      m.p('fx' + L, { label: 'FX', steps: FXT, def: 0, small: true, apply: fxMix });
      m.p('fxb' + L, { label: 'Beats', steps: BEATS, def: 4 / 7, small: true, apply: () => { d.fxBs = 0; } });
      m.p('fxw' + L, { label: 'FX wet', def: 0, small: true, fmt: pct, apply: fxMix });
      m.p('loopb' + L, { label: 'Loop', steps: LOOPB, def: 5 / 8, small: true });
      // modular knobs: every one takes a modulation cable
      m.p('spd' + L, { label: 'Speed', min: -1, max: 1, def: 0.5, small: true, fmt: v => { const s = spdOf(v, m.params['spr' + L] ? m.v('spr' + L) : 2); return Math.abs(s) < 0.005 ? 'STOP' : (s < 0 ? '◀' : '') + '×' + Math.abs(s).toFixed(2); }, apply: () => setSpeed(d) });
      m.p('spr' + L, { label: 'Spd rng', min: 0.05, max: 16, curve: 'exp', def: Math.log(2 / 0.05) / Math.log(16 / 0.05), small: true, fmt: v => 'max ×' + (1 + v).toFixed(v < 9 ? 1 : 0), apply: () => { setSpeed(d); m.params['spd' + L]?.listeners.forEach(f => f(m.params['spd' + L])); } });
      m.p('wow' + L, { label: 'Wow', def: 0, small: true, fmt: pct, ar: v => [[d.wowG.gain, v * v * 70, 0.05]] });
      const crush = () => { const n = m.params['srate' + L] ? m.params['srate' + L].nm : 1, st = Math.pow(2, (1 - n) * 6.5), b = m.params['bits' + L] ? m.v('bits' + L) : 16; d.cr.set(st, b); smooth(d.crLp.frequency, st > 1.01 ? Math.min(20000, sr / st * 0.8) : 20000, 0.02); };
      d.crush = crush;
      m.p('srate' + L, { label: 'S.rate', def: 1, small: true, fmt: v => { const r = sr / Math.pow(2, (1 - v) * 6.5); return r >= 1000 ? (r / 1000).toFixed(1) + 'k' : Math.round(r) + ''; }, apply: crush });
      m.p('bits' + L, { label: 'Bits', min: 2, max: 16, def: 1, small: true, fmt: v => v > 15.9 ? 'OFF' : v.toFixed(1), apply: crush });
      m.p('drive' + L, { label: 'Drive', def: 0, small: true, fmt: pct, ar: v => [[d.drvPre.gain, 1 + v * 9, 0.02], [d.drvWet.gain, Math.min(1, v * 4) / (1 + v * 2.5), 0.02], [d.drvDry.gain, 1 - Math.min(1, v * 4), 0.02]] });
    }
    m.p('xf', { label: 'Crossfader', def: 0.5, fmt: v => v < 0.03 ? 'A' : v > 0.97 ? 'B' : Math.round(v * 100) + '', apply: setXf });
    m.p('curve', { label: 'Curve', steps: ['SMOOTH', 'MIX', 'CUT'], def: 0, small: true, apply: setXf });
    m.p('master', { label: 'Master', def: 0.75, small: true, fmt: pct, ar: v => [[mvol.gain, v * 1.1, 0.02]] });
    m.p('tame', { label: 'Tame', def: 0.35, small: true, fmt: v => '-' + (v * 9).toFixed(1) + 'dB', ar: v => [[tame.gain, -v * 9, 0.02]] });
    m.p('range', { label: 'Pitch rng', steps: RANGES, def: 0, small: true, apply: () => D.forEach(d => { if (!d.sync) setRatio(d, 1 + m.v('pitch' + d.L) * RV[m.params.range.value]); m.params['pitch' + d.L]?.listeners.forEach(f => f(m.params['pitch' + d.L])); }) });
    m.p('clock', { label: 'Sync to', steps: ['DECKS', 'RACK', 'LEAD'], def: 0, small: true });
    m.p('recb', { label: 'Rec bars', steps: [1, 2, 4, 8, 16], def: 0.5, small: true });
    m.p('cuemix', { label: 'Cue mix', def: 0, small: true, fmt: v => v < 0.05 ? 'CUE' : v > 0.95 ? 'MST' : pct(v) });
    { const cm = gain(1), mm = gain(0), cueOut = gain(1); cueBus.connect(cm); cm.connect(cueOut); lim.connect(mm); mm.connect(cueOut); m.cueOut = cueOut;
      m.params.cuemix.apply = v => { smooth(cm.gain, Math.cos(v * Math.PI / 2)); smooth(mm.gain, Math.sin(v * Math.PI / 2)); }; }
    m.inAudio('INA', D[0].recIn, 'audio REC A samples (nothing patched: REC samples the whole rack)');
    m.inAudio('INB', D[1].recIn, 'audio REC B samples (nothing patched: REC samples the whole rack)');
    m.inEvent('PLAYA', function (e) { this.djOp(0, D[0].playing ? 'stop' : 'start', e.time); }, 'play / pause deck A on a trigger');
    m.inEvent('PLAYB', function (e) { this.djOp(1, D[1].playing ? 'stop' : 'start', e.time); }, 'play / pause deck B on a trigger');
    m.outAudio('OUT', out, 'the DJ mix (patch it into Duet so the AI hears your tracks)');
    m.outAudio('A', D[0].fader, 'deck A after its fader');
    m.outAudio('B', D[1].fader, 'deck B after its fader');
    m.outAudio('CUE', m.cueOut, 'headphone cue (decks with HP on), blended with the master by Cue mix');
    m.outEvent('CLK', '16ths on the playing track\'s beatgrid'); m.outEvent('BEAT', 'beats of the playing track'); m.outEvent('BAR', 'bars of the playing track');

    // ----- every scheduler pass: sync, phase lock, rolls, brakes, track ends, clock out, the rack following the deck -----
    m.tick = function (t0, horizon) {
      for (const d of D) {
        if (!d.track) continue;
        if (d.stopAt && t0 >= d.stopAt) { d.stopAt = 0; const p = posAt(d, t0); d.playing = false; kill(d, t0); d.rev = false; d.a = { t: t0, pos: p, r: 0, r1: 0, T: 0 }; applyShift(d); continue; }
        if (!d.playing || d.scratch || d.a.T > 0) continue;
        const p = posAt(d, t0);
        if (!d.loop && (d.rev ? p <= 0.001 : p >= d.track.dur - 0.01)) { d.playing = false; d.ended = true; d.a = { t: t0, pos: p, r: 0, r1: 0, T: 0 }; kill(d, t0); continue; }
        const warped = d.spdNeg || Math.abs(d.spdMag - 1) > 0.002; // the Speed knob is turned: tempo still follows, the beat lock lets go
        if (d.sync) { // follow the target's tempo, and steer gently onto its beat
          const tg = target(d);
          if (tg) {
            const r = clamp(tg.bpm / d.track.bpm, 0.3, 2.5); let c = 0;
            if (tg.beat && !warped) { let df = (tg.beat(t0) - beatOf(d, p)) % 1; if (df > 0.5) df -= 1; if (df < -0.5) df += 1; if (Math.abs(df) > 0.25) { d.ratio = r; d.corr = 0; anchor(d, t0 + 0.01, p + df * beatLen(d)); spawn(d, t0 + 0.01, d.a.pos); continue; } c = Math.abs(df) < 0.004 ? 0 : clamp(df * 0.6, -0.025, 0.025); }
            if (Math.abs(r - d.ratio) > 1e-5 || Math.abs(c - d.corr) > 2e-4) { d.ratio = r; d.corr = c; retime(d, t0); }
          }
        } else if (d.corr) { d.corr = 0; retime(d, t0); }
        if (d.fx && d.fx.upd) { const bs = 60 / Math.max(40, bpmNow(d)) * BV[m.v('fxb' + d.L)]; if (Math.abs(bs - (d.fxBs || 0)) > 1e-3) { d.fxBs = bs; const b = beatOf(d, p), tb = t0 + (Math.ceil(b) - b) * beatLen(d) / tempo(d); d.fx.upd(bs, tb); } }
      }
      // clock out and the rack following: from the master deck
      const md = this.masterDeck();
      if (md && !md.rev && md.a.T === 0) {
        const r = tempo(md), p0 = posAt(md, t0), q = beatLen(md) / 4;
        let segs = [[p0, p0 + (horizon - t0) * r, t0]];
        if (md.loop && segs[0][1] > md.loop.e && p0 < md.loop.e) { const tw = t0 + (md.loop.e - p0) / r; segs = [[p0, md.loop.e - 1e-6, t0], [md.loop.s, md.loop.s + (horizon - tw) * r, tw]]; }
        for (const [a, b, ta] of segs) for (let n = Math.ceil((a - md.track.fb) / q); md.track.fb + n * q <= b; n++) {
          if (n < 0) continue; const tt = ta + (md.track.fb + n * q - a) / r;
          if (md.lastN != null && n <= md.lastN && tt < md.lastNT + q / r * 0.5) continue;
          md.lastN = n; md.lastNT = tt; const dur = q / r;
          this.emit('CLK', { kind: 'tick', time: tt, step: n, dur });
          if (n % 4 === 0) { this.emit('BEAT', { kind: 'tick', time: tt, step: n / 4, dur: dur * 4 }); E.at(tt, () => { this.beatLed = performance.now(); }); }
          if (n % 16 === 0) this.emit('BAR', { kind: 'tick', time: tt, step: n / 16, dur: dur * 16 });
        }
        if (this.params.clock.choice === 'LEAD') {
          const bpm = bpmNow(md), ck = E.mods.clock;
          if (bpm >= 60 && bpm <= 200 && Math.abs(E.bpm - bpm) > 0.02) { if (ck?.params.bpm && !ck.params.bpm.locked) ck.params.bpm.setNorm((bpm - 60) / 140); else E.setBpm(bpm); }
          if (E.running) { // pull the rack's grid onto the track's beat: a whole-bar shift once, then 1 ms nudges
            let df = rackBeat(t0) - beatOf(md, p0); const bars = Math.round(df / 4); df -= bars * 4;
            if (Math.abs(df) > 0.5) { let ns = E.step - Math.round(df) * 4; while (ns < 0) ns += 16; E.step = ns; df -= Math.round(df); } // never a negative step: drums read step % 16
            if (Math.abs(df) > 0.003) E.nextTime += clamp(df * 60 / Math.max(60, E.bpm), -0.001, 0.001);
          }
        }
      }
    };
    // stop the decks' own sources when the module leaves the rack (they were started after it was built)
    E.on('modules', ev => { if (ev.type === 'remove' && ev.id === m.id && m.disposed && !m._gone) { m._gone = true; D.forEach(d => { kill(d); d.fx?.stop(); d.cr.end(); d.playing = false; }); } });
    // Layer copies take the same tracks and settings
    m.getData = () => ({ decks: D.map(d => ({ id: d.track?.id ?? null, pos: d.a.pos, sync: d.sync, keylock: d.keylock, quant: d.quant })) });
    m.setData = x => (x?.decks || []).forEach((s, i) => { const d = D[i], tr = lib.find(k => k.id === s.id); Object.assign(d, { sync: !!s.sync, keylock: s.keylock !== false, quant: s.quant !== false }); if (tr) { m.load(d, tr); d.a.pos = s.pos ?? d.a.pos; } });
    m.layout = [{ custom: 'cdj' }];
    m.ops = { posAt, beatOf, beatLen, bpmNow, tempo, shiftFor, spawn, kill, anchor, applyShift };
    return m;
  }
  Mods.TYPES.CDJ = { label: 'CDJ Deck (two decks + DJ mixer)', desc: 'Serato-style DJ module: two decks play audio files you load (button or drag and drop) with BPM, beatgrid and key analysis (Camelot), colour waveforms, play, CUE, SYNC (to the other deck, the rack clock, or LEAD so the rack follows the track), key lock, key shift, pitch ±8/16/50%, 8 hot cues, auto loops, loop in/out, rolls, beat jumps, reverse, brake and backspin; per channel trim, 3-band kill EQ, filter, beat-synced FX (echo, reverb, flanger, phaser, gate, lo-fi), headphone cue and fader; crossfader with curve; REC samples the rack onto a deck. OUT is the mix (patch into Duet so the AI hears it), A/B/CUE outs, CLK/BEAT/BAR on the track\'s beatgrid', prefix: 'cdj', make: id => CDJMod(id) };

  // ======================= PANEL =======================
  UI.customs.cdj = (m, el) => {
    const h = UI.h, D = m.decks, LL = E.L, inL = fn => E.within(+(el.closest('.mod')?.dataset.layer ?? LL), fn);
    const wrap = h('div', 'cdj'); wrap.style.cssText = 'display:grid;grid-template-columns:1fr 150px 1fr;gap:7px;align-items:start';
    el.append(wrap);
    const btn = (txt, title, cls = '') => { const b = h('button', 'pb cdjb ' + cls, txt); b.type = 'button'; b.title = title; return b; };
    const kn = keys => { const g = h('div', 'kgrid'); g.style.cssText = 'display:grid;grid-template-columns:repeat(9,1fr);gap:2px 0;justify-items:center'; keys.forEach(k => g.append(UI.makeKnob(m, k))); return g; };
    m.ui = Object.assign(m.ui || {}, { btns: [{}, {}] });
    const fileIn = h('input'); fileIn.type = 'file'; fileIn.accept = 'audio/*'; fileIn.multiple = true; fileIn.hidden = true; el.append(fileIn);
    let fileDeck = 0;
    const loadFiles = async (files, di) => {
      const d = D[di]; d.loading = true; d.ui?.paint?.();
      try { let first = null; for (const f of files) { const t = await CDJ.addFile(f); if (!first) first = t; } if (first) inL(() => m.load(d, first)); }
      catch (e) { console.error(e); UI.flashMsg?.('Could not read that audio file'); }
      finally { d.loading = false; d.ui?.paint?.(); }
    };
    fileIn.onchange = () => { if (fileIn.files.length) loadFiles([...fileIn.files], fileDeck); fileIn.value = ''; };
    const col = d => {
      const c = h('div', 'cdjdeck'); c.style.cssText = 'display:flex;flex-direction:column;gap:3px;min-width:0';
      const cv = h('canvas', 'scr'); cv.style.cursor = 'grab'; cv.title = 'Top strip: click to jump. Waveform: drag to scratch (or scrub when paused). Drop audio files here to load.';
      const B = m.ui.btns[d.i], mk = (op, txt, title, cls) => { const b = btn(txt, title, cls); b.dataset.op = op; B[op] = b; return b; };
      const r1 = h('div', 'row'), r2 = h('div', 'row'), r3 = h('div', 'row');
      [r1, r2, r3].forEach(r => { r.style.cssText = 'display:flex;gap:2px'; });
      const sel = h('select', 'cdjsel'); sel.title = 'Load a track from the library'; sel.style.cssText = 'flex:1.6;min-width:0;font:9px var(--f-mono);background:#121418;color:var(--ink);border:1px solid #2c3038;border-radius:2px';
      const fillSel = () => { sel.innerHTML = `<option value="">${lib.length ? '— library —' : '— no tracks —'}</option>` + lib.map(t => `<option value="${t.id}"${d.track === t ? ' selected' : ''}>${t.name.replace(/</g, '&lt;')} · ${t.bpm} · ${camelot(t.pc, t.minor)}</option>`).join(''); };
      fillSel(); libL.push(fillSel); fillSel._mod = m; sel.onchange = () => { const t = lib.find(x => x.id === +sel.value); if (t) inL(() => m.load(d, t)); };
      B.load = sel;
      const ld = mk('file', 'LOAD', 'Load audio files from your computer into this deck (the rest go to the library)'); ld.onclick = () => { fileDeck = d.i; fileIn.click(); };
      const play = mk('play', '▶ ❚❚', 'Play / pause'), cue = mk('cue', 'CUE', 'Paused: set the cue here (hold to preview from it). Playing: back to the cue and pause');
      const sync = mk('sync', 'SYNC', 'Match tempo and beat to the master (the other deck, the rack, or see Sync to)'), kl = mk('keylock', 'KEY', 'Key lock: changing tempo keeps the pitch'), q = mk('quant', 'Q', 'Quantize: cues and loops snap to the beatgrid; jumps keep the beat');
      r1.append(sel, ld, play, cue, sync, kl, q);
      for (let k = 0; k < 8; k++) { const b = mk('hot' + k, String(k + 1), `Hot cue ${k + 1}: click to jump (sets it if empty). Right-click to clear`); b.style.setProperty('--hc', CUECOL[k]); b.onclick = () => inL(() => m.djOp(d.i, 'hot', k)); b.oncontextmenu = e => { e.preventDefault(); inL(() => m.djOp(d.i, 'delhot', k)); }; r2.append(b); }
      const rev = mk('rev', 'REV', 'Reverse playback'), brk = mk('brake', 'BRK', 'Vinyl brake (shift-click: backspin)'), hp = mk('pfl', 'HP', 'Headphone cue: send this deck to the CUE output');
      r2.append(rev, brk, hp);
      const lp = mk('loop', 'LOOP', 'Auto loop of the Loop knob\'s length (click again to exit)'), half = mk('half', '½', 'Halve the loop'), dbl = mk('double', '×2', 'Double the loop'), lin = mk('in', 'IN', 'Loop in point'), lout = mk('out', 'OUT', 'Loop out point (starts the loop)');
      const roll = mk('roll', 'ROLL', 'Hold: loop roll of the Loop knob\'s length; on release the track carries on where it would have been'), jb = mk('jumpb', '◀', 'Beat jump back by the Loop knob\'s length'), jf = mk('jumpf', '▶', 'Beat jump forward'), nb = mk('bendm', '−', 'Hold: nudge slower'), nf = mk('bendp', '+', 'Hold: nudge faster'), rec = mk('rec', 'REC', 'Sample IN ' + d.L + ' (or the whole rack if nothing is patched) onto this deck for Rec bars bars');
      r3.append(lp, half, dbl, lin, lout, roll, jb, jf, nb, nf, rec);
      play.onclick = () => inL(() => m.djOp(d.i, 'play'));
      // CDJ cue: paused at the cue, hold to preview; let go to return
      cue.onpointerdown = () => inL(() => { if (!d.track) return; if (!d.playing && Math.abs(d.a.pos - d.track.cue) < 0.02) { m.play(d); d.preview = true; } else m.djOp(d.i, 'cue'); });
      const cueUp = () => inL(() => { if (d.preview) { d.preview = false; m.pause(d); d.a.pos = d.track.cue; } }); cue.onpointerup = cueUp; cue.onpointerleave = cueUp;
      sync.onclick = () => inL(() => m.djOp(d.i, 'sync')); kl.onclick = () => inL(() => m.djOp(d.i, 'keylock')); q.onclick = () => inL(() => m.djOp(d.i, 'quant'));
      rev.onclick = () => inL(() => m.djOp(d.i, 'rev')); brk.onclick = e => inL(() => m.djOp(d.i, e.shiftKey ? 'spin' : 'brake')); hp.onclick = () => inL(() => m.djOp(d.i, 'pfl'));
      lp.onclick = () => inL(() => m.djOp(d.i, 'loop')); half.onclick = () => inL(() => m.djOp(d.i, 'half')); dbl.onclick = () => inL(() => m.djOp(d.i, 'double'));
      lin.onclick = () => inL(() => m.djOp(d.i, 'in')); lout.onclick = () => inL(() => m.djOp(d.i, 'out'));
      roll.onpointerdown = () => inL(() => m.djOp(d.i, 'roll', LV[m.v('loopb' + d.L)])); const ru = () => inL(() => m.djOp(d.i, 'unroll')); roll.onpointerup = ru; roll.onpointerleave = ru;
      jb.onclick = () => inL(() => m.djOp(d.i, 'jump', -1)); jf.onclick = () => inL(() => m.djOp(d.i, 'jump', 1));
      const bend = v => () => inL(() => m.djOp(d.i, 'bend', v)); nb.onpointerdown = bend(-0.04); nf.onpointerdown = bend(0.04); [nb, nf].forEach(b => { b.onpointerup = b.onpointerleave = bend(0); });
      rec.onclick = () => inL(() => { if (!m.djOp(d.i, 'rec')) UI.flashMsg?.('Deck ' + d.L + ' is already recording'); });
      // drag and drop files onto the deck
      c.addEventListener('dragover', e => { e.preventDefault(); c.classList.add('drop'); });
      c.addEventListener('dragleave', () => c.classList.remove('drop'));
      c.addEventListener('drop', e => { e.preventDefault(); c.classList.remove('drop'); const fs = [...(e.dataTransfer?.files || [])].filter(f => /^audio\//.test(f.type) || /\.(wav|mp3|ogg|flac|m4a|aac|aif+)$/i.test(f.name)); if (fs.length) loadFiles(fs, d.i); });
      // the waveform: top strip seeks, the zoomed part scratches (playing) or scrubs (paused)
      const OVH = 16, TOP = 12;
      cv.addEventListener('pointerdown', e => {
        if (!d.track) return; const r = cv.getBoundingClientRect(), y = e.clientY - r.top, x = e.clientX - r.left;
        if (y < TOP + OVH) { inL(() => m.seek(d, x / r.width * d.track.dur)); return; }
        cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
        inL(() => { const t = now(), p = O.posAt(d, t); d.scratch = { v: 0, was: d.playing, lx: e.clientX, lt: performance.now() }; d.playing = true; d.a = { t, pos: p, r: 0, r1: 0, T: 0 }; spawnS(d, t); d.sh.set(1); });
      });
      const O = m.ops;
      const spawnS = (d, t) => { const s = ctx.createBufferSource(), g = gain(1); s.buffer = d.rev ? revBuf(d.track) : d.track.buf; s.playbackRate.value = 0; s.connect(g); g.connect(d.inBus); s.start(t, clamp(d.rev ? d.track.dur - d.a.pos : d.a.pos, 0, d.track.dur - 0.01)); O.kill(d, t); d.src = s; d.sg = g; };
      cv.addEventListener('pointermove', e => {
        const sc = d.scratch; if (!sc) return; const tnow = performance.now(), dt = Math.max(8, tnow - sc.lt) / 1000, pxs = cv.clientWidth / (16 * O.beatLen(d));
        const dp = -(e.clientX - sc.lx) / pxs, v = dp / dt; sc.lx = e.clientX; sc.lt = tnow;
        inL(() => { const t = now(), p = O.posAt(d, t), back = v < 0; if (back !== d.rev && Math.abs(v) > 0.05) { d.rev = back; d.a = { t, pos: p, r: 0, r1: 0, T: 0 }; spawnS(d, t); } sc.v = Math.min(4, Math.abs(v)); d.a = { t, pos: p, r: sc.v, r1: sc.v, T: 0 }; d.src?.playbackRate.setValueAtTime(sc.v, t); });
      });
      // a still hand on the record: the scratch slows to a stop between mouse moves
      UI.anim(() => { const sc = d.scratch; if (!sc || performance.now() - sc.lt < 60 || sc.v === 0) return; inL(() => { const t = now(), p = O.posAt(d, t); sc.v = 0; d.a = { t, pos: p, r: 0, r1: 0, T: 0 }; d.src?.playbackRate.setValueAtTime(0, t); }); });
      const endScratch = () => { const sc = d.scratch; if (!sc) return; cv.style.cursor = 'grab'; inL(() => { const t = now(), p = O.posAt(d, t); d.scratch = null; d.rev = false; if (sc.was) { O.anchor(d, t, p); O.spawn(d, t, p); } else { O.kill(d, t); d.playing = false; d.a = { t, pos: p, r: 0, r1: 0, T: 0 }; } O.applyShift(d); }); };
      cv.addEventListener('pointerup', endScratch); cv.addEventListener('pointercancel', endScratch);
      c.append(cv, r1, r2, r3, kn(['pitch' + d.L, 'key' + d.L, 'spd' + d.L, 'spr' + d.L, 'trim' + d.L, 'hi' + d.L, 'mid' + d.L, 'low' + d.L, 'filt' + d.L]), kn(['vol' + d.L, 'fx' + d.L, 'fxb' + d.L, 'fxw' + d.L, 'loopb' + d.L, 'wow' + d.L, 'srate' + d.L, 'bits' + d.L, 'drive' + d.L]));
      // drawing
      let cx = null;
      const ovImg = (tr, w) => { if (tr.ov[w]) return tr.ov[w]; const o = document.createElement('canvas'); o.width = w * 2; o.height = OVH * 2; const g = o.getContext('2d'), n = tr.wf.length / 3; g.scale(2, 2);
        for (let x = 0; x < w; x++) { const a = Math.floor(x / w * n), b = Math.max(a + 1, Math.floor((x + 1) / w * n)); let l = 0, mi = 0, hi = 0; for (let k = a; k < b; k++) { l = Math.max(l, tr.wf[k * 3]); mi = Math.max(mi, tr.wf[k * 3 + 1]); hi = Math.max(hi, tr.wf[k * 3 + 2]); } const amp = Math.min(1, Math.max(l, mi, hi)), hh = amp * (OVH - 2) / 2; g.fillStyle = colr(l, mi, hi); g.fillRect(x, OVH / 2 - hh, 1, hh * 2 || 1); }
        tr.ov[w] = o; return o; };
      const colr = (l, mi, hi) => { const s = l + mi + hi + 1e-6; return `rgb(${Math.round(70 + 185 * l / s * 1.6)},${Math.round(60 + 195 * mi / s * 1.4)},${Math.round(70 + 185 * hi / s * 1.5)})`; };
      d.ui = { paint: () => { fillSel(); } };
      UI.anim(() => {
        if (!cx) cx = UI.fitCanvas(cv, 86);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        const tr = d.track, t = now();
        g.font = '9px "JetBrains Mono", monospace';
        if (!tr) { g.fillStyle = '#ffffff70'; g.fillText(d.loading ? 'analysing…' : d.rec ? `recording ${Math.max(0, d.rec.secs - (t - d.rec.t0)).toFixed(1)} s…` : `DECK ${d.L} · drop an audio file here, LOAD, or REC`, 6, H / 2 + 3); return; }
        const p = O.posAt(d, t), bl = O.beatLen(d);
        // info line
        const ks = m.params['key' + d.L].choice, pc = (tr.pc + ks + 12) % 12, bpm = m.ops.bpmNow(d);
        g.fillStyle = '#e8e4d8'; const nm = tr.name.length > 26 ? tr.name.slice(0, 25) + '…' : tr.name; g.fillText(`${d.L} ${nm}`, 4, 9);
        const right = `${fmtT(p)} -${fmtT(tr.dur - p)}  ${bpm.toFixed(1)}  ${keyName(pc, tr.minor)} ${camelot(pc, tr.minor)}`; g.fillStyle = d.sync ? '#52f2ff' : '#ffcf8a'; g.fillText(right, w - g.measureText(right).width - 4, 9);
        if (d.loading || d.rec) { g.fillStyle = '#ff5a36'; g.fillText(d.rec ? 'REC' : '…', w / 2, 9); }
        // overview strip
        g.drawImage(ovImg(tr, Math.round(w)), 0, TOP, w, OVH);
        g.fillStyle = '#0008'; g.fillRect(0, TOP, p / tr.dur * w, OVH);
        if (d.loop) { g.fillStyle = '#45c46a44'; g.fillRect(d.loop.s / tr.dur * w, TOP, Math.max(1, (d.loop.e - d.loop.s) / tr.dur * w), OVH); }
        tr.cues.forEach((c, k) => { if (c == null) return; g.fillStyle = CUECOL[k]; g.fillRect(c / tr.dur * w - 0.5, TOP, 1.5, OVH); });
        g.fillStyle = '#fff'; g.fillRect(p / tr.dur * w - 0.5, TOP - 1, 1.5, OVH + 2);
        // zoomed waveform: 16 beats across, centred on the playhead
        const zy = TOP + OVH + 2, zh = H - zy, span = 16 * bl, pxs = w / span, n = tr.wf.length / 3, mid = zy + zh / 2;
        g.fillStyle = '#05080a'; g.fillRect(0, zy, w, zh);
        if (d.loop) { const x0 = (d.loop.s - p) * pxs + w / 2, x1 = (d.loop.e - p) * pxs + w / 2; g.fillStyle = d.roll ? '#ff5fa233' : '#45c46a33'; g.fillRect(x0, zy, x1 - x0, zh); }
        const b0 = Math.ceil((p - span / 2 - tr.fb) / bl), b1 = Math.floor((p + span / 2 - tr.fb) / bl);
        for (let b = b0; b <= b1; b++) { const x = (tr.fb + b * bl - p) * pxs + w / 2; g.fillStyle = b % 4 === 0 ? '#ffffff55' : '#ffffff1c'; g.fillRect(x, zy, 1, zh); }
        for (let x = 0; x < w; x += 1) {
          const ts = p + (x - w / 2) / pxs, a = Math.floor(ts * tr.fps), b = Math.max(a + 1, Math.floor((ts + 1 / pxs) * tr.fps)); if (a < 0 || a >= n) continue;
          let l = 0, mi = 0, hi = 0; for (let k = a; k < Math.min(b, n); k++) { l = Math.max(l, tr.wf[k * 3]); mi = Math.max(mi, tr.wf[k * 3 + 1]); hi = Math.max(hi, tr.wf[k * 3 + 2]); }
          const amp = Math.min(1, Math.max(l, mi * 0.9, hi * 0.8)), hh = amp * (zh - 4) / 2; g.fillStyle = colr(l, mi, hi); g.globalAlpha = x < w / 2 ? 0.55 : 1; g.fillRect(x, mid - hh, 1, hh * 2 || 1);
        }
        g.globalAlpha = 1;
        tr.cues.forEach((c, k) => { if (c == null) return; const x = (c - p) * pxs + w / 2; if (x < 0 || x > w) return; g.fillStyle = CUECOL[k]; g.fillRect(x, zy, 2, zh); g.fillText(String(k + 1), x + 3, zy + 9); });
        { const x = (tr.cue - p) * pxs + w / 2; if (x >= 0 && x <= w) { g.fillStyle = '#ffffffb0'; g.beginPath(); g.moveTo(x - 4, zy); g.lineTo(x + 4, zy); g.lineTo(x, zy + 5); g.fill(); } }
        g.fillStyle = '#ff5a36'; g.fillRect(w / 2 - 1, zy, 2, zh);
        // level meter at the right edge
        { const an = d.an, buf = d._mb || (d._mb = new Float32Array(an.fftSize)); an.getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); d._pk = Math.max(pk, (d._pk || 0) * 0.92); const mh = Math.min(1, d._pk) * zh; g.fillStyle = d._pk > 0.95 ? '#ff5a36' : '#45c46a'; g.fillRect(w - 3, zy + zh - mh, 3, mh); }
        // buttons light up with the deck's state
        const on = (b, v) => b && b.classList.toggle('lit', !!v);
        on(B.play, d.playing && !d.scratch); on(B.sync, d.sync); on(B.keylock, d.keylock); on(B.quant, d.quant); on(B.rev, d.rev); on(B.loop, d.loop && !d.roll); on(B.roll, d.roll); on(B.pfl, d.pflOn); on(B.rec, d.rec);
        for (let k = 0; k < 8; k++) on(B['hot' + k], tr.cues[k] != null);
      });
      return c;
    };
    const mid = h('div', 'cdjmid'); mid.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:3px';
    const xc = h('canvas', 'scr'); xc.title = 'Beat phase of both decks and the crossfader position';
    const g2 = h('div', 'kgrid'); g2.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:2px 0;justify-items:center;width:100%';
    ['master', 'tame', 'curve', 'clock', 'range', 'recb', 'cuemix'].forEach(k => g2.append(UI.makeKnob(m, k)));
    const xk = UI.makeKnob(m, 'xf');
    mid.append(xc, xk, g2);
    wrap.append(col(D[0]), mid, col(D[1]));
    let xx = null;
    UI.anim(() => {
      if (!xx) xx = UI.fitCanvas(xc, 34);
      const { g, w, h: H } = xx; g.clearRect(0, 0, w, H);
      // beat phase meters (Serato's "beat matching display"): 4 boxes per deck, the current beat lit
      D.forEach((d, i) => { const y = 3 + i * 10; if (!d.track) return; const b = m.ops.beatOf(d, m.ops.posAt(d, now())), bi = ((Math.floor(b) % 4) + 4) % 4, f = ((b % 1) + 1) % 1; for (let k = 0; k < 4; k++) { g.fillStyle = k === bi ? (d.playing ? '#ffcf8a' : '#ffcf8a80') : '#ffffff18'; g.fillRect(4 + k * (w - 8) / 4, y, (w - 8) / 4 - 2, 7); } g.fillStyle = '#fff'; g.fillRect(4 + (bi + f) * (w - 8) / 4, y, 1, 7); });
      const x = m.v('xf'); g.fillStyle = '#ffffff22'; g.fillRect(6, H - 7, w - 12, 3); g.fillStyle = '#e0533d'; g.fillRect(6 + x * (w - 22), H - 10, 10, 9);
      if (performance.now() - (m.beatLed || 0) < 90) { g.fillStyle = '#52f2ff'; g.fillRect(w - 6, H - 10, 4, 4); }
    });
  };
  return { lib, addFile, addBuffer, analyze, keyName, camelot, FXT, LOOPB, LV };
})();
