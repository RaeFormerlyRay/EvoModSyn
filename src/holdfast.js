// holdfast.js — daily-run module (2026-12-29, Tuesday): Holdfast, a two-tap echo whose memory you can hold and play.
// Inspired by Pulsar Modular's R93 Big Time (Nov/Dec 2026, after the 1978 Lexicon Prime Time 93): two delay taps with
// their own time, feedback and tone, cross-feeding algorithms that make each repeat darker and rougher, a "Repeat
// Hold" that freezes the delay memory into a loop, and that loop played back as pitched one-shots from notes.
// Holdfast is an original design on that idea:
//   - Taps A (left) and B (right), each with a time on the clock grid and its own feedback. Route: PARALLEL, SERIES
//     (B echoes A's repeats), CROSS (the repeats bounce from one tap to the other) or TANGLE (both feed both a little).
//   - Every repeat goes through Rolloff (a low-pass capped at 7 kHz) and Low Cut. HARDWARE adds a soft clip and a
//     slightly darker tone per pass; MODERN stays clean. Wow wobbles both times a little, like tape.
//   - HOLD (switch or gate) freezes the last Loop (a beat to two bars) of what the echo heard and loops it. While held,
//     Pitch and Reverse change the loop, and NOTE plays it as a one-shot at that note (up to four at once), so a
//     phrase the band just played becomes an instrument.
// Runs in one small audio worklet (hwcore), with a 9-second memory.
'use strict';
const Holdfast = (() => {
  const E = Engine, { F } = HW, M = E.Module;
  const TIMES = ['1/16', '1/8', '3/16', '1/4', '3/8', '1/2', '3/4', '1 BAR'], T16 = [1, 2, 3, 4, 6, 8, 12, 16];
  const ROUTES = ['PARALLEL', 'SERIES', 'CROSS', 'TANGLE'], LOOPS = ['1 BEAT', '2 BEATS', '1 BAR', '2 BARS'];

  function core(sr, L) {
    const S = { ta: 3, tb: 5, fa: 0.35, fb: 0.3, roll: 0.55, cut: 0.2, route: 0, mode: 0, wow: 0.2, mix: 0.35, level: 1, pitch: 0, rev: 0, loop: 2, bpm: 120, root: 0, pads: 0.8 };
    const T = [1, 2, 3, 4, 6, 8, 12, 16], LB = [1, 2, 4, 8];
    const dA = new L.Delay(4.2), dB = new L.Delay(4.2), fA = new L.SVF(), fB = new L.SVF();
    const N = 1 << Math.ceil(Math.log2(sr * 9)), MK = N - 1, ring = [new Float32Array(N), new Float32Array(N)];
    let w = 0, ha = 0, hb = 0, pa = 0, pb = 0, ca = 0, cb = 0, tA = 0.3 * sr, tB = 0.5 * sr, ph = 0, tick = 0;
    let held = 0, hg = 0, lp = [null, null], ln = 0, pos = 0; const V = Array.from({ length: 4 }, () => ({ on: 0, p: 0, r: 1, g: 0, age: 0 }));
    const grab = () => { const n = Math.min(N - 1, Math.round(60 / S.bpm * LB[S.loop] * sr)); for (let c = 0; c < 2; c++) { if (!lp[c] || lp[c].length < n) lp[c] = new Float32Array(Math.round(sr * 9)); for (let i = 0; i < n; i++) { const f = Math.min(1, i / 200, (n - i) / 200); lp[c][i] = ring[c][(w - n + i) & MK] * f; } } ln = n; pos = 0; };
    const read = (b, p) => { const j = Math.floor(p), f = p - j, k = j + 1 < ln ? j + 1 : 0; return b[j] + (b[k] - b[j]) * f; };
    return {
      set(o) { Object.assign(S, o); },
      idle: () => false,
      msg: () => { const o = { h: held, p: ln ? pos / ln : 0, a: Math.min(1, pa * 3), b: Math.min(1, pb * 3), v: V.reduce((s, v) => s + (v.on ? 1 : 0), 0) }; pa *= 0.5; pb *= 0.5; return o; },
      on(e) {
        if (e.hold != null) { if (e.hold && !held) { grab(); held = 1; } else if (!e.hold) held = 0; }
        if (e.note != null && ln && held) { let v = V[0]; for (const x of V) { if (!x.on) { v = x; break; } if (x.age > v.age) v = x; } v.on = 1; v.age = 0; v.g = e.vel ?? 0.8; v.r = Math.pow(2, (e.note - 60 - S.root) / 12) * (S.rev ? -1 : 1); v.p = S.rev ? ln - 1 : 0; for (const x of V) x.age++; }
      },
      render(oL, oR, a, b, iL, iR) {
        const six = 60 / S.bpm / 4 * sr, hw = S.mode === 0, fc = 700 + S.roll * S.roll * 6300 * (hw ? 0.8 : 1), lc = L.lp1(20 + S.cut * S.cut * 600), fa = Math.min(0.95, S.fa), fb = Math.min(0.95, S.fb);
        const rate = Math.pow(2, S.pitch / 12) * (S.rev ? -1 : 1);
        for (let i = a; i < b; i++) {
          if ((tick = (tick + 1) & 63) === 0) { fA.set(fc, 0.6); fB.set(fc, 0.6); }
          const x = iL[i], y = iR[i], m = (x + y) * 0.5;
          ph += (0.35 + S.wow * 0.6) / sr; if (ph >= 1) ph -= 1;
          const wob = 1 + S.wow * 0.004 * L.sin(ph) + S.wow * 0.0012 * L.sin(ph * 5.3);
          tA += (T[S.ta] * six - tA) * 0.00005; tB += (T[S.tb] * six - tB) * 0.00005;
          const ra = dA.get(Math.min(dA.n - 4, tA * wob)), rb = dB.get(Math.min(dB.n - 4, tB * wob));
          // the repeat path: low cut, rolloff, and in HARDWARE a soft clip
          ca += (ra - ca) * lc; cb += (rb - cb) * lc; let a1 = fA.run(ra - ca), b1 = fB.run(rb - cb);
          if (hw) { a1 = L.tanh(a1 * 1.3) * 0.77; b1 = L.tanh(b1 * 1.3) * 0.77; }
          ha = a1; hb = b1; if (a1 > pa) pa = a1; else if (-a1 > pa) pa = -a1; if (b1 > pb) pb = b1; else if (-b1 > pb) pb = -b1;
          hg += ((held ? 1 : 0) - hg) * 0.002; const inG = 1 - hg;
          let inA, inB;
          switch (S.route) {
            case 1: inA = m * inG + a1 * fa; inB = a1 * 0.8 + b1 * fb; break;
            case 2: inA = m * inG + b1 * fb; inB = a1 * fa; break;
            case 3: inA = m * inG + a1 * fa + b1 * fb * 0.4; inB = m * inG * 0.5 + b1 * fb + a1 * fa * 0.4; break;
            default: inA = m * inG + a1 * fa; inB = m * inG + b1 * fb;
          }
          dA.put(inA); dB.put(inB);
          const wl = ra * (1 - hg), wr = rb * (1 - hg);
          // the memory: what the echo hears and says, for HOLD to grab
          ring[0][w & MK] = x * 0.6 + wl; ring[1][w & MK] = y * 0.6 + wr; w++;
          let ll = 0, lr = 0;
          if (ln && hg > 0.001) { pos += rate; if (pos >= ln) pos -= ln; else if (pos < 0) pos += ln; ll = read(lp[0], pos) * hg; lr = read(lp[1], pos) * hg; }
          for (const v of V) { if (!v.on) continue; v.p += v.r; if (v.p >= ln - 1 || v.p < 0) { v.on = 0; continue; } const e = Math.min(1, v.r > 0 ? (ln - v.p) / 400 : v.p / 400); ll += read(lp[0], v.p) * v.g * e * S.pads; lr += read(lp[1], v.p) * v.g * e * S.pads; }
          oL[i] = L.tanh((x * (1 - S.mix) + (wl + ll) * S.mix * 1.4) * S.level);
          oR[i] = L.tanh((y * (1 - S.mix) + (wr + lr) * S.mix * 1.4) * S.level);
        }
      }
    };
  }

  function HoldfastMod(id) {
    const m = new M(id, { name: 'Holdfast', sub: 'two-tap echo that holds and plays', width: 520, stripe: '#d8a45a', family: 'fx' });
    const h = HW.host(m, 'holdfast', core, { input: true }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    k('ta', 'Time A', { steps: TIMES, def: 3 / 7 }); k('tb', 'Time B', { steps: TIMES, def: 5 / 7 });
    k('fa', 'Repeats A', { def: 0.35, fmt: F.pct }); k('fb', 'Repeats B', { def: 0.3, fmt: F.pct });
    k('route', 'Route', { steps: ROUTES, def: 0 }); k('mode', 'Voice', { steps: ['HARDWARE', 'MODERN'], def: 0 });
    k('roll', 'Rolloff', { def: 0.55, fmt: v => Math.round(700 + v * v * 6300) + 'Hz' }); k('cut', 'Low Cut', { def: 0.2, fmt: v => Math.round(20 + v * v * 600) + 'Hz' });
    k('wow', 'Wow', { def: 0.2, fmt: F.pct }); k('mix', 'Mix', { def: 0.35, fmt: F.pct });
    m.p('hold', { label: 'Hold', steps: ['OFF', 'ON'], def: 0, small: true, apply: v => { h.ev({ t: HW.now(), hold: v ? 1 : 0 }); m.ui?.held?.(); } });
    k('loop', 'Loop', { steps: LOOPS, def: 2 / 3, small: true }); k('pitch', 'Pitch', { min: -12, max: 12, def: 0.5, fmt: v => (v > 0 ? '+' : '') + Math.round(v) + 'st', small: true, step: 1 });
    k('rev', 'Reverse', { steps: ['OFF', 'ON'], def: 0, small: true }); k('pads', 'Notes', { def: 0.8, fmt: F.pct, small: true });
    k('root', 'Root', { steps: DSP.NOTE_NAMES, def: 0, small: true }); k('level', 'Level', { def: 0.85, fmt: F.pct, small: true });
    m.inEvent('HOLD', function (e) { this.params.hold.setNorm(this.params.hold.choice === 'ON' ? 0 : 1); }, 'trigger: hold the echo\'s memory, or let it go');
    m.inEvent('NOTE', function (e) { if (e.kind === 'note' || e.midi != null) h.ev({ t: e.time ?? HW.now(), note: e.midi, vel: e.vel ?? 0.8 }); }, 'notes play the held loop as a one-shot at that pitch (Root = no change)');
    m.outAudio('OUT', h.out, 'the echo, and the held loop (stereo: tap A left, tap B right)');
    m.layout = [{ custom: 'holdfast' }];
    return m;
  }
  Mods.TYPES.Holdfast = { fx: true, label: 'Holdfast hold-and-play echo', desc: 'a two-tap echo: Time A and Time B on the clock grid (1/16 to 1 BAR), Repeats A and B, Route PARALLEL SERIES CROSS TANGLE, Rolloff (to 7 kHz) and Low Cut on every repeat, Voice HARDWARE (soft clip, darker) or MODERN, Wow, Mix. HOLD (switch or trigger) freezes the last Loop (1 beat to 2 bars) of what it heard and loops it; Pitch (±12) and Reverse change the loop, and while held, NOTE plays it as a one-shot at that note (Root = original pitch)', prefix: 'hfast', make: id => HoldfastMod(id) };

  // panel: two tap meters and, while held, the loop as a ring with its playhead
  UI.customs.holdfast = (m, box) => {
    const el = HW.side(m, box, ['ta', 'tb', 'fa', 'fb', 'route', 'mode', 'roll', 'cut', 'wow', 'mix', 'hold', 'loop', 'pitch', 'rev', 'pads', 'root', 'level'], 5, 300);
    let flash = 0; m.ui = Object.assign(m.ui || {}, { held: () => { flash = 1; } });
    HW.screen(m, el, 140, (g, w, H) => {
      const s = m.seen || {}, held = s.h, cx = w / 2, cy = H / 2 - 4, R = Math.min(w, H) * 0.33;
      g.fillStyle = '#0c0a07'; g.fillRect(0, 0, w, H);
      [['A', s.a || 0, 10], ['B', s.b || 0, w - 22]].forEach(([n, v, x]) => { g.fillStyle = '#d8a45a22'; g.fillRect(x, 14, 12, H - 40); g.fillStyle = '#e8b96a'; const hh = (H - 40) * v; g.fillRect(x, 14 + (H - 40) - hh, 12, hh); g.fillStyle = '#f3e3c4'; g.font = `9px ${HW.FONT}`; g.fillText(n, x + 2, H - 14); });
      g.strokeStyle = held ? '#e8b96a' : '#d8a45a44'; g.lineWidth = held ? 3 : 1.5; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      if (held) { const a = (s.p || 0) * Math.PI * 2 - Math.PI / 2; g.fillStyle = '#fff1d0'; g.beginPath(); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, 4, 0, 7); g.fill(); }
      if (flash > 0.03) { g.strokeStyle = `rgba(255,230,180,${flash})`; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R + 6, 0, 7); g.stroke(); flash *= 0.9; }
      g.fillStyle = '#f3e3c4'; g.font = `10px ${HW.FONT}`; g.textAlign = 'center';
      g.fillText(held ? `HELD · ${m.params.loop.choice.toLowerCase()} · ${(m.v('pitch') > 0 ? '+' : '') + Math.round(m.v('pitch'))}st${m.params.rev.choice === 'ON' ? ' · rev' : ''}` : `${m.params.ta.choice} / ${m.params.tb.choice} · ${m.params.route.choice.toLowerCase()}`, cx, cy + 4);
      g.fillText(s.v ? `notes playing: ${s.v}` : (held ? 'send notes to play the loop' : m.params.mode.choice.toLowerCase()), cx, H - 6); g.textAlign = 'left';
    });
  };
  return { HoldfastMod, TIMES, ROUTES };
})();
