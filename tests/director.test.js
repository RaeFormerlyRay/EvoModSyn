// director.test.js: the performer that does what is typed, with a stand-in for Claude that answers from a script. What is
// tested is everything around Claude: what it is told, what is done with its answer, and what the person is told when it fails.
'use strict';
const test = require('node:test'), assert = require('node:assert');
const { open, instant, chromium } = require('./page.js');
const skip = !chromium && 'Playwright is not installed';
const TASK = "use Fathom 2 to make a song like it's from Druqs", NOISE = 'You are a noise musician who loves aggressive, hard hitting EDM';
const READ = { reading: 'A new piece on Fathom in the manner of Drukqs.', kind: 'song', minutes: 0.5, asks: [{ ask: 'use Fathom 2', how: 'two Fathoms make every sound', check: { type: 'module', kind: 'Fathom', min: 2 } }, { ask: 'nothing else', how: 'only Fathoms', check: { type: 'only', kinds: ['Fathom'] } }, { ask: 'a song', how: 'an intro, a middle, an end', check: { type: 'minutes', min: 0.3, max: 0.6 } }, { ask: "like it's from Druqs", how: 'drums that never repeat a bar', check: null }],
  reference: { name: 'Drukqs', by: 'Aphex Twin', side: 'the frantic side', character: ['137 to 168 BPM'], facts: [{ text: 'made with trackers', url: 'https://example.com/a' }, { text: 'bad link', url: 'javascript:alert(1)' }] }, listen: ['R1', 'R99999'], genre: 'jungle', unsure: ['I read "Fathom 2" as two of them.'],
  plan: { title: 'Vorsk', bpm: 138, root: 'D', scale: 'MINOR', swing: 0, sound: 'dry and close', modules: [{ id: 'fathom', type: 'Fathom', role: 'drums' }, { id: 'fathom2', type: 'Fathom', role: 'melody' }, { id: 'halls', type: 'Halls', role: 'room' }, { id: 'x', type: 'NoSuchModule' }], form: [{ name: 'In', bars: 4, what: 'drums alone' }] } };
const steps = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i * 2, { d: i % 7, v: 0.4 + 0.1 * (i % 5) }]));
const LINES = [
  { do: 'say', text: 'Wiring the clock' }, { do: 'patch', from: 'clock.CLK', to: 'fathom.CLK' }, { do: 'patch', from: 'clock.CLK', to: 'fathom2.CLK' },
  { do: 'program', mod: 'fathom', call: 'load', args: [0, 'KICK'] }, { do: 'program', mod: 'fathom', call: 'sound', args: [0, { mach: 'DRUM', tune: -3 }] }, { do: 'program', mod: 'fathom', call: 'write', args: [0, 0, { len: 32, steps: steps(16) }] }, { do: 'program', mod: 'fathom', call: 'write', args: [1, 0, { len: 48, steps: steps(20) }] },
  { do: 'program', mod: 'fathom2', call: 'write', args: [0, 0, { len: 32, steps: steps(9) }] }, { do: 'knob', mod: 'fathom2', key: 'bright', val: 0.3 }, { do: 'knob', mod: 'fathom2', key: 'nosuchknob', val: 0.3 },
  { do: 'route', mod: 'fathom', level: 0.7 }, { do: 'route', mod: 'fathom2', level: 0.5 }, { do: 'insert', type: 'Phaser', id: 'ph', into: 'fathom' },
  { section: 'In', bars: 4, energy: 0.3, do: [{ at: 0, do: 'program', mod: 'fathom2', call: 'mute', args: [0, true] }] }, { section: 'Middle', bars: 8, energy: 0.8, chords: [0, 3], barsPer: 2, do: [{ at: 0, do: 'select', mod: 'fathom', pat: 'B' }, { at: 2, do: 'knob', mod: 'fathom2', key: 'bright', val: 0.8, bars: 4 }] }, { section: 'End', bars: 5, energy: 0.2, do: [] }];
const nd = a => a.map(x => JSON.stringify(x)).join('\n'), of = id => LINES.filter(l => l.mod === id || l.to?.startsWith(id + '.'));
const WHOLE = [nd([LINES[0], ...of('fathom')]), nd(of('fathom2')), nd(LINES.filter(l => l.section || l.do === 'insert'))]; // a part each, then the form

// answers in turn: a string is streamed in pieces, {code} is an error
const claude = (page, answers, search = true) => page.evaluate(([answers, search]) => {
  window.asked = []; let i = 0;
  AI.claude = async (prompt, o = {}) => { asked.push({ prompt, web: !!o.webSearch }); const a = answers[Math.min(i++, answers.length - 1)]; if (a.code) throw Object.assign(new Error(a.code), a); for (let n = 200; n < a.length; n += 777) { o.onText?.({ text: a.slice(0, n) }); await new Promise(r => setTimeout(r, 1)); if (o.signal?.aborted) throw Object.assign(new Error('aborted'), { code: 'aborted' }); } return { text: a, truncated: false, sources: [{ title: 'S', url: 'https://example.com/s' }] }; };
  AI.claude.limits = async () => ({ webSearch: search }); document.querySelector('#brain').value = 'claude'; window.lines = () => [...document.querySelectorAll('#log div')].map(e => e.textContent).join('\n');
}, [answers, search]);

