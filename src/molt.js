// molt.js — daily-run module (2026-12-23): Molt, a stereo animated filter, inspired by the Mutronics Mutator
// (Behringer announced its own version on 22 December 2026): two four-pole low-pass channels, each swept by an envelope
// follower and an LFO, with an amplifier after each filter.
// Molt is an original design on the same idea:
//   - The follower listens to the sound itself, or to whatever is patched into EXT (a kick that makes a pad breathe).
//     Attack and Release are its only controls, as on the original. Sweep sends it to the cutoff, up or down (a negative
//     sweep ducks the top end on every hit).
//   - Mode ENV follows the level smoothly; GATE opens fully above the Sensitivity line and closes below it, and in GATE the
//     follower also opens and closes the amplifier, so one sound can chop another.
//   - The LFO (triangle, square, ramp up, ramp down; Sync locks its rate to the tempo) moves the filter, the amplifier or
//     both. Stereo INVERT turns the right channel's LFO upside down, so a mono sound sweeps and pans across the speakers.
// Rae's ears come first: Resonance stops short of self-oscillation (no whistle), the cutoff tops out at 8 kHz, the level
// is made up after the resonance, and the DSP runs in an AudioWorklet (from a Blob URL, ScriptProcessor fallback) only
// while Molt is patched in and out.
'use strict';
const Molt = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const SHAPES = ['TRI', 'SQR', 'RAMP', 'SAW'], DESTS = ['VCF', 'VCA', 'BOTH'];
  const CORE = `
  function makeMolt(sr) {
    const S = { cut: 800, res: 0.3, sweep: 0.5, sens: 0.5, att: 0.01, rel: 0.2, gate: 0, lrate: 1, lshape: 0, ldepth: 0, ldest: 0, inv: 0, ext: 0, run: 1 };
    const y = [[0, 0, 0, 0], [0, 0, 0, 0]], dc = [0, 0], gg = [0.1, 0.1], fcs = [800, 800];
    let env = 0, ph = 0, amp = [1, 1], sres = S.res;
    const th = x => x < -3 ? -1 : x > 3 ? 1 : x * (27 + x * x) / (27 + 9 * x * x);
    const wave = (p, s) => s === 1 ? (p < 0.5 ? 1 : -1) : s === 2 ? 2 * p - 1 : s === 3 ? 1 - 2 * p : 1 - 4 * Math.abs(p - 0.5);
    function process(L, R, X, oL, oR, oE, n) {
      if (!S.run) { oL.fill(0); oR.fill(0); oE.fill(0); env = 0; return; }
      const aA = Math.exp(-1 / (sr * Math.max(0.001, S.att))), aR = Math.exp(-1 / (sr * Math.max(0.01, S.rel))), dph = S.lrate / sr;
      for (let i = 0; i < n; i++) {
        const l = L ? L[i] : 0, r = R ? R[i] : l;
        let lvl = (S.ext && X ? Math.abs(X[i]) : Math.max(Math.abs(l), Math.abs(r))) * S.sens * 6;
        const tgt = S.gate ? (lvl > 0.5 ? 1 : 0) : Math.min(1, lvl);
        env = tgt > env ? aA * env + (1 - aA) * tgt : aR * env + (1 - aR) * tgt;
        ph += dph; if (ph >= 1) ph -= 1;
        if ((i & 15) === 0) {
          sres += (S.res - sres) * 0.2;
          const w = wave(ph, S.lshape);
          for (let c = 0; c < 2; c++) {
            const lf = c && S.inv ? -w : w;
            const oct = S.sweep * env * 5 + (S.ldest !== 1 ? lf * S.ldepth * 2.5 : 0);
            const fc = Math.min(8000, sr * 0.2, Math.max(30, S.cut * Math.pow(2, oct)));
            fcs[c] = fc; gg[c] = 1 - Math.exp(-2 * Math.PI * fc / sr);
            amp[c] = (S.ldest !== 0 ? 1 - S.ldepth * (0.5 - 0.5 * lf) : 1);
          }
        }
        const k = sres * 3.6, mk = 1 + k * 0.32, ga = S.gate ? env : 1;
        for (let c = 0; c < 2; c++) {
          const s = y[c], g = gg[c], x = c ? r : l;
          const u = th(x - k * s[3]);
          s[0] += g * (u - th(s[0])); s[1] += g * (th(s[0]) - th(s[1])); s[2] += g * (th(s[1]) - th(s[2])); s[3] += g * (th(s[2]) - s[3]);
          if (!isFinite(s[3])) { s[0] = s[1] = s[2] = s[3] = 0; }
          let o = s[3] * mk * amp[c] * ga;
          dc[c] += (o - dc[c]) * 0.0026; o -= dc[c];
          if (c) oR[i] = o; else oL[i] = o;
        }
        oE[i] = env;
      }
    }
    return { S, process, info: () => ({ f1: fcs[0], f2: fcs[1], env }) };
  }`;
  const WORKLET = CORE + `
  class MoltProc extends AudioWorkletProcessor {
    constructor() { super(); this.k = makeMolt(sampleRate); this.n = 0; this.port.onmessage = e => Object.assign(this.k.S, e.data); }
    process(ins, outs) {
      const a = ins[0] || [], x = ins[1] && ins[1][0], o = outs[0];
      this.k.process(a[0], a[1] || a[0], x, o[0], o[1], o[2], o[0].length);
      if (++this.n % 16 === 0) this.port.postMessage(this.k.info());
      return true;
    }
  }
  registerProcessor('molt-proc', MoltProc);`;
  let ready = null;
  const loadWorklet = () => ready || (ready = (async () => {
    if (!ctx.audioWorklet) return false;
    try { const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })); await ctx.audioWorklet.addModule(url); return true; } catch (e) { console.warn('Molt: worklet unavailable, using ScriptProcessor', e); return false; }
  })());
  const makeCore = new Function(CORE + '; return makeMolt;')();
  const live = new Set();
  E.on('modules', d => { if (d?.type === 'remove') for (const m of [...live]) if (m.disposed) { m.kill(); live.delete(m); } });
  // Sync: the free rate snapped to the nearest musical length (4 bars down to a sixteenth)
  const DIVS = [[16, '4 BARS'], [8, '2 BARS'], [4, '1 BAR'], [2, '1/2'], [1, '1/4'], [0.5, '1/8'], [0.25, '1/16']];
  const synced = hzv => { const beat = 60 / E.bpm; let best = DIVS[0]; for (const d of DIVS) if (Math.abs(Math.log(1 / (d[0] * beat) / hzv)) < Math.abs(Math.log(1 / (best[0] * beat) / hzv))) best = d; return { hz: 1 / (best[0] * beat), name: best[1] }; };

  function MoltMod(id) {
    const m = new M(id, { name: 'Molt', sub: 'stereo animated filter', width: 380, stripe: '#9fd36a', family: 'fx' });
    const inp = ctx.createGain(), ext = ctx.createGain(), split = ctx.createChannelSplitter(3), merge = ctx.createChannelMerger(2);
    inp.channelCount = 2; inp.channelCountMode = 'explicit'; ext.channelCount = 1; ext.channelCountMode = 'explicit';
    const wet = ctx.createGain(), dry = ctx.createGain(), out = ctx.createGain(), envOut = ctx.createGain(), tap = ctx.createAnalyser();
    split.connect(merge, 0, 0); split.connect(merge, 1, 1); merge.connect(wet); split.connect(envOut, 2);
    inp.connect(dry); wet.connect(out); dry.connect(out); tap.fftSize = 512; out.connect(tap); m.tap = tap;
    m.info = { f1: 800, f2: 800, env: 0 };
    const S = {}; let node = null, fall = null;
    const send = o => { Object.assign(S, o); if (node) node.port.postMessage(o); if (fall) Object.assign(fall.S, o); };
    loadWorklet().then(ok => {
      if (m.dead || m.disposed) return;
      if (ok) {
        node = new AudioWorkletNode(ctx, 'molt-proc', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [3], channelCount: 2, channelCountMode: 'explicit' });
        node.port.onmessage = e => { m.info = e.data; }; node.port.postMessage(S); inp.connect(node, 0, 0); ext.connect(node, 0, 1); node.connect(split);
      } else {
        fall = makeCore(ctx.sampleRate); Object.assign(fall.S, S);
        const sm = ctx.createChannelMerger(3), sp = ctx.createScriptProcessor(1024, 3, 3), si = ctx.createChannelSplitter(2);
        inp.connect(si); si.connect(sm, 0, 0); si.connect(sm, 1, 1); ext.connect(sm, 0, 2); sm.connect(sp);
        sp.onaudioprocess = ev => { const I = ev.inputBuffer, O = ev.outputBuffer; fall.process(I.getChannelData(0), I.getChannelData(1), I.getChannelData(2), O.getChannelData(0), O.getChannelData(1), O.getChannelData(2), 1024); m.info = fall.info(); };
        sp.connect(split); m.sp = sp;
      }
    });
    const rateNow = () => m.params.sync?.choice === 'ON' ? synced(m.v('lrate')).hz : m.v('lrate');
    m.p('cut', { label: 'Cutoff', min: 40, max: 8000, curve: 'exp', def: 0.45, fmt: hz, apply: v => send({ cut: v }) });
    m.p('res', { label: 'Resonance', min: 0, max: 0.85, def: 0.3, fmt: pct, apply: v => send({ res: v }) });
    m.p('sweep', { label: 'Sweep', min: -1, max: 1, def: 0.75, fmt: v => (v > 0 ? '+' : '') + Math.round(v * 100) + '%', apply: v => send({ sweep: v }) });
    m.p('sens', { label: 'Sensitivity', def: 0.5, fmt: pct, apply: v => send({ sens: v }) });
    m.p('att', { label: 'Attack', min: 0.001, max: 0.5, curve: 'exp', def: 0.2, fmt: v => Math.round(v * 1000) + 'ms', apply: v => send({ att: v }) });
    m.p('rel', { label: 'Release', min: 0.02, max: 2, curve: 'exp', def: 0.4, fmt: v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's', apply: v => send({ rel: v }) });
    m.p('mode', { label: 'Mode', steps: ['ENV', 'GATE'], def: 0, apply: v => send({ gate: v }) });
    m.p('lrate', { label: 'LFO rate', min: 0.05, max: 12, curve: 'exp', def: 0.35, fmt: v => m.params?.sync?.choice === 'ON' ? synced(v).name : v.toFixed(2) + 'Hz', apply: () => send({ lrate: rateNow() }) });
    m.p('sync', { label: 'Sync', steps: ['OFF', 'ON'], def: 1, small: true, apply: () => send({ lrate: rateNow() }) });
    m.p('lshape', { label: 'Shape', steps: SHAPES, def: 0, apply: v => send({ lshape: v }) });
    m.p('ldepth', { label: 'LFO depth', def: 0.3, fmt: pct, apply: v => send({ ldepth: v }) });
    m.p('ldest', { label: 'LFO to', steps: DESTS, def: 0, apply: v => send({ ldest: v }) });
    m.p('stereo', { label: 'Stereo', steps: ['SAME', 'INVERT'], def: 1, small: true, apply: v => send({ inv: v }) });
    m.p('mix', { label: 'Mix', def: 1, fmt: pct, apply: v => { dry.gain.setTargetAtTime(Math.cos(v * Math.PI / 2), now(), 0.03); wet.gain.setTargetAtTime(Math.sin(v * Math.PI / 2), now(), 0.03); } });
    m.p('level', { label: 'Level', def: 0.75, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 1.25, now(), 0.03) });
    m.inAudio('IN', inp, 'audio in (stereo or mono)');
    m.inAudio('EXT', ext, 'sidechain: when patched, the follower listens to this instead (a kick that makes a pad breathe)');
    m.outAudio('OUT', out, 'the filtered sound, in stereo');
    m.outAudio('ENV', envOut, 'the follower (0..1): patch into any knob\'s modulation input', true);
    let running = -1, extOn = -1, bpm = E.bpm;
    m.kill = () => { if (m.dead) return; m.dead = true; try { node?.port.postMessage({ run: 0 }); node?.disconnect(); m.sp?.disconnect(); if (m.sp) m.sp.onaudioprocess = null; } catch (e) { /* gone */ } };
    live.add(m);
    m.tick = function () {
      const ins = E.cables.filter(c => c.to.mod === this.id), outs = E.cablesFrom(this.id).length;
      const on = outs > 0 && ins.some(c => c.to.port === 'IN' || c.to.port === 'EXT') ? 1 : 0;
      if (on !== running) { running = on; send({ run: on }); }
      const x = ins.some(c => c.to.port === 'EXT') ? 1 : 0; if (x !== extOn) { extOn = x; send({ ext: x }); }
      if (E.bpm !== bpm) { bpm = E.bpm; if (this.params.sync.choice === 'ON') send({ lrate: rateNow() }); }
    };
    m.rateName = () => m.params.sync.choice === 'ON' ? synced(m.v('lrate')).name : m.v('lrate').toFixed(2) + ' Hz';
    m.layout = [{ custom: 'molt' }, { k: ['cut', 'res', 'sweep', 'sens', 'att', 'rel', 'mode', 'lrate', 'sync', 'lshape', 'ldepth', 'ldest', 'stereo', 'mix', 'level'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Molt = { label: 'Molt animated filter', desc: 'a stereo animated filter: two warm four-pole low-pass channels swept by an envelope follower and an LFO. Cutoff 40 Hz-8 kHz, Resonance (stops short of whistling). The follower listens to IN, or to EXT when something is patched there (sidechain); Sensitivity, Attack, Release; Sweep sends it to the cutoff up (+) or down (-, ducks the top on each hit). Mode ENV follows smoothly, GATE opens fully above the line and also gates the sound, so one part chops another. LFO rate (Sync locks it to 4 bars..1/16), Shape TRI SQR RAMP SAW, LFO depth, LFO to VCF, VCA or BOTH; Stereo INVERT turns the right channel\'s LFO upside down so a mono sound sweeps and pans. Mix, Level. Ins IN, EXT; outs OUT (stereo), ENV (CV)', prefix: 'molt', make: id => MoltMod(id) };

  // panel: two glowing dots (left and right channel) riding a frequency axis, a follower meter and the LFO's shape
  UI.customs.molt = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const H = 62, trail = [[], []];
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const X = f => 6 + Math.log(f / 30) / Math.log(10000 / 30) * (w - 44), inf = m.info || {};
      g.strokeStyle = '#ffffff1c'; g.lineWidth = 1; for (const f of [100, 1000, 10000]) { g.beginPath(); g.moveTo(X(f), 16); g.lineTo(X(f), H - 4); g.stroke(); }
      [inf.f1, inf.f2].forEach((f, ch) => {
        const tr = trail[ch]; tr.push(X(f || 800)); if (tr.length > 24) tr.shift();
        const y = ch ? H - 16 : 28;
        tr.forEach((x, i) => { g.fillStyle = `rgba(${ch ? '255,190,110' : '159,211,106'},${(i / tr.length) * 0.35})`; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); });
        g.fillStyle = ch ? '#ffbe6e' : '#9fd36a'; g.beginPath(); g.arc(tr[tr.length - 1], y, 5, 0, 7); g.fill();
      });
      const ev = clamp(inf.env || 0); g.fillStyle = '#ffffff14'; g.fillRect(w - 26, 16, 10, H - 20); g.fillStyle = m.params.mode.choice === 'GATE' && ev > 0.5 ? '#e8ff9a' : '#9fd36a'; g.fillRect(w - 26, H - 4 - ev * (H - 20), 10, ev * (H - 20));
      if (m.params.mode.choice === 'GATE') { g.fillStyle = '#ffffff66'; g.fillRect(w - 30, H - 4 - 0.5 * (H - 20), 18, 1); }
      g.fillStyle = '#eef8e0'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.mode.choice} ${m.v('sweep') >= 0 ? '+' : '−'}${Math.round(Math.abs(m.v('sweep')) * 100)}% · LFO ${m.params.lshape.choice} ${m.rateName()} → ${m.params.ldest.choice}${m.params.stereo.choice === 'INVERT' ? ' · L/R' : ''}`, 4, 11);
    });
  };
  return { MoltMod, makeCore, SHAPES, DESTS };
})();
