// parts.test.js: the workshop's modules (src/part*.js). First every type of every part is run by itself, without a browser:
// does it sound, is it safe, is it in tune. Then a voice is patched from them in the real app.
'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const P = require('./page.js'), SRC = path.join(__dirname, '..', 'src');

function parts() { // the engine without an audio context: only its drawing side is used
  const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : any(), apply: () => any(), construct: () => any() });
  const g = { Engine: { ctx: any(), on() {} }, UI: { customs: {}, h: any() }, DSP: { clamp: (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)) }, Mods: { TYPES: {} }, PartPlates: { dress: () => ({}) }, Variants: {}, console, performance, document: any(), URL, Blob };
  g.globalThis = g; g.window = g; vm.createContext(g); for (const f of ['hwcore', 'parts', 'partosc', 'partstrange', 'partfilter', 'partshape', 'partmod']) vm.runInContext(fs.readFileSync(path.join(SRC, f + '.js'), 'utf8'), g, { filename: f });
  return vm.runInContext('Parts', g);
}
const Parts = parts(), KINDS = Object.entries(Parts.KINDS);
const at = (o, n) => { if (o.steps) { const i = Math.round(n * (o.steps.length - 1)); return o.vals ? o.vals[i] : i; } const a = o.min ?? 0, b = o.max ?? 1, v = o.curve === 'exp' ? a * Math.pow(b / a, n) : a + (b - a) * n; return o.real ? o.real(v) : v; };
const knobs = (D, pick = o => o.def ?? 0.5) => { const S = { bpm: 120, A: Array.from({ length: 16 }, (_, i) => i % 3 / 2), B: Array(16).fill(0.5), C: Array.from({ length: 16 }, (_, i) => i % 8) }, V = {}; for (const [k, o] of D.knobs) (o.steps ? S : V)[k] = at(o, pick(o, k)); return { S, V }; };
const SOURCES = ['VCO', 'Wavetable', 'Additive', 'Operator', 'StrangeOsc', 'Noise', 'Undertone', 'Resonator'], n = 16000, sr = 48000;
function play(kind, S, V, patch = []) {
  const D = Parts.KINDS[kind], sig = D.sig.map(x => x[0]), feed = i => { const o = {}; for (const k of patch) if (sig.includes(k)) o[k] = 0.4 * Math.sin(i * (110 + 13 * sig.indexOf(k)) * 6.2832 / sr) + (k === 'IN' || k === 'A' ? 0.12 * ((i * 110 / sr) % 1 - 0.5) : 0); return o; };
  const events = []; for (const [p, k] of D.ins) if (k === 'note' || k === 'gate' || k === 'clock') { if (!/^(NOTE|GATE|STRIKE|PLUCK|CLK|NEXT)$/.test(p)) continue; const N = kind === 'Envelope' ? 1 : 8, w = 16000 / N; for (let j = 0; j < N; j++) { events.push({ port: p, on: 1, at: j * w, midi: 45 + j * 5 % 24, vel: 0.8, id: j }); events.push({ port: p, on: 0, at: j * w + w * 0.75, id: j }); } }
  return Parts.probe(kind, { S, V, n, sr, events, feed: patch.length ? feed : null });
}
const measure = x => { let s = 0, p = 0, d = 0; for (const v of x) { if (!Number.isFinite(v)) return { bad: true }; s += v * v; d += v; p = Math.max(p, Math.abs(v)); } return { rms: Math.sqrt(s / x.length), peak: p, dc: d / x.length }; };
const inputs = D => D.sig.some(x => x[0] === 'IN') ? ['IN'] : D.sig.some(x => x[0] === 'A') ? ['A', 'B', 'C', 'D'] : [];

