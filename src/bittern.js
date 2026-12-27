// bittern.js — daily-run module (2026-12-27, Sunday manual study): Bittern, two reed voices that play phrases to each
// other. Inspired by Konstantine's CROAK (released Dec 2026: a two-voice digital synth and complex oscillator that makes
// sounds like extended woodwind techniques and plays itself, its voices "interrupting and responding to each other";
// controls named Pitch, Flutter, Swell, Bite, Emphasis, Rattle and Growl, a Bind switch, a Reset in and a Pulse out).
// Bittern is an original design on that idea, built from plain Web Audio parts so it stays light:
//   - Each voice is a hollow, odd-harmonic reed wave, a second tone at a non-whole ratio (Rattle: the split, buzzing
//     sound of a multiphonic), a soft clipper (Growl), a low-pass that follows the pitch (Emphasis), breath noise
//     tuned to the note (Swell also sets how slowly notes bloom), flutter-tongue tremble (Flutter) and a scoop and
//     chiff at the start of each note (Bite).
//   - On the clock, voice A plays short phrases in the key, mostly by step; voice B answers: ECHO repeats A's phrase a
//     few degrees away, HARMONY plays along a third or sixth above, ARGUE cuts in before A has finished.
//     Busy sets how often they play and how long they rest. Bind fuses the two voices into one thick reed.
//   - PULSE fires at the start of each phrase; RST starts the conversation over; a NOTE in plays voice A, and B answers.
// The high end is kept soft: the low-pass never opens past 4.5 kHz and the breath is band-limited.
'use strict';
const Bittern = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  let reedWave = null, noiseBuf = null, curve = null;
  const reed = () => { if (!reedWave) { const n = 16, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) im[k] = k % 2 ? 1 / (k * k * 0.6 + 0.4) : (k < 5 ? 0.06 : 0); reedWave = ctx.createPeriodicWave(re, im); } return reedWave; };
  const noise = () => { if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; };
  const soft = () => { if (!curve) { curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } } return curve; };
  const ANSWERS = ['ECHO', 'HARMONY', 'ARGUE'];

  function BitternMod(id) {
    const m = new M(id, { name: 'Bittern', sub: 'two reed voices in conversation', width: 400, stripe: '#9fb07a', family: 'voice' });
    const out = gain(0.55), tap = ctx.createAnalyser(); tap.fftSize = 512; out.connect(tap);
    const flut = ctx.createOscillator(); flut.frequency.value = 19; flut.start();
    const V = [0, 1].map(i => {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g1 = gain(0.5), g2 = gain(0), pre = gain(1), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), vca = gain(0), pan = ctx.createStereoPanner();
      o1.setPeriodicWave(reed()); o2.type = 'triangle'; sh.curve = soft(); sh.oversample = 'none'; lp.type = 'lowpass'; lp.Q.value = 0.9;
      o1.connect(g1); o2.connect(g2); g1.connect(pre); g2.connect(pre); pre.connect(sh); sh.connect(lp); lp.connect(vca); vca.connect(pan); pan.connect(out);
      const air = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), ag = gain(0); air.buffer = noise(); air.loop = true; air.loopStart = i * 0.7; bp.type = 'bandpass'; bp.Q.value = 2.5;
      air.connect(bp); bp.connect(ag); ag.connect(vca);
      const fg = gain(0); flut.connect(fg); fg.connect(o1.detune); fg.connect(o2.detune);
      o1.start(); o2.start(); air.start(i * 0.3);
      pan.pan.value = i ? 0.35 : -0.35;
      return { o1, o2, g2, pre, lp, vca, ag, bp, fg, pan, midi: 60, busyTill: 0, phrase: [], at: 0, last: [], lit: 0 };
    });
    m.tap = tap; m.voices = V; m.pos = -1; m.rest = 4; m.turn = 0; m.phrases = 0; m.deg = 0; m.lastNote = 0;
    const tone = () => { V.forEach(v => { v.lp.frequency.setTargetAtTime(Math.min(4500, mtof(v.midi) * (1.5 + m.v('emph') * 5)), now(), 0.05); v.lp.Q.setTargetAtTime(0.7 + m.v('emph') * 3, now(), 0.1); }); };
    const voiceSet = () => {
      const r = m.v('rattle'), gr = m.v('growl'), fl = m.v('flutter'), bind = m.params.bind.choice === 'ON';
      V.forEach((v, i) => { v.g2.gain.setTargetAtTime(r * 0.35, now(), 0.05); v.pre.gain.setTargetAtTime(0.6 + gr * 3, now(), 0.05); v.fg.gain.setTargetAtTime(fl * fl * 45, now(), 0.05); v.pan.pan.setTargetAtTime(bind ? (i ? 0.08 : -0.08) : (i ? 0.35 : -0.35), now(), 0.1); });
    };
    // scale degree -> midi in the voice's register
    const midiOf = (deg, up = 0) => 12 * (m.params.oct.choice + 1) + m.v('root') + DSP.degreeToSemi(m.params.scale.choice, deg) + up;
    // play one note on voice i at time t for dur seconds
    m.blow = function (i, midi, t, dur, vel = 0.8) {
      const v = V[i], f = mtof(midi), sw = this.v('swell'), bite = this.v('bite'), att = 0.01 + sw * sw * 0.5, rel = 0.04 + sw * 0.25;
      const ratio = 1.5 + this.v('rattle') * 0.43 + (i ? 0.011 : 0); // multiphonic split: near a fifth, drifting off it
      const legato = t < v.busyTill + 0.02;
      for (const o of [v.o1]) { o.frequency.cancelScheduledValues(t); if (!legato && bite > 0.02) { o.frequency.setValueAtTime(f * Math.pow(2, -bite * 2.5 / 12), t); o.frequency.setTargetAtTime(f, t, 0.02 + bite * 0.03); } else o.frequency.setTargetAtTime(f, t, legato ? 0.03 : 0.004); }
      v.o2.frequency.cancelScheduledValues(t); v.o2.frequency.setTargetAtTime(f * ratio, t, 0.01);
      v.bp.frequency.setTargetAtTime(Math.min(3800, f * 2.2), t, 0.01);
      const lvl = 0.32 * vel * (this.params.bind.choice === 'ON' ? 0.75 : 1);
      v.vca.gain.cancelScheduledValues(t); v.vca.gain.setTargetAtTime(lvl, t, att / 3); v.vca.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3);
      const ar = 0.04 + sw * 0.3; v.ag.gain.cancelScheduledValues(t); v.ag.gain.setTargetAtTime(ar * (1 + bite * 2), t, 0.005); v.ag.gain.setTargetAtTime(ar * 0.5, t + 0.04, 0.05); v.ag.gain.setTargetAtTime(0, t + Math.max(att, dur), rel / 3);
      v.midi = midi; v.busyTill = t + dur; v.last.push(midi); if (v.last.length > 24) v.last.shift();
      E.at(t, () => { v.lit = 1; tone(); });
      this.emit(i ? 'NB' : 'NA', { kind: 'note', time: t, midi, dur, vel });
    };
    // compose a phrase for voice A: 2-6 notes, mostly steps, around the chord root
    m.compose = function () {
      const n = 2 + Math.floor(Math.random() * (2 + this.v('busy') * 3)), ph = []; let d = this.deg + [0, 2, 4][Math.floor(Math.random() * 3)];
      for (let k = 0; k < n; k++) { ph.push({ deg: d, len: [1, 2, 2, 3, 4, 6][Math.floor(Math.random() * (k === n - 1 ? 6 : 4))] }); d += Math.random() < 0.75 ? (Math.random() < 0.5 ? 1 : -1) : (Math.random() < 0.5 ? 2 : -3); d = clamp(d, this.deg - 3, this.deg + 9); }
      return ph;
    };
    const play = (i, ph, t0, six, shift = 0, up = 0) => { let t = t0; ph.forEach(nt => { const dur = nt.len * six * 0.95; m.blow(i, midiOf(nt.deg + shift, up), t, dur, 0.7 + Math.random() * 0.2); t += nt.len * six; }); return t; };
    m.converse = function (t, six, given) {
      const ph = given || this.compose(), ans = this.params.answer.choice, bind = this.params.bind.choice === 'ON';
      this.phrases++; this.emit('PULSE', { kind: 'trig', time: t, vel: 1 }); E.at(t, () => this.ui?.pulse?.());
      const endA = given ? t + ph.reduce((s, n) => s + n.len, 0) * six : play(0, ph, t, six);
      if (bind) { play(1, ph, t, six, 0, 0.12); return endA; }
      if (ans === 'HARMONY') { play(1, ph, t, six, Math.random() < 0.6 ? 2 : 5); return endA; }
      if (ans === 'ARGUE') { const cut = t + Math.max(1, Math.floor(ph.reduce((s, n) => s + n.len, 0) * (0.3 + Math.random() * 0.4))) * six; return Math.max(endA, play(1, this.compose().map(n => ({ ...n, deg: n.deg + 2 })), cut, six)); }
      return play(1, ph, endA + six * (1 + Math.floor(Math.random() * 2)), six, [2, 4, -3, 5][Math.floor(Math.random() * 4)]); // ECHO
    };
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4], def: 0.5, small: true });
    m.p('follow', { label: 'Harmony', steps: ['SONG', 'OWN'], def: 0, small: true });
    m.p('busy', { label: 'Busy', def: 0.45, fmt: pct });
    m.p('answer', { label: 'Answer', steps: ANSWERS, def: 0 });
    m.p('bind', { label: 'Bind', steps: ['OFF', 'ON'], def: 0, small: true, apply: voiceSet });
    m.p('flutter', { label: 'Flutter', def: 0.15, fmt: pct, apply: voiceSet });
    m.p('swell', { label: 'Swell', def: 0.4, fmt: pct });
    m.p('bite', { label: 'Bite', def: 0.35, fmt: pct });
    m.p('emph', { label: 'Emphasis', def: 0.4, fmt: pct, apply: tone });
    m.p('rattle', { label: 'Rattle', def: 0.12, fmt: pct, apply: voiceSet });
    m.p('growl', { label: 'Growl', def: 0.2, fmt: pct, apply: voiceSet });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, ar: v => [[out.gain, v * 0.9, 0.1]] });
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const t = e.time ?? now(), six = E.sixteenth();
      if (this.params.follow.choice === 'SONG' && E.harmony.length) this.deg = E.chordAt(this.pos);
      if (performance.now() - this.lastNote < 1500) return; // someone is playing voice A by hand
      if (t < Math.max(V[0].busyTill, V[1].busyTill) - six * 0.5) return;
      if (this.rest > 0) { this.rest--; return; }
      if (((this.pos % 2) + 2) % 2) return; // phrases start on eighths
      const end = this.converse(t, six), b = this.v('busy');
      this.rest = Math.round((end - t) / six) + Math.floor((1 - b) * (4 + Math.random() * 12)) + (Math.random() < 0.2 ? 8 : 0);
    }, 'clock in (16ths): the two voices play phrases to each other');
    m.inEvent('NOTE', function (e) {
      if (e.kind !== 'note') return; const t = e.time ?? now(), six = E.sixteenth(); this.lastNote = performance.now();
      this.blow(0, e.midi, t, e.dur ?? six * 2, e.vel ?? 0.8);
      clearTimeout(this._ans); this._ans = setTimeout(() => { const base = V[0].last.slice(-3); if (!base.length || this.params.bind.choice === 'ON') return; let tt = Math.max(now() + 0.05, V[0].busyTill + six); base.forEach(mi => { this.blow(1, mi + (this.params.answer.choice === 'HARMONY' ? 4 : 7), tt, six * 1.8, 0.65); tt += six * 2; }); }, 700);
    }, 'notes play voice A; voice B answers when you pause');
    m.inEvent('RST', function () { this.rest = 0; this.pos = -1; }, 'start the conversation over');
    m.outAudio('OUT', out, 'both reed voices (stereo)');
    m.outEvent('PULSE', 'a trigger at the start of each phrase');
    m.outEvent('NA', 'voice A\'s notes'); m.outEvent('NB', 'voice B\'s notes');
    m.dispose = () => { clearTimeout(m._ans); };
    m.layout = [{ custom: 'bittern' }, { k: ['busy', 'answer', 'flutter', 'swell', 'bite', 'emph', 'rattle', 'growl', 'level', 'root', 'scale', 'oct', 'follow', 'bind'], cls: 'kgrid grid8' }];
    voiceSet(); tone();
    return m;
  }
  Mods.TYPES.Bittern = { label: 'Bittern reed duet', desc: 'two reed voices that play phrases to each other on the clock. Answer: ECHO (B repeats A a few degrees away), HARMONY (B plays along a third or sixth up), ARGUE (B cuts in). Busy: how often they play. Woodwind colour: Flutter (flutter-tongue tremble), Swell (breath and slow bloom), Bite (scoop and chiff), Emphasis (brightness), Rattle (split multiphonic tone), Growl (buzz). Bind fuses both into one thick reed. Root, Scale, Octave, Harmony SONG or OWN. NOTE in plays voice A and B answers. Outs OUT, PULSE, NA, NB', prefix: 'bittern', make: id => BitternMod(id) };

  // panel: two reeds as wavering lines; each note lights a dot on its line, at its pitch
  UI.customs.bittern = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, pulse = 0; const H = 96, COL = ['#c8d9a0', '#e6c88f'];
    m.ui = Object.assign(m.ui || {}, { pulse: () => { pulse = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const t = performance.now() / 1000, all = m.voices.flatMap(v => v.last), lo = Math.min(...all, 48) - 2, hi = Math.max(...all, 72) + 2;
      m.voices.forEach((v, i) => {
        const y0 = 22 + i * 36, wob = 1 + m.v('flutter') * 3 + v.lit * 4;
        g.strokeStyle = COL[i]; g.globalAlpha = 0.4 + v.lit * 0.6; g.lineWidth = 1.5; g.beginPath();
        for (let x = 8; x < w * 0.55; x += 3) { const y = y0 + Math.sin(x * 0.2 + t * 9 * (i ? 1.1 : 1)) * wob * Math.sin(x / (w * 0.55) * Math.PI); x === 8 ? g.moveTo(x, y) : g.lineTo(x, y); }
        g.stroke(); g.globalAlpha = 1;
        v.last.slice(-12).forEach((mi, k, a) => { const x = w * 0.6 + k * ((w * 0.38) / 12), y = y0 + 12 - (mi - lo) / (hi - lo) * 26; g.fillStyle = COL[i]; g.globalAlpha = 0.3 + 0.7 * (k + 1) / a.length; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); });
        g.globalAlpha = 1; v.lit *= 0.9;
      });
      g.fillStyle = '#eef0e0'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.bind.choice === 'ON' ? 'BOUND' : m.params.answer.choice} · phrases ${m.phrases}`, 8, H - 6);
      if (pulse > 0.05) { g.fillStyle = `rgba(200,217,160,${pulse})`; g.beginPath(); g.arc(w - 12, H - 10, 4, 0, 7); g.fill(); pulse *= 0.92; }
    });
  };
  return { BitternMod, ANSWERS };
})();
