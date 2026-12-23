// core_equiv.js: checks a worklet processor ported to C++ against the page's own JavaScript one. It takes a capture from
// tests/core_capture.js (the processor's source, the node's options and what the page sent it while it played), runs the
// JavaScript processor here in node and the C++ one through wa_render, feeds both the same test sound, delivers the same
// messages and AudioParam changes at the same blocks, and compares every output channel.
// Usage: node vst/tests/core_equiv.js capture.json [seconds] [wa_render path]
// Prints per channel: level of each, and how far apart they are (SNR in dB; 'exact' when they match to the bit).
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const cap = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), SECS = +process.argv[3] || 3;
const RENDER = process.argv[4] || '/tmp/pmw/wa_render', SR = 48000, Q = 128;

// ---------------------------------------------------------------- the test sound: a saw chord, a sine and noise bursts
function testSound(n) {
  const L = new Float32Array(n), R = new Float32Array(n); let s = 12345, p1 = 0, p2 = 0, p3 = 0;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0; const nz = (s >>> 0) / 4294967296 * 2 - 1, t = i / SR, burst = (t % 0.5) < 0.06 ? 1 : 0;
    p1 = (p1 + 110 / SR) % 1; p2 = (p2 + 164.81 / SR) % 1; p3 += 2 * Math.PI * 220 / SR;
    L[i] = 0.25 * (2 * p1 - 1) + 0.2 * (2 * p2 - 1) + 0.3 * nz * burst; R[i] = 0.35 * Math.sin(p3) + 0.25 * (2 * p1 - 1) + 0.25 * nz * burst;
  }
  return [L, R];
}
const b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

// ---------------------------------------------------------------- AudioParam automation (enough of the spec for these tests)
class Param {
  constructor(d, v) { this.min = d.minValue ?? -3.4e38; this.max = d.maxValue ?? 3.4e38; this.v = v ?? d.defaultValue ?? 0; this.ev = []; this.i = 0; this.lt = 0; this.lv = this.v; this.tg = null; }
  add(e) { this.ev = this.ev.slice(this.i).filter(x => !(x.t === e.t && x.k === e.k)); this.i = 0; let j = this.ev.length; while (j > 0 && this.ev[j - 1].t > e.t) j--; this.ev.splice(j, 0, e); }
  cancel(t) { this.ev = this.ev.slice(this.i).filter(x => x.t < t); this.i = 0; if (this.tg && this.tg.t >= t) this.tg = null; }
  at(t) {
    for (;;) {
      const e = this.ev[this.i]; if (!e) break;
      if (e.k === 'lin' || e.k === 'exp') {
        if (t < e.t) { const f = (t - this.lt) / (e.t - this.lt); this.v = e.k === 'lin' ? this.lv + (e.v - this.lv) * f : this.lv * Math.pow(e.v / this.lv, f); this.tg = null; return this.clamp(); }
        this.v = e.v; this.lt = e.t; this.lv = e.v; this.tg = null; this.i++; continue;
      }
      if (e.t > t) break;
      if (e.k === 'set') { this.v = e.v; this.tg = null; } else if (e.k === 'tgt') this.tg = { t: e.t, v0: this.v, to: e.v, tc: e.tc };
      this.lt = e.t; this.lv = this.v; this.i++;
    }
    if (this.tg) { const g = this.tg; this.v = g.tc > 0 ? g.to + (g.v0 - g.to) * Math.exp(-(t - g.t) / g.tc) : g.to; this.lt = t; this.lv = this.v; }
    return this.clamp();
  }
  // as in Chromium (and the engine): an event first seen after its time moves to the start of that block
  block(t0, t1) { for (let j = this.i; j < this.ev.length; j++) { const e = this.ev[j]; if (!e.seen && e.t < t0) e.t = t0; if (e.t < t1) e.seen = true; } }
  clamp() { return this.v < this.min ? this.min : this.v > this.max ? this.max : this.v; }
}

