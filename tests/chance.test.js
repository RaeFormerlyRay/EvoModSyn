// Songs must not follow one formula, and logic modules never roll the drums (Rae, 22 Dec 2026).
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), vm = require('vm'), fs = require('fs'), path = require('path'), P = require('./page.js');
const box = vm.createContext({ console, window: {}, setTimeout, clearTimeout });
for (const f of ['dsp', 'genres', 'theory', 'taste', 'chance']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f + '.js'), 'utf8').replace(/^const (\w+) =/m, 'var $1 ='), box);
const { Chance, Genres, Theory, Taste } = box, seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const song = (genre, o = {}) => Chance.begin({ genre, genres: Genres.G, forms: Theory.FORMS, form: Theory.formFor({ genre }), brief: '', ...o }), roles = p => [...p.parts].map(x => x[0]), shape = p => [...p.parts].map(x => x[0] + x[1]).join(' ');
const reset = (level, seed = 1) => { Chance.rnd = seeded(seed); Chance.forget(); Chance.setLevel(level); };

test('eight songs of one genre have different forms and different grooves', () => {
  for (const g of ['house', 'techno', 'lofi', 'pop', 'trap', 'rock']) {
    reset('fresh', 7); const s = Array.from({ length: 8 }, () => song(g)), forms = new Set(s.map(shape)), beats = new Set(s.map(p => Chance.flat(p.G.drums.main)));
    assert.ok(forms.size >= 7, `${g}: ${forms.size} forms`); assert.ok(beats.size >= 6, `${g}: ${beats.size} grooves`);
  }
});
test('it steers away from the last songs', () => {
  const alike = remember => { let sum = 0, n = 0; for (let seed = 1; seed < 25; seed++) { reset('fresh', seed); let last = null; for (let i = 0; i < 6; i++) { const p = song('house'); if (!remember) Chance.recent.length = 0; const f = Chance.letters(p.parts), b = Chance.flat(p.G.drums.main); if (last) { sum += Chance.alike(f, last[0]) + Chance.overlap(b, last[1]); n += 2; } last = [f, b]; } } return sum / n; };
  const a = alike(true), b = alike(false); assert.ok(a < b - 0.03, `with memory ${a.toFixed(2)}, without ${b.toFixed(2)}`);
});
test('familiar stays closer to the genre than fresh, fresh closer than wild', () => {
  const far = level => { let s = 0, n = 0; for (const g of ['house', 'dnb', 'pop', 'funk', 'trap']) { reset(level, 3); for (let i = 0; i < 20; i++) { s += 1 - Chance.overlap(Chance.flat(song(g).G.drums.main), Chance.flat(Genres.G[g].drums.main)); n++; } } return s / n; };
  const a = far('familiar'), b = far('fresh'), c = far('wild'); assert.ok(a < b && b < c, [a, b, c].map(x => x.toFixed(2)).join(' < '));
});
test('every form and groove makes sense, in every genre at every level', () => {
  for (const level of ['familiar', 'fresh', 'wild']) for (const g of Genres.LIST) {
    reset(level, 11); const fm = Theory.formFor({ genre: g }), nominal = Theory.FORMS[fm].parts.reduce((s, x) => s + x[1], 0);
    for (let i = 0; i < 12; i++) {
      const p = song(g), r = roles(p), bars = [...p.parts].reduce((s, x) => s + x[1], 0), w = `${g} ${level}: ${shape(p)}`;
      assert.ok(bars >= nominal * 0.5 && bars <= nominal * 1.6, w); assert.equal([...p.parts].filter(x => x[2] === 'final').length, 1, w); assert.ok([...p.parts].every(x => x[1] % 4 === 0 && x[1] >= 4 && Theory.ROLES[x[0]]), w);
      if (['club', 'edm', 'trance'].includes(fm)) assert.ok(r.includes('drop'), w); if (['pop', 'verse-chorus', 'hiphop'].includes(fm)) assert.ok(r.filter(x => x === 'chorus').length >= 2, w);
      const d = p.G?.drums; if (!d?.main) continue;
      for (const rows of [d.main, d.full]) for (const [k, v] of Object.entries(rows)) {
        assert.match(v || '................', /^[xX.]{16}$/, `${w} ${k} ${v}`);
        if (['BD', 'SD', 'CP', 'LT', 'HT', 'RS'].includes(k)) assert.ok(Chance.run(v) < 3, `a roll in the groove: ${w} ${k} ${v}`);
        if (k === 'CB') assert.ok(!v || v === Genres.G[g].drums.main.CB, 'no new cowbell lane');
      }
      if (/^[xX]/.test(Genres.G[g].drums.main.BD || '')) assert.match(d.main.BD, /^[xX]/, `the one stays: ${w}`);
    }
  }
});
test('what the brief or the menu asks for wins', () => {
  reset('wild', 5); for (let i = 0; i < 20; i++) {
    assert.ok(!roles(song('house', { brief: 'a house track with no intro' })).includes('intro')); assert.equal(roles(song('house', { brief: 'start with the drop' }))[0], 'drop');
    assert.equal(shape(song('pop', { fixed: true })), Theory.FORMS.pop.parts.map(x => x[0] + x[1]).join(' ')); assert.ok(song('pop', { want: 40 }).parts.length <= 11);
  }
});
test('fills and builds vary, and none of them is a roll', () => {
  reset('fresh', 9); const rows = { BD: 'X...X...X...X...', SD: '....X.......X...', CH: 'x.x.x.x.x.x.x.x.', LT: '..............x.' }, seen = { fill: new Set(), rise: new Set(), pull: new Set() };
  for (let i = 0; i < 300; i++) for (const how of ['fill', 'rise', 'pull']) { const f = Chance[how]({ role: how === 'fill' ? 'verse' : 'build', energy: 0.7 }, rows, 'house'); seen[how].add(f.name); for (const [k, v] of Object.entries(f.rows || {})) if (k !== 'CH') assert.ok(!/[xX]{3}/.test(v), `${f.name} ${k} ${v}`); }
  assert.ok(seen.fill.size >= 8 && seen.rise.size >= 6 && seen.pull.size >= 5);
});
test('More and Less like this move the chances', () => {
  const share = () => { reset('fresh', 21); let n = 0; for (let i = 0; i < 150; i++) { Chance.recent.length = 0; if (song('pop').tags.includes('beat:a snare on the backbeat')) n++; } return n; };
  Taste.forget(); for (let i = 0; i < 5; i++) Taste.learn('beat:a snare on the backbeat', 0.9, { genre: 'pop' }, 0.3); const up = share(); Taste.forget(); for (let i = 0; i < 5; i++) Taste.learn('beat:a snare on the backbeat', -0.9, { genre: 'pop' }, 0.3); const down = share(); Taste.forget();
  assert.ok(up > down * 1.2, `${up} after liking, ${down} after disliking`);
});

