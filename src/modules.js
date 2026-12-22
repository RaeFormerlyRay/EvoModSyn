// modules.js — every module in the rack: clock, sequencers, drum machine, voices, Serge-style utilities, mixer, monitor.
'use strict';
const Mods = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP;
  const M = E.Module;
  const DIVS = ['1/1', '1/2', '1/4', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
  const DIVMUL = [0.25, 0.5, 1, 1.5, 2, 3, 4, 6, 8]; // cycles per beat
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const hz = v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v) + 'Hz';
  const now = () => ctx.currentTime;
  const smooth = (param, v, tc = 0.02) => { param.cancelScheduledValues(now()); param.setTargetAtTime(v, now(), tc); };
  const constSrc = (v = 0) => { const c = ctx.createConstantSource(); c.offset.value = v; c.start(); return c; };
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filt = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
  const shaper = (curve) => { const s = ctx.createWaveShaper(); s.curve = curve; s.oversample = '2x'; return s; };

  // ======================= CLOCK =======================
  function Clock(id) {
    const m = new M(id, { name: 'Pulse', sub: 'master clock', width: 190, stripe: '#e9e6dc', family: 'clock' });
    m.p('bpm', { label: 'Tempo', min: 60, max: 200, def: (126 - 60) / 140, nomod: true, apply: v => E.setBpm(v), fmt: v => v.toFixed(1) });
    m.p('swing', { label: 'Swing', min: 0, max: 0.6, def: 0, apply: v => { E.swing = v; }, fmt: pct });
    m.p('sgrid', { label: 'Swing on', steps: ['16TH', '8TH'], def: 0, apply: (v, p) => { E.swingGrid = p.choice; } });
    m.outEvent('CLK', '16th notes'); m.outEvent('BEAT', 'quarter notes'); m.outEvent('BAR', 'downbeats');
    m.emitTick = (t, step, dur) => {
      m.emit('CLK', { kind: 'tick', time: t, step, dur });
      if (step % 4 === 0) m.emit('BEAT', { kind: 'tick', time: t, step: step / 4, dur: dur * 4 });
      if (step % 16 === 0) m.emit('BAR', { kind: 'tick', time: t, step: step / 16, dur: dur * 16 });
      if (step % 16 === 0) E.fire('bar', { time: t, bar: step / 16, step, dur: dur * 16 });
      if (step % 4 === 0) E.at(t, () => m.ui?.blink(step % 16 === 0));
    };
    m.layout = [{ custom: 'clock' }, { k: ['bpm', 'swing', 'sgrid'], c: true }];
    return m;
  }

  // ======================= STEP SEQUENCER =======================
  const CHORDS = { OFF: null, POWER: [0, 4, 7], TRIAD: [0, 2, 4], '7TH': [0, 2, 4, 6], '9TH': [0, 2, 6, 8], SUS2: [0, 1, 4], SUS4: [0, 3, 4], OPEN: [0, 4, 9], WIDE: [0, 4, 9, 13] }; // scale degrees above the step
  function StepSeq(id, name, stripe) {
    const m = new M(id, { name, sub: '8 patterns · song mode · per-step prob & ratchet', width: 392, stripe, family: 'seq' });
    const blank = () => Array.from({ length: 16 }, () => ({ n: 0, g: 0, a: 0, s: 0, p: 1, r: 1 }));
    m.pats = Array.from({ length: 8 }, blank);
    m.cur = 0; m.next = null;
    m.view = null; // a pattern shown while being edited (playback always uses m.cur)
    Object.defineProperty(m, 'steps', { get() { return this.pats[this.view ?? this.cur]; }, set(v) { this.pats[this.view ?? this.cur] = v; } });
    m.song = [{ pat: 0, rep: 4 }]; m.songOn = false; m.songIx = 0; m.loops = 0; m.inPat = 0;
    m.p('len', { label: 'Length', steps: Array.from({ length: 16 }, (_, i) => i + 1), def: 1, small: true });
    m.p('dir', { label: 'Dir', steps: ['FWD', 'REV', 'PING', 'RAND', 'DRUNK'], def: 0, small: true });
    m.p('div', { label: 'Div', steps: ['1/16', '1/8', '1/4', '1/32'], def: 0, small: true });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [1, 2, 3, 4, 5, 6], def: 0.2, small: true });
    m.p('trans', { label: 'Transp', steps: Array.from({ length: 15 }, (_, i) => i - 7), def: 0.5, small: true });
    m.p('gate', { label: 'Gate', min: 0.1, max: 1, def: 0.55, fmt: pct, small: true });
    m.p('prob', { label: 'Prob', min: 0, max: 1, def: 1, fmt: pct, small: true });
    m.p('follow', { label: 'Harmony', steps: ['FREE', 'SONG'], def: 0, small: true });
    m.p('ratch', { label: 'Ratchet', min: 0, max: 1, def: 0, fmt: pct, small: true });
    m.p('chord', { label: 'Chord', steps: Object.keys(CHORDS), def: 0, small: true }); // one cable carries the whole chord
    m.inEvent('CLK', function (e) { this.advance(e); }, 'clock in');
    m.inEvent('RST', function () { this.pos = -1; this.dirSign = 1; this.inPat = 0; this.loops = 0; this.songIx = 0; if (this.songOn) this.cur = this.song[0].pat; }, 'reset');
    m.outEvent('NOTE', 'pitch + gate'); m.outEvent('GATE', 'trigger per played step'); m.outEvent('PAT', 'trigger at each pattern start');
    const cv = constSrc(0); m.outAudio('CV', cv, 'pitch as CV', true);
    m.pos = -1; m.dirSign = 1; m.cnt = 0; m.prevSlide = false;
    m.hasNotes = i => m.pats[i].some(s => s.g);
    // queue a pattern: it starts when the current one finishes (immediately if stopped)
    m.queue = function (i) { if (!E.running) { this.cur = i; this.next = null; this.pos = -1; this.inPat = 0; } else this.next = i; this.ui?.renderAll(); };
    m.setSong = function (chain, on) {
      if (chain && chain.length) this.song = chain.map(c => ({ pat: clamp(c.pat | 0, 0, 7), rep: clamp(c.rep | 0 || 1, 1, 64) }));
      if (on != null) { this.songOn = !!on; if (this.songOn) { this.songIx = 0; this.loops = 0; this.cur = this.song[0].pat; this.pos = -1; this.inPat = 0; this.next = null; } }
      this.ui?.renderAll();
    };
    m.onLoop = function (t) {
      this.loops++;
      if (this.songOn) {
        if (this.loops >= this.song[this.songIx].rep) { this.songIx = (this.songIx + 1) % this.song.length; this.loops = 0; this.cur = this.song[this.songIx].pat; this.pos = -1; }
      } else if (this.next != null) { this.cur = this.next; this.next = null; this.loops = 0; this.pos = -1; }
      if (this.sim) return;
      this.emit('PAT', { kind: 'trig', time: t });
      E.at(t, () => this.ui?.renderAll());
    };
    m.advance = function (e) {
      const divN = [1, 2, 4, 0.5][this.v('div')];
      // following the song: restart the pattern on the bar line so switches land on downbeats
      if (this.v('follow') && e.step != null && e.step % (16 * Math.max(1, divN)) === 0) { this.cnt = 0; if (this.inPat > 0) { this.inPat = 0; this.pos = -1; this.onLoop(e.time); } }
      if (divN >= 1) { if ((this.cnt++ % divN) !== 0) return; }
      const len = this.v('len') + 1, dir = this.params.dir.choice;
      if (this.inPat >= len) { this.inPat = 0; this.onLoop(e.time); }
      this.inPat++;
      if (dir === 'FWD') this.pos = (this.pos + 1) % len;
      else if (dir === 'REV') this.pos = this.pos <= 0 ? len - 1 : this.pos - 1;
      else if (dir === 'PING') { let p = this.pos + this.dirSign; if (p >= len || p < 0) { this.dirSign *= -1; p = this.pos + this.dirSign; } this.pos = clamp(p, 0, len - 1); }
      else if (dir === 'RAND') this.pos = Math.floor(Math.random() * len);
      else this.pos = ((this.pos + (Math.random() < 0.5 ? -1 : 1) + (Math.random() < 0.5 ? 1 : 0)) % len + len) % len;
      const st = this.pats[this.cur][this.pos], t = e.time, dur = (e.dur || E.sixteenth()) * Math.max(divN, 0.5);
      const pos = this.pos;
      if (!this.sim) E.at(t, () => this.ui?.cursor(pos));
      const play = st.g && Math.random() < this.v('prob') * (st.p ?? 1);
      if (!play) { this.prevSlide = false; return; }
      const midi = 12 * (this.params.oct.choice + 1) + this.v('root') + DSP.degreeToSemi(this.params.scale.choice, st.n + this.params.trans.choice + (this.v('follow') ? E.chordAt(e.step ?? E.step) : 0));
      const reps = (st.r > 1 ? st.r : 1) * (Math.random() < this.v('ratch') ? 2 : 1);
      const legatoNext = st.s;
      const gateDur = legatoNext ? dur * 1.08 : dur * this.v('gate');
      const deg = st.n + this.params.trans.choice + (this.v('follow') ? E.chordAt(e.step ?? E.step) : 0), ch = CHORDS[this.params.chord.choice], base = 12 * (this.params.oct.choice + 1) + this.v('root');
      const midis = ch && ch.map(d => base + DSP.degreeToSemi(this.params.scale.choice, deg + d));
      if (!this.sim) cv.offset.setValueAtTime((midi - 48) / 36, t);
      for (let r = 0; r < reps; r++) {
        const tt = t + r * dur / reps;
        const ev = { kind: 'note', time: tt, midi, deg: st.n, pos, dur: reps > 1 ? dur / reps * 0.6 : gateDur, acc: st.a, slide: this.prevSlide && r === 0, vel: st.a ? 1 : 0.75 }; if (midis) ev.midis = midis;
        this.emit('NOTE', ev); this.emit('GATE', { kind: 'trig', time: tt, vel: ev.vel });
      }
      this.prevSlide = !!legatoNext;
    };
    // a dry run of the coming steps for the audio thread's plan: a copy of the counters plays on, nothing else changes
    m.dryRun = function (ticks, add) {
      const s = Object.create(this); s.sim = true; s.ui = null; let tick;
      s.emit = (name, ev) => { if (name === 'NOTE') for (const i of m.outs.NOTE.targets) if (i.mod.plan && i.port === 'NOTE') i.mod.plan(ev).forEach(x => add(tick, x)); };
      for (tick of ticks) s.advance({ time: tick.t, step: tick.step, dur: tick.dur });
    };
    m.setStep = function (i, s) { Object.assign(this.steps[i], s); this.ui?.renderSteps(); };
    m.layout = [{ custom: 'steps' }, { k: ['len', 'dir', 'div', 'root', 'scale', 'oct', 'trans', 'gate', 'prob', 'ratch', 'follow', 'chord'], cls: 'kgrid' }];
    return m;
  }

  // ======================= ENTROPY (noise-based) SEQUENCER =======================
  function Entropy(id) {
    const m = new M(id, { name: 'Entropy', sub: 'noise-driven sequencer', width: 270, stripe: '#9c7bff', family: 'seq' });
    m.p('dens', { label: 'Density', def: 0.6, fmt: pct, small: true });
    m.p('lock', { label: 'Lock', def: 0.5, fmt: pct, small: true });
    m.p('len', { label: 'Loop', steps: [2, 3, 4, 5, 6, 7, 8, 10, 12, 16], def: 0.65, small: true });
    m.p('color', { label: 'Noise', steps: ['WHITE', 'PINK', 'BROWN', 'CHAOS'], def: 0.34, small: true });
    m.p('range', { label: 'Range', min: 0.1, max: 3, def: 0.4, fmt: v => v.toFixed(1) + 'oct', small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 4 / (DSP.SCALE_NAMES.length - 1), small: true });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [1, 2, 3, 4, 5, 6], def: 0.6, small: true });
    m.p('div', { label: 'Div', steps: [1, 2, 3, 4, 8], def: 0.25, small: true });
    m.p('slew', { label: 'Slew', min: 0.001, max: 1, curve: 'exp', def: 0.2, fmt: secs, small: true });
    m.inEvent('CLK', function (e) { this.advance(e); }, 'clock / trigger in');
    m.outEvent('NOTE', 'random notes'); m.outEvent('TRIG', 'random gates');
    const cv = constSrc(0); m.outAudio('CV', cv, 'stepped random CV', true);
    m.reg = Array.from({ length: 16 }, () => Math.random()); m.hist = []; m.cnt = 0; m.brown = 0.5; m.pink = [0, 0, 0]; m.logi = 0.37;
    m.rand = function () {
      const c = this.params.color.choice;
      if (c === 'WHITE') return Math.random();
      if (c === 'PINK') { const p = this.pink; p[0] = 0.99 * p[0] + Math.random() * 0.1; p[1] = 0.9 * p[1] + Math.random() * 0.1; p[2] = Math.random(); return clamp((p[0] * 0.1 + p[1] * 0.3 + p[2] * 0.6)); }
      if (c === 'BROWN') { this.brown = clamp(this.brown + (Math.random() - 0.5) * 0.25); return this.brown; }
      this.logi = 3.99 * this.logi * (1 - this.logi); return this.logi;
    };
    m.advance = function (e) {
      if ((this.cnt++ % this.params.div.choice) !== 0) return;
      const len = this.params.len.choice;
      const head = this.reg.shift();
      const nv = Math.random() < this.v('lock') ? head : this.rand();
      this.reg.push(nv);
      const v = this.reg[this.reg.length - len] ?? nv;
      const gateRand = (v * 7.31 + this.cnt * 0.0) % 1;
      const on = (Math.random() * 0.3 + gateRand * 0.7) < this.v('dens');
      const t = e.time, dur = (e.dur || E.sixteenth()) * this.params.div.choice;
      const scale = this.params.scale.choice, n = DSP.SCALES[scale].length;
      const deg = Math.round(v * this.v('range') * n);
      const midi = 12 * (this.params.oct.choice + 1) + this.v('root') + DSP.degreeToSemi(scale, deg);
      cv.offset.setTargetAtTime(v * 2 - 1, t, this.v('slew') / 3);
      this.hist.push({ v, on }); if (this.hist.length > 64) this.hist.shift();
      E.at(t, () => this.ui?.draw());
      if (on) { this.emit('NOTE', { kind: 'note', time: t, midi, dur: dur * 0.7, acc: v > 0.8 ? 1 : 0, vel: 0.5 + v * 0.5 }); this.emit('TRIG', { kind: 'trig', time: t, vel: 0.5 + v * 0.5 }); }
    };
    m.layout = [{ custom: 'entropy' }, { k: ['dens', 'lock', 'len', 'color', 'range', 'scale', 'root', 'oct', 'div', 'slew'], cls: 'kgrid' }];
    return m;
  }

  // ======================= GEIGER COUNTER =======================
  const SOURCES = ['BACKGROUND', 'BANANAS', 'GRANITE', 'RADON', 'U-GLASS', 'FIESTAWARE', 'TRINITITE', 'CORE'];
  const SRC_CPS = [0.35, 0.8, 1.6, 3.2, 6, 12, 28, 160];
  function Geiger(id) {
    const m = new M(id, { name: 'Geiger', sub: 'SBM-20 tube · radioactive trigger source', width: 250, stripe: '#d6e04a', family: 'source' });
    m.p('src', { label: 'Source', steps: SOURCES, def: 4 / 7 });
    m.p('level', { label: 'Exposure', min: 0.1, max: 4, curve: 'exp', def: 0.5, fmt: v => '×' + v.toFixed(2) });
    m.p('burst', { label: 'Burst', def: 0.25, fmt: pct });
    m.p('tone', { label: 'Tone', min: 600, max: 9000, curve: 'exp', def: 0.6, fmt: hz, ar: v => [[bp.frequency, v, 0.02]] });
    m.p('vol', { label: 'Click', def: 0.6, fmt: pct, ar: v => [[out.gain, v * 0.9, 0.02]] });
    const bp = filt('bandpass', 3000, 1.2), out = gain(0.5);
    bp.connect(out);
    const clickBuf = (() => { const len = Math.floor(ctx.sampleRate * 0.012), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (i < 6 ? 1 : 0) + (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.12)) * 0.7; return b; })();
    const cvs = constSrc(0);
    m.outAudio('AUDIO', out, 'clicks'); m.outEvent('TRIG', 'one trigger per decay'); m.outAudio('CV', cvs, 'count rate', true);
    m.next = 0; m.counts = []; m.cpm = 0;
    m.tick = function (t0, horizon) {
      if (this.next < t0) this.next = t0 + 0.01;
      const rate = SRC_CPS[this.v('src')] * this.v('level');
      let guard = 0;
      while (this.next < horizon && guard++ < 200) {
        const t = this.next;
        const s = ctx.createBufferSource(); s.buffer = clickBuf; s.playbackRate.value = 0.8 + Math.random() * 0.5; s.connect(bp); s.start(t);
        this.emit('TRIG', { kind: 'trig', time: t, vel: 0.6 + Math.random() * 0.4 });
        this.counts.push(t);
        E.at(t, () => this.ui?.flash());
        let iv = -Math.log(1 - Math.random()) / rate;
        if (Math.random() < this.v('burst') * 0.6) iv *= 0.06 + Math.random() * 0.1;
        this.next = t + iv;
      }
      while (this.counts.length && this.counts[0] < t0 - 10) this.counts.shift();
      this.cpm = this.counts.filter(c => c <= t0).length * 6;
      cvs.offset.setTargetAtTime(clamp(Math.log10(1 + this.cpm) / 4), t0, 0.3);
    };
    m.layout = [{ custom: 'geiger' }, { k: ['src', 'level', 'burst', 'tone', 'vol'], cls: 'kgrid' }];
    return m;
  }

  // ======================= SERGE-STYLE: SLOPE / FOLD / VCFQ =======================
  function Slope(id) {
    const m = new M(id, { name: 'Slope', sub: 'universal rise/fall function', width: 200, stripe: '#3fb6c9', family: 'serge' });
    const cs = constSrc(0), osc = ctx.createOscillator(), og = gain(0), lvl = gain(1);
    osc.frequency.value = 1; osc.start(); osc.connect(og); og.connect(lvl); cs.connect(lvl);
    let waveTimer = 0;
    const rebuild = () => { clearTimeout(waveTimer); waveTimer = setTimeout(() => {
      const r = m.v('rise'), f = m.v('fall');
      osc.setPeriodicWave(DSP.waveFromFn(ctx, DSP.shapes.slope(r / (r + f), m.v('shape')), 24, 256));
      smooth(osc.frequency, 1 / (r + f), 0.05);
    }, 40); };
    m.p('rise', { label: 'Rise', min: 0.003, max: 12, curve: 'exp', def: 0.45, fmt: secs, apply: rebuild });
    m.p('fall', { label: 'Fall', min: 0.003, max: 12, curve: 'exp', def: 0.55, fmt: secs, apply: rebuild });
    m.p('shape', { label: 'Shape', min: -1, max: 1, def: 0.5, fmt: v => v < -0.2 ? 'LOG' : v > 0.2 ? 'EXP' : 'LIN', apply: rebuild });
    m.p('cycle', { label: 'Cycle', steps: ['OFF', 'ON'], def: 1, apply: v => { smooth(og.gain, v ? 1 : 0, 0.01); m.cycStart = now(); } });
    m.p('level', { label: 'Level', min: -1, max: 1, def: 0.9, fmt: v => v.toFixed(2), ar: v => [[lvl.gain, v, 0.02]] });
    m.inEvent('TRIG', function (e) {
      const t = e.time, r = this.v('rise'), f = this.v('fall');
      cs.offset.cancelScheduledValues(t); cs.offset.setValueAtTime(0, t); cs.offset.linearRampToValueAtTime(1, t + r); cs.offset.linearRampToValueAtTime(0, t + r + f);
      this.emitLater = t + r + f;
    }, 'trigger a slope');
    m.outAudio('OUT', lvl, 'function out', true); m.outEvent('EOC', 'end of cycle');
    m.cycStart = 0; m.emitLater = 0;
    m.tick = function (t0, horizon) {
      if (this.emitLater && this.emitLater < horizon) { this.emit('EOC', { kind: 'trig', time: this.emitLater }); this.emitLater = 0; }
      if (this.v('cycle')) {
        const per = this.v('rise') + this.v('fall');
        if (!this.nextEoc || this.nextEoc < t0) this.nextEoc = t0 + per;
        while (this.nextEoc < horizon) { this.emit('EOC', { kind: 'trig', time: this.nextEoc }); this.nextEoc += per; }
      }
    };
    m.layout = [{ custom: 'slope' }, { k: ['rise', 'fall', 'shape', 'cycle', 'level'], cls: 'kgrid c' }];
    return m;
  }

  function Fold(id) {
    const m = new M(id, { name: 'Wavefold', sub: 'sine wave multiplier', width: 200, stripe: '#3fb6c9', family: 'serge' });
    const inp = gain(1), pre = gain(0.2), off = constSrc(0), sh = shaper(DSP.curveFold(8)), dc = filt('highpass', 18, 0.7), wet = gain(1), dry = gain(0), out = gain(0.8);
    inp.connect(pre); off.connect(pre); pre.connect(sh); sh.connect(dc); dc.connect(wet); wet.connect(out); inp.connect(dry); dry.connect(out);
    m.p('fold', { label: 'Folds', min: 0.4, max: 8, curve: 'exp', def: 0.4, fmt: v => v.toFixed(1), ar: v => [[pre.gain, v / 8, 0.02]] });
    m.p('sym', { label: 'Symmetry', min: -0.6, max: 0.6, def: 0.5, fmt: v => v.toFixed(2), ar: v => [[off.offset, v, 0.02]] });
    m.p('mix', { label: 'Mix', def: 1, fmt: pct, ar: v => [[wet.gain, v, 0.02], [dry.gain, 1 - v, 0.02]] });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, ar: v => [[out.gain, v * 1.1, 0.02]] });
    m.inAudio('IN', inp, 'audio in'); m.inCV('FOLD', pre.gain, 0.4, 'fold CV'); m.outAudio('OUT', out, 'folded out');
    m.layout = [{ custom: 'foldscope' }, { k: ['fold', 'sym', 'mix', 'level'], cls: 'kgrid c' }];
    return m;
  }

  function VCFQ(id) {
    const m = new M(id, { name: 'VCF-Q', sub: 'variable-Q resonant filter', width: 200, stripe: '#3fb6c9', family: 'serge' });
    const inp = gain(1), f = filt('bandpass', 800, 4), out = gain(1);
    inp.connect(f); f.connect(out);
    m.p('freq', { label: 'Freq', min: 30, max: 14000, curve: 'exp', def: 0.55, fmt: hz, ar: v => [[f.frequency, v, 0.02]] });
    m.p('q', { label: 'Q', min: 0.3, max: 40, curve: 'exp', def: 0.55, fmt: v => v.toFixed(1), ar: v => [[f.Q, v, 0.02]] });
    m.p('mode', { label: 'Mode', steps: ['LP', 'BP', 'HP', 'NOTCH'], def: 1 / 3, apply: v => { f.type = ['lowpass', 'bandpass', 'highpass', 'notch'][v]; } });
    m.p('level', { label: 'Level', def: 0.8, fmt: pct, ar: v => [[out.gain, v * 1.5, 0.02]] });
    m.inAudio('IN', inp, 'audio in'); m.inCV('CV', f.detune, 2400, 'frequency CV'); m.outAudio('OUT', out, 'filtered out');
    m.layout = [{ k: ['freq', 'q', 'mode', 'level'], cls: 'kgrid c' }, { custom: 'vcfqart' }];
    return m;
  }

  // ======================= DRUM MACHINE =======================
  const INST = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CB', 'CY'];
  const KITS = ['808', '909', 'DIRT', 'LOFI', 'ACOUSTIC', 'JAZZ', 'BOOMBAP', 'LATIN', 'HAND', 'HOUSE', 'HARD', 'TRAP']; // the last eight are sampled (sampler.js)
  function Drums(id) {
    const m = new M(id, { name: 'Rhythm Composer', sub: '808 / 909-style analog drums', width: 440, stripe: '#ff7a4a', family: 'drums' });
    const bus = gain(1), pre = gain(1), sh = shaper(DSP.curveTanh(0)), out = gain(0.8);
    bus.connect(pre); pre.connect(sh); sh.connect(out);
    m.p('kit', { label: 'Kit', steps: KITS, def: 1 / (KITS.length - 1), apply: (v, p) => { if (window.Samples && Samples.isKit(p.choice)) Samples.load(p.choice); } });
    m.p('tune', { label: 'Tune', min: 0.6, max: 1.6, curve: 'exp', def: 0.5, fmt: v => '×' + v.toFixed(2) });
    m.p('decay', { label: 'Decay', min: 0.3, max: 2.5, curve: 'exp', def: 0.45, fmt: v => '×' + v.toFixed(2) });
    m.p('drive', { label: 'Drive', def: 0.1, fmt: pct, apply: v => { { const c = DSP.curveTanh(v * 0.6); if (sh._c !== c) { sh._c = c; sh.curve = c; } } pre.gain.value = 1 + v * 3; } });
    m.p('accent', { label: 'Accent', def: 0.6, fmt: pct });
    m.p('trigv', { label: 'Trig→', steps: INST, def: 0 });
    m.p('gap', { label: 'Trig gap', steps: ['OFF', '1/16', '1/8', '1/4'], def: 0 });
    // individual outputs: patching one takes that drum out of the mix output, like the jacks on the real machines
    const indiv = INST.map(() => gain(0.8));
    m.p('level', { label: 'Level', def: 0.75, fmt: pct, apply: v => { smooth(out.gain, v * 1.1); indiv.forEach(g => smooth(g.gain, v * 1.1)); } });
    const destOf = ins => { const i = INST.indexOf(ins); return E.cables.some(c => c.from.mod === m.id && c.from.port === ins) ? indiv[i] : bus; };
    // 8 pattern banks (A–H) with queued switching at the bar line and a song chain, like the step sequencers
    m.pats = Array.from({ length: 8 }, () => INST.map(() => Array(16).fill(0))); m.cur = 0; m.next = null; m.view = null;
    Object.defineProperty(m, 'pat', { get() { return this.pats[this.view ?? this.cur]; }, set(v) { this.pats[this.view ?? this.cur] = v; } });
    m.song = [{ pat: 0, rep: 4 }]; m.songOn = false; m.songIx = 0; m.loops = 0;
    m.mute = INST.map(() => false); m.pos = -1; m.lvl = INST.map(() => 1);
    m.hasNotes = i => m.pats[i].some(r => r.some(v => v));
    m.queue = function (i) { if (!E.running) { this.cur = i; this.next = null; } else this.next = i; this.ui?.renderGrid(); };
    m.setSong = function (chain, on) {
      if (chain && chain.length) this.song = chain.map(c => ({ pat: clamp(c.pat | 0, 0, 7), rep: clamp(c.rep | 0 || 1, 1, 64) }));
      if (on != null) { this.songOn = !!on; if (this.songOn) { this.songIx = 0; this.loops = 0; this.cur = this.song[0].pat; this.next = null; } }
      this.ui?.renderGrid();
    };
    m.inEvent('RST', function () { this.pos = -1; this.loops = 0; this.songIx = 0; if (this.songOn) this.cur = this.song[0].pat; }, 'reset');
    m.advance = function (e) {
      const np = e.step != null ? e.step % 16 : (this.pos + 1) % 16;
      if (np === 0 && this.pos >= 0) { // bar line: pattern switches happen here
        this.loops++;
        if (this.songOn) { if (this.loops >= this.song[this.songIx].rep) { this.songIx = (this.songIx + 1) % this.song.length; this.loops = 0; this.cur = this.song[this.songIx].pat; } }
        else if (this.next != null) { this.cur = this.next; this.next = null; this.loops = 0; }
        if (!this.sim) E.at(e.time, () => this.ui?.renderGrid());
      }
      this.pos = np;
      const p = this.pos, t = e.time;
      if (!this.sim) E.at(t, () => this.ui?.cursor(p));
      // a drummer module (flourish.js) can hold some of the pattern back for a fill or a one-bar variation
      const dk = this.duck && t >= this.duck.from && t < this.duck.until ? this.duck.drop : null;
      INST.forEach((ins, i) => { const v = this.pat[i][p]; if (v && !this.mute[i] && !(dk && dk.has(ins))) this.hit(ins, t, v === 2 ? 1 : 0.7); });
      // HITS: every pattern hit as a trigger naming its drum, muted drums included, so another voice can play (or replace) one
      if (!this.sim && E.cablesFrom(this.id, 'HITS').length) INST.forEach((ins, i) => { const v = this.pat[i][p]; if (v && !(dk && dk.has(ins))) this.emit('HITS', { kind: 'trig', time: t, vel: v === 2 ? 1 : 0.7, inst: ins }); });
    };
    m.inEvent('CLK', function (e) { this.advance(e); }, 'clock in');
    m.dryRun = function (ticks, add) {
      const s = Object.create(this); s.sim = true; s.ui = null; let tick;
      s.hit = (ins, t, vel) => { const x = this.hitEvent(ins, t, vel); if (x) add(tick, x); };
      for (tick of ticks) s.advance({ time: tick.t, step: tick.step, dur: tick.dur });
    };
    // Trig gap: a drum played from a trigger input rests at least this long before the next one, so a busy patch cannot
    // turn it into a roll. The pattern grid is never held back.
    const lastTrig = {}, GAPS = { '1/16': 1, '1/8': 2, '1/4': 4 };
    m.trigIn = function (e) {
      const ins = e.inst && INST.includes(e.inst) ? e.inst : this.params.trigv.choice, g = GAPS[this.params.gap.choice], last = lastTrig[ins];
      if (g && last != null && e.time >= last && e.time - last < g * E.sixteenth() * 0.8) return;
      lastTrig[ins] = e.time; this.hit(ins, e.time, e.vel ?? 0.8);
    };
    m.inEvent('TRIG', function (e) { this.trigIn(e); }, 'trigger one voice (or the instrument a rhythm generator names)');
    m.inEvent('TRIG2', function (e) { this.trigIn(e); }, 'a second trigger input, so two rhythm sources can play the drums at once');
    m.outAudio('OUT', out, 'drum mix (minus any drum patched on its own)');
    m.outEvent('HITS', 'every pattern hit as a trigger that names its drum (muted drums too), for another drum voice to follow');
    const NAMES = { BD: 'bass drum', SD: 'snare', CP: 'clap', CH: 'closed hat', OH: 'open hat', LT: 'low tom', HT: 'high tom', RS: 'rimshot', CB: 'cowbell', CY: 'cymbal' };
    INST.forEach((ins, i) => m.outAudio(ins, indiv[i], NAMES[ins] + ' only'));
    let openHat = null;
    // cut the open hat short. Plain cancelScheduledValues would also undo its decay so far and leave it at full level
    const choke = (g, t) => { if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.005); };
    const env = (g, t, peak, dec, att = 0.001) => { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); };
    const osc = (type, f, t, stop) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; };
    const noise = (t, stop) => { const s = ac.createBufferSource(); s.buffer = E.noise; s.loop = true; s.start(t, Math.random() * 1.5); s.stop(stop); return s; };
    // the drum circuits, on any audio context: live, or offline to render a kit for the audio thread
    let ac = ctx;
    function synth(on, dest, g, ins, t, lv, kit, tu, dk) {
      const old = ac; ac = on; const is8 = kit === '808', dirt = kit === 'DIRT', lofi = kit === 'LOFI';
      const Z = () => { const x = on.createGain(); x.gain.value = 0; return x; }, F = (type, f, q) => { const b = on.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
      try {
        if (ins === 'BD') {
          const dec = (is8 ? 0.55 : dirt ? 0.35 : 0.32) * dk, o = osc(dirt ? 'square' : 'sine', (is8 ? 110 : 160) * tu, t, t + dec + 0.1);
          o.frequency.exponentialRampToValueAtTime((is8 ? 46 : 52) * tu, t + (is8 ? 0.09 : 0.05));
          if (dirt) { const lp = F('lowpass', 900, 3); o.connect(lp); lp.connect(g); } else o.connect(g);
          env(g, t, lv * (dirt ? 0.7 : 1.15), dec);
          if (!is8) { const n = noise(t, t + 0.02), hp = F('highpass', 2500), cg = Z(); n.connect(hp); hp.connect(cg); cg.connect(dest); env(cg, t, lv * 0.35, 0.012); }
        } else if (ins === 'SD') {
          const dec = (is8 ? 0.16 : 0.2) * dk;
          [is8 ? 238 : 185, is8 ? 476 : 330].forEach((f, k) => { const o = osc('triangle', f * tu, t, t + dec + 0.05); const og = Z(); o.connect(og); og.connect(g); env(og, t, lv * (k ? 0.25 : 0.5), dec * 0.6); });
          const n = noise(t, t + dec + 0.1), f = F(is8 ? 'highpass' : 'bandpass', is8 ? 1800 : 3200 * tu, is8 ? 0.7 : 0.8), ng = Z();
          n.connect(f); f.connect(ng); ng.connect(g); env(ng, t, lv * (is8 ? 0.55 : 0.8), dec);
          g.gain.value = 1;
        } else if (ins === 'CP') {
          const n = noise(t, t + 0.5), f = F('bandpass', 1100 * tu, 1.1); n.connect(f); f.connect(g);
          g.gain.setValueAtTime(0, t);
          [0, 0.011, 0.022].forEach(d => { g.gain.setValueAtTime(lv * 1.4, t + d); g.gain.exponentialRampToValueAtTime(0.05, t + d + 0.009); });
          g.gain.setValueAtTime(lv * 1.1, t + 0.032); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032 + 0.22 * dk);
        } else if (ins === 'CH' || ins === 'OH' || ins === 'CY') {
          const dec = (ins === 'CH' ? 0.045 : ins === 'OH' ? 0.32 : 1.1) * dk * (lofi ? 0.6 : 1);
          const hp = F('highpass', ins === 'CY' ? 5000 : 7000), bp = F('bandpass', 10000 * tu, 0.9);
          if (is8 || ins === 'CY') {
            [205.3, 304.4, 369.6, 522.7, 540, 800].forEach(f => { const o = osc('square', f * tu * 1.0, t, t + dec + 0.05); o.connect(bp); });
          } else { const n = noise(t, t + dec + 0.05); n.connect(bp); }
          bp.connect(hp); hp.connect(g); env(g, t, lv * (ins === 'CY' ? 0.35 : 0.42) * (is8 ? 0.6 : 1), dec);
        } else if (ins === 'LT' || ins === 'HT') {
          const f0 = (ins === 'LT' ? 95 : 165) * tu, dec = 0.32 * dk, o = osc('sine', f0 * 1.5, t, t + dec + 0.05);
          o.frequency.exponentialRampToValueAtTime(f0, t + 0.08); o.connect(g); env(g, t, lv * 0.9, dec);
        } else if (ins === 'RS') {
          const o = osc('triangle', 1700 * tu, t, t + 0.05), n = noise(t, t + 0.04), f = F('bandpass', 2600, 2); o.connect(g); n.connect(f); f.connect(g); env(g, t, lv * 0.5, 0.03);
        } else if (ins === 'CB') {
          const f = F('bandpass', 2640 * tu, 1.2); [587, 845].forEach(fr => osc('square', fr * tu, t, t + 0.4).connect(f)); f.connect(g); env(g, t, lv * 0.4, 0.28 * dk);
        }
      } finally { ac = old; }
    }
    // ---- the audio thread's drum player: sampled kits are sent as they are, synthesised kits are rendered first
    const TAIL = { BD: 1.2, SD: 0.7, CP: 0.7, CH: 0.2, OH: 0.9, LT: 0.8, HT: 0.8, RS: 0.12, CB: 0.8, CY: 2.6 }, VAR = { BD: 3, SD: 3, CP: 2, CH: 4, OH: 2, RS: 2 };
    let player = null, pkey = null, kitKey = null, want = null, kitT = 0, sent = {};
    const nameOf = () => { const kit = m.params.kit.choice; return window.Samples && Samples.isKit(kit) ? kit : `${kit}|${m.v('tune').toFixed(3)}|${m.v('decay').toFixed(3)}`; };
    m.sendKit = function () { // (re)build the audio thread's copy of the kit; hits use the live circuits until it is there
      if (!player) return; const name = nameOf(); if (name === want) return; want = name; clearTimeout(kitT);
      kitT = setTimeout(async () => {
        const kit = m.params.kit.choice, tu = m.v('tune'), dk = m.v('decay'), lanes = {};
        try {
          if (window.Samples && Samples.isKit(kit)) { const K = Samples.get(kit) || await Samples.load(kit); if (!K) { if (want === name) want = null; return; } for (const [l, list] of Object.entries(K.lanes)) lanes[l] = list; }
          else await Promise.all(INST.map(async ins => { lanes[ins] = await Promise.all(Array.from({ length: VAR[ins] || 1 }, () => { const oc = new OfflineAudioContext(1, Math.ceil(ctx.sampleRate * Math.min(5, TAIL[ins] * Math.max(0.4, dk) + 0.1)), ctx.sampleRate), g = oc.createGain(); g.gain.value = 0; g.connect(oc.destination); synth(oc, oc.destination, g, ins, 0, 1, kit, tu, dk); return oc.startRendering(); })); }));
        } catch (e) { console.warn('drum kit render', e); if (want === name) want = null; return; }
        if (want !== name || m.disposed) return;
        player.port.postMessage({ keep: [name, kitKey || name] }); // hits already on their way still need the old kit
        sent = {}; for (const [l, list] of Object.entries(lanes)) { sent[l] = list.map(b => b.duration); list.forEach((b, i) => player.port.postMessage({ key: `${name}/${l}/${i}`, ch: [b.getChannelData(0)] })); }
        kitKey = name; m.kitReady = name;
      }, kitKey ? 90 : 0);
    };
    AudioThread.when(() => {
      if (m.disposed) return; pkey = m.vkey = AudioThread.newKey(); player = AudioThread.drumNode(pkey, INST.length + 1);
      player.connect(bus, 0); indiv.forEach((g, i) => player.connect(g, i + 1)); m.sendKit();
    });
    ['kit', 'tune', 'decay'].forEach(k => m.params[k].listeners.push(() => m.sendKit()));
    E.on('samples', d => { if (!m.disposed && d.name === m.params.kit.choice) { want = null; m.sendKit(); } });
    m.dispose = () => { clearTimeout(kitT); if (pkey) { AudioThread.set({ v: pkey, dispose: 1 }); player.disconnect(); } };
    // one hit as the audio thread sees it, or null when it has to be played live (kit still rendering, Tune being modulated)
    m.hitEvent = function (ins, t, vel) {
      if (!player || kitKey !== nameOf()) return null; const list = sent[ins]; if (!list?.length) return null;
      const smp = window.Samples && Samples.isKit(this.params.kit.choice), i = INST.indexOf(ins), lv = this.lvl[i] * vel * (vel >= 1 ? 1 + this.v('accent') * 0.8 : 1), k = Math.floor(Math.random() * list.length), r = smp ? this.v('tune') : 1;
      const x = { v: pkey, t, b: `${kitKey}/${ins}/${k}`, r, g: lv * (smp ? 0.95 : 1), o: E.cables.some(c => c.from.mod === this.id && c.from.port === ins) ? i + 1 : 0, lane: ins };
      if (smp) { const len = list[k] / r, keep = Math.min(len, len * Math.min(1, this.v('decay') * 0.9)); if (keep < len) { x.hold = keep * 0.6; x.tc = keep * 0.15 + 0.01; } }
      if (ins === 'CH') x.choke = 'OH'; return x;
    };
    m.hit = function (ins, t, vel, stepId) {
      if (E.replaying && t < now() - 0.04) return;
      const ev = this.hitEvent(ins, t, vel); if (ev) { AudioThread.send({ step: stepId ?? E.tickStep, ...ev }); return; }
      const kit = this.params.kit.choice, tu = this.v('tune'), dk = this.v('decay');
      const a = vel >= 1 ? 1 + this.v('accent') * 0.8 : 1;
      const lv = this.lvl[INST.indexOf(ins)] * vel * a;
      const dest = destOf(ins), g = gain(0); g.connect(dest);
      // sampled kits: play the lane's sample (round robin); Tune changes speed, Decay shortens or lengthens the tail
      if (window.Samples && Samples.isKit(kit)) {
        const K = Samples.get(kit), list = K?.lanes?.[ins];
        if (list && list.length) {
          const s = ctx.createBufferSource(); s.buffer = list[Math.floor(Math.random() * list.length)]; s.playbackRate.value = tu; s.connect(g);
          const len = s.buffer.duration / tu, keep = Math.min(len, len * Math.min(1, dk * 0.9));
          g.gain.setValueAtTime(lv * 0.95, t); if (keep < len) g.gain.setTargetAtTime(0, t + keep * 0.6, keep * 0.15 + 0.01);
          s.start(t); s.stop(t + len + 0.05);
          if (ins === 'CH' && openHat) choke(openHat.gain, t)
          if (ins === 'OH') openHat = g;
          return;
        }
        if (!K) Samples.load(kit);
      }
      synth(ctx, dest, g, ins, t, lv, kit, tu, dk);
      if (ins === 'CH' && openHat) choke(openHat.gain, t)
      if (ins === 'OH') openHat = g;
    };
    m.setRow = function (i, arr) { this.pat[i] = arr.slice(0, 16); this.ui?.renderGrid(); };
    m.layout = [{ custom: 'drumgrid' }, { k: ['kit', 'tune', 'decay', 'drive', 'accent', 'trigv', 'gap', 'level'], cls: 'kgrid grid8 drumk' }];
    m.INST = INST;
    return m;
  }

  // ======================= ANALOG-MODELING MONO VOICE =======================
  const MODELS = ['ACID', 'LADDER', 'SCREAM', 'JOVE', 'PROPHECY', 'SEM', 'ODYSSEY'];
  const MODEL_INFO = {
    ACID: 'TB-303-style squelch: 18dB diode-ish filter, accent, slide',
    LADDER: 'Moog-style 24dB ladder, 3-osc fat bass',
    SCREAM: 'MS-20-style HP+LP that screams when driven',
    JOVE: 'Jupiter-8-style 2 osc, smooth 12dB, chorus',
    PROPHECY: 'Prophet-5-style poly-mod (osc B → osc A pitch)',
    SEM: 'Oberheim SEM-style 12dB state variable',
    ODYSSEY: 'ARP Odyssey-style pulse, HP + LP'
  };
  // The voice is a chain of oscillators, drive and filters. Chain 1 always exists; a chord (or playing several keys)
  // builds more, up to eight, and extra chains unplug themselves when they have been silent for a while.
  // Pitch, filter envelope and amplifier come from the audio thread (worklets.js 'voice'), sample by sample.
  const VOICES = ['AUTO', 1, 2, 3, 4, 6, 8], MAXCH = 8;
  function Analog(id, name, stripe, model) {
    const m = new M(id, { name, sub: 'analog-modeling voice · 1-8 notes', width: 352, stripe, family: 'voice' });
    const out = gain(0.7), sum = gain(1), dly = ctx.createDelay(0.05), cho = gain(0), clfo = ctx.createOscillator(), clg = gain(0.003);
    sum.connect(out); sum.connect(dly); dly.connect(cho); cho.connect(out);
    dly.delayTime.value = 0.012; clfo.frequency.value = 0.55; clfo.connect(clg); clg.connect(dly.delayTime); clfo.start();
    const tuneCS = constSrc(0), cutIn = gain(2400), fmIn = gain(220), cutCS = constSrc(0); // shared by every chain
    const pulseW = DSP.waveFromFn(ctx, DSP.shapes.pulse(0.2), 64, 512);
    const CUT0 = 640; // filters sit at this frequency; the Cutoff knob moves them in cents
    const chains = m.chains = [];
    const mkChain = () => {
      const c = { srcs: [], t: 0, until: 0, note: null }, col = E._collect; E._collect = c.srcs;
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), sub = ctx.createOscillator(), envCS = constSrc(0); E._collect = col; if (col) col.push(...c.srcs);
      const g1 = gain(0.5), g2 = gain(0), gs = gain(0), pm = gain(0), pre = gain(1), drv = shaper(DSP.curveTanh(0.1)), hp = filt('highpass', 20, 0.7), lp1 = filt('lowpass', CUT0, 4), lp2 = filt('lowpass', CUT0 * 1.1, 1), vca = gain(0), envG = gain(0);
      sub.type = 'square'; [o1, o2, sub].forEach(o => { o.start(); tuneCS.connect(o.detune); });
      o1.connect(g1); o2.connect(g2); sub.connect(gs); o2.connect(pm); pm.connect(o1.frequency);
      [g1, g2, gs].forEach(g => g.connect(pre));
      pre.connect(drv); drv.connect(hp); hp.connect(lp1); lp1.connect(lp2); lp2.connect(vca); vca.connect(sum);
      envCS.connect(envG); [lp1, lp2].forEach(f => { envG.connect(f.detune); cutIn.connect(f.detune); cutCS.connect(f.detune); });
      fmIn.connect(o1.frequency); fmIn.connect(o2.frequency);
      Object.assign(c, { o1, o2, sub, envCS, g1, g2, gs, pm, pre, drv, hp, lp1, lp2, vca, envG, plugged: true, key: null });
      // hand the control signals to the audio thread
      AudioThread.when(() => {
        if (m.disposed) return;
        c.key = AudioThread.newKey(); const n = c.node = AudioThread.voiceNode(c.key), t = now(), half = gain(0.5); c.pmA = gain(m.pmAmt || 0);
        [o1.frequency, o2.frequency, sub.frequency, envCS.offset, vca.gain, pm.gain].forEach(prm => { prm.cancelScheduledValues(t); prm.setValueAtTime(0, t); });
        n.connect(o1.frequency, 0); n.connect(o2.frequency, 0); n.connect(half, 0); half.connect(sub.frequency); n.connect(c.pmA, 0); c.pmA.connect(pm.gain); n.connect(envCS.offset, 1); n.connect(vca.gain, 2);
      });
      chains.push(c); return c;
    };
    const wave1 = (c, w) => { const map = { SAW: 'sawtooth', SQR: 'square', TRI: 'triangle' }; [c.o1, c.o2].forEach(o => { if (w === 'PULSE') o.setPeriodicWave(pulseW); else o.type = map[w]; }); };
    const shape1 = c => {
      const md = m.params.model.choice, res = m.v('res'), d = m.v('drive');
      c.lp1.Q.value = md === 'SEM' ? 0.7 + res * 9 : 0.7 + res * res * (md === 'SCREAM' ? 20 : md === 'ACID' ? 20 : md === 'LADDER' ? 16 : 12);
      c.lp2.type = (md === 'ACID' || md === 'LADDER') ? 'lowpass' : 'allpass'; c.lp2.Q.value = md === 'LADDER' ? 0.9 : 0.6;
      c.hp.frequency.value = md === 'SCREAM' ? 90 + res * 200 : md === 'ODYSSEY' ? 140 : 18; c.hp.Q.value = md === 'SCREAM' ? 1 + res * 8 : 0.7;
      { const k = md === 'SCREAM' ? DSP.curveHard(d) : DSP.curveTanh(d * (md === 'ACID' ? 0.6 : 0.4) + 0.02); if (c.drv._c !== k) { c.drv._c = k; c.drv.curve = k; } }
      c.pre.gain.value = 0.8 + d * (md === 'SCREAM' ? 3 : 1.5);
    };
    const osc1 = c => {
      const md = m.params.model.choice, det = m.v('detune');
      smooth(c.g2.gain, (md === 'ACID') ? det * 0.2 : 0.15 + det * 0.4); smooth(c.gs.gain, m.v('sub') * 0.6);
      smooth(c.o2.detune, det * 30 + (md === 'ODYSSEY' ? 700 : 0), 0.01); if (c.pmA) c.pmA.gain.value = m.pmAmt || 0;
    };
    const voiceShape = () => { const md = m.params.model.choice; chains.forEach(shape1); smooth(cho.gain, md === 'JOVE' ? 0.55 : md === 'SEM' ? 0.2 : 0); };
    const voiceOsc = () => { m.pmAmt = m.params.model.choice === 'PROPHECY' ? 0.6 + m.v('detune') * 2 : 0; chains.forEach(osc1); };
    const setEnv = c => smooth(c.envG.gain, m.v('env') * 5400);
    mkChain();
    m.p('model', { label: 'Model', steps: MODELS, def: MODELS.indexOf(model) / 6, apply: () => { voiceShape(); voiceOsc(); m.ui?.modelInfo?.(); } });
    m.p('wave', { label: 'Wave', steps: ['SAW', 'SQR', 'PULSE', 'TRI'], def: 0, apply: (v, p) => chains.forEach(c => wave1(c, p.choice)) });
    m.p('detune', { label: 'Detune', def: 0.15, fmt: pct, apply: voiceOsc });
    m.p('sub', { label: 'Sub', def: 0, fmt: pct, apply: voiceOsc });
    m.p('cutoff', { label: 'Cutoff', min: 40, max: 12000, curve: 'exp', def: 0.35, fmt: hz, ar: v => [[cutCS.offset, 1200 * Math.log2(v / CUT0), 0.015]] });
    m.p('res', { label: 'Reso', def: 0.6, fmt: pct, apply: voiceShape });
    m.p('env', { label: 'Env Mod', def: 0.55, fmt: pct, apply: () => chains.forEach(setEnv) });
    m.p('decay', { label: 'Decay', min: 0.03, max: 2.5, curve: 'exp', def: 0.35, fmt: secs });
    m.p('accent', { label: 'Accent', def: 0.6, fmt: pct });
    m.p('drive', { label: 'Drive', def: 0.25, fmt: pct, apply: voiceShape });
    m.p('glide', { label: 'Glide', min: 0, max: 0.5, def: 0, fmt: secs });
    m.p('tune', { label: 'Tune', min: -12, max: 12, def: 0.5, fmt: v => (v >= 0 ? '+' : '') + v.toFixed(1) + ' st', ar: v => [[tuneCS.offset, v * 100, 0.01]] });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, ar: v => [[out.gain, v * 0.75]] });
    m.p('voices', { label: 'Voices', steps: VOICES, def: 0 });
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last || 45, dur: 0.12 }); }, 'note in (one cable can carry a chord)');
    m.ins.CUT = { kind: 'sig', jt: 'cv', node: cutIn, desc: 'cutoff CV' };
    m.ins.FM = { kind: 'sig', jt: 'cv', node: fmIn, desc: 'audio-rate FM' };
    m.outAudio('OUT', out, 'voice out');
    const chain = i => { while (chains.length <= i) { const c = mkChain(); wave1(c, m.params.wave.choice); shape1(c); osc1(c); setEnv(c); } const c = chains[i]; if (!c.plugged) { c.vca.connect(sum); c.plugged = true; } return c; };
    // which chains play this note or chord. A chord keeps each of its notes on the same chain, so chords glide smoothly
    m.pick = function (e, dry) {
      const lim = this.params.voices.choice, max = lim === 'AUTO' ? MAXCH : lim, midis = (e.midis || [e.midi]).slice(0, max);
      if (midis.length > 1 || !(e.live && max > 1)) return midis.map((midi, i) => [dry ? chains[i] : chain(i), midi]);
      let i = chains.slice(0, max).findIndex(c => c.until < e.time); if (i < 0) i = chains.length < max ? chains.length : chains.indexOf(chains.slice(0, max).reduce((a, b) => (a.t <= b.t ? a : b)));
      return [[chain(i), midis[0]]];
    };
    // everything one chain needs to know about one note
    m.voiceEvent = function (e, midi, n) {
      const acc = e.acc ? this.v('accent') : 0, md = this.params.model.choice, dec = this.v('decay'), leg = !!e.slide;
      const peak = 0.55 * (1 + acc * 0.6) * (e.vel ?? 0.8) / 0.8 / Math.sqrt(1 + (n - 1) * 0.6);
      return { t: e.time, f: mtof(midi), gl: (leg ? 0.06 : this.v('glide')) / 3, leg, dur: e.dur, e0: 1 + acc * 0.7, ea: 0, ed: 0.004, etc: dec * (acc ? 0.6 : 1) / 3,
        pk: leg ? peak * 0.85 : peak, at: leg ? 0.01 : 0.0015, sus: md === 'ACID' ? 0.85 : md === 'JOVE' || md === 'SEM' ? 0.8 : 0.7, sd: 0.02, stc: Math.max(0.04, dec), rel: md === 'JOVE' ? 0.12 : 0.012 };
    };
    m.plan = function (e) { const v = this.pick(e, true).filter(x => x[0]?.key); return v.map(([c, midi]) => ({ v: c.key, ...this.voiceEvent(e, midi, v.length) })); };
    m.note = function (e) {
      this.last = e.midi; const voices = this.pick(e), t = Math.max(e.time, now());
      for (const [c, midi] of voices) {
        const x = this.voiceEvent(e, midi, voices.length); c.t = t; c.until = t + e.dur; c.note = midi;
        if (c.key) { AudioThread.send({ v: c.key, step: e.stepId ?? E.tickStep, ...x }); continue; }
        // before the audio thread is up (or where it is not available): schedule the same shapes from the page
        const set = (prm, v) => { prm.cancelScheduledValues(t); if (x.gl > 0.0007) prm.setTargetAtTime(v, t, x.gl); else prm.setValueAtTime(v, t); };
        set(c.o1.frequency, x.f); set(c.o2.frequency, x.f); set(c.sub.frequency, x.f / 2); c.pm.gain.setValueAtTime(x.f * (this.pmAmt || 0), t);
        c.vca.gain.cancelScheduledValues(t); c.vca.gain.setTargetAtTime(x.pk, t, x.at);
        if (!x.leg) { c.envCS.offset.cancelScheduledValues(t); c.envCS.offset.setValueAtTime(x.e0, t); c.envCS.offset.setTargetAtTime(0, t + x.ed, x.etc); c.vca.gain.setTargetAtTime(x.pk * x.sus, t + x.sd, x.stc); }
        c.vca.gain.setTargetAtTime(0, t + x.dur, x.rel);
      }
      E.at(t, () => this.ui?.gateLed());
    };
    // let go of keys that were being held (playing by hand)
    m.release = function (midis, t) { for (const c of chains) if (c.note != null && midis.includes(c.note) && c.until > t) { c.until = t; c.note = null; const rel = this.params.model.choice === 'JOVE' ? 0.12 : 0.02; if (c.key) AudioThread.send({ v: c.key, step: -1, t, off: rel }); else { c.vca.gain.cancelScheduledValues(t); c.vca.gain.setTargetAtTime(0, t, rel); } } };
    m.tick = function (t0) { for (let i = 1; i < chains.length; i++) { const c = chains[i]; if (c.plugged && c.until + 3 < t0) { c.vca.disconnect(); c.plugged = false; } } };
    m.dispose = () => { for (const c of chains) { if (c.key) AudioThread.set({ v: c.key, dispose: 1 }); c.node?.disconnect(); c.srcs.forEach(o => { try { o.stop(); } catch (e) { /* stopped */ } }); } };
    m.layout = [{ custom: 'modelinfo' }, { k: ['model', 'wave', 'detune', 'sub', 'cutoff', 'res', 'env', 'decay', 'accent', 'drive', 'glide', 'tune', 'level', 'voices'], cls: 'kgrid' }];
    m.MODEL_INFO = MODEL_INFO;
    return m;
  }

  // ======================= WAVETABLE "TITAN" (dubstep voice) =======================
  let TBL = null;
  function Titan(id) {
    const m = new M(id, { name: 'Titan', sub: 'dual wavetable bass monster · wobble engine', width: 600, stripe: '#ff3f7a', family: 'voice' });
    if (!TBL) TBL = DSP.TABLES.map(t => ({ name: t.name, a: DSP.waveFromFn(ctx, t.a, 96, 1024), b: DSP.waveFromFn(ctx, t.b, 96, 1024) }));
    const lfoBus = gain(1), out = gain(0.6), vca = gain(0), mix = gain(1);
    const mkOsc = (n, bus, posSum) => {
      const inv = gain(-1); posSum.connect(inv);
      const voices = [];
      for (let i = 0; i < n; i++) {
        const a = ctx.createOscillator(), b = ctx.createOscillator(), ga = gain(1 / n), gb = gain(0);
        a.connect(ga); b.connect(gb); ga.connect(bus); gb.connect(bus); a.start(); b.start();
        // gb.gain = pos/n ; ga.gain = (1-pos)/n
        const sc = gain(1 / n), sci = gain(1 / n); posSum.connect(sc); sc.connect(gb.gain); inv.connect(sci); sci.connect(ga.gain);
        voices.push({ a, b, ga, gb });
      }
      return voices;
    };
    const bus1 = gain(0.7), bus2 = gain(0.3), pos1 = gain(1), pos2 = gain(1), pcs1 = constSrc(0), pcs2 = constSrc(0), wpos = gain(0);
    // the LFO restarts on every note; a gentle low-pass on the control path removes the click of that phase jump
    const lfoSm = filt('lowpass', 45, 0.5); lfoBus.connect(lfoSm);
    pcs1.connect(pos1); pcs2.connect(pos2); lfoSm.connect(wpos); wpos.connect(pos1); wpos.connect(pos2);
    const v1 = mkOsc(3, bus1, pos1), v2 = mkOsc(1, bus2, pos2);
    const subO = ctx.createOscillator(), subG = gain(0); subO.start(); subO.connect(subG);
    [bus1, bus2, subG].forEach(b => b.connect(mix));
    const f1 = filt('lowpass', 500, 2), f2 = filt('lowpass', 500, 0.7), pre = gain(0.5), drv = shaper(DSP.curveTanh(0.08)), post = gain(1), aa = filt('lowpass', 11000, 0.5), comp = ctx.createDynamicsCompressor();
    drv.oversample = '4x';
    comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.08;
    mix.connect(f1); f1.connect(f2); f2.connect(pre); pre.connect(drv); drv.connect(post); post.connect(aa); aa.connect(comp); comp.connect(vca); vca.connect(out);
    const envCS = constSrc(0), envG = gain(0), wcut = gain(0);
    envCS.connect(envG); envG.connect(f1.detune); envG.connect(f2.detune); lfoSm.connect(wcut); wcut.connect(f1.detune); wcut.connect(f2.detune);
    const setTbl = (voices, i) => voices.forEach(v => { v.a.setPeriodicWave(TBL[i].a); v.b.setPeriodicWave(TBL[i].b); });
    const tnames = DSP.TABLES.map(t => t.name);
    m.p('t1', { label: 'Table A', steps: tnames, def: 1 / 5, apply: v => setTbl(v1, v) });
    m.p('p1', { label: 'Pos A', def: 0.3, fmt: pct, ar: v => [[pcs1.offset, v, 0.02]] });
    m.p('t2', { label: 'Table B', steps: tnames, def: 0, apply: v => setTbl(v2, v) });
    m.p('p2', { label: 'Pos B', def: 0.2, fmt: pct, ar: v => [[pcs2.offset, v, 0.02]] });
    m.p('mix2', { label: 'Osc B', def: 0.4, fmt: pct, ar: v => [[bus2.gain, v * 0.7, 0.02]] });
    m.p('uni', { label: 'Unison', def: 0.35, fmt: v => Math.round(v * 40) + 'c', apply: v => v1.forEach((x, i) => { const d = (i - 1) * v * 40; x.a.detune.value = d; x.b.detune.value = d; }) });
    m.p('sub', { label: 'Sub', def: 0.5, fmt: pct, ar: v => [[subG.gain, v * 0.8, 0.02]] });
    m.p('flt', { label: 'Filter', steps: ['LP24', 'BP', 'HP', 'NOTCH'], def: 0, apply: v => { const t = ['lowpass', 'bandpass', 'highpass', 'notch'][v]; f1.type = t; f2.type = v === 0 ? 'lowpass' : 'allpass'; } });
    m.p('cut', { label: 'Cutoff', min: 40, max: 14000, curve: 'exp', def: 0.38, fmt: hz, ar: v => [[f1.frequency, v, 0.02], [f2.frequency, v, 0.02]] });
    m.p('res', { label: 'Reso', def: 0.35, fmt: pct, apply: v => { f1.Q.value = 0.7 + v * v * 14; } });
    m.p('env', { label: 'Env', def: 0.2, fmt: pct, ar: v => [[envG.gain, v * 4800, 0.02]] });
    m.p('dec', { label: 'Decay', min: 0.03, max: 2, curve: 'exp', def: 0.4, fmt: secs });
    m.p('wrate', { label: 'Wob Rate', steps: DIVS, def: 4 / 8, apply: () => m.retuneLfo() });
    m.p('wcut', { label: 'Wob→Cut', def: 0.55, fmt: pct, ar: v => [[wcut.gain, v * 3600, 0.02]] });
    m.p('wpos', { label: 'Wob→Pos', def: 0.35, fmt: pct, ar: v => [[wpos.gain, v * 0.4, 0.02]] });
    m.p('wshape', { label: 'Wob Shape', steps: ['SINE', 'TRI', 'SAW', 'SQR'], def: 0, apply: () => m.retuneLfo(true) });
    m.p('drive', { label: 'Drive', def: 0.45, fmt: pct, ar: v => [[pre.gain, 0.45 * (1 + v * 4), 0.02], [post.gain, 1 / (1 + v * 1.1), 0.02]] });
    m.p('glide', { label: 'Glide', min: 0, max: 0.4, def: 0.05, fmt: secs });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, ar: v => [[out.gain, v * 1.4, 0.02]] });
    m.lfo = null; let key = null, vnode = null;
    m.lfoRate = () => E.bpm / 60 * DIVMUL[m.v('wrate')];
    AudioThread.when(() => {
      if (m.disposed) return; key = m.vkey = AudioThread.newKey(); vnode = AudioThread.voiceNode(key, 55); const t = now(), half = gain(0.5);
      [...[...v1, ...v2].flatMap(v => [v.a.frequency, v.b.frequency]), subO.frequency, envCS.offset, vca.gain].forEach(prm => { prm.cancelScheduledValues(t); prm.setValueAtTime(0, t); });
      [...v1, ...v2].forEach(v => { vnode.connect(v.a.frequency, 0); vnode.connect(v.b.frequency, 0); }); vnode.connect(half, 0); half.connect(subO.frequency); vnode.connect(envCS.offset, 1); vnode.connect(vca.gain, 2); vnode.connect(lfoBus, 3);
      if (m.lfo) { try { m.lfo.stop(); } catch (e) { /* stopped */ } m.lfo = null; } m.retuneLfo();
    });
    m.dispose = () => { if (key) { AudioThread.set({ v: key, dispose: 1 }); vnode.disconnect(); } };
    m.retuneLfo = function (restart) {
      if (key) { AudioThread.set({ v: key, rate: this.lfoRate(), shape: this.v('wshape') }); return; }
      if (!this.lfo || restart) this.startLfo(now());
      else smooth(this.lfo.frequency, this.lfoRate(), 0.01);
    };
    m.startLfo = function (t) {
      const o = ctx.createOscillator(); o.type = ['sine', 'triangle', 'sawtooth', 'square'][this.v('wshape')];
      o.frequency.value = this.lfoRate(); o.connect(lfoBus); o.start(t);
      if (this.lfo) { try { this.lfo.stop(t); } catch (e) { /* stopped */ } }
      this.lfo = o;
    };
    E.on('bpm', () => { if (m.disposed) return; if (key) m.retuneLfo(); else if (m.lfo) smooth(m.lfo.frequency, m.lfoRate(), 0.05); });
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last || 33, dur: 0.2 }); }, 'note in');
    m.inCV('WOB', [], 1, 'external wobble'); m.ins.WOB.node.connect(lfoBus);
    m.inCV('CUT', [f1.detune, f2.detune], 2400, 'cutoff CV');
    m.outAudio('OUT', out, 'bass out');
    m.release = function (midis, t) { if (!midis.includes(this.last)) return; if (key) AudioThread.send({ v: key, step: -1, t, off: 0.03 }); else { vca.gain.cancelScheduledValues(t); vca.gain.setTargetAtTime(0, t, 0.03); } };
    m.voiceEvent = function (e) { const leg = !!e.slide, pk = 0.9 * (e.vel ?? 0.85); return { t: e.time, f: mtof(e.midi), gl: (leg ? 0.08 : this.v('glide')) / 3, leg, dur: e.dur, lfo: 1, e0: 1, ea: 0.002, ed: 0.008, etc: this.v('dec') / 3, pk, at: 0.003, rel: 0.025 }; };
    m.plan = function (e) { return key ? [{ v: key, ...this.voiceEvent(e) }] : []; };
    m.note = function (e) {
      const t = Math.max(e.time, now()), f = mtof(e.midi); this.last = e.midi;
      if (key) { AudioThread.send({ v: key, step: e.stepId ?? E.tickStep, ...this.voiceEvent(e) }); E.at(t, () => this.ui?.gateLed()); return; }
      const gl = e.slide ? 0.08 : this.v('glide');
      const all = [...v1, ...v2];
      all.forEach(v => [v.a, v.b].forEach(o => { o.frequency.cancelScheduledValues(t); if (gl > 0.002) o.frequency.setTargetAtTime(f, t, gl / 3); else o.frequency.setValueAtTime(f, t); }));
      subO.frequency.cancelScheduledValues(t); subO.frequency.setTargetAtTime(f / 2, t, Math.max(0.001, gl / 3));
      if (!e.slide) {
        this.startLfo(t);
        envCS.offset.cancelScheduledValues(t); envCS.offset.setTargetAtTime(1, t, 0.002); envCS.offset.setTargetAtTime(0, t + 0.008, this.v('dec') / 3);
        vca.gain.cancelScheduledValues(t); vca.gain.setTargetAtTime(0.9 * (e.vel ?? 0.85), t, 0.003);
      } else vca.gain.cancelScheduledValues(t);
      vca.gain.setTargetAtTime(0, t + e.dur, 0.025);
      E.at(t, () => this.ui?.gateLed());
    };
    setTbl(v1, 1); setTbl(v2, 0);
    m.layout = [{ custom: 'titanscope' }, { k: ['t1', 'p1', 't2', 'p2', 'mix2', 'uni', 'sub', 'flt', 'cut', 'res', 'env', 'dec', 'wrate', 'wcut', 'wpos', 'wshape', 'drive', 'glide', 'level'], cls: 'kgrid' }];
    return m;
  }

  // ======================= CHIPTUNE =======================
  function Chip(id) {
    const m = new M(id, { name: 'Bitbox', sub: '8-bit sound chip voice', width: 270, stripe: '#4ad07a', family: 'voice' });
    const waves = { P12: DSP.waveFromFn(ctx, DSP.shapes.pulse(0.125), 80, 512), P25: DSP.waveFromFn(ctx, DSP.shapes.pulse(0.25), 80, 512), P50: DSP.waveFromFn(ctx, DSP.shapes.pulse(0.5), 80, 512), TRI: DSP.waveFromFn(ctx, DSP.shapes.tri4, 80, 512) };
    const o = ctx.createOscillator(), og = gain(1), ns = ctx.createBufferSource(), ng = gain(0), cr = shaper(DSP.curveCrush(6)), vca = gain(0), out = gain(0.5);
    const vib = ctx.createOscillator(), vg = gain(0); vib.frequency.value = 5.8; vib.connect(vg); vg.connect(o.detune); vib.start();
    o.setPeriodicWave(waves.P25); o.start(); ns.buffer = E.lfsr; ns.loop = true; ns.start();
    // a second, short-loop LFSR for METAL (a source's buffer can only be set once)
    const ns2 = ctx.createBufferSource(), ng2 = gain(0); ns2.buffer = E.lfsrShort; ns2.loop = true; ns2.start(); ns2.connect(ng2); ng2.connect(cr);
    o.connect(og); ns.connect(ng); og.connect(cr); ng.connect(cr); cr.connect(vca); vca.connect(out);
    const ARPS = { OFF: [0], MAJ: [0, 4, 7], MIN: [0, 3, 7], OCT: [0, 12], POW: [0, 7, 12], DIM: [0, 3, 6], '7TH': [0, 4, 7, 10] };
    m.p('wave', { label: 'Wave', steps: ['P12', 'P25', 'P50', 'TRI', 'NOISE', 'METAL'], def: 0.2, apply: (v, p) => {
      const w = p.choice; if (waves[w]) { o.setPeriodicWave(waves[w]); og.gain.value = 1; ng.gain.value = 0; ng2.gain.value = 0; } else { og.gain.value = 0; ng.gain.value = w === 'METAL' ? 0 : 0.7; ng2.gain.value = w === 'METAL' ? 0.7 : 0; }
    } });
    m.p('arp', { label: 'Arp', steps: Object.keys(ARPS), def: 0 });
    m.p('arate', { label: 'Arp Spd', steps: [1, 2, 3, 4, 6], def: 0.25, fmt: v => v + 'f' });
    m.p('vib', { label: 'Vibrato', def: 0, fmt: pct, ar: v => [[vg.gain, v * 60, 0.02]] });
    m.p('crush', { label: 'Bits', steps: [2, 3, 4, 5, 6, 8], def: 0.8, apply: (v, p) => { cr.curve = DSP.curveCrush(p.choice); } });
    m.p('decay', { label: 'Decay', min: 0.04, max: 2, curve: 'exp', def: 0.4, fmt: secs });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1, 2], def: 0.75 });
    m.p('level', { label: 'Level', def: 0.55, fmt: pct, ar: v => [[out.gain, v * 0.6, 0.02]] });
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last || 60, dur: 0.1 }); }, 'note in');
    m.outAudio('OUT', out, 'chip out');
    // a chord plays the way sound chips always did it: one voice racing through the notes
    const chordIv = e => e.midis && m.params.arp.choice === 'OFF' ? e.midis.map(x => x - e.midi) : ARPS[m.params.arp.choice];
    let key = null, vnode = null;
    AudioThread.when(() => {
      if (m.disposed) return; key = m.vkey = AudioThread.newKey(); vnode = AudioThread.voiceNode(key, 220); const t = now(), k = gain(1 / 300);
      [o.frequency, ns.playbackRate, ns2.playbackRate, vca.gain].forEach(prm => { prm.cancelScheduledValues(t); prm.setValueAtTime(0, t); });
      vnode.connect(o.frequency, 0); vnode.connect(k, 0); k.connect(ns.playbackRate); k.connect(ns2.playbackRate); vnode.connect(vca.gain, 2);
    });
    m.dispose = () => { if (key) { AudioThread.set({ v: key, dispose: 1 }); vnode.disconnect(); } };
    m.voiceEvent = function (e) { const iv = chordIv(e); return { t: e.time, f: mtof(e.midi + 12 * this.params.oct.choice), gl: 0, dur: Math.min(e.dur, 2), chip: this.v('decay'), pk: 0.8 * (e.vel ?? 0.8), arp: iv.length > 1 ? iv.map(x => Math.pow(2, x / 12)) : null, frame: this.params.arate.choice / 60 }; };
    m.plan = function (e) { return key ? [{ v: key, ...this.voiceEvent(e) }] : []; };
    m.note = function (e) {
      const t = Math.max(e.time, now()); this.last = e.midi;
      if (key) { AudioThread.send({ v: key, step: e.stepId ?? E.tickStep, ...this.voiceEvent(e) }); E.at(t, () => this.ui?.gateLed()); return; }
      const midi = e.midi + 12 * this.params.oct.choice, iv = chordIv(e), frame = this.params.arate.choice / 60;
      const dur = Math.min(e.dur, 2), dec = this.v('decay');
      o.frequency.cancelScheduledValues(t); ns.playbackRate.cancelScheduledValues(t); ns2.playbackRate.cancelScheduledValues(t);
      let k = 0;
      for (let tt = t; tt < t + dur; tt += iv.length > 1 ? frame : dur + 1) {
        const f = mtof(midi + iv[k++ % iv.length]);
        o.frequency.setValueAtTime(f, tt); ns.playbackRate.setValueAtTime(clamp(f / 300, 0.02, 8), tt); ns2.playbackRate.setValueAtTime(clamp(f / 300, 0.02, 8), tt);
      }
      vca.gain.cancelScheduledValues(t);
      for (let i = 0; i * (1 / 60) < dur; i++) vca.gain.setValueAtTime(Math.round(15 * Math.exp(-i / 60 / dec)) / 15 * 0.8 * (e.vel ?? 0.8), t + i / 60);
      vca.gain.setValueAtTime(0, t + dur);
      E.at(t, () => this.ui?.gateLed());
    };
    m.layout = [{ custom: 'chipart' }, { k: ['wave', 'arp', 'arate', 'vib', 'crush', 'decay', 'oct', 'level'], cls: 'kgrid' }];
    return m;
  }

  // ======================= PHYSICAL MODELING =======================
  function Bodies(id) {
    const m = new M(id, { name: 'Bodies', sub: 'physical modeling resonator', width: 270, stripe: '#e8b04a', family: 'voice' });
    const bus = gain(1), out = gain(0.6); bus.connect(out);
    m.p('model', { label: 'Body', steps: DSP.PM_MODELS, def: 0.4 }); // defaults to MARIMBA, not BELL
    m.p('bright', { label: 'Bright', def: 0.6, fmt: pct });
    m.p('decay', { label: 'Decay', def: 0.4, fmt: pct });
    m.p('pos', { label: 'Strike Pos', def: 0.3, fmt: pct });
    m.p('struct', { label: 'Structure', def: 0.2, fmt: pct });
    m.p('damp', { label: 'Damping', def: 0.2, fmt: pct });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1, 2], def: 0.5 });
    m.p('level', { label: 'Level', def: 0.65, fmt: pct, ar: v => [[out.gain, v * 0.9, 0.02]] });
    m.voices = []; m.polyNotes = true;
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last || 60 }); }, 'note / trigger in');
    m.outAudio('OUT', out, 'resonator out');
    m.note = function (e) {
      const t = Math.max(e.time, now()); this.last = e.midi;
      const midi = e.midi + 12 * this.params.oct.choice;
      const buf = DSP.renderPM(ctx, this.params.model.choice, mtof(midi), { bright: this.v('bright'), decay: this.v('decay'), pos: this.v('pos'), struct: this.v('struct'), damp: this.v('damp') });
      const s = ctx.createBufferSource(), g = gain((e.vel ?? 0.8) * 0.9); s.buffer = buf; s.connect(g); g.connect(bus); s.start(t);
      this.voices.push(s); if (this.voices.length > 10) { try { this.voices.shift().stop(t); } catch (er) { /* done */ } }
      s.onended = () => { this.voices = this.voices.filter(x => x !== s); };
      E.at(t, () => this.ui?.strike(midi));
    };
    m.layout = [{ custom: 'bodyart' }, { k: ['model', 'bright', 'decay', 'pos', 'struct', 'damp', 'oct', 'level'], cls: 'kgrid' }];
    return m;
  }

  // ======================= MIXER + FX =======================
  function Mixer(id) {
    const m = new M(id, { name: 'Mix Desk', sub: '8 channels · tape delay · plate', width: 480, stripe: '#c9ccd2', family: 'mix' });
    const master = gain(0.8), fx = gain(1), dl = ctx.createDelay(2), fb = gain(0.35), dlp = filt('lowpass', 3500), dret = gain(0.4), conv = ctx.createConvolver(), vret = gain(0.3);
    conv.buffer = DSP.impulse(ctx);
    fx.connect(dl); dl.connect(dlp); dlp.connect(fb); fb.connect(dl); dlp.connect(dret); dret.connect(master);
    fx.connect(conv); conv.connect(vret); vret.connect(master);
    // two sub-groups between the channels and the master, for turning several channels up or down together
    const group = [gain(1), gain(1)]; group.forEach(g => g.connect(master));
    m.ch = []; m.groups = group;
    const dB = v => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' dB', side = v => Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 100);
    // mute and solo: with any channel soloed, only soloed channels are heard
    const gates = () => { if (m.ch.length < 8) return; const solo = m.ch.some((_, i) => m.v('o' + (i + 1))); m.ch.forEach((c, i) => smooth(c.post.gain, m.v('m' + (i + 1)) || (solo && !m.v('o' + (i + 1))) ? 0 : 1, 0.008)); m.ui?.paint?.(); };
    for (let i = 1; i <= 8; i++) {
      const inp = gain(1), lo = filt('lowshelf', 160), mid = filt('peaking', 1100, 0.8), hi = filt('highshelf', 5000), pan = ctx.createStereoPanner(), lv = gain(0.7), post = gain(1), sd = gain(0), an = ctx.createAnalyser();
      an.fftSize = 2048; an.smoothingTimeConstant = 0; // per-channel meter for the auto-mix
      pan.channelCount = 2; pan.channelCountMode = 'explicit'; // a mono source panned to the middle keeps its level
      inp.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(pan); pan.connect(lv); lv.connect(post); post.connect(master); post.connect(sd); sd.connect(fx); post.connect(an);
      const c = { inp, lv, sd, an, post, dest: master }; m.ch.push(c);
      m.p('l' + i, { label: 'Ch' + i, def: 0.7, fmt: pct, small: true, ar: v => [[lv.gain, v * v * 1.4, 0.02]] });
      m.p('s' + i, { label: 'Fx' + i, def: 0.1, fmt: pct, small: true, ar: v => [[sd.gain, v * 0.9, 0.02]] });
      m.p('p' + i, { label: 'Pan' + i, min: -1, max: 1, def: 0.5, fmt: side, small: true, ar: v => [[pan.pan, v, 0.02]] });
      m.p('h' + i, { label: 'Hi' + i, min: -18, max: 12, def: 0.6, fmt: dB, small: true, ar: v => [[hi.gain, v, 0.02]] });
      m.p('e' + i, { label: 'Mid' + i, min: -18, max: 12, def: 0.6, fmt: dB, small: true, ar: v => [[mid.gain, v, 0.02]] });
      m.p('b' + i, { label: 'Lo' + i, min: -18, max: 12, def: 0.6, fmt: dB, small: true, ar: v => [[lo.gain, v, 0.02]] });
      m.p('m' + i, { label: 'Mute' + i, steps: ['OFF', 'ON'], def: 0, apply: gates });
      m.p('o' + i, { label: 'Solo' + i, steps: ['OFF', 'ON'], def: 0, apply: gates });
      m.p('g' + i, { label: 'Group' + i, steps: ['MAIN', 'A', 'B'], def: 0, apply: v => { const d = v ? group[v - 1] : master; if (d !== c.dest) { post.connect(d); post.disconnect(c.dest); c.dest = d; } m.ui?.paint?.(); } });
      m.inAudio('IN' + i, inp, 'channel ' + i);
    }
    m.p('ga', { label: 'Group A', def: 0.7, fmt: pct, small: true, ar: v => [[group[0].gain, v * v / 0.49, 0.02]] });
    m.p('gb', { label: 'Group B', def: 0.7, fmt: pct, small: true, ar: v => [[group[1].gain, v * v / 0.49, 0.02]] });
    const DT = ['1/16', '1/8', '3/16', '1/4', '3/8', '1/2'], DTB = [0.25, 0.5, 0.75, 1, 1.5, 2];
    const setDT = () => smooth(dl.delayTime, Math.min(1.9, 60 / E.bpm * DTB[m.v('dtime')]), 0.08);
    m.p('dtime', { label: 'Delay', steps: DT, def: 0.4, small: true, apply: setDT });
    m.p('dfb', { label: 'Feedback', min: 0, max: 0.92, def: 0.4, fmt: pct, small: true, ar: v => [[fb.gain, v, 0.02]] });
    m.p('dly', { label: 'Dly Ret', def: 0.45, fmt: pct, small: true, ar: v => [[dret.gain, v, 0.02]] });
    m.p('verb', { label: 'Plate', def: 0.35, fmt: pct, small: true, ar: v => [[vret.gain, v * 0.9, 0.02]] });
    m.p('master', { label: 'Master', def: 0.8, fmt: pct, small: true, ar: v => [[master.gain, v, 0.02]] });
    E.on('bpm', setDT);
    m.outAudio('OUT', master, 'stereo mix');
    const man = ctx.createAnalyser(); man.fftSize = 1024; man.smoothingTimeConstant = 0; master.connect(man); m.masterAn = man; // master meter
    const row = (...ks) => ks.flatMap(k => Array.from({ length: 8 }, (_, i) => k + (i + 1)));
    m.layout = [{ custom: 'mixmeters' }, { custom: 'mixstrip' }, { k: row('l', 's', 'p'), cls: 'kgrid mixgrid mixa' }, { k: row('h', 'e', 'b'), cls: 'kgrid mixgrid mixb' }, { k: ['dtime', 'dfb', 'dly', 'verb', 'ga', 'gb', 'master'], cls: 'kgrid' }];
    return m;
  }

  function Monitor(id) {
    const m = new M(id, { name: 'Monitor', sub: 'limiter · speakers · AI ears', width: 320, stripe: '#52f2ff', family: 'mix' });
    const inp = gain(1), lim = ctx.createDynamicsCompressor(), vol = gain(0.8), an = ctx.createAnalyser();
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
    an.fftSize = 2048; an.smoothingTimeConstant = 0.6;
    inp.connect(lim); lim.connect(vol); vol.connect(an); an.connect(E.layers[E.L].bus); // each layer's monitor feeds that layer's master bus
    m.p('vol', { label: 'Volume', def: 0.8, fmt: pct, ar: v => [[vol.gain, v, 0.02]] });
    m.inAudio('IN', inp, 'to speakers');
    for (let i = 2; i <= 4; i++) { const g = gain(1); g.connect(inp); m.inAudio('IN' + i, g, 'extra mixer in'); }
    m.analyser = an; m.limiter = lim;
    m.layout = [{ custom: 'monitor' }, { k: ['vol'], cls: 'kgrid c' }];
    return m;
  }

  // Module types that can be added to the rack at will (by you or by the AI)
  const TYPES = {
    StepSeq: { label: 'Step sequencer', prefix: 'seq', make: (id, o) => StepSeq(id, o.name || 'Sequencer ' + String.fromCharCode(65 + Math.max(0, (parseInt(id.replace(/\D/g, '')) || 1) - 1)), o.stripe || ['#f2b632', '#3e8ef0', '#45c46a', '#ef7d2e', '#a46ff0', '#ff5fa2'][(parseInt(id.replace(/\D/g, '')) || 1) % 6]) },
    Entropy: { label: 'Entropy noise sequencer', prefix: 'ent', make: id => Entropy(id) },
    Drums: { label: 'Rhythm Composer drums', prefix: 'drums', make: id => Drums(id) },
    Analog: { label: 'Analog voice (7 models)', prefix: 'voice', make: (id, o) => Analog(id, o.name || 'Voice ' + (o.model || 'LADDER'), o.stripe || '#e9e6dc', o.model || 'LADDER') },
    Titan: { label: 'Titan wavetable bass', prefix: 'titan', make: id => Titan(id) },
    Chip: { label: 'Bitbox chip voice', prefix: 'chip', make: id => Chip(id) },
    Bodies: { label: 'Bodies physical model', prefix: 'bodies', make: id => Bodies(id) },
    Geiger: { label: 'Geiger counter', prefix: 'geiger', make: id => Geiger(id) },
    Slope: { label: 'Slope function generator', prefix: 'slope', make: id => Slope(id) },
    Fold: { label: 'Wavefolder', prefix: 'fold', make: id => Fold(id) },
    VCFQ: { label: 'VCF-Q filter', prefix: 'vcfq', make: id => VCFQ(id) },
    Mixer: { label: 'Mix Desk (8 more channels)', prefix: 'mixer', make: id => Mixer(id) }
  };
  const ALL = { Clock, StepSeq, Entropy, Geiger, Slope, Fold, VCFQ, Drums, Analog, Titan, Chip, Bodies, Mixer, Monitor };
  // make(type, id, opts): build a module, tag its kind, and number its name when it is an extra copy
  function make(type, id, o = {}) {
    const m = E.build(() => TYPES[type] ? TYPES[type].make(id, o) : ALL[type](id, ...(o.args || [])));
    m.kind = type;
    const pre = TYPES[type]?.prefix, tail = pre && id.startsWith(pre) ? id.slice(pre.length) : id; // "sc808" is SC-808 itself, "sc8082" its copy 2
    if (TYPES[type] && type !== 'StepSeq' && /\d+$/.test(tail)) m.name += ' ' + tail.match(/\d+$/)[0];
    return m;
  }
  return { TYPES, make, Clock, StepSeq, Entropy, Geiger, Slope, Fold, VCFQ, Drums, Analog, Titan, Chip, Bodies, Mixer, Monitor, INST, KITS, MODELS, DIVS, SOURCES };
})();