// ---------------------------------------------------------------- the parameters' values, as the engine computes them
// The JavaScript side is fed the very values the engine gives the C++ processor, so the test compares the processors
// and not two models of Web Audio automation (which part by a hair when the page sends a glide late, and a sensitive
// sound then drifts apart). Each parameter's automation goes to a ConstantSource's offset, rendered by wa_render.
// OWN_PARAMS=1 uses the model above instead.
function engineParams(descs, init, plan, F0, N) {
  const out = {}, names = descs.map(d => d.name);
  for (let g0 = 0; g0 < names.length; g0 += 32) {
    const grp = names.slice(g0, g0 + 32), id = n => 100 + names.indexOf(n);
    const ops = [['new', 3, 'merger', { numberOfInputs: grp.length }], ['chan', 0, grp.length, 2, 1], ['con', 3, 0, 0, 0]];
    grp.forEach((n, j) => { ops.push(['new', id(n), 'const', {}], ['val', id(n), 'offset', init[n]], ['con', id(n), 0, 3, j], ['start', id(n), F0 / SR, 0, -1]); });
    const batches = [{ at: F0, ops }];
    for (const m of plan) { if (m.data != null || !grp.includes(m.op[2])) continue; const op = m.op.map((x, i) => i === 1 ? id(m.op[2]) : i === 2 ? 'offset' : x); const b = batches[batches.length - 1]; if (b.at === m.at) b.ops.push(op); else batches.push({ at: m.at, ops: [op] }); }
    const sf = '/tmp/core_params.json', of = '/tmp/core_params.f32';
    fs.writeFileSync(sf, JSON.stringify({ sampleRate: SR, frames: N, start: F0, channels: grp.length, batches }));
    if (fs.existsSync(of)) fs.unlinkSync(of); execFileSync(RENDER, [sf, of], { stdio: ['ignore', 'ignore', 'pipe'] });
    const raw = new Float32Array(fs.readFileSync(of).buffer.slice(0));
    grp.forEach((n, j) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = raw[i * grp.length + j]; out[n] = a; });
  }
  return out;
}

