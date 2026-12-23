// rackview.js: getting around a big rack. Zoom out, a small map, drag modules by their header, fold modules away.
'use strict';
const RackView = (() => {
  const E = Engine, h = UI.h, $ = s => document.querySelector(s), wrap = $('#rackwrap'), rack = $('#rack'), H = Session.History, btn = Session.btn;
  const S = { zoom: 1 }, folded = [new Set(), new Set()], elOf = (L, id) => E.within(L, () => UI.modEls[id]);

  // ---------- zoom ----------
  // keeps the point under the pointer (or the middle of the view) where it is
  S.setZoom = (z, cx, cy) => {
    z = Math.max(0.3, Math.min(1.25, z)); if (Math.abs(z - 1) < 0.04) z = 1; const r = wrap.getBoundingClientRect(), x = cx == null ? r.width / 2 : cx - r.left, y = cy == null ? r.height / 2 : cy - r.top, k = z / S.zoom;
    const fx = (wrap.scrollLeft + x) * k - x, fy = (wrap.scrollTop + y) * k - y; S.zoom = z; rack.style.setProperty('--rz', z); lab.textContent = Math.round(z * 100) + '%'; UI.layout();
    wrap.scrollLeft = fx; wrap.scrollTop = fy; drawMap();
  };
  S.fit = () => { if (S.zoom < 0.999 && S.fitted) { S.fitted = false; S.setZoom(1); return; } let lo = 0.3, hi = 1; $('#cables').style.height = $('#cables').style.width = '0'; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; rack.style.setProperty('--rz', m); if (rack.scrollHeight <= wrap.clientHeight + 4 && rack.scrollWidth <= wrap.clientWidth + 4) lo = m; else hi = m; } S.fitted = true; S.setZoom(lo); wrap.scrollTo(0, 0); };
  const lab = btn('100%', () => S.setZoom(1), 'zlab'); lab.title = 'Back to full size';
  const box = h('div', 'zoomer'); const zo = btn('−', () => S.setZoom(S.zoom - 0.12)), zi = btn('+', () => S.setZoom(S.zoom + 0.12)), fit = btn('See all', () => S.fit());
  zo.setAttribute('aria-label', 'Zoom out'); zi.setAttribute('aria-label', 'Zoom in'); fit.title = 'Shrink the rack until every module fits; press again to go back'; box.append(zo, lab, zi, fit); $('#cpu').before(box);
  wrap.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey) || e.target.closest('.dial')) return; e.preventDefault(); S.setZoom(S.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX, e.clientY); }, { passive: false });

  // ---------- map ----------
  const map = h('div', 'rmap'), cv = h('canvas'); map.append(cv); map.title = 'Map of the rack: drag to move'; map.hidden = true; $('#rackrow').append(map);
  const mapBtn = btn('Map', () => { const on = map.classList.toggle('pin'); mapBtn.setAttribute('aria-pressed', on); drawMap(); }); mapBtn.title = 'Keep the map of the rack on screen'; mapBtn.setAttribute('aria-pressed', false); box.append(mapBtn);
  let sc = 1, queued = false;
  function drawMap() {
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false; const W = rack.scrollWidth, Hh = rack.scrollHeight, big = Hh > wrap.clientHeight * 1.25 || W > wrap.clientWidth * 1.25; map.hidden = !big; if (!big) return;
      const w = 132, ht = Math.min(170, Math.max(40, w * Hh / W)); sc = Math.min(w / W, ht / Hh); const d = Math.min(2, devicePixelRatio || 1); cv.width = w * d; cv.height = ht * d; cv.style.width = w + 'px'; cv.style.height = ht + 'px';
      const g = cv.getContext('2d'); g.scale(d, d); const rr = rack.getBoundingClientRect();
      rack.querySelectorAll('.mod').forEach(m => { const r = m.getBoundingClientRect(); if (!r.width) return; g.globalAlpha = m.classList.contains('ai-focus') ? 1 : 0.75; g.fillStyle = m.style.getPropertyValue('--stripe') || '#888'; g.fillRect((r.left - rr.left) * sc, (r.top - rr.top) * sc, Math.max(2, r.width * sc - 1), Math.max(2, r.height * sc - 1)); });
      g.globalAlpha = 1; g.strokeStyle = '#fff'; g.strokeRect(wrap.scrollLeft * sc + 0.5, wrap.scrollTop * sc + 0.5, Math.min(w, wrap.clientWidth * sc) - 1, Math.min(ht, wrap.clientHeight * sc) - 1);
    });
  }
  const go = e => { const r = cv.getBoundingClientRect(); wrap.scrollLeft = (e.clientX - r.left) / sc - wrap.clientWidth / 2; wrap.scrollTop = (e.clientY - r.top) / sc - wrap.clientHeight / 2; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); go(e); }); cv.addEventListener('pointermove', e => { if (cv.hasPointerCapture(e.pointerId)) go(e); });
  let mapT = 0; const peekMap = () => { map.classList.add('on'); clearTimeout(mapT); mapT = setTimeout(() => map.classList.remove('on'), 1400); }; // there while you move around, out of the way the rest of the time
  wrap.addEventListener('scroll', () => { drawMap(); peekMap(); }, { passive: true }); E.on('modules', drawMap); E.on('view', drawMap); new ResizeObserver(drawMap).observe(rack); new ResizeObserver(drawMap).observe(wrap);

  // ---------- fold a module down to its name and jacks ----------
  S.fold = (L, id, on) => { const el = elOf(L, id); if (!el) return; on = on ?? !folded[L].has(id); on ? folded[L].add(id) : folded[L].delete(id); el.classList.toggle('folded', on); const b = el.querySelector('.modfold'); if (b) { b.textContent = on ? '+' : '–'; b.title = on ? 'Open this module' : 'Fold this module down to its jacks'; b.setAttribute('aria-expanded', !on); } UI.layout(); };
  S.isFolded = (L, id) => folded[L].has(id);

  // ---------- drag a module by its header ----------
  const mods = lane => [...lane.children].map(c => c.dataset.mod).filter(Boolean);
  function drag(el, L, id) {
    const hd = el.querySelector('.mod-h');
    hd.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button')) return; e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, lane = el.parentNode; let on = false, before = null;
      const move = ev => {
        if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return; on = true; before = mods(lane); el.classList.add('dragging'); hd.setPointerCapture(ev.pointerId); }
        // scroll when the pointer nears the edge of the rack
        const w = wrap.getBoundingClientRect(); if (ev.clientY < w.top + 40) wrap.scrollTop -= 14; else if (ev.clientY > w.bottom - 40) wrap.scrollTop += 14;
        const t = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.classList?.contains('mod') && x !== el && x.parentNode === lane); if (!t) return;
        const r = t.getBoundingClientRect(), after = ev.clientX > r.left + r.width / 2, ref = after ? t.nextSibling : t; if (ref !== el && ref !== el.nextSibling || (after && ref == null && lane.lastChild !== el)) { lane.insertBefore(el, ref); UI.layout(); }
      };
      const up = () => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); if (!on) return; el.classList.remove('dragging');
        const ids = mods(lane); if (ids.join() === before.join()) return;
        before.forEach(x => lane.append(elOf(L, x))); H.wrap('move ' + E.layers[L].mods[id].name, () => Layers.reorder(L, ids)); UI.layout(); drawMap();
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    });
  }
  UI.decorate.push((m, el, L) => {
    const b = h('button', 'modb modfold', '–'); b.type = 'button'; b.setAttribute('aria-label', 'Fold ' + m.name); b.title = 'Fold this module down to its jacks'; b.onclick = () => S.fold(L, m.id); (el.querySelector('.mod-h .modx') || el.querySelector('.mod-h .modlock')).before(b);
    drag(el, L, m.id); if (folded[L].has(m.id)) S.fold(L, m.id, true);
  });
  S.save = () => ({ zoom: S.zoom, folded: folded.map(s => [...s]) });
  S.load = v => { for (const L of [0, 1]) { for (const id of [...folded[L]]) S.fold(L, id, false); folded[L].clear(); for (const id of v?.folded?.[L] || []) S.fold(L, id, true); } if (v?.zoom) S.setZoom(v.zoom); };
  window.RackView = S; return S;
})();