test('twenty-four parts, and every one is a drop-down of machines', () => {
  assert.strictEqual(KINDS.length, 24); let all = 0;
  for (const [k, D] of KINDS) { assert.ok(D.types.length >= 7, `${k} has ${D.types.length} types`); assert.strictEqual(new Set(D.types.map(t => t.name)).size, D.types.length); all += D.types.length; const keys = D.knobs.map(x => x[0]); for (const t of D.types) for (const l of [...Object.keys(t.labels || {}), ...(t.off || [])]) assert.ok(keys.includes(l), `${k}: ${t.name} names a knob ${l} that is not there`); }
  assert.ok(all > 200, `${all} types`);
});
test('every type sounds, and none is too loud', () => {
  const wrong = [];
  for (const [k, D] of KINDS) D.types.forEach((t, i) => {
    const { S, V } = knobs(D); S.type = i; if (k === 'LFO') V.rate = 12; const o = play(k, S, V, SOURCES.includes(k) ? [] : inputs(D)), first = D.outs[0][0];
    for (const [name, x] of Object.entries(o)) { const m = measure(x); if (m.bad) wrong.push(`${k} ${t.name} ${name}: not a number`); else if (m.peak > 1.35) wrong.push(`${k} ${t.name} ${name}: peak ${m.peak.toFixed(2)}`); }
    const m = measure(o[first]); if (!(m.rms > 0.006)) wrong.push(`${k} ${t.name}: silent (${m.rms?.toFixed(4)})`); if (D.outs[0][1] === 'audio' && Math.abs(m.dc) > 0.09) wrong.push(`${k} ${t.name}: leans to one side (${m.dc.toFixed(2)})`);
  });
  assert.deepStrictEqual(wrong, []);
});
test('no setting breaks a part: knobs at their ends, everything patched', () => {
  const wrong = []; let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const [k, D] of KINDS) D.types.forEach((t, i) => { for (const pick of [() => 1, () => 0, () => R()]) { const { S, V } = knobs(D, pick); S.type = i; const o = play(k, S, V, D.sig.map(x => x[0])); for (const [name, x] of Object.entries(o)) { const m = measure(x); if (m.bad || m.peak > 3) wrong.push(`${k} ${t.name} ${name}: ${m.bad ? 'not a number' : m.peak.toFixed(1)}`); } } });
  assert.deepStrictEqual(wrong, []);
});
// pitch by autocorrelation around the note that was asked for
const cents = (x, hz) => { const A = 9000, N = 5000, r = l => { let s = 0, a = 0, b = 0; for (let i = A; i < A + N; i++) { s += x[i] * x[i + l]; a += x[i] * x[i]; b += x[i + l] * x[i + l]; } return s / Math.sqrt(a * b + 1e-12); }; const L = Math.round(sr / hz); let best = L, top = -1; for (let l = Math.floor(L * 0.96) - 1; l <= L * 1.04 + 1; l++) { const v = r(l); if (v > top) { top = v; best = l; } } const a = r(best - 1), b = r(best), c = r(best + 1), d = (a - c) / (2 * (a - 2 * b + c)); return [1200 * Math.log2(sr / (best + (Number.isFinite(d) ? d : 0)) / hz), top]; };
test('sources play the note they are given', () => {
  const wrong = [];
  for (const [k, out, skip] of [['VCO', 'OUT', []], ['Wavetable', 'OUT', []], ['Additive', 'OUT', [1, 8, 9]], ['Operator', 'OUT', []], ['Undertone', 'S1', []], ['Resonator', 'OUT', [6, 7, 8]], ['StrangeOsc', 'OUT', [2, 3, 4, 5, 9]]]) Parts.KINDS[k].types.forEach((t, i) => {
    if (skip.includes(i)) return; const { S, V } = knobs(Parts.KINDS[k]); S.type = i; S.oct = 0; if (V.age) V.age = 0; if (V.drift) V.drift = 0; if (k === 'Additive') V.stretch = 0; if (k === 'Resonator') { V.decay = 4; if (i === 4) V.struct = 0; } const midi = 57, x = Parts.probe(k, { S, V, n: 15000, sr, events: [{ port: 'NOTE', on: 1, at: 0, midi, vel: 0.8 }] })[out], [c, q] = cents(x, 220); if (Math.abs(c) > 22 || q < 0.75) wrong.push(`${k} ${t.name}: ${c.toFixed(0)} cents, ${q.toFixed(2)}`);
  });
  assert.deepStrictEqual(wrong, []);
});
test('low-pass filters are open below the cutoff, shut above it, and sing on the note', () => {
  const D = Parts.KINDS.LowPass, gain = (S, V, f) => { const o = Parts.probe('LowPass', { S, V, n: 9000, sr, feed: i => ({ IN: 0.1 * Math.sin(i * f * 6.28318 / sr) }) }).OUT; return 20 * Math.log10(measure(o.subarray(4000)).rms / 0.0707); };
  D.types.forEach((t, i) => { const { S, V } = knobs(D); Object.assign(V, { cut: 800, res: 0.1, drive: 0, chr: 0, key: 0 }); S.type = i; const lo = gain(S, V, 100), hi = gain(S, V, 6000); assert.ok(lo > -9, `${t.name}: ${lo.toFixed(1)} dB in the open part`); assert.ok(lo - hi > 20, `${t.name}: only ${(lo - hi).toFixed(1)} dB down above`); });
  for (const i of [0, 2, 3, 4, 6]) { const { S, V } = knobs(D); Object.assign(V, { cut: 440, res: 1, drive: 0, chr: 0, key: 0 }); S.type = i; const [c, q] = cents(Parts.probe('LowPass', { S, V, n: 15000, sr, events: [{ port: 'PING', on: 1, at: 0 }] }).OUT, 440); assert.ok(Math.abs(c) < 70 && q > 0.98, `${D.types[i].name} sings ${c.toFixed(0)} cents off`); }
});

