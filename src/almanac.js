// almanac.js — daily-run module (2026-12-24): Almanac, a very slow modulator, inspired by Olivia Artz Modular's
// Patience (a "lowest frequency oscillator" whose cycle runs from seconds to decades, launched on Kickstarter).
// Inside a browser session decades make no sense, so Almanac spans what a set can feel: seconds, minutes and hours.
// Output A takes Length × Unit for one cycle. B and C turn slower, by the golden ratio and its square, so the three never
// line up the same way twice in a set. D is the weather: a smooth random drift that picks a new target eight times a cycle.
// TURN fires each time A starts a new cycle (a "new season"), so it can change a pattern or start a fill.
// Shapes: SINE, TRI, RISE (slow ramp up, quick fall), FALL. Phase sets where the cycle starts; Hold stops time.
// It runs on the audio clock, costs four constant sources and one small update a tick, and nothing at audio rate.
'use strict';
const Almanac = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const UNITS = ['SEC', 'MIN', 'HOUR'], USEC = [1, 60, 3600], SHAPES = ['SINE', 'TRI', 'RISE', 'FALL'];
  const PHI = 1.6180339887, RATIO = [1, PHI, PHI * PHI];
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
  const fmtT = s => s < 90 ? Math.round(s) + 's' : s < 5400 ? (s / 60).toFixed(s < 600 ? 1 : 0) + 'm' : (s / 3600).toFixed(1) + 'h';
  const wave = (p, s) => s === 'TRI' ? 1 - Math.abs(2 * p - 1) : s === 'RISE' ? (p < 0.9 ? p / 0.9 : (1 - p) / 0.1) : s === 'FALL' ? (p < 0.1 ? p / 0.1 : 1 - (p - 0.1) / 0.9) : 0.5 - 0.5 * Math.cos(2 * Math.PI * p);

  function AlmanacMod(id) {
    const m = new M(id, { name: 'Almanac', sub: 'seconds-to-hours modulator', width: 360, stripe: '#c9b27a', family: 'mod' });
    const cvs = [0, 1, 2, 3].map(() => { const c = ctx.createConstantSource(); c.offset.value = 0; c.start(); return c; });
    m.elapsed = 0; m.last = null; m.turns = 0; m.val = [0, 0, 0, 0]; m.wx = { from: 0.5, to: 0.5, k: -1 };
    m.p('unit', { label: 'Unit', steps: UNITS, def: 0.5 });
    m.p('len', { label: 'Length', min: 1, max: 60, def: 0.12, fmt: v => Math.round(v) + ' ' + ({ SEC: 's', MIN: 'min', HOUR: 'h' }[m.params?.unit?.choice || 'MIN']) });
    m.p('shape', { label: 'Shape', steps: SHAPES, def: 0 });
    m.p('phase', { label: 'Phase', def: 0, fmt: v => Math.round(v * 100) + '%' });
    m.p('depth', { label: 'Depth', def: 1, fmt: v => Math.round(v * 100) + '%' });
    m.p('hold', { label: 'Hold', steps: ['OFF', 'ON'], def: 0, small: true });
    m.period = () => Math.max(1, Math.round(m.v('len')) * USEC[m.v('unit')]);
    m.phaseOf = k => { const p = (m.elapsed / (m.period() * RATIO[k]) + m.v('phase')) % 1; return p < 0 ? p + 1 : p; };
    // the weather: a smooth drift between random targets, a new one every eighth of a cycle
    const weather = () => {
      const seg = m.elapsed / (m.period() / 8), k = Math.floor(seg), f = seg - k;
      if (k !== m.wx.k) { m.wx = { from: m.wx.k < 0 ? 0.5 : m.wx.to, to: clamp(m.wx.to + (Math.random() - 0.5) * 0.7, 0.05, 0.95), k }; }
      const s = f * f * (3 - 2 * f); return m.wx.from + (m.wx.to - m.wx.from) * s;
    };
    m.tick = function (t) {
      const n = now(); if (this.last == null) this.last = n;
      const dt = Math.min(1, Math.max(0, n - this.last)); this.last = n;
      if (this.params.hold.choice === 'OFF') this.elapsed += dt;
      const before = this.turns; this.turns = Math.floor(this.elapsed / this.period() + this.v('phase'));
      if (this.turns > before && before >= 0 && this.elapsed > 0.5) { this.emit('TURN', { kind: 'trig', time: Math.max(t || n, n) + 0.01, vel: 0.9 }); this.ui?.turn?.(); }
      const d = this.v('depth'), sh = this.params.shape.choice;
      for (let k = 0; k < 3; k++) this.val[k] = wave(this.phaseOf(k), sh);
      this.val[3] = weather();
      cvs.forEach((c, k) => { const v = this.val[k] * d; if (Math.abs(v - (c._v ?? -1)) > 1e-4) { c._v = v; c.offset.setTargetAtTime(v, n, 0.08); } });
    };
    m.inEvent('RST', function () { this.elapsed = 0; this.turns = 0; this.wx = { from: 0.5, to: 0.5, k: -1 }; this.ui?.turn?.(); }, 'back to the start of the cycle');
    ['A', 'B', 'C', 'D'].forEach((n, k) => m.outAudio(n, cvs[k], ['the main slow cycle (0..1), one turn per Length', 'a slower cycle, ×1.618 of A', 'slower still, ×2.618 of A', 'the weather: a smooth random drift, a new target eight times a cycle'][k] + ': patch into a knob\'s modulation input', true));
    m.outEvent('TURN', 'a trigger each time A starts a new cycle');
    m.dispose = () => cvs.forEach(c => { try { c.stop(); c.disconnect(); } catch (e) { /* gone */ } });
    m.layout = [{ custom: 'almanac' }, { k: ['unit', 'len', 'shape', 'phase', 'depth', 'hold'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Almanac = { label: 'Almanac slow modulator', desc: 'a very slow modulator: output A takes Length (1-60) × Unit (SEC, MIN, HOUR) for one cycle; B and C turn slower by the golden ratio (×1.618, ×2.618) so they never line up the same way twice; D is the weather, a smooth random drift with a new target eight times a cycle. Shape SINE TRI RISE FALL, Phase (where it starts), Depth, Hold (stops time). TURN fires at every new cycle of A. Patch A-D into knobs so a set changes over minutes, not bars', prefix: 'alm', make: id => AlmanacMod(id) };

  // panel: an almanac wheel — four rings (A, B, C, weather) with a hand on each, the season of A, and time to the next turn
  UI.customs.almanac = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, flash = 0; const H = 110;
    m.ui = Object.assign(m.ui || {}, { turn: () => { flash = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const ox = 58, oy = H / 2 + 4, R = [44, 35, 26];
      g.lineWidth = 1;
      for (let s = 0; s < 4; s++) { g.strokeStyle = '#ffffff22'; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(s * Math.PI / 2 - Math.PI / 2) * 50, oy + Math.sin(s * Math.PI / 2 - Math.PI / 2) * 50); g.stroke(); }
      R.forEach((r, k) => {
        const p = m.phaseOf(k), a = p * Math.PI * 2 - Math.PI / 2;
        g.strokeStyle = k ? '#c9b27a55' : '#c9b27aaa'; g.lineWidth = k ? 1 : 1.6; g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = k ? '#e8d8b066' : '#f5e6c0'; g.lineWidth = k ? 2 : 3; g.beginPath(); g.arc(ox, oy, r, -Math.PI / 2, a); g.stroke();
        g.fillStyle = k ? '#e8d8b0' : '#fff3d6'; g.beginPath(); g.arc(ox + Math.cos(a) * r, oy + Math.sin(a) * r, k ? 2.5 : 4, 0, 7); g.fill();
      });
      const wv = m.val[3] || 0; g.fillStyle = `rgba(150,190,230,${0.25 + wv * 0.6})`; g.beginPath(); g.arc(ox, oy, 6 + wv * 10, 0, 7); g.fill();
      if (flash > 0.03) { g.strokeStyle = `rgba(255,240,200,${flash})`; g.lineWidth = 2; g.beginPath(); g.arc(ox, oy, 49, 0, 7); g.stroke(); flash *= 0.94; }
      const P = m.period(), p = m.phaseOf(0), left = (1 - p) * P;
      g.fillStyle = '#f5ecd6'; g.font = '10px "JetBrains Mono", monospace';
      const x = 120;
      g.fillText(`cycle ${fmtT(P)} · ${m.params.shape.choice}`, x, 22);
      g.fillText(`${SEASONS[Math.floor(p * 4) % 4]}, ${Math.round(p * 100)}%`, x, 38);
      g.fillText(`next turn in ${fmtT(left)}`, x, 54);
      g.fillText(`turns so far: ${Math.max(0, m.turns)}`, x, 70);
      ['A', 'B', 'C', 'D'].forEach((n, k) => { const v = (m.val[k] || 0) * m.v('depth'); g.fillStyle = '#ffffff14'; g.fillRect(x + k * 34, 80, 26, 6); g.fillStyle = k === 3 ? '#96bee6' : '#c9b27a'; g.fillRect(x + k * 34, 80, 26 * v, 6); g.fillStyle = '#f5ecd6aa'; g.fillText(n, x + k * 34, 100); });
      if (m.params.hold.choice === 'ON') { g.fillStyle = '#ffd27a'; g.fillText('HELD', w - 40, 14); }
    });
  };
  return { AlmanacMod, UNITS, SHAPES };
})();
