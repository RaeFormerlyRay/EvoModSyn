// noai.js: the plugin leaves the AI performer out (Rae's ask). Its panels are hidden by plugin.css; this stops its
// keyboard shortcut and its timers, and powers the rack on.
'use strict';
(() => {
  window.__pmNoAI = true;
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  window.addEventListener('load', () => {
    const t = setInterval(() => {
      if (!window.Engine) return; clearInterval(t);
      const p = document.getElementById('power'); if (p && !window.Engine.on && /on/i.test(p.textContent)) p.click();
      try { if (window.AI) { AI.busy = false; for (const k of ['perform', 'run', 'go', 'auto']) if (typeof AI[k] === 'function') AI[k] = async () => {}; } } catch (e) {}
    }, 50);
  });
})();
