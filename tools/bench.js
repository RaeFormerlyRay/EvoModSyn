// bench.js: how much computer a full rack uses. Opens the real app in headless Chromium, builds racks and reads how long
// every browser thread was at work, as a share of one processor core.
//   node tools/bench.js             the whole-rack scenes
//   node tools/bench.js modules     every module kind on its own: standing unpatched, then patched and playing
//   node tools/bench.js modules Halls Fathom
'use strict';
const fs = require('fs'), { open } = require('../tests/page.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
// the page's own process: the newest renderer that this program started
const mine = p => { while (p > 1) { if (p === process.pid) return true; p = +fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ').pop().split(' ')[1]; } return false; };
const renderer = () => { let best = 0; for (const p of fs.readdirSync('/proc')) if (/^\d+$/.test(p)) try { const c = fs.readFileSync(`/proc/${p}/cmdline`, 'utf8'); if (c.includes('--type=renderer') && +p > best && mine(+p)) best = +p; } catch (e) { /* gone */ } return best; };
const read = pid => { const o = {}; for (const t of fs.readdirSync(`/proc/${pid}/task`)) try { const s = fs.readFileSync(`/proc/${pid}/task/${t}/stat`, 'utf8'), name = s.slice(s.indexOf('(') + 1, s.lastIndexOf(')')), k = /Audio/.test(name) ? 'sound' : /^(chrome|headless_shell|CrRendererMain|chrome-headless)/.test(name) && +t === pid ? 'page' : /Compositor|Raster|CompositorTile/.test(name) ? 'paint' : 'other'; o[k] = (o[k] || 0) + +fs.readFileSync(`/proc/${pid}/task/${t}/schedstat`, 'utf8').split(' ')[0] / 1e9; } catch (e) { /* gone */ } return o; };
async function measure(pid, sec) { const a = read(pid), t = Date.now(); await wait(sec * 1000); const b = read(pid), w = (Date.now() - t) / 1000, o = {}; for (const k in b) o[k] = Math.round((b[k] - (a[k] || 0)) / w * 1000) / 10; return o; }

// a rack of `kinds`: notes, drums and clocks into whatever takes them, sound through every effect in chains of three, all into two mixers
const build = kinds => {
  const E = Engine; AI.wipe(false); E.within(0, () => {
    const s1 = E.mods.seq1, s2 = E.mods.seq2; [s1, s2].forEach((s, k) => s.steps.forEach((st, i) => Object.assign(st, { n: (i * (3 + k)) % 7, g: (i + k) % 3 ? 1 : 0, a: 0, s: 0 })));
    const C = (a, b, c, d) => E.connect({ mod: a, port: b }, { mod: c, port: d }), made = kinds.map(k => UI.createModule(k)).filter(Boolean), m = id => E.mods[id];
    ['acid', 'lead', 'titan', 'chip', 'bodies', 'drums'].forEach(id => made.push(id)); const drums = m('drums'); drums.pat.forEach((r, i) => r.forEach((_, j) => { r[j] = i < 5 && (j + i) % 4 === 0 ? 1 : 0; })); C('clock', 'CLK', 'seq1', 'CLK'); C('clock', 'CLK', 'seq2', 'CLK');
    const src = [], fx = []; let n = 0;
    for (const id of made) { const M = m(id), aIn = Object.keys(M.ins).filter(p => M.ins[p].jt === 'audio'), aOut = Object.keys(M.outs).find(p => M.outs[p].jt === 'audio');
      for (const p in M.ins) if (M.ins[p].kind === 'ev' || M.ins[p].gateIn) { if (/^(CLK|RUN)/.test(p)) C('clock', 'CLK', id, p); else if (!/^(RST|RESET|HOLD|FREEZE|STOP|MUTE|REC|SYNC)/.test(p)) C(n++ % 2 ? 'seq2' : 'seq1', 'NOTE', id, p); }
      if (aOut) (aIn.length && Catalog.get(M.kind)?.cat !== 'Voices' && !['VCO', 'Wavetable', 'Additive', 'Operator', 'StrangeOsc', 'Noise'].includes(M.kind) ? fx : src).push([id, aIn, aOut]); }
    if (!src.length) return; const ends = src.map(s => [s[0], s[2]]);
    fx.forEach((f, i) => { const j = i % ends.length, [a, o] = ends[j]; C(a, o, f[0], f[1][0]); ends[j] = [f[0], f[2]]; });
    ends.forEach(([a, o], i) => { if (i < 8) C(a, o, 'mixer', 'IN' + (i + 1)); }); C('mixer', 'OUT', 'monitor', 'IN');
    const mods = E.order.filter(id => Object.values(m(id).outs).some(o => o.jt === 'cv')); mods.slice(0, 6).forEach((id, i) => { const t = fx[i % Math.max(1, fx.length)]; if (!t) return; const key = m(t[0]).paramOrder.find(k => m(t[0]).params[k].canMod); if (key) C(id, Object.keys(m(id).outs).find(p => m(id).outs[p].jt === 'cv'), t[0], '@' + key); });
  });
  E.within(0, () => UI.syncCables()); UI.layout(); return [E.order.length, E.cables.length];
};
const SCENES = {
  'starter rack': [],
  'factory rack, all patched': null,
  'hardware rack (30)': ['Fathom', 'Undertow', 'Brick', 'Knuckle', 'Murmur', 'Marrow', 'Halls', 'Echoes', 'Kiln', 'Molt', 'Strata', 'Leveler', 'Parametric', 'EchoMachine', 'LFO'],
  'workshop rack (36)': ['VCO', 'VCO', 'Wavetable', 'Additive', 'Operator', 'Noise', 'LowPass', 'LowPass', 'MultiFilter', 'HighPass', 'VCA', 'VCA', 'Shaper', 'Comb', 'Dimension', 'FilterBank', 'Envelope', 'Envelope', 'LFO', 'Halls', 'EchoRoom'],
};
// computers in the cloud change speed from minute to minute: every result is scaled by how long a fixed piece of work takes
const calib = () => { const t = process.hrtime.bigint(); let x = 0.1; for (let i = 0; i < 6e7; i++) x = Math.sin(x) + 1e-3 * i % 1; return Number(process.hrtime.bigint() - t) / 1e9 + x * 0; };
(async () => {
  const args = process.argv.slice(2), A = await open(), { page } = A, pid = renderer();
  try {
    await page.evaluate(async () => { window.BENCH = 1; await AudioThread.ready; await Engine.ctx.resume(); Engine.start(); });
    await page.evaluate(`window.build = ${build}`); await wait(3000);
    if (args[0] === 'modules') {
      const kinds = args.length > 1 ? args.slice(1) : await page.evaluate(() => Object.keys(Mods.TYPES));
      await page.evaluate(() => { document.getElementById('rack').style.display = 'none'; AI.wipe(false); }); await wait(2500); const base = await measure(pid, 3); console.log('nothing added', JSON.stringify(base));
      for (const k of kinds) { const n = 4; await page.evaluate(([k, n]) => { AI.wipe(false); for (let i = 0; i < n; i++) UI.createModule(k); }, [k, n]); await wait(700); const a = await measure(pid, 0.7);
        await page.evaluate(([k, n]) => { build(Array(n).fill(k)); }, [k, n]); await wait(900); const b = await measure(pid, 1); console.log(k.padEnd(14), 'unpatched', ((a.sound - base.sound) / n).toFixed(2).padStart(6), '  playing', (b.sound / n).toFixed(2).padStart(6), '  page', (b.page / n).toFixed(1)); }
    } else for (const name in SCENES) {
      if (args[0] && !name.includes(args[0])) continue;
      const size = SCENES[name] && !SCENES[name].length ? await page.evaluate(() => [Engine.order.length, Engine.cables.length]) : await page.evaluate(k => build(k || []), SCENES[name]);
      await page.evaluate(() => { document.getElementById('rackwrap').scrollTop = 0; }); await wait(4000); const c = Math.min(calib(), calib()), r = await measure(pid, 6), x = await page.evaluate(() => ({ latency: Math.round(1000 * (Engine.ctx.baseLatency + (Engine.ctx.outputLatency || 0))), peak: (() => { const b = new Float32Array(2048); Engine.outAn.getFloatTimeDomainData(b); return Math.max(...b).toFixed(2); })() }));
      console.log(name.padEnd(28), `${size[0]} modules, ${size[1]} cables`.padEnd(26), JSON.stringify(r), JSON.stringify(x), 'speed ' + c.toFixed(2));
    }
  } finally { if (A.errors.length) console.log('errors', [...new Set(A.errors)].slice(0, 5)); await A.close(); }
})().catch(e => { console.error(e); process.exit(1); });
