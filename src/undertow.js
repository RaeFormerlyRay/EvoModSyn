// undertow.js — Undertow, a subharmonic synth inspired by the Moog Subharmonicon (2020), itself after Trautwein's
// Mixtur-Trautonium and Schillinger's rhythms. Two oscillators each carry two subharmonics: copies of the note divided by
// 1 to 16, so six tones make one chord. Two four-step sequencers move the oscillators, or the dividers themselves, and
// four rhythm generators, each a division of the clock by 1 to 16, step the sequencers and strike the envelopes, so
// simple divisions stack into long polyrhythms. A 24 dB ladder filter and two envelopes finish it.
'use strict';
const Undertow = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F, TARG = ['OSC', 'SUB 1', 'SUB 2', 'SUBS'], ASG = ['OFF', 'SEQ 1', 'SEQ 2', 'BOTH'];
  function core(sr, L) {
    const S = { wave: 0, v1: 0.7, a1: 0.5, b1: 0.4, v2: 0.6, a2: 0.4, b2: 0.3, cut: 900, res: 0.25, feg: 0.4, fatk: 0.005, fdec: 0.5, aatk: 0.005, adec: 0.6, level: 0.6, rev: 0.2, del: 0.1, bpm: 120, gl: 0 };
    const P = new Float64Array(6), f = new Float64Array(6).fill(55 / sr), t = new Float64Array(6).fill(55 / sr), lad = new L.Ladder(), sp = new L.Space(); let ae = 0, as = 0, fe = 0, fs = 0, k = 0, av = 1, dc = 0, held = 0;
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 45 / S.bpm, fb: 0.45, size: 0.6 }); }, idle: () => !as && ae < 1e-4 && sp.sleep, msg: () => ({ env: ae }),
      on(e) { if (e.f) for (let i = 0; i < 6; i++) t[i] = Math.min(0.2, e.f[i] / sr); if (e.vel) { as = 1; fs = 1; av = 0.5 + 0.5 * e.vel; held = (e.hold || 0) * sr; } },
      render(oL, oR, a, b) {
        const aA = 1 / Math.max(1, S.aatk * sr), aD = Math.exp(-3 / (S.adec * sr)), fA = 1 / Math.max(1, S.fatk * sr), fD = Math.exp(-3 / (S.fdec * sr)), lv = S.level * S.level * 1.8, g = [S.v1, S.a1, S.b1, S.v2, S.a2, S.b2].map(x => x * x), gl = S.gl > 0.01 ? 1 - Math.exp(-1 / (S.gl * S.gl * 0.4 * sr)) : 1;
        for (let i = a; i < b; i++) {
          if (as) { ae += aA; if (ae >= 1) { ae = 1; if (--held <= 0) as = 0; } } else ae *= aD; if (fs) { fe += fA; if (fe >= 1) { fe = 1; fs = 0; } } else fe *= fD; let x = 0, y = 0;
          if (ae > 1e-5) { for (let n = 0; n < 6; n++) { f[n] += (t[n] - f[n]) * gl; P[n] += f[n]; if (P[n] >= 1) P[n] -= 1; if (g[n] < 0.001) continue; const sq = S.wave === 1 || (S.wave === 2 && n % 3 === 0), w = S.wave === 2 && n % 3 === 0 ? 0.5 + 0.35 * L.tri(P[n + 1]) * (n ? S.a2 : S.a1) : 0.5; x += (sq ? L.sqr(P[n], f[n], w) * 0.8 : -L.saw(P[n], f[n])) * g[n]; }
            if ((k = (k + 1) & 7) === 0) lad.set(Math.min(9000, S.cut * Math.pow(2, S.feg * fe * 5)), S.res); y = lad.run(x * 0.55) * ae * av; dc += (y - dc) * 0.0006; y -= dc; }
          sp.run(0, y * S.del * 0.7, y * S.rev * 0.7); oL[i] = L.tanh(y + sp.L) * lv; oR[i] = L.tanh(y + sp.R) * lv;
        }
      }
    };
  }
  function UndertowMod(id) {
    const m = new M(id, { name: 'Undertow', sub: 'subharmonic polyrhythm synth', width: 700, stripe: '#b98d5a', family: 'voice' }), h = HW.host(m, 'undertow', core), k = (a, b, o) => HW.knob(m, h, a, b, o), sec = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.secs }), DIV = Array.from({ length: 16 }, (_, i) => i + 1);
    m.seq = [[0, 2, 4, -3], [0, 3, 1, 0]]; m.at = [-1, -1]; m.n = -1; m.hits = [0, 0, 0, 0]; m.tr = 0;
    m.p('o1', { label: 'Osc 1', min: -7, max: 14, def: 1 / 3, fmt: v => 'deg ' + Math.round(v), nomod: true }); m.p('s11', { label: 'Sub 1 ÷', steps: DIV, def: 1 / 15 }); m.p('s12', { label: 'Sub 2 ÷', steps: DIV, def: 3 / 15 }); k('v1', 'Osc 1 lev', { def: 0.75, fmt: F.pct, small: true }); k('a1', 'Sub 1 lev', { def: 0.6, fmt: F.pct, small: true }); k('b1', 'Sub 2 lev', { def: 0.5, fmt: F.pct, small: true });
    m.p('o2', { label: 'Osc 2', min: -7, max: 14, def: 11 / 21, fmt: v => 'deg ' + Math.round(v), nomod: true }); m.p('s21', { label: 'Sub 1 ÷', steps: DIV, def: 1 / 15 }); m.p('s22', { label: 'Sub 2 ÷', steps: DIV, def: 2 / 15 }); k('v2', 'Osc 2 lev', { def: 0.6, fmt: F.pct, small: true }); k('a2', 'Sub 1 lev', { def: 0.45, fmt: F.pct, small: true }); k('b2', 'Sub 2 lev', { def: 0.3, fmt: F.pct, small: true });
    m.p('to1', { label: 'Seq 1 to', steps: TARG, def: 0, small: true }); m.p('to2', { label: 'Seq 2 to', steps: TARG, def: 0, small: true });
    for (let i = 1; i <= 4; i++) { m.p('r' + i, { label: 'Rhythm ' + i, steps: DIV, def: [3, 5, 7, 15][i - 1] / 15 }); m.p('g' + i, { label: 'R' + i + ' to', steps: ASG, def: [1 / 3, 2 / 3, 1, 0][i - 1], small: true }); }
    k('wave', 'Wave', { steps: ['SAW', 'SQUARE', 'PWM'], small: true }); k('gl', 'Glide', { def: 0, fmt: F.pct, small: true }); m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1], def: 2 / 3, small: true });
    k('cut', 'Cutoff', { min: 50, max: 8000, curve: 'exp', def: 0.5, fmt: F.hz }); k('res', 'Resonance', { max: 0.88, def: 0.25, fmt: F.pct }); k('feg', 'Filter EG', { min: -1, max: 1, def: 0.68, fmt: F.bip }); k('fatk', 'F attack', sec(0.001, 4, 0.1)); k('fdec', 'F decay', sec(0.02, 6, 0.5)); k('aatk', 'A attack', sec(0.001, 4, 0.12)); k('adec', 'A decay', sec(0.02, 6, 0.55));
    k('del', 'Echo', { def: 0.1, fmt: F.pct, small: true }); k('rev', 'Hall', { def: 0.2, fmt: F.pct, small: true }); HW.keyKnobs(m); k('level', 'Level', { def: 0.65, fmt: F.pct });
    m.setSeq = a => { a.slice(0, 2).forEach((s, i) => { m.seq[i] = [0, 1, 2, 3].map(j => clamp(Math.round(s[j] ?? 0), -7, 14)); }); }; m.getData = () => ({ seq: m.seq.map(s => s.slice()) }); m.setData = d => { if (d?.seq) m.setSeq(d.seq); };
    // the six frequencies now: a sequencer on OSC moves the note, on a SUB it moves that divider
    m.freqs = (base) => { const out = []; for (const o of [0, 1]) { const st = m.seq[o][Math.max(0, m.at[o])], to = m.params['to' + (o + 1)].choice, deg = Math.round(m.v('o' + (o + 1))) + (to === 'OSC' ? st : 0), mi = base != null ? base + (o ? DSP.degreeToSemi(m.params.scale.choice, Math.round(m.v('o2')) - Math.round(m.v('o1'))) : 0) : HW.pitchIn(m, deg, m.params.oct.choice, m.pos || 0), f = DSP.mtof(mi), d = [1, 2].map(j => clamp(m.params['s' + (o + 1) + j].choice + (to === 'SUB ' + j || to === 'SUBS' ? st : 0), 1, 16)); m.div = m.div || [[1, 1], [1, 1]]; m.div[o] = d; out.push(f, f / d[0], f / d[1]); } return out; };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? this.pos + 1; const n = e.step ?? ++this.n; let any = false, mv = [false, false];
      for (let i = 0; i < 4; i++) { const g = this.v('g' + (i + 1)); if (n % (this.v('r' + (i + 1)) + 1)) continue; const c = i; E.at(e.time, () => { this.hits[c] = performance.now(); }); if (!g) continue; any = true; if (g & 1) mv[0] = true; if (g & 2) mv[1] = true; }
      if (!any) return; mv.forEach((v, o) => { if (v) this.at[o] = (this.at[o] + 1) % 4; }); const at = this.at.slice(); E.at(e.time, () => { this.lit = at; }); const f = this.freqs(); h.ev({ t: e.time, f, vel: mv[0] && mv[1] ? 1 : 0.7 }); this.emit('TRIG', { kind: 'trig', time: e.time, vel: 0.8 });
    }, 'clock in: the four rhythms divide it');
    m.inEvent('NOTE', function (e) { h.ev({ t: e.time, f: this.freqs(e.kind === 'note' ? e.midi : 48), vel: e.vel ?? 0.8, hold: (e.dur || 0.2) * 0.8 }); }, 'plays oscillator 1 at the note, the rest keep their intervals'); m.inEvent('RST', function () { this.at = [-1, -1]; this.n = -1; }, 'back to the first steps');
    m.outAudio('OUT', h.out, 'the six tones through the filter'); m.outEvent('TRIG', 'a trigger with every step the rhythms make');
    m.layout = [{ custom: 'undertow' }, { k: ['o1', 's11', 's12', 'v1', 'a1', 'b1', 'to1', 'wave', 'gl', 'oct', 'o2', 's21', 's22', 'v2', 'a2', 'b2', 'to2', 'cut', 'res', 'feg', 'r1', 'r2', 'r3', 'r4', 'fatk', 'fdec', 'aatk', 'adec', 'del', 'rev', 'g1', 'g2', 'g3', 'g4', 'root', 'scale', 'follow', 'level'], cls: 'kgrid c13' }];
    return m;
  }
  // panel: the two sequencers, the six tones as a stack of divided waves, and the four rhythms as turning wheels
  UI.customs.undertow = (m, el) => {
    const c = HW.screen(m, el, 72, (g, w, H) => {
      const cw = Math.min(30, w * 0.045), A = '#f0c78a'; g.font = `9px ${HW.FONT}`;
      m.seq.forEach((s, o) => s.forEach((v, i) => { const x = 8 + (o * 4.7 + i) * cw, on = m.lit?.[o] === i && E.running, y = 16 + (1 - (v + 7) / 21) * 38; g.fillStyle = '#ffffff12'; g.fillRect(x, 14, cw - 5, 44); g.fillStyle = on ? '#fff' : A; g.fillRect(x, y, cw - 5, 5); g.fillStyle = '#f0c78a99'; g.fillText(String(v), x + 2, 68); })); g.fillStyle = '#f0c78a99'; g.fillText('SEQ 1', 8, 10); g.fillText('SEQ 2', 8 + 4.7 * cw, 10);
      const x0 = 8 + 9.6 * cw, ww = w - x0 - 200, d = m.div || [[2, 4], [2, 3]], t = performance.now() / 4000; for (let o = 0; o < 2; o++) for (let j = 0; j < 3; j++) { const q = j ? d[o][j - 1] : 1, y = 3 + (o * 3 + j) * 11; g.strokeStyle = o ? '#d98f6a' : A; g.globalAlpha = 0.25 + 0.75 * m.v(['v', 'a', 'b'][j] + (o + 1)); g.beginPath(); for (let x = 0; x <= ww; x += 2) { const p = (x / ww * 16 / q + t) % 1, yy = y + 4 - (p - 0.5) * 8; x ? g.lineTo(x0 + x, yy) : g.moveTo(x0, yy); } g.stroke(); g.globalAlpha = 1; g.fillStyle = '#f0c78a99'; g.fillText('÷' + q, x0 + ww + 4, y + 7); }
      for (let i = 0; i < 4; i++) { const n = m.v('r' + (i + 1)) + 1, X = w - 148 + i * 40, on = performance.now() - m.hits[i] < 120, off = !m.v('g' + (i + 1)), a = E.running ? ((m.pos || 0) % n) / n * 2 * Math.PI : 0; g.globalAlpha = off ? 0.3 : 1; g.strokeStyle = on ? '#fff' : A; g.lineWidth = on ? 2.5 : 1.5; g.beginPath(); g.arc(X, 28, 15, 0, 7); g.stroke(); g.beginPath(); g.moveTo(X, 28); g.lineTo(X + Math.sin(a) * 14, 28 - Math.cos(a) * 14); g.stroke(); g.lineWidth = 1; g.fillStyle = A; g.textAlign = 'center'; g.fillText('÷' + n, X, 58); g.textAlign = 'left'; g.globalAlpha = 1; }
    });
    c.title = 'Drag a bar in either sequencer: scale degrees when it moves an oscillator, divider steps when it moves a subharmonic';
    HW.drag(c, (x, y, w) => { const cw = Math.min(30, w * 0.045); for (const o of [0, 1]) { const i = Math.floor((x - 8 - o * 4.7 * cw) / cw); if (i >= 0 && i < 4) return { o, i, n: m.seq[o][i] }; } return null; }, (T, dx, dy) => { m.seq[T.o][T.i] = clamp(Math.round(T.n - dy / 5), -7, 14); });
  };
  Mods.TYPES.Undertow = { label: 'Undertow subharmonic synth', desc: 'two oscillators with two subharmonics each (Sub ÷ 1-16), two 4-step sequencers (Seq to OSC, SUB 1, SUB 2) and four rhythm dividers (Rhythm ÷1-16, R to SEQ 1/SEQ 2/BOTH) that make polyrhythms from the clock (after the Moog Subharmonicon); six levels, Wave, Glide, 24 dB ladder Cutoff/Resonance/Filter EG, two attack-decay envelopes, Echo, Hall; CLK, NOTE, OUT, TRIG', prefix: 'undertow', make: id => UndertowMod(id) };
  return { UndertowMod, core };
})();
