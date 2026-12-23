// The eleven hardware-inspired modules and Totentanz, in the real app: every one sounds, the voices are in tune, the grooveboxes keep
// their patterns through a save, and the performer can add and play each of them without breaking a sound rule.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');

test('hardware modules sound', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    const r = await page.evaluate(async () => {
      const E = Engine, out = {}; Mix.on = false;
      const lead = UI.createModule('Chameleon'); E.connect({ mod: 'seq1', port: 'NOTE' }, { mod: lead, port: 'NOTE' });
      for (const kind of ['Fathom', 'Brick', 'Knuckle', 'Undertow', 'Murmur', 'Oddling', 'Marrow', 'Satchel', 'Petri', 'Dusk', 'Smudge', 'Totentanz']) {
        const id = UI.createModule(kind), m = E.mods[id];
        if (m.ins.IN) E.connect({ mod: lead, port: 'OUT' }, { mod: id, port: 'IN' });
        if (m.ins.CLK) E.connect({ mod: 'clock', port: 'CLK' }, { mod: id, port: 'CLK' });
        if (['Oddling', 'Marrow', 'Satchel'].includes(kind)) E.connect({ mod: 'seq1', port: 'NOTE' }, { mod: id, port: 'NOTE' });
        E.connect({ mod: id, port: 'OUT' }, { mod: 'mixer', port: 'IN8' }); if (!E.running) E.start(); await wait(1200);
        const x = await rec(m.outs.OUT.node, 2200); let s = 0, p = 0; for (const v of x) { s += v * v; p = Math.max(p, Math.abs(v)); } out[kind] = { db: 10 * Math.log10(s / x.length + 1e-12), p }; UI.removeModule(id, true);
      }
      return out;
    });
    t.diagnostic(JSON.stringify(r));
    for (const [k, { db, p }] of Object.entries(r)) { assert.ok(db > -45, `${k} is silent (${db.toFixed(0)} dB)`); assert.ok(p < 1 && db < -8, `${k} is too loud (${db.toFixed(0)} dB, peak ${p.toFixed(2)})`); }
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('the performer plays the hardware modules, and they save', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.instant(page);
    const r = await page.evaluate(async () => {
      const E = Engine, ai = AI.parts, out = [], wrong = new Set(), base = new Set(E.order), errs = () => [...document.querySelectorAll('#log .err')].map(x => x.textContent);
      AI.prof = { tr: { aggression: 0.5, calm: 0.4, chaos: 0.5 }, genre: 'techno', task: '', persona: '' }; AI.busy = true;
      // switch positions the performer names must exist
      const known = acts => { for (const x of acts) { const m = x.do === 'knob' && E.mods[x.mod]; if (m && (!m.params[x.key] || (typeof x.to === 'string' && m.params[x.key].normOf(x.to) == null))) wrong.add(`${x.mod}.${x.key} = ${x.to}`); } };
      const names = Object.keys(ai.MOVES), play = names.slice(names.indexOf('add FM groovebox'), names.indexOf('build analog voice')).filter(n => !n.startsWith('add '));
      await ai.runAll([{ do: 'add', type: 'Chameleon', id: 'cham' }, { do: 'patch', from: 'seq1.NOTE', to: 'cham.NOTE' }, { do: 'route', mod: 'cham', level: 0.5, send: 0 }]); base.add('cham');
      const used = new Set();
      for (const [mv, kind] of ai.WILD.slice(ai.WILD.findIndex(w => w[1] === 'Fathom')).slice(0, 12)) {
        AI.lastAdd = -1e9; if (!ai.MOVES[mv].ok()) { out.push({ kind, ok: false }); continue; }
        const acts = ai.MOVES[mv].make(); await ai.runAll(acts); known(acts); const id = E.order.find(i => E.mods[i].kind === kind), m = E.mods[id];
        for (const n of play) if (ai.MOVES[n].ok()) for (let k = 0; k < 3; k++) { used.add(n); const a = ai.MOVES[n].make(); known(a); await ai.runAll(a); }
        for (const role of ['intro', 'verse', 'drop', 'break']) await ai.runAll(AI.hwShift(role));
        let same = true; if (m.getData) { const d = JSON.stringify(m.getData()); const two = E.mods[UI.createModule(kind)]; two.setData(JSON.parse(d)); same = JSON.stringify(two.getData()) === d; UI.removeModule(two.id, true); }
        out.push({ kind, ok: true, heard: ai.routed(id), dry: SoundRules.dry(E).includes(id), rules: SoundRules.check(E).filter(x => x.mod === id).map(x => x.why), same });
        for (const i of E.order.filter(i => !base.has(i))) UI.removeModule(i, true);
        if (!ai.routed('cham')) await ai.runAll([{ do: 'route', mod: 'cham', level: 0.5, send: 0 }]);
      }
      return { out, wrong: [...wrong], unused: play.filter(n => !used.has(n)), errs: errs() };
    });
    for (const x of r.out) assert.deepEqual(x, { kind: x.kind, ok: true, heard: true, dry: false, rules: [], same: true });
    assert.equal(r.out.length, 12); assert.deepEqual(r.wrong, []); assert.deepEqual(r.unused, [], 'moves that never had a chance'); assert.deepEqual(r.errs, []); assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('Totentanz: its steps, its dancers and its body count', { skip: P.skip }, async () => {
  const { page, errors, close } = await P.open();
  try {
    const r = await page.evaluate(() => {
      const E = Engine, id = UI.createModule('Totentanz'), m = E.mods[id], say = a => Manual.check({ do: 'program', mod: id, ...a }), out = {}, trig = { KICK: 0, BODY: 0 }, real = Math.random;
      for (const k of Object.keys(trig)) m.outs[k].targets.push({ handler: () => trig[k]++ });
      const bar = () => { for (let i = 0; i < 16; i++) m.ins.CLK.handler({ time: E.ctx.currentTime + 1, step: i, dur: 0.1 }); }, count = () => { trig.KICK = 0; bar(); return trig.KICK; };
      out.pit = count(); m.dance('KICK', false); out.resting = count(); m.dance('KICK', true);
      m.write('KICK', 'X...............'); out.own = [m.params.groove.choice, count()];
      Math.random = () => 0; m.bodies = 0; trig.BODY = 0; for (let i = 0; i < 24; i++) bar(); Math.random = real; out.bodies = [m.bodies, trig.BODY];
      out.good = [say({ call: 'write', args: ['RIFF', 'x.xX..x.x.xX.xx.', [0, 0, 1]] }), say({ call: 'dance', args: ['THROAT', false] })];
      out.bad = [say({ call: 'write', args: ['SNARE', 'x...............'] }), say({ call: 'write', args: ['KICK', 'x..'] }), say({ call: 'mute', args: [0, true] })].map(x => typeof x);
      m.write('RIFF', 'X...............', [99]); out.deg = m.deg[0]; m.params.groove.setNorm(0); out.back = m.lines.KICK === Totentanz.GROOVES.PIT.KICK;
      out.gate = E.canConnect({ mod: 'clock', port: 'BAR' }, { mod: id, port: '@short' });
      return out;
    });
    assert.deepEqual(r, { pit: 4, resting: 0, own: ['OWN', 1], bodies: [24, 2], good: [null, null], bad: ['string', 'string', 'string'], deg: 7, back: true, gate: true }); assert.deepEqual(errors, []);
  } finally { await close(); }
});
