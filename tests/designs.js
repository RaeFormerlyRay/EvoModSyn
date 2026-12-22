// Not a test file itself: designs1..3.test.js each take a share of the genres.
// No bells, no cowbell, nothing shrill, every source through an effect, no unused modules, and cables that lead somewhere.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
module.exports = (part, of) => test(`designs ${part}/${of}`, { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.instant(page);
    const all = await page.evaluate(() => Genres.LIST), mine = all.filter((_, i) => i % of === part - 1);
    for (const g of mine) await t.test(g, async () => {
      const r = await page.evaluate(async g => {
        const label = Genres.get(g).label.replace(/\s*\(.*\)|\s*\/.*/g, ''), before = [...document.querySelectorAll('#log .err')].length, out = [];
        for (const persona of ['', 'You are a noise musician who loves aggressive, bright, experimental sounds']) {
          await Promise.race([AI.perform(`Design a ${label} patch`, persona, 'local'), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 20000))]);
          const stays = ['clock', 'mixer', 'monitor', 'seq1', 'drums'];
          out.push({
            genre: AI.prof.genre, rules: SoundRules.check(Engine).map(x => x.why), dry: SoundRules.dry(Engine), idle: Engine.order.filter(id => !stays.includes(id) && !Engine.cables.some(c => c.from.mod === id || c.to.mod === id)),
            heard: Engine.cables.some(c => c.to.mod === 'monitor') && Mix.channels().length, size: Engine.order.length, logic: AI.logicNow
          });
        }
        return { out, err: [...document.querySelectorAll('#log .err')].slice(before).map(x => x.textContent) };
      }, g);
      assert.deepEqual(r.err, []);
      for (const d of r.out) {
        assert.deepEqual(d.rules, [], 'sound rules'); assert.deepEqual(d.dry, [], 'sources without an effect'); assert.deepEqual(d.idle, [], 'modules nothing is plugged into');
        assert.ok(d.heard >= 1, 'something reaches the speakers'); assert.ok(d.size <= 32); assert.ok(d.logic.length <= 2, 'one or two logic ideas at most');
      }
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