test('the performer does what is typed', { skip, timeout: 120000 }, async t => {
  const { page, errors, close } = await open();
  try {
    await instant(page);
    await t.test('the request that was read as "noise": two Fathoms, the album it means, and the form as written', async () => {
      await claude(page, [JSON.stringify(READ), ...WHOLE, '{"do":"insert","type":"Halls","id":"h2","into":"fathom2"}\n{"do":"remove","mod":"halls"}']);
      const r = await page.evaluate(async ([task, who]) => {
        const steps = [], real = Engine.start; Engine.start = () => { Engine.running = true; }; const p = Director.perform(task, who); const t0 = Date.now(); while (!Director.playing && Date.now() - t0 < 25000 && AI.busy) await new Promise(r => setTimeout(r, 10));
        const at = {}, f = Engine.mods.fathom, g = Engine.mods.fathom2, look = () => ({ sec: Director.now?.name, pat: f.next ?? f.cur, muted: g.tr[0].mute, bright: g.params.bright.n });
        const out = { playing: Director.playing, checks: Director.checks, asked, log: lines(), kinds: Engine.order.map(id => Engine.mods[id].kind), bpm: Engine.bpm, roots: [f.params.root.choice, g.params.root.choice], len: f.banks[1][0].len, brief: document.querySelector('#brief').textContent, bad: document.querySelectorAll('#brief a[href^="javascript"]').length };
        const hooks = Engine.onStep.splice(0); // the steps come from here, not from the engine's own clock
        for (let s = 0; s < 17 * 16; s++) { for (const h of hooks) h(s, Engine.ctx.currentTime); if ([2, 64, 97, 128, 170].includes(s)) { await new Promise(r => setTimeout(r, 5)); at[s] = look(); } }
        Engine.onStep.push(...hooks); AI.stop(); await p; Engine.running = false; Engine.start = real; return { ...out, at };
      }, [TASK, NOISE]);
      assert.ok(r.playing, r.log); assert.deepStrictEqual(r.checks, [true, true, true, null], r.log);
      assert.match(r.asked[0].prompt, /use Fathom 2 to make a song like it's from Druqs/); assert.ok(r.asked[0].web, 'it may search the web'); assert.match(r.asked[1].prompt, /MEASURED BY LISTENING[\s\S]*Drukqs/); assert.ok(!r.asked[1].web);
      assert.match(r.asked[1].prompt, /drums on Fathom/); assert.match(r.asked[2].prompt, /WRITTEN ALREADY[\s\S]*"id":"fathom"/); assert.match(r.asked[4].prompt, /fathom2 goes straight into the mixer/); assert.match(r.asked[4].prompt, /nosuchknob/);
      assert.strictEqual(r.kinds.filter(k => k === 'Fathom').length, 2); assert.ok(Math.abs(r.bpm - 138) < 0.6); assert.deepStrictEqual(r.roots, ['D', 'D']); assert.strictEqual(r.len, 48);
      assert.match(r.brief, /two of them[\s\S]*made with trackers[\s\S]*Listened to: Drukqs/); assert.strictEqual(r.bad, 0); assert.ok(!/genre/i.test(r.log), r.log);
      assert.ok(r.at[2].muted); assert.strictEqual(r.at[64].pat, 1, 'pattern B from the first beat of Middle'); assert.ok(r.at[97].bright > 0.3 && r.at[97].bright < r.at[128].bright && Math.abs(r.at[170].bright - 0.8) < 0.02, JSON.stringify(r.at));
    });
    await t.test('a change changes one thing and leaves the rest', async () => {
      await claude(page, ['{"do":"say","text":"Brighter"}\n{"do":"knob","mod":"fathom2","key":"bright","val":0.9}']);
      const r = await page.evaluate(async () => { const rest = () => JSON.stringify([Engine.order, Engine.cables.length, Engine.mods.fathom2.banks]), a = rest(); await Director.step('make the melody brighter', ''); return { same: a === rest(), bright: Engine.mods.fathom2.params.bright.n, prompt: asked[0].prompt }; });
      assert.ok(r.same); assert.ok(Math.abs(r.bright - 0.9) < 0.01); assert.match(r.prompt, /CHANGE: "make the melody brighter"/);
    });
    await t.test('checks can fail, and the person is told', async () => {
      const read = { ...READ, asks: [{ ask: 'no drums', how: 'none', check: { type: 'without', kinds: ['drums'] } }, { ask: 'at 90', how: '90', check: { type: 'tempo', min: 90, max: 90 } }, { ask: 'in F#', how: 'F#', check: { type: 'key', root: 'F#', scale: 'MAJOR' } }] };
      await claude(page, [JSON.stringify(read), ...WHOLE, '', '']);
      const r = await page.evaluate(async () => { Engine.start = () => {}; const p = Director.perform('no drums', ''); const t0 = Date.now(); while (!Director.playing && Date.now() - t0 < 25000 && AI.busy) await new Promise(r => setTimeout(r, 10)); const o = { c: Director.checks, log: lines(), n: asked.length }; AI.stop(); await p; return o; });
      assert.deepStrictEqual(r.c, [false, false, false], r.log); assert.match(r.log, /not managed: no drums/); assert.ok(r.n <= 6, 'it does not keep asking');
    });
    await t.test('when Claude cannot be reached nothing is changed, and it says why', async () => {
      for (const [code, say] of [['rate_limited', /usage limit/], ['not_granted', /permission/], ['zzz', /could not be reached/]]) {
        await claude(page, [{ code }]); const r = await page.evaluate(async () => { const a = Engine.order.join(), n = Engine.cables.length; await Director.perform('anything', ''); return { same: a === Engine.order.join() && n === Engine.cables.length, busy: AI.busy, said: document.querySelector('#thought').textContent, n: asked.length }; });
        assert.ok(r.same && !r.busy); assert.match(r.said, say); assert.strictEqual(r.n, 1);
      }
      await claude(page, ['I would rather chat.']); assert.match(await page.evaluate(async () => { await Director.perform('anything', ''); return document.querySelector('#thought').textContent; }), /could not be read/);
    });
    await t.test('it breaks off after the first part: that part is playing, it says so, and Carry on finishes the piece', async () => {
      await claude(page, [JSON.stringify(READ), WHOLE[0], { code: 'rate_limited' }, WHOLE[1], { code: 'upstream_error' }, { code: 'upstream_error' }]);
      const r = await page.evaluate(async () => {
        const real = Engine.start; Engine.running = false; let starts = 0; Engine.start = () => { starts++; Engine.running = true; };
        await Director.perform('two Fathoms', ''); const a = { starts, running: Engine.running, routed: AI.routed('fathom'), n: asked.length, busy: AI.busy, said: document.querySelector('#brief .stuck')?.textContent, state: document.querySelector('#aistate').textContent };
        document.querySelector('#brief button').click(); const t0 = Date.now(); while (!Director.playing && Date.now() - t0 < 15000) await new Promise(r => setTimeout(r, 10));
        const b = { playing: Director.playing, secs: Director.secs.map(s => s.name), n: asked.length, kept: Engine.mods.fathom.has(0) && Engine.mods.fathom2.has(0), stuck: !!document.querySelector('#brief .stuck'), log: lines() }; AI.stop(); await new Promise(r => setTimeout(r, 300)); Engine.running = false; Engine.start = real; return { a, b };
      });
      assert.deepStrictEqual([r.a.starts, r.a.running, r.a.routed, r.a.n, r.a.busy, r.a.state], [1, true, true, 3, false, 'Not finished']); assert.match(r.a.said, /usage limit/);
      assert.ok(r.b.playing && r.b.kept && !r.b.stuck, r.b.log); assert.deepStrictEqual(r.b.secs, ['In'], 'the form that was planned, since the last answer never came'); assert.strictEqual(r.b.n, 6, 'asked twice at most');
    });
    await t.test('in a tab that draws no frames the hands still finish', async () => {
      const ms = await page.evaluate(async () => { const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; const t = performance.now(); try { await AI.runAll([{ do: 'knob', mod: 'clock', key: 'bpm', to: 0.4 }, { do: 'knob', mod: 'mixer', key: 'l1', to: 0.4 }]); } finally { window.requestAnimationFrame = raf; } return performance.now() - t; });
      assert.ok(ms < 8000, `${ms} ms`);
    });
    await t.test('objects are read out of text that is still arriving', async () => {
      const r = await page.evaluate(() => { const f = Director.objects(), out = []; const s = '```\n{"a":"}{\\"","b":{"c":1}}\n{"d":+2,}\n{oops}\n{"e":'; for (let i = 1; i <= s.length; i++) out.push(...f(s.slice(0, i))); return out; });
      assert.deepStrictEqual(r, [{ a: '}{"', b: { c: 1 } }, { d: 2 }, { broken: '{oops}' }]);
    });
    await t.test('a recording dropped in joins the library and is found by name', async () => {
      const r = await page.evaluate(async () => {
        const sr = 22050, n = sr * 12, b = new DataView(new ArrayBuffer(44 + n * 2)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, sr, true); b.setUint32(28, sr * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 2, true);
        for (let i = 0; i < n; i++) { const u = (i / sr) % 0.5; b.setInt16(44 + i * 2, Math.sin(2 * Math.PI * 55 * u) * Math.exp(-u * 12) * 26000, true); }
        const before = Library.records().length; await Library.addAll([new File([b.buffer], 'Zorbly Frint - Gleamo.wav', { type: 'audio/wav' })]); const id = Library.find('something like Zorbly Frint'); return { more: Library.records().length - before, id, text: Library.text(id), kept: (localStorage.getItem('patchmind.library') || '').length };
      });
      assert.strictEqual(r.more, 1); assert.ok(r.id.length >= 1, 'found by name'); assert.match(r.text, /Gleamo/); assert.match(r.text, /\b(1[12]\d|60)(\.\d)? BPM/); assert.ok(r.kept > 50 && r.kept < 20000);
    });
    assert.deepStrictEqual(errors, []);
  } finally { await close(); }
});
