// The rack window's plugin glue (web/host.js) in Chromium, with a stand-in
// for the plugin's native side: checks startup, knob writes, state saving,
// file loading and mouse handling.
//   node web_test.js <generated dir with rack_ui.js> [outdir]
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const GEN = process.argv[2];
const OUT = process.argv[3] || '/tmp/pm_web';
fs.mkdirSync(OUT, { recursive: true });
const WEB = path.join(__dirname, '..', 'web');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1088, height: 799 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // serve the page's files and the engine feed from a fake origin
  await page.route('http://pm.test/**', route => {
    const p = new URL(route.request().url()).pathname.replace(/^\//, '') || 'index.html';
    if (p === 'snap') {
      const b = Buffer.alloc(16 + 4 * (22528 + 9216));
      b.writeInt32LE(1 << 30, 0); b.writeInt32LE(22528, 4); b.writeInt32LE(9216, 8);
      return route.fulfill({ body: b, contentType: 'application/octet-stream' });
    }
    const f = p === 'rack_ui.js' ? path.join(GEN, p) : path.join(WEB, p);
    if (!fs.existsSync(f)) return route.fulfill({ status: 404 });
    route.fulfill({ body: fs.readFileSync(f), contentType: p.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8' });
  });
  // the plugin side: answers native function calls, records them
  await page.addInitScript(() => {
    const listeners = {};
    window.__calls = [];
    window.__JUCE__ = {
      initialisationData: { __juce__functions: [] },
      backend: {
        addEventListener(id, fn) { (listeners[id] = listeners[id] || []).push(fn); },
        emitEvent(id, payload) {
          if (id !== '__juce__invoke') return;
          window.__calls.push([payload.name].concat(payload.params));
          let res = null;
          if (payload.name === 'pm_ready') res = { state: '', standalone: true, freeRun: true, freeBpm: 124 };
          if (payload.name === 'pm_save') res = true;
          if (payload.name === 'pm_ask') res = '/tmp/picked.wav';
          if (payload.name === 'pm_open') res = JSON.stringify({ patchmind_rack: 1, state: PRESETS.find(p => p.name === 'Acid Line').state });
          if (payload.name === 'pm_load') {
            const k = payload.params[0];
            setTimeout(() => (listeners.pm_fileready || []).forEach(fn => fn({ k, ok: true, path: payload.params[1], n: 441000, ch: 2, sr: 44100 })), 20);
          }
          if (payload.name === 'pm_analyze') {
            res = { hop: 441, peaks: Array.from({ length: 400 }, (_, i) => Math.abs(Math.sin(i / 9))),
              env: Array.from({ length: 1000 }, (_, i) => (i % 50 === 0 ? 1 : 0.1)),
              lo: payload.params[3] ? Array.from({ length: 400 }, (_, i) => 0.5) : [], mi: payload.params[3] ? Array.from({ length: 400 }, () => 0.3) : [], hi: payload.params[3] ? Array.from({ length: 400 }, () => 0.2) : [] };
          }
          if (payload.name === 'pm_size') res = { n: Math.ceil(payload.params[1] * 48), sr: 48000 };
          setTimeout(() => (listeners.__juce__complete || []).forEach(fn => fn({ promiseId: payload.resultId, result: res })), 0);
        },
      },
    };
  });
  await page.goto('http://pm.test/');
  await page.waitForTimeout(1500);
  const r = {};
  r.boot = await page.evaluate(() => ({ mods: mods.length, transport: getComputedStyle(document.getElementById('transport')).display,
    pokes: __calls.filter(c => c[0] === 'pm_poke').length, ready: __calls.some(c => c[0] === 'pm_ready') }));
  await page.screenshot({ path: path.join(OUT, 'boot.png') });
  // PRESETS -> Marbles Garden (window pixels: the rack is scaled to 1088 wide)
  const s = 1088 / 1280;
  const b = await page.evaluate(() => { const x = BTNS.findIndex(q => q.id === 'presets'); return btnRects()[x]; });
  await page.mouse.click((b[0] + 5) * s, (b[1] + 5) * s);
  const pr = await page.evaluate(() => { const i = PRESETS.findIndex(p => p.name === 'Marbles Garden'); return presetRects()[i]; });
  await page.mouse.click((pr[0] + 10) * s, (pr[1] + 5) * s);
  await page.waitForTimeout(700);
  r.preset = await page.evaluate(() => {
    const st = __calls.filter(c => c[0] === 'pm_state').pop();
    return { mods: mods.length, savedMods: st ? JSON.parse(st[1])[1] : -1 };
  });
  // drag a knob: the value changes and reaches the plugin
  r.knob = await page.evaluate(() => {
    const m = mods.find(mm => mm.type.id === 'marbles'), k = m.L.knobs[0];
    return { x: m.x - scrollX + k[0], y: 42 + m.row * 444 + k[1], slot: m.slot, before: m.vals[0] };
  });
  await page.mouse.move(r.knob.x * s, r.knob.y * s);
  await page.mouse.down();
  await page.mouse.move(r.knob.x * s, (r.knob.y - 60) * s, { steps: 6 });
  await page.mouse.up();
  r.knob.after = await page.evaluate(() => mods.find(mm => mm.type.id === 'marbles').vals[0]);
  r.knob.sent = await page.evaluate((slot) => __calls.filter(c => c[0] === 'pm_poke' && c[2] === slot * 64).length, r.knob.slot);
  // add a SAMPLER and give it a file
  r.file = await page.evaluate(async () => {
    const m = addModule(TYPE_BY_ID.sampler);
    const k = fileIndex(m, 0);
    loadFile(k, '/tmp/break.wav');
    await new Promise(res => setTimeout(res, 300));
    return { k, info: fileInfo[k] && { state: fileInfo[k].state, bpm: fileInfo[k].bpm, peaks: fileInfo[k].peaks.length, sr: fileInfo[k].sr } };
  });
  // a CDJ deck gets the three-band waveform; REC grows its buffer
  r.cdj = await page.evaluate(async () => {
    const m = addModule(TYPE_BY_ID.cdj);
    const k = fileIndex(m, 0);
    loadFile(k, '/tmp/track.wav');
    await new Promise(res => setTimeout(res, 300));
    const inf = fileInfo[k];
    const before = fileBufs[k].framecount();
    m.vals[54] = 1;   // 16 bars: more than the 10 s file holds
    cdjRec(m, 0);
    await new Promise(res => setTimeout(res, 100));
    return { state: inf.state, bands: inf.bands ? inf.bands.n : 0, grew: fileBufs[k].framecount() > before && __calls.some(c => c[0] === 'pm_size') };
  });
  await page.screenshot({ path: path.join(OUT, 'cdj.png') });
  // SAVE, LOAD and a file dialog go through the plugin
  r.dialogs = await page.evaluate(async () => {
    toolbar('save');
    await new Promise(res => setTimeout(res, 100));
    const saved = __calls.filter(c => c[0] === 'pm_save').pop();
    toolbar('load');
    await new Promise(res => setTimeout(res, 100));
    const afterLoad = mods.map(m => m.type.id).join(',');
    addModule(TYPE_BY_ID.sampler);
    askFile(0);
    await new Promise(res => setTimeout(res, 300));
    return { saved: !!saved && JSON.parse(saved[1]).patchmind_rack === 1, afterLoad, asked: files[0] };
  });
  await page.screenshot({ path: path.join(OUT, 'after.png') });
  console.log(JSON.stringify(r, null, 1));
  console.log('errors: ' + JSON.stringify(errors));
  await browser.close();
  const ok = !errors.length && r.boot.ready && r.boot.mods === 9 && r.boot.pokes > 0 && r.boot.transport === 'flex'
    && r.preset.mods === 6 && r.preset.savedMods === 6 && r.knob.after > r.knob.before && r.knob.sent > 0
    && r.file.info && r.file.info.state === 'ready' && r.file.info.peaks === 400 && r.file.info.bpm > 0
    && r.cdj.state === 'ready' && r.cdj.bands === 400 && r.cdj.grew
    && r.dialogs.saved && r.dialogs.asked === '/tmp/picked.wav' && r.dialogs.afterLoad.indexOf('voice') >= 0;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
