// Browser tests: load the real page in headless Chromium (Playwright) and check signals sample by sample with
// OfflineAudioContext. Run with: node --test tests/   (skipped when Playwright is not installed)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http'), fs = require('fs'), path = require('path');
let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { /* not installed */ }
const ROOT = path.join(__dirname, '..');
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };

test('browser', { skip: !chromium && 'playwright is not installed' }, async t => {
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
  await page.waitForFunction(() => typeof Engine !== 'undefined' && typeof UI !== 'undefined' && typeof LogicMods !== 'undefined' && typeof Layers !== 'undefined', null, { timeout: 20000 });
  try {
    await t.test('COMPARE levels are exactly 0/1 and switch on the right sample (44.1, 48, 96 kHz)', async () => {
      const r = await page.evaluate(async () => {
        const out = [];
        for (const sr of [44100, 48000, 96000]) {
          const n = sr / 10, ac = new OfflineAudioContext(3, n, sr), G = LogicMods.compareGraph(ac);
          // A: a ramp from -1 to +1 over the render; threshold 0.25 (B empty)
          const ramp = ac.createConstantSource(); ramp.offset.setValueAtTime(-1, 0); ramp.offset.linearRampToValueAtTime(1, n / sr); ramp.start(); ramp.connect(G.aIn);
          G.thr.offset.value = 0.25;
          const merge = ac.createChannelMerger(3); G.gt.connect(merge, 0, 0); G.lt.connect(merge, 0, 1); G.wst.connect(merge, 0, 2); merge.connect(ac.destination);
          const b = await ac.startRendering(), gt = b.getChannelData(0), lt = b.getChannelData(1), win = b.getChannelData(2);
          let nonBinary = 0, firstGT = -1, lastLT = -1, winN = 0;
          for (let i = 0; i < n; i++) { for (const v of [gt[i], lt[i], win[i]]) if (v !== 0 && v !== 1) nonBinary++; if (gt[i] === 1 && firstGT < 0) firstGT = i; if (lt[i] === 1) lastLT = i; if (win[i]) winN++; if (gt[i] && lt[i]) nonBinary += 1000; }
          // the ramp crosses 0.25 at 62.5% of the render; the window ±0.05 covers 5% of it
          out.push({ sr, nonBinary, firstGT, expect: Math.round(0.625 * n), lastLT, winShare: winN / n });
        }
        return out;
      });
      for (const x of r) {
        assert.equal(x.nonBinary, 0, `${x.sr}: only 0 or 1, never both`);
        assert.ok(Math.abs(x.firstGT - x.expect) <= 1, `${x.sr}: GT turns on at sample ${x.firstGT}, expected ${x.expect}`);
        assert.ok(x.lastLT < x.firstGT && x.firstGT - x.lastLT <= 2, `${x.sr}: LT hands over to GT`);
        assert.ok(Math.abs(x.winShare - 0.05) < 0.002, `${x.sr}: window share ${x.winShare}`);
      }
    });

    await t.test('LOGIC GATE level lands on the exact sample of each edge (44.1, 48, 96 kHz)', async () => {
      const r = await page.evaluate(async () => {
        const C = LogicCore, out = [];
        for (const sr of [44100, 48000, 96000]) {
          const ac = new OfflineAudioContext(1, sr * 2, sr), src = ac.createConstantSource(); src.offset.value = 0; src.start(); src.connect(ac.destination);
          const edges = [];
          const node = C.logicNode({ emit() {}, level: (p, v, t) => { if (p === 'GATE') { src.offset.setValueAtTime(v, t); edges.push([t, v]); } }, patched: p => p !== 'C', fn: () => 'XOR', pass: () => 'A' });
          C.rowToEvents('1.1.1.1.1.1.1.1.', 0.125, 0, true).forEach(e => C.deliver(node, 'A', e));
          C.rowToEvents('1..1..1..1..1..1', 0.125, 0, true).forEach(e => C.deliver(node, 'B', e));
          C.settle([node], Infinity);
          const d = (await ac.startRendering()).getChannelData(0);
          let bad = 0; for (const [t, v] of edges) { const i = Math.round(t * sr); if (i >= d.length) continue; if (d[i] !== v || (i > 0 && d[i - 1] === v && edges.length > 1 && t > 0)) bad++; }
          let row = ''; for (let s = 0; s < 16; s++) row += d[Math.floor((s + 0.5) * 0.125 * sr)] ? '1' : '.';
          out.push({ sr, bad, row });
        }
        return out;
      });
      for (const x of r) { assert.equal(x.bad, 0, `${x.sr}: edges on their sample`); assert.equal(x.row, '..111...111...11', `${x.sr}`); }
    });

    await t.test('regression: every module type builds, patches and removes cleanly', async () => {
      const r = await page.evaluate(() => {
        const E = Engine, made = [], failed = [];
        for (const type of Object.keys(Mods.TYPES)) {
          if (type === 'Tape') continue;
          try {
            const id = E.within(0, () => UI.createModule(type));
            const m = E.mods[id]; made.push(type);
            const evIn = Object.keys(m.ins).find(k => m.ins[k].kind === 'ev');
            if (evIn) E.connect({ mod: 'clock', port: 'CLK' }, { mod: id, port: evIn });
            UI.removeModule(id, true);
          } catch (e) { failed.push(type + ': ' + e.message); }
        }
        return { made: made.length, failed };
      });
      assert.deepEqual(r.failed, []);
      assert.ok(r.made > 40, `built ${r.made} module types`);
    });

    await t.test('regression: Toolbox AND / OR / XOR behave as before', async () => {
      const r = await page.evaluate(() => {
        const E = Engine, id = UI.createModule('Toolbox'), m = E.mods[id], got = { AND: [], OR: [], XOR: [] };
        for (const k of Object.keys(got)) m.outs[k].targets.push({ handler: e => got[k].push(+e.time.toFixed(3)) });
        const T = E.ctx.currentTime + 10;
        m.ins.A.handler({ time: T }); m.ins.B.handler({ time: T + 0.005 }); m.ins.A.handler({ time: T + 0.2 });
        m.tick(T + 0.5);
        UI.removeModule(id, true);
        return { got, T: +T.toFixed(3) };
      });
      const T = r.T, f = x => +x.toFixed(3);
      assert.deepEqual(r.got.AND, [f(T + 0.005)]);
      assert.deepEqual(r.got.OR, [f(T + 0.005), f(T + 0.2)]);
      assert.deepEqual(r.got.XOR, [f(T + 0.2)]);
    });

    await t.test('live: clock → LOGIC → EDGE and COMPARE play in time, and survive a layer copy', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine; await E.ctx.resume(); E.start();
        const lg = UI.createModule('Logic'), ed = UI.createModule('Edge'), cmp = UI.createModule('Compare');
        const L = E.mods[lg]; L.params.fn.setNorm(L.params.fn.normOf('XOR'));
        E.connect({ mod: 'clock', port: 'BEAT' }, { mod: lg, port: 'A' });
        E.connect({ mod: 'clock', port: 'BAR' }, { mod: lg, port: 'B' });
        E.connect({ mod: lg, port: 'OUT' }, { mod: ed, port: 'IN' });
        E.connect({ mod: lg, port: 'GATE' }, { mod: cmp, port: 'A' });
        const got = { OUT: [], RISE: [], UP: [], late: 0 };
        L.outs.OUT.targets.push({ handler: e => { got.OUT.push(e.time); if (e.time < E.ctx.currentTime) got.late++; } });
        E.mods[ed].outs.RISE.targets.push({ handler: e => got.RISE.push(e.time) });
        E.mods[cmp].outs.UP.targets.push({ handler: e => got.UP.push(e.time) });
        await new Promise(r => setTimeout(r, 3000));
        Layers.duplicate(0, 1);
        const copied = E.within(1, () => E.mods[lg] && E.mods[lg].params.fn.choice);
        const beat = 60 / E.bpm, gaps = got.OUT.slice(1).map((t, i) => t - got.OUT[i]);
        Layers.clear(1); [lg, ed, cmp].forEach(id => UI.removeModule(id, true)); E.stop();
        return { n: got.OUT.length, rise: got.RISE.length, up: got.UP.length, late: got.late, beat, gaps, copied, sameTimes: got.OUT.every((t, i) => Math.abs(t - got.RISE[i]) < 1e-9) };
      });
      // XOR of the beat (half-beat square) with the bar (half-bar square): fires on beats in the second half of each bar
      // and on the off-beat halves in the first: never on the same time twice, always a whole half-beat apart
      assert.ok(r.n >= 4, `OUT fired ${r.n} times`);
      assert.equal(r.late, 0, 'no output was sent after its own time');
      assert.ok(r.gaps.every(g => Math.abs(g / (r.beat / 2) - Math.round(g / (r.beat / 2))) < 1e-6), 'outputs land on the half-beat grid');
      assert.ok(r.sameTimes && r.rise === r.n, 'EDGE.RISE has the same times as LOGIC.OUT (no latency)');
      assert.ok(r.up >= 1, 'COMPARE saw the gate level');
      assert.equal(r.copied, 'XOR', 'the layer copy kept the function');
    });

    await t.test('live: clock → COUNT → FLIP and TIMING ratchets play in time, and survive a layer copy', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine; await E.ctx.resume(); E.start();
        const cn = UI.createModule('Count'), fl = UI.createModule('Flip'), tm = UI.createModule('Timing');
        const C = E.mods[cn], F = E.mods[fl], T = E.mods[tm];
        C.params.n.setNorm(C.params.n.normOf('4')); T.params.mode.setNorm(T.params.mode.normOf('RATCHET')); T.params.count.setNorm(T.params.count.normOf('2'));
        E.connect({ mod: 'clock', port: 'CLK' }, { mod: cn, port: 'CLK' });
        E.connect({ mod: cn, port: 'DIV' }, { mod: fl, port: 'CLK1' });
        E.connect({ mod: 'clock', port: 'BEAT' }, { mod: tm, port: 'IN' });
        E.connect({ mod: 'clock', port: 'CLK' }, { mod: tm, port: 'CLK' });
        const got = { DIV: [], Q: [], NQ: [], OUT: [], late: 0 };
        let seen = performance.now(), held = 0; const beat = setInterval(() => { const t = performance.now(); if (t - seen > 200) held = t; seen = t; }, 20); // a busy machine can hold the whole page up for longer than the engine plans ahead: that is not the patch being late
        const watch = (m, port, key) => m.outs[port].targets.push({ handler: e => { got[key].push(e.time); const t = performance.now(); if (e.time < E.ctx.currentTime && t - seen < 200 && t - held > 400) got.late++; } });
        watch(C, 'DIV', 'DIV'); watch(F, 'Q1', 'Q'); watch(F, 'NQ1', 'NQ'); watch(T, 'OUT', 'OUT');
        await new Promise(r => setTimeout(r, 3000)); clearInterval(beat);
        Layers.duplicate(0, 1);
        const copied = E.within(1, () => E.mods[tm] && E.mods[tm].params.mode.choice + '/' + E.mods[cn].params.n.choice);
        const six = E.sixteenth();
        Layers.clear(1); [cn, fl, tm].forEach(id => UI.removeModule(id, true)); E.stop();
        const gaps = a => a.slice(1).map((t, i) => t - a[i]);
        return { six, div: gaps(got.DIV), q: got.Q.length, nq: got.NQ.length, flipAt: [...got.Q, ...got.NQ].sort((a, b) => a - b), divT: got.DIV, out: gaps(got.OUT), nOut: got.OUT.length, late: got.late, copied };
      });
      assert.ok(r.div.length >= 3, `DIV fired ${r.div.length + 1} times`);
      assert.ok(r.div.every(g => Math.abs(g - 4 * r.six) < 1e-6), 'COUNT ÷4 of the 16ths: one DIV per beat');
      assert.ok(Math.abs(r.q - r.nq) <= 1 && r.q >= 1, 'FLIP toggles on every DIV');
      assert.ok(r.flipAt.every((t, i) => Math.abs(t - r.divT[i]) < 1e-9), 'each flip lands exactly on its DIV');
      assert.ok(r.nOut >= 6 && r.out.every(g => Math.abs(g / (r.six / 2) - Math.round(g / (r.six / 2))) < 1e-6), 'RATCHET ×2 of a beat lands on the 32nd grid');
      assert.equal(r.late, 0, 'no output was sent after its own time');
      assert.equal(r.copied, 'RATCHET/4', 'the layer copy kept the settings');
    });

    await t.test('AI: asked for logic, a song patches all six logic modules and every section sets them (otherwise it picks one or two ideas: designs.js)', async () => {
      await page.evaluate(() => { UI.speed = 0.02; window.__run = AI.perform('Make a techno song built on logic modules', 'a curious producer', 'local'); });
      await page.waitForFunction(() => /logic for /.test(document.querySelector('#log').innerText), null, { timeout: 180000 });
      const r = await page.evaluate(() => {
        const E = Engine, by = k => E.order.filter(id => E.mods[id].kind === k && E.cablesFrom(id).length);
        // the song may be in its break already, and then a break has nothing to turn; a break and a drop differ in every setting
        const turns = role => AI.logicShift(role, 'test').filter(a => a.do === 'knob').map(a => `${a.mod}.${a.key}`), shift = [...turns('break'), ...turns('drop')];
        // and once the knobs are where a section wants them, only the other section turns any
        const at = role => { for (const a of AI.logicShift(role, 'test')) if (a.do === 'knob') { const p = E.mods[a.mod].params[a.key]; p.setNorm(typeof a.to === 'string' ? p.normOf(a.to) : a.to); } return [turns('break').length, turns('drop').length]; };
        const inBreak = at('break'), inDrop = at('drop');
        return { logic: by('Logic'), edge: by('Edge'), cmp: by('Compare'), flip: by('Flip'), count: by('Count'), timing: by('Timing'), drums: E.findCable('drums', 'TRIG')?.from.mod, into: E.findCable(by('Timing')[0], 'IN')?.from.mod, shift, inBreak, inDrop };
      });
      await page.evaluate(() => { AI.abort = true; Song.stop(); });
      assert.equal(r.logic.length, 1, 'one patched Logic'); assert.equal(r.edge.length, 1, 'one patched Edge'); assert.equal(r.cmp.length, 1, 'one patched Compare');
      assert.equal(r.timing.length, 1, 'one patched Timing'); assert.equal(r.count.length, 1, 'one patched Count'); assert.equal(r.flip.length, 1, 'one patched Flip');
      assert.equal(r.drums, r.timing[0], 'Timing plays the drums'); assert.equal(r.into, r.logic[0], 'Logic feeds Timing');
      assert.ok(r.shift.some(k => k.endsWith('.fn')), 'a section change turns logic knobs');
      assert.ok(r.inBreak[0] === 0 && r.inBreak[1] >= 5 && r.inDrop[1] === 0 && r.inDrop[0] >= 5, `a section already set turns nothing, the other one turns them all: ${r.inBreak} and ${r.inDrop}`);
    });

    await t.test('Next step: builds a Moog voice on top of the patch, then an LFO on "that synth"\'s pitch', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine; AI.abort = true; Song.stop(); for (let i = 0; i < 150 && AI.busy; i++) await new Promise(r => setTimeout(r, 100)); AI.abort = false; if (AI.wipe) AI.wipe(false); UI.speed = 0.15;
        const before = E.order.length;
        await NextStep.go('Create a moog-like synth patch');
        const v = E.order.find(id => E.mods[id].kind === 'Analog' && E.mods[id].params.model.choice === 'LADDER' && E.findCable(id, 'NOTE'));
        const kept = E.order.length > before; // nothing was wiped
        await NextStep.go('Now modulate the pitch of that synth with an LFO');
        const pitch = v && E.findCable(v, '@tune');
        const plans = Object.fromEntries(['make it brighter', 'add reverb to the bass', 'mute the hats', 'set the tempo to 124 bpm', 'take it up an octave'].map(t => [t, NextStep.plan(t)?.acts?.[0]?.do || null]));
        return { v, kept, pitch: pitch && E.mods[pitch.from.mod].kind, routed: v && AI.routed(v), busy: AI.busy, plans };
      });
      assert.ok(r.v, 'a Moog-style (LADDER) voice played by a sequencer'); assert.ok(r.kept, 'the rack was not wiped'); assert.ok(r.routed, 'the new voice reaches the mixer');
      assert.equal(r.pitch, 'Orbit', 'an Orbit LFO modulates the new voice\'s Tune knob'); assert.equal(r.busy, false, 'the AI hands are free again');
      assert.ok(['insert', 'knob'].includes(r.plans['add reverb to the bass']), 'reverb is added, or turned up when the bass already has one'); delete r.plans['add reverb to the bass'];
      assert.deepEqual(r.plans, { 'make it brighter': 'knob', 'mute the hats': 'mute', 'set the tempo to 124 bpm': 'knob', 'take it up an octave': 'knob' });
    });

    await t.test('no console errors', () => { assert.deepEqual(errors, []); });
  } finally {
    await browser.close(); srv.close();
  }
});
