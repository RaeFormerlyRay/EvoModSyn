// Works out which modules have room for one or two big knobs, and writes the answer into src/panels.js (HERO).
// Run it after changing a module's layout: node tools/make_heroes.js   (needs Playwright)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), ROOT = path.join(__dirname, '..');
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp' };
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(ROOT, q.url === '/' ? 'index.html' : q.url.split('?')[0]), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPE[path.extname(q.url)] || 'text/html'); r.end(d); })); await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1900, height: 1400 } });
  try {
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => typeof Catalog !== 'undefined' && Engine.cables.length > 0);
    const hero = await p.evaluate(async () => {
      const out = {}, MAIN = /^(cutoff|cut|freq|decay|time|drive|size|prime|vowel|shift|glue|age)$/, wait = ms => new Promise(r => setTimeout(r, ms));
      const look = async T => { const id = UI.createModule(T), el = UI.modEls[id]; el.scrollIntoView(); await wait(150); const top = el.querySelector('.jacks').getBoundingClientRect().top; let bot = 0; el.querySelectorAll('.mod-b *').forEach(x => { if (x.closest('.ring,.cap,.mj')) return; const r = x.getBoundingClientRect(); if (r.width) bot = Math.max(bot, r.bottom); }); 
        // big knobs may not run off the plate or into each other
        const right = el.getBoundingClientRect().right - 9, box = [...el.querySelectorAll('.mod-b .knob')].map(k => k.getBoundingClientRect()).filter(r => r.width), bad = box.some((r, i) => r.right > right || box.some((q, j) => j > i && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 4 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 4));
        UI.removeModule(id, true); return bad ? -1 : top - bot; };
      for (const T of Object.keys(Mods.TYPES)) {
        delete Panels.HERO[T]; const id = UI.createModule(T), m = Engine.mods[id], first = m.layout.find(s => s.k), ks = (first?.k || []).filter(k => !m.params[k].small && !m.params[k].steps).sort((a, b) => MAIN.test(b) - MAIN.test(a)); UI.removeModule(id, true); if (!ks.length || T === 'Mixer') continue;
        const free = await look(T); if (free < 34) continue;
        for (let n = Math.min(3, ks.length); n; n--) { Panels.HERO[T] = ks.slice(0, n); const f = await look(T); if (f >= 14 && free - f < 24) { out[T] = ks.slice(0, n); break; } delete Panels.HERO[T]; }
      }
      return out;
    });
    const f = path.join(ROOT, 'src/panels.js'), s = fs.readFileSync(f, 'utf8'), txt = '{ ' + Object.entries(hero).map(([k, v]) => `${k}: [${v.map(x => `'${x}'`).join(', ')}]`).join(', ') + ' }';
    fs.writeFileSync(f, s.replace(/const HERO = \{.*\};/, () => `const HERO = ${txt};`)); console.log(txt);
  } finally { await b.close(); srv.close(); }
})();
