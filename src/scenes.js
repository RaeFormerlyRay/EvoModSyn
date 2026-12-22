// scenes.js: eight snapshots of the whole rack. Recall one on the next bar line, glide every knob to it over a few bars,
// or hold a point between two of them with the morph slider.
'use strict';
const Scenes = (() => {
  const E = Engine, h = UI.h, $ = s => document.querySelector(s), H = Session.History;
  const S = { slots: Array(8).fill(null), cur: -1, bars: 0, morphing: null, a: 0, b: 1, x: 0 };
  const mods = L => E.layers[L].mods;
  S.store = i => { S.slots[i] = { name: S.slots[i]?.name || 'Scene ' + (i + 1), at: Date.now(), shot: H.shot() }; S.cur = i; redraw(); };
  S.clear = i => { S.slots[i] = null; if (S.cur === i) S.cur = -1; redraw(); };
  const barTime = n => { const sd = E.sixteenth(), k = (16 - (E.step % 16)) % 16; let t = E.nextTime + k * sd; if (t < E.ctx.currentTime + 0.02) t += 16 * sd; return t + n * 16 * sd; };
  // modules, cables and patterns switch at once; continuous knobs glide over `bars`, switches flip at the start
  S.recall = (i, bars = S.bars, quant = true) => {
    const s = S.slots[i]; if (!s) return false;
    const go = () => {
      const ds = H.diff(H.shot(), s.shot), glide = [];
      for (const d of ds) d.params = d.params.filter(p => { const m = mods(d.L)[p.id], pr = m?.params[p.k]; if (!pr || pr.locked) return false; if (!bars || pr.steps) return true; glide.push({ p: pr, from: pr.n, to: p.b, L: d.L }); return false; });
      H.play(ds, 'b'); S.cur = i; S.morphing = null;
      if (glide.length) { const t0 = E.ctx.currentTime, dur = bars * 16 * E.sixteenth(); S.morphing = { glide, t0, dur, i }; }
      E.fire('scene', { i, bars }); redraw();
    };
    if (quant && E.running) { S.queued = i; E.at(barTime(0), () => { if (S.queued === i) { S.queued = null; go(); } }); redraw(); } else go();
    return true;
  };
  setInterval(() => { const m = S.morphing; if (!m) return; const x = DSP.clamp((E.ctx.currentTime - m.t0) / m.dur); for (const g of m.glide) if (!g.p.mod.disposed) E.within(g.L, () => g.p.setNorm(g.from + (g.to - g.from) * x)); if (x >= 1) { S.morphing = null; redraw(); } }, 30);
  // hold a point between two scenes: knobs of modules that both have
  S.morph = x => {
    S.x = x; const A = S.slots[S.a]?.shot, B = S.slots[S.b]?.shot; if (!A || !B) return false; S.morphing = null;
    for (const L of [0, 1]) { const bm = new Map((B[L]?.mods || []).map(m => [m.id, m])); for (const ma of A[L]?.mods || []) { const mb = bm.get(ma.id), m = mods(L)[ma.id]; if (!mb || !m || mb.kind !== ma.kind) continue; E.within(L, () => { for (const k of m.paramOrder) { const p = m.params[k], u = ma.params[k], v = mb.params[k]; if (u == null || v == null || u === v || p.locked) continue; p.setNorm(p.steps ? (x < 0.5 ? u : v) : u + (v - u) * x); } }); } }
    return true;
  };
  S.save = () => S.slots; S.load = s => { S.slots = Array.from({ length: 8 }, (_, i) => s?.[i] || null); S.cur = -1; S.morphing = null; redraw(); };

  let box = null; const redraw = () => { if (box?.isConnected && !box.hidden && box.classList.contains('pop-scenes')) draw(); };
  function draw() {
    const p = box, B = Session.btn; p.innerHTML = ''; p.append(h('h3', '', 'Scenes'));
    const g = h('div', 'scgrid');
    S.slots.forEach((s, i) => {
      const c = h('div', 'scene' + (s ? ' has' : '') + (i === S.cur ? ' cur' : '') + (i === S.queued ? ' queued' : '')), b = h('button', 'scbig'); b.type = 'button'; const n = h('b'); n.textContent = s ? s.name : 'Empty'; b.append(h('span', '', String(i + 1)), n); b.title = s ? 'Go to this scene (Shift+' + (i + 1) + ')' : 'Store the rack here'; b.onclick = () => s ? S.recall(i) : S.store(i); c.append(b);
      if (s) { const r = h('div', 'scrow'); r.append(B('Store', () => { S.store(i); UI.flashMsg(`Scene ${i + 1} updated`); }, 'mini'), B('Name', () => { const inp = h('input', 'txt'); inp.value = s.name; n.replaceWith(inp); inp.focus(); inp.select(); inp.onclick = e => e.stopPropagation(); const ok = () => { s.name = inp.value.trim() || s.name; draw(); }; inp.onblur = ok; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); }; }, 'mini'), B('Clear', () => S.clear(i), 'mini')); c.append(r); }
      g.append(c);
    });
    p.append(g); const l = h('label', 'popsel'); l.append(h('span', '', 'Change scenes')); const sel = h('select'); for (const [v, t] of [[0, 'At once, on the bar'], [1, 'Glide over 1 bar'], [2, 'Glide over 2 bars'], [4, 'Glide over 4 bars'], [8, 'Glide over 8 bars'], [16, 'Glide over 16 bars']]) { const o = h('option'); o.value = v; o.textContent = t; if (v === S.bars) o.selected = true; sel.append(o); } sel.onchange = () => { S.bars = +sel.value; }; l.append(sel); p.append(l);
    const full = S.slots.map((s, i) => s ? i : -1).filter(i => i >= 0);
    if (full.length > 1) {
      if (!S.slots[S.a]) S.a = full[0]; if (!S.slots[S.b] || S.b === S.a) S.b = full.find(i => i !== S.a);
      const r = h('div', 'poprow morphrow'), pick = k => { const s = h('select'); s.setAttribute('aria-label', 'Morph ' + (k === 'a' ? 'from' : 'to')); full.forEach(i => { const o = h('option'); o.value = i; o.textContent = `${i + 1} ${S.slots[i].name}`; if (S[k] === i) o.selected = true; s.append(o); }); s.onchange = () => { S[k] = +s.value; }; return s; }, x = h('input'); x.type = 'range'; x.min = 0; x.max = 1000; x.value = S.x * 1000; x.setAttribute('aria-label', 'Morph position'); x.oninput = () => S.morph(+x.value / 1000); r.append(pick('a'), x, pick('b')); p.append(h('h3', '', 'Morph'), r);
    }
  }
  Session.PANELS.scenes = p => { box = p; draw(); };
  $('#scenesbtn').onclick = e => Session.openPanel('scenes', e.currentTarget);
  document.addEventListener('keydown', e => { if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('textarea, input, select')) return; const m = /^Digit([1-8])$/.exec(e.code); if (m && S.slots[m[1] - 1]) { e.preventDefault(); e.stopPropagation(); S.recall(m[1] - 1); } }, true);
  window.Scenes = S; return S;
})();
