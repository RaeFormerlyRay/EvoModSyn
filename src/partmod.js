// partmod.js: the workshop's movers: Envelope, LFO, Steps, Sample & Hold, Pitch and Vector. They send voltages, not sound
// (Vector mixes sounds). All of them take cables on their knobs, so a mover can move a mover.
'use strict';
(() => {
  const { F, pct, bip, exp, steps, VOICES } = Parts, E = Engine;
  // modules that follow the tempo get it here, together with the place in the song
  const tempo = m => { const t = m.tick; m.tick = () => { t(); if (m._bpm !== E.bpm) { m._bpm = E.bpm; m.send({ bpm: m._bpm }); }
    const on = E.running ? 1 : 0, zero = on ? E.nextTime - E.step * 15 / E.bpm : 0; if (on !== m._on || Math.abs(zero - (m._zero || 0)) > 0.004) { m._on = on; m._zero = zero; m.send({ on, zero }); } }; }; // zero: when the song's first sixteenth sounded
  const SYNC = ['FREE', '8 bars', '4 bars', '2 bars', '1 bar', '1/2', '1/4', '1/8', '1/8T', '1/16', '1/32'], BEATS = [0, 32, 16, 8, 4, 2, 1, 0.5, 1 / 3, 0.25, 0.125];

  // ======================= ENVELOPE =======================
  Parts.add('Envelope', {
    label: 'Envelope generator (Moog, MS-20, Buchla, DX, Massive)', name: 'Envelope', sub: 'a shape for every note', family: 'mod', width: 392, cols: 7, prefix: 'envl',
    desc: 'draws a voltage for every note: patch NOTE from the sequencer that plays the oscillator, and ENV into the CV of a VCA, the CUT of a filter, the FOLD of a shaper. One envelope per voice. Types: CONTOUR 911 (Moog), CURTIS ADSR, PATCH DAHDSR (MS-20), SLOPE (Serge and Buchla 281: rise and fall, can cycle), FOUR RATE (DX7), LOOPER (Massive: the sustain moves), SNAP (drum machine), SWELL (slow at both ends), BOUNCE (a falling ball), STAIRS, SHIVER (nervous), ECHO (repeats itself). END fires when it is over, so envelopes can start each other. Loop makes it an LFO',
    ins: [['NOTE', 'note', 'notes or triggers: starts the envelope'], ['GATE', 'gate', 'starts it with any gate or signal'], ['TIME', 'cv', 'longer or shorter, all stages together'], ['LEVEL', 'cv', 'height'], ['SUS', 'cv', 'sustain level'], ['HOLD', 'gate', 'while high it stays where it is'], ['CYCLE', 'gate', 'while high it runs round and round']],
    outs: [['ENV', 'cv', 'the envelope'], ['INV', 'cv', 'upside down: ducking, closing filters'], ['END', 'cv', 'a short gate when it is over'], ['PEAK', 'cv', 'a short gate at the top']],
    knobs: [['a', exp('Attack', 0.0005, 8, 0.1, F.secs)], ['d', exp('Decay', 0.002, 12, 0.55, F.secs)], ['s', pct('Sustain', 0.35)], ['r', exp('Release', 0.002, 15, 0.52, F.secs)], ['shape', bip('Curve', 0.75)], ['chr', pct('Character', 0.4)], ['amt', bip('Height', 1)],
      ['vel', pct('Velocity', 0.4, { small: true })], ['track', bip('Key time', 0.5, { small: true })], ['loop', steps('Loop', ['OFF', 'ON'], 0, { small: true })]],
    types: [{ name: 'CONTOUR 911 · after Moog', style: 'moog', sub: 'snappy', labels: { chr: 'Punch' } }, { name: 'CURTIS ADSR · after Prophet-5', style: 'five', sub: 'smooth curves', labels: { chr: 'Overshoot' } }, { name: 'PATCH EG2 · after MS-20', style: 'ms', sub: 'waits, then holds', labels: { chr: 'Delay' } }, { name: 'SLOPE · after Serge and Buchla', style: 'serge', sub: 'up and down', labels: { chr: 'Hold at top' }, off: ['s', 'r'] }, { name: 'FOUR RATE · after the DX7', style: 'dx', sub: 'one more corner', labels: { chr: 'Middle level' } }, { name: 'LOOPER · after NI Massive', style: 'massive', sub: 'sustain that moves', labels: { chr: 'Loop speed' } },
      { name: 'SNAP · drum machine', style: 'arp', sub: 'click and gone', labels: { chr: 'Snap' }, off: ['s'] }, { name: 'SWELL · slow at both ends', style: 'aurora', sub: 'like breathing', labels: { chr: 'Lateness' } }, { name: 'BOUNCE · a falling ball', style: 'paper', sub: 'nearer and nearer', labels: { chr: 'Rubber' }, off: ['s'] }, { name: 'STAIRS · in steps', style: 'chip', sub: 'digital', labels: { chr: 'Steps' } }, { name: 'SHIVER · nervous', style: 'fault', sub: 'shakes as it falls', labels: { chr: 'Nerves' } }, { name: 'ECHO · says it again', style: 'reels', sub: 'quieter every time', labels: { chr: 'Repeats' }, off: ['s'] }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.st = 0; this.t = 0; this.v = 0; this.from = 0; this.on = 0; this.vel = 1; this.m = 60; this.end = 0; this.pk = 0; this.w = new L.Wander(17, L.hash(c.v)); this.n = 0; this.lv = 0; }
      ev(p, e) { if (p === 'NOTE' || p === 'GATE') { if (e.on) { if (e.midi != null) this.m = e.midi; this.vel = e.acc ? 1 : e.vel; this.on = 1; if (!(e.slide && this.st)) { this.go(1); this.n = 0; } } else this.on = 0; } else if (p === 'HOLD') this.hd = e.on; else this.cy = e.on; }
      go(s) { this.st = s; this.t = 0; this.from = this.v; }
      msg() { return { v: this.v, st: this.st, t: this.t }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, c = V.chr, loop = S.loop || this.cy, k = L.exp2((I.TIME ? I.TIME[a] * 4 : 0) - (this.m - 60) / 12 * V.track), A = V.a * k, D = V.d * k, R = V.r * k, su = L.clamp(V.s + (I.SUS ? I.SUS[a] : 0)), top = V.amt * (1 - V.vel + V.vel * this.vel), lv = L.clamp(top + (I.LEVEL ? I.LEVEL[a] : 0), -1, 1), sh = V.shape * 2.2 + (T === 0 ? 0.6 : 0), dt = 1 / sr;
        // one stage: x runs 0..1 and is bent. bend > 0 starts fast (like a capacitor)
        const bend = (x, q) => { q *= 1.8; return Math.abs(q) < 0.02 ? x : (1 - Math.exp(-q * x)) / (1 - Math.exp(-q)); }; const smo = x => x * x * (3 - 2 * x);
        if (loop && !this.st && !this.hd) this.go(1); const wn = T === 10 ? this.w.next(b - a) : 0;
        for (let i = a; i < b; i++) {
          if (!this.hd) {
            this.t += dt; const t = this.t;
            switch (this.st) {
              case 1: { let at = A; if (T === 2) { const dl = c * c * 0.8 * k; if (t < dl) { this.v = this.from * (1 - Math.min(1, t * 200)); break; } const x = Math.min(1, (t - dl) / A); this.v = bend(x, sh * 0.6); if (x >= 1) { this.go(2); this.pk = 0.01 * sr; } break; }
                if (T === 6 || T === 8 || T === 11) at = Math.min(A, 0.05) * (T === 6 ? 0.1 : 1); const x = Math.min(1, t / at), g = T === 7 ? smo(Math.pow(x, 1 + c * 3)) : bend(x, T === 3 ? sh : Math.abs(sh) * 0.5 + 0.2); this.v = this.from + (1 - this.from) * g; if (x >= 1) { this.go(T === 3 && c > 0.02 ? 5 : 2); this.pk = 0.01 * sr; } break; }
              case 5: if (t > c * c * 3 * k) this.go(2); break; // the top is held
              case 2: { let x = Math.min(1, t / D), s = su;
                if (T === 3) { this.v = 1 - bend(x, sh); if (x >= 1) { this.end = 0.01 * sr; if (loop) this.go(1); else { this.v = 0; this.st = 0; } } break; } if (T === 6) { this.v = Math.exp(-7 * Math.pow(x, 1 - c * 0.6)); if (x >= 1) this.stop(loop); break; }
                if (T === 8) { const q = 0.35 + c * 0.55, n = this.n, z = D * 0.5 * Math.pow(q, n), y = t / z; this.v = Math.pow(q, n * 1.4) * (n ? 4 * y * (1 - y) : 1 - y * y); if (y >= 1) { this.n++; this.t = 0; this.pk = 0.004 * sr; if (this.v < 0) this.v = 0; if (this.n > 12) this.stop(loop); } break; } if (T === 11) { const n = this.n, z = Math.max(0.03, D * 0.35), y = t / z; this.v = Math.pow(0.45 + c * 0.5, n) * Math.exp(-4 * y); if (y >= 1) { this.n++; this.t = 0; this.pk = 0.01 * sr; if (this.n > 1 + c * 14) this.stop(loop); } break; }
                if (T === 4) { const m = c; if (x < 0.4) { this.v = 1 + (m - 1) * bend(x / 0.4, sh); break; } this.v = m + (s - m) * bend((x - 0.4) / 0.6, sh); } else if (T === 0) { const pu = c * 0.03; if (t < pu) { this.v = 1; break; } x = Math.min(1, (t - pu) / D); this.v = 1 + (s - 1) * bend(x, sh); } else if (T === 1) this.v = 1 + (s - 1) * bend(x, sh) - c * 0.35 * L.sin(Math.min(1, x * 1.2) * 0.5) * (1 - x) * (1 - s); else if (T === 7) this.v = 1 + (s - 1) * smo(x); else this.v = 1 + (s - 1) * bend(x, sh); if (x >= 1) { if (loop) this.go(1); else this.st = 3; this.t = 0; } if (!this.on && !loop) this.go(4); break; }
              case 3: { const s = su; if (T === 5) { const f = 0.2 * L.exp2(c * 6), y = L.sin(t * f - 0.25) * 0.5 + 0.5; this.v = s + (1 - s) * 0.8 * y; } else this.v += (s - this.v) * 0.005; if (loop) this.go(1); else if (!this.on) this.go(4); break; }
              case 4: { const x = Math.min(1, t / R); this.v = this.from * (1 - (T === 7 ? smo(x) : bend(x, sh))); if (x >= 1) this.stop(loop); break; }
            }
            if (this.st === 1 && !this.on && !loop && T !== 3 && T !== 6 && T !== 8 && T !== 11 && t > 0.003 && T !== 2) this.go(4);
          }
          let y = this.v; if (T === 9) { const n = 2 + Math.round((1 - c) * 14); y = Math.round(y * n) / n; } else if (T === 10) y = L.clamp(y * (1 + wn * c * 1.2)); this.lv += (y * lv - this.lv) * 0.2; y = this.lv; if (this.end > 0) this.end--; if (this.pk > 0) this.pk--;
          O.ENV[i] = y; O.INV[i] = lv < 0 ? -1 - y : 1 - y; O.END[i] = this.end > 0 ? 1 : 0; O.PEAK[i] = this.pk > 0 ? 1 : 0;
        }
      }
      stop(loop) { this.end = 0.01 * this.sr; if (loop) { this.go(1); this.n = 0; } else { this.v = 0; this.st = 0; } }
    },
    screen: 'envelope'
  });

  // ======================= LFO =======================
  Parts.add('LFO', {
    label: 'LFO slow oscillator (MS-20, Massive, chaos, pendulum)', name: 'LFO', sub: 'slow movement', family: 'mod', width: 392, cols: 7, extra: tempo,
    desc: 'moves things slowly and again and again: patch OUT onto any knob or CV. Types: CLASSIC (sine to square), PATCH MG (MS-20, one knob from ramp to saw), CROSSFADE (Massive: blends two waves), DRIFT (never repeats), TERRACES (random steps), CHAOS (a Lorenz weather model), PENDULUM (a pendulum on a pendulum), HEART, RUBBER (speeds up in every cycle), HILLS (three waves at odd ratios), BREATH (in, hold, out, wait), WOBBLE (changes speed every half bar, for basses). Sync locks it to the song. QUAD is a quarter turn later, so OUT and QUAD draw circles',
    ins: [['RATE', 'cv', 'speed: 1.0 is five octaves'], ['DEPTH', 'cv', 'depth'], ['RESET', 'gate', 'starts again'], ['HOLD', 'gate', 'stands still while high'], ['NOTE', 'note', 'starts again with every note, one LFO for each voice'], ['PHASE', 'cv', 'pushes it forwards or back']],
    outs: [['OUT', 'cv', 'the movement'], ['INV', 'cv', 'upside down'], ['QUAD', 'cv', 'a quarter turn later'], ['SQR', 'cv', 'a gate: high in the first half']],
    knobs: [['rate', exp('Rate', 0.01, 60, 0.5, F.hz)], ['shape', pct('Shape', 0)], ['chr', pct('Character', 0.4)], ['depth', bip('Depth', 1)], ['off', bip('Offset')], ['phase', pct('Phase', 0)], ['fade', exp('Fade in', 0.001, 10, 0, F.secs)], ['sync', steps('Sync', SYNC, 0, { small: true })], ['smooth', pct('Smooth', 0, { small: true })], ['uni', steps('Range', ['+ −', '0 +'], 0, { small: true })]],
    types: [{ name: 'CLASSIC · four waves', style: 'moog', sub: 'sine triangle saw square', labels: { shape: 'Wave', chr: 'Width' } }, { name: 'PATCH MG · after MS-20', style: 'ms', sub: 'one knob from ramp to saw', labels: { shape: 'Slant', chr: 'Sine–tri' } }, { name: 'CROSSFADE · after NI Massive', style: 'massive', sub: 'two waves, one fader', labels: { shape: 'Fader', chr: 'Pair' } }, { name: 'DRIFT · never repeats', style: 'aurora', sub: 'a slow cloud', labels: { shape: 'Detail', chr: 'Lean' } }, { name: 'TERRACES · random steps', style: 'chip', sub: 'and glides', labels: { shape: 'Glide', chr: 'Steps' } }, { name: 'CHAOS · weather', style: 'plasma', sub: 'after Lorenz', labels: { shape: 'Axis', chr: 'Storm' } },
      { name: 'PENDULUM · on a pendulum', style: 'brass', sub: 'swings, then flips', labels: { shape: 'Which', chr: 'Push' } }, { name: 'HEART · two beats', style: 'medical', sub: 'resting pulse', labels: { shape: 'Second beat', chr: 'Skips' } }, { name: 'RUBBER · speeds up', style: 'paper', sub: 'in every cycle', labels: { shape: 'Stretch', chr: 'Bounces' } }, { name: 'HILLS · three at once', style: 'blueprint', sub: 'odd ratios', labels: { shape: 'Second', chr: 'Third' } }, { name: 'BREATH · in, hold, out, wait', style: 'mouth', sub: 'like sleep', labels: { shape: 'Hold', chr: 'Out' } }, { name: 'WOBBLE · for basses', style: 'massive3', sub: 'a new speed every half bar', labels: { shape: 'Order', chr: 'Edge' } }],
    core: L => class {
      constructor(c) { this.v = c.v; this.sr = c.sr; this.ph = 0; this.a = L.noise(); this.b = L.noise(); this.age = 9; this.y = this.z = 0; this.q = [0.1 + c.v * 0.01, 0, 20]; this.pd = [2, 2.2, 0, 0]; this.n = 0; this.k = 0; }
      ev(p, e) { if (p === 'HOLD') this.hd = e.on; else if (e.on) { this.ph = 0;  this.age = 0; this.n = 0; } }
      msg() { return { ph: this.ph, y: this.y, z: this.z, q: this.q.map(x => Math.round(x * 10) / 10), pd: this.pd }; }
      wave(T, p, V, c, sh) {
        p -= Math.floor(p); const tri = 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5);
        switch (T) {
          case 0: { const w = 0.05 + 0.9 * c, q = sh * 3, k = q | 0, W = [L.sin(p), tri, 2 * p - 1, p < w ? 1 : -1]; return k > 2 ? W[3] : L.mix(W[k], W[k + 1], q - k); } case 1: { const s = 0.001 + 0.998 * sh, t = p < s ? 2 * p / s - 1 : 1 - 2 * (p - s) / (1 - s); return L.mix(L.sin(t * 0.25), t, c); }
          case 2: { const PR = [[0, 2], [0, 3], [1, 4], [2, 3], [4, 5]][Math.min(4, c * 5 | 0)], W = k => k === 0 ? L.sin(p) : k === 1 ? tri : k === 2 ? 2 * p - 1 : k === 3 ? (p < 0.5 ? 1 : -1) : k === 4 ? L.sin(p * 2) * L.sin(p * 0.5) * 1.3 : Math.floor(p * 4) / 1.5 - 1; return L.mix(W(PR[0]), W(PR[1]), sh); }
          case 7: { const g = (x, w) => Math.exp(-Math.pow((p - x) / w, 2)); return (g(0.12, 0.022) * 1.2 - g(0.16, 0.02) * 0.45 + g(0.3, 0.05) * sh * 0.8) * (this.k ? 0.15 : 1); } case 8: { const n = 1 + Math.round(c * 7), x = Math.pow(p, 1 - sh * 0.75), y = x * n; return L.sin(sh > 0.02 ? Math.pow(p, 1 + sh * 3) * n : p * n); }
          case 10: { const i = 0.3, h = sh * 0.3, o = 0.15 + c * 0.3; const s = x => 0.5 - 0.5 * Math.cos(Math.PI * L.clamp(x)); return (p < i ? s(p / i) : p < i + h ? 1 : p < i + h + o ? 1 - s((p - i - h) / o) : 0) * 2 - 1; } default: return L.sin(p);
        }
      }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, n = b - a, sh = V.shape, c = V.chr, BE = [0, 32, 16, 8, 4, 2, 1, 0.5, 1 / 3, 0.25, 0.125][S.sync | 0]; let hz = BE ? (S.bpm || 120) / 60 / BE : V.rate; if (I.RATE) hz *= L.exp2(I.RATE[a] * 5); const d = this.hd ? 0 : hz / sr; const po = V.phase + (I.PHASE ? I.PHASE[a] : 0); let y, z;
        this.age += n / sr; this.ph += d * n; if (BE && S.on && !this.hd) { const u = (S.now + b / sr - S.zero) * (S.bpm || 120) / 60 / BE, w = u - Math.floor(u); if (w < this.ph - 0.5) this.ph = 1 + w; else this.ph = w; } if (this.ph >= 1) { this.ph -= Math.floor(this.ph); this.a = this.b; this.b = L.noise(); this.n++; this.k = T === 7 && L.rnd() < c * c * 0.5; }
        const p = this.ph + po;
        if (T === 3) { const q = p - Math.floor(p), s = q * q * (3 - 2 * q), w = this.w || (this.w = [new L.Wander(1, L.hash(this.v)), new L.Wander(1, 0.5)]); w[0].d = hz * 3.1 / sr; w[1].d = hz * 9.7 / sr; const x = this.hd ? 0 : n, e = w[0].next(x) * sh * 0.5 + w[1].next(x) * sh * sh * 0.3; y = L.mix(this.a, this.b, s) + e; y = L.tanh(y + (c - 0.4) * 0.8); z = -L.mix(this.b, this.a, s) + e; }
        else if (T === 4) { const N = 2 + Math.round(c * 14), q = p - Math.floor(p), g = sh > 0.01 ? L.clamp(q / sh) : 1, r = v => Math.round((v * 0.5 + 0.5) * N) / N * 2 - 1; y = L.mix(r(this.a), r(this.b), g * g * (3 - 2 * g)); z = r(L.sin(this.b * 3 + this.a)); }
        else if (T === 5) { const q = this.q, h = Math.min(0.012, d * n * 0.6), rho = 24 + c * 26; const k = Math.max(1, Math.ceil(d * n * 0.6 / 0.012)); for (let j = 0; j < Math.min(8, k); j++) { const [X, Y, Z] = q; q[0] += 10 * (Y - X) * h; q[1] += (X * (rho - Z) - Y) * h; q[2] += (X * Y - 8 / 3 * Z) * h; } const A = q[0] / 20, B = q[1] / 27, C = (q[2] - 25) / 22; y = sh < 0.5 ? L.mix(A, B, sh * 2) : L.mix(B, C, sh * 2 - 1); z = C; }
        else if (T === 6) { const q = this.pd, k = Math.min(64, Math.max(1, Math.ceil(d * n * 40))), h = d * n * 6 / k; for (let j = 0; j < k; j++) { const [x, u, vx, vu] = q, G = 1, D = x - u, den = 3 - Math.cos(2 * D); const ax = (-3 * G * Math.sin(x) - G * Math.sin(x - 2 * u) - 2 * Math.sin(D) * (vu * vu + vx * vx * Math.cos(D))) / den, au = (2 * Math.sin(D) * (2 * vx * vx + 2 * G * Math.cos(x) + vu * vu * Math.cos(D))) / den; q[2] += ax * h; q[3] += au * h; q[0] += q[2] * h; q[1] += q[3] * h; const e = q[2] * q[2] + q[3] * q[3], f = 1 - (e > 2 + c * 7 ? 0.02 : e < 0.4 + c ? -0.02 : 0) * h; q[2] *= f; q[3] *= f; } y = L.mix(Math.sin(q[0]), Math.sin(q[1]), sh); z = Math.cos(q[1]); }
        else if (T === 9) { this.p2 = ((this.p2 || 0) + d * n * 1.6180339) % 1; this.p3 = ((this.p3 || 0) + d * n * 0.4142136) % 1; y = (L.sin(p) + L.sin(this.p2) * sh + L.sin(this.p3) * c) / (1 + sh * 0.7 + c * 0.7); z = (L.sin(p + 0.25) + L.sin(this.p2 + 0.25) * sh + L.sin(this.p3 + 0.25) * c) / (1 + sh * 0.7 + c * 0.7); }
        else if (T === 11) { const M = [1, 2, 3, 1, 4, 2, 6, 3, 1, 8, 2, 4], k = M[(this.n + Math.floor(sh * 11)) % 12]; const q = (p * k) % 1, t = 1 - 4 * Math.abs(((q + 0.75) % 1) - 0.5); y = L.tanh(-L.sin(q + 0.25) * (1 + c * 6)) / L.tanh(1 + c * 6); z = t; }
        else { y = this.wave(T, p, V, c, sh); z = this.wave(T, p + 0.25, V, c, sh); }
        const g = L.clamp(V.depth + (I.DEPTH ? I.DEPTH[a] : 0), -1, 1) * (V.fade > 0.0012 ? Math.min(1, this.age / V.fade) : 1), uni = S.uni; y = L.clamp(y, -1.2, 1.2); if (uni) { y = y * 0.5 + 0.5; z = z * 0.5 + 0.5; } y = L.clamp(y * g + V.off, -1, 1); z = L.clamp(z * g + V.off, -1, 1);
        const k = V.smooth > 0.005 ? L.co(V.smooth * V.smooth * 0.6) : 1, st = 1 / n; let u = this.y0 || 0, v = this.z0 || 0; const jump = Math.abs(y - u) > 0.7 && k === 1, du = (y - u) * st, dv = (z - v) * st, sq = this.ph < 0.5 ? 1 : 0;
        for (let i = a; i < b; i++) { if (jump) u += (y - u) * 0.3; else u += du; v += dv; this.y += (u - this.y) * k; this.z += (v - this.z) * k; O.OUT[i] = this.y; O.INV[i] = uni ? 1 - this.y : -this.y; O.QUAD[i] = this.z; O.SQR[i] = sq; } this.y0 = jump ? u : y; this.z0 = z;
      }
    },
    screen: 'lfo'
  });

  // ======================= STEPS =======================
  Parts.add('StepMod', {
    label: 'Step modulator (NI Massive Stepper and Performer)', name: 'Steps', sub: 'draw a rhythm', family: 'mod', width: 446, cols: 8, prefix: 'steps', solo: true,
    desc: 'sixteen steps of movement in time with the song: draw the bars on the screen. Types: STEPPER (Massive), PERFORMER (Massive: every step has its own curve, tap the lower row to change it), GLIDE (all joined up), PLUCKS (every step falls away), SPLIT (rows A and B are separate, two voltages), BLEND (Morph fades row A into row B), DRUNK (walks about the row), MIRROR (forwards and back, B upside down). The row called amp opens and closes how far each step reaches. It runs with the song by itself; a clock in CLK takes over. Outs OUT, B, GATE (high on steps above half)',
    ins: [['CLK', 'gate', 'one step for every pulse; without it the song moves it'], ['RESET', 'gate', 'back to step 1'], ['JUMP', 'cv', 'adds to the step number, so an LFO can play the row'], ['AMP', 'cv', 'depth'], ['HOLD', 'gate', 'stays on this step'], ['MORPH', 'cv', 'row A to row B']],
    outs: [['OUT', 'cv', 'the row'], ['B', 'cv', 'the second row'], ['GATE', 'cv', 'high while the step is above half'], ['FIRST', 'cv', 'a short gate on step 1']],
    knobs: [['len', { ...steps('Length', Array.from({ length: 15 }, (_, i) => String(i + 2)), 14), vals: Array.from({ length: 15 }, (_, i) => i + 2) }], ['rate', steps('Step', ['1 bar', '1/2', '1/4', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32'], 6, { vals: [4, 2, 1, 2 / 3, 0.5, 1 / 3, 0.25, 1 / 6, 0.125] })], ['amp', bip('Depth', 1)], ['glide', pct('Glide', 0.05)], ['morph', pct('Morph', 0)], ['swing', pct('Swing', 0)], ['chr', pct('Character', 0.4)], ['off', bip('Offset')], ['uni', steps('Range', ['+ −', '0 +'], 1, { small: true })]],
    types: [{ name: 'STEPPER · after NI Massive', style: 'massive', sub: 'sixteen bars', labels: { chr: 'Accent' } }, { name: 'PERFORMER · after NI Massive', style: 'massive2', sub: 'a curve for every step', labels: { chr: 'Bend' } }, { name: 'GLIDE · one line', style: 'aurora', sub: 'all joined up', labels: { chr: 'Roundness' }, off: ['glide'] }, { name: 'PLUCKS · each falls away', style: 'buchla', sub: 'a row of envelopes', labels: { chr: 'Decay' } }, { name: 'SPLIT · two rows', style: 'ppg', sub: 'A and B', labels: { chr: 'B offset' } }, { name: 'BLEND · A into B', style: 'plasma', sub: 'fade with Morph', labels: { chr: 'Accent' } }, { name: 'DRUNK · walks about', style: 'fault', sub: 'never far', labels: { chr: 'Stagger' } }, { name: 'MIRROR · there and back', style: 'blueprint', sub: 'B is upside down', labels: { chr: 'Accent' } }],
    extra: m => {
      tempo(m); m.rows = { A: [1, 0.3, 0.6, 0.2, 0.85, 0.4, 0.15, 0.7, 0.95, 0.25, 0.5, 0.35, 0.75, 0.1, 0.6, 0.45], B: [0.2, 0.8, 0.4, 0.9, 0.3, 0.6, 1, 0.1, 0.5, 0.7, 0.25, 0.85, 0.4, 0.65, 0.15, 0.9], C: [5, 1, 2, 0, 5, 3, 0, 1, 5, 2, 4, 0, 5, 1, 7, 2] };
      const push = () => { m.send({ A: m.rows.A.slice(), B: m.rows.B.slice(), C: m.rows.C.slice() }); m.stale = true; }; push();
      m.getData = () => JSON.parse(JSON.stringify(m.rows)); m.setData = d => { for (const k of 'ABC') if (Array.isArray(d?.[k])) m.rows[k] = Array.from({ length: 16 }, (_, i) => { const x = +d[k][i]; return k === 'C' ? Math.max(0, Math.min(7, Math.round(x || 0))) : DSP.clamp(x || 0); }); push(); };
      m.draw = (row, i, v) => { m.rows[row][i] = v; push(); }; m.write = (row, vals) => m.setData({ [row]: Array.from({ length: 16 }, (_, i) => vals?.[i % vals.length] ?? 0) }); // the performer's way of drawing
    },
    core: L => class {
      constructor(c) { this.sr = c.sr; this.i = 0; this.t = 0; this.y = this.z = 0; this.pv = 0; this.w = 0; this.f = 0; this.ext = 0; this.ago = 1e9; this.per = 0.125; }
      ev(p, e, S) { if (p === 'HOLD') this.hd = e.on; else if (!e.on) return; else if (p === 'RESET') { this.i = 0; this.t = 0; this.f = 0.01 * this.sr; } else { if (this.ext) { this.per = L.clamp(this.ago / this.sr, 0.01, 4); this.next(S); } else { this.ext = 1; this.i = 0; } this.ago = 0; this.t = 0; } }
      next(S) { if (this.hd) return; const n = S.len || 16; if ((S.type | 0) === 6) { this.i = (this.i + (L.rnd() < 0.5 ? -1 : 1) * (1 + (L.rnd() * L.rnd() * 5 * (this.ch || 0) | 0)) + n * 8) % n; } else this.i = (this.i + 1) % ((S.type | 0) === 7 ? n * 2 : n); if (!this.i) this.f = 0.01 * this.sr; }
      set() {}
      msg() { return { i: this.at, t: this.x, y: this.y, z: this.z }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, N = S.len || 16, A = S.A, B = S.B, C = S.C; this.ch = V.chr; if (!A) return; const per0 = 60 / (S.bpm || 120) * (S.rate || 0.25), c = V.chr, dp = L.clamp(V.amp + (I.AMP ? I.AMP[a] : 0), -1, 1), mo = L.clamp(V.morph + (I.MORPH ? I.MORPH[a] : 0)); this.ago += b - a; if (this.ext && this.ago > sr * 3) this.ext = 0;
        for (let i = a; i < b; i++) {
          let per = this.ext ? this.per : per0 * (1 + (this.i & 1 ? -1 : 1) * V.swing * 0.5); this.t += 1 / sr;
          if (!this.ext && S.on && !this.hd) { // locked to the song, two steps at a time because of the swing
            const u = (S.now + i / sr - S.zero) / per0 / 2, q = Math.floor(u), f = (u - q) * 2, w = 1 + V.swing * 0.5, od = f >= w ? 1 : 0, at = q * 2 + od; per = per0 * (od ? 2 - w : w); this.t = (od ? f - w : f) * per0; if (at !== this.was) { if (T === 6) this.next(S); else { this.i = ((at % (T === 7 ? N * 2 : N)) + N * 2) % (T === 7 ? N * 2 : N); if (!this.i) this.f = 0.01 * sr; } this.was = at; }
          } else if (!this.ext && this.t >= per) { this.t -= per; this.next(S); }
          let k = this.i; if (T === 7 && k >= N) k = 2 * N - 1 - k; k = k % N; if (I.JUMP) k = ((k + Math.round(I.JUMP[i] * N)) % N + N) % N; const x = Math.min(1, this.t / per); this.at = k; this.x = x; const nx = T === 7 ? k : (k + 1) % N; let p = A[k], q = B[k];
          switch (T) {
            case 1: { const s = C[k], z = Math.pow(x, 1 + (c - 0.4) * 1.5); p *= [1, z, 1 - z, 0.5 - 0.5 * L.sin(z + 0.25), z < 0.5 ? 1 : 0, 1 - 0.999 * z * z, Math.abs(L.sin(z)), Math.floor(z * 4) / 3][s & 7]; break; } case 2: { const s = L.mix(x, x * x * (3 - 2 * x), c); p = L.mix(p, A[nx], s); q = L.mix(q, B[nx], s); break; }
            case 3: { const e = Math.exp(-x * (8 - c * 7.5)); p *= e; q *= e; break; } case 5: p = L.mix(p, q, mo); break; case 7: q = 1 - p; break;
          }
          if (T !== 5 && T !== 7 && mo > 0) p = L.mix(p, q, mo); if ((T === 0 || T === 5) && (k & 3) === 0) p = Math.min(1, p * (1 + c * 0.25)); if (T === 4) q = L.clamp(q + (c - 0.4)); const hi = p > 0.5; if (!S.uni) { p = p * 2 - 1; q = q * 2 - 1; } p = L.clamp(p * dp + V.off, -1, 1); q = L.clamp(q * dp + V.off, -1, 1);
          if (!(i & 15) || i === a) this.w = L.co(0.0006 + V.glide * V.glide * per * 0.8); this.y += (p - this.y) * this.w; this.z += (q - this.z) * this.w; O.OUT[i] = this.y; O.B[i] = this.z; O.GATE[i] = hi && x < 0.9 ? 1 : 0; if (this.f > 0) this.f--; O.FIRST[i] = this.f > 0 ? 1 : 0;
        }
      }
    },
    screen: 'steps'
  });

  // ======================= SAMPLE & HOLD =======================
  const SCALES = ['OFF', 'CHROMATIC', 'MAJOR', 'MINOR', 'PENTATONIC', 'DORIAN', 'WHOLE TONE', 'FIFTHS'];
  Parts.add('SampleHold', {
    label: 'Sample and hold (Buchla 266, Turing, shift register)', name: 'Sample & Hold', sub: 'catches a moment', family: 'mod', width: 392, cols: 7, prefix: 'shold', solo: true,
    desc: 'catches a voltage each time a clock comes, and keeps it. Without a cable in SIGNAL it catches its own noise. Types: CLASSIC, TRACK (follows while the clock is high), FLUCTUATING (Buchla 266: smooth random), WOGGLE (overshoots and wobbles into place), SHIFT REGISTER (A passes to B, C and D: canons), MEMORY (a loop that slowly forgets), STORED (Buchla: chooses between even and leaning chances), COIN (heads to A, tails to B), WALK, SPLIT (four outputs, each catches at its own beat). Scale turns the voltages into notes for VOCT. Outs A, B, C, D and GATE',
    ins: [['SIGNAL', 'audio', 'what is caught; its own noise when empty'], ['CLK', 'gate', 'catch now; without it Rate decides'], ['CHANCE', 'cv', 'how likely'], ['SLEW', 'cv', 'how slowly it moves'], ['FREEZE', 'gate', 'nothing new while high'], ['RATE', 'cv', 'speed of its own clock']],
    outs: [['A', 'cv', 'the voltage that was caught'], ['B', 'cv', 'second voltage'], ['C', 'cv', 'third'], ['D', 'cv', 'fourth'], ['GATE', 'cv', 'a short gate with each catch']],
    knobs: [['rate', exp('Rate', 0.1, 60, 0.6, F.hz)], ['chance', pct('Chance', 1)], ['slew', pct('Slew', 0)], ['range', { label: 'Range', max: 1, def: 0.6, fmt: F.pct }], ['off', bip('Offset')], ['chr', pct('Character', 0.4)], ['len', { ...steps('Loop', ['2', '3', '4', '5', '6', '8', '12', '16'], 5), vals: [2, 3, 4, 5, 6, 8, 12, 16] }], ['scale', steps('Scale', SCALES, 0, { small: true })], ['uni', steps('Range type', ['+ −', '0 +'], 0, { small: true })]],
    types: [{ name: 'CLASSIC · catch and keep', style: 'arp', sub: 'after ARP 2600', labels: { chr: 'Drooping' }, off: ['len'] }, { name: 'TRACK · follow, then keep', style: 'serge', sub: 'after Serge', labels: { chr: 'Drooping' }, off: ['len'] }, { name: 'FLUCTUATING · after Buchla 266', style: 'buchla', sub: 'smooth and random', labels: { chr: 'Restless' }, off: ['len', 'slew'] }, { name: 'WOGGLE · wobbles into place', style: 'plasma', sub: 'after the Wiard', labels: { chr: 'Spring' }, off: ['len', 'slew'] }, { name: 'SHIFT REGISTER · A to B to C', style: 'lab', sub: 'for canons', labels: { chr: 'Length' }, off: ['len'] }, { name: 'MEMORY · slowly forgets', style: 'chip', sub: 'after the Turing Machine', labels: { chr: 'Forgets' } },
      { name: 'STORED · chosen chances', style: 'buchla', sub: 'even, middle or edge', labels: { chr: 'Leaning' }, off: ['len'] }, { name: 'COIN · heads or tails', style: 'brass', sub: 'A or B', labels: { chr: 'Weight' }, off: ['len'] }, { name: 'WALK · one step at a time', style: 'paper', sub: 'never jumps', labels: { chr: 'Stride' }, off: ['len'] }, { name: 'SPLIT · each its own beat', style: 'xpander', sub: 'every 1, 2, 3, 5', labels: { chr: 'Shuffle' }, off: ['len'] }],
    core: L => class {
      constructor(c) { this.sr = c.sr; this.v = new Float64Array(4); this.y = new Float64Array(4); this.d = new Float64Array(4); this.ph = 0.99; this.g = 0; this.mem = Float64Array.from({ length: 16 }, () => L.noise()); this.i = 0; this.n = 0; this.ago = 1e9; this.q = Array.from({ length: 32 }, () => 0); this.x = 0; }
      ev(p, e) { if (p === 'FREEZE') this.fz = e.on; else { this.ex = this.sr * 4; this.on = e.on; if (e.on) this.hit = 1; } }
      msg() { return { v: Array.from(this.y), n: this.n, i: this.i }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, sg = I.SIGNAL, v = this.v, y = this.y, c = V.chr, ch = L.clamp(V.chance + (I.CHANCE ? I.CHANCE[a] : 0)), hz = V.rate * (I.RATE ? L.exp2(I.RATE[a] * 4) : 1), sl = L.clamp(V.slew + (I.SLEW ? I.SLEW[a] : 0)), k = sl < 0.005 ? 1 : L.co(sl * sl * 0.8 * Math.min(1, 6 / hz)), SC = [null, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 3, 5, 7, 10], [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 6, 8, 10], [0, 7]][S.scale | 0], names = ['A', 'B', 'C', 'D'];
        const fit = x => { x = x * V.range + V.off; if (S.uni) x = (x + (V.range + 0) * 1) * 0.5 + V.off * 0.5; if (SC) { const m = Math.round(x * 36), o = Math.floor(m / 12), s = m - o * 12; let bst = 0; for (const z of SC) if (Math.abs(z - s) < Math.abs(bst - s)) bst = z; if (12 - s < Math.abs(bst - s)) return (o + 1) * 12 / 36; return (o * 12 + bst) / 36; } return x; };
        if (this.ex > 0) this.ex -= b - a;
        for (let i = a; i < b; i++) {
          let hit = this.hit; this.hit = 0; if (!(this.ex > 0)) { this.ph += hz / sr; if (this.ph >= 1) { this.ph -= 1; hit = 1; } this.on = this.ph < 0.5; } const s = sg ? sg[i] * 2 : 0; if (hit && (this.fz || (T !== 5 && T !== 7 && L.rnd() > ch))) hit = 0;
          if (T === 1 && !this.fz && this.on) { v[0] = sg ? s : (this.x += (L.noise() * 1.6 - this.x) * 0.004) * 12; v[0] = L.clamp(v[0], -1, 1); v[1] = -v[0]; }
          if (hit) { this.n++; this.g = 0.008 * sr; const r = sg ? L.clamp(s, -1, 1) : L.noise();
            switch (T) {
              case 0: v[1] = v[0]; v[0] = r; v[2] = -r; v[3] = Math.abs(r); break; case 1: v[2] = r; v[3] = v[0]; break; case 2: case 3: v[0] = r; v[1] = L.noise(); v[2] = -r; v[3] = L.noise(); break; case 4: { const n = 1 + Math.round(c * 7), q = this.q; q.unshift(r); q.length = 32; for (let j = 0; j < 4; j++) v[j] = q[j * n]; break; }
              case 5: { const n = S.len || 8; this.i = (this.i + 1) % n; if (L.rnd() < c * c * ch) this.mem[this.i] = r; v[0] = this.mem[this.i]; v[1] = this.mem[(this.i + (n >> 1)) % n]; v[2] = this.mem[n - 1 - this.i]; v[3] = this.mem[(this.i * 3) % n]; break; } case 6: { const u = r * 0.5 + 0.5; v[0] = c < 0.5 ? L.mix(Math.pow(r, 3), r, c * 2) : L.mix(r, Math.sign(r) * Math.pow(Math.abs(r), 0.3), c * 2 - 1); v[1] = Math.round(u * 5) / 2.5 - 1; v[2] = u * u * 2 - 1; v[3] = Math.sqrt(u) * 2 - 1; break; }
              case 7: { const h = L.rnd() < L.clamp(c * 1.25); v[h ? 0 : 1] = r; v[2] = h ? 1 : -1; v[3] = h ? -1 : 1; break; } case 8: { for (let j = 0; j < 4; j++) { let z = v[j] + (j ? L.noise() : r) * (0.08 + c * 0.6); if (z > 1) z = 2 - z; if (z < -1) z = -2 - z; v[j] = L.clamp(z, -1, 1); } break; } case 9: [1, 2, 3, 5].forEach((m, j) => { if (this.n % m === 0 || L.rnd() < c * 0.15) v[j] = j || !sg ? (sg ? s : L.noise()) : r; }); break;
            } }
          for (let j = 0; j < 4; j++) { const to = fit(v[j]); if (T === 2) { const w = L.co(0.35 * (1.1 - c) / Math.max(0.3, hz) * 1.2); this.d[j] += (to - this.d[j]) * w; y[j] += (this.d[j] - y[j]) * w; } else if (T === 3) { const w = 6.28 * hz * (1.5 + c * 6) / sr; this.d[j] += (to - y[j]) * w * w - this.d[j] * w * (1.1 - c); y[j] += this.d[j]; } else y[j] += (to - y[j]) * k; if (T < 2 && !SC) v[j] *= 1 - c * c * 0.00004; O[names[j]][i] = L.clamp(y[j], -1.2, 1.2); }
          if (this.g > 0) this.g--; O.GATE[i] = this.g > 0 ? 1 : 0;
        }
      }
    },
    screen: 'hold'
  });

  // ======================= PITCH =======================
  Parts.add('PitchCV', {
    label: 'Pitch and glide (notes to voltages)', name: 'Pitch', sub: 'how notes move', family: 'mod', width: 392, cols: 7, prefix: 'pitch',
    desc: 'turns the notes of a sequencer into voltages, with glide, vibrato and bend. Patch VOCT into the VOCT of as many oscillators, filters or resonators as you like, and nothing into their NOTE. Types: SMOOTH (Moog), EVEN (same time for every distance), SLIDE 303 (only tied notes glide), GLISSANDO (in semitones), SPRING (swings past the note), DRUNK (never quite there), DIVE (each note falls or climbs into place), RIBBON (CS-80: follows BEND like a finger). GATE, VEL and TRIG open amplifiers and envelopes',
    ins: [['NOTE', 'note', 'notes from a sequencer'], ['ADD', 'cv', 'added to the pitch: 1.0 is three octaves'], ['BEND', 'cv', 'pitch bend, as far as Bend says'], ['VIB', 'cv', 'more or less vibrato'], ['LEGATO', 'gate', 'while high every note glides'], ['OCT', 'gate', 'while high an octave up']],
    outs: [['VOCT', 'cv', 'the pitch: 1.0 is three octaves'], ['GATE', 'cv', 'high while a note is held'], ['VEL', 'cv', 'how hard it was played'], ['TRIG', 'cv', 'a short gate at the start of each note'], ['VIBRATO', 'cv', 'the vibrato alone']],
    knobs: [['glide', pct('Glide', 0.25)], ['chr', pct('Character', 0.4)], ['vib', pct('Vibrato', 0.1)], ['vrate', exp('Vib rate', 0.5, 12, 0.75, F.hz)], ['vdel', exp('Vib delay', 0.01, 4, 0.55, F.secs)], ['bend', { label: 'Bend', min: 0, max: 24, def: 0.0834, fmt: F.semi }], ['trans', { label: 'Transpose', min: -24, max: 24, def: 0.5, fmt: v => F.semi(Math.round(v)) }], ['drift', pct('Drift', 0.1, { small: true })], ['voices', VOICES]],
    types: [{ name: 'SMOOTH · after Moog', style: 'moog', sub: 'fast, then slow', labels: { chr: 'Settle' } }, { name: 'EVEN · same time, any distance', style: 'five', sub: 'after Prophet-5', labels: { chr: 'Ease' } }, { name: 'SLIDE · after TB-303', style: 'silver', sub: 'tied notes only', labels: { chr: 'Rubber' } }, { name: 'GLISSANDO · in semitones', style: 'grand', sub: 'a hand along the keys', labels: { chr: 'White keys' } }, { name: 'SPRING · swings past', style: 'brass', sub: 'and comes back', labels: { chr: 'Bounce' } }, { name: 'DRUNK · never quite there', style: 'fault', sub: 'finds it, loses it', labels: { chr: 'How drunk' } }, { name: 'DIVE · into place', style: 'swarm', sub: 'from above or below', labels: { chr: 'From' } }, { name: 'RIBBON · after CS-80', style: 'grand', sub: 'a finger on felt', labels: { chr: 'Weight' } }],
    core: L => class {
      constructor(c) { this.v = c.v; this.sr = c.sr; this.t = this.m = 48; this.s = 0; this.o = 0; this.ph = 0; this.age = 9; this.tr = 0; this.w = new L.Wander(0.6, L.hash(c.v)); this.bd = 0; this.vel = 0; this.vs = 0; this.src = 48; this.x = 1; }
      ev(p, e) { if (p === 'NOTE') { if (e.on) { this.sl = e.slide || this.on; this.src = this.any ? this.m : e.midi; if (!this.any) { this.m = e.midi; this.any = 1; } this.t = e.midi; this.x = 0; this.on = 1; this.vel = e.vel; if (!e.slide) this.age = 0; this.tr = 0.005 * this.sr; this.off = L.noise(); } else this.on = 0; } else if (p === 'LEGATO') this.lg = e.on; else this.up = e.on; }
      msg() { return { m: this.m, t: this.t, on: this.on ? 1 : 0 }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, c = V.chr, g = V.glide, tc = 0.002 + g * g * 0.9, n = b - a, wn = this.w.next(n), glide = T === 2 ? this.sl || this.lg : true, k = glide && g > 0.004 ? L.co(tc * 0.35) : L.co(0.0006); this.age += n / sr; const vb = L.clamp(V.vib + (I.VIB ? I.VIB[a] : 0)) * L.clamp((this.age - V.vdel) * 3);
        for (let i = a; i < b; i++) {
          this.x = Math.min(1, this.x + 1 / (tc * sr)); const x = glide ? this.x : 1;
          switch (T) {
            case 1: { const z = L.mix(x, x * x * (3 - 2 * x), c); this.m = this.src + (this.t - this.src) * z; break; } case 3: { const z = this.src + (this.t - this.src) * x; let q = Math.round(z); if (c > 0.5 && x < 1 && [1, 3, 6, 8, 10].includes(((q % 12) + 12) % 12)) q += this.t > this.src ? 1 : -1; this.m += ((x >= 1 ? this.t : q) - this.m) * 0.05; break; } case 4: { const w = 6.28 / (tc * 2.5 + 0.01) / sr; this.s += (this.t - this.m) * w * w - this.s * w * (1.5 - c * 1.3); this.m += this.s; break; }
            case 5: { this.o += ((wn * c * 0.9 + (this.off || 0) * c * 0.5 * Math.exp(-this.age * 4)) - this.o) * 0.001; this.m += (this.t + this.o - this.m) * k; break; } case 6: { const from = (c - 0.5) * 48, z = Math.exp(-this.age / (tc * 0.5 + 0.001)); this.m = this.t + from * z; break; } default: this.m += (this.t - this.m) * k; if (T === 0 && c > 0.05 && Math.abs(this.t - this.m) < 0.02) this.m = this.t;
          }
          this.ph += V.vrate / sr; if (this.ph >= 1) this.ph -= 1; const v = L.sin(this.ph) * vb; const bt = (I.BEND ? I.BEND[i] : 0) * V.bend; this.bd += (bt - this.bd) * (T === 7 ? 0.0006 + (1 - c) * 0.004 : 0.02); this.vs += (this.vel - this.vs) * 0.01; const q = this.m + Math.round(V.trans) + (this.up ? 12 : 0) + v * 0.7 + this.bd + wn * V.drift * 0.25;
          O.VOCT[i] = (q - 48) / 36 + (I.ADD ? I.ADD[i] : 0); O.GATE[i] = this.on ? 1 : 0; O.VEL[i] = this.vs; if (this.tr > 0) this.tr--; O.TRIG[i] = this.tr > 0 ? 1 : 0; O.VIBRATO[i] = v;
        }
      }
    },
    screen: 'pitch'
  });

  // ======================= VECTOR =======================
  Parts.add('Vector', {
    label: 'Vector mixer (joystick between four sounds)', name: 'Vector', sub: 'four sounds, one finger', family: 'mix', width: 392, cols: 7, wide: m => m.params.width.n > 0.02,
    desc: 'mixes four sounds with one dot that you drag on the screen. Types: JOYSTICK (Prophet VS), SCAN (one after another in a line), CIRCLE (round and round), SWITCH (a hard change with every clock), LOW FROM ONE (bass of A, treble of B, and so on), FLOCK (each level wanders), LOUDEST (whichever is loudest wins), PAIRS (A times C against B times D). Orbit moves the dot by itself. X and Y come out as voltages, so the dot can steer other modules. Outs OUT, REST (what the dot is far from), X, Y',
    ins: [['A', 'audio', 'left top'], ['B', 'audio', 'right top'], ['C', 'audio', 'right bottom'], ['D', 'audio', 'left bottom'], ['X', 'cv', 'left to right'], ['Y', 'cv', 'bottom to top'], ['NEXT', 'gate', 'the next sound (SWITCH), or a quarter turn']],
    outs: [['OUT', 'audio', 'the mix'], ['REST', 'audio', 'the opposite mix'], ['X', 'cv', 'where the dot is'], ['Y', 'cv', 'where the dot is']],
    knobs: [['x', bip('X')], ['y', bip('Y')], ['orbit', pct('Orbit', 0)], ['rate', exp('Speed', 0.02, 20, 0.35, F.hz)], ['chr', pct('Character', 0.4)], ['focus', pct('Focus', 0.4)], ['width', pct('Width', 0)], ['drive', pct('Drive', 0.1, { small: true })], ['level', pct('Level', 0.8, { small: true })]],
    types: [{ name: 'JOYSTICK · after Prophet VS', style: 'five', sub: 'four corners', labels: { chr: 'Path' } }, { name: 'SCAN · in a line', style: 'verbos', sub: 'A B C D', labels: { chr: 'Overlap' } }, { name: 'CIRCLE · round and round', style: 'blueprint', sub: 'no end', labels: { chr: 'Overlap' } }, { name: 'SWITCH · with every clock', style: 'chip', sub: 'hard change', labels: { chr: 'Click' } }, { name: 'LOW FROM ONE · high from another', style: 'xpander', sub: 'spectrum swap', labels: { chr: 'Split' } }, { name: 'FLOCK · each wanders', style: 'aurora', sub: 'never the same mix', labels: { chr: 'Distance' } }, { name: 'LOUDEST · wins', style: 'fault', sub: 'the others wait', labels: { chr: 'Patience' } }, { name: 'PAIRS · multiplied', style: 'threebody', sub: 'A×C against B×D', labels: { chr: 'Ring' } }],
    core: L => class {
      constructor(c) { this.c = c; this.sr = c.sr; this.ph = 0; this.g = new Float64Array(4); this.n = 0; this.w = [0, 1, 2, 3].map(i => new L.Wander(0.4, i * 0.27)); this.l = new Float64Array(4); this.e = new Float64Array(4); this.X = this.Y = 0; }
      ev(p, e) { if (e.on) this.n = (this.n + 1) % 4; }
      msg() { return { x: this.X, y: this.Y, g: Array.from(this.g) }; }
      run(I, O, V, P, S, a, b) {
        const T = S.type | 0, sr = this.sr, side = this.c.side, n = b - a, c = V.chr, In = [I.A, I.B, I.C, I.D], Z = this.Z || (this.Z = new Float32Array(128)); this.ph = (this.ph + V.rate * n / sr) % 1; const wob = 1 + Math.round(c * 4), X = this.X = L.clamp(V.x + (I.X ? I.X[a] : 0) + V.orbit * L.sin(this.ph), -1, 1), Y = this.Y = L.clamp(V.y + (I.Y ? I.Y[a] : 0) + V.orbit * L.sin(this.ph * wob + 0.25), -1, 1), w = this.gt || (this.gt = new Float64Array(4)), f = 1 + V.focus * 3;
        const near = (p, j, cyc) => { let d = Math.abs(p - j); if (cyc) d = Math.min(d, 4 - d); return Math.max(0, 1 - d / (0.6 + c * 1.4)); };
        switch (T) { case 1: { const p = (X + 1) * 1.5; for (let j = 0; j < 4; j++) w[j] = near(p, j); break; } case 2: { const p = (Math.atan2(X, Y) / 6.283185 + 1.125 + this.n / 4) % 1 * 4; for (let j = 0; j < 4; j++) w[j] = near(p, j, 1); break; } case 3: for (let j = 0; j < 4; j++) w[j] = j === this.n ? 1 : 0; break; case 5: for (let j = 0; j < 4; j++) { this.w[j].d = V.rate * 0.7 / sr; w[j] = L.clamp(0.5 + this.w[j].next(n) * (0.4 + c)); } break; case 6: { let mx = 0, k = 0; for (let j = 0; j < 4; j++) { const v = this.e[j] * (1 + ((j === 0 || j === 3 ? -X : X) + (j < 2 ? Y : -Y)) * 0.5) * (j === this.k ? 1.05 + c : 1); if (v > mx) { mx = v; k = j; } } this.k = k; for (let j = 0; j < 4; j++) w[j] = j === k ? 1 : 0; break; }
          default: { const r = (X + 1) / 2, t = (Y + 1) / 2, q = [(1 - r) * t, r * t, r * (1 - t), (1 - r) * (1 - t)]; let s = 0; for (let j = 0; j < 4; j++) { w[j] = Math.pow(q[j], f * 0.5); s += w[j] * w[j]; } s = 1 / Math.sqrt(s + 1e-6); for (let j = 0; j < 4; j++) w[j] *= s; } }
        const sm = T === 3 ? 0.3 - c * 0.28 : T === 6 ? 0.03 : 0.25, dr = 1 + V.drive * V.drive * 6, pan = side * V.width, PN = [-1, 1, 0.6, -0.6], sx = L.lp1(120 * L.exp2(c * 6)); O.OUT.fill(0, a, b); O.REST.fill(0, a, b);
        for (let j = 0; j < 4; j++) { const u = In[j] || Z, g0 = this.g[j], g1 = g0 + (w[j] - g0) * sm, dg = (g1 - g0) / n, p = 1 + pan * PN[j]; let g = g0, lp = this.l[j], e = this.e[j]; for (let i = a; i < b; i++) { g += dg; let z = u[i]; const A = Math.abs(z); e += (A - e) * (A > e ? 0.01 : 0.0003); if (T === 4) { lp += (z - lp) * sx; const lo = j === 0 || j === 3 ? lp : 0, hi = j === 1 || j === 2 ? z - lp : 0; z = lo + hi; } O.OUT[i] += z * g * p; O.REST[i] += z * (1 - Math.min(1, g)) * p; } this.g[j] = g1; this.l[j] = lp; this.e[j] = e; }
        const lv = V.level; for (let i = a; i < b; i++) { let y = O.OUT[i]; if (T === 7) { const A = In[0]?.[i] || 0, B = In[1]?.[i] || 0, C = In[2]?.[i] || 0, D = In[3]?.[i] || 0; y = L.mix(y, (A * C * (1 - X) + B * D * (1 + X)) * 2, c * 1); } O.OUT[i] = L.tanh(y * dr) / Math.pow(dr, 0.7) * lv; O.REST[i] = L.clamp(O.REST[i] * 0.6, -1.2, 1.2) * lv; O.X[i] = X; O.Y[i] = Y; }
      }
    },
    screen: 'vector'
  });
})();
