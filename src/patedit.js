// patedit.js: a bigger place to edit a pattern. A piano roll for the step sequencers and a hit grid for the drum
// machines, with copy, paste, rotate, reverse, transpose and double. Opens from the Edit button in a module's header.
'use strict';
const PatEdit = (() => {
  const E = Engine, h = UI.h, H = Session.History, btn = Session.btn, L8 = 'ABCDEFGH';
  const P = { m: null, L: 0, i: 0, clip: null }, isDrum = m => !!m.INST;
  const box = h('section', 'pianoroll'); box.hidden = true; box.setAttribute('aria-label', 'Pattern editor'); document.querySelector('.stage').append(box);
  const pat = () => P.m.pats[P.i], redraw = () => { const m = P.m; (m.ui?.renderAll || m.ui?.renderGrid)?.(); };

  // ---------- whole-pattern tools: plain functions on a pattern, so the AI and the tests can use them too ----------
  const T = {
    rotate: (p, n, len = 16) => { const r = row => row.map((x, i) => i < len ? row[((i - n) % len + len) % len] : x); return Array.isArray(p[0]) ? p.map(r) : r(p); },
    reverse: (p, len = 16) => { const r = row => row.map((x, i) => i < len ? row[len - 1 - i] : x); return Array.isArray(p[0]) ? p.map(r) : r(p); },
    // twice as fast: the pattern plays through two times in the same length
    double: p => { const r = row => row.map((_, i) => { const x = row[(i % 8) * 2]; return typeof x === 'object' ? { ...x } : x; }); return Array.isArray(p[0]) ? p.map(r) : r(p); },
    transpose: (p, n) => p.map(s => s.g ? { ...s, n: DSP.clamp(s.n + n, -7, 14) } : s),
    clear: p => Array.isArray(p[0]) ? p.map(r => r.map(() => 0)) : p.map(s => ({ ...s, g: 0, a: 0, s: 0, p: 1, r: 1 }))
  };
  P.tools = T;
  const change = (name, fn) => { E.within(P.L, () => H.wrap(name, () => { P.m.pats[P.i] = fn(pat()); redraw(); })); draw(); };
  const lenOf = m => m.params.len && m.kind === 'StepSeq' ? m.v('len') + 1 : 16;
  P.copy = () => { P.clip = { drum: isDrum(P.m), from: P.m.name, inst: P.m.INST?.slice(), pat: JSON.parse(JSON.stringify(pat())) }; UI.flashMsg(`Copied pattern ${L8[P.i]} of ${P.m.name}`); draw(); };
  P.paste = () => {
    const c = P.clip; if (!c) return; if (c.drum !== isDrum(P.m)) { UI.flashMsg(c.drum ? 'That is a drum pattern: open a drum machine to paste it' : 'Those are notes: open a sequencer to paste them'); return; }
    change('paste pattern', p => c.drum ? P.m.INST.map((ins, r) => { const k = c.inst.indexOf(ins); return k < 0 ? p[r].map(() => 0) : c.pat[k].slice(); }) : JSON.parse(JSON.stringify(c.pat)));
  };

  // ---------- the panel ----------
  const noteName = (m, d) => { const x = 12 * (+m.params.oct.choice + 1) + m.v('root') + DSP.degreeToSemi(m.params.scale.choice, d + (+m.params.trans.choice || 0)); return DSP.NOTE_NAMES[((x % 12) + 12) % 12] + (Math.floor(x / 12) - 1); };
  let cells = [], drawing = null, head = -1;
  function draw() {
    const m = P.m; if (!m) return; box.innerHTML = ''; cells = []; head = -1;
    const bar = h('div', 'prbar'), t = h('b', 'prname'); t.textContent = m.name; bar.append(t);
    const pats = h('div', 'prpats'); for (let i = 0; i < 8; i++) { const b = h('button', 'pb' + (i === P.i ? ' cur' : '') + (m.hasNotes(i) ? ' has' : ''), L8[i]); b.type = 'button'; b.title = `Edit pattern ${L8[i]}${i === m.cur ? ' (playing now)' : ''}`; if (i === m.cur) b.classList.add('live'); b.onclick = () => { P.i = i; draw(); }; pats.append(b); } bar.append(pats);
    const len = lenOf(m), add = (txt, name, fn) => { const b = btn(txt, fn, 'mini'); b.title = name; bar.append(b); return b; };
    if (P.i !== m.cur) add('Play it', 'Switch to this pattern at the end of the one playing', () => { m.queue(P.i); setTimeout(draw, 50); });
    add('Copy', 'Copy this pattern', P.copy); const ps = add('Paste', 'Paste over this pattern', P.paste); ps.disabled = !P.clip;
    add('◀', 'Rotate one step earlier', () => change('rotate pattern', p => T.rotate(p, -1, len))); add('▶', 'Rotate one step later', () => change('rotate pattern', p => T.rotate(p, 1, len)));
    add('Reverse', 'Play it backwards', () => change('reverse pattern', p => T.reverse(p, len))); add('Double', 'Twice as fast', () => change('double pattern', T.double));
    if (!isDrum(m)) { add('Up', 'Every note one scale step higher', () => change('transpose up', p => T.transpose(p, 1))); add('Down', 'Every note one scale step lower', () => change('transpose down', p => T.transpose(p, -1))); }
    add('Clear', 'Empty this pattern', () => change('clear pattern', T.clear)); const x = add('Close', 'Close the editor', close); x.classList.add('prclose'); box.append(bar);
    isDrum(m) ? drawDrums(m) : drawRoll(m, len); mark();
  }
  const cellAt = e => { const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.prc'); return c && box.contains(c) ? c : null; };
  function stroke(el, start, over) { // one drag across cells is one undo step
    el.addEventListener('pointerdown', e => {
      const c = cellAt(e); if (!c || e.button) return; e.preventDefault(); drawing = E.within(P.L, () => H.shot()); start(c, e); over(c, e);
      const mv = ev => { const k = cellAt(ev); if (k) over(k, ev); }, up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); H.push(drawing, 'edit ' + P.m.name); drawing = null; redraw(); draw(); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }
  function drawRoll(m, len) {
    const g = h('div', 'prgrid'), p = pat(); let on = true, last = '';
    for (let d = 14; d >= -7; d--) {
      const l = h('div', 'prk' + (((d % 7) + 7) % 7 === 0 ? ' root' : '')); l.textContent = noteName(m, d); g.append(l);
      for (let s = 0; s < 16; s++) { const c = h('div', 'prc' + (s % 4 === 0 ? ' b' : '') + (s >= len ? ' off' : '') + (((d % 7) + 7) % 7 === 0 ? ' root' : '')); c.dataset.s = s; c.dataset.d = d; const st = p[s]; if (st.g && st.n === d) { c.classList.add('on'); if (st.a) c.classList.add('acc'); if (st.s) c.classList.add('sl'); } cells.push(c); g.append(c); }
    }
    stroke(g, c => { const st = p[+c.dataset.s]; on = !(st.g && st.n === +c.dataset.d); last = ''; }, c => {
      const s = +c.dataset.s, d = +c.dataset.d, key = s + '.' + d; if (key === last) return; last = key; const st = p[s];
      if (on) Object.assign(st, { n: d, g: 1 }); else if (st.n === d) st.g = 0;
      cells.forEach(x => { if (+x.dataset.s === s) x.classList.toggle('on', !!st.g && st.n === +x.dataset.d); });
    });
    const scr = h('div', 'prscroll'); scr.append(g); box.append(scr);
    // per-step lanes under the notes
    const ln = h('div', 'prgrid prlanes'), lane = (name, show, press, tip) => { const l = h('div', 'prk'); l.textContent = name; l.title = tip; ln.append(l); for (let s = 0; s < 16; s++) { const b = h('button', 'prl' + (s % 4 === 0 ? ' b' : '')); b.type = 'button'; const paint = () => { const [txt, lit] = show(p[s]); b.textContent = txt; b.classList.toggle('on', lit); }; b.setAttribute('aria-label', `${name} step ${s + 1}`); b.title = tip; b.onclick = e => { E.within(P.L, () => H.wrap(name.toLowerCase(), () => press(p[s], e))); paint(); redraw(); draw(); }; paint(); ln.append(b); } };
    lane('Accent', s => [s.a ? '•' : '', !!s.a], s => { s.a ^= 1; }, 'Play this step harder'); lane('Slide', s => [s.s ? '⌒' : '', !!s.s], s => { s.s ^= 1; }, 'Glide into the next step');
    lane('Repeat', s => [s.r > 1 ? '×' + s.r : '', s.r > 1], (s, e) => { s.r = ((s.r || 1) + (e.shiftKey ? 2 : 0)) % 4 + 1; }, 'Fast repeats inside the step'); lane('Chance', s => [(s.p ?? 1) < 1 ? Math.round(s.p * 100) : '', (s.p ?? 1) < 1], s => { const v = [1, 0.75, 0.5, 0.25]; s.p = v[(v.findIndex(x => x <= (s.p ?? 1)) + 1) % 4]; }, 'How often this step plays');
    box.append(ln);
    const used = p.filter(s => s.g).map(s => s.n), mid = used.length ? (Math.max(...used) + Math.min(...used)) / 2 : 3; if (P.scroll == null) requestAnimationFrame(() => { scr.scrollTop = (14 - mid) * 15 - scr.clientHeight / 2; }); else scr.scrollTop = P.scroll; scr.onscroll = () => { P.scroll = scr.scrollTop; };
  }
  function drawDrums(m) {
    const g = h('div', 'prgrid prdrums'), p = pat(); let v = 1;
    m.INST.forEach((ins, r) => { const l = h('div', 'prk'); l.textContent = ins; g.append(l); for (let s = 0; s < 16; s++) { const c = h('div', 'prc' + (s % 4 === 0 ? ' b' : '') + (p[r][s] ? ' on' : '') + (p[r][s] === 2 ? ' acc' : '')); c.dataset.s = s; c.dataset.r = r; cells.push(c); g.append(c); } });
    stroke(g, (c, e) => { const x = p[+c.dataset.r][+c.dataset.s]; v = e.shiftKey ? (x === 2 ? 1 : 2) : x ? 0 : 1; }, c => { p[+c.dataset.r][+c.dataset.s] = v; c.classList.toggle('on', v > 0); c.classList.toggle('acc', v === 2); });
    const scr = h('div', 'prscroll'); scr.append(g); box.append(scr, h('p', 'hint', 'Drag to draw or rub out hits. Hold Shift for accents.'));
  }
  // the playhead
  function mark() { const m = P.m; if (!m || box.hidden) return; const s = E.running && m.cur === P.i && m.pos >= 0 ? m.pos % 16 : -1; if (s === head) return; head = s; for (const c of cells) c.classList.toggle('now', +c.dataset.s === s); }
  setInterval(mark, 60);
  function open(m, L = E.V) { P.m = m; P.L = L; P.i = m.view ?? m.cur; P.scroll = null; box.hidden = false; draw(); }
  function close() { box.hidden = true; P.m = null; }
  box.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); e.stopPropagation(); } if ((e.ctrlKey || e.metaKey) && !e.target.closest('input')) { if (e.key === 'c') { P.copy(); e.preventDefault(); } if (e.key === 'v') { P.paste(); e.preventDefault(); } } });
  E.on('modules', () => { if (P.m && E.layers[P.L].mods[P.m.id] !== P.m) close(); });
  E.on('undo', () => { if (P.m) { const m = E.layers[P.L].mods[P.m.id]; if (m) { P.m = m; draw(); } else close(); } });
  UI.decorate.push((m, el, L) => {
    if (m.kind !== 'StepSeq' && m.kind !== 'Drums' && m.kind !== 'SC808') return;
    const b = h('button', 'modb modedit', 'Edit'); b.type = 'button'; b.title = isDrum(m) ? 'Open the big hit grid' : 'Open the piano roll'; b.onclick = () => (P.m === m && !box.hidden ? close() : open(m, L)); el.querySelector('.mod-h .modfold, .mod-h .modx, .mod-h .modlock').before(b);
  });
  return Object.assign(P, { open, close, draw });
})();
