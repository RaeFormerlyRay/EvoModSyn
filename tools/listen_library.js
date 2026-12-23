// listen_library.js: builds src/shelf.js, the measured part of the reference library. For every album in
// tools/shelf_albums.txt it finds the album through Apple's public search, plays its 30-second previews through the app's
// own listening code (src/listen.js, src/cdj.js, src/critic.js) and keeps the measurements. No audio is kept or committed.
// Run: node tools/listen_library.js            (needs ffmpeg, Playwright, and itunes.apple.com + audio-ssl.itunes.apple.com)
//      node tools/listen_library.js --only 5   (the first five, to try it)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFile } = require('child_process'), { open } = require('../tests/page.js');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'shelf-')), CACHE = path.join(os.tmpdir(), 'patchmind-shelf.json'), sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (c, a) => new Promise((res, rej) => execFile(c, a, { maxBuffer: 1 << 26 }, (e, o) => e ? rej(e) : res(o)));
const norm = s => String(s).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const alike = (a, b) => { if (norm(a).replace(/ /g, '') === norm(b).replace(/ /g, '')) return 1; const A = new Set(norm(a).split(' ')), B = new Set(norm(b).split(' ')); let n = 0; for (const w of A) if (B.has(w)) n++; return n / Math.max(1, Math.max(A.size, B.size)); };
let last = 0; // Apple asks for about twenty searches a minute
async function apple(u) { for (let i = 0; i < 7; i++) { await sleep(Math.max(0, last + 3100 - Date.now())); last = Date.now(); try { return JSON.parse(await run('curl', ['-sf', '-m', '20', 'https://itunes.apple.com/' + u])).results; } catch (e) { console.error("apple", e.code, u.slice(0, 80)); await sleep(typeof e.code === "number" && e.code !== 22 ? 800 : 12000); } } return []; }

async function find(a) {
  // searching for songs finds albums that a search for albums misses
  const score = r => alike(r.artistName, a.artist) + 1.5 * alike(r.collectionName || '', a.album) - (/ - (Single|EP)$/.test(r.collectionName) && !/EP$/.test(a.album) ? 0.2 : 0) - (/instrumental|live|remix|karaoke|tribute/i.test(r.collectionName) && !/instrumental|live|remix/i.test(a.album) ? 0.5 : 0); let best = null, all = [];
  const weigh = rs => { all = rs; for (const r of rs) if (r.collectionId && alike(r.artistName, a.artist) >= 0.5 && alike(r.collectionName, a.album) >= 0.5 && (!best || score(r) > score(best))) best = r; };
  const q = `term=${encodeURIComponent(`${a.artist} ${a.album}`)}`; weigh(await apple(`search?${q}&entity=song&limit=200`));
  // then everything the artist has out
  if (!best) for (const w of (await apple(`search?term=${encodeURIComponent(a.artist)}&entity=musicArtist&limit=10`)).filter(r => alike(r.artistName, a.artist) >= 0.99).slice(0, 2)) { weigh(await apple(`lookup?id=${w.artistId}&entity=album&limit=200`)); if (best) break; }
  if (!best || alike(best.artistName, a.artist) < 0.5) weigh(await apple(`search?term=${encodeURIComponent(a.album)}&entity=album&limit=200`));
  if (!best) return null; const songs = (all.filter(r => r.collectionId === best.collectionId).length >= a.n ? all.filter(r => r.collectionId === best.collectionId) : await apple(`lookup?id=${best.collectionId}&entity=song&limit=200`)).filter(r => r.wrapperType === 'track' && r.previewUrl && r.trackTimeMillis > 50000);
  const n = Math.min(a.n, songs.length), pick = Array.from({ length: n }, (_, i) => songs[Math.floor((i + 0.5) * songs.length / n)]);
  return { artist: best.artistName, album: best.collectionName.replace(/ - (EP|Single)$/, ''), year: +String(best.releaseDate).slice(0, 4), genre: best.primaryGenreName, url: best.collectionViewUrl.split('?')[0], songs: pick.map(s => ({ t: s.trackName, u: s.previewUrl })) };
}

