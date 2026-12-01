// lattice.js — daily-run module (2026-12-01): Lattice, a 4×4 matrix mixer (wishlist item 13, a Superbooth trend in
// the spirit of the Acid Rain Trellis and Feedback Modules' The Matrix). Every input reaches every output through its
// own crosspoint level, from −1 (inverted) through 0 (off) to +1, so two voices can blend, trade places or cancel. Inputs
// 3 and 4 carry a short delay (Loop) so an output can be patched straight back into them: that is the classic
// feedback patch, and each output's soft clipper and Tone low-pass keep it from running away or screaming.
'use strict';
const Lattice = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.03) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const pm = v => (v >= 0 ? '+' : '') + Math.round(v * 100) + '%';
  const SOFT = (() => { const n = 2048, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 1.4) / Math.tanh(1.4); } return c; })();

  function LatticeMod(id) {
    const m = new M(id, { name: 'Lattice', sub: '4×4 matrix mixer · blend · swap · feedback', width: 420, stripe: '#d0d4dc' });
    m.family = 'fx';
    // inputs: a gain, then a delay (tiny on 1-2, the Loop time on 3-4, so feedback patches into 3-4 work)
    const ins = [0, 1, 2, 3].map(i => { const g = gain(1), d = ctx.createDelay(1); d.delayTime.value = i < 2 ? 0.0 : 0.01; g.connect(d); return { g, d }; });
    // outputs: sum → drive → soft clip → DC block → tone → level, with a meter tap each
    const outs = [0, 1, 2, 3].map(() => {
      const sum = gain(1), drv = gain(1), ws = ctx.createWaveShaper(), dc = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), lv = gain(1), tap = ctx.createAnalyser();
      ws.curve = SOFT; dc.type = 'highpass'; dc.frequency.value = 20; lp.type = 'lowpass'; lp.Q.value = 0.5; tap.fftSize = 256;
      sum.connect(drv); drv.connect(ws); ws.connect(dc); dc.connect(lp); lp.connect(lv); lv.connect(tap);
      return { sum, drv, lp, lv, tap };
    });
    m.taps = outs.map(o => o.tap);
    const X = ins.map(({ d }) => outs.map(o => { const g = gain(0); d.connect(g); g.connect(o.sum); return g; }));
    for (let i = 1; i <= 4; i++) for (let o = 1; o <= 4; o++)
      m.p(`x${i}${o}`, { label: `${i}→${o}`, min: -1, max: 1, def: i === o ? 1 : 0.5, fmt: pm, small: true, apply: v => smooth(X[i - 1][o - 1].gain, v) });
    m.p('loop', { label: 'Loop', min: 0.003, max: 0.3, curve: 'exp', def: 0.25, fmt: v => v < 0.1 ? (v * 1000).toFixed(1) + 'ms' : Math.round(v * 1000) + 'ms', apply: v => { smooth(ins[2].d.delayTime, v, 0.05); smooth(ins[3].d.delayTime, v * 1.37 % 0.3 + 0.003, 0.05); } });
    m.p('drive', { label: 'Drive', min: 0.5, max: 3, curve: 'exp', def: 0.3, fmt: v => v.toFixed(1) + '×', apply: v => outs.forEach(o => smooth(o.drv.gain, v)) });
    m.p('tone', { label: 'Tone', min: 500, max: 9000, curve: 'exp', def: 0.8, fmt: hz, apply: v => outs.forEach(o => smooth(o.lp.frequency, v)) });
    m.p('level', { label: 'Level', def: 0.75, fmt: v => Math.round(v * 100) + '%', apply: v => outs.forEach(o => smooth(o.lv.gain, v * 0.95 / Math.max(0.6, m.v('drive') ** 0.5))) });
    for (let i = 1; i <= 4; i++) m.inAudio('IN' + i, ins[i - 1].g, i > 2 ? `input ${i} (delayed by Loop: patch an output back here for feedback)` : `input ${i}`);
    for (let o = 1; o <= 4; o++) m.outAudio('OUT' + o, outs[o - 1].lv, `output ${o}: the sum of every input through its crosspoint`);
    m.layout = [{ custom: 'lattice' }, { k: ['x11', 'x21', 'x31', 'x41', 'x12', 'x22', 'x32', 'x42', 'x13', 'x23', 'x33', 'x43', 'x14', 'x24', 'x34', 'x44'], cls: 'kgrid grid8' }, { k: ['loop', 'drive', 'tone', 'level'], cls: 'kgrid c' }];
    return m;
  }
  Mods.TYPES.Lattice = { label: 'Lattice matrix mixer', desc: '4x4 matrix mixer: every input IN1-IN4 reaches every output OUT1-OUT4 through a crosspoint knob xIO (−100% inverted, 0 off, +100%); blend two voices, swap their channels, or patch an output back into IN3/IN4 (delayed by Loop) for feedback; Drive soft-clips, Tone low-passes each output', prefix: 'lattice', fx: true, make: id => LatticeMod(id) };

  // panel: the crosspoints as a grid (circle size = level, amber = inverted) with input and output meters.
  // Click a cell to toggle it on and off, or drag up and down on it to set its level.
  UI.customs.lattice = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const buf = new Float32Array(256), lvl = [0, 0, 0, 0];
    const geo = () => { const r = c.getBoundingClientRect(), gw = Math.min(r.width - 40, 220), cw = gw / 4, ch = (r.height - 6) / 4, x0 = (r.width - gw) / 2; return { r, cw, ch, x0 }; };
    const cell = ev => { const { r, cw, ch, x0 } = geo(), o = Math.floor((ev.clientX - r.left - x0) / cw), i = Math.floor((ev.clientY - r.top - 3) / ch); return i >= 0 && i < 4 && o >= 0 && o < 4 ? `x${i + 1}${o + 1}` : null; };
    let drag = null;
    c.addEventListener('pointerdown', ev => { const k = cell(ev); if (!k) return; drag = { k, y: ev.clientY, n: m.params[k].n, moved: false }; c.setPointerCapture?.(ev.pointerId); ev.preventDefault(); });
    c.addEventListener('pointermove', ev => { if (!drag) return; const dy = drag.y - ev.clientY; if (Math.abs(dy) > 3) drag.moved = true; if (drag.moved) m.params[drag.k].setNorm(clamp(drag.n + dy / 120)); });
    c.addEventListener('pointerup', () => { if (drag && !drag.moved) { const p = m.params[drag.k]; p.setNorm(Math.abs(p.n - 0.5) > 0.02 ? 0.5 : 1); } drag = null; });
    c.addEventListener('pointercancel', () => { drag = null; });
    c.style.cursor = 'pointer'; c.title = 'click a crosspoint to switch it on or off, drag up or down to set it (rows are inputs, columns outputs)';
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 92);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const gw = Math.min(w - 40, 220), cw = gw / 4, ch = (H - 6) / 4, x0 = (w - gw) / 2;
      for (let o = 0; o < 4; o++) { m.taps[o].getFloatTimeDomainData(buf); let pk = 0; for (const v of buf) pk = Math.max(pk, Math.abs(v)); lvl[o] = Math.max(pk, lvl[o] * 0.9); }
      g.font = '9px "JetBrains Mono", monospace';
      for (let i = 0; i < 4; i++) {
        g.fillStyle = m.ins['IN' + (i + 1)] && E.findCable(m.id, 'IN' + (i + 1)) ? '#e8ecf2' : '#ffffff40'; g.fillText('IN' + (i + 1), x0 - 30, 3 + ch * (i + 0.5) + 3);
        for (let o = 0; o < 4; o++) {
          const v = m.params[`x${i + 1}${o + 1}`].value, cxp = x0 + cw * (o + 0.5), cyp = 3 + ch * (i + 0.5);
          g.strokeStyle = '#ffffff18'; g.strokeRect(x0 + cw * o + 1, 3 + ch * i + 1, cw - 2, ch - 2);
          if (Math.abs(v) > 0.01) { g.fillStyle = v > 0 ? '#cfe0ff' : '#ffb85c'; g.beginPath(); g.arc(cxp, cyp, Math.max(1.5, Math.abs(v) * Math.min(cw, ch) * 0.42), 0, Math.PI * 2); g.fill(); }
        }
      }
      for (let o = 0; o < 4; o++) { const hgt = Math.min(1, lvl[o]) * (H - 8); g.fillStyle = lvl[o] > 0.95 ? '#ff7a5a' : '#9fd8a0'; g.fillRect(x0 + gw + 6 + o * 6, H - 4 - hgt, 4, hgt); }
      g.fillStyle = '#ffffff60'; g.fillText('OUT', x0 + gw + 6, 10);
    });
  };
  return { LatticeMod };
})();
