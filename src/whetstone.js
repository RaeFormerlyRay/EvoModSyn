// whetstone.js — daily-run module (2027-01-01, Friday): Whetstone, a tuned comb resonator crossed with a roughening stage.
// Inspired by Isobar Industries' Serratus (shipping since the end of 2026, in ModularGrid's most-racked list this year):
// a matrix of comb algorithms against "mutation" algorithms, two engines you can morph between, a modulation engine that
// drifts or jolts the macros, a buffer freeze, and the roughening placed before, inside or after the feedback loop.
// Whetstone is an original, smaller design on that idea:
//   - Two comb slots, A and B, each one of PLAIN (a feedback comb), STRING (a plucked-string loop), TUBE (odd harmonics
//     only, hollow like a clarinet), CHORD (root, fifth and octave taps in one loop) and GLASS (an all-pass inside the
//     loop, bell-free: the all-pass is kept low so it smears instead of ringing). Morph crossfades A into B.
//   - Every comb is tuned: Root and Octave set the pitch, and a NOTE cable retunes it per note, so the resonance plays
//     in key. Spread detunes the right channel for width.
//   - Grit is the roughening: WARM (tape-like saturation), FOLD (a soft wavefolder), CRUSH (fewer bits and a lower rate)
//     or BLOCKS (the signal smeared into short averaged blocks, like over-compressed audio). Place puts it BEFORE the
//     loop, INSIDE (each pass gets rougher) or AFTER.
//   - Leech moves the macros by itself: to the left it drifts slowly (Morph, Damp and a few cents of pitch), to the right
//     it jolts to new values now and then.
//   - FREEZE (switch or trigger) stops listening and lets the loop sustain what is in it. Follow BREAKS does it for the
//     song's breaks and bridges by itself.
// Rae keeps the high end in check: Damp sits in the loop (at most 6 kHz) and the output has a fixed four-pole 6.5 kHz roll-off.
// Runs in one small audio worklet (hwcore): four short delay lines.
'use strict';
const Whetstone = (() => {
  const E = Engine, { F } = HW, M = E.Module;
  const COMBS = ['PLAIN', 'STRING', 'TUBE', 'CHORD', 'GLASS'], GRITS = ['WARM', 'FOLD', 'CRUSH', 'BLOCKS'], PLACES = ['BEFORE', 'INSIDE', 'AFTER'];

  function core(sr, L) {
    const S = { ca: 0, cb: 1, morph: 0, root: 0, oct: 2, fb: 0.7, damp: 0.5, spread: 0.2, grit: 0, gamt: 0.2, place: 1, leech: 0, mix: 0.5, level: 0.9, frz: 0, note: -1 };
    const LINES = [0, 1, 2, 3].map(() => new L.Delay(0.11)), LP = new Float64Array(4), AP = [0, 1, 2, 3].map(() => new L.Delay(0.004)), PREV = new Float64Array(4);
    const OUT = [new L.SVF(), new L.SVF()], OUT2 = [new L.SVF(), new L.SVF()], DC = new Float64Array(2), G = [0, 1].map(() => ({ h: 0, s: 0, c: 0, acc: 0, n: 0, blk: 0, last: 0 }));
    let P = sr / 110, tick = 0, lm = 0, ld = 0, lp = 0, tm = 0, td = 0, tp = 0, lt = 0, fz = 0, env = 0, pk = 0;
    OUT[0].set(6500, 0.54); OUT[1].set(6500, 0.54); OUT2[0].set(6500, 1.3); OUT2[1].set(6500, 1.3); // a four-pole roll-off
    // the roughening, one channel state each. Its small-signal gain is 1, so inside the loop it cannot run away
    const grit = (x, g, a) => {
      if (a < 0.001) return x;
      switch (S.grit) {
        case 1: { const k = 1 + a * 4; return Math.sin(x * k) / k; }
        case 2: { g.n += 1; const hold = 1 + Math.floor(a * a * 9); if (g.n >= hold) { g.n = 0; const q = Math.pow(2, 12 - a * 6); g.h = Math.round(x * q) / q; } g.s += (g.h - g.s) * 0.3; return g.s; } // smoothed, so the steps don't fizz
        case 3: { const B = 8 + Math.floor(a * 56); g.acc += x; if (++g.blk >= B) { g.last = g.c; g.c = g.acc / B; g.acc = 0; g.blk = 0; } const f = g.blk / B; const s = g.last + (g.c - g.last) * f; return x + (s - x) * Math.min(1, a * 1.4); }
        default: { const k = 1 + a * 5; return L.tanh(x * k) / k; }
      }
    };
    // one comb slot on one line: returns the ringing output and writes the line
    const comb = (type, k, x, per, fb, df, gi, g, ga) => {
      const d = LINES[k]; let y;
      switch (type) {
        case 1: { const r = d.get(per - 1), a = (r + PREV[k]) * 0.5; PREV[k] = r; LP[k] += (a - LP[k]) * df; y = LP[k]; d.put(gi ? grit(x + y * Math.min(0.995, fb + 0.04), g, ga) : x + y * Math.min(0.995, fb + 0.04)); return y; }
        case 2: { const r = d.get(per * 0.5 - 1); LP[k] += (r - LP[k]) * df; y = LP[k]; d.put(gi ? grit(x - y * fb, g, ga) : x - y * fb); return y; }
        case 3: { const r = (d.get(per - 1) + d.get(per / 1.5 - 1) * 0.8 + d.get(per * 0.5 - 1) * 0.6) / 2.4; LP[k] += (r - LP[k]) * df; y = LP[k]; d.put(gi ? grit(x + y * fb, g, ga) : x + y * fb); return y; }
        case 4: { const r = d.get(per - 28); LP[k] += (r - LP[k]) * df; const ad = AP[k], z = ad.get(26), w = LP[k] + z * 0.45; ad.put(w); y = z - w * 0.45; d.put(gi ? grit(x + y * fb, g, ga) : x + y * fb); return y; }
        default: { const r = d.get(per - 1); LP[k] += (r - LP[k]) * df; y = LP[k]; d.put(gi ? grit(x + y * fb, g, ga) : x + y * fb); return y; }
      }
    };
    return {
      set(o) { Object.assign(S, o); },
      idle: () => false,
      msg: () => { const o = { e: Math.min(1, pk * 2), m: L.clamp(S.morph + lm), d: L.clamp(S.damp + ld), f: fz > 0.5 ? 1 : 0, c: lp }; pk *= 0.6; return o; },
      on(e) { if (e.note != null) S.note = e.note; if (e.frz != null) S.frz = e.frz; },
      render(oL, oR, a, b, iL, iR) {
        const base = S.note >= 0 ? S.note : 24 + 12 * S.oct + S.root;
        for (let i = a; i < b; i++) {
          if ((tick = (tick + 1) & 31) === 0) {
            // Leech: left of centre a slow random walk, right of centre a jolt now and then
            const lv = S.leech;
            if (lv < -0.02) { const amt = -lv; tm += (L.rnd() - 0.5) * 0.02 * amt; td += (L.rnd() - 0.5) * 0.02 * amt; tp += (L.rnd() - 0.5) * 0.04 * amt; tm *= 0.999; td *= 0.999; tp *= 0.999; tm = L.clamp(tm, -0.45 * amt, 0.45 * amt); td = L.clamp(td, -0.3 * amt, 0.3 * amt); tp = L.clamp(tp, -0.12 * amt, 0.12 * amt); }
            else if (lv > 0.02) { lt -= 32; if (lt <= 0) { lt = sr * (2.2 - lv * 1.6) * (0.5 + L.rnd()); tm = (L.rnd() - 0.5) * lv; td = (L.rnd() - 0.5) * 0.5 * lv; tp = 0; } }
            else { tm *= 0.99; td *= 0.99; tp *= 0.99; }
            lm += (tm - lm) * (lv > 0.02 ? 0.05 : 0.2); ld += (td - ld) * (lv > 0.02 ? 0.05 : 0.2); lp += (tp - lp) * 0.2;
            const want = sr / L.mtof(base + lp); P += (want - P) * 0.08; fz += ((S.frz ? 1 : 0) - fz) * 0.05;
          }
          const x = iL[i], y = iR[i], mo = L.clamp(S.morph + lm), dm = L.clamp(S.damp + ld), ga = S.gamt;
          const df = L.lp1(300 + (1 - dm) * (1 - dm) * 5700), inG = 1 - fz, fb = fz > 0.5 ? 0.998 : Math.min(0.97, S.fb);
          const pl = S.place, gl = G[0], gr = G[1];
          const mk0 = 1 + ga * 0.8, pre0 = pl === 0 ? grit(x, gl, ga) * mk0 : x, pre1 = pl === 0 ? grit(y, gr, ga) * mk0 : y;
          const gi = pl === 1 && fz < 0.5, gin = ga * 0.7;
          const pL = Math.min(LINES[0].n - 8, Math.max(8, P)), pR = Math.min(LINES[0].n - 8, Math.max(8, P * (1 + S.spread * 0.012)));
          let wl = 0, wr = 0;
          if (mo < 0.98) { wl += comb(S.ca, 0, pre0 * inG * 0.5, pL, fb, df, gi, gl, gin) * (1 - mo); wr += comb(S.ca, 1, pre1 * inG * 0.5, pR, fb, df, gi, gr, gin) * (1 - mo); }
          if (mo > 0.02) { wl += comb(S.cb, 2, pre0 * inG * 0.5, pL, fb, df, gi, gl, gin) * mo; wr += comb(S.cb, 3, pre1 * inG * 0.5, pR, fb, df, gi, gr, gin) * mo; }
          if (pl === 2) { const mk = 1 + ga * 0.8; wl = grit(wl, gl, ga) * mk; wr = grit(wr, gr, ga) * mk; }
          DC[0] += (wl - DC[0]) * 0.002; DC[1] += (wr - DC[1]) * 0.002; wl = OUT2[0].run(OUT[0].run(wl - DC[0])); wr = OUT2[1].run(OUT[1].run(wr - DC[1]));
          const av = Math.abs(wl) + Math.abs(wr); env += (av - env) * 0.001; if (env > pk) pk = env;
          oL[i] = L.tanh((x * (1 - S.mix) + wl * S.mix * 1.6) * S.level);
          oR[i] = L.tanh((y * (1 - S.mix) + wr * S.mix * 1.6) * S.level);
        }
      }
    };
  }

  function WhetstoneMod(id) {
    const m = new M(id, { name: 'Whetstone', sub: 'tuned combs with grit', width: 500, stripe: '#8fa0a8', family: 'fx' });
    const h = HW.host(m, 'whetstone', core, { input: true }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    k('ca', 'Comb A', { steps: COMBS, def: 0 }); k('cb', 'Comb B', { steps: COMBS, def: 1 / 4 });
    k('morph', 'Morph', { def: 0, fmt: v => v < 0.03 ? 'A' : v > 0.97 ? 'B' : Math.round((1 - v) * 100) + ':' + Math.round(v * 100) });
    k('root', 'Root', { steps: DSP.NOTE_NAMES, def: 0 }); k('oct', 'Octave', { steps: ['1', '2', '3', '4', '5'], def: 2 / 4 });
    k('fb', 'Ring', { def: 0.7, fmt: F.pct }); k('damp', 'Damp', { def: 0.5, fmt: v => Math.round(300 + (1 - v) * (1 - v) * 5700) + 'Hz' });
    k('grit', 'Grit', { steps: GRITS, def: 0 }); k('gamt', 'Grit Amount', { def: 0.2, fmt: F.pct }); k('place', 'Place', { steps: PLACES, def: 1 / 2 });
    k('leech', 'Leech', { min: -1, max: 1, def: 0.35, fmt: v => Math.abs(v) < 0.03 ? 'still' : v < 0 ? 'drift ' + Math.round(-v * 100) + '%' : 'jolt ' + Math.round(v * 100) + '%' });
    k('mix', 'Mix', { def: 0.5, fmt: F.pct });
    k('spread', 'Spread', { def: 0.2, fmt: F.pct, small: true });
    m.p('frz', { label: 'Freeze', steps: ['OFF', 'ON'], def: 0, small: true, apply: v => h.ev({ t: HW.now(), frz: v ? 1 : 0 }) });
    k('level', 'Level', { def: 0.85, fmt: F.pct, small: true });
    // the small feature: Follow BREAKS freezes the ringing through the song's breaks and bridges, and lets go after
    m.p('follow', { label: 'Follow', steps: ['OFF', 'BREAKS'], def: 0, small: true });
    const hostTick = m.tick;
    m.tick = function (t0, hz) {
      hostTick.call(this, t0, hz);
      if (this.params.follow.choice !== 'BREAKS' || typeof Song === 'undefined' || !Song.on) return;
      const sec = Song.sections?.[Song.cur], want = sec && ['break', 'bridge'].includes(sec.role) ? 'ON' : 'OFF';
      if (this.params.frz.choice !== want) this.params.frz.setNorm(want === 'ON' ? 1 : 0);
    };
    m.inEvent('FREEZE', function () { this.params.frz.setNorm(this.params.frz.choice === 'ON' ? 0 : 1); }, 'trigger: freeze what is ringing, or let it listen again');
    m.inEvent('NOTE', function (e) { if (e.kind === 'note' || e.midi != null) h.ev({ t: e.time ?? HW.now(), note: e.midi }); }, 'notes retune the combs, so the resonance follows a melody');
    m.outAudio('OUT', h.out, 'the ringing sound (stereo: Spread detunes the right side)');
    m.layout = [{ custom: 'whetstone' }];
    return m;
  }
  Mods.TYPES.Whetstone = { fx: true, label: 'Whetstone tuned combs with grit', desc: 'a tuned comb resonator: Comb A and Comb B (PLAIN, STRING, TUBE, CHORD, GLASS) with Morph between them, tuned by Root and Octave or by notes on NOTE; Ring (feedback), Damp (in the loop, at most 6 kHz), Spread; Grit WARM FOLD CRUSH BLOCKS with its Amount, placed BEFORE, INSIDE or AFTER the loop; Leech drifts (left) or jolts (right) Morph, Damp and pitch by itself; FREEZE (switch or trigger) lets what is ringing sustain, and Follow BREAKS freezes it through the song\'s breaks and bridges', prefix: 'whet', make: id => WhetstoneMod(id) };

  // panel: a whetstone bar with the morph position, the ringing level, and freeze
  UI.customs.whetstone = (m, box) => {
    const el = HW.side(m, box, ['ca', 'cb', 'morph', 'root', 'oct', 'fb', 'damp', 'grit', 'gamt', 'place', 'leech', 'mix', 'spread', 'frz', 'follow', 'level'], 5, 280);
    HW.screen(m, el, 120, (g, w, H) => {
      const s = m.seen || {}, mo = s.m ?? m.v('morph'), e = s.e || 0;
      g.fillStyle = '#0d1012'; g.fillRect(0, 0, w, H);
      // the stone: a long bar, grain lines getting finer towards B
      const x0 = 18, x1 = w - 18, y0 = 30, y1 = H - 40;
      g.fillStyle = '#3a454b'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
      for (let i = 0; i < 40; i++) { const t = i / 39, x = x0 + t * (x1 - x0); g.strokeStyle = `rgba(200,215,220,${0.08 + 0.1 * (1 - t)})`; g.lineWidth = 2 - t * 1.4; g.beginPath(); g.moveTo(x, y0 + 2); g.lineTo(x + 6, y1 - 2); g.stroke(); }
      // the ringing, as a glow at the morph point
      const mx = x0 + mo * (x1 - x0); g.fillStyle = `rgba(232,240,244,${0.25 + e * 0.75})`; g.fillRect(mx - 3, y0 - 6, 6, y1 - y0 + 12);
      g.fillStyle = '#dfe8ec'; g.font = `10px ${HW.FONT}`; g.fillText(m.params.ca.choice, x0, y0 - 10); g.textAlign = 'right'; g.fillText(m.params.cb.choice, x1, y0 - 10); g.textAlign = 'center';
      g.fillText(`${m.params.root.choice}${m.params.oct.choice} · ${m.params.grit.choice.toLowerCase()} ${m.params.place.choice.toLowerCase()}${s.f ? ' · FROZEN' : ''}`, w / 2, H - 22);
      g.fillText(m.params.leech.display ? m.params.leech.display() : '', w / 2, H - 8); g.textAlign = 'left';
    });
  };
  return { WhetstoneMod, COMBS, GRITS, PLACES };
})();
