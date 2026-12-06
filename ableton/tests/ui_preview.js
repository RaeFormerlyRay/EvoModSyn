// Render the rack jsui in Chromium through jsui_shim.js and save screenshots.
//   node ableton/tests/ui_preview.js [outdir]
// Exits non-zero on any script error. Also clicks a few controls.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const out = process.argv[2] || '/tmp/pm_ui';
fs.mkdirSync(out, { recursive: true });

(async () => {
  const ui = fs.readFileSync(path.join(ROOT, 'dist', 'rack_ui.js'), 'utf8');
  const shim = fs.readFileSync(path.join(__dirname, 'jsui_shim.js'), 'utf8');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 824 }, deviceScaleFactor: +(process.env.DPR || 1) });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<html><body style="margin:0;background:#000"><canvas id="c" width="1280" height="824"></canvas></body></html>');
  await page.addScriptTag({ content: shim });
  await page.evaluate(() => window.__makeMain(document.getElementById('c')));
  await page.addScriptTag({ content: ui + '\nwindow.__seqIndex = TYPES.findIndex(function (t) { return t.id === "seq"; });\nwindow.__ui = { paint: paint, set_buffers: set_buffers, onclick: onclick, ondrag: ondrag, onidle: onidle, initPatch: initPatch, restore: restore, stateList: stateList, mods: function(){return mods;}, cab: function(){return cab;}, scroll: function(){return scrollX;} };' });
  await page.evaluate(() => {
    window.__ui.set_buffers('ctl', 'mon');
    window.__ui.initPatch();
    // fake engine activity so LEDs, meters and the step cursor show
    const mon = window.__buffers.mon;
    for (let i = 0; i < 256; i++) mon[i] = (i % 3 === 0) ? 0.9 : 0.2;
    mon[256] = 0.5; mon[257] = 0.45; mon[259] = 12.5; mon[260] = 1;
    window.__ui.paint();
  });
  await page.screenshot({ path: path.join(out, 'rack.png') });
  // hover a knob and drag it, patch a new cable, add a module from the menu
  const info = await page.evaluate(() => {
    const ui = window.__ui;
    const m = ui.mods().find(mm => mm.type.id === 'voice');
    const k = m.L.knobs[6];
    const x = m.x + k[0], y = 42 + m.row * 386 + k[1];
    ui.onidle(x, y);
    ui.onclick(x, y, 1, 0, 0, 0, 0, 0);
    ui.ondrag(x, y - 40, 1, 0, 0, 0, 0, 0);
    ui.ondrag(x, y - 40, 0, 0, 0, 0, 0, 0);
    ui.onidle(x, y - 40);
    const cut = m.vals[6];
    // add a SEQUENCER through the menu
    ui.onclick(250, 16, 1, 0, 0, 0, 0, 0);
    ui.paint();
    return { cut, ctlCut: window.__buffers.ctl[m.slot * 64 + 6] };
  });
  await page.screenshot({ path: path.join(out, 'menu.png') });
  const added = await page.evaluate(() => {
    const ui = window.__ui;
    const before = ui.mods().length;
    // the SEQUENCER is the 5th entry of the menu
    ui.onclick(260, 34 + 2 + window.__seqIndex * 24 + 10, 1, 0, 0, 0, 0, 0);
    // patch Pulse 16TH -> Sequencer CLK by dragging between jacks
    const mods = ui.mods();
    const seq = mods.find(mm => mm.type.id === 'seq');
    const pu = mods.find(mm => mm.type.id === 'pulse');
    const p1 = pu.L.outs[1], p2 = seq.L.ins[0];
    const sx = ui.scroll();
    const x1 = pu.x - sx + p1[0], y1 = 42 + pu.row * 386 + p1[1];
    const x2 = seq.x - sx + p2[0], y2 = 42 + seq.row * 386 + p2[1];
    ui.onclick(x1, y1, 1, 0, 0, 0, 0, 0);
    ui.ondrag(x2, y2, 0, 0, 0, 0, 0, 0);
    ui.paint();
    const key = seq.slot * 8 + 0;
    return { before, after: mods.length, cable: ui.cab()[key], expect: pu.slot * 8 + 1, ctl: window.__buffers.ctl[2048 + key] };
  });
  await page.screenshot({ path: path.join(out, 'patched.png') });
  // state round trip
  const rt = await page.evaluate(() => {
    const ui = window.__ui;
    const s = ui.stateList();
    ui.restore.apply(null, s);
    const s2 = ui.stateList();
    return JSON.stringify(s) === JSON.stringify(s2);
  });
  console.log(JSON.stringify({ info, added, roundTrip: rt, errors }, null, 1));
  await browser.close();
  if (errors.length || !rt || added.cable !== added.expect || added.ctl !== added.expect + 1 || !(info.cut > 0.45)) process.exit(1);
})();
