// facet.js — daily-run module (2026-11-30): Facet, a four-operator FM voice (wishlist item 18, the one classic
// synthesis family PatchMind lacked). Four sine operators, each with a Ratio, a Level and a Decay, are wired by one
// of eight Algorithms: modulators bend the pitch of the operators below them and carriers are what you hear. Op 4
// can feed back on itself (a sine that leans toward a saw). Brightness scales every modulation index at once, so
// one knob takes a patch from round to biting. Six-voice polyphony with oldest-note stealing. Presets start you at
// BASS, PLUCK, BRASS, ORGAN, GROWL or WOOD. Bells are designed out on purpose: ratios are whole harmonics only (no
// inharmonic clang), and any high-ratio modulator (×3 and up) has its decay and sustain cut so it cannot ring.
'use strict';
const Facet = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.03) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const RATIOS = [0.5, 1, 2, 3, 4, 5, 6]; // whole harmonics only: no inharmonic (bell) ratios
  const MAXV = 6;
  // algorithms: e = [modulator, target] pairs (ops numbered 1-4), c = the carriers you hear
  const ALGS = [
    { name: 'STACK', e: [[4, 3], [3, 2], [2, 1]], c: [1] },
    { name: 'BRANCH', e: [[4, 2], [3, 2], [2, 1]], c: [1] },
    { name: 'SPLIT', e: [[4, 3], [3, 1], [2, 1]], c: [1] },
    { name: 'PAIRS', e: [[4, 3], [2, 1]], c: [1, 3] },
    { name: 'CROWN', e: [[4, 1], [3, 1], [2, 1]], c: [1] },
    { name: 'FAN', e: [[4, 1], [4, 2], [4, 3]], c: [1, 2, 3] },
    { name: 'TRIO', e: [[4, 3]], c: [1, 2, 3] },
    { name: 'ORGAN', e: [], c: [1, 2, 3, 4] }
  ];
  // op 4's self-feedback as a wave that leans from a sine toward a saw (cached at 9 depths)
  const FBW = Array.from({ length: 9 }, (_, k) => {
    const fb = k / 8, n = 14, re = new Float32Array(n), im = new Float32Array(n);
    for (let h = 1; h < n; h++) im[h] = h === 1 ? 1 : Math.pow(fb * 0.85, h - 1) / h;
    return ctx.createPeriodicWave(re, im);
  });
  const PRESETS = {
    BASS: { alg: 'STACK', r: [1, 1, 2, 1], l: [1, 0.55, 0.3, 0.2], d: [1.2, 0.35, 0.25, 0.2], fb: 0.2, bright: 0.45, atk: 0.002, sus: 0.5, rel: 0.15, tone: 1800, oct: -1 },
    PLUCK: { alg: 'PAIRS', r: [1, 1, 2, 2], l: [0.9, 0.5, 0.5, 0.4], d: [0.6, 0.18, 0.5, 0.15], fb: 0.1, bright: 0.5, atk: 0.002, sus: 0.1, rel: 0.2, tone: 3500, oct: 0 },
    BRASS: { alg: 'BRANCH', r: [1, 1, 1, 2], l: [1, 0.6, 0.45, 0.25], d: [1.5, 1.2, 1, 0.5], fb: 0.3, bright: 0.5, atk: 0.06, sus: 0.7, rel: 0.3, tone: 3000, oct: 0 },
    ORGAN: { alg: 'ORGAN', r: [0.5, 1, 2, 3], l: [0.8, 0.9, 0.5, 0.25], d: [3, 3, 3, 3], fb: 0.1, bright: 0.3, atk: 0.01, sus: 0.9, rel: 0.12, tone: 2500, oct: 0 },
    GROWL: { alg: 'STACK', r: [1, 1, 2, 1], l: [1, 0.7, 0.5, 0.45], d: [1, 0.8, 0.6, 0.5], fb: 0.6, bright: 0.65, atk: 0.005, sus: 0.6, rel: 0.15, tone: 2200, oct: -1 },
    WOOD: { alg: 'CROWN', r: [1, 3, 4, 1], l: [1, 0.35, 0.25, 0.3], d: [0.5, 0.08, 0.06, 0.2], fb: 0.15, bright: 0.45, atk: 0.001, sus: 0, rel: 0.15, tone: 3000, oct: 0 }
  };
  const PNAMES = Object.keys(PRESETS);

  function FacetVoice(id) {
    const m = new M(id, { name: 'Facet', sub: '4-operator FM voice · 8 algorithms · 6 voices', width: 430, stripe: '#c97bd9', family: 'voice' });
    const sum = gain(1), tone = ctx.createBiquadFilter(), out = gain(0.6), tap = ctx.createAnalyser();
    tone.type = 'lowpass'; tone.Q.value = 0.5; tap.fftSize = 1024;
    sum.connect(tone); tone.connect(out); out.connect(tap);
    m.tap = tap; m.voices = []; m.lit = 0;
    // set a knob by its real value (or step choice) rather than 0..1
    const put = (k, v) => {
      const p = m.params[k]; if (!p) return;
      let n = p.steps ? p.normOf(v) : p.curve === 'exp' ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min);
      if (n != null) p.setNorm(clamp(n));
    };
    m.preset = name => {
      const P = PRESETS[name]; if (!P) return;
      put('alg', P.alg); for (let i = 0; i < 4; i++) { put('r' + (i + 1), P.r[i]); put('l' + (i + 1), P.l[i]); put('d' + (i + 1), P.d[i]); }
      for (const k of ['fb', 'bright', 'atk', 'sus', 'rel', 'tone', 'oct']) put(k, P[k]);
    };
    m.p('patch', { label: 'Preset', steps: PNAMES, def: 0, apply: (v, p) => { if (m.params.level) m.preset(p.choice); } });
    m.p('alg', { label: 'Algorithm', steps: ALGS.map(a => a.name), def: 0 });
    for (let i = 1; i <= 4; i++) {
      m.p('r' + i, { label: 'Ratio ' + i, steps: RATIOS, def: 1 / 6, small: true });
      m.p('l' + i, { label: 'Level ' + i, def: [1, 0.55, 0.3, 0.2][i - 1], fmt: pct, small: true });
      m.p('d' + i, { label: 'Decay ' + i, min: 0.03, max: 4, curve: 'exp', def: 0.6, fmt: secs, small: true });
    }
    m.p('fb', { label: 'Feedback', def: 0.2, fmt: pct });
    m.p('bright', { label: 'Brightness', def: 0.45, fmt: pct });
    m.p('velfm', { label: 'Vel→FM', def: 0.4, fmt: pct, small: true }); // how much harder notes open the FM (soft notes rounder)
    m.p('atk', { label: 'Attack', min: 0.001, max: 1.5, curve: 'exp', def: 0.1, fmt: secs });
    m.p('sus', { label: 'Sustain', def: 0.5, fmt: pct });
    m.p('rel', { label: 'Release', min: 0.02, max: 3, curve: 'exp', def: 0.3, fmt: secs });
    m.p('tone', { label: 'Tone', min: 300, max: 7000, curve: 'exp', def: 0.6, fmt: hz, ar: v => [[tone.frequency, v, 0.03]] });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1], def: 1 / 3 });
    m.p('level', { label: 'Level', def: 0.65, fmt: pct, ar: v => [[out.gain, v * 0.9, 0.03]] });
    m.alg = () => ALGS.find(a => a.name === m.params.alg.choice) || ALGS[0];
    // drop a voice quickly (stealing) or at its release time
    const kill = (v, t, tc) => { for (const o of v.ops) { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, tc); try { o.osc.stop(t + tc * 6 + 0.02); } catch (e) { } } v.end = t + tc * 6; };
    m.note = function (e) {
      const t = Math.max(e.time, now() + 0.003), vel = e.vel ?? 0.8; this.last = e.midi;
      this.voices = this.voices.filter(v => v.end > now());
      while (this.voices.length >= MAXV) kill(this.voices.shift(), t, 0.008);
      const A = this.alg(), f0 = mtof(e.midi + 12 * this.params.oct.choice);
      const atk = this.v('atk'), sus = this.v('sus'), rel = this.v('rel'), br = this.v('bright') * (1 - this.v('velfm') * (1 - vel));
      const dur = Math.max(0.03, e.dur || 0.25), nc = A.c.length, amp = 0.42 * (0.5 + vel * 0.5) / Math.sqrt(nc);
      const ops = [1, 2, 3, 4].map(i => {
        const osc = ctx.createOscillator(), g = gain(0), r = this.params['r' + i].choice;
        osc.frequency.value = f0 * r * (A.c.includes(i) && nc > 1 ? Math.pow(2, (i - 2) * 2 / 1200) : 1); // carriers drift a hair apart
        if (i === 4) osc.setPeriodicWave(FBW[Math.round(this.v('fb') * 8)]);
        return { i, osc, g, r, f: osc.frequency.value };
      });
      for (const o of ops) {
        const lv = this.v('l' + o.i), car = A.c.includes(o.i);
        let d = this.v('d' + o.i), s = sus, pk;
        if (car) { pk = lv * amp; o.g.connect(sum); }
        else {
          const tgt = A.e.filter(x => x[0] === o.i).map(x => ops[x[1] - 1]); if (!tgt.length) continue;
          // modulation depth in Hz: index × the modulator frequency; high ratios are short and quiet (no bells)
          const hi = o.r >= 3; if (hi) { d = Math.min(d, 0.5); s *= 0.25; }
          pk = lv * br * (hi ? 2.2 : 5) * o.f;
          // an operator that is itself modulated leans to one side (it has a constant part), and that would pull the pitch of
          // the next one flat, by up to a quarter tone: only its movement is passed on
          let send = o.g; if (A.e.some(x => x[1] === o.i)) { send = o.hp = ctx.createBiquadFilter(); send.type = 'highpass'; send.frequency.value = 6; send.Q.value = -3; o.g.connect(send); }
          for (const x of tgt) send.connect(x.osc.frequency);
        }
        o.osc.connect(o.g);
        const G = o.g.gain; G.setValueAtTime(0, t); G.linearRampToValueAtTime(pk, t + atk);
        G.setTargetAtTime(pk * s, t + atk, d / 3);
        G.setTargetAtTime(0, t + Math.max(atk, dur), rel / 4);
        o.osc.start(t); o.osc.stop(t + Math.max(atk, dur) + rel * 1.6 + 0.05);
      }
      const v = { ops, end: t + Math.max(atk, dur) + rel * 1.6 + 0.05 };
      ops[0].osc.onended = () => { for (const o of ops) { try { o.g.disconnect(); o.hp?.disconnect(); o.osc.disconnect(); } catch (e) { } } };
      this.voices.push(v);
      E.at(t, () => { this.lit = performance.now(); });
    };
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last || 48, dur: 0.2 }); }, 'notes in (six voices)');
    m.outAudio('OUT', out, 'FM voice out');
    m.layout = [{ custom: 'facet' }, { k: ['patch', 'alg', 'fb', 'bright', 'atk', 'sus', 'rel', 'tone', 'oct', 'level', 'velfm', 'r1', 'r2', 'r3', 'r4', 'l1', 'l2', 'l3', 'l4', 'd1', 'd2', 'd3', 'd4'], cls: 'kgrid grid8' }];
    return m;
  }
  Mods.TYPES.Facet = { label: 'Facet FM voice', desc: '4-operator FM voice, 6 voices: Preset (BASS PLUCK BRASS ORGAN GROWL WOOD), Algorithm (STACK BRANCH SPLIT PAIRS CROWN FAN TRIO ORGAN), per-operator Ratio (whole harmonics ×0.5..6), Level and Decay, Feedback on op 4, Brightness scales all FM, Attack/Sustain/Release, Tone low-pass; NOTE in, OUT', prefix: 'facet', make: id => FacetVoice(id) };

  // panel: the algorithm as a little diagram (carriers on the floor, modulators above) and the live waveform
  UI.customs.facet = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const buf = new Float32Array(m.tap.fftSize);
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 74);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const A = m.alg(), dw = Math.min(150, w * 0.4);
      // depth of each op = how many hops above a carrier it sits
      const depth = { }; const dep = i => { if (A.c.includes(i)) return 0; if (depth[i] != null) return depth[i]; const t = A.e.filter(x => x[0] === i).map(x => dep(x[1])); return (depth[i] = t.length ? Math.max(...t) + 1 : 0); };
      const rows = {}, pos = {};
      for (let i = 1; i <= 4; i++) { const d = dep(i); (rows[d] = rows[d] || []).push(i); }
      const nr = Math.max(...Object.keys(rows).map(Number)) + 1, rh = (H - 16) / Math.max(1, nr);
      for (const [d, ops] of Object.entries(rows)) ops.forEach((i, k) => { pos[i] = [6 + (k + 0.5) * (dw - 12) / ops.length, H - 8 - (+d + 0.5) * rh]; });
      const hot = (performance.now() - m.lit) < 160;
      g.strokeStyle = '#e3b8ee88'; g.lineWidth = 1.2;
      for (const [a, b] of A.e) { g.beginPath(); g.moveTo(...pos[a]); g.lineTo(...pos[b]); g.stroke(); }
      for (let i = 1; i <= 4; i++) {
        const [x, y] = pos[i], car = A.c.includes(i), s = 7 + 4 * m.v('l' + i);
        g.fillStyle = car ? (hot ? '#ffffff' : '#e7a6f5') : '#7d4f8a'; g.fillRect(x - s, y - s * 0.7, s * 2, s * 1.4);
        g.fillStyle = car ? '#2a1530' : '#f2dcf7'; g.font = '9px "JetBrains Mono", monospace'; g.fillText(String(i), x - 3, y + 3);
      }
      g.fillStyle = '#e7a6f5'; g.fillRect(6, H - 4, dw - 12, 1);
      m.tap.getFloatTimeDomainData(buf);
      let z = 0; for (let i = 1; i < buf.length / 2; i++) if (buf[i - 1] < 0 && buf[i] >= 0) { z = i; break; }
      const x0 = dw + 6, ww = w - x0 - 4;
      g.strokeStyle = '#f0c8fa'; g.lineWidth = 1.4; g.beginPath();
      for (let x = 0; x < ww; x++) { const v = buf[z + Math.floor(x / ww * 400)] || 0, y = H / 2 - v * (H / 2 - 4) * 1.8; x ? g.lineTo(x0 + x, y) : g.moveTo(x0 + x, y); }
      g.stroke();
      g.fillStyle = '#f2dcf7'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.patch.choice} · ${A.name} · ${m.voices.filter(v => v.end > Engine.ctx.currentTime).length}/${MAXV}`, x0, 10);
    });
  };
  return { FacetVoice, ALGS, PRESETS, RATIOS };
})();