test('in the rack', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    await page.evaluate(() => {
      UI.flashMsg = () => {}; window.C = (a, b) => { const [x, y] = a.split('.'), [z, w] = b.split('.'); return !!Engine.connect({ mod: x, port: y }, { mod: z, port: w }); };
      window.mk = (k, o = {}) => { const id = UI.createModule(k); for (const [p, v] of Object.entries(o)) { const q = Engine.mods[id].params[p]; q.setNorm(typeof v === 'string' ? q.normOf(v) : v); } return id; };
      window.bare = () => { for (const id of Object.keys(Engine.mods)) if (!['clock', 'mixer', 'monitor'].includes(id)) UI.removeModule(id, true); };
      window.level = async (id, ms = 700) => { const b = new Float32Array(2048); let p = 0; for (let t = 0; t < ms; t += 40) { Engine.mods[id].tap.getFloatTimeDomainData(b); for (const v of b) p = Math.max(p, Math.abs(v)); await wait(40); } return p; };
    });
    await t.test('a voice built from parts plays, chords keep their notes apart', async () => {
      const r = await page.evaluate(async () => {
        bare(); await Parts.load(); window.ids = { seq: mk('StepSeq'), vco: mk('VCO', { voices: '4' }), lp: mk('LowPass'), env: mk('Envelope'), vca: mk('VCA') }; const { seq, vco, lp, env, vca } = ids; Engine.mods[seq].pats[0].forEach((x, i) => { x.g = i % 2 ? 0 : 1; x.n = i % 7; });
        const ok = [C('clock.CLK', seq + '.CLK'), C(seq + '.NOTE', vco + '.NOTE'), C(seq + '.NOTE', env + '.NOTE'), C(vco + '.OUT', lp + '.IN'), C(env + '.ENV', lp + '.CUT'), C(lp + '.OUT', vca + '.IN'), C(env + '.ENV', vca + '.CV'), C(vca + '.OUT', 'mixer.IN1')]; Engine.start(); await wait(900);
        return { ok, nv: [vco, lp, env, vca].map(i => Engine.mods[i].nv), heard: await hear(900) };
      });
      assert.ok(r.ok.every(Boolean)); assert.deepStrictEqual(r.nv, [4, 4, 4, 4]); assert.ok(r.heard.db > -40, `${r.heard.db.toFixed(1)} dB`); assert.ok(r.heard.pk < 0.99);
    });
    await t.test('a loop through cables sounds and stays in hand; stereo passes through', async () => {
      const r = await page.evaluate(async () => {
        const { vca } = ids, dim = mk('Dimension'), fb = mk('Feedback', { amt: 1, time: 0.6 }), sh = mk('Shaper'); C(vca + '.OUT', dim + '.IN'); C(dim + '.OUT', fb + '.IN'); C(fb + '.SEND', sh + '.IN'); C(sh + '.OUT', fb + '.RETURN'); C(fb + '.OUT', 'mixer.IN1'); await wait(1400);
        return { st: [dim, fb, sh].map(i => Engine.mods[i].st), back: await level(sh), heard: await hear(700) };
      });
      assert.deepStrictEqual(r.st, [1, 1, 1]); assert.ok(r.back > 0.01, `loop ${r.back}`); assert.ok(r.heard.db > -45 && r.heard.pk < 0.999);
    });
    await t.test('a gate input takes a note, a clock and a plain wave', async () => {
      const r = await page.evaluate(async () => { const { vco, lp } = ids, l = mk('LFO', { rate: 0.8 }), noise = mk('Noise'); const a = C('clock.CLK', noise + '.GATE'), b = C(l + '.OUT', noise + '.GATE'), c = C(l + '.SQR', vco + '.HOLD'), d = C(l + '.OUT', lp + '.@cut'); C(noise + '.OUT', 'mixer.IN2'); await wait(600); const f = []; for (let i = 0; i < 12; i++) { f.push(Engine.mods[lp].seen.f); await wait(60); } return { a, b, c, d, n: await level(noise), spread: Math.max(...f) / Math.min(...f) }; });
      assert.ok(r.a && r.b && r.c && r.d); assert.ok(r.n > 0.005); assert.ok(r.spread > 1.2, `cutoff moved ×${r.spread}`);
    });
    await t.test('the drop-down changes plate, screen and words, and is saved', async () => {
      const r = await page.evaluate(async () => {
        const id = ids.lp, m = Engine.mods[id], el = document.querySelector(`.mod[data-mod="${id}"]`), look = () => [el.style.getPropertyValue('--pb'), el.querySelector('.knob[data-key="chr"] .lab').textContent, el.querySelector('.sub').textContent].join('|'), a = look(); m.params.type.setNorm(m.params.type.normOf('INSECT · after EDP Wasp')); await wait(200); const b = look();
        const st = mk('StepMod'); Engine.mods[st].draw('A', 3, 0.123); const d = Engine.mods[st].getData(); Engine.mods[st].draw('A', 3, 0.9); Engine.mods[st].setData(d); return { a, b, step: Engine.mods[st].rows.A[3], snap: JSON.stringify(typeof Session !== 'undefined' && Session.capture ? Session.capture() : '').includes('INSECT') };
      });
      assert.notStrictEqual(r.a, r.b); assert.match(r.b, /Buzz/); assert.strictEqual(r.step, 0.123);
    });
    assert.deepStrictEqual(errors, []);
  } finally { await close(); }
});

