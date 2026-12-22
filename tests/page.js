// page.js: opens the real app in headless Chromium for the browser tests. Not a test file itself.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* not installed: the browser tests are skipped */ }
const ROOT = path.join(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };

async function open() {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT)) { r.statusCode = 403; return r.end(); }
    fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); });
  });
  await new Promise(res => srv.listen(0, res));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errors = [];
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const close = async () => { await browser.close(); srv.close(); };
  try {
    await page.goto(`http://localhost:${srv.address().port}/`);
    await page.waitForFunction(() => typeof AI !== 'undefined' && typeof Layers !== 'undefined' && !!AI.wipe && Engine.cables.length > 0, null, { timeout: 20000 });
  } catch (e) { await close(); throw e; }
  return { page, errors, close };
}

// the performer's hands take no time and the clock does not run: a whole design takes a second or two
const instant = page => page.evaluate(() => {
  UI.speed = 0.0001; UI.sleep = () => Promise.resolve(); document.body.style.display = 'none'; Engine.start = () => {}; Mix.on = false;
  const real = window.requestAnimationFrame.bind(window), ch = new MessageChannel(), q = [];
  ch.port1.onmessage = () => { const f = q.shift(); if (f) f(performance.now()); };
  window.requestAnimationFrame = f => { if (/^(frame|draw|tick)$/.test(f.name)) return real(f); q.push(f); ch.port2.postMessage(0); return 0; }; // the drawing loops keep their pace
});

module.exports = { chromium, open, instant, skip: !chromium && 'playwright is not installed' };