test('in the app', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.instant(page);
    await t.test('a whole song plays through its own form with no rolls, whatever logic is patched', async () => {
      const r = await page.evaluate(async () => {
        const out = [];
        for (const [g, lv] of [['house', 'fresh'], ['pop', 'wild'], ['trap', 'wild']]) {
          Chance.setLevel(lv); await Promise.race([AI.perform(`Design a ${g} patch with logic modules`, '', 'local'), new Promise((_, no) => setTimeout(() => no(new Error('took too long')), 20000))]);
          const E = Engine, d = E.mods.drums, bad = [], modes = new Set(), names = new Set(), run = a => { let m = 0, k = 0; a.forEach(v => { k = v ? k + 1 : 0; m = Math.max(m, k); }); return m; };
          Song.startBar = 0; Song.loop = false; const real = E.at; E.running = true; Song.on = true; E.at = (t, f) => f(); // the bar clock by hand
          for (let b = 0; b < Song.total; b++) {
            E.fire('bar', { bar: b, step: b * 16, time: E.ctx.currentTime + 0.1, dur: 2 }); if (d.next != null) { d.cur = d.next; d.next = null; }
            d.pats[d.cur].forEach((a, i) => { if (!['CH', 'OH', 'CB'].includes(d.INST[i]) && run(a) > 4) bad.push(`${g} bar ${b} ${d.INST[i]} ${a.join('')}`); });
            E.order.forEach(id => { const m = E.mods[id]; if (m.kind === 'Timing') modes.add(m.params.mode.choice); }); Song.sections.forEach(s => ['fill', 'rise', 'pull'].forEach(k => s[k] && names.add(s[k])));
          }
          E.at = real; E.running = false;
          out.push({ g, bad, modes: [...modes], logic: SoundRules.logicDrums(E).length, gap: d.params.gap.choice, rules: SoundRules.check(E).map(x => x.why), names: [...names], form: Song.sections.map(s => s.name).join(', '), last: Song.sections.at(-1).name === Song.sections[Song.cur]?.name });
          Song.stop();
        }
        return out;
      });
      for (const x of r) { assert.deepEqual(x.bad, [], x.form); assert.ok(!x.modes.includes('RATCHET')); assert.deepEqual(x.rules, []); assert.ok(x.names.length >= 2, `${x.names} into the next section`); assert.ok(x.last, `the song reached its end: ${x.form}`); if (x.logic) assert.ok(['1/8', '1/4'].includes(x.gap), 'the drum rests between logic hits'); }
      const ways = new Set(r.flatMap(x => x.names)); assert.ok(ways.size >= 4, `only ${[...ways]} into the next section in three songs`); // one short song can draw as few as two
      assert.ok(r.some(x => x.logic), 'logic still plays the drums');
      assert.equal(await page.evaluate(() => Object.keys(AI.moves).filter(n => n === 'drum roll').length), 0);
    });
    await t.test('Trig gap holds back a trigger input, never the pattern', async () => {
      const r = await page.evaluate(() => {
        const d = Engine.mods.drums, hits = [], real = d.hit, s = Engine.sixteenth(), set = v => d.params.gap.setNorm(d.params.gap.normOf(v)); d.hit = (ins, t) => hits.push(ins); const send = inst => { hits.length = 0; for (let i = 0; i < 16; i++) d.trigIn({ time: 1000 + send.n * 100 + i * s, inst }); send.n++; return hits.length; }; send.n = 0;
        const o = [set('OFF'), send('LT'), set('1/8'), send('LT'), set('1/4'), send('RS')]; set('OFF'); d.hit = real; return [o[1], o[3], o[5]];
      });
      assert.deepEqual(r, [16, 8, 4]);
    });
    await t.test('the Variety menu is remembered', async () => {
      const v = await page.evaluate(() => { const e = document.querySelector('#variety'); e.value = 'familiar'; e.dispatchEvent(new Event('change')); return [Chance.level, localStorage.getItem('patchmind.variety')]; });
      assert.deepEqual(v, ['familiar', 'familiar']);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
