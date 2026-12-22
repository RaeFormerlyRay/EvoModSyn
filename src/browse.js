// browse.js: find a module (search, categories, favourites, pictures, what goes well with it) and the preset menu that
// every module carries in its header. All of the text comes from catalog.js.
'use strict';
const Browse = (() => {
  const E = Engine, h = UI.h, $ = s => document.querySelector(s), H = Session.History, btn = Session.btn;
  const THUMB = {/*BUILD:THUMBS*/};
  const thumb = k => THUMB[k] || new URL(`assets/thumbs/${k}.webp`, document.baseURI).href;
  const title = k => (Mods.TYPES[k]?.label || k).replace(/ \(.*$/, '');
  const S = { cat: 'All', q: '', pick: null, last: null };
  let favs = new Set(), recent = [];
  Session.store.get('favs').then(v => { if (Array.isArray(v)) favs = new Set(v); }).catch(() => {});
  // the module you touched last is what "goes well with" starts from
  document.addEventListener('pointerdown', e => { const el = e.target.closest?.('.mod'); if (el) S.last = E.layers[+el.dataset.layer]?.mods[el.dataset.mod]?.kind || S.last; }, true);

  // ---------- the browser ----------
  const back = h('div', 'browse'); back.hidden = true; document.body.append(back);
  back.innerHTML = `<div class="bbox" role="dialog" aria-modal="true" aria-label="Add a module">
    <div class="bhead"><input class="bsearch" type="search" placeholder="Search by name or sound: warm filter, random, dub" aria-label="Search modules"><button class="btn bclose" type="button">Close</button></div>
    <div class="bmain"><nav class="bcats" aria-label="Categories"></nav><div class="bgrid" tabindex="-1"></div><aside class="binfo"></aside></div></div>`;
  const inp = back.querySelector('.bsearch'), cats = back.querySelector('.bcats'), grid = back.querySelector('.bgrid'), info = back.querySelector('.binfo');
  const all = () => Object.keys(Catalog.KINDS).filter(k => Mods.TYPES[k] && k !== 'Tape');
  function list() {
    if (S.q.trim()) { const r = Catalog.match(S.q).filter(x => Mods.TYPES[x.kind] && x.kind !== 'Tape'), full = r.filter(x => x.all); return (full.length > 2 ? full : r).map(x => x.kind).slice(0, 24); }
    if (S.cat === 'Favourites') return all().filter(k => favs.has(k));
    if (S.cat === 'All') return all();
    return all().filter(k => Catalog.KINDS[k].cat === S.cat);
  }
  function card(k) {
    const c = h('button', 'bcard' + (k === S.pick ? ' on' : '')); c.type = 'button'; c.dataset.kind = k;
    const im = h('span', 'bpic'), i = new Image(); i.loading = 'lazy'; i.alt = ''; i.src = thumb(k); im.append(i);
    const b = h('b'); b.textContent = title(k); const s = h('span', 'bdesc'); s.textContent = Catalog.KINDS[k].desc; c.append(im, b, s);
    if (favs.has(k)) c.append(h('i', 'bfav', '★'));
    c.onclick = () => select(k); c.ondblclick = () => add(k);
    return c;
  }
  function draw() {
    cats.innerHTML = '';
    for (const c of ['All', 'Favourites', ...Catalog.CATS]) { const n = c === 'All' ? all().length : c === 'Favourites' ? favs.size : all().filter(k => Catalog.KINDS[k].cat === c).length; const b = h('button', 'bcat' + (c === S.cat && !S.q ? ' on' : '')); b.type = 'button'; b.append(c, h('span', '', String(n))); b.onclick = () => { S.cat = c; S.q = inp.value = ''; draw(); }; cats.append(b); }
    grid.innerHTML = ''; const ks = list();
    // with nothing searched for, start from the module you were just working on
    const near = S.cat === 'All' && !S.q && S.last && (Catalog.get(S.last)?.goes || []).filter(k => Mods.TYPES[k]);
    if (near?.length) { grid.append(h('h4', '', `Goes well with ${title(S.last)}`)); near.forEach(k => grid.append(card(k))); grid.append(h('h4', '', 'All modules')); }
    ks.forEach(k => grid.append(card(k)));
    if (!ks.length) grid.append(h('p', 'hint', S.cat === 'Favourites' && !S.q ? 'No favourites yet. Open a module and press the star.' : 'Nothing matches. Try a simpler word, such as bass, delay or random.'));
    detail();
  }
  function select(k) { S.pick = k; grid.querySelectorAll('.bcard').forEach(c => c.classList.toggle('on', c.dataset.kind === k)); detail(); }
  function detail() {
    const k = S.pick; info.innerHTML = ''; if (!k) { info.append(h('p', 'hint', 'Pick a module to see what it does. Double-click one to add it straight away.')); return; }
    const d = Catalog.KINDS[k], i = new Image(); i.src = thumb(k); i.alt = title(k) + ' panel'; i.className = 'bbig';
    const t = h('h3'); t.textContent = title(k); const p = h('p'); p.textContent = d.desc + '.';
    const cost = d.cost >= 2 ? 'Heavy on the CPU' : d.cost >= 1 ? 'Average CPU use' : 'Light on the CPU', have = E.order.filter(id => E.mods[id].kind === k).length;
    info.append(i, t, p, h('p', 'hint', `${d.cat}. ${cost}.${have ? ` ${have} in the rack already.` : ''}`));
    const row = h('div', 'poprow'), f = btn(favs.has(k) ? '★ Favourite' : '☆ Favourite', () => { favs.has(k) ? favs.delete(k) : favs.add(k); Session.store.set('favs', [...favs]).catch(() => {}); draw(); }); f.setAttribute('aria-pressed', favs.has(k));
    row.append(btn('Add to rack', () => add(k), 'primary'), f); info.append(row);
    const ps = Object.keys(d.presets); if (ps.length) { info.append(h('h4', '', 'Add with a preset')); const r = h('div', 'poprow'); ps.forEach(n => r.append(btn(n, () => add(k, n), 'mini'))); info.append(r); }
    const g = d.goes.filter(x => Mods.TYPES[x]); if (g.length) { info.append(h('h4', '', 'Goes well with')); const r = h('div', 'bgoes'); g.forEach(x => { const b = h('button', 'bgo'), im = new Image(); b.type = 'button'; im.src = thumb(x); im.alt = ''; const s = h('span'); s.textContent = title(x); b.append(im, s); b.onclick = () => { S.q = inp.value = ''; if (S.cat !== 'All') { S.cat = 'All'; draw(); } select(x); grid.querySelector(`.bcard.on`)?.scrollIntoView({ block: 'nearest' }); }; r.append(b); }); info.append(r); }
  }
  function add(k, preset) {
    let id; const L = E.V;
    E.within(L, () => H.wrap('add ' + title(k), () => { id = UI.createModule(k); if (id && preset) Catalog.applyPreset(E.mods[id], Catalog.KINDS[k].presets[preset]); }));
    if (!id) { UI.flashMsg('That module could not be added.'); return null; }
    E.layers[L].mods[id].mine = true; // the performer's tidying leaves modules you added alone
    recent = [k, ...recent.filter(x => x !== k)].slice(0, 8); close();
    const el = E.within(L, () => UI.modEls[id]); requestAnimationFrame(() => el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
    AI.log('sys', `added ${E.layers[L].mods[id].name}${preset ? ` (${preset})` : ''}`); return id;
  }
  function open(q = '') { S.q = inp.value = q; back.hidden = false; Session.closePanel(); draw(); inp.focus(); }
  function close() { if (back.hidden) return; back.hidden = true; $('#browse').focus({ preventScroll: true }); }
  let deb = 0;
  inp.oninput = () => { clearTimeout(deb); deb = setTimeout(() => { S.q = inp.value; draw(); const f = grid.querySelector('.bcard'); if (S.q && f) select(f.dataset.kind); }, 80); };
  back.addEventListener('keydown', e => {
    e.stopPropagation(); // typing here must not play notes or fire shortcuts
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Enter' && e.target === inp && S.pick) { e.preventDefault(); add(S.pick); return; }
    if (e.key === 'Tab') { const f = [...back.querySelectorAll('button, input')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
  });
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); }); back.querySelector('.bclose').onclick = close;
  $('#browse').onclick = () => open();

  // ---------- presets on every module ----------
  const mine = async kind => (await Session.store.get('presets:' + kind)) || {};
  async function savePreset(m, name) { const all = await mine(m.kind); all[name] = { set: Catalog.read(m), extra: m.getData ? JSON.parse(JSON.stringify(m.getData())) : null }; await Session.store.set('presets:' + m.kind, all); }
  let target = null;
  Session.PANELS.presets = async p => {
    const { m, L } = target, use = (name, fn) => () => { E.within(L, () => H.wrap(name + ' on ' + m.name, fn)); m._preset = name; mark(m); };
    const t = h('h3'); t.textContent = m.name + ' presets'; p.append(t);
    const fac = Catalog.get(m.kind)?.presets || {}, l = h('div', 'poplist');
    for (const [n, set] of Object.entries(fac)) l.append(rowFor(n, use(n, () => Catalog.applyPreset(m, set)), m._preset === n));
    p.append(l); const own = h('div', 'poplist'); p.append(own);
    const drawOwn = async () => { const a = await mine(m.kind); own.innerHTML = ''; for (const [n, o] of Object.entries(a)) { const r = rowFor(n, use(n, () => { Catalog.applyPreset(m, o.set); if (o.extra && m.setData) m.setData(JSON.parse(JSON.stringify(o.extra))); }), m._preset === n); r.append(btn('Delete', async () => { const b = await mine(m.kind); delete b[n]; await Session.store.set('presets:' + m.kind, b); drawOwn(); }, 'mini')); own.append(r); } };
    await drawOwn();
    const r = h('div', 'poprow'), i = h('input', 'txt'); i.placeholder = 'Name this sound'; i.setAttribute('aria-label', 'Preset name');
    const sv = async () => { const n = i.value.trim(); if (!n) { i.focus(); return; } await savePreset(m, n); m._preset = n; mark(m); i.value = ''; await drawOwn(); UI.flashMsg(`Saved ${n}`); };
    i.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') sv(); if (e.key === 'Escape') Session.closePanel(); }; r.append(i, btn('Save', sv)); p.append(r);
    p.append(btn('Back to the module’s defaults', use('Defaults', () => m.paramOrder.forEach(k => { const x = m.params[k]; if (!x.locked && k !== 'level') x.setNorm(x.defN); }))));
  };
  function rowFor(n, fn, on) { const r = h('div', 'prow' + (on ? ' on' : '')), b = h('button', 'pname'), t = h('b'); b.type = 'button'; t.textContent = n; b.append(t); b.onclick = () => { fn(); r.parentNode.parentNode.querySelectorAll('.prow').forEach(x => x.classList.toggle('on', x === r)); }; r.append(b); return r; }
  const mark = m => { if (m._pbtn) m._pbtn.title = `Presets for ${m.name}${m._preset ? ` (${m._preset})` : ''}`; };
  UI.decorate.push((m, el, L) => {
    if (!m.paramOrder.length || ['clock', 'monitor'].includes(m.id)) return;
    const b = h('button', 'modb', '▾'); b.type = 'button'; b.dataset.pop = ''; b.setAttribute('aria-label', 'Presets for ' + m.name); m._pbtn = b; mark(m);
    b.onclick = e => { target = { m, L }; Session.openPanel('presets', e.currentTarget); }; el.querySelector('.mod-h .nm').after(b);
  });
  return Object.assign(S, { open, close, add, title, thumb, savePreset, list, get favs() { return favs; } });
})();
