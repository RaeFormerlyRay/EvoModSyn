// wa_compare.js: renders the same graphs in Chromium's own Web Audio (OfflineAudioContext) and in the native engine
// (through web/webaudio.js recording its operations, then tests/wa_render), and compares them.
// Usage: node tests/wa_compare.js /path/to/wa_render [test-name-filter]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const SR = 48000, LEN = SR;  // one second
const RENDER = process.argv[2] || '/tmp/wa_render', ONLY = process.argv[3] || '';
// each test builds a graph on `ctx` (factory methods only, so it runs on either context) and connects it to ctx.destination
const T = {
  sine_sweep: `const o=ctx.createOscillator(); o.frequency.setValueAtTime(60,0); o.frequency.exponentialRampToValueAtTime(6000,0.9); o.connect(ctx.destination); o.start(0);`,
  sine_sweep2: `const o=ctx.createOscillator(); o.frequency.setValueAtTime(60,0); o.frequency.exponentialRampToValueAtTime(6000,0.9); o.connect(ctx.destination); o.start(0.01);`,
  saw_sweep0: `const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.setValueAtTime(60,0); o.frequency.exponentialRampToValueAtTime(6000,0.9); o.connect(ctx.destination); o.start(0);`,
  saw_flat: `const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=100; o.connect(ctx.destination); o.start(0);`,
  sine: `const o=ctx.createOscillator(); o.frequency.value=440; o.connect(ctx.destination); o.start(0);`,
  saw_sweep: `const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.setValueAtTime(60,0); o.frequency.exponentialRampToValueAtTime(6000,0.9); const g=ctx.createGain(); g.gain.value=0.3; o.connect(g).connect(ctx.destination); o.start(0.01); o.stop(0.95);`,
  square_tri: `const a=ctx.createOscillator(); a.type='square'; a.frequency.value=220; const b=ctx.createOscillator(); b.type='triangle'; b.frequency.value=331; b.detune.value=-30; const g=ctx.createGain(); g.gain.value=0.3; a.connect(g); b.connect(g); g.connect(ctx.destination); a.start(0); b.start(0.1);`,
  automation: `const o=ctx.createOscillator(); o.frequency.value=300; const g=ctx.createGain(); g.gain.setValueAtTime(0,0); g.gain.linearRampToValueAtTime(1,0.1); g.gain.setTargetAtTime(0.2,0.2,0.05); g.gain.setValueAtTime(0.5,0.4); g.gain.exponentialRampToValueAtTime(0.01,0.6); g.gain.setValueCurveAtTime(new Float32Array([0,1,0.3,0.8,0]),0.65,0.3); o.connect(g).connect(ctx.destination); o.start(0);`,
  target_chain: `const o=ctx.createConstantSource(); const p=o.offset; p.setValueAtTime(-22.000216279209766,0); p.cancelScheduledValues(0.2314); p.setTargetAtTime(-1.7585675294698433,0.2314,0.012); p.cancelScheduledValues(0.35); p.setTargetAtTime(1.491441459616567,0.35,0.012); p.cancelScheduledValues(0.7066); p.setTargetAtTime(-19.602918162077373,0.7066,0.012); const g=ctx.createGain(); g.gain.value=0.04; o.connect(g).connect(ctx.destination); o.start(0);`,
  cancel_hold: `const o=ctx.createConstantSource(); const g=ctx.createGain(); g.gain.setValueAtTime(0,0); g.gain.linearRampToValueAtTime(1,0.8); g.gain.cancelAndHoldAtTime(0.4); o.connect(g).connect(ctx.destination); o.start(0);`,
  biquads: `const n=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate), d=n.getChannelData(0); let s=1; for(let i=0;i<d.length;i++){ s=(s*16807)%2147483647; d[i]=s/2147483647*2-1; }
    const types=['lowpass','highpass','bandpass','lowshelf','highshelf','peaking','notch','allpass']; const m=ctx.createGain(); m.gain.value=0.1; m.connect(ctx.destination);
    types.forEach((t,i)=>{ const src=ctx.createBufferSource(); src.buffer=n; const f=ctx.createBiquadFilter(); f.type=t; f.frequency.setValueAtTime(200+i*100,0); f.frequency.exponentialRampToValueAtTime(5000,1); f.Q.value=i%2?4:0.7; f.gain.value=6; src.connect(f).connect(m); src.start(0); });`,
  delay_loop: `const b=ctx.createBuffer(1,64,ctx.sampleRate); b.getChannelData(0).fill(0.8); const s=ctx.createBufferSource(); s.buffer=b; const d=ctx.createDelay(1); d.delayTime.value=0.125; const fb=ctx.createGain(); fb.gain.value=0.6; s.connect(d); d.connect(fb); fb.connect(d); d.connect(ctx.destination); s.connect(ctx.destination); s.start(0.01);`,
  delay_mod: `const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=110; const d=ctx.createDelay(0.05); d.delayTime.value=0.002; const l=ctx.createOscillator(); l.frequency.value=3; const lg=ctx.createGain(); lg.gain.value=0.0015; l.connect(lg).connect(d.delayTime); const g=ctx.createGain(); g.gain.value=0.3; o.connect(d).connect(g).connect(ctx.destination); o.connect(g); o.start(0); l.start(0);`,
  shaper: `const o=ctx.createOscillator(); o.frequency.value=440; const g=ctx.createGain(); g.gain.value=4; const w=ctx.createWaveShaper(); const c=new Float32Array(1025); for(let i=0;i<c.length;i++){const x=i/512-1; c[i]=Math.tanh(x*3);} w.curve=c; o.connect(g).connect(w).connect(ctx.destination); o.start(0);`,
  shaper2x: `const o=ctx.createOscillator(); o.frequency.value=440; const g=ctx.createGain(); g.gain.value=4; const w=ctx.createWaveShaper(); const c=new Float32Array(1025); for(let i=0;i<c.length;i++){const x=i/512-1; c[i]=Math.tanh(x*3);} w.curve=c; w.oversample='2x'; o.connect(g).connect(w).connect(ctx.destination); o.start(0);`,
  shaper4x: `const o=ctx.createOscillator(); o.frequency.value=440; const g=ctx.createGain(); g.gain.value=4; const w=ctx.createWaveShaper(); const c=new Float32Array(1025); for(let i=0;i<c.length;i++){const x=i/512-1; c[i]=Math.tanh(x*3);} w.curve=c; w.oversample='4x'; o.connect(g).connect(w).connect(ctx.destination); o.start(0);`,
  panner: `const o=ctx.createOscillator(); o.frequency.value=330; const p=ctx.createStereoPanner(); p.pan.setValueAtTime(-1,0); p.pan.linearRampToValueAtTime(1,1); o.connect(p).connect(ctx.destination); const o2=ctx.createOscillator(); o2.frequency.value=500; const m=ctx.createChannelMerger(2); const z=ctx.createGain(); z.gain.value=0.5; o2.connect(m,0,0); const p2=ctx.createStereoPanner(); p2.pan.value=0.4; m.connect(p2).connect(z).connect(ctx.destination); o.start(0); o2.start(0);`,
  split_merge: `const a=ctx.createOscillator(); a.frequency.value=200; const b=ctx.createOscillator(); b.frequency.value=300; const m=ctx.createChannelMerger(2); a.connect(m,0,0); b.connect(m,0,1); const s=ctx.createChannelSplitter(2); m.connect(s); const m2=ctx.createChannelMerger(2); s.connect(m2,0,1); s.connect(m2,1,0); const g=ctx.createGain(); g.gain.value=0.5; m2.connect(g).connect(ctx.destination); a.start(0); b.start(0);`,
  downmix: `const a=ctx.createOscillator(); a.frequency.value=200; const b=ctx.createOscillator(); b.frequency.value=300; const m=ctx.createChannelMerger(2); a.connect(m,0,0); b.connect(m,0,1); const g=ctx.createGain(); g.channelCount=1; g.channelCountMode='explicit'; m.connect(g).connect(ctx.destination); a.start(0); b.start(0);`,
  compressor: `const o=ctx.createOscillator(); o.type='sawtooth'; o.frequency.value=110; const g=ctx.createGain(); g.gain.setValueAtTime(0.05,0); g.gain.setValueAtTime(1,0.3); g.gain.setValueAtTime(0.1,0.6); const c=ctx.createDynamicsCompressor(); c.threshold.value=-30; c.ratio.value=8; c.attack.value=0.01; c.release.value=0.2; o.connect(g).connect(c).connect(ctx.destination); o.start(0);`,
  convolver: `const ir=ctx.createBuffer(2,ctx.sampleRate*0.6,ctx.sampleRate); let s=7; for(let c=0;c<2;c++){const d=ir.getChannelData(c); for(let i=0;i<d.length;i++){ s=(s*16807)%2147483647; d[i]=(s/2147483647*2-1)*Math.exp(-i/ctx.sampleRate*8);} }
    const cv=ctx.createConvolver(); cv.buffer=ir; const b=ctx.createBuffer(1,256,ctx.sampleRate); b.getChannelData(0).fill(0.5); const src=ctx.createBufferSource(); src.buffer=b; src.connect(cv).connect(ctx.destination); src.start(0.05); const o=ctx.createOscillator(); o.frequency.value=440; const og=ctx.createGain(); og.gain.setValueAtTime(0.3,0.3); og.gain.setValueAtTime(0,0.4); og.gain.value; o.connect(og).connect(cv); o.start(0);`,
  fm: `const car=ctx.createOscillator(); car.frequency.value=220; const mod=ctx.createOscillator(); mod.frequency.value=330; const mg=ctx.createGain(); mg.gain.value=150; mod.connect(mg).connect(car.frequency); const k=ctx.createConstantSource(); k.offset.value=0.2; const g=ctx.createGain(); g.gain.value=0; k.connect(g.gain); car.connect(g).connect(ctx.destination); car.start(0); mod.start(0); k.start(0);`,
  bufsrc: `const b=ctx.createBuffer(2,4800,ctx.sampleRate); for(let c=0;c<2;c++){const d=b.getChannelData(c); for(let i=0;i<d.length;i++) d[i]=Math.sin(i*0.01*(c+1))*0.5;} const s=ctx.createBufferSource(); s.buffer=b; s.loop=true; s.loopStart=0.01; s.loopEnd=0.08; s.playbackRate.value=1.5; s.detune.value=100; s.connect(ctx.destination); s.start(0.02,0.005); s.stop(0.9);`,
  periodic: `const w=ctx.createPeriodicWave(new Float32Array([0,0.5,0,0.2,0]),new Float32Array([0,1,0.5,0,0.3])); const o=ctx.createOscillator(); o.setPeriodicWave(w); o.frequency.value=180; o.connect(ctx.destination); o.start(0);`,
  iir: `const n=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate), d=n.getChannelData(0); let s=3; for(let i=0;i<d.length;i++){ s=(s*16807)%2147483647; d[i]=s/2147483647*2-1; } const src=ctx.createBufferSource(); src.buffer=n; const f=ctx.createIIRFilter([0.1,0.2,0.1],[1,-0.9,0.3]); src.connect(f).connect(ctx.destination); src.start(0);`,
};
function fftjs(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let j = 0; j < len / 2; j++) { const cr = Math.cos(a * j), ci = Math.sin(a * j), k = i + j + len / 2, vr = re[k] * cr - im[k] * ci, vi = re[k] * ci + im[k] * cr; re[k] = re[i + j] - vr; im[k] = im[i + j] - vi; re[i + j] += vr; im[i + j] += vi; } }
}
(async () => {
  const browser = await chromium.launch(); let fails = 0;
  try {
    const shim = fs.readFileSync(path.join(__dirname, '../web/webaudio.js'), 'utf8');
    for (const [name, code] of Object.entries(T)) {
      if (ONLY && !name.includes(ONLY)) continue;
      // reference: Chromium
      const p1 = await browser.newPage();
      const ref = await p1.evaluate(async ({ code, SR, LEN }) => { const ctx = new OfflineAudioContext(2, LEN, SR); new Function('ctx', code)(ctx); const b = await ctx.startRendering(); return [Array.from(b.getChannelData(0)), Array.from(b.getChannelData(1))]; }, { code, SR, LEN });
      await p1.close();
      // native: record the operations through the shim
      const p2 = await browser.newPage();
      await p2.addInitScript(`window.__waLog=[]; window.__wa={sampleRate:${SR}, send(o){window.__waLog.push(...o)}, time(){return 0}, analyser(){return null}, reduction(){return 0}};`);
      await p2.goto('about:blank'); await p2.addScriptTag({ content: shim });
      const ops = await p2.evaluate(async code => { const ctx = new AudioContext(); new Function('ctx', code)(ctx); await new Promise(r => setTimeout(r, 0)); window.__waFlush(); return window.__waLog; }, code);
      await p2.close();
      const script = { sampleRate: SR, frames: LEN, channels: 2, batches: [{ at: 0, ops }] };
      fs.writeFileSync('/tmp/wa_case.json', JSON.stringify(script));
      execFileSync(RENDER, ['/tmp/wa_case.json', '/tmp/wa_case.f32'], { stdio: ['ignore', 'ignore', 'inherit'] });
      const raw = new Float32Array(fs.readFileSync('/tmp/wa_case.f32').buffer.slice(0));
      if (process.env.DUMP) fs.writeFileSync('/tmp/wa_dump.json', JSON.stringify({ ref: ref[0], nat: Array.from(raw.filter((v, i) => i % 2 === 0)) }));
      let sig = 0, err = 0, maxd = 0, at = 0;
      for (let i = 0; i < LEN; i++) for (let c = 0; c < 2; c++) { const a = ref[c][i], b = raw[i * 2 + c], e = a - b; sig += a * a; err += e * e; if (Math.abs(e) > maxd) { maxd = Math.abs(e); at = i; } }
      const snr = sig > 0 ? 10 * Math.log10(sig / Math.max(err, 1e-30)) : (err < 1e-12 ? 999 : -999);
      const rmsRef = Math.sqrt(sig / LEN / 2), rmsNat = Math.sqrt(raw.reduce((s, v) => s + v * v, 0) / LEN / 2);
      // spectral match, for sounds whose phase may drift (sweeps): magnitude spectra of 4096-sample frames
      const mag = x => { const N = 4096, re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); fftjs(re, im); const m = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) m[i] = Math.hypot(re[i], im[i]); return m; };
      let ss = 0, se = 0; const nat0 = Float32Array.from({ length: LEN }, (_, i) => raw[i * 2]);
      for (let f0 = 0; f0 + 4096 <= LEN; f0 += 4096) { const A = mag(ref[0].slice(f0, f0 + 4096)), Bm = mag(nat0.subarray(f0, f0 + 4096)); for (let i = 0; i < A.length; i++) { ss += A[i] * A[i]; se += (A[i] - Bm[i]) ** 2; } }
      const spec = ss > 0 ? 10 * Math.log10(ss / Math.max(se, 1e-30)) : 999;
      const ok = snr > 30 || spec > 25; if (!ok) fails++;
      console.log(`${ok ? 'ok  ' : 'DIFF'} ${name.padEnd(12)} SNR ${snr.toFixed(1).padStart(6)} dB  spectrum ${spec.toFixed(1).padStart(6)} dB  max diff ${maxd.toExponential(2)} @${at}  rms ref ${rmsRef.toFixed(4)} native ${rmsNat.toFixed(4)}`);
    }
  } finally { await browser.close(); }
  process.exit(fails ? 1 : 0);
})();
