// bounce.js — daily-run module (2026-12-21): Bounce, a four-track loop recorder.
// Inspired by Templo Devices' 4 Track (a modern take on the cassette Portastudio; Synth Anatomy, Dec 2026). Each track
// records 1, 2, 4 or 8 bars of its input, starting on the next bar, and then loops it in time with the transport,
// forwards or backwards, through a little tape colour. The reason it is here: "bouncing" a busy part to tape and
// switching the original off is how studios freed up machines, and PatchMind is heavy on CPU. The AI uses Bounce when
// the load meter says the rack is struggling: it records a looping part, then removes the voice and its effects, and
// the loop plays on for a fraction of the CPU. You can also arm tracks by hand (REC) and clear them (the × button).
// The DSP runs in an AudioWorklet (from a Blob URL, ScriptProcessor fallback) and does nothing while every track is empty.
'use strict';
const Bounce = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const CORE = `
  function makeBounce(sr) {
    const T = [0, 1, 2, 3].map(() => ({ buf: null, len: 0, recAt: -1, rec: false, has: false, origin: 0, rev: false }));
    let msgs = [];
    function cmd(d) {
      const t = T[d.track]; if (!t && d.cmd !== 'run') return;
      if (d.cmd === 'arm') { t.buf = new Float32Array(d.len); t.len = d.len; t.recAt = d.at; t.rec = true; t.has = false; }
      else if (d.cmd === 'clear') { t.buf = null; t.len = 0; t.rec = false; t.has = false; }
      else if (d.cmd === 'rev') t.rev = !!d.on;
    }
    function peaks(t) { const n = 160, out = new Array(n).fill(0), step = Math.max(1, Math.floor(t.len / n)); for (let k = 0; k < n; k++) { let m = 0; for (let j = k * step, e = Math.min(t.len, j + step); j < e; j += 8) m = Math.max(m, Math.abs(t.buf[j])); out[k] = m; } return out; }
    function process(ins, outs, n, frame) {
      let busy = false;
      for (let k = 0; k < 4; k++) {
        const t = T[k], inp = ins[k], out = outs[k];
        if (!t.rec && !t.has) { out.fill(0); continue; }
        busy = true;
        for (let i = 0; i < n; i++) {
          const f = frame + i;
          if (t.rec && f >= t.recAt) {
            const p = f - t.recAt;
            if (p < t.len) t.buf[p] = inp ? inp[i] : 0;
            else { t.rec = false; t.has = true; t.origin = t.recAt; msgs.push({ done: k, peaks: peaks(t) }); }
          }
          if (t.has) { const p = ((f - t.origin) % t.len + t.len) % t.len; out[i] = t.buf[t.rev ? t.len - 1 - p : p]; } else out[i] = 0;
        }
      }
      return busy;
    }
    return { T, cmd, process, take: () => { const m = msgs; msgs = []; return m; }, pos: (k, frame) => { const t = T[k]; return t.has ? (((frame - t.origin) % t.len) + t.len) % t.len / t.len : t.rec && frame >= t.recAt ? (frame - t.recAt) / t.len : -1; } };
  }`;
  const WORKLET = CORE + `
  class BounceProc extends AudioWorkletProcessor {
    constructor() { super(); this.b = makeBounce(sampleRate); this.n = 0; this.port.onmessage = e => { if (e.data.end) this.end = true; else this.b.cmd(e.data); }; }
    process(ins, outs) {
      if (this.end) return false;
      const o = outs[0], n = o[0].length; this.b.process(ins[0] || [], o, n, currentFrame);
      for (const m of this.b.take()) this.port.postMessage(m);
      if (++this.n % 16 === 0) this.port.postMessage({ pos: [0, 1, 2, 3].map(k => this.b.pos(k, currentFrame)) });
      return true;
    }
  }
  registerProcessor('bounce-proc', BounceProc);`;
  let ready = null;
  const loadWorklet = () => ready || (ready = (async () => {
    if (!ctx.audioWorklet) return false;
    try { const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(url); return true; } catch (e) { console.warn('Bounce: worklet unavailable, using ScriptProcessor', e); return false; }
  })());
  const makeCore = new Function(CORE + '; return makeBounce;')();
  const live = new Set();
  E.on('modules', d => { if (d?.type === 'remove') for (const m of [...live]) if (m.disposed) { m.kill(); live.delete(m); } });

  function BounceMod(id) {
    const m = new M(id, { name: 'Bounce', sub: 'four-track loop recorder · tape', width: 400, stripe: '#c7a46a', family: 'fx' });
    const ins = [0, 1, 2, 3].map(() => ctx.createGain()), merge = ctx.createChannelMerger(4), split = ctx.createChannelSplitter(4);
    const tg = [0, 1, 2, 3].map(() => ctx.createGain()), sum = ctx.createGain(), sat = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), out = ctx.createGain(), tap = ctx.createAnalyser();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4); } sat.curve = curve;
    lp.type = 'lowpass'; lp.Q.value = 0.4; tap.fftSize = 512;
    ins.forEach((g, k) => g.connect(merge, 0, k)); tg.forEach((g, k) => { split.connect(g, k); g.connect(sum); }); sum.connect(sat); sat.connect(lp); lp.connect(out); out.connect(tap);
    m.tap = tap; m.state = ['empty', 'empty', 'empty', 'empty']; m.pos = [-1, -1, -1, -1]; m.peaks = [null, null, null, null]; m.after = {}; m.bars = [0, 0, 0, 0];
    let node = null, fall = null, sp = null;
    const post = d => { if (node) node.port.postMessage(d); else if (fall) fall.cmd(d); else pend.push(d); };
    const pend = [];
    const onMsg = d => {
      if (d.pos) { m.pos = d.pos; return; }
      if (d.done != null) { m.state[d.done] = 'loop'; m.peaks[d.done] = d.peaks; m.ui?.upd?.(); const f = m.after[d.done]; delete m.after[d.done]; if (f) try { f(); } catch (e) { console.error(e); } }
    };
    loadWorklet().then(ok => {
      if (m.dead || m.disposed) return;
      if (ok) { node = new AudioWorkletNode(ctx, 'bounce-proc', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [4], channelCount: 4, channelCountMode: 'explicit', channelInterpretation: 'discrete' }); node.port.onmessage = e => onMsg(e.data); merge.connect(node); node.connect(split); }
      else {
        fall = makeCore(ctx.sampleRate); sp = ctx.createScriptProcessor(1024, 4, 4); sp.channelCountMode = 'explicit'; sp.channelInterpretation = 'discrete';
        sp.onaudioprocess = ev => { const I = [0, 1, 2, 3].map(k => ev.inputBuffer.getChannelData(k)), O = [0, 1, 2, 3].map(k => ev.outputBuffer.getChannelData(k)), fr = Math.round(ev.playbackTime * ctx.sampleRate); fall.process(I, O, 1024, fr); fall.take().forEach(onMsg); m.pos = [0, 1, 2, 3].map(k => fall.pos(k, fr)); };
        merge.connect(sp); sp.connect(split); m.sp = sp;
      }
      pend.splice(0).forEach(post);
    });
    // the next bar line on the audio clock (or now, if the transport is stopped)
    const nextBar = () => { const sd = E.sixteenth(); if (!E.running) return now() + 0.05; const k = (16 - (E.step % 16)) % 16; let t = E.nextTime + k * sd; while (t < now() + 0.05) t += sd * 16; return t; };
    m.record = function (k, bars) {
      k = clamp(k | 0, 0, 3); bars = bars || Number(this.params.bars.choice); const at = nextBar(), len = Math.round(bars * 16 * E.sixteenth() * ctx.sampleRate);
      post({ cmd: 'arm', track: k, at: Math.round(at * ctx.sampleRate), len }); this.state[k] = 'armed'; this.bars[k] = bars; this.peaks[k] = null;
      E.at(at, () => { if (this.state[k] === 'armed') { this.state[k] = 'rec'; this.ui?.upd?.(); } }); this.ui?.upd?.();
      return at + bars * 16 * E.sixteenth();
    };
    m.clear = function (k) { post({ cmd: 'clear', track: k }); this.state[k] = 'empty'; this.peaks[k] = null; delete this.after[k]; this.ui?.upd?.(); };
    m.freeTrack = () => m.state.findIndex(s => s === 'empty');
    m.p('bars', { label: 'Bars', steps: ['1', '2', '4', '8'], def: 2 / 3 });
    for (let k = 1; k <= 4; k++) m.p('t' + k, { label: 'Track ' + k, def: 0.8, fmt: pct, apply: v => tg[k - 1].gain.setTargetAtTime(v, now(), 0.03) });
    for (let k = 1; k <= 4; k++) m.p('r' + k, { label: 'Dir ' + k, steps: ['FWD', 'REV'], def: 0, small: true, apply: v => post({ cmd: 'rev', track: k - 1, on: v === 1 }) });
    m.p('tape', { label: 'Tape', def: 0.35, fmt: pct, apply: v => { lp.frequency.setTargetAtTime(16000 - v * 11000, now(), 0.05); sat.oversample = v > 0.5 ? '2x' : 'none'; } });
    m.p('level', { label: 'Level', def: 0.8, fmt: pct, apply: v => out.gain.setTargetAtTime(v, now(), 0.03) });
    for (let k = 1; k <= 4; k++) m.inAudio('IN' + k, ins[k - 1], 'track ' + k + ' input');
    m.outAudio('OUT', out, 'the four tracks, mixed, with tape colour');
    m.kill = () => { if (m.dead) return; m.dead = true; try { [0, 1, 2, 3].forEach(k => post({ cmd: 'clear', track: k })); E.endNode(node); if (sp) { sp.onaudioprocess = null; sp.disconnect(); } } catch (e) { /* gone */ } };
    live.add(m);
    m.layout = [{ custom: 'bounce' }, { k: ['bars', 't1', 't2', 't3', 't4', 'tape', 'r1', 'r2', 'r3', 'r4', 'level'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Bounce = { label: 'Bounce four-track recorder', desc: 'a four-track loop recorder: REC arms a track, which records Bars (1, 2, 4 or 8) of its input from the next bar line and then loops it in time, FWD or REV (Dir), at its Track level, through Tape colour (soft saturation and a gentle top cut). × clears a track. Use it to bounce a busy part to tape and remove the original, which frees CPU. Ins IN1-IN4, out OUT', prefix: 'bounce', make: id => BounceMod(id) };

  // panel: four tape lanes with REC and clear buttons, the recorded waveform and the playhead
  UI.customs.bounce = (m, el) => {
    const wrap = UI.h('div', 'bounce'); el.append(wrap);
    const rows = [0, 1, 2, 3].map(k => {
      const row = UI.h('div', 'bounce-row'), rec = UI.h('button', 'bounce-rec', 'REC'), clr = UI.h('button', 'bounce-clr', '×'), c = UI.h('canvas', 'bounce-c');
      ['pointerdown', 'mousedown'].forEach(ev => [rec, clr].forEach(b => b.addEventListener(ev, e => e.stopPropagation())));
      rec.onclick = () => m.record(k); clr.onclick = () => m.clear(k);
      row.append(UI.h('span', 'bounce-n', String(k + 1)), rec, c, clr); wrap.append(row); return { rec, c, cx: null };
    });
    m.ui = Object.assign(m.ui || {}, { upd: () => rows.forEach((r, k) => { r.rec.className = 'bounce-rec ' + m.state[k]; r.rec.textContent = { empty: 'REC', armed: 'ARM', rec: '● REC', loop: m.bars[k] + ' BAR' + (m.bars[k] > 1 ? 'S' : '') }[m.state[k]]; }) });
    m.ui.upd();
    UI.anim(() => rows.forEach((r, k) => {
      if (!r.cx) r.cx = UI.fitCanvas(r.c, 16);
      const { g, w, h } = r.cx, pk = m.peaks[k], st = m.state[k], p = m.pos[k]; g.clearRect(0, 0, w, h);
      g.fillStyle = '#ffffff0c'; g.fillRect(0, 0, w, h);
      if (pk) { g.fillStyle = '#c7a46aaa'; const bw = w / pk.length, rev = m.params['r' + (k + 1)].choice === 'REV'; pk.forEach((v, i) => { const a = Math.min(1, v * 1.6) * (h / 2 - 1), x = (rev ? pk.length - 1 - i : i) * bw; g.fillRect(x, h / 2 - a, Math.max(1, bw - 0.5), a * 2); }); }
      if (st === 'rec' && p >= 0) { g.fillStyle = '#ff6b5a55'; g.fillRect(0, 0, w * Math.min(1, p), h); }
      if (p >= 0 && st !== 'empty') { g.fillStyle = st === 'rec' ? '#ff8a7a' : '#fff3d6'; g.fillRect(w * Math.min(1, p) - 1, 0, 2, h); }
    }));
  };
  return { BounceMod, makeCore };
})();
