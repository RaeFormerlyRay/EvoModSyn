// session.js: keep the music. Save, load, duplicate and share whole racks, autosave every minute, undo and redo for
// everything you do by hand, and record the master (or every mixer channel on its own) to WAV files.
'use strict';
const Session = (() => {
  const E = Engine, ctx = E.ctx, $ = s => document.querySelector(s), h = UI.h;
  const FORMAT = 1; // raise this when the saved shape changes, and add a step to MIGRATE so old patches still open
  const clone = o => JSON.parse(JSON.stringify(o));
  const S = { name: '', dirty: false, rec: null };

  // ---------- storage: the browser's database, or memory for this visit when a page may not use it ----------
  const mem = new Map(); let dbP = null, persistent = true;
  const db = () => dbP || (dbP = new Promise(res => {
    try { const r = indexedDB.open('patchmind', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => { persistent = false; res(null); }; }
    catch (e) { persistent = false; res(null); }
  }));
  const tx = async (mode, fn) => { const d = await db(); if (!d) return undefined; return new Promise((res, rej) => { const t = d.transaction('kv', mode), r = fn(t.objectStore('kv')); t.oncomplete = () => res(r?.result); t.onerror = t.onabort = () => rej(t.error); }); };
  const store = {
    get: async k => (await db()) ? tx('readonly', s => s.get(k)) : mem.get(k),
    set: async (k, v) => { if (await db()) await tx('readwrite', s => s.put(v, k)); else mem.set(k, v); },
    del: async k => { if (await db()) await tx('readwrite', s => s.delete(k)); else mem.delete(k); },
    keys: async p => ((await db()) ? await tx('readonly', s => s.getAllKeys()) : [...mem.keys()]).filter(k => String(k).startsWith(p)),
    get persistent() { return persistent; }
  };

  // ---------- one patch = both layers, patterns, the song and the timeline ----------
  const SONG = ['form', 'sections', 'total', 'loop', 'partsBy', 'two', 'hook', 'verse', 'progs', 'base', 'p', 'on'];
  function capture(name) {
    const song = {}; try { for (const k of SONG) if (Song[k] !== undefined) song[k] = clone(Song[k]); if (AI.motif) song.motif = clone(AI.motif); } catch (e) { song.on = false; }
    return {
      app: 'patchmind', v: FORMAT, name: name || S.name || 'Untitled', saved: new Date().toISOString(), bpm: E.bpm,
      layers: [Layers.snapshot(0), E.hasLayer(1) ? Layers.snapshot(1) : null], fade: Layers.xpos(), harmony: E.layers.map(Ly => clone(Ly.harmony)), song,
      timeline: { events: clone(TL.events), snapshot: TL.snapshot ? clone(TL.snapshot) : null, clips: TL.clips.length }, scenes: window.Scenes?.save?.() ?? null, view: { rack: window.RackView?.save?.() ?? null },
      brief: { task: $('#task').value, persona: $('#persona').value }
    };
  }
  // each step turns version n into n + 1
  const MIGRATE = {};
  function upgrade(d) {
    if (!d || d.app !== 'patchmind' || !Array.isArray(d.layers)) throw new Error('This is not a PatchMind patch.');
    if (d.v > FORMAT) throw new Error('This patch was saved by a newer PatchMind. Reload the page to get the latest version, then try again.');
    while (d.v < FORMAT) { d = MIGRATE[d.v](d); d.v++; }
    return d;
  }
  async function apply(raw) {
    const d = upgrade(clone(raw)), was = E.running, missing = [];
    if (AI.busy) { AI.stop(); for (let i = 0; i < 40 && AI.busy; i++) await UI.sleep(100); }
    Song.stop(); if (was) E.stop();
    if (UI.split) UI.setSplit(false);
    if (E.V !== 0 || E.L !== 0) UI.showLayer(0);
    for (const L of [0, 1]) for (const s of d.layers[L]?.mods || []) if (!Mods.TYPES[s.kind] && !['Clock', 'Monitor'].includes(s.kind)) missing.push(s.kind);
    for (const L of [1, 0]) { E.within(L, () => { E.clearCables(); for (const id of [...E.order]) if (E.mods[id].kind !== 'Tape') UI.removeModule(id, true); }); if (d.layers[L]) Layers.load(L, { ...d.layers[L], mods: d.layers[L].mods.filter(m => !missing.includes(m.kind)) }); }
    Layers.crossfade(d.fade || 0, 0.05);
    if (Array.isArray(d.timeline?.events)) { TL.events.splice(0, TL.events.length, ...d.timeline.events); TL.snapshot = d.timeline.snapshot; TL.draw(); }
    window.Scenes?.load?.(d.scenes); window.RackView?.load?.(d.view?.rack);
    if (d.brief) { $('#task').value = d.brief.task || $('#task').value; $('#persona').value = d.brief.persona || $('#persona').value; }
    if (was || (d.song?.on && ctx.state === 'running')) E.start();
    (d.harmony || []).forEach((hh, L) => { if (hh?.length) E.layers[L].harmony = [{ ...hh[hh.length - 1], start: 0 }]; });
    if (d.song?.sections?.length) { // the song starts again from its first section on the next bar
      for (const k of SONG) if (k !== 'on' && d.song[k] !== undefined) Song[k] = d.song[k]; if (d.song.motif) AI.motif = d.song.motif;
      Object.assign(Song, { cur: -1, done: false, planning: -1, autos: [], fresh: {}, live: 0 }); Song.sections.forEach((s, i) => { s.written = false; s.planned = i === 0 ? s.planned : false; });
      if (d.song.on) { Song.on = true; Song.startBar = Math.ceil(E.step / 16) + 1; } Song.render();
    }
    E.within(0, () => E.order.forEach(id => { const m = E.mods[id]; m.ui?.renderAll?.(); m.ui?.renderGrid?.(); }));
    UI.syncCables(); UI.layout(); UI.status(); S.name = d.name; S.dirty = false; label();
    if (missing.length) UI.flashMsg(`Opened without ${[...new Set(missing)].join(', ')}: this version of PatchMind does not have ${missing.length > 1 ? 'them' : 'it'}.`);
    E.fire('patch', { name: d.name });
    return { missing };
  }

  // ---------- library ----------
  const L = {
    list: async () => { const ks = await store.keys('patch:'), out = []; for (const k of ks) { const d = await store.get(k); if (d) out.push({ key: k, name: d.name, saved: d.saved, mods: d.layers[0].mods.length + (d.layers[1]?.mods.length || 0) }); } return out.sort((a, b) => b.saved.localeCompare(a.saved)); },
    save: async name => { name = (name || '').trim() || 'Untitled'; const d = capture(name); await store.set('patch:' + name.toLowerCase(), d); S.name = name; S.dirty = false; label(); return d; },
    open: async key => { const d = await store.get(key); if (d) await History.wrap('open ' + d.name, () => apply(d)); },
    copy: async key => { const d = await store.get(key); if (!d) return; const names = new Set((await L.list()).map(x => x.name)); let n = d.name + ' copy', i = 2; while (names.has(n)) n = `${d.name} copy ${i++}`; await store.set('patch:' + n.toLowerCase(), { ...d, name: n, saved: new Date().toISOString() }); return n; },
    remove: key => store.del(key)
  };
  // autosave: once a minute when something changed, and when the page is hidden. The last one is offered after a reload
  let lastAuto = '';
  async function autosave() { try { const d = capture('Autosave'), sig = JSON.stringify([d.layers, d.song?.sections?.length]); if (sig === lastAuto || !ready) return; lastAuto = sig; await store.set('auto', { ...d, name: S.name || 'Autosave' }); } catch (e) { console.warn('autosave', e); } }
  let ready = false;
  setInterval(autosave, 60000); document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });

  // ---------- sharing: a file, or a code that fits in a message ----------
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const pipe = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
  async function toCode() { const d = capture(); d.timeline = { events: [], snapshot: null }; return 'PM1.' + b64(await pipe(new TextEncoder().encode(JSON.stringify(d)), new CompressionStream('deflate-raw'))); }
  async function fromCode(txt) {
    txt = txt.trim(); if (txt.startsWith('{')) return upgrade(JSON.parse(txt));
    const c = txt.replace(/\s+/g, ''); if (!c.startsWith('PM1.')) throw new Error('That does not look like a PatchMind code. Codes start with PM1.');
    let j; try { const bin = atob(c.slice(4).replace(/-/g, '+').replace(/_/g, '/')); j = JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(bin, x => x.charCodeAt(0)), new DecompressionStream('deflate-raw')))); } catch (e) { throw new Error('The code is incomplete or damaged. Copy the whole code and try again.'); }
    return upgrade(j);
  }
  async function download(filename, data, type) {
    let dl = null; try { dl = window.claude?.use ? await window.claude.use('downloads') : null; } catch (e) { dl = null; }
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    if (dl) { try { await dl.save({ filename, data: blob }); return true; } catch (e) { UI.flashMsg('The file was not saved: ' + (e?.message || 'the download was declined')); return false; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
  }
  const safe = s => (s || 'patchmind').replace(/[^\w\- ]+/g, '').trim().replace(/ +/g, '-') || 'patchmind';

  // ---------- undo and redo ----------
  // Before each gesture of yours the rack is photographed, and again after it. The difference is what undo reverses, so
  // it covers knobs, cables, steps, removed modules and whole resets, and leaves alone what the AI changed meanwhile.
  const History = (() => {
    const H = { past: [], future: [], busy: false }, MAX = 120;
    const shot = () => [Layers.snapshot(0), E.hasLayer(1) ? Layers.snapshot(1) : null];
    const ck = c => `${c.from.mod}.${c.from.port}>${c.to.mod}.${c.to.port}`;
    const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
    function diff(A, B) {
      const out = [];
      for (const Lr of [0, 1]) {
        const a = A[Lr] || { mods: [], cables: [] }, b = B[Lr] || { mods: [], cables: [] }, am = new Map(a.mods.map(m => [m.id, m])), bm = new Map(b.mods.map(m => [m.id, m]));
        const d = { L: Lr, mods: [], params: [], data: [], cables: [], order: null };
        for (const [id, m] of am) { const n = bm.get(id); if (!n || n.kind !== m.kind) d.mods.push({ id, a: m, b: n || null }); }
        for (const [id, n] of bm) { const m = am.get(id); if (!m) { d.mods.push({ id, a: null, b: n }); continue; } if (m.kind !== n.kind) continue;
          for (const k of Object.keys(n.params)) if (Math.abs((m.params[k] ?? n.params[k]) - n.params[k]) > 1e-6) d.params.push({ id, k, a: m.params[k], b: n.params[k] });
          if (!same(m.data, n.data) || !same(m.extra, n.extra)) d.data.push({ id, a: { data: m.data, extra: m.extra }, b: { data: n.data, extra: n.extra } }); }
        const ac = new Map(a.cables.map(c => [ck(c), c])), bc = new Map(b.cables.map(c => [ck(c), c]));
        for (const [k, c] of ac) if (!bc.has(k)) d.cables.push({ a: c, b: null }); for (const [k, c] of bc) if (!ac.has(k)) d.cables.push({ a: null, b: c });
        const oa = a.mods.map(m => m.id), ob = b.mods.map(m => m.id); if (!same(oa, ob)) d.order = { a: oa, b: ob };
        if (d.mods.length || d.params.length || d.data.length || d.cables.length || d.order) out.push(d);
      }
      return out;
    }
    // playback moves cur / loops along by itself: only count a data change when the notes, chain or mutes changed
    const meaningful = d => d.mods.length || d.params.length || d.cables.length || d.order || d.data.some(x => { const f = y => JSON.stringify([y.data && { ...y.data, cur: 0 }, y.extra]); return f(x.a) !== f(x.b); });
    const nameOf = (Lr, id) => E.layers[Lr].mods[id]?.name || id;
    function describe(ds) {
      const d = ds[0]; if (!d) return 'nothing';
      const gone = d.mods.filter(m => !m.b), add = d.mods.filter(m => !m.a);
      if (gone.length + add.length > 3) return 'the whole rack'; if (gone.length) return `removing ${gone[0].a.name}`; if (add.length) return `adding ${add[0].b.name}`;
      const cg = d.cables.filter(c => !c.b).length, ca = d.cables.length - cg; if (d.cables.length && !d.params.length) return ca && cg ? 'moving a cable' : ca ? (ca > 1 ? `${ca} new cables` : 'a new cable') : cg > 1 ? `clearing ${cg} cables` : 'removing a cable';
      if (d.params.length === 1) { const p = d.params[0]; return `${nameOf(d.L, p.id)} ${E.layers[d.L].mods[p.id]?.params[p.k]?.label || p.k}`; }
      if (d.params.length) return `${d.params.length} knobs`; if (d.data.length) return `the pattern on ${nameOf(d.L, d.data[0].id)}`; return 'the module order';
    }
    function play(ds, to) { // to: 'a' = undo, 'b' = redo
      const from = to === 'a' ? 'b' : 'a'; H.busy = true; TL.applying = true;
      try {
        for (const d of ds) E.within(d.L, () => {
          for (const m of d.mods) if (m[from] && E.mods[m.id]) UI.removeModule(m.id, true);
          const back = d.mods.filter(m => m[to]).map(m => m[to]); if (back.length) Layers.load(d.L, { mods: back, cables: [] });
          for (const p of d.params) if (p[to] != null) E.mods[p.id]?.params[p.k]?.setNorm(p[to]);
          for (const x of d.data) Layers.setData(E.mods[x.id], x[to]);
          for (const c of d.cables) if (c[from]) { const f = E.cables.find(y => ck(y) === ck(c[from])); if (f) E.disconnect(f); }
          for (const c of d.cables) if (c[to]) E.connect(c[to].from, c[to].to, { color: c[to].color });
          if (d.order) Layers.reorder(d.L, d.order[to]);
        });
        UI.syncCables(); UI.layout(); UI.status();
      } finally { H.busy = false; TL.applying = false; }
      E.fire('undo');
    }
    H.push = (before, name) => { open = null; /* this step covers the gesture that started it */ const ds = diff(before, shot()).filter(meaningful); if (!ds.length) return false; H.past.push({ ds, name: name || describe(ds) }); if (H.past.length > MAX) H.past.shift(); H.future = []; S.dirty = true; paint(); return true; };
    H.undo = () => { const x = H.past.pop(); if (!x) { UI.flashMsg('Nothing to undo'); return; } play(x.ds, 'a'); H.future.push(x); paint(); UI.flashMsg('Undid ' + x.name, 'Redo', H.redo); };
    H.redo = () => { const x = H.future.pop(); if (!x) { UI.flashMsg('Nothing to redo'); return; } play(x.ds, 'b'); H.past.push(x); paint(); UI.flashMsg('Redid ' + x.name, 'Undo', H.undo); };
    let depth = 0;
    H.wrap = async (name, fn) => { const b = depth ? null : shot(); depth++; try { return await fn(); } finally { depth--; if (b) H.push(b, name); } };
    function paint() { const u = $('#undo'), r = $('#redo'); if (!u) return; const p = H.past[H.past.length - 1], f = H.future[H.future.length - 1]; u.disabled = !p; r.disabled = !f; u.title = p ? `Undo ${p.name} (Ctrl+Z)` : 'Nothing to undo'; r.title = f ? `Redo ${f.name} (Ctrl+Shift+Z)` : 'Nothing to redo'; }
    Object.assign(H, { paint, shot, diff, play });
    // gestures: anything you press, turn or type in the rack, the layer bar or the top bar's patch buttons
    let open = null, t = 0; const zone = e => e.target?.closest?.('#rackrow, .layerbar, .pop-module, #clearpatch, #resetpatch') && !e.target.closest('#undo, #redo');
    const begin = e => { if (H.busy || depth || !zone(e)) return; clearTimeout(t); if (!open) open = shot(); };
    const end = () => { if (!open) return; clearTimeout(t); t = setTimeout(() => { const b = open; open = null; if (!depth) H.push(b); }, 140); };
    document.addEventListener('pointerdown', begin, true); document.addEventListener('pointerup', end, true); document.addEventListener('pointercancel', end, true);
    document.addEventListener('keydown', e => { if (!e.ctrlKey && !e.metaKey) begin(e); }, true); document.addEventListener('keyup', end, true);
    document.addEventListener('wheel', e => { if (e.target.closest?.('.dial')) { begin(e); end(); } }, { capture: true, passive: true });
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.target.closest?.('textarea, input:not([type=range]):not([type=checkbox])')) return; const k = e.key.toLowerCase();
      if (k === 'z') { e.preventDefault(); e.shiftKey ? H.redo() : H.undo(); } else if (k === 'y') { e.preventDefault(); H.redo(); } else if (k === 's') { e.preventDefault(); quickSave(); }
    });
    return H;
  })();

  // ---------- recording ----------
  const i16 = f => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = f[i]; o[i] = (v > 1 ? 1 : v < -1 ? -1 : v) * 32767; } return o; };
  function wav(blocks, frames, ch, sr) { // blocks: arrays of Int16Array per channel
    const bytes = frames * ch * 2, b = new ArrayBuffer(44), v = new DataView(b), str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, bytes, true);
    const parts = [b]; for (const bl of blocks) { const n = bl[0].length, o = new Int16Array(n * ch); for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) o[i * ch + c] = bl[c][i]; parts.push(o); }
    return new Blob(parts, { type: 'audio/wav' });
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = t[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
  async function zip(files) { // stored, not compressed: audio barely shrinks
    const parts = [], dir = []; let at = 0; const enc = new TextEncoder();
    for (const f of files) {
      const nm = enc.encode(f.name), u = new Uint8Array(await f.blob.arrayBuffer()), crc = CRC(u), mk = (sig, extra) => { const b = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const w2 = x => { b.setUint16(o, x, true); o += 2; }, w4 = x => { b.setUint32(o, x, true); o += 4; }; w4(sig); if (extra) w2(20); w2(20); w2(0); w2(0); w2(0); w2(0x21); w4(crc); w4(u.length); w4(u.length); w2(nm.length); w2(0); if (extra) { w2(0); w2(0); w2(0); w4(0); w4(at); } return b.buffer; };
      dir.push(mk(0x02014b50, true), nm); const hd = mk(0x04034b50, false); parts.push(hd, nm, u); at += hd.byteLength + nm.length + u.length;
    }
    const size = dir.reduce((n, d) => n + (d.byteLength ?? d.length), 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
    return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
  }
  const LIMIT = { master: 60 * 60, stems: 15 * 60 };
  function recStart(kind = 'master') {
    if (S.rec) return; const tracks = [];
    const add = (name, node) => { const t = { name, blocks: [], frames: 0 }; t.stop = AudioThread.tap(node, ch => { t.blocks.push(ch.map(i16)); t.frames += ch[0].length; }, { channels: 2, size: 8192, onEnd: () => t.done?.() }); tracks.push(t); };
    add('Master', E.out);
    if (kind === 'stems') for (const Ly of E.layers) for (const id of Ly.order) { const m = Ly.mods[id]; if (m.kind !== 'Mixer') continue; m.ch.forEach((c, i) => { const cab = Ly.cables.find(x => x.to.mod === id && x.to.port === 'IN' + (i + 1)); if (cab) add(`${Ly.i ? 'B ' : ''}${m.name} ${i + 1} ${Ly.mods[cab.from.mod].name}${cab.from.port === 'OUT' ? '' : ' ' + cab.from.port}`, c.post || c.lv); }); }
    S.rec = { kind, tracks, t0: performance.now(), timer: setInterval(() => { paintRec(); if ((performance.now() - S.rec.t0) / 1000 > LIMIT[kind]) recStop(); }, 500) }; paintRec();
    UI.flashMsg(kind === 'stems' ? `Recording the master and ${tracks.length - 1} mixer channels` : 'Recording the master');
  }
  async function recStop() {
    const r = S.rec; if (!r) return null; clearInterval(r.timer); S.rec = null; paintRec();
    await Promise.all(r.tracks.map(t => new Promise(res => { t.done = res; t.stop(); setTimeout(res, 1500); })));
    const base = safe(S.name || $('#task').value.slice(0, 40)), sr = ctx.sampleRate, files = r.tracks.map((t, i) => ({ name: `${base}/${String(i).padStart(2, '0')} ${t.name.replace(/[^\w\- ]+/g, '')}.wav`, blob: wav(t.blocks, t.frames, 2, sr) }));
    const out = r.kind === 'stems' ? { name: base + '-stems.zip', blob: await zip(files) } : { name: base + '.wav', blob: files[0].blob };
    S.lastTake = { ...out, sec: r.tracks[0].frames / sr }; const a = $('#take'); if (a) showTake(); openPanel('rec'); return S.lastTake;
  }
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function paintRec() { const b = $('#rec'); if (!b) return; const on = !!S.rec; b.classList.toggle('on', on); b.innerHTML = on ? `<i class="rdot"></i>Stop ${mmss((performance.now() - S.rec.t0) / 1000)}` : '<i class="rdot"></i>Record'; }

  // ---------- panels ----------
  const pop = h('div', 'pop'); pop.hidden = true; document.body.append(pop); let which = null;
  const closePanel = () => { pop.hidden = true; which = null; };
  const btn = (txt, fn, cls = '') => { const b = h('button', 'btn ' + cls); b.type = 'button'; b.textContent = txt; b.onclick = fn; return b; };
  function openPanel(name, anchor) {
    if (Dock.has(name)) { closePanel(); return Dock.open(name, anchor); } // most panels live beside the case (dock.js); the rest open where you pressed
    if (which === name && !pop.hidden && anchor) { closePanel(); return; }
    which = name; pop.innerHTML = ''; pop.hidden = false; const el = anchor || $({ patches: '#patches', rec: '#rec', scenes: '#scenesbtn', keys: '#keysbtn' }[name] || '#patches'), r = el.getBoundingClientRect();
    pop.className = 'pop pop-' + name; PANELS[name](pop); const w = pop.offsetWidth; pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left)) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; pop.style.maxHeight = (innerHeight - r.bottom - 20) + 'px';
    if (innerHeight - r.bottom < 300 && r.top > innerHeight - r.bottom) { pop.style.maxHeight = (r.top - 20) + 'px'; pop.style.top = Math.max(8, r.top - 6 - pop.offsetHeight) + 'px'; } // no room below: open upwards
  }
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !e.target.closest('.pop, [data-pop]')) closePanel(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) closePanel(); });
  const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + t; };
  async function quickSave() { if (!S.name) { openPanel('patches')?.querySelector('input')?.focus(); return; } try { await L.save(S.name); UI.flashMsg(`Saved ${S.name}`); } catch (e) { UI.flashMsg('Could not save: ' + e.message); } }
  const PANELS = {
    async patches(p) {
      const head = h('div', 'poprow'), inp = h('input', 'txt'); inp.placeholder = 'Name this patch'; inp.value = S.name; inp.setAttribute('aria-label', 'Patch name');
      const go = async () => { try { await L.save(inp.value); UI.flashMsg(`Saved ${S.name}`); draw(); } catch (e) { UI.flashMsg('Could not save: ' + e.message); } };
      inp.onkeydown = e => { if (e.key === 'Enter') go(); }; head.append(inp, btn('Save', go, 'primary')); p.append(head);
      const list = h('div', 'poplist'); p.append(list);
      const draw = async () => {
        const items = await L.list(), auto = await store.get('auto'); list.innerHTML = '';
        const row = (name, sub, open, more = []) => { const r = h('div', 'prow'), b = h('button', 'pname'); b.type = 'button'; const n = h('b'); n.textContent = name; const s = h('span'); s.textContent = sub; b.append(n, s); b.onclick = open; r.append(b, ...more); list.append(r); };
        if (auto) row('Last autosave', `${auto.name} · ${when(auto.saved)}`, async () => { await History.wrap('open the autosave', () => apply(auto)); closePanel(); });
        for (const it of items) { const dup = btn('Copy', async () => { await L.copy(it.key); draw(); }, 'mini'), del = btn('Delete', async () => { if (del.dataset.sure) { await L.remove(it.key); draw(); } else { del.dataset.sure = 1; del.textContent = 'Sure?'; setTimeout(() => { delete del.dataset.sure; del.textContent = 'Delete'; }, 2500); } }, 'mini'); row(it.name, `${it.mods} modules · ${when(it.saved)}`, async () => { await L.open(it.key); closePanel(); }, [dup, del]); }
        if (!items.length) list.append(h('p', 'hint', persistent ? 'Nothing saved yet. Patches stay in this browser.' : 'This page may not store data here, so patches last until you close it. Use Save file to keep them.'));
      };
      draw();
      const share = h('div', 'poprow'), code = h('textarea', 'code'); code.placeholder = 'Paste a patch code here'; code.rows = 2; code.setAttribute('aria-label', 'Patch code');
      const file = h('input'); file.type = 'file'; file.accept = '.json,.patchmind,application/json'; file.hidden = true;
      const load = async txt => { try { const d = await fromCode(txt); await History.wrap('open ' + d.name, () => apply(d)); closePanel(); UI.flashMsg(`Opened ${d.name}`, 'Undo', History.undo); } catch (e) { UI.flashMsg(e.message); } };
      file.onchange = async () => { if (file.files[0]) load(await file.files[0].text()); };
      share.append(btn('Copy code', async () => { const c = await toCode(); try { await navigator.clipboard.writeText(c); UI.flashMsg(`Copied the patch code (${Math.ceil(c.length / 1024)} KB)`); } catch (e) { code.value = c; code.select(); UI.flashMsg('Select and copy the code'); } }), btn('Open code', () => load(code.value)), btn('Save file', () => download(safe(S.name) + '.patchmind.json', JSON.stringify(capture()), 'application/json')), btn('Open file', () => file.click()));
      p.append(h('h3', '', 'Share'), share, code, file, h('p', 'hint', 'A file keeps the timeline too. Audio clips on the timeline are not saved.'));
    },
    rec(p) {
      const row = h('div', 'poprow');
      if (S.rec) row.append(btn('Stop', recStop, 'stop')); else row.append(btn('Record master', () => { closePanel(); recStart('master'); }, 'primary'), btn('Record each channel', () => { closePanel(); recStart('stems'); }));
      p.append(row, h('div', '', '')); p.lastChild.id = 'take'; showTake(); p.append(h('p', 'hint', 'Master: one stereo WAV, up to 60 minutes. Each channel: a ZIP with the master and every patched mixer channel, up to 15 minutes.'));
    }
  };
  function showTake() { const el = $('#take'), t = S.lastTake; if (!el || !t) return; el.innerHTML = ''; const l = h('p'); l.textContent = `Last take: ${mmss(t.sec)}, ${(t.blob.size / 1048576).toFixed(1)} MB`; el.append(l); if (t.blob.type === 'audio/wav') { const a = h('audio'); a.controls = true; a.src = t.url || (t.url = URL.createObjectURL(t.blob)); el.append(a); } el.append(btn('Download ' + t.name, () => download(t.name, t.blob), 'primary')); }
  function label() { const b = $('#patches'); if (b) { b.textContent = S.name ? 'Patches: ' + S.name : 'Patches'; b.title = 'Save, open and share patches (Ctrl+S saves)'; } }

  $('#patches').onclick = e => openPanel('patches', e.currentTarget);
  $('#undo').onclick = History.undo; $('#redo').onclick = History.redo; History.paint();
  $('#rec').onclick = e => { if (S.rec) recStop(); else openPanel('rec', e.currentTarget); }; paintRec(); label();
  // once the starter patch is up: offer the autosave from last time
  S.start = async () => { ready = true; lastAuto = JSON.stringify([capture().layers, 0]); try { const a = await store.get('auto'); if (a) UI.flashMsg(`Your last session was saved ${when(a.saved)}`, 'Restore', () => History.wrap('restore the last session', () => apply(a)), 12000); } catch (e) { /* no storage */ } };
  return Object.assign(S, { capture, apply, upgrade, library: L, store, toCode, fromCode, download, History, recStart, recStop, openPanel, closePanel, PANELS, btn, autosave, FORMAT, wav });
})();
