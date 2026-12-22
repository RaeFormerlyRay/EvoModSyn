// CDJ Deck tests: analyse synthetic tracks (known tempo, grid and key), then check sync, loops, rolls and REC in the
// real page. Run with: node --test tests/   (skipped when Playwright is not installed)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http'), fs = require('fs'), path = require('path');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };

test('cdj', { skip: !chromium && 'playwright is not installed' }, async t => {
  const srv = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT)) { r.statusCode = 403; return r.end(); }
    fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); });
  });
  await new Promise(res => srv.listen(0, res));
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${srv.address().port}/`);
  await page.waitForFunction(() => typeof CDJ !== 'undefined' && typeof AI !== 'undefined', null, { timeout: 20000 });
  // a test track: a kick on every beat from `off` seconds, off-beat hats, a triangle-wave chord and a sine bass per bar
  await page.evaluate(() => {
    window.mkTrack = async (bpm, dur, roots, minor, off) => {
      const sr = 44100, oc = new OfflineAudioContext(2, dur * sr, sr), bl = 60 / bpm, bar = 4 * bl;
      for (let t = off; t < dur; t += bl) { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(oc.destination); o.start(t); o.stop(t + 0.35); }
      let k = 0;
      for (let t = off; t < dur; t += bar, k++) {
        const r = roots[k % roots.length];
        for (const n of [r, r + (minor ? 3 : 4), r + 7, r + 12]) { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((n - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + 0.05); g.gain.setValueAtTime(0.08, t + bar - 0.1); g.gain.linearRampToValueAtTime(0, t + bar); o.connect(g); g.connect(oc.destination); o.start(t); o.stop(t + bar); }
        const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 440 * 2 ** ((r - 93) / 12); g.gain.value = 0.2; o.connect(g); g.connect(oc.destination); o.start(t); o.stop(t + bar - 0.05);
      }
      return oc.startRendering();
    };
  });
  try {
    await t.test('analysis finds tempo, beatgrid and key', async () => {
      const r = await page.evaluate(async () => {
        const a = await CDJ.addBuffer(await mkTrack(124, 30, [57, 62, 64, 57], true, 0.3), 'Am 124', { user: true });
        const b = await CDJ.addBuffer(await mkTrack(128, 30, [55, 60, 62, 55], false, 0.1), 'G 128', { user: true });
        return [a, b].map(x => ({ bpm: x.bpm, fb: x.fb, key: CDJ.keyName(x.pc, x.minor), cam: CDJ.camelot(x.pc, x.minor) }));
      });
      assert.equal(r[0].bpm, 124); assert.ok(Math.abs(r[0].fb - 0.3) < 0.02, 'grid A at 0.3 s: ' + r[0].fb); assert.equal(r[0].key, 'Am'); assert.equal(r[0].cam, '8A');
      assert.equal(r[1].bpm, 128); assert.ok(Math.abs(r[1].fb - 0.1) < 0.02, 'grid B at 0.1 s: ' + r[1].fb); assert.equal(r[1].key, 'G'); assert.equal(r[1].cam, '9B');
    });
    await t.test('sync matches tempo and bar, loops wrap, rolls slip, LEAD moves the rack', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine, wait = ms => new Promise(res => setTimeout(res, ms)); UI.createModule('CDJ', { id: 'cdj' });
        const m = E.mods.cdj, D = m.decks, ph = () => D.map(d => ((m.ops.beatOf(d, m.posAt(d, E.ctx.currentTime)) % 4) + 4) % 4);
        m.djOp(0, 'load', CDJ.lib[0].id); m.djOp(1, 'load', CDJ.lib[1].id);
        m.djOp(0, 'play'); await wait(1200); m.djOp(1, 'sync', true); m.djOp(1, 'play'); await wait(1500);
        const sync = { ph: ph(), bpmB: m.ops.bpmNow(D[1]), info: m.deckInfo() };
        m.djOp(0, 'loop', 2); await wait(1800); const lp = D[0].loop, inLoop = m.posAt(D[0], E.ctx.currentTime); m.djOp(0, 'loopoff');
        m.djOp(0, 'roll', 0.25); await wait(700); const want = m.posAt(D[0], E.ctx.currentTime + 0.01, D[0].roll.slip, null); m.djOp(0, 'unroll'); const got = m.posAt(D[0], E.ctx.currentTime + 0.01);
        m.params.clock.setNorm(1); E.start(); await wait(2500); const rb = (E.step - (E.nextTime - E.ctx.currentTime) / E.sixteenth()) / 4;
        const lead = { bpm: E.bpm, diff: ((rb - m.ops.beatOf(D[0], m.posAt(D[0], E.ctx.currentTime))) % 1 + 1.5) % 1 - 0.5 };
        let clk = 0; m.outs.CLK.targets.push({ handler: () => clk++ }); await wait(1000);
        E.stop(); m.djOp(0, 'stop'); m.djOp(1, 'stop');
        return { sync, lp, inLoop, want, got, lead, clk };
      });
      assert.ok(Math.abs(r.sync.ph[0] - r.sync.ph[1]) < 0.03, 'decks on the same beat of the bar: ' + r.sync.ph);
      assert.ok(Math.abs(r.sync.bpmB - 124) < 0.01, 'deck B plays at deck A\'s tempo');
      assert.equal(r.sync.info.key, 'Am'); assert.equal(r.sync.info.deck, 'A');
      assert.ok(r.inLoop >= r.lp.s && r.inLoop < r.lp.e, 'the playhead stays inside the loop');
      assert.ok(Math.abs(r.want - r.got) < 0.02, `roll slips back into place (${r.want} vs ${r.got})`);
      assert.equal(r.lead.bpm, 124, 'LEAD sets the rack tempo'); assert.ok(Math.abs(r.lead.diff) < 0.05, 'the rack grid follows the track: ' + r.lead.diff);
      assert.ok(r.clk >= 6 && r.clk <= 10, 'CLK sends 16ths at 124 BPM (about 8 a second): ' + r.clk);
    });
    await t.test('REC samples the rack onto a deck with a known grid', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine, m = E.mods.cdj; E.start(); m.djOp(1, 'rec', 1);
        const t0 = performance.now(); while (m.decks[1].rec || m.decks[1].track?.user) { await new Promise(res => setTimeout(res, 200)); if (performance.now() - t0 > 8000) break; }
        await new Promise(res => setTimeout(res, 800)); E.stop();
        const d = m.decks[1]; return { name: d.track?.name, bpm: d.track?.bpm, loop: d.loop && d.loop.e - d.loop.s };
      });
      assert.match(r.name, /^Rack take/); assert.equal(r.bpm, 124); assert.ok(Math.abs(r.loop - 4 * 60 / 124) < 0.01, 'one-bar loop: ' + JSON.stringify(r));
    });
    await t.test('Speed knob: faster, stop, backwards; sample rate, bits, wow and drive keep sound flowing', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine, m = E.mods.cdj, d = m.decks[0], wait = ms => new Promise(res => setTimeout(res, ms)), pos = () => m.posAt(d, E.ctx.currentTime);
        m.params.clock.setNorm(0); m.djOp(0, 'load', CDJ.lib[0].id); d.sync = false; m.djOp(0, 'start'); await wait(300);
        const rate = async () => { const a = pos(); await wait(500); return (pos() - a) / 0.5; };
        const out = {};
        m.params.spdA.setNorm(0.625); out.fast = await rate(); // +0.25 of range 2: 3^0.25 = ×1.32
        m.params.spdA.setNorm(0.25); out.stop = await rate();    // -0.5 × 2 = 0
        m.params.spdA.setNorm(0); out.back = await rate();       // -1 × 2 = ×-1
        m.params.sprA.setNorm(0.3); out.narrow = await rate();   // range ~0.28: still forwards
        m.params.sprA.setNorm(1); m.params.spdA.setNorm(0.75); out.wide = await rate(); // range 16: 17^0.5 = ×4.12
        m.params.sprA.setNorm(Math.log(40) / Math.log(320)); m.params.spdA.setNorm(0.5); out.normal = await rate();
        out.worklet = await new Promise(res => { const t0 = performance.now(); (function w() { if (d.cr.out.numberOfInputs && performance.now() - t0 > 400) res(true); else setTimeout(w, 50); })(); });
        m.params.srateA.setNorm(0.3); m.params.bitsA.setNorm(0.3); m.params.wowA.setNorm(0.5); m.params.driveA.setNorm(0.5); await wait(400);
        const buf = new Float32Array(d.an.fftSize); d.an.getFloatTimeDomainData(buf); out.peak = Math.max(...buf.map(Math.abs));
        const an2 = E.ctx.createAnalyser(); an2.fftSize = 2048; d.cr.out.connect(an2); await wait(200); const b2 = new Float32Array(2048); an2.getFloatTimeDomainData(b2); d.cr.out.disconnect(an2); out.distinct = new Set(Array.from(b2, x => Math.round(x * 1e5))).size;
        out.labels = ['spdA', 'sprA', 'srateA', 'bitsA'].map(k => m.params[k].display());
        ['srateA', 'bitsA', 'wowA', 'driveA'].forEach(k => m.params[k].setNorm(m.params[k].defN)); m.djOp(0, 'stop');
        return out;
      });
      assert.ok(Math.abs(r.fast - Math.pow(3, 0.25)) < 0.05, 'speed ×1.32: ' + r.fast);
      assert.ok(Math.abs(r.wide - Math.sqrt(17)) < 0.15, 'wide range reaches ×4 at three quarters: ' + r.wide);
      assert.ok(Math.abs(r.stop) < 0.02, 'stopped: ' + r.stop);
      assert.ok(Math.abs(r.back + 1) < 0.05, 'backwards at normal speed: ' + r.back);
      assert.ok(r.narrow > 0.3, 'a narrow range never reaches reverse: ' + r.narrow);
      assert.ok(Math.abs(r.normal - 1) < 0.03, 'centre is normal speed: ' + r.normal);
      assert.ok(r.peak > 0.01, 'crushed, warped, driven deck still sounds: ' + r.peak);
      assert.ok(r.distinct < 64, 'reduced bits and sample rate hold few distinct levels: ' + r.distinct);
    });
    await t.test('AI moves are wired in', async () => {
      const r = await page.evaluate(() => ({ moves: Object.keys(AI.moves).filter(n => n.startsWith('dj ') || n === 'add cdj decks'), on: AI.moves['dj loop roll'].ok() ? 1 : 0 }));
      assert.ok(r.moves.length >= 12, 'DJ moves in the performer: ' + r.moves.length);
    });
    await t.test('no console errors', () => { assert.deepEqual(errors, []); });
  } finally {
    await browser.close(); srv.close();
  }
});
