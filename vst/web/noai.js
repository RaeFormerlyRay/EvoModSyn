// noai.js: the plugin leaves the AI performer out (Rae's ask). Its panels are hidden by plugin.css; this stops its
// keyboard shortcut and its timers, and powers the rack on.
'use strict';
(() => {
  window.__pmNoAI = true;
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  window.addEventListener('load', () => {
    const t = setInterval(() => {
      const G = window.__pmHost ? window.__pmHost.G : () => undefined, E = G('Engine'), AI = G('AI'); if (!E) return; clearInterval(t);
      const p = document.getElementById('power'); if (p && /on/i.test(p.textContent)) p.click();
      for (const X of [AI, G('Director')]) try { if (X) { X.busy = false; for (const k of ['perform', 'run', 'go', 'auto']) if (typeof X[k] === 'function') X[k] = async () => {}; } } catch (e) {}
    }, 50);
  });
})();
