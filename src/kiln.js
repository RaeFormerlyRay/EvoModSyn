// kiln.js — daily-run module (2026-12-17): Kiln, a warm cascade filter with a Heat control,
// inspired by u-he's MELT (Eurorack, Aug 2026; reviewed on Sonic State Dec 2026): an analogue four-pole cascade low-pass
// with a 12/18/24 dB slope switch, a parallel band-pass, summed inputs, a "core temperature" that lowers the headroom
// so the filter turns from polite to wild, and a switch that brings back the bass that resonance eats.
// Kiln is an original design on the same idea: one-pole stages with soft saturation inside the loop, feedback always
// from the last stage, output tapped after 2, 3 or 4 stages. Heat drives the stages harder and makes up the level so the
// volume stays put. Body puts back the lows that resonance thins out. AUX skips the filter and goes straight to the
// output (for a sub or a click). Follow SONG warms the filter in the loud sections and cools it in the quiet ones.
// Rae's ears come first: Resonance stops short of whistling, Heat makes up its own level, a DC/sub guard sits at the end,
// and the DSP runs in an AudioWorklet (from a Blob URL, ScriptProcessor fallback) only while Kiln is patched in.
'use strict';
const Kiln = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const CORE = `
  function makeKiln(sr) {
    const S = { cut: 1200, res: 0.2, heat: 0.2, poles: 4, body: 1, run: 1 };
    let y1 = 0, y2 = 0, y3 = 0, y4 = 0, sc = S.cut, sh = S.heat, dc = 0, dco = 0, peak = 0;
    const th = x => x < -3 ? -1 : x > 3 ? 1 : x * (27 + x * x) / (27 + 9 * x * x);
    function process(inp, lpOut, bpOut, n) {
      if (!S.run) { lpOut.fill(0); bpOut.fill(0); return; }
      for (let i = 0; i < n; i++) {
        sc += (S.cut - sc) * 0.003; sh += (S.heat - sh) * 0.002;
        const fc = Math.min(sr * 0.22, Math.max(20, sc)), g = 1 - Math.exp(-2 * Math.PI * fc / sr);
        const k = S.res * 3.7, drive = 1 + sh * 5, x = (inp ? inp[i] : 0) * drive;
        if (Math.abs(x) > peak) peak = Math.abs(x); else peak *= 0.9999;
        const u = th(x * (1 + S.body * k * 0.5) - k * y4);
        y1 += g * (u - th(y1)); y2 += g * (th(y1) - th(y2)); y3 += g * (th(y2) - th(y3)); y4 += g * (th(y3) - y4);
        if (!isFinite(y4)) { y1 = y2 = y3 = y4 = 0; }
        const tap = S.poles === 2 ? y2 : S.poles === 3 ? y3 : y4, mk = 1 / (1 + sh * 4.2);
        let lp = tap * mk, bp = (y1 - y2) * 1.8 * mk;
        // a gentle 20 Hz guard: no DC, no subsonic rumble from the saturation
        dc += (lp - dc) * 0.0026; lp -= dc; dco += (bp - dco) * 0.0026; bp -= dco;
        lpOut[i] = lp; bpOut[i] = bp;
      }
    }
    return { S, process, peak: () => peak };
  }`;
  const WORKLET = CORE + `
  class KilnProc extends AudioWorkletProcessor {
    constructor() { super(); this.k = makeKiln(sampleRate); this.n = 0; this.port.onmessage = e => Object.assign(this.k.S, e.data); }
    process(ins, outs) { const i = ins[0] && ins[0][0], o = outs[0]; this.k.process(i, o[0], o[1] || o[0], o[0].length); if (++this.n % 32 === 0) this.port.postMessage(this.k.peak()); return true; }
  }
  registerProcessor('kiln-proc', KilnProc);`;
  let ready = null;
  const loadWorklet = () => ready || (ready = (async () => {
    if (!ctx.audioWorklet) return false;
    try { const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(url); return true; } catch (e) { console.warn('Kiln: worklet unavailable, using ScriptProcessor', e); return false; }
  })());
  const makeCore = new Function(CORE + '; return makeKiln;')();
  const live = new Set();
  E.on('modules', d => { if (d?.type === 'remove') for (const m of [...live]) if (m.disposed) { m.kill(); live.delete(m); } });

  // the curve on the panel: an ideal cascade, |G^n / (1 + k G^4)|, with G a one-pole low-pass
  function response(fc, res, poles, body, f) {
    const w = f / fc, k = res * 3.7; let re = 1, im = 0;
    const gr = 1 / (1 + w * w), gi = -w / (1 + w * w); // G = 1/(1 + jw)
    const pw = n => { let a = 1, b = 0; for (let i = 0; i < n; i++) { const t = a * gr - b * gi; b = a * gi + b * gr; a = t; } return [a, b]; };
    const [na, nb] = pw(poles), [da, db] = pw(4); re = 1 + k * da; im = k * db;
    const mag = Math.hypot(na, nb) / Math.hypot(re, im);
    return mag * (1 + body * k * 0.5);
  }

  function KilnMod(id) {
    const m = new M(id, { name: 'Kiln', sub: 'warm cascade filter · heat', width: 360, stripe: '#e0844a', family: 'fx' });
    const inp = ctx.createGain(), in2 = ctx.createGain(), aux = ctx.createGain(), split = ctx.createChannelSplitter(2);
    const lpG = ctx.createGain(), bpG = ctx.createGain(), wet = ctx.createGain(), dry = ctx.createGain(), out = ctx.createGain(), bpOut = ctx.createGain(), tap = ctx.createAnalyser();
    const sum = ctx.createGain(); sum.channelCount = 1; sum.channelCountMode = 'explicit';
    inp.connect(sum); in2.connect(sum); inp.connect(dry);
    split.connect(lpG, 0); split.connect(bpG, 1); split.connect(bpOut, 1);
    lpG.connect(wet); bpG.connect(wet); wet.connect(out); dry.connect(out); aux.connect(out);
    tap.fftSize = 512; out.connect(tap); m.tap = tap; m.peak = 0;
    const S = {}; let node = null, fall = null;
    const send = o => { Object.assign(S, o); if (node) node.port.postMessage(o); if (fall) Object.assign(fall.S, o); };
    loadWorklet().then(ok => {
      if (m.dead || m.disposed) return;
      if (ok) { node = new AudioWorkletNode(ctx, 'kiln-proc', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: 'explicit' }); node.port.onmessage = e => { m.peak = e.data; }; node.port.postMessage(S); sum.connect(node); node.connect(split); }
      else { fall = makeCore(ctx.sampleRate); Object.assign(fall.S, S); const sp = ctx.createScriptProcessor(1024, 1, 2); sp.onaudioprocess = ev => { fall.process(ev.inputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(0), ev.outputBuffer.getChannelData(1), 1024); m.peak = fall.peak(); }; sum.connect(sp); sp.connect(split); m.sp = sp; }
    });
    const outMode = v => { const lp = v === 0 || v === 2, bp = v === 1 || v === 2; lpG.gain.setTargetAtTime(lp ? (v === 2 ? 0.75 : 1) : 0, now(), 0.03); bpG.gain.setTargetAtTime(bp ? (v === 2 ? 0.6 : 1) : 0, now(), 0.03); };
    const heatNow = () => clamp(m.v('heat') + (m.warm || 0), 0, 1);
    m.p('slope', { label: 'Slope', steps: ['12dB', '18dB', '24dB'], def: 1, apply: v => send({ poles: v + 2 }) });
    m.p('cut', { label: 'Cutoff', min: 40, max: 12000, curve: 'exp', def: 0.5, fmt: hz, apply: v => send({ cut: v }) });
    m.p('res', { label: 'Resonance', min: 0, max: 0.93, def: 0.2, fmt: pct, apply: v => send({ res: v }) });
    m.p('heat', { label: 'Heat', def: 0.2, fmt: v => v < 0.05 ? 'COOL' : v > 0.85 ? 'MOLTEN' : pct(v), apply: () => send({ heat: heatNow() }) });
    m.p('body', { label: 'Body', steps: ['OFF', 'ON'], def: 1, small: true, apply: v => send({ body: v }) });
    m.p('mode', { label: 'Out', steps: ['LP', 'BP', 'LP+BP'], def: 0, apply: outMode });
    m.p('in2', { label: 'In 2', def: 0.7, fmt: pct, apply: v => in2.gain.setTargetAtTime(v, now(), 0.03) });
    m.p('aux', { label: 'Aux', def: 0.5, fmt: pct, apply: v => aux.gain.setTargetAtTime(v, now(), 0.03) });
    m.p('follow', { label: 'Follow', steps: ['OFF', 'SONG'], def: 0, small: true, apply: v => { if (!v) { m.warm = 0; send({ heat: heatNow() }); } } });
    m.p('mix', { label: 'Mix', def: 1, fmt: pct, apply: v => { dry.gain.setTargetAtTime(Math.cos(v * Math.PI / 2), now(), 0.03); wet.gain.setTargetAtTime(Math.sin(v * Math.PI / 2), now(), 0.03); } });
    m.p('level', { label: 'Level', def: 0.75, fmt: pct, apply: v => { out.gain.setTargetAtTime(v * 1.2, now(), 0.03); bpOut.gain.setTargetAtTime(v * 1.2, now(), 0.03); } });
    m.inAudio('IN', inp, 'audio in (filtered)');
    m.inAudio('IN2', in2, 'second audio in, summed before the filter (In 2 sets its level)');
    m.inAudio('AUX', aux, 'skips the filter and goes straight to OUT (for a sub or a click)');
    m.outAudio('OUT', out, 'the filtered sound (Out picks LP, BP or both)');
    m.outAudio('BP', bpOut, 'the band-pass on its own');
    let running = -1;
    m.kill = () => { if (m.dead) return; m.dead = true; try { node?.port.postMessage({ run: 0 }); node?.disconnect(); m.sp?.disconnect(); if (m.sp) m.sp.onaudioprocess = null; } catch (e) { /* gone */ } };
    live.add(m);
    m.tick = function () {
      const on = E.cablesFrom(this.id).length > 0 && E.cables.some(c => c.to.mod === this.id && (c.to.port === 'IN' || c.to.port === 'IN2')) ? 1 : 0;
      if (on !== running) { running = on; send({ run: on }); }
      // Follow SONG: hotter in the loud sections (chorus, drop), cooler in breaks and intros, gliding over a bar or two
      if (this.params.follow.choice === 'SONG' && typeof Song !== 'undefined' && Song.on) {
        const en = Song.sections?.[Song.cur]?.energy ?? 0.5, target = clamp((en - 0.5) * 0.5, -0.2, 0.25);
        const w = (this.warm || 0) + (target - (this.warm || 0)) * 0.01;
        if (Math.abs(w - (this.warm || 0)) > 0.0005) { this.warm = w; send({ heat: heatNow() }); }
      }
    };
    m.response = f => response(m.v('cut'), m.v('res'), m.params.slope.choice === '12dB' ? 2 : m.params.slope.choice === '18dB' ? 3 : 4, m.params.body.choice === 'ON' ? 1 : 0, f);
    m.heatNow = heatNow;
    m.layout = [{ custom: 'kiln' }, { k: ['slope', 'cut', 'res', 'heat', 'body', 'mode', 'in2', 'aux', 'follow', 'mix', 'level'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Kiln = { label: 'Kiln warm filter', desc: 'a warm cascade low-pass with soft saturation inside every stage. Slope 12/18/24dB taps the cascade after 2, 3 or 4 stages; Cutoff 40 Hz-12 kHz; Resonance stops short of whistling; Heat drives the stages from COOL (clean) to MOLTEN (thick and growly) and makes up its own level; Body brings back the lows resonance eats. Out: LP, BP or LP+BP, plus a separate BP output. Ins: IN, IN2 (summed, In 2 level) and AUX (skips the filter, for a sub or a click). Follow SONG warms it in the loud sections and cools it in breaks', prefix: 'kiln', make: id => KilnMod(id) };

  // panel: the filter's response curve, glowing from ember red to orange with the heat, and the input level
  UI.customs.kiln = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, key = '', pts = [];
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 66);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const ht = m.heatNow(), k = [m.v('cut'), m.v('res'), m.params.slope.n, m.params.body.n].map(v => v.toFixed(3)).join();
      if (k !== key) { key = k; pts = []; for (let i = 0; i <= 64; i++) { const f = 20 * Math.pow(1000, i / 64); pts.push(20 * Math.log10(Math.max(1e-4, m.response(f)))); } }
      const Y = db => clamp(36 - db * 1.1, 14, H - 4), X = i => 4 + i / 64 * (w - 40);
      const r = Math.round(150 + ht * 105), gg = Math.round(60 + ht * 110);
      g.fillStyle = `rgba(${r},${gg},40,${0.12 + ht * 0.25})`; g.beginPath(); g.moveTo(X(0), H - 4); pts.forEach((d, i) => g.lineTo(X(i), Y(d))); g.lineTo(X(64), H - 4); g.fill();
      g.strokeStyle = `rgb(${r},${gg},70)`; g.lineWidth = 1.6; g.beginPath(); pts.forEach((d, i) => i ? g.lineTo(X(i), Y(d)) : g.moveTo(X(i), Y(d))); g.stroke();
      const lv = clamp(m.peak / 1.5, 0, 1); g.fillStyle = '#ffffff14'; g.fillRect(w - 28, 14, 10, H - 18); g.fillStyle = lv > 0.8 ? '#ffb070' : '#e0844a'; g.fillRect(w - 28, H - 4 - lv * (H - 18), 10, lv * (H - 18));
      g.fillStyle = '#fde6d6'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.slope.choice} · ${hz(m.v('cut'))} · heat ${ht < 0.05 ? 'cool' : Math.round(ht * 100) + '%'}${m.params.follow.choice === 'SONG' ? ' · follows song' : ''}`, 4, 11);
    });
  };
  return { KilnMod, makeCore, response };
})();
