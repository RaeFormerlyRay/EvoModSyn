// nerve.js — daily-run module (2026-12-26, Saturday): Nerve, four related random voltages with a nervous streak.
// Inspired by EXVOTO's Écorché (announced on MatrixSynth, 23 Dec 2026: a random voltage generator with four related
// outputs, morph, spread, drift and "spasm" bursts). Nerve is an original design on that idea:
//   - On each step (1/16 to 2 bars, on the clock) a shared random value is drawn. Spread sets how far each of the four
//     outputs strays from it: fully left they move together, fully right they are four separate randoms.
//   - Morph goes from stepped (sample and hold) to gliding (each value slides to the next over the whole step).
//   - Drift slowly walks the centre the values gather around, so the range itself wanders over a few bars.
//   - Spasm: the chance, each bar, of a twitch. For Burst beats the steps come every sixteenth and spread opens up,
//     then it settles again. SPASM fires when one starts; a trigger into TWITCH starts one now.
// Modulation only: four constant sources and a small update per step. Nothing at audio rate.
'use strict';
const Nerve = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const RATES = ['1/16', '1/8', '1/4', '1/2', '1 BAR', '2 BARS'], R16 = [1, 2, 4, 8, 16, 32];

  function NerveMod(id) {
    const m = new M(id, { name: 'Nerve', sub: 'four related randoms that twitch', width: 360, stripe: '#d98a7a', family: 'mod' });
    const cvs = [0, 1, 2, 3].map(() => { const c = ctx.createConstantSource(); c.offset.value = 0.5; c.start(); return c; });
    m.val = [0.5, 0.5, 0.5, 0.5]; m.centre = 0.5; m.pos = -1; m.burstLeft = 0; m.spasms = 0; m.hist = [];
    m.p('rate', { label: 'Rate', steps: RATES, def: 2 / 5 });
    m.p('spread', { label: 'Spread', def: 0.35, fmt: v => v < 0.15 ? 'TOGETHER' : v > 0.85 ? 'APART' : Math.round(v * 100) + '%' });
    m.p('morph', { label: 'Morph', def: 0.5, fmt: v => v < 0.08 ? 'STEPS' : v > 0.92 ? 'GLIDE' : Math.round(v * 100) + '%' });
    m.p('drift', { label: 'Drift', def: 0.3, fmt: v => Math.round(v * 100) + '%' });
    m.p('spasm', { label: 'Spasm', def: 0.15, fmt: v => v < 0.01 ? 'CALM' : Math.round(v * 100) + '%/bar' });
    m.p('burst', { label: 'Burst', steps: [1, 2, 4, 8], def: 1 / 3, small: true });
    m.p('depth', { label: 'Depth', def: 1, fmt: v => Math.round(v * 100) + '%', small: true });
    m.twitch = function (t) { if (this.burstLeft > 0) return; this.burstLeft = 4 * this.params.burst.choice; this.spasms++; this.emit('SPASM', { kind: 'trig', time: t, vel: 0.9 }); };
    m.draw = function (t, len) {
      const burst = this.burstLeft > 0, sp = burst ? Math.min(1, this.v('spread') + 0.45) : this.v('spread');
      // the centre wanders: drift sets how far it may walk each step
      this.centre = clamp(this.centre + (Math.random() - 0.5) * this.v('drift') * 0.25, 0.15, 0.85);
      const core = clamp(this.centre + (Math.random() - 0.5) * 0.7, 0, 1);
      const d = this.v('depth'), mo = burst ? 0.1 : this.v('morph'), tc = Math.max(0.004, mo * len / 3);
      for (let k = 0; k < 4; k++) {
        const own = Math.random(); this.val[k] = clamp(core * (1 - sp) + own * sp, 0, 1);
        const c = cvs[k], v = 0.5 + (this.val[k] - 0.5) * d; c.offset.cancelScheduledValues(t); c.offset.setTargetAtTime(v, t, tc);
      }
      this.hist.push({ v: this.val.slice(), b: burst }); if (this.hist.length > 48) this.hist.shift();
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const t = e.time ?? ctx.currentTime, p = this.pos, six = E.sixteenth();
      if (((p % 16) + 16) % 16 === 0 && Math.random() < this.v('spasm')) this.twitch(t);
      if (this.burstLeft > 0) { this.draw(t, six); this.burstLeft--; return; }
      const r = R16[this.params.rate.value] || 4;
      if (((p % r) + r) % r === 0) this.draw(t, six * r);
    }, 'clock in (16ths): a new value every Rate');
    m.inEvent('TWITCH', function (e) { this.twitch(e.time ?? ctx.currentTime); }, 'trigger: twitch now');
    ['A', 'B', 'C', 'D'].forEach((n, k) => m.outAudio(n, cvs[k], `random value ${n} (0..1), related to the others by Spread: patch into a knob's modulation input`, true));
    m.outEvent('SPASM', 'a trigger when a twitch starts');
    m.dispose = () => cvs.forEach(c => { try { c.stop(); c.disconnect(); } catch (e) { /* gone */ } });
    m.layout = [{ custom: 'nerve' }, { k: ['rate', 'spread', 'morph', 'drift', 'spasm', 'burst', 'depth'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Nerve = { label: 'Nerve random voltages', desc: 'four related random modulation outputs A-D. Each Rate step (1/16 to 2 BARS, on the clock) draws a shared value; Spread sets how far each output strays from it (TOGETHER to APART). Morph: STEPS (sample and hold) to GLIDE. Drift lets the centre wander over bars. Spasm: the chance each bar of a twitch, Burst beats of fast, wide values; SPASM fires when one starts, TWITCH starts one. Depth', prefix: 'nerve', make: id => NerveMod(id) };

  // panel: four traces of recent values; twitches are shaded, the centre is a line
  UI.customs.nerve = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const H = 104, COL = ['#f0a090', '#e8c48a', '#9ec7b0', '#a9b4e8'];
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const hs = m.hist, n = 48, dx = (w - 16) / n, y = v => 8 + (1 - v) * (H - 30);
      hs.forEach((h, i) => { if (h.b) { g.fillStyle = '#d98a7a22'; g.fillRect(8 + (n - hs.length + i) * dx, 4, dx + 0.5, H - 22); } });
      for (let k = 0; k < 4; k++) {
        g.strokeStyle = COL[k]; g.lineWidth = 1.3; g.beginPath();
        hs.forEach((h, i) => { const x = 8 + (n - hs.length + i) * dx; i ? g.lineTo(x, y(h.v[k])) : g.moveTo(x, y(h.v[k])); g.lineTo(x + dx, y(h.v[k])); });
        g.stroke();
      }
      g.strokeStyle = '#ffffff33'; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(8, y(m.centre)); g.lineTo(w - 8, y(m.centre)); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#f3e4df'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.rate.choice} · spread ${m.params.spread.display()}`, 8, H - 5);
      g.fillStyle = m.burstLeft > 0 ? '#ff9a85' : '#f3e4df99'; g.fillText(m.burstLeft > 0 ? 'TWITCH' : `twitches ${m.spasms}`, w - 96, H - 5);
    });
  };
  return { NerveMod, RATES };
})();
