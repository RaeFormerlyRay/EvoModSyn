// The app's own features, used the way a person would: saving, undo, playing, scenes, song arranging, mixer, module browser, working with the AI.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('app', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await page.evaluate(async () => { window.wait = ms => new Promise(r => setTimeout(r, ms)); window.sig = () => JSON.stringify(Layers.snapshot(0)); UI.speed = 0.03; window.first = await Session.toCode(); window.fresh = async () => { Song.stop(); await Session.apply(await Session.fromCode(first)); }; });
    await t.test('every module type is in the catalogue, builds, and its presets name real knobs and positions', async () => {
      const bad = await page.evaluate(() => {
        const out = []; for (const k of Object.keys(Mods.TYPES)) {
          const d = Catalog.KINDS[k]; if (!d) { out.push(k + ' is missing'); continue; } if (!Catalog.CATS.includes(d.cat) && !Object.keys(Catalog.CATS).includes(d.cat)) out.push(`${k}: no category ${d.cat}`);
          const m = Mods.make(k, 'zz' + k); for (const [n, v] of Object.entries(d.presets || {})) for (const [key, to] of Object.entries(v)) { const p = m.params[key]; if (!p) out.push(`${k} ${n}: no knob ${key}`); else if (typeof to === 'string' && !p.steps?.map(String).includes(to)) out.push(`${k} ${n}: ${key} has no ${to}`); }
        } return out;
      }); assert.deepEqual(bad, []);
    });
    await t.test('the module search knows names, synth words, gear and small typing mistakes', async () => {
      const r = await page.evaluate(() => {
        const hits = q => { const x = Find.search(q); return x.close ? [] : x.hits.map(h => h.k); }, first = q => hits(q)[0];
        return { low: ['lowpass', 'low pass', 'low-pass', 'LPF'].map(q => hits(q).join()), high: hits('hipass'), vco: hits('vco'), vca: hits('VCA'), moog: hits('moog'), ms: hits('ms 20'), nine: first('tr-909'), slip: first('revreb'), wob: hits('massive'), none: Find.search('zzzz').hits.length, close: Find.search('purple filter').close,
          lost: Object.keys(Catalog.KINDS).filter(k => Mods.TYPES[k] && k !== 'Tape' && !hits(k).includes(k)), stale: Object.keys(Find.ALSO).filter(k => !Catalog.KINDS[k]) };
      });
      assert.equal(new Set(r.low).size, 1, 'however low-pass is written, the results are the same'); assert.ok(r.low[0].includes('VCFQ')); assert.ok(r.high.includes('VCFQ')); assert.ok(r.vco.includes('Analog')); assert.ok(r.vca.includes('Toolbox')); assert.ok(r.moog.includes('Analog')); assert.ok(r.ms.includes('Analog'));
      assert.equal(r.nine, 'Drums'); assert.equal(r.slip, 'Halls'); assert.equal(r.wob[0], 'Wavetable'); assert.ok(r.wob.slice(0, 6).includes('Titan'), r.wob.join()); assert.equal(r.none, 0); assert.ok(r.close); assert.deepEqual(r.lost, [], 'every module is found by its own name'); assert.deepEqual(r.stale, []);
    });
    await t.test('search opens from under the rack and from the / key, and Enter adds the marked result', async () => {
      await page.evaluate(() => Dock.side('R', false)); await page.click('#addfind'); assert.ok(await page.evaluate(() => Dock.isOpen('add') && document.activeElement.matches('.bsearch')));
      const n = await page.evaluate(() => Engine.order.length); await page.keyboard.type('filter bank'); await page.keyboard.press('Enter');
      const r = await page.evaluate(() => ({ n: Engine.order.length, kind: Engine.mods[Engine.order.at(-1)].kind })); assert.equal(r.n, n + 1); assert.equal(r.kind, 'FilterBank');
      await page.keyboard.press('Escape'); assert.equal(await page.inputValue('.bsearch'), ''); await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('/'); assert.ok(await page.evaluate(() => document.activeElement.matches('.bsearch') && document.activeElement.value === ''));
      await page.evaluate(() => Session.History.undo());
    });
    await t.test('undo, redo, save, open and patch codes give back the same rack', async () => {
      const r = await page.evaluate(async () => {
        const n = Engine.cables.length; await Session.History.wrap('clear cables', () => Engine.clearCables()); const cleared = Engine.cables.length; Session.History.undo(); const back = Engine.cables.length;
        const id = UI.createModule('Kiln'); Engine.connect({ mod: 'acid', port: 'OUT' }, { mod: id, port: 'IN' }); const a = sig(); await Session.library.save('Test'); const code = await Session.toCode();
        AI.wipe(true); await Session.library.open((await Session.library.list())[0].key); const opened = sig() === a; AI.wipe(true); await Session.apply(await Session.fromCode(code)); const decoded = sig() === a;
        let bad = ''; try { await Session.fromCode('PM1.nonsense'); } catch (e) { bad = e.message; } return { n, cleared, back, opened, decoded, bad };
      }); assert.equal(r.cleared, 0); assert.equal(r.back, r.n); assert.ok(r.opened); assert.ok(r.decoded); assert.ok(r.bad);
    });
    await t.test('MIDI notes and controllers, chords and recording into steps', async () => {
      const r = await page.evaluate(async () => {
        await fresh(); await Engine.ctx.resume(); const o = {}; Play.map['0.74'] = { L: 0, mod: 'acid', key: 'cutoff' }; Play.message([0xB0, 74, 127]); o.cc = Engine.mods.acid.params.cutoff.n;
        Play.chord = 'TRIAD'; Play.noteOn('z', 60); await wait(60); o.chord = Play.log.slice(-3).map(x => x.midi); Play.noteOff('z'); Play.chord = 'OFF';
        Engine.start(); await wait(150); const s = Engine.mods.seq2; s.pats[0].forEach(x => { x.g = 0; }); Play.rec = { L: 0, id: 'seq2' }; for (let i = 0; i < 4; i++) { Play.noteOn('q', 60 + i); await wait(90); Play.noteOff('q'); await wait(150); } o.steps = s.pats[0].filter(x => x.g).length; Play.rec = null; Play.map = {}; return o;
      }); assert.equal(r.cc, 1); assert.equal(r.chord.length, 3); assert.ok(r.steps >= 3, `${r.steps} steps recorded`);
    });
    await t.test('scenes recall and morph', async () => {
      const r = await page.evaluate(async () => { await fresh(); const c = Engine.mods.acid.params.cutoff; c.setNorm(0.8); Scenes.store(0); c.setNorm(0.2); Scenes.store(1); Scenes.recall(0, 0, false); const a = c.n; Scenes.a = 0; Scenes.b = 1; Scenes.morph(0.5); return [a, c.n]; });
      assert.ok(Math.abs(r[0] - 0.8) < 0.01); assert.ok(Math.abs(r[1] - 0.5) < 0.03);
    });
    await t.test('song sections move, repeat, change length and stay in order', async () => {
      const r = await page.evaluate(async () => {
        Engine.mods.clock.params.bpm.setNorm(1); document.querySelector('#form').value = 'pop'; Song.begin({ mode: 'perform', genre: 'house', persona: 'x', task: 'x', dur: 0, tr: { chaos: 0.3, calm: 0.3, aggression: 0.3, dark: 0, melodic: 0.3 } }); const t0 = performance.now(); while (Song.sections.length < 5 && performance.now() - t0 < 12000) await wait(100);
        const st = () => Song.sections.map(s => s.name + s.bars), ok = () => Song.sections.every((s, i, a) => s.start === (i ? a[i - 1].start + a[i - 1].bars : 0)); const a = st(); Song.arrange.move(3, 1); const b = st(); Song.arrange.repeat(1); Song.arrange.bars(2, 4); const c = st(), right = ok(); Song.arrange.remove(4); const d = st().length; Song.stop(); return { a, b, c, d, right: right && ok() };
      }); assert.equal(r.b[1], r.a[3]); assert.equal(r.c.length, r.a.length + 1); assert.equal(r.d, r.a.length); assert.ok(r.right, 'every section starts where the last one ends');
    });
    await t.test('two moves back is two moves back: explaining, taking out, A or B, and a rating', async () => {
      const r = await page.evaluate(async () => {
        await fresh(); if (!Engine.running) Engine.start(); await wait(300); AI.prof = AI.parseBrief('techno', ''); const rack = () => JSON.stringify([Engine.order, Engine.cables.length, k.n]), k = Engine.mods.acid.params.cutoff, s0 = rack(), c0 = k.n;
        const mv = await AI.recordMove('open filter', [{ do: 'knob', mod: 'acid', key: 'cutoff', to: 0.9, why: 'test' }], {}); const on = k.n; AI.moveSide(mv, 'before'); const off = k.n; AI.moveSide(mv, 'after'); const again = k.n; AI.takeBack(mv); const s1 = rack() === s0;
        Taste.forget(); Copilot.rate(true); const f = Copilot.features(), up = f.length && Taste.value(f[0], AI.context()) > 0; Taste.forget(); return { c0, on, off, again, s1, up, dirs: Copilot.directions().length };
      }); assert.ok(Math.abs(r.on - 0.9) < 0.01); assert.equal(r.off, r.c0); assert.equal(r.again, r.on); assert.ok(r.s1, 'taken out, the rack is what it was'); assert.ok(r.up); assert.ok(r.dirs >= 2, 'at least two directions');
    });
    await t.test('trading fours adds its own voice, answers, and leaves the rack as it was', async () => {
      const r = await page.evaluate(async () => {
        await fresh(); if (!Engine.running) Engine.start(); await wait(200); const n = Engine.order.slice(); await Copilot.foursOn(); const F = Copilot.fours, m = Engine.mods[F.seq], added = Engine.order.length - n.length;
        F.start = Math.floor(Engine.step / 16) - 3; const t0 = performance.now(); while (F.turn !== 'ai' && performance.now() - t0 < 6000) await wait(40); await wait(60); const notes = m.pats.slice(0, 4).map(p => p.filter(s => s.g).length); Copilot.foursOff(); return { added, turn: F.on, notes, same: JSON.stringify(Engine.order) === JSON.stringify(n) };
      }); assert.ok(r.added >= 3, `${r.added} modules added`); assert.ok(r.notes.every(n => n > 0), `notes per bar: ${r.notes}`); assert.ok(r.same);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
