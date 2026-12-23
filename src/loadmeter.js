// loadmeter.js — daily-run feature (2026-12-07, from features.md "Render meter"): a small CPU meter in the top bar.
// It measures how busy the page's main thread is (long tasks plus timer lag, the stalls that make the scheduler drag
// and crackle), shows it as five segments, and when the rack runs heavy it names the module most likely to blame.
// While the load stays heavy for ten seconds the AI performer holds back from adding modules (AI canAdd checks it).
'use strict';
const LoadMeter = (() => {
  const E = Engine;
  const CORE = new Set(['clock', 'mixer', 'monitor']);
  let busy = 0, load = 0, heavySince = 0, el = null, last = performance.now();
  try { new PerformanceObserver(list => { for (const e of list.getEntries()) busy += e.duration; }).observe({ type: 'longtask', buffered: false }); } catch (e) { /* no long-task API: timer lag alone */ }
  const TICK = 250;
  setInterval(() => {
    const t = performance.now(), lag = Math.max(0, t - last - TICK); last = t;
    const frac = Math.min(1, (busy + lag) / TICK); busy = 0;
    load = load * 0.85 + frac * 0.15; // smoothed over about two seconds
    if (load > 0.7) { if (!heavySince) heavySince = t; } else heavySince = 0;
    readGaps(); paint();
  }, TICK);
  // the sound itself: gaps the sound card heard (where the browser reports them) and steps the audio thread had to cover
  let gaps = 0, seen = null; const audio = () => ({ gaps, covered: AudioThread?.stats?.covered || 0 });
  const readGaps = () => { const p = E.ctx.playbackStats, ev = p && (p.underrunEvents ?? p.fallbackFramesEvents); if (typeof ev !== 'number') return; if (seen != null && ev > seen) gaps += ev - seen; seen = ev; };
  const heavy = () => !!heavySince && performance.now() - heavySince > 10000;
  // the module that most likely costs the most: the highest cost, ties broken by the newest
  const suspect = () => {
    let best = null, bc = 0;
    for (const Ly of E.layers) for (const id of Ly.order) { const m = Ly.mods[id]; if (!m || CORE.has(id)) continue; const c = Catalog.cost(m.kind); if (c >= bc) { bc = c; best = { id, name: m.name, layer: Ly.i }; } }
    return best;
  };
  const count = () => E.layers.reduce((n, Ly) => n + Ly.order.length, 0);
  const ahead = () => Math.round((E.lookahead + (E.ctx.outputLatency || E.ctx.baseLatency || 0)) * 1000);
  let shown = '';
  function paint() {
    if (!el) return;
    const segs = Math.round(load * 5), lvl = load > 0.7 ? 'hot' : load > 0.4 ? 'warm' : '';
    const is = [segs, lvl, Math.round(load * 20), count(), gaps, Math.round(ahead() / 20)].join(); if (is === shown) return; shown = is; // the page is only touched when there is something new to show
    el.className = 'btn loadm ' + lvl;
    el.innerHTML = `CPU <span class="segs">${'▮'.repeat(segs)}<i>${'▮'.repeat(5 - segs)}</i></span>`;
    el.title = `Page load ${Math.round(load * 100)}% · ${count()} modules. ${gaps ? `${gaps} gap${gaps > 1 ? 's' : ''} in the sound so far. ` : ''}A change to a pattern is heard after about ${ahead()} ms. Click for the heaviest module.`;
  }
  const mount = () => {
    const ref = document.getElementById('undo'); if (!ref || document.getElementById('loadmeter')) return;
    el = document.createElement('button'); el.type = 'button'; el.id = 'loadmeter';
    el.onclick = () => {
      const s = suspect(), pc = Math.round(load * 100), a = audio(), g = (a.gaps ? ` ${a.gaps} gap${a.gaps > 1 ? 's' : ''} in the sound so far.` : '') + (a.covered ? ` The audio thread covered ${a.covered} step${a.covered > 1 ? 's' : ''} while the page was busy.` : '');
      UI.flashMsg?.(s ? `Load ${pc}%. Heaviest module: ${s.name}${s.layer ? ' (Layer B)' : ''}. Removing it frees the most CPU.${g}` : `Load ${pc}%. Nothing heavy in the rack.${g}`);
    };
    ref.before(el); paint();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  return { get load() { return load; }, heavy, suspect, audio };
})();
