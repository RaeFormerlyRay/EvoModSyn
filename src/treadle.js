// treadle.js — daily-run module (2026-12-14): Treadle, a filter (and gate) pumped by clock-synced trigger patterns,
// inspired by ORB's PCF in the VCV Library (Dec 2026: a pattern-controlled filter driven by 55 clock-synced trigger
// patterns). Put it on a pad, chord or drone and pick a pattern: on every hit of the pattern an envelope (Attack,
// Decay) opens the filter above Base by Depth octaves, and in GATE mode also opens the volume from Floor, so a held
// sound turns into a rhythm: four-to-the-floor pumps, off-beat stabs, gallops, tresillos, a trance gate, dotted eighths,
// or a fresh RANDOM pattern each bar. Shift rotates the pattern; Accent makes the downbeats open further. Resonance is
// capped so it never whistles, and the envelope is scheduled on the audio clock (no extra nodes, no CPU at rest).
'use strict';
const Treadle = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const ms = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const PATS = {
    FOUR: 'x...x...x...x...', OFFBEAT: '..x...x...x...x.', EIGHTHS: 'x.x.x.x.x.x.x.x.', SIXTEENS: 'xxxxxxxxxxxxxxxx',
    GALLOP: 'x.xxx.xxx.xxx.xx', TRESILLO: 'x..x..x.x..x..x.', CLAVE: 'x..x..x...x.x...', TRANCE: 'x.xx.xx.x.xx.xx.',
    DOTTED: 'x..x..x..x..x..x', SYNC: 'x..x..x...x..x..', BROKEN: 'x...x.x..x..x...', HALF: 'x.......x.......', RANDOM: '', KICK: ''
  };
  const NAMES = Object.keys(PATS);

  function TreadleMod(id) {
    const m = new M(id, { name: 'Treadle', sub: 'pattern-pumped filter · gate', width: 400, stripe: '#9ad06a', family: 'fx' });
    const inp = ctx.createGain(), f = ctx.createBiquadFilter(), vca = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), out = ctx.createGain(), tap = ctx.createAnalyser();
    const env = ctx.createConstantSource(); env.offset.value = 0; env.start();
    f.type = 'lowpass'; vca.gain.value = 1; tap.fftSize = 512;
    inp.connect(f); f.connect(vca); vca.connect(wet); inp.connect(dry); wet.connect(out); dry.connect(out); out.connect(tap);
    m.tap = tap; m.pos = -1; m.cur = -1; m.rnd = ''; m.hits = 0;
    // KICK reads the drum machine's own kick row: the sound ducks under every kick and swells back (sidechain pumping)
    const kickRow = () => { const r = E.mods.drums?.pat?.[0]; return r && r.some(v => v) ? r.map(v => v ? 'x' : '.').join('') : PATS.FOUR; };
    const pattern = () => { const n = m.params.pat?.choice || 'FOUR'; return n === 'RANDOM' ? m.rnd : n === 'KICK' ? kickRow() : PATS[n]; };
    const duck = () => m.params.pat?.choice === 'KICK';
    const mode = () => m.params.mode?.choice || 'FILTER';
    const rest = t => { // where the filter and gate sit between hits
      const T = t ?? now(), md = mode(), dk = duck(), open = clamp(m.v('base') * Math.pow(2, m.v('depth')), 40, 16000);
      f.frequency.cancelScheduledValues(T); f.frequency.setTargetAtTime(md === 'GATE' ? 16000 : dk ? open : m.v('base'), T, 0.03);
      vca.gain.cancelScheduledValues(T); vca.gain.setTargetAtTime(md === 'FILTER' || dk ? 1 : m.v('floor'), T, 0.03);
    };
    m.p('pat', { label: 'Pattern', steps: NAMES, def: 1 / (NAMES.length - 1), apply: () => rest() });
    m.p('shift', { label: 'Shift', steps: [...Array(16).keys()], def: 0 });
    m.p('mode', { label: 'Mode', steps: ['FILTER', 'GATE', 'BOTH'], def: 0, apply: () => rest() });
    m.p('type', { label: 'Type', steps: ['LP', 'BP'], def: 0, apply: v => { f.type = v ? 'bandpass' : 'lowpass'; } });
    m.p('base', { label: 'Base', min: 80, max: 4000, curve: 'exp', def: 0.35, fmt: hz, apply: () => rest() });
    m.p('depth', { label: 'Depth', min: 0, max: 5, def: 0.55, fmt: v => v.toFixed(1) + ' oct' });
    m.p('res', { label: 'Resonance', min: 0.5, max: 6, def: 0.25, fmt: v => 'Q ' + v.toFixed(1), apply: v => f.Q.setTargetAtTime(v, now(), 0.05) });
    m.p('attack', { label: 'Attack', min: 0.002, max: 0.08, curve: 'exp', def: 0.2, fmt: ms });
    m.p('decay', { label: 'Decay', min: 0.03, max: 0.8, curve: 'exp', def: 0.4, fmt: ms });
    m.p('accent', { label: 'Accent', def: 0.4, fmt: pct });
    m.p('floor', { label: 'Floor', def: 0.15, fmt: pct, apply: () => rest() });
    m.p('mix', { label: 'Mix', def: 1, fmt: pct, apply: v => { dry.gain.setTargetAtTime(Math.cos(v * Math.PI / 2), now(), 0.03); wet.gain.setTargetAtTime(Math.sin(v * Math.PI / 2), now(), 0.03); } });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 1.15, now(), 0.03) });
    // one hit of the pattern: the envelope opens the filter (and the gate) and falls back
    m.fire = function (t, vel = 1) {
      const T = Math.max(t, now() + 0.002), a = this.v('attack'), d = this.v('decay'), md = mode(), b = this.v('base');
      const top = clamp(b * Math.pow(2, this.v('depth') * vel), 40, 16000);
      const [lo, hi] = duck() ? [top, b] : [b, top], fl = this.v('floor'), [g0, g1] = duck() ? [fl, 1] : [1, fl]; // KICK: dip on the hit, swell back
      if (md !== 'GATE') { f.frequency.cancelScheduledValues(T); f.frequency.setTargetAtTime(hi, T, a / 3); f.frequency.setTargetAtTime(lo, T + a, d / 3); }
      if (md !== 'FILTER') { vca.gain.cancelScheduledValues(T); vca.gain.setTargetAtTime(g0, T, Math.max(0.002, a / 3)); vca.gain.setTargetAtTime(g1, T + a, d / 3); }
      env.offset.cancelScheduledValues(T); env.offset.setTargetAtTime(vel, T, a / 3); env.offset.setTargetAtTime(0, T + a, d / 3);
      this.emit('TRIG', { kind: 'trig', time: T, vel }); this.hits++;
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const i = ((this.pos % 16) + 16) % 16;
      if (i === 0 && this.params.pat.choice === 'RANDOM') { let s = ''; for (let k = 0; k < 16; k++) s += (k % 4 === 0 ? Math.random() < 0.8 : Math.random() < 0.3) ? 'x' : '.'; this.rnd = s; }
      const p = pattern(), j = (i - this.params.shift.choice + 16) % 16; this.cur = i;
      E.at(e.time, () => this.ui?.step?.(i));
      if (p[j] === 'x') { const acc = this.v('accent'), vel = i % 4 === 0 ? 1 : 1 - acc * 0.5; this.fire(e.time, vel); }
    }, 'clock in (16ths): steps the pattern');
    m.inEvent('TRIG', function (e) { this.fire(e.time ?? now(), e.vel ?? 1); }, 'trigger: one extra hit of the envelope');
    m.inAudio('IN', inp, 'audio in');
    m.outAudio('OUT', out, 'the pumped sound');
    m.outAudio('ENV', env, 'the envelope as CV (0..1)', true);
    m.outEvent('TRIG', 'a trigger on every pattern hit');
    m.pattern = pattern;
    m.layout = [{ custom: 'treadle' }, { k: ['pat', 'shift', 'mode', 'type', 'base', 'depth', 'res', 'attack', 'decay', 'accent', 'floor', 'mix', 'level'], cls: 'kgrid six' }];
    rest();
    return m;
  }
  Mods.TYPES.Treadle = { label: 'Treadle pattern filter', desc: 'a filter (and gate) pumped by a clock-synced Pattern: FOUR OFFBEAT EIGHTHS SIXTEENS GALLOP TRESILLO CLAVE TRANCE DOTTED SYNC BROKEN HALF, RANDOM (new each bar) or KICK (the drum machine\'s kick row, inverted: the sound ducks on each kick and swells back, like sidechain pumping), rotated by Shift. Every hit opens an envelope (Attack, Decay): FILTER mode lifts the cutoff from Base by Depth octaves (LP or BP, Resonance capped), GATE opens the volume from Floor (a trance gate), BOTH does both; Accent opens downbeats further. In: IN audio, CLK, TRIG. Out: OUT, ENV (CV), TRIG', prefix: 'treadle', make: id => TreadleMod(id) };

  // panel: the 16 steps of the pattern (shifted), the playing step lit, and the envelope shape
  UI.customs.treadle = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, cur = -1, glow = 0;
    m.ui = Object.assign(m.ui || {}, { step: i => { cur = i; const p = m.pattern(), j = (i - m.params.shift.choice + 16) % 16; if (p[j] === 'x') glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 66);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const p = m.pattern() || '................', sh = m.params.shift.choice, cw = (w - 8) / 16;
      for (let i = 0; i < 16; i++) {
        const on = p[(i - sh + 16) % 16] === 'x', x = 4 + i * cw, lit = i === cur;
        g.fillStyle = on ? (lit ? `rgba(220,255,180,${0.7 + glow * 0.3})` : (i % 4 === 0 ? '#9ad06add' : '#9ad06a88')) : (lit ? '#ffffff33' : '#ffffff12');
        g.fillRect(x + 1, 16, cw - 2, 18);
      }
      // envelope sketch: attack then decay, relative to one 16th
      const a = m.v('attack'), d = m.v('decay'), sd = E.sixteenth(), span = Math.max(sd * 4, a + d * 2), X = t => 4 + t / span * (w - 8), base = H - 6, top = 42;
      g.strokeStyle = '#cfeeb0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(0), base); g.lineTo(X(a), top);
      for (let k = 1; k <= 20; k++) { const t = a + (span - a) * k / 20; g.lineTo(X(t), base - (base - top) * Math.exp(-(t - a) / (d / 3))); }
      g.stroke();
      g.fillStyle = '#eef8e4'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.pat.choice}${sh ? ' +' + sh : ''} · ${m.params.mode.choice} · ${m.params.type.choice} · ${m.v('depth').toFixed(1)} oct`, 4, 11);
      glow *= 0.85;
    });
  };
  return { TreadleMod, PATS, NAMES };
})();
