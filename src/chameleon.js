// chameleon.js — daily-run module (2026-12-08): Chameleon, a macro oscillator (wishlist item 9, inspired by the
// many-engines-in-one voices on the wishlist: Mutable Plaits, Modulaire D RÊVE, Nanopolis Antigone). One voice, eight
// engines, and the same three knobs on every engine: HARMONICS, TIMBRE and MORPH, each meaning something musical for
// that engine. A built-in low-pass-gate style envelope (Decay, LPG) plays it, so it can be a pluck, a pad or a bass.
// Only the chosen engine is built, so it costs about as much as one ordinary voice. No bell or modal engine (Rae never
// wants bells); FM ratios are whole numbers and its index is capped, and a fixed high-shelf cut keeps every engine warm.
'use strict';
const Chameleon = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const osc = (type, f = 110) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  const ENGINES = ['VA', 'SUPER', 'FM', 'FORMANT', 'WAVES', 'CHORD', 'FOLD', 'NOISE'];
  const DESC = { VA: 'two saws', SUPER: 'six detuned saws', FM: 'two-operator FM', FORMANT: 'vowel filters', WAVES: 'wavetable sweep', CHORD: 'four-note chords', FOLD: 'wavefolder', NOISE: 'tuned noise' };
  const CHORDS = [[0, 7, 12, 19], [0, 3, 7, 10], [0, 4, 7, 11], [0, 5, 7, 12], [0, 3, 7, 14], [0, 4, 7, 14]];
  const VOWELS = [[800, 1150, 2900], [400, 1600, 2700], [350, 2000, 2800], [450, 800, 2830], [325, 700, 2530]]; // a e i o u
  let noiseBuf = null, tables = null, foldCurve = null;
  const noise = () => { if (!noiseBuf) { const n = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; } return noiseBuf; };
  // eight soft wavetables, from a sine through organ and vocal-ish shapes to a bright saw (brightness capped)
  const waveTables = () => {
    if (tables) return tables;
    const H = 24, mk = fn => { const re = new Float32Array(H + 1), im = new Float32Array(H + 1); for (let k = 1; k <= H; k++) im[k] = fn(k); return ctx.createPeriodicWave(re, im); };
    tables = [k => k === 1 ? 1 : 0, k => k <= 3 ? 1 / k : 0, k => k % 2 ? 1 / (k * k) : 0, k => [1, 0.5, 0.6, 0.2, 0.3][k - 1] || 0, k => k % 2 ? 1 / k : 0,
      k => Math.exp(-Math.abs(k - 4) * 0.7) * 0.8 + (k === 1 ? 0.6 : 0), k => (k === 1 || k === 2 || k === 4 || k === 8) ? 1 / Math.sqrt(k) : 0, k => 1 / k * Math.exp(-k * 0.08)].map(mk);
    return tables;
  };
  const fold = () => { if (!foldCurve) { const n = 2048; foldCurve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; foldCurve[i] = Math.sin(x * Math.PI * 3.5); } } return foldCurve; };

  // each engine: build(out) → { freq(f, t, gl), set(h, tb, mo, f), stop() }; f is the note frequency
  const ramp = (p, v, t, gl) => { p.cancelScheduledValues(t); gl > 0.005 ? p.setTargetAtTime(v, t, gl / 3) : p.setValueAtTime(v, t); };
  const BUILD = {
    VA(out) {
      const a = osc('sawtooth'), b = osc('sawtooth'), sub = osc('triangle'), ga = gain(0.35), gb = gain(0.35), gs = gain(0), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 0.6; a.connect(ga); b.connect(gb); sub.connect(gs); [ga, gb].forEach(g => g.connect(lp)); lp.connect(out); gs.connect(out);
      return { nodes: [a, b, sub], freq(f, t, gl) { ramp(a.frequency, f, t, gl); ramp(b.frequency, f, t, gl); ramp(sub.frequency, f / 2, t, gl); },
        set(h, tb, mo, f) { b.detune.setTargetAtTime(4 + h * 30, now(), 0.05); lp.frequency.setTargetAtTime(Math.min(6000, f * (1.5 + tb * 14)), now(), 0.03); gs.gain.setTargetAtTime(mo * 0.5, now(), 0.05); } };
    },
    SUPER(out) {
      const n = 6, os = Array.from({ length: n }, () => osc('sawtooth')), g = gain(0.16), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; hp.type = 'highpass'; hp.frequency.value = 60; os.forEach(o => o.connect(g)); g.connect(hp); hp.connect(lp); lp.connect(out);
      return { nodes: os, freq(f, t, gl) { os.forEach((o, i) => ramp(o.frequency, f * (i === n - 1 ? 0.5 : 1), t, gl)); },
        set(h, tb, mo, f) { os.forEach((o, i) => o.detune.setTargetAtTime((i - (n - 1) / 2) * (2 + h * 14), now(), 0.05)); lp.frequency.setTargetAtTime(Math.min(6500, f * (2 + tb * 12)), now(), 0.03); g.gain.setTargetAtTime(0.16 * (1 - mo * 0.3), now(), 0.05); } };
    },
    FM(out) {
      const car = osc('sine'), mod = osc('sine'), idx = gain(0), lp = ctx.createBiquadFilter(), cg = gain(0.8);
      lp.type = 'lowpass'; lp.frequency.value = 5000; mod.connect(idx); idx.connect(car.frequency); car.connect(cg); cg.connect(lp); lp.connect(out);
      let r = 1;
      return { nodes: [car, mod], freq(f, t, gl) { ramp(car.frequency, f, t, gl); ramp(mod.frequency, f * r, t, gl); },
        set(h, tb, mo, f) { r = [0.5, 1, 1, 2, 2, 3, 4][Math.round(h * 6)]; mod.frequency.setTargetAtTime(f * r, now(), 0.01); idx.gain.setTargetAtTime(f * tb * tb * 3, now(), 0.02); mod.type = mo > 0.5 ? 'triangle' : 'sine'; lp.frequency.setTargetAtTime(2500 + (1 - mo) * 3000, now(), 0.05); } };
    },
    FORMANT(out) {
      const src = osc('sawtooth'), pre = gain(0.5), sum = gain(1), bps = [0, 1, 2].map(() => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 8; return b; }), gs = [gain(5), gain(3), gain(1.2)];
      src.connect(pre); bps.forEach((b, i) => { pre.connect(b); b.connect(gs[i]); gs[i].connect(sum); }); sum.connect(out);
      return { nodes: [src], freq(f, t, gl) { ramp(src.frequency, f, t, gl); },
        set(h, tb, mo) { const x = tb * (VOWELS.length - 1), i = Math.min(VOWELS.length - 2, Math.floor(x)), u = x - i, sh = Math.pow(2, (h - 0.5) * 0.8);
          bps.forEach((b, k) => { b.frequency.setTargetAtTime((VOWELS[i][k] * (1 - u) + VOWELS[i + 1][k] * u) * sh, now(), 0.03); b.Q.setTargetAtTime(4 + mo * 10, now(), 0.05); }); } };
    },
    WAVES(out) {
      const T = waveTables(), a = osc('sine'), b = osc('sine'), ga = gain(0.5), gb = gain(0), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; a.connect(ga); b.connect(gb); ga.connect(lp); gb.connect(lp); lp.connect(out);
      let ia = -1, ib = -1;
      return { nodes: [a, b], freq(f, t, gl) { ramp(a.frequency, f, t, gl); ramp(b.frequency, f, t, gl); },
        set(h, tb, mo, f) { const x = tb * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)), u = x - i;
          if (i !== ia) { a.setPeriodicWave(T[i]); ia = i; } if (i + 1 !== ib) { b.setPeriodicWave(T[i + 1]); ib = i + 1; }
          ga.gain.setTargetAtTime(0.5 * Math.cos(u * Math.PI / 2), now(), 0.02); gb.gain.setTargetAtTime(0.5 * Math.sin(u * Math.PI / 2), now(), 0.02);
          b.detune.setTargetAtTime(h * 12, now(), 0.05); lp.frequency.setTargetAtTime(Math.min(7000, f * (3 + mo * 20)), now(), 0.03); } };
    },
    CHORD(out) {
      const os = [0, 1, 2, 3].map(() => osc('sawtooth')), tri = [0, 1, 2, 3].map(() => osc('triangle')), gS = gain(0), gT = gain(0.14), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; os.forEach(o => o.connect(gS)); tri.forEach(o => o.connect(gT)); gS.connect(lp); gT.connect(lp); lp.connect(out);
      let ch = CHORDS[0], f0 = 110;
      const tune = (t, gl) => ch.forEach((s, i) => { const f = f0 * Math.pow(2, s / 12); ramp(os[i].frequency, f, t, gl); ramp(tri[i].frequency, f, t, gl); });
      return { nodes: [...os, ...tri], freq(f, t, gl) { f0 = f; tune(t, gl); },
        set(h, tb, mo, f) { const c = CHORDS[Math.round(h * (CHORDS.length - 1))]; if (c !== ch) { ch = c; tune(now(), 0.02); }
          gS.gain.setTargetAtTime(0.16 * mo, now(), 0.03); gT.gain.setTargetAtTime(0.24 * (1 - mo * 0.5), now(), 0.03); lp.frequency.setTargetAtTime(Math.min(6000, f * (2 + tb * 10)), now(), 0.03); } };
    },
    FOLD(out) {
      const s = osc('sine'), t2 = osc('triangle'), mix = gain(1), gs = gain(1), gt = gain(0), drv = gain(0.2), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), dc = ctx.createBiquadFilter();
      sh.curve = fold(); sh.oversample = '2x'; lp.type = 'lowpass'; dc.type = 'highpass'; dc.frequency.value = 25;
      s.connect(gs); t2.connect(gt); gs.connect(mix); gt.connect(mix); mix.connect(drv); drv.connect(sh); sh.connect(dc); dc.connect(lp); const trim = gain(0.6); lp.connect(trim); trim.connect(out);
      return { nodes: [s, t2], freq(f, t, gl) { ramp(s.frequency, f, t, gl); ramp(t2.frequency, f, t, gl); },
        set(h, tb, mo, f) { drv.gain.setTargetAtTime(0.14 + tb * 0.55, now(), 0.02); gt.gain.setTargetAtTime(mo, now(), 0.03); gs.gain.setTargetAtTime(1 - mo * 0.7, now(), 0.03); t2.detune.setTargetAtTime(h * 1200 * (h > 0.5 ? 1 : 0), now(), 0.03); lp.frequency.setTargetAtTime(Math.min(6500, f * 8 + 800), now(), 0.05); } };
    },
    NOISE(out) {
      const src = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), bp2 = ctx.createBiquadFilter(), g = gain(4), g2 = gain(0);
      src.buffer = noise(); src.loop = true; src.start(); bp.type = 'bandpass'; bp2.type = 'bandpass';
      src.connect(bp); bp.connect(g); g.connect(out); src.connect(bp2); bp2.connect(g2); g2.connect(out);
      let f0 = 220, h0 = 0;
      return { nodes: [src], freq(f, t, gl) { f0 = f; ramp(bp.frequency, f, t, gl); ramp(bp2.frequency, f * (1 + Math.round(h0 * 3)), t, gl); },
        set(h, tb, mo) { h0 = h; bp.Q.setTargetAtTime(1 + tb * 40, now(), 0.03); bp2.Q.setTargetAtTime(1 + tb * 40, now(), 0.03); bp2.frequency.setTargetAtTime(f0 * (1 + Math.round(h * 3)), now(), 0.03); g.gain.setTargetAtTime(3.5 + tb * 6, now(), 0.03); g2.gain.setTargetAtTime(mo * (3.5 + tb * 6), now(), 0.03); } };
    }
  };

  function ChameleonMod(id) {
    const m = new M(id, { name: 'Chameleon', sub: 'macro oscillator · eight engines', width: 400, stripe: '#6fc4a0', family: 'voice' });
    const bus = gain(1), tone = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter(), vca = gain(0), out = gain(0.6), tap = ctx.createAnalyser();
    tone.type = 'lowpass'; tone.Q.value = 0.3; shelf.type = 'highshelf'; shelf.frequency.value = 3200; shelf.gain.value = -6; tap.fftSize = 1024;
    bus.connect(tone); tone.connect(shelf); shelf.connect(vca); vca.connect(out); out.connect(tap);
    m.tap = tap; m.f0 = 110; m.last = 57; let eng = null, engName = '';
    const apply = () => eng?.set(m.v('harm'), m.v('timbre'), m.v('morph'), m.f0);
    const build = name => {
      if (name === engName) return; const old = eng, og = old?.g;
      if (og) { og.gain.setTargetAtTime(0, now(), 0.02); setTimeout(() => { old.nodes.forEach(n => { try { n.stop(); } catch (e) { /* already stopped */ } }); og.disconnect(); }, 200); }
      const g = gain(0); g.connect(bus); eng = BUILD[name](g); eng.g = g; engName = name; m.engine = name;
      eng.freq(m.f0, now(), 0); apply(); g.gain.setTargetAtTime(1, now(), 0.02);
      m.ui?.engine?.();
    };
    const drone = () => m.params.env.choice === 'DRONE';
    m.p('engine', { label: 'Engine', steps: ENGINES, def: 0, apply: v => build(ENGINES[v]) });
    m.p('harm', { label: 'Harmonics', def: 0.35, fmt: pct, apply });
    m.p('timbre', { label: 'Timbre', def: 0.4, fmt: pct, apply });
    m.p('morph', { label: 'Morph', def: 0.3, fmt: pct, apply });
    m.p('env', { label: 'Envelope', steps: ['PLUCK', 'GATE', 'DRONE'], def: 0, apply: v => { if (v === 2) vca.gain.setTargetAtTime(0.5, now(), 0.3); } });
    m.p('attack', { label: 'Attack', min: 0.002, max: 1.5, curve: 'exp', def: 0.05, fmt: secs });
    m.p('decay', { label: 'Decay', min: 0.05, max: 3, curve: 'exp', def: 0.45, fmt: secs });
    m.p('lpg', { label: 'LPG', def: 0.5, fmt: pct });
    m.p('tone', { label: 'Tone', min: 250, max: 8000, curve: 'exp', def: 0.6, fmt: v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k', apply: v => { if (drone() || !m.playing) tone.frequency.setTargetAtTime(v, now(), 0.05); } });
    m.p('glide', { label: 'Glide', min: 0, max: 0.5, def: 0, fmt: secs });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1], def: 2 / 3 });
    m.p('level', { label: 'Level', def: 0.6, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 0.9, now(), 0.03) });
    m.note = function (e) {
      const t = Math.max(e.time, now() + 0.003), f = mtof(e.midi + 12 * this.params.oct.choice); this.last = e.midi; this.f0 = f;
      eng.freq(f, t, this.v('glide')); E.at(t, apply);
      if (drone()) return;
      const env = this.params.env.choice, vel = e.vel ?? 0.8, pk = 0.55 * (0.5 + vel * 0.5), at = this.v('attack'), d = this.v('decay'), lp = this.v('lpg'), tn = this.v('tone');
      vca.gain.cancelScheduledValues(t); vca.gain.setTargetAtTime(pk, t, at / 3);
      const hold = env === 'GATE' ? Math.max(at, e.dur || 0.2) : at + 0.01;
      vca.gain.setTargetAtTime(0, t + hold, d / 3);
      // the low-pass gate: the filter opens with the note and closes as it dies, so plucks darken naturally
      tone.frequency.cancelScheduledValues(t); tone.frequency.setTargetAtTime(Math.min(8000, tn * (1 + lp * 1.5)), t, Math.max(0.003, at / 3));
      tone.frequency.setTargetAtTime(Math.max(120, tn * (1 - lp * 0.85)), t + hold, d / 2.5);
      this.playing = true; E.at(t, () => this.ui?.hit?.());
    };
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); else this.note({ ...e, midi: this.last, dur: 0.2 }); }, 'note in');
    m.inEvent('NEXT', function () { const i = ENGINES.indexOf(engName); this.params.engine.setNorm(((i + 1) % ENGINES.length) / (ENGINES.length - 1)); }, 'trigger: next engine');
    m.outAudio('OUT', out, 'the voice');
    m.layout = [{ custom: 'chameleon' }, { k: ['engine', 'harm', 'timbre', 'morph', 'env', 'attack', 'decay', 'lpg', 'tone', 'glide', 'oct', 'level'], cls: 'kgrid six' }];
    build(ENGINES[0]);
    return m;
  }
  Mods.TYPES.Chameleon = { label: 'Chameleon macro oscillator', desc: 'one voice, eight engines (VA two saws, SUPER six detuned saws, FM two operators, FORMANT vowels, WAVES wavetable sweep, CHORD four-note chords, FOLD wavefolder, NOISE tuned noise); HARMONICS, TIMBRE and MORPH mean something for each engine; a low-pass-gate envelope (PLUCK/GATE/DRONE, Attack, Decay, LPG amount, Tone); NOTE and NEXT (engine) in, OUT', prefix: 'cham', make: id => ChameleonMod(id) };

  // panel: the live waveform, and the eight engines as a strip with the chosen one lit
  UI.customs.chameleon = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, flash = 0; const buf = new Float32Array(m.tap.fftSize);
    m.ui = Object.assign(m.ui || {}, { hit: () => { flash = 1; }, engine: () => {} });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 78);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const wh = H - 22; m.tap.getFloatTimeDomainData(buf);
      let z = 0; for (let i = 1; i < buf.length / 2; i++) if (buf[i - 1] < 0 && buf[i] >= 0) { z = i; break; }
      g.strokeStyle = '#8fe0bb'; g.lineWidth = 1.4; g.beginPath();
      for (let x = 0; x < w; x++) { const v = buf[z + Math.floor(x / w * 400)] || 0, y = wh / 2 + 2 - v * (wh / 2 - 3) * 1.8; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
      const cw = (w - 8) / ENGINES.length; g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'center';
      ENGINES.forEach((n, i) => { const on = n === m.engine; g.fillStyle = on ? `rgba(143,224,187,${0.55 + flash * 0.45})` : '#ffffff12'; g.fillRect(4 + i * cw + 1, H - 16, cw - 2, 14); g.fillStyle = on ? '#08140e' : '#9fb8ad'; g.fillText(n, 4 + i * cw + cw / 2, H - 6); });
      g.textAlign = 'left'; g.fillStyle = '#dff5ea'; g.fillText(DESC[m.engine] || '', 4, 10);
      flash *= 0.85;
    });
  };
  return { ChameleonMod, ENGINES };
})();
