// ai.js — the AI performer: reads the brief, patches the rack, listens to the output and learns which moves work.
'use strict';
const AI = (() => {
  const E = Engine, $ = s => document.querySelector(s);
  const clamp = DSP.clamp, rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const A = { busy: false, abort: false, q: {}, prof: null, sections: null, startT: 0, endT: 0, claude: null };

  // ======================= LOGGING / CONSOLE UI =======================
  const logEl = $('#log'); let scrolling = false;
  const fmtT = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  A.log = (cls, html) => {
    const el = document.createElement('div'); el.className = cls;
    const t = A.startT ? fmtT((performance.now() - A.startT) / 1000) : '--:--';
    el.innerHTML = `<span class="t">${t}</span>${html}`; logEl.append(el);
    while (logEl.children.length > 300) logEl.firstChild.remove();
    if (!scrolling) { scrolling = true; requestAnimationFrame(() => { scrolling = false; logEl.scrollTop = logEl.scrollHeight; }); } // once per frame: reading the height lays the whole page out
  };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  A.think = (state, text) => { $('#aistate').textContent = state; if (text != null) $('#aitext').textContent = text; };
  const setBusy = b => { A.busy = b; if (!b) { UI.pinView = false; E.L = E.V; } $('#thought').classList.toggle('busy', b); $('#run').disabled = b; $('#stop').disabled = !b; $('#run2').disabled = b; $('#stop2').disabled = !b; if (!b) UI.handOff(); };

  // where the music is right now: what taste and learning are filed under
  A.context = () => {
    const s = Song.on && Song.sections[Song.cur]; let role = s ? s.role : '*';
    if (!s && A.sections && A.startT) { const f = (performance.now() - A.startT) / (A.endT - A.startT), c = A.sections.find(x => f >= x.start && f < x.start + x.frac); if (c) role = c.name.toLowerCase().replace(/[^a-z]/g, '') || '*'; }
    return { genre: A.prof?.genre || '*', role };
  };

  // ======================= LEARNED VALUES =======================
  try { A.q = JSON.parse(localStorage.getItem('patchmind.q') || '{}'); } catch (e) { A.q = {}; }
  const saveQ = () => { try { localStorage.setItem('patchmind.q', JSON.stringify(A.q)); } catch (e) { /* storage off */ } };
  function drawSkills() {
    const el = $('#skills'); el.innerHTML = '';
    const rows = Object.entries(A.q).sort((a, b) => b[1].v - a[1].v).slice(0, 12);
    if (!rows.length) { el.innerHTML = '<span style="grid-column:1/-1;color:var(--ink-faint)">Nothing learned yet. Each move the AI makes is scored by how much closer it brought the sound to the target.</span>'; return; }
    for (const [k, o] of rows) {
      const w = Math.min(50, Math.abs(o.v) * 100);
      el.insertAdjacentHTML('beforeend', `<span>${k} <span style="color:var(--ink-faint)">×${o.n}</span></span><div class="bar"><i class="${o.v < 0 ? 'neg' : ''}" style="${o.v < 0 ? `left:${50 - w}%;width:${w}%` : `left:50%;width:${w}%`}"></i></div><span>${o.v >= 0 ? '+' : ''}${o.v.toFixed(2)}</span>`);
    }
  }
  drawSkills();

  A.parts = {
    E, $, clamp, rnd, pick, fmtT, esc, setBusy, saveQ, drawSkills
  };
  return A;
})();
