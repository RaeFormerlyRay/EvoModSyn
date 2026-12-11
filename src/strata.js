// strata.js — daily-run module (2026-12-10): Strata, a four-filter bank with a morphing scanner, inspired by Vostok
// Instruments' Atlas (four multimode filters that run alone, chained, or as a bank swept by an interpolating scanner;
// read about via the Gearnews "Midweek Modular" column on ModWiggler day). Four filters sit Spread apart around Freq.
// SCAN glides the output from one filter to the next, with Width blending neighbours, so a sound can be walked from a
// dark low band up through the mids like a slow wah or a vowel. In PARALLEL each filter hears the input; in CHAIN each
// one feeds the next and SCAN picks how deep into the chain you listen. Motion sweeps SCAN by itself over 1 to 16 bars.
// There is no ping input, and Resonance stops well short of self-oscillation: no ringing, bell-like tones.
'use strict';
const Strata = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const TYPES = { LP: ['lowpass', 'lowpass', 'lowpass', 'lowpass'], BP: ['bandpass', 'bandpass', 'bandpass', 'bandpass'], HP: ['highpass', 'highpass', 'highpass', 'highpass'], MIX: ['lowpass', 'bandpass', 'bandpass', 'highpass'] };
  const MOTION = ['OFF', '1', '2', '4', '8', '16'];

  function StrataMod(id) {
    const m = new M(id, { name: 'Strata', sub: 'four-filter bank · morphing scan', width: 360, stripe: '#8fb0e0', family: 'fx' });
    const inp = gain(1), dry = gain(0), wet = gain(1), out = gain(0.8), tap = ctx.createAnalyser(); tap.fftSize = 512;
    const F = [0, 1, 2, 3].map(() => { const f = ctx.createBiquadFilter(); f.Q.value = 2; return f; }), G = F.map(() => gain(0));
    G.forEach(g => g.connect(wet)); wet.connect(out); inp.connect(dry); dry.connect(out); out.connect(tap);
    let wiring = '';
    const wire = () => {
      const w = m.params.route?.choice || 'PARALLEL'; if (w === wiring) return; wiring = w;
      try { inp.disconnect(); } catch (e) { /* none yet */ } F.forEach(f => { try { f.disconnect(); } catch (e) { /* none yet */ } });
      inp.connect(dry);
      F.forEach((f, i) => { f.connect(G[i]); if (w === 'CHAIN') { if (i < 3) f.connect(F[i + 1]); } else inp.connect(f); });
      if (w === 'CHAIN') inp.connect(F[0]);
    };
    m.tap = tap; m.F = F; m.scanAt = 0; m.ph = 0; m.lastT = 0; m.g = [1, 0, 0, 0];
    // the four filter frequencies: Spread apart, centred on Freq
    const tune = () => { if (!m.params.spread) return; const f0 = m.v('freq'), sp = m.v('spread'), ty = TYPES[m.params.type.choice];
      F.forEach((f, i) => { f.type = ty[i]; f.frequency.setTargetAtTime(clamp(f0 * Math.pow(sp, i - 1.5), 40, 12000), now(), 0.03); }); };
    const reso = () => { if (!m.params.res) return; const q = m.v('res'); F.forEach(f => f.Q.setTargetAtTime(f.type === 'bandpass' ? q * 1.4 + 0.6 : q, now(), 0.05)); };
    // scan position (0..3, plus the Motion sweep) → a gain per filter, neighbours blended by Width, equal power
    const scan = t => {
      if (!m.params.width) return; const w = 0.35 + m.v('width') * 1.65, mot = m.params.motion.choice;
      const s = mot === 'OFF' ? m.v('scan') * 3 : clamp(m.v('scan') * 3 + (Math.abs(((m.ph % 1) + 1) % 1 * 2 - 1) * 2 - 1) * 1.5 * m.v('depth'), 0, 3);
      m.scanAt = s; let raw = F.map((_, i) => Math.max(0, 1 - Math.abs(s - i) / w)), sum = Math.sqrt(raw.reduce((a, b) => a + b * b, 0)) || 1;
      m.g = raw.map(x => x / sum); m.g.forEach((g, i) => G[i].gain.setTargetAtTime(g * (wiring === 'CHAIN' ? 1 + i * 0.25 : 1), t ?? now(), 0.04));
    };
    m.p('route', { label: 'Route', steps: ['PARALLEL', 'CHAIN'], def: 0, apply: () => { wire(); scan(); } });
    m.p('type', { label: 'Type', steps: Object.keys(TYPES), def: 1, apply: () => { tune(); reso(); } });
    m.p('freq', { label: 'Freq', min: 80, max: 5000, curve: 'exp', def: 0.45, fmt: hz, apply: tune });
    m.p('spread', { label: 'Spread', min: 1.15, max: 3, def: 0.45, fmt: v => '×' + v.toFixed(2), apply: tune });
    m.p('res', { label: 'Resonance', min: 0.5, max: 7, def: 0.25, fmt: v => 'Q ' + v.toFixed(1), apply: reso });
    m.p('scan', { label: 'Scan', def: 0.3, fmt: v => (v * 3 + 1).toFixed(1), apply: () => scan() });
    m.p('width', { label: 'Width', def: 0.35, fmt: pct, apply: () => scan() });
    m.p('motion', { label: 'Motion', steps: MOTION, def: 0, fmt: v => v === 0 ? 'OFF' : MOTION[v] + ' bar' });
    m.p('depth', { label: 'Depth', def: 0.6, fmt: pct, apply: () => scan() });
    m.p('follow', { label: 'Follow', steps: ['OFF', 'SONG'], def: 0, small: true });
    m.p('mix', { label: 'Mix', def: 1, fmt: pct, apply: v => { dry.gain.setTargetAtTime(Math.cos(v * Math.PI / 2), now(), 0.03); wet.gain.setTargetAtTime(Math.sin(v * Math.PI / 2) * 1.3, now(), 0.03); } });
    m.p('level', { label: 'Level', def: 0.65, fmt: pct, apply: v => out.gain.setTargetAtTime(v * 1.2, now(), 0.03) });
    // Motion: a triangle sweep of SCAN over N bars, worked out at control rate (no extra audio nodes)
    m.tick = function (t0) {
      const mot = this.params.motion.choice, dt = Math.min(0.2, t0 - (this.lastT || t0)); this.lastT = t0;
      // Follow SONG: each new song section moves the scan to its own band (verses low, choruses high, breaks between)
      if (this.params.follow.choice === 'SONG' && typeof Song !== 'undefined' && Song.on && Song.cur !== this.sec) {
        const first = this.sec === undefined; this.sec = Song.cur; const role = Song.sections?.[Song.cur]?.role || '';
        if (!first || role) { const [lo, hi] = /chorus|drop|peak|final/.test(role) ? [0.65, 1] : /verse|intro/.test(role) ? [0.05, 0.4] : [0.35, 0.7];
          this.params.scan.setNorm(lo + Math.random() * (hi - lo)); scan(t0 + 0.05); }
      }
      if (mot === 'OFF') return;
      this.ph += dt * (E.bpm / 60) / (4 * +mot); scan(t0 + 0.05);
    };
    m.inAudio('IN', inp, 'audio in');
    m.inEvent('RST', function () { this.ph = 0; }, 'restart the Motion sweep');
    m.outAudio('OUT', out, 'the filter bank');
    m.layout = [{ custom: 'strata' }, { k: ['route', 'type', 'freq', 'spread', 'res', 'scan', 'width', 'motion', 'depth', 'follow', 'mix', 'level'], cls: 'kgrid six' }];
    wire(); tune(); reso(); scan();
    return m;
  }
  Mods.TYPES.Strata = { label: 'Strata filter bank', desc: 'four filters Spread apart around Freq (Type LP, BP, HP or MIX: low, two bands, high), in PARALLEL or as a CHAIN; SCAN morphs the output from one filter to the next with Width blending neighbours, so a sound walks through the bands like a slow wah or vowel; Motion sweeps Scan over 1-16 bars (Depth); Follow SONG moves Scan to a new band on every song section (verses low, choruses high); Resonance stays below ringing; Mix, Level; IN, RST, OUT', prefix: 'strata', make: id => StrataMod(id) };

  // panel: the four filter curves, each as bright as its share of the output, and the scan position as a marker
  UI.customs.strata = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, fr = null, mag = null, ph = null; const NP = 96;
    UI.anim(() => {
      if (!cx) { cx = UI.fitCanvas(c, 84); fr = new Float32Array(NP); mag = new Float32Array(NP); ph = new Float32Array(NP); for (let i = 0; i < NP; i++) fr[i] = 40 * Math.pow(12000 / 40, i / (NP - 1)); }
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const cols = ['#7fa8e8', '#9fd0c0', '#e0c27f', '#e09fb8'];
      m.F.forEach((f, k) => {
        f.getFrequencyResponse(fr, mag, ph); g.strokeStyle = cols[k]; g.globalAlpha = 0.25 + (m.g[k] || 0) * 0.75; g.lineWidth = 1 + (m.g[k] || 0) * 1.5; g.beginPath();
        for (let i = 0; i < NP; i++) { const db = 20 * Math.log10(Math.max(1e-4, mag[i])), y = H * 0.5 - clamp(db, -36, 18) / 54 * (H - 18) + 2, x = i / (NP - 1) * w; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      });
      g.globalAlpha = 1; const sx = 6 + m.scanAt / 3 * (w - 12);
      g.fillStyle = '#ffffff22'; g.fillRect(6, H - 8, w - 12, 3); g.fillStyle = '#dfe9ff'; g.fillRect(sx - 3, H - 10, 6, 7);
      g.font = '10px "JetBrains Mono", monospace'; g.fillText(`${m.params.route.choice} · ${m.params.type.choice} · scan ${(m.scanAt + 1).toFixed(1)}`, 4, 10);
    });
  };
  return { StrataMod };
})();
