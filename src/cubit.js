// cubit.js — daily-run module (2026-12-09): Cubit, an 8-bit wavetable oscillator and modulator inspired by the news
// of ALM's Bits Happen (Nov 2026: an analogue VCO clocking through 512 stored 8-bit waveforms arranged as an 8×8×8
// cube, with bit-tap trigger outputs). Cubit holds its own 512 waves, made here: X picks a family (ramp, triangle,
// pulse, stairs, sine, organ, bumps, random), Y bends that family's shape, and Z lowers the resolution, from smooth
// 32 levels down to 4 chunky steps. It runs two ways:
//   VOICE: a pitched oscillator played by NOTE, with a sub-octave square, a built-in envelope and a Tone low-pass that
//          is always on, so the 8-bit steps come out warm instead of fizzing (no grating high end, no bells).
//   SLOW:  the clock walks through the 32 samples of the wave. CV out is the wave; NOTE out turns each new level into a
//          note of the scale; BIT1-3 fire a trigger when bits 7, 6 and 5 of the 8-bit sample switch on, so one wave
//          becomes three interlocked rhythms, and ALL plays them on three drum sounds of your choice (never the cowbell).
'use strict';
const Cubit = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const N = 32, FAM = ['RAMP', 'TRI', 'PULSE', 'STAIRS', 'SINE', 'ORGAN', 'BUMPS', 'RANDOM'], RES = [32, 24, 16, 12, 10, 8, 6, 4];
  const DRUMS = ['RS', 'CP', 'CH', 'LT', 'HT', 'SD', 'OH', 'BD']; // no cowbell, on purpose
  const RATES = ['1/4', '1/2', '1', '2'];
  // a seeded random so the RANDOM family is the same wave every time
  const seeded = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const cache = new Map(), pw = new Map();
  // one cycle as 32 unsigned 8-bit values (0..255)
  function wave(x, y, z) {
    const key = x * 64 + y * 8 + z; if (cache.has(key)) return cache.get(key);
    const u = y / 7, f = [];
    for (let i = 0; i < N; i++) {
      const p = i / N; let v;
      switch (FAM[x]) {
        case 'RAMP': v = Math.pow(p, 0.4 + u * 2.4) * 2 - 1; break;
        case 'TRI': { const k = 0.1 + u * 0.8; v = p < k ? p / k * 2 - 1 : 1 - (p - k) / (1 - k) * 2; break; }
        case 'PULSE': v = p < 0.08 + u * 0.42 ? 1 : -1; break;
        case 'STAIRS': { const n = 2 + y; v = Math.floor(p * n) / (n - 1) * 2 - 1; break; }
        case 'SINE': v = Math.sin(2 * Math.PI * p) * (1 - u * 0.5) + Math.sin(4 * Math.PI * p) * u * 0.5; break;
        case 'ORGAN': v = (Math.sin(2 * Math.PI * p) + Math.sin(4 * Math.PI * p) * (0.2 + u * 0.4) + Math.sin(6 * Math.PI * p) * u * 0.35) / (1.2 + u * 0.75); break;
        case 'BUMPS': v = Math.sin(Math.PI * ((p * (1 + y)) % 1)) * 2 - 1; break;
        default: { const r = seeded(1 + y * 977); let a = 0; for (let j = 0; j <= i; j++) a = r(); v = a * 2 - 1; }
      }
      const lv = RES[z], q = Math.round((clamp(v, -1, 1) * 0.5 + 0.5) * (lv - 1)) / (lv - 1);
      f.push(Math.round(q * 255));
    }
    cache.set(key, f); return f;
  }
  // the band-limited PeriodicWave of a cube cell (24 harmonics: the stepped corners stay soft)
  function periodic(x, y, z) {
    const key = x * 64 + y * 8 + z; if (pw.has(key)) return pw.get(key);
    const w = fromSteps(wave(x, y, z)); pw.set(key, w); return w;
  }
  function fromSteps(f) {
    const H = 24, re = new Float32Array(H + 1), im = new Float32Array(H + 1);
    for (let k = 1; k <= H; k++) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const s = (f[i] - 127.5) / 127.5, ph = 2 * Math.PI * k * (i + 0.5) / N; a += s * Math.cos(ph); b += s * Math.sin(ph); } re[k] = 2 * a / N / (1 + k * 0.04); im[k] = 2 * b / N / (1 + k * 0.04); }
    return ctx.createPeriodicWave(re, im);
  }

  function CubitMod(id) {
    const m = new M(id, { name: 'Cubit', sub: '8-bit wave cube · voice or slow · bit taps', width: 400, stripe: '#c8d86a', family: 'voice' });
    const o = ctx.createOscillator(), sub = ctx.createOscillator(), subG = ctx.createGain(), tone = ctx.createBiquadFilter(), vca = ctx.createGain(), out = ctx.createGain(), tap = ctx.createAnalyser();
    const cv = ctx.createConstantSource(); cv.offset.value = 0; cv.start();
    sub.type = 'square'; subG.gain.value = 0; vca.gain.value = 0; out.gain.value = 0.5; tone.type = 'lowpass'; tone.Q.value = 0.5; tap.fftSize = 512;
    o.connect(tone); sub.connect(subG); subG.connect(tone); tone.connect(vca); vca.connect(out); out.connect(tap);
    o.start(); sub.start();
    m.tap = tap; m.last = 57; m.i = -1; m.acc = 0; m.prev = 0; m.pos = -1; m.f0 = 110; m.on = false;
    const cell = () => [m.params.x.value, m.params.y.value, m.params.z.value];
    const setWave = () => { if (!m.params.z) return; const [x, y, z] = cell(); o.setPeriodicWave(periodic(x, y, z)); m.wave = wave(x, y, z); m.drawn = false; m.ui?.wave?.(); };
    // a hand-drawn wave (from the panel) becomes the oscillator too
    m.useDrawn = () => { if (m.wave) o.setPeriodicWave(fromSteps(m.wave)); };
    const slow = () => m.params.mode?.choice === 'SLOW';
    // the oscillator only runs (and costs CPU) in VOICE mode
    const run = on => { if (on === m.on) return; m.on = on; o.frequency.setValueAtTime(on ? m.f0 : 0, now()); sub.frequency.setValueAtTime(on ? m.f0 / 2 : 0, now()); if (!on) vca.gain.setTargetAtTime(0, now(), 0.02); };
    m.p('mode', { label: 'Mode', steps: ['VOICE', 'SLOW'], def: 0, apply: v => run(v === 0) });
    m.p('x', { label: 'X family', steps: [0, 1, 2, 3, 4, 5, 6, 7], def: 1 / 7, fmt: v => FAM[v], apply: setWave });
    m.p('y', { label: 'Y shape', steps: [0, 1, 2, 3, 4, 5, 6, 7], def: 3 / 7, apply: setWave });
    m.p('z', { label: 'Z bits', steps: [0, 1, 2, 3, 4, 5, 6, 7], def: 2 / 7, fmt: v => RES[v] + ' lv', apply: setWave });
    m.p('sub', { label: 'Sub', def: 0.2, fmt: pct, apply: v => subG.gain.setTargetAtTime(v * 0.35, now(), 0.03) });
    m.p('tone', { label: 'Tone', min: 300, max: 6000, curve: 'exp', def: 0.45, fmt: v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k', apply: v => tone.frequency.setTargetAtTime(v, now(), 0.03) });
    m.p('decay', { label: 'Decay', min: 0.05, max: 2.5, curve: 'exp', def: 0.35, fmt: secs });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1], def: 2 / 3 });
    m.p('rate', { label: 'Slow rate', steps: RATES, def: 1 / 3, fmt: v => RATES[v] + ' smp/16th' });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('range', { label: 'Range', steps: [3, 5, 7, 10, 14], def: 0.5, small: true, fmt: v => v + ' deg' });
    m.p('d1', { label: 'Bit 7 drum', steps: DRUMS, def: 2 / 7, small: true });
    m.p('d2', { label: 'Bit 6 drum', steps: DRUMS, def: 0, small: true });
    m.p('d3', { label: 'Bit 5 drum', steps: DRUMS, def: 3 / 7, small: true });
    m.p('chance', { label: 'Bit chance', def: 1, fmt: pct, small: true });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 0.8, now(), 0.03) });
    m.note = function (e) {
      if (slow()) return; const t = Math.max(e.time, now() + 0.003), f = mtof(e.midi + 12 * this.params.oct.choice); this.last = e.midi; this.f0 = f;
      o.frequency.setValueAtTime(f, t); sub.frequency.setValueAtTime(f / 2, t);
      const pk = 0.5 * (0.5 + (e.vel ?? 0.8) * 0.5), d = this.v('decay');
      vca.gain.cancelScheduledValues(t); vca.gain.setTargetAtTime(pk, t, 0.003); vca.gain.setTargetAtTime(0, t + Math.max(0.02, Math.min(e.dur || 0.15, d)), d / 3);
    };
    // SLOW mode: one sample of the wave per step, CV, a scale note on every new level, and three bit-tap rhythms
    m.step = function (t, dur) {
      this.i = (this.i + 1) % N; const v = this.wave[this.i], pv = this.prev; this.prev = v;
      cv.offset.setValueAtTime(v / 127.5 - 1, t);
      E.at(t, () => this.ui?.hit?.(this.i));
      if (v !== pv) {
        const deg = Math.round(v / 255 * (this.params.range.choice - 1)) + (E.harmony.length ? E.chordAt(Math.max(0, this.pos)) : 0);
        this.emit('NOTE', { kind: 'note', time: t, midi: 48 + this.v('root') + DSP.degreeToSemi(this.params.scale.choice, deg), dur: dur * 0.8, vel: 0.6 + v / 255 * 0.3 });
      }
      [7, 6, 5].forEach((b, k) => { if ((v >> b & 1) && !(pv >> b & 1) && Math.random() < this.v('chance')) { const vel = 0.85 - k * 0.12; this.emit('BIT' + (k + 1), { kind: 'trig', time: t, vel }); this.emit('ALL', { kind: 'trig', time: t, vel, inst: this.params['d' + (k + 1)].choice }); } });
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); if (!slow()) return;
      const r = [0.25, 0.5, 1, 2][this.params.rate.value], sd = e.dur || E.sixteenth();
      this.acc += r; const n = Math.floor(this.acc); this.acc -= n;
      for (let j = 0; j < n; j++) this.step(e.time + j * sd / n, sd / Math.max(1, n));
    }, 'clock in (16ths): walks the wave in SLOW mode');
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last, dur: 0.15 }); }, 'note in (VOICE mode)');
    m.inEvent('NEXT', function () { const p = this.params.y; p.setNorm(((p.value + 1) % 8) / 7); }, 'trigger: next Y shape');
    m.inEvent('RST', function () { this.i = -1; this.acc = 0; }, 'restart the wave');
    m.outAudio('OUT', out, 'the oscillator (VOICE mode)');
    m.outAudio('CV', cv, 'the wave as slow CV (SLOW mode, -1..1)', true);
    m.outEvent('NOTE', 'a scale note on every new level (SLOW mode)');
    m.outEvent('BIT1', 'trigger when bit 7 switches on'); m.outEvent('BIT2', 'trigger when bit 6 switches on'); m.outEvent('BIT3', 'trigger when bit 5 switches on');
    m.outEvent('ALL', 'the three bit taps as hits on the chosen drums');
    m.layout = [{ custom: 'cubit' }, { k: ['mode', 'x', 'y', 'z', 'sub', 'tone', 'decay', 'oct', 'rate', 'range', 'root', 'scale', 'd1', 'd2', 'd3', 'chance', 'level'], cls: 'kgrid grid8' }];
    setWave(); run(true);
    return m;
  }
  Mods.TYPES.Cubit = { label: 'Cubit 8-bit wave cube', desc: 'an 8×8×8 cube of 8-bit single-cycle waves: X family (RAMP TRI PULSE STAIRS SINE ORGAN BUMPS RANDOM), Y shape, Z bits (32 down to 4 levels). VOICE: NOTE plays it with Sub, Tone low-pass and Decay. SLOW: CLK walks the 32 samples (Slow rate); CV out, NOTE out (each new level as a scale note within Range), BIT1-3 triggers when bits 7/6/5 switch on, ALL plays them on three drums, each tap firing with Bit chance. NEXT steps Y, RST restarts', prefix: 'cubit', make: id => CubitMod(id) };

  // panel: the 32 steps of the current wave as 8-bit bars with the bit taps shown as dots, plus the cube position
  UI.customs.cubit = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, cur = -1, glow = 0;
    m.ui = Object.assign(m.ui || {}, { hit: i => { cur = i; glow = 1; }, wave: () => {} });
    // draw your own wave: drag across the bars (it stays until a cube knob moves)
    c.title = 'drag to draw your own wave'; c.style.cursor = 'crosshair';
    let drawing = false, lastI = -1;
    const paint = ev => {
      const r = c.getBoundingClientRect(), i = Math.floor(clamp((ev.clientX - r.left - 4) / (r.width - 8), 0, 0.999) * N), v = Math.round(clamp(1 - (ev.clientY - r.top - 14) / (r.height - 28), 0, 1) * 255);
      if (!m.wave) return; m.wave = m.wave.slice(); const a = lastI < 0 ? i : lastI; for (let k = Math.min(a, i); k <= Math.max(a, i); k++) m.wave[k] = v; lastI = i; m.drawn = true;
    };
    c.addEventListener('pointerdown', ev => { drawing = true; lastI = -1; c.setPointerCapture(ev.pointerId); paint(ev); });
    c.addEventListener('pointermove', ev => { if (drawing) paint(ev); });
    c.addEventListener('pointerup', () => { if (!drawing) return; drawing = false; m.useDrawn?.(); });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 78);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const bw = (w - 8) / N, top = 14, hh = H - top - 14, f = m.wave || [];
      f.forEach((v, i) => { const bh = Math.max(1, v / 255 * hh), lit = i === cur && m.params.mode.choice === 'SLOW';
        g.fillStyle = lit ? `rgba(240,250,190,${0.6 + glow * 0.4})` : '#c8d86a99'; g.fillRect(4 + i * bw + 1, top + hh - bh, bw - 2, bh);
        [7, 6, 5].forEach((b, k) => { if (v >> b & 1) { g.fillStyle = ['#ffb35a', '#8fd0ff', '#e7a6ff'][k]; g.fillRect(4 + i * bw + bw / 2 - 1, H - 11 + k * 3, 2, 2); } }); });
      g.fillStyle = '#eef5c8'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(m.drawn ? `${m.params.mode.choice} · your drawn wave` : `${m.params.mode.choice} · ${FAM[m.params.x.value]} y${m.params.y.value} · ${RES[m.params.z.value]} levels`, 4, 10);
      glow *= 0.85;
    });
  };
  return { CubitMod, FAM, DRUMS };
})();
