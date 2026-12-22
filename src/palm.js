// palm.js — daily-run module (2026-12-22, Tuesday Reddit search): Palm, a 4×4 grid of touch pads that hold voltages,
// inspired by a r/modular request for "a module to assign unquantized CV to buttons, similar to Cellz" (cre8audio).
// Each pad stores a height (0..1) that you set by dragging up or down on it. Three modes:
//   SEQ  — the clock walks the pads along a Path (ROWS, SNAKE, SPIRAL, DIAG, RANDOM) for Length pads; each pad's height
//          is a scale degree (up to Range degrees), so the grid is a melody you can see. Pressing a pad makes the walk
//          jump there on the next step, so you can perform it by hand.
//   KEYS — each pad is a note of the scale (row by row, low to high); pressing plays it straight away.
//   CV   — pressing a pad sends its height, unquantized, on CV (with Slew) plus a trigger: sixteen stored voltages.
// Song SONG: quiet song sections walk only the first few pads, big ones all of them.
// Right-click a pad to skip it. Notes follow the song's chords. Outs NOTE, GATE, CV, PAD (a trigger when a pad is pressed).
'use strict';
const Palm = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const MODES = ['SEQ', 'KEYS', 'CV'], PATHS = ['ROWS', 'SNAKE', 'SPIRAL', 'DIAG', 'RANDOM'], DIVS = ['1/16', '1/8', '1/4'], RANGES = [5, 7, 10, 14];
  const SPIRAL = [0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4, 5, 6, 10, 9], DIAG = [0, 4, 1, 8, 5, 2, 12, 9, 6, 3, 13, 10, 7, 14, 11, 15];
  const order = path => path === 'SNAKE' ? [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12] : path === 'SPIRAL' ? SPIRAL : path === 'DIAG' ? DIAG : [...Array(16).keys()];
  const START = [0.0, 0.3, 0.45, 0.3, 0.6, 0.45, 0.3, 0.15, 0.3, 0.45, 0.75, 0.6, 0.45, 0.3, 0.15, 0.3];

  function PalmMod(id) {
    const m = new M(id, { name: 'Palm', sub: 'touch pads that hold voltages', width: 330, stripe: '#d89a6a', family: 'seq' });
    m.vals = START.slice(); m.skip = Array(16).fill(false); m.k = -1; m.jump = -1; m.ctr = 0; m.pos = -1; m.cur = -1;
    const cv = ctx.createConstantSource(); cv.offset.value = 0; cv.start();
    m.p('mode', { label: 'Mode', steps: MODES, def: 0 });
    m.p('path', { label: 'Path', steps: PATHS, def: 0 });
    m.p('len', { label: 'Length', steps: [...Array(16).keys()].map(i => i + 1), def: 1 });
    m.p('div', { label: 'Rate', steps: DIVS, def: 0.5 });
    m.p('range', { label: 'Range', steps: RANGES, def: 0.34, fmt: i => RANGES[i] + ' deg' });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0 });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0 });
    m.p('oct', { label: 'Octave', steps: [-2, -1, 0, 1, 2], def: 0.5 });
    m.p('gate', { label: 'Gate', min: 0.1, max: 1, def: 0.5, fmt: pct });
    m.p('slew', { label: 'Slew', min: 0, max: 1, def: 0.1, fmt: v => v < 0.01 ? 'off' : Math.round(v * 400) + ' ms' });
    m.p('follow', { label: 'Chords', steps: ['OFF', 'ON'], def: 1, small: true });
    m.p('song', { label: 'Song', steps: ['OFF', 'SONG'], def: 0, small: true });
    m.getData = () => ({ vals: m.vals.slice(), skip: m.skip.slice() });
    m.setData = d => { if (d?.vals) m.setPads(d.vals, d.skip); };
    m.setPads = function (vals, skip) {
      (vals || []).slice(0, 16).forEach((v, i) => { if (v != null && isFinite(v)) this.vals[i] = clamp(+v); });
      if (skip) skip.slice(0, 16).forEach((s, i) => { this.skip[i] = !!s; });
      if (this.skip.every(Boolean)) this.skip[0] = false;
    };
    const degOf = i => m.params.mode.choice === 'KEYS' ? i : Math.round(m.vals[i] * m.params.range.choice);
    const midiOf = i => {
      const ch = m.params.follow.choice === 'ON' && E.harmony.length ? E.chordAt(Math.max(0, m.pos)) : 0;
      return 48 + m.v('root') + 12 * m.params.oct.choice + DSP.degreeToSemi(m.params.scale.choice, degOf(i) + ch);
    };
    const setCV = (v, t) => { const s = m.v('slew') * 0.4; cv.offset.cancelScheduledValues(t); if (s < 0.004) cv.offset.setValueAtTime(v, t); else cv.offset.setTargetAtTime(v, t, s / 3); };
    // fire one pad: CV, gate and (outside CV mode) a note
    m.fire = function (i, t, dur) {
      this.cur = i; setCV(this.vals[i], t);
      this.emit('GATE', { kind: 'trig', time: t, vel: 0.8 });
      if (this.params.mode.choice !== 'CV') this.emit('NOTE', { kind: 'note', time: t, midi: midiOf(i), dur: Math.max(0.03, dur), vel: 0.6 + this.vals[i] * 0.25 });
      E.at(t, () => this.ui?.hit?.(i));
    };
    // a press, by hand or by the AI: in SEQ the walk jumps there on the next step, otherwise it plays now
    m.press = function (i) {
      i = clamp(Math.round(i), 0, 15); const t = Math.max(now() + 0.02, E.nextTime || 0);
      this.emit('PAD', { kind: 'trig', time: t, vel: 0.8 }); this.ui?.hit?.(i, true);
      if (this.params.mode.choice === 'SEQ' && E.findCable(this.id, 'CLK')) this.jump = i;
      else this.fire(i, now() + 0.01, E.sixteenth() * 2 * this.v('gate'));
    };
    // Song SONG: quiet sections walk only the first few pads of the path, big ones all of them; each section starts over
    const songLen = L => {
      if (m.params.song.choice !== 'SONG' || typeof Song === 'undefined' || !Song.on) return L;
      if (Song.cur !== m.sec) { const first = m.sec === undefined; m.sec = Song.cur; if (!first) m.k = -1; }
      const en = Song.sections?.[Song.cur]?.energy ?? 0.6; return Math.max(2, Math.min(L, Math.round(L * (0.35 + 0.65 * clamp(en)))));
    };
    m.effLen = () => songLen(m.params.len.choice);
    const nextPad = () => {
      const ord = order(m.params.path.choice).slice(0, songLen(m.params.len.choice)).filter(i => !m.skip[i]); if (!ord.length) return -1;
      if (m.jump >= 0) { const j = m.jump; m.jump = -1; m.k = Math.max(0, ord.indexOf(j)); return j; }
      if (m.params.path.choice === 'RANDOM') { let j = ord[Math.floor(Math.random() * ord.length)]; if (j === m.cur && ord.length > 1) j = ord[(ord.indexOf(j) + 1) % ord.length]; return j; }
      m.k = (m.k + 1) % ord.length; return ord[m.k];
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1);
      if (this.params.mode.choice !== 'SEQ') return;
      const d = [1, 2, 4][this.v('div')]; this.ctr = (this.ctr + 1) % d; if (this.ctr !== 0 && d > 1) return;
      const i = nextPad(); if (i < 0) return;
      this.fire(i, e.time, (e.dur || E.sixteenth()) * d * this.v('gate'));
    }, 'clock in (16ths): SEQ mode walks the pads');
    m.inEvent('RST', function () { this.k = -1; this.ctr = 0; this.jump = -1; }, 'back to the first pad');
    m.inEvent('TRIG', function (e) { const i = e.pad ?? Math.floor(Math.random() * 16); this.press(i); }, 'press a pad (random one unless the event names it)');
    m.outEvent('NOTE', 'notes from the pads'); m.outEvent('GATE', 'a trigger with every pad played'); m.outEvent('PAD', 'a trigger when a pad is pressed');
    m.outAudio('CV', cv, 'the last pad\'s height (0..1), unquantized: patch into a knob\'s modulation input', true);
    m.dispose = () => { try { cv.stop(); } catch (_) {} };
    m.layout = [{ custom: 'palm' }, { k: ['mode', 'path', 'len', 'div', 'range', 'root', 'scale', 'oct', 'gate', 'slew', 'follow', 'song'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Palm = { label: 'Palm touch pads', desc: 'a 4x4 grid of touch pads that each hold a height (drag up or down on a pad; right-click skips it). Mode SEQ: the clock walks the pads along Path (ROWS SNAKE SPIRAL DIAG RANDOM) for Length pads at Rate, each height a scale degree up to Range, and pressing a pad makes the walk jump there. KEYS: each pad is a scale note, pressed to play. CV: a press sends that pad\'s height unquantized (Slew smooths it). Root, Scale, Octave, Gate; follows the song chords (Chords); Song SONG walks fewer pads in quiet sections and all of them in big ones, starting over at each section. Ins CLK, RST, TRIG; outs NOTE, GATE, CV, PAD', prefix: 'palm', make: id => PalmMod(id) };

  // panel: sixteen square pads, the fill shows each height; the pad being played glows
  UI.customs.palm = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const glow = Array(16).fill(0), pressGlow = Array(16).fill(0);
    m.ui = Object.assign(m.ui || {}, { hit: (i, pressed) => { if (pressed) pressGlow[i] = 1; else glow[i] = 1; } });
    const H = 150;
    c.title = 'click a pad: press it · drag up/down on a pad: set its height · right-click: skip';
    const geo = () => { const w = c.clientWidth || 300, s = Math.min((w - 10) / 4, (H - 16) / 4); return { w, s, ox: (w - s * 4) / 2, oy: 14 }; };
    const padAt = ev => { const r = c.getBoundingClientRect(), { s, ox, oy } = geo(), x = ev.clientX - r.left - ox, y = ev.clientY - r.top - oy; if (x < 0 || y < 0 || x >= s * 4 || y >= s * 4) return -1; return Math.floor(y / s) * 4 + Math.floor(x / s); };
    let drag = null;
    c.addEventListener('pointerdown', ev => {
      const i = padAt(ev); if (i < 0) return;
      if (ev.button === 2) { m.skip[i] = !m.skip[i]; if (m.skip.every(Boolean)) m.skip[i] = false; return; }
      drag = { i, y: ev.clientY, v: m.vals[i], moved: false }; c.setPointerCapture(ev.pointerId);
    });
    c.addEventListener('pointermove', ev => {
      if (!drag) return; const dy = drag.y - ev.clientY;
      if (Math.abs(dy) > 4) drag.moved = true;
      if (drag.moved) m.vals[drag.i] = clamp(drag.v + dy / (geo().s * 2.5));
    });
    c.addEventListener('pointerup', () => { if (drag && !drag.moved) m.press(drag.i); drag = null; });
    c.addEventListener('contextmenu', ev => ev.preventDefault());
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g } = cx, { w, s, ox, oy } = geo(), L = m.effLen(), mode = m.params.mode.choice, ord = order(m.params.path.choice);
      g.clearRect(0, 0, w, H);
      for (let i = 0; i < 16; i++) {
        const x = ox + (i % 4) * s, y = oy + Math.floor(i / 4) * s, inSeq = mode !== 'SEQ' || ord.indexOf(i) < L, off = m.skip[i] || !inSeq;
        g.fillStyle = off ? '#ffffff08' : '#ffffff14'; g.fillRect(x + 3, y + 3, s - 6, s - 6);
        const v = m.vals[i], fh = (s - 8) * v;
        g.fillStyle = off ? '#d89a6a22' : `rgba(216,154,106,${0.35 + v * 0.45})`; g.fillRect(x + 4, y + s - 4 - fh, s - 8, fh);
        if (glow[i] > 0.04) { g.fillStyle = `rgba(255,220,170,${glow[i] * 0.55})`; g.fillRect(x + 3, y + 3, s - 6, s - 6); }
        if (pressGlow[i] > 0.04) { g.strokeStyle = `rgba(140,230,255,${pressGlow[i]})`; g.lineWidth = 2; g.strokeRect(x + 3, y + 3, s - 6, s - 6); }
        if (m.skip[i]) { g.strokeStyle = '#ffffff33'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 6, y + 6); g.lineTo(x + s - 6, y + s - 6); g.stroke(); }
        glow[i] *= 0.88; pressGlow[i] *= 0.93;
      }
      g.fillStyle = '#f6e6d6'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(mode === 'SEQ' ? `SEQ · ${m.params.path.choice} · ${L} pads` : mode === 'KEYS' ? 'KEYS · press to play' : `CV · ${m.cur >= 0 ? Math.round(m.vals[m.cur] * 100) + '%' : 'press a pad'}`, ox + 2, 10);
    });
  };
  return { PalmMod, MODES, PATHS };
})();