const builds = async half => {
  const { page, errors, close } = await P.open();
  try {
    await P.ears(page);
    const r = await page.evaluate(async half => {
      UI.flashMsg = () => {}; UI.speed = 0; const ai = AI.parts, out = [], bad = [], used = new Set(), logs = [], log = AI.log; AI.log = (k, t) => { if (k === 'err') logs.push(t); return log.call(AI, k, t); };
      AI.prof = AI.kit.parseBrief('techno, dark, driving'); await Parts.load(); const known = acts => { for (const a of acts) if (a.ms) a.ms = 1; for (const a of acts) if (a.do !== 'say' && a.do !== 'bounce') { const e = a.do === 'add' || a.do === 'insert' ? (Mods.TYPES[a.type] ? null : 'type ' + a.type) : null; if (e) bad.push(e); if (Parts.KINDS[a.type]) for (const [k, v] of Object.entries(a.set || {})) { const o = Parts.KINDS[a.type]?.knobs.find(x => x[0] === k); if (k === 'type' ? !Parts.KINDS[a.type].types.some(t => t.name.split(' · ')[0] === v || t.name === v) : !o) bad.push(`${a.type}.${k} ${v}`); } } };
      const names = Object.keys(ai.MOVES), mine = names.slice(names.indexOf('build analog voice'), names.indexOf('divide it differently') + 1);
      const clear = () => { for (const id of Object.keys(E.mods)) if (!['clock', 'mixer', 'monitor'].includes(id)) UI.removeModule(id, true); Engine.connect({ mod: 'mixer', port: 'OUT' }, { mod: 'monitor', port: 'IN' }); }, E = Engine;
      const list = Object.entries(ai.PARTVOICES).flatMap(([name, V]) => V.roles.map(role => [name, role])).filter((_, i) => i % 3 === half);
      for (const [name, role] of list) for (let k = 0; k < 6; k++) {
        clear(); if (!E.running) Engine.start(); const acts = ai.buildVoice(name, role); known(acts); if (k) continue; await ai.runAll(acts);
        let h = await hear(500); for (let i = 0; i < 20 && h.db < -47; i++) h = await hear(400); out.push({ name, role, db: h.db, pk: h.pk, dry: SoundRules.dry(E).length, rules: SoundRules.check(E, id => ai.routed(id)).map(x => x.why) });
        const play = mine; for (const n of play) { AI.lastAdd = -1e9; if (!ai.MOVES[n].ok()) continue; const a = ai.MOVES[n].make(); known(a); if (!a.length) bad.push(n + ' did nothing'); if (/^build/.test(n) || used.has(n)) continue; used.add(n); await ai.runAll(a); }
        for (const s of ['chorus', 'break', 'verse']) { const a = ai.hwShift(s); known(a); await ai.runAll(a); }
      }
      return { out, bad, logs, used: [...used], all: mine.filter(n => !/^build/.test(n)) };
    }, half);
    assert.deepStrictEqual(r.bad, []); assert.deepStrictEqual(r.logs, []);
    for (const x of r.out) { assert.ok(x.db > -50 && x.pk < 0.999, `${x.name} as ${x.role}: ${x.db.toFixed(1)} dB, peak ${x.pk.toFixed(2)}`); assert.deepStrictEqual(x.rules, [], x.name); }
    if (process.env.SHOW) console.log(r.out.map(x => `${x.name} ${x.role} ${x.db.toFixed(1)} ${x.pk.toFixed(2)} ${x.dry}`).join('\n'));
    assert.deepStrictEqual(errors, []); return r;
  } finally { await close(); }
};
test('the performer builds voices from the parts and plays them', { skip: P.skip }, async () => { // three racks side by side
  const r = await Promise.all([0, 1, 2].map(builds)), used = new Set(r.flatMap(x => x.used)); assert.deepStrictEqual(r[0].all.filter(n => !used.has(n)), [], 'moves that never came up');
});
