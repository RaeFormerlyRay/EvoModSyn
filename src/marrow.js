// marrow.js — Marrow, a wave-morphing polysynth inspired by the ASM Hydrasynth (2019). Three oscillators: the first two
// scan smoothly through a list of eight waves (WaveScan) and each runs through a mutator that bends the wave itself; the
// third is a plain wave. A ring modulator and noise join them in the mixer, then two filters, a ladder and a morphing
// low-band-high-pass, in series or parallel. Five envelopes become three here, with two LFOs. Eight voices. The screen
// shows the wave the scan and the mutator make, as it is bent.
'use strict';
const Marrow = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F;
  const MUT = ['OFF', 'FM LINEAR', 'WAVESTACK', 'OSC SYNC', 'PW-ORIG', 'PW-SQUEEZE', 'HARMONIC', 'PHAZDIFF'], O3 = ['SINE', 'TRI', 'SAW', 'SQUARE'], LD = ['OFF', 'SCAN', 'MUTATE', 'CUTOFF', 'PITCH', 'VOLUME', 'PAN'], SETS = ['SOFT', 'HOLLOW', 'BRIGHT', 'VOX', 'REEDS', 'GRIT'];
  // eight waves a set, written as harmonic levels; the same function draws the screen and fills the tables
  function waves() {
    const N = 1024, H = (list) => { const t = new Float32Array(N + 1); let p = 0; for (let i = 0; i < N; i++) { let y = 0; for (let h = 0; h < list.length; h++) if (list[h]) y += list[h] * Math.sin(2 * Math.PI * i * (h + 1) / N); t[i] = y; p = Math.max(p, Math.abs(y)); } for (let i = 0; i < N; i++) t[i] /= p || 1; t[N] = t[0]; return t; };
    const mk = (n, f) => H(Array.from({ length: n }, (_, i) => f(i + 1))), bump = (c, w) => h => Math.exp(-(((h - c) / w) ** 2)), odd = h => h % 2;
    return [
      [mk(1, () => 1), mk(3, h => [1, 0.3, 0.1][h - 1]), mk(12, h => odd(h) / h / h * (h % 4 === 1 ? 1 : -1)), mk(6, h => 1 / h / h), mk(8, h => 1 / Math.pow(h, 1.6)), mk(16, h => 1 / Math.pow(h, 1.4)), mk(24, h => 1 / Math.pow(h, 1.25)), mk(32, h => 1 / h)],
      [mk(1, () => 1), mk(9, h => odd(h) / h / h), mk(9, h => odd(h) / h), mk(21, h => odd(h) / Math.pow(h, 1.2)), mk(31, h => odd(h) / h), mk(15, h => odd(h) * (h < 4 ? 0.4 : 0.35 / Math.sqrt(h))), mk(20, h => Math.sin(Math.PI * h * 0.3) / h), mk(28, h => Math.sin(Math.PI * h * 0.15) / h)],
      [mk(32, h => 1 / h), mk(32, h => 1 / Math.pow(h, 0.85)), mk(28, h => (h % 3 ? 1 : 0.2) / h), mk(28, h => (h % 4 ? 0.7 : 1.3) / h), mk(24, h => (h % 2 ? 1 : 0.9) / Math.pow(h, 0.7)), mk(30, h => Math.abs(Math.cos(h * 0.9)) / Math.pow(h, 0.7)), mk(24, h => h < 3 ? 0.8 : 0.35 / Math.sqrt(h)), mk(24, h => Math.abs(Math.sin(h * 1.3)) / Math.pow(h, 0.6))],
      [2, 3, 4, 5.5, 7, 9, 11, 14].map(c => mk(26, h => bump(c, 1.6)(h) + 0.55 / h + 0.35 * bump(c * 1.8, 2)(h))),
      [[1, 0.6, 0.4], [1, 0.2, 0.8, 0.1, 0.4], [0.8, 1, 0.6, 0.7, 0.3], [0.6, 0.9, 1, 0.8, 0.6, 0.4], [1, 0.1, 0.7, 0.1, 0.6, 0.1, 0.5], [0.5, 0.8, 0.9, 1, 0.8, 0.7, 0.5, 0.4], [1, 0.9, 0.4, 0.7, 0.3, 0.6, 0.2, 0.5], [0.7, 0.7, 0.8, 0.8, 0.9, 0.7, 0.6, 0.5, 0.5, 0.4]].map(H),
      [3, 5, 7, 9, 11, 13, 15, 17].map((s, k) => mk(20 + k, h => (0.4 + Math.abs(Math.sin(h * s * 1.7))) / Math.pow(h, 0.95 - k * 0.04)))
    ];
  }
  function bend(type, p, a, sin) { // where in the wave to read, for the mutators that warp the phase
    if (type === 4) { const w = 0.5 + a * 0.45; return p < w ? p * 0.5 / w : 0.5 + (p - w) * 0.5 / (1 - w); } // PW-ORIG: slides the middle
    if (type === 5) { const w = 1 + a * 3; const q = (p - 0.5) * w + 0.5; return q < 0 ? 0 : q > 1 ? 0.9999 : q; } // PW-SQUEEZE: narrows the cycle
    if (type === 3) { const q = p * (1 + a * 3); return q - Math.floor(q); } // OSC SYNC
    if (type === 1) return p + a * 0.35 * sin(p) + 1; // FM LINEAR, from its own sine
    return p;
  }
  function core(sr, L) {
    const W = (WAVES)(), bend = BEND, N = 1024, S = { set: 0, sc1: 0.3, sc2: 0.5, mt1: 0, md1: 0.3, mt2: 0, md2: 0.3, o2: 0, dt: 0.1, o3: 1, o3o: -12, l1: 0.8, l2: 0.6, l3: 0.3, ring: 0, noise: 0, cut: 1500, res: 0.2, morph: 0, f2: 0.6, rt: 0, fenv: 0.3, sen: 0.2, atk: 0.01, dec: 0.6, sus: 0.6, rel: 0.4, fat: 0.01, fde: 0.6, fsu: 0.3, r1: 0.4, d1: 1, a1: 0.2, r2: 2, d2: 0, a2: 0, width: 0.6, cho: 0.3, del: 0.1, rev: 0.2, level: 0.6, gl: 0, bpm: 120, warm: 0.2 };
    const V = Array.from({ length: 8 }, () => ({ on: false, age: 0, p: new Float64Array(4), am: new L.Env(), fe: new L.Env(), me: new L.Env(), ld: new L.Ladder(), sv: new L.SVF(), o: {}, st: new Float64Array(6) })), sp = new L.Space(); let age = 0, tk = 0, l1 = 0, l2 = 0, last = 0, dc = 0;
    const scan = (t, a, q) => { a = L.clamp(a) * 6.999; const i = a | 0, m = a - i; q -= Math.floor(q); const x = q * N, j = x | 0, f = x - j, A = t[i], B = t[i + 1], u = A[j] + (A[j + 1] - A[j]) * f; return u + (B[j] + (B[j + 1] - B[j]) * f - u) * m; };
    function mut(t, a, ty, am, p, d, st) { if (!ty) return scan(t, a, p); if (ty === 2) { let y = scan(t, a, p); for (let i = 0; i < 2; i++) { const e = d * (1 + (i ? -1 : 1) * am * am * 0.018); st[i] += e; if (st[i] >= 1) st[i] -= 1; y += scan(t, a, st[i]) * 0.8; } return y * 0.45; } if (ty === 6) { const h = 1 + Math.floor(am * 5.99); return scan(t, a, p) * (1 - am * 0.6) + scan(t, a, p * h) * am * 0.6; } if (ty === 7) return (scan(t, a, p) - scan(t, a, p + 0.02 + am * 0.46) * 0.85) * 0.75; let y = scan(t, a, bend(ty, p, am, L.sin)); if (ty === 3) { const e = Math.min(1, (1 - p) * 12); y *= e; } return y; }
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 45 / S.bpm, fb: 0.42, size: 0.6 }); }, idle: () => !V.some(v => v.on) && sp.sleep, msg: () => ({ v: V.filter(v => v.on).length }),
      on(e) { const v = L.pick(V); v.f = L.mtof(e.midi); v.c = S.gl > 0.01 && this.lf ? this.lf : v.f; this.lf = v.f; if (!v.on) { for (let i = 0; i < 4; i++) v.p[i] = i === 1 ? 0.3 : 0; for (let i = 0; i < 6; i++) v.st[i] = L.rnd(); v.sv.clear(); v.ld.s.fill(0); } v.on = true; v.age = ++age; v.vel = e.vel; v.pn = ((age % 4) - 1.5) / 1.5; v.am.on(S.atk, S.dec, S.sus, S.rel, e.dur, false); v.fe.on(S.fat, S.fde, S.fsu, S.rel, e.dur, true); this.ctl(v); },
      ctl(v) { const o = v.o, x1 = L.sin(l1) * S.a1, x2 = (L.sin(l2 + v.age * 0.13)) * S.a2, m = d => (S.d1 === d ? x1 : 0) + (S.d2 === d ? x2 : 0); v.c += (v.f - v.c) * (S.gl > 0.01 ? 1 - Math.exp(-16 / (S.gl * S.gl * 0.5 * sr)) : 1); const e = v.fe.v; o.f = v.c * Math.pow(2, m(4) * Math.abs(m(4)) ) / sr; o.s1 = S.sc1 + m(1) * 0.6 + e * S.sen; o.s2 = S.sc2 + m(1) * 0.6 + e * S.sen; o.m1 = L.clamp(S.md1 + m(2) * 0.6); o.m2 = L.clamp(S.md2 + m(2) * 0.6); const fc = Math.min(12000, S.cut * Math.pow(2, S.fenv * e * 5 + m(3) * 2.5 + (v.vel - 0.8))); v.ld.set(fc, S.res); v.sv.set(Math.min(12000, 60 * Math.pow(160, S.f2)), 0.9); o.g = (0.4 + 0.6 * v.vel) * (1 + Math.min(0, m(5))); const p = L.clamp(v.pn * S.width * 0.6 + m(6), -1, 1); o.l = Math.cos((p + 1) * Math.PI / 4) * 1.3; o.r = Math.sin((p + 1) * Math.PI / 4) * 1.3; },
      render(oL, oR, a, b) {
        const lv = S.level * S.level * 1.6, t = W[S.set], r2 = Math.pow(2, (S.o2 + S.dt * S.dt * 0.6) / 12), r3 = Math.pow(2, S.o3o / 12), mo = S.morph * 2;
        for (let i = a; i < b; i++) {
          const k = (tk = (tk + 1) & 15) === 0; if (k) { l1 += 16 * S.r1 / sr; l2 += 16 * S.r2 / sr; if (l1 >= 1) l1 -= 1; if (l2 >= 1) l2 -= 1; } let l = 0, r = 0;
          for (const v of V) {
            if (!v.on) continue; const am = v.am.next(); v.fe.next(); if (!v.am.st) { v.on = false; continue; } if (k) this.ctl(v); const o = v.o, p = v.p, d = Math.min(0.2, o.f), d2 = Math.min(0.2, d * r2), d3 = Math.min(0.2, d * r3); p[0] += d; if (p[0] >= 1) p[0] -= 1; p[1] += d2; if (p[1] >= 1) p[1] -= 1; p[2] += d3; if (p[2] >= 1) p[2] -= 1;
            const y1 = mut(t, o.s1, S.mt1, o.m1, p[0], d, v.st), y2 = S.l2 > 0.01 || S.ring > 0.01 ? mut(t, o.s2, S.mt2, o.m2, p[1], d2, v.st.subarray(3)) : 0, y3 = S.l3 < 0.01 ? 0 : S.o3 === 0 ? L.sin(p[2]) : S.o3 === 1 ? L.tri((p[2] + 0.25) % 1) : S.o3 === 2 ? -L.saw(p[2], d3) : L.sqr(p[2], d3) * 0.8; let x = (y1 * S.l1 + y2 * S.l2 + y3 * S.l3 + y1 * y2 * S.ring) * 0.55; if (S.noise > 0.01) x += L.noise() * S.noise * 0.3; if (S.warm > 0.01) x = L.tanh(x * (1 + S.warm * 4)) / (1 + S.warm * 2);
            let y = v.ld.run(x); const z = S.rt ? x : y, q = v.sv.run(z), w = mo < 1 ? q * (1 - mo) + v.sv.bp * mo : v.sv.bp * (2 - mo) + v.sv.hp * (mo - 1); y = S.rt === 0 ? w : S.rt === 1 ? (y + w) * 0.7 : y; y *= am * o.g; l += y * o.l; r += y * o.r;
          }
          const mm = (l + r) * 0.5; dc += (mm - dc) * 0.0008; sp.run(mm * S.cho * 0.6, mm * S.del * 0.55, mm * S.rev * 0.6); oL[i] = L.tanh((l - dc) * 0.9 + sp.L) * lv; oR[i] = L.tanh((r - dc) * 0.9 + sp.R) * lv;
        }
      }
    };
  }
  const built = new Function('return ' + core.toString().replace('(WAVES)', `(${waves})`).replace('BEND', `(${bend})`))();
  let W = null; const table = () => W || (W = waves());
  function MarrowMod(id) {
    const m = new M(id, { name: 'Marrow', sub: 'wave-morphing polysynth · 8 voices', width: 860, stripe: '#d8586a', family: 'voice' }), h = HW.host(m, 'marrow', built), k = (a, b, o) => HW.knob(m, h, a, b, o), sec = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.secs }); m.polyNotes = true;
    k('set', 'Wave list', { steps: SETS }); k('sc1', 'Scan 1', { def: 0.35, fmt: F.pct }); k('mt1', 'Mutant 1', { steps: MUT }); k('md1', 'Depth 1', { def: 0.3, fmt: F.pct }); k('l1', 'Osc 1', { def: 0.8, fmt: F.pct, small: true }); k('sc2', 'Scan 2', { def: 0.55, fmt: F.pct }); k('mt2', 'Mutant 2', { steps: MUT }); k('md2', 'Depth 2', { def: 0.3, fmt: F.pct }); k('l2', 'Osc 2', { def: 0.6, fmt: F.pct, small: true });
    const semi = [-24, -12, -7, 0, 7, 12]; m.p('o2', { label: 'Osc 2 semi', steps: semi, def: 0.6, small: true, apply: v => h.send({ o2: semi[v] }) }); k('dt', 'Detune', { def: 0.35, fmt: F.pct, small: true }); k('o3', 'Osc 3', { steps: O3, def: 1 / 3, small: true }); const oc = [-24, -12, 0, 12]; m.p('o3o', { label: 'Osc 3 semi', steps: oc, def: 1 / 3, small: true, apply: v => h.send({ o3o: oc[v] }) }); k('l3', 'Osc 3 lev', { def: 0.35, fmt: F.pct, small: true }); k('ring', 'Ring', { max: 0.6, def: 0, fmt: F.pct, small: true }); k('noise', 'Noise', { def: 0, fmt: F.pct, small: true });
    k('warm', 'Warmth', { def: 0.2, fmt: F.pct }); k('cut', 'Filter 1', { min: 60, max: 10000, curve: 'exp', def: 0.62, fmt: F.hz }); k('res', 'Resonance', { max: 0.88, def: 0.18, fmt: F.pct }); k('f2', 'Filter 2', { def: 0.95, fmt: v => F.hz(60 * Math.pow(160, v)) }); k('morph', 'LP-BP-HP', { def: 0, fmt: v => v < 0.05 ? 'LP' : v > 0.95 ? 'HP' : Math.abs(v - 0.5) < 0.05 ? 'BP' : F.pct(v) }); k('rt', 'Filters', { steps: ['SERIES', 'PARALLEL', '1 ONLY'], small: true }); k('fenv', 'Env→filter', { min: -1, max: 1, def: 0.66, fmt: F.bip }); k('sen', 'Env→scan', { min: -1, max: 1, def: 0.58, fmt: F.bip });
    k('atk', 'Attack', sec(0.002, 5, 0.2)); k('dec', 'Decay', sec(0.02, 8, 0.55)); k('sus', 'Sustain', { def: 0.6, fmt: F.pct }); k('rel', 'Release', sec(0.02, 8, 0.5)); k('fat', 'F attack', { ...sec(0.002, 5, 0.1), small: true }); k('fde', 'F decay', { ...sec(0.02, 8, 0.5), small: true }); k('fsu', 'F sustain', { def: 0.3, fmt: F.pct, small: true });
    k('r1', 'LFO 1', { min: 0.03, max: 12, curve: 'exp', def: 0.4, fmt: F.hz, small: true }); k('d1', 'LFO 1 to', { steps: LD, def: 1 / 6, small: true }); k('a1', 'Amount 1', { def: 0.3, fmt: F.pct, small: true }); k('r2', 'LFO 2', { min: 0.03, max: 12, curve: 'exp', def: 0.55, fmt: F.hz, small: true }); k('d2', 'LFO 2 to', { steps: LD, def: 0, small: true }); k('a2', 'Amount 2', { def: 0.2, fmt: F.pct, small: true });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1], def: 2 / 3, small: true }); k('gl', 'Glide', { def: 0, fmt: F.pct, small: true }); k('width', 'Width', { def: 0.6, fmt: F.pct, small: true }); k('cho', 'Chorus', { def: 0.3, fmt: F.pct, small: true }); k('del', 'Echo', { def: 0.1, fmt: F.pct, small: true }); k('rev', 'Hall', { def: 0.22, fmt: F.pct, small: true }); k('level', 'Level', { def: 0.62, fmt: F.pct });
    m.inEvent('NOTE', function (e) { h.ev({ t: e.time, midi: (e.kind === 'note' ? e.midi : 48) + 12 * this.params.oct.choice, vel: e.vel ?? 0.8, dur: e.dur || 0.25 }); }, 'notes in (eight voices)'); m.outAudio('OUT', h.out, 'the voices with chorus, echo and hall'); m.layout = [{ custom: 'marrow' }]; return m;
  }
  UI.customs.marrow = (m, box) => {
    const el = HW.side(m, box, ['set', 'sc1', 'mt1', 'md1', 'l1', 'sc2', 'mt2', 'md2', 'l2', 'o2', 'dt', 'level', 'o3', 'o3o', 'l3', 'ring', 'noise', 'warm', 'cut', 'res', 'f2', 'morph', 'rt', 'fenv', 'atk', 'dec', 'sus', 'rel', 'fat', 'fde', 'fsu', 'sen', 'r1', 'd1', 'a1', 'r2', 'd2', 'a2', 'oct', 'gl', 'width', 'cho', 'del', 'rev'], 12, 590), C = ['#ff7d8c', '#ffc46b'];
    const read = (t, a, q) => { a = clamp(a) * 6.999; const i = a | 0, f = a - i, x = Math.floor((q - Math.floor(q)) * 1024); return t[i][x] * (1 - f) + t[i + 1][x] * f; }, sin = p => Math.sin(2 * Math.PI * p);
    const c = HW.screen(m, el, 262, (g, w, H) => {
      const T = table()[m.v('set')]; g.font = `9px ${HW.FONT}`; [1, 2].forEach((o, r) => {
        const y0 = 16 + r * 122, col = C[r], pos = m.v('sc' + o), ty = m.v('mt' + o), am = m.v('md' + o); g.fillStyle = '#ffffff99'; g.fillText(`OSC ${o}  ${m.params['mt' + o].choice === 'OFF' ? 'NO MUTANT' : m.params['mt' + o].choice}`, 6, y0 - 4);
        for (let k = 0; k < 8; k++) { g.strokeStyle = col; g.globalAlpha = Math.abs(k - pos * 7) < 0.6 ? 0.7 : 0.14; g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= 60; x += 2) { const y = y0 + 48 + k * 3 - T[k][Math.floor(x / 60 * 1023)] * 9 - 20, X = 6 + x * (w - 60) / 60 + k * 5; x ? g.lineTo(X, y) : g.moveTo(X, y); } g.stroke(); } g.globalAlpha = 1;
        g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); for (let x = 0; x < w - 12; x += 1.5) { const p = (x / (w - 12) * 2) % 1; let y = ty === 2 ? (read(T, pos, p) + 0.8 * read(T, pos, p * (1 + am * 0.05)) + 0.8 * read(T, pos, p * (1 - am * 0.05))) * 0.45 : ty === 6 ? read(T, pos, p) * (1 - am * 0.6) + read(T, pos, p * (1 + Math.floor(am * 5.99))) * am * 0.6 : ty === 7 ? (read(T, pos, p) - read(T, pos, p + 0.02 + am * 0.46) * 0.85) * 0.75 : read(T, pos, bend(ty, p, am, sin)); y = y0 + 84 - y * 18; x ? g.lineTo(6 + x, y) : g.moveTo(6, y); } g.stroke();
        g.fillStyle = '#ffffff1c'; g.fillRect(6, y0 + 106, w - 12, 3); g.fillStyle = col; g.fillRect(6 + (w - 20) * pos, y0 + 103, 8, 9); }); g.fillStyle = '#ffffff77'; g.fillText(`${m.params.set.choice} · ${m.seen.v || 0}/8`, 6, H - 3);
    }); c.title = 'Drag left and right over an oscillator to scan its waves, up and down for its mutant';
    HW.drag(c, (x, y) => { const o = y < 134 ? 1 : 2; return { o, s: m.params['sc' + o].n, d: m.params['md' + o].n }; }, (T, dx, dy, x, y, w) => { m.params['sc' + T.o].setNorm(clamp(T.s + dx / w)); m.params['md' + T.o].setNorm(clamp(T.d - dy / 140)); });
  };
  Mods.TYPES.Marrow = { label: 'Marrow morphing polysynth', desc: 'eight-voice polysynth (after the ASM Hydrasynth): oscillators 1 and 2 Scan through a Wave list (SOFT HOLLOW BRIGHT VOX REEDS GRIT) and through a Mutant (FM LINEAR, WAVESTACK, OSC SYNC, PW-ORIG, PW-SQUEEZE, HARMONIC, PHAZDIFF), oscillator 3, Ring, Noise; Filter 1 ladder and Filter 2 morphing LP-BP-HP in SERIES/PARALLEL; envelopes to amp, filter and scan, two LFOs, Chorus, Echo, Hall; NOTE, OUT', prefix: 'marrow', make: id => MarrowMod(id) };
  return { MarrowMod, core: built };
})();
