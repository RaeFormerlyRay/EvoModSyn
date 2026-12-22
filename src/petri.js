// petri.js — Petri, a granular effect inspired by the Hologram Microcosm (2020). It keeps the last ten seconds of what
// you feed it and grows eleven kinds of culture from it, in four families: micro loops (MOSAIC, SEQ, GLIDE), granules
// (HAZE, TUNNEL, STRUM), glitches (BLOCKS, INTERRUPT, ARP) and multi delays (PATTERN, WARP), each in four variations.
// Activity sets how much happens, Repeats how long it goes on, Time the note length; a filter, a slow modulation and a
// reverb with four sizes follow, and Hold keeps the current sound for good.
'use strict';
const Petri = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F;
  const ALGO = ['MOSAIC', 'SEQ', 'GLIDE', 'HAZE', 'TUNNEL', 'STRUM', 'BLOCKS', 'INTERRUPT', 'ARP', 'PATTERN', 'WARP'], TIMES = ['1/16', '1/8', '1/8.', '1/4', '1/2', '1 BAR'];
  function core(sr, L) {
    const S = { algo: 0, vari: 0, act: 0.5, rep: 0.4, shape: 0.5, time: 1, cut: 6000, res: 0.1, mdep: 0.1, mrate: 0.3, space: 0.3, room: 1, mix: 0.45, hold: 0, bpm: 120, level: 1 };
    const BT = [0.25, 0.5, 0.75, 1, 2, 4], N = 1 << Math.ceil(Math.log2(sr * 10)), A = N - 1, bl = new Float32Array(N), br = new Float32Array(N), G = Array.from({ length: 36 }, () => ({ on: false })), fl = new L.SVF(), fr = new L.SVF(), sp = new L.Space(); let w = 0, cnt = 0, beat = 0, env = 0, slow = 0, lastOn = 0, marks = [0, 0, 0, 0], lp = 0, held = 0, tun = 0, tunT = 0, seq = [0, 1, 2, 3, 1, 0, 3, 2], duck = 1, dT = 1, k = 0, pend = [];
    const R = [[[1, 2], [0.5, 1], [1, 2, 0.5], [2, 0.5]], [[1], [1, 0.5], [1, 2], [-1, 1]], [[1, 1.5], [1, 0.5], [0.5, 2], [2, 1]], [[1, 1], [1, 0.5], [0.5, 0.5], [1, 2, 0.5]], [[1], [0.5], [2, 1], [-1]], [[1], [1, 0.5], [1, 2], [-1, 1]], [[1], [1, 0.5], [2, 1], [-1, 1]], [[2, 1], [0.5, 1], [2, 0.5], [-1, 2]], [[1, 1.5, 2], [1, 0.75, 0.5], [1, 1.25, 1.5, 2], [0.5, 1, 1.5]], [[1]], [[1, 2], [1, 0.5], [0.5, 2], [-1, 0.5]]];
    const PAT = [[1, 2, 3, 4], [1.5, 3, 4, 6], [1, 1.5, 2.5, 4], [0.5, 1, 3, 3.5]];
    const grain = (back, len, rate, amp, pan, o = {}) => { let g = null; for (const x of G) if (!x.on) { g = x; break; } if (!g) return; g.on = true; g.n = Math.max(64, len | 0); g.i = 0; const need = Math.max(0, (Math.abs(rate) > 1 || rate < 0 ? (rate > 0 ? (rate - 1) * g.n : 0) : 0)); g.p = w - Math.max(back, need + 8) + N * 4; if (rate < 0) g.p = w - Math.min(back, 8) + N * 4 - (o.start || 0); g.r = rate; g.dr = o.glide || 0; g.a = amp; g.pan = pan; g.l = Math.cos((pan + 1) * Math.PI / 4) * 1.3; g.q = Math.sin((pan + 1) * Math.PI / 4) * 1.3; g.d = o.delay | 0; g.lp = o.lp || 1; g.y = g.z = 0; g.rt = rate; };
    const pick = a => a[Math.min(a.length - 1, L.rnd() * a.length | 0)], pn = x => (L.rnd() * 2 - 1) * x;
    function tick(T) { // once every quarter of the note length
      const a = S.act, rp = S.rep, rs = (R[S.algo][S.vari] || R[S.algo][0]), n = cnt++; duck = 1;
      switch (S.algo) {
        case 0: if (n % 4 === 0) { const c = 1 + Math.round(a * 3); for (let i = 0; i < c; i++) { const r = rs[i % rs.length], len = T * (i % 2 ? 1 : 2); for (let q = 0; q <= Math.round(rp * 3); q++) grain(T * (1 + i), len, r, 0.75 / Math.sqrt(c) * Math.pow(0.7, q), pn(0.8), { delay: q * T + i * T * 0.5 }); } } break;
        case 1: if (n % 2 === 0 && L.rnd() < 0.35 + a * 0.65) { const q = seq[(n / 2) % 8 | 0]; if (L.rnd() > rp) seq[(n / 2) % 8 | 0] = L.rnd() * 8 | 0; grain(T * 0.5 * (q + 1), T * 0.5, pick(rs), 0.85, (n % 4 ? 0.5 : -0.5)); } break;
        case 2: if (n % 4 === 0 || (a > 0.6 && n % 4 === 2)) { const up = rs[0] < rs[1] ? 1 : -1; for (let q = 0; q <= rp * 3; q++) grain(T, T * (1 + a), rs[0], 0.7 * Math.pow(0.65, q), pn(0.7), { delay: q * T, glide: (rs[1] - rs[0]) / (T * (1 + a)) }); } break;
        case 3: break;
        case 4: if (n % 4 === 0 && (env > 0.02) && --tunT <= 0) { tun = w; tunT = 1 + Math.round(rp * 14); } break;
        case 5: break;
        case 6: if (n % 4 === 0 && L.rnd() < 0.25 + a * 0.75) { const q = 2 + (L.rnd() * (2 + rp * 5) | 0), len = T / Math.pow(2, 1 + (L.rnd() * 2 | 0)); const r = pick(rs); for (let i = 0; i < q; i++) grain(len * 1.05, len, r, 0.85 * Math.pow(0.88, i), i % 2 ? 0.6 : -0.6, { delay: i * len, back: 1 }); } break;
        case 7: if (L.rnd() < a * 0.55) { const q = 1 + (L.rnd() * (1 + rp * 5) | 0), len = T * 0.25 / (1 + (L.rnd() * 2 | 0)); for (let i = 0; i < q; i++) grain(T * (0.25 + L.rnd() * 0.5), len, pick(rs), 0.95, pn(0.9), { delay: i * len }); duck = 1 - a * 0.7; } break;
        case 8: { const st = a > 0.66 ? 1 : a > 0.33 ? 2 : 4; if (n % st === 0) { const r = rs[(n / st) % rs.length | 0]; for (let q = 0; q <= rp * 2; q++) grain(T * 0.6, T * st * 0.25 * 1.05, r, 0.8 * Math.pow(0.5, q), ((n / st) % 2 ? 0.5 : -0.5), { delay: q * T }); } break; }
        case 9: case 10: break;
      }
    }
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 0.3, fb: 0, size: [0.25, 0.5, 0.75, 0.97][S.room], damp: [0.3, 0.35, 0.45, 0.55][S.room] }); }, idle: () => false,
      msg: () => ({ g: G.filter(g => g.on && g.d <= 0).slice(0, 24).map(g => [g.i / g.n, g.pan, g.r, g.a]), env }), on(e) { beat = 0; },
      render(oL, oR, a, b, iL, iR) {
        const T = BT[S.time] * 60 / S.bpm * sr, q = T / 4, mxd = Math.cos(S.mix * Math.PI / 2), mxw = Math.sin(S.mix * Math.PI / 2) * 1.25, at = Math.max(0.01, S.shape < 0.5 ? S.shape * 0.96 + 0.02 : 0.5), rl = Math.max(0.03, S.shape < 0.5 ? 1 - at : 1 - S.shape * 0.98 + 0.01 > 0.5 ? 0.5 : 1 - S.shape + 0.02), tp = PAT[S.vari], rs = R[10][S.vari];
        for (let i = a; i < b; i++) {
          const x = iL[i], y = iR[i], m = Math.abs(x) + Math.abs(y); env += (m - env) * (m > env ? 0.01 : 0.0003); slow += (m - slow) * 0.0006; if (env > slow * 1.9 + 0.02 && w - lastOn > sr * 0.09) { lastOn = w; marks.unshift(w); marks.pop(); if (S.algo === 5) { const c = 1 + Math.round(S.rep * 6), g = q * (S.act > 0.5 ? 1 : 2); for (let n = 1; n <= c; n++) pend.push({ at: w + n * g, m: n % (1 + Math.round(S.act * 3)), a: Math.pow(0.78, n) }); } }
          let l = 0, r = 0; if (!S.hold) { bl[w & A] = L.tanh(x); br[w & A] = L.tanh(y); w++; held = 0; } else held++;
          if (--beat <= 0) { beat += q; if (beat <= 0) beat = q; tick(T); }
          if (pend.length && pend[0].at <= w) { const p = pend.shift(), mk = marks[p.m] || marks[0], rr = R[5][S.vari]; grain(w - mk + sr * 0.01, q * 2, rr[p.m % rr.length], 0.85 * p.a, pn(0.8)); if (pend.length > 24) pend.length = 24; }
          if (S.algo === 3 && --dT <= 0) { dT = sr * (0.09 - S.act * 0.075) * (0.6 + L.rnd() * 0.8); const rr = R[3][S.vari], len = sr * (0.08 + S.rep * 0.45) * (0.7 + L.rnd() * 0.6); grain(len + L.rnd() * sr * (0.15 + S.rep * 1.4), len, pick(rr), 0.42, pn(0.95)); }
          if (S.algo === 4 && tun && --dT <= 0) { const len = sr * (0.05 + (1 - S.act) * 0.25); dT = len * 0.5; const rr = R[4][S.vari]; grain(w - tun + len, len, rr[(k++) % rr.length], 0.6, Math.sin(k * 0.7) * 0.7, { start: w - tun }); }
          for (const g of G) { if (!g.on) continue; if (g.d > 0) { g.d--; continue; } const u = g.i / g.n, e = u < at ? u / at : u > 1 - rl ? (1 - u) / rl : 1, j = Math.floor(g.p), f = g.p - j, c = j & A, d = (j + 1) & A, h = e * e * (3 - 2 * e) * g.a, vl = bl[c] + (bl[d] - bl[c]) * f, vr = br[c] + (br[d] - br[c]) * f; l += (vl * 0.7 + vr * 0.3) * h * g.l; r += (vr * 0.7 + vl * 0.3) * h * g.q; g.r += g.dr; g.p += g.r; if (++g.i >= g.n) g.on = false; }
          if (S.algo >= 9) { const n = 1 + Math.round(S.act * 3), W = S.algo === 10, hp = held % (T | 0), o = S.hold ? hp - (T | 0) : 0, he = S.hold ? Math.min(1, hp / 400, (T - hp) / 400) : 1; for (let t = 0; t < n; t++) { const D = tp[t] * T * 0.5, ph = W ? (((w + held) * (1 - rs[t % rs.length] * 0.9) / (sr * 0.12)) % 1 + 1) % 1 : 0, D1 = D + ph * sr * 0.12, c = (w - 1 + o - (D1 | 0)) & A; let v = (bl[c] + br[c]) * 0.5; if (W) { const D2 = D + ((ph + 0.5) % 1) * sr * 0.12, c2 = (w - 1 + o - (D2 | 0)) & A, wn = Math.sin(Math.PI * ph); v = v * wn * wn + (bl[c2] + br[c2]) * 0.5 * (1 - wn * wn); } const p = t % 2 ? 0.75 : 0.25, g = 0.8 * Math.pow(0.82, t) * he; l += v * g * (1 - p) * 1.4; r += v * g * p * 1.4; } if (!S.hold && S.rep > 0.02) { const z = L.tanh((l + r) * 0.5) * S.rep * 0.8, c = (w - 1) & A; bl[c] += z; br[c] += z; } }
          if ((i & 15) === 0) { lp += 16 * S.mrate / sr; if (lp >= 1) lp -= 1; const c = Math.min(12000, S.cut * Math.pow(2, L.sin(lp) * S.mdep * 2.5)), Q = 0.65 + S.res * S.res * 7; fl.set(c, Q); fr.set(c, Q); }
          l = fl.run(L.tanh(l)); r = fr.run(L.tanh(r)); sp.run(0, 0, (l + r) * 0.5 * S.space); l += sp.L * 1.1; r += sp.R * 1.1; oL[i] = L.tanh(x * mxd * duck + l * mxw) * S.level; oR[i] = L.tanh(y * mxd * duck + r * mxw) * S.level;
        }
      }
    };
  }
  function PetriMod(id) {
    const m = new M(id, { name: 'Petri', sub: 'granular looper and glitch box', width: 460, stripe: '#67c7b8', family: 'fx' }), h = HW.host(m, 'petri', core, { input: true }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    k('algo', 'Culture', { steps: ALGO }); k('vari', 'Variation', { steps: ['A', 'B', 'C', 'D'] }); k('act', 'Activity', { def: 0.5, fmt: F.pct }); k('rep', 'Repeats', { def: 0.4, fmt: F.pct }); k('time', 'Time', { steps: TIMES, def: 0.4 }); k('shape', 'Shape', { def: 0.5, fmt: v => v < 0.33 ? 'SWELL OUT' : v > 0.67 ? 'SWELL IN' : 'ROUND' }); k('hold', 'Hold', { steps: ['OFF', 'ON'] });
    k('cut', 'Filter', { min: 200, max: 12000, curve: 'exp', def: 0.8, fmt: F.hz }); k('res', 'Resonance', { max: 0.8, def: 0.1, fmt: F.pct, small: true }); k('mdep', 'Mod depth', { def: 0.15, fmt: F.pct, small: true }); k('mrate', 'Mod rate', { min: 0.03, max: 8, curve: 'exp', def: 0.35, fmt: F.hz, small: true }); k('space', 'Space', { def: 0.3, fmt: F.pct }); k('room', 'Room', { steps: ['BRIGHT', 'DARK', 'HALL', 'AMBIENT'], def: 1 / 3, small: true }); k('mix', 'Mix', { def: 0.45, fmt: F.pct });
    m.inEvent('CLK', function (e) { if ((e.step ?? 0) % 16 === 0) h.ev({ t: e.time }); }, 'optional clock: lines the repeats up with the bar'); m.outAudio('OUT', h.out, 'the sound and what grew from it'); m.layout = [{ custom: 'petri' }, { k: ['algo', 'vari', 'act', 'rep', 'time', 'shape', 'hold', 'cut', 'res', 'mdep', 'mrate', 'space', 'room', 'mix'], cls: 'kgrid seven' }]; return m;
  }
  UI.customs.petri = (m, el) => {
    const dots = []; const c = HW.screen(m, el, 138, (g, w, H, t) => { // the dish: every grain is a colony that grows and fades
      const R = 62, cx = w / 2, cy = H / 2; (m.seen.g || []).forEach(([u, p, r, a]) => { if (dots.length < 90) dots.push({ x: cx + p * R * 0.85 + (Math.random() - 0.5) * 14, y: cy - Math.log2(Math.abs(r) || 1) * 24 + (Math.random() - 0.5) * 30, s: 2 + a * 9 * Math.sin(Math.PI * u), c: r < 0 ? '#f2a35e' : r > 1.1 ? '#d9f59a' : r < 0.9 ? '#6aa8e8' : '#7fe0cf', t }); });
      g.strokeStyle = '#7fe0cf55'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy, R * 1.55, R, 0, 0, 7); g.stroke(); g.fillStyle = '#7fe0cf0d'; g.fill(); for (let i = dots.length - 1; i >= 0; i--) { const d = dots[i], q = (t - d.t) / 1.1; if (q > 1) { dots.splice(i, 1); continue; } g.globalAlpha = 0.5 * (1 - q); g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, d.s * (1 + q * 0.8), 0, 7); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = '#d5f5ee'; g.font = `bold 11px ${HW.FONT}`; g.fillText(`${m.params.algo.choice} ${m.params.vari.choice}`, 6, 14); g.font = `9px ${HW.FONT}`; g.fillStyle = '#d5f5ee88'; g.fillText(['MICRO LOOP', 'MICRO LOOP', 'MICRO LOOP', 'GRANULES', 'GRANULES', 'GRANULES', 'GLITCH', 'GLITCH', 'GLITCH', 'MULTI DELAY', 'MULTI DELAY'][m.v('algo')], 6, 27); if (m.v('hold')) { g.fillStyle = '#ffb36a'; g.fillText('HOLDING', w - 48, 14); }
    }); c.title = 'Click to hold the current sound'; c.addEventListener('click', () => m.params.hold.setNorm(m.v('hold') ? 0 : 1));
  };
  Mods.TYPES.Petri = { fx: true, label: 'Petri granular box', desc: 'granular effect (after the Hologram Microcosm): Culture MOSAIC SEQ GLIDE (micro loops), HAZE TUNNEL STRUM (granules), BLOCKS INTERRUPT ARP (glitch), PATTERN WARP (multi delay), Variation A-D, Activity, Repeats, Time, Shape, Hold, Filter/Resonance, modulation, Space with four Rooms, Mix; IN, CLK, OUT', prefix: 'petri', make: id => PetriMod(id) };
  return { PetriMod, core, ALGO };
})();
