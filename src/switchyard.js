// switchyard.js — daily-run module (2026-12-30): Switchyard, four inputs, four outputs and four stored routings.
// Inspired by Endling Audio's Pathing (a performance router whose four presets reroute the signal flow, switched by
// panel keys or gates; logged on 12 Dec and rescored today because the AI can use it to change a song's sound by
// section). Switchyard is an original design on that idea:
//   - Four scenes, A to D. Each is a 4×4 grid: which inputs reach which outputs. Click a crossing on the screen to
//     change the scene you are looking at.
//   - Changing scene glides every crossing to its new level over Glide, so a part can move from its dry path into an
//     echo, or two parts can swap effects, without a click.
//   - Scene is a stepped knob (so a cable can step it), NEXT steps on, A-D jump straight to a scene, and Follow SONG
//     picks the scene from the song's section (verse A, chorus C, break B, others D), when an AI song is running.
// Sixteen gain stages, nothing else. Stereo passes through.
'use strict';
const Switchyard = (() => {
  const E = Engine, ctx = E.ctx, M = E.Module;
  const now = () => ctx.currentTime;
  const SC = ['A', 'B', 'C', 'D'], INS = ['IN', 'I2', 'I3', 'I4'], OUTS = ['OUT', 'O2', 'O3', 'O4'];
  const ROLE = { verse: 0, intro: 0, chorus: 2, drop: 2, peak: 2, break: 1, breakdown: 1, bridge: 1, build: 3, outro: 3 };
  // default scenes: straight through; each input one output along; everything into OUT and O2; pairs swapped
  const DEF = [[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], [[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [1, 0, 0, 0]], [[1, 1, 0, 0], [1, 1, 0, 0], [0, 0, 1, 1], [0, 0, 1, 1]], [[0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]]];

  function SwitchyardMod(id) {
    const m = new M(id, { name: 'Switchyard', sub: 'four stored routings', width: 360, stripe: '#c9a24a', family: 'mix' });
    const ins = INS.map(() => { const g = ctx.createGain(); g.channelCount = 2; g.channelCountMode = 'explicit'; return g; }), outs = OUTS.map(() => ctx.createGain());
    const X = ins.map(i => outs.map(o => { const g = ctx.createGain(); g.gain.value = 0; i.connect(g); g.connect(o); return g; }));
    m.routes = DEF.map(s => s.map(r => r.slice())); m.cur = -1; m.lastSec = -1; m.flash = 0;
    m.apply = function (force) {
      const s = this.params.scene.value; if (s === this.cur && !force) return; this.cur = s;
      const t = now(), tc = Math.max(0.005, this.v('glide') / 3);
      X.forEach((row, i) => row.forEach((g, o) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(this.routes[s][i][o] ? 1 : 0, t, tc); }));
      this.flash = 1; this.emit('CHANGED', { kind: 'trig', time: t + 0.005, vel: 0.9 });
    };
    m.toggle = function (s, i, o) { this.routes[s][i][o] = this.routes[s][i][o] ? 0 : 1; if (s === this.params.scene.value) this.apply(true); };
    m.setRoute = function (s, grid) { if (!grid) return; for (let i = 0; i < 4; i++) for (let o = 0; o < 4; o++) this.routes[s][i][o] = grid[i]?.[o] ? 1 : 0; if (s === this.params.scene.value) this.apply(true); };
    m.go = function (s) { this.params.scene.setNorm(s / 3); };
    m.p('scene', { label: 'Scene', steps: SC, def: 0, apply: () => m.apply() });
    m.p('glide', { label: 'Glide', min: 0.005, max: 2, curve: 'exp', def: 0.2, fmt: v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's' });
    m.p('follow', { label: 'Follow', steps: ['OFF', 'SONG'], def: 0, small: true });
    m.tick = function () {
      if (this.params.follow.choice !== 'SONG' || typeof Song === 'undefined' || !Song.on) return;
      const k = Song.cur; if (k === this.lastSec) return; this.lastSec = k;
      const role = Song.sections?.[k]?.role; this.go(ROLE[role] ?? 3);
    };
    INS.forEach((n, i) => m.inAudio(n, ins[i], `input ${i + 1}: where it goes depends on the scene`));
    OUTS.forEach((n, o) => m.outAudio(n, outs[o], `output ${o + 1}`));
    m.inEvent('NEXT', function () { this.go((this.params.scene.value + 1) % 4); }, 'trigger: the next scene');
    SC.forEach((n, s) => m.inEvent(n, function () { this.go(s); }, `trigger: scene ${n}`));
    m.outEvent('CHANGED', 'a trigger whenever the scene changes');
    m.getData = () => ({ routes: m.routes.map(s => s.map(r => r.slice())) });
    m.setData = d => { if (d?.routes) d.routes.forEach((g, s) => s < 4 && m.setRoute(s, g)); };
    m.layout = [{ custom: 'switchyard' }, { k: ['scene', 'glide', 'follow'], cls: 'kgrid' }];
    m.apply(true);
    return m;
  }
  Mods.TYPES.Switchyard = { label: 'Switchyard router', desc: 'four inputs (IN, I2-I4), four outputs (OUT, O2-O4) and four stored routings (Scene A-D), each a 4×4 grid of which input reaches which output (click the screen to edit). Changing scene glides over Glide. NEXT and A-D triggers change scene; Follow SONG picks it from the song section (verse A, break B, chorus C, others D). CHANGED fires on every change. Defaults: A straight through, B each input one output along, C pairs summed, D pairs swapped', prefix: 'yard', make: id => SwitchyardMod(id) };

  // panel: the current scene's grid (inputs down, outputs across) and the four scene tabs
  UI.customs.switchyard = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const H = 112, gx = 46, gy = 18, cs = 20;
    c.style.cursor = 'pointer'; c.title = 'Click a crossing to connect or disconnect it in this scene; click a scene letter to look at it';
    let view = null;
    c.addEventListener('click', e => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) * (c.width / r.width) / (window.devicePixelRatio || 1), y = (e.clientY - r.top) * (c.height / r.height) / (window.devicePixelRatio || 1);
      const s = view ?? m.params.scene.value, o = Math.floor((x - gx) / cs), i = Math.floor((y - gy) / cs);
      if (o >= 0 && o < 4 && i >= 0 && i < 4) { m.toggle(s, i, o); return; }
      const w = c.width / (window.devicePixelRatio || 1); for (let k = 0; k < 4; k++) { const tx = w - 4 * 30 + k * 30 - 6; if (x >= tx && x < tx + 26 && y >= H - 28 && y < H - 4) { view = k === m.params.scene.value ? null : k; return; } }
    });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const live = m.params.scene.value, s = view ?? live, R = m.routes[s];
      g.font = '9px "JetBrains Mono", monospace'; g.fillStyle = '#f2e6c8aa';
      OUTS.forEach((n, o) => g.fillText(n, gx + o * cs + 2, 12)); INS.forEach((n, i) => g.fillText(n, 6, gy + i * cs + 13));
      for (let i = 0; i < 4; i++) for (let o = 0; o < 4; o++) {
        const x = gx + o * cs, y = gy + i * cs, on = R[i][o];
        g.strokeStyle = '#c9a24a44'; g.strokeRect(x + 0.5, y + 0.5, cs - 2, cs - 2);
        if (on) { g.fillStyle = s === live ? `rgba(233,196,106,${0.65 + m.flash * 0.35})` : '#c9a24a66'; g.beginPath(); g.arc(x + cs / 2 - 1, y + cs / 2 - 1, 6, 0, 7); g.fill(); }
      }
      SC.forEach((n, k) => { const tx = w - 4 * 30 + k * 30 - 6; g.fillStyle = k === live ? '#e9c46a' : k === s ? '#c9a24a66' : '#ffffff14'; g.fillRect(tx, H - 28, 26, 24); g.fillStyle = k === live ? '#1d160a' : '#f2e6c8'; g.font = '13px "JetBrains Mono", monospace'; g.fillText(n, tx + 9, H - 11); });
      g.fillStyle = '#f2e6c8'; g.font = '10px "JetBrains Mono", monospace';
      const tx = gx + 4 * cs + 14; g.fillText(view != null && view !== live ? `editing ${SC[s]} (live: ${SC[live]})` : `live: scene ${SC[live]}`, tx, 30);
      g.fillText(m.params.follow.choice === 'SONG' ? 'follows the song' : 'changes on NEXT, A-D', tx, 46);
      m.flash *= 0.92;
    });
  };
  return { SwitchyardMod, SC };
})();
