// The studio gear and the mixing desk. The sound cores run here without a browser (cores.js), so their curves, pitches and
// levels can be measured exactly; the panels, the desk and the performer are tested in the real app.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js'), C = require('./cores.js');
const { rms, db, tone } = C, sr = 48000, sine = (f, a = 0.25) => i => a * Math.sin(2 * Math.PI * f * i / sr);

test('studio cores', async t => {
  const S = C.load(sr), types = k => S.specs[k].types.map((x, i) => [x.name, i]);
  // a rough drum loop, so that every detector and gate has something to do
  const loop = i => { const p = i % 24000, q = i % 12000; return 0.5 * Math.exp(-p / 5000) * Math.sin(2 * Math.PI * 55 * p / sr) + (q < 3000 ? 0.12 * Math.exp(-q / 700) * Math.sin(i * i * 0.37) : 0); };
  await t.test('every design of every module sounds, and stays in bounds with all knobs at either end', () => {
    for (const [kind, sp] of Object.entries(S.specs)) for (const [name, type] of types(kind)) {
      const ok = (set, what, loud) => { const r = S.run(kind, { ...set, type }, loop, 0.5); let p = 0; for (const x of [r.L, r.R, ...r.cv]) for (const v of x) { assert.ok(Number.isFinite(v), `${kind} ${name}, ${what}: not a number`); p = Math.max(p, Math.abs(v)); } assert.ok(p <= 1.5, `${kind} ${name}, ${what}: peak ${p.toFixed(2)}`); if (loud) { const d = db(rms(r.L)) - db(rms(Float32Array.from({ length: 24000 }, (_, i) => loop(i)))); assert.ok(d > (/Wire/.test(name) ? -16 : -12) && d < 8, `${kind} ${name} changes the level by ${d.toFixed(1)} dB`); } };
      ok({}, 'as it starts', true); for (const end of [0, 1]) ok(Object.fromEntries(sp.knobs.map(([k, , o = {}]) => [k, o.steps ? end * (o.steps.length - 1) : end ? o.max ?? 1 : o.min ?? 0])), end ? 'all up' : 'all down');
    }
  });
  await t.test('the equalisers draw the curves they promise', () => {
    const at = (set, f) => db(tone(S.run('Parametric', { drive: 0, ...set }, sine(f, 0.05), 0.5).L, f, sr) / 0.05), bell = { t3: 1, f3: 1000, g3: 9, q3: 1.4 };
    assert.ok(Math.abs(at(bell, 1000) - 9) < 0.3); assert.ok(Math.abs(at(bell, 60)) < 0.4); assert.ok(at({ t1: 4, f1: 400, q1: 0.7 }, 100) < -18, 'low cut'); assert.ok(Math.abs(at({}, 1000)) < 0.2, 'flat when nothing is on');
    const trick = f => db(tone(S.run('ProgramEQ', { lb: 0.8, lc: 0.8, hb: 0, drive: 0 }, sine(f, 0.05), 0.5).L, f, sr) / 0.05); assert.ok(trick(50) > trick(1000) + 1 && trick(320) < trick(1000), `boost and cut together lift the bottom and dip above it: ${trick(50).toFixed(1)} ${trick(320).toFixed(1)} ${trick(1000).toFixed(1)}`);
  });
  await t.test('compressors hold the level, valves add even harmonics, and the reverb decays as long as the knob says', () => {
    for (const [name, type] of types('Leveler')) { const g = a => db(rms(S.run('Leveler', { type, thr: -30, ratio: 0.7, auto: 0 }, sine(300, a), 1.2).L, 48000)); assert.ok(g(0.5) - g(0.05) < 15, `${name}: 20 dB in, ${(g(0.5) - g(0.05)).toFixed(1)} dB out`); }
    const even = type => { const r = S.run('Preamp', { type, gain: 15 }, sine(200), 0.8); return db(tone(r.L, 400, sr)) - db(tone(r.L, 200, sr)); }; assert.ok(even(4) > even(3) + 20, 'the valve leans to one side, the op-amp does not');
    const tail = decay => { const r = S.run('EchoRoom', { decay, mix: 1 }, i => i < 2400 ? 0.4 * Math.sin(i * 0.1) : 0, 2.5); return db(rms(r.L, 72000, 96000)) - db(rms(r.L, 4800, 14400)); }; assert.ok(tail(0.8) > tail(0.25) + 15);
  });
  await t.test('pitch shifters and feedback play in tune', () => {
    const r = S.run('Harmonizer', { type: 1, semi: 12, fine: 0, rough: 0, two: 0, fb: 0, mix: 1 }, sine(220), 1.5); assert.ok(tone(r.L, 440, sr) > 10 * tone(r.L, 220, sr));
    const h = S.run('ValveAmp', { howl: 0.9, note: 55, gain: 0.6 }, i => i < 4000 ? 0.3 * Math.sin(i * 0.1) : 0, 2), f = [185, 196, 208].map(x => tone(h.L, x, sr)); assert.ok(f[1] > 3 * f[0] && f[1] > 3 * f[2], 'the amp howls at the note it is set to');
  });
  await t.test('loudness is measured as BS.1770 says', () => { const r = S.run('MeterBridge', {}, sine(997, 0.0708), 3); assert.ok(Math.abs(r.seen.M + 23) < 0.6, `${r.seen.M} LUFS for a sine at -23`); });
});

