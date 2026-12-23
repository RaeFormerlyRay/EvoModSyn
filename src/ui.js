// ui.js — renders the rack, knobs, jacks and cables; handles hand-patching; animates the AI "hand".
'use strict';
const UI = (() => {
  const E = Engine;
  const $ = (s, el = document) => el.querySelector(s);
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const rack = $('#rack'), wrap = $('#rackwrap'), svg = $('#cables'), hand = $('#aihand'), handLbl = $('#aihandlbl'), readout = $('#readout');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const lanes = [$('#lane0'), $('#lane1')];
  const U = { temp: null, speed: 1, split: false, pinView: false };
  // a layer is on screen when it is the viewed one, or always in split view
  const vis = L => U.split || L === E.V;
  U.isVisible = vis;
  // modules, knobs and jacks are kept per layer; these maps follow the layer in context (Engine.L)
  const LU = [0, 1].map(() => ({ modEls: {}, knobs: {}, jacks: {}, jpos: {} }));
  ['modEls', 'knobs', 'jacks', 'jpos'].forEach(k => Object.defineProperty(U, k, { get: () => LU[E.L][k] }));
  const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  U.sleep = sleep;
  // the next frame of a hand movement. A tab in the background draws no frames, and the hands must not wait for it to come back
  U.frame = f => { let done = false; const go = () => { if (!done) { done = true; f(); } }; if (!document.hidden) requestAnimationFrame(go); setTimeout(go, document.hidden ? 0 : 250); };
  // Progress of a move that lasts `base` ms at speed 1. It reads UI.speed every frame, so a move already under way
  // speeds up or slows down when the speed changes (Tutor Mode's Skip button relies on this).
  U.clock = base => { let k = 0, last = performance.now(); return () => { if (document.hidden) return 1; const t = performance.now(); k += (t - last) / Math.max(1, base * U.speed); last = t; return Math.min(1, k); }; };
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  function fitCanvas(c, hgt) { const w = c.clientWidth || 200; c.width = w * dpr(); c.height = hgt * dpr(); c.style.height = hgt + 'px'; const g = c.getContext('2d'); g.setTransform(dpr(), 0, 0, dpr(), 0, 0); return { g, w, h: hgt }; }

  // ---------- knobs ----------
  const arc = (a0, a1, r = 44) => {
    const p = a => [50 + r * Math.sin(a * Math.PI / 180), 50 - r * Math.cos(a * Math.PI / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1); const large = (a1 - a0) > 180 ? 1 : 0;
    return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };
  // The hardware is photographed, not drawn (tools/make_hardware.py): a knob is one sheet of 41 positions, and turning it
  // moves the sheet behind a window. The last few degrees between two positions are a real turn, too small to see in the light.
  const SEEN = {}; // sheet name → true once its picture is a CSS variable
  const sheet = n => { if (!SEEN[n]) { SEEN[n] = true; document.documentElement.style.setProperty('--hw-' + n, `url("${Panels.hw(n)}")`); } };
  ['knob_M', 'knob_SW', 'knob_SR', 'jack', 'toggle', 'button', 'big'].forEach(sheet);
  const turnCap = (cap, n) => {
    const x = n * 40, f = Math.round(x), off = Math.round((x - f) * 67.5) / 10; if (cap.__x === f + off / 10) return; cap.__x = f + off / 10;
    if (cap.__f !== f) { cap.__f = f; cap.style.backgroundPosition = `${(f % 7) / 6 * 100}% ${Math.floor(f / 7) / 5 * 100}%`; }
    cap.style.transform = off ? `rotate(${off}deg)` : '';
  };
  const ticks = n => { const N = Math.max(2, n), gap = 100 / (N - 1); return `pathLength="100" stroke-dasharray="1.1 ${(gap - 1.1).toFixed(3)}" stroke-dashoffset="0.55"`; };
  function makeKnob(mod, key) {
    const p = mod.params[key], sw = p.isSwitch, big = !p.small && !sw && Panels.HERO[mod.kind]?.includes(key), kind = sw ? 'T' : p.small ? (p.steps ? 'SR' : 'SW') : big ? (Panels.metal(mod) ? 'A' : 'L') : 'M';
    if (big) sheet('knob_' + kind);
    const el = h('div', `knob k-${kind}` + (p.small ? ' sm' : '') + (p.steps ? ' stepped' : '') + (sw ? ' switch' : ''));
    el.innerHTML = `<div class="dial" tabindex="0" role="${sw ? 'switch' : 'slider'}" aria-label="${mod.name} ${p.label}"><svg class="ring" viewBox="0 0 100 100"><path class="bg" d="${sw ? '' : arc(-135, 135, 47)}" ${ticks(p.steps ? Math.min(17, p.steps.length) : 11)}/><path class="mr"/><circle class="md" r="6" cx="50" cy="-99"/></svg><i class="cap"></i></div><div class="lab">${p.label}</div><div class="val"></div>`;
    el.style.setProperty('--kc', mod.stripe); el.dataset.mod = mod.id; el.dataset.key = key;
    if (p.modable) el.append(makeModJack(mod, key));
    const dial = $('.dial', el), cap = $('.cap', el), val = $('.val', el); let shown = null;
    const draw = () => {
      if (sw) { // the lever passes through the middle on its way
        const on = p.value > 0; if (shown !== on) { const first = shown == null; shown = on; if (!first) { cap.classList.add('mid'); setTimeout(() => cap.classList.remove('mid'), 45); } cap.classList.toggle('up', on); } dial.setAttribute('aria-checked', on);
      } else turnCap(cap, p.n);
      const t = p.display(); val.textContent = t; if (sw) dial.title = `${p.label}: ${t}`; else dial.setAttribute('aria-valuetext', t);
    };
    p.listeners.push(draw); draw();
    let sy = 0, sn = 0, drag = false, moved = false;
    const linkOf = () => E.within(+el.closest('.mod').dataset.layer, () => E.findCable(mod.id, '@' + key));
    let depthDrag = false, sd = 0;
    // right-click: pulls a modulation cable off the knob if it has one, otherwise locks the knob so the AI leaves it alone
    const lock = on => { p.locked = on; el.classList.toggle('locked', on); dial.title = on ? 'Locked: the AI will not turn this knob (right-click or L to unlock)' : ''; };
    p.setLock = on => { lock(on); mod.syncLock?.(); }; if (p.locked) lock(true);
    dial.addEventListener('contextmenu', e => { e.preventDefault(); const c = linkOf(); if (c) { E.within(+el.closest('.mod').dataset.layer, () => E.disconnect(c)); return; } p.setLock(!p.locked); });
    dial.addEventListener('keydown', e => { if (e.key === 'l' || e.key === 'L') p.setLock(!p.locked); });
    dial.addEventListener('pointerdown', e => { if (e.button === 2) return; if ((e.altKey || e.ctrlKey || e.metaKey) && linkOf()) { depthDrag = true; sy = e.clientY; sd = p.modDepth; dial.setPointerCapture(e.pointerId); e.preventDefault(); showDepth(e, p); return; } drag = true; moved = false; sy = e.clientY; sn = p.n; el.classList.add('turning'); dial.setPointerCapture(e.pointerId); showReadout(e, p); e.preventDefault(); });
    dial.addEventListener('pointermove', e => {
      if (depthDrag) { E.within(+el.closest('.mod').dataset.layer, () => E.setModDepth(mod.id, key, sd + (sy - e.clientY) / 170)); showDepth(e, p); return; } if (!drag) return;
      if (Math.abs(e.clientY - sy) > 4) moved = true;
      if (sw) { if (Math.abs(e.clientY - sy) > 12) { p.setNorm(e.clientY < sy ? 1 : 0); sy = e.clientY; } showReadout(e, p); return; }
      const k = e.shiftKey ? 0.15 : 1; p.setNorm(sn + (sy - e.clientY) / 170 * k * (p.steps ? Math.max(1, 8 / p.steps.length) : 1)); showReadout(e, p);
    });
    const up = e => { if (sw && drag && !moved && e.type === 'pointerup') p.setNorm(p.n > 0.5 ? 0 : 1); drag = false; depthDrag = false; el.classList.remove('turning'); readout.style.display = 'none'; };
    dial.addEventListener('pointerup', up); dial.addEventListener('pointercancel', up);
    if (!sw) dial.addEventListener('dblclick', () => p.setNorm(p.defN));
    dial.addEventListener('wheel', e => { e.preventDefault(); if ((e.altKey || e.ctrlKey || e.metaKey) && linkOf()) { E.within(+el.closest('.mod').dataset.layer, () => E.setModDepth(mod.id, key, p.modDepth + (e.deltaY < 0 ? 0.03 : -0.03))); showDepth(e, p); return; } const st = p.steps ? 1 / (p.steps.length - 1) : 0.02; p.setNorm(p.n + (e.deltaY < 0 ? st : -st)); }, { passive: false });
    dial.addEventListener('keydown', e => { const st = p.steps ? 1 / (p.steps.length - 1) : 0.02; if (sw && (e.key === ' ' || e.key === 'Enter')) { p.setNorm(p.n > 0.5 ? 0 : 1); e.preventDefault(); e.stopPropagation(); } if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { p.setNorm(p.n + st); e.preventDefault(); } if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { p.setNorm(p.n - st); e.preventDefault(); } });
    U.knobs[mod.id + '.' + key] = el;
    return el;
  }
  // The input every knob and switch has. It stays out of sight until a cable is being carried or one is plugged in.
  function makeModJack(mod, key) {
    const j = h('i', 'mj'), p = mod.params[key]; j.dataset.mod = mod.id; j.dataset.port = '@' + key; j.dataset.dir = 'in';
    j.title = `${mod.name} ${p.label}: ${p.isSwitch ? 'a gate here flips the switch' : 'a cable here turns the knob'}. Drag to move the cable, double-click to pull it out.`;
    j.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button !== 2) startDrag(e); });
    const off = e => { e.preventDefault(); e.stopPropagation(); E.within(+j.closest('.mod').dataset.layer, () => { const c = E.findCable(mod.id, '@' + key); if (c) E.disconnect(c); }); };
    j.addEventListener('dblclick', off); j.addEventListener('contextmenu', off);
    return j;
  }
  // panels with their own switches (Duet, the Mix Desk's mute and solo) make them cable targets with this
  function modTarget(el, mod, key) { el.dataset.mod = mod.id; el.dataset.key = key; el.classList.add('modtarget'); el.append(makeModJack(mod, key)); U.knobs[mod.id + '.' + key] = el; return el; }
  const TARGET = '.knob, .modtarget', dialOf = el => el.querySelector('.dial') || el;
  function showDepth(e, p) { readout.style.display = 'block'; readout.textContent = `${p.mod.name} ${p.label}: modulation depth ${p.modDepth >= 0 ? '+' : ''}${Math.round(p.modDepth * 100)}%`; readout.style.left = (e.clientX + 14) + 'px'; readout.style.top = (e.clientY - 26) + 'px'; }
  // the coloured band around a modulated knob: how far the cable can push it, and where it is right now
  const ringed = new Set();
  // set an attribute only when it changes: unchanged SVG needs no repaint
  const setA = (el, k, v) => { const c = el.__a || (el.__a = {}); v = String(v); if (c[k] !== v) { c[k] = v; el.setAttribute(k, v); } };
  function drawModRings() {
    const seen = new Set();
    for (const L of [0, 1]) {
      if (!vis(L)) continue;
      for (const c of E.layers[L].cables) {
        if (c.to.port[0] !== '@') continue;
        const key = c.to.port.slice(1), el = LU[L].knobs[c.to.mod + '.' + key], p = E.layers[L].mods[c.to.mod]?.params[key]; if (!el || !p) continue;
        seen.add(el); ringed.add(el);
        if (!el.classList.contains('modded')) el.classList.add('modded');
        if (p.isSwitch || !el.classList.contains('knob')) continue; // a switch shows what the gate does by flipping
        const mr = el.querySelector('.mr'), md = el.querySelector('.md');
        const a0 = -135 + p.n * 270, a1 = -135 + Math.max(0, Math.min(1, p.n + p.modDepth)) * 270;
        setA(mr, 'd', Math.abs(a1 - a0) > 0.5 ? arc(Math.min(a0, a1), Math.max(a0, a1), 46) : ''); setA(mr, 'stroke', c.color);
        const an = (-135 + p.nm * 270) * Math.PI / 180; setA(md, 'cx', (50 + 46 * Math.sin(an)).toFixed(1)); setA(md, 'cy', (50 - 46 * Math.cos(an)).toFixed(1)); setA(md, 'fill', c.color);
      }
    }
    for (const el of ringed) if (!seen.has(el)) { const mr = el.querySelector('.mr'); if (mr) { setA(mr, 'd', ''); setA(el.querySelector('.md'), 'cy', -99); } el.classList.remove('modded'); ringed.delete(el); }
  }
  // short message at the bottom of the rack
  const toast = h('div', 'toast'); document.body.append(toast); let toastT = 0;
  // U.flashMsg(text, 'Undo', fn): a message, optionally with one button
  U.flashMsg = (txt, act, fn, ms) => { toast.textContent = txt; if (act) { const b = h('button', '', act); b.type = 'button'; b.onclick = () => { toast.classList.remove('on'); fn(); }; toast.append(b); } toast.classList.toggle('act', !!act); toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('on'), ms || (act ? 7000 : 4200)); };
  function showReadout(e, p) { readout.style.display = 'block'; readout.textContent = `${p.mod.name} ${p.label}: ${p.display()}`; readout.style.left = (e.clientX + 14) + 'px'; readout.style.top = (e.clientY - 26) + 'px'; }

  // ---------- jacks ----------
  function makeJack(mod, name, dir) {
    const d = dir === 'in' ? mod.ins[name] : mod.outs[name];
    const el = h('div', 'jack ' + (d.jt === 'ev' ? 'ev' : d.jt === 'cv' ? 'cv' : ''), `<div class="hole"></div><div class="jl">${name}</div>`);
    el.title = `${mod.name} ${dir === 'in' ? 'input' : 'output'} ${name}: ${d.desc || ''} (${d.jt === 'ev' ? 'gate/clock' : d.jt === 'cv' ? 'control voltage' : 'audio'})`;
    el.dataset.mod = mod.id; el.dataset.port = name; el.dataset.dir = dir;
    U.jacks[`${mod.id}.${dir}.${name}`] = el;
    el.addEventListener('pointerdown', startDrag);
    el.addEventListener('dblclick', () => { E.cables.filter(c => (dir === 'in' ? c.to : c.from).mod === mod.id && (dir === 'in' ? c.to : c.from).port === name).forEach(c => E.disconnect(c)); });
    return el;
  }

  // ---------- custom displays ----------
  const customs = {
    clock(m, el) {
      const lcd = h('div', 'lcd big', '126.0'), row = h('div', 'row'), led = h('span', 'led'), btn = h('button', 'btn', 'Run');
      btn.style.flex = '1';
      row.append(led, btn); el.append(lcd, row);
      btn.onclick = () => { E.running ? E.stop() : E.start(); };
      E.on('transport', r => { btn.textContent = r ? 'Stop' : 'Run'; });
      m.params.bpm.listeners.push(p => { lcd.textContent = p.value.toFixed(1); });
      lcd.textContent = m.v('bpm').toFixed(1);
      m.ui = { blink: (bar) => { led.classList.add('flash'); led.style.background = bar ? '' : '#ffb03b'; setTimeout(() => { led.classList.remove('flash'); led.style.background = ''; }, 90); } };
    },
    steps(m, el) {
      el.style.setProperty('--stripe', m.stripe);
      const top = h('div', 'patrow'), pbs = [];
      for (let i = 0; i < 8; i++) { const b = h('button', 'pb', 'ABCDEFGH'[i]); b.type = 'button'; b.title = 'Pattern ' + 'ABCDEFGH'[i] + ' (switches at the end of the current pattern while playing)'; b.onclick = () => m.queue(i); top.append(b); pbs.push(b); }
      const songBtn = h('button', 'pb song', 'SONG'); songBtn.type = 'button'; songBtn.title = 'Song mode: play the chain below'; songBtn.onclick = () => m.setSong(null, !m.songOn); top.append(songBtn);
      const LANES = ['PITCH', 'PROB', 'RATCH']; let lane = 0;
      const laneBtn = h('button', 'pb lane', LANES[0]); laneBtn.type = 'button'; laneBtn.title = 'What dragging a step edits'; laneBtn.onclick = () => { lane = (lane + 1) % 3; laneBtn.textContent = LANES[lane]; render(); }; top.append(laneBtn);
      const grid = h('div', 'steps');
      grid.title = 'Click: gate on/off · drag up/down: edit the lane (pitch, probability or ratchets) · Alt-click: accent · Shift-click: slide';
      const cells = Array.from({ length: 16 }, () => { const c = h('div', 'step', '<div class="bar"></div><div class="acc"></div><div class="sl"></div><span class="rt"></span>'); grid.append(c); return c; });
      const songRow = h('div', 'songrow');
      const render = () => {
        cells.forEach((c, i) => {
          const s = m.steps[i]; c.classList.toggle('on', !!s.g); c.classList.toggle('a', !!s.a); c.classList.toggle('s', !!s.s);
          const v = lane === 0 ? (12 + (s.n + 7) / 21 * 80) : lane === 1 ? 8 + (s.p ?? 1) * 88 : 8 + ((s.r || 1) - 1) / 3 * 88;
          c.querySelector('.bar').style.height = v + '%';
          c.querySelector('.rt').textContent = (s.r > 1 ? '×' + s.r : '') + ((s.p ?? 1) < 1 ? ' ' + Math.round(s.p * 100) : '');
          c.style.opacity = i <= m.v('len') ? 1 : 0.3;
        });
      };
      const renderAll = () => {
        render();
        pbs.forEach((b, i) => { b.classList.toggle('cur', i === m.cur); b.classList.toggle('has', m.hasNotes(i)); b.classList.toggle('q', i === m.next); });
        songBtn.classList.toggle('cur', m.songOn);
        songRow.innerHTML = '';
        m.song.forEach((e, k) => {
          const c = h('button', 'sc' + (m.songOn && k === m.songIx ? ' now' : ''), `${'ABCDEFGH'[e.pat]}×${e.rep}`); c.type = 'button';
          c.title = 'Click: more repeats · Shift-click: change pattern · Alt-click: remove';
          c.onclick = ev => { if (ev.altKey) { if (m.song.length > 1) m.song.splice(k, 1); } else if (ev.shiftKey) e.pat = (e.pat + 1) % 8; else e.rep = e.rep >= 16 ? 1 : e.rep * 2; renderAll(); };
          songRow.append(c);
        });
        const add = h('button', 'sc add', '+'); add.type = 'button'; add.title = 'Add the selected pattern to the song'; add.onclick = () => { if (m.song.length < 16) m.song.push({ pat: m.cur, rep: 2 }); renderAll(); };
        songRow.append(add);
      };
      let dragI = -1;
      cells.forEach((c, i) => {
        c.addEventListener('pointerdown', e => {
          if (e.altKey || e.button === 2) { m.steps[i].a ^= 1; render(); return; }
          if (e.shiftKey) { m.steps[i].s ^= 1; render(); return; }
          dragI = i; c.setPointerCapture(e.pointerId); c._sy = e.clientY; c._moved = false; const s = m.steps[i]; c._v = lane === 0 ? s.n : lane === 1 ? (s.p ?? 1) : (s.r || 1);
        });
        c.addEventListener('pointermove', e => {
          if (dragI !== i) return; const dy = c._sy - e.clientY; if (Math.abs(dy) <= 4) return; c._moved = true; const s = m.steps[i];
          if (lane === 0) { s.n = Math.round(Math.max(-7, Math.min(14, c._v + dy / 6))); s.g = 1; }
          else if (lane === 1) s.p = Math.round(Math.max(0, Math.min(1, c._v + dy / 60)) * 20) / 20;
          else s.r = Math.max(1, Math.min(4, Math.round(c._v + dy / 15)));
          renderAll();
        });
        c.addEventListener('pointerup', () => { if (dragI === i && !c._moved) { m.steps[i].g ^= 1; renderAll(); } dragI = -1; });
        c.addEventListener('contextmenu', e => e.preventDefault());
      });
      m.params.len.listeners.push(render);
      el.append(top, grid, songRow);
      renderAll();
      let cur = -1;
      m.ui = { renderSteps: renderAll, renderAll, cursor: p => { if (cur >= 0) cells[cur]?.classList.remove('cur'); cells[p]?.classList.add('cur'); cur = p; }, cells, pbs, songBtn };
    },
    entropy(m, el) {
      const c = h('canvas', 'scr'); el.append(c);
      let ctx2 = null;
      const draw = () => {
        if (!ctx2) ctx2 = fitCanvas(c, 64);
        const { g, w, h: H } = ctx2; g.clearRect(0, 0, w, H);
        g.strokeStyle = '#9c7bff'; g.lineWidth = 1.5; g.beginPath();
        m.hist.forEach((s, i) => { const x = i / 63 * w, y = H - 6 - s.v * (H - 12); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.stroke();
        m.hist.forEach((s, i) => { if (s.on) { g.fillStyle = '#e9e6dc'; g.fillRect(i / 63 * w - 1, H - 4, 3, 3); } });
      };
      m.ui = { draw }; requestAnimationFrame(draw);
    },
    geiger(m, el) {
      const c = h('canvas', 'scr'), row = h('div', 'row'), lcd = h('div', 'lcd grow', '0 CPM'), led = h('span', 'led');
      row.append(lcd, led); el.append(c, row);
      let cx = null, needle = 0;
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 70);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        const cxp = w / 2, cy = H + 18, r = H + 6;
        g.strokeStyle = '#3a4a3f'; g.lineWidth = 1; g.beginPath(); g.arc(cxp, cy, r, Math.PI * 1.18, Math.PI * 1.82); g.stroke();
        g.fillStyle = '#9ef0b7'; g.font = '9px JetBrains Mono, monospace'; g.textAlign = 'center';
        [1, 10, 100, 1000, 10000].forEach((v, i) => { const a = Math.PI * (1.2 + i / 4 * 0.6); g.fillText(v >= 1000 ? v / 1000 + 'k' : v, cxp + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12)); });
        const target = Math.min(1, Math.log10(1 + m.cpm) / 4); needle += (target - needle) * 0.15;
        const a = Math.PI * (1.2 + needle * 0.6);
        g.strokeStyle = '#ff5a36'; g.lineWidth = 2; g.beginPath(); g.moveTo(cxp, cy); g.lineTo(cxp + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke();
        lcd.textContent = `${m.cpm} CPM · ${(m.cpm * 0.0057).toFixed(2)} µSv/h`;
      };
      m.ui = { flash: () => { led.classList.add('flash'); setTimeout(() => led.classList.remove('flash'), 40); }, draw };
      U.anim(draw);
    },
    slope(m, el) {
      const c = h('canvas', 'scr'); el.append(c); let cx = null;
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 60);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        const r = m.v('rise'), f = m.v('fall'), fn = DSP.shapes.slope(r / (r + f), m.v('shape'));
        g.strokeStyle = '#3fb6c9'; g.lineWidth = 1.8; g.beginPath();
        for (let i = 0; i <= 80; i++) { const p = (i / 80 * 2) % 1, y = H - 6 - (fn(p) + 1) / 2 * (H - 12); i ? g.lineTo(i / 80 * w, y) : g.moveTo(0, y); }
        g.stroke();
      };
      ['rise', 'fall', 'shape'].forEach(k => m.params[k].listeners.push(draw)); requestAnimationFrame(draw);
    },
    foldscope(m, el) {
      const c = h('canvas', 'scr'); el.append(c); let cx = null;
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 60);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        const fo = m.v('fold'), sy = m.v('sym');
        g.strokeStyle = '#3fb6c9'; g.lineWidth = 1.6; g.beginPath();
        for (let i = 0; i <= 120; i++) { const x = Math.sin(i / 120 * Math.PI * 4); const y = Math.sin(Math.max(-1, Math.min(1, (x * fo / 8 + sy))) * 8 * Math.PI / 2); const py = H / 2 - y * (H / 2 - 5); i ? g.lineTo(i / 120 * w, py) : g.moveTo(0, py); }
        g.stroke();
      };
      ['fold', 'sym'].forEach(k => m.params[k].listeners.push(draw)); requestAnimationFrame(draw);
    },
    vcfqart(m, el) {
      const lcd = h('div', 'lcd'); el.append(lcd);
      const upd = () => { lcd.textContent = `${m.params.mode.choice} · ${m.params.freq.display()} · Q ${m.v('q').toFixed(1)}`; };
      ['mode', 'freq', 'q'].forEach(k => m.params[k].listeners.push(upd)); upd();
    },
    drumgrid(m, el) {
      const top = h('div', 'patrow'), pbs = [];
      for (let i = 0; i < 8; i++) { const b = h('button', 'pb', 'ABCDEFGH'[i]); b.type = 'button'; b.title = `Drum pattern ${'ABCDEFGH'[i]} (switches at the next bar while playing) · Shift-click: copy the current pattern here`; b.onclick = ev => { if (ev.shiftKey) { m.pats[i] = m.pat.map(r => r.slice()); render(); } else m.queue(i); }; top.append(b); pbs.push(b); }
      const songBtn = h('button', 'pb song', 'SONG'); songBtn.type = 'button'; songBtn.title = 'Song mode: play the drum chain'; songBtn.onclick = () => m.setSong(null, !m.songOn); top.append(songBtn);
      const g = h('div', 'dgrid'); const cells = [], labels = [];
      m.INST.forEach((ins, r) => {
        const l = h('div', 'rl', ins); l.title = 'Click to mute ' + ins; l.onclick = () => { m.mute[r] = !m.mute[r]; render(); }; g.append(l); labels.push(l);
        cells[r] = [];
        for (let s = 0; s < 16; s++) { const c = h('div', 'dc'); c.onclick = () => { m.pat[r][s] = (m.pat[r][s] + 1) % 3; render(); }; g.append(c); cells[r][s] = c; }
      });
      const render = () => {
        m.INST.forEach((_, r) => { labels[r].classList.toggle('mute', m.mute[r]); for (let s = 0; s < 16; s++) { const v = m.pat[r][s]; cells[r][s].classList.toggle('on', v > 0); cells[r][s].classList.toggle('acc', v === 2); } });
        pbs.forEach((b, i) => { b.classList.toggle('cur', i === (m.view ?? m.cur)); b.classList.toggle('has', m.hasNotes(i)); b.classList.toggle('q', i === m.next); });
        songBtn.classList.toggle('cur', m.songOn);
      };
      el.style.setProperty('--stripe', m.stripe);
      el.append(top, g); render();
      let cur = -1;
      m.ui = { renderGrid: render, cells, labels, pbs, songBtn, cursor: p => { if (cur >= 0) cells.forEach(row => row[cur].classList.remove('cur')); cells.forEach(row => row[p].classList.add('cur')); cur = p; } };
    },
    // Mix Desk level meters: one bar per channel (post-fader peak, with a falling peak-hold line) and the master
    // along the bottom. Green to -12 dB, amber to -3 dB, red above. Draws only while the desk is on screen.
    mixmeters(m, el) {
      const c = h('canvas', 'scr mixmeters'); el.append(c); let cx = null;
      const buf = new Float32Array(2048), lv = new Float32Array(9).fill(-100), hold = new Float32Array(9).fill(-100), held = new Float32Array(9);
      const db = x => x > 1e-5 ? 20 * Math.log10(x) : -100, pos = d => Math.max(0, Math.min(1, (d + 48) / 51)); // -48..+3 dB
      const peak = an => { const n = Math.min(an.fftSize, buf.length), b = buf.subarray(0, n); an.getFloatTimeDomainData(b); let p = 0; for (let i = 0; i < n; i++) { const a = Math.abs(b[i]); if (a > p) p = a; } return p; };
      const col = d => d > -3 ? '#ff4b3a' : d > -12 ? '#ffc246' : '#7be07b';
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 34);
        const { g, w, h: H } = cx, now = performance.now(); g.clearRect(0, 0, w, H);
        const cw = w / 8, mh = H - 7;
        for (let i = 0; i < 9; i++) {
          const an = i < 8 ? m.ch[i].an : m.masterAn, d = db(peak(an));
          lv[i] = Math.max(d, lv[i] - 1.2); // fall about 36 dB a second
          if (lv[i] >= hold[i] || now - held[i] > 1200) { hold[i] = lv[i]; held[i] = now; }
        }
        for (let i = 0; i < 8; i++) {
          const x = i * cw + cw * 0.3, bw = cw * 0.4, f = pos(lv[i]);
          g.fillStyle = '#ffffff10'; g.fillRect(x, 0, bw, mh);
          for (const [lo, hi] of [[-48, -12], [-12, -3], [-3, 3]]) { const a = pos(lo), b = Math.min(f, pos(hi)); if (b > a) { g.fillStyle = col(hi - 0.1); g.fillRect(x, mh - b * mh, bw, (b - a) * mh); } }
          if (hold[i] > -48) { g.fillStyle = col(hold[i]); g.fillRect(x, mh - pos(hold[i]) * mh - 1, bw, 2); }
        }
        const fm = pos(lv[8]); g.fillStyle = '#ffffff10'; g.fillRect(0, H - 4, w, 4); g.fillStyle = col(lv[8]); g.fillRect(0, H - 4, fm * w, 4);
        if (hold[8] > -48) g.fillRect(pos(hold[8]) * w - 1, H - 5, 2, 5);
      };
      c.title = 'Channel levels (post-fader peak, -48 to +3 dB; red above -3 dB). The bar along the bottom is the master.';
      U.anim(draw);
    },
    // Mix Desk: what is on each channel, its mute, solo and group buttons, and which page of knobs is showing
    mixstrip(m, el) {
      const L = E.L, g = h('div', 'mixstrip'), cells = [];
      for (let i = 1; i <= 8; i++) {
        const c = h('div', 'msc'), nm = h('span', 'msn', '–'), sw = (k, t, name) => { const b = h('button', 'msb ms' + k, t); b.type = 'button'; b.setAttribute('aria-label', `${name} channel ${i}`); b.title = name; const p = m.params[k + i]; b.onclick = () => { const at = Math.round(p.n * (p.steps.length - 1)); p.setNorm(at === p.steps.length - 1 ? 0 : (at + 1) / (p.steps.length - 1)); }; p.listeners.push(() => paint()); return modTarget(b, m, k + i); };
        const mu = sw('m', 'M', 'Mute'), so = sw('o', 'S', 'Solo'), gr = sw('g', '·', 'Sub-group'); c.append(nm, mu, so, gr); g.append(c); cells.push({ nm, mu, so, gr });
      }
      const pg = h('button', 'modb mspage', 'Show EQ'); pg.type = 'button'; let eq = false;
      const show = on => { eq = on; const box = el.closest('.mod'); box?.classList.toggle('mixeq', eq); pg.textContent = eq ? 'Show levels' : 'Show EQ'; pg.setAttribute('aria-pressed', eq); if (box) U.layout(); };
      pg.onclick = () => show(!eq); el.append(g); requestAnimationFrame(() => el.closest('.mod')?.querySelector('.sub')?.after(pg));
      const paint = () => cells.forEach((c, k) => { const i = k + 1, v = m.v('g' + i); c.mu.classList.toggle('on', !!m.v('m' + i)); c.so.classList.toggle('on', !!m.v('o' + i)); c.gr.firstChild.data = v ? 'AB'[v - 1] : '·'; c.gr.classList.toggle('on', !!v); c.mu.setAttribute('aria-pressed', !!m.v('m' + i)); c.so.setAttribute('aria-pressed', !!m.v('o' + i)); });
      const names = () => { for (let k = 0; k < 8; k++) { const cb = E.layers[L].cables.find(x => x.to.mod === m.id && x.to.port === 'IN' + (k + 1)), s = cb ? E.layers[L].mods[cb.from.mod]?.name || '–' : '–'; if (cells[k].nm.textContent !== s) { cells[k].nm.textContent = s; cells[k].nm.title = s; } } };
      const later = () => requestAnimationFrame(names); E.on('change', later); E.on('modules', later); later(); paint();
      m.ui = { ...(m.ui || {}), paint }; m.reveal = key => { if (/^[heb]\d$/.test(key)) show(true); else if (/^[lsp]\d$/.test(key)) show(false); };
    },
    modelinfo(m, el) {
      const row = h('div', 'row'), lcd = h('div', 'lcd grow'), led = h('span', 'led'); row.append(lcd, led); el.append(row);
      const upd = () => { lcd.textContent = m.MODEL_INFO[m.params.model.choice]; };
      m.ui = { modelInfo: upd, gateLed: () => { led.classList.add('flash'); setTimeout(() => led.classList.remove('flash'), 70); } };
      upd();
    },
    titanscope(m, el) {
      const row = h('div', 'row'), c = h('canvas', 'scr grow'), led = h('span', 'led'); row.append(c, led); el.append(row);
      let cx = null;
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 46);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        [['t1', 'p1', '#ff3f7a'], ['t2', 'p2', '#ffb0c8']].forEach(([t, p, col], k) => {
          const T = DSP.TABLES[m.v(t)], pos = m.v(p);
          g.strokeStyle = col; g.lineWidth = k ? 1 : 1.8; g.beginPath();
          for (let i = 0; i <= 100; i++) { const ph = (i / 100 * 2) % 1, y = (1 - pos) * T.a(ph) + pos * T.b(ph); const py = H / 2 - y * (H / 2 - 4) * 0.8; i ? g.lineTo(i / 100 * w, py) : g.moveTo(0, py); }
          g.stroke();
        });
        g.fillStyle = '#9ef0b7'; g.font = '9px JetBrains Mono, monospace'; g.fillText(`${m.params.t1.choice} ▸ ${m.params.wrate.choice} ${m.params.wshape.choice}`, 4, 10);
      };
      ['t1', 'p1', 't2', 'p2', 'wrate', 'wshape'].forEach(k => m.params[k].listeners.push(draw)); requestAnimationFrame(draw);
      m.ui = { gateLed: () => { led.classList.add('flash'); setTimeout(() => led.classList.remove('flash'), 70); } };
    },
    chipart(m, el) {
      const row = h('div', 'row'), lcd = h('div', 'lcd grow'), led = h('span', 'led'); row.append(lcd, led); el.append(row);
      const upd = () => { lcd.textContent = `${m.params.wave.choice} · ARP ${m.params.arp.choice} · ${m.params.crush.choice}-BIT`; };
      ['wave', 'arp', 'crush'].forEach(k => m.params[k].listeners.push(upd)); upd();
      m.ui = { gateLed: () => { led.classList.add('flash'); setTimeout(() => led.classList.remove('flash'), 70); } };
    },
    bodyart(m, el) {
      const c = h('canvas', 'scr'); el.append(c); let cx = null, energy = 0, lastMidi = 60;
      const draw = () => {
        if (!cx) cx = fitCanvas(c, 54);
        const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
        energy *= 0.95; const t = performance.now() / 1000;
        g.strokeStyle = '#e8b04a'; g.lineWidth = 1.5; g.beginPath();
        const md = m.params.model.choice, modes = md === 'STRING' || md === 'TUBE' ? [1, 2, 3] : [1, 2.4, 3.9];
        for (let i = 0; i <= 120; i++) { const x = i / 120; let y = 0; modes.forEach((k, j) => { y += Math.sin(Math.PI * x * Math.round(k + j)) * Math.sin(t * (20 + lastMidi / 4) * k) / (j + 1); }); const py = H / 2 - y * energy * (H / 2 - 4) * 0.6; i ? g.lineTo(x * w, py) : g.moveTo(0, py); }
        g.stroke();
        g.fillStyle = '#9ef0b7'; g.font = '9px JetBrains Mono, monospace'; g.fillText(md, 4, 10);
      };
      m.ui = { strike: (midi) => { energy = 1; lastMidi = midi; } };
      U.anim(draw);
    },
    monitor(m, el) {
      const c1 = h('canvas', 'scr'), c2 = h('canvas', 'scr'); el.append(c1, c2);
      const td = new Uint8Array(m.analyser.fftSize), fd = new Uint8Array(m.analyser.frequencyBinCount);
      let a = null, b = null;
      const draw = () => {
        if (!a) { a = fitCanvas(c1, 70); b = fitCanvas(c2, 80); }
        m.analyser.getByteTimeDomainData(td); m.analyser.getByteFrequencyData(fd);
        let g = a.g; g.clearRect(0, 0, a.w, a.h); g.strokeStyle = '#52f2ff'; g.lineWidth = 1.4; g.beginPath();
        for (let i = 0; i < 512; i++) { const y = a.h / 2 + (td[i] - 128) / 128 * a.h / 2 * 0.95; i ? g.lineTo(i / 511 * a.w, y) : g.moveTo(0, y); }
        g.stroke();
        g = b.g; g.clearRect(0, 0, b.w, b.h);
        const N = 64, ny = E.ctx.sampleRate / 2;
        for (let i = 0; i < N; i++) {
          const f0 = 30 * Math.pow(18000 / 30, i / N), f1 = 30 * Math.pow(18000 / 30, (i + 1) / N);
          const i0 = Math.floor(f0 / ny * fd.length), i1 = Math.max(i0 + 1, Math.floor(f1 / ny * fd.length));
          let mx = 0; for (let k = i0; k < i1; k++) mx = Math.max(mx, fd[k]);
          const hh = mx / 255 * (b.h - 4);
          g.fillStyle = `hsl(${190 - i * 2.2},85%,${45 + mx / 255 * 25}%)`; g.fillRect(i / N * b.w + 1, b.h - hh, b.w / N - 2, hh);
        }
      };
      U.anim(draw);
    }
  };
  U.animated = [];
  U.decorate = []; // (module, panel element, layer) => add header buttons and the like (browse.js, rackview.js)
  U.customs = customs; U.fitCanvas = fitCanvas; U.h = h; // other files register panel displays here
  U.modTarget = modTarget; U.sheet = sheet; U.fitName = (m, el) => fitName(m, el);
  U.makeKnob = makeKnob; // custom panels that lay out their own knobs (cdj.js)
  let buildingId = null;
  U.anim = f => { f._mod = buildingId; f._layer = E.L; U.animated.push(f); };
  const FIXED = new Set(['clock', 'mixer', 'monitor']), DENSE = new Set(['Mixer', 'Weave', 'Ricochet', 'Dial', 'Helix', 'Drums', 'Palm', 'Terrain', 'Lattice', 'Cubit', 'Molt']); // panels with no room to spare

  // a faceplate's name is set in its own lettering, as large as the plate has room for
  const pen = document.createElement('canvas').getContext('2d');
  function fitName(m, el) { const nm = el.querySelector('.mod-h .nm'), f = el.style.getPropertyValue('--pf') || Panels.font(Panels.key(m)); if (!f) return; const px = +/(\d+)px/.exec(f)[1]; pen.font = f; const w = pen.measureText(nm.textContent).width || 1, room = m.width - 52; nm.style.fontSize = Math.min(px * 1.25, px * room / w).toFixed(1) + 'px'; }
  document.fonts?.ready.then(() => { for (const L of [0, 1]) for (const id in LU[L].modEls) { const m = E.layers[L].mods[id]; if (m) fitName(m, LU[L].modEls[id]); } }).catch(() => {});
  document.fonts?.addEventListener?.('loadingdone', () => { for (const L of [0, 1]) for (const id in LU[L].modEls) { const m = E.layers[L].mods[id]; if (m) fitName(m, LU[L].modEls[id]); } });
  // ---------- build rack ----------
  function renderModule(m, isNew) {
    const id = m.id; buildingId = id;
    const el = h('div', 'mod' + (isNew ? ' mod-new' : '')); el.style.width = m.width + 'px'; el.style.setProperty('--stripe', m.stripe); el.dataset.mod = id; el.dataset.layer = E.L;
    const pk = Panels.key(m); if (pk) { Panels.dress(el, pk); el.classList.add('worn'); if (Panels.light(pk)) el.classList.add('light'); }
    if (DENSE.has(m.kind) || m.part) el.classList.add('dense');
    el.innerHTML = `<div class="mod-h"><span class="nm">${m.name}</span><span class="sub">${m.sub}</span></div>`;
    if (!FIXED.has(id)) { const x = h('button', 'modx', '×'); x.type = 'button'; x.title = `Remove ${m.name} from the rack`; const LL = E.L; x.onclick = () => E.within(LL, () => U.removeModule(id)); el.querySelector('.mod-h').append(x); }
    // lock every knob on the module at once, so the AI leaves the whole sound alone
    { const lk = h('button', 'modlock', 'LOCK'); lk.type = 'button'; lk.title = `Lock every knob on ${m.name} so the AI leaves it alone`;
      const sync = () => { const all = m.paramOrder.every(k => m.params[k].locked); lk.classList.toggle('on', all); lk.setAttribute('aria-pressed', all); };
      lk.onclick = () => { const on = !m.paramOrder.every(k => m.params[k].locked); m.paramOrder.forEach(k => { const p = m.params[k]; p.setLock ? p.setLock(on) : (p.locked = on); }); sync(); };
      el.querySelector('.mod-h').append(lk); m.syncLock = sync; }
    const body = h('div', 'mod-b'); el.append(body);
    for (const sec of m.layout) {
      if (sec.custom) { const box = h('div', 'cust'); box.style.display = 'flex'; box.style.flexDirection = 'column'; box.style.gap = '5px'; body.append(box); customs[sec.custom](m, box); }
      else { const g = h('div', sec.cls || 'kgrid'); if (sec.c) g.classList.add('c'); sec.k.forEach(k => g.append(makeKnob(m, k))); body.append(g); }
    }
    const jr = h('div', 'jacks'), gi = h('div', 'grp in'), go = h('div', 'grp out');
    Object.keys(m.ins).filter(n => n[0] !== '@').forEach(n => gi.append(makeJack(m, n, 'in')));
    Object.keys(m.outs).forEach(n => go.append(makeJack(m, n, 'out')));
    if (gi.children.length) jr.append(gi); jr.append(go); el.append(jr);
    for (const mg of el.querySelectorAll('.mixgrid')) { mg.style.display = 'grid'; mg.style.gridTemplateColumns = 'repeat(8,1fr)'; mg.style.justifyItems = 'center'; }
    lanes[E.L].append(el);
    U.modEls[id] = el; U.watchModule(el);
    for (const f of U.decorate) f(m, el, E.L);
    // the header's buttons wait in one group that shows when you point at the module; the Module panel has them all the time
    { const hd = el.querySelector('.mod-h'), t = h('span', 'mtools'); t.append(...hd.querySelectorAll('button')); hd.append(t); fitName(m, el); }
    buildingId = null;
    if (isNew) setTimeout(() => el.classList.remove('mod-new'), 2200);
    return el;
  }
  // the row ends in a blank plate, which asks for a module
  lanes.forEach(ln => { const b = h('button', 'blank', '<span>+ Add module</span>'); b.type = 'button'; ln.append(b); });
  U.build = function () {
    for (const id of E.order) renderModule(E.mods[id]);
    new ResizeObserver(() => U.layout()).observe(rack);
    window.addEventListener('resize', () => U.layout());
    U.layout();
    E.on('change', ev => { if (!vis(E.L)) return; if (ev.type === 'connect' && ev.ai) ev.cable.ai = performance.now(); U.syncCables(); if (ev.cable && ev.cable.to.port[0] === '@') U.layout(); U.status(); });
    requestAnimationFrame(frame);
  };
  // Add a new module of a registered type to the end of the rack; returns its id
  U.createModule = function (type, o = {}) {
    const T = Mods.TYPES[type]; if (!T) return null;
    const id = o.id && !E.mods[o.id] ? o.id : E.newId(T.prefix);
    const m = Mods.make(type, id, o);
    E.add(m); renderModule(m, true); U.layout(); U.status();
    E.fire('modules', { type: 'add', id });
    return id;
  };
  U.renderModule = renderModule;
  U.removeModule = function (id, force) {
    if ((FIXED.has(id) && !force) || !E.mods[id]) return false;
    E.remove(id);
    if (U.modEls[id]) { U.unwatchModule(U.modEls[id]); U.modEls[id].remove(); } delete U.modEls[id];
    for (const k of Object.keys(U.jacks)) if (k.startsWith(id + '.')) { delete U.jacks[k]; delete U.jpos[k]; }
    for (const k of Object.keys(U.knobs)) if (k.startsWith(id + '.')) delete U.knobs[k];
    U.animated = U.animated.filter(f => f._mod !== id || f._layer !== E.L);
    if (vis(E.L)) { U.syncCables(); U.layout(); U.status(); }
    return true;
  };
  // show one layer's rack: the other layer keeps running (and sounding, if its master is up) off screen
  // keepWork: change only what is on screen, and leave the AI working on its own layer (E.L)
  U.showLayer = function (L, keepWork) {
    E.V = L; if (!keepWork) E.L = L;
    paintLanes();
    if (!vis(E.L)) U.handOff();
    U.syncCables(); U.layout(); U.status();
    document.body.dataset.layer = 'AB'[L];
    E.fire('view', L);
  };

  function paintLanes() {
    lanes.forEach((ln, L) => { ln.hidden = !vis(L); ln.classList.toggle('focus', L === E.V); });
    rack.classList.toggle('splitab', U.split);
  }
  U.setSplit = function (on) { U.split = !!on; paintLanes(); U.syncCables(); U.layout(); U.status(); E.fire('view', E.V); };
  // a folded module hides its knobs: cables and hands aim at the module's header instead
  const shown = (el, inside) => { const r = el.getBoundingClientRect(); return r.width ? r : (inside.closest('.mod')?.querySelector('.mod-h') || el).getBoundingClientRect(); };
  U.layout = function () {
    const rr = rack.getBoundingClientRect(); U.rz = (parseFloat(rack.style.getPropertyValue('--rz')) || 1) * (U.split ? 0.75 : 1); svg.style.setProperty('--cz', U.rz);
    for (const L of [0, 1]) if (vis(L)) for (const c of E.layers[L].cables) if (c.to.port[0] === '@') LU[L].knobs[c.to.mod + '.' + c.to.port.slice(1)]?.classList.add('modded'); // its jack has to be out before it can be measured
    for (const L of [0, 1]) {
      if (!vis(L)) continue;
      const J = LU[L];
      for (const k in J.jacks) { const r = shown(J.jacks[k].querySelector('.hole'), J.jacks[k]); J.jpos[k] = { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 }; }
      // knobs that take a modulation cable are cable ends too
      for (const c of E.layers[L].cables) if (c.to.port[0] === '@') { const el = J.knobs[c.to.mod + '.' + c.to.port.slice(1)]; if (!el) continue; const r = shown(el.querySelector('.mj') || dialOf(el), el); J.jpos[`${c.to.mod}.in.${c.to.port}`] = { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 }; }
    }
    svg.style.width = svg.style.height = '0'; // so a rack that got smaller can shrink
    const w = rack.scrollWidth, ht = rack.scrollHeight; svg.setAttribute('width', w); svg.setAttribute('height', ht); svg.style.width = w + 'px'; svg.style.height = ht + 'px';
  };
  U.jackXY = (mod, dir, port) => (port && port[0] === '@' && !E.findCable(mod, port) ? knobCenter(mod, port.slice(1)) : U.jpos[`${mod}.${dir}.${port}`]) || undefined;
  U.status = () => { const Ly = E.layers[E.V]; $('#cpu').textContent = `${E.layerName(E.V)} · ${Ly.order.length} modules · ${Ly.cables.length} cables`; };

  // ---------- cables ----------
  const cabEls = new Map();
  // engine.js colour → the plastic of that cable. The plugs were photographed in the same colours, in this order.
  const PLASTIC = { '#e8453c': '#c22d1c', '#f2b632': '#e5a51c', '#3e8ef0': '#1f63b8', '#45c46a': '#2f8f52', '#ef7d2e': '#dc6a1c', '#a46ff0': '#7d4bb0', '#e9e6dc': '#d9d0b8', '#ff5fa2': '#dd4a86', '#2fd0c0': '#1fa596', '#52f2ff': '#35cfe0', '#ffb03b': '#f0a030' }, HUES = Object.keys(PLASTIC);
  U.plastic = c => PLASTIC[c] || c;
  const PLUG = 51, defs = document.createElementNS(SVGNS, 'defs'); defs.innerHTML = HUES.map((_, i) => `<image id="plug${i}" x="${-PLUG / 2}" y="${-PLUG / 2}" width="${PLUG}" height="${PLUG}"/>`).join(''); svg.append(defs);
  Panels.slice('plug', HUES.length).then(us => us.forEach((u, i) => defs.children[i].setAttribute('href', u))).catch(() => {});
  Panels.slice('screw', 3).then(us => us.forEach((u, i) => document.documentElement.style.setProperty('--screw' + i, `url("${u}")`))).catch(() => {});
  function mkCableEl(color) {
    const g = document.createElementNS(SVGNS, 'g'), k = Math.max(0, HUES.indexOf(color)), c = U.plastic(color); g.setAttribute('class', 'cab');
    g.innerHTML = `<use class="plug" href="#plug${k}"/><use class="plug" href="#plug${k}"/><path class="shadow"/><path class="main" stroke="${c}"/><path class="shine"/><path class="pulse"/>`;
    svg.append(g); return g;
  }
  U.syncCables = function () {
    const want = new Map();
    for (const L of [0, 1]) if (vis(L)) for (const c of E.layers[L].cables) want.set(c.id, c);
    for (const [id, g] of cabEls) if (!want.has(id)) { g.remove(); cabEls.delete(id); }
    for (const c of want.values()) if (!cabEls.has(c.id)) { const g = mkCableEl(c.color); if (c.to.port[0] === '@') g.classList.add('modlink'); cabEls.set(c.id, g); }
  };
  // the cable leaves the end of the plug, which stands out of the panel towards you and so sits a little lower than the jack
  const TIP = 10;
  U.cablePath = cablePath;
  function cablePath(a, b, born, ka = 1, kb = 1) {
    const z = U.rz || 1, ax = a.x, ay = a.y + TIP * z * ka, bx = b.x, by = b.y + TIP * z * kb, dx = bx - ax, dy = by - ay, dist = Math.hypot(dx, dy) + 0.01;
    let sag = Math.min(240, 30 + dist * 0.3) * (0.6 + 0.4 * Math.abs(dx) / (dist + 1));
    const bow = (1 - Math.min(1, Math.abs(dx) / dist)) * Math.min(46, dist * 0.2) * (Math.round(ax) % 2 ? 1 : -1); // a cable that runs straight down hangs to one side
    if (born) { const t = (performance.now() - born) / 1000; if (t < 2) sag *= 1 + 0.32 * Math.sin(t * 13) * Math.exp(-t * 3.2); }
    return `M${ax.toFixed(1)} ${ay.toFixed(1)} C${(ax + dx * 0.15 + bow).toFixed(1)} ${(ay + sag).toFixed(1)} ${(bx - dx * 0.15 + bow).toFixed(1)} ${(by + sag).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  }
  function drawCable(g, a, b, born, ai, kb = 1) {
    const d = cablePath(a, b, born, 1, kb);
    if (g.__d !== d) { // only touch the SVG when the cable actually moved
      g.__d = d; const ps = g.__ps || (g.__ps = g.querySelectorAll('path')); ps.forEach(p => p.setAttribute('d', d));
      const cs = g.__cs || (g.__cs = g.querySelectorAll('.plug')), z = U.rz || 1; cs[0].setAttribute('transform', `translate(${a.x} ${a.y}) scale(${z})`); cs[1].setAttribute('transform', `translate(${b.x} ${b.y}) scale(${z * kb})`);
    }
    if (g.__ai !== !!ai) { g.__ai = !!ai; g.classList.toggle('ai', !!ai); }
  }
  const tempEls = [null, null, null];
  function drawAllCables() {
    const t = performance.now();
    for (const L of [0, 1]) {
      if (!vis(L)) continue;
      const J = LU[L].jpos;
      for (const c of E.layers[L].cables) {
        const g = cabEls.get(c.id); if (!g) continue;
        const a = J[`${c.from.mod}.out.${c.from.port}`], b = J[`${c.to.mod}.in.${c.to.port}`]; if (!a || !b) continue;
        const glowing = (c.ai && t - c.ai < 1800) || c.glowUntil > t;
        drawCable(g, a, b, c.born, glowing, c.to.port[0] === '@' ? 0.7 : 1);
      }
    }
    [U.temp, U.hands?.[0].temp, U.hands?.[1].temp].forEach((tp, k) => {
      if (tp) { if (!tempEls[k]) tempEls[k] = mkCableEl(tp.color); drawCable(tempEls[k], tp.a, tp.b, null, tp.ai); }
      else if (tempEls[k]) { tempEls[k].remove(); tempEls[k] = null; }
    });
  }

  // ---------- user patching ----------
  let drag = null;
  function startDrag(e) {
    e.preventDefault();
    const el = e.currentTarget, mod = el.dataset.mod, port = el.dataset.port, dir = el.dataset.dir;
    const L = +el.closest('.mod').dataset.layer; // patch inside the layer this jack belongs to
    let anchor = { mod, port, dir };
    const a = E.within(L, () => {
      if (dir === 'in') { const c = E.findCable(mod, port); if (c) { E.disconnect(c); anchor = { mod: c.from.mod, port: c.from.port, dir: 'out' }; } }
      return LU[L].jpos[`${anchor.mod}.${anchor.dir}.${anchor.port}`];
    });
    if (!a) return; // an empty mod input has nothing to pull out
    drag = { anchor, L };
    U.temp = { a, b: { ...a }, color: '#e9e6dc' };
    showFits(anchor, L);
    window.addEventListener('pointermove', onDrag); window.addEventListener('pointerup', endDrag, { once: true }); drag.at = e; requestAnimationFrame(reach);
  }
  // carry a cable to the edge of the case and the rack scrolls towards it
  function reach() {
    if (!drag) return; requestAnimationFrame(reach);
    const e = drag.at, w = wrap.getBoundingClientRect(), pull = (v, a, b) => v < a + 46 ? -Math.min(14, (a + 46 - v) / 3) : v > b - 46 ? Math.min(14, (v - b + 46) / 3) : 0;
    const dx = pull(e.clientX, w.left, w.right), dy = pull(e.clientY, w.top, w.bottom); if (!drag.moved || (!dx && !dy)) return;
    const x = wrap.scrollLeft, y = wrap.scrollTop; wrap.scrollLeft += dx; wrap.scrollTop += dy; if (wrap.scrollLeft !== x || wrap.scrollTop !== y) onDrag(e);
  }
  // while a cable is in the hand: jacks it does not fit go dark, and every knob and switch shows its input
  function showFits(A, L) {
    if (!A) { rack.classList.remove('patching', 'fromout'); rack.querySelectorAll('.nofit').forEach(x => x.classList.remove('nofit')); return; }
    rack.classList.add('patching'); rack.classList.toggle('fromout', A.dir === 'out');
    const mine = A.dir === 'out' ? E.layers[L].mods[A.mod]?.outs[A.port] : E.layers[L].mods[A.mod]?.ins[A.port];
    for (const j of rack.querySelectorAll('.jack')) { const l = +j.closest('.mod').dataset.layer, m = E.layers[l].mods[j.dataset.mod], d = j.dataset.dir === 'in' ? m?.ins[j.dataset.port] : m?.outs[j.dataset.port]; j.classList.toggle('nofit', l !== L || j.dataset.dir === A.dir || !d || (!d.gateIn && !mine?.gateIn && (d.kind === 'ev') !== (mine?.kind === 'ev'))); }
    if (A.dir === 'out') for (const k of rack.querySelectorAll(TARGET)) { const el = k.closest('.mod'); k.classList.toggle('nofit', !el || +el.dataset.layer !== L || el.dataset.mod === A.mod); }
  }
  let hoverEl = null;
  const under = e => { const x = document.elementFromPoint(e.clientX, e.clientY), j = x?.closest('.jack'); return j || (drag?.anchor.dir === 'out' ? x?.closest(TARGET) : null); };
  function onDrag(e) {
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.at.clientX, e.clientY - drag.at.clientY) > 3) drag.moved = true; drag.at = e;
    const rr = rack.getBoundingClientRect(); U.temp.b = { x: e.clientX - rr.left, y: e.clientY - rr.top - TIP * (U.rz || 1) };
    const t = under(e), ok = t && !t.classList.contains('nofit') ? t : null;
    if (hoverEl && hoverEl !== ok) hoverEl.classList.remove('hover');
    hoverEl = ok; if (!ok) return; ok.classList.add('hover');
    U.temp.b = elCenter(ok.querySelector('.hole, .mj') || ok); // the plug snaps into the jack it is over
  }
  function endDrag(e) {
    window.removeEventListener('pointermove', onDrag);
    const x = under(e), t = x?.classList.contains('jack') ? x : null, kn = !t && x;
    hoverEl?.classList.remove('hover'); hoverEl = null; showFits(null);
    // a cable dropped on a knob or a switch, or on the input beside it, modulates it
    if (kn && drag && +kn.closest('.mod').dataset.layer === drag.L) {
      const A = drag.anchor, p = E.layers[drag.L].mods[kn.dataset.mod]?.params[kn.dataset.key], ev = E.layers[drag.L].mods[A.mod]?.outs[A.port]?.kind === 'ev', who = p && `${p.mod.name} ${p.label}`;
      const ok = E.within(drag.L, () => E.connect({ mod: A.mod, port: A.port }, { mod: kn.dataset.mod, port: '@' + kn.dataset.key }));
      if (!ok) U.flashMsg?.(A.mod === kn.dataset.mod ? 'A module cannot modulate its own knobs. Send the cable to another module.' : 'That control does not take a cable.');
      else U.flashMsg?.(p.isSwitch ? `${who} now flips while ${ev ? 'the gate is high' : 'the signal is high'}. ${ev ? 'A trigger, which has no length, flips it once.' : ''}` : p.steps && ev ? `Each trigger moves ${who} on by one position. A held note pushes it by the depth instead.` : `Modulating ${who}. Alt + drag the knob sets the depth, right-click removes the cable.`);
    }
    if (t && drag && t.dataset.dir !== drag.anchor.dir && +t.closest('.mod').dataset.layer === drag.L) {
      const A = drag.anchor, B = { mod: t.dataset.mod, port: t.dataset.port, dir: t.dataset.dir };
      const from = A.dir === 'out' ? A : B, to = A.dir === 'out' ? B : A;
      const ok = E.within(drag.L, () => E.connect({ mod: from.mod, port: from.port }, { mod: to.mod, port: to.port }));
      if (!ok) U.flashMsg?.('Those two jacks do not fit: clock/gate jacks (green) only connect to green jacks, or to any knob or switch.');
    }
    drag = null; U.temp = null;
  }

  // ---------- AI hands ----------
  // Two independent cursors. Hand 1 (cyan) and hand 2 (amber) each move, carry cables and turn knobs on their own.
  const hand2 = h('div', '', '<span></span>'); hand2.id = 'aihand2'; hand.after(hand2);
  const hands = [{ el: hand, lbl: handLbl, pos: { x: 40, y: 40 }, temp: null, focus: null }, { el: hand2, lbl: hand2.querySelector('span'), pos: { x: 120, y: 60 }, temp: null, focus: null }];
  U.hands = hands;
  U.twoHands = true;
  U.followMode = 'h0'; // 'off' | 'h0' | 'h1' | 'split'
  Object.defineProperty(U, 'follow', { get: () => U.followMode !== 'off', set: v => { U.followMode = v ? (U.followMode === 'off' ? 'h0' : U.followMode) : 'off'; } });
  const hix = hi => (U.twoHands && hi === 1 ? 1 : 0);
  function ensureVisible(x, y, hi) {
    const mode = U.followMode;
    if (mode === 'off' || !(mode === 'h' + hi || (mode === 'split' && hi === 0) || (!U.twoHands && hi === 0))) return 0;
    const vw = wrap.clientWidth, vh = wrap.clientHeight, sx = wrap.scrollLeft, sy = wrap.scrollTop, m = 80;
    let nx = sx, ny = sy;
    if (x < sx + m) nx = x - m * 2; else if (x > sx + vw - m) nx = x - vw + m * 2;
    if (y < sy + m) ny = y - m * 2; else if (y > sy + vh - m) ny = y - vh + m * 2;
    if (nx !== sx || ny !== sy) { wrap.scrollTo({ left: Math.max(0, nx), top: Math.max(0, ny), behavior: 'smooth' }); return 380; }
    return 0;
  }
  const focusCls = ['ai-focus', 'ai-focus2'];
  function focus(id, hi) { hands[hi].focus = id; Object.entries(U.modEls).forEach(([k, e]) => e.classList.toggle(focusCls[hi], k === id)); }
  async function handTo(hi, x, y, label, ms) {
    const H = hands[hi];
    // the layer the AI is working on is off screen: move without showing the cursor
    if (!vis(E.L)) { H.pos.x = x; H.pos.y = y; H.el.classList.remove('on'); return; }
    H.el.classList.add('on'); if (label != null) H.lbl.textContent = (U.twoHands ? (hi ? '② ' : '① ') : '') + label;
    const w = ensureVisible(x, y, hi); if (w) await sleep(w * U.speed);
    const sx = H.pos.x, sy = H.pos.y, dist = Math.hypot(x - sx, y - sy);
    const prog = U.clock(ms ?? Math.min(900, 220 + dist * 0.6));
    await new Promise(res => {
      const step = () => {
        const k = prog(), e = ease(k);
        H.pos.x = sx + (x - sx) * e; H.pos.y = sy + (y - sy) * e - Math.sin(k * Math.PI) * Math.min(60, dist * 0.12);
        H.el.style.transform = `translate(${H.pos.x}px,${H.pos.y}px)`; H.el.classList.toggle('flip', H.pos.x > wrap.scrollLeft + wrap.clientWidth - 240); // near the edge the label goes to the left, or it would widen the rack
        if (H.temp && H.temp.followHand) H.temp.b = { x: H.pos.x, y: H.pos.y };
        k < 1 ? U.frame(step) : res();
      };
      step();
    });
  }
  const knobCenter = (id, key) => { const el = U.knobs[id + '.' + key]; if (!el) return null; const rr = rack.getBoundingClientRect(), r = shown(dialOf(el), el); return { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 }; };
  const elCenter = el => { const rr = rack.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 }; };
  U.elCenter = elCenter;

  // The same set of moves for each hand: UI.hand(0) or UI.hand(1)
  function makeHand(hi) {
    const H = {};
    H.handTo = (x, y, label, ms) => handTo(hi, x, y, label, ms);
    H.focus = id => focus(id, hi);
    // Turn a knob to normalised value n, visibly.
    H.aiKnob = async function (id, key, n, ms, label) {
      const m = E.mods[id], p = m?.params[key]; if (!p) return false;
      m.reveal?.(key); // a knob on a hidden page: turn to that page first
      const c = knobCenter(id, key); const el = U.knobs[id + '.' + key]; if (!c) { p.setNorm(n); return true; }
      H.focus(id);
      await H.handTo(c.x, c.y, label || `${m.name} · ${p.label}`);
      el.classList.add(hi ? 'ai2' : 'ai');
      const n0 = p.n, prog = U.clock(ms ?? 500 + Math.abs(n - n0) * 900);
      await new Promise(res => { const st = () => { const k = prog(); p.setNorm(n0 + (n - n0) * ease(k)); k < 1 ? U.frame(st) : res(); }; st(); });
      p.setNorm(n);
      setTimeout(() => el.classList.remove(hi ? 'ai2' : 'ai'), 1400);
      return true;
    };
    H.aiPatch = async function (from, to, label) {
      const a = U.jackXY(from.mod, 'out', from.port), b = U.jackXY(to.mod, 'in', to.port);
      if (!a || !b || !E.canConnect(from, to)) return false;
      const ja = U.jacks[`${from.mod}.out.${from.port}`], jb = U.jacks[`${to.mod}.in.${to.port}`] || (to.port[0] === '@' && U.knobs[to.mod + '.' + to.port.slice(1)]);
      const existing = E.findCable(to.mod, to.port);
      if (existing && existing.from.mod === from.mod && existing.from.port === from.port) return true;
      if (existing) await H.aiUnpatch(existing);
      H.focus(from.mod);
      await H.handTo(a.x, a.y, label || `patch ${E.mods[from.mod].name} ${from.port} → ${E.mods[to.mod].name} ${to.port}`);
      ja.classList.add('ai'); jb.classList.add('ready'); await sleep(140 * U.speed);
      hands[hi].temp = { a, b: { ...a }, color: hi ? '#ffb03b' : '#52f2ff', ai: true, followHand: true };
      H.focus(to.mod);
      await H.handTo(b.x, b.y, null, Math.min(1300, 450 + Math.hypot(b.x - a.x, b.y - a.y) * 0.7));
      jb.classList.add('ai');
      hands[hi].temp = null;
      E.connect(from, to, { ai: true });
      setTimeout(() => { ja.classList.remove('ai'); jb.classList.remove('ai', 'ready'); }, 1200);
      await sleep(180 * U.speed);
      return true;
    };
    H.aiUnpatch = async function (c, label) {
      const a = U.jackXY(c.from.mod, 'out', c.from.port), b = U.jackXY(c.to.mod, 'in', c.to.port);
      H.focus(c.to.mod);
      c.glowUntil = performance.now() + 5000;
      await H.handTo(b.x, b.y, label || `unplug ${E.mods[c.to.mod].name} ${c.to.port}`);
      E.disconnect(c, { ai: true });
      hands[hi].temp = { a, b: { ...b }, color: c.color, ai: true, followHand: true };
      const mid = { x: (a.x + b.x) / 2, y: Math.max(a.y, b.y) + 40 };
      await H.handTo(mid.x, mid.y, null, 380);
      hands[hi].temp = null;
      return true;
    };
    H.aiCells = async function (els, mod, label, fn, cellMs = 70) {
      if (!els.length) return;
      H.focus(mod);
      const first = elCenter(els[0]);
      await H.handTo(first.x, first.y, label);
      for (let i = 0; i < els.length; i++) {
        const c = elCenter(els[i]);
        await H.handTo(c.x, c.y, null, cellMs);
        fn(i); els[i].classList.add('ai');
        const el = els[i]; setTimeout(() => el.classList.remove('ai'), 900);
      }
    };
    H.aiPoint = async function (el, mod, label) { H.focus(mod); const c = elCenter(el); await H.handTo(c.x, c.y, label); el.classList.add('ai'); setTimeout(() => el.classList.remove('ai'), 900); };
    return H;
  }
  const HANDS = [makeHand(0), makeHand(1)];
  U.hand = hi => HANDS[hix(hi)];
  // the single-hand API stays for older callers (hand 1)
  ['handTo', 'focus', 'aiKnob', 'aiPatch', 'aiUnpatch', 'aiCells', 'aiPoint'].forEach(k => { U[k] = (...a) => HANDS[0][k](...a); });
  U.handOff = hi => { (hi == null ? [0, 1] : [hi]).forEach(i => { hands[i].el.classList.remove('on'); Object.values(U.modEls).forEach(e => e.classList.remove(focusCls[i])); }); };
  U.setTwoHands = on => { U.twoHands = !!on; if (!on) U.handOff(1); U.syncFollow?.(); };

  // ---------- frame loop ----------
  // Displays (scopes, meters, step lights) are only drawn for modules that are on screen, at about 30 frames a
  // second while the audio runs and about 8 when it is off. Cables and knobs still follow every frame.
  const onScreen = new Set();
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { const k = e.target.dataset.layer + ':' + e.target.dataset.mod; if (e.isIntersecting) onScreen.add(k); else onScreen.delete(k); }), { rootMargin: '120px' }) : null;
  U.watchModule = el => { if (io) io.observe(el); else onScreen.add(el.dataset.layer + ':' + el.dataset.mod); };
  U.unwatchModule = el => { if (io) io.unobserve(el); onScreen.delete(el.dataset.layer + ':' + el.dataset.mod); };
  let fn = 0, lastT = 0, turn = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    E.flushUI();
    drawAllCables(); drawModRings();
    const every = E.ctx.state === 'running' ? 30 : 120; // ms between display redraws
    if (t - lastT < every) return; lastT = t; fn++;
    // at most 7 ms of drawing per pass: when a rack has more displays than that, they take turns, so a busy screen
    // slows its own pictures down and never the music
    const t0 = performance.now(), A = U.animated; let n = A.length;
    while (n-- > 0) {
      const f = A[turn = (turn + 1) % A.length];
      if (vis(f._layer) && onScreen.has(f._layer + ':' + f._mod)) { try { f(); } catch (e) { console.error(e); } if (performance.now() - t0 > 7) break; }
    }
  }

  // while the pointer is on a module, other modules' cables fade so labels and knobs stay readable
  let peekMod = null, peekT = 0;
  const peek = el => { peekMod = el; rack.classList.toggle('peek', !!el); if (!el) return; const L = +el.dataset.layer, id = el.dataset.mod, near = new Set(E.layers[L].cables.filter(c => c.from.mod === id || c.to.mod === id).map(c => c.id)); for (const [k, g] of cabEls) g.classList.toggle('near', near.has(k)); };
  rack.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const el = drag ? null : e.target.closest?.('.mod'); rack.classList.toggle('onknob', !!e.target.closest?.(TARGET)); if (el === peekMod) return; clearTimeout(peekT); peekT = setTimeout(() => peek(el), el ? 130 : 0); });
  rack.addEventListener('pointerleave', () => { clearTimeout(peekT); peek(null); });
  E.on('change', () => { if (peekMod) setTimeout(() => peek(peekMod?.isConnected ? peekMod : null), 0); });

  // cable visibility
  const views = ['', 'cab-dim', 'cab-faint'], labels = ['Cables 100%', 'Cables 45%', 'Cables 15%']; let vi = 0;
  $('#cabview').onclick = () => { rack.classList.remove(views[vi]); vi = (vi + 1) % 3; if (views[vi]) rack.classList.add(views[vi]); $('#cabview').textContent = labels[vi]; };
  return U;
})();
