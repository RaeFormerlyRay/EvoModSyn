// Every kind of voice must play the note it is given: an A, and the fifth above it.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('tuning', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    await t.test('voices play the note they are given', async () => {
      const r = await page.evaluate(async () => {
        const o = {}; for (const [kind, set] of [['Analog', { cutoff: 0.8, res: 0, env: 0, drive: 0 }], ['Facet', {}], ['Chip', {}], ['Helix', {}], ['Chameleon', {}], ['Cubit', {}], ['Titan', {}], ['Reel', {}], ['Fathom', {}], ['Oddling', {}], ['Marrow', {}], ['Satchel', {}]]) {
          const id = UI.createModule(kind), k = UI.createModule('Keys'), m = Engine.mods[id]; for (const [p, v] of Object.entries(set)) m.params[p]?.setNorm(v); Engine.connect({ mod: k, port: 'NOTE' }, { mod: id, port: 'NOTE' });
          Engine.connect({ mod: id, port: 'OUT' }, { mod: 'mixer', port: 'IN8' }); /* some engines sleep until they are patched */ const g = Engine.ctx.createGain(); g.gain.value = 0; m.outs.OUT.node.connect(g); g.connect(Engine.ctx.destination); const f = []; for (const n of [57, 57, 64]) { // the first one only wakes the voice up
            m.ins.NOTE.handler({ kind: 'note', time: Engine.ctx.currentTime + 0.05, midi: n, vel: 0.8, dur: 0.9 }); f.push(pitch(await rec(m.outs.OUT.node, 650))); await wait(500); } o[kind] = f.slice(1); UI.removeModule(id, true); UI.removeModule(k, true);
        } return o;
      });
      t.diagnostic(JSON.stringify(r));
      for (const [k, [a, b]] of Object.entries(r)) { const cents = 1200 * Math.log2(b / a) - 700; assert.ok(Math.abs(cents) < 25, `${k}: a fifth is ${cents.toFixed(0)} cents out (${a.toFixed(1)}, ${b.toFixed(1)} Hz)`); const oct = 1200 * Math.log2(a / 220), off = oct - 1200 * Math.round(oct / 1200); assert.ok(Math.abs(off) < 25, `${k}: A is ${off.toFixed(0)} cents out`); }
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
