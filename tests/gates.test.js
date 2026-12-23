// Cables on knobs and switches: what a voltage, a gate and a trigger each do to a knob, a stepped knob and a switch, and
// that dropping, undoing, saving and copying such a cable works the way it does for any other. Also the panels around the case.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('cables on knobs and switches', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await page.evaluate(async () => {
      window.wait = ms => new Promise(r => setTimeout(r, ms)); UI.speed = 0.03; await Engine.ctx.resume(); if (Engine.running) Engine.stop();
      window.src = Mods.make('Clock', 'tclk'); window.ech = Engine.mods[UI.createModule('Echoes')]; window.send = o => src.emit('BAR', { kind: 'gate', time: Engine.ctx.currentTime + 0.05, ...o });
      window.plug = (m, k, port = 'BAR') => Engine.connect({ mod: 'clock', port }, { mod: m.id, port: '@' + k });
    });
    await t.test('a gate flips a switch while it lasts, and a trigger flips it until the next one', async () => {
      const r = await page.evaluate(async () => {
        const p = ech.params.freeze, clk = Engine.mods.clock, fire = o => clk.emit('BAR', { time: Engine.ctx.currentTime + 0.03, ...o }), on = () => ech.v('freeze') > 0.5, o = {};
        plug(ech, 'freeze'); o.rest = on(); fire({ kind: 'gate', dur: 0.4 }); await wait(230); o.high = on(); o.knob = p.n; await wait(500); o.low = on();
        fire({ kind: 'trig' }); await wait(200); o.t1 = on(); await wait(400); o.held = on(); fire({ kind: 'trig' }); await wait(200); o.t2 = on();
        p.setNorm(1); fire({ kind: 'gate', dur: 0.4 }); await wait(230); o.inverted = on(); await wait(500); p.setNorm(0); Engine.disconnect(Engine.findCable(ech.id, '@freeze')); o.gone = on(); return o;
      });
      assert.deepEqual(r, { rest: false, high: true, knob: 0, low: false, t1: true, held: true, t2: false, inverted: false, gone: false });
    });
    await t.test('a stepped knob follows a voltage, moves for a gate and goes one further for each trigger', async () => {
      const r = await page.evaluate(async () => {
        const clk = Engine.mods.clock, fire = o => clk.emit('BAR', { time: Engine.ctx.currentTime + 0.03, ...o }), p = ech.params.mode, at = () => Math.round(p.nm * (p.steps.length - 1)), o = { n: p.steps.length };
        p.setNorm(0); plug(ech, 'mode'); fire({ kind: 'trig' }); await wait(160); o.a = at(); fire({ kind: 'trig' }); await wait(160); o.b = at(); Engine.disconnect(Engine.findCable(ech.id, '@mode')); o.back = at();
        const orb = Engine.mods[UI.createModule('Orbit')]; orb.params.r1.setNorm(0.75); Engine.connect({ mod: orb.id, port: 'O1' }, { mod: ech.id, port: '@mode' }); Engine.setModDepth(ech.id, 'mode', 1); p.setNorm(0.5);
        const seen = new Set(); for (let i = 0; i < 40; i++) { seen.add(at()); await wait(40); } o.seen = seen.size; UI.removeModule(orb.id, true); return o;
      });
      assert.equal(r.a, 1); assert.equal(r.b, 2); assert.equal(r.back, 0); assert.ok(r.seen >= 3, `an LFO reached ${r.seen} of ${r.n} positions`);
    });
    await t.test('every switch on every module takes a gate, and every other knob takes a cable', async () => {
      const bad = await page.evaluate(() => { const out = []; for (const k of Object.keys(Mods.TYPES)) { const m = Mods.make(k, 'yy' + k); for (const key of m.paramOrder) { const p = m.params[key]; if (!p.modable) out.push(`${k}.${key}`); } } return out; });
      assert.deepEqual(bad.filter(x => !/^(Clock\.bpm|Clock\.swing)/.test(x)), []);
    });
    await t.test('drag from an output onto a switch and a knob, undo it, save it, pull it out', async () => {
      const pos = (sel) => page.evaluate(sel => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center', inline: 'center' }); return new Promise(r => requestAnimationFrame(() => { const b = e.getBoundingClientRect(); r({ x: b.left + b.width / 2, y: b.top + b.height / 2 }); })); }, sel);
      const at = sel => page.evaluate(sel => { const b = document.querySelector(sel).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, sel);
      const ids = await page.evaluate(async () => { AI.wipe(true); Dock.side('R', false); document.querySelector('#powerhint').hidden = true; UI.layout(); await wait(300); return { c: 'clock', t: 'seq1' }; });
      const out = await pos(`.mod[data-mod="${ids.c}"] .jack[data-port="BEAT"] .hole`), sw = await at(`.mod[data-mod="${ids.t}"] .knob[data-key="follow"] .dial`), kn = await at(`.mod[data-mod="${ids.t}"] .knob[data-key="dir"] .dial`);
      const drag = async (a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x + 20, a.y + 20, { steps: 3 }); await page.mouse.move(b.x, b.y, { steps: 8 }); const lit = await page.evaluate(() => document.querySelectorAll('.knob.hover').length); await page.mouse.up(); return lit; };
      assert.equal(await drag(out, sw), 1); await page.waitForTimeout(1500); assert.equal(await drag(out, kn), 1);
      await page.waitForTimeout(1500);
      const r = await page.evaluate(async ({ t }) => {
        const has = k => !!Engine.findCable(t, '@' + k), o = { sw: has('follow'), kn: has('dir') }; Session.History.undo(); o.undone = !has('dir') && has('follow'); Session.History.redo(); o.redone = has('dir');
        const code = await Session.toCode(); AI.wipe(true); await Session.apply(await Session.fromCode(code)); o.saved = has('follow') && has('dir'); o.depth = Engine.mods[t].params.follow.modDepth; return o;
      }, ids);
      assert.deepEqual(r, { sw: true, kn: true, undone: true, redone: true, saved: true, depth: 1 });
      await page.waitForTimeout(200); const plug = await at(`.mod[data-mod="${ids.t}"] .knob[data-key="follow"] .mj`), off = await at(`.mod[data-mod="${ids.t}"] .nm`);
      await drag(plug, off); assert.equal(await page.evaluate(t => !!Engine.findCable(t, '@follow'), ids.t), false);
    });
    await t.test('mixer mutes and switches without a knob take a gate too', async () => {
      const r = await page.evaluate(async () => { const id = UI.createModule('Mixer'), m = Engine.mods[id]; Engine.connect({ mod: 'clock', port: 'BAR' }, { mod: id, port: '@m1' }); Engine.mods.clock.emit('BAR', { kind: 'gate', time: Engine.ctx.currentTime + 0.03, dur: 0.4 }); await wait(230); const a = m.v('m1'); await wait(500); return [a, m.v('m1'), !!UI.modEls[id].querySelector('.modtarget[data-key="m1"]')]; });
      assert.deepEqual(r, [1, 0, true]);
    });
    await t.test('the performer and the Next step box put gates on switches', async () => {
      const r = await page.evaluate(async () => {
        const e = UI.createModule('Echoes'), a = UI.createModule('Analog'), mx = Engine.order.find(i => Engine.mods[i].kind === 'Mixer'); Engine.connect({ mod: a, port: 'OUT' }, { mod: e, port: 'IN' }); Engine.connect({ mod: e, port: 'OUT' }, { mod: mx, port: 'IN1' });
        const o = {}; o.pack = AI.parts.L.gatePack(); await AI.parts.runAll(o.pack); o.on = Engine.cables.some(c => c.to.port[0] === '@' && `${c.to.mod}.${c.to.port.slice(1)}` === o.pack[0]?.to); Engine.clearCables();
        const s = NextStep.plan('flip Freeze on the echo every bar'); o.step = s.acts?.[0] || s; o.want = `${e}.freeze`; return o;
      });
      assert.equal(r.pack[0].do, 'mod'); assert.ok(r.on); assert.equal(r.step.from, 'clock.BAR'); assert.equal(r.step.to, r.want);
    });
    await t.test('the action can be typed in the panel or the display, and both are there again after a performance', async () => {
      await page.evaluate(() => { Dock.side('L', true); Dock.open('ask'); document.querySelector('#task').value = 'set by code'; }); const val = id => page.evaluate(id => document.querySelector(id).value, id);
      assert.equal(await val('#task2'), 'set by code'); await page.fill('#task2', 'Design an acid bass patch'); assert.equal(await val('#task'), 'Design an acid bass patch'); await page.fill('#task', 'Design a techno patch'); assert.equal(await val('#task2'), 'Design a techno patch');
      await page.evaluate(() => { document.querySelector('#brain').value = 'local'; }); await page.click('#run2'); await page.waitForFunction(() => AI.busy); assert.equal(await page.isDisabled('#run2'), true); await page.click('#stop2'); await page.waitForFunction(() => !AI.busy, null, { timeout: 15000 });
      assert.equal(await val('#task2'), 'Design a techno patch'); assert.equal(await page.isDisabled('#run2'), false); assert.ok(await page.isVisible('#task2')); assert.ok(await page.isVisible('#task'));
    });
    await t.test('the panels around the case open, fold and remember, and nothing in them is missing', async () => {
      const r = await page.evaluate(async () => {
        const o = {}, names = [...document.querySelectorAll('.dp')].map(e => e.dataset.panel); o.empty = names.filter(n => { Dock.open(n); return !Dock.isOpen(n) || !Dock.body(n).childElementCount; }); Dock.side('R', false); o.shut = Dock.isOpen('patches'); Dock.open('patches'); o.open = Dock.isOpen('patches');
        const id = UI.createModule('Kiln'); Dock.select(0, id); Dock.open('module'); o.sliders = Dock.body('module').querySelectorAll('input[type=range]').length; o.params = Engine.mods[id].paramOrder.length; o.stored = JSON.parse(localStorage.getItem('patchmind.desk')).open.patches; return o;
      });
      assert.deepEqual(r.empty, []); assert.equal(r.shut, false); assert.ok(r.open); assert.ok(r.sliders > 4); assert.equal(r.stored, true);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
