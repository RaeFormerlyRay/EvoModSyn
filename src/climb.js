// climb.js — daily-run feature (2026-12-14, from the features list "Accumulator on anything", after Stride's per-stage
// accumulator): Climb, a slow staircase. Every 1, 2, 4 or 8 bars its CV takes one more step (2-8 steps), then starts
// again (UP), comes back down (UPDOWN) or falls (DOWN); Glide smooths the steps. Patch CV into any knob's modulation
// input and a filter, a decay or a send climbs over a phrase and resets on the next one. Control rate only, no audio.
'use strict';
const Climb = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const EVERY = ['1', '2', '4', '8'];
  function ClimbMod(id) {
    const m = new M(id, { name: 'Climb', sub: 'slow staircase CV', width: 296, stripe: '#e8c45a', family: 'mod' });
    const cv = ctx.createConstantSource(); cv.offset.value = 0; cv.start();
    m.k = 0; m.dir = 1; m.pos = -1; m.val = 0;
    m.p('every', { label: 'Every', steps: EVERY, def: 1 / 3 });
    m.p('steps', { label: 'Steps', steps: [2, 3, 4, 5, 6, 8], def: 0.4 });
    m.p('shape', { label: 'Shape', steps: ['UP', 'UPDOWN', 'DOWN'], def: 0 });
    m.p('glide', { label: 'Glide', def: 0.3, fmt: v => Math.round(v * 100) + '%' });
    m.p('reset', { label: 'Restart', steps: ['FREE', 'SECTION'], def: 0 });
    const level = () => { const n = m.params.steps.choice, s = m.params.shape.choice; const x = m.k / (n - 1); return s === 'DOWN' ? 1 - x : x; };
    m.advance = function (t) {
      const n = this.params.steps.choice, s = this.params.shape.choice;
      if (s === 'UPDOWN') { if (this.k + this.dir > n - 1 || this.k + this.dir < 0) this.dir = -this.dir; this.k = clamp(this.k + this.dir, 0, n - 1); }
      else this.k = (this.k + 1) % n;
      if (this.k < 0) this.k = 0;
      this.val = level(); const gl = this.v('glide') * 60 / E.bpm * 4 * +this.params.every.choice * 0.25;
      cv.offset.cancelScheduledValues(t); cv.offset.setTargetAtTime(this.val, t, Math.max(0.005, gl / 3));
      this.emit('STEP', { kind: 'trig', time: t, vel: 0.8 }); if (this.k === 0) this.emit('TOP', { kind: 'trig', time: t, vel: 0.9 });
      E.at(t, () => this.ui?.hit?.());
    };
    m.inEvent('CLK', function (e) {
      // Restart SECTION: every new song section climbs again from the first step
      if (this.params.reset.choice === 'SECTION' && typeof Song !== 'undefined' && Song.on && Song.cur !== this.sec) { const first = this.sec === undefined; this.sec = Song.cur; if (!first) { this.k = -1; this.dir = 1; } }
      this.pos = e.step ?? (this.pos + 1); const per = 16 * +this.params.every.choice; if ((this.pos > 0 && this.pos % per === 0) || this.k < 0) this.advance(e.time); }, 'clock in (16ths)');
    m.inEvent('RST', function (e) { this.k = 0; this.dir = 1; this.val = level(); cv.offset.setTargetAtTime(this.val, Math.max(e?.time ?? now(), now()), 0.01); }, 'back to the first step');
    m.outAudio('CV', cv, 'the staircase (0..1): patch into a knob\'s modulation input', true);
    m.outEvent('STEP', 'a trigger on every step'); m.outEvent('TOP', 'a trigger when the climb starts again');
    m.layout = [{ custom: 'climb' }, { k: ['every', 'steps', 'shape', 'glide', 'reset'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Climb = { label: 'Climb staircase CV', desc: 'a slow staircase: every 1/2/4/8 bars (Every) the CV takes one of Steps steps, then starts again (UP), turns round (UPDOWN) or falls (DOWN); Glide smooths it; Restart SECTION starts the climb again at each song section. Patch CV into any knob\'s modulation input so it climbs over a phrase. Outs CV, STEP, TOP', prefix: 'climb', make: id => ClimbMod(id) };
  UI.customs.climb = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, glow = 0; m.ui = Object.assign(m.ui || {}, { hit: () => { glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 50);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const n = m.params.steps.choice, s = m.params.shape.choice, cw = (w - 8) / n;
      for (let i = 0; i < n; i++) { const x = i / (n - 1), v = s === 'DOWN' ? 1 - x : x, bh = 4 + v * (H - 20); g.fillStyle = i === m.k ? `rgba(255,235,160,${0.7 + glow * 0.3})` : '#e8c45a77'; g.fillRect(4 + i * cw + 1, H - 2 - bh, cw - 2, bh); }
      g.fillStyle = '#fbf1d0'; g.font = '10px "JetBrains Mono", monospace'; g.fillText(`${s} · ${n} steps · every ${m.params.every.choice} bar`, 4, 10);
      glow *= 0.9;
    });
  };
  return { ClimbMod };
})();
