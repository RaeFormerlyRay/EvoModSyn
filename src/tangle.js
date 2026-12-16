// tangle.js — daily-run module (2026-12-16): Tangle, a chaotic two-oscillator synth with a shift-register "rungler",
// inspired by "RUNGLER V2 — a Benjolin-inspired norns script" in the lines Library (Dec 2026), after Rob Hordijk's
// Benjolin idea. Two triangle/pulse oscillators. Oscillator 2 clocks an 8-bit shift register that samples oscillator 1:
// its last three bits make a stepped voltage (the rungler) that bends both oscillators and the filter, so the sound
// falls into looping, half-repeating patterns. Loop decides how often new bits come in (0 = always new, chaos;
// 1 = the register just circulates, a locked pattern). The comparator of the two oscillators feeds a resonant filter.
// Rae's ears come first: the filter defaults low and tops out at 4.5 kHz, Resonance is capped, and Level starts modest.
// The DSP runs in an AudioWorklet (made from a Blob URL), with a ScriptProcessor fallback.
'use strict';
const Tangle = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1 ? v.toFixed(2) + 'Hz' : v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  // the DSP as source text, shared by the worklet and the fallback
  const CORE = `
  function makeTangle(sr) {
    const S = { f1: 110, f2: 3, r1: 0.3, r2: 0.2, x1: 0.1, x2: 0.1, loop: 0.3, cut: 600, res: 1.2, rf: 0.4, mode: 0, src: 0, run: 1 };
    let p1 = 0, p2 = 0, reg = 0b10110010, last2 = 0, cv = 0, cvS = 0, lp = 0, bp = 0, s1 = S.f1, s2 = S.f2, sc = S.cut, seed = 22222;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    function process(out, rung, n) {
      if (!S.run) { out.fill(0); rung.fill(cvS); return; }
      for (let i = 0; i < n; i++) {
        s1 += (S.f1 - s1) * 0.002; s2 += (S.f2 - s2) * 0.002; sc += (S.cut - sc) * 0.002;
        const t1 = 1 - 4 * Math.abs(p1 - 0.5), t2 = 1 - 4 * Math.abs(p2 - 0.5), q1 = p1 < 0.5 ? 1 : -1, q2 = p2 < 0.5 ? 1 : -1;
        cvS += (cv - cvS) * 0.02;
        const f1 = Math.min(8000, s1 * Math.pow(2, S.r1 * cvS * 4 + S.x1 * t2 * 2)), f2 = Math.min(4000, s2 * Math.pow(2, S.r2 * cvS * 4 + S.x2 * t1 * 2));
        p1 += f1 / sr; if (p1 >= 1) p1 -= 1; p2 += f2 / sr; if (p2 >= 1) p2 -= 1;
        // osc 2's rising edge clocks the register: a new bit from osc 1, or the old top bit when Loop holds it
        if (q2 > 0 && last2 <= 0) { const top = (reg >> 7) & 1, inb = q1 > 0 ? 1 : 0, b = rnd() < S.loop ? top : inb; reg = ((reg << 1) | b) & 255; cv = (((reg >> 5) & 1) * 4 + ((reg >> 6) & 1) * 2 + ((reg >> 7) & 1)) / 7; }
        last2 = q2;
        const x = S.src === 0 ? (t1 > t2 ? 0.6 : -0.6) : S.src === 1 ? t1 * 0.7 : (t1 + t2) * 0.35;
        const fc = Math.min(4500, Math.max(30, sc * Math.pow(2, S.rf * cvS * 3))), w = 2 * Math.sin(Math.PI * Math.min(0.24, fc / sr)), qd = 1 / Math.max(0.6, S.res);
        lp += w * bp; const hp = x - lp - qd * bp; bp += w * hp;
        if (!isFinite(lp) || !isFinite(bp)) { lp = 0; bp = 0; }
        const y = S.mode === 0 ? lp : S.mode === 1 ? bp : hp * 0.6;
        out[i] = Math.tanh(y * 1.2) * 0.8; rung[i] = cvS;
      }
    }
    return { S, process, reg: () => reg };
  }`;
  const WORKLET = CORE + `
  class TangleProc extends AudioWorkletProcessor {
    constructor() { super(); this.t = makeTangle(sampleRate); this.n = 0; this.port.onmessage = e => Object.assign(this.t.S, e.data); }
    process(_, outs) { const o = outs[0]; this.t.process(o[0], o[1] || o[0], o[0].length); if (++this.n % 24 === 0) this.port.postMessage(this.t.reg()); return true; }
  }
  registerProcessor('tangle-proc', TangleProc);`;
  let ready = null;
  const loadWorklet = () => ready || (ready = (async () => {
    if (!ctx.audioWorklet) return false;
    try { const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(url); return true; } catch (e) { console.warn('Tangle: worklet unavailable, using ScriptProcessor', e); return false; }
  })());
  const makeCore = new Function(CORE + '; return makeTangle;')();
  // removed Tangles stop their DSP (a removed module no longer ticks, so watch the rack instead)
  const live = new Set();
  E.on('modules', d => { if (d?.type === 'remove') for (const m of [...live]) if (m.disposed) { m.kill(); live.delete(m); } });

  function TangleMod(id) {
    const m = new M(id, { name: 'Tangle', sub: 'chaotic oscillators · rungler · filter', width: 400, stripe: '#d0a07a', family: 'voice' });
    const out = ctx.createGain(), rungG = ctx.createGain(), tap = ctx.createAnalyser(), split = ctx.createChannelSplitter(2);
    out.gain.value = 0; tap.fftSize = 512; out.connect(tap); split.connect(out, 0); split.connect(rungG, 1); rungG.gain.value = 1;
    m.tap = tap; m.reg = 0b10110010; m.history = [];
    const S = {}; let node = null, fall = null;
    const send = o => { Object.assign(S, o); if (node) node.port.postMessage(o); if (fall) Object.assign(fall.S, o); };
    loadWorklet().then(ok => {
      if (m.dead || m.disposed) return;
      if (ok) { node = new AudioWorkletNode(ctx, 'tangle-proc', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }); node.port.onmessage = e => { m.reg = e.data; }; node.port.postMessage(S); node.connect(split); }
      else { fall = makeCore(ctx.sampleRate); Object.assign(fall.S, S); const sp = ctx.createScriptProcessor(1024, 0, 2); sp.onaudioprocess = ev => { fall.process(ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), 1024); m.reg = fall.reg(); }; sp.connect(split); node = null; m.sp = sp; }
    });
    m.p('f1', { label: 'Osc 1', min: 0.5, max: 2000, curve: 'exp', def: 0.62, fmt: hz, apply: v => send({ f1: v }) });
    m.p('f2', { label: 'Osc 2', min: 0.1, max: 400, curve: 'exp', def: 0.32, fmt: hz, apply: v => send({ f2: v }) });
    m.p('r1', { label: 'Rungle 1', def: 0.3, fmt: pct, apply: v => send({ r1: v }) });
    m.p('r2', { label: 'Rungle 2', def: 0.15, fmt: pct, apply: v => send({ r2: v }) });
    m.p('x1', { label: 'Cross 1', def: 0.1, fmt: pct, apply: v => send({ x1: v }) });
    m.p('x2', { label: 'Cross 2', def: 0.1, fmt: pct, apply: v => send({ x2: v }) });
    m.p('loop', { label: 'Loop', def: 0.5, fmt: v => v > 0.97 ? 'LOCKED' : v < 0.03 ? 'CHAOS' : pct(v), apply: v => send({ loop: v }) });
    m.p('src', { label: 'Source', steps: ['COMP', 'TRI', 'MIX'], def: 0, apply: v => send({ src: v }) });
    m.p('mode', { label: 'Filter', steps: ['LP', 'BP', 'HP'], def: 0, apply: v => send({ mode: v }) });
    m.p('cut', { label: 'Cutoff', min: 40, max: 4500, curve: 'exp', def: 0.45, fmt: hz, apply: v => send({ cut: v }) });
    m.p('res', { label: 'Resonance', min: 0.6, max: 6, def: 0.2, fmt: v => 'Q ' + v.toFixed(1), apply: v => send({ res: v }) });
    m.p('rf', { label: 'Rungle→filter', def: 0.35, fmt: pct, apply: v => send({ rf: v }) });
    m.p('level', { label: 'Level', def: 0.45, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 0.9, now(), 0.05) });
    m.outAudio('OUT', out, 'the filtered sound');
    m.outAudio('RUNG', rungG, 'the rungler as stepped CV (0..1)', true);
    // the DSP only runs while something is patched from Tangle and Level is up (Rae finds the app CPU-heavy); removed → stop
    let running = -1;
    m.kill = () => { if (m.dead) return; m.dead = true; try { node?.port.postMessage({ run: 0 }); node?.disconnect(); m.sp?.disconnect(); if (m.sp) m.sp.onaudioprocess = null; } catch (e) { /* gone */ } };
    live.add(m);
    m.tick = function () {
      const live = E.cablesFrom(this.id).length > 0 && this.v('level') > 0.001 ? 1 : 0;
      if (live !== running) { running = live; send({ run: live }); }
    };
    m.layout = [{ custom: 'tangle' }, { k: ['f1', 'f2', 'r1', 'r2', 'x1', 'x2', 'loop', 'src', 'mode', 'cut', 'res', 'rf', 'level'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Tangle = { label: 'Tangle chaos synth', desc: 'two triangle/pulse oscillators (Osc 1 0.5 Hz-2 kHz, Osc 2 0.1-400 Hz) and a rungler: Osc 2 clocks an 8-bit shift register that samples Osc 1, and its last three bits make a stepped CV that bends Osc 1 (Rungle 1), Osc 2 (Rungle 2) and the filter (Rungle→filter). Cross 1/2 cross-modulate the oscillators. Loop: CHAOS takes new bits, LOCKED circulates the pattern. Source COMP (osc comparator), TRI or MIX into a resonant LP/BP/HP filter (Cutoff to 4.5 kHz, Resonance capped). Outs OUT and RUNG (stepped CV)', prefix: 'tangle', make: id => TangleMod(id) };

  // panel: the 8 bits of the register (the top three light brighter: they make the rungler) and the rungler's recent steps
  UI.customs.tangle = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, lastReg = -1; const hist = [];
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 64);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const r = m.reg; if (r !== lastReg) { hist.push((((r >> 5) & 1) * 4 + ((r >> 6) & 1) * 2 + ((r >> 7) & 1)) / 7); if (hist.length > 48) hist.shift(); lastReg = r; }
      const bw = 18;
      for (let b = 0; b < 8; b++) { const on = (r >> (7 - b)) & 1, top = b < 3; g.fillStyle = on ? (top ? '#ffd2a8' : '#d0a07aaa') : '#ffffff14'; g.fillRect(4 + b * (bw + 3), 18, bw, bw); }
      const x0 = 4 + 8 * (bw + 3) + 10, sw = (w - x0 - 4) / 48;
      g.strokeStyle = '#ffd2a8'; g.lineWidth = 1.5; g.beginPath();
      hist.forEach((v, i) => { const y = H - 6 - v * (H - 24); i ? (g.lineTo(x0 + i * sw, g._y), g.lineTo(x0 + i * sw, y)) : g.moveTo(x0, y); g._y = y; });
      g.stroke();
      g.fillStyle = '#fbe9da'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`rungler · loop ${m.params.loop.value > 0.97 ? 'LOCKED' : m.params.loop.value < 0.03 ? 'CHAOS' : Math.round(m.params.loop.value * 100) + '%'} · ${m.params.mode.choice} ${hz(m.v('cut'))}`, 4, 11);
    });
  };
  return { TangleMod, makeCore };
})();
