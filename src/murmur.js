// murmur.js — Murmur, an organismic drone synth inspired by the SOMA Lyra-8 (2016). Eight voices sit in four pairs, each
// with its own tuning, a slow or fast envelope, and a hold for each half. Pairs bend each other's pitch (FM), or take
// the hyper LFO (two square LFOs joined by AND or OR), or the instrument's own output (total feedback). A pair of
// modulated delays that can feed themselves and a distortion follow. Hold a pad to sound a voice; in SONG mode the
// voices are tuned to the chord and touched for you. The FM is kept to a warm growl: it never gets to where it clangs.
'use strict';
const Murmur = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F;
  function core(sr, L) {
    const S = { h1: 0.4, h2: 0.2, sh1: 0.1, sh2: 0.1, sh3: 0.1, sh4: 0.1, m1: 0.1, m2: 0.1, m3: 0.1, m4: 0.1, s1: 0, s2: 0, s3: 0, s4: 0, e1: 1, e2: 1, e3: 1, e4: 1, fa: 0.3, fb: 0.5, andor: 1, link: 0, vib: 0, tfb: 0, ring: 0, dt1: 0.35, dt2: 0.5, dfb: 0.4, dm1: 0.1, dm2: 0.1, dsrc: 0, dmix: 0.35, drive: 0.2, dist: 0.3, tone: 3000, rev: 0.25, level: 0.6 };
    const p = new Float64Array(8), f = new Float64Array(8).fill(110 / sr), tf = new Float64Array(8).fill(110 / sr), g = new Uint8Array(8), v = new Float64Array(8), y = new Float64Array(8), pr = new Float64Array(4), hp = new Float64Array(4), d1 = new L.Delay(2.1), d2 = new L.Delay(2.1), sp = new L.Space(), hold = new Float64Array(8); let pa = 0, pb = 0, vp = 0, last = 0, s1 = 0, s2 = 0, lpL = 0, lpR = 0, dc = 0, lfo = 0, ls = 0, t1 = 0.35 * sr, t2 = 0.5 * sr, n = 0;
    sp.set({ size: 0.75, damp: 0.5 });
    return {
      set(o) { for (const k in o) { if (k === 'f') o.f.forEach((x, i) => { tf[i] = x / sr; }); else S[k] = o[k]; } }, idle: () => false,
      msg: () => ({ v: Array.from(v), lfo }),
      on(e) { if (e.off) g[e.i] = 0; else { g[e.i] = 1; if (e.dur) hold[e.i] = e.dur * sr; } },
      render(oL, oR, a, b) {
        const sg = [S.sh1, S.sh2, S.sh3, S.sh4].map(h => (1 - h * 0.35) / Math.tanh(1 + h * h * 14)), src4 = [S.s1, S.s2, S.s3, S.s4], md4 = [S.m1, S.m2, S.m3, S.m4], sh4 = [S.sh1, S.sh2, S.sh3, S.sh4], en4 = [S.e1, S.e2, S.e3, S.e4], lv = S.level * S.level * 1.6, lt = L.lp1(S.tone), dr = 1 + S.drive * S.drive * 14;
        for (let i = a; i < b; i++) {
          const link = S.link ? 1 + pb * 2 : 1; pa += S.fa * (S.link && pb < 0.5 ? 2 : 1) / sr; if (pa >= 1) pa -= 1; pb += S.fb / sr; if (pb >= 1) pb -= 1; const A = pa < 0.5 ? 1 : 0, B = pb < 0.5 ? 1 : 0; lfo = S.andor ? (A + B) - 1 : (A & B) * 2 - 1; ls += (lfo - ls) * 0.002; vp += 5.2 / sr; if (vp >= 1) vp -= 1; const vib = S.vib ? L.sin(vp) * 0.004 : 0;
          let x = 0; for (let k = 0; k < 8; k++) {
            const q = k >> 1, src = src4[q], from = src === 0 ? pr[(q + 2) & 3] : src === 1 ? ls : src === 2 ? last * S.tfb * 1.5 : 0, md = md4[q]; if (hold[k] > 0 && --hold[k] <= 0) g[k] = 0; f[k] += (tf[k] - f[k]) * 0.0004;
            const fast = !en4[q], base = k < 4 ? S.h1 : S.h2, T = Math.max(g[k], base); v[k] += (T - v[k]) * (T > v[k] ? (fast ? 0.002 : 0.00005) : (fast ? 0.0004 : 0.000012)); if (v[k] < 0.0005) { y[k] = 0; continue; }
            const df = f[k] * (1 + vib); p[k] += df; if (p[k] >= 1) p[k] -= 1; const ph = p[k] + from * md * md * (src === 0 ? 0.55 : src === 1 ? 0.12 : 0.4); let w = L.sin(ph); const pf = ph - Math.floor(ph), sh = sh4[q]; w = L.tri(pf) * -0.4 + w * 0.6; if (sh > 0.01) { const s = 1 + sh * sh * 14; w = L.tanh(w * s) * sg[q]; } y[k] = w * v[k]; x += y[k] * (k < 4 ? 1 : 0.8);
          }
          for (let q = 0; q < 4; q++) { const s = (y[q * 2] + y[q * 2 + 1]) * 0.5; hp[q] += (s - hp[q]) * 0.0008; pr[q] = s - hp[q]; }
          x *= 0.28; const md = S.dsrc ? (L.tri(pa) * 0.5) : last; t1 += (S.dt1 * sr * (1 + S.dm1 * S.dm1 * (S.dsrc ? ls : s1) * 0.12) - t1) * 0.0008; t2 += (S.dt2 * sr * (1 + S.dm2 * S.dm2 * (S.dsrc ? -ls : s2) * 0.12) - t2) * 0.0008;
          s1 = d1.get(Math.max(8, t1)); s2 = d2.get(Math.max(8, t2)); lpL += (s1 - lpL) * 0.35; lpR += (s2 - lpR) * 0.35; d1.put(L.tanh(x + lpR * S.dfb)); d2.put(L.tanh(x * 0.8 + lpL * S.dfb)); let l = x + lpL * S.dmix * 1.1, r = x + lpR * S.dmix * 1.1;
          l = l * (1 - S.dist) + L.tanh(l * dr * 2) * 0.5 * S.dist; r = r * (1 - S.dist) + L.tanh(r * dr * 2) * 0.5 * S.dist; this.a = (this.a || 0) + (l - (this.a || 0)) * lt; this.b = (this.b || 0) + (r - (this.b || 0)) * lt; dc += ((this.a + this.b) / 2 - dc) * 0.0005; last = L.tanh((this.a + this.b) * 0.7 - dc); sp.run(0, 0, (this.a + this.b) * 0.5 * S.rev * 0.8); oL[i] = L.tanh((this.a - dc) * 1.5 + sp.L) * lv; oR[i] = L.tanh((this.b - dc) * 1.5 + sp.R) * lv;
        }
      }
    };
  }
  const SPREAD = [0, 4, 7, 9, 11, 14, 16, 18]; // root, fifth, octave, tenth, twelfth, two octaves, then a tenth and a twelfth above, as scale degrees
  function MurmurMod(id) {
    const m = new M(id, { name: 'Murmur', sub: 'eight-voice drone organism', width: 880, stripe: '#8fae8b', family: 'voice' }), h = HW.host(m, 'murmur', core), k = (a, b, o) => HW.knob(m, h, a, b, o); m.held = Array(8).fill(false); m.fine = Array(8).fill(0); m.polyNotes = true;
    for (let q = 1; q <= 4; q++) { const n = `${q * 2 - 1}+${q * 2}`; k('sh' + q, 'Sharp ' + n, { def: 0.12, fmt: F.pct, small: true }); k('m' + q, 'Mod ' + n, { def: 0.2, fmt: F.pct, small: true }); k('s' + q, 'From', { steps: ['PAIR', 'LFO', 'TOTAL', 'OFF'], def: 0, small: true }); k('e' + q, 'Env', { steps: ['FAST', 'SLOW'], def: 1, small: true }); }
    k('h1', 'Hold 1-4', { def: 0.45, fmt: F.pct }); k('h2', 'Hold 5-8', { def: 0.2, fmt: F.pct }); m.p('o1', { label: 'Pitch 1-4', steps: [-3, -2, -1, 0, 1], def: 0.5 }); m.p('o2', { label: 'Pitch 5-8', steps: [-3, -2, -1, 0, 1], def: 0.5 });
    k('fa', 'LFO A', { min: 0.03, max: 20, curve: 'exp', def: 0.35, fmt: F.hz, small: true }); k('fb', 'LFO B', { min: 0.03, max: 20, curve: 'exp', def: 0.42, fmt: F.hz, small: true }); k('andor', 'Join', { steps: ['AND', 'OR'], def: 1, small: true }); k('link', 'Link', { steps: ['OFF', 'ON'], small: true }); k('vib', 'Vibrato', { steps: ['OFF', 'ON'], small: true }); k('tfb', 'Total fb', { max: 0.9, def: 0.3, fmt: F.pct, small: true });
    k('dt1', 'Time 1', { min: 0.02, max: 1.9, curve: 'exp', def: 0.62, fmt: F.secs }); k('dt2', 'Time 2', { min: 0.02, max: 1.9, curve: 'exp', def: 0.7, fmt: F.secs }); k('dm1', 'Mod 1', { def: 0.2, fmt: F.pct, small: true }); k('dm2', 'Mod 2', { def: 0.25, fmt: F.pct, small: true }); k('dsrc', 'Delay mod', { steps: ['SELF', 'LFO'], small: true }); k('dfb', 'Feedback', { max: 0.92, def: 0.45, fmt: F.pct }); k('dmix', 'Delay', { def: 0.35, fmt: F.pct });
    k('drive', 'Drive', { def: 0.25, fmt: F.pct }); k('dist', 'Distort', { def: 0.25, fmt: F.pct }); k('tone', 'Tone', { min: 200, max: 7000, curve: 'exp', def: 0.65, fmt: F.hz }); k('rev', 'Space', { def: 0.3, fmt: F.pct }); m.p('play', { label: 'Play', steps: ['HANDS', 'SONG'], def: 1 }); HW.keyKnobs(m); k('level', 'Level', { def: 0.6, fmt: F.pct });
    let sent = ''; m.tunes = () => SPREAD.map((d, i) => HW.pitchIn(m, d, m.params[i < 4 ? 'o1' : 'o2'].choice - (i < 4 ? 0 : 1), m.pos || 0) + m.fine[i]); const retune = () => { const t = m.tunes(), s = t.join(); if (s !== sent) { sent = s; m.midi = t; h.send({ f: t.map(DSP.mtof) }); } };
    m.tick = () => { h.tick(); retune(); }; m.getData = () => ({ fine: m.fine.slice() }); m.setData = d => { if (d?.fine) m.fine = d.fine.slice(0, 8).map(x => clamp(+x || 0, -12, 12)); };
    m.touch = (i, on) => { m.held[i] = on; h.ev({ t: HW.now(), i, off: !on }); };
    m.inEvent('CLK', function (e) { this.pos = e.step ?? 0; if (this.params.play.choice !== 'SONG') return; const n = e.step ?? 0, d = e.dur || E.sixteenth(); if (n % 16 === 0) { const b = Math.floor(n / 16); [b % 4, (b * 3 + 1) % 8].forEach((i, j) => h.ev({ t: e.time + j * d * 2, i, dur: d * 14 })); } }, 'clock in: in SONG mode it touches the voices for you, one or two a bar');
    m.inEvent('NOTE', function (e) { if (e.kind !== 'note') return; let b = 0; (this.midi || this.tunes()).forEach((x, i, t) => { const D = x => Math.min(Math.abs(e.midi - x) % 12, 12 - Math.abs(e.midi - x) % 12) * 10 + Math.abs(e.midi - x); if (D(x) < D(t[b])) b = i; }); h.ev({ t: e.time, i: b, dur: e.dur || 0.5 }); }, 'touches the voice nearest to the note');
    m.outAudio('OUT', h.out, 'all eight voices through the delays and the distortion'); m.layout = [{ custom: 'murmur' }]; return m;
  }
  UI.customs.murmur = (m, box) => {
    const el = HW.side(m, box, ['sh1', 'm1', 's1', 'e1', 'sh2', 'm2', 's2', 'e2', 'sh3', 'm3', 's3', 'e3', 'sh4', 'm4', 's4', 'e4', 'fa', 'fb', 'andor', 'link', 'vib', 'tfb', 'dsrc', 'dm1', 'h1', 'h2', 'o1', 'o2', 'dt1', 'dt2', 'dfb', 'dm2', 'dmix', 'drive', 'dist', 'tone', 'rev', 'play', 'root', 'scale', 'follow', 'level'], 12, 600), N = DSP.NOTE_NAMES;
    // pads along the bottom glow with their voice; the upper part shows the voices as threads that sway together
    const c = HW.screen(m, el, 262, (g, w, H, t) => {
      const v = m.seen.v || [], cw = w / 8; HW.plot; g.lineWidth = 1.3; const b = HW.wave(m, 500);
      for (let i = 0; i < 8; i++) { const a = v[i] || 0, x0 = (i + 0.5) * cw; g.strokeStyle = `rgba(${170 + 60 * a},${215 + 30 * a},${160 + 30 * a},${0.15 + 0.85 * a})`; g.beginPath(); for (let y = 0; y <= 150; y += 5) { const s = Math.sin(y * 0.03 * (1 + i * 0.12) + t * (0.7 + i * 0.13)) * 9 * a + (b[(y * 3 + i * 17) % 500] || 0) * 26 * a; y ? g.lineTo(x0 + s, y + 8) : g.moveTo(x0 + s, 8); } g.stroke();
        const on = m.held[i]; g.fillStyle = on ? '#e9f7df' : `rgba(150,190,140,${0.12 + 0.6 * a})`; g.beginPath(); g.arc(x0, 188, cw * 0.4, 0, 7); g.fill(); g.strokeStyle = '#c5dcbc88'; g.stroke(); g.fillStyle = on ? '#13200f' : '#e6f2df'; g.font = `9px ${HW.FONT}`; g.textAlign = 'center'; const n = m.midi?.[i]; if (n != null) g.fillText(N[((Math.round(n) % 12) + 12) % 12] + (Math.floor(Math.round(n) / 12) - 1), x0, 191); g.fillStyle = '#c5dcbc99'; g.fillText(m.fine[i] ? (m.fine[i] > 0 ? '+' : '') + m.fine[i].toFixed(1) : String(i + 1), x0, 226); }
      const l = m.seen.lfo || 0; g.fillStyle = l > 0 ? '#ffb36a' : l === 0 ? '#8a5a2a' : '#3a2a1a'; g.beginPath(); g.arc(w / 2, 246, 4, 0, 7); g.fill(); g.textAlign = 'left'; g.fillStyle = '#c5dcbc77'; g.fillText('HYPER LFO', w / 2 + 9, 249);
    }, 20);
    c.title = 'Hold a pad to sound that voice (several at once on a touch screen). Drag the number under it to tune it.';
    const down = new Map(), at = e => { const r = c.getBoundingClientRect(), z = r.width / c.clientWidth || 1; return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / z]; }; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => { const [x, y] = at(e), i = clamp(Math.floor(x * 8), 0, 7); c.setPointerCapture(e.pointerId); e.preventDefault(); if (y > 214) down.set(e.pointerId, { i, y, f: m.fine[i] }); else { down.set(e.pointerId, { i, pad: 1 }); m.touch(i, true); } });
    c.addEventListener('pointermove', e => { const d = down.get(e.pointerId); if (d && !d.pad) m.fine[d.i] = clamp(Math.round((d.f - (at(e)[1] - d.y) / 12) * 10) / 10, -12, 12); });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => { const d = down.get(e.pointerId); down.delete(e.pointerId); if (d?.pad) m.touch(d.i, false); });
  };
  Mods.TYPES.Murmur = { label: 'Murmur drone organism', desc: 'eight-voice drone synth (after the SOMA Lyra-8): four pairs with Sharp (soft to square), Mod and its source (PAIR FM, LFO, TOTAL feedback, OFF) and a FAST/SLOW envelope; Hold for each half, Pitch octaves, a hyper LFO (A, B, AND/OR, Link), two self-modulating delays, Drive/Distort, Tone, Space; Play SONG tunes and touches it with the chords, HANDS leaves it to you; CLK, NOTE, OUT', prefix: 'murmur', make: id => MurmurMod(id) };
  return { MurmurMod, core };
})();
