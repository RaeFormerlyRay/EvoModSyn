// partfilter.js: the workshop's filters: Low Pass, High Pass, Multi Filter (every NI Massive filter and more), Comb and
// Filter Bank. The circuits themselves (transistor ladder, diode ladder, Korg-35, state variable) are the filter cells in
// parts.js; a type is a way of wiring, driving and listening to them.
'use strict';
(() => {
  const { F, pct, bip, exp, steps } = Parts;
  const CUT = (def, o = {}) => exp('Cutoff', 20, 18000, def, F.hz, o), RES = pct('Resonance', 0.25), ENV = bip('CV amt', 0.75), FMK = pct('FM', 0.3, { small: true }), KEY = pct('Key track', 0.3, { small: true }), DRIVE = pct('Drive', 0.2), MIX = pct('Mix', 1, { small: true }), LEVEL = pct('Level', 0.75, { small: true });
  const IN = ['IN', 'audio', 'the sound to filter: voices and stereo stay apart'], NOTE = ['NOTE', 'note', 'the notes of the part, so the filter can follow the pitch (Key track)'], CV = ['CUT', 'cv', 'moves the cutoff, up to seven octaves: patch an envelope or an LFO'], FM = ['FM', 'audio', 'an oscillator shakes the cutoff'], RESIN = ['RES', 'cv', 'resonance'];

  // ======================= LOW PASS =======================
  Parts.add('LowPass', {
    label: 'Low-pass filter (Moog, MS-20, 303, Jupiter, Prophet)', name: 'Low Pass', sub: 'voltage controlled filter', family: 'fx', width: 392, cols: 7, prefix: 'lowpass',
    desc: 'low-pass filter in thirteen circuits: LADDER 70 (Moog), SILVER 82 (TB-303 diode), PATCH 78 (MS-20), JOVE 81 (Jupiter-8), FIVE 78 (Prophet-5), SEM 74 (Oberheim), SEMI 71 (ARP), CASE 69 (EMS), STEINER, KRUGLY (Polivoks), INSECT (Wasp), VACTROL (Buchla), MELT (its own output bends it). Slope goes from 6 to 24 dB; Character is the circuit\'s own trait; high Resonance sings. CUT takes an envelope, FM an oscillator, RETURN closes a feedback loop of your own (patch SEND through anything and back), PING strikes the filter. Outs OUT, BAND, SEND',
    ins: [IN, NOTE, CV, FM, RESIN, ['RETURN', 'audio', 'added inside the filter: patch SEND through an effect and back in here'], ['PING', 'gate', 'strikes the filter: with much resonance it rings like a drum']],
    outs: [['OUT', 'audio', 'low-pass'], ['BAND', 'audio', 'band-pass from the same circuit'], ['SEND', 'audio', 'the output again, ready to make a loop back into RETURN', true]],
    knobs: [['cut', CUT(0.55)], ['res', RES], ['env', ENV], ['drive', DRIVE], ['chr', pct('Character', 0.3)], ['slope', { label: 'Slope', def: 1, fmt: v => Math.round(6 + v * 18) + 'dB' }], ['fm', { ...FMK, small: false }],
      ['key', KEY], ['ret', pct('Return', 0.5, { small: true })], ['mix', MIX], ['level', LEVEL]],
    types: [{ name: 'LADDER 70 · after Moog 904A', style: 'moog', sub: 'transistor ladder', labels: { chr: 'Bass' } }, { name: 'SILVER 82 · after TB-303', style: 'silver', sub: 'diode ladder', labels: { chr: 'Accent' }, off: ['slope'] }, { name: 'PATCH 78 · after Korg MS-20', style: 'ms', sub: 'it screams', labels: { chr: 'Scream' } }, { name: 'JOVE 81 · after Jupiter-8', style: 'jove', sub: 'four soft stages', labels: { chr: 'Saturate' } },
      { name: 'FIVE 78 · after Prophet-5', style: 'five', sub: 'Curtis chip', labels: { chr: 'Lean' } }, { name: 'SEM 74 · after Oberheim', style: 'arp', sub: 'low, notch, high', labels: { chr: 'LP–N–HP' } }, { name: 'SEMI 71 · after ARP 2600', style: 'semi', sub: 'dark and round', labels: { chr: 'Softness' } }, { name: 'CASE 69 · after EMS VCS 3', style: 'ems', sub: 'starved diodes', labels: { chr: 'Starve' } },
      { name: 'STEINER · brute loop', style: 'steiner', sub: 'eats its own tail', labels: { chr: 'Brute' } }, { name: 'KRUGLY · after Polivoks', style: 'soviet', sub: 'no capacitors at all', labels: { chr: 'Slew' } }, { name: 'INSECT · after EDP Wasp', style: 'wasp', sub: 'digital chips, misused', labels: { chr: 'Buzz' } }, { name: 'VACTROL · after Buchla 292', style: 'buchla', sub: 'a lamp and a resistor', labels: { chr: 'Lag' } }, { name: 'MELT · bends itself', style: 'fault', sub: 'cutoff moved by the sound', labels: { chr: 'Melt' } }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.t = 60; this.x1 = 0; this.lad = new L.Lad(); this.k = new L.K35(); this.ac = new L.Acid(); this.sv = new L.Sv(); this.s2 = new L.Sv(); this.lp = 0; this.y = 0; this.vc = 0; this.pg = 0; this.f = 1000; this.dc = 0; }
      ev(p, e) { if (!e.on) return; if (p === 'NOTE') this.t = e.midi; else this.pg = 1; }
      msg() { return { f: this.f, r: this.r }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, c = V.chr, x = I.IN, cv = I.CUT, fm = I.FM, rt = I.RETURN, lad = this.lad, sv = this.sv, s2 = this.s2, k35 = this.k, ac = this.ac, fk = V.fm * V.fm * 5, g = 0.8 + V.drive * V.drive * 14, amt = V.env * Math.abs(V.env), sl = V.slope * 3, si = sl | 0, sf = sl - si, lv = V.level * 1.3, out = O.OUT, band = O.BAND, send = O.SEND, mk = 1 / Math.pow(g, 0.62);
        let r = V.res + (I.RES ? I.RES[a] : 0); r = r < 0 ? 0 : r > 1.05 ? 1.05 : r; this.r = r; const fix = !cv && !fm && T !== 12 && T !== 11; let fc = 0;
        lad.ota = T === 3 ? 1 + c * 1.6 : T === 4 ? 0.8 : T === 7 ? 1.4 + c * 2 : 0; lad.bias = T === 4 ? c * 0.55 : T === 7 ? 0.1 + c * 0.5 : 0; k35.clip = T === 2 ? 0.7 + c * 1.6 : 0.9; sv.soft = T === 9 ? 0.05 : T === 10 ? 0.5 : 0.25;
        const tune = f => { fc = f; if (f > 19000) fc = 19000; switch (T) { case 0: lad.set(fc, r * 4.7); break; case 1: ac.set(fc, r * 1.02); break; case 2: k35.set(fc, r * 2.15); break; case 3: lad.set(fc, r * 4.7); break; case 4: lad.set(fc, r * 4.8); break; case 5: { const q = 0.55 + r * r * 30; sv.set(fc, q); break; } case 6: lad.set(Math.min(fc, 12000 - c * 5000), r * 4.6); break; case 7: lad.set(fc, r * 4.4); break; case 8: k35.set(fc, r * 1.9); break; case 9: case 10: sv.set(fc, 0.6 + r * r * 40); break; case 11: sv.set(fc, 0.55 + r * 2.4); break; case 12: lad.set(fc, r * 4.5); break; } };
        const kf = L.exp2((this.t - 60) / 12 * V.key) * V.cut; if (fix) tune(kf);
        for (let i = a; i < b; i++) {
          let q = x ? x[i] : 0; const dry = q; q = q * 2 * g + (rt ? L.tanh(rt[i] * 2 * V.ret * 2.4) : 0) + L.rnd() * 1e-5; if (this.pg > 0.001) { q += this.pg * 2.5; this.pg *= 0.9; }
          if (!fix) { let m = (cv ? cv[i] * amt * 7 : 0) + (fm ? fm[i] * fk : 0); if (T === 11) { this.vc += (m - this.vc) * (m > this.vc ? 0.004 : 0.00006 + 0.004 * (1 - c) * (1 - c)); m = this.vc; } if (T === 12) m += this.y * c * c * 5 + (this.lp += (this.y * this.y - this.lp) * 0.002) * c * 3; tune(kf * L.exp2(m)); }
          const mid = (q + this.x1) * 0.5; let y = 0, z = 0; this.x1 = q;
          for (let n = 0; n < 2; n++) {
            const u = n ? q : mid; let o, w;
            switch (T) {
              case 1: o = ac.run(L.tanh(u * 0.5) * (1 + c * r * 0.8)) * (r < 1 ? 1.95 - 1.1 * r : 0.85); o = L.tanh(o * (1.7 + c)); w = ac.b * 2; break;
              case 2: { o = k35.run(u * 0.5); if (sl < 2.5) { o = L.mix(k35.bp + o, o, sl / 2.5); } o *= 1.7; w = k35.bp; break; }
              case 5: { const l = sv.run(u * 0.55), m = c * 2; o = m < 1 ? l + sv.hp * m : l * (2 - m) + sv.hp; o *= 1.5; w = sv.bp * 1.2; if (sl > 1.5 && c < 0.5) { s2.g = sv.g; s2.k = 1.2; o = L.mix(o, s2.run(o), (sl - 1.5) / 1.5); } break; }
              case 8: { o = k35.run(L.tanh(u * 0.5 + this.br * c * 2.2 || 0)); this.br = o; o *= 1.6; w = k35.bp; break; }
              case 9: { const l = sv.run(L.tanh(u * 0.55)), s = 0.02 + (1 - c) * (1 - c) * 0.7; sv.a = L.tanh(sv.a * 0.8) / 0.8; let d = l - (this.sw || 0); d = d > s ? s : d < -s ? -s : d; this.sw = (this.sw || 0) + d; o = this.sw * 1.6; w = sv.bp; break; }
              case 10: { const l = sv.run(L.asym(u * 0.6, 0.2)); sv.b = L.tanh(sv.b * (0.7 + c)) / (0.7 + c); o = L.mix(l, l > 0 ? Math.sqrt(l) : -Math.sqrt(-l), c * 0.5) * 1.4 + L.noise() * c * 0.004 * r; w = sv.bp; break; }
              case 11: o = sv.run(L.tanh(u * 0.55)); o *= 1.7; w = sv.bp; break;
              default: { lad.run(T === 0 ? u * (0.62 + r * c * 1.5) : u * 0.62); const A = si === 0 ? lad.p1 : si === 1 ? lad.p2 : si === 2 ? lad.p3 : lad.p4, B = si === 0 ? lad.p2 : si === 1 ? lad.p3 : lad.p4; o = (A + (B - A) * sf) * (1.5 + (T === 0 ? 0 : r * 0.7)); w = (lad.p2 - lad.p3) * 2.6; if (T === 6) o = L.tanh(o * (1 + c * 0.7)); }
            }
            y += o; z += w;
          }
          y *= 0.5; z *= 0.5; this.y = y > 1.5 ? 1.5 : y < -1.5 ? -1.5 : y; this.dc += (y - this.dc) * 0.0008; y = L.tanh((y - this.dc) * 0.62) * mk * (0.8 + 0.2 * g) ; if (y > 1.4) y = 1.4; else if (y < -1.4) y = -1.4;
          const m = V.mix; out[i] = (y * m + dry * 1.4 * (1 - m)) * lv; band[i] = L.tanh(z * 0.7) * mk * lv * 1.2; send[i] = L.tanh(y) * 0.5; 
        }
        this.f = fc;
      }
    },
    screen: 'response'
  });

  // ======================= HIGH PASS =======================
  Parts.add('HighPass', {
    label: 'High-pass filter (MS-20, Moog 904B, Big Knob)', name: 'High Pass', sub: 'takes the bottom out', family: 'fx', width: 392, cols: 7, prefix: 'highpass',
    desc: 'high-pass filter in ten circuits: PATCH 78 (MS-20, screams), MODULAR 65 (Moog 904B), JOVE 81, GRAND 77 (CS-80, resonant), SEM 74, STEINER, BIG KNOB (the dub engineer\'s stepped filter), CHORUS 82 (Juno, position 0 adds bass), CLIFF (48 dB), HOLLOW (high-pass that keeps one bass note). DUCK in with the Duck knob lifts the cutoff while a kick plays, which clears room for it. Outs OUT, LOW (what was taken away), ENV (the follower)',
    ins: [IN, NOTE, CV, FM, RESIN, ['DUCK', 'audio', 'another sound, usually the kick: while it plays the cutoff rises'], ['CUTGATE', 'gate', 'while high the filter jumps up by Throw: a bass cut on demand']],
    outs: [['OUT', 'audio', 'high-pass'], ['LOW', 'audio', 'only what the filter took away'], ['ENV', 'cv', 'the loudness of DUCK as a voltage']],
    knobs: [['cut', CUT(0.3)], ['res', { ...RES, def: 0.15 }], ['env', ENV], ['drive', DRIVE], ['chr', pct('Character', 0.3)], ['duck', pct('Duck', 0.4)], ['fm', { ...FMK, small: false }],
      ['throw', pct('Throw', 0.5, { small: true })], ['rel', exp('Release', 0.02, 1.5, 0.4, F.secs, { small: true })], ['key', KEY], ['mix', MIX], ['level', LEVEL]],
    types: [{ name: 'PATCH 78 · after Korg MS-20', style: 'ms', sub: 'the other half', labels: { chr: 'Scream' } }, { name: 'MODULAR 65 · after Moog 904B', style: 'moog', sub: 'ladder upside down', labels: { chr: 'Slope' } }, { name: 'JOVE 81 · after Jupiter-8', style: 'jove', sub: 'one gentle pole', labels: { chr: 'Presence' }, off: ['res'] }, { name: 'GRAND 77 · after CS-80', style: 'grand', sub: 'sings on top', labels: { chr: 'Brilliance' } }, { name: 'SEM 74 · after Oberheim', style: 'arp', sub: 'clear two pole', labels: { chr: 'HP–N' } }, { name: 'STEINER · brute loop', style: 'steiner', sub: 'eats its own tail', labels: { chr: 'Brute' } },
      { name: 'BIG KNOB · dub desk', style: 'dub', sub: 'ten clicks, one coil', labels: { chr: 'Coil' }, off: ['res', 'key'] }, { name: 'CHORUS 82 · after Juno-106', style: 'juno', sub: 'four positions', labels: { chr: 'Bass lift' }, off: ['res', 'key'] }, { name: 'CLIFF · 48 dB', style: 'lab', sub: 'nothing below', labels: { chr: 'Edge' } }, { name: 'HOLLOW · keeps the root', style: 'aurora', sub: 'one bass note left in', labels: { chr: 'Root' } }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.t = 60; this.x1 = 0; this.k = new L.K35(true); this.lad = new L.Lad(); this.sv = [0, 1, 2, 3].map(() => new L.Sv()); this.e = 0; this.th = 0; this.l = 0; this.l2 = 0; this.br = 0; this.f = 100; }
      ev(p, e) { if (p === 'NOTE') { if (e.on) this.t = e.midi; } else this.gt = e.on; }
      msg() { return { f: this.f, e: this.e }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, c = V.chr, x = I.IN, cv = I.CUT, fm = I.FM, dk = I.DUCK, [sv, s2, s3, s4] = this.sv, k35 = this.k, lad = this.lad, g = 0.8 + V.drive * V.drive * 12, mk = 1 / Math.pow(g, 0.7), fk = V.fm * V.fm * 5, amt = V.env * Math.abs(V.env), rel = L.co(V.rel), at = L.co(0.002), lv = V.level * 1.35; let r = L.clamp(V.res + (I.RES ? I.RES[a] : 0)), fc = 0;
        const STEP = [70, 100, 150, 250, 500, 1000, 2000, 3000, 5000, 7500], fix = !cv && !fm && !dk && !this.gt && this.e < 0.001 && this.th < 0.001; k35.clip = 0.6 + c * 1.4;
        const tune = f => { fc = f < 20 ? 20 : f > 16000 ? 16000 : f; switch (T) { case 0: k35.set(fc, r * 2.1); break; case 1: lad.set(fc, r * 2.2); break; case 3: sv.set(fc, 0.6 + r * r * 18); break; case 4: sv.set(fc, 0.55 + r * r * 12); break; case 5: k35.set(fc, r * 1.9); break; case 6: { let z = 0; while (z < 9 && fc > STEP[z] * 1.2) z++; fc = STEP[z]; sv.set(fc, 1 + c * 1.6); this.o1 = L.tan(fc, 2 * sr); break; } case 7: { const p = V.cut < 60 && fc < 70 ? 0 : fc < 150 ? 1 : fc < 450 ? 2 : 3; this.jp = p; fc = [70, 20, 225, 700][p]; this.o1 = L.tan(fc, 2 * sr); break; } case 8: sv.set(fc, 0.51 + r * 3); s2.set(fc, 0.6); s3.set(fc, 0.9); s4.set(fc, 2.56 + c * 4); break; case 9: sv.set(fc, 0.6 + r * 6); s2.set(L.note(this.t > 52 ? this.t - 12 * Math.ceil((this.t - 52) / 12) : this.t), 6); break; default: this.o1 = L.tan(fc, 2 * sr); } };
        const kf = V.cut * L.exp2((this.t - 60) / 12 * V.key); if (fix) tune(kf);
        for (let i = a; i < b; i++) {
          const dry = x ? x[i] : 0, q = dry * 2 * g + L.rnd() * 1e-5; if (dk) { const e = Math.min(1, Math.abs(dk[i]) * 2); this.e += (e - this.e) * (e > this.e ? at : rel); } else this.e *= 0.999; this.th += ((this.gt ? 1 : 0) - this.th) * 0.004; O.ENV[i] = this.e;
          if (!fix) tune(kf * L.exp2((cv ? cv[i] * amt * 7 : 0) + (fm ? fm[i] * fk : 0) + this.e * V.duck * 5 + this.th * V.throw * 7));
          const mid = (q + this.x1) * 0.5; this.x1 = q; let y = 0;
          for (let n = 0; n < 2; n++) {
            const u = n ? q : mid; let o;
            switch (T) {
              case 0: o = k35.run(u * 0.55) * 1.7; break; case 1: { lad.run(u * 0.6); const A = lad.p0 - 2 * lad.p1 + lad.p2, B = lad.p0 - 4 * lad.p1 + 6 * lad.p2 - 4 * lad.p3 + lad.p4; o = L.mix(A, B, c) * (1.7 + r); break; }
              case 3: { sv.run(L.tanh(u * 0.5)); o = (sv.hp + sv.bp * c * 0.8) * 1.9; break; } case 4: { const l = sv.run(L.tanh(u * 0.5)); o = (sv.hp + l * c) * 1.9; break; } case 5: { o = k35.run(L.tanh(u * 0.5 + this.br * c * 1.8)); this.br = o; o *= 1.7; break; }
              case 6: { const h = 1 / (1 + this.o1), v = (u - this.l) * this.o1 * h, l = v + this.l; this.l = l + v; const z = u - l; sv.run(z * 0.5); const s = L.tanh(sv.lp * (1 + c * 3)); o = (sv.hp + s * c * 0.12) * 2; break; }
              case 7: { const h = 1 / (1 + this.o1), v = (u - this.l) * this.o1 * h, l = v + this.l; this.l = l + v; o = this.jp === 0 ? u + l * (0.4 + c * 1.6) : this.jp === 1 ? u : u - l; break; }
              case 8: sv.run(u * 0.5); s2.run(sv.hp); s3.run(s2.hp); s4.run(s3.hp); o = s4.hp * 2; break;
              case 9: sv.run(u * 0.5); s2.run(u * 0.5); o = sv.hp * 2 + s2.bp * s2.k * c * 3; break;
              default: { const h = 1 / (1 + this.o1), v = (u - this.l) * this.o1 * h, l = v + this.l; this.l = l + v; o = u - l; this.l2 += (o - this.l2) * 0.35; o += (o - this.l2) * c * 1.6; }
            }
            y += o;
          }
          y = L.tanh(y * 0.5 * 0.55) / 0.55 * mk * 0.5; const m = V.mix; O.OUT[i] = (y * m + dry * (1 - m)) * lv * 1.15; O.LOW[i] = L.clamp(dry - y * (T === 0 || T === 5 ? 0.9 : 1), -1, 1) * lv;
        }
        this.f = fc;
      }
    },
    screen: 'response'
  });

  // ======================= MULTI FILTER =======================
  const XP = ['LP 4', 'LP 3', 'LP 2', 'LP 1', 'HP 3', 'HP 2', 'HP 1', 'BP 4', 'BP 2', 'NOTCH', 'PHASE', 'HP2+LP1', 'HP3+LP1', 'NOTCH+LP', 'PHASE+LP'];
  Parts.add('MultiFilter', {
    label: 'Multi filter (all NI Massive filters, Xpander modes)', name: 'Multi Filter', sub: 'every shape there is', family: 'fx', width: 392, cols: 7, prefix: 'mfilter', wide: m => m.params.split.n !== 0.5,
    desc: `one filter with sixteen shapes, including all of NI Massive's: LOW 4, LOW 2, HIGH 4, HIGH 2, BAND, BAND REJECT, DOUBLE NOTCH, ALLPASS, SCREAM, DAFT, ACID; then XPANDER (its fifteen pole mixes, set with Mode [${XP.join(', ')}]), TWIN PEAKS, VOWEL, PHASE 8, MORPH. Width sets how far the edges are apart. Split moves the left and right cutoff apart, so a plain sound becomes stereo. Outs OUT, REST (everything the filter took away: patch it into a second filter)`,
    ins: [IN, NOTE, CV, FM, RESIN, ['WIDTH', 'cv', 'bandwidth, vowel or morph'], ['MODE', 'clock', 'every trigger goes to the next pole mix (XPANDER)']],
    outs: [['OUT', 'audio', 'filtered'], ['REST', 'audio', 'what was taken away']],
    knobs: [['cut', CUT(0.55)], ['res', RES], ['wid', pct('Width', 0.3)], ['env', ENV], ['drive', DRIVE], ['split', bip('Split')], ['fm', { ...FMK, small: false }], ['mode', steps('Mode', XP, 0, { small: true })], ['key', KEY], ['mix', MIX], ['level', LEVEL]],
    types: [['LOW 4 · 24 dB', 'massive', 'smooth and steep'], ['LOW 2 · 12 dB', 'massive', 'open'], ['HIGH 4 · 24 dB', 'massive2', 'thin air'], ['HIGH 2 · 12 dB', 'massive2', 'lighter'], ['BAND · two edges', 'massive3', 'telephone to full'], ['BAND REJECT · a hole', 'massive3', 'cut out the middle'], ['DOUBLE NOTCH · two holes', 'massive2', 'slow phaser'], ['ALLPASS · only phase', 'lab', 'mix it with the dry', { wid: 'Stages' }], ['SCREAM · feedback inside', 'massive', 'grit in the loop', { wid: 'Scream' }], ['DAFT · loves FM', 'aurora', 'glassy and wild', { wid: 'Fizz' }], ['ACID · diode ladder', 'silver', 'squelch', { wid: 'Accent' }],
      ['XPANDER · fifteen modes', 'xpander', 'poles added and taken away', { wid: 'Edge' }], ['TWIN PEAKS · two hills', 'twin', 'apart by Width', { wid: 'Apart' }], ['VOWEL · a mouth', 'mouth', 'A E I O U', { wid: 'Vowel' }], ['PHASE 8 · eight stages', 'small', 'moving combs', { wid: 'Spread' }], ['MORPH · low to high', 'plasma', 'one knob through all', { wid: 'Morph' }]].map(([name, style, sub, labels]) => ({ name, style, sub, labels, off: name.startsWith('XPANDER') ? [] : ['mode'] })),
    core: L => {
      const MX = [[0, 0, 0, 0, 1], [0, 0, 0, 1, 0], [0, 0, 1, 0, 0], [0, 1, 0, 0, 0], [1, -3, 3, -1, 0], [1, -2, 1, 0, 0], [1, -1, 0, 0, 0], [0, 0, 2, -4, 2], [0, 1.6, -1.6, 0, 0], [1, -2, 2, 0, 0], [1, -6, 12, -8, 0], [0, 1.4, -2.8, 1.4, 0], [0, 1.8, -5.4, 5.4, -1.8], [0, 1, -2, 2, 0], [0, 1, -6, 12, -8]];
      return class {
        constructor(c) { this.c = c; this.sr = c.sr; this.t = 60; this.x1 = 0; this.lad = new L.Lad(); this.ac = new L.Acid(); this.k = new L.K35(); this.s = [0, 1, 2].map(() => new L.Sv()); this.ap = new Float64Array(8); this.y = 0; this.f = 1000; this.st = 0; }
        ev(p, e) { if (!e.on) return; if (p === 'NOTE') this.t = e.midi; else this.st++; }
        msg() { return { f: this.f, w: this.w, mode: this.mo }; }
        run(I, O, V, P, S, a, b) {
          const T = S.type | 0, sr = this.sr, x = I.IN, cv = I.CUT, fm = I.FM, lad = this.lad, [s1, s2, s3] = this.s, ac = this.ac, g = 0.8 + V.drive * V.drive * 12, mk = 1 / Math.pow(g, 0.68), fk = V.fm * V.fm * (T === 9 ? 9 : 5), amt = V.env * Math.abs(V.env), r = L.clamp(V.res + (I.RES ? I.RES[a] : 0)), w = L.clamp(V.wid + (I.WIDTH ? I.WIDTH[a] : 0)), mo = this.mo = (S.mode + this.st) % 15, M = MX[mo], ap = this.ap; this.w = w; let fc = 0;
          lad.ota = 0; const Q = 0.55 + r * r * 16, VW = [[730, 1090, 2440], [530, 1840, 2480], [300, 2300, 3000], [570, 840, 2410], [320, 800, 2240]];
          const tune = f => { fc = f < 20 ? 20 : f > 18000 ? 18000 : f; switch (T) { case 0: case 2: case 8: lad.set(fc, r * (T === 2 ? 2.4 : 4.6)); break; case 1: case 3: s1.set(fc, Q); break; case 4: s1.set(fc * L.exp2(-w * 2.5), 0.6 + r * 5); s2.set(fc * L.exp2(w * 2.5), 0.6 + r * 5); break; case 5: s1.set(fc * L.exp2(-0.15 - w * 2), 0.6 + r * 4); s2.set(fc * L.exp2(0.15 + w * 2), 0.6 + r * 4); break; case 6: s1.set(fc * L.exp2(-0.4 - w * 1.8), 0.4 + r * 3); s2.set(fc * L.exp2(0.4 + w * 1.8), 0.4 + r * 3); break; case 9: s1.set(fc, 0.7 + r * r * 30); break; case 10: ac.set(fc, r * 1.02); break; case 11: lad.set(fc, r * 4.3); break; case 12: s1.set(fc * L.exp2(-w * 1.6), 1 + r * r * 24); s2.set(fc * L.exp2(w * 1.6), 1 + r * r * 24); break; case 13: { const z = w * 3.999, j = z | 0, h = z - j, sh = fc / 1000; const A = VW[j], B = VW[j + 1], q = 4 + r * 14; s1.set(L.mix(A[0], B[0], h) * sh, q); s2.set(L.mix(A[1], B[1], h) * sh, q * 1.3); s3.set(L.mix(A[2], B[2], h) * sh, q * 1.5); break; } case 15: s1.set(fc, Q); break; case 7: case 14: { const n = T === 7 ? 2 + Math.round(w * 6) : 8; this.n = n; for (let k = 0; k < n; k++) { const t = L.tan(Math.min(sr * 0.45, T === 7 ? fc : fc * L.exp2((k - 3.5) * w * 0.8))); (this.ac2 || (this.ac2 = new Float64Array(8)))[k] = (t - 1) / (t + 1); } break; } } };
          const kf = V.cut * L.exp2((this.t - 60) / 12 * V.key + (this.c.side * V.split) * 1.5), fix = !cv && !fm && T !== 9; if (fix) tune(kf);
          for (let i = a; i < b; i++) {
            const dry = x ? x[i] : 0, q = dry * 2 * g + L.rnd() * 1e-5; if (!fix) tune(kf * L.exp2((cv ? cv[i] * amt * 7 : 0) + (fm ? fm[i] * fk : 0) + (T === 9 ? this.y * w * w * 3 : 0))); let y = 0;
            if (T === 7 || T === 14) { let u = L.tanh((q * 0.5 + this.y * r * (T === 7 ? 0.7 : 0.88)) * 0.9); const C = this.ac2; for (let k = 0; k < this.n; k++) { const o = C[k] * u + ap[k]; ap[k] = u - C[k] * o; u = o; } this.y = u; y = T === 7 ? u * 2 : (u + q * 0.5); }
            else {
              const mid = (q + this.x1) * 0.5;
              for (let n = 0; n < 2; n++) {
                const u = n ? q : mid; let o;
                switch (T) {
                  case 0: o = lad.run(u * 0.6 * (1 + r * 0.7)) * 1.75; break; case 1: o = s1.run(L.tanh(u * 0.5)) * 2; break; case 2: lad.run(u * 0.6); o = (lad.p0 - 4 * lad.p1 + 6 * lad.p2 - 4 * lad.p3 + lad.p4) * 1.8; break; case 3: s1.run(L.tanh(u * 0.5)); o = s1.hp * 2; break;
                  case 4: s1.run(L.tanh(u * 0.5)); o = s2.run(s1.hp) * 2; break; case 5: { const l = s1.run(L.tanh(u * 0.5)); s2.run(L.tanh(u * 0.5)); o = (l + s2.hp) * 1.9; break; } case 6: { const z = L.tanh(u * 0.5); s1.run(z); const n1 = s1.lp + s1.hp; s2.run(n1); o = (s2.lp + s2.hp) * 2; break; }
                  case 8: { const z = lad.run(u * 0.6 - L.tanh(this.y * (1 + w * 14)) * w * 0.9); this.y = z; o = L.tanh(z * (1 + w * 2.5)) * 1.7; break; } case 9: { s1.soft = 0.02; const l = s1.run(L.tanh(u * 0.5)); this.y = L.tanh(s1.bp); o = l * 2; break; } case 10: o = L.tanh(ac.run(L.tanh(u * 0.5) * (1 + w * r)) * (r < 1 ? 2.2 - 1.2 * r : 1) * (1.4 + w)) * 1.5; break;
                  case 11: lad.run(u * 0.6); o = (M[0] * lad.p0 + M[1] * lad.p1 + M[2] * lad.p2 + M[3] * lad.p3 + M[4] * lad.p4) * (1.6 + r * 0.6); o = L.mix(o, L.tanh(o * 1.6), w); break; case 12: { const z = L.tanh(u * 0.5); s1.run(z); s2.run(z); o = (s1.bp * (0.35 + s1.k) + s2.bp * (0.35 + s2.k)) * 1.7; break; }
                  case 13: { const z = L.tanh(u * 0.5); s1.run(z); s2.run(z); s3.run(z); o = (s1.bp * s1.k + s2.bp * s2.k * 0.7 + s3.bp * s3.k * 0.4) * 4.6; break; } case 15: { const l = s1.run(L.tanh(u * 0.5)), m = w * 3; o = m < 1 ? L.mix(l, s1.bp * s1.k * 1.4, m) : m < 2 ? L.mix(s1.bp * s1.k * 1.4, s1.hp, m - 1) : L.mix(s1.hp, l + s1.hp, m - 2); o *= 2; break; }
                }
                y += o;
              }
              y *= 0.5;
            }
            this.x1 = q; y = L.tanh(y * 0.5) * mk; const m = V.mix; O.OUT[i] = (y * m + dry * (1 - m)) * V.level * 1.45; O.REST[i] = L.clamp(dry - y, -1, 1) * V.level;
          }
          this.f = fc;
        }
      };
    },
    screen: 'response'
  });

  // ======================= COMB =======================
  Parts.add('Comb', {
    label: 'Comb and phase filter (Karplus, flanger, barber pole)', name: 'Comb', sub: 'short, tuned echoes', family: 'fx', width: 392, cols: 7, prefix: 'comb', wide: m => m.params.width.n > 0.02,
    desc: 'delays so short that they make pitches. Types: COMB + and COMB − (Massive\'s comb, bright or hollow), STRING (plucks by itself from PLUCK), TUBE (a pipe that overblows), FLANGE (tape reels), PHASER (twelve stages), BARBER (rises or falls for ever), DIFFUSE (a smear like a tiny room), SCATTER (eight echoes at once), TWO COMBS (a chord of two). Tune or NOTE sets the pitch, Feedback the ring, Damp the brightness. Outs OUT, WET, SEND/RETURN for things inside the loop',
    ins: [IN, NOTE, ['VOCT', 'cv', 'pitch voltage: 1.0 is three octaves'], FM, ['FEED', 'cv', 'feedback'], ['PLUCK', 'gate', 'a short burst of noise into the loop: a plucked string'], ['RETURN', 'audio', 'replaces nothing, adds to the loop: patch SEND through an effect and back']],
    outs: [['OUT', 'audio', 'dry and wet'], ['WET', 'audio', 'wet only'], ['SEND', 'audio', 'the loop, for an effect inside it', true]],
    knobs: [['tune', { label: 'Tune', min: -36, max: 36, def: 0.5, fmt: F.semi }], ['fb', bip('Feedback', 0.85)], ['damp', pct('Damp', 0.3)], ['rate', exp('Rate', 0.02, 12, 0.35, F.hz)], ['depth', pct('Depth', 0.15)], ['chr', pct('Character', 0.4)], ['fm', { ...FMK, small: false }], ['width', pct('Width', 0.4, { small: true })], ['drive', pct('Drive', 0.2, { small: true })], ['mix', pct('Mix', 0.6, { small: true })], ['level', LEVEL]],
    types: [{ name: 'COMB + · all harmonics', style: 'massive', sub: 'bright teeth', labels: { chr: 'Second tap' } }, { name: 'COMB − · odd harmonics', style: 'massive2', sub: 'hollow teeth', labels: { chr: 'Second tap' } }, { name: 'STRING · after Karplus', style: 'paper', sub: 'pluck it', labels: { chr: 'Pick' } }, { name: 'TUBE · a pipe', style: 'brass', sub: 'overblown', labels: { chr: 'Breath' } }, { name: 'FLANGE · two reels', style: 'reels', sub: 'a thumb on the tape', labels: { chr: 'Through zero' } }, { name: 'PHASER · twelve stages', style: 'small', sub: 'moving holes', labels: { chr: 'Stages' } }, { name: 'BARBER · for ever', style: 'escher', sub: 'always climbing', labels: { chr: 'Up–down' } }, { name: 'DIFFUSE · smear', style: 'aurora', sub: 'a very small room', labels: { chr: 'Size' } }, { name: 'SCATTER · eight taps', style: 'swarm', sub: 'uneven echoes', labels: { chr: 'Scatter' } }, { name: 'TWO COMBS · a chord', style: 'twin', sub: 'in one filter', labels: { chr: 'Interval' } }],
    core: L => class {
      constructor(c) { this.c = c; this.sr = c.sr; this.t = 48; this.d = new L.Delay(0.12); this.e = new L.Delay(0.12); this.ph = c.side > 0 ? 0.25 : 0; this.pk = 0; this.lp = 0; this.l2 = 0; this.y = 0; this.y2 = 0; this.dc = 0; this.D = 0; this.ap = new Float64Array(12); this.dl = [113, 191, 307, 431].map(n => ({ b: new Float32Array(2048), i: 0, n: Math.round(n * c.sr / 44100) })); this.h = new L.Hilbert(); this.bp = 0; }
      ev(p, e) { if (!e.on) return; if (p === 'NOTE') this.t = e.midi; else { this.pk = 1; this.pn = 1; } }
      msg() { return { hz: this.hz, ph: this.ph }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, x = I.IN, side = this.c.side, sp = V.width, c = V.chr, dr = 1 + V.drive * 3, rt = I.RETURN, vo = I.VOCT, fm = I.FM, damp = 1 - V.damp * V.damp * 0.96; let fb = V.fb + (I.FEED ? I.FEED[a] : 0); fb = L.clamp(fb, -1, 1); fb = Math.sign(fb) * (1 - Math.pow(1 - Math.abs(fb), 1.6)) * 0.995;
        const m = this.t + V.tune + (vo ? vo[a] * 36 : 0) + side * sp * 0.12, hz = L.clamp(L.note(m), 9, 6000), lag = 1.2 + (1 / damp - 1) * 0.6; this.hz = hz; const N = [0, 3, 4, 5, 7, 12, 16, 19]; let tgt = Math.min(0.1 * sr, sr / hz); if (T === 1 || T === 3) tgt *= 0.5; if (T !== 4) tgt = Math.max(2, tgt - lag); if (!this.D) this.D = tgt;
        const w0 = V.rate / sr, iv = L.exp2(-N[Math.round(c * 7)] / 12);
        for (let i = a; i < b; i++) {
          this.D += (tgt - this.D) * 0.004; this.ph += w0; if (this.ph >= 1) this.ph -= 1; const lf = L.sin(this.ph + side * sp * 0.12), dry = x ? x[i] : 0; let u = dry * 1.6; if (this.pk > 0.002) { const n = L.noise(); this.l2 += (n - this.l2) * (0.08 + c * 0.9); u += this.l2 * this.pk * 1.6; this.pk *= 1 - 1.2 * hz / sr; } if (rt) u += rt[i] * 1.4;
          let D = this.D * (1 + lf * V.depth * 0.03 + (fm ? fm[i] * V.fm * V.fm * 1.4 : 0)); D = D < 1 ? 1 : D > 5000 ? 5000 : D; let y = 0;
          switch (T) {
            case 0: case 1: case 2: { const z = this.d.get(D); this.lp += (z - this.lp) * damp; const f = T === 1 ? -Math.abs(fb) : T === 2 ? Math.max(0.9, Math.abs(fb)) * (0.9 + 0.1 * Math.abs(fb)) : fb; y = this.lp; this.d.put(L.tanh((u * (1 - Math.abs(f) * 0.55) + y * f) * dr) / dr); y = u * (1 - Math.abs(f) * 0.55) + y + (T < 2 && c > 0.01 ? this.d.get(D * 0.5 + 1) * c * 0.7 : 0); break; }
            case 3: { const z = this.d.get(D); this.lp += (z - this.lp) * damp; const br = c * (0.35 + 0.3 * L.noise()) * Math.min(1, Math.abs(u) * 3 + this.pk), v = u * 0.5 + br - this.lp * Math.abs(fb) * 1.35; this.d.put(L.tanh(v * dr * 1.2) / 1.2 / Math.sqrt(dr)); y = this.lp * 1.7; break; }
            case 4: { const top = 0.0002 * sr + (1 - Math.min(1, hz / 3000)) * 0.004 * sr, q = top * (1 + lf * V.depth * 0.98) + 1, z = this.e.get(q); this.lp += (z - this.lp) * damp; this.d.put(u); this.e.put(L.tanh((u + this.lp * fb * 0.9) * dr) / dr); const o = c > 0.02 ? this.d.get(top * c + 1) : u; y = o + this.lp * (fb < 0 ? -1 : 1); break; }
            case 5: { const n = 4 + 2 * Math.round(c * 4), f = L.clamp(hz * 3 * L.exp2(lf * V.depth * 3), 30, sr * 0.4); if (!(i & 7) || i === a) { const t = L.tan(f); this.C = (t - 1) / (t + 1); } const C = this.C, ap = this.ap; let v = L.tanh((u + this.y * fb * 0.85) * dr) / dr; for (let k = 0; k < n; k++) { const o = C * v + ap[k]; ap[k] = v - C * o; v = o; } this.y = v; y = u + v; break; }
            case 6: { const z = this.d.get(D * 1.5), h = this.h; this.lp += (z - this.lp) * damp; h.run(this.lp); this.bp += (c * 2 - 1) * (V.rate * 0.4 + 0.05) / sr; this.bp -= Math.floor(this.bp); const s = h.re * L.sin(this.bp + 0.25) + h.im * L.sin(this.bp) * (side < 0 ? -1 : 1); this.d.put(L.tanh((u + s * fb * 0.93) * dr) / dr); y = u + s * 1.1; break; }
            case 7: { let v = u; const G = 0.45 + Math.abs(fb) * 0.4; for (const q of this.dl) { const n = Math.max(3, q.n * (0.2 + c * 2.4) * (1 + 0.02 * V.depth * lf)) | 0, j = (q.i - n) & 2047, z = q.b[j], w = v + z * G; q.b[q.i] = w; q.i = (q.i + 1) & 2047; v = z - w * G; } this.lp += (v - this.lp) * damp; y = this.lp * 1.5; break; }
            case 8: { let v = 0; for (let k = 0; k < 8; k++) v += this.d.get(D * (0.25 + k * 0.42 * (1 + c * (L.hash(k + (side > 0 ? 20 : 0)) - 0.5) * 1.6)) + 1) * (k & 1 ? -1 : 1) * (1 - k * 0.08); v *= 0.42; this.lp += (v - this.lp) * damp; this.d.put(L.tanh((u + this.lp * fb * 0.85) * dr) / dr); y = this.lp * 1.6; break; }
            case 9: { const A = this.d.get(D), B = this.e.get(D * iv + 1), f = Math.abs(fb); this.lp += (A - this.lp) * damp; this.l3 = (this.l3 || 0) + (B - (this.l3 || 0)) * damp; const v = u * (1 - f * 0.6); this.d.put(L.tanh((v + this.lp * fb) * dr) / dr); this.e.put(L.tanh((v + this.l3 * fb) * dr) / dr); y = (this.lp + this.l3) * 0.9 + v * 0.4; break; }
          }
          this.dc += (y - this.dc) * 0.001; y = L.tanh((y - this.dc) * 0.62) * 0.85; O.SEND[i] = y * 0.5; const g = V.level * 1.2; O.WET[i] = y * g; O.OUT[i] = (dry * (1 - V.mix) * 1.2 + y * V.mix) * g;
        }
      }
    },
    screen: 'comb'
  });

  // ======================= FILTER BANK =======================
  const BANDS = 12, bar = i => ['b' + i, { label: 'Band ' + (i + 1), def: [0.7, 0.8, 0.6, 0.75, 0.5, 0.7, 0.55, 0.65, 0.5, 0.6, 0.45, 0.4][i], fmt: F.pct, hide: true }];
  Parts.add('FilterBank', {
    label: 'Fixed filter bank (Moog 914, Buchla 296, vocal)', name: 'Filter Bank', sub: 'twelve bands to draw', family: 'fx', width: 446, cols: 8, prefix: 'fbank', wide: m => m.params.width.n > 0.02,
    desc: 'twelve band-pass filters whose levels are drawn on the screen. Types place the bands: FIXED 914 (Moog), SPECTRAL (Buchla 296), SEVENTHS (Serge: no octaves line up), BARK (as the ear hears), RESONATOR (three strong peaks, Polymoog), VOCAL (formants), HARMONIC (on the notes that are played), SHATTER (random places). Shift moves all, Spread stretches them, Scan with Focus sweeps one bright window across, Motion lets the bands breathe one after another. Outs OUT, ODD, EVEN (hard left and right they make stereo), FOLLOW (the scanned band\'s loudness as a voltage)',
    ins: [IN, NOTE, ['SCAN', 'cv', 'moves the window'], ['SHIFT', 'cv', 'moves all the bands'], ['TILT', 'cv', 'dark to bright'], ['NEXT', 'gate', 'jumps the window to the next band'], ['PING', 'gate', 'strikes all the bands with a click']],
    outs: [['OUT', 'audio', 'all bands'], ['ODD', 'audio', 'bands 1, 3, 5 ...'], ['EVEN', 'audio', 'bands 2, 4, 6 ...'], ['FOLLOW', 'cv', 'the loudness of the band under the window']],
    knobs: [...Array.from({ length: BANDS }, (_, i) => bar(i)), ['shift', { label: 'Shift', min: -24, max: 24, def: 0.5, fmt: F.semi }], ['spr', { label: 'Spread', min: 0.3, max: 1.8, def: 0.467, fmt: F.x }], ['q', pct('Sharpness', 0.4)], ['scan', pct('Scan', 0.5)], ['focus', pct('Focus', 0)], ['tilt', bip('Tilt')], ['motion', pct('Motion', 0)], ['rate', exp('Rate', 0.03, 10, 0.4, F.hz)], ['width', pct('Width', 0.5, { small: true })], ['drive', pct('Drive', 0.1, { small: true })], ['mix', MIX], ['level', LEVEL]],
    types: [{ name: 'FIXED 914 · after Moog', style: 'moog', sub: 'twelve bands' }, { name: 'SPECTRAL · after Buchla 296', style: 'buchla', sub: 'programmable' }, { name: 'SEVENTHS · after Serge', style: 'serge', sub: 'no octave lines up' }, { name: 'BARK · as ears hear', style: 'verbos', sub: 'critical bands' }, { name: 'RESONATOR · three peaks', style: 'jove', sub: 'after the Polymoog' }, { name: 'VOCAL · throats', style: 'mouth', sub: 'formants of a choir' }, { name: 'HARMONIC · on the note', style: 'aurora', sub: 'follows NOTE' }, { name: 'SHATTER · anywhere', style: 'glitch', sub: 'a new place each time' }],
    core: L => {
      const FQ = [[88, 125, 175, 250, 350, 500, 700, 1000, 1400, 2000, 2800, 5600], [100, 200, 350, 500, 700, 1000, 1300, 1600, 2000, 3000, 5200, 9000], [29, 61, 115, 218, 411, 777, 1500, 2800, 5200, 11000, 61 * 1.5, 1100], [50, 150, 250, 400, 570, 840, 1170, 1600, 2320, 3400, 5300, 9500], [120, 160, 240, 420, 500, 650, 900, 1300, 1700, 2600, 3300, 4800], [270, 400, 530, 730, 1090, 1350, 1840, 2300, 2700, 3000, 3600, 4800], [], [73, 131, 187, 306, 440, 623, 911, 1480, 2210, 3170, 4900, 7600]];
      return class {
        constructor(c) { this.c = c; this.sr = c.sr; this.t = 48; this.a = new Float64Array(12); this.b = new Float64Array(12); this.G = new Float64Array(12); this.K = new Float64Array(12); this.H = new Float64Array(12); this.A = new Float64Array(12); this.e = new Float64Array(12); this.ph = 0; this.pg = 0; this.n = 0; this.k = 0; }
        ev(p, e) { if (!e.on) return; if (p === 'NOTE') this.t = e.midi; else if (p === 'PING') this.pg = 1; else { this.n = (this.n + 1) % 12; } }
        msg() { return { e: Array.from(this.e, x => Math.round(x * 100) / 100), sc: this.sc, sh: this.sh }; }
        run(I, O, V, P, S, a, b) {
          const T = S.type | 0, sr = this.sr, side = this.c.side, x = I.IN, n = b - a, sh = V.shift + (I.SHIFT ? I.SHIFT[a] * 24 : 0), ti = V.tilt + (I.TILT ? I.TILT[a] : 0), sc = this.sc = ((V.scan + (I.SCAN ? I.SCAN[a] : 0)) * 11 + this.n + 24) % 12, L0 = FQ[T], G = this.G, K = this.K, H = this.H, A = this.A, q0 = 1.2 + V.q * V.q * 26; this.sh = sh; this.ph = (this.ph + V.rate * n / sr) % 1; const mul = L.exp2(sh / 12), dr = 1 + V.drive * 5;
          for (let k = 0; k < 12; k++) { let f = T === 6 ? L.note(this.t) * (k + 1) : 1000 * Math.pow(L0[k] / 1000, V.spr); f *= mul; const g = L.tan(L.clamp(f, 18, sr * 0.42)); G[k] = g; const q = q0 * (T === 4 ? 1.6 : T === 6 ? 2.5 : 1); K[k] = 1 / q; H[k] = 1 / (1 + g * (g + K[k])); let v = V['b' + k]; v = v * v * 1.6; if (V.focus > 0.005) { let d = Math.abs(k - sc); d = Math.min(d, 12 - d); v *= L.mix(1, 2 * Math.exp(-d * d * (0.3 + V.focus * 2.5)), V.focus); } if (V.motion > 0.005) v *= 1 - V.motion * (0.5 + 0.5 * L.sin(this.ph + k * 5 / 12)); v *= L.exp2(ti * (k - 5.5) * 0.55); if (f > 15000) v = 0; A[k] += (v * (0.7 + 0.12 * q0 / 3) - A[k]) * Math.min(1, n * 0.012); }
          const lv = V.level * 1.7; let fo = 0; for (let k = 0; k < 12; k++) { let d = Math.abs(k - sc); d = Math.min(d, 12 - d); if (d < 1) fo += this.e[k] * (1 - d); }
          for (let i = a; i < b; i++) {
            const dry = x ? x[i] : 0; let u = L.tanh(dry * dr) / Math.pow(dr, 0.6); if (this.pg > 0.001) { u += this.pg * 1.5; this.pg *= 0.8; } let od = 0, ev = 0;
            for (let k = 0; k < 12; k++) { const g = G[k], hp = (u - (g + K[k]) * this.a[k] - this.b[k]) * H[k], bp = g * hp + this.a[k], lp = g * bp + this.b[k]; this.a[k] = g * hp + bp; this.b[k] = g * bp + lp; const y = bp * K[k] * A[k]; if (k & 1) ev += y; else od += y; const m = Math.abs(bp * K[k]); this.e[k] += (m * 2.5 - this.e[k]) * 0.0015; }
            const w = side * V.width, y = od * (1 - w) + ev * (1 + w); O.OUT[i] = L.tanh((y * V.mix + dry * (1 - V.mix)) * 1.1) * lv; O.ODD[i] = L.tanh(od * 1.4) * lv; O.EVEN[i] = L.tanh(ev * 1.4) * lv; O.FOLLOW[i] = Math.min(1, fo);
          }
        }
      };
    },
    screen: 'bank'
  });
})();
