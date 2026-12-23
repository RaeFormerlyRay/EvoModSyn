// library.js: the reference library, what the performer has listened to. It starts with the albums in shelf.js (measured by
// tools/listen_library.js) and grows with every recording you drop on it: the app listens to the file (listen.js), keeps the
// measurements in this browser and never the audio. The director reads the matching entries before it writes a piece.
'use strict';
const Library = (() => {
  const KEY = 'patchmind.library', $ = s => document.querySelector(s), norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const L = { mine: [], busy: 0 };
  try { L.mine = JSON.parse(localStorage.getItem(KEY) || '[]').filter(s => s && s.t && s.snd); } catch (e) { L.mine = []; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(L.mine)); return true; } catch (e) { return false; } };
  // everything as records: { id, artist, album, year, genre, songs, own }. Your own files are filed under what you call them
  L.records = () => {
    const own = {}; for (const s of L.mine) { const a = s.artist || '', b = s.tag || s.album || (s.artist ? '' : 'Your tracks'), k = norm(a + ' ' + b); (own[k] = own[k] || { artist: a, album: b, genre: s.genre || s.tag || '', songs: [], own: true }).songs.push(s); }
    return [...Object.values(own), ...SHELF].map((r, i) => ({ ...r, id: 'R' + (i + 1) }));
  };
  const title = r => [r.artist, r.album].filter(Boolean).join(' - ');
  // one line each, so Claude can choose what to hear in full
  L.index = () => L.records().map(r => `${r.id} ${title(r)}${r.year ? ` (${r.year})` : ''}${r.genre ? `, ${r.genre}` : ''}${r.of ? `, a foundation of ${r.of}` : ''}${r.own ? ', a recording the person added' : ''}: ${r.songs.map(s => Math.round(s.bpm)).join('/')} BPM`).join('\n');
  L.text = ids => { const want = new Set(ids); return L.records().filter(r => want.has(r.id)).map(r => `${title(r)}${r.year ? ` (${r.year})` : ''}\n${r.songs.map(Listen.say).join('\n')}`).join('\n\n'); };
  // names in a request, forgiving a slip of a letter or two ("Druqs" is Drukqs)
  const off = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
  const COMMON = new Set('drunk blonde justice goat face brat duality donuts california valve chaser open wound actress daughters the garden half life slint'.split(' ')); // names that are also ordinary words: only with "like", "from" and so on before them, or in capitals
  function has(text, name) {
    const T = norm(text).split(' '), N = norm(name.replace(/\(.*?\)/g, '')).split(' ').filter(Boolean); if (!N.length || N.join('').length < 3) return false;
    for (let i = 0; i + N.length <= T.length; i++) { if (!N.every((w, j) => w === T[i + j] || (w.length > 4 && off(w, T[i + j]) <= (w.length > 7 ? 2 : 1)))) continue; if (N.length > 1 || !COMMON.has(N[0]) || /^(like|from|by|off|sounds?|style)$/.test(T[i - 1] || '')) return true; }
    return false;
  }
  L.find = text => { const rs = L.records(), alb = rs.filter(r => r.album && has(text, r.album)); if (alb.length) return alb.map(r => r.id).slice(0, 4); return rs.filter(r => (r.artist && has(text, r.artist)) || r.songs.some(s => r.own && has(text, s.t))).map(r => r.id).slice(0, 4); };

  // ---------- adding recordings ----------
  // the title, artist, album and genre written inside an MP3
  function id3(ab) {
    const b = new Uint8Array(ab), o = {}; if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return o; const v = b[3], u7 = i => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], end = Math.min(b.length, 10 + u7(6)); if (v < 3) return o;
    for (let i = 10; i + 10 < end;) { const k = String.fromCharCode(...b.slice(i, i + 4)); if (!/^[A-Z0-9]{4}$/.test(k)) break; const n = v === 4 ? u7(i + 4) : b[i + 4] * 16777216 + (b[i + 5] << 16 | b[i + 6] << 8 | b[i + 7]); if (n <= 0 || i + 10 + n > end) break;
      const f = { TIT2: 't', TPE1: 'artist', TALB: 'album', TCON: 'genre' }[k]; if (f) { const e = b[i + 10], d = b.slice(i + 11, i + 10 + n); o[f] = new TextDecoder(['latin1', 'utf-16', 'utf-16be', 'utf-8'][e] || 'latin1').decode(d).split('\0')[0].replace(/^\(\d+\)/, '').trim().slice(0, 120); } i += 10 + n; }
    return o;
  }
  L.id3 = id3;
  L.add = async (file, tag = '') => {
    const ab = await file.arrayBuffer(), meta = id3(ab), name = (file.name || 'track').replace(/\.[a-z0-9]+$/i, ''), buf = await Engine.ctx.decodeAudioData(ab);
    const [, who, what] = /^(?:\d+[\s.-]+)?(.+?) - (?:\d+[\s.-]+)?(.+)$/.exec(name) || [];
    const s = { t: meta.t || what || name, artist: meta.artist || (meta.t ? '' : who) || '', album: meta.album || '', genre: meta.genre || '', tag: tag.trim().slice(0, 60), ...Listen.compact(await Listen.measure(buf)) };
    L.mine = L.mine.filter(x => !(x.t === s.t && x.artist === s.artist)); L.mine.unshift(s); s.kept = save(); return s;
  };
  L.addAll = async (files, tag) => {
    const list = [...files]; L.busy = list.length; let ok = 0, bad = [];
    for (const [i, f] of list.entries()) {
      say(`Listening to ${f.name} (${i + 1} of ${list.length})…`);
      try {
        if (/\.json$/i.test(f.name)) { const d = JSON.parse(await f.text()); const add = (Array.isArray(d) ? d : []).filter(s => s && s.t && s.snd && Array.isArray(s.bars) && !L.mine.some(x => x.t === s.t && x.artist === s.artist)); L.mine.push(...add); save(); ok += add.length; }
        else { const s = await L.add(f, tag); ok++; AI.log('ear', `listened to <b>${esc(s.t)}</b>: ${s.bpm} BPM, ${esc(s.key)}, ${s.den} hits a second, bars change ${Math.round(s.ch * 100)}%. It is in your library now.`); if (!s.kept) bad.push(`${s.t} (heard, but this browser has no room to keep it after you close the page)`); }
      } catch (e) { bad.push(`${f.name} (${/decode/i.test(e.name + e.message) ? 'not a sound file this browser can read' : e.message})`); }
      L.busy--; draw(); await new Promise(r => setTimeout(r, 0));
    }
    L.busy = 0; say(`${ok ? `Added ${ok} to your library.` : ''}${bad.length ? ` Could not add ${bad.join(', ')}.` : ''}`.trim());
  };
  L.remove = s => { L.mine = L.mine.filter(x => x !== s); save(); draw(); };

  // ---------- the panel ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), say = t => { const el = $('#libsay'); if (el) el.textContent = t; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const use = r => { $('#task').value = r.own && !r.artist ? `Make a song like my ${r.album || r.songs[0].t} recordings` : `Make a song like it's from ${r.album || r.songs[0].t}${r.artist ? ` by ${r.artist}` : ''}`; $('#task').focus(); $('#task').scrollIntoView({ block: 'nearest' }); };
  function draw() {
    const box = $('#liblist'); if (!box) return; const q = norm($('#libfind').value), rs = L.records(); $('#libcount').textContent = `${rs.length} records, ${rs.reduce((n, r) => n + r.songs.length, 0)} songs heard`; box.textContent = '';
    for (const r of rs) {
      if (q && !norm(`${title(r)} ${r.genre} ${r.of || ''} ${r.songs.map(s => s.t).join(' ')}`).includes(q)) continue; const row = el('div', 'librow' + (r.own ? ' own' : '')), b = el('button', 'libgo'); b.type = 'button'; b.title = 'Ask for a song like this'; b.append(el('b', '', r.album || r.artist), el('span', '', [r.album && r.artist, r.year, r.of && `${r.of} foundation`, r.songs.map(s => Math.round(s.bpm)).filter((v, i, a) => a.indexOf(v) === i).slice(0, 4).join(' · ') + ' BPM'].filter(Boolean).join(' · '))); b.onclick = () => use(r); row.append(b);
      if (r.own) for (const s of r.songs) { const x = el('button', 'libx', '✕'); x.type = 'button'; x.title = x.ariaLabel = `Forget ${s.t}`; x.onclick = () => L.remove(s); row.append(el('span', 'libsong', s.t), x); }
      box.append(row);
    }
    if (!box.children.length) box.append(el('p', 'hint', 'Nothing by that name yet. Drop the MP3 above and it will be.')); $('#libsave').hidden = !L.mine.length;
  }
  function mount() {
    const z = $('#libdrop'), f = $('#libfile'); if (!z) return; const go = files => { if (!files.length) return; if (L.busy) { say('Still listening to the last ones. Add more when it is done.'); return; } L.addAll(files, $('#libtag').value); };
    f.onchange = () => { go([...f.files]); f.value = ''; }; for (const t of ['dragenter', 'dragover']) z.addEventListener(t, e => { e.preventDefault(); z.classList.add('over'); }); for (const t of ['dragleave', 'drop']) z.addEventListener(t, () => z.classList.remove('over')); z.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); go([...e.dataTransfer.files]); });
    $('#libfind').oninput = draw; $('#libsave').onclick = () => Session.download('patchmind-library.json', JSON.stringify(L.mine), 'application/json'); draw();
  }
  L.mount = mount; L.draw = draw; mount(); return L;
})();
