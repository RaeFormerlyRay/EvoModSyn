// handcam.js — split screen: a second live view of the rack that follows hand 2 while the main view follows hand 1.
// The rack exists once in the page, so this view redraws it onto a canvas: panels, displays, knobs, step and drum
// cells, jacks, cables and both hands.
'use strict';
(() => {
  const E = Engine, $ = s => document.querySelector(s);
  const row = $('#rackrow'), cam = $('#handcam'), cv = $('#camcv'), rack = $('#rack');
  const imgs = {}; // pictures by url
  const picture = url => { let im = imgs[url]; if (!im) { im = imgs[url] = new Image(); im.src = url; } return im.complete && im.naturalWidth ? im : null; };
  const panelImg = el => {
    const v = getComputedStyle(el).getPropertyValue('--panel-img'); const m = v && v.match(/url\(["']?(.*?)["']?\)/); if (!m) return null;
    return picture(m[1]);
  };
  const view = { x: 0, y: 0, ready: false };
  let last = 0;
  function on() { return UI.twoHands && UI.followMode === 'split'; }
  UI.syncFollow = () => { row.classList.toggle('split', on()); };

  function draw(now) {
    requestAnimationFrame(draw);
    if (!on() || now - last < 40) return; last = now;
    const W = cam.clientWidth, H = cam.clientHeight; if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hp = UI.hands[1].pos, tx = hp.x - W / 2, ty = hp.y - H / 2;
    if (!view.ready) { view.x = tx; view.y = ty; view.ready = true; }
    view.x += (tx - view.x) * 0.18; view.y += (ty - view.y) * 0.18;
    const ox = -view.x, oy = -view.y;
    g.fillStyle = '#0d0b0a'; g.fillRect(0, 0, W, H);
    const rr = rack.getBoundingClientRect();
    const box = el => { const r = el.getBoundingClientRect(); return { x: r.left - rr.left + ox, y: r.top - rr.top + oy, w: r.width, h: r.height }; };
    const vis = b => b.x + b.w > 0 && b.y + b.h > 0 && b.x < W && b.y < H;
    // modules
    for (const [id, el] of Object.entries(UI.modEls)) {
      const b = box(el); if (!vis(b)) continue;
      const im = panelImg(el);
      if (im) g.drawImage(im, b.x, b.y, b.w, b.h); else { g.fillStyle = '#1c1f25'; g.fillRect(b.x, b.y, b.w, b.h); }
      g.strokeStyle = el.classList.contains('ai-focus2') ? '#ffb03b' : el.classList.contains('ai-focus') ? '#52f2ff' : '#0008'; g.lineWidth = el.classList.contains('ai-focus2') || el.classList.contains('ai-focus') ? 2 : 1; g.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
      g.fillStyle = getComputedStyle(el.querySelector('.nm')).color; g.font = getComputedStyle(el.querySelector('.nm')).font; { const nb = box(el.querySelector('.nm')); g.fillText(E.mods[id]?.name || id, nb.x, nb.y + nb.h * 0.78); }
      el.querySelectorAll('canvas.scr').forEach(c => { const cb = box(c); if (vis(cb) && c.width) { g.fillStyle = '#0b0f0d'; g.fillRect(cb.x, cb.y, cb.w, cb.h); g.drawImage(c, cb.x, cb.y, cb.w, cb.h); } });
      el.querySelectorAll('.lcd').forEach(c => { const cb = box(c); if (!vis(cb)) return; g.fillStyle = '#0b1a12'; g.fillRect(cb.x, cb.y, cb.w, cb.h); g.fillStyle = '#9ef0b7'; g.font = '9px "JetBrains Mono", monospace'; g.fillText(c.textContent.slice(0, 48), cb.x + 4, cb.y + cb.h / 2 + 3); });
      el.querySelectorAll('.step, .dc').forEach(c => { const cb = box(c); if (!vis(cb)) return; const onc = c.classList.contains('on'); g.fillStyle = c.classList.contains('cur') ? '#ffffffaa' : onc ? (c.classList.contains('acc') ? '#ff7a4a' : E.mods[id]?.stripe || '#e9e6dc') : '#00000066'; if (c.classList.contains('step') && onc) { const bar = c.querySelector('.bar'); const hgt = bar ? parseFloat(bar.style.height) / 100 : 1; g.fillRect(cb.x, cb.y + cb.h * (1 - hgt), cb.w, cb.h * hgt); } else g.fillRect(cb.x + 1, cb.y + 1, cb.w - 2, cb.h - 2); });
    }
    // knobs and switches: the same sheet of positions the page shows, at the position it shows
    for (const [k, el] of Object.entries(UI.knobs)) {
      const cap = el.querySelector('.cap'), dial = el.querySelector('.dial') || el, b = box(dial); if (!b.w || !vis(b)) continue;
      const dot = k.indexOf('.'), p = E.mods[k.slice(0, dot)]?.params[k.slice(dot + 1)]; if (!p) continue;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = b.w / 2;
      if (cap) {
        const c = box(cap), sw = el.classList.contains('switch'), type = (el.className.match(/\bk-(L|A|SW|SR)\b/) || [])[1], im = picture(Panels.hw(sw ? 'toggle' : 'knob_' + (type || 'M')));
        if (im) { const cols = sw ? 3 : 7, rows = sw ? 1 : 6, f = sw ? (cap.classList.contains('up') ? 2 : cap.classList.contains('mid') ? 1 : 0) : Math.round(p.n * 40), w = im.naturalWidth / cols, h = im.naturalHeight / rows; g.drawImage(im, f % cols * w, Math.floor(f / cols) * h, w, h, c.x, c.y, c.w, c.h); }
      }
      if (el.classList.contains('ai') || el.classList.contains('ai2')) { g.strokeStyle = el.classList.contains('ai2') ? '#ffb03b' : '#52f2ff'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r * 1.15, 0, Math.PI * 2); g.stroke(); }
      const lab = el.querySelector('.lab'), val = el.querySelector('.val'); if (!lab) continue;
      g.fillStyle = getComputedStyle(lab).color; g.textAlign = 'center'; g.font = getComputedStyle(lab).font; { const t = box(lab); g.fillText(p.label, cx, t.y + t.h * 0.85); } if (val && (p.steps || el.matches('.ai,.ai2'))) { const t = box(val); g.fillText(p.display(), cx, t.y + t.h * 0.85); } g.textAlign = 'left';
    }
    // jacks
    const jk = picture(Panels.hw('jack')), z = UI.rz || 1, js = 34 * z;
    for (const k in UI.jpos) { const j = UI.jpos[k], x = j.x + ox, y = j.y + oy; if (k.includes('@') || x < -20 || y < -20 || x > W + 20 || y > H + 20) continue; if (jk) g.drawImage(jk, 0, 0, jk.naturalWidth / 2, jk.naturalHeight, x - js / 2, y - js / 2, js, js); }
    // cables, then the cables the hands are carrying
    const curve = (a, b, color) => {
      const path = new Path2D(UI.cablePath(a, b)), c = UI.plastic(color); g.save(); g.translate(ox, oy); g.lineCap = 'round'; g.globalAlpha = 0.94;
      g.strokeStyle = '#0007'; g.lineWidth = 7 * z; g.stroke(path); g.strokeStyle = c; g.lineWidth = 5.5 * z; g.stroke(path); g.strokeStyle = '#ffffff38'; g.lineWidth = 1.4 * z; g.stroke(path);
      g.fillStyle = c; for (const e of [a, b]) { g.beginPath(); g.arc(e.x, e.y, 8 * z, 0, Math.PI * 2); g.fill(); } g.restore();
    };
    for (const c of E.cables) { const a = UI.jackXY(c.from.mod, 'out', c.from.port), b = UI.jackXY(c.to.mod, 'in', c.to.port); if (a && b) curve(a, b, c.color); }
    UI.hands.forEach(hd => { if (hd.temp) curve(hd.temp.a, hd.temp.b, hd.temp.color); });
    // hands
    UI.hands.forEach((hd, i) => {
      if (!hd.el.classList.contains('on')) return;
      const x = hd.pos.x + ox, y = hd.pos.y + oy, col = i ? '#ffb03b' : '#52f2ff';
      g.strokeStyle = col; g.lineWidth = 2; g.fillStyle = col + '44'; g.beginPath(); g.arc(x, y, 14, 0, Math.PI * 2); g.fill(); g.stroke();
      const t = hd.lbl.textContent; if (t) { g.font = '10.5px "JetBrains Mono", monospace'; const w = g.measureText(t).width + 12; g.fillStyle = '#0b1416ee'; g.fillRect(x + 20, y - 8, w, 18); g.fillStyle = '#f5ecd9'; g.fillText(t, x + 26, y + 5); }
    });
    $('#camlbl').textContent = `② Hand 2 · ${UI.hands[1].focus ? (E.mods[UI.hands[1].focus]?.name || '') : 'idle'}`;
  }
  requestAnimationFrame(draw);
  UI.syncFollow();
})();
