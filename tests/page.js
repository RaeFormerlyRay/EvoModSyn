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

// what the listening tests use inside the page: record, measure, find a pitch
const ears = async page => {
    await page.evaluate(async () => {
      await AudioThread.ready; await Engine.ctx.resume(); window.wait = ms => new Promise(r => setTimeout(r, ms));
      window.rec = async (node, ms) => { const L = [], end = AudioThread.tap(node, ([d]) => L.push(d), { size: 2048 }); await wait(ms); end(); const x = new Float32Array(L.reduce((a, b) => a + b.length, 0)); let i = 0; for (const b of L) { x.set(b, i); i += b.length; } return x; };
      window.hear = async ms => {
        const an = Engine.ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0; Engine.out.connect(an); const f = new Float32Array(2048); let hi = 0, all = 0; const iv = setInterval(() => { an.getFloatFrequencyData(f); const c = 5000 / (Engine.ctx.sampleRate / 4096); f.forEach((v, i) => { if (v > -150) { const p = 10 ** (v / 10); all += p; if (i > c) hi += p; } }); }, 40);
        const x = await rec(Engine.out, ms); clearInterval(iv); Engine.out.disconnect(an); let s = 0, pk = 0, flat = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; const a = Math.abs(x[i]); if (a > pk) pk = a; if (a > 0.999) flat++; } return { db: 10 * Math.log10(s / x.length + 1e-12), pk, over: flat / x.length, high: hi / (all || 1), n: x.length };
      };
      // pitch by autocorrelation, refined between samples
      window.pitch = x => { const sr = Engine.ctx.sampleRate, N = 4096, a = x.subarray(x.length >> 1, (x.length >> 1) + N * 2), lo = Math.floor(sr / 1000), top = Math.floor(sr / 50), c = []; let m = 0; for (let l = lo; l <= top; l++) { let s = 0, e = 0; for (let i = 0; i < N; i++) { s += a[i] * a[i + l]; e += a[i + l] ** 2; } c[l] = s / Math.sqrt(e + 1e-9); m = Math.max(m, c[l]); } let l = lo + 1; while (l < top && !(c[l] > 0.94 * m && c[l] >= c[l - 1] && c[l] >= c[l + 1])) l++; const d = (c[l - 1] - c[l + 1]) / (2 * (c[l - 1] - 2 * c[l] + c[l + 1])); return sr / (l + (Number.isFinite(d) ? d : 0)); };
    });
};

module.exports = { chromium, ears, open, instant, skip: !chromium && 'playwright is not installed' };
