// chance.js: how a song avoids the formula. Instead of one template per genre, the big decisions (the order and length of
// the sections, the drum groove, which instruments, who rests where, how builds and fills go) are drawn from weighted
// chances. The genre sets the weights, so house still sounds like house. Many candidates are drawn for every song, then one
// is picked that fits the genre and your taste and is unlike the last songs, which are remembered in this browser.
'use strict';
const Chance = (() => {
  const KEY = 'patchmind.recent', KEYL = 'patchmind.variety', KEEP = 12, LEVELS = { familiar: 0.16, fresh: 0.5, wild: 0.88 };
  const C = { rnd: Math.random, plan: null, recent: [], level: 'fresh', LEVELS };
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* storage off */ } return null; };
  try { C.recent = JSON.parse(store(KEY) || '[]').filter(r => r && r.form && r.beat); } catch (e) { C.recent = []; }
  { const l = store(KEYL); if (LEVELS[l]) C.level = l; }
  const rnd = () => C.rnd(), hit = p => rnd() < p, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = a => a[Math.floor(rnd() * a.length)];
  // a weighted draw from [[value, weight], …] or { value: weight }
  const draw = list => { const l = Array.isArray(list) ? list : Object.entries(list); let r = rnd() * l.reduce((s, x) => s + x[1], 0); for (const [v, w] of l) if ((r -= w) < 0) return v; return l[l.length - 1][0]; };
  // the best few are likely, the rest possible: a softmax over scores
  const choose = (list, score, heat = 0.3) => { const s = list.map(score), m = Math.max(...s); return draw(list.map((x, i) => [x, Math.exp((s[i] - m) / heat)])); };
  const taste = (names, ctx) => typeof Taste === 'undefined' ? 0 : names.reduce((s, n) => s + Taste.value(n, ctx), 0);
  C.setLevel = l => { if (LEVELS[l]) { C.level = l; store(KEYL, l); } };
  C.forget = () => { C.recent = []; store(KEY, '[]'); };

  // ======================= SONG FORMS =======================
  // what may follow what, as chances; a genre's own template is mixed into these
  const NEXT = {
    club: { start: { intro: 6, verse: 1.6, drop: 0.9, break: 1 }, intro: { verse: 5, build: 2, drop: 1.4, break: 1.6 }, verse: { build: 4, drop: 2, break: 2.6, bridge: 0.6 }, build: { drop: 9, break: 0.8 },
      drop: { break: 4, verse: 3, bridge: 1.3 }, break: { build: 5, drop: 2.6, verse: 2 }, bridge: { build: 4, drop: 4, verse: 1 } },
    song: { start: { intro: 5, chorus: 1.7, verse: 3, break: 0.4 }, intro: { verse: 8, chorus: 1.6, bridge: 0.3 }, verse: { chorus: 4, pre: 2, build: 1.6, bridge: 0.5, break: 0.4 }, pre: { chorus: 9.5, break: 0.5 }, build: { chorus: 9.5, break: 0.4 },
      chorus: { verse: 5, bridge: 2, post: 1.3, break: 0.9, solo: 0.8 }, post: { verse: 6, bridge: 2.5, solo: 0.8 }, bridge: { chorus: 5, build: 2, verse: 1.5, solo: 0.7 }, break: { chorus: 4, build: 3, verse: 2 }, solo: { chorus: 5, verse: 3, bridge: 1 } },
    arc: { start: { intro: 5, verse: 2, break: 1.6, bridge: 0.8 }, intro: { verse: 6, bridge: 2, break: 2 }, verse: { bridge: 4.5, break: 3.5, chorus: 1.6 }, bridge: { verse: 5, break: 3, chorus: 1.6 }, break: { verse: 5, bridge: 4, chorus: 0.8 }, chorus: { break: 5, verse: 3, bridge: 2 } }
  };
  const FAMILY = { club: 'club', edm: 'club', trance: 'club', pop: 'song', 'verse-chorus': 'song', hiphop: 'song', through: 'arc' };
  const BIG = { club: ['drop'], song: ['chorus'], arc: ['verse', 'chorus'] };
  const PAYOFF = new Set(['chorus', 'drop']);
  const bigrams = parts => { const o = { start: { [parts[0][0]]: 1 } }; parts.forEach(([r], i) => { const n = parts[i + 1]?.[0]; if (n && n !== 'outro') { o[r] = o[r] || {}; o[r][n] = (o[r][n] || 0) + 1; } }); return o; };
  const norm = o => { const s = Object.values(o || {}).reduce((a, b) => a + b, 0) || 1; return Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, v / s])); };
  // the section lengths this template uses, with a chance of half, one and a half or double
  function lengthOf(role, tpl, d) {
    const own = tpl.filter(x => x[0] === role).map(x => x[1]), base = own.length ? pick(own) : { intro: 4, build: 4, pre: 4, post: 4, outro: 4 }[role] || Math.max(8, Math.min(16, tpl[1]?.[1] || 8));
    if (!hit(d * 0.75)) return base;
    const x = draw([[0.5, base > 4 ? 3 : 0], [1.5, 1], [2, base < 16 ? 2 : 0.3]]); return clamp(Math.round(base * x / 4) * 4, 4, 32);
  }
  // one candidate, walked section by section through the chances
  function walk(tpl, fam, d, target, first) {
    const own = bigrams(tpl), parts = []; let role = null, bars = 0, ll = 0;
    const step = from => { const a = norm(own[from]), b = norm(NEXT[fam][from]), w = own[from] ? clamp(1 - d * 1.15, 0.05, 0.95) : 0, all = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== from && k !== 'outro' && k !== 'final') all[k] = (a[k] || 0) * w + (b[k] || 0) * (1 - w); const n = draw(all); ll += Math.log(Math.max(0.01, all[n])); return n; };
    for (let i = 0; i < 16; i++) {
      role = !i && first ? first : step(role || 'start'); const b = lengthOf(role, tpl, d); parts.push([role, b]); bars += b;
      if (BIG[fam].includes(role) && bars >= target * 0.72 && (bars >= target || hit(0.55))) break;
    }
    ll /= parts.length;
    if (!hit(d * 0.38)) { const b = lengthOf('outro', tpl, d * 0.6); parts.push(['outro', b]); }
    return { parts, ll };
  }
  // jazz, blues and AABA keep their shape: only how many times round, who solos, and the ends change
  function traditional(kind, d) {
    const p = []; if (!hit(d * 0.7)) p.push(['intro', hit(d * 0.4) ? 8 : 4]);
    if (kind === 'blues') { const n = 4 + Math.floor(rnd() * 3); p.push(['verse', 12]); for (let i = 1; i < n - 1; i++) { const last = p[p.length - 1][0]; p.push([draw({ verse: last === 'verse' && i > 1 ? 0.6 : 3, chorus: last === 'chorus' ? 0 : 3, solo: last === 'solo' ? 0.8 : 2.4 }), 12]); } p.push([hit(0.7) ? 'chorus' : 'verse', 12]); }
    else {
      const head = () => p.push(['verse', 8], ['verse', 8], ['bridge', 8], ['verse', 8]); head();
      const solos = kind === 'jazz' ? draw([[1, 2], [2, 4], [3, 2]]) : draw([[0, 5], [1, 3]]);
      for (let i = 0; i < solos; i++) p.push(['solo', kind === 'jazz' ? (hit(0.7) ? 16 : 32) : 8]);
      if (kind === 'jazz' && hit(d * 0.4)) p.push(['break', 4]);
      if (solos) { if (kind === 'jazz' && hit(0.35 * d)) head(); else p.push(['bridge', 8], ['verse', 8]); }
    }
    if (hit(1 - d * 0.4)) p.push(['outro', 4]);
    return { parts: p, ll: -1 };
  }
  // the last big moment is the final one
  function crown(parts) {
    const out = parts.map(x => [x[0], x[1]]); let i = out.map(x => PAYOFF.has(x[0])).lastIndexOf(true); if (i < 0) i = out.map(x => x[0]).lastIndexOf('verse');
    if (i >= 0) out[i] = [out[i][0], out[i][1], 'final']; return out;
  }
  // how alike two orders of sections are, 0 to 1 (edit distance)
  const letters = parts => parts.map(x => ({ bridge: 'g', break: 'k', build: 'u', post: 't', pre: 'e' }[x[0]] || x[0][0])).join('');
  function alike(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = n; }
    return 1 - row[b.length] / Math.max(1, a.length, b.length);
  }
  function formTags(parts) {
    const r = parts.map(x => x[0]), t = [], f = r[0], n = k => r.filter(x => x === k).length, big = r.findIndex(x => PAYOFF.has(x));
    if (f !== 'intro') t.push(`form:an opening on the ${f}`); if (r[r.length - 1] !== 'outro') t.push('form:a sudden ending');
    if (!n('build') && !n('pre') && big >= 0) t.push('form:no build-up'); if (!n('break') && !n('bridge')) t.push('form:no breakdown'); if (n('solo')) t.push('form:solos');
    if (big >= 0) { const before = parts.slice(0, big).reduce((s, x) => s + x[1], 0) / parts.reduce((s, x) => s + x[1], 0); if (before > 0.42) t.push('form:a late payoff'); else if (before < 0.12) t.push('form:an early payoff'); }
    return t;
  }
  // near and recent songs count most
  const nearness = (genre, same) => { let worst = 0, sum = 0, w = 0; C.recent.forEach((r, i) => { const k = Math.pow(0.86, i) * (r.g === genre ? 1 : 0.55), s = same(r) * k; worst = Math.max(worst, s); sum += s; w += k; }); return w ? worst * 0.65 + (sum / w) * 0.35 : 0; };
  // o: genre, form (the template's name), parts (the template), d (distance), want (bars, when the length is given), brief
  C.form = o => {
    const tpl = o.parts, fam = FAMILY[o.form], nominal = tpl.reduce((s, x) => s + x[1], 0), t = o.brief || '', ctx = { genre: o.genre }, target = nominal * (o.want ? 1 : 0.8 + rnd() * 0.35);
    const no = r => new RegExp(`\\b(no|without( an?)?) (${r})s?\\b`, 'i').test(t), first = /start(s|ing)? (straight )?(with|on|at) (the |a )?(chorus|hook|drop)/i.test(t) && fam && fam !== 'arc' ? BIG[fam][0] : null, cands = [{ parts: tpl.map(x => x.slice(0, 2)), ll: -0.7 }];
    for (let i = 0; i < 40; i++) cands.push(fam ? walk(tpl, fam, o.d, target, first) : traditional(o.form, o.d));
    const ok = c => {
      const r = c.parts.map(x => x[0]), bars = c.parts.reduce((s, x) => s + x[1], 0), n = k => r.filter(x => x === k).length;
      if (o.want && r.length * 4 > o.want * 1.1) return false;
      if (bars < nominal * 0.5 || bars > nominal * 1.6 || r.length < 4) return false;
      if (fam === 'club' && (!n('drop') || r.indexOf('drop') > r.length * 0.7)) return false; if (fam === 'song' && n('chorus') < 2) return false;
      if (fam && r.some((x, i) => i && x === r[i - 1])) return false;
      if (r.filter((x, i) => (x === 'build' || x === 'pre') && !PAYOFF.has(r[i + 1])).length > 1 || (fam !== 'arc' && n('break') > 2) || n('build') + n('pre') > 4) return false; // one false build at most
      if (/build.?up|\bbuild\b/i.test(t) && !no('build.?up|build') && fam && fam !== 'arc' && !n('build') && !n('pre')) return false;
      for (const [k, re] of [['intro', 'intro'], ['outro', 'outro'], ['break', 'break(down)?'], ['bridge', 'bridge'], ['build', 'build(.?up)?']]) if (no(re) && n(k)) return false;
      if (first && r[0] !== first) return false;
      return true;
    };
    const good = cands.filter(ok); if (!good.length) return { parts: crown(cands[0].parts), tags: [] };
    const c = choose(good, c => c.ll * (1.15 - o.d) + 1.3 * taste(formTags(c.parts), ctx) - 2.4 * (0.35 + o.d) * nearness(o.genre, r => alike(letters(c.parts), r.form)) - Math.abs(Math.log(c.parts.reduce((s, x) => s + x[1], 0) / nominal)) * 0.8, 0.22);
    return { parts: crown(c.parts), tags: formTags(c.parts) };
  };

  // ======================= DRUM GROOVES =======================
  const LANES = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CB', 'CY'];
  const row = s => (Array.isArray(s) ? s.join('') : String(s || '')).padEnd(16, '.').slice(0, 16).split(''), str = a => a.join(''), on = c => c === 'x' || c === 'X';
  // how many hits sit right next to each other, going round the bar
  const run = a => { let m = 0, k = 0; for (let i = 0; i < 32; i++) { k = on(a[i % 16]) ? k + 1 : 0; m = Math.max(m, Math.min(16, k)); } return m; };
  const euclid = (n, rot = 0) => Array.from({ length: 16 }, (_, i) => ((((i + rot) * n) % 16) + 16) % 16 < n ? 'x' : '.');
  // how strongly each step of the bar pulls a kick, away from the beats
  const PULLS = [[10, 3], [7, 2.2], [14, 2], [3, 1.6], [11, 1.5], [6, 1.5], [15, 0.9], [2, 0.7], [13, 0.6], [9, 0.6]];
  const HATS = { quarters: 'x...x...x...x...', offbeats: '..x...x...x...x.', eighths: 'x.x.x.x.x.x.x.x.', gallop: 'x.xxx.xxx.xxx.xx', shuffle: 'x..xx..xx..xx..x', broken: 'x.xx.xx.x.xx.xx.', sixteenths: 'xxXxxxXxxxXxxxXx', sparse: '....x.......x...', dotted: 'x..x..x..x..x.x.' };
  const OPENS = { none: '', every: '..x...x...x...x.', last: '..............x.', two: '......x.......x.', late: '..........x.....', early: '..x.......x.....' };
  // genres that are their drum pattern: they move less
  const TRAD = { jazz: 0.45, bossa: 0.5, blues: 0.55, reggae: 0.6, dub: 0.6, reggaeton: 0.65, moombahton: 0.7, dnb: 0.8, jungle: 0.8 };
  // one candidate groove around a genre's own; `kin` are the grooves of its neighbours
  function groove(main, kin, d) {
    const out = {}, tags = [], has = k => /[xX]/.test(main[k] || ''), other = k => { const l = kin.map(x => x[k]).filter(x => /[xX]/.test(x || '')); return l.length ? row(pick(l)) : null; };
    // kick: a hit or two added on the off-beats, sometimes one moved or taken away; the one stays
    if (has('BD')) {
      let a = row(hit(d * 0.35) ? (other('BD') || main.BD) : main.BD); const four = [0, 4, 8, 12].every(i => on(a[i])), n = Math.floor(rnd() * (1 + d * 3.2));
      for (let i = 0; i < n; i++) {
        const b = a.slice(), how = draw({ add: 3, move: four ? 0.3 : 1.2, drop: four ? 0.1 + d * 0.5 : 1 });
        if (how === 'add') b[draw(PULLS.filter(p => !on(b[p[0]])))] = 'x';
        else { const c = b.map((v, i) => i && on(v) && (how === 'drop' || i % 4) ? i : 0).filter(Boolean); if (!c.length) continue; const s = pick(c), v = b[s]; b[s] = '.'; if (how === 'move') { const to = s + pick([-1, 1]); if (to < 16 && !on(b[to])) b[to] = v; } }
        if (run(b) < 3 && b.filter(on).length >= 2 && b.filter(on).length <= 7) a = b;
      }
      if (has('BD') && on(row(main.BD)[0]) && !on(a[0])) a[0] = 'X';
      out.BD = str(a); const f2 = [0, 4, 8, 12].every(i => on(a[i])), k = a.filter(on).length; tags.push(f2 ? (k > 4 ? 'beat:a four-on-the-floor kick with extra hits' : 'beat:a plain four-on-the-floor kick') : k <= 2 ? 'beat:a sparse kick' : 'beat:a broken kick');
    }
    // backbeat: where it falls is the genre's, which drum plays it is not
    const bb = has('SD') ? 'SD' : has('CP') ? 'CP' : null;
    if (bb) {
      const both = has('SD') && has('CP'), a = row(main[bb]), v = hit(1 - d * 0.75) ? (both ? 'both' : bb) : draw({ SD: 3, CP: 3, both: 2, RS: has('RS') ? 0 : 1 });
      const strong = a.map((c, i) => c === 'X' || (on(c) && i % 4 === 0) ? c : '.'), use = strong.some(on) && !a.every((c, i) => c === strong[i]) && v !== 'SD' ? strong : a; // ghosts and dembow figures belong on the snare
      if (v === 'both') { out.SD = str(row(main.SD || main.CP)); out.CP = str(row(main.CP || main.SD)); } else out[v] = str(v === bb ? a : use);
      if (hit(d * 0.6) && (v === 'SD' || v === 'both' || v === 'RS')) { const l = v === 'both' ? 'SD' : v, b = row(out[l]); for (let i = 0; i < 1 + Math.floor(rnd() * 2); i++) { const s = draw([[7, 3], [9, 3], [15, 2], [2, 1], [14, 1.4], [6, 1]]); if (!on(b[s])) { const c = b.slice(); c[s] = 'x'; if (run(c) < 3) b[s] = 'x'; } } out[l] = str(b); tags.push('beat:ghost notes'); }
      if (v !== bb || both) tags.push({ SD: 'beat:a snare on the backbeat', CP: 'beat:a clap on the backbeat', both: 'beat:snare and clap together', RS: 'beat:a rimshot on the backbeat' }[v]);
    }
    // hats: a different way to divide the bar
    if (has('CH')) {
      const near = Object.entries(HATS).map(([k, v]) => [k, 0.5 + 2 / (1 + Math.abs(row(v).filter(on).length - row(main.CH).filter(on).length))]);
      let k = 'own', a = row(main.CH); if (hit(d * 1.15)) { k = draw([...near, ['kin', 1.5]]); a = k === 'kin' ? other('CH') || a : row(HATS[k]); }
      if (hit(d * 0.5)) { const h = a.map((c, i) => on(c) && i ? i : 0).filter(Boolean); for (let i = 0; i < 1 + Math.floor(rnd() * 3) && h.length > 3; i++) a[pick(h)] = '.'; }
      out.CH = str(a); if (HATS[k]) tags.push({ quarters: 'beat:hats on the beat', offbeats: 'beat:hats on the off-beats', eighths: 'beat:8th-note hats', gallop: 'beat:galloping hats', shuffle: 'beat:shuffling hats', broken: 'beat:broken hats', sixteenths: 'beat:16th-note hats', sparse: 'beat:almost no hats', dotted: 'beat:dotted hats' }[k]);
    }
    if (has('OH') || hit(d * 0.35)) { const a = hit(d) ? row(OPENS[draw({ none: 2.2, every: has('OH') ? 2 : 0.5, last: 2, two: 1.6, late: 1.4, early: 1.2 })]) : row(main.OH); if (a.some(on)) out.OH = str(a); }
    // small percussion: the genre's, a neighbour's, evenly spread hits, or none
    for (const k of ['RS', 'LT', 'HT']) {
      if (out[k]) continue; const mine = has(k), how = hit(1 - d) ? 'own' : draw({ own: mine ? 2 : 1, none: 1.6, spread: k === 'RS' || k === 'LT' ? 1.5 : 0.6, kin: 1.2 });
      const a = how === 'own' ? row(main[k]) : how === 'spread' ? euclid(pick(k === 'RS' ? [3, 5, 5, 7] : [2, 3, 3, 5]), pick([1, 2, 3, 5, 6, 7])) : how === 'kin' ? other(k) || row('') : row(''); if (a.some(on) && run(a) < 3) { out[k] = str(a); if (how === 'spread') tags.push(k === 'RS' ? 'beat:a rimshot figure' : 'beat:a tom figure'); }
    }
    if (has('CB') && !hit(d * 0.5)) out.CB = main.CB; // a shaker or tambourine on the sampled kits: genres.js drops it anywhere else
    if (has('CY')) out.CY = main.CY;
    // a cleared lane stays cleared
    for (const k of LANES) if (has(k) && !out[k]) out[k] = '';
    return { rows: out, tags: [...new Set(tags)] };
  }
  const flat = rows => LANES.slice(0, 9).map(k => str(row(rows[k])).toLowerCase()).join('|');
  function overlap(a, b) { let both = 0, any = 0; for (let i = 0; i < a.length; i++) { if (a[i] === '|') continue; const x = a[i] === 'x', y = b[i] === 'x', w = i < 34 ? 2 : 1; if (x && y) both += w; if (x || y) any += w; } return any ? both / any : 1; }
  C.groove = o => {
    const d = o.d * (TRAD[o.genre] ?? 1), ctx = { genre: o.genre }, cands = [{ rows: { ...o.main }, tags: [] }]; for (let i = 0; i < 24; i++) cands.push(groove(o.main, o.kin || [], d));
    return choose(cands, c => { const f = flat(c.rows), away = 1 - overlap(f, flat(o.main)); return -Math.abs(away - d * 0.62) * 1.5 + 1.2 * taste(c.tags, ctx) - 2.2 * (0.3 + d) * nearness(o.genre, r => overlap(f, r.beat)); }, 0.18);
  };
  // the big sections play a cousin of the verse's groove
  const cousin = (main, d) => { const g = groove(main, [], d * 0.55); return { ...g.rows, BD: hit(0.6) ? main.BD : g.rows.BD || main.BD, SD: main.SD, CP: main.CP }; };

  // ======================= FILLS AND BUILDS =======================
  // each takes the rows that are playing and gives the bar before a change; none of them is a run of 16ths
  const cut = (r, n) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, str(row(v)).slice(0, n)])), tail = (v, n, t) => str(row(v)).slice(0, n) + t;
  const FILLS = {
    'no fill': [1.7, () => null],
    'the kick drops out': [1.3, r => ({ ...r, BD: tail(r.BD, 8, '') })],
    'a snare pickup': [1.2, r => ({ ...r, SD: tail(r.SD, 12, pick(['.x.X', '..xX', 'x..x', 'x.x.'])) })],
    'toms answer': [0.9, r => ({ ...r, LT: tail(r.LT, 10, pick(['x..x..', '..x..x', '....xx'])), HT: tail(r.HT, 10, pick(['.x....', 'x.....', '..x...'])) })],
    'a beat of silence': [1, r => cut(r, 12)],
    'half a bar of space': [0.5, r => ({ ...cut(r, 8), CP: tail(r.CP, 8, '....x...') })],
    'an open hat': [1, r => ({ ...r, CH: tail(r.CH, 12, ''), OH: tail(r.OH, 12, 'x...') })],
    'a kick pickup': [0.9, r => ({ ...r, BD: tail(r.BD, 12, pick(['..x.', '.x.x', 'x..x'])) })],
    'only the hats stay': [0.6, r => ({ CH: r.CH || HATS.eighths, OH: r.OH || '' })]
  };
  // second half of a build
  const RISES = {
    'a snare build': [1.2, null], // the genre's own (theory.js, genres.js)
    'hats open up': [1.1, r => ({ ...r, CH: HATS.gallop, OH: OPENS.every })],
    'the kick leaves': [1.1, r => ({ ...r, BD: '', LT: '' })],
    'only hats and percussion': [0.8, r => ({ CH: r.CH || HATS.eighths, RS: r.RS || '...x..x....x..x.', OH: r.OH || '' })],
    'toms climb': [0.7, r => ({ ...r, LT: 'x..x..x.........', HT: '.........x..x.x.' })],
    'claps close in': [0.7, r => ({ ...r, SD: '', CP: '....x.....x.x.x.' })],
    'nothing changes': [1, r => r]
  };
  // the last bar of a build
  const PULLS_OUT = {
    'kick and bass out': [1.3, r => ({ ...r, BD: '', SD: '....x...x...x.x.' })],
    'a beat of silence': [1.2, r => cut(r, 12)],
    'half a bar of silence': [0.7, r => cut(r, 8)],
    'only the hats': [0.8, r => ({ CH: r.CH || HATS.eighths })],
    'straight through': [0.9, r => r]
  };
  const last = {};
  const way = (kind, table, ctx, bend = {}) => { const k = draw(Object.entries(table).map(([n, x]) => [n, x[0] * (bend[n] ?? 1) * Math.exp(1.3 * taste([`${kind}:${n}`], ctx)) * (last[kind] === n ? 0.15 : 1)])); last[kind] = k; return k; };
  // { name, rows } for the bar before the next section; rows null means the groove just carries on
  C.fill = (s, rows, genre) => { const calm = s.energy < 0.45, k = way('fill', FILLS, { genre, role: s.role }, calm ? { 'no fill': 2, 'toms answer': 0.4, 'a snare pickup': 0.4 } : {}); s.fill = k; return { name: k, rows: FILLS[k][1](rows) }; };
  C.rise = (s, rows, genre) => { const k = way('build', RISES, { genre, role: s.role }); s.rise = k; const f = RISES[k][1]; return { name: k, rows: f ? f(rows) : null, own: !f }; };
  C.pull = (s, rows, genre) => { const k = way('pull', PULLS_OUT, { genre, role: s.role }); s.pull = k; return { name: k, rows: PULLS_OUT[k][1](rows), bass: k !== 'straight through' }; };

  // ======================= WHO PLAYS WHERE =======================
  const RESTS = { intro: { lead: 0.6, arp: 0.5 }, verse: { lead: 0.45, arp: 0.5, bass: 0.08 }, pre: { lead: 0.5, bass: 0.2 }, build: { lead: 0.5, bass: 0.25, arp: 0.3 }, chorus: { lead: 0.12, arp: 0.25 }, drop: { lead: 0.35, arp: 0.3 }, post: { lead: 0.4, arp: 0.4 }, bridge: { bass: 0.55, lead: 0.4, arp: 0.3 }, break: { lead: 0.45, arp: 0.35 }, solo: { arp: 0.4 }, outro: { lead: 0.5, arp: 0.5 } };
  const KIT = { intro: { intro: 5, break: 2, none: 2, verse: 1 }, verse: { verse: 7, half: 0.7, full: 1.2, break: 0.8 }, bridge: { half: 4, break: 3, verse: 2, none: 1 }, break: { break: 5, none: 3, intro: 2 }, post: { verse: 6, full: 1, half: 1.4 }, outro: { intro: 4, break: 2, verse: 2, none: 1 } };
  const ARCS = { classic: () => 1, climbing: x => 0.8 + x * 0.28, 'peaking early': x => 1.08 - x * 0.18, 'in waves': x => 1 + 0.12 * Math.sin(x * Math.PI * 4), level: () => 0.94 };
  // for the finished list of sections: who rests, how the kit plays, and the energy across the song. parts: { seq id: role }
  C.cast = (secs, parts, d) => {
    const roles = [...new Set(Object.values(parts))], n = secs.length, arc = hit(1 - d) ? 'classic' : draw({ classic: 1, climbing: 2, 'peaking early': 1.2, 'in waves': 1.4, level: 0.8 }), seen = {};
    secs.forEach((s, i) => {
      seen[s.role] = (seen[s.role] || 0) + 1; const big = PAYOFF.has(s.role), t = RESTS[s.role] || {};
      s.rest = s.final ? [] : roles.filter(r => hit((t[r] || 0) * d * (s.role === 'verse' && seen.verse > 1 ? 0.6 : 1.2)));
      const plays = () => roles.filter(r => !s.rest.includes(r) && !(r === 'bass' && ['intro', 'break'].includes(s.role))); // those two have no bass anyway
      while (s.rest.length && (!plays().length || (big && s.rest.length > 1))) s.rest.splice(Math.floor(rnd() * s.rest.length), 1);
      const k = KIT[s.role]; s.kit = k && hit(d * 1.1) ? draw(k) : null;
      if (!s.final) s.energy = clamp(s.energy * ARCS[arc](n > 1 ? i / (n - 1) : 0) + (rnd() - 0.5) * 0.12 * d, 0.15, 1);
      s.wave = hit(1 - d * 0.6);
    });
    return arc;
  };

  // ======================= ONE SONG =======================
  // neighbours of a genre: same feel, a tempo close by, a groove that overlaps
  C.kin = (id, all) => { const g = all[id]; if (!g?.drums?.main) return []; const mid = x => (x.bpm[0] + x.bpm[1]) / 2;
    return Object.entries(all).filter(([k, x]) => k !== id && x.drums?.main && !!x.half === !!g.half && x.fam === g.fam && Math.abs(Math.log(mid(x) / mid(g))) < 0.24).map(([k, x]) => [k, overlap(flat(x.drums.main), flat(g.drums.main))]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(x => x[0]); };
  // one voice from the genre's list, now and then a neighbour's, leaning away from what recent songs used
  function voice(list, near, d, ctx) {
    const own = [].concat(list || []), out = own.map(v => [v, 1]); for (const v of near.flatMap(x => [].concat(x || []))) if (!own.includes(v)) out.push([v, 0.7 * d / Math.max(1, near.length / 2)]);
    return out.length ? draw(out.map(([v, w]) => { const used = C.recent.slice(0, 6).reduce((s, r, i) => s + ((r.voices || []).includes(v) ? Math.pow(0.8, i) : 0), 0); return [v, w * Math.exp(-0.9 * used) * Math.exp(1.3 * taste([`inst:${{ Crate: 'Sampler' }[v.split(':')[0]] || v.split(':')[0]}`], ctx))]; })) : null;
  }
  // how much to hold back a module the last songs leaned on (1 = not used lately), and the note of what a song used
  C.unused = kind => !C.plan ? 1 : Math.exp(-(0.25 + C.plan.d) * C.recent.slice(1, 7).reduce((s, r, i) => s + ((r.mods || []).includes(kind) ? Math.pow(0.75, i) : 0), 0));
  C.note = kinds => { if (C.plan && C.recent[0]) { C.recent[0].mods = [...new Set(kinds)]; store(KEY, JSON.stringify(C.recent)); } };
  // synths that can stand in for a genre's sampled instruments
  const SYNTHS = { lead: ['Chameleon', 'Helix', 'Facet', 'Analog:JOVE', 'Marrow', 'Oddling', 'Satchel', 'Reel:FLUTE'], chords: ['Marrow', 'Chameleon', 'Reel:STRINGS', 'Facet:ORGAN'] };
  // the genre as this song plays it: its groove, its instruments, its habits, each drawn from the chances
  function flavour(id, g, all, d) {
    const kin = C.kin(id, all).map(k => all[k]), ctx = { genre: id }, x = { ...g }; let beat = { rows: {}, tags: [] };
    if (g.drums?.main) {
      beat = C.groove({ genre: id, main: g.drums.main, kin: kin.map(k => k.drums.main), d });
      x.drums = { ...g.drums, main: beat.rows, full: cousin(beat.rows, d * (TRAD[id] ?? 1)), build: g.drums.build };
      if (hit(d)) x.drums.opening = draw([[['CH', 'OH'], 2], [['BD'], 2], [['BD', 'CH'], 2], [['RS', 'LT', 'HT', 'CB'], 1.5], [['CP', 'SD', 'CH'], 1]]).filter(k => /[xX]/.test(beat.rows[k] || ''));
      if (!x.drums.opening?.length) delete x.drums.opening; else delete x.drums.intro;
    }
    const synths = r => hit(d * (TRAD[id] ?? 1)) ? SYNTHS[r] : [];
    const near = f => kin.map(f).filter(Boolean), some = (own, more) => [...new Set([...[].concat(own || []), ...(hit(d) ? more.flatMap(m => [].concat(m)) : [])])];
    if (g.kits) x.kits = [voice(g.kits, near(k => k.kits), d * 0.7, ctx)];
    if (g.bass) x.bass = { ...g.bass, v: [voice(g.bass.v, near(k => k.bass?.v), g.extras?.includes('wobble') ? 0 : d, ctx)], style: hit(d * 0.45) && near(k => k.bass?.style).length && !g.extras?.includes('wobble') ? pick(near(k => k.bass?.style)) : g.bass.style };
    // a song may do without its chords or its lead, never both
    const skipC = hit(d * 0.22), skipL = !skipC && hit(d * 0.3);
    if (g.chords) x.chords = { ...g.chords, v: [voice(g.chords.v, near(k => k.chords?.v).concat([synths('chords')]), d, ctx)], style: some(g.chords.style, near(k => k.chords?.style)), voicing: some(g.chords.voicing, near(k => k.chords?.voicing)), p: skipC ? 0 : skipL ? 1 : g.chords.p ?? 1 };
    if (g.lead) x.lead = { ...g.lead, v: [voice(g.lead.v, near(k => k.lead?.v).concat([synths('lead')]), d, ctx)], p: skipL && g.chords ? 0 : skipC ? 1 : g.lead.p ?? 1, mel: hit(d * 0.4) && near(k => k.lead?.mel).length ? { ...g.lead.mel, ...pick(near(k => k.lead?.mel)) } : g.lead.mel };
    if (g.extras) x.extras = g.extras.filter(e => ['sub', 'wobble', 'dub'].includes(e) || !hit(d * 0.35));
    return { G: x, beat, kin: C.kin(id, all) };
  }
  // draw a whole song. o: genre, genres (all of them), form, forms, fixed (the person chose the form), want (bars), brief
  C.begin = o => {
    const base = LEVELS[C.level], d = clamp(base * (0.65 + rnd() * 0.7), 0.05, 1), g = o.genres[o.genre], f = g ? flavour(o.genre, g, o.genres, d) : { G: null, beat: { rows: {}, tags: [] }, kin: [] };
    const tpl = o.forms[o.form]?.parts, form = !tpl ? { parts: [], tags: [] } : o.fixed ? { parts: tpl, tags: [] } : C.form({ genre: o.genre, form: o.form, parts: tpl, d, want: o.want, brief: o.brief });
    const tags = [...form.tags, ...f.beat.tags], voices = [f.G?.bass, f.G?.chords, f.G?.lead].map(x => x?.v?.[0]).filter(Boolean);
    C.plan = { genre: o.genre, d, G: f.G, kin: f.kin, form: o.form, fixed: !!o.fixed, parts: form.parts, tags, voices };
    C.recent.unshift({ g: o.genre, form: letters(form.parts) || '-', beat: flat(f.beat.rows), voices }); C.recent.length = Math.min(C.recent.length, KEEP); store(KEY, JSON.stringify(C.recent));
    return C.plan;
  };
  C.end = () => { C.plan = null; };
  // a pattern of the older recipes, moved the same way
  C.vary = (rows, genre) => { const p = C.plan; if (!p || p.genre !== genre) return rows; const g = C.groove({ genre, main: rows, kin: [], d: p.d }); p.tags.push(...g.tags); if (C.recent[0]) { C.recent[0].beat = flat(g.rows); store(KEY, JSON.stringify(C.recent)); } return g.rows; };
  C.words = () => { const p = C.plan; if (!p) return ''; const t = k => p.tags.filter(x => x.startsWith(k)).map(x => x.slice(k.length)); const f = t('form:'), b = t('beat:'); return [f.length ? `a form with ${f.join(', ')}` : '', b.length ? `a beat with ${b.join(', ')}` : ''].filter(Boolean).join('; '); };
  Object.assign(C, { FILLS, RISES, PULLS_OUT, alike, letters, overlap, flat, run: s => run(row(s)), formTags });
  return C;
})();
if (typeof module !== 'undefined') module.exports = Chance;