test('studio modules in the app', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    await t.test('each design has a painted faceplate, its own name, and room for its knobs above the jacks', async () => {
      const r = await page.evaluate(async () => {
        const bad = []; Mix.on = false; const kinds = [...AI.parts.STUDIO, 'MeterBridge', 'Mixer'];
        for (const k of kinds) {
          const id = UI.createModule(k), m = Engine.mods[id], el = UI.modEls[id], names = new Set(); el.scrollIntoView({ block: 'center' }); await wait(700); // a panel takes its final layout once it is in view
          for (let i = 0; i < m.types.length; i++) {
            m.params.type.setNorm(i / (m.types.length - 1)); await wait(25); names.add(el.querySelector('.nm').textContent); const pl = m.types[i].plate; if (!Panels.F[pl]) bad.push(`${k} ${m.types[i].name}: no plate`); else if (!(await fetch(`assets/panels/${pl}.webp`)).ok) bad.push(`${pl}.webp is not painted`);
            const low = Math.max(...[...el.querySelectorAll('.mod-b .knob')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().bottom)), top = el.querySelector('.jacks').getBoundingClientRect().top; if (low > top + 10) bad.push(`${k}: knobs run ${Math.round(low - top)} px into the jacks`);
          }
          if (names.size !== m.types.length) bad.push(`${k}: ${names.size} names for ${m.types.length} designs`); UI.removeModule(id, true);
        } return bad;
      }); assert.deepEqual(r, []);
    });
    await t.test('the desk: flat it changes nothing; EQ, low cut, Squeeze, groups, aux and scenes do their work', async () => {
      const r = await page.evaluate(async () => {
        const E = Engine, id = UI.createModule('Mixer'), m = E.mods[id], ctx = E.ctx, o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0.3; o.connect(g); o.start(); const quiet = UI.createModule('Fathom'), cab = E.connect({ mod: quiet, port: 'OUT' }, { mod: id, port: 'IN1' }); if (!cab && !E.findCable(id, 'IN1')) throw new Error('no cable'); g.connect(m.ch[0].inp); await wait(100); // a channel is only worked out while it has a cable const q = ctx.createGain(); q.gain.value = 0; m.outs.OUT.node.connect(q); q.connect(E.out); m.outs.AUX.node.connect(q);
        const set = (k, v) => m.params[k].setNorm(m.params[k].normOf ? (typeof v === 'string' ? m.params[k].normOf(v) : v) : v), lvl = async (f, node = m.outs.OUT.node) => { o.frequency.value = f; await wait(250); const x = await rec(node, 250); let s = 0; for (const v of x) s += v * v; return 10 * Math.log10(s / x.length + 1e-12); };
        for (const k of ['s1', 'dly', 'verb']) set(k, 0); const out = {}; out.flat = await lvl(1000); out.low = await lvl(100); set('c1', 0.7); out.cut = await lvl(100); set('c1', 0); out.back = await lvl(100); set('e1', 1); out.mid = await lvl(1100); set('e1', 0.6);
        set('k1', 0.9); await wait(300); out.squeeze = await lvl(1000); out.gr = m.gr[0]; set('k1', 0); await wait(100); out.off = await lvl(1000);
        set('g1', 'A'); set('ga', 0); out.group = await lvl(1000); set('ga', 0.7); set('g1', 'MAIN'); set('x1', 1); out.aux = await lvl(1000, m.outs.AUX.node); set('x1', 0);
        set('type', 'Valve desk 51'); set('drive', 0.6); await wait(300); out.valve = await lvl(1000); set('drive', 0); set('type', 'Clean desk');
        set('l1', 0.7); m.store(0); set('l1', 0.2); set('m2', 'ON'); m.store(1); set('scene', 1); set('scene', 0); out.a = m.params.l1.n; set('scene', 0.5); out.half = m.params.l1.n; out.saved = JSON.stringify(m.getData()).length > 100; o.stop(); UI.removeModule(quiet, true); UI.removeModule(id, true); return out;
      }); t.diagnostic(JSON.stringify(r)); const near = (a, b, d = 1) => Math.abs(a - b) < d;
      assert.ok(near(r.low, r.flat)); assert.ok(r.cut < r.low - 15); assert.ok(near(r.back, r.low)); assert.ok(near(r.mid - r.flat, 12, 1.5)); assert.ok(r.gr > 1, `Squeeze takes ${r.gr} dB`); assert.ok(near(r.squeeze, r.flat, 8), `and makes up for it: ${r.squeeze} against ${r.flat}`); assert.ok(near(r.off, r.flat)); assert.ok(r.group < -70); assert.ok(r.aux > -30); assert.ok(near(r.valve, r.flat, 6)); assert.ok(near(r.a, 0.7, 0.01) && near(r.half, 0.45, 0.02)); assert.ok(r.saved);
    });
    await t.test('drawing on the eight-band EQ, and its bands survive a save', async () => {
      const r = await page.evaluate(async () => { const id = UI.createModule('Parametric'), m = Engine.mods[id]; m.band(3, 'BELL', 800, 6, 1.2, 0); const d = JSON.stringify(m.getData()), t = Mods.make('Parametric', 'zz'); t.setData(JSON.parse(d)); const o = { shape: m.params.t3.choice, f: m.v('f3'), g: m.v('g3'), same: JSON.stringify(t.getData()) === d }; UI.removeModule(id, true); return o; });
      assert.equal(r.shape, 'BELL'); assert.ok(Math.abs(r.f - 800) < 10 && Math.abs(r.g - 6) < 0.1 && r.same, JSON.stringify(r));
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});

test('the performer adds and plays the studio gear', { skip: P.skip }, async () => {
  const { page, errors, close } = await P.open();
  try {
    await P.instant(page);
    const r = await page.evaluate(async () => {
      const E = Engine, ai = AI.parts, out = [], wrong = new Set(), used = new Set(), base = new Set(E.order);
      AI.prof = { tr: { aggression: 0.5, calm: 0.4, chaos: 0.5 }, genre: 'soul', task: '', persona: '' }; AI.busy = true;
      const known = acts => { for (const x of acts) { const m = E.mods[x.mod]; if (x.do === 'knob' && m && (!m.params[x.key] || (typeof x.to === 'string' && m.params[x.key].normOf(x.to) == null) || (typeof x.to === 'number' && !(x.to >= 0 && x.to <= 1)))) wrong.add(`${x.mod}.${x.key} = ${x.to}`); if (x.do === 'insert' && m == null) for (const [k, v] of Object.entries(x.set)) { const p = Mods.make(x.type, 'zz').params[k]; if (!p || (typeof v === 'string' && p.normOf(v) == null)) wrong.add(`${x.type}.${k} = ${v}`); } } return acts.map(a => a.do === 'wait' ? { ...a, sec: 0 } : a); };
      const names = Object.keys(ai.MOVES), mine = names.slice(names.indexOf('add leveler'), names.indexOf('squeeze a channel') + 1), play = mine.filter(n => !n.startsWith('add '));
      await ai.runAll([{ do: 'add', type: 'Chameleon', id: 'cham' }, { do: 'patch', from: 'seq1.NOTE', to: 'cham.NOTE' }, { do: 'route', mod: 'cham', level: 0.5, send: 0 }]); base.add('cham');
      const clean = async () => { for (const i of E.order.filter(i => !base.has(i))) UI.removeModule(i, true); if (!E.findCable('monitor', 'IN')) await ai.runAll([{ do: 'patch', from: 'mixer.OUT', to: 'monitor.IN' }]); for (const i of base) if (SoundRules.SOURCES.has(E.mods[i].kind) && !ai.routed(i) && i !== 'geiger') await ai.runAll([{ do: 'route', mod: i, level: 0.5, send: 0 }]); };
      for (const [mv, kind] of ai.WILD.filter(w => mine.includes(w[0]))) for (let round = 0; round < 3; round++) {
        AI.lastAdd = -1e9; if (!ai.MOVES[mv].ok()) { out.push(`${kind}: the move is not possible`); break; }
        await ai.runAll(known(ai.MOVES[mv].make())); const id = E.order.find(i => E.mods[i].kind === kind); if (!id) { out.push(`${kind} was not added`); break; }
        if (kind !== 'MeterBridge' && !ai.routed(id)) out.push(`${kind} is not heard`); if (!E.mods[id].ins.IN || !E.findCable(id, 'IN')) out.push(`${kind} hears nothing`); if (E.mods.cham && !ai.routed('cham')) out.push(`${kind} cut the voice off`);
        for (const n of play) if ((AI.lastAdd = -1e9) && ai.MOVES[n].ok()) { used.add(n); await ai.runAll(known(ai.MOVES[n].make())); }
        for (const s of ['intro', 'verse', 'drop', 'break']) await ai.runAll(known(AI.studioShift(s))); const bad = SoundRules.check(E).filter(x => x.mod === id); if (bad.length) out.push(`${kind}: ${bad[0].why}`); await clean();
      }
      for (const [k, d] of Object.entries(ai.MODT)) if (ai.STUDIO.includes(k)) for (const [p] of d) if (!Mods.make(k, 'zz').params[p]?.modable) out.push(`${k}.${p} cannot be modulated`);
      for (const T of [ai.GATED, ai.STEPPED]) for (const [k, d] of Object.entries(T)) if (ai.STUDIO.includes(k)) for (const [p] of d) if (!Mods.make(k, 'zz').params[p]?.steps) out.push(`${k}.${p} is not a switch`);
      return { out, wrong: [...wrong], unused: play.filter(n => !used.has(n)), errs: [...document.querySelectorAll('#log .err')].map(x => x.textContent) };
    });
    assert.deepEqual(r, { out: [], wrong: [], unused: [], errs: [] }); assert.deepEqual(errors, []);
  } finally { await close(); }
});
