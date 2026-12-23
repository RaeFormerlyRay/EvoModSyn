// desk.js: the Mix Desk. Eight channels, each with trim, low cut, a three-band EQ with a movable middle, a one-knob
// compressor, pan, a send to the desk's own delay and plate, a send to the AUX jack, mute, solo and two groups. After the
// channels come a bus compressor, the console's own colour, a tilt EQ and width. Type chooses the console: where its EQ sits,
// how its bands behave when pushed and how it distorts. Scenes A and B keep two whole mixes, and Scene fades between them.
// Everything is made of plain audio nodes. The compressors and the colour run on the audio thread and exist only while used.
'use strict';
const Desk = (() => {
  const S = Studio, E = Engine, ctx = E.ctx, M = E.Module, { clamp } = DSP, F = S.F, h = UI.h;
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, filt = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
  const smooth = (p, v, tc = 0.02) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(v, ctx.currentTime, tc); };
  // each console: shelf frequencies, width of the middle band (and how much it narrows when pushed), low-cut resonance, colour
  const TYPES = [
    { name: 'Clean desk', plate: 'mixer', title: 'Mix Desk', sub: '8 channels · tape delay · plate', eq: [160, 5000, 0.8, 0, 0.7], face: 'black' },
    { name: 'British 73', plate: 'desk-73', title: 'British 73', sub: 'iron at both ends of every channel', eq: [110, 12000, 0.6, 0, 0.8], face: 'cream', cap: 'saturate(.85)' },
    { name: 'American 2520', plate: 'desk-2520', title: 'American 2520', sub: 'hits back when you push it', eq: [100, 10000, 0.45, 0.16, 0.7], face: 'cream' },
    { name: 'E series 4K', plate: 'desk-4k', title: 'E Series 4K', sub: 'every record from 1981 to 1996', eq: [80, 8000, 1.1, 0, 0.9], face: 'black' },
    { name: 'Valve desk 51', plate: 'desk-51', title: 'Valve Desk 51', sub: 'grey paint, warm glass', eq: [90, 9000, 0.5, 0, 0.6], face: 'amber' },
    { name: 'Dub desk', plate: 'desk-dub', title: 'Dub Desk', sub: 'the big knob is the low cut', eq: [120, 6000, 0.9, 0, 5], face: 'green' }
  ];
  // ---------- the part that runs on the audio thread: one processor, used as a channel compressor or as the mix bus ----------
  const strip = () => {
    //          colour of each console: drive, lean to one side (even harmonics), how much of it happens in the lows
    const COLOUR = [[1, 0, 0], [1.25, 0.22, 0.6], [1.1, 0.06, 0.1], [1.05, 0.1, 0], [1.4, 0.34, 0.35], [1.6, 0.18, 0.5]];
    class Strip extends AudioWorkletProcessor {
      constructor(o) { super(); this.bus = o.processorOptions.bus; this.v = { k: 0, glue: 0, drive: 0, type: 0, keyed: 0 }; this.s = { ...this.v }; this.e = 0; this.g = 0; this.n = 0; this.x = [0, 0]; this.lo = [0, 0]; this.dc = [0, 0]; this.mk = 1; this.z = new Float32Array(128); this.port.onmessage = ({ data: d }) => { if (d.end) this.end = true; else Object.assign(this.v, d); }; }
      process(I, O) {
        if (this.end) return false; const a = I[0][0] || this.z, b = I[0][1] || a, l = O[0][0], r = O[0][1] || l, key = this.v.keyed && I[1] && I[1][0], s = this.s, v = this.v, co = t => 1 - Math.exp(-1 / (t * sampleRate)); for (const q of ['k', 'glue', 'drive']) s[q] += (v[q] - s[q]) * 0.12; s.type = v.type;
        const k = this.bus ? s.glue : s.k, thr = this.bus ? -8 - 20 * k : -10 - 28 * k, sl = this.bus ? 0.35 + 0.45 * k : 0.45 + 0.42 * k, at = co(this.bus ? 0.012 : 0.004 + 0.012 * (1 - k)), re = co(this.bus ? 0.16 : 0.11), mk = Math.pow(10, 0.7 * sl * Math.max(0, (this.bus ? -10 : -12) - thr) / 20), C = COLOUR[s.type] || COLOUR[0], on = this.bus && (s.type > 0 || s.drive > 0.01), d = C[0] * (0.55 + s.drive * s.drive * 5), lean = C[1] * (0.35 + s.drive), low = C[2] * s.drive;
        for (let i = 0; i < l.length; i++) {
          let x = a[i], y = b[i]; const p = key ? Math.abs(key[i]) : Math.max(Math.abs(x), Math.abs(y)); if (k > 0.004) { this.e += (p - this.e) * (p > this.e ? 0.02 : 0.0008); const o = 20 * Math.log10(this.e + 1e-6) - thr, w = o < -4 ? 0 : o < 4 ? sl * (o + 4) * (o + 4) / 16 : sl * o; this.g += (w - this.g) * (w > this.g ? at : re); const q = Math.exp(-this.g * 0.115129) * (1 + (mk - 1) * Math.min(1, k * 20)); x *= q; y *= q; }
          if (on) for (let c = 0; c < 2; c++) { let q = c ? y : x; this.lo[c] += (q - this.lo[c]) * 0.012; q = (q + this.lo[c] * low) * d + lean * 0.4; const u = this.x[c], D = q - u, z = D > 1e-4 || D < -1e-4 ? (Math.log(Math.cosh(q)) - Math.log(Math.cosh(u))) / D : Math.tanh((q + u) * 0.5); this.x[c] = q; let m = z / Math.pow(d, 0.82); this.dc[c] += (m - this.dc[c]) * 0.0007; m -= this.dc[c]; if (c) y = m; else x = m; } // the tanh is averaged between samples, so it does not alias
          l[i] = x; r[i] = y;
        }
        if (!(this.g < 60)) this.g = 0; if (!(this.e < 60)) this.e = 0; if (++this.n % 20 === 0 && k > 0.004) this.port.postMessage(this.g); return true;
      }
    }
    registerProcessor('pm-strip', Strip);
  };
  let ready = null; const load = () => ready || (ready = (async () => { if (!ctx.audioWorklet) return false; try { await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([`(${strip})()`], { type: 'application/javascript' }))); return true; } catch (e) { console.warn('desk: no worklet here, the channel compressors use the browser’s own', e); return false; } })());
  // a place in the signal path that is a plain wire until it is needed: want(true) puts the processor in, want(false) takes it out
  function slot(from, to, bus, key, onGr) {
    let node = null, on = false, vals = {}; from.connect(to);
    const put = ok => { if (!on || node) return; if (ok) { node = new AudioWorkletNode(ctx, 'pm-strip', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { bus } }); node.port.onmessage = e => onGr(e.data); node.port.postMessage(vals); if (key) key.connect(node, 0, 1); } else { node = ctx.createDynamicsCompressor(); node.set = v => { const k = bus ? v.glue : v.k; node.threshold.value = -8 - 24 * (k || 0); node.ratio.value = 3; }; node.set(vals); } from.connect(node, 0, 0); node.connect(to); from.disconnect(to); };
    return { set(v, need) { vals = { ...vals, ...v }; if (node) node.port ? node.port.postMessage(v) : node.set(vals); if (need && !on) { on = true; load().then(put); } else if (!need && on) { on = false; if (node) { from.connect(to); from.disconnect(node); if (key) try { key.disconnect(node); } catch (e) { /* was not connected */ } if (node.port) E.endNode(node); else node.disconnect(); node = null; onGr(0); } } }, get on() { return on; } };
  }

  const CH = ['l', 'p', 's', 'h', 'e', 'b', 'f', 'c', 'k', 't', 'x', 'm', 'g'], BUS = ['dfb', 'dly', 'verb', 'ga', 'gb', 'ret', 'glue', 'drive', 'tilt', 'wide'];
  function Mixer(id) {
    const m = new M(id, { name: 'Mix Desk', sub: '8 channels · tape delay · plate', width: 840, stripe: '#c9ccd2', family: 'mix' });
    const sum = gain(1), master = gain(0.8), fx = gain(1), dl = ctx.createDelay(2), fb = gain(0.35), dlp = filt('lowpass', 3500), dret = gain(0.4), conv = ctx.createConvolver(), vret = gain(0.3), aux = gain(1), auxR = gain(0.7), key = gain(1);
    conv.buffer = DSP.impulse(ctx); key.channelCount = 1; key.channelCountMode = 'explicit';
    fx.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(dret); dret.connect(sum);
    fx.connect(conv); conv.connect(vret); vret.connect(sum); auxR.connect(sum);
    // the mix bus: glue and colour, tilt (lows against highs), width (sides against the middle), master
    const pre = gain(1), tl = filt('lowshelf', 650), th = filt('highshelf', 650), split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2), LL = gain(1), LR = gain(0), RL = gain(0), RR = gain(1);
    pre.channelCount = 2; pre.channelCountMode = 'explicit'; m.gr = new Float32Array(9);
    const busSlot = slot(sum, pre, true, key, v => { m.gr[8] = v; }); pre.connect(tl); tl.connect(th); th.connect(split); split.connect(LL, 0); split.connect(LR, 0); split.connect(RL, 1); split.connect(RR, 1); LL.connect(join, 0, 0); RL.connect(join, 0, 0); LR.connect(join, 0, 1); RR.connect(join, 0, 1); join.connect(master);
    // two sub-groups between the channels and the bus, for turning several channels up or down together
    const group = [gain(1), gain(1)]; group.forEach(g => g.connect(sum)); m.ch = []; m.groups = group; m.types = TYPES;
    const side = v => Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100), con = () => TYPES[m.params.type ? m.v('type') : 0];
    // mute and solo: with any channel soloed, only soloed channels are heard
    const gates = () => { if (m.ch.length < 8 || !m.params.g8) return; const solo = m.ch.some((_, i) => m.v('o' + (i + 1))); m.ch.forEach((c, i) => smooth(c.post.gain, m.v('m' + (i + 1)) || (solo && !m.v('o' + (i + 1))) ? 0 : 1, 0.008)); m.ui?.paint?.(); };
    const midQ = (i, g) => { const t = con().eq; return t[2] + Math.abs(g) * t[3]; };
    for (let i = 1; i <= 8; i++) {
      const inp = gain(1), cut = filt('highpass', 10, 0.7), lo = filt('lowshelf', 160), mid = filt('peaking', 1100, 0.8), hi = filt('highshelf', 5000), a = gain(1), pan = ctx.createStereoPanner(), lv = gain(0.7), post = gain(1), sd = gain(0), ax = gain(0), an = ctx.createAnalyser();
      an.fftSize = 2048; an.smoothingTimeConstant = 0; // per-channel meter for the auto-mix
      pan.channelCount = 2; pan.channelCountMode = 'explicit'; // a mono source panned to the middle keeps its level
      const hiIn = gain(1); inp.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(hiIn); const comp = slot(hiIn, a, false, null, v => { m.gr[i - 1] = v; }); a.connect(pan); pan.connect(lv); lv.connect(post); post.connect(sum); post.connect(sd); sd.connect(fx); post.connect(ax); ax.connect(aux); post.connect(an);
      let cutIn = false; const c = { inp, lv, sd, an, post, dest: sum, cut, lo, mid, hi }; m.ch.push(c);
      // a channel with no cable is unplugged at its end, so the browser does not compute it. The three EQ bands do the same
      // while they are flat: a flat band passes the sound untouched, so it can come and go without a click
      c.on = true; c.wire = on => { if (on === c.on) return; c.on = on; const f = on ? 'connect' : 'disconnect'; for (const d of [c.dest, sd, ax, an]) post[f](d); };
      c.eq = true; c.flat = 0; c.eqIn = on => { if (on === c.eq) return; c.eq = on; const from = cutIn ? cut : inp; if (on) { from.connect(lo); hi.connect(hiIn); from.disconnect(hiIn); } else { from.connect(hiIn); from.disconnect(lo); hi.disconnect(hiIn); } };
      m.p('l' + i, { label: 'Ch' + i, def: 0.7, fmt: F.pct, small: true, ar: v => [[lv.gain, v * v * 1.4, 0.02]] });
      m.p('s' + i, { label: 'Fx' + i, def: 0.1, fmt: F.pct, small: true, ar: v => [[sd.gain, v * 0.9, 0.02]] });
      m.p('p' + i, { label: 'Pan' + i, min: -1, max: 1, def: 0.5, fmt: side, small: true, ar: v => [[pan.pan, v, 0.02]] });
      m.p('h' + i, { label: 'Hi' + i, min: -18, max: 12, def: 0.6, fmt: F.db, small: true, ar: v => [[hi.gain, v, 0.02]] });
      m.p('e' + i, { label: 'Mid' + i, min: -18, max: 12, def: 0.6, fmt: F.db, small: true, ar: v => [[mid.gain, v, 0.02], [mid.Q, midQ(i, v), 0.02]] });
      m.p('b' + i, { label: 'Lo' + i, min: -18, max: 12, def: 0.6, fmt: F.db, small: true, ar: v => [[lo.gain, v, 0.02]] });
      m.p('f' + i, { label: 'Mid Hz' + i, min: 150, max: 8000, curve: 'exp', def: Math.log(1100 / 150) / Math.log(8000 / 150), fmt: F.hz, small: true, ar: v => [[mid.frequency, v, 0.02]] });
      m.p('c' + i, { label: 'Low cut' + i, min: 15, max: 1500, curve: 'exp', def: 0, fmt: v => v < 17 ? 'OFF' : F.hz(v), small: true, apply: v => { const on = v >= 17; if (on !== cutIn) { cutIn = on; const to = c.eq ? lo : hiIn; if (on) { inp.connect(cut); cut.connect(to); inp.disconnect(to); } else { inp.connect(to); inp.disconnect(cut); cut.disconnect(to); } } smooth(cut.frequency, v); } });
      m.p('k' + i, { label: 'Squeeze' + i, def: 0, fmt: v => v < 0.01 ? 'OFF' : F.pct(v), small: true, apply: v => comp.set({ k: v }, v >= 0.01) });
      m.p('t' + i, { label: 'Trim' + i, min: -24, max: 24, def: 0.5, fmt: F.db, small: true, ar: v => [[inp.gain, Math.pow(10, v / 20), 0.02]] });
      m.p('x' + i, { label: 'Aux' + i, def: 0, fmt: F.pct, small: true, ar: v => [[ax.gain, v, 0.02]] });
      m.p('m' + i, { label: 'Mute' + i, steps: ['OFF', 'ON'], def: 0, apply: gates });
      m.p('o' + i, { label: 'Solo' + i, steps: ['OFF', 'ON'], def: 0, apply: gates });
      m.p('g' + i, { label: 'Group' + i, steps: ['MAIN', 'A', 'B'], def: 0, apply: v => { const d = v ? group[v - 1] : sum; if (d !== c.dest) { if (c.on) { post.connect(d); post.disconnect(c.dest); } c.dest = d; } m.ui?.paint?.(); } });
      for (const k of ['h', 'e', 'b']) m.params[k + i].listeners.push(p => { if (Math.abs(p.value) > 0.001) { c.flat = 0; c.eqIn(true); } });
      m.inAudio('IN' + i, inp, 'channel ' + i);
    }
    const glued = () => { if (!m.params.drive) return; const t = m.v('type'), g = m.v('glue'), d = m.v('drive'); busSlot.set({ glue: g, drive: d, type: t }, g >= 0.01 || d >= 0.01 || t > 0); };
    m.p('type', { label: 'Console', steps: TYPES.map(t => t.name), def: 0, apply: v => { const q = TYPES[v].eq; m.ch.forEach((c, i) => { smooth(c.lo.frequency, q[0]); smooth(c.hi.frequency, q[1]); smooth(c.mid.Q, midQ(i + 1, m.v('e' + (i + 1)))); smooth(c.cut.Q, q[4]); }); glued(); } });
    m.p('ga', { label: 'Group A', def: 0.7, fmt: F.pct, small: true, ar: v => [[group[0].gain, v * v / 0.49, 0.02]] });
    m.p('gb', { label: 'Group B', def: 0.7, fmt: F.pct, small: true, ar: v => [[group[1].gain, v * v / 0.49, 0.02]] });
    const DT = ['1/16', '1/8', '3/16', '1/4', '3/8', '1/2'], DTB = [0.25, 0.5, 0.75, 1, 1.5, 2];
    let still = 0, wetOn = true; const setDT = () => smooth(dl.delayTime, Math.min(1.9, 60 / E.bpm * DTB[m.v('dtime')]), 0.08);
    m.p('dtime', { label: 'Delay', steps: DT, def: 0.4, small: true, apply: setDT });
    m.p('dfb', { label: 'Feedback', min: 0, max: 0.92, def: 0.4, fmt: F.pct, small: true, ar: v => [[fb.gain, v, 0.02]] });
    m.p('dly', { label: 'Dly Ret', def: 0.45, fmt: F.pct, small: true, ar: v => [[dret.gain, v, 0.02]] });
    m.p('verb', { label: 'Plate', def: 0.35, fmt: F.pct, small: true, ar: v => [[vret.gain, v * 0.9, 0.02]] });
    m.p('ret', { label: 'Aux Ret', def: 0.7, fmt: F.pct, small: true, ar: v => [[auxR.gain, v, 0.02]] });
    m.p('glue', { label: 'Glue', def: 0, fmt: v => v < 0.01 ? 'OFF' : F.pct(v), small: true, apply: glued });
    m.p('drive', { label: 'Colour', def: 0, fmt: v => v < 0.01 ? 'OFF' : F.pct(v), small: true, apply: glued });
    m.p('tilt', { label: 'Tilt', min: -6, max: 6, def: 0.5, fmt: v => Math.abs(v) < 0.1 ? 'flat' : v < 0 ? 'dark ' + (-v).toFixed(1) : 'bright ' + v.toFixed(1), small: true, ar: v => [[tl.gain, -v, 0.02], [th.gain, v, 0.02]] });
    m.p('wide', { label: 'Width', min: 0, max: 2, def: 0.5, fmt: F.pct, small: true, ar: v => { const a = 0.5 + v / 2, b = 0.5 - v / 2; return [[LL.gain, a, 0.02], [RR.gain, a, 0.02], [LR.gain, b, 0.02], [RL.gain, b, 0.02]]; } });
    m.p('master', { label: 'Master', def: 0.8, fmt: F.pct, small: true, ar: v => [[master.gain, v, 0.02]] });
    // two stored mixes. Moving Scene turns every knob that differs between them; switches change over in the middle
    m.scenes = [null, null]; const keys = () => [].concat(...CH.map(k => Array.from({ length: 8 }, (_, i) => k + (i + 1))), BUS);
    m.store = i => { m.scenes[i] = Object.fromEntries(keys().map(k => [k, m.params[k].n])); m.ui?.scene?.(); };
    m.p('scene', { label: 'Scene', def: 0, fmt: v => v < 0.02 ? 'A' : v > 0.98 ? 'B' : F.pct(v), small: true, nomod: true, apply: v => { const [A, B] = m.scenes; if (!A || !B) return; for (const k of keys()) { const a = A[k], b = B[k], p = m.params[k]; if (a === undefined || b === undefined || a === b || p.locked) continue; p.setNorm(p.steps ? (v < 0.5 ? a : b) : a + (b - a) * v); } } });
    m.getData = () => ({ scenes: m.scenes }); m.setData = d => { if (Array.isArray(d?.scenes)) { m.scenes = d.scenes.slice(0, 2); m.ui?.scene?.(); } };
    E.on('bpm', setDT); m.tick = () => { const k = E.findCable(id, 'KEY') ? 1 : 0; if (k !== m._k) { m._k = k; busSlot.set({ keyed: k }, busSlot.on); }
      const has = new Set(); for (const c of E.cables) if (c.to.mod === id) has.add(c.to.port);
      let sends = false; m.ch.forEach((c, j) => { const i = j + 1, on = has.has('IN' + i), p = k => m.params[k + i]; c.wire(on); if (on && (p('s').n > 0.001 || p('s')._ar)) sends = true;
        const need = ['h', 'e', 'b'].some(k => p(k)._ar || Math.abs(p(k).value) > 0.03); if (need) { c.flat = 0; c.eqIn(true); } else if (c.eq && ++c.flat > 20) c.eqIn(false); });
      // the delay and the plate stop too, once nothing has been sent to them for as long as they can ring
      if (sends) still = 0; else still++; const ring = Math.max(3.5, dl.delayTime.value * 7 / -Math.log(Math.min(0.95, Math.max(0.05, fb.gain.value)))), wet = still * 0.025 < ring; if (wet !== wetOn) { wetOn = wet; const f = wet ? 'connect' : 'disconnect'; fx[f](dl); fx[f](conv); dret[f](sum); vret[f](sum); } };
    m.inAudio('RET', auxR, 'comes back into the mix: what AUX went out to'); m.inAudio('KEY', key, 'side-chain for Glue: patch the kick here and the mix ducks under it');
    m.outAudio('OUT', master, 'stereo mix'); m.outAudio('AUX', aux, 'the Aux sends of all channels, for an effect of your own'); m.outAudio('GRP A', group[0], 'group A alone'); m.outAudio('GRP B', group[1], 'group B alone');
    const man = ctx.createAnalyser(); man.fftSize = 1024; man.smoothingTimeConstant = 0; master.connect(man); m.masterAn = man; // master meter
    const sp = ctx.createChannelSplitter(2); master.connect(sp); m.lr = [0, 1].map(i => { const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0; sp.connect(a, i); return a; });
    m.dispose = () => { m.ch.forEach((_, i) => { if (m.v('k' + (i + 1))) m.params['k' + (i + 1)].setNorm(0); }); busSlot.set({}, false); };
    m.layout = [{ custom: 'desk' }];
    return m;
  }

  // ---------- the panel ----------
  const PAGES = [['Levels', ['l', 's', 'p']], ['EQ', ['h', 'e', 'b']], ['Shape', ['f', 'c', 'k']], ['Routing', ['t', 'x']]];
  UI.customs.desk = (m, el) => {
    const L = E.L, wrap = h('div', 'deskwrap'), left = h('div', 'deskl'), right = h('div', 'deskr'); wrap.append(left, right); el.append(wrap);
    const top = h('div', 'desktop'), tabs = h('div', 'desktabs'), vb = h('div', 'deskv'); UI.customs.variant(m, vb); top.append(vb, tabs); left.append(top); meters(m, left); strips(m, left, L);
    const grids = PAGES.map(([n, ks], i) => { const g = h('div', 'kgrid mixgrid deskpage'); for (const k of ks) for (let c = 1; c <= 8; c++) g.append(UI.makeKnob(m, k + c)); left.append(g); const b = h('button', 'modb desktab', n); b.type = 'button'; b.onclick = () => show(i); tabs.append(b); return { g, b, ks }; });
    let page = 0; const show = i => { page = i; grids.forEach((q, j) => { q.g.classList.toggle('hid', j !== i); q.b.setAttribute('aria-pressed', j === i); }); if (el.closest('.mod')) UI.layout(); }; show(0);
    m.reveal = key => { const i = grids.findIndex(q => /\d$/.test(key) && q.ks.includes(key[0]) && key.length === 2); if (i >= 0 && i !== page) show(i); };
    needles(m, right); const kg = h('div', 'kgrid deskbus'); ['dtime', 'dfb', 'dly', 'verb', 'ret', 'glue', 'drive', 'tilt', 'wide', 'scene', 'ga', 'gb'].forEach(k => kg.append(UI.makeKnob(m, k))); right.append(kg);
    const sc = h('div', 'deskscn'); [0, 1].forEach(i => { const b = h('button', 'modb', 'Keep ' + 'AB'[i]); b.type = 'button'; b.title = `Keep the whole mix as it is now as scene ${'AB'[i]}. The Scene knob fades between the two`; b.onclick = () => m.store(i); sc.append(b); }); kg.append(sc, UI.makeKnob(m, 'master'));
    const scene = () => [...sc.children].forEach((b, i) => b.classList.toggle('on', !!m.scenes[i])); scene(); m.ui = { ...(m.ui || {}), scene };
  };
  const dB = x => x > 1e-5 ? 20 * Math.log10(x) : -100, buf = new Float32Array(2048);
  const peak = an => { const n = Math.min(an.fftSize, buf.length), b = buf.subarray(0, n); an.getFloatTimeDomainData(b); let p = 0; for (let i = 0; i < n; i++) { const a = Math.abs(b[i]); if (a > p) p = a; } return p; };
  // one window per channel: its EQ curve drawn over its level, gain reduction coming down from the top
  function meters(m, el) {
    const c = h('canvas', 'scr mixmeters'); el.append(c); let cx = null; const lv = new Float32Array(8).fill(-100), hold = new Float32Array(8).fill(-100), held = new Float32Array(8), gr = new Float32Array(8), FR = Float32Array.from({ length: 34 }, (_, i) => 30 * Math.pow(600, i / 33)), mag = new Float32Array(34), ph = new Float32Array(34), curve = Array.from({ length: 8 }, () => ({ at: '', y: new Float32Array(34) })), pos = d => clamp((d + 48) / 51), col = d => d > -3 ? '#ff4b3a' : d > -12 ? '#ffc246' : '#7be07b';
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 52); const { g, w, h: H } = cx, now = performance.now(), cw = w / 8, acc = Panels.F[TYPES[m.v('type')].plate]?.[2] || '#f2b632'; g.clearRect(0, 0, w, H);
      for (let i = 0; i < 8; i++) {
        const ch = m.ch[i], d = dB(peak(ch.an)), x = i * cw + 3, bw = cw - 6, mt = 7; lv[i] = Math.max(d, lv[i] - 1.2); if (lv[i] >= hold[i] || now - held[i] > 1200) { hold[i] = lv[i]; held[i] = now; } gr[i] += ((m.gr[i] || 0) - gr[i]) * 0.3;
        g.fillStyle = '#ffffff0c'; g.fillRect(x, 1, bw, H - 2); const f = pos(lv[i]), X = x + bw - mt; for (const [lo, hi] of [[-48, -12], [-12, -3], [-3, 3]]) { const a = pos(lo), b = Math.min(f, pos(hi)); if (b > a) { g.fillStyle = col(hi - 0.1); g.fillRect(X, H - 2 - b * (H - 4), mt, (b - a) * (H - 4)); } } if (hold[i] > -48) { g.fillStyle = col(hold[i]); g.fillRect(X, H - 3 - pos(hold[i]) * (H - 4), mt, 2); }
        const q = curve[i], at = ['h', 'e', 'b', 'f', 'c'].map(k => m.v(k + (i + 1)).toFixed(2)).join() + m.v('type'); if (q.at !== at || now - (q.t || 0) < 300) { if (q.at !== at) q.t = now; q.at = at; q.y.fill(0); for (const n of m.v('c' + (i + 1)) >= 17 ? [ch.cut, ch.lo, ch.mid, ch.hi] : [ch.lo, ch.mid, ch.hi]) { n.getFrequencyResponse(FR, mag, ph); for (let j = 0; j < 34; j++) q.y[j] += 20 * Math.log10(mag[j] + 1e-6); } }
        const W = bw - mt - 4; g.strokeStyle = '#ffffff1c'; g.lineWidth = 1; g.beginPath(); g.moveTo(x, H / 2); g.lineTo(x + W, H / 2); g.stroke(); g.save(); g.beginPath(); g.rect(x, 1, W, H - 2); g.clip(); g.beginPath(); for (let j = 0; j < 34; j++) g.lineTo(x + j / 33 * W, H / 2 - q.y[j] / 18 * (H / 2)); const flat = q.y.every(v => Math.abs(v) < 0.15); g.strokeStyle = flat ? '#ffffff40' : acc; g.lineWidth = 1.6; g.stroke(); if (!flat) { g.lineTo(x + W, H / 2); g.lineTo(x, H / 2); g.fillStyle = acc + '26'; g.fill(); } if (gr[i] > 0.1) { g.fillStyle = '#ff8a3a'; g.fillRect(x, 1, Math.min(1, gr[i] / 16) * W, 3); } g.restore();
      }
    }); c.title = 'One window per channel: the EQ curve, the level after the fader (red above -3 dB), and an orange line on top when Squeeze pulls the level down';
  }
  // what is on each channel, and its mute, solo and group buttons
  function strips(m, el, L) {
    const g = h('div', 'mixstrip'), cells = [];
    for (let i = 1; i <= 8; i++) {
      const c = h('div', 'msc'), nm = h('span', 'msn', '–'), sw = (k, t, name) => { const b = h('button', 'msb ms' + k, t); b.type = 'button'; b.setAttribute('aria-label', `${name} channel ${i}`); b.title = name; const p = m.params[k + i]; b.onclick = () => { const at = Math.round(p.n * (p.steps.length - 1)); p.setNorm(at === p.steps.length - 1 ? 0 : (at + 1) / (p.steps.length - 1)); }; p.listeners.push(() => paint()); return UI.modTarget(b, m, k + i); };
      const mu = sw('m', 'M', 'Mute'), so = sw('o', 'S', 'Solo'), gr = sw('g', '·', 'Sub-group'); c.append(nm, mu, so, gr); g.append(c); cells.push({ nm, mu, so, gr });
    }
    el.append(g);
    const paint = () => cells.forEach((c, k) => { const i = k + 1, v = m.v('g' + i); c.mu.classList.toggle('on', !!m.v('m' + i)); c.so.classList.toggle('on', !!m.v('o' + i)); c.gr.firstChild.data = v ? 'AB'[v - 1] : '·'; c.gr.classList.toggle('on', !!v); c.mu.setAttribute('aria-pressed', !!m.v('m' + i)); c.so.setAttribute('aria-pressed', !!m.v('o' + i)); });
    const names = () => { for (let k = 0; k < 8; k++) { const cb = E.layers[L].cables.find(x => x.to.mod === m.id && x.to.port === 'IN' + (k + 1)), s = cb ? E.layers[L].mods[cb.from.mod]?.name || '–' : '–'; if (cells[k].nm.textContent !== s) { cells[k].nm.textContent = s; cells[k].nm.title = s; } } };
    const later = () => requestAnimationFrame(names); E.on('change', later); E.on('modules', later); later(); paint(); m.ui = { ...(m.ui || {}), paint };
  }
  // the master: two needles, and how hard Glue is working between them
  function needles(m, el) {
    const c = h('canvas', 'scr deskvu'); el.append(c); let cx = null, last = 0; const v = [0, 0]; let gr = 0; const b = new Float32Array(1024);
    UI.anim(() => { const now = performance.now(); if (now - last < 33) return; last = now; if (!cx) cx = UI.fitCanvas(c, 88); const { g, w, h: H } = cx, T = TYPES[m.v('type')], W = (w - 6) / 2; g.clearRect(0, 0, w, H); m.lr.forEach((a, i) => { a.getFloatTimeDomainData(b); let s = 0; for (let k = 0; k < 1024; k++) s += Math.abs(b[k]); v[i] += (s / 1024 * 1.571 - v[i]) * 0.16; S.needle(m, 'vu', g, i * (W + 6), 0, W, H - 14, S.vu(dB(v[i]) + 14), { face: T.face, marks: S.VU, title: 'VU' }); }); gr += ((m.gr[8] || 0) - gr) * 0.3; S.text(g, 'GLUE', 0, H - 2, '#ffffffa0', 9); g.fillStyle = '#ffffff18'; g.fillRect(26, H - 9, w - 26, 6); g.fillStyle = '#ff8a3a'; g.fillRect(w - Math.min(1, gr / 12) * (w - 26), H - 9, Math.min(1, gr / 12) * (w - 26), 6); });
    c.title = 'Master level, left and right. 0 VU is -14 dB. The bar shows how much Glue pulls the mix down';
  }
  Mods.TYPES.Mixer = { label: 'Mix Desk (8 more channels)', prefix: 'mixer', make: id => Mixer(id), desc: `eight channels. For channel N = 1 to 8: lN level, pN pan, sN send to the desk's delay and plate, hN / eN / bN high, middle and low EQ (-18 to 12 dB), fN frequency of the middle band, cN low cut (15 = off, up to 1500 Hz; put 80 to 200 on anything that is not kick or bass), kN Squeeze (one-knob compressor), tN trim, xN send to the AUX output, mN mute, oN solo, gN group (MAIN, A, B). Desk: dtime, dfb, dly, verb, ga, gb, ret (AUX return), glue (bus compressor, 0.2 to 0.4 holds a mix together; KEY makes it duck), drive (Colour), tilt (dark to bright), wide, master, scene. type is the console: ${TYPES.map(t => t.name).join(', ')}` };
  return { TYPES, PAGES };
})();
