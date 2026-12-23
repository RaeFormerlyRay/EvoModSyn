// core_capture.js: for each module kind that runs an AudioWorklet, adds it to the starter rack (page on web/webaudio.js),
// patches it in (audio into IN, the sequencer's notes and the clock into its event inputs, its OUT into the rack), turns
// its knobs at random while it plays, and keeps what the page sent its worklet: the processor's source text, the node's
// options and every message with its time. tests/core_equiv.js replays those to the JavaScript processor (in node) and
// to the C++ one (wa_render) and compares the sound.
// Usage: node vst/tests/core_capture.js outdir [kind ...]
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..'), OUT = process.argv[2] || '/tmp/cores', ONLY = process.argv.slice(3);
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp', '.json': 'application/json' };
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(ROOT, u === '/' ? 'index.html' : u); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); r.end(d); }); });
  await new Promise(res => srv.listen(0, res));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } }); const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await page.addInitScript(`window.__waKeepSrc={}; window.__waLog=[]; const __t0=performance.now(); window.__wa={sampleRate:48000, send(o){ const t=(performance.now()-__t0)/1000; for (const x of o) window.__waLog.push([t,x]); }, time(){ return (performance.now()-__t0)/1000; }, analyser(){ return null; }, reduction(){ return 0; }};`);
    await page.addInitScript({ path: path.join(__dirname, '../web/webaudio.js') });
    await page.goto(`http://localhost:${srv.address().port}/`);
    await page.waitForFunction(() => typeof Engine !== 'undefined' && Engine.cables && Engine.cables.length > 0 && typeof UI !== 'undefined' && UI.createModule, null, { timeout: 30000 });
    await page.evaluate(() => { const p = document.querySelector('#power'); if (p) p.click(); });
    await page.waitForTimeout(1500);
    const kinds = ONLY.length ? ONLY : JSON.parse(fs.readFileSync('/tmp/kinds.json', 'utf8')) && Object.entries(JSON.parse(fs.readFileSync('/tmp/kinds.json', 'utf8'))).filter(([, r]) => (r.worklets || []).length).map(([k]) => k);
    for (const k of kinds) {
      const r = await page.evaluate(async k => {
        const E = Engine; window.__waFlush(); window.__waLog.length = 0;
        let id; try { id = UI.createModule(k); } catch (e) { return { err: String(e) }; }
        const m = E.mods[id], mods = Object.values(E.mods).filter(x => x !== m);
        const outOf = (want) => { for (const x of mods) for (const [n, o] of Object.entries(x.outs || {})) if (want(n, o, x)) return { mod: x.id, port: n }; return null; };
        const notes = outOf((n, o) => o.kind === 'ev' && n === 'NOTE'), clock = outOf((n, o) => o.kind === 'ev' && n === 'BEAT'), voice = outOf((n, o, x) => o.kind === 'sig' && n === 'OUT' && /Voice|Analog/.test(x.name || x.type || ''));
        for (const [n, i] of Object.entries(m.ins || {})) {
          if (i.kind === 'ev') { const f = /CLK|RST|CLOCK/.test(n) ? clock : notes; if (f) E.connect(f, { mod: id, port: n }); }
          else if (i.jt === 'audio' && voice) E.connect(voice, { mod: id, port: n });
        }
        // its sound into a free input of another module, so it runs
        const outName = Object.keys(m.outs || {}).find(n => m.outs[n].kind === 'sig');
        if (outName) for (const x of mods) { const fr = Object.entries(x.ins || {}).find(([n, i]) => i.jt === 'audio' && !E.findCable(x.id, n)); if (fr && E.connect({ mod: id, port: outName }, { mod: x.id, port: fr[0] })) break; }
        const keys = Object.keys(m.params || {}); const t0 = performance.now();
        await new Promise(res => { const iv = setInterval(() => { if (performance.now() - t0 > 4000) { clearInterval(iv); res(); return; } const p = m.params[keys[Math.floor(Math.random() * keys.length)]]; try { p && p.setNorm && p.setNorm(Math.random()); } catch (e) {} }, 120); });
        await new Promise(r => setTimeout(r, 300)); window.__waFlush();
        const log = window.__waLog.slice(); let ids = new Set(), nodes = [];
        for (const [t, o] of log) if (o[0] === 'new' && o[2] === 'worklet') { ids.add(o[1]); nodes.push({ id: o[1], t, config: JSON.parse(o[3].config) }); }
        const msgs = log.filter(([, o]) => ['msg', 'ev', 'val', 'cancel', 'hold'].includes(o[0]) && ids.has(o[1])).map(([t, o]) => o[0] === 'msg' ? { t, id: o[1], data: o[2] } : { t, id: o[1], op: o });
        try { UI.removeModule(id, true); } catch (e) {}
        return { nodes, msgs };
      }, k);
      if (r.err || !r.nodes.length) { console.log(k, 'skipped', r.err || 'no worklet'); continue; }
      const src = await page.evaluate(names => Object.fromEntries(names.map(n => [n, window.__waKeepSrc[n]])), [...new Set(r.nodes.map(n => n.config.name))]);
      fs.writeFileSync(path.join(OUT, k.replace(/\W/g, '_') + '.json'), JSON.stringify({ kind: k, ...r, src }));
      console.log(k.padEnd(14), r.nodes.map(n => n.config.name).join(' '), r.msgs.length, 'messages');
    }
    console.log('errors', errors.slice(0, 5));
  } finally { await browser.close(); srv.close(); }
})();
