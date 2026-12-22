// fathom.js — Fathom, a four-track FM groovebox inspired by the Elektron Digitone (2017) and Digitone II (2024).
// Each track is a machine: TONE is four-operator FM (operators C, A, B1 and B2 in eight algorithms, with ratios,
// harmonics, detune, feedback and an X/Y mix, and an envelope each for A and B), DRUM is an FM drum (body, pitch sweep,
// folder and a noise transient) and SWARM is a stack of detuned saws. Every track has a multimode filter with its own
// envelope and a base/width pair, an amp page, two LFOs, an arpeggiator and sends to a chorus, a delay and a reverb;
// a master overdrive follows. Eight voices are shared. The sequencer and the screen are in groovebox.js: 64 steps,
// parameter locks, conditions, repeats, micro timing.
// Bells are designed out: ratios are whole numbers or simple halves, and high ratios are kept short and shallow.
'use strict';
const Fathom = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F, { P, pics } = Groovebox;
  const RATC = [0.25, 0.5, 1, 2, 3, 4, 5, 6, 8], RATA = [0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8], RATB = ['.5:.5', '.5:1', '1:1', '1:2', '1:3', '2:1', '2:2', '2:3', '3:2', '3:4', '4:2', '4:5', '6:4'], RB = RATB.map(s => s.split(':').map(Number));
  // operators: 0 = C, 1 = A, 2 = B1, 3 = B2. e = [modulator, target], x and y = what the X/Y mix fades between
  const ALGS = [
    { e: [[3, 2], [2, 1], [1, 0]], x: [0], y: [1] }, { e: [[3, 2], [2, 0], [1, 0]], x: [0], y: [2] }, { e: [[3, 1], [2, 1], [1, 0]], x: [0], y: [1] }, { e: [[3, 2], [1, 0]], x: [0], y: [2] },
    { e: [[1, 0], [2, 0], [3, 0]], x: [0], y: [1] }, { e: [[3, 0], [3, 1], [3, 2]], x: [0], y: [1, 2] }, { e: [[1, 0]], x: [0], y: [2, 3] }, { e: [], x: [0, 2], y: [1, 3] }
  ];
  const MACH = ['TONE', 'DRUM', 'SWARM'], TYPES = ['LP', 'LP4', 'BP', 'HP'], WAVES = ['SIN', 'TRI', 'SQR', 'SAW', 'RMP', 'EXP', 'RND'], MODES = ['FREE', 'TRIG', 'HOLD', 'ONE'];
  const SPDS = ['8 BAR', '4 BAR', '2 BAR', '1 BAR', '1/2', '1/4', '1/8', '1/16', '1/32'], SPDB = [32, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125], DESTS = ['OFF', 'PITCH', 'LEV A', 'LEV B', 'MIX', 'FREQ', 'RESO', 'VOL', 'PAN', 'FOLD'];
  const st = (min, max) => ({ min, max, curve: 'exp', fmt: F.secs });
  const TONE1 = [P('algo', 'ALGO', { steps: [1, 2, 3, 4, 5, 6, 7, 8] }), P('rc', 'C', { steps: RATC, def: 2 / 8 }), P('ra', 'A', { steps: RATA, def: 2 / 9 }), P('rb', 'B', { steps: RATB, def: 2 / 12 }), P('harm', 'HARM', { min: -1, max: 1, def: 0.5, bip: true, fmt: v => String(Math.round(v * 26)) }), P('dtun', 'DTUN', { def: 0.1 }), P('fdbk', 'FDBK', { def: 0.1 }), P('mix', 'MIX', { min: -1, max: 1, def: 0.25, bip: true, fmt: v => String(Math.round(v * 63)) })];
  const OPS2 = [P('aa', 'ATK A', { ...st(0.001, 4), def: 0 }), P('ad', 'DEC A', { ...st(0.01, 8), def: 0.5 }), P('ae', 'END A', { def: 0.3 }), P('al', 'LEV A', { def: 0.35 }), P('ba', 'ATK B', { ...st(0.001, 4), def: 0 }), P('bd', 'DEC B', { ...st(0.01, 8), def: 0.35 }), P('be', 'END B', { def: 0.1 }), P('bl', 'LEV B', { def: 0.2 })];
  const DRUM1 = [P('tune', 'TUNE', { min: -24, max: 24, def: 0.5, bip: true, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) }), P('swt', 'STIM', { ...st(0.004, 0.4), def: 0.45 }), P('swd', 'SDEP', { def: 0.4 }), P('fold', 'FOLD', { def: 0 }), P('nlev', 'NLEV', { def: 0.1 }), P('ndec', 'NDEC', { ...st(0.004, 1.5), def: 0.4 }), P('ncol', 'NCOL', { ...{ min: 200, max: 7000, curve: 'exp', fmt: F.hz }, def: 0.6 }), P('tick', 'TRAN', { def: 0.2 })];
  const SWRM1 = [P('shape', 'SHPE', { def: 0.2 }), P('swrm', 'SWRM', { def: 0.6 }), P('sdet', 'DET', { def: 0.3 }), P('swid', 'WDTH', { def: 0.7 }), P('ssub', 'SUB', { def: 0.3 }), P('snoi', 'NOIS', { def: 0 }), P('anim', 'ANIM', { def: 0.3 }), P('sync', 'BITE', { def: 0 })];
  const FLTR = [P('fa', 'ATK', { ...st(0.001, 4), def: 0 }), P('fd', 'DEC', { ...st(0.01, 8), def: 0.5 }), P('fs', 'SUS', { def: 0.3 }), P('fr', 'REL', { ...st(0.01, 8), def: 0.45 }), P('freq', 'FREQ', { min: 40, max: 14000, curve: 'exp', def: 0.75, fmt: F.hz }), P('reso', 'RESO', { def: 0.1 }), P('type', 'TYPE', { steps: TYPES, def: 0 }), P('fenv', 'ENV', { min: -1, max: 1, def: 0.55, bip: true, fmt: v => String(Math.round(v * 63)) })];
  const AMP = [P('atk', 'ATK', { ...st(0.001, 4), def: 0.05 }), P('dec', 'DEC', { ...st(0.01, 8), def: 0.55 }), P('sus', 'SUS', { def: 0.6 }), P('rel', 'REL', { ...st(0.01, 8), def: 0.4 }), P('drv', 'DRV', { def: 0 }), P('base', 'BASE', { min: 20, max: 4000, curve: 'exp', def: 0, fmt: F.hz }), P('pan', 'PAN', { min: -1, max: 1, def: 0.5, bip: true, fmt: v => Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 63) }), P('vol', 'VOL', { def: 0.8 })];
  const LFO = i => [P('spd' + i, 'SPD', { steps: SPDS, def: 0.4 }), P('fad' + i, 'FADE', { def: 0 }), P('dst' + i, 'DEST', { steps: DESTS, def: 0 }), P('wav' + i, 'WAVE', { steps: WAVES, def: 0 }), P('phs' + i, 'SPH', { def: 0 }), P('mod' + i, 'MODE', { steps: MODES, def: 0 }), P('dep' + i, 'DEP', { min: -1, max: 1, def: 0.65, bip: true, fmt: v => String(Math.round(v * 63)) }), P('key' + i, 'SLEW', { def: 0 })];
  const FXP = [P('mach', 'MACH', { steps: MACH }), P('scho', 'CHO', { def: 0.2 }), P('sdel', 'DEL', { def: 0.1 }), P('srev', 'REV', { def: 0.15 }), P('bitr', 'BITR', { def: 0 }), P('srr', 'SRR', { def: 0 }), P('port', 'PORT', { def: 0 }), P('mono', 'VOICE', { steps: ['POLY', 'MONO'] })];
  const PAGES = [{ name: 'SYN1', of: T => [TONE1, DRUM1, SWRM1][Math.round(T.s.mach * 2)], all: [TONE1, DRUM1, SWRM1] }, { name: 'SYN2', of: OPS2 }, { name: 'FLTR', of: FLTR }, { name: 'AMP', of: AMP }, { name: 'LFO1', of: LFO(1) }, { name: 'LFO2', of: LFO(2) }, { name: 'FX', of: FXP }];

  // ---------- the sound engine (runs on the audio thread) ----------
  function core(sr, L) {
    const TAU = 2 * Math.PI, S = { level: 0.6, drive: 0.1, bright: 0.5, cut: 0.5, decay: 0.5, bpm: 120, dtime: 0.75, dfb: 0.4, rsize: 0.5, x: 1 }, T = [0, 1, 2, 3].map(() => ({ s: {}, lev: 0.7, last: 0 }));
    const V = Array.from({ length: 8 }, () => ({ on: false, age: 0, p: new Float64Array(8), ea: new L.Env(), eb: new L.Env(), ef: new L.Env(), am: new L.Env(), f1: new L.SVF(), f2: new L.SVF(), hp: 0, nf: new L.SVF(), l: [{ p: 0, v: 0, r: 0 }, { p: 0, v: 0, r: 0 }], fb: 0, fb2: 0 }));
    const sp = new L.Space(), free = [0, 0]; let age = 0, hot = 0, dcL = 0, dcR = 0;
    const wave = (w, p, l) => { p -= Math.floor(p); switch (w) { case 0: return L.sin(p); case 1: return L.tri((p + 0.25) % 1); case 2: return p < 0.5 ? 1 : -1; case 3: return 1 - 2 * p; case 4: return 2 * p - 1; case 5: return Math.exp(-5 * p); default: return l.r; } };
    function start(e) {
      const t = T[e.k]; let v = null; const mono = e.s?.mono ?? t.s.mono;
      if (mono) { v = V.find(v => v.on && v.k === e.k); for (const o of V) if (o !== v && o.on && o.k === e.k) o.am.off(); } if (!v) v = L.pick(V);
      const s = v.s = Object.assign(Object.create(t.s), e.s || {}), was = v.on && v.k === e.k, dk = Math.pow(4, S.decay * 2 - 1); v.k = e.k; v.on = true; v.age = ++age; v.vel = e.vel; v.f = L.mtof(e.midi); v.cur = s.port > 0.01 && t.last ? t.last : v.f; t.last = v.f; v.gl = 1 - Math.exp(-1 / (sr / 16 * (0.004 + s.port * 0.35))); v.t = 0; v.midi = e.midi;
      const hi = r => r >= 3 ? 0.35 : 1; // high ratios fade faster, so they knock instead of ringing
      v.ea.on(s.aa, s.ad * dk * hi(s.ra), s.ae * (hi(s.ra) < 1 ? 0.5 : 1), 0.4, e.dur, !was); v.eb.on(s.ba, s.bd * dk * hi(Math.max(...s.rb)), s.be * (hi(Math.max(...s.rb)) < 1 ? 0.5 : 1), 0.4, e.dur, !was);
      const drum = s.mach === 1; v.ef.on(s.fa, s.fd * dk, s.fs, s.fr, e.dur, true); v.am.on(s.atk, s.dec * dk, drum ? 0 : s.sus, s.rel, drum ? 9 : e.dur, false);
      if (!was) { v.p.fill(0); if (s.mach === 2) for (let i = 0; i < 8; i++) v.p[i] = L.rnd(); v.f1.clear(); v.f2.clear(); v.hp = 0; v.fb = v.fb2 = 0; }
      v.sw = 1; v.sk = Math.exp(-1 / (s.swt * sr)); v.n = 1; v.nk = Math.exp(-1 / (s.ndec * sr)); v.c = 1; v.hold = 0; v.bitc = 0;
      for (let i = 0; i < 2; i++) { const l = v.l[i], mo = s['mod' + (i + 1)]; l.p = mo === 0 ? free[i] : s['phs' + (i + 1)]; l.r = L.noise(); l.v = 0; l.hold = mo === 2 ? wave(s['wav' + (i + 1)], free[i], l) : null; }
      ctl(v);
    }
    function ctl(v) { // sixteenth-sample control rate: LFOs, filter, levels
      const s = v.s, o = v.o || (v.o = {}); let pit = 0, la = 0, lb = 0, mx = 0, fq = 0, rs = 0, vo = 1, pn = 0, fo = 0; v.t += 16 / sr;
      for (let i = 1; i <= 2; i++) {
        const l = v.l[i - 1], de = s['dst' + i]; if (!de) continue; const mo = s['mod' + i], bt = s['spd' + i] * 60 / S.bpm, fade = s['fad' + i] > 0.01 ? Math.min(1, v.t / (s['fad' + i] * 3)) : 1;
        const q = l.p; if (mo !== 2) { l.p += 16 / sr / bt; if (l.p >= 1) { if (mo === 3) l.p = 0.9999; else { l.p -= 1; l.r = L.noise(); } } } if (Math.floor(l.p * 4) !== Math.floor(q * 4) && s['wav' + i] === 6) l.r = L.noise();
        let x = l.hold ?? wave(s['wav' + i], l.p, l); const k = s['key' + i]; l.v += (x - l.v) * (k > 0.01 ? 0.3 * (1 - k) * (1 - k) + 0.002 : 1); x = l.v * s['dep' + i] * fade;
        if (de === 1) pit += x * Math.abs(x) * 12; else if (de === 2) la += x; else if (de === 3) lb += x; else if (de === 4) mx += x; else if (de === 5) fq += x * 3; else if (de === 6) rs += x * 0.6; else if (de === 7) vo *= Math.max(0, 1 + x); else if (de === 8) pn += x; else fo += x;
      }
      v.cur += (v.f - v.cur) * v.gl; const f = v.cur * Math.pow(2, pit / 12), br = S.bright * 2, key = v.midi > 72 ? Math.pow(2, (72 - v.midi) / 18) : 1; o.f = f;
      o.la = L.clamp(s.al + la * 0.5) * br * key * 0.85; o.lb = L.clamp(s.bl + lb * 0.5) * br * key * 0.85; const m = L.clamp(s.mix + mx, -1, 1) * 0.5 + 0.5; o.x = Math.cos(m * Math.PI / 2); o.y = Math.sin(m * Math.PI / 2);
      const fc = s.freq * Math.pow(2, (S.cut - 0.5) * 6 + fq + s.fenv * v.ef.v * 5), q = 0.6 + Math.pow(L.clamp(s.reso + rs), 2) * 9; v.f1.set(Math.min(fc, 15000), s.type === 1 ? 0.6 : q); if (s.type === 1) v.f2.set(Math.min(fc, 15000), q);
      const pan = L.clamp(s.pan + pn, -1, 1); o.pl = Math.cos((pan + 1) * Math.PI / 4) * 1.2; o.pr = Math.sin((pan + 1) * Math.PI / 4) * 1.2; o.g = s.vol * vo * T[v.k].lev * (0.35 + 0.65 * v.vel); o.fold = L.clamp(s.fold + fo); o.hp = s.base > 25 ? L.lp1(s.base) : 0;
      o.dc = Math.pow(2, s.dtun * s.dtun * 0.25 / 12); o.sr = s.srr > 0.02 ? 1 + s.srr * s.srr * 24 : 0; o.bit = s.bitr > 0.02 ? Math.pow(2, 15 - s.bitr * 12) : 0; if (s.mach === 1) v.nf.set(s.ncol, 0.7);
    }
    function tone(v, s, o) {
      const p = v.p, al = ALG[s.algo], f = o.f / sr, r = s.rb, h = s.harm; let A = v.ea.v * o.la, B = v.eb.v * o.lb; const hx = x => x >= 3 ? 1.6 / x : 1; const rA = s.ra, rB1 = r[0], rB2 = r[1];
      p[0] += f * s.rc; p[1] += f * rA * o.dc; p[2] += f * rB1; p[3] += f * rB2 / o.dc; for (let i = 0; i < 4; i++) if (p[i] >= 1) p[i] -= 1;
      const y3 = L.sin(p[3]), m = al.m; let a2 = 0, a1 = 0, a0 = 0; const i3 = y3 * B * hx(rB2);
      if (m & 1) a2 += i3; if (m & 2) a1 += i3; if (m & 4) a0 += i3; const y2 = L.sin(p[2] + a2), i2 = y2 * B * hx(rB1); if (m & 8) a1 += i2; if (m & 16) a0 += i2;
      let y1 = L.sin(p[1] + a1 + (v.fb + v.fb2) * s.fdbk * 0.28); if (h < 0) y1 = (y1 - h * 0.6 * L.sin(p[1] * 2 + a1)) / (1 - h * 0.4); v.fb2 = v.fb; v.fb = y1; if (m & 32) a0 += y1 * A * hx(rA);
      let y0 = L.sin(p[0] + a0); if (h > 0) y0 = (y0 + h * (0.6 * L.sin(p[0] * 2 + a0) + 0.4 * L.sin(p[0] * 3 + a0))) / (1 + h * 0.5);
      const c = al.c; return (c === 0 ? o.x * y0 + o.y * y1 * Math.min(1, 0.15 + v.ea.v) : c === 1 ? o.x * y0 + o.y * y2 * Math.min(1, 0.15 + v.eb.v) : c === 2 ? o.x * y0 + o.y * 0.6 * (y1 * v.ea.v + y2 * v.eb.v) : c === 3 ? o.x * y0 + o.y * 0.6 * v.eb.v * (y2 + y3) : 0.65 * (o.x * (y0 + y2 * v.eb.v) + o.y * (y1 * v.ea.v + y3 * v.eb.v)));
    }
    // each algorithm as bit flags: 1 B2→B1, 2 B2→A, 4 B2→C, 8 B1→A, 16 B1→C, 32 A→C; c picks what X and Y carry
    const ALG = [{ m: 1 | 8 | 32, c: 0 }, { m: 1 | 16 | 32, c: 1 }, { m: 2 | 8 | 32, c: 0 }, { m: 1 | 32, c: 1 }, { m: 4 | 16 | 32, c: 0 }, { m: 1 | 2 | 4, c: 2 }, { m: 32, c: 3 }, { m: 0, c: 4 }];
    function drum(v, s, o) {
      v.sw *= v.sk; v.n *= v.nk; v.c *= 0.985; const p = v.p, f = o.f * Math.pow(2, s.tune / 12 + v.sw * s.swd * 5) / sr; p[1] += f * s.ra; p[0] += f * s.rc; if (p[1] >= 1) p[1] -= 1; if (p[0] >= 1) p[0] -= 1;
      const y1 = L.sin(p[1] + v.fb * s.fdbk * 0.4); v.fb = y1; let y = L.sin(p[0] + y1 * v.ea.v * o.la * (s.ra >= 3 ? 1.6 / s.ra : 1)); if (o.fold > 0.01) y = L.sin(y * (0.25 + o.fold * 1.1));
      const w = L.noise(); v.nf.run(w); return y + v.nf.bp * v.n * s.nlev * 2.2 + (v.c > 0.001 ? w * v.c * s.tick * 0.8 : 0);
    }
    const DT = [0, -0.11, 0.13, -0.29, 0.31, -0.47, 0.53];
    function swarm(v, s, o) {
      const p = v.p, f = o.f / sr; let a = 0, b = 0; for (let i = 0; i < 7; i++) {
        const d = f * Math.pow(2, DT[i] * s.sdet * s.sdet * 1.4 / 12 * (1 + (i ? s.anim * 0.8 * L.sin(p[7] * (1 + i * 0.13) + i * 0.17) : 0))); p[i] += d; if (p[i] >= 1) p[i] -= 1;
        let y = -L.saw(p[i], d); if (s.shape > 0.01) y = y * (1 - s.shape) + L.sqr(p[i], d) * s.shape * 0.8; const g = i ? s.swrm * 0.5 : 0.7; if (i % 2 || !i) a += y * g; if (!(i % 2)) b += y * g; }
      p[7] += 0.23 / sr; if (p[7] > 1000) p[7] = 0; v.sub = (v.sub || 0) + f / 2; if (v.sub >= 1) v.sub -= 1; const su = L.sin(v.sub) * s.ssub * 0.9, n = s.snoi > 0.01 ? L.noise() * s.snoi * 0.4 : 0; let l = a * 0.55 + su + n, r = b * 0.55 + su + n; if (s.sync > 0.01) { l = L.sin(l * (0.25 + s.sync)); r = L.sin(r * (0.25 + s.sync)); } v.side = (l - r) * 0.5 * s.swid; return (l + r) * 0.5;
    }
    return {
      set(o) { for (const k in o) { if (k === 'tr') { for (const q of o.tr) { T[q.k].s = q.s; for (const v of V) if (v.on && v.k === q.k) Object.setPrototypeOf(v.s, q.s); } } else if (/^l[1-4]$/.test(k)) T[+k[1] - 1].lev = o[k] * o[k] * 1.4; else S[k] = o[k]; } sp.set({ time: S.dtime * 60 / S.bpm, fb: S.dfb, size: S.rsize }); },
      on: start,
      idle: () => !V.some(v => v.on) && sp.sleep,
      msg: () => { let n = 0; for (const v of V) if (v.on) n++; return { voices: n }; },
      render(oL, oR, a, b) {
        const lv = S.level * S.level * 1.5, dr = 1 + S.drive * 5, dg = 1 / Math.pow(dr, 0.55);
        for (let i = a; i < b; i++) {
          let l = 0, r = 0, c = 0, d = 0, h = 0; const k = (hot = (hot + 1) & 15) === 0; if (k) for (let q = 0; q < 2; q++) { free[q] += 16 / sr / ((T[0].s['spd' + (q + 1)] || 4) * 60 / S.bpm); if (free[q] >= 1) free[q] -= 1; }
          for (let n = 0; n < 8; n++) {
            const v = V[n]; if (!v.on) continue; const s = v.s; v.ea.next(); v.eb.next(); v.ef.next(); const am = v.am.next(); if (!v.am.st) { v.on = false; continue; } if (k) ctl(v); const o = v.o; v.side = 0;
            let y = s.mach === 0 ? tone(v, s, o) : s.mach === 1 ? drum(v, s, o) : swarm(v, s, o);
            if (o.sr) { v.hold -= 1; if (v.hold <= 0) { v.hold += o.sr; v.hy = y; } y = v.hy; } if (o.bit) y = Math.round(y * o.bit) / o.bit;
            let z = v.f1.run(y); if (s.type === 1) z = v.f2.run(z); else if (s.type === 2) z = v.f1.bp * v.f1.k * 1.4; else if (s.type === 3) z = v.f1.hp; if (o.hp) { v.hp += (z - v.hp) * o.hp; z -= v.hp; }
            if (s.drv > 0.01) z = L.tanh(z * (1 + s.drv * 6)) * (1 - s.drv * 0.35); z *= am * o.g; const sd = v.side * am * o.g * 0.7; l += z * o.pl + sd; r += z * o.pr - sd; c += z * s.scho; d += z * s.sdel; h += z * s.srev;
          }
          sp.run(c * 0.8, d * 0.8, h * 0.9); l = (l + sp.L * 0.9) * 0.8; r = (r + sp.R * 0.9) * 0.8; dcL += (l - dcL) * 0.0006; dcR += (r - dcR) * 0.0006; oL[i] = L.tanh((l - dcL) * dr) * dg * lv; oR[i] = L.tanh((r - dcR) * dr) * dg * lv;
        }
      }
    };
  }

  // ---------- sounds: real values for the pages above ----------
  const SOUNDS = {
    BASS: { mach: 'TONE', algo: 1, rc: 1, ra: 1, rb: '1:1', harm: 0.1, dtun: 0.05, fdbk: 0.25, mix: -0.8, ad: 0.35, ae: 0.25, al: 0.4, bd: 0.15, be: 0, bl: 0.2, type: 'LP4', freq: 900, reso: 0.15, fenv: 0.25, fd: 0.3, fs: 0.2, atk: 0.002, dec: 0.6, sus: 0.6, rel: 0.12, oct: -1, scho: 0.05, sdel: 0, srev: 0.03, mono: 'MONO', drv: 0.2 },
    SUB: { mach: 'TONE', algo: 7, rc: 1, ra: 1, rb: '1:1', harm: 0.15, mix: -1, al: 0.1, ae: 0.4, type: 'LP', freq: 420, fenv: 0, atk: 0.006, dec: 1.5, sus: 0.8, rel: 0.2, oct: -1, scho: 0, sdel: 0, srev: 0, mono: 'MONO', drv: 0.15 },
    KEYS: { mach: 'TONE', algo: 4, rc: 1, ra: 1, rb: '1:1', harm: 0, dtun: 0.25, fdbk: 0.05, mix: -0.2, ad: 0.7, ae: 0.1, al: 0.28, bd: 0.4, be: 0.05, bl: 0.18, type: 'LP', freq: 3200, reso: 0.05, fenv: 0.1, atk: 0.004, dec: 1.8, sus: 0.35, rel: 0.5, oct: 0, scho: 0.5, sdel: 0.12, srev: 0.2, dst1: 'PAN', spd1: '1/4', wav1: 'SIN', dep1: 0.35 },
    PAD: { mach: 'TONE', algo: 6, rc: 1, ra: 1, rb: '.5:1', harm: 0.2, dtun: 0.45, fdbk: 0.15, mix: 0, aa: 0.8, ad: 3, ae: 0.6, al: 0.35, ba: 1.2, bd: 4, be: 0.5, bl: 0.22, type: 'LP', freq: 1500, reso: 0.1, fenv: 0.15, fa: 1.2, fd: 4, fs: 0.6, atk: 0.7, dec: 3, sus: 0.8, rel: 2.2, oct: 0, scho: 0.6, sdel: 0.15, srev: 0.45, dst1: 'LEV A', spd1: '2 BAR', dep1: 0.3, vol: 0.65 },
    PLUCK: { mach: 'TONE', algo: 3, rc: 1, ra: 2, rb: '1:1', harm: 0, dtun: 0.15, fdbk: 0.1, mix: -0.6, ad: 0.12, ae: 0.05, al: 0.3, bd: 0.08, be: 0, bl: 0.2, type: 'LP', freq: 2400, reso: 0.12, fenv: 0.2, fd: 0.2, fs: 0.1, atk: 0.002, dec: 0.4, sus: 0, rel: 0.25, oct: 0, scho: 0.25, sdel: 0.35, srev: 0.2 },
    LEAD: { mach: 'TONE', algo: 2, rc: 1, ra: 1, rb: '1:2', harm: 0.15, dtun: 0.15, fdbk: 0.35, mix: -0.7, ad: 0.8, ae: 0.45, al: 0.4, bd: 0.5, be: 0.2, bl: 0.22, type: 'LP', freq: 2600, reso: 0.12, fenv: 0.12, atk: 0.01, dec: 0.8, sus: 0.7, rel: 0.25, oct: 0, port: 0.2, mono: 'MONO', scho: 0.3, sdel: 0.3, srev: 0.18, dst1: 'PITCH', spd1: '1/8', wav1: 'SIN', dep1: 0.1, fad1: 0.4 },
    BRASS: { mach: 'TONE', algo: 1, rc: 1, ra: 1, rb: '1:1', harm: 0.1, dtun: 0.25, fdbk: 0.3, mix: -0.7, aa: 0.06, ad: 0.8, ae: 0.6, al: 0.42, bl: 0.15, be: 0.3, type: 'LP', freq: 1800, fenv: 0.25, fa: 0.05, fd: 0.7, fs: 0.5, atk: 0.03, dec: 0.8, sus: 0.8, rel: 0.25, oct: 0, scho: 0.45, sdel: 0.1, srev: 0.22 },
    SAWS: { mach: 'SWARM', shape: 0.1, swrm: 0.7, sdet: 0.45, swid: 0.8, ssub: 0.25, anim: 0.4, type: 'LP4', freq: 1700, reso: 0.12, fenv: 0.2, fd: 0.8, fs: 0.4, atk: 0.02, dec: 1.2, sus: 0.7, rel: 0.5, oct: 0, scho: 0.3, sdel: 0.12, srev: 0.25, vol: 0.6 },
    KICK: { mach: 'DRUM', rc: 1, ra: 1, tune: 0, swt: 0.035, swd: 0.55, fold: 0.05, nlev: 0.02, ndec: 0.02, tick: 0.25, al: 0.15, ad: 0.08, ae: 0, atk: 0.001, dec: 0.9, rel: 0.1, type: 'LP', freq: 6000, fenv: 0, reso: 0, oct: -2, scho: 0, sdel: 0, srev: 0.02, drv: 0.25, vol: 0.95 },
    SNARE: { mach: 'DRUM', rc: 1, ra: 2, tune: 5, swt: 0.02, swd: 0.25, nlev: 0.6, ndec: 0.14, ncol: 2600, tick: 0.3, al: 0.3, ad: 0.05, ae: 0, atk: 0.001, dec: 0.32, type: 'LP', freq: 7500, fenv: 0, oct: -1, scho: 0.05, sdel: 0.05, srev: 0.18, vol: 0.75 },
    HAT: { mach: 'DRUM', rc: 6, ra: 5, tune: 0, swd: 0, nlev: 0.9, ndec: 0.035, ncol: 6200, tick: 0.15, al: 0.7, ad: 0.03, ae: 0, atk: 0.001, dec: 0.09, type: 'BP', freq: 6500, reso: 0.05, fenv: 0, oct: 1, scho: 0.1, sdel: 0.08, srev: 0.05, vol: 0.4 },
    TOM: { mach: 'DRUM', rc: 1, ra: 1, tune: 0, swt: 0.06, swd: 0.2, nlev: 0.08, ndec: 0.05, ncol: 900, tick: 0.15, al: 0.25, ad: 0.12, ae: 0, atk: 0.001, dec: 0.5, type: 'LP', freq: 2500, fenv: 0, oct: -1, scho: 0.15, sdel: 0.15, srev: 0.2, vol: 0.75 }
  };
  const KITS = { 'KEYS + BASS': ['KEYS', 'BASS', 'PLUCK', 'PAD'], HOUSE: ['KICK', 'BASS', 'KEYS', 'PLUCK'], ELECTRO: ['KICK', 'SNARE', 'BASS', 'LEAD'], AMBIENT: ['PAD', 'KEYS', 'SUB', 'PLUCK'], DUB: ['BASS', 'KEYS', 'TOM', 'PAD'], TRANCE: ['SAWS', 'BASS', 'PLUCK', 'PAD'], DRUMS: ['KICK', 'SNARE', 'HAT', 'TOM'], BRASS: ['BRASS', 'BASS', 'KEYS', 'LEAD'] };
  const DEF = Object.fromEntries(PAGES.flatMap(p => p.all || [p.of]).flat().map(p => [p.k, p.def]));

  function FathomBox(id) {
    const m = new M(id, { name: 'Fathom', sub: 'four-track FM groovebox', width: 830, stripe: '#e8e4d8', family: 'voice' });
    const h = HW.host(m, 'fathom', core); m.polyNotes = true;
    const num = (t, lk) => { const B = m.box, o = {}; for (const p of B.cfg.keys) { const n = lk ? lk[p.k] : m.tr[t].s[p.k]; if (n == null) continue; const v = B.valOf(p, n); o[p.k] = p.k === 'rc' ? RATC[v] : p.k === 'ra' ? RATA[v] : p.k === 'rb' ? RB[v] : /^spd/.test(p.k) ? SPDB[v] : v; } return o; };
    Groovebox.make(m, {
      names: ['TRACK 1', 'TRACK 2', 'TRACK 3', 'TRACK 4'], pages: PAGES, keys: [...PAGES.flatMap(p => p.all || [p.of]).flat()],
      live: t => { (m._live = m._live || new Set()).add(t); if (m._live.size === 1) queueMicrotask(() => { const s = [...m._live]; m._live.clear(); h.send({ tr: s.map(k => ({ k, s: num(k) })) }); }); },
      play: (t, n) => { h.ev({ t: n.time, k: t, midi: n.midi, vel: n.vel, dur: n.dur, s: n.locks ? num(t, n.locks) : null }); m.emit('NOTE', { kind: 'note', time: n.time, midi: n.midi, vel: n.vel, dur: n.dur, track: t }); }
    });
    m.load = (t, name) => { const s = SOUNDS[name]; if (!s) return; Object.assign(m.tr[t].s, DEF); m.tr[t].name = name; m.sound(t, s); };
    const back = m.setData; m.setData = d => { back(d); d?.tr?.forEach((t, i) => { if (m.tr[i] && t.name) m.tr[i].name = t.name; }); m.ui?.redraw?.(); };
    m.p('kit', { label: 'Sounds', steps: Object.keys(KITS), def: 0, apply: (v, p) => KITS[p.choice].forEach((n, i) => m.load(i, n)) });
    m.p('pat', { label: 'Pattern', steps: Groovebox.PATS, def: 0, apply: v => m.queue(v) });
    for (let i = 1; i <= 4; i++) HW.knob(m, h, 'l' + i, 'Track ' + i, { def: 0.7, fmt: F.pct, small: true });
    HW.knob(m, h, 'bright', 'FM amount', { def: 0.5, fmt: F.pct }); HW.knob(m, h, 'cut', 'Filter', { def: 0.5, fmt: v => F.bip(v * 2 - 1) }); HW.knob(m, h, 'decay', 'Decays', { def: 0.5, fmt: v => F.bip(v * 2 - 1) });
    HW.knob(m, h, 'drive', 'Overdrive', { def: 0.12, fmt: F.pct }); const DT = [['1/16', 0.25], ['1/8', 0.5], ['1/8.', 0.75], ['1/4', 1], ['1/4.', 1.5]]; m.p('dtime', { label: 'Delay', steps: DT.map(d => d[0]), def: 0.5, apply: v => h.send({ dtime: DT[v][1] }) });
    HW.knob(m, h, 'dfb', 'Feedback', { max: 0.85, def: 0.45, fmt: F.pct }); HW.knob(m, h, 'rsize', 'Reverb', { def: 0.5, fmt: F.pct });
    m.p('trans', { label: 'Transpose', min: -12, max: 12, def: 0.5, fmt: v => (v > 0 ? '+' : '') + Math.round(v), nomod: true }); HW.keyKnobs(m); HW.knob(m, h, 'level', 'Level', { def: 0.65, fmt: F.pct });
    m.inEvent('NOTE', function (e) { const t = m.act; if (m.tr[t].mute) return; h.ev({ t: e.time, k: t, midi: e.kind === 'note' ? e.midi : 48, vel: e.vel ?? 0.8, dur: e.dur || 0.25 }); m.hit[t] = performance.now(); }, 'plays the selected track, chords too');
    m.outAudio('OUT', h.out, 'the four tracks with their chorus, delay and reverb'); m.outEvent('NOTE', 'every note the sequencer plays');
    // a short starter groove, so it plays as soon as a clock is plugged in (CLEAR wipes a track)
    m.write(0, 0, { len: 16, steps: { 0: { d: 0, ch: '7TH', l: 3, v: 0.75 }, 6: { d: 0, ch: '7TH', l: 2, v: 0.55 }, 11: { d: 2, ch: 'TRIAD', l: 3, v: 0.6, c: '1:2' } } }); m.write(0, 1, { len: 16, steps: { 0: { v: 0.8 }, 3: { v: 0.6 }, 6: { d: 4, v: 0.7 }, 10: { v: 0.75 }, 14: { d: -3, v: 0.65, c: '2:2' } } });
    m.write(0, 2, { len: 12, steps: { 2: { d: 4, v: 0.5 }, 5: { d: 7, v: 0.6 }, 8: { d: 2, v: 0.5, p: { mix: 0.1 } }, 10: { d: 9, v: 0.45, c: '50%' } } });
    m.layout = [{ custom: 'fathom' }];
    return m;
  }
  // the algorithm as boxes and lines: what you hear stands on the ground line, X on the left and Y on the right
  function algo(g, w, H, o, T) {
    if (o.name('mach') !== 'TONE') { g.fillStyle = o.ink; g.font = 'bold ' + o.mono(12); g.fillText(o.name('mach'), 6, 14); g.strokeStyle = o.ink; g.lineWidth = 1.5; if (o.name('mach') === 'DRUM') { g.beginPath(); for (let i = 0; i <= 80; i++) { const t = i / 80, y = H / 2 + Math.sin(t * 40 * (0.35 + Math.exp(-t * 6) * (0.3 + o.get('swd')))) * Math.exp(-t * 3) * 40; i ? g.lineTo(4 + (w - 8) * t, y) : g.moveTo(4, y); } g.stroke(); } else for (let k = -3; k <= 3; k++) { g.globalAlpha = k ? 0.25 + 0.5 * o.get('swrm') : 1; g.beginPath(); const x = w / 2 + k * (4 + o.get('sdet') * w * 0.12); g.moveTo(x - 14, H - 24); g.lineTo(x + 10, 30); g.lineTo(x + 10, H - 24); g.stroke(); g.globalAlpha = 1; } return; }
    const i = o.get('algo'), A = ALGS[i], N = ['C', 'A', 'B1', 'B2'], out = new Set([...A.x, ...A.y]), dep = {}, d = k => dep[k] ?? (dep[k] = (() => { const t = A.e.filter(e => e[0] === k); return t.length ? Math.max(...t.map(e => d(e[1]))) + 1 : 0; })()), rows = {}; for (let k = 0; k < 4; k++) (rows[d(k)] = rows[d(k)] || []).push(k);
    const nr = Object.keys(rows).length, rh = (H - 34) / nr, pos = {}; for (const [r, ks] of Object.entries(rows)) ks.forEach((k, j) => { pos[k] = [w * (j + 0.5) / ks.length + (ks.length === 1 && r > 0 ? (r % 2 ? 12 : -8) : 0), H - 26 - (+r + 0.4) * rh]; });
    g.strokeStyle = o.dim; g.lineWidth = 1.5; for (const [a, b] of A.e) { g.beginPath(); g.moveTo(...pos[a]); g.lineTo(...pos[b]); g.stroke(); }
    g.textAlign = 'center'; g.font = 'bold ' + o.mono(10); for (let k = 0; k < 4; k++) { const [x, y] = pos[k], lv = k === 1 ? o.get('al') : k > 1 ? o.get('bl') : 1; if (out.has(k)) { g.strokeStyle = o.dim; g.beginPath(); g.moveTo(x, y); g.lineTo(x, H - 20); g.stroke(); } g.fillStyle = '#050505'; g.fillRect(x - 11, y - 9, 22, 18); g.fillStyle = o.ink; g.globalAlpha = 0.12 + 0.88 * lv; g.fillRect(x - 11, y - 9, 22, 18); g.globalAlpha = 1; g.strokeStyle = o.ink; g.strokeRect(x - 11, y - 9, 22, 18); g.fillStyle = lv > 0.45 ? '#050505' : o.ink; g.fillText(N[k], x, y + 1); if (k === 1 && o.get('fdbk') > 0.03) { g.beginPath(); g.arc(x + 13, y - 7, 5, Math.PI, Math.PI * 2.6); g.stroke(); } if (out.has(k)) { g.fillStyle = o.dim; g.fillText(A.x.includes(k) ? 'X' : 'Y', x, H - 11); } }
    g.textAlign = 'left'; g.fillStyle = o.dim; g.font = o.mono(9); g.fillText('ALGO ' + (i + 1), 2, 6);
  }
  UI.customs.fathom = (m, el) => Groovebox.panel(m, el, {
    knobs: ['kit', 'pat', 'l1', 'l2', 'l3', 'l4', 'level', 'bright', 'cut', 'decay', 'drive', 'dtime', 'dfb', 'rsize', 'trans', 'root', 'scale', 'follow'],
    title: m => m.params.kit.choice,
    picture(g, w, H, page, T, o) {
      if (page === 'SYN1') return algo(g, w, H, o, T);
      if (page === 'SYN2') { pics.env(g, w, H / 2 + 6, o, o.get('aa'), Math.min(2, o.get('ad')), o.get('ae'), 0.2, 'A'); g.translate(0, H / 2 - 4); return pics.env(g, w, H / 2 + 6, o, o.get('ba'), Math.min(2, o.get('bd')), o.get('be'), 0.2, 'B'); }
      if (page === 'FLTR') return pics.filter(g, w, H, o, o.name('type').slice(0, 2), o.get('freq'), 0.7 + o.get('reso') * 5);
      if (page === 'AMP') return pics.env(g, w, H, o, o.get('atk'), Math.min(2, o.get('dec')), o.get('sus'), Math.min(1.5, o.get('rel')), 'AMP');
      if (/^LFO/.test(page)) { const k = page[3]; return pics.lfo(g, w, H, o, o.name('wav' + k), `${o.name('spd' + k)} → ${o.name('dst' + k)}`); }
      g.strokeStyle = o.ink; g.lineWidth = 1.5; HW.plot(g, HW.wave(m, 400), 4, 10, w - 8, H - 36, 1.6); g.fillStyle = o.dim; g.font = o.mono(9); g.fillText(`${m.seen.voices || 0}/8 VOICES`, 4, H - 10);
    }
  });
  Mods.TYPES.Fathom = { label: 'Fathom FM groovebox', desc: 'four-track FM groovebox with its own 64-step sequencer and screen (after the Elektron Digitone): tracks play TONE (4-operator FM), DRUM (FM drums) or SWARM (detuned saws). Sounds loads a set of four, Pattern A-H switches at the bar, Track 1-4 levels, FM amount, Filter, Decays, Overdrive, Delay/Feedback, Reverb, Transpose, Root/Scale/Chords; steps have parameter locks and conditions; CLK runs it, NOTE plays the selected track, OUT', prefix: 'fathom', make: id => FathomBox(id) };
  return { FathomBox, core, SOUNDS, KITS, ALGS };
})();
