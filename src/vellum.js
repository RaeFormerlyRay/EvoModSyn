// vellum.js — daily-run module (2026-12-20): Vellum, a snare drum voice with four engines.
// Inspired by Shakmat's Lancer's Lash (a multi-engine snare synth: virtual analog, physical model, granular and FM, played
// with four macro knobs and per-hit randomisation; Synth Anatomy, Sep 2026) and wishlist #10, single drum voices.
// Named after the calfskin drumheads snares used to have. Four knobs do different things in each engine:
//   ANALOG  two sine bodies with a pitch drop and filtered noise for the wires (Timbre = body vs wires, Color = wire tone)
//   MODEL   a short strike rings four drumhead modes (ratios of a real membrane) plus a buzzing wire bed
//           (Timbre = where you strike: centre to edge, Color = wire tone)
//   GRAIN   a burst of tiny noise grains, scattered like a brush or a clap (Timbre = spread, Color = grain tone)
//   FM      a phase-modulated body with a click (Timbre = modulator ratio, Color = FM depth)
// Random varies every hit a little (pitch, decay, tone), so repeated snares never sound like a machine gun.
// Rae's ears come first: wire noise is low-passed (never above 7 kHz), Color stops short of fizz, there are no ringing
// metallic partials, and each hit builds a few nodes that stop by themselves (nothing runs between hits).
'use strict';
const Vellum = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const ENGINES = ['ANALOG', 'MODEL', 'GRAIN', 'FM'];
  const MODES = [1, 1.594, 2.136, 2.296]; // the first membrane modes of a struck drumhead (Bessel zeros)
  const DRUMS = ['SD', 'CP', 'RS', 'LT', 'HT', 'BD', 'ANY'];

  // a removed Vellum gives the drum machine its drum back (the AI mutes the drum Vellum takes over)
  const live = new Set(), I = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CB', 'CY'];
  E.on('modules', d => { if (d?.type !== 'remove') return; for (const m of [...live]) if (m.disposed || !E.mods[m.id]) { live.delete(m); const D = E.mods.drums, k = I.indexOf(m.params.from.choice); if (m.took && D?.mute && k >= 0) { D.mute[k] = false; D.ui?.renderGrid?.(); } } });
  function VellumMod(id) {
    const m = new M(id, { name: 'Vellum', sub: 'snare voice · four engines', width: 360, stripe: '#d9c9a8', family: 'voice' });
    const out = ctx.createGain(), tone = ctx.createBiquadFilter(), tap = ctx.createAnalyser();
    tone.type = 'lowpass'; tone.frequency.value = 7000; tone.Q.value = 0.5; tone.connect(out); out.gain.value = 0.8; tap.fftSize = 512; out.connect(tap);
    m.tap = tap; m.hits = 0; m.last = null; live.add(m);
    m.p('engine', { label: 'Engine', steps: ENGINES, def: 0 });
    m.p('pitch', { label: 'Pitch', min: 120, max: 340, curve: 'exp', def: 0.45, fmt: v => Math.round(v) + 'Hz' });
    m.p('decay', { label: 'Decay', min: 0.06, max: 0.6, curve: 'exp', def: 0.4, fmt: v => Math.round(v * 1000) + 'ms' });
    m.p('timbre', { label: 'Timbre', def: 0.5, fmt: pct });
    m.p('color', { label: 'Color', def: 0.45, fmt: pct });
    m.p('random', { label: 'Random', def: 0.2, fmt: pct });
    m.p('from', { label: 'Plays', steps: DRUMS, def: 0, small: true });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 1.1, now(), 0.03) });
    const noise = (t, stop) => { const s = ctx.createBufferSource(); s.buffer = E.noise; s.loop = true; s.start(t, Math.random() * 1.5); s.stop(stop); return s; };
    const vca = (t, peak, dec, att = 0.0015) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); return g; };
    const bp = (f, q) => { const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; return b; };
    m.hit = function (t, vel = 0.8) {
      const T = Math.max(t, now() + 0.002), r = this.v('random'), j = a => 1 + (Math.random() * 2 - 1) * r * a;
      const f = this.v('pitch') * j(0.06), d = this.v('decay') * j(0.2), tb = clamp(this.v('timbre') * j(0.25)), co = clamp(this.v('color') * j(0.2)), eng = this.params.engine.choice;
      const v = 0.35 + vel * 0.65, end = T + d * 2.5 + 0.05, wireHz = 1500 + co * 4200 * (0.6 + vel * 0.4); // wires get brighter with harder hits, capped below fizz
      tone.frequency.setTargetAtTime(3500 + co * 3500, T, 0.01);
      const wires = (peak, dec, hz = wireHz) => { const n = noise(T, end), h = ctx.createBiquadFilter(), l = ctx.createBiquadFilter(), g = vca(T, peak, dec); h.type = 'highpass'; h.frequency.value = 700; l.type = 'lowpass'; l.frequency.value = hz; n.connect(h); h.connect(l); l.connect(g); g.connect(tone); };
      if (eng === 'ANALOG') {
        [[1, 0.9], [1.62, 0.45]].forEach(([k, a]) => { const o = ctx.createOscillator(), g = vca(T, a * v * (1 - tb * 0.6), d * 0.55); o.frequency.setValueAtTime(f * k * 1.6, T); o.frequency.exponentialRampToValueAtTime(f * k, T + 0.02); o.connect(g); g.connect(tone); o.start(T); o.stop(end); });
        wires(v * (0.25 + tb * 0.6), d * 0.8);
      } else if (eng === 'MODEL') {
        // a 3 ms noise strike rings the drumhead modes; striking near the edge (Timbre up) favours the upper modes
        const n = noise(T, T + 0.01), sg = vca(T, 1.2 * v, 0.004, 0.0005); n.connect(sg);
        MODES.forEach((k, i) => { const b = bp(f * k, 8 + (1 - tb) * 10 + d * 30), g = ctx.createGain(); g.gain.value = (i === 0 ? 1 - tb * 0.6 : 0.35 + tb * 0.4) * 2.2; sg.connect(b); b.connect(g); g.connect(tone); });
        // the wires buzz a little after the head moves
        const wn = noise(T, end), wg = ctx.createGain(), l = ctx.createBiquadFilter(), h = ctx.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 900; l.type = 'lowpass'; l.frequency.value = wireHz;
        wg.gain.setValueAtTime(0, T); wg.gain.linearRampToValueAtTime(0.45 * v, T + 0.006); wg.gain.exponentialRampToValueAtTime(0.0001, T + d * 0.9);
        wn.connect(h); h.connect(l); l.connect(wg); wg.connect(tone);
      } else if (eng === 'GRAIN') {
        const k = 5 + Math.round(tb * 9), spread = 0.008 + tb * 0.05;
        for (let i = 0; i < k; i++) { const at = T + (i === 0 ? 0 : Math.random() * spread), n = noise(at, at + 0.05), b = bp(900 + co * 2600 * (0.7 + Math.random() * 0.6), 1.2), g = vca(at, v * (i === 0 ? 0.8 : 0.45) * (1 - i / (k * 1.6)), 0.012 + Math.random() * 0.02, 0.0008); n.connect(b); b.connect(g); g.connect(tone); }
        wires(v * 0.35, d * 0.7, wireHz * 0.9);
      } else { // FM
        const c = ctx.createOscillator(), mo = ctx.createOscillator(), mg = ctx.createGain(), g = vca(T, v * 0.85, d * 0.5), ratio = 1.4 + tb * 2.1;
        c.frequency.setValueAtTime(f * 1.4, T); c.frequency.exponentialRampToValueAtTime(f, T + 0.025); mo.frequency.setValueAtTime(f * ratio, T);
        mg.gain.setValueAtTime(f * (0.5 + co * 3), T); mg.gain.exponentialRampToValueAtTime(f * 0.05 + 1, T + d * 0.35);
        mo.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(tone); c.start(T); mo.start(T); c.stop(end); mo.stop(end);
        const n = noise(T, T + 0.02), cg = vca(T, v * 0.5, 0.006, 0.0005), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200; n.connect(hp); hp.connect(cg); cg.connect(tone);
        wires(v * 0.3 * co, d * 0.6);
      }
      this.hits++; this.last = { t: T, f, d, tb, co, eng, v };
      E.at(T, () => this.ui?.flash?.());
    };
    m.inEvent('TRIG', function (e) { const want = this.params.from.choice; if (want !== 'ANY' && e.inst && e.inst !== want) return; this.hit(e.time ?? now(), e.vel ?? 0.8); }, 'trigger (a drum-named trigger plays only if it names the drum chosen in Plays)');
    m.inEvent('ACC', function (e) { this.hit(e.time ?? now(), 1); }, 'accent: a full-strength hit');
    m.outAudio('OUT', out, 'the snare');
    m.layout = [{ custom: 'vellum' }, { k: ['engine', 'pitch', 'decay', 'timbre', 'color', 'random', 'from', 'level'], cls: 'kgrid four' }];
    return m;
  }
  Mods.TYPES.Vellum = { label: 'Vellum snare voice', desc: 'a snare drum with four engines and four knobs that change meaning per engine: ANALOG (sine bodies + noise wires; Timbre body vs wires), MODEL (a strike rings four drumhead modes plus buzzing wires; Timbre = where you strike), GRAIN (a scatter of tiny noise grains, brush or clap-like; Timbre = spread) and FM (phase-modulated body; Timbre = ratio, Color = depth). Pitch 120-340 Hz, Decay, Color (wire tone, capped below fizz), Random (each hit varies a little). Plays picks which drum a drum-named trigger (drums.HITS, Scrawl ALL, Prime ALL) must name, or ANY. In: TRIG, ACC. Out: OUT', prefix: 'vellum', make: id => VellumMod(id) };

  // panel: a drumhead seen from above, rippling on each hit with the engine's character, and the last hit's numbers
  UI.customs.vellum = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, glow = 0, seed = 0;
    m.ui = Object.assign(m.ui || {}, { flash: () => { glow = 1; seed = Math.random() * 10; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 72);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const ox = 40, oy = 38, R = 28, L = m.last, eng = m.params.engine.choice;
      g.strokeStyle = '#d9c9a855'; g.lineWidth = 1; g.beginPath(); g.arc(ox, oy, R + 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(217,201,168,${0.08 + glow * 0.25})`; g.beginPath(); g.arc(ox, oy, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(250,238,210,${0.25 + glow * 0.7})`; g.lineWidth = 1.2;
      if (eng === 'MODEL') for (let k = 1; k <= 3; k++) { g.beginPath(); g.arc(ox, oy, R * (k / 3.2) * (1 + glow * 0.08), 0, Math.PI * 2); g.stroke(); }
      else if (eng === 'GRAIN') for (let k = 0; k < 14; k++) { const a = (k * 2.39 + seed) % (Math.PI * 2), rr = R * ((k * 0.37 + seed) % 1); g.fillStyle = `rgba(250,238,210,${0.15 + glow * 0.7})`; g.fillRect(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr, 2, 2); }
      else { g.beginPath(); for (let a = 0; a <= 64; a++) { const th = a / 64 * Math.PI * 2, rr = R * 0.6 * (1 + glow * 0.25 * Math.sin(th * (eng === 'FM' ? 5 : 2) + seed)); a ? g.lineTo(ox + Math.cos(th) * rr, oy + Math.sin(th) * rr) : g.moveTo(ox + Math.cos(th) * rr, oy + Math.sin(th) * rr); } g.closePath(); g.stroke(); }
      // wires: a row of short lines under the head, brighter with Color
      g.strokeStyle = `rgba(250,238,210,${0.12 + m.v('color') * 0.3 + glow * 0.4})`; g.lineWidth = 1;
      for (let k = 0; k < 8; k++) { const x = ox - 18 + k * 5; g.beginPath(); g.moveTo(x, oy + R + 4); g.lineTo(x + 3 * (glow > 0.2 ? Math.random() - 0.5 : 0), H - 2); g.stroke(); }
      g.fillStyle = '#f6ecd6'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${eng} · ${Math.round(m.v('pitch'))} Hz · ${Math.round(m.v('decay') * 1000)} ms`, 82, 16);
      g.fillStyle = '#f6ecd699'; g.fillText(`plays ${m.params.from.choice} · hits ${m.hits}`, 82, 32);
      if (L) g.fillText(`last ${Math.round(L.f)} Hz · vel ${Math.round(L.v * 100)}%`, 82, 48);
      glow *= 0.86;
    });
  };
  return { VellumMod, ENGINES };
})();
