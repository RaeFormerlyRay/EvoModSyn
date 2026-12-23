// copilot.js: working on the music together with the AI. Rate what you hear, pick between two versions, choose a direction
// before a big change, click any move in the log to hear the music without it, and trade four-bar phrases with it.
'use strict';
const Copilot = (() => {
  const E = Engine, h = UI.h, $ = s => document.querySelector(s), btn = Session.btn, H = Session.History, P = AI.parts, esc = P.esc;
  const C = { card: null }, box = $('#choice');
  const barLeft = () => { const sd = E.sixteenth(), k = (16 - (E.step % 16)) % 16; return Math.max(0.02, E.nextTime + k * sd - E.ctx.currentTime); };
  // switch on the next bar line, or straight away when nothing is playing
  const onBar = fn => { if (!E.running) { fn(); return; } const t = E.ctx.currentTime + barLeft(); E.at(t, fn); };
  const bars = n => E.ctx.currentTime + barLeft() + n * 16 * E.sixteenth();
  const learn = (name, r, ctx) => { const way = WAYS.find(w => w.name.toLowerCase() === name); if (way) { Taste.learn('way:' + way.name, r, ctx, 0.45); drawTaste(); return; } const q = AI.q[name] || { v: 0, n: 0 }; q.v += 0.3 * (r - q.v); q.n++; AI.q[name] = q; P.saveQ(); Taste.learn('move:' + name, r, ctx, 0.45); P.drawSkills(); drawTaste(); };

  // ---------- rate a passage ----------
  // what makes up the sound right now, by the names Taste files things under
  C.features = () => {
    const f = new Set(); for (const id of E.order) { const m = E.mods[id]; if (!AI.routed(id)) continue; const cat = Catalog.get(m.kind)?.cat; if (cat === 'Voices' || cat === 'Drums') f.add('inst:' + m.kind); else if (cat === 'Effects' || cat === 'Filters') f.add('fx:' + m.kind); }
    for (const l of AI.logicNow || []) f.add('logic:' + l);
    // how this song was drawn: its form, its groove, and the last fill, build and pull
    for (const x of Chance.plan?.tags || []) f.add(x);
    const s = Song.on && Song.sections[Song.cur], b = Song.on && Song.sections[Song.cur - 1]; if (b?.fill || s?.fill) f.add('fill:' + (b?.fill || s.fill)); if (b?.rise || s?.rise) f.add('build:' + (b?.rise || s.rise)); if (b?.pull) f.add('pull:' + b.pull);
    return [...f];
  };
  C.rate = good => {
    const ctx = AI.context(), r = good ? 0.8 : -0.8, f = C.features(), recent = AI.moveLog.filter(m => performance.now() - m.t < 16 * 16 * E.sixteenth() * 1000);
    Taste.learn(f, r, ctx, 0.25); for (const m of recent) learn(m.name, r, m.ctx); if (good) for (const m of recent) m.liked = true; drawTaste();
    AI.log('sys', `you ${good ? 'liked' : 'did not like'} this passage: ${f.length} sound${f.length === 1 ? '' : 's'}${recent.length ? ` and ${recent.length} recent move${recent.length > 1 ? 's' : ''}` : ''} noted for ${esc(AI.ctxName(ctx))}`);
    UI.flashMsg(good ? 'Noted. More like this.' : 'Noted. The AI will steer away from this.');
    if (!good && AI.trial && AI.busy) { const mv = AI.trial.mv; AI.takeBack(mv); AI.log('sys', `took "<b>${esc(mv.name)}</b>" back out`); }
  };
  const tasteEl = $('#taste');
  function drawTaste() { if (!tasteEl) return; const c = { genre: AI.prof?.genre || '*', role: '*' }, t = Taste.top(c, 40), up = t.filter(x => x[1] > 0.08).slice(0, 4), dn = t.filter(x => x[1] < -0.08).slice(-3); tasteEl.textContent = up.length || dn.length ? `${up.length ? 'You like ' + up.map(x => Taste.nice(x[0])).join(', ') + '. ' : ''}${dn.length ? 'You avoid ' + dn.map(x => Taste.nice(x[0])).join(', ') + '.' : ''} ` : 'Nothing yet. Rate what you hear and the AI learns your taste for each genre and section.'; if (up.length || dn.length) { const b = h('button', 'linkb'); b.type = 'button'; b.textContent = 'Forget all'; b.onclick = () => { Taste.forget(); drawTaste(); }; tasteEl.append(b); } }

  // ---------- a card with choices ----------
  function show(title, text, rows) { box.innerHTML = ''; const t = h('b'), p = h('p'); t.textContent = title; p.textContent = text; box.append(t, p, ...rows); box.hidden = false; }
  const hide = () => { box.hidden = true; box.innerHTML = ''; C.card = null; };
  C.withdraw = () => { const c = C.card; if (!c || !c.auto) return; c.end?.(); hide(); };
  const group = (label, ...b) => { const r = h('div', 'chrow'); if (label) { const s = h('span'); s.textContent = label; r.append(s); } r.append(...b); return r; };
  const lit = (b, on) => { b.classList.toggle('lit', on); b.setAttribute('aria-pressed', on); };

  // ---------- explain a move: hear it with and without ----------
  const readable = mv => {
    const out = []; for (const d of mv.ds) { const nm = id => E.layers[d.L].mods[id]?.name || d.mods.find(m => m.id === id)?.b?.name || id;
      for (const m of d.mods) out.push(m.b ? `added ${m.b.name || nm(m.id)}` : `removed ${m.a.name || m.id}`);
      for (const x of d.params.slice(0, 5)) { const p = E.layers[d.L].mods[x.id]?.params[x.k]; if (!p || d.mods.some(m => m.id === x.id)) continue; const say = n => { const was = p.n; let t; p.n = n; t = p.display(); p.n = was; return t; }; out.push(`turned ${nm(x.id)} ${p.label} from ${say(x.a)} to ${say(x.b)}`); }
      for (const x of d.data) out.push(`rewrote ${nm(x.id)}’s pattern`); const nc = d.cables.filter(c => c.b).length; if (nc && !d.mods.length) out.push(`${nc} new cable${nc > 1 ? 's' : ''}`); }
    return out.slice(0, 6).join(', ') || 'nothing you would hear';
  };
  C.explain = mv => {
    if (C.card) C.card.end?.(); if (mv.gone) { UI.flashMsg(`"${mv.name}" has already been taken back out.`); return; }
    const a = btn('Without it', () => go('before')), b = btn('With it', () => go('after'));
    const go = s => { onBar(() => { AI.moveSide(mv, s); lit(a, s === 'before'); lit(b, s === 'after'); }); }; lit(b, true);
    C.card = { end: () => AI.moveSide(mv, 'after') };
    const why = `${mv.goal ? `The AI wanted ${mv.goal}. ` : ''}It ${readable(mv)}. ${mv.verdict != null ? `Over the next phrase it judged the result ${Judge.words(mv.verdict)}.` : AI.trial?.mv === mv ? 'It is still listening to decide whether that helped.' : ''}`;
    show(mv.name[0].toUpperCase() + mv.name.slice(1), why, [group('Hear it', a, b), group('', btn('Keep it', () => { AI.moveSide(mv, 'after'); mv.liked = true; learn(mv.name, 0.7, mv.ctx); hide(); }), btn('Take it out', () => { AI.takeBack(mv); learn(mv.name, -0.7, mv.ctx); hide(); AI.log('sys', `took "<b>${esc(mv.name)}</b>" out`); }), btn('Close', () => { AI.moveSide(mv, 'after'); hide(); }))]);
  };
  // each move gets one line in the log that can be pressed
  C.logMove = mv => {
    if (!mv?.ds?.length) return; if (mv.el?.isConnected) { mv.el.querySelector('.mvr').textContent = mv.verdict == null ? '' : Judge.words(mv.verdict); return; }
    AI.log('move', `<button type="button" class="mvb">Why "${esc(mv.name)}"? Hear it with and without</button> <span class="mvr"></span>`); mv.el = $('#log').lastElementChild; mv.el.querySelector('button').onclick = () => C.explain(mv);
  };

  // ---------- two or three directions before a big change ----------
  const WAYS = [
    { name: 'Bigger and brighter', want: { energy: 0.45, bright: 0.3, loud: 0.1, bored: 0.4 }, n: 2 }, { name: 'Darker and calmer', want: { energy: -0.4, bright: -0.4, loud: -0.1, bored: 0.3 }, n: 2 },
    { name: 'Stripped back', want: { energy: -0.6, bright: 0, loud: 0, bored: 0 }, n: 2 }, { name: 'A new voice', want: { energy: 0.1, bright: 0, loud: 0, bored: 2 }, n: 1, only: k => /^add /.test(k) && !/effect|modulation|filter|scope|clock|macro$|listener|envelope|lfo|sample and hold/.test(k) }, { name: 'Stranger', want: { energy: 0, bright: 0, loud: 0, bored: 1.6 }, n: 2 }
  ];
  function directions() {
    const seen = new Set(), out = []; for (const w of WAYS.map(x => ({ ...x, r: Math.random() + Taste.value('way:' + x.name, AI.context()) })).sort((a, b) => b.r - a.r)) {
      if (out.length >= 3) break; const ks = P.best(w.want, w.n, k => seen.has(k) || P.GESTURE.has(k) || (w.only && !w.only(k))); if (!ks.length) continue; ks.forEach(k => seen.add(k)); out.push({ ...w, moves: ks });
    } return out;
  }
  C.directions = directions;
  const actsOf = d => d.moves.flatMap(k => { try { return P.MOVES[k].make(); } catch (e) { return []; } });
  // play one direction for four bars, then go back; `d.rec` keeps it so that hearing it again is instant
  async function preview(d, all, mark) {
    if (C.card.busy) return; C.card.busy = true; for (const x of all) if (x !== d && x.rec) AI.moveSide(x.rec, 'before'); clearTimeout(C.card.back);
    try {
      if (!d.rec) await quick(() => work(async () => { d.rec = await AI.recordMove(d.name.toLowerCase(), actsOf(d), { way: true }); }), 0.04);
      else await new Promise(r => onBar(() => { AI.moveSide(d.rec, 'after'); r(); }));
    } finally { if (C.card) C.card.busy = false; }
    if (!C.card) return; mark(d); C.card.back = setTimeout(() => { if (C.card?.on === d) { AI.moveSide(d.rec, 'before'); mark(null); } }, (bars(4) - E.ctx.currentTime) * 1000); C.card.on = d;
  }
  // take one: everything the others added goes again
  function choose(d, all) {
    clearTimeout(C.card?.back); const ctx = AI.context(); for (const x of all) if (x !== d && x.rec && !x.rec.gone) AI.takeBack(x.rec);
    for (const x of all) Taste.learn('way:' + x.name, x === d ? 0.8 : -0.25, ctx, 0.3); hide(); if (!d) { AI.log('sys', 'kept the music as it was'); return; }
    AI.log('sys', `you chose <b>${esc(d.name.toLowerCase())}</b>`); for (const k of d.moves) learn(k, 0.5, ctx); AI.lastNovel = performance.now();
    if (d.rec) { d.rec.liked = true; onBar(() => AI.moveSide(d.rec, 'after')); } else { const list = actsOf(d); work(() => AI.recordMove(d.name.toLowerCase(), list, { liked: true }).then(C.logMove)); }
  }
  // the hand moves quickly when you asked for something and are waiting for it
  let rush = 0, pace = 1; // two of these can overlap; the last one out puts the speed back
  const quick = async (fn, k = 0.15) => { if (!rush++) pace = UI.speed; UI.speed = Math.min(UI.speed, k); try { return await fn(); } finally { if (!--rush) UI.speed = pace; } };
  const work = async fn => { if (AI.busy) return quick(fn); AI.abort = false; AI.setBusy(true); try { return await quick(fn); } finally { AI.setBusy(false); } };
  C.askFirst = () => !!$('#askfirst')?.checked;
  let lastOffer = -1e9;
  // opens the card; from the performer (auto) it plays on, and after 16 bars without an answer it goes its own way
  C.offer = (auto = true) => {
    if (C.card) return true; if (auto && performance.now() - lastOffer < 90000) return false; if (!AI.prof) AI.prof = AI.parseBrief($('#task').value, $('#persona').value);
    const all = directions(); if (all.length < 2) { if (!auto) UI.flashMsg('No ideas for this patch yet. Start with a sound that plays.'); return false; } lastOffer = performance.now(); const cells = new Map(), mark = on => cells.forEach((b, d) => lit(b, d === on));
    C.card = { auto, on: null, end: () => { clearTimeout(C.card?.back); for (const x of all) if (x.rec && !x.rec.gone) AI.takeBack(x.rec); } };
    const rows = all.map(d => { const b = btn('Hear 4 bars', () => preview(d, all, mark).catch(e => { console.error(e); hide(); })); cells.set(d, b); const r = group('', b, btn('Use it', () => choose(d, all))), s = h('span'); s.textContent = d.name; s.title = d.moves.join(', '); r.prepend(s); r.classList.add('way'); return r; });
    show('Where next?', `Three ways this could go. ${auto ? 'The music plays on while you decide; without an answer the AI picks for itself.' : 'Hear any of them for four bars; the music then goes back to how it was.'}`.replace('Three', all.length === 3 ? 'Three' : 'Two'), [...rows, group('', btn('Leave it as it is', () => choose(null, all)))]);
    if (auto) setTimeout(() => { if (C.card && cells.size && C.card.auto && !C.card.on) { const best = all.slice().sort((a, b) => Taste.value('way:' + b.name, AI.context()) - Taste.value('way:' + a.name, AI.context()))[0]; hide(); if (AI.busy) { AI.log('ear', `no answer, so the AI goes with <b>${esc(best.name.toLowerCase())}</b>`); AI.recordMove(best.name.toLowerCase(), actsOf(best)).then(C.logMove); } } }, 16 * 16 * E.sixteenth() * 1000);
    return true;
  };

  // ---------- A or B ----------
  C.compare = async () => {
    if (C.card?.auto) C.withdraw(); if (C.card) return; if (!E.running) { UI.flashMsg('Power on first, then compare.'); return; } if (!AI.prof) AI.prof = AI.parseBrief($('#task').value, $('#persona').value);
    // the most useful question is about a move the AI likes but has little evidence for
    const c = AI.context(), ks = P.best({ energy: P.target.energy - P.ears.energy, bright: P.target.bright - P.ears.bright, loud: 0, bored: 0.6 }, 6, k => P.GESTURE.has(k) || /^dj |^master/.test(k)); if (!ks.length) { UI.flashMsg('Nothing to compare in this patch yet.'); return; }
    const seen = k => AI.q[k]?.n || 0, name = ks.sort((a, b) => seen(a) - seen(b))[0]; let mv; const run = async () => { mv = await AI.recordMove(name, P.MOVES[name].make(), { goal: 'your opinion' }); };
    show('A or B?', 'Making a second version…', []); C.card = {}; try { await quick(() => work(run), 0.05); } catch (e) { console.error(e); }
    if (!mv?.ds.length) { hide(); UI.flashMsg('That change made no difference. Try again.'); return; } if (AI.trial?.mv === mv) AI.trial = null;
    const a = btn('A', () => go('before')), b = btn('B', () => go('after')), go = s => onBar(() => { AI.moveSide(mv, s); lit(a, s === 'before'); lit(b, s === 'after'); }), done = (keep, r) => { if (keep) { AI.moveSide(mv, 'after'); mv.liked = true; } else AI.takeBack(mv); if (r != null) learn(name, r, c); hide(); AI.log('sys', `you kept <b>${keep ? 'B' : 'A'}</b>${r == null ? '' : `: noted for ${esc(AI.ctxName(c))}`}`); };
    lit(b, true); C.card = { end: () => AI.moveSide(mv, 'after') }; show('A or B?', `A is the music as it was. B is with "${name}": it ${readable(mv)}. Switches on the bar.`, [group('Hear', a, b), group('', btn('Keep A', () => done(false, -0.7)), btn('Keep B', () => done(true, 0.7)), btn('No difference', () => done(false, null)))]);
  };

  // ---------- trading fours ----------
  // You play four bars, the AI answers with four of its own built from your rhythm and shape, on its own sequencer and voice.
  const F = { on: false, seq: null, voice: null, start: 0, turn: '' }; C.fours = F;
  async function foursOn() {
    if (F.on || F.busy) return; if (!E.running) { UI.flashMsg('Power on first, then trade fours.'); return; } F.busy = true; paintFours();
    F.L = E.V; if (!AI.prof) AI.prof = AI.parseBrief($('#task').value, $('#persona').value);
    const s0 = E.order.map(id => E.mods[id]).find(m => m.kind === 'StepSeq' && E.cablesFrom(m.id, 'NOTE').length) || E.mods.seq1, seq = E.newId('answer'), kind = P.wpick(['Analog', 'Facet', 'Reel', 'Chameleon'].map(k => [k, Taste.weight('inst:' + k, AI.context())])), v = E.newId(Mods.TYPES[kind].prefix), K = P.K, had = new Set(E.order);
    const acts = [{ do: 'say', text: 'Trading fours: you play four bars, I answer with four. Your turn comes first.' }, { do: 'add', type: 'StepSeq', id: seq, name: 'Answer', stripe: '#52f2ff', why: 'holds my four bars' }, { do: 'add', type: kind, id: v, model: 'SEM', name: kind === 'Analog' ? 'Answer voice' : undefined, why: 'the voice that answers you' },
      ...(s0 ? [K(seq, 'root', s0.params.root.choice, 'your key'), K(seq, 'scale', s0.params.scale.choice)] : []), K(seq, 'oct', '4'), K(seq, 'len', 16), K(seq, 'gate', 0.6), P.P('clock.CLK', seq + '.CLK'), P.P(seq + '.NOTE', v + '.NOTE'), ...(kind === 'Analog' ? [K(v, 'cutoff', 0.55), K(v, 'res', 0.2), K(v, 'env', 0.35)] : []), { do: 'route', mod: v, level: 0.62, send: 0.25, why: 'into the mix' }, P.fullFx(v, AI.prof)];
    try { await work(() => AI.runAll(acts)); } finally { F.busy = false; }
    if (!E.mods[seq] || !E.mods[v]) { UI.flashMsg('The rack is full, so there is no room for an answering voice.'); return; }
    Object.assign(F, { on: true, added: E.order.filter(id => !had.has(id)), seq, voice: v, start: Math.floor(E.step / 16) + 1, turn: 'wait', wrote: -1, heard: 0 }); const m = E.mods[seq]; m.pats.forEach((p, i) => { if (i !== 7) p.forEach(s => { s.g = 0; }); }); m.pats[7].forEach(s => { s.g = 0; }); m.queue(7); Play.setKeys(true); paintFours();
  }
  const bar16 = () => Array(16).fill(null);
  function writeAnswer(from) {
    const m = E.layers[F.L].mods[F.seq], ph = Play.phrase(from, from + 64), four = [bar16(), bar16(), bar16(), bar16()]; for (const n of ph) { const b = Math.min(3, Math.floor(n.step / 16)); four[b][n.step % 16] = Play.degree(m, n.midi); }
    F.heard = ph.length; const back = Motif.answer(four, { motif: AI.motif }); back.forEach((bar, i) => { m.pats[i] = bar.map((v, s) => ({ n: v ?? 0, g: v == null ? 0 : 1, a: v != null && s % 8 === 0 ? 1 : 0, s: 0, p: 1, r: 1 })); }); m.ui?.renderAll?.();
    AI.log('ear', ph.length ? `heard ${ph.length} notes from you; answering with your rhythm turned round, moved, then brought home` : 'you left the space open, so I play the song’s motif');
  }
  setInterval(() => {
    if (!F.on) return; const m = E.layers[F.L].mods[F.seq]; if (!m) { foursOff(true); return; } if (!E.running) return;
    const step = E.step - F.start * 16; if (step < 0) { F.turn = 'wait'; paintFours(1 - step / 16); return; } const k = Math.floor(step / 16) % 8, round = Math.floor(step / 128), left = 64 - step % 64;
    // the scheduler works a little ahead, so the answer is written and lined up during the last beat of your turn
    // (or as soon as possible after it, when the browser was too busy just then)
    if (step % 128 >= 61 && step % 128 < 112 && F.wrote !== round) { F.wrote = round; writeAnswer((F.start + round * 8) * 16); }
    if (step % 16 >= 8) { const next = (k + 1) % 8, want = next >= 4 ? next - 4 : 7; if (m.next !== want && m.cur !== want) m.queue(want); }
    F.turn = k < 4 ? 'you' : 'ai'; paintFours(Math.ceil(left / 16));
  }, 40);
  function foursOff(gone) { F.on = false; F.turn = ''; if (!gone) E.within(F.L, () => H.wrap('stop trading fours', () => { for (const id of F.added) if (E.mods[id]) UI.removeModule(id, true); })); AI.log('sys', 'stopped trading fours'); paintFours(); }
  C.foursOn = foursOn; C.foursOff = foursOff;
  let shown = '';
  function paintFours(left) { const b = $('#fours'), s = $('#foursay'); if (!b) return; const t = F.busy ? 'Setting up…' : !F.on ? '' : F.turn === 'wait' ? 'Get ready' : F.turn === 'you' ? `Your turn: ${left} bar${left === 1 ? '' : 's'} left` : `My turn: ${left} bar${left === 1 ? '' : 's'} left`, key = t + F.on; if (key === shown) return; shown = key; b.textContent = F.on ? 'Stop trading' : 'Trade fours'; s.textContent = t; s.hidden = !t; s.classList.toggle('you', F.turn === 'you'); }

  $('#morelike').onclick = () => C.rate(true); $('#lesslike').onclick = () => C.rate(false); $('#abtest').onclick = () => C.compare().catch(e => { console.error(e); hide(); }); $('#ideas').onclick = () => { if (C.card && !C.card.auto) return; if (C.card) C.withdraw(); C.offer(false); }; $('#fours').onclick = () => F.on ? foursOff() : foursOn().catch(e => { console.error(e); F.busy = false; });
  setTimeout(drawTaste, 0); C.drawTaste = drawTaste;
  return C;
})();
