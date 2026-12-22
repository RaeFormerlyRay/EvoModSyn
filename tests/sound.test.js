// Listens to the app: the starter patch and a few designs must sound, not clip, and not be all treble; voices must play in tune.
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), P = require('./page.js');
test('sound', { skip: P.skip }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await page.evaluate(async () => {
      await AudioThread.ready; await Engine.ctx.resume(); window.wait = ms => new Promise(r => setTimeout(r, ms));
      window.rec = async (node, ms) => { const L = [], end = AudioThread.tap(node, ([d]) => L.push(d), { size: 2048 }); await wait(ms); end(); const x = new Float32Array(L.reduce((a, b) => a + b.length, 0)); let i = 0; for (const b of L) { x.set(b, i); i += b.length; } return x; };
      window.hear = async ms => {
        const an = Engine.ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0; Engine.out.connect(an); const f = new Float32Array(2048); let hi = 0, all = 0; const iv = setInterval(() => { an.getFloatFrequencyData(f); const c = 5000 / (Engine.ctx.sampleRate / 4096); f.forEach((v, i) => { if (v > -150) { const p = 10 ** (v / 10); all += p; if (i > c) hi += p; } }); }, 40);
        const x = await rec(Engine.out, ms); clearInterval(iv); Engine.out.disconnect(an); let s = 0, pk = 0, flat = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; const a = Math.abs(x[i]); if (a > pk) pk = a; if (a > 0.999) flat++; } return { db: 10 * Math.log10(s / x.length + 1e-12), pk, over: flat / x.length, high: hi / (all || 1), n: x.length };
      };
      // pitch by autocorrelation, refined between samples
      window.pitch = x => { const sr = Engine.ctx.sampleRate, N = 4096, a = x.subarray(x.length >> 1, (x.length >> 1) + N * 2), lo = Math.floor(sr / 1000), top = Math.floor(sr / 50), c = []; let m = 0; for (let l = lo; l <= top; l++) { let s = 0, e = 0; for (let i = 0; i < N; i++) { s += a[i] * a[i + l]; e += a[i + l] ** 2; } c[l] = s / Math.sqrt(e + 1e-9); m = Math.max(m, c[l]); } let l = lo + 1; while (l < top && !(c[l] > 0.94 * m && c[l] >= c[l - 1] && c[l] >= c[l + 1])) l++; const d = (c[l - 1] - c[l + 1]) / (2 * (c[l - 1] - 2 * c[l] + c[l + 1])); return sr / (l + (Number.isFinite(d) ? d : 0)); };
    });
    const check = (r, name) => { assert.ok(r.n > 20000, `${name}: recorded`); assert.ok(r.db > -45, `${name} is silent: ${r.db.toFixed(1)} dB`); assert.ok(r.over < 0.002, `${name} clips: ${(r.over * 100).toFixed(2)}% of samples`); assert.ok(r.high < 0.35, `${name} is all treble: ${(r.high * 100).toFixed(0)}% above 5 kHz`); };
    await t.test('voices play the note they are given', async () => {
      const r = await page.evaluate(async () => {
        const o = {}; for (const [kind, set] of [['Analog', { cutoff: 0.8, res: 0, env: 0, drive: 0 }], ['Facet', {}], ['Chip', {}]]) {
          const id = UI.createModule(kind), k = UI.createModule('Keys'), m = Engine.mods[id]; for (const [p, v] of Object.entries(set)) m.params[p]?.setNorm(v); Engine.connect({ mod: k, port: 'NOTE' }, { mod: id, port: 'NOTE' });
          const g = Engine.ctx.createGain(); g.gain.value = 0; m.outs.OUT.node.connect(g); g.connect(Engine.ctx.destination); const f = []; for (const n of [57, 57, 64]) { // the first one only wakes the voice up
            m.ins.NOTE.handler({ kind: 'note', time: Engine.ctx.currentTime + 0.05, midi: n, vel: 0.8, dur: 0.9 }); f.push(pitch(await rec(m.outs.OUT.node, 650))); await wait(500); } o[kind] = f.slice(1); UI.removeModule(id, true); UI.removeModule(k, true);
        } return o;
      });
      for (const [k, [a, b]] of Object.entries(r)) { const cents = 1200 * Math.log2(b / a) - 700; assert.ok(Math.abs(cents) < 25, `${k}: a fifth is ${cents.toFixed(0)} cents out (${a.toFixed(1)}, ${b.toFixed(1)} Hz)`); const oct = 1200 * Math.log2(a / 220), off = oct - 1200 * Math.round(oct / 1200); assert.ok(Math.abs(off) < 25, `${k}: A is ${off.toFixed(0)} cents out`); }
    });
    await t.test('the starter patch', async () => { check(await page.evaluate(async () => { if (!Engine.running) Engine.start(); await wait(700); return hear(3000); }), 'starter patch'); });
    for (const g of ['Techno', 'Lo-fi hip hop', 'Ambient', 'Drum and bass']) await t.test(g, async () => {
      check(await page.evaluate(async g => {
        const sp = UI.speed, sl = UI.sleep; UI.speed = 0.0001; UI.sleep = () => new Promise(r => setTimeout(r, 0)); document.body.style.display = 'none'; Engine.stop?.(); const st = Engine.start; Engine.start = () => {}; Mix.on = false;
        try { await AI.perform(`Design a ${g} patch`, '', 'local'); } finally { UI.speed = sp; UI.sleep = sl; Engine.start = st; } Song.stop(); await wait(300); Engine.start(); await wait(1200); return hear(4000);
      }, g), g);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
