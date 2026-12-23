// app_record.js: opens the real PatchMind page in Chromium with web/webaudio.js in front of it and a recording
// backend, lets it play, and writes the operations (stamped with the clock) as a wa_render script.
// Usage: node vst/tests/app_record.js out.json [seconds] [setup-js]
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..'), OUT = process.argv[2] || '/tmp/app.json', SEC = +(process.argv[3] || 6), SETUP = process.argv[4] || '';
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise(res => srv.listen(0, res));
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1400, height: 900 } }); const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('console', m => { if (/error|warn/.test(m.type()) && !/Failed to load resource/.test(m.text())) errors.push(m.type() + ': ' + m.text().slice(0, 300)); });
  await page.addInitScript(`window.__waLog=[]; const __t0=performance.now(); window.__wa={sampleRate:48000, send(o){ window.__waLog.push({t:(performance.now()-__t0)/1000, ops:o}); }, time(){ return (performance.now()-__t0)/1000; }, analyser(){ return null; }, reduction(){ return 0; }};`);
  await page.addInitScript({ path: path.join(__dirname, '../web/webaudio.js') });
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => typeof Engine !== 'undefined' && Engine.cables && Engine.cables.length > 0, null, { timeout: 30000 });
  if (SETUP) await page.evaluate(SETUP);
  await page.evaluate(() => { if (!Engine.running && Engine.start) Engine.start(); });
  await page.waitForTimeout(SEC * 1000);
  const info = await page.evaluate(() => { window.__waFlush(); return { log: window.__waLog, mods: Engine.order.map(id => Engine.mods[id].kind || Engine.mods[id].type || id), running: Engine.running }; });
  await browser.close(); srv.close();
  const names = new Set(); let nops = 0;
  for (const b of info.log) for (const o of b.ops) { nops++; if (o[0] === 'new' && o[2] === 'worklet') names.add(JSON.parse(o[3].config).name); }
  const batches = info.log.map(b => ({ at: Math.round(b.t * 48000), ops: b.ops }));
  fs.writeFileSync(OUT, JSON.stringify({ sampleRate: 48000, frames: Math.round(SEC * 48000), channels: 2, batches }));
  console.log(JSON.stringify({ running: info.running, modules: info.mods, ops: nops, batches: batches.length, worklets: [...names], errors: [...new Set(errors)].slice(0, 30) }, null, 1));
})();
