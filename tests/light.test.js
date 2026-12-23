// Keeping a full rack light: removed modules let go of everything, modules without a cable sleep and wake again, the
// parts of an effect that nobody hears are unplugged, and the scheduler looks no further ahead than it has to.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('a light rack', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    await page.evaluate(() => {
      Mix.on = false; if (Engine.running) Engine.stop();
      window.loud = async (node, ms = 250) => { const x = await rec(node, ms); let s = 0; for (const v of x) s += v * v; return Math.sqrt(s / Math.max(1, x.length)); };
      window.until = async (f, ms = 4000) => { const t = performance.now(); while (!f() && performance.now() - t < ms) await wait(20); return !!f(); };
    });
    await t.test('a removed module of any kind takes its listeners and its audio-thread processors with it', async () => {
      const r = await page.evaluate(async () => {
        const n = () => Object.values(Engine.listeners).reduce((a, l) => a + l.length, 0), before = n(), left = [], open = [], Real = AudioWorkletNode;
        const seen = []; window.AudioWorkletNode = class extends Real { constructor(...a) { super(...a); const post = this.port.postMessage.bind(this.port), rec = { name: a[1], ended: false }; seen.push(rec); this.port.postMessage = (d, ...x) => { if (d?.end) rec.ended = true; post(d, ...x); }; } };
        for (const k of Object.keys(Mods.TYPES)) { const id = UI.createModule(k); if (!id) continue; await wait(5); UI.removeModule(id, true); const d = n() - before; if (d > 0) left.push(k + ' ' + d); }
        await wait(300); window.AudioWorkletNode = Real; for (const s of seen) if (!s.ended && !/^pm-/.test(s.name)) open.push(s.name);
        return { left, open, made: seen.length };
      });
      assert.deepEqual(r.left, []); assert.deepEqual(r.open, []); assert.ok(r.made > 10, `${r.made} processors were made`);
    });
    await t.test('a module sleeps without a cable and wakes with one', async () => {
      const r = await page.evaluate(async () => {
        const id = UI.createModule('VCO'), m = Engine.mods[id], o = {}; await wait(50); o.alone = !!m.asleep;
        Engine.connect({ mod: id, port: 'OUT' }, { mod: 'mixer', port: 'IN8' }); o.patched = !!m.asleep; Engine.disconnect(Engine.findCable('mixer', 'IN8')); o.again = !!m.asleep; UI.removeModule(id, true); return o;
      });
      assert.deepEqual(r, { alone: true, patched: false, again: true });
    });
    await t.test('a mixer channel stops without a cable, and its flat EQ comes back the moment a knob moves', async () => {
      const r = await page.evaluate(async () => {
        const M = Engine.mods.mixer, c = M.ch[7], id = UI.createModule('VCO'), o = {}; Engine.connect({ mod: 'mixer', port: 'OUT' }, { mod: 'monitor', port: 'IN' }); await until(() => !c.on); o.off = !c.on;
        Engine.connect({ mod: id, port: 'OUT' }, { mod: 'mixer', port: 'IN8' }); o.on = await until(() => c.on); o.heard = await loud(c.post); o.flat = await until(() => !c.eq); o.same = await loud(c.post);
        M.params.b8.setNorm(1); o.eq = c.eq; await wait(200); o.boost = await loud(c.post); M.params.b8.setNorm(0.6); UI.removeModule(id, true); o.gone = await until(() => !c.on); return o;
      });
      assert.ok(r.off && r.on && r.flat && r.eq && r.gone, JSON.stringify(r)); assert.ok(r.heard > 0.01, `the channel is heard: ${r.heard}`); assert.ok(Math.abs(r.same / r.heard - 1) < 0.1, `a bypassed flat EQ sounds the same: ${r.heard} and ${r.same}`); assert.ok(r.boost > r.same * 1.1, `and a boost is heard: ${r.boost}`);
    });
    await t.test('Halls works out one room, and the shimmer only while it is up', async () => {
      const r = await page.evaluate(async () => {
        const on = AudioNode.prototype.connect, off = AudioNode.prototype.disconnect, id = UI.createModule('Halls'), m = Engine.mods[id], v = UI.createModule('VCO'), o = {}, own = new Set(m._srcs.nodes); let n = 0; // cables inside this one module
        AudioNode.prototype.connect = function (d, ...a) { if (own.has(this)) n++; return on.call(this, d, ...a); }; AudioNode.prototype.disconnect = function (...a) { if (own.has(this)) n--; return off.apply(this, a); };
        try {
          await wait(900); n = 0; m.params.shim.setNorm(0.5); o.up = n; m.params.shim.setNorm(0); await wait(500); o.down = n; m.params.type.setNorm(m.params.type.normOf('ROOM')); await wait(300); o.both = n; await wait(1000); o.one = n;
        } finally { AudioNode.prototype.connect = on; AudioNode.prototype.disconnect = off; }
        Engine.connect({ mod: v, port: 'OUT' }, { mod: id, port: Object.keys(m.ins)[0] }); Engine.connect({ mod: id, port: Object.keys(m.outs)[0] }, { mod: 'mixer', port: 'IN8' }); m.params.mix.setNorm(1); await wait(500); o.wet = await loud(m.outs[Object.keys(m.outs)[0]].node); UI.removeModule(id, true); UI.removeModule(v, true); return o;
      });
      assert.equal(r.up, 1); assert.equal(r.down, 0); assert.equal(r.both, 1); assert.equal(r.one, 0); assert.ok(r.wet > 0.001, `the new room is heard: ${r.wet}`);
    });
    await t.test('the lookahead comes down while the page keeps up, and jumps up after a hold-up', async () => {
      const r = await page.evaluate(() => {
        const E = Engine, o = {}; let t = performance.now() + 1e6; const run = (sec, late = 25) => { for (let x = 0; x < sec * 1000; x += late) { t += late; E.lookFor(late, t); } return E.lookahead; };
        o.start = E.lookFor(400, t); o.soon = run(9); o.calm = run(6); t += 150; o.stall = E.lookFor(150, t); o.held = run(9); o.again = run(6); t += 1000; o.hidden = E.lookFor(1000, t);
        // falling lookahead: the horizon itself never moves back
        let last = t / 1000 + E.lookahead, back = 0; for (let x = 0; x < 16000; x += 25) { t += 25; const h = t / 1000 + E.lookFor(25, t); if (h < last) back++; last = h; } o.back = back; E.lookFor(400, performance.now()); return o;
      });
      const at = (v, x) => assert.ok(Math.abs(v - x) < 0.02, `${v} should be ${x}: ${JSON.stringify(r)}`);
      at(r.start, 0.3); at(r.soon, 0.3); at(r.calm, 0.1); at(r.stall, 0.2275); at(r.held, 0.2275); at(r.again, 0.1); at(r.hidden, 0.3); assert.equal(r.back, 0);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
