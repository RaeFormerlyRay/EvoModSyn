// kinds_probe.js: adds every module kind to the page (with web/webaudio.js recording) and lists which worklet
// processors and which other node types each one makes. Usage: node vst/tests/kinds_probe.js [out.json]
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise(res => srv.listen(0, res));
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 900 } }); const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(`window.__waLog=[]; const __t0=performance.now(); window.__wa={sampleRate:48000, send(o){ window.__waLog.push(...o); }, time(){ return (performance.now()-__t0)/1000; }, analyser(){ return null; }, reduction(){ return 0; }};`);
  await page.addInitScript({ path: path.join(__dirname, '../web/webaudio.js') });
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => typeof Engine !== 'undefined' && Engine.cables && Engine.cables.length > 0 && typeof UI !== 'undefined' && UI.createModule, null, { timeout: 30000 });
  const kinds = await page.evaluate(() => Object.keys(Mods.TYPES));
  const out = {};
  for (const k of kinds) {
    const r = await page.evaluate(async k => { window.__waFlush(); window.__waLog.length = 0; let id = null; try { id = UI.createModule(k); } catch (e) { return { err: String(e) }; } await new Promise(r => setTimeout(r, 600)); window.__waFlush();
      const w = new Set(), t = {}; for (const o of window.__waLog) if (o[0] === 'new') { if (o[2] === 'worklet') w.add(JSON.parse(o[3].config).name); else t[o[2]] = (t[o[2]] || 0) + 1; }
      try { if (id) UI.removeModule(typeof id === 'string' ? id : id.id, true); } catch (e) {}
      return { worklets: [...w], nodes: t }; }, k);
    out[k] = r;
  }
  await browser.close(); srv.close();
  fs.writeFileSync(process.argv[2] || '/tmp/kinds.json', JSON.stringify(out, null, 1));
  const need = {}; for (const [k, r] of Object.entries(out)) for (const w of r.worklets || []) (need[w] = need[w] || []).push(k);
  console.log(Object.keys(out).length, 'kinds'); for (const [w, ks] of Object.entries(need)) console.log(w.padEnd(20), ks.join(' '));
  console.log('errors', errors.slice(0, 5));
})();
