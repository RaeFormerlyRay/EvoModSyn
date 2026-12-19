// scrawl.js — daily-run module (2026-12-18): Scrawl, a rhythm sequencer you type.
// Inspired by text-based trigger sequencers in the VCV Library (computerscare's Laundry Soup and Blunch, Dec 2026):
// rhythms written as short lines of characters instead of clicked into a grid. Scrawl has four lanes, each a line of
// text with its own length, so lanes of 16, 12 and 7 steps drift against each other (polymeter):
//   x hit · X accent · o ghost (soft) · ? maybe (half the time) · r ratchet (two quick hits) · . or - rest
//   e(k,n) or e(k,n,r) writes a Euclidean rhythm (k hits spread over n steps, rotated r); | and spaces are ignored.
//   "a word" in quotes turns into a rhythm: vowels hit (capitals accent), y is a ghost, other letters rest.
// Each lane plays a drum of the drum machine through ALL (or its own T output). The AI writes and edits the lines,
// one character at a time, and you can type into them while it plays. Light on CPU: events only, no audio nodes.
'use strict';
const Scrawl = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const DRUM = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CY']; // no cowbell, no bells
  const euclid = (k, n, r = 0) => { k = clamp(k | 0, 0, 32); n = clamp(n | 0, 1, 32); let s = ''; for (let i = 0; i < n; i++) s += Math.floor((i + 1) * k / n) > Math.floor(i * k / n) ? 'x' : '.'; // Bresenham spread, first hit on step 0
    s = s.slice(-1) + s.slice(0, -1); const rr = ((r | 0) % n + n) % n; return s.slice(n - rr) + s.slice(0, n - rr); };
  // parse a line into steps: {vel, chance, rat}
  function parse(txt) {
    // "a word" in quotes becomes a rhythm: vowels hit (capital vowels accent), y is a ghost, other letters and spaces rest
    const words = String(txt || '').replace(/"([^"]*)"?/g, (_, w) => [...w].map(c => /[AEIOU]/.test(c) ? 'X' : /[aeiou]/.test(c) ? 'x' : /[yY]/.test(c) ? 'o' : /[a-zA-Z ]/.test(c) ? '.' : '').join(''));
    const src = words.replace(/e\((\d+)\s*,\s*(\d+)(?:\s*,\s*(-?\d+))?\)/gi, (_, k, n, r) => euclid(+k, +n, +(r || 0)));
    const out = [];
    for (const ch of src) {
      if (out.length >= 64) break;
      if (ch === 'x') out.push({ vel: 0.8, chance: 1, rat: 1 });
      else if (ch === 'X') out.push({ vel: 1, chance: 1, rat: 1 });
      else if (ch === 'o' || ch === 'O') out.push({ vel: 0.35, chance: 1, rat: 1 });
      else if (ch === '?') out.push({ vel: 0.7, chance: 0.5, rat: 1 });
      else if (ch === 'r' || ch === 'R') out.push({ vel: 0.7, chance: 1, rat: 2 });
      else if (ch === '.' || ch === '-' || ch === '_') out.push(null);
    }
    return out;
  }
  const PRESETS = {
    four: 'X...x...X...x...', back: '....X.......X...', offhat: '..x...x...x...x.', ghosts: 'o..o.o..o..o.o..', clave: 'x..x..x...x.x...', tresillo: 'x..x..x.',
    break: 'X..x..X.r.x..x..', shuffle: 'x.ox.ox.ox.ox.ox', sparse: 'x.......?.......', roll: '....r...x...r.r.', seven: 'x..x.x.', five: 'x.x..', dub: '........X.......'
  };

  function ScrawlMod(id) {
    const m = new M(id, { name: 'Scrawl', sub: 'typed rhythm sequencer · four lanes', width: 400, stripe: '#d8c690', family: 'seq' });
    m.lines = ['X...x...X...x...', '....X.......X...', 'e(5,16,2)', ''];
    m.steps = m.lines.map(parse); m.pos = -1; m.at = [-1, -1, -1, -1]; m.flash = [0, 0, 0, 0];
    m.setLine = function (i, txt, quiet) { if (i < 0 || i > 3) return; this.lines[i] = String(txt ?? '').slice(0, 96); this.steps[i] = parse(this.lines[i]); if (!quiet) this.ui?.sync?.(i); };
    m.getData = () => ({ lines: m.lines.slice() });
    m.setData = d => { (d?.lines || []).forEach((t, i) => m.setLine(i, t)); };
    m.p('rate', { label: 'Rate', steps: ['1/16', '1/8', '1/4'], def: 0 });
    for (let i = 1; i <= 4; i++) m.p('d' + i, { label: 'Drum ' + i, steps: DRUM, def: DRUM.indexOf(['CP', 'SD', 'RS', 'LT'][i - 1]) / (DRUM.length - 1), small: true });
    m.p('chance', { label: 'Chance', def: 1, fmt: v => Math.round(v * 100) + '%' });
    m.p('ghost', { label: 'Ghosts', def: 0.6, fmt: v => Math.round(v * 100) + '%' });
    m.p('mute', { label: 'Mute', steps: ['NONE', '1', '2', '3', '4'], def: 0, small: true });
    m.inEvent('CLK', function (e) {
      this.pos = (this.pos + 1) | 0; const div = { '1/16': 1, '1/8': 2, '1/4': 4 }[this.params.rate.choice] || 1;
      if (this.pos % div) return; const k = this.pos / div, sd = E.sixteenth() * div, mute = this.params.mute.choice;
      for (let c = 0; c < 4; c++) {
        const st = this.steps[c]; if (!st.length) { this.at[c] = -1; continue; }
        const j = k % st.length, s = st[j]; this.at[c] = j;
        if (!s || mute === String(c + 1)) continue;
        if (Math.random() > s.chance * this.v('chance') && s.vel < 1) continue; // accents always play
        const inst = this.params['d' + (c + 1)].choice, hi = inst === 'CH' || inst === 'OH' || inst === 'CY';
        let vel = s.vel === 0.35 ? s.vel * (0.5 + this.v('ghost')) : s.vel; if (hi) vel *= 0.7; // keep the cymbals back
        for (let r = 0; r < s.rat; r++) {
          const t = e.time + r * sd / s.rat, v = r ? vel * 0.7 : vel;
          this.emit('T' + (c + 1), { kind: 'trig', time: t, vel: v });
          this.emit('ALL', { kind: 'trig', time: t, vel: v, inst });
        }
        E.at(e.time, () => { this.flash[c] = 1; });
      }
    }, 'clock in (16ths): steps every lane');
    m.inEvent('RST', function () { this.pos = -1; }, 'reset: every lane back to its first step');
    for (let i = 1; i <= 4; i++) m.outEvent('T' + i, 'lane ' + i + ' triggers');
    m.outEvent('ALL', 'all four lanes for the drum machine TRIG input (plays each lane\'s Drum)');
    m.layout = [{ custom: 'scrawl' }, { k: ['rate', 'd1', 'd2', 'd3', 'd4', 'chance', 'ghost', 'mute'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Scrawl = { label: 'Scrawl typed rhythms', desc: 'a rhythm sequencer you type: four lanes, each a line of text with its own length (lanes of different lengths drift against each other). x hit, X accent, o ghost, ? maybe, r ratchet (two quick hits), . or - rest, e(k,n) or e(k,n,r) writes a Euclidean rhythm, and "a word" in quotes becomes a rhythm (vowels hit, capitals accent, y ghost). Rate 1/16, 1/8 or 1/4; Drum 1-4 picks each lane\'s drum (no cowbell); Chance thins the hits (accents always play); Ghosts sets how loud o is; Mute silences one lane. In: CLK, RST. Out: T1-T4 and ALL (for drums.TRIG or TRIG2)', prefix: 'scrawl', make: id => ScrawlMod(id) };

  // panel: four editable lines with the playing step lit under each
  UI.customs.scrawl = (m, el) => {
    const box = UI.h('div', 'scrawl'); el.append(box);
    const rows = [0, 1, 2, 3].map(i => {
      const row = UI.h('div', 'scrawl-row'), lab = UI.h('span', 'scrawl-n', String(i + 1)), inp = UI.h('input', 'scrawl-in'), c = UI.h('canvas', 'scrawl-c');
      inp.value = m.lines[i]; inp.spellcheck = false; inp.placeholder = 'x...x... or e(3,8)';
      ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown'].forEach(ev => inp.addEventListener(ev, e => e.stopPropagation()));
      inp.addEventListener('input', () => m.setLine(i, inp.value, true));
      row.append(lab, inp, c); box.append(row); return { inp, c, cx: null };
    });
    m.ui = Object.assign(m.ui || {}, { sync: i => { const r = rows[i]; if (r && document.activeElement !== r.inp) r.inp.value = m.lines[i]; r?.inp.classList.add('typed'); setTimeout(() => r?.inp.classList.remove('typed'), 400); } });
    UI.anim(() => {
      rows.forEach((r, i) => {
        if (!r.cx) r.cx = UI.fitCanvas(r.c, 8);
        const { g, w, h } = r.cx, st = m.steps[i], n = st.length; g.clearRect(0, 0, w, h); if (!n) return;
        const cw = w / Math.max(16, n);
        for (let j = 0; j < n; j++) { const s = st[j], lit = j === m.at[i]; g.fillStyle = lit ? (s ? `rgba(255,236,170,${0.6 + m.flash[i] * 0.4})` : '#ffffff55') : s ? (s.vel >= 1 ? '#d8c690' : s.vel < 0.5 ? '#d8c69055' : s.chance < 1 ? '#d8c69088' : '#d8c690bb') : '#ffffff10'; g.fillRect(j * cw + 0.5, 1, Math.max(1, cw - 1), h - 2); }
        m.flash[i] *= 0.85;
      });
    });
  };
  return { ScrawlMod, parse, euclid, PRESETS, DRUM };
})();
