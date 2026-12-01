// terrain.js — daily-run module (2026-11-29, Sunday manual study): Terrain, a topographic drum sequencer in the
// spirit of Mutable Instruments Grids (wishlist item 11). Instead of programming steps you move around a map:
// X runs from four-on-the-floor through broken beats to half-time, Y from bare to busy. Every step of every channel
// has a "height" read from the map at (X, Y), and a channel plays a step when its Fill knob reaches that height, so
// turning Fill up adds notes in the order that matters most to the groove. Chaos nudges the heights each bar for
// ghost notes and rolls. The tallest steps also fire the accent outputs. A Euclidean mode swaps the map for
// evenly spread hits with a length per channel. The map itself is original: five groove archetypes blended along X.
'use strict';
const Terrain = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const pct = v => Math.round(v * 100) + '%';
  const DRUM = ['BD', 'SD', 'CP', 'CH', 'OH', 'RS', 'LT', 'HT']; // no cowbell, no cymbal crashes on every hit
  // archetypes along X: step heights 0..1 for kick, snare and hat lanes (16 steps). Strong hits near 1, ghosts low.
  const A = (s, h) => { const o = Array(16).fill(0); for (const [i, v] of s) o[i] = v; if (h) for (let i = 0; i < 16; i++) o[i] = Math.max(o[i], h(i)); return o; };
  const ARCH = [
    { name: 'FOUR', k: A([[0, 1], [4, 0.95], [8, 1], [12, 0.95], [14, 0.25], [7, 0.15]]), s: A([[4, 0.9], [12, 1], [15, 0.2], [10, 0.12]]), h: A([[2, 1], [6, 1], [10, 1], [14, 1]], i => i % 2 ? 0.3 : 0.12) },
    { name: 'DRIVE', k: A([[0, 1], [4, 0.9], [8, 1], [12, 0.9], [3, 0.35], [11, 0.3], [15, 0.2]]), s: A([[4, 0.7], [12, 0.85], [7, 0.25], [13, 0.2]]), h: A([[2, 0.95], [6, 0.95], [10, 0.95], [14, 0.95]], i => i % 2 ? 0.55 : 0.35) },
    { name: 'BROKEN', k: A([[0, 1], [6, 0.8], [10, 0.9], [3, 0.3], [13, 0.25]]), s: A([[4, 1], [12, 1], [9, 0.3], [15, 0.35], [7, 0.15]]), h: A([[0, 0.8], [4, 0.6], [8, 0.8], [12, 0.6]], i => i % 2 ? 0.45 : 0.3) },
    { name: 'BREAK', k: A([[0, 1], [10, 0.95], [2, 0.35], [13, 0.3], [7, 0.2]]), s: A([[4, 1], [12, 1], [7, 0.3], [9, 0.35], [14, 0.25], [15, 0.2]]), h: A([[0, 0.9], [2, 0.7], [4, 0.9], [6, 0.7], [8, 0.9], [10, 0.7], [12, 0.9], [14, 0.7]], i => i % 2 ? 0.35 : 0) },
    { name: 'HALF', k: A([[0, 1], [11, 0.75], [3, 0.3], [14, 0.25]]), s: A([[8, 1], [15, 0.2], [6, 0.15]]), h: A([[0, 0.8], [4, 0.7], [8, 0.8], [12, 0.7]], i => i % 2 ? 0.25 : 0.4) }
  ];
  // the height of step s of lane (0 kick, 1 snare, 2 hats) at map point (x, y)
  function height(lane, s, x, y) {
    const f = clamp(x) * (ARCH.length - 1), i = Math.min(ARCH.length - 2, Math.floor(f)), k = f - i, key = 'ksh'[lane];
    let h = ARCH[i][key][s] * (1 - k) + ARCH[i + 1][key][s] * k;
    // Y lifts the ghost notes (low heights) more than the backbone, and adds a fixed per-step texture on top
    const tex = ((Math.sin((s + 1) * (lane + 3) * 12.9898) * 43758.5453) % 1 + 1) % 1;
    if (h < 0.5) h = h + clamp(y) * 0.42 * tex * tex;
    return clamp(h);
  }
  const hash = (a, b) => { let x = Math.imul(a * 374761393 + b * 668265263, 1274126177); x ^= x >>> 13; x = Math.imul(x, 1103515245); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const euclid = (k, n, s) => n > 0 && k > 0 && ((s % n) * k) % n < k;

  function TerrainMod(id) {
    const m = new M(id, { name: 'Terrain', sub: 'topographic drum sequencer · map, fill, chaos', width: 400, stripe: '#8fbf5a', family: 'seq' });
    m.p('mode', { label: 'Mode', steps: ['MAP', 'EUCLID'], def: 0 });
    m.p('x', { label: 'Map X', def: 0.2, fmt: v => ARCH[Math.round(v * (ARCH.length - 1))].name });
    m.p('y', { label: 'Map Y', def: 0.35, fmt: pct });
    m.p('chaos', { label: 'Chaos', def: 0.1, fmt: pct });
    for (let i = 1; i <= 3; i++) m.p('fill' + i, { label: ['Kick', 'Snare', 'Hats'][i - 1] + ' Fill', def: [0.55, 0.5, 0.5][i - 1], fmt: pct });
    for (let i = 1; i <= 3; i++) m.p('len' + i, { label: 'Len ' + i, steps: [5, 7, 8, 9, 11, 12, 13, 16], def: [1, 4 / 7, 1][i - 1], small: true });
    for (let i = 1; i <= 3; i++) m.p('i' + i, { label: 'Drum ' + i, steps: DRUM, def: DRUM.indexOf(['BD', 'SD', 'CH'][i - 1]) / (DRUM.length - 1), small: true });
    m.pos = -1; m.bar = 0; m.view = [[], [], []];
    // does lane c play on step s? returns 0 (no), 1 (hit) or 2 (accented hit)
    m.at = function (c, s, bar) {
      const fill = this.v('fill' + (c + 1));
      if (this.params.mode.choice === 'EUCLID') { const n = this.params['len' + (c + 1)].choice, k = Math.round(fill * n); return euclid(k, n, s) ? ((s % n) === 0 ? 2 : 1) : 0; }
      let h = height(c, s, this.v('x'), this.v('y'));
      const ch = this.v('chaos'); if (ch > 0) h = clamp(h + (hash(s + 16 * c, bar) - 0.5) * ch * 0.6);
      if (fill < 0.02 || h < 1 - fill) return 0;
      return h > 0.88 ? 2 : 1;
    };
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step; const s = ((step % 16) + 16) % 16, t = e.time;
      if (s === 0) this.bar++;
      for (let c = 0; c < 3; c++) {
        const v = this.at(c, s, this.bar); if (!v) continue;
        const vel = v === 2 ? 1 : 0.6 + 0.15 * this.v('fill' + (c + 1));
        this.emit('T' + (c + 1), { kind: 'trig', time: t, vel });
        if (v === 2) this.emit('A' + (c + 1), { kind: 'trig', time: t, vel: 1 });
        this.emit('ALL', { kind: 'trig', time: t, vel, inst: this.params['i' + (c + 1)].choice });
      }
      E.at(t, () => this.ui?.cursor?.(s));
    }, 'clock in (16ths)');
    // groove capture: write what the three lanes play now into the drum machine's current pattern (each lane on its Drum's row)
    m.capture = function () {
      const d = E.mods.drums; if (!d?.setRow) return false;
      for (let c = 0; c < 3; c++) { const r = d.INST.indexOf(this.params['i' + (c + 1)].choice); if (r < 0) continue; d.setRow(r, Array.from({ length: 16 }, (_, s) => this.at(c, s, this.bar))); if (d.mute) d.mute[r] = false; }
      d.ui?.renderGrid?.(); return true;
    };
    m.inEvent('RST', function () { this.pos = -1; this.bar = 0; }, 'back to step 1');
    for (let i = 1; i <= 3; i++) m.outEvent('T' + i, ['kick', 'snare', 'hat'][i - 1] + ' lane triggers');
    for (let i = 1; i <= 3; i++) m.outEvent('A' + i, ['kick', 'snare', 'hat'][i - 1] + ' lane accents');
    m.outEvent('ALL', 'all three lanes for the drum machine TRIG input (plays each lane\'s Drum)');
    m.layout = [{ custom: 'terrain' }, { k: ['mode', 'x', 'y', 'chaos', 'fill1', 'fill2', 'fill3', 'len1', 'len2', 'len3', 'i1', 'i2', 'i3'], cls: 'kgrid' }];
    return m;
  }
  Mods.TYPES.Terrain = { label: 'Terrain topographic drum sequencer', desc: 'drum patterns from a map instead of steps: Map X runs FOUR (four-on-the-floor) DRIVE BROKEN BREAK HALF(-time), Map Y runs bare to busy; Kick/Snare/Hats Fill add notes in order of importance; Chaos adds ghosts and rolls; EUCLID mode uses Len per lane; T1-T3, A1-A3 accents, ALL plays drums.TRIG with each lane\'s Drum', prefix: 'terrain', make: id => TerrainMod(id) };

  // how busy each region of the map is at half fill (all three lanes), for the map picture
  const DENS = []; for (let gx = 0; gx < 12; gx++) for (let gy = 0; gy < 12; gy++) { let d = 0; for (let l = 0; l < 3; l++) for (let s = 0; s < 16; s++) if (height(l, s, gx / 11, 1 - gy / 11) >= 0.5) d++; DENS.push(d); }
  // panel: the map with the current point on the left (click or drag it to move), the three lanes' heights and what plays on the right
  UI.customs.terrain = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, cur = -1;
    m.ui = Object.assign(m.ui || {}, { cursor: s => { cur = s; } });
    // click or drag on the map to jump there (the Map X and Map Y knobs follow)
    let drag = false;
    const go = ev => { const r = c.getBoundingClientRect(), x = (ev.clientX - r.left) / r.height, y = 1 - (ev.clientY - r.top) / r.height; if (x > 1.02) return false; m.params.x.setNorm(clamp(x)); m.params.y.setNorm(clamp(y)); return true; };
    c.addEventListener('pointerdown', ev => { if (go(ev)) { drag = true; c.setPointerCapture?.(ev.pointerId); ev.preventDefault(); } });
    c.addEventListener('pointermove', ev => { if (drag) go(ev); });
    c.addEventListener('pointerup', () => { drag = false; }); c.addEventListener('pointercancel', () => { drag = false; });
    c.style.cursor = 'crosshair'; c.title = 'click or drag on the map to move the groove';
    const cap = UI.h('button', 'pb', '→ GRID'); cap.type = 'button'; cap.title = 'Copy the groove playing now into the drum machine grid, so you can edit it step by step';
    cap.style.cssText = 'position:absolute;right:14px;top:44px;flex:none;padding:1px 5px;z-index:2';
    cap.onclick = () => { if (m.capture()) UI.flashMsg?.('Groove copied into the drum grid'); };
    el.style.position = 'relative'; el.append(cap);
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 74);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const mw = H; // the map square
      for (let gx = 0; gx < 12; gx++) for (let gy = 0; gy < 12; gy++) { g.fillStyle = `rgba(143,191,90,${0.08 + DENS[gx * 12 + gy] / 60})`; g.fillRect(gx * mw / 12, gy * H / 12, mw / 12 - 1, H / 12 - 1); }
      const px = m.v('x') * (mw - 6) + 3, py = (1 - m.v('y')) * (H - 6) + 3;
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(px, py, 3.5, 0, Math.PI * 2); g.fill();
      const x0 = mw + 8, cw = (w - x0 - 4) / 16, rh = (H - 6) / 3;
      for (let r = 0; r < 3; r++) for (let s = 0; s < 16; s++) {
        const v = m.at(r, s, 0), y = 3 + r * rh, hgt = m.params.mode.choice === 'MAP' ? height(r, s, m.v('x'), m.v('y')) : v ? 1 : 0.15;
        g.fillStyle = s === cur ? '#ffffff' : v === 2 ? '#d4ff7a' : v ? '#8fbf5a' : '#ffffff18';
        g.fillRect(x0 + s * cw + 1, y + rh - 2 - hgt * (rh - 4), cw - 2, Math.max(1, hgt * (rh - 4)));
      }
    });
  };
  return { TerrainMod, ARCH, height };
})();
