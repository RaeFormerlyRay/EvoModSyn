// tableau.js — daily-run module (2026-12-31, Thursday): Tableau, a small West Coast instrument that plays itself.
// Inspired by the news that Behringer's Enigma, a copy of the Buchla Music Easel, went into production (Synthtopia,
// 6 Dec 2026), and by the wishlist finding that Buchla and West Coast voices are the big voice-side gap in racks.
// Tableau is an original design that takes the Easel's way of working, not its panel:
//   - A Pulser (once on a trigger, cycling on the clock every 1/16 to 1 bar, or free-running) drives everything.
//   - Each pulse steps a five-stage sequence (Stages 3-5). Every stage holds a pitch (a scale degree) and a timbre.
//     Mutate redraws one stage now and then, so the little pattern drifts.
//   - The voice is a complex oscillator: a modulation oscillator at a Ratio bends the principal one by Index (FM),
//     then a sine wavefolder (Timbre, plus each stage's own timbre) adds the bright, round West Coast edge.
//   - A low-pass gate (COMBO, VCA or LOWPASS) is opened by a vactrol-like envelope (Attack, Decay): quick to open,
//     slow to close, so notes bloom and die like struck wood. The top is kept soft: the gate never opens past 5 kHz
//     and a gentle shelf trims above 3 kHz.
//   - NOTE in moves the whole sequence to that note and fires a pulse, like playing the Easel's keyboard.
'use strict';
const Tableau = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const RATES = ['1/16', '1/8', '1/4', '1/2', '1 BAR'], R16 = [1, 2, 4, 8, 16];
  let foldCurve = null;
  const fold = () => { if (!foldCurve) { foldCurve = new Float32Array(2048); for (let i = 0; i < 2048; i++) { const x = (i / 1023.5 - 1) * 4; foldCurve[i] = Math.sin(x * Math.PI / 2) * 0.9; } } return foldCurve; };

  function TableauMod(id) {
    const m = new M(id, { name: 'Tableau', sub: 'a West Coast instrument that plays itself', width: 440, stripe: '#e07a4f', family: 'voice' });
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), idx = ctx.createGain(), pre = ctx.createGain(), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), vca = ctx.createGain(), shelf = ctx.createBiquadFilter(), out = ctx.createGain(), tap = ctx.createAnalyser();
    car.type = 'triangle'; mod.type = 'sine'; idx.gain.value = 0; mod.connect(idx); idx.connect(car.frequency);
    sh.curve = fold(); sh.oversample = '2x'; lp.type = 'lowpass'; lp.Q.value = 0.6; lp.frequency.value = 200; vca.gain.value = 0;
    shelf.type = 'highshelf'; shelf.frequency.value = 3000; shelf.gain.value = -6; out.gain.value = 0.5; tap.fftSize = 512;
    car.connect(pre); pre.connect(sh); sh.connect(lp); lp.connect(vca); vca.connect(shelf); shelf.connect(out); out.connect(tap);
    car.start(); mod.start();
    m.tap = tap; m.stages = Array.from({ length: 5 }, (_, i) => ({ deg: [0, 2, 4, 1, 3][i], tim: [0.3, 0.5, 0.2, 0.6, 0.4][i] })); m.at = -1; m.pos = -1; m.base = null; m.pulses = 0; m.env = 0; m.lastT = 0; m.freeT = 0;
    const midiOf = st => (m.base ?? (12 * (m.params.oct.choice + 1) + m.v('root'))) + DSP.degreeToSemi(m.params.scale.choice, st.deg);
    m.pulse = function (t) {
      const n = this.params.stages.choice; this.at = (this.at + 1) % n; this.pulses++;
      if (Math.random() < this.v('mutate') * 0.5) { const k = Math.floor(Math.random() * n); this.stages[k] = { deg: Math.floor(Math.random() * 8) - 1, tim: Math.random() * 0.8 }; }
      const st = this.stages[this.at], f = mtof(midiOf(st)), ratio = this.v('ratio'), ix = this.v('index');
      car.frequency.setTargetAtTime(f, t, 0.003); mod.frequency.setTargetAtTime(f * ratio, t, 0.003);
      idx.gain.setTargetAtTime(f * ratio * ix * 2.2, t, 0.01);
      pre.gain.setTargetAtTime(0.5 + (this.v('timbre') + st.tim * this.v('depth')) * 2.6, t, 0.01);
      // the low-pass gate: quick to open, slow to close
      const a = this.v('att'), d = this.v('dec'), mode = this.params.gate.choice, top = 600 + this.v('bright') * 4400;
      const peakG = mode === 'LOWPASS' ? 0.5 : 0.55, peakF = mode === 'VCA' ? top : top;
      vca.gain.cancelScheduledValues(t); lp.frequency.cancelScheduledValues(t);
      vca.gain.setTargetAtTime(peakG, t, a / 3 + 0.001); vca.gain.setTargetAtTime(mode === 'LOWPASS' ? 0.5 : 0, t + a, d / 3);
      lp.frequency.setTargetAtTime(mode === 'VCA' ? 5000 : peakF, t, a / 3 + 0.001); lp.frequency.setTargetAtTime(mode === 'VCA' ? 5000 : 120, t + a, d / 2.2);
      this.emit('PULSE', { kind: 'trig', time: t, vel: 1 }); this.emit('NOTE', { kind: 'note', time: t, midi: midiOf(st), dur: a + d * 0.5, vel: 0.8 });
      E.at(t, () => { this.ui?.hit?.(); });
    };
    m.p('pulser', { label: 'Pulser', steps: ['ONCE', 'CLOCK', 'FREE'], def: 0.5 });
    m.p('rate', { label: 'Rate', steps: RATES, def: 0.5 });
    m.p('free', { label: 'Free rate', min: 0.2, max: 12, curve: 'exp', def: 0.4, fmt: v => v.toFixed(1) + 'Hz', small: true });
    m.p('stages', { label: 'Stages', steps: [3, 4, 5], def: 1 });
    m.p('mutate', { label: 'Mutate', def: 0.1, fmt: pct });
    m.p('ratio', { label: 'Ratio', min: 0.25, max: 4, curve: 'exp', def: 0.5, fmt: v => v.toFixed(2) });
    m.p('index', { label: 'Index', def: 0.25, fmt: pct });
    m.p('timbre', { label: 'Timbre', def: 0.25, fmt: pct });
    m.p('depth', { label: 'Stage timbre', def: 0.5, fmt: pct, small: true });
    m.p('gate', { label: 'Gate', steps: ['COMBO', 'VCA', 'LOWPASS'], def: 0 });
    m.p('att', { label: 'Attack', min: 0.002, max: 0.4, curve: 'exp', def: 0.1, fmt: v => Math.round(v * 1000) + 'ms' });
    m.p('dec', { label: 'Decay', min: 0.05, max: 3, curve: 'exp', def: 0.4, fmt: v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's' });
    m.p('bright', { label: 'Bright', def: 0.5, fmt: v => Math.round(600 + v * 4400) + 'Hz' });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4, 5], def: 1 / 3, small: true });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, ar: v => [[out.gain, v * 0.8, 0.1]] });
    m.tick = function (t0) {
      if (this.params.pulser.choice !== 'FREE') return;
      const t = now(); if (!this.freeT || this.freeT < t) this.freeT = t + 0.02;
      while (this.freeT < t0 + 0.12) { this.pulse(this.freeT); this.freeT += 1 / this.v('free'); }
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); if (this.params.pulser.choice !== 'CLOCK') return;
      const r = R16[this.params.rate.value] || 4; if (((this.pos % r) + r) % r === 0) this.pulse(e.time ?? now());
    }, 'clock in (16ths): with Pulser on CLOCK, a pulse every Rate');
    m.inEvent('TRIG', function (e) { this.pulse(e.time ?? now()); }, 'trigger: one pulse now');
    m.inEvent('NOTE', function (e) { if (e.kind !== 'note') return; this.base = e.midi; this.at = -1; this.pulse(e.time ?? now()); }, 'a played note moves the sequence to that note and fires a pulse');
    m.outAudio('OUT', out, 'the voice');
    m.outEvent('PULSE', 'a trigger on every pulse'); m.outEvent('NOTE', 'each stage\'s note, for another voice to double');
    m.getData = () => ({ stages: m.stages.map(s => ({ ...s })) });
    m.setData = d => { if (Array.isArray(d?.stages)) d.stages.slice(0, 5).forEach((s, i) => { if (s) m.stages[i] = { deg: Math.round(s.deg) || 0, tim: clamp(+s.tim || 0, 0, 1) }; }); };
    m.layout = [{ custom: 'tableau' }, { k: ['pulser', 'rate', 'stages', 'mutate', 'ratio', 'index', 'timbre', 'gate', 'att', 'dec', 'bright', 'level', 'free', 'depth', 'root', 'scale', 'oct'], cls: 'kgrid grid8' }];
    return m;
  }
  Mods.TYPES.Tableau = { label: 'Tableau West Coast instrument', desc: 'a small West Coast instrument that plays itself: a Pulser (ONCE on TRIG or NOTE, CLOCK every Rate, FREE at Free rate) steps a 3-5 stage sequence of pitches and timbres (Mutate redraws stages now and then); a complex oscillator (modulation oscillator at Ratio, FM by Index) into a wavefolder (Timbre, plus Stage timbre); a low-pass gate (COMBO VCA LOWPASS) opened by a vactrol-like envelope (Attack, Decay, Bright). NOTE in moves the sequence to that note. Outs OUT, PULSE, NOTE', prefix: 'tab', make: id => TableauMod(id) };

  // panel: the five stages as columns (height = pitch, colour = timbre); the one playing glows
  UI.customs.tableau = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, glow = 0; const H = 82;
    m.ui = Object.assign(m.ui || {}, { hit: () => { glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const n = m.params.stages.choice, cw = Math.min(46, (w * 0.55) / 5);
      m.stages.forEach((s, i) => {
        const x = 10 + i * (cw + 6), hh = 10 + (s.deg + 1) / 8 * (H - 30), on = i === m.at, act = i < n;
        g.fillStyle = act ? `hsl(${20 + s.tim * 40}, 70%, ${on ? 55 + glow * 20 : 38}%)` : '#ffffff10';
        g.fillRect(x, H - 16 - hh, cw, hh);
        if (on) { g.strokeStyle = '#fff0e0'; g.strokeRect(x - 0.5, H - 16 - hh - 0.5, cw + 1, hh + 1); }
      });
      g.fillStyle = '#f6e6da'; g.font = '10px "JetBrains Mono", monospace';
      const tx = 10 + 5 * (cw + 6) + 8;
      g.fillText(`${m.params.pulser.choice === 'CLOCK' ? 'every ' + m.params.rate.choice : m.params.pulser.choice.toLowerCase()} · ${m.params.gate.choice.toLowerCase()}`, tx, 20);
      g.fillText(`ratio ${m.v('ratio').toFixed(2)} · index ${pct(m.v('index'))}`, tx, 36);
      g.fillText(`pulses ${m.pulses}`, tx, 52);
      g.fillStyle = '#f6e6da88'; g.fillText('stage height = pitch, colour = timbre', 10, H - 3);
      glow *= 0.9;
    });
  };
  return { TableauMod };
})();
