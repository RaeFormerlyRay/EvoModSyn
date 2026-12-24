// host.js: the page's side of the plugin. Loaded right after webaudio.js and before PatchMind's own scripts.
//  * __wa: the backend of webaudio.js, over JUCE's native functions (wa_ops, wa_ana) and the 'wa' event the plugin
//    sends about a hundred times a second: { t: engine clock, notices, midi, transport }.
//  * timers: setTimeout and setInterval are run from that event, so the page keeps its beat when the plugin window
//    is closed and the web view is hidden (browsers slow hidden pages' own timers down to once a second or less).
//  * MIDI from the DAW arrives as a Web MIDI input; the DAW's transport and tempo drive the page's clock.
//  * the patch is saved with the DAW project (Session.capture / Session.apply).
'use strict';
(() => {
  // JUCE's bridge may appear a moment after this script runs: calls wait for it, in order
  let J = window.__JUCE__, rid = 1; const waiting = new Map(), early = [];
  const raw = (name, params, id) => J.backend.emitEvent('__juce__invoke', { name, params, resultId: id });
  const call = (name, ...params) => new Promise(res => { const id = rid++; waiting.set(id, res); if (J) raw(name, params, id); else early.push([name, params, id]); });
  const hello = () => {
    J = window.__JUCE__; if (!J) return false;
    J.backend.addEventListener('__juce__complete', ({ promiseId, result }) => { const f = waiting.get(promiseId); if (f) { waiting.delete(promiseId); f(result); } });
    J.backend.addEventListener('wa', onWa);
    for (const [n, p, id] of early.splice(0)) raw(n, p, id);
    if (window.__pmLog) window.__pmLog('bridge ready');
    return true;
  };
  // the page's errors go to the plugin's log (stderr, and PatchMind.log next to the plugin's settings)
  const log = (kind, a) => { try { call('pm_log', ...[kind + ': ' + Array.from(a).map(x => x && x.stack ? x.stack : typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })() : String(x)).join(' ').slice(0, 2000)]); } catch (e) {} };
  for (const k of ['error', 'warn']) { const o = console[k].bind(console); console[k] = (...a) => { o(...a); log(k, a); }; }
  window.addEventListener('error', e => log('uncaught', [e.message + ' @' + e.filename + ':' + e.lineno, e.error]));
  window.addEventListener('unhandledrejection', e => log('rejection', [e.reason]));
  // the page's modules (Engine, Session, AI...) are top-level consts: not properties of window, but visible to code
  // compiled in the global scope
  const G = n => { try { return Function('return typeof ' + n + ' === "undefined" ? undefined : ' + n)(); } catch (e) { return undefined; } };
  const H = window.__pmHost = { call, ready: false, sampleRate: window.__pmSR || 48000, G };

  // ---------------------------------------------------------------- clock
  let clockT = 0, clockAt = performance.now();
  const engineTime = () => clockT + Math.min(0.05, (performance.now() - clockAt) / 1000);

  // ---------------------------------------------------------------- analysers: asked for while the page draws them
  const ana = new Map(), wanted = new Map(); let anaBusy = false;
  const unb64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
  const red = new Map();
  async function fetchAnalysers() {
    if (anaBusy || !wanted.size) return; anaBusy = true;
    const now = performance.now(), ask = []; for (const [id, w] of wanted) { if (now - w.at > 1500) wanted.delete(id); else ask.push([id, w.size]); }
    try { const r = await call('wa_ana', JSON.stringify(ask)); if (r) { for (const k in r.a || {}) ana.set(+k, unb64(r.a[k])); for (const k in r.r || {}) red.set(+k, r.r[k]); } } catch (e) {}
    anaBusy = false;
  }
  window.__wa = {
    get sampleRate() { return H.sampleRate; },
    send(ops) { call('wa_ops', JSON.stringify(ops)).then(err => { if (err) console.warn('engine:', err); }); },
    time: engineTime,
    analyser(id, size) { const w = wanted.get(id); if (!w || w.size < size) wanted.set(id, { size, at: performance.now() }); else w.at = performance.now(); const d = ana.get(id); return d && d.length >= size ? d.subarray(d.length - size) : d; },
    reduction(id) { const w = wanted.get(-id); if (!w) wanted.set(-id, { size: 0, at: performance.now() }); else w.at = performance.now(); return red.get(id) || 0; },
  };

  // ---------------------------------------------------------------- timers driven by the plugin
  const rt = { setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window), setInterval: window.setInterval.bind(window), clearInterval: window.clearInterval.bind(window) };
  const timers = new Map(); let tid = 1e6;
  const add = (fn, ms, rep, args) => { const id = tid++; timers.set(id, { fn, ms: Math.max(rep ? 4 : 0, +ms || 0), at: performance.now() + (+ms || 0), rep, args }); return id; };
  window.setTimeout = (fn, ms, ...args) => typeof fn === 'function' ? add(fn, ms, false, args) : rt.setTimeout(fn, ms);
  window.setInterval = (fn, ms, ...args) => typeof fn === 'function' ? add(fn, ms, true, args) : rt.setInterval(fn, ms);
  window.clearTimeout = window.clearInterval = id => { if (!timers.delete(id)) { rt.clearTimeout(id); rt.clearInterval(id); } };
  let pumping = false;
  const pump = () => {
    if (pumping) return; pumping = true;
    try {
      const now = performance.now();
      for (const [id, t] of [...timers]) {
        if (t.at > now || !timers.has(id)) continue;
        if (t.rep) t.at = Math.max(t.at + t.ms, now); else timers.delete(id);
        try { t.fn(...t.args); } catch (e) { console.error(e); }
      }
    } finally { pumping = false; }
  };
  rt.setInterval(pump, 4);  // while the page is visible its own timers run too

  // ---------------------------------------------------------------- Web MIDI: the DAW's MIDI as one input
  const midiIn = { id: 'daw', name: 'DAW (plugin MIDI in)', manufacturer: 'PatchMind', type: 'input', state: 'connected', connection: 'open', onmidimessage: null, __ls: [],
    addEventListener(t, f) { if (t === 'midimessage') this.__ls.push(f); }, removeEventListener(t, f) { this.__ls = this.__ls.filter(x => x !== f); }, open: async function () { return this; }, close: async function () { return this; } };
  const access = { inputs: new Map([['daw', midiIn]]), outputs: new Map(), sysexEnabled: false, onstatechange: null, addEventListener() {}, removeEventListener() {} };
  navigator.requestMIDIAccess = async () => access;
  const midi = list => { H.midiIn = (H.midiIn || 0) + list.length; for (const [t, ...bytes] of list) { if (H.probe) call('pm_log', 'midi ' + bytes.join(',') + ' at ' + (+t).toFixed(3) + ', page clock ' + engineTime().toFixed(3)); const ev = { data: Uint8Array.from(bytes), timeStamp: performance.now() + Math.max(0, (t - engineTime()) * 1000), target: midiIn, type: 'midimessage' }; try { midiIn.onmidimessage?.(ev); } catch (e) { console.error(e); } for (const f of midiIn.__ls) { try { f(ev); } catch (e) { console.error(e); } } } };

  // ---------------------------------------------------------------- transport and tempo from the DAW
  let wasPlaying = null, lastBpm = 0;
  const transport = tr => {
    const E = G('Engine'); if (!E || !E.start || !H.ready) return;
    if (tr.bpm && Math.abs(tr.bpm - lastBpm) > 0.01) { lastBpm = tr.bpm; if (E.setBpm) E.setBpm(tr.bpm); }
    if (!tr.host) return;  // the standalone app has no transport of its own: the page's play button is the clock
    if (tr.playing && wasPlaying !== true) {
      E.start();
      // line the page's steps up with the DAW's sixteenths
      const q = tr.ppq * 4, next = Math.ceil(q - 1e-6), spb = 60 / (tr.bpm || E.bpm) / 4;
      E.step = next; E.nextTime = tr.t + (next - q) * spb; if (E.nextTime < engineTime() + 0.02) { E.step++; E.nextTime += spb; }
    } else if (!tr.playing && wasPlaying !== false) { if (E.running) E.stop(); }
    wasPlaying = !!tr.playing;
  };

  // ---------------------------------------------------------------- the plugin's event
  function onWa(d) {
    if (d.sr) H.sampleRate = d.sr;
    clockT = d.t; clockAt = performance.now();
    if (d.n && d.n.length) window.__waNotice(d.n.map(([node, kind, json]) => ({ node, kind, json })));
    if (d.m && d.m.length) midi(d.m);
    if (d.tr) transport(d.tr);
    pump();
    fetchAnalysers();
  }
  if (!hello()) { const iv = rt.setInterval(() => { if (hello()) rt.clearInterval(iv); }, 5); }

  // ---------------------------------------------------------------- saving with the project
  let lastSaved = '';
  const save = () => { try { const S = G('Session'); if (!H.ready || !S) return; const s = JSON.stringify(S.capture()); if (s !== lastSaved) { lastSaved = s; call('pm_state', s); } } catch (e) { console.warn('save', e); } };
  H.boot = async () => {
    const info = await call('pm_ready'); H.sampleRate = info.sr || 48000; H.info = info;
    // wait for the page to finish building itself, then put the saved patch in
    const ok = () => G('Engine') && G('Session') && G('Engine').cables;
    for (let i = 0; i < 400 && !ok(); i++) await new Promise(r => rt.setTimeout(r, 25));
    if (info.state) { try { await G('Session').apply(JSON.parse(info.state)); lastSaved = info.state; } catch (e) { console.warn('restore', e); } }
    H.ready = true; setInterval(save, 2000);
    // the DAW's MIDI is always connected: notes play the rack's voices (or a Keys module) as a keyboard does in the browser
    try { const P = G('Play'); if (P && P.connectMidi) await P.connectMidi(); } catch (e) { console.warn('midi', e); }
    // PM_PROBE=1 in the plugin's environment: the page reports its state to the log every few seconds (tests, support)
    H.probe = !!info.probe; if (info.probe) rt.setInterval(() => { try { const E = G('Engine'); call('pm_log', 'probe: ' + JSON.stringify({ t: +engineTime().toFixed(2), on: E && E.on, running: E && E.running, bpm: E && E.bpm, mods: E && E.order && E.order.length, cables: E && E.cables && E.cables.length, ctx: E && E.ctx && E.ctx.state, timers: timers.size, midiIn: H.midiIn || 0, midi: G('Play') && G('Play').midiState, ct: E && E.ctx && +E.ctx.currentTime.toFixed(3), target: G('Play') && G('Play').target, layer: G('Play') && G('Play').layer, V: E && E.V, layers: E && E.layers && E.layers.map(l => (l.awake ? 'on ' : 'off ') + (+l.level).toFixed(2)), tmod: (() => { try { const P = G('Play'), m = P.target && E.layers[P.layer].mods[P.target]; return m ? m.kind + (m.asleep ? ' asleep' : '') : null; } catch (e) { return String(e); } })(), hooked: !!midiIn.onmidimessage })); } catch (e) { call('pm_log', 'probe failed: ' + e); } }, 3000);
  };
  window.addEventListener('load', () => H.boot());
})();
