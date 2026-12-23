// Listens to the app: the starter patch and a few designs must sound, not clip, and not be all treble.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('sound', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    const check = (r, name) => { assert.ok(r.n > 20000, `${name}: recorded`); assert.ok(r.db > -45, `${name} is silent: ${r.db.toFixed(1)} dB`); assert.ok(r.over < 0.002, `${name} clips: ${(r.over * 100).toFixed(2)}% of samples`); assert.ok(r.high < 0.35, `${name} is all treble: ${(r.high * 100).toFixed(0)}% above 5 kHz`); };
    await t.test('the starter patch', async () => { check(await page.evaluate(async () => { if (!Engine.running) Engine.start(); await wait(700); return hear(3000); }), 'starter patch'); });
    for (const g of ['Techno', 'Lo-fi hip hop', 'Ambient', 'Drum and bass']) await t.test(g, async () => {
      check(await page.evaluate(async g => {
        const sp = UI.speed, sl = UI.sleep; UI.speed = 0.0001; UI.sleep = () => new Promise(r => setTimeout(r, 0)); document.body.style.display = 'none'; Engine.stop?.(); const st = Engine.start; Engine.start = () => {}; Mix.on = false;
        try { await AI.perform(`Design a ${g} patch`, '', 'local'); } finally { UI.speed = sp; UI.sleep = sl; Engine.start = st; } Song.stop(); await wait(300);
        for (const m of Object.values(Engine.mods)) if (m.INST && m.pats) { const hits = m.pats.map(p => p.flat().filter(Boolean).length); m.cur = hits.indexOf(Math.max(...hits)); m.next = null; } // with the beat in: an intro may be a few hats on their own
        Engine.start(); await wait(1200); return hear(4000);
      }, g), g);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