// ---------------------------------------------------------------- one node: JavaScript here, C++ in wa_render
function runNode(node, msgs) {
  const cfg = node.config, name = cfg.name, src = cap.src[name];
  const F0 = Math.ceil(node.t * SR / Q) * Q, N = Math.round(SECS * SR / Q) * Q, total = F0 + N, [tL, tR] = testSound(N);   // the test sound starts with the node
  const blockOf = t => Math.max(F0, Math.ceil(t * SR / Q) * Q);   // the first block that starts at or after the message
  const plan = msgs.map(m => ({ ...m, at: blockOf(m.t) }));

  // JavaScript
  let frame = F0; const G = { sampleRate: SR }; let Proc = null;
  class AudioWorkletProcessor { constructor() { this.port = { onmessage: null, postMessage() {}, start() {} }; } }
  new Function('registerProcessor', 'AudioWorkletProcessor', 'sampleRate', 'globalThis', `let currentTime=0,currentFrame=0; globalThis.__setT=(t,f)=>{currentTime=t;currentFrame=f;}; ${src}`)((n, c) => { if (n === name) Proc = c; }, AudioWorkletProcessor, SR, G);
  if (!Proc) throw new Error('no processor ' + name);
  const opts = { numberOfInputs: cfg.numberOfInputs, numberOfOutputs: cfg.numberOfOutputs, outputChannelCount: cfg.outputChannelCount, parameterData: cfg.parameterData || {}, processorOptions: JSON.parse(cfg.processorOptionsJson || '{}') };
  const proc = new Proc(opts), descs = cfg.parameterDescriptors || [], params = {}; for (const d of descs) params[d.name] = new Param(d, opts.parameterData[d.name]);
  const outCh = cfg.outputChannelCount || [], nOut = cfg.numberOfOutputs ?? 1, chans = []; for (let k = 0; k < nOut; k++) for (let c = 0; c < (outCh[k] || 1); c++) chans.push([k, c]);
  const js = chans.map(() => new Float32Array(N)); let mi = 0, alive = true;
  const pe = process.env.OWN_PARAMS ? null : engineParams(descs, Object.fromEntries(descs.map(d => [d.name, params[d.name].v])), plan, F0, N);
  const apply = m => {
    if (m.data != null) { proc.port.onmessage && proc.port.onmessage({ data: JSON.parse(m.data, (k, v) => v && v.__f32 != null ? new Float32Array(Buffer.from(v.__f32, 'base64').buffer.slice(0)) : v) }); return; }
    const o = m.op, p = params[o[2]]; if (!p) return;
    if (o[0] === 'val') p.add({ k: 'set', v: o[3], t: frame / SR }); else if (o[0] === 'ev') p.add({ k: o[3], v: o[4], t: o[5], tc: o[6] }); else if (o[0] === 'cancel' || o[0] === 'hold') p.cancel(o[3]);
  };
  for (; frame < total; frame += Q) {
    while (mi < plan.length && plan[mi].at <= frame) apply(plan[mi++]);
    G.__setT(frame / SR, frame);
    const ins = []; for (let k = 0; k < (cfg.numberOfInputs ?? 1); k++) ins.push(k === 0 ? [tL.slice(frame - F0, frame - F0 + Q), tR.slice(frame - F0, frame - F0 + Q)] : []);
    const outs = []; for (let k = 0; k < nOut; k++) outs.push(Array.from({ length: outCh[k] || 1 }, () => new Float32Array(Q)));
    const pv = {}; for (const d of descs) { const a = new Float32Array(Q), p = params[d.name];
      if (pe) { const src = pe[d.name], o = frame - F0, k = d.automationRate === 'k-rate'; for (let i = 0; i < Q; i++) { const x = src[k ? o : o + i]; a[i] = x < p.min ? p.min : x > p.max ? p.max : x; } }
      else { p.block(frame / SR, (frame + Q) / SR); for (let i = 0; i < Q; i++) a[i] = p.at((frame + i) / SR); }
      pv[d.name] = a; }
    if (alive && proc.process(ins, outs, pv) === false) alive = false;
    if (process.env.DBG && frame === F0) console.log("dbg", F0, total, tL[F0], ins[0][0] && ins[0][0].slice(0, 3), outs[0][0].slice(0, 3));
    chans.forEach(([k, c], j) => js[j].set(outs[k][c] || new Float32Array(Q), frame - F0));
  }

  // C++ (the engine mixes at most 32 channels, so a wide node is rendered in several passes of 32)
  const ID = 7, ops0 = [['buf', 1, SR, N, [b64(tL), b64(tR)]], ['new', 2, 'bufsrc', {}], ['prop', 2, 'buffer', 1], ['start', 2, F0 / SR, 0, -1]], cpp = []; let ms = 0, err = '';
  for (let g0 = 0; g0 < chans.length; g0 += 32) {
    const grp = chans.slice(g0, g0 + 32);
    const opsN = [['new', ID, 'worklet', { config: JSON.stringify(cfg) }], ['con', 2, 0, ID, 0], ['new', 3, 'merger', { numberOfInputs: grp.length }], ['chan', 0, grp.length, 2, 1]];
    let sp = 10; for (let k = 0; k < nOut; k++) { opsN.push(['new', sp, 'splitter', { numberOfOutputs: outCh[k] || 1 }], ['con', ID, k, sp, 0]); for (let c = 0; c < (outCh[k] || 1); c++) { const j = grp.findIndex(x => x[0] === k && x[1] === c); if (j >= 0) opsN.push(['con', sp, c, 3, j]); } sp++; }
    opsN.push(['con', 3, 0, 0, 0]);
    const batches = [{ at: F0, ops: ops0.concat(opsN) }];
    for (const m of plan) { const op = m.data != null ? ['msg', ID, m.data] : m.op.map((x, i) => i === 1 ? ID : x); const b = batches[batches.length - 1]; if (b.at === m.at) b.ops.push(op); else batches.push({ at: m.at, ops: [op] }); }
    const sf = '/tmp/core_equiv.json', of = '/tmp/core_equiv.f32';
    fs.writeFileSync(sf, JSON.stringify({ sampleRate: SR, frames: N, start: F0, channels: grp.length, batches }));
    const t0 = Date.now(); try { if (fs.existsSync(of)) fs.unlinkSync(of); execFileSync(RENDER, [sf, of], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { err = String(e.stderr || e).slice(0, 300); }
    ms += Date.now() - t0; const raw = fs.existsSync(of) ? new Float32Array(fs.readFileSync(of).buffer.slice(0)) : new Float32Array(N * grp.length);
    grp.forEach((_, j) => { const a = new Float32Array(N); for (let i = 0; i < N; i++) a[i] = raw[i * grp.length + j]; cpp.push(a); });
  }
  return { name, chans, js, cpp, ms, err };
}

const rms = a => { let s = 0; for (const x of a) s += x * x; return Math.sqrt(s / a.length); };
let worst = Infinity;
for (const node of cap.nodes) {
  const msgs = cap.msgs.filter(m => m.id === node.id); if (!msgs.length && cap.nodes.length > 1) continue;
  const r = runNode(node, msgs); if (process.env.DUMP) fs.writeFileSync('/tmp/eq_dump.json', JSON.stringify({ js: r.js.map(a => Array.from(a.slice(0, 4800))), cpp: r.cpp.map(a => Array.from(a.slice(0, 4800))) }));
  console.log(`${cap.kind} / ${r.name} (node ${node.id}, ${msgs.length} messages, C++ ${r.ms} ms)${r.err ? ' ERROR ' + r.err : ''}`);
  r.chans.forEach(([k, c], j) => {
    const a = r.js[j], b = r.cpp[j]; let e = 0, s = 0, same = true; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; e += d * d; s += a[i] * a[i]; if (a[i] !== b[i]) same = false; }
    const snr = same ? Infinity : 10 * Math.log10((s + 1e-20) / (e + 1e-20)); const ra = rms(a), rb = rms(b);
    if (ra > 1e-6 || rb > 1e-6) worst = Math.min(worst, snr);
    if (process.env.DIV) { let f = -1; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-4) { f = i; break; } if (f >= 0) console.log('   first apart at', f, '(block', Math.floor(f / 128) + ')', Array.from(a.slice(f, f + 4)).map(x => x.toFixed(5)).join(' '), '|', Array.from(b.slice(f, f + 4)).map(x => x.toFixed(5)).join(' ')); }
    console.log(`  out ${k}.${c}  js ${ra.toFixed(4)}  c++ ${rb.toFixed(4)}  ${same ? 'exact' : snr.toFixed(1) + ' dB'}`);
  });
}
console.log('worst', worst === Infinity ? 'exact' : worst.toFixed(1) + ' dB');
process.exitCode = worst > 60 ? 0 : 1;
