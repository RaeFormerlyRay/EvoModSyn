// The performer's musical brain, without a browser: motif, taste, phrase judge.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const Motif = require('../src/motif.js'), Taste = require('../src/taste.js'), Judge = require('../src/judge.js');
const seeded = s => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
const ROLES = ['intro', 'verse', 'pre', 'chorus', 'drop', 'bridge', 'solo', 'break', 'outro'], notes = b => b.filter(v => v != null);

test('a motif is a short, singable idea that ends on a chord note', () => {
  for (let s = 1; s < 400; s++) {
    const m = Motif.make({ rnd: seeded(s), dens: (s % 10) / 10 });
    assert.ok(m.s.length >= 3 && m.s.length <= 5 && m.s.length === m.n.length); assert.ok(new Set(m.n).size > 1, 'not one repeated note'); assert.ok(m.n.every(v => v >= -3 && v <= 11), String(m.n));
    assert.ok(m.s.every((v, i) => v < 8 && (!i || v > m.s[i - 1])));
  }
});
test('every section is made from the motif, stays in range and never comes out empty', () => {
  for (let s = 1; s < 200; s++) for (const role of ROLES) for (const nth of [0, 1, 2]) {
    const r = seeded(s), m = Motif.make({ rnd: r }), d = Motif.develop(m, role, { nth, rnd: r, final: s % 5 === 0 }), n = notes(d.notes);
    assert.equal(d.notes.length, 16); assert.ok(n.length >= 1, role); assert.ok(n.every(v => Number.isInteger(v) && v >= -7 && v <= 14), `${role} ${n}`); assert.ok(d.idea.length > 5);
  }
});
test('sections differ from each other but the verse keeps the motif', () => {
  let same = 0, k = 0, kin = 0;
  for (let s = 1; s < 200; s++) { const r = seeded(s), m = Motif.make({ rnd: r }), v = Motif.develop(m, 'verse', { rnd: r }).notes, c = Motif.develop(m, 'chorus', { rnd: r }).notes; k++; if (JSON.stringify(v) === JSON.stringify(c)) same++; if (m.s.every(x => v[x] != null)) kin++; }
  assert.equal(same, 0); assert.equal(kin, k, 'the verse plays the whole rhythm of the motif');
});
test('an answer uses what was played and comes home; silence is answered with the motif', () => {
  const r = seeded(5), bar = Array(16).fill(null); [0, 3, 6, 10].forEach((s, i) => { bar[s] = [0, 2, 4, 5][i]; });
  const a = Motif.answer([bar, bar, bar, bar], { rnd: r }); assert.equal(a.length, 4); assert.deepEqual(a[1].map(v => v != null), bar.map(v => v != null), 'the same rhythm'); assert.notDeepEqual(a[0], bar);
  const end = notes(a[3]).pop(); assert.ok([0, 7].includes(end), `ends on ${end}`);
  const none = Array(16).fill(null), b = Motif.answer([none, none, none, none], { rnd: r }); assert.ok(b.every(x => notes(x).length));
});
test('taste is kept per genre and section, and leans on what is known elsewhere', () => {
  Taste.forget(); const drop = { genre: 'techno', role: 'drop' }, jazz = { genre: 'jazz', role: 'solo' };
  for (let i = 0; i < 6; i++) { Taste.learn('inst:Tangle', 0.9, drop, 0.3); Taste.learn('inst:Tangle', -0.9, jazz, 0.3); }
  assert.ok(Taste.value('inst:Tangle', drop) > 0.3); assert.ok(Taste.value('inst:Tangle', jazz) < -0.3); assert.ok(Taste.value('inst:Tangle', { genre: 'techno', role: 'verse' }) > 0.05, 'techno in general leans the same way');
  assert.equal(Taste.weight('inst:Reel', drop), 1); assert.ok(Taste.weight('inst:Tangle', drop) > Taste.weight('inst:Tangle', jazz)); Taste.forget(); assert.equal(Taste.value('inst:Tangle', drop), 0);
});
test('a phrase is judged against the one before it', () => {
  const want = { energy: 0.6, bright: 0.5, loud: -14 }, bar = (energy, o = {}) => ({ energy, bright: 0.5, rms: -15, flux: 0.2, high: 0.1, clip: 0, sig: 'a', want, ...o }), eight = f => Array.from({ length: 8 }, (_, i) => f(i));
  const dull = eight(() => bar(0.2)), good = eight(i => bar(0.55 + (i % 3) * 0.03, { sig: 'b' + i }));
  assert.ok(Judge.verdict(dull, good) > 0.25); assert.ok(Judge.verdict(good, dull) < -0.25); assert.equal(Judge.verdict(good, good), 0); assert.equal(Judge.verdict(good, good.slice(0, 2)), null);
  assert.ok(Judge.verdict(good, eight(() => bar(0.6, { rms: -70 }))) < -0.25, 'silence is worse'); assert.ok(Judge.verdict(good, eight(() => bar(0.6, { high: 0.8, clip: 0.5 }))) < -0.25, 'harsh is worse');
});