(async () => {
  const only = process.argv.includes('--only') ? +process.argv[process.argv.indexOf('--only') + 1] : 1e9;
  const list = fs.readFileSync(path.join(__dirname, 'shelf_albums.txt'), 'utf8').split('\n').filter(l => l.includes(' - ')).slice(0, only).map(l => { const [l2, n, of] = l.split(' | '), i = l2.indexOf(' - '); return { key: l2, artist: l2.slice(0, i), album: l2.slice(i + 3), n: +n || 4, of }; });
  const done = fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE)) : {}, queue = []; let searching = true, bad = [];
  const { page: first, close } = await open(), pages = [first, await first.context().browser().newPage(), await first.context().browser().newPage()];
  for (const p of pages) { if (p !== first) await p.goto(first.url()); await p.waitForFunction(() => typeof Listen !== 'undefined' && typeof AI !== 'undefined' && !!AI.wipe); await p.route('**/__wav/*', r => r.fulfill({ body: fs.readFileSync(path.join(TMP, path.basename(r.request().url()))), contentType: 'audio/wav' })); }
  const work = async p => { while (searching || queue.length) {
    const j = queue.shift(); if (!j) { await sleep(300); continue; }
    const f = path.join(TMP, `${j.id}.m4a`), w = `${j.id}.wav`;
    try {
      await run('curl', ['-sf', '--retry', '4', '--retry-all-errors', '-m', '60', '-o', f, j.s.u]); await run('ffmpeg', ['-v', 'error', '-y', '-i', f, '-ac', '1', '-ar', '44100', path.join(TMP, w)]);
      j.s.m = await p.evaluate(async w => { const b = await (await fetch('/__wav/' + w)).arrayBuffer(); return Listen.compact(await Listen.measure(await new OfflineAudioContext(1, 1, 44100).decodeAudioData(b))); }, w);
    } catch (e) { bad.push(`${j.a.key}: ${j.s.t}: ${String(e.message).slice(0, 120)}`); }
    for (const x of [f, path.join(TMP, w)]) fs.rmSync(x, { force: true });
    if (!--j.a.left && j.a.r.songs.some(s => s.m)) { const r = j.a.r; done[j.a.key] = { ...r, songs: r.songs.filter(s => s.m).map(s => ({ t: s.t, ...s.m })) }; fs.writeFileSync(CACHE, JSON.stringify(done)); console.log(`${Object.keys(done).length}/${list.length} ${j.a.key} -> ${r.artist} / ${r.album} (${r.year}, ${r.genre}) ${done[j.a.key].songs.map(s => s.bpm).join(' ')}`); }
  } };
  const workers = pages.map(work); let id = 0;
  for (const a of list) { if (done[a.key] || process.argv.includes('--write')) continue; const r = await find(a); if (!r || !r.songs.length) { bad.push(`${a.key}: not found`); console.log('MISS', a.key); continue; } a.r = r; a.left = r.songs.length; r.songs.forEach(s => queue.push({ id: id++, a, s })); }
  searching = false; await Promise.all(workers); await close(); fs.rmSync(TMP, { recursive: true });
  const out = list.filter(a => done[a.key]).map(a => { const { songs, ...r } = done[a.key]; return { ...r, ...(a.of ? { of: a.of } : {}), songs }; });
  fs.writeFileSync(path.join(ROOT, 'src/shelf.js'), `// shelf.js: made by tools/listen_library.js, not by hand. What was measured in 30-second previews of the albums in\n// tools/shelf_albums.txt: numbers and patterns only, no audio. How to read a song: Listen.compact in listen.js.\n'use strict';\nconst SHELF = [\n${out.map(a => JSON.stringify(a)).join(',\n')}\n];\nif (typeof module !== 'undefined') module.exports = SHELF;\n`);
  console.log(`wrote src/shelf.js: ${out.length} albums, ${out.reduce((n, a) => n + a.songs.length, 0)} songs`); if (bad.length) console.log('NOT MEASURED\n' + bad.join('\n'));
})();
