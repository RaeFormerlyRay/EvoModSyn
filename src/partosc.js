// partosc.js: the workshop's oscillators: VCO, Wavetable, Additive and FM Osc. Each type is a circuit or a method of its own.
// Where the ideas and the open code come from (all permissive licences, noted in docs/WORKSHOP.md): the smoothed corners
// follow Mutable Instruments Plaits as ported in DaisySP (MIT), as do VOSIM and the formant oscillator; the supersaw follows
// Adam Szabo's measurements of the JP-8000; the timbre circuit is Esqueda et al. on the Buchla 259 (DAFx-17); phase
// distortion follows the Casio CZ patents; vector phaseshaping is Kleimola, Lazzarini, Timoney and Välimäki (DAFx-11).
'use strict';
(() => {
  const { F, pct, bip, exp, steps, VOICES } = Parts, OCT = steps('Octave', ['-3', '-2', '-1', '0', '1', '2'], 3, { vals: [-36, -24, -12, 0, 12, 24], small: true });
  const TUNE = { label: 'Tune', min: -12, max: 12, def: 0.5, fmt: F.semi, small: true }, FINE = { label: 'Fine', min: -60, max: 60, def: 0.5, fmt: F.cents, small: true }, GLIDE = { label: 'Glide', def: 0, fmt: F.pct, small: true };
  const NOTE = ['NOTE', 'note', 'notes from a sequencer: sets the pitch'], VOCT = ['VOCT', 'cv', 'pitch voltage: 1.0 is three octaves, added to the note'];

  // ======================= VCO =======================
  Parts.add('VCO', {
    label: 'VCO oscillator (Moog, MS-20, Jupiter, Prophet and more)', name: 'VCO', sub: 'voltage controlled oscillator', family: 'voice', width: 392, cols: 7, fast: ['pw', 'fm', 'wave'],
    desc: 'a plain oscillator, the start of a sound built from nothing. Types model classic oscillators: LADDER 70 (Moog), PATCH 78 (MS-20), JOVE 81 (Jupiter-8), FIVE 78 (Prophet-5), SEMI 71 (ARP 2600), DCO 82 (Juno), SILVER 82 (TB-303), GRAND 77 (CS-80), CASE 69 (EMS), EASEL 73 (Buchla), SWARM 96 (supersaw), FAULT (dying circuit). Wave goes sine-triangle-saw-pulse; Color is the type\'s own trait; Age is drift. FM is linear and through zero, EXP exponential, SYNC is HARD, SOFT or FLIP, PWM, and gates REV (runs the wave backwards) and HOLD (freezes it). Outs OUT (goes to a filter), SAW, PULSE, SINE, SUB',
    ins: [NOTE, VOCT, ['FM', 'audio', 'linear FM, through zero: the wave runs backwards when the voltage is strong enough'], ['EXP', 'audio', 'exponential FM'], ['SYNC', 'audio', 'restarts (or turns round) the wave every time this signal rises through zero'], ['PWM', 'cv', 'pulse width, at audio rate if you like'], ['REV', 'gate', 'while high the wave runs backwards'], ['HOLD', 'gate', 'while high the wave stands still: it becomes a voltage']],
    outs: [['OUT', 'audio', 'the wave chosen by Wave, with the sub'], ['SAW', 'audio', 'saw'], ['PULSE', 'audio', 'pulse'], ['SINE', 'audio', 'sine, or the triangle on machines that have no sine'], ['SUB', 'audio', 'square an octave down']],
    knobs: [['oct', OCT], ['wave', { label: 'Wave', def: 2 / 3, fmt: v => ['SINE', 'TRI', 'SAW', 'PULSE'][Math.round(v * 3)] }], ['color', pct('Color', 0.3)], ['pw', { label: 'Width', min: 0.03, max: 0.97, def: 0.5, fmt: F.pct }], ['fm', pct('FM', 0.3)], ['xfm', bip('Exp FM', 0.6)], ['sub', pct('Sub', 0)],
      ['tune', TUNE], ['fine', FINE], ['age', pct('Age', 0.2, { small: true })], ['glide', GLIDE], ['sync', steps('Sync', ['HARD', 'SOFT', 'FLIP'], 0, { small: true })], ['voices', VOICES], ['level', pct('Level', 0.8, { small: true })]],
    types: [
      { name: 'LADDER 70 · after Moog', style: 'moog', sub: 'fat, rounded saw', labels: { color: 'Shark' } }, { name: 'PATCH 78 · after Korg MS-20', style: 'ms', sub: 'raw, bent saw', labels: { color: 'Ring' } }, { name: 'JOVE 81 · after Jupiter-8', style: 'jove', sub: 'clean with cross mod', labels: { color: 'Cross mod' } },
      { name: 'FIVE 78 · after Prophet-5', style: 'five', sub: 'Curtis chip, poly mod', labels: { color: 'Poly mod' } }, { name: 'SEMI 71 · after ARP 2600', style: 'arp', sub: 'slewed edges', labels: { color: 'Slew' } }, { name: 'DCO 82 · after Juno-106', style: 'juno', sub: 'steady, moving pulse', labels: { color: 'Auto PWM' } },
      { name: 'SILVER 82 · after TB-303', style: 'silver', sub: 'square made from a saw', labels: { color: 'Slope' } }, { name: 'GRAND 77 · after CS-80', style: 'grand', sub: 'ribbon and vibrato', labels: { color: 'Vibrato' } }, { name: 'CASE 69 · after EMS VCS 3', style: 'ems', sub: 'waves that lean', labels: { color: 'Shape' } },
      { name: 'EASEL 73 · after Buchla', style: 'buchla', sub: 'folded sine', labels: { color: 'Timbre' } }, { name: 'SWARM 96 · after JP-8000', style: 'swarm', sub: 'seven saws', labels: { color: 'Detune' } }, { name: 'FAULT · a dying circuit', style: 'fault', sub: 'sags, sparks, slips', labels: { color: 'Fault' } }],
    core: L => class {
      constructor(c) { this.v = c.v; this.sr = c.sr; this.ph = L.hash(c.v + 1); this.m = this.t = 48; this.dir = 1; this.sq = 1; this.so = 1; this.pv = 0; this.half = 0; this.dr = new L.Wander(0.35, L.hash(c.v)); this.b = L.hash(c.v + 7); this.x = new Float64Array(5); this.sw = Array.from({ length: 7 }, (_, i) => L.hash(c.v * 7 + i + 3)); this.lp = 0; this.hp = 0; this.sag = 0; this.spark = 0; this.s2 = 0; }
      ev(p, e) { if (p === 'NOTE') { if (e.on) { this.t = e.midi; if (!this.any) { this.m = e.midi; this.any = 1; } this.sl = e.slide; } } else if (p === 'REV') this.rev = e.on; else if (p === 'HOLD') this.hold = e.on; }
      msg() { return { hz: this.hz, rev: this.dir * (this.rev ? -1 : 1) < 0 ? 1 : 0, hold: this.hold ? 1 : 0 }; }
      // the shape of the saw as phase goes 0..1, for each machine; ends decide the size of the corner
      saw(p, T, c) { switch (T) { case 0: return 1.92 * (1 - Math.exp(-(0.4 + c) * p)) / (1 - Math.exp(-(0.4 + c))) - 0.96; case 1: return 2 * p * (0.82 + 0.18 * p) - 1; case 4: return 2 * p - 1; case 6: return 2 * Math.pow(p, 0.9) - 1; case 8: { const k = 0.5 + 0.498 * c; return p < k ? 2 * p / k - 1 : 1 - 2 * (p - k) / (1 - k); } default: return 2 * p - 1; } }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, c = T > 0 && T < 4 ? Math.max(0, V.color - 0.25) / 0.75 : V.color, x = this.x, pw = P.pw, pm = pw.length > 1 ? 127 : 0, wv = P.wave, wm = wv.length > 1 ? 127 : 0, fd = P.fm, fk = fd.length > 1 ? 127 : 0, gl = V.glide > 0.005 || this.sl ? L.co(0.004 + V.glide * V.glide * 0.5) : 1, vo = I.VOCT, fm = I.FM, ex = I.EXP, sy = I.SYNC, pi = I.PWM, xf = V.xfm * Math.abs(V.xfm) * 60, steady = T === 5 ? 0.1 : T === 11 ? 3 : 1;
        const dr = this.dr.next(b - a) * V.age * V.age * 0.6 * steady + (L.hash(this.v + 20) - 0.5) * V.age * 0.16 * steady, off = (S.oct || 0) + V.tune + V.fine / 100 + dr, rv = this.rev ? -1 : 1, lv = V.level * 0.5, sub = V.sub;
        if (T === 7) { this.lf = ((this.lf || 0) + 5.4 * (b - a) / sr) % 1; } if (T === 5) { this.lf = ((this.lf || 0) + 0.7 * (b - a) / sr) % 1; } const vib = T === 7 ? L.sin(this.lf) * c * c * 0.9 : 0, apw = T === 5 ? L.sin(this.lf) * c * 0.42 : 0; let w = 0;
        if (T === 11 && L.rnd() < c * c * 0.01) this.spark = 1; if (T === 11) { this.sag += ((L.rnd() < 0.02 * c ? -L.rnd() * 9 * c : 0) - this.sag) * 0.03; }
        for (let i = a; i < b; i++) {
          this.m += (this.t - this.m) * gl; let m = this.m + off + vib + this.sag; if (vo) m += vo[i] * 36; if (ex) m += ex[i] * xf;
          const base = L.note(m) / sr; let d = base, tri2 = 0;
          if (T === 2 || T === 3) { const e = Math.min(0.45, base * (T === 2 ? 1.4983 : 2.003)); this.b += e; if (this.b >= 1) this.b -= 1; tri2 = L.tri((this.b + 0.25) % 1); d *= 1 + (T === 2 ? c * c * 3.4 * tri2 : 0); if (T === 3) d *= L.exp2(c * c * 2.6 * tri2); }
          if (fm) { const k = fd[i & fk]; d += base * fm[i] * k * k * 24; } if (this.hold) d = 0; d *= this.dir * rv; if (d > 0.45) d = 0.45; else if (d < -0.45) d = -0.45;
          const ad = Math.abs(d) + 1e-9; w = pw[i & pm] + (pi ? pi[i] * 0.5 : 0) + apw + (T === 3 ? tri2 * c * 0.3 : 0); w = w < 0.03 ? 0.03 : w > 0.97 ? 0.97 : w;
          // the corners fixed one sample late: n* is what the last sample left for this one
          let y1 = x[0], y2 = x[1], y3 = x[2], n1 = 0, n2 = 0, n3 = 0, p = this.ph + d, t = -1, before = 0;
          if (T === 11 && this.spark > 0.3) { p += L.rnd() * 0.4; this.spark *= 0.6; if (p >= 1) p -= 1; }
          if (p >= 1) { p -= 1; t = Math.min(1, p / ad); before = this.saw(1, T, c); this.half ^= 1; } else if (p < 0) { p += 1; t = Math.min(1, (1 - p) / ad); before = this.saw(0, T, c); this.half ^= 1; }
          if (sy) { const s = sy[i]; if (s > 0 && this.pv <= 0) { const u = Math.min(1, s / (s - this.pv + 1e-9)); if (S.sync === 2) this.dir = -this.dir; else if (!S.sync || p > 0.62) { before = this.saw(p, T, c); p = u * ad; t = u; } } this.pv = s; }
          this.ph = p; let saw = this.saw(p, T, c); if (t >= 0) { const j = saw - before; y1 += j * L.now(t); n1 += j * L.next(t); }
          const st = p < w ? 1 : -1; if (st !== this.sq) { const u = t >= 0 && st > 0 ? t : Math.min(1, Math.abs(p - (st > 0 && d < 0 ? w : st < 0 ? w : 0)) / ad), j = st - this.sq; y2 += j * L.now(u); n2 += j * L.next(u); this.sq = st; }
          const ss = this.half ? 1 : -1; if (ss !== this.so) { const u = t >= 0 ? t : 0.5, j = ss - this.so; y3 += j * L.now(u); n3 += j * L.next(u); this.so = ss; }
          y1 += x[3]; y2 += x[4]; x[0] = n1; x[1] = n2; x[2] = n3; x[3] = saw; x[4] = st; const osub = y3 + this.s2; this.s2 = ss; // everything one sample late, corners included
          let tri = 1 - 4 * Math.abs(p - 0.5), sin = L.sin(p - 0.25); saw = y1; let pul = y2;
          switch (T) {
            case 0: tri = tri * (1 - c * 0.5) + saw * c * 0.5; this.hp += (pul - this.hp) * 0.0016; pul -= this.hp * 0.8; break; // the Minimoog's shark-tooth wave, and pulses that droop
            case 1: { const r = pul * (this.half ? 1 : -1); saw = L.mix(saw, r * 0.8 + saw * tri * 0.6, c); sin = tri; break; }
            case 4: { const k = 1 - c * 0.93; this.lp += (saw - this.lp) * k; saw = this.lp; this.hp += (pul - this.hp) * k; pul = this.hp; sin = L.tanh(tri * 1.5) * 0.95; break; }
            case 6: { pul = L.tanh((saw + 1 - 2 * w) * (2 + (1 - c) * 26)); this.hp += (pul - this.hp) * (0.002 + c * 0.01); pul -= this.hp; sin = tri; break; }
            case 8: sin = L.sin(p < 0.5 + 0.45 * (c - 0.5) ? p * 0.5 / (0.5 + 0.45 * (c - 0.5)) - 0.25 : 0.25 + (p - 0.5 - 0.45 * (c - 0.5)) * 0.5 / (0.5 - 0.45 * (c - 0.5))); break;
            case 9: { const z = L.timbre(sin * (0.4 + c * c * 5.6)) * 0.21; this.lp += (z - this.lp) * 0.35; sin = this.lp * 1.15; tri = L.mix(tri, sin, 0.7); break; }
            case 10: { let s = saw * (1 - c * 0.45), D = c * c * 0.11 + c * 0.006; const K = [-1, -0.57, -0.18, 0.18, 0.565, 0.98]; for (let k = 0; k < 6; k++) { const e = Math.min(0.45, base * (1 + K[k] * D)); let q = this.sw[k] + e; if (q >= 1) q -= 1; this.sw[k] = q; s += L.saw(q, e) * (0.25 + c * 0.55); } this.hp += (s - this.hp) * Math.min(0.3, base * 2.2); saw = (s - this.hp) * 0.42; break; }
            case 11: { if (c > 0.05) { saw = L.asym(saw * (1 + c * 3), c * 0.9) + this.spark * L.noise(); pul *= 1 - c * 0.4 * L.rnd(); } break; }
          }
          const q = wv[i & wm] * 3, k = q | 0, f = q - k, A = k === 0 ? sin : k === 1 ? tri : k === 2 ? saw : pul, B = k === 0 ? tri : k === 1 ? saw : pul, y = k > 2 ? pul : A + (B - A) * f;
          O.OUT[i] = (y + osub * sub * 0.8) * lv; O.SAW[i] = saw * lv; O.PULSE[i] = pul * lv; O.SINE[i] = sin * lv; O.SUB[i] = osub * lv; this.hz = d * sr;
        }
      }
    },
    screen: 'vco'
  });

  // ======================= WAVETABLE =======================
  // Twenty-four tables of eight frames, written as harmonics so that every octave has a copy without anything above hearing.
  const TABLES = ['SAW→SQUARE', 'SINE→SAW', 'PULSE WIDTH', 'HARD SYNC', 'FORMANTS', 'VOWELS', 'GROWL', 'ORGAN', 'HOLLOW', 'TWO PEAKS', 'STRINGS', 'THROAT', 'OCTAVES', 'FIFTHS', 'SPECTRAL COMB', 'DIGITAL', 'BRASS', 'REED', 'SCRAPE', 'TALK BOX', 'SUB BLOOM', 'RAZOR', 'WOOD', 'CHURCH'];
  Parts.add('Wavetable', {
    label: 'Wavetable oscillator (NI Massive modes)', name: 'Wavetable', sub: 'scanning oscillator', family: 'voice', width: 446, cols: 8, fast: ['pos', 'amt'], wide: m => m.v('uni') > 0 && m.params.width.n > 0.02,
    desc: `wavetable oscillator with the modes of NI Massive and more. Table [${TABLES.join(', ')}] and Position scan the waves; Type is what Intensity does to them: SPECTRUM (takes harmonics away), BEND +/-, BEND -, BEND +, FORMANT, then SYNC, MIRROR, QUANTIZE, SELF FM, PINCH, ODD/EVEN, SMEAR. Unison to 7 with Detune, Width and Scan spread. Audio-rate inputs PM (phase), RM (ring), POS (position) take a modulation oscillator, RESET restarts the phase. Built-in modulation oscillator on MOD. Outs OUT, MOD`,
    ins: [NOTE, VOCT, ['PM', 'audio', 'phase modulation (FM), from any oscillator'], ['RM', 'audio', 'ring modulation'], ['POS', 'audio', 'position, fast enough to be modulated by a sound'], ['AMT', 'cv', 'intensity'], ['RESET', 'gate', 'restarts the wave']],
    outs: [['OUT', 'audio', 'the wave, in stereo when Unison is spread'], ['MOD', 'audio', 'the modulation oscillator: a sine that follows the pitch']],
    knobs: [['table', steps('Table', TABLES, 0)], ['pos', pct('Position', 0.2)], ['amt', pct('Intensity', 1)], ['pm', pct('Phase mod', 0)], ['rm', pct('Ring mod', 0)], ['pomod', pct('Pos mod', 0)], ['uni', steps('Unison', ['1', '2', '3', '5', '7'], 0, { vals: [1, 2, 3, 5, 7], small: false })], ['det', pct('Detune', 0.25)],
      ['width', pct('Width', 0.6, { small: true })], ['scan', pct('Scan spr', 0, { small: true })], ['modp', { label: 'Mod pitch', min: -24, max: 24, def: 0.75, fmt: F.semi, small: true }], ['oct', OCT], ['tune', TUNE], ['fine', FINE], ['voices', VOICES], ['level', pct('Level', 0.8, { small: true })]],
    types: [
      { name: 'SPECTRUM · harmonics off the top', style: 'massive', sub: 'Massive mode 1' }, { name: 'BEND +/- · both ways', style: 'massive2', sub: 'Massive mode 2', labels: { amt: 'Bend' } }, { name: 'BEND − · squeezed late', style: 'massive2', sub: 'Massive mode 3', labels: { amt: 'Bend' } }, { name: 'BEND + · squeezed early', style: 'massive2', sub: 'Massive mode 4', labels: { amt: 'Bend' } },
      { name: 'FORMANT · tone moves, pitch stays', style: 'massive3', sub: 'Massive mode 5', labels: { amt: 'Formant' } }, { name: 'SYNC · windowed restart', style: 'ppg', labels: { amt: 'Sync' } }, { name: 'MIRROR · there and back', style: 'ppg', labels: { amt: 'Mirror' } }, { name: 'QUANTIZE · fewer steps', style: 'chip', labels: { amt: 'Steps' } },
      { name: 'SELF FM · bends itself', style: 'dx', labels: { amt: 'Index' } }, { name: 'PINCH · edges pulled in', style: 'lab', labels: { amt: 'Pinch' } }, { name: 'ODD/EVEN · half the harmonics', style: 'lab', labels: { amt: 'Odd↔even' } }, { name: 'SMEAR · scrambled phases', style: 'aurora', labels: { amt: 'Smear' } }],
    core: L => {
      const N = 1024, BANK = [], sin = L.sin; // built on first use, one table at a time
      const bump = (h, c, w) => Math.exp(-(((h - c) / w) ** 2)), odd = h => h & 1;
      const spec = [ // (frame 0..1, harmonic) → level
        (t, h) => (odd(h) ? 1 : 1 - t) / h, (t, h) => h === 1 ? 1 : Math.pow(t, 0.6 + 3 / h) / h * (h < 2 + t * 90 ? 1 : 0), (t, h) => Math.sin(Math.PI * h * (0.5 - t * 0.45)) / h * 1.4, (t, h) => { const r = 1 + t * 5; return Math.sin(Math.PI * h / r) / (h - r * (Math.round(h / r) || 1) || 0.7) / 3 / Math.sqrt(h) + 0.3 / h; }, (t, h) => bump(h, 2 + t * 16, 2) + 0.35 / h,
        (t, h) => { const F1 = [7, 5, 3, 4, 3, 2, 3, 5][Math.round(t * 7)], F2 = [10, 12, 21, 8, 17, 6, 19, 11][Math.round(t * 7)]; return bump(h, F1, 1.5) + 0.7 * bump(h, F2, 2) + 0.35 * bump(h, 26, 3) + 0.4 / h; }, (t, h) => Math.abs(Math.sin(h * (0.7 + t * 1.9))) / Math.pow(h, 0.75), (t, h) => ({ 1: 1, 2: 0.8 * t + 0.2, 3: 0.7 - 0.4 * t, 4: 0.5 * t, 6: 0.55 * t, 8: 0.6 * t * t, 10: 0.3 * t, 12: 0.3 * t }[h] || 0), (t, h) => odd(h) / Math.pow(h, 2 - t * 1.2),
        (t, h) => bump(h, 3 + t * 5, 1.3) + bump(h, 24 - t * 12, 2.4) + 0.3 / h, (t, h) => (1 + 0.5 * Math.sin(h * 2.4 + t * 9)) / Math.pow(h, 1.15), (t, h) => 0.5 / h + bump(h, 4 + 3 * Math.sin(t * 6.28), 1.4) + 0.5 * bump(h, 13 + 6 * Math.cos(t * 6.28), 2), (t, h) => (h & (h - 1)) === 0 ? 1 / Math.pow(h, 0.9 - t * 0.7) : t * 0.12 / h, (t, h) => (h % 3 === 0 ? 0.9 * t + 0.1 : h % 2 === 0 ? 1 - t * 0.5 : h === 1 ? 1 : 0.1) / Math.pow(h, 0.9),
        (t, h) => (0.5 + 0.5 * Math.cos(h * Math.PI * 2 / (2 + t * 9))) / Math.pow(h, 0.8), (t, h) => ((h * (3 + Math.round(t * 7) * 2)) % 8 < 4 ? 1 : 0.12) / Math.pow(h, 0.8), (t, h) => h < 2 + t * 26 ? 1 / Math.pow(h, 0.75 - t * 0.2) : 0.15 / h / h, (t, h) => (odd(h) ? 1 : 0.15 + t * 0.6) * (bump(h, 5 + t * 6, 4) + 0.4 / h), (t, h) => L.hash(h * 13 + Math.round(t * 7) * 57) / Math.pow(h, 0.55), (t, h) => bump(h, 3 + 9 * t, 1.2) + 0.8 * bump(h, 15 - 7 * t, 1.6) + 0.5 / h,
        (t, h) => (h === 1 ? 1 : 0) + t * bump(h, 3 + 4 * t, 2) * 0.8, (t, h) => (h > 1 + t * 14 ? 1 : 0.25) / Math.pow(h, 0.5) * (h < 60 ? 1 : 0), (t, h) => (h === 1 ? 1 : 0) + (h === 4 ? 0.6 - t * 0.3 : 0) + (h === 10 ? 0.25 + t * 0.2 : 0) + (h === 7 || h === 17 ? 0.35 * t : 0), (t, h) => ([1, 2, 3, 4, 6, 8, 12, 16, 24].includes(h) ? 1 / Math.pow(h, 0.7 - 0.5 * t) : 0.02)];
      const phase = (k, h) => k === 2 ? 0.25 : k === 18 || k === 6 ? L.hash(h * 3) : 0; // most waves are built from sines in step
      // one frame of one table at one octave, made the moment it is first read (about a millisecond at worst)
      const LOUD = {}, draw = (k, f, top) => { const y = new Float32Array(N + 2); for (let h = 1; h <= top; h++) { const A = spec[k](f / 7, h); if (!(Math.abs(A) > 1e-4)) continue; const w = 2 * Math.PI * h / N, c = 2 * Math.cos(w), p = phase(k, h) * 2 * Math.PI; let u = Math.sin(p - w), v = Math.sin(p); for (let i = 0; i < N; i++) { y[i] += A * v; const n = c * v - u; u = v; v = n; } } return y; };
      const frame = (k, o, f) => { const id = (k * 9 + o) * 8 + f; let y = BANK[id]; if (y) return y; let g = LOUD[k * 8 + f]; y = draw(k, f, 256 >> o); if (!g) { const z = o < 3 ? y : draw(k, f, 64); let m = 1e-3; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(z[i])); g = LOUD[k * 8 + f] = 1 / m; } for (let i = 0; i < N; i++) y[i] *= g; y[N] = y[0]; y[N + 1] = y[1]; return BANK[id] = y; };
      return class {
        constructor(c) { this.c = c; this.sr = c.sr; this.m = this.t = 48; this.ph = Float64Array.from({ length: 7 }, (_, i) => i ? L.hash(c.v * 9 + i) : 0); this.mp = 0; this.y1 = new Float64Array(7); this.dc = 0; }
        ev(p, e) { if (!e.on) return; if (p === 'NOTE') { this.t = e.midi; if (!this.any) this.any = 1; } else { this.ph.forEach((_, i) => { this.ph[i] = i ? L.hash(i) * 0.02 : 0; }); this.mp = 0; } }
        msg() { return { pos: this.at, amt: this.am }; }
        run(I, O, V, P, S, a, b) {
          const T = S.type | 0, K = S.table | 0, sr = this.sr, n = S.uni || 1, side = this.c.side, ps = P.pos, pk = ps.length > 1 ? 127 : 0, am = P.amt, ak = am.length > 1 ? 127 : 0, vo = I.VOCT, pm = I.PM, rm = I.RM, po = I.POS, ai = I.AMT, off = (S.oct || 0) + V.tune + V.fine / 100, lv = V.level * 0.5 / Math.sqrt(1 + (n - 1) * 0.55), mr = L.exp2(V.modp / 12), D = V.det * V.det * 0.5;
          const G = this.G || (this.G = new Float64Array(7)), R = this.R || (this.R = new Float64Array(7)), X = this.X || (this.X = new Float64Array(7)); for (let u = 0; u < n; u++) { const z = n > 1 ? u / (n - 1) * 2 - 1 : 0; R[u] = L.exp2(z * D / 12 * (1 + 0.13 * L.hash(u))); G[u] = side && n > 1 ? Math.sqrt(0.5 * (1 + side * z * V.width)) * 1.414 : 1; X[u] = z * V.scan * 0.5; }
          for (let i = a; i < b; i++) {
            this.m = this.t; let m = this.m + off; if (vo) m += vo[i] * 36; const f = Math.min(0.4, L.note(m) / sr); this.mp += Math.min(0.45, f * mr); if (this.mp >= 1) this.mp -= 1; const mo = L.sin(this.mp); O.MOD[i] = mo * 0.5;
            let z = ps[i & pk] + (po ? po[i] : 0) + mo * V.pomod * 0.5, q = am[i & ak] + (ai ? ai[i] : 0); q = q < 0 ? 0 : q > 1 ? 1 : q; const dp = (pm ? pm[i] * 1.6 : 0) + mo * V.pm * V.pm * 1.5; let y = 0; this.at = z; this.am = q;
            for (let u = 0; u < n; u++) {
              const d = f * R[u]; let p = this.ph[u] + d; if (p >= 1) p -= 1; this.ph[u] = p; let g = 1, r = p, w = d; p += dp; p -= Math.floor(p); r = p;
              switch (T) { // what Intensity does to the place we read from; w grows when the wave is read faster, so a duller copy is used
                case 0: w = d / Math.max(0.004, q * q * q); break;
                case 1: { const k = L.exp2((q * 2 - 1) * 2.5); const h = p < 0.5 ? 0.5 * Math.pow(2 * p, k) : 1 - 0.5 * Math.pow(2 - 2 * p, k); r = h; w = d * Math.max(k, 1 / k); break; }
                case 2: { const k = 1 + q * 5; r = Math.pow(p, k); w = d * k * 0.6; break; } case 3: { const k = 1 + q * 5; r = 1 - Math.pow(1 - p, k); w = d * k * 0.6; break; }
                case 4: { const k = 1 + q * 6; r = p * k; if (r > 1) { r = 1; g = 0; } else { const e = Math.min(1, (1 - r) * 8, r * 8 + (q < 0.01 ? 1 : 0)); g = e * Math.sqrt(k); } w = d * k; break; }
                case 5: { const k = 1 + q * 7; r = p * k; r -= Math.floor(r); g = Math.min(1, (1 - p) * 10); w = d * k; break; } case 6: { const h = p < 0.5 ? p * 2 : 2 - p * 2; r = L.mix(p, h, q); w = d * (1 + q); break; }
                case 7: { const k = 2 + Math.pow(1 - q, 2) * 126; r = q < 0.01 ? p : (Math.floor(p * k) + 0.5) / k; if (r > 1) r = 1; break; } case 8: r = p + this.y1[u] * q * q * 0.45; w = d * (1 + q * 5); r -= Math.floor(r); break;
                case 9: { const k = p * 2 - 1, s = k < 0 ? -1 : 1; r = 0.5 + 0.5 * s * Math.pow(Math.abs(k), 1 + q * 4); w = d * (1 + q * 2); break; } case 11: r = p + 0.12 * q * (L.sin(p * 3) + 0.5 * L.sin(p * 7 + 0.3)); r -= Math.floor(r); w = d * (1 + q * 4); break;
              }
              let l = 9 + Math.log2(w); l = l < 0 ? 0 : l > 7.99 ? 7.99 : l; const o = l | 0, lf = T ? 0 : l - o; let s = z + X[u]; s = s < 0 ? 0 : s > 1 ? 1 : s; s *= 6.999; const e = s | 0, sf = s - e, x = r * N, j = x | 0, jf = x - j, up = T ? Math.min(8, o + (l > o ? 1 : 0)) : o;
              const rd = (t, jj, ff) => t[jj] + (t[jj + 1] - t[jj]) * ff; const A0 = frame(K, up, e), A1 = frame(K, up, e + 1); let v = rd(A0, j, jf); v += (rd(A1, j, jf) - v) * sf; if (lf) { const C0 = frame(K, up + 1, e), C1 = frame(K, up + 1, e + 1); let v2 = rd(C0, j, jf); v2 += (rd(C1, j, jf) - v2) * sf; v += (v2 - v) * lf; }
              if (T === 10) { const h = (j + 512) & 1023, w2 = rd(A0, h, jf), v2 = w2 + (rd(A1, h, jf) - w2) * sf; const k = q * 2 - 1; v = k < 0 ? v + v2 * k : v - v2 * k * -1; v *= 0.8; }
              if (T === 8) this.y1[u] = this.y1[u] * 0.5 + v * 0.5; y += v * g * G[u];
            }
            this.dc += (y - this.dc) * 0.0008; y -= this.dc; if (rm || V.rm > 0.001) { const k = V.rm; y *= rm ? L.mix(1, rm[i] * 2, k > 0.001 ? k : 1) : L.mix(1, mo, k); } O.OUT[i] = y * lv;
          }
        }
      };
    },
    screen: 'wavetable'
  });

  // ======================= ADDITIVE =======================
  Parts.add('Additive', {
    label: 'Additive oscillator (32 partials)', name: 'Additive', sub: '32 partials', family: 'voice', width: 392, cols: 7, wide: m => m.params.width.n > 0.02,
    desc: 'builds a sound out of 32 sine partials. Types decide which partials: HARMONIC, DRAWBAR (tonewheel organ), HOLLOW (odd), OCTAVES, PRIMES, VOICE (moving formants), COMB, STIFF (piano wire), ENDLESS (Shepard tone that climbs for ever), CLOUD (detuned swarm). Center is the loudest partial, Spread how many sound round it, Tilt dark or bright, Stretch pulls them apart, Drift moves them, Comb thins them. CENTER, TILT and STRETCH inputs; FREEZE stops the drift; STRUM lets them start one after another',
    ins: [NOTE, VOCT, ['CENTER', 'cv', 'moves the loud spot along the partials'], ['TILT', 'cv', 'dark to bright'], ['STRETCH', 'cv', 'pulls the partials apart'], ['STRUM', 'gate', 'lets the partials in one after another'], ['FREEZE', 'gate', 'holds the drift where it is']],
    outs: [['OUT', 'audio', 'all partials'], ['ODD', 'audio', 'only the 1st, 3rd, 5th and so on'], ['EVEN', 'audio', 'only the 2nd, 4th, 6th and so on']],
    knobs: [['center', pct('Center', 0.05)], ['spread', pct('Spread', 0.6)], ['tilt', bip('Tilt', 0.4)], ['stretch', bip('Stretch', 0.5)], ['comb', pct('Comb', 0)], ['drift', pct('Drift', 0.25)], ['strum', exp('Strum', 0.002, 2, 0.2, F.secs)],
      ['rate', exp('Drift rate', 0.03, 8, 0.4, F.hz, { small: true })], ['width', pct('Width', 0.4, { small: true })], ['oct', OCT], ['tune', TUNE], ['fine', FINE], ['voices', VOICES], ['level', pct('Level', 0.8, { small: true })]],
    types: [{ name: 'HARMONIC · after Verbos', style: 'verbos', sub: 'every harmonic' }, { name: 'DRAWBAR · tonewheel organ', style: 'organ', sub: 'nine bars', labels: { center: 'Registration', comb: 'Leakage' } }, { name: 'HOLLOW · odd harmonics', style: 'lab', sub: 'clarinet arithmetic' }, { name: 'OCTAVES · 1 2 4 8 16', style: 'jove', sub: 'and fifths' }, { name: 'PRIMES · 2 3 5 7 11', style: 'xaoc', sub: 'nothing divides' },
      { name: 'VOICE · moving formants', style: 'aurora', sub: 'sings vowels', labels: { center: 'Vowel', spread: 'Mouth' } }, { name: 'COMB · every nth', style: 'serge', sub: 'spectral teeth' }, { name: 'STIFF · piano wire', style: 'paper', sub: 'stretched string', labels: { stretch: 'Stiffness' } }, { name: 'ENDLESS · Shepard climb', style: 'escher', sub: 'always rising', labels: { stretch: 'Climb', center: 'Focus' } }, { name: 'CLOUD · near misses', style: 'aurora', sub: 'eight notes, four each', labels: { stretch: 'Scatter' } }],
    core: L => {
      const PR = [1, 2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47], BAR = [0.5, 1.5, 1, 2, 3, 4, 5, 6, 8], OC = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];
      return class {
        constructor(c) { this.c = c; this.sr = c.sr; this.t = 48; this.p = Float64Array.from({ length: 32 }, (_, i) => L.hash(i * 3 + c.v)); this.g = new Float64Array(32); this.to = new Float64Array(32); this.d = new Float64Array(32); this.lf = Float64Array.from({ length: 32 }, (_, i) => L.hash(i + 40)); this.gate = 9; this.sh = 0; this.tk = 0; this.sum = 0; }
        ev(p, e) { this.tk = 0; if (p === 'NOTE') { if (e.on) this.t = e.midi; } else if (p === 'STRUM') { if (e.on) this.gate = 0; } else this.fz = e.on; }
        msg() { return { bars: Array.from(this.to, x => Math.round(x * 100) / 100) }; }
        run(I, O, V, P, S, a, b) {
          const T = S.type | 0, sr = this.sr, side = this.c.side, n = b - a, due = this.tk <= 0; if (due) this.tk = 64; this.tk -= n; const f0 = L.note(this.t + (S.oct || 0) + V.tune + V.fine / 100 + (I.VOCT ? I.VOCT[a] * 36 : 0)), ce = L.clamp(V.center + (I.CENTER ? I.CENTER[a] : 0)), ti = V.tilt + (I.TILT ? I.TILT[a] : 0), str = V.stretch + (I.STRETCH ? I.STRETCH[a] : 0), wd = 0.6 + V.spread * V.spread * 26, dt = due ? 64 / sr : 0; this.gate += dt; let sum = due ? 0 : this.sum; if (T === 8 && due) this.sh = (this.sh + dt * str * 0.35 + 1) % 1;
          if (due) for (let k = 0; k < 32; k++) { // the partials are worked out every 64 samples and glide in between
            if (!this.fz) this.lf[k] = (this.lf[k] + dt * V.rate * (0.6 + L.hash(k) * 0.8)) % 1; const w = L.sin(this.lf[k]), h = k + 1; let r = h, g = 1;
            switch (T) { case 1: if (k > 8 && (V.comb < 0.01 || k > 20)) g = 0; r = k < 9 ? BAR[k] : BAR[(k - 9) % 9] * 1.0595; if (k > 8) g = V.comb * 0.09; break; case 2: r = 2 * k + 1; break; case 3: r = OC[k % 10] * (k > 9 ? 1 + 0.003 * (k - 9) : 1); g = k > 19 ? 0 : k > 9 ? 0.4 : 1; break; case 4: r = k < 16 ? PR[k] : PR[k - 16] * 1.002; g = k < 16 ? 1 : 0.3; break; case 6: r = 1 + k * (1 + Math.round(ce * 5)); break; case 8: r = Math.pow(2, (k * 0.5 + this.sh * 0.5 - 2)); g = k < 18 ? 1 : 0; break; case 9: r = [1, 1.5, 2, 3, 4, 5, 6, 8][k >> 2] * (1 + ((k & 3) - 1.5) * 0.012 * (0.2 + str * str * 6)); break; }
            if (T === 7) r = h * Math.sqrt(1 + Math.max(0, str) * Math.abs(str) * 0.02 * h * h) / Math.sqrt(1 + Math.max(0, str) * Math.abs(str) * 0.02); else if (T < 7) r = Math.pow(r, 1 + str * 0.25);
            const at = T === 6 ? 0 : ce * 31, d = (k - at) / wd; let A;
            if (T === 5) { const Fq = f0 * r, v = ce * 4.99, j = v | 0, m = v - j, F1 = [730, 530, 300, 500, 320, 320], F2 = [1090, 1840, 2300, 900, 800, 800], q = 0.05 + V.spread * 0.4, y = (F, s) => Math.exp(-Math.pow(Math.log(Fq / F) / (q * s), 2)); A = y(L.mix(F1[j], F1[j + 1], m), 1.6) + 0.6 * y(L.mix(F2[j], F2[j + 1], m), 1) + 0.25 * y(2700, 0.7) + 0.05 / h; }
            else if (T === 1) A = g * Math.exp(-Math.pow((k % 9 - ce * 8) / (0.8 + V.spread * 9), 2)); else if (T === 8) A = g * Math.exp(-Math.pow((k + this.sh - 5 - ce * 8) / (1.5 + V.spread * 4), 2)); else A = g * (d < 0 ? Math.exp(-d * d * 0.5) * 0.5 + 0.5 * Math.exp(-ce * 3) : Math.exp(-d * d)) / Math.pow(h, 0.55);
            A *= Math.pow(h, ti * 0.9); if (T !== 1 && V.comb > 0.01) A *= 1 - V.comb * (0.5 - 0.5 * Math.cos(k * Math.PI * (1 + V.comb * 0.4))); A *= 1 - V.drift * 0.5 * (1 + w);
            const st = this.gate - k * V.strum / 16; A *= this.gate > 5 ? 1 : st < 0 ? 0 : Math.min(1, st * 60); const f = f0 * r * (1 + w * V.drift * 0.0025); if (f > sr * 0.42 || f > 15000) A = 0; this.to[k] = A; sum += A * A; this.d[k] = f / sr;
          }
          this.sum = sum; const nm = 0.5 * V.level / Math.sqrt(sum + 0.05) * 0.95; O.OUT.fill(0, a, b); O.ODD.fill(0, a, b); O.EVEN.fill(0, a, b);
          for (let k = 0; k < 32; k++) { const pan = side ? 1 + side * V.width * (k & 1 ? 0.8 : -0.8) * (k ? 1 : 0) : 1, to = this.to[k] * nm * pan; let g = this.g[k]; if (g < 1e-5 && to < 1e-5) { this.p[k] = (this.p[k] + this.d[k] * n) % 1; continue; } const dg = (to - g) / n, d = this.d[k]; let p = this.p[k]; const Y = k & 1 ? O.EVEN : O.ODD, c = L.sin(d + 0.25), z = L.sin(d); let u = L.sin(p), v = L.sin(p + 0.25); for (let i = a; i < b; i++) { const w = u * c + v * z; v = v * c - u * z; u = w; g += dg; const y = u * g; O.OUT[i] += y; Y[i] += y; } p += d * n; this.p[k] = p - Math.floor(p); this.g[k] = to; }
        }
      };
    },
    screen: 'additive'
  });

  // ======================= FM OSC =======================
  Parts.add('Operator', {
    label: 'FM and phase oscillator (DX, Casio CZ, VOSIM)', name: 'Phase Osc', sub: 'FM and bent phases', family: 'voice', width: 392, cols: 7, prefix: 'op', fast: ['idx'],
    desc: 'oscillators that bend a sine. Types: PAIR (two-operator FM), STACK (three in a row), RING FM (three that feed each other), FEEDBACK (one that feeds itself), CZ SAW, CZ PULSE, CZ RESONANT (phase distortion), SHAPER (vector phaseshaping), VOSIM and FORMANT (vocal grains). Index is the brightness, Ratio the harmonics (whole numbers stay in tune), Feedback adds grit, Warp is the type\'s own bend. PM takes any oscillator, INDEX an envelope. Outs OUT, OP2 (the modulator alone)',
    ins: [NOTE, VOCT, ['PM', 'audio', 'phase modulation from another oscillator'], ['INDEX', 'cv', 'brightness: patch an envelope here'], ['WARP', 'cv', 'the type\'s own bend'], ['RATIO', 'cv', 'moves the ratio, in steps when Ratio is locked'], ['RESET', 'gate', 'restarts every phase, for the same attack each time']],
    outs: [['OUT', 'audio', 'the bent wave'], ['OP2', 'audio', 'the modulator on its own']],
    knobs: [['ratio', { label: 'Ratio', min: 0.25, max: 12, def: 0.15, fmt: v => v.toFixed(2) }], ['idx', pct('Index', 0.3)], ['fb', pct('Feedback', 0)], ['warp', pct('Warp', 0.3)], ['ratio3', { label: 'Ratio 3', min: 0.25, max: 12, def: 0.235, fmt: v => v.toFixed(2) }], ['idx3', pct('Index 3', 0.2)], ['xpm', pct('PM in', 0.5)],
      ['lock', steps('Ratios', ['FREE', 'WHOLE'], 1, { small: true })], ['glide', GLIDE], ['oct', OCT], ['tune', TUNE], ['fine', FINE], ['voices', VOICES], ['level', pct('Level', 0.8, { small: true })]],
    types: [{ name: 'PAIR · two operators', style: 'dx', sub: 'after the DX7', off: ['ratio3', 'idx3'] }, { name: 'STACK · three in a row', style: 'dx', sub: 'after the DX7' }, { name: 'RING FM · three bodies', style: 'threebody', sub: 'each moves the next' }, { name: 'FEEDBACK · feeds itself', style: 'dx2', sub: 'sine to noise', off: ['ratio3', 'idx3'] }, { name: 'CZ SAW · phase distortion', style: 'cz', sub: 'after the Casio CZ', off: ['ratio3', 'idx3', 'ratio'] }, { name: 'CZ PULSE · phase distortion', style: 'cz', sub: 'after the Casio CZ', off: ['ratio3', 'idx3', 'ratio'] },
      { name: 'CZ RESONANT · a filter that is not', style: 'cz', sub: 'after the Casio CZ', off: ['ratio3', 'idx3', 'ratio'], labels: { idx: 'Peak', warp: 'Window' } }, { name: 'SHAPER · vector phase', style: 'lab', sub: 'two bends, any depth', labels: { idx: 'Vertical', warp: 'Horizontal' }, off: ['ratio3', 'idx3'] }, { name: 'VOSIM · vocal pulses', style: 'paper', sub: 'after Kaegi, Utrecht 1978', labels: { idx: 'Formant 1', warp: 'Formant 2', fb: 'Shape' }, off: ['ratio', 'ratio3', 'idx3'] }, { name: 'FORMANT · one throat', style: 'aurora', sub: 'sine restarted by a pitch', labels: { idx: 'Formant', warp: 'Shift' }, off: ['ratio', 'ratio3', 'idx3'] }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.m = this.t = 48; this.p = new Float64Array(4); this.y = new Float64Array(4); this.nx = 0; this.dc = 0; }
      ev(p, e) { if (!e.on) return; if (p === 'NOTE') { this.t = e.midi; if (!this.any) { this.any = 1; this.m = e.midi; } } else this.p.fill(0); }
      msg() { return { idx: this.ix, f: this.t }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, p = this.p, y = this.y, id = P.idx, ik = id.length > 1 ? 127 : 0, gl = V.glide > 0.005 ? L.co(0.004 + V.glide * V.glide * 0.5) : 1, off = (S.oct || 0) + V.tune + V.fine / 100, snap = r => S.lock ? (r < 0.75 ? 0.5 : Math.max(1, Math.round(r))) : r, r2 = snap(V.ratio + (I.RATIO ? I.RATIO[a] * 6 : 0)), r3 = snap(V.ratio3), w = L.clamp(V.warp + (I.WARP ? I.WARP[a] : 0)), fb = V.fb * V.fb, x3 = V.idx3 * V.idx3 * 2.2, lv = V.level * 0.5, px = V.xpm * V.xpm * 3; let o = 0, q = 0;
        for (let i = a; i < b; i++) {
          this.m += (this.t - this.m) * gl; const f = Math.min(0.3, L.note(this.m + off + (I.VOCT ? I.VOCT[i] * 36 : 0)) / sr); let n = id[i & ik] + (I.INDEX ? I.INDEX[i] : 0); n = n < 0 ? 0 : n > 1.5 ? 1.5 : n; const ext = I.PM ? I.PM[i] * px : 0, damp = Math.min(1, 0.09 / (f + 0.004)), x = n * n * 2 * damp; this.ix = n;
          const was = p[0]; p[0] += f; if (p[0] >= 1) p[0] -= 1; p[1] += f * r2; if (p[1] >= 1) p[1] -= Math.floor(p[1]); p[2] += f * r3; if (p[2] >= 1) p[2] -= Math.floor(p[2]); const u = p[0] + ext, h = u - Math.floor(u);
          switch (T) {
            case 0: q = L.sin(p[1] + (y[1] + y[2]) * fb * 0.35); y[2] = y[1]; y[1] = q; o = L.sin(u + q * x + w * 0.25 * L.sin(p[0] * 2)); break;
            case 1: { const z = L.sin(p[2] + (y[1] + y[2]) * fb * 0.35); y[2] = y[1]; y[1] = z; q = L.sin(p[1] + z * x3 * damp); o = L.sin(u + q * x + w * 0.25 * L.sin(p[0] * 2)); break; }
            case 2: { const A = L.sin(u + y[2] * x * (0.4 + w)), B = L.sin(p[1] + y[0] * x3 * damp * 0.8), C = L.sin(p[2] + y[1] * (fb + w * 0.3) * damp); y[0] = (y[0] + A) * 0.5; y[1] = (y[1] + B) * 0.5; y[2] = (y[2] + C) * 0.5; o = A * 0.8 + C * 0.25; q = B; break; }
            case 3: { const z = (y[0] + y[1]) * 0.5; o = L.sin(u + z * (n * 0.62) * damp + L.sin(p[1]) * fb * 0.6); y[1] = y[0]; y[0] = o; q = L.sin(p[1]); o = L.mix(o, o * o * o * 1.6, w); break; }
            case 4: { const d = 0.5 - Math.min(0.49, n * 0.49 * damp), z = h < d ? h * 0.5 / d : 0.5 + (h - d) * 0.5 / (1 - d); o = -L.sin(z + 0.25); q = z * 2 - 1; o = L.mix(o, o * Math.abs(o) * 1.3, w); y[0] = y[0] * fb + o * (1 - fb); o = y[0] / (1 - fb * 0.6); break; }
            case 5: { const d = Math.min(0.96, n * 0.96 * damp), g = 1 - d, z = (r => r < g ? r / g * 0.5 : 0.5)((h * 2) % 1) + (h >= 0.5 ? 0.5 : 0), k = 0.5 + w * 0.4; o = -L.sin((h < k ? z * 1 : z) + 0.25); q = z * 2 - 1; break; }
            case 6: { const k = 1 + n * 15 * damp, wn = w < 0.5 ? L.mix(1 - h, h < 0.5 ? 1 : 2 - 2 * h, w * 2) : L.mix(h < 0.5 ? 1 : 2 - 2 * h, 1 - Math.abs(h * 2 - 1), w * 2 - 1); o = (0.5 - 0.5 * L.sin(h * k + 0.25)) * wn * 2 - 0.9 * wn; q = wn * 2 - 1; o += y[0] * fb * 0.4; y[0] = o; break; }
            case 7: { const d = 0.05 + 0.9 * w, v = 0.5 + n * 5 * damp, z = h < d ? v * h / d : (1 - v) * (h - d) / (1 - d) + v; o = -L.sin(z + 0.25 + fb * 0.3 * y[0]); y[0] = o; q = z / v * 2 - 1; break; }
            case 8: { const f1 = Math.min(0.24, 220 * L.exp2(n * 3.6) / sr), f2 = Math.min(0.24, 220 * L.exp2(w * 3.9) / sr); if (p[0] < was) { const t = p[0] / f; p[1] = t * f1; p[3] = t * f2; } else { p[1] += f1 - f * r2; p[3] += f2; } const rs = 0.75 - 0.25 * V.fb, ra = L.sin(rs), c = L.sin(p[0] * 0.5 + 0.25) + 1; o = c * (L.sin(p[1] + rs) - ra + L.sin(p[3] + rs) - ra) * 0.25 + ra; q = c - 1; break; }
            case 9: { const ff = Math.min(0.24, 180 * L.exp2(n * 4) / sr); let now = this.nx, nx = 0; if (p[0] < was) { const t = Math.min(1, p[0] / f), j = L.sin(w) - L.sin(p[3] + (1 - t) * ff + w); now += j * L.now(t); nx += j * L.next(t); p[3] = t * ff; } else p[3] += ff; if (p[3] >= 1) p[3] -= 1; nx += L.sin(p[3] + w); this.nx = nx; o = now * L.mix(1, 1 - p[0], V.fb); q = L.sin(p[0]); break; }
          }
          this.dc += (o - this.dc) * 0.0007; O.OUT[i] = (o - this.dc) * lv * 0.95; O.OP2[i] = q * lv;
        }
      }
    },
    screen: 'phase'
  });
})();
