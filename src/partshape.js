// partshape.js: the workshop's amplifiers and benders: VCA, Shaper, Ring Mod, Dimension and Feedback.
// The folding circuits follow published models: Buchla 259 (Esqueda, Pöntynen, Parker, Bilbao, DAFx-17), Lockhart and Serge
// middle (Esqueda, Pöntynen, Parker, Bilbao, Applied Sciences 2017). Chorus timings follow measurements of the originals.
'use strict';
(() => {
  const { F, pct, bip, exp, steps } = Parts, has = (m, ...ports) => Engine.cables.some(c => c.to.mod === m.id && ports.includes(c.to.port));
  const MIX = pct('Mix', 1, { small: true }), LEVEL = pct('Level', 0.75, { small: true });

  // ======================= VCA =======================
  Parts.add('VCA', {
    label: 'VCA amplifier (Moog, Curtis, vactrol, tube)', name: 'VCA', sub: 'voltage controlled amplifier', family: 'mix', width: 392, cols: 7, wide: m => m.params.pan.n !== 0.5 || has(m, 'PAN') || (m.params.pan.mv || 0) !== 0,
    desc: 'turns the volume with a voltage. Patch an envelope into CV, or a sequencer into GATE and it makes its own short envelope (Attack, Release); with neither it stays open. Types: LADDER 902 (Moog), CURTIS, OTA 3080, VACTROL (low-pass gate), TUBE (variable-mu), DIODE, FOUR QUADRANT (below zero it turns the wave over), SWELL (slow bow), CHOP (hard gate), PUNCH (drum amplifier), SPECTRAL (loud notes open the treble). AM shakes the volume with a sound, DUCK lowers it under a kick, CHOKE shuts it. Outs OUT, REST (what is held back), ENV (the gain as a voltage)',
    ins: [['IN', 'audio', 'the sound'], ['CV', 'cv', 'volume: patch an envelope here'], ['GATE', 'gate', 'a sequencer or a gate opens the amplifier with its own envelope'], ['AM', 'audio', 'an oscillator shakes the volume: new tones on both sides of the note'], ['DUCK', 'audio', 'a kick or anything loud: it pushes the volume down'], ['CHOKE', 'gate', 'shuts the amplifier at once, like a hand on a cymbal'], ['PAN', 'cv', 'left and right']],
    outs: [['OUT', 'audio', 'the sound at its new volume'], ['REST', 'audio', 'the part that was held back: a crossfade when you patch both'], ['ENV', 'cv', 'the gain as a voltage']],
    knobs: [['gain', { label: 'Gain', max: 1.6, def: 0.625, fmt: F.pct }], ['open', pct('Open', 0)], ['curve', pct('Curve', 0.35)], ['drive', pct('Drive', 0.15)], ['am', pct('AM', 0.5)], ['duck', pct('Duck', 0.6)], ['pan', bip('Pan')],
      ['att', exp('Attack', 0.0005, 3, 0.12, F.secs, { small: true })], ['rel', exp('Release', 0.005, 6, 0.5, F.secs, { small: true })], ['trem', pct('Tremolo', 0, { small: true })], ['rate', exp('Rate', 0.1, 40, 0.65, F.hz, { small: true })], ['chr', pct('Character', 0.35, { small: true })], ['level', LEVEL]],
    types: [{ name: 'LADDER 902 · after Moog', style: 'moog', sub: 'discrete transistors', labels: { chr: 'Warmth' } }, { name: 'CURTIS · after Prophet-5', style: 'five', sub: 'one clean chip', labels: { chr: 'Leak' } }, { name: 'OTA 3080 · after ARP and Korg', style: 'ms', sub: 'soft corners', labels: { chr: 'Knee' } }, { name: 'VACTROL · low-pass gate', style: 'buchla', sub: 'quiet is also dark', labels: { chr: 'Material' } }, { name: 'TUBE · variable mu', style: 'tube', sub: 'glass and iron', labels: { chr: 'Sag' } }, { name: 'DIODE · gate with teeth', style: 'fault', sub: 'crackles when quiet', labels: { chr: 'Teeth' } },
      { name: 'FOUR QUADRANT · turns over', style: 'lab', sub: 'below zero is upside down', labels: { chr: 'Null' } }, { name: 'SWELL · a slow bow', style: 'aurora', sub: 'takes the attack away', labels: { chr: 'Slowness' } }, { name: 'CHOP · open or shut', style: 'swarm', sub: 'no in between', labels: { chr: 'Threshold' } }, { name: 'PUNCH · drum amplifier', style: 'arp', sub: 'a knock in front', labels: { chr: 'Knock' } }, { name: 'SPECTRAL · louder is brighter', style: 'plasma', sub: 'three bands open in turn', labels: { chr: 'Spread' } }],
    core: L => class {
      constructor(c) { this.c = c; this.sr = c.sr; this.g = 0; this.v = 0; this.ev_ = 0; this.k = 0; this.dk = 0; this.ph = 0; this.a = this.b = this.l = this.l2 = 0; this.sag = 0; this.sw = 0; this.dc = 0; this.pk = 0; }
      ev(p, e) { if (p === 'GATE') { this.seen = 1; this.on = e.on; if (e.on) { this.vel = 0.35 + 0.65 * e.vel; this.pk = 1; } } else if (p === 'CHOKE') this.chk = e.on; }
      msg() { return { g: this.g, on: this.on ? 1 : 0, dk: this.dk }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, x = I.IN, cv = I.CV, am = I.AM, dk = I.DUCK, pn = I.PAN, side = this.c.side, c = V.chr, at = L.co(V.att * 0.4), rl = L.co(V.rel * 0.3), dr = 1 + V.drive * V.drive * 9, md = 1 / Math.pow(dr, 0.7), cu = V.curve, free = !cv && !this.seen, lv = V.level * 1.4;
        for (let i = a; i < b; i++) {
          const dry = x ? x[i] : 0; this.ev_ += this.on ? (this.vel - this.ev_) * at : -this.ev_ * rl; this.pk *= 0.9994;
          let g = free ? 1 : V.open + (1 - V.open) * ((cv ? cv[i] : 0) + this.ev_); if (T !== 6 && g < 0) g = 0; if (g > 1.5) g = 1.5; const sg = g < 0 ? -1 : 1, ag = g * sg; g = sg * (cu < 0.5 ? L.mix(Math.sqrt(ag), ag, cu * 2) : L.mix(ag, ag * ag * ag, cu * 2 - 1));
          if (this.chk) this.k += (1 - this.k) * 0.02; else this.k *= 0.995; g *= 1 - this.k; if (dk) { const e = Math.min(1, Math.abs(dk[i]) * 2.4); this.dk += (e - this.dk) * (e > this.dk ? 0.02 : 0.00025); g *= 1 - this.dk * V.duck; } if (V.trem > 0.002) { this.ph += V.rate / sr; if (this.ph >= 1) this.ph -= 1; g *= 1 - V.trem * (0.5 + 0.5 * L.sin(this.ph)); } if (am) g *= 1 - V.am + V.am * (0.5 + am[i]) * 1.3;
          if (T === 7) { const e = Math.abs(dry); this.sw += ((e > 0.02 ? 1 : 0) - this.sw) * (e > 0.02 ? L.co(0.05 + c * 1.6) : 0.0008); g *= this.sw * this.sw; } else if (T === 8) { const want = g > c * 0.8 ? 1 : 0; this.sw += (want - this.sw) * 0.02; g = this.sw * (g > 0.6 ? g : 0.8); } else if (T === 9) g *= 1 + this.pk * this.pk * this.pk * c * 2.2;
          this.g += (g - this.g) * (T === 3 ? (g > this.g ? 0.006 : 0.0002 + (1 - this.g) * 0.0002 + (1 - c) * 0.003) : 0.12); g = this.g; let u = dry * 2 * V.gain * dr, y;
          switch (T) {
            case 0: y = L.asym(u * 0.7, c * 0.5) * 1.4 * g; break; case 1: y = (u + c * 0.004 * L.noise()) * g; y = y > 1.6 ? 1.6 : y < -1.6 ? -1.6 : y; break; case 2: { const k = 0.6 + c * 2; y = L.tanh(u * k) / k * g * (1 + c * 0.5); break; }
            case 3: { const f = L.tan(L.clamp(60 * L.exp2(g * 8.4), 30, sr * 0.4)), h = f / (1 + f); let v = (L.tanh(u * 0.8) * 1.25 - this.a) * h; let o = v + this.a; this.a = o + v; v = (o - this.b) * h; o = v + this.b; this.b = o + v; y = o * (0.15 + g); break; }
            case 4: { this.sag += (Math.abs(u) * g - this.sag) * 0.0004; const bi = 0.35 + this.sag * c * 1.4; y = (L.tanh(u * 0.8 * g + bi) - L.tanh(bi)) * 1.5 / (1 + this.sag * c); break; } case 5: { const th = (1 - g) * (0.25 + c); const z = u, m = Math.abs(z) - th * 0.8; y = m > 0 ? (z < 0 ? -m : m) * (0.4 + g * 0.6) : 0; y = L.tanh(y); break; }
            case 6: y = L.tanh(u) * 1.2 * (Math.abs(g) < c * 0.1 ? 0 : g); break; case 10: { this.l += (u - this.l) * 0.035; this.l2 += (u - this.l2) * 0.28; const lo = this.l, mi = this.l2 - lo, hi = u - this.l2, s = c * 0.45, q = z => { z = (g - z) / (1 - z); return z < 0 ? 0 : z; }; y = lo * g + mi * q(s) + hi * q(s * 1.8); break; } default: y = L.tanh(u * 0.8) * 1.25 * g;
          }
          y *= md; let p = 1; if (side) { const z = L.clamp(V.pan + (pn ? pn[i] : 0), -1, 1); p = Math.sqrt(1 + side * z); if (p > 1.3) p = 1.3; } y *= 0.5; O.OUT[i] = L.clamp(y, -1.2, 1.2) * p * lv; O.REST[i] = dry * (1 - Math.min(1, Math.abs(g))) * lv; O.ENV[i] = g > 1 ? 1 : g;
        }
      }
    },
    screen: 'vca'
  });

  // ======================= SHAPER =======================
  Parts.add('Shaper', {
    label: 'Wave shaper and folder (Buchla, Serge, Massive inserts)', name: 'Shaper', sub: 'bends the wave', family: 'fx', width: 392, cols: 7,
    desc: 'bends a wave through a curve, which adds harmonics. Types: EASEL 259 (Buchla timbre), MIDDLE (Serge), LOCKHART, TRIANGLE FOLD, SINE and PARABOLA and HARD CLIP and BIT CRUSH and SAMPLE HOLD (Massive\'s inserts), SOFT, DIODE, RECTIFY (octave up), CHEBYSHEV (adds one harmonic at a time), LOGIC (bits swapped), FUZZ, WRAP. Fold is the depth, Lean makes it lopsided, Follow lets loud notes fold more. FOLD takes an envelope, BIAS an oscillator (pulse-width-like motion). Outs OUT, GRIT (only what was added), GATE (high while the wave is above zero)',
    ins: [['IN', 'audio', 'the sound: plain waves fold best'], ['FOLD', 'cv', 'depth: patch an envelope or an LFO'], ['BIAS', 'audio', 'slides the wave along the curve, at audio rate too'], ['CHAR', 'cv', 'character'], ['CLK', 'audio', 'for SAMPLE HOLD and BIT CRUSH: takes a sample each time this rises'], ['OFF', 'gate', 'while high the sound passes untouched']],
    outs: [['OUT', 'audio', 'bent'], ['GRIT', 'audio', 'only what the shaper added'], ['GATE', 'cv', 'high while the wave is above zero: a square to clock or sync things with']],
    knobs: [['fold', pct('Fold', 0.4)], ['lean', bip('Lean')], ['chr', pct('Character', 0.4)], ['follow', pct('Follow', 0)], ['tone', exp('Tone', 200, 18000, 0.9, F.hz)], ['bias', pct('Bias', 0.5)], ['mix', { ...MIX, small: false }], ['level', LEVEL]],
    types: [{ name: 'EASEL 259 · after Buchla', style: 'buchla', sub: 'timbre circuit', labels: { chr: 'Symmetry' } }, { name: 'MIDDLE · after Serge', style: 'serge', sub: 'six diode pairs', labels: { chr: 'Stages' } }, { name: 'LOCKHART · one transistor', style: 'lab', sub: 'four in a row', labels: { chr: 'Stages' } }, { name: 'TRIANGLE FOLD · there and back', style: 'paper', sub: 'pure mathematics', labels: { chr: 'Roundness' } }, { name: 'SINE SHAPER · Massive insert', style: 'massive', sub: 'the wave becomes a phase', labels: { chr: 'Phase' } }, { name: 'PARABOLA · Massive insert', style: 'massive2', sub: 'gentle hills', labels: { chr: 'Depth' } }, { name: 'HARD CLIP · Massive insert', style: 'massive3', sub: 'flat tops', labels: { chr: 'Asymmetry' } }, { name: 'SOFT · tape and tubes', style: 'tube', sub: 'round shoulders', labels: { chr: 'Asymmetry' } },
      { name: 'DIODE · pedal clip', style: 'ms', sub: 'silicon and germanium', labels: { chr: 'Silicon' } }, { name: 'RECTIFY · an octave up', style: 'arp', sub: 'half and full', labels: { chr: 'Half–full' } }, { name: 'CHEBYSHEV · one more harmonic', style: 'verbos', sub: '2nd to 9th', labels: { chr: 'Harmonic' } }, { name: 'BIT CRUSH · Massive insert', style: 'chip', sub: 'fewer steps', labels: { chr: 'Rate' } }, { name: 'SAMPLE HOLD · Massive insert', style: 'chip', sub: 'fewer moments', labels: { chr: 'Jitter' } }, { name: 'LOGIC · bits swapped', style: 'glitch', sub: 'arithmetic by accident', labels: { chr: 'Rule' } }, { name: 'FUZZ · starved', style: 'fault', sub: 'sputters and dies', labels: { chr: 'Starve' } }, { name: 'WRAP · over the edge', style: 'plasma', sub: 'comes back from below', labels: { chr: 'Smooth' } }],
    core: L => {
      const VT = 0.025864;
      const quick = (f, top) => { const T = new Float64Array(4098), k = 4096 / top; for (let i = 0; i < 4098; i++) T[i] = f(i / k); return x => { const s = x < 0 ? -1 : 1; x *= s * k; if (x > 4096) return s * (T[4096] + (T[4096] - T[4095]) * (x - 4096)); const i = x | 0; return s * (T[i] + (T[i + 1] - T[i]) * (x - i)); }; }; // the diode equations are solved once, then read from a table
      const lock_ = x => { const s = x < 0 ? -1 : 1, al = 1, be = 1.5 / VT, D = 7.5e3 * 1e-17 / VT; x *= s; const z = be * x; return s * (al * x - VT * L.lambert(D * Math.exp(z > 60 ? 60 : z)) * 1); };
      const serge_ = x => { const s = x < 0 ? -1 : 1; x *= s; const n = 1.752 * VT, z = x / n; return s * (x - 2 * n * L.lambert(33e3 * 2.52e-9 / n * Math.exp(z > 60 ? 60 : z))); };
      const lock = quick(lock_, 3), serge = quick(serge_, 10);
      const shapeAt = (T, x, d, c, self) => { // d: depth 0..1
        switch (T) {
          case 0: { const k = 0.35 + d * d * 6; return L.mix(L.timbre(x * k) * 0.24, L.timbre(x * k + 0.6) * 0.24 - L.timbre(0.6) * 0.24, c); } case 1: { let y = x * (0.35 + d * d * 6) * 0.9; const n = 1 + Math.round(c * 5); for (let k = 0; k < n; k++) y = serge(y); return L.tanh(y * 2.4); }
          case 2: { let y = x * (0.25 + d * d * 5) * 0.7; const n = 1 + Math.round(c * 3); for (let k = 0; k < n; k++) y = lock(y) * (k ? 1.6 : 1.2); return L.tanh(y * 2.2); } case 3: { let p = x * (0.5 + d * d * 8) * 0.25 + 0.25; p -= Math.floor(p); const t = 1 - 4 * Math.abs(p - 0.5); return L.mix(t, -L.sin(p + 0.25), c); }
          case 4: return L.sin(x * (0.16 + d * d * 2.6) + c * 0.5); case 5: { let p = x * (0.5 + d * d * 5) * 0.5 + 0.5; p -= Math.floor(p); const q = p * 2 - 1, y = (q < 0 ? -1 : 1) * 4 * Math.abs(q) * (1 - Math.abs(q)); return L.mix(L.tanh(x * (1 + d * 3)), y, 0.3 + c * 0.7); }
          case 6: { const y = x * (1 + d * d * 24), lo = -1 + c * 0.9; return y > 1 ? 1 : y < lo ? lo : y; } case 7: { const y = x * (0.9 + d * d * 14); return L.asym(y, c * 1.1) * (1 - 0.25 * c); } case 8: { const y = x * (1 + d * d * 40), a = 0.35 + c * 0.65; return y > 0 ? a * (1 - Math.exp(-y / a)) : -(1 - Math.exp(y)); }
          case 9: { const y = Math.abs(x) * 1.6 - 0.5, h = (x > 0 ? x : 0) * 1.8 - 0.4, r = L.mix(h, y, c); return L.mix(x, L.tanh(r * (1 + d * 2)), Math.min(1, d * 2)); } case 10: { const n = 2 + c * 7, k = n | 0, f = n - k, y = x > 1 ? 1 : x < -1 ? -1 : x, th = Math.acos(y), A = Math.cos(k * th), B = Math.cos((k + 1) * th); return L.mix(y, L.mix(A, B, f), d) * (1 - d * 0.2); }
          case 11: { const n = Math.pow(2, 1 + (1 - d) * 11); return Math.round(x * n) / n; } case 13: { const q = Math.round(L.clamp(x, -1, 1) * 127) + 128, m = 1 << Math.round(d * 6), r = [q ^ (m * 3), q ^ (q >> (1 + Math.round(d * 5))), q & ~(m - 1), (q * (1 + Math.round(d * 7))) & 255][Math.min(3, c * 4 | 0)]; return ((r & 255) - 128) / 128; }
          case 14: { const y = x * (2 + d * d * 60), g = c * 0.5; const z = Math.abs(y) - g * (1 + 3 * (self || 0)); return z > 0 ? L.tanh((y < 0 ? -z * 0.7 : z)) : 0; } case 15: { const y = x * (1 + d * d * 7), w = ((y + 1) / 2 - Math.floor((y + 1) / 2)) * 2 - 1; return L.mix(w, L.sin(w * 0.5) * 1, c); } default: return x;
        }
      };
      return class {
        constructor(c) { this.sr = c.sr; this.x1 = 0; this.h = 0; this.ph = 0; this.pc = 0; this.e = 0; this.dc = 0; this.t1 = this.t2 = 0; this.off = 0; this.w = 0; }
        static shape(T, x, d, c) { return shapeAt(T, x, d, c); }
        ev(p, e) { this.by = e.on; }
        msg() { return { d: this.d, e: this.e, x: this.x1, by: this.by ? 1 : 0 }; }
        run(I, O, V, P, S, a, b) {
          const T = S.type | 0, sr = this.sr, x = I.IN, fo = I.FOLD, bi = I.BIAS, ck = I.CLK, c = L.clamp(V.chr + (I.CHAR ? I.CHAR[a] : 0)), tn = L.lp1(V.tone * 1.3), bright = V.tone > 17000, lev = V.level * 0.6, N = T === 11 || T === 12 || T === 13 ? 1 : 4, hold = T === 12 || T === 11;
          for (let i = a; i < b; i++) {
            const dry = x ? x[i] : 0; this.e += (Math.abs(dry) * 2 - this.e) * (Math.abs(dry) * 2 > this.e ? 0.01 : 0.0006); let d = V.fold + (fo ? fo[i] : 0) + this.e * V.follow * 0.8 - V.follow * 0.2; d = d < 0 ? 0 : d > 1 ? 1 : d; this.d = d; let u = dry * 2 + V.lean * 0.7 + (bi ? bi[i] * V.bias * 2 : 0);
            if (hold) { let take = false; if (ck) { take = ck[i] > 0 && this.pc <= 0; this.pc = ck[i]; } else { const f = T === 12 ? 90 * L.exp2((1 - d) * 7.6) : 400 * L.exp2(c * 6.9); this.ph += f / sr * (T === 12 ? 1 + c * L.noise() : 1); if (this.ph >= 1) { this.ph -= Math.floor(this.ph); take = true; } } if (take) this.h = u; u = this.h; }
            let y = 0; const x0 = this.x1; for (let n = 1; n <= N; n++) y += shapeAt(T, N === 1 ? u : x0 + (u - x0) * n / N, d, c, this.e); y /= N; this.x1 = u; this.dc += (y - this.dc) * 0.0007; y -= this.dc;
            if (!bright) { this.t1 += (y - this.t1) * tn; y = this.t1; } this.off += ((this.by ? 1 : 0) - this.off) * 0.01; const m = V.mix * (1 - this.off), w = dry * 2; O.OUT[i] = L.clamp(w + (y - w) * m, -1.6, 1.6) * lev; O.GRIT[i] = L.clamp(y - w * 0.8, -1.5, 1.5) * lev; O.GATE[i] = u > 0.02 ? 1 : 0;
          }
        }
      };
    },
    screen: 'curve'
  });

  // ======================= RING MOD =======================
  Parts.add('RingMod', {
    label: 'Ring modulator and frequency shifter', name: 'Ring Mod', sub: 'two sounds make a third', family: 'fx', width: 392, cols: 7, prefix: 'ringmod',
    desc: 'combines two sounds so that neither is left. Without a cable in WITH it uses its own oscillator, which follows NOTE at the Ratio you set. Types: RING (pure), DIODES (the BBC sound), TRANSFORMER, XOR, SMALLER and LARGER (analogue min and max), COMPARE (a pulse), FOLD, SHIFT (Bode: moves every frequency by the same amount), PHASE (one bends the other), CHOP, BITS. Follow keeps the ring quiet when nothing plays. Outs OUT, OTHER (the opposite half: difference, down-shift, larger) and OSC',
    ins: [['IN', 'audio', 'first sound'], ['WITH', 'audio', 'second sound; its own oscillator is used when nothing is patched'], ['NOTE', 'note', 'the notes of the part, so its oscillator stays in tune'], ['RATE', 'cv', 'pitch of its oscillator: 1.0 is three octaves'], ['AMT', 'cv', 'how much'], ['RESET', 'gate', 'restarts its oscillator']],
    outs: [['OUT', 'audio', 'the result'], ['OTHER', 'audio', 'the other half'], ['OSC', 'audio', 'its own oscillator']],
    knobs: [['amt', pct('Amount', 1)], ['ratio', exp('Ratio', 0.0625, 16, 0.55, F.x)], ['hz', { label: 'Shift Hz', min: -1, max: 1, def: 0.55, real: v => Math.sign(v) * v * v * 2000, fmt: v => { const z = Math.sign(v) * v * v * 2000; return (Math.abs(z) < 10 ? z.toFixed(1) : Math.round(z)) + 'Hz'; } }], ['wave', pct('Osc shape', 0)], ['chr', pct('Character', 0.4)], ['fb', pct('Feedback', 0)], ['follow', pct('Follow', 0.3)],
      ['mix', pct('Mix', 0.8, { small: true })], ['level', LEVEL]],
    types: [{ name: 'RING · one times the other', style: 'lab', sub: 'four quadrant multiplier', labels: { chr: 'Leak' } }, { name: 'DIODES · after the BBC', style: 'ems', sub: 'four diodes in a ring', labels: { chr: 'Drop' } }, { name: 'TRANSFORMER · after Bode', style: 'moog', sub: 'iron on both ends', labels: { chr: 'Iron' } }, { name: 'XOR · after the MS-20', style: 'ms', sub: 'squares only', labels: { chr: 'Edge' } }, { name: 'SMALLER · whichever is lower', style: 'serge', sub: 'analogue minimum', labels: { chr: 'Softness' } }, { name: 'LARGER · whichever is higher', style: 'serge', sub: 'analogue maximum', labels: { chr: 'Softness' } },
      { name: 'COMPARE · a pulse', style: 'chip', sub: 'which one is higher', labels: { chr: 'Offset' } }, { name: 'FOLD · added and folded', style: 'buchla', sub: 'after Warps', labels: { chr: 'Folds' } }, { name: 'SHIFT · after Bode 1630', style: 'escher', sub: 'every partial by the same step', labels: { chr: 'Up–down' } }, { name: 'PHASE · one bends the other', style: 'threebody', sub: 'phase modulation of any sound', labels: { chr: 'Depth' } }, { name: 'CHOP · taking turns', style: 'swarm', sub: 'a switch at audio rate', labels: { chr: 'Width' } }, { name: 'BITS · and, or, xor', style: 'glitch', sub: 'numbers mashed together', labels: { chr: 'Rule' } }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.t = 60; this.p = 0; this.q = 0; this.h = new L.Hilbert(); this.d = new L.Delay(0.05); this.e = 0; this.y = 0; this.dc = 0; this.dc2 = 0; this.a = this.b = 0; }
      ev(p, e) { if (!e.on) return; if (p === 'NOTE') this.t = e.midi; else { this.p = 0; this.q = 0; } }
      msg() { return { hz: this.hz, e: this.e }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, x = I.IN, w = I.WITH, c = V.chr, amt = L.clamp(V.amt + (I.AMT ? I.AMT[a] : 0)), hz = Math.min(sr * 0.4, L.note(this.t + (I.RATE ? I.RATE[a] * 36 : 0)) * V.ratio), fs = V.hz * (I.RATE ? L.exp2(I.RATE[a] * 3) : 1); this.hz = T === 8 ? fs : hz; const d = hz / sr, wv = V.wave * 2, lv = V.level * 1.45;
        for (let i = a; i < b; i++) {
          this.p += d; if (this.p >= 1) this.p -= 1; const s = L.sin(this.p), o = wv < 1 ? L.mix(s, L.tri((this.p + 0.25) % 1), wv) : L.mix(L.tri((this.p + 0.25) % 1), L.sqr(this.p, d), wv - 1); O.OSC[i] = o * 0.4;
          const dry = x ? x[i] : 0; let A = dry * 2 + this.y * V.fb * 0.8, B = w ? w[i] * 2 : o; this.e += (Math.abs(dry) * 2 - this.e) * (Math.abs(dry) * 2 > this.e ? 0.02 : 0.0004); let y = 0, z = 0;
          switch (T) {
            case 0: y = A * B; z = y; y += A * c * 0.25; z = A * (1 - B) * 0.6; break; case 1: { const k = c * 0.35, D = v => { v = Math.abs(v) - k; return v > 0 ? v * v / (v + 0.3) * 1.4 : 0; }; y = D(B + A * 0.5) + D(B - A * 0.5) * -1; y *= 1.6; z = D(A + B * 0.5) - D(A - B * 0.5); break; }
            case 2: { this.a += (A - this.a) * 0.005; const q = L.tanh((A - this.a) * (1 + c * 2.5)), r = L.tanh(B * (1 + c * 1.5)); y = L.tanh(q * r * 1.5 + c * 0.1 * r); z = q * 0.7 + y * 0.3; break; } case 3: { const k = 2 + (1 - c) * 30, q = L.tanh(A * k), r = L.tanh(B * k); y = -q * r * 0.7; z = (q + r) * 0.35; break; }
            case 4: case 5: { const k = c * 0.5, m = (A + B) / 2, f = Math.sqrt((A - B) * (A - B) / 4 + k * k * 0.25), lo = m - f, hi = m + f; y = T === 4 ? lo : hi; z = T === 4 ? hi : lo; break; } case 6: y = L.tanh((A - B + (c - 0.4)) * 12) * 0.7; z = A > B ? A : 0; break; case 7: { const k = (A + B + A * B * 0.25) * (0.3 + c * 1.6); y = L.timbre(k) * 0.24; z = L.sin(k * 0.3); break; }
            case 8: { this.q += fs / sr; this.q -= Math.floor(this.q); this.h.run(A); const C = L.sin(this.q + 0.25), Z = L.sin(this.q), up = this.h.re * C - this.h.im * Z, dn = this.h.re * C + this.h.im * Z; y = L.mix(up, dn, c); z = L.mix(dn, up, c); break; } case 9: { this.d.put(A); const k = c * c * 0.006 * sr; y = this.d.get(2 + k * (1 + B)); z = this.d.get(2 + k * (1 - B)); break; }
            case 10: { const g = B > (c - 0.4) * 2 ? 1 : 0; this.b += (g - this.b) * 0.25; y = A * this.b; z = A * (1 - this.b); break; } case 11: { const q = Math.round(L.clamp(A, -1, 1) * 127) + 128, r = Math.round(L.clamp(B, -1, 1) * 127) + 128, k = c * 4 | 0, v = k === 0 ? q & r : k === 1 ? q | r : k === 2 ? q ^ r : (q * r) >> 7; y = ((v & 255) - 128) / 140; z = ((~v & 255) - 128) / 140; break; }
          }
          const g = 1 - V.follow + V.follow * Math.min(1, this.e * 1.6); this.dc += (y - this.dc) * 0.0008; y = (y - this.dc) * g; this.dc2 += (z - this.dc2) * 0.0008; z = (z - this.dc2) * g; this.y = L.tanh(y); y = L.mix(dry * 2, y, amt); O.OUT[i] = L.tanh((y * V.mix + dry * 2 * (1 - V.mix)) * 0.8) * 0.6 * lv; O.OTHER[i] = L.tanh(z * 0.8) * 0.6 * lv;
        }
      }
    },
    screen: 'ring'
  });

  // ======================= DIMENSION =======================
  Parts.add('Dimension', {
    label: 'Dimension widener and chorus (Roland, Massive, Solina)', name: 'Dimension', sub: 'makes it wide', family: 'fx', width: 392, cols: 7, solo: true, wide: () => true,
    desc: 'makes a plain sound wide. Types: DIMENSION 79 (Roland, four buttons on Mode, movement you feel but do not hear), EXPANDER (NI Massive), CHORUS I and CHORUS II (Juno), ENSEMBLE 75 (string machine), DETUNER (a few cents up on one side, down on the other), DOUBLER (a second take that is never on time), HAAS (one side a little late), ROOM (six early reflections), ORBIT (circles your head). Mono below keeps the bass in the middle. Outs OUT, SIDE (only the width)',
    ins: [['IN', 'audio', 'any sound, mono or stereo'], ['RATE', 'cv', 'speed'], ['DEPTH', 'cv', 'depth'], ['WIDTH', 'cv', 'width'], ['OFF', 'gate', 'while high the effect is out: a sudden mono hole in the mix']],
    outs: [['OUT', 'audio', 'wide'], ['SIDE', 'audio', 'only what was added']],
    knobs: [['amt', pct('Amount', 0.6)], ['depth', pct('Depth', 0.45)], ['rate', exp('Rate', 0.03, 9, 0.45, F.hz)], ['width', { label: 'Width', max: 1.5, def: 0.67, fmt: F.pct }], ['tone', exp('Tone', 800, 16000, 0.75, F.hz)], ['low', exp('Mono below', 20, 500, 0.5, F.hz)], ['fb', pct('Regen', 0)], ['mode', steps('Mode', ['1', '2', '3', '4'], 1, { small: true })], ['hiss', pct('Age', 0.1, { small: true })], ['level', LEVEL]],
    types: [{ name: 'DIMENSION 79 · after Roland', style: 'dimension', sub: 'four buttons', off: ['rate'] }, { name: 'EXPANDER · after NI Massive', style: 'massive', sub: 'four small echoes', labels: { depth: 'Size' } }, { name: 'CHORUS I · after Juno-106', style: 'juno', sub: 'slow', off: ['rate'] }, { name: 'CHORUS II · after Juno-106', style: 'juno', sub: 'quicker', off: ['rate'] }, { name: 'ENSEMBLE 75 · string machine', style: 'solina', sub: 'three lines, two motions' }, { name: 'DETUNER · a few cents', style: 'rack', sub: 'up here, down there', labels: { depth: 'Cents' }, off: ['rate'] }, { name: 'DOUBLER · a second take', style: 'reels', sub: 'never quite on time', labels: { depth: 'Sloppiness' } }, { name: 'HAAS · one side late', style: 'paper', sub: 'the ear is fooled', labels: { depth: 'Late by' }, off: ['rate'] }, { name: 'ROOM · six walls', style: 'blueprint', sub: 'first reflections only', labels: { depth: 'Size' }, off: ['rate'] }, { name: 'ORBIT · round your head', style: 'aurora', sub: 'for headphones', labels: { depth: 'Distance' } }],
    core: L => class {
      constructor(c) { this.c = c; this.sr = c.sr; this.d = new L.Delay(0.12); this.ph = 0; this.p2 = 0; this.l = 0; this.t = 0; this.w = [new L.Wander(0.8, 0.3), new L.Wander(0.5, 0.7)]; this.y = 0; this.x = 0; this.g = 1; this.lf = 0; this.hs = 0; }
      ev(p, e) { this.by = e.on; }
      msg() { return { ph: this.ph, by: this.by ? 1 : 0 }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, ms = sr / 1000, s = this.c.side || 1, x = I.IN, D = L.clamp(V.depth + (I.DEPTH ? I.DEPTH[a] : 0)), W = L.clamp(V.width + (I.WIDTH ? I.WIDTH[a] : 0), 0, 1.6), rt = V.rate * (I.RATE ? L.exp2(I.RATE[a] * 4) : 1), d = this.d, tn = L.lp1(V.tone), lo = L.lp1(V.low), M = S.mode | 0, n = b - a, w1 = this.w[0].next(n), w2 = this.w[1].next(n); const hz = T === 0 ? [0.25, 0.5, 0.25, 0.5][M] : T === 2 ? 0.513 : T === 3 ? 0.863 : rt; let q = 0;
        for (let i = a; i < b; i++) {
          const u = x ? x[i] : 0; this.ph += hz / sr; if (this.ph >= 1) this.ph -= 1; this.p2 += 6.1 / sr; if (this.p2 >= 1) this.p2 -= 1; const lf = L.tri((this.ph + 0.25) % 1), hs = V.hiss > 0.01 ? L.noise() * V.hiss * V.hiss * 0.0012 : 0; d.put(L.tanh((u + this.y * V.fb * 0.75) * 1.1) / 1.1 + hs); let y = 0;
          switch (T) {
            case 0: { const dp = [1.1, 1.1, 2.2, 3][M] * (0.4 + D * 1.3), A = d.get((5.5 + dp * lf * s) * ms), B = d.get((5.5 - dp * lf * s) * ms); this.lf += (B - this.lf) * 0.05; y = A - (B - this.lf) * 0.5; break; } case 1: { const k = 0.4 + D * 1.6; y = (d.get((s > 0 ? 9.7 : 12.1) * k * ms) - d.get((s > 0 ? 17.3 : 14.9) * k * ms) * 0.8 + d.get((s > 0 ? 23.9 : 27.1) * k * ms) * 0.6 - d.get((s > 0 ? 33.1 : 30.7) * k * ms) * 0.45) * 0.75; break; }
            case 2: case 3: y = d.get((3.5 + (T === 2 ? 1.85 : 1.85) * (0.4 + D * 1.2) * lf * s) * ms); break; case 4: { for (let k = 0; k < 3; k++) { const m = L.sin(this.ph + k / 3) * 1.6 + L.sin(this.p2 + k / 3) * 0.32; y += d.get((7 + m * (0.3 + D * 1.4) * (s > 0 ? 1 : -1) + k) * ms) * (k === 0 ? 1 : s > 0 ? (k === 1 ? 0.9 : 0.3) : (k === 1 ? 0.3 : 0.9)); } y *= 0.6; break; }
            case 5: { const c = s * (2 + D * 26), sp = 1 - L.exp2(c / 1200), W0 = 40 * ms; this.x += sp; if (this.x >= W0) this.x -= W0; if (this.x < 0) this.x += W0; const x2 = (this.x + W0 / 2) % W0, g = 1 - Math.abs(this.x / W0 * 2 - 1), g2 = 1 - g; y = d.get(this.x + 4) * Math.sqrt(g) + d.get(x2 + 4) * Math.sqrt(g2); y *= 0.85; break; }
            case 6: { const to = (18 + (s > 0 ? 9 : 0) + (s > 0 ? w1 : w2) * D * 12) * ms; this.t += ((this.t ? to : to) - this.t) * (this.t ? 0.0006 : 1); y = d.get(this.t); break; } case 7: y = s > 0 ? d.get((0.4 + D * 34) * ms) : u; break; case 8: { const k = 0.3 + D * 1.7, R = s > 0 ? [4.3, 11.7, 17.9, 23.3, 31.9, 43.1] : [6.1, 9.3, 19.9, 26.3, 29.7, 47.7]; for (let j = 0; j < 6; j++) y += d.get(R[j] * k * ms) * (0.62 - j * 0.08) * (j & 1 ? -1 : 1); break; }
            case 9: { const an = L.sin(this.ph) * s, fr = L.sin(this.ph + 0.25), g = 0.62 + 0.38 * an - (1 - fr) * 0.08 * D; y = d.get((0.35 * (1 - an) + 0.05) * ms) * g * (1.1 - D * 0.3); this.lf += (y - this.lf) * (0.35 + 0.3 * an + 0.25 * (fr + 1) / 2); y = this.lf * 1.3; break; }
          }
          this.l += (y - this.l) * tn; y = this.l; this.y = y; this.g += ((this.by ? 0 : 1) - this.g) * 0.004; const k = V.amt * this.g, sole = T === 7 || T === 9; let o = sole ? L.mix(u, y, k) : (u + y * k * W) * (1 - k * 0.25), side = o - u; this.t2 = (this.t2 || 0) + (side - (this.t2 || 0)) * lo; side -= this.t2; O.OUT[i] = L.clamp(u + side, -1.3, 1.3) * V.level * 1.4; O.SIDE[i] = side * V.level; 
        }
      }
    },
    screen: 'dimension'
  });

  // ======================= FEEDBACK =======================
  Parts.add('Feedback', {
    label: 'Feedback loop (patch effects inside it)', name: 'Feedback', sub: 'a loop you can touch', family: 'fx', width: 392, cols: 7, solo: true, wide: () => true,
    desc: 'a feedback loop that cannot run away. Patch SEND through any effect and back into RETURN, and the effect is repeated for ever; without cables it loops by itself. Types: CLEAN, TAPE (wow, darker each time), TUBE, HOWL (finds the note a room would howl at and holds it), CLIMB (each pass a step higher or lower), FREEZE (HOLD keeps the loop for ever), CRUMBLE (loses bits every pass), OSC (Massive\'s feedback: loops so short that they sing). Time from one thousandth of a second to one second. A limiter holds the loop, so it is safe to turn past 100%. Outs OUT, SEND, ENV',
    ins: [['IN', 'audio', 'what goes into the loop'], ['RETURN', 'audio', 'the loop comes back in here'], ['AMT', 'cv', 'feedback'], ['TIME', 'cv', 'time: 1.0 is two octaves'], ['HOLD', 'gate', 'closes the way in and keeps the loop turning'], ['KILL', 'gate', 'empties the loop'], ['IN GATE', 'gate', 'lets the sound in only while high, for dub throws']],
    outs: [['OUT', 'audio', 'dry and loop'], ['SEND', 'audio', 'the loop, to be patched through effects', true], ['ENV', 'cv', 'how loud the loop is']],
    knobs: [['amt', { label: 'Feedback', max: 1.2, def: 0.5, fmt: F.pct }], ['time', exp('Time', 0.001, 1, 0.75, F.secs)], ['lo', exp('Low cut', 20, 2000, 0.25, F.hz)], ['hi', exp('High cut', 300, 16000, 0.65, F.hz)], ['chr', pct('Character', 0.35)], ['drive', pct('Drive', 0.25)], ['limit', pct('Ceiling', 0.6)], ['sync', steps('Sync', ['FREE', '1/32', '1/16', '1/8T', '1/8', '3/16', '1/4'], 0, { small: true })], ['mix', pct('Mix', 0.45, { small: true })], ['level', LEVEL]],
    types: [{ name: 'CLEAN · nothing in between', style: 'lab', sub: 'a wire', labels: { chr: 'Cross' } }, { name: 'TAPE · darker each time', style: 'reels', sub: 'wow and saturation', labels: { chr: 'Wow' } }, { name: 'TUBE · warmer each time', style: 'tube', sub: 'a small amplifier', labels: { chr: 'Lean' } }, { name: 'HOWL · a room with a microphone', style: 'fault', sub: 'finds its own note', labels: { chr: 'Sharpness' } }, { name: 'CLIMB · a step each time', style: 'escher', sub: 'up or down', labels: { chr: 'Down–up' } }, { name: 'FREEZE · for ever', style: 'aurora', sub: 'HOLD keeps it', labels: { chr: 'Smear' } }, { name: 'CRUMBLE · forgets', style: 'glitch', sub: 'loses bits every pass', labels: { chr: 'Decay' } }, { name: 'OSC · sings', style: 'massive', sub: 'Massive\'s feedback', labels: { chr: 'Fine' } }],
    extra: m => { const t = m.tick; m.tick = () => { t(); if (m._bpm !== Engine.bpm) { m._bpm = Engine.bpm; m.send({ bpm: m._bpm }); } }; },
    core: L => class {
      constructor(c) { this.c = c; this.sr = c.sr; this.d = new L.Delay(2.2); this.D = 0; this.l = this.h = 0; this.lim = 1; this.e = 0; this.ph = 0; this.gi = 1; this.k = 0; this.x = 0; this.ap = [241, 557, 1009].map(n => ({ b: new Float32Array(n + (c.side > 0 ? 23 : 0)), i: 0 })); this.sv = new L.SVF(); this.hold = 0; this.q = 0; this.qn = 0; this.f = 700; this.zc = 0; this.pz = 0; }
      ev(p, e) { if (p === 'HOLD') this.hd = e.on; else if (p === 'KILL') this.kl = e.on; else { this.th = 1; this.op = e.on; } }
      msg() { return { e: this.e, lim: this.lim, hd: this.hd ? 1 : 0, D: this.D / this.sr }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, s = this.c.side || 1, x = I.IN, rt = I.RETURN, c = V.chr; let sec = V.time; if (S.sync) sec = 60 / (S.bpm || 120) * [0, 0.125, 0.25, 1 / 3, 0.5, 0.75, 1][S.sync]; if (I.TIME) sec *= L.exp2(I.TIME[a] * 2); if (T === 7) sec = L.clamp(sec * 0.1 * (1 + (c - 0.35) * 0.1), 0.0004, 0.1); let D = L.clamp(sec * sr - (rt ? 260 + 144 : 0), 1, 2 * sr); if (T === 0) D *= 1 + s * c * 0.12; if (!this.D) this.D = D;
        const lo = L.lp1(V.lo), hi = L.lp1(V.hi), am = L.clamp(V.amt + (I.AMT ? I.AMT[a] : 0), 0, 1.3), dr = 1 + V.drive * V.drive * 5, ceil = 0.12 + V.limit * 0.75, lag = T === 1 ? 0.00025 : 0.0012; if (T === 3) this.sv.set(this.f, 1 + c * 14);
        for (let i = a; i < b; i++) {
          const dry = x ? x[i] : 0; this.D += (D - this.D) * lag; this.ph += 0.9 / sr; if (this.ph >= 1) this.ph -= 1; this.hold += ((this.hd ? 1 : 0) - this.hold) * 0.003; this.gi += ((this.th && !this.op ? 0 : 1) - this.gi) * 0.003; this.k += ((this.kl ? 1 : 0) - this.k) * 0.004;
          let z = this.d.get(this.D * (T === 1 ? 1 + c * c * 0.012 * (L.sin(this.ph) + 0.3 * L.sin(this.ph * 7)) : 1) + 1), y = rt ? rt[i] * 2 : z;
          switch (T) {
            case 1: y = L.tanh(y * dr * 1.15) / dr / 1.08; break; case 2: y = L.asym(y * dr, c * 0.8) / dr; break; case 3: { const q = y; if (q > 0 && this.pz <= 0) { const p = sr / Math.max(1, this.zc); if (p > 90 && p < 4000) this.f += (p - this.f) * 0.02; this.zc = 0; } this.zc++; this.pz = q; this.sv.run(q); y = L.tanh((this.sv.bp * this.sv.k * (0.5 + c) + q * (1 - c * 0.7)) * dr) / dr * 1.08; break; }
            case 4: { const st = [-12, -7, -5, -2, -1, 1, 2, 5, 7, 12][Math.min(9, c * 10 | 0)], W0 = 0.06 * sr, r = 1 - L.exp2(st / 12); this.x += r; if (this.x >= W0) this.x -= W0; if (this.x < 0) this.x += W0; const g = 1 - Math.abs(this.x / W0 * 2 - 1); y = rt ? y : this.d.get(this.D + this.x) * Math.sqrt(g) + this.d.get(this.D + (this.x + W0 / 2) % W0) * Math.sqrt(1 - g); y = L.tanh(y * dr) / dr * 1.02; break; }
            case 5: { for (const q of this.ap) { const v = q.b[q.i], w = y + v * c * 0.7; q.b[q.i] = w; if (++q.i >= q.b.length) q.i = 0; y = v - w * c * 0.7; if (c < 0.02) break; } break; } case 6: { const n = L.exp2(9 - c * 6); this.qn += 1 - c * 0.8; if (this.qn >= 1) { this.qn -= 1; this.q = Math.round(L.tanh(y * dr) / dr * n) / n; } y = this.q; break; } default: y = L.tanh(y * dr) / dr;
          }
          if (this.hold < 0.99 || T !== 5) { const f = T === 5 ? 1 - this.hold : 1; const l0 = this.l + (y - this.l) * hi; this.l = l0; this.h += (l0 - this.h) * lo; y = L.mix(y, l0 - this.h, f); }
          const g = L.mix(am, T === 5 ? 1 : 0.995, this.hold), pk = Math.abs(y * g); this.lim = pk * this.lim > ceil ? Math.max(0.05, this.lim * 0.996) : this.lim + (1 - this.lim) * 0.00006; const lp = y * g * (this.hold > 0.99 && T === 5 ? 1 : this.lim) * (1 - this.k); this.d.put(L.clamp(dry * this.gi * (1 - this.hold) + lp, -1.5, 1.5)); this.e += (Math.abs(y) - this.e) * 0.0008;
          O.SEND[i] = L.clamp(dry * this.gi * (1 - this.hold) + lp, -1.2, 1.2) * 0.5 ; O.OUT[i] = L.clamp(dry * (1 - V.mix * 0.6) + L.tanh(y) * V.mix, -1.2, 1.2) * V.level * 1.5; O.ENV[i] = Math.min(1, this.e * 2);
        }
      }
    },
    screen: 'loop'
  });
})();
