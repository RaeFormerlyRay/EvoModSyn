// dock.js: the panels around the case. Everything that used to sit behind a menu or a pop-up has a panel here, on the
// left (the performer) or the right (the rack). A panel folds to its title, a whole side folds to a strip of names, and
// the page remembers which ones you keep open.
'use strict';
const Dock = (() => {
  const E = Engine, h = UI.h, $ = s => document.querySelector(s), KEY = 'patchmind.desk';
  const docks = { L: $('#dockL'), R: $('#dockR') }, secs = {};
  let st = {}; try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* no storage */ }
  st.open ||= {}; st.off ||= { L: innerWidth < 1100, R: innerWidth < 1560 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* no storage */ } };
  ['wood_top', 'wood_bottom', 'wood_side'].forEach(UI.sheet);

  for (const [side, d] of Object.entries(docks)) for (const el of d.querySelectorAll('.dp')) {
    const name = el.dataset.panel, head = el.querySelector('.dph'), body = el.querySelector('.dpb'), title = head.textContent; secs[name] = { name, side, el, head, body, title }; head.dataset.pop = '';
    const t = h('button', 'dtab', el.dataset.tab || title); t.type = 'button'; t.dataset.full = title; t.onclick = () => name === 'add' ? Browse.open() : open(name); d.querySelector('.dtabs').append(t);
    if (!head.id) head.onclick = () => toggle(name);
  }
  const isOpen = n => secs[n].el.classList.contains('open') && !st.off[secs[n].side];
  // panels that are drawn when they open: Session's (patches, record, scenes, keys) and the two below
  function render(name) { const s = secs[name], f = Session.PANELS[name]; if (!f || s.keep) return; s.body.innerHTML = ''; s.body.className = 'dpb pop-' + name; f(s.body); }
  function toggle(name, on) { const s = secs[name]; on = on ?? !s.el.classList.contains('open'); s.el.classList.toggle('open', on); s.head.setAttribute('aria-expanded', on); st.open[name] = on; save(); if (on) render(name); }
  function side(k, on) { st.off[k] = !on; docks[k].classList.toggle('off', !on); save(); requestAnimationFrame(() => UI.layout()); }
  // open a panel wherever it is, and bring it into view. Pressing its own title again folds it
  function open(name, anchor) {
    const s = secs[name]; if (!s) return null; if (anchor && anchor === s.head && isOpen(name)) { toggle(name, false); return s.body; }
    if (st.off[s.side]) side(s.side, true); toggle(name, true); s.el.scrollIntoView({ block: 'nearest' }); if (anchor !== s.head) { s.el.classList.remove('ping'); void s.el.offsetWidth; s.el.classList.add('ping'); } return s.body;
  }
  for (const k of ['L', 'R']) docks[k].querySelector('.dbtn').onclick = () => side(k, false);

  // ---------- the Module panel: everything about the module you touched last ----------
  const box = secs.module.body; let sel = null, rows = [];
  const mod = () => sel && E.layers[sel.L].mods[sel.id], within = f => E.within(sel.L, f);
  function select(L, id) { if (sel?.L === L && sel.id === id && mod() === sel.m) return; sel = { L, id, m: E.layers[L].mods[id] }; for (const x of document.querySelectorAll('.mod.sel')) x.classList.remove('sel'); if (isOpen('module')) draw(); }
  document.addEventListener('pointerdown', e => { const m = e.target.closest?.('.mod'); if (m && !e.target.closest('.modx')) select(+m.dataset.layer, m.dataset.mod); }, true);
  function draw() {
    const m = mod(); box.innerHTML = ''; rows = []; if (!m) { sel = null; box.append(h('p', 'hint', 'Touch a module and its presets, settings and modulation show up here.')); return; }
    const el = within(() => UI.modEls[m.id]), t = h('h3'); t.textContent = m.name; const d = Catalog.get(m.kind)?.desc; box.append(t); if (d) { const p = h('p', 'hint'); p.textContent = d + '.'; box.append(p); }
    const tools = h('div', 'row'), press = (cls, txt) => { const b = el?.querySelector('.mtools ' + cls); if (b) tools.append(Session.btn(txt, () => { b.click(); if (mod()) draw(); }, 'mini')); };
    press('.modedit', 'Edit pattern'); press('.modlock', m.paramOrder.every(k => m.params[k].locked) ? 'Unlock' : 'Lock from AI'); press('.modfold', el?.classList.contains('folded') ? 'Unfold' : 'Fold'); press('.modx', 'Remove'); box.append(tools);
    const mods = h('div', 'mlist'); box.append(mods); drawMods(mods);
    if (m.paramOrder.length && !['clock', 'monitor'].includes(m.id)) { const p = h('details', 'msec'); p.open = st.presets !== false; p.ontoggle = () => { st.presets = p.open; save(); }; p.append(h('summary', '', 'Presets')); const b = h('div', 'pop-presets'); p.append(b); box.append(p); Browse.presets(m, sel.L, b); }
    const s = h('details', 'msec'); s.open = st.settings !== false; s.ontoggle = () => { st.settings = s.open; save(); }; s.append(h('summary', '', 'Settings')); const g = h('div', 'mset'); s.append(g); box.append(s);
    for (const k of m.paramOrder) { if (m.kind === 'Mixer' && /^[mog]\d$/.test(k)) continue; g.append(row(m.params[k])); }
    paint();
  }
  // one line per knob: a slider, a list of positions or a tick box
  function row(p) {
    const l = h('label', 'mrow'), n = h('span'); n.textContent = p.label; let c, v = null;
    if (p.isSwitch) { c = h('input'); c.type = 'checkbox'; c.onchange = () => within(() => p.setNorm(c.checked ? 1 : 0)); v = h('output'); }
    else if (p.steps) { c = h('select'); p.steps.forEach((s, i) => { const o = h('option'); o.value = i; o.textContent = s; c.append(o); }); c.onchange = () => within(() => p.setNorm(+c.value / (p.steps.length - 1))); }
    else { c = h('input'); c.type = 'range'; c.min = 0; c.max = 1000; c.oninput = () => { within(() => p.setNorm(+c.value / 1000)); paint(); }; c.ondblclick = () => within(() => p.setNorm(p.defN)); v = h('output'); }
    l.append(n, c); if (v) l.append(v); l._p = p; rows.push({ p, c, v }); return l;
  }
  function paint() {
    for (const { p, c, v } of rows) {
      if (p.isSwitch) { if (c.checked !== p.n > 0.5) c.checked = p.n > 0.5; } else { const x = String(Math.round(p.n * (p.steps ? p.steps.length - 1 : 1000))); if (c.value !== x && document.activeElement !== c) c.value = x; }
      if (v) { const t = p.display(); if (v.textContent !== t) v.textContent = t; }
    }
  }
  function drawMods(b) {
    const m = mod(), cs = m ? E.layers[sel.L].cables.filter(c => c.to.mod === m.id && c.to.port[0] === '@') : []; b.innerHTML = '';
    if (!cs.length) { b.append(h('p', 'hint', 'To modulate anything here, drag a cable from an output onto a knob or a switch.')); return; }
    b.append(h('h4', '', 'Modulated by cable'));
    for (const c of cs) {
      const p = m.params[c.to.port.slice(1)], r = h('div', 'mmod'), t = h('span'), x = Session.btn('Unplug', () => within(() => E.disconnect(c)), 'mini'); t.textContent = `${p.label} from ${E.layers[sel.L].mods[c.from.mod]?.name || c.from.mod} ${c.from.port}`; r.style.setProperty('--cc', UI.plastic(c.color)); r.append(t, x);
      if (!p.isSwitch) { const s = h('input'), o = h('output'); s.type = 'range'; s.min = -100; s.max = 100; s.value = Math.round(p.modDepth * 100); s.setAttribute('aria-label', `How far the cable turns ${p.label}`); const say = () => { o.textContent = `${s.value > 0 ? '+' : ''}${s.value}%`; }; s.oninput = () => { within(() => E.setModDepth(m.id, p.key, +s.value / 100)); say(); }; s.ondblclick = () => { s.value = 0; s.oninput(); }; say(); r.append(s, o); }
      b.append(r);
    }
  }
  const mlist = () => { const b = box.querySelector('.mlist'); if (b && isOpen('module') && !b.contains(document.activeElement?.type === 'range' ? document.activeElement : null)) drawMods(b); };
  E.on('change', ev => { if (sel && ev.cable?.to.port[0] === '@' && ev.cable.to.mod === sel.id && E.L === sel.L) requestAnimationFrame(mlist); }); E.on('moddepth', d => { if (sel?.id === d.id && document.activeElement?.type !== 'range') mlist(); });
  E.on('modules', () => { if (sel && mod() !== sel.m) requestAnimationFrame(() => { if (sel && mod() !== sel.m) { if (mod()) sel.m = mod(); if (isOpen('module')) draw(); } }); });
  setInterval(() => { if (rows.length && isOpen('module') && !document.hidden) paint(); }, 250);
  Session.PANELS.module = draw; secs.module.keep = false;

  // the display shows two lines of what the performer is doing; a click shows the rest
  $('#thought').onclick = () => $('#thought').classList.toggle('all');

  // every script has run: put the panels the way they were left
  const start = () => { for (const k of ['L', 'R']) side(k, !st.off[k]); for (const n in secs) toggle(n, st.open[n] ?? secs[n].el.classList.contains('open')); };
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start) : start();
  return { open, toggle, side, select, has: n => !!secs[n], isOpen, body: n => secs[n].body, title: n => secs[n].title, redraw: () => isOpen('module') && draw() };
})();
