// An effect must land in the way to the mixer, not behind a meter that only listens to the same output.
'use strict';
const test = require('node:test'), assert = require('node:assert'), P = require('./page.js');

test('an effect goes in the path to the mixer when a meter listens to the same output', { skip: P.skip }, async () => {
  for (const meterFirst of [false, true]) {
    const { page, errors, close } = await P.open();
    try {
      await P.instant(page);
      const r = await page.evaluate(async meterFirst => {
        const E = Engine, meter = { do: 'add', type: 'MeterBridge', id: 'met' }, tap = { do: 'patch', from: 'drums.OUT', to: 'met.IN' }, main = { do: 'patch', from: 'drums.OUT', to: 'mixer.IN2' };
        E.cables.filter(c => c.from.mod === 'drums').forEach(c => E.disconnect(c));
        await AI.runAll([meter, ...(meterFirst ? [tap, main] : [main, tap])]);
        const before = E.cables.filter(c => c.from.mod === 'drums').map(c => c.to.mod);
        await AI.runAll([{ do: 'insert', into: 'drums', type: 'Heat', id: 'fx9', ifBare: true }]);
        return { before, after: E.cables.filter(c => c.from.mod === 'drums').map(c => c.to.mod).sort(), end: E.cables.find(c => c.from.mod === 'fx9')?.to.mod };
      }, meterFirst);
      assert.deepEqual(r.before, meterFirst ? ['met', 'mixer'] : ['mixer', 'met']);
      assert.deepEqual(r.after, ['fx9', 'met']); assert.equal(r.end, 'mixer'); assert.deepEqual(errors, []);
    } finally { await close(); }
  }
});
