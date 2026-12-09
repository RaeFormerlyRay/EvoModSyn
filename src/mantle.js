// mantle.js — daily-run module (2026-12-07): Mantle, a four-voice drone instrument inspired by the news of Ghost In
// Translation's Drone (a 4-voice multi-algorithm drone synth, Synth Anatomy, Aug 2026) and by Rae's ambient targets
// (Boards of Canada, Tim Hecker, Selected Ambient Works II). Four voices hold a chord voicing built from the key (or
// the song's chords, or a played note). Each voice is a triangle and a saw blended by Colour, slightly detuned so it
// beats; the voices drift in pitch on their own and breathe in and out of phase with each other, so the chord never
// sits still. Chord changes glide voice by voice. A sine sub, a breath of filtered noise, one shared low-pass and a
// high-shelf cut keep it warm and dark (no bells, nothing shrill). BREATH out carries the first voice's swell as CV.
'use strict';
const Mantle = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime, TAU = Math.PI * 2;
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.05) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  // voicings as scale degrees for the four voices (7 = an octave up in a seven-note scale)
  const VOICINGS = { OPEN: [0, 4, 7, 9], TRIAD: [0, 2, 4, 7], SUS: [0, 3, 4, 7], CLUSTER: [0, 1, 2, 4], OCTAVES: [0, 7, 11, 14], NINTH: [0, 4, 8, 9] };
  const VNAMES = Object.keys(VOICINGS);
  const NV = 4, SPREAD = [-0.7, 0.35, -0.3, 0.7];
  let noiseBuf = null;
  const noise = () => { if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < n; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = b * 6; } } return noiseBuf; };

  function MantleMod(id) {
    const m = new M(id, { name: 'Mantle', sub: 'four-voice drone · breathing chord · drift', width: 440, stripe: '#a58fd0', family: 'voice' });
    const bus = gain(1), lpf = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), out = gain(0.5), tap = ctx.createAnalyser();
    lpf.type = 'lowpass'; lpf.Q.value = 0.5; shelf.type = 'highshelf'; shelf.frequency.value = 2800; shelf.gain.value = -8; tap.fftSize = 512;
    bus.connect(lpf); lpf.connect(shelf); shelf.connect(out); out.connect(tap);
    const toneCV = gain(1500); toneCV.connect(lpf.frequency);
    // four voices: triangle + saw → colour crossfade → swell VCA → pan → bus
    const V = Array.from({ length: NV }, (_, i) => {
      const tri = ctx.createOscillator(), saw = ctx.createOscillator(), gT = gain(0.7), gS = gain(0.3), vca = gain(0.2), pan = ctx.createStereoPanner();
      tri.type = 'triangle'; saw.type = 'sawtooth'; tri.connect(gT); saw.connect(gS); gT.connect(vca); gS.connect(vca); vca.connect(pan); pan.connect(bus);
      tri.start(); saw.start();
      return { tri, saw, gT, gS, vca, pan, ph: Math.random() * TAU, drift: 0, dTarget: 0, midi: 48, env: 1 };
    });
    const sub = ctx.createOscillator(), subG = gain(0); sub.type = 'sine'; sub.connect(subG); subG.connect(out); sub.start();
    const air = ctx.createBufferSource(), airBP = ctx.createBiquadFilter(), airG = gain(0);
    air.buffer = noise(); air.loop = true; airBP.type = 'bandpass'; airBP.Q.value = 0.8; air.connect(airBP); airBP.connect(airG); airG.connect(lpf); air.start();
    const breath = ctx.createConstantSource(); breath.offset.value = 0; breath.start();
    m.tap = tap; m.voices = V; m.deg = 0; m.noteRoot = null; m.chord = []; m.lastTick = 0;

    const detunes = () => { const b = m.v('beat') * 14; V.forEach((v, i) => { const off = (i % 2 ? 1 : -1) * b * (0.6 + i * 0.15); v.tri.detune.setTargetAtTime(-off * 0.5 + v.drift, now(), 0.4); v.saw.detune.setTargetAtTime(off + v.drift, now(), 0.4); }); };
    const colour = () => { const c = m.v('color'); V.forEach(v => { smooth(v.gT.gain, Math.cos(c * Math.PI / 2) * 0.8, 0.1); smooth(v.gS.gain, Math.sin(c * Math.PI / 2) * 0.45, 0.1); }); };
    const panAll = () => { const s = m.v('spread'); V.forEach((v, i) => smooth(v.pan.pan, SPREAD[i] * s, 0.1)); };
    // the four notes of the chord on scale degree deg
    m.notesFor = function (deg) {
      const sc = this.params.scale.choice, iv = VOICINGS[this.params.voicing.choice] || VOICINGS.OPEN;
      const base = this.params.follow.choice === 'NOTE' && this.noteRoot != null ? this.noteRoot : 12 * (this.params.oct.choice + 1) + this.v('root');
      const r = this.params.follow.choice === 'NOTE' && this.noteRoot != null ? 0 : deg;
      return iv.map(d => base + DSP.degreeToSemi(sc, r + d));
    };
    // glide each voice to its new note, one after another, so a chord change unfolds instead of jumping
    m.voice = function (force) {
      const notes = this.notesFor(this.deg), gl = this.v('glide'), t = now();
      if (!force && notes.every((n, i) => n === this.chord[i])) return;
      this.chord = notes;
      notes.forEach((n, i) => { const v = V[i], f = mtof(n), at = t + (force ? 0 : i * gl * 0.18), tc = force ? 0.02 : gl / 3 + 0.01; v.midi = n;
        for (const o of [v.tri, v.saw]) { o.frequency.cancelScheduledValues(at); o.frequency.setTargetAtTime(f, at, tc); } });
      const sf = mtof(notes[0] - 12); sub.frequency.cancelScheduledValues(t); sub.frequency.setTargetAtTime(sf, t, force ? 0.02 : gl / 3 + 0.01);
      E.at(t, () => this.ui?.chord?.());
    };
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true, apply: () => m.voice() });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true, apply: () => m.voice() });
    m.p('follow', { label: 'Harmony', steps: ['SONG', 'OWN', 'NOTE', 'HOLD', 'BREAKS'], def: 0, small: true, apply: () => { if (m.params.follow.choice !== 'HOLD') m.voice(); } });
    m.p('voicing', { label: 'Voicing', steps: VNAMES, def: 0, apply: () => m.voice() });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4], def: 0.5, apply: () => m.voice() });
    m.p('color', { label: 'Colour', def: 0.3, fmt: v => v < 0.5 ? 'tri ' + pct(1 - v) : 'saw ' + pct(v), apply: colour });
    m.p('beat', { label: 'Beating', def: 0.35, fmt: v => Math.round(v * 14) + 'c', apply: detunes });
    m.p('drift', { label: 'Drift', def: 0.3, fmt: pct });
    m.p('breath', { label: 'Breathe', def: 0.45, fmt: pct });
    m.p('rate', { label: 'Breath Rate', min: 0.01, max: 0.4, curve: 'exp', def: 0.35, fmt: v => (1 / v).toFixed(1) + 's' });
    m.p('tone', { label: 'Tone', min: 150, max: 4000, curve: 'exp', def: 0.45, fmt: hz, apply: v => { smooth(lpf.frequency, v, 0.2); smooth(airBP.frequency, v * 0.8, 0.2); } });
    m.p('air', { label: 'Air', def: 0.12, fmt: pct, apply: v => smooth(airG.gain, v * v * 0.25, 0.2) });
    m.p('sub', { label: 'Sub', def: 0.25, fmt: pct, apply: v => smooth(subG.gain, v * 0.28, 0.2) });
    m.p('glide', { label: 'Glide', min: 0.1, max: 8, curve: 'exp', def: 0.5, fmt: secs });
    m.p('spread', { label: 'Width', def: 0.6, fmt: pct, apply: panAll });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, apply: v => smooth(out.gain, v * 0.75, 0.1) });

    // control rate: follow the song's chord, breathe each voice, wander the tuning (about ten times a second)
    m.tick = function (t0, horizon) {
      if (t0 - this.lastTick < 0.1) return;
      const dt = Math.min(0.5, t0 - (this.lastTick || t0)); this.lastTick = t0;
      const fol = this.params.follow.choice;
      // HOLD: a pedal point, the drone keeps its chord while the song moves on. BREAKS: follow the song, but hold through
      // breakdowns, bridges and the outro, so the drone is the one thing that stays still when the band drops out
      const sec = fol === 'BREAKS' && typeof Song !== 'undefined' && Song.on ? Song.sections?.[Song.cur] : null;
      if (fol !== 'HOLD' && !(sec && ['break', 'bridge', 'outro'].includes(sec.role))) {
        const deg = (fol === 'SONG' || fol === 'BREAKS') && E.running && E.harmony.length ? E.chordAt(E.step) : 0;
        if (deg !== this.deg) { this.deg = deg; this.voice(); }
      }
      const br = this.v('breath'), rate = this.v('rate'), dr = this.v('drift'), at = horizon;
      V.forEach((v, i) => {
        v.ph += TAU * rate * dt * (0.7 + i * 0.17); // each voice breathes at its own speed, so they pass through each other
        v.env = 1 - br * 0.5 * (1 + Math.sin(v.ph));
        v.vca.gain.setTargetAtTime(0.2 * v.env, at, 0.15);
        if (Math.random() < dt * 0.6) v.dTarget = (Math.random() * 2 - 1) * dr * 18; // a new place to wander to every second or two
        v.drift += (v.dTarget - v.drift) * Math.min(1, dt * 0.5);
      });
      if (dr > 0.01 || this._dr) { detunes(); this._dr = dr > 0.01; }
      breath.offset.setTargetAtTime(Math.sin(V[0].ph), at, 0.15);
    };
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') { this.noteRoot = e.midi; if (this.params.follow.choice === 'NOTE') this.voice(); } }, 'a played note becomes the root of the chord (Harmony NOTE)');
    m.inEvent('NEXT', function () { const i = VNAMES.indexOf(this.params.voicing.choice); this.params.voicing.setNorm(((i + 1) % VNAMES.length) / (VNAMES.length - 1)); }, 'trigger: next voicing');
    m.inAudio('TONE', toneCV, 'tone CV: opens the low-pass'); m.ins.TONE.jt = 'cv';
    m.outAudio('OUT', out, 'the drone (stereo)');
    m.outAudio('BREATH', breath, 'the first voice\'s swell as CV (-1..1)', true);
    m.layout = [{ custom: 'mantle' }, { k: ['voicing', 'oct', 'color', 'beat', 'drift', 'breath', 'rate', 'tone', 'air', 'sub', 'glide', 'spread', 'level', 'root', 'scale', 'follow'], cls: 'kgrid grid8' }];
    colour(); panAll(); detunes(); m.voice(true);
    return m;
  }
  Mods.TYPES.Mantle = { label: 'Mantle drone', desc: 'four-voice drone: a chord Voicing (OPEN TRIAD SUS CLUSTER OCTAVES NINTH) on the key, the song chords or a played NOTE, or HOLD its chord as a pedal point (BREAKS: only in breakdowns, bridges and the outro); each voice blends triangle and saw (Colour), beats against itself (Beating), wanders in pitch (Drift) and breathes in and out at its own speed (Breathe, Breath Rate); chord changes Glide voice by voice; Tone low-pass, Air noise, Sub sine, Width; NOTE and NEXT in, TONE CV in, OUT and BREATH CV out', prefix: 'mantle', make: id => MantleMod(id) };

  // panel: four slow horizontal bands, one per voice, their thickness the swell and their height the pitch
  UI.customs.mantle = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, label = '';
    const names = n => DSP.NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
    m.ui = Object.assign(m.ui || {}, { chord: () => { label = m.chord.map(names).join(' · '); } });
    m.ui.chord();
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 78);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const lo = Math.min(...m.chord) - 2, hi = Math.max(...m.chord) + 2, t = performance.now() / 1000;
      m.voices.forEach((v, i) => {
        const y = H - 8 - (v.midi - lo) / Math.max(1, hi - lo) * (H - 22), th = 2 + v.env * 9;
        g.fillStyle = ['#b9a4ea', '#8fb3d9', '#c9a6c4', '#9fc4b4'][i];
        g.globalAlpha = 0.35 + v.env * 0.5; g.beginPath();
        for (let x = 0; x <= w; x += 6) { const yy = y + Math.sin(x * 0.03 + t * (0.4 + i * 0.13) + v.ph) * (1 + v.drift * 0.1); x ? g.lineTo(x, yy - th / 2) : g.moveTo(x, yy - th / 2); }
        for (let x = w; x >= 0; x -= 6) { const yy = y + Math.sin(x * 0.03 + t * (0.4 + i * 0.13) + v.ph) * (1 + v.drift * 0.1); g.lineTo(x, yy + th / 2); }
        g.closePath(); g.fill();
      });
      g.globalAlpha = 1; g.fillStyle = '#e6defa'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.voicing.choice} · ${label}`, 4, 10);
    });
  };
  return { MantleMod, VOICINGS: VNAMES };
})();
