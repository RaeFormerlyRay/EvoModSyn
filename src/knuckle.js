// knuckle.js — Knuckle, a semi-modular analog percussion synth inspired by the Moog DFAM (2018). Two oscillators
// (triangle or square) with hard sync and FM from the first to the second, a decay envelope that bends their pitch, and
// noise, go through a ladder filter (low- or high-pass) with its own envelope and an amp with another. Eight steps each
// have a pitch and a velocity, and velocity reaches every envelope, as on the original. In key, the step pitches land on
// notes of the song's scale; out of key they are free.
'use strict';
const Knuckle = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F;
  function core(sr, L) {
    const S = { f1: 60, f2: 90, w1: 0, w2: 0, sync: 0, fm: 0, e1: 0.5, e2: 0.5, pdec: 0.1, m1: 0.8, m2: 0.4, noise: 0.1, cut: 800, res: 0.3, mode: 0, feg: 0.4, fdec: 0.2, nmod: 0, adec: 0.3, atk: 0, drive: 0.2, level: 0.6, rev: 0.1, del: 0, bpm: 120 };
    const lad = new L.Ladder(), sp = new L.Space(); let p1 = 0, p2 = 0, pe = 0, fe = 0, ae = 0, at = 1, vel = 0.8, m1 = 1, m2 = 1, k = 0, nz = 0, on = false, dc = 0, fc = 800;
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 45 / S.bpm, fb: 0.4, size: 0.45 }); }, idle: () => !on && sp.sleep, msg: () => ({ env: ae, pe }),
      on(e) { vel = e.vel; m1 = e.r1; m2 = e.r2; pe = fe = 0.35 + 0.65 * vel; at = S.atk ? 0 : 1; if (S.atk) ae *= 0.3; else ae = 0.2 + 0.8 * vel; on = true; },
      render(oL, oR, a, b) {
        const kp = Math.exp(-1 / (S.pdec * sr / 3)), kf = Math.exp(-1 / (S.fdec * sr / 3)), ka = Math.exp(-1 / (S.adec * (0.5 + vel * 0.6) * sr / 3)), lv = S.level * S.level * 2, dr = 1 + S.drive * 5;
        for (let i = a; i < b; i++) {
          let y = 0; if (on) {
            pe *= kp; fe *= kf; if (at < 1) { at += 1 / (0.012 * sr); ae += (0.2 + 0.8 * vel - ae) * 0.004; } else { ae *= ka; if (ae < 0.0002) on = false; }
            const d1 = Math.min(0.2, S.f1 * m1 * Math.pow(2, S.e1 * pe * 4) / sr); p1 += d1; let wrap = false; if (p1 >= 1) { p1 -= 1; wrap = true; } const o1 = S.w1 ? L.sqr(p1, d1) * 0.7 : L.tri((p1 + 0.25) % 1);
            const d2 = Math.min(0.2, Math.max(0, S.f2 * m2 * Math.pow(2, S.e2 * pe * 4) * (1 + o1 * S.fm * 3) / sr)); p2 += d2; if (p2 >= 1) p2 -= 1; if (S.sync && wrap) p2 = p1 / d1 * d2; const o2 = S.w2 ? L.sqr(p2, d2 || 1e-6) * 0.7 : L.tri((p2 + 0.25) % 1), n = L.noise(); nz += (n - nz) * 0.6;
            if ((k = (k + 1) & 7) === 0) { fc = S.cut * Math.pow(2, S.feg * fe * 5 + nz * S.nmod * 3); lad.set(Math.min(fc, 9000), S.res); }
            const x = o1 * S.m1 + o2 * S.m2 + nz * S.noise * 0.9, lp = lad.run(x * 0.9); y = (S.mode ? (x * 0.9 - lp) : lp) * ae; y = L.tanh(y * dr) / Math.pow(dr, 0.5); dc += (y - dc) * 0.001; y -= dc;
          }
          sp.run(0, y * S.del * 0.7, y * S.rev * 0.7); oL[i] = L.tanh((y + sp.L)) * lv; oR[i] = L.tanh((y + sp.R)) * lv;
        }
      }
    };
  }
  function KnuckleMod(id) {
    const m = new M(id, { name: 'Knuckle', sub: 'analog percussion synth', width: 640, stripe: '#c9b48a', family: 'voice' }), h = HW.host(m, 'knuckle', core), hz = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.hz }), sec = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.secs }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    m.steps = [0, 0, 7, 0, -5, 0, 3, 0].map((p, i) => ({ p, v: [1, 0.35, 0.7, 0.5, 0.85, 0.3, 0.65, 0.45][i] })); m.at = -1; m.cnt = -1;
    k('f1', 'VCO 1', hz(20, 800, 0.32)); k('f2', 'VCO 2', hz(20, 1600, 0.3)); k('w1', 'Wave 1', { steps: ['TRI', 'SQR'], small: true }); k('w2', 'Wave 2', { steps: ['TRI', 'SQR'], def: 1, small: true }); k('sync', 'Sync', { steps: ['OFF', 'HARD'], small: true }); k('fm', '1→2 FM', { def: 0.1, fmt: F.pct });
    k('e1', 'EG 1', { min: -1, max: 1, def: 0.68, fmt: F.bip }); k('e2', 'EG 2', { min: -1, max: 1, def: 0.62, fmt: F.bip }); k('pdec', 'Pitch dec', sec(0.01, 3, 0.35)); k('m1', 'Level 1', { def: 0.8, fmt: F.pct, small: true }); k('m2', 'Level 2', { def: 0.35, fmt: F.pct, small: true }); k('noise', 'Noise', { def: 0.12, fmt: F.pct });
    k('cut', 'Cutoff', hz(40, 8000, 0.5)); k('res', 'Resonance', { max: 0.9, def: 0.3, fmt: F.pct }); k('mode', 'Filter', { steps: ['LP', 'HP'], small: true }); k('feg', 'Filter EG', { min: -1, max: 1, def: 0.7, fmt: F.bip }); k('fdec', 'Filter dec', sec(0.01, 4, 0.45)); k('nmod', 'Noise mod', { def: 0, fmt: F.pct });
    k('atk', 'Attack', { steps: ['FAST', 'SLOW'], small: true }); k('adec', 'Amp dec', sec(0.02, 4, 0.45)); k('drive', 'Drive', { def: 0.2, fmt: F.pct }); k('del', 'Echo', { def: 0, fmt: F.pct, small: true }); k('rev', 'Room', { def: 0.12, fmt: F.pct, small: true }); k('level', 'Level', { def: 0.65, fmt: F.pct });
    m.p('div', { label: 'Every', steps: ['1/32', '1/16', '1/8', '1/4'], def: 1 / 3, small: true }); m.p('to', { label: 'Pitch to', steps: ['1+2', 'VCO 1', 'VCO 2'], def: 0, small: true }); m.p('tune', { label: 'Steps', steps: ['IN KEY', 'FREE'], def: 0, small: true }); HW.keyKnobs(m);
    m.setSteps = a => { a.slice(0, 8).forEach((s, i) => { m.steps[i] = { p: clamp(Math.round(s.p ?? m.steps[i].p), -24, 24), v: clamp(s.v ?? m.steps[i].v) }; }); }; m.getData = () => ({ steps: m.steps.map(s => ({ ...s })) }); m.setData = d => { if (d?.steps) m.setSteps(d.steps); };
    // a step's pitch: in key it moves to the nearest note of the scale (counting from the oscillators' own tuning)
    const ratio = p => { if (m.params.tune.choice === 'IN KEY') { const sc = DSP.SCALES[m.params.scale.choice], o = Math.floor(p / 12), r = p - o * 12; let b = sc[0]; for (const x of sc) if (Math.abs(x - r) < Math.abs(b - r)) b = x; const ch = m.params.follow.choice === 'ON' && E.harmony.length ? E.chordAt(Math.max(0, m.pos || 0)) : 0; let c = DSP.degreeToSemi(m.params.scale.choice, ch); if (c > 6) c -= 12; p = b + o * 12 + c; } return Math.pow(2, p / 12); };
    m.strike = (t, vel, p) => { const r = p == null ? 1 : ratio(p), to = m.v('to'); h.ev({ t, vel, r1: to === 2 ? 1 : r, r2: to === 1 ? 1 : r }); E.at(t, () => { m.flash = performance.now(); }); };
    // in key, VCO 1 is tuned to the root nearest to where its knob points, and VCO 2 keeps its interval
    m.base = () => { if (m.params.tune.choice !== 'IN KEY') return; const f = m.v('f1'), n = 69 + 12 * Math.log2(f / 440), r = m.v('root'), t = Math.round((n - r) / 12) * 12 + r, q = Math.round(12 * Math.log2(m.v('f2') / f)); h.send({ f1: DSP.mtof(t), f2: DSP.mtof(t + q) }); };
    for (const x of ['f1', 'f2', 'root', 'tune']) { const p = m.params[x], a = p.apply; p.apply = v => { a?.(v); if (m.params.follow) m.base(); }; }
    m.inEvent('CLK', function (e) { const d = [0.5, 1, 2, 4][this.v('div')]; this.pos = e.step ?? 0; const n = e.step ?? ++this.cnt, go = (t, i) => { this.at = i % 8; const s = this.steps[this.at], a = this.at; E.at(t, () => { this.lit = a; }); if (s.v > 0.02) this.strike(t, s.v, s.p); this.emit('VEL', { kind: 'trig', time: t, vel: s.v }); }; if (d < 1) { go(e.time, n * 2); go(e.time + (e.dur || E.sixteenth()) / 2, n * 2 + 1); } else if (n % d === 0) go(e.time, n / d); }, 'clock in: runs the eight steps');
    m.inEvent('TRIG', function (e) { this.strike(e.time, e.vel ?? 0.8, null); }, 'strike it at its own pitch'); m.inEvent('NOTE', function (e) { const p = e.kind === 'note' ? e.midi - (69 + 12 * Math.log2(this.v('f1') / 440)) : null; const r = p == null ? 1 : Math.pow(2, p / 12); const b = this.params.tune.choice === 'IN KEY' ? this.v('f1') / DSP.mtof(Math.round((69 + 12 * Math.log2(this.v('f1') / 440) - this.v('root')) / 12) * 12 + this.v('root')) : 1; h.ev({ t: e.time, vel: e.vel ?? 0.8, r1: r * b, r2: r * b }); }, 'strike it at a note');
    m.inEvent('RST', function () { this.cnt = -1; }, 'back to step 1'); m.outAudio('OUT', h.out, 'the percussion voice'); m.outEvent('VEL', 'a trigger with every step');
    m.layout = [{ custom: 'knuckle' }, { k: ['f1', 'e1', 'w1', 'f2', 'e2', 'w2', 'fm', 'sync', 'pdec', 'm1', 'm2', 'noise', 'cut', 'res', 'mode', 'feg', 'fdec', 'nmod', 'atk', 'adec', 'drive', 'del', 'rev', 'level', 'div', 'to', 'tune', 'root', 'scale', 'follow'], cls: 'kgrid c10' }];
    return m;
  }
  // panel: eight pairs of pitch and velocity dials, with a lamp over the step that plays
  UI.customs.knuckle = (m, el) => {
    const c = HW.screen(m, el, 72, (g, w, H) => {
      const cw = w / 8; g.font = `9px ${HW.FONT}`; g.textAlign = 'center';
      m.steps.forEach((s, i) => { const x = (i + 0.5) * cw, on = m.lit === i && E.running; g.fillStyle = on ? '#ff5533' : '#4a1a12'; g.beginPath(); g.arc(x, 6, 3, 0, 7); g.fill();
        const dial = (X, v, col) => { const a = Math.PI * (0.75 + 1.5 * v); g.fillStyle = '#e8dfc9'; g.beginPath(); g.arc(X, 30, 14, 0, 7); g.fill(); g.fillStyle = '#1b1a18'; g.beginPath(); g.arc(X, 30, 11.5, 0, 7); g.fill(); g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.moveTo(X + Math.cos(a) * 3, 30 + Math.sin(a) * 3); g.lineTo(X + Math.cos(a) * 11, 30 + Math.sin(a) * 11); g.stroke(); };
        dial(x - cw * 0.23, (s.p + 24) / 48, '#ffd9a0'); dial(x + cw * 0.23, s.v, '#ff8a6a'); g.fillStyle = '#e8dfc9bb'; g.fillText((s.p > 0 ? '+' : '') + s.p, x - cw * 0.23, 55); g.fillText(Math.round(s.v * 100), x + cw * 0.23, 55); g.fillStyle = '#e8dfc966'; g.fillText(String(i + 1), x, 11 + 58); });
      g.textAlign = 'left';
    });
    c.title = 'Eight steps: the left dial of each is its pitch in semitones, the right one its velocity. Drag up or down.';
    HW.drag(c, (x, y, w) => { const i = clamp(Math.floor(x / w * 8), 0, 7), v = x / w * 8 - i > 0.5; return { i, v, n: v ? m.steps[i].v : m.steps[i].p }; }, (T, dx, dy) => { if (T.v) m.steps[T.i].v = clamp(T.n - dy / 110); else m.steps[T.i].p = clamp(Math.round(T.n - dy / 4), -24, 24); });
  };
  Mods.TYPES.Knuckle = { label: 'Knuckle percussion synth', desc: 'analog percussion voice with eight steps of pitch and velocity (after the Moog DFAM): VCO 1 and 2 (TRI/SQR, hard Sync, 1→2 FM, pitch envelope EG 1/2 and Pitch dec), Noise, ladder filter LP/HP with Filter EG, Amp dec, Drive, Echo, Room; Every sets the step length, Steps IN KEY follow the song; CLK runs it, TRIG and NOTE strike it, OUT, VEL', prefix: 'knuckle', make: id => KnuckleMod(id) };
  return { KnuckleMod, core };
})();
