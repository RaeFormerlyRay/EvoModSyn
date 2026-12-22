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
  const page = await browser.newPage({ viewport: { width: 1280, height: 940 }, deviceScaleFactor: +(process.env.DPR || 1) });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setContent('<html><body style="margin:0;background:#000"><canvas id="c" width="1280" height="940"></canvas></body></html>');
  await page.addScriptTag({ content: shim });
  await page.evaluate(() => window.__makeMain(document.getElementById('c')));
  await page.addScriptTag({ content: ui + '\nwindow.__seqIndex = TYPES.findIndex(function (t) { return t.id === "seq"; });\nwindow.__cat = CAT; window.__ui = { clear: function () { toolbar("clear"); }, types: function () { return TYPES; }, add: function (id) { return addModule(TYPE_BY_ID[id]); }, setScroll: function (v) { scrollX = Math.max(0, Math.min(Math.max(0, totalWidth() - W), v)); }, poll: function () { pollTask.fn.call(this); }, paint: paint, set_buffers: set_buffers, onclick: onclick, ondrag: ondrag, onidle: onidle, initPatch: initPatch, restore: restore, stateList: stateList, mods: function(){return mods;}, cab: function(){return cab;}, scroll: function(){return scrollX;}, btns: function(){ return BTNS.map(function(b,i){ return {id:b.id, r:btnRects()[i]}; }); }, presetRects: function(){ return presetRects(); }, menuRects: function(){ return menuRects(); }, presets: function(){ return PRESETS; }, fileready: fileready, loadFile: loadFile, fileInfo: function(){ return fileInfo; }, drawStart: drawStart, drawAdd: drawAdd, drawEnd: drawEnd };' });
  await page.evaluate(() => {
    // five file buffers: an 8 s, 120 BPM kick-and-chord loop at 44.1 kHz
    for (let k = 0; k < 5; k++) {
      const n = 44100 * 8, a = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / 44100, tb = t % 0.5, e = Math.exp(-tb * 18);
        a[i] = 0.7 * e * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-tb * 40)) * tb) + 0.12 * Math.sin(2 * Math.PI * (220 + k * 30) * t) * (0.6 + 0.4 * Math.sin(t * 1.3));
      }
      window.__buffers['f' + k] = a;
    }
    window.__ui.set_buffers('ctl', 'mon', 'f0', 'f1', 'f2', 'f3', 'f4');
    window.__ui.initPatch();
    // fake engine activity so LEDs, meters and the step cursor show
    const mon = window.__buffers.mon;
    const C = window.__cat;
    for (let i = 0; i < 1024; i++) { mon[i] = Math.sin(i * 0.7) * 0.8; mon[1024 + i] = (i % 3 === 0) ? 0.9 : 0.2; }
    mon[C.MON_G] = 0.5; mon[C.MON_G + 1] = 0.45; mon[C.MON_G + 3] = 12.5; mon[C.MON_G + 4] = 1; mon[C.MON_G + 5] = 122; mon[C.MON_G + 6] = 40;
    window.__ui.mods().forEach(function (m) {
      const b = C.DISP + m.slot * 128;
      for (let i = 0; i < 64; i++) mon[b + i] = Math.sin(i / 64 * Math.PI * 4) * 0.7 + (m.type.id === 'drums' ? Math.sin(i * 1.7) * 0.2 : 0);
      for (let i = 64; i < 128; i++) mon[b + i] = 0;
    });
    const set = function (id, vals) { const m = window.__ui.mods().find(mm => mm.type.id === id); if (m) Object.keys(vals).forEach(k => { mon[C.DISP + m.slot * 128 + (+k)] = vals[k]; }); };
    set('midicv', { 64: -0.25, 65: 1, 66: 0.8, 67: 0.1, 68: 0.4, 70: 57, 79: 2, 80: 57, 81: 64 });
    set('voice', { 64: 0.7, 65: 2, 66: 1800, 67: 1, 68: 0.8, 69: -0.25, 71: 120, 72: 1 });
    set('contour', { 64: 0.5, 65: 3, 67: 200, 69: 0.6 });
    set('swarm', { 64: 0.5, 66: -0.2, 68: 0.3, 69: 0.1, 72: 0.3, 73: 1.2 });
    set('pulse', { 64: 0.4, 65: 11, 66: 1, 67: 122 });
    set('drums', { 64: 0.8, 65: 0.4, 67: 0.6, 72: 1, 74: 2, 80: 0 });
    set('mixdesk', { 64: 0.5, 65: 0.3, 70: 0.6, 71: 0.55, 72: 0.2, 73: 0.1, 74: 0.75, 75: 0.4 });
    set('monitor', {});
    for (let f = 0; f < 40; f++) window.__ui.poll();
    window.__ui.paint();
  });
  await page.screenshot({ path: path.join(out, 'rack.png') });
  // hover a knob and drag it, patch a new cable, add a module from the menu
  const info = await page.evaluate(() => {
    const ui = window.__ui;
    const m = ui.mods().find(mm => mm.type.id === 'voice');
    const k = m.L.knobs[6];
    const x = m.x + k[0], y = 42 + m.row * 444 + k[1];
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
    const mr = ui.menuRects()[window.__seqIndex];
    ui.onclick(mr[0] + 10, mr[1] + 5, 1, 0, 0, 0, 0, 0);
    // patch Pulse 16TH -> Sequencer CLK by dragging between jacks
    const mods = ui.mods();
    const seq = mods.find(mm => mm.type.id === 'seq');
    const pu = mods.find(mm => mm.type.id === 'pulse');
    const p1 = pu.L.outs[1], p2 = seq.L.ins[0];
    const sx = ui.scroll();
    const x1 = pu.x - sx + p1[0], y1 = 42 + pu.row * 444 + p1[1];
    const x2 = seq.x - sx + p2[0], y2 = 42 + seq.row * 444 + p2[1];
    ui.onclick(x1, y1, 1, 0, 0, 0, 0, 0);
    ui.ondrag(x2, y2, 0, 0, 0, 0, 0, 0);
    ui.paint();
    const key = seq.slot * 8 + 0;
    return { before, after: mods.length, cable: ui.cab()[key], expect: pu.slot * 8 + 1, ctl: window.__buffers.ctl[window.__cat.CAB + key] };
  });
  await page.screenshot({ path: path.join(out, 'patched.png') });
  // patch the other way: from an empty input (Sequencer RESET) onto an output (Pulse BAR)
  const reverse = await page.evaluate(() => {
    const ui = window.__ui, mods = ui.mods(), sx = ui.scroll();
    const seq = mods.find(mm => mm.type.id === 'seq'), pu = mods.find(mm => mm.type.id === 'pulse');
    const pi = seq.L.ins[1], po = pu.L.outs[4];
    ui.onclick(seq.x - sx + pi[0], 42 + seq.row * 444 + pi[1], 1, 0, 0, 0, 0, 0);
    ui.ondrag(pu.x - sx + po[0], 42 + pu.row * 444 + po[1], 0, 0, 0, 0, 0, 0);
    return ui.cab()[seq.slot * 8 + 1] === pu.slot * 8 + 4;
  });
  // state round trip
  const rt = await page.evaluate(() => {
    const ui = window.__ui;
    const s = ui.stateList();
    ui.restore.apply(null, s);
    const s2 = ui.stateList();
    return JSON.stringify(s) === JSON.stringify(s2);
  });
  // the PRESETS menu, then load one preset
  const pre = await page.evaluate(() => {
    const ui = window.__ui;
    const b = ui.btns().find(bb => bb.id === 'presets').r;
    ui.onclick(b[0] + 5, b[1] + 5, 1, 0, 0, 0, 0, 0);
    ui.paint();
    return { n: ui.presets().length, rects: ui.presetRects().length };
  });
  await page.screenshot({ path: path.join(out, 'presets.png') });
  const loaded = await page.evaluate(() => {
    const ui = window.__ui;
    const i = ui.presets().findIndex(p => p.name === 'Glacier Field');
    const r = ui.presetRects()[i];
    ui.onclick(r[0] + 10, r[1] + 5, 1, 0, 0, 0, 0, 0);
    for (let f = 0; f < 10; f++) ui.poll();
    ui.paint();
    return { mods: ui.mods().map(m => m.type.id), cables: Object.keys(ui.cab()).length };
  });
  await page.screenshot({ path: path.join(out, 'preset_loaded.png') });
  // a rack of every module type, with fake engine data, in pages of screenshots
  const pages = await page.evaluate(() => {
    const ui = window.__ui, C = window.__cat, mon = window.__buffers.mon;
    ui.clear();
    const T = ui.types();
    T.forEach(function (t) { ui.add(t.id); });
    let tick = 0;
    window.__fake = function () {
      tick++;
      ui.mods().forEach(function (m, j) {
        const b = C.DISP + m.slot * 128;
        for (let i = 0; i < 64; i++) mon[b + i] = Math.sin(i / 64 * Math.PI * 4 + j) * 0.6;
        for (let i = 64; i < 128; i++) mon[b + i] = 0.5 + 0.45 * Math.sin(tick * 0.2 + i * 0.7 + j);
        mon[b + 64] = (m.type.id === 'attract') ? tick * 3 : mon[b + 64];
        if (m.type.id === 'workout' || m.type.id === 'drums' || m.type.id === 'miditrig') for (let i = 0; i < 8; i++) mon[b + 64 + i] = Math.floor(tick / (i + 1));
        if (m.type.id === 'count') { mon[b + 64] = tick % 5; mon[b + 65] = 5; }
        if (m.type.id === 'entropy') { mon[b + 80] = 8; mon[b + 82] = tick; mon[b + 81] = 1; }
        if (m.type.id === 'marbles') { mon[b + 64] = tick; mon[b + 69] = 8; mon[b + 70] = tick % 8; }
        if (m.type.id === 'timing') { mon[b + 67] = 4; mon[b + 68] = 1; mon[b + 66] = tick % 4; }
        if (m.type.id === 'slope') { mon[b + 64] = (tick * 0.05) % 2; mon[b + 66] = 1; mon[b + 67] = 0.3; mon[b + 68] = 0.6; }
        if (m.type.id === 'build') { mon[b + 64] = (tick * 0.01) % 1; mon[b + 66] = 1; mon[b + 67] = 4; mon[b + 68] = 2.5; }
        if (m.type.id === 'perf') { mon[b + 66] = tick % 16; mon[b + 67] = (tick >> 1) % 16; }
        const id = m.type.id;
        if (id === 'titan') { mon[b + 65] = 400 + 300 * Math.sin(tick * 0.3); mon[b + 70] = -1; mon[b + 64] = Math.sin(tick * 0.5); }
        if (id === 'vcfq') { mon[b + 64] = 900; mon[b + 65] = 5; mon[b + 66] = m.i % 4; }
        if (id === 'geiger') { mon[b + 64] = 300; mon[b + 65] = Math.floor(tick * 1.7); }
        if (id === 'bodies') { mon[b + 64] = 1; mon[b + 65] = Math.floor(tick / 8); for (let i = 0; i < 6; i++) mon[b + 80 + i] = 0.3 / (i + 1); }
        if (id === 'facet') { mon[b + 70] = m.i ? 3 : 1; mon[b + 65] = 2; mon[b + 71] = 100; mon[b + 64] = 0.7; mon[b + 66] = 0.6; mon[b + 68] = 0; mon[b + 67] = 1; }
        if (id === 'helix') { mon[b + 68] = 8; mon[b + 64] = tick % 8; mon[b + 67] = 0.8; }
        if (id === 'reel') { mon[b + 65] = 3.2; mon[b + 66] = 8; mon[b + 67] = 1; mon[b + 68] = 8 * Math.sin(tick * 0.2); mon[b + 70] = 0; }
        if (id === 'mantle') { [0, 4, 7, 11].forEach((v, i) => { mon[b + 64 + i] = v - 12; }); mon[b + 74] = 1; }
        if (id === 'halls') { for (let i = 0; i < 8; i++) mon[b + 80 + i] = 0.1 * (1 + Math.sin(tick * 0.3 + i)); }
        if (id === 'echoes') { mon[b + 64] = 0.375; mon[b + 67] = 0.8; }
        if (id === 'ensemble') { mon[b + 64] = (tick * 0.02) % 1; mon[b + 65] = 14; }
        if (id === 'phaser') { mon[b + 64] = 600 + 400 * Math.sin(tick * 0.2); mon[b + 65] = 900; mon[b + 66] = 8; mon[b + 67] = 1.5; }
        if (id === 'heat') { mon[b + 66] = 8; }
        if (id === 'bode') { mon[b + 64] = 60; mon[b + 65] = (tick * 0.05) % 1; }
        if (id === 'sympathy') { for (let i = 0; i < 6; i++) { mon[b + 80 + i] = 0.1; mon[b + 88 + i] = [0, 4, 7, 12, 16, 19][i] - 12; } }
        if (id === 'vowel') { mon[b + 64] = 1.4; mon[b + 65] = 1; }
        if (id === 'pump') { mon[b + 70] = 0.5; mon[b + 66] = (tick * 0.03) % 0.5; mon[b + 64] = 0.6; mon[b + 65] = 0.8; }
        if (id === 'stutter') { mon[b + 64] = 1; mon[b + 65] = 0.4; mon[b + 66] = 0.125; }
        if (id === 'prism') { mon[b + 64] = 7; mon[b + 65] = -5; }
        if (id === 'cassette') { mon[b + 64] = 6 + 2 * Math.sin(tick * 0.3); mon[b + 65] = 1; }
        if (id === 'horizon') { mon[b + 68] = 0.2 * Math.sin(tick * 0.31); mon[b + 69] = 0.2 * Math.cos(tick * 0.17); mon[b + 70] = 0.9; }
        if (id === 'twin') { mon[b + 64] = 700; mon[b + 65] = 1600; mon[b + 66] = 0.6; mon[b + 67] = 0; }
        if (id === 'prime') { mon[b + 64] = tick % 16; }
        if (id === 'terrain') { mon[b + 64] = tick % 16; }
        if (id === 'tumbler') { mon[b + 64] = tick; mon[b + 65] = (tick * 3) % 8; mon[b + 66] = tick % 2; mon[b + 68] = 1; mon[b + 69] = 3; mon[b + 70] = 5; }
        if (id === 'weave') { mon[b + 64] = tick % 6; mon[b + 65] = 5 - tick % 6; mon[b + 66] = 1; mon[b + 67] = tick % 2; mon[b + 68] = 6; mon[b + 69] = 6; }
        if (id === 'grains') { for (let i = 0; i < 8; i++) { mon[b + 80 + i] = (i * 0.11 + tick * 0.01) % 0.7; mon[b + 88 + i] = Math.abs(Math.sin(tick * 0.3 + i)); mon[b + 96 + i] = (i % 4) / 3; } mon[b + 64] = 6; }
        if (id === 'glacier') { mon[b + 64] = 0; mon[b + 65] = (tick * 0.003) % 1; mon[b + 66] = 4; mon[b + 67] = 0.12; for (let i = 0; i < 4; i++) { mon[b + 80 + i] = ((tick * 0.003) % 1) + i * 0.03; mon[b + 84 + i] = Math.abs(Math.sin(tick * 0.1 + i)); } }
        if (id === 'lattice') { for (let i = 0; i < 8; i++) mon[b + 64 + i] = 0.3; }
        if (id === 'cipher') { for (let i = 0; i < 12; i++) mon[b + 80 + i] = 0.05 * Math.abs(Math.sin(tick * 0.2 + i)); mon[b + 64] = 0; }
        if (id === 'lpg') { mon[b + 66] = Math.floor(tick / 6); mon[b + 67] = Math.floor(tick / 9); }
      });
    };
    for (let f = 0; f < 60; f++) { window.__fake(); ui.poll(); }
    return ui.mods().length;
  });
  // load the five file buffers into the file modules of the every-module rack and analyse them
  const fileRes = await page.evaluate(async () => {
    const ui = window.__ui;
    const names = ['Break 120.wav', 'Keys loop.aif', 'Deck A - Track.mp3', 'Deck B - Other track.wav', 'Tape take.wav'];
    for (let k = 0; k < 5; k++) { ui.loadFile(k, '/Users/me/' + names[k]); ui.fileready(k); }
    await new Promise(r => setTimeout(r, 1500));
    const fi = ui.fileInfo();
    return Object.keys(fi).map(k => [fi[k].name, fi[k].state, fi[k].bpm, Math.round(fi[k].beat * 1000) / 1000, fi[k].peaks.length]);
  });
  console.log(JSON.stringify(fileRes));
  const shots = [];
  // REAL=file.json: monitor snapshots from tests/real_mon.js (the gen code run
  // in the simulator) instead of made-up display data
  const real = process.env.REAL ? JSON.parse(fs.readFileSync(process.env.REAL, 'utf8')) : null;
  if (real) await page.evaluate((snaps) => { window.__snaps = snaps; }, real);
  for (let pg = 0; pg < 9; pg++) {
    const more = await page.evaluate((pg) => {
      const ui = window.__ui; ui.setScroll(pg * 1240);
      if (window.__snaps) {
        const mon = window.__buffers.mon;
        window.__snaps.forEach(function (sn) { for (let i = 0; i < sn.length; i++) mon[i] = sn[i]; ui.poll(); });
      } else { window.__fake(); ui.poll(); }
      ui.paint(); return ui.scroll() >= pg * 1240 - 1; }, pg);
    if (!more && pg > 0) break;
    const f = path.join(out, 'all' + pg + '.png');
    await page.screenshot({ path: f });
    shots.push(f);
  }
  // CDJ DECKS on its own: click to seek, hot cues, a cable snapped to a knob centre, Ctrl-drag range, right-click removal
  const cdj = await page.evaluate(async () => {
    const ui = window.__ui, C = window.__cat, ctl = window.__buffers.ctl, mon = window.__buffers.mon;
    ui.clear();
    const m = ui.add('cdj'), sw = ui.add('swarm');
    ui.setScroll(0);
    ui.loadFile(2, '/Users/me/Deck A - Track.mp3'); ui.fileready(2);
    ui.loadFile(3, '/Users/me/Deck B - Other.wav'); ui.fileready(3);
    await new Promise(r => setTimeout(r, 2500));
    const b = C.DISP + m.slot * 128;
    for (let i = 64; i < 128; i++) mon[b + i] = 0;
    const n = 44100 * 8;
    [[64, 0.31, 1, 1.02, 122.4, 9.3, n, 1, 0.25, 0.3125, 0, 0.6, 0, 0, 0, 0, 4], [80, 0.62, 1, 0.98, 122.4, 19.7, n, 0, 0, 0, 0, 0.4, 0, 0, 0, 0, 4]].forEach(function (r) {
      for (let i = 1; i < r.length; i++) mon[b + r[0] + i - 1] = r[i];
    });
    mon[b + 96] = 0.35; mon[b + 97] = 0.5; mon[b + 98] = 0.45; mon[b + 100] = 0;
    for (let f = 0; f < 5; f++) ui.poll();
    const y0 = 42 + m.row * 444, x0 = m.x;
    // a CV cable from SWARM onto SPEED A: plugs into the knob centre
    const so = sw.L.outs[0], kp = m.L.knobs[8];
    ui.onclick(sw.x + so[0], 42 + sw.row * 444 + so[1], 1, 0, 0, 0, 0, 0);
    ui.ondrag(x0 + kp[0] + 3, y0 + kp[1] - 2, 0, 0, 0, 0, 0, 0);
    // Ctrl-drag the knob: the range
    ui.onclick(x0 + kp[0], y0 + kp[1], 1, 0, 0, 0, 0, 1);
    ui.ondrag(x0 + kp[0], y0 + kp[1] - 30, 1, 0, 0, 0, 0, 1);
    ui.ondrag(x0 + kp[0], y0 + kp[1] - 30, 0, 0, 0, 0, 0, 1);
    const st = ui.stateList();
    ui.poll(); ui.paint();
    const res = { files: [ui.fileInfo()[2].state, ui.fileInfo()[2].bands ? ui.fileInfo()[2].bands.n : 0, ui.fileInfo()[3].bpm] };
    // click the middle of deck A's overview
    ui.onclick(x0 + 8 + 4 + 198, y0 + 48 + 62, 1, 0, 0, 0, 0, 0);
    res.seek = [ctl[C.CDJC + 1] * 64, ctl[C.CDJC + 2]];
    // hot cue 5 on deck B
    const hb = m.L.cbtns.find(bb => bb.dk === 1 && bb.act === 'hot' && bb.n === 4);
    ui.onclick(x0 + hb.x + 5, y0 + hb.y + 5, 1, 0, 0, 0, 0, 0);
    res.hot = [ctl[C.CDJC + 17] * 64, Math.round(ctl[C.CDJC + 18] * 64)];
    // the PLAY switch of deck A flips its param
    const pk = m.L.knobs[0];
    ui.onclick(x0 + pk[0], y0 + pk[1], 1, 0, 0, 0, 0, 0);
    res.play = ctl[m.slot * 64];
    window.__cdjRoutes = st;
    res.depth = window.__buffers.ctl[C.MOD + 2];
    return res;
  });
  await page.screenshot({ path: path.join(out, 'cdj.png') });
  const cdj2 = await page.evaluate(() => {
    const ui = window.__ui, C = window.__cat;
    const m = ui.mods().find(mm => mm.type.id === 'cdj'), sw = ui.mods().find(mm => mm.type.id === 'swarm');
    const y0 = 42 + m.row * 444;
    // right-click SWARM's output: the newest cable from it (the knob modulation) goes
    const so = sw.L.outs[0];
    const before = window.__buffers.ctl[C.MOD + 1];
    ui.onclick(sw.x + so[0], 42 + sw.row * 444 + so[1], 1, 0, 0, 0, 0, 1);
    return { before: before, after: window.__buffers.ctl[C.MOD + 1] };
  });
  console.log(JSON.stringify({ cdj, cdj2 }));
  console.log(JSON.stringify({ reverse, pre, loaded, info, added, roundTrip: rt, pages, shots, errors }, null, 1));
  await browser.close();
  if (errors.length || cdj.seek[0] !== 2 || Math.abs(cdj.seek[1] - 0.5) > 0.02 || cdj.hot[0] !== 3 || cdj.hot[1] !== 4 || cdj.play !== 1 || !(cdj2.before > 0) || cdj2.after !== 0 || !reverse || !rt || added.cable !== added.expect || added.ctl !== added.expect + 1 || !(info.cut > 0.45)) process.exit(1);
})();
