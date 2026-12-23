// director.js: the performer that does what you type. With the Claude brain a request goes through five steps:
//   1. READ     Claude works out what was asked, as a list of things to do, and looks up the music it names (web search,
//               and the measurements in the reference library)
//   2. RACK     the modules the plan needs, and only those
//   3. WRITE    one instrument at a time, line by line, played in by the hands as the lines arrive; the clock starts with the
//               first one, so the piece is heard growing. Then the effects, the mix and the form
//   4. CHECK    every line against the rack, every request against the result; what failed goes back to Claude once
//   5. PLAY     the form as a score: each change lands on its bar
// Nothing here picks a genre, a recipe or a random extra. When Claude cannot be reached, it says so and changes nothing.
'use strict';
const Director = (() => {
  const A = AI, E = Engine, $ = s => document.querySelector(s), clamp = DSP.clamp, esc = A.parts.esc, D = { brief: null, checks: [], secs: [], playing: false, snap: null };
  const nap = ms => new Promise(r => setTimeout(r, ms)), num = v => Number.isFinite(+v) ? +v : null;

  // ======================= ASKING =======================
  const WHY = { not_granted: 'Claude needs your permission to answer. Press Perform again and allow it.', sampling_disabled: 'Claude is switched off for this page.', rate_limited: 'Claude is at its usage limit for now. Try again in a little while.', refused: 'Claude would not do that one. Try wording it differently.', empty_completion: 'Claude sent back nothing that time.', upstream_error: 'The connection to Claude broke off.', session_expired: 'You need to sign in to Claude again.', invalid_json: 'Claude\'s answer could not be read. Press Perform to try again.' };
  const reason = e => WHY[e?.code] || `Claude could not be reached (${e?.message || e?.code || 'no reason given'}).`;
  // Claude thinks before it writes, sometimes for a minute or more: the state line counts the time, so waiting never looks like stopping
  async function ask(prompt, o = {}) { // resolves to { text, sources, truncated }
    const ctl = D.ctl = new AbortController(), t0 = performance.now(), { onText, ...rest } = o; let got = 0;
    const show = () => { const s = Math.round((performance.now() - t0) / 1000); $('#aistate').textContent = `${A.stateName} · ${got ? 'writing' : 'thinking'} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, tick = setInterval(show, 1000); show();
    try { const r = await A.claude(prompt, { cache: false, modelTier: 'default', ...rest, signal: ctl.signal, onText: u => { got = 1; onText?.(u); } }); if (A.abort) throw Object.assign(new Error('stopped'), { stopped: true }); return r; } finally { clearInterval(tick); }
  }
  // whole {…} objects out of text that may still be arriving
  function objects() {
    let buf = '', at = 0, depth = 0, str = false, esc = false, from = -1;
    return text => { buf = text; const out = []; for (; at < buf.length; at++) { const c = buf[at]; if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; } if (c === '"' && depth) str = true; else if (c === '{') { if (!depth++) from = at; } else if (c === '}' && depth && !--depth) { const s = buf.slice(from, at + 1); try { out.push(JSON.parse(s)); } catch (e) { try { out.push(JSON.parse(s.replace(/,\s*([}\]])/g, '$1').replace(/([[,:]\s*)\+(\d)/g, '$1$2'))); } catch (e2) { out.push({ broken: s.slice(0, 160) }); } } } } return out; };
  }

  // ======================= 1. READ =======================
  const HOUSE = `HOUSE RULES (the person's standing taste; they hold unless the request itself says otherwise):
- never bells, never a cowbell, no shrill or grating sound that repeats, no farty synths (buzzy low squares, closed resonant filters, blatty short envelopes)
- every sound source goes through at least one effect module on its way to the mixer
- LFOs and other modulation are used often, some subtle and some dramatic
- the logic modules (Logic, Edge, Compare, Flip, Count, Timing) never drive drum rolls
- no two pieces from the same formula: the form, the rhythm and the choice of instruments come from the request, not from habit`;
  const readPrompt = (task, persona) => `You are the musician inside a browser modular synthesizer. Someone typed a request. Your job now is to understand it exactly, look up whatever it refers to, and plan how to do it on this instrument. Do not sort the request into a genre: it means what it says.

REQUEST: ${JSON.stringify(task)}
PERFORMER PERSONALITY: ${JSON.stringify(persona)} (it colours only what the request leaves open; where they disagree the request wins)
IN THE RACK NOW: ${E.order.map(id => `${id} (${E.mods[id].kind})`).join(', ')}; the clock is ${E.running ? 'running' : 'stopped'}${D.brief ? `; the last piece was "${D.brief.plan?.title}" for the request ${JSON.stringify(D.brief.task)}` : ''}

HOW TO READ IT
- List every separate thing the request asks for in "asks", in their words, and nothing they did not ask for. Those are what you will be checked on.
- Requests are often dictated or typed fast. Resolve slips by sense: "Druqs" is Aphex Twin's album Drukqs. Module names are this instrument's own (below), many after real hardware. A number after a module name can mean the second one of it, two of them, the newer model of the hardware it is after, or the word "to" misheard: choose the likeliest and say which in "unsure".
- When they name an instrument to use, it makes all or nearly all of the sound. Add another sound source only when the request needs something it cannot do.
- When they name an artist, album, song, scene or era, find out what that music is actually made of: tempo, rhythm and how it varies, harmony, the sounds and how they were made, structure, mixing. ${D.search ? 'Search the web for it, more than once if it helps: interviews, reviews, gear lists, analyses.' : 'Use what you know, and say in "unsure" what you could not look up.'} Pick one side of it to work from when it has several (Drukqs has frantic drum programming and quiet prepared piano) and say which. Capture how it works, never copy an actual melody.
- The reference library holds measurements this instrument made by listening to recordings. If a record in it is the one they mean, or by the same artist, or close enough to teach you something, name its id in "listen" (at most 4). When the request names a style rather than an artist, name the records marked as a foundation of that style. Trust measurements over memory.
${HOUSE}

MODULE TYPES
${Manual.types()}

REFERENCE LIBRARY (id, record, tempos)
${Library.index()}

KIND: "song" a piece with a beginning and an end; "set" a performance of a length they gave or longer than six minutes; "patch" one sound or loop that keeps playing; "change" a change to what is in the rack now; "accompany" playing along with them or with a deck.

Reply with one JSON object and nothing else:
{"reading":"what they want, in one or two plain sentences spoken to them",
 "kind":"song|set|patch|change|accompany",
 "minutes":number (what they asked for, else 2.5 to 4 for a song),
 "asks":[{"ask":"one thing they asked for","how":"how you will do it here, concretely","check":null or one of {"type":"module","kind":"ModuleType","min":1} {"type":"only","kinds":["sound sources allowed"]} {"type":"without","kinds":["ModuleType" or "drums"]} {"type":"tempo","min":bpm,"max":bpm} {"type":"key","root":"C#","scale":"${DSP.SCALE_NAMES.join('|')}"} {"type":"minutes","min":3,"max":4}}],
 "reference":null or {"name":"the music they mean","by":"artist","side":"which side of it you work from","character":["5-10 concrete traits you will reproduce, with numbers where you have them"],"facts":[{"text":"something you found out","url":"https://…"}]},
 "listen":["R1"],
 "plan":{"title":"a title for the new piece","bpm":number,"root":"C#","scale":"one of the scales above","swing":0-0.6,"modules":[{"id":"lower-case id","type":"ModuleType","role":"what it does in this piece","why":"why this one"}],"form":[{"name":"section","bars":8,"what":"what happens"}],"sound":"how the whole thing should sound, in a paragraph"},
 "genre":"the nearest of ${Genres.LIST.join(' ')} (used for mixing levels only)",
 "unsure":["what you had to guess, if anything"]}
clock, mixer and monitor are always there: leave them out of "modules". Give effects and modulators a place in "modules" too. VCO, LowPass, VCA, Envelope and the other single parts can be built into any instrument you can imagine: list the parts of one such instrument next to each other (oscillators first), and use them when the request asks for a sound from scratch or for a synthesizer that is not in the list. 4 to 14 modules is usual, 28 the most.`;

  async function read(task, persona) {
    const s = A.claude, lim = await s.limits?.().catch(() => null); D.search = !!lim?.webSearch;
    A.stateName = 'Reading your request'; A.think(A.stateName, D.search ? 'Working out exactly what you asked for, and looking up the music it refers to.' : 'Working out exactly what you asked for.');
    let shown = 0; const r = await ask(readPrompt(task, persona), { ...(D.search ? { webSearch: true } : {}), onText: ({ text }) => { const m = /"reading"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(text); if (m && !shown) { shown = 1; try { A.think('Planning', JSON.parse(`"${m[1]}"`)); } catch (e) { /* half an escape */ } } } });
    const b = objects()(r.text).filter(o => o.plan || o.kind).pop(); if (!b?.kind || (!b.plan && !['change', 'accompany'].includes(b.kind))) throw Object.assign(new Error('unreadable'), { code: 'invalid_json' });
    return tidy(b, task, persona, r.sources);
  }
  // an answer made safe to use: right types, real modules, links that are links
  function tidy(b, task, persona, sources = []) {
    const S = v => String(v ?? '').slice(0, 600), list = v => Array.isArray(v) ? v : [], p = b.plan || {}, seen = new Set(['clock', 'mixer', 'monitor']);
    const o = { task, persona, reading: S(b.reading), kind: ['song', 'set', 'patch', 'change', 'accompany'].includes(b.kind) ? b.kind : 'song', minutes: clamp(num(b.minutes) || 3, 0.3, 180), unsure: list(b.unsure).map(S).filter(Boolean).slice(0, 4), genre: Genres.LIST.includes(b.genre) ? b.genre : null };
    o.asks = list(b.asks).filter(a => a?.ask).slice(0, 14).map(a => ({ ask: S(a.ask), how: S(a.how), check: a.check && typeof a.check === 'object' ? a.check : null }));
    const ref = b.reference; o.reference = ref?.name ? { name: S(ref.name), by: S(ref.by), side: S(ref.side), character: list(ref.character).map(S).slice(0, 12), facts: list(ref.facts).map(f => ({ text: S(f?.text), url: /^https:\/\//.test(f?.url) ? String(f.url) : '' })).filter(f => f.text).slice(0, 10) } : null;
    o.sources = list(sources).filter(s => /^https:\/\//.test(s?.url)).map(s => ({ title: S(s.title) || s.url, url: s.url })).slice(0, 8);
    const known = new Set(Library.records().map(r => r.id)); o.listen = [...new Set([...Library.find(task), ...list(b.listen)])].filter(i => known.has(i)).slice(0, 5);
    o.plan = { title: S(p.title) || 'Untitled', bpm: clamp(num(p.bpm) || 120, 60, 200), root: DSP.NOTE_NAMES.includes(p.root) ? p.root : 'C', scale: DSP.SCALE_NAMES.includes(p.scale) ? p.scale : 'MINOR', swing: clamp(num(p.swing) || 0, 0, 0.6), sound: S(p.sound), form: list(p.form).slice(0, 40).map(f => ({ name: S(f?.name), bars: clamp(Math.round(num(f?.bars) || 8), 1, 64), what: S(f?.what) })), modules: [] };
    for (const m of list(p.modules)) { if (!Mods.TYPES[m?.type] || ['Tape', 'Clock', 'Mixer', 'Monitor'].includes(m.type) || o.plan.modules.length >= 28) continue; let id = String(m.id || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (!/^[a-z]/.test(id)) id = Mods.TYPES[m.type].prefix; while (seen.has(id)) id = id.replace(/\d*$/, n => (+n || 1) + 1); seen.add(id); o.plan.modules.push({ id, type: m.type, role: S(m.role), why: S(m.why) }); }
    return o;
  }

  // ======================= 2. RACK =======================
  const STAY = new Set(['clock', 'mixer', 'monitor']);
  function clear() { const keep = new Set(D.brief.plan.modules.some(m => m.type === 'CDJ') ? ['CDJ', 'Duet'] : []); A.wipe(false, keep); E.within(0, () => { for (const id of [...E.order]) if (!STAY.has(id) && E.mods[id].kind !== 'Tape' && !keep.has(E.mods[id].kind)) UI.removeModule(id, true); }); UI.syncCables(); UI.layout(); }
  // a new groovebox comes with a starter groove, which nobody asked for
  function blank(id) { const m = E.mods[id]; if (m?.box) { m.tr.forEach((_, t) => m.write(0, t, { len: 16, steps: {} })); } }
  async function hands(list, h = 0) { const was = list.filter(a => a.do === 'add' || a.do === 'insert').map(a => a.id); await A.runAll(list, h); for (const a of list) if (a.do === 'add') blank(a.id); return was; }
  async function rack(b) {
    A.stateName = 'Setting up the rack'; A.think(A.stateName, `Getting ${b.plan.modules.length} modules: ${b.plan.modules.map(m => Mods.TYPES[m.type].label).join(', ')}.`);
    await hands([{ do: 'patch', from: 'mixer.OUT', to: 'monitor.IN', why: 'the mixer to the speakers' }]);
    for (const m of b.plan.modules) { if (A.abort) return; if (!E.mods[m.id]) await hands([{ do: 'add', type: m.type, id: m.id, why: m.role || m.why }]); }
    const c = E.mods.clock.params, k = (key, v) => ({ do: 'knob', mod: 'clock', key, to: v }), acts = [{ ...k('bpm', Manual.normVal(c.bpm, b.plan.bpm)), why: `${Math.round(b.plan.bpm)} BPM` }, k('swing', Manual.normVal(c.swing, b.plan.swing))];
    for (const id of E.order) { const p = E.mods[id].params; if (id !== 'clock' && p.root?.steps && p.scale?.steps) { if (p.root.normOf(b.plan.root) != null) acts.push({ do: 'knob', mod: id, key: 'root', to: b.plan.root }); if (p.scale.normOf(b.plan.scale) != null) acts.push({ do: 'knob', mod: id, key: 'scale', to: b.plan.scale }); } }
    await hands(acts);
  }

  // ======================= 3. WRITE =======================
  const about = b => `REQUEST: ${JSON.stringify(b.task)}
WHAT IT MEANS: ${b.reading}
WHAT WAS ASKED, and how you said you would do it:
${b.asks.map(a => `- ${a.ask}: ${a.how}`).join('\n')}
${b.reference ? `REFERENCE: ${b.reference.name}${b.reference.by ? ` by ${b.reference.by}` : ''}. Side: ${b.reference.side}\nTraits to reproduce:\n${b.reference.character.map(c => `- ${c}`).join('\n')}\n${b.reference.facts.map(f => `- found: ${f.text}`).join('\n')}\n` : ''}PLAN: "${b.plan.title}", ${b.plan.bpm} BPM, ${b.plan.root} ${b.plan.scale}. ${b.plan.sound}
Modules: ${b.plan.modules.map(m => `${m.id} (${m.type}): ${m.role}`).join('; ')}
Form: ${b.plan.form.map(f => `${f.name} ${f.bars} bars: ${f.what}`).join('; ')}`;
  const heard = b => b.listen.length ? `\nMEASURED BY LISTENING to recordings of the reference or of its neighbours. Build from these numbers: the density, how much bars change, how the low, middle and top parts share the bar, the tempo, the balance of the sound. Do not copy a bass line note for note.\n${Library.text(b.listen)}\n` : '';
  const SECTION = `{"section":"name","bars":8,"energy":0-1,"chords":[scale degrees, 0 the root],"barsPer":1,"do":[actions, each with "at": the bar inside the section it happens on, 0 the first]}
Sections play in the order you write them. "chords" is optional: modules whose follow knob is on SONG or ON shift by those degrees, one every "barsPer" bars. Inside "do" use pattern changes ("select", or "program" with "queue"), mutes, "knob", and "program" write or sound for changes made on the fly. They land exactly on the bar. A knob action with "bars":4 glides there over four bars, starting at its "at". State carries over from one section to the next, so undo what should end.`;
  const CRAFT = `CRAFT
- Judge everything by the request: someone who knows the reference should recognise where this comes from, and hear that it is a new piece.
- Program like someone who spent days on it. Long patterns (32 or 64 steps), several patterns per part, tracks of different lengths, parameter locks, conditions, repeats and small timing nudges when the music is intricate; space and patience when it is not. If the reference never repeats a bar, neither do you. If it loops, commit to the loop.
- Velocity is phrasing: accents, ghost notes, notes that die away. Nothing at one level.
- Melody and harmony have a motif that returns changed. Bass and drums know about each other.
- Something changes at least every 8 bars, and sections differ in more than volume.
- Mix as you go: one thing in front at a time, the low end belongs to one part at a time, repeating high sounds stay low.
- The last section ends the piece on purpose.`;
  const holds = (ids, max = 9000) => JSON.stringify(ids.map(id => E.mods[id]).filter(m => m && (m.box || m.kind === 'StepSeq' || m.INST)).map(m => m.box ? { id: m.id, patterns: Object.fromEntries(m.banks.map((B, k) => [k, B.map((T, t) => ({ track: t, muted: m.tr[t].mute || undefined, len: T.len, steps: Object.fromEntries(Object.entries(T.steps).map(([i, s]) => [i, { d: s.d, v: s.v }])) })).filter(T => Object.keys(T.steps).length)]).filter(([, B]) => B.length)) } : m.INST ? { id: m.id, pattern: 'ABCDEFGH'[m.cur], lanes: Object.fromEntries(m.INST.map((n, i) => [n, m.pats[m.cur][i].map(v => v ? 'x' : '.').join('')]).filter(([, r]) => /x/.test(r))) } : { id: m.id, patterns: Object.fromEntries(m.pats.map((P, k) => ['ABCDEFGH'[k], P.map(s => s.g ? s.n : null)]).filter(([, P]) => P.some(v => v != null))) })).slice(0, max);
  const LINESONLY = 'Reply with one JSON object per line: no other text, no code fence, no comments.';
  // the instruments that make sound, each with whatever plays it; the rest (effects, modulation) is the last call's work
  function parts(b) {
    // workshop parts next to each other in the plan are one instrument: the oscillator is written with its filter, amplifier and envelope
    const ids = b.plan.modules.filter(m => E.mods[m.id]), voices = []; let run = null;
    for (const m of ids) { const part = !!E.mods[m.id].part; if (part && sounds(m.id) && !run) voices.push(run = []); if (part && run) run.push(m); else if (m.type !== 'StepSeq') run = null; }
    const inVoice = new Set(voices.flat().map(m => m.id)), src = ids.filter(m => sounds(m.id) && !voices.some(v => v.indexOf(m) > 0)), rest = ids.filter(m => !sounds(m.id) && !inVoice.has(m.id)), P = src.map(m => ({ ids: (voices.find(v => v[0] === m) || [m]).map(x => x.id), name: m.role ? `${m.role} on ${E.mods[m.id].name}` : E.mods[m.id].name }));
    // sequencers go with a voice their role or name mentions, else in turn
    const seq = rest.filter(m => NEEDCLK.has(m.type)); seq.forEach((m, i) => { const w = `${m.id} ${m.role} ${m.why}`.toLowerCase(), k = src.findIndex(x => w.includes(x.id) || w.includes(E.mods[x.id].name.toLowerCase())); if (P.length) P[k >= 0 ? k : i % P.length].ids.push(m.id); });
    while (P.length > 4) { const x = P.pop(), y = P[P.length - 1]; y.ids.push(...x.ids); y.name += `, ${x.name}`; } return P;
  }
  const partPrompt = (b, p, done, first) => `You are the musician inside a browser modular synthesizer. You have planned a piece and you play it in one instrument at a time. Now write this part: ${p.name} (${p.ids.join(', ')}). What you write is carried out line by line as you write it, and the clock is already going, so start with what is heard first.

${about(b)}
${heard(b)}
${HOUSE}

THE MODULES OF THIS PART (id, kind, ports, then knobs with their range and where they are now; ports are audio, cv or ev)
${[...p.ids, 'clock'].map(Manual.line).join('\n')}
The other modules in the rack: ${E.order.filter(id => !p.ids.includes(id)).map(id => `${id} (${E.mods[id].kind})`).join(', ')}. Leave them alone; they are written in their own turn.
CABLES: ${Manual.cables()}
${done.length ? `\nWRITTEN ALREADY (fit with it: leave it room, answer it, share its accents)\n${holds(done)}\n` : ''}
HOW TO PROGRAM THEM
${Manual.how(p.ids)}

ACTIONS
${Manual.ACTIONS}

${CRAFT}

ORDER: ${LINESONLY}
1. {"do":"say","text":"..."} with what this part does, in a few plain words.
2. The clock cable (clock.CLK to what keeps time), note cables, the sound of each track or voice, then "route"${first ? ' (from here on it is heard)' : ''}.
3. The first pattern whole, then the others the form needs: usually 2 to 4 patterns, 6 at most. Write every pattern out, none of them a copy of another with a note moved.
4. This part's own knobs and modulation. Do not write sections: the form comes last.`;
  const formPrompt = b => `You are the musician inside a browser modular synthesizer. Every instrument of your piece is written and playing. What is missing is what makes it a piece: the effects, the modulation, the mix and the form.

${about(b)}
${b.listen.length ? heard(b).slice(0, 5000) : ''}
${HOUSE}

THE RACK (id, kind, ports, then knobs with their range and where they are now; ports are audio, cv or ev)
${Manual.rack()}
CABLES: ${Manual.cables()}
WHAT EACH PATTERN HOLDS: ${holds(E.order, 14000)}

HOW TO PROGRAM THESE MODULES
${Manual.how()}

ACTIONS
${Manual.ACTIONS}

SECTIONS
${SECTION}

${CRAFT}

ORDER: ${LINESONLY}
1. Set-up lines: plug in the effects and modulators that are in the rack, "insert" one after any sound that has none, then levels. Do not rewrite the patterns.
2. Then the ${b.kind === 'patch' ? 'one section, which loops for as long as they like: {"section":"Loop","bars":8,"energy":0.6,"do":[]}. Put the movement in the modulation.' : `sections, ${b.kind === 'set' ? `the first ${Math.min(10, Math.max(4, Math.round(b.minutes)))} of a set of ${b.minutes} minutes (you will be asked for more while it plays)` : `the whole form, about ${Math.round(b.minutes * b.plan.bpm / 4)} bars in all for ${b.minutes} minutes`}. Use only patterns that hold something.`}`;

  // lines in, music out: checks each line, hands it to the hands, keeps the sections; returns when everything is done
  function desk({ h = 0, live = false, onLine = null } = {}) {
    const pull = objects(), todo = [], bad = [], secs = []; let open = true, done = 0;
    const why = a => { if (a.do === 'program' && !a.why) a.why = a.call === 'write' ? `pattern ${'ABCDEFGH'[Manual.letter(a.args?.[0])] || ''}, track ${+a.args?.[1] + 1}` : a.call === 'sound' || a.call === 'load' ? `track ${+a.args?.[0] + 1}` : ''; return a; };
    const go = (async () => {
      while (open || todo.length) {
        if (A.abort) return; if (!todo.length) { await nap(40); continue; }
        const o = todo.shift();
        if (o.broken) { bad.push({ line: o.broken, why: 'this line is not valid JSON' }); continue; }
        if (o.section != null) { secs.push(section(o, bad)); continue; }
        if (Array.isArray(o.actions)) { todo.unshift(...o.actions); continue; }
        const text = JSON.stringify(o), e = Manual.check(o); if (e) { bad.push({ line: text.slice(0, 260), why: e }); continue; }
        const batch = [why(o)]; if (o.do === 'knob') while (todo[0]?.do === 'knob' && batch.length < 8 && !Manual.check(todo[0])) batch.push(todo.shift()); // knobs side by side, one for each hand
        const sp = UI.speed; if (!live && typeof Tutor !== 'undefined' && !Tutor.on) UI.speed = Math.min(sp, todo.length > 8 ? 0.2 : 0.45); try { await hands(batch, h); done += batch.length; await onLine?.(o); } catch (e2) { console.error(e2); bad.push({ line: text.slice(0, 260), why: `it failed: ${e2.message}` }); } finally { UI.speed = sp; }
      }
    })();
    return { feed: text => { todo.push(...pull(text)); }, end: async () => { open = false; await go; return { bad, secs, done }; }, get lines() { return done + secs.length; } };
  }
  function section(o, bad) {
    const bars = clamp(Math.round(num(o.bars) || 8), 1, 128), s = { name: String(o.section || 'Section').slice(0, 40), bars, energy: clamp(num(o.energy) ?? 0.5), chords: Array.isArray(o.chords) && o.chords.length && o.chords.every(c => num(c) != null) ? o.chords.map(c => clamp(Math.round(+c), -14, 14)) : null, per: clamp(num(o.barsPer) || 1, 0.25, 16), n: num(o.n), acts: [] };
    for (const a of Array.isArray(o.do) ? o.do : []) { if (a?.do === 'say') continue; const text = JSON.stringify(a), at = clamp(num(a?.at) || 0, 0, bars - 0.0625), glide = num(a?.bars), e = Manual.check(a); if (e) { bad.push({ line: `in section "${s.name}": ${text.slice(0, 220)}`, why: e }); continue; } s.acts.push({ a, at, glide }); }
    return s;
  }
  // one answer, carried out as it arrives. When it breaks off part of the way, what arrived is kept
  async function write(prompt, o = {}) {
    const d = desk(o), get = effort => ask(prompt, { modelTier: 'default', effort, onText: ({ text }) => d.feed(text) });
    try {
      let r; try { r = await get('medium'); } catch (e) { if (e.text || A.abort || !['empty_completion', 'upstream_error'].includes(e.code)) throw e; A.log('sys', `${esc(reason(e))} Asking once more.`); r = await get('low'); }
      d.feed(r.text); const out = await d.end(); out.cut = !!r.truncated; return out;
    } catch (e) { const out = await d.end(); if (A.abort || !(out.done + out.secs.length)) throw e; out.cut = true; return out; }
  }
  // the whole piece: each part in turn, then the form. `b.at` is how far it got, so that it can be taken up again
  async function compose(b) {
    const w = b.w = b.w || { bad: [], secs: [], done: 0, cut: false }, P = b.parts = b.parts || parts(b), all = P.length + 1; b.at = b.at || 0; D.writing = true;
    try {
      for (; b.at < P.length && !A.abort; b.at++) {
        const p = P[b.at]; A.stateName = `Writing part ${b.at + 1} of ${all}`; A.think(A.stateName, `${p.name}.${E.running ? ' What is playing is the piece so far.' : ''}`);
        const r = await write(partPrompt(b, p, P.slice(0, b.at).flatMap(x => x.ids), !b.at), { onLine: start }); w.bad.push(...r.bad); w.done += r.done; card();
      }
      if (A.abort) return w; A.stateName = `Writing part ${all} of ${all}`; A.think(A.stateName, 'Effects, mix and form. What is playing is the piece so far.');
      const r = await write(formPrompt(b), { onLine: start }); w.bad.push(...r.bad); w.secs.push(...r.secs); w.cut = r.cut; b.at++; return w;
    } finally { D.writing = false; }
  }
  // the clock starts as soon as something can be heard
  async function start(a) { if (E.running || A.abort || !['route', 'program', 'pattern', 'drumbank', 'drums'].includes(a.do) || !E.order.some(id => sounds(id) && A.routed(id) && (!E.mods[id].box || E.mods[id].has(E.mods[id].cur)))) return; await house(); await A.run({ do: 'transport', run: true }); A.log('sys', 'you are hearing the piece as it is written'); }
  // the planned form with the patterns there are: what plays when Claude never got to writing the form
  function planned(b) { const F = b.plan.form.length ? b.plan.form : [{ name: b.plan.title, bars: 16 }]; return F.map((f, i) => ({ name: f.name || `Part ${i + 1}`, bars: f.bars, energy: i === 0 || i === F.length - 1 ? 0.4 : 0.7, chords: null, per: 1, n: null, acts: E.order.map(id => E.mods[id]).map(m => { const have = m.box ? m.banks.map((_, k) => k).filter(k => m.has(k)) : m.kind === 'StepSeq' ? m.pats.map((_, k) => k).filter(k => m.hasNotes(k)) : []; if (have.length < 2) return null; const a = { do: 'select', mod: m.id, pat: 'ABCDEFGH'[have[i % have.length]] }; return Manual.check(a) ? null : { a, at: 0, glide: null }; }).filter(Boolean) })); }

  // ======================= 4. CHECK =======================
  const DRUMKINDS = new Set(['Drums', 'SC808', 'Brick', 'Vellum', 'Prime', 'Terrain', 'Ricochet', 'Flourish']), sounds = id => SoundRules.SOURCES.has(E.mods[id].kind);
  const wired = id => A.routed(id) || E.cables.some(c => c.from.mod === id || c.to.mod === id);
  function test(c, secs) {
    if (!c) return null; const kinds = v => (Array.isArray(v) ? v : [v]).map(String), live = E.order.filter(id => sounds(id) && A.routed(id));
    switch (c.type) {
      case 'module': return !Mods.TYPES[c.kind] ? null : E.order.filter(id => E.mods[id].kind === c.kind && (sounds(id) ? A.routed(id) : wired(id))).length >= (num(c.min) || 1);
      case 'only': return live.length > 0 && live.every(id => kinds(c.kinds).includes(E.mods[id].kind));
      case 'without': return !kinds(c.kinds).some(k => /^drums?$|percussion/i.test(k) ? live.some(id => DRUMKINDS.has(E.mods[id].kind) || (E.mods[id].kind === 'Fathom' && E.mods[id].tr.some((t, i) => E.mods[id].ch(i, 'mach') === 'DRUM' && E.mods[id].banks.some(b => Object.keys(b[i].steps).length)))) : live.some(id => E.mods[id].kind === k));
      case 'tempo': return E.bpm >= (num(c.min) ?? num(c.max) ?? 0) - 0.6 && E.bpm <= (num(c.max) ?? num(c.min) ?? 999) + 0.6;
      case 'key': { const k = E.order.filter(id => wired(id) && E.mods[id].params.root?.steps && E.mods[id].params.scale?.steps); return k.length > 0 && k.every(id => E.mods[id].params.root.choice === c.root && (!c.scale || E.mods[id].params.scale.choice === c.scale)); }
      case 'minutes': { const m = secs.reduce((n, s) => n + s.bars, 0) * 4 / E.bpm; return D.brief.kind === 'set' || (m >= (num(c.min) ?? 0) * 0.85 && m <= (num(c.max) ?? num(c.min) ?? 999) * 1.15); }
      default: return null;
    }
  }
  const NEEDCLK = new Set(['StepSeq', 'Drums', 'Fathom', 'Brick', 'Stride', 'Scrawl', 'Palm', 'Dial', 'Knuckle', 'Undertow', 'Weave', 'Comper', 'Entropy', 'Terrain', 'Prime', 'Totentanz']);
  // what is wrong with the piece as it stands, in words Claude can act on
  function faults(secs) {
    const out = [], used = new Set(secs.flatMap(s => s.acts.map(x => x.a)).filter(a => a.do === 'select' || a.call === 'queue').map(a => `${a.mod}/${Manual.letter(a.call === 'queue' ? a.args[0] : a.pat)}`)), only = D.brief.asks.some(a => /no effects|without effects|\bdry\b/i.test(a.ask));
    for (const m of D.brief.plan.modules) if (!E.mods[m.id]) out.push(`${m.id} (${m.type}) was planned but is not in the rack`);
    for (const id of E.order) {
      const m = E.mods[id]; if (STAY.has(id) || m.kind === 'Tape') continue; const ins = E.cables.filter(c => c.to.mod === id && c.to.port[0] !== '@');
      if (sounds(id) && !A.routed(id)) out.push(`${id} cannot be heard: it has no "route" to the mixer`);
      else if (sounds(id) && !ins.length && Object.values(m.ins).some(x => x.jt === 'ev')) out.push(`nothing plays ${id}: its inputs are empty`);
      if (NEEDCLK.has(m.kind) && m.ins.CLK && !E.findCable(id, 'CLK') && (wired(id) || !sounds(id))) out.push(`${id} has no clock: patch clock.CLK to ${id}.CLK`);
      if (!sounds(id) && !wired(id)) out.push(`${id} is in the rack but nothing is plugged into it: use it or remove it`);
      if (m.box && !m.banks.some((_, i) => m.has(i))) out.push(`${id} has no steps in any pattern`);
      if (m.kind === 'StepSeq' && wired(id) && !m.pats.some((_, i) => m.hasNotes(i))) out.push(`${id} has no notes in any pattern`);
      for (const u of used) { const [i, p] = u.split('/'); if (i === id && ((m.box && !m.has(+p)) || (m.kind === 'StepSeq' && !m.hasNotes(+p)))) out.push(`a section switches ${id} to pattern ${'ABCDEFGH'[p]}, which is empty`); }
      const mx = E.cables.find(c => c.from.mod === id && E.mods[c.to.mod]?.kind === 'Mixer'); if (sounds(id) && mx && E.mods[mx.to.mod].params['l' + mx.to.port.slice(2)]?.n < 0.02) out.push(`${id} is turned all the way down on the mixer`);
    }
    if (!only) for (const id of new Set(SoundRules.dry(E))) out.push(`${id} goes straight into the mixer: put an effect after it with "insert"`);
    if (!secs.length) out.push('there are no sections, so nothing would play');
    for (const a of D.brief.asks) if (test(a.check, secs) === false) out.push(`NOT DONE YET: "${a.ask}" (checked: ${JSON.stringify(a.check)})`);
    return out;
  }
  async function repair(b, w) {
    for (let round = 0; round < 2 && !A.abort; round++) {
      const f = faults(w.secs), bad = w.bad.splice(0); if (!f.length && !bad.length && !w.cut) return; if (round && !f.length) return;
      A.stateName = 'Checking it against your request'; A.think(A.stateName, `Found ${f.length + bad.length || 'an unfinished ending'}${f.length + bad.length ? ' thing' + (f.length + bad.length > 1 ? 's' : '') + ' to put right' : ''}.`);
      A.log('sys', `checked the piece: ${f.length + bad.length} to put right${f.length ? `, first: ${esc(f[0])}` : ''}`);
      try {
        const r = await write(`You are the musician inside a browser modular synthesizer. You played in a piece; it was checked, and some of it did not work. Put that right and leave the rest alone.

${about(b)}
${HOUSE}
${w.cut ? '\nYour answer was cut off before the end. Carry on from where it stopped: what is missing from the set-up, then the remaining sections.\n' : ''}
WRONG WITH THE PIECE
${f.map(x => `- ${x}`).join('\n') || '- nothing'}
LINES THAT COULD NOT BE CARRIED OUT
${bad.slice(0, 40).map(x => `- ${x.line}\n  because ${x.why}`).join('\n') || '- none'}

THE RACK AS IT IS
${Manual.rack()}
CABLES: ${Manual.cables()}
SECTIONS SO FAR: ${w.secs.map((s, i) => `${i} "${s.name}" ${s.bars} bars [${s.acts.map(x => JSON.stringify({ ...x.a, at: x.at, ...(x.glide ? { bars: x.glide } : {}) })).join(',')}]`).join('\n') || 'none'}

HOW TO PROGRAM THESE MODULES
${Manual.how()}

ACTIONS
${Manual.ACTIONS}
SECTIONS
${SECTION}
To replace a section, write it whole with "n": its number above. Without "n" it is added at the end.

Reply with one JSON object per line and nothing else, only what is needed.`);
        for (const s of r.secs) { if (s.n != null && w.secs[s.n]) w.secs[s.n] = s; else w.secs.push(s); } w.bad.push(...r.bad); w.cut = r.cut;
      } catch (e) { if (e.stopped || A.abort) throw e; A.log('err', `could not finish the corrections: ${esc(reason(e))} Playing it as it is.`); return; }
    }
  }
  // the standing rules that are code: anything that would ring, whistle or roll is turned down without asking
  async function house() { const bad = SoundRules.check(E, A.routed); if (bad.length) { bad.forEach(x => A.log('sys', `house rule: ${esc(x.why)}`)); await A.runAll(bad.map(x => x.fix)); } }

  // ======================= 5. PLAY =======================
  // the score: every change with the step it belongs to, in order
  function score(secs, from = 0, start = 0) {
    const ev = []; let bar = start; for (const s of secs) { if (from <= 0) { s.bar = bar; ev.push({ step: Math.round(bar * 16), s }); for (const x of s.acts) ev.push({ step: Math.round((bar + x.at) * 16), ...x }); } bar += s.bars; from--; } return ev.sort((a, b) => a.step - b.step || (a.s ? -1 : 0) - (b.s ? -1 : 0));
  }
  D.score = score; D.objects = objects; D.tidy = tidy; D.desk = desk; D.faults = faults;
  let ev = [], ramps = [], show = [];
  // one change, now: `t` is when its step sounds
  function apply(x, step, t) {
    const a = x.a, m = E.mods[a.mod];
    if (a.do === 'select') { m?.queue?.(Manual.letter(a.pat)); if (m?.songOn) m.setSong(null, false); }
    else if (a.do === 'program' && m) { if (a.call === 'mute') { m.tr[a.args[0]].mute = !!a.args[1]; m.ui?.redraw?.(); } else m[a.call]?.(...a.args); }
    else if (a.do === 'mute' && m) { m.mute[m.INST.indexOf(String(a.inst).toUpperCase())] = !!a.on; m.ui?.renderGrid?.(); }
    else if (a.do === 'knob' && m) { const p = m.params[a.key]; if (!p || p.locked) return; if (SoundRules.banned(m.kind, a.key, a.to)) return; const n = p.steps ? p.normOf(a.to) : clamp(+a.to); if (n == null) return; ramps = ramps.filter(r => r.p !== p);
      if (a.key === 'pat' && m.box) { m.queue(p.steps.findIndex(s => String(s) === String(a.to))); return; }
      if (x.glide > 0 && !p.steps) ramps.push({ p, from: p.n, to: n, s0: step, s1: step + x.glide * 16 }); else E.at(t, () => p.setNorm(n)); show.push(a); }
    else { A.runAll([a], 1); return; } // patching and the rest is hand work
    if (a.do !== 'knob') show.push(a);
  }
  E.onStep.push((step, t) => {
    if (!D.playing) return; E.within(0, () => {
      while (ev.length && ev[0].step <= step) { const x = ev.shift(); if (x.s) { if (x.s.chords) E.setHarmony(x.step, x.s.chords, x.s.per); E.at(t, () => entered(x.s)); } else apply(x, step, t); }
      for (const r of ramps) r.p.setNorm(r.from + (r.to - r.from) * clamp((step - r.s0) / Math.max(1, r.s1 - r.s0))); ramps = ramps.filter(r => step < r.s1);
    });
  });
  function entered(s) { D.now = s; A.stateName = `Playing · ${s.name}`; A.target.energy = s.energy; A.log('sys', `— <b>${esc(s.name)}</b> · ${s.bars} bars —`); A.think(A.stateName, D.brief.plan.form.find(f => f.name === s.name)?.what || `${s.bars} bars.`); }
  function map() { const tot = D.secs.reduce((n, s) => n + s.bars, 0) || 1; let at = 0; A.sections = D.secs.map(s => { const o = { name: s.name, frac: s.bars / tot, start: at, energy: s.energy }; at += o.frac; return o; }); A.endT = A.startT + tot * 240 / E.bpm * 1000; A.parts.drawTimeline(); }
  // the hand visits what the score just changed, a couple of things at a time: the change itself was already on the beat
  async function point() { const a = show.shift(); if (show.length > 3) show.length = 3; if (!a) return; const el = a.do === 'knob' ? UI.knobs[`${a.mod}.${a.key}`] : UI.modEls[a.mod]?.querySelector('.nm'), m = E.mods[a.mod]; if (el && m) await UI.hand(0).aiPoint(el, a.mod, a.why || (a.do === 'knob' ? `${m.name} ${m.params[a.key]?.label}` : `${m.name}: ${a.do === 'select' || a.call === 'queue' ? 'next pattern' : a.do === 'mute' || a.call === 'mute' ? 'in or out' : 'new steps'}`)); }
  async function play(b) {
    E.stop(); for (const id of E.order) { const m = E.mods[id]; for (const [k, v] of [['pos', -1], ['inPat', 0], ['loops', 0], ['cnt', 0], ['bar0', 0]]) if (typeof m[k] === 'number') m[k] = v; if (m.next !== undefined) m.next = null; }
    ev = score(D.secs); ramps = []; show = []; D.playing = true; A.startT = performance.now(); map();
    // pattern choices of the first bar are made before the clock starts
    E.within(0, () => { for (const x of ev.filter(x => x.step === 0 && x.a && (x.a.do === 'select' || x.a.call === 'queue'))) apply(x, 0, E.ctx.currentTime); });
    await A.run({ do: 'transport', run: true }); A.startT = performance.now(); map(); if (!E.running) { D.playing = false; return; }
    if (b.kind === 'patch') { D.playing = ev.some(x => x.a); A.sections = null; A.parts.drawTimeline(); if (Mix.on) { await nap(2500); await Mix.pass({ why: 'balance the patch' }); } A.think('Playing', `${b.plan.title}. Tell me in Next step what to change.`); return; }
    const peak = Math.max(...D.secs.map(s => s.energy)); let mixed = false, more = null, last = null;
    while (!A.abort && E.running) {
      const tot = D.secs.reduce((n, s) => n + s.bars, 0); if (E.step >= tot * 16) break;
      if (D.now !== last) { last = D.now; map(); }
      if (Mix.on && !mixed && D.now?.energy >= peak - 0.12 && E.step > (D.now.bar + 2) * 16) { mixed = true; await Mix.pass({ why: 'balance it at its fullest' }); continue; }
      // a set longer than what is written: the next stretch is composed while this one plays
      const need = b.minutes * E.bpm / 4; if (b.kind === 'set' && !more && tot < need * 0.92 && tot * 16 - E.step < 16 * 40) more = extend(b, Math.round(need - tot)).finally(() => { more = null; });
      if (A.fixQueue.length) { await A.runAll(A.fixQueue.splice(0), 1); continue; }
      if (show.length) { await point(); continue; } await nap(120);
    }
    if (A.abort) return; const ended = E.running; D.playing = false; if (ended) { E.stop(); A.think('Finished', `That was "${b.plan.title}". Play it again, change something with Next step, or ask for something new.`); A.log('sys', 'the piece is over'); } else A.log('sys', 'you stopped the clock, so the piece ends here');
  }
  async function extend(b, left) {
    try {
      const r = await write(`You are the musician inside a browser modular synthesizer, in the middle of a long set. Write the next stretch while the current one plays.

${about(b)}
${heard(b)}
${HOUSE}
PLAYED OR WRITTEN SO FAR: ${D.secs.map(s => `${s.name} (${s.bars} bars, energy ${s.energy})`).join(', ')}
BARS LEFT IN THE SET: ${left}

THE RACK
${Manual.rack()}
CABLES: ${Manual.cables()}
HOW TO PROGRAM THESE MODULES
${Manual.how()}
ACTIONS
${Manual.ACTIONS}
SECTIONS
${SECTION}
${CRAFT}

Reply with one JSON object per line: the next 5 to 9 sections, ${left < 90 ? 'which bring the set to its end' : 'which lead on and do not end the set'}. New notes go inside the sections as "program" write or "pattern" changes, at the bar where they start, so that nothing now playing changes early.`, { h: 1, live: true });
      if (!r.secs.length) throw new Error('no sections came back'); add(r.secs);
    } catch (e) { if (A.abort) return; A.log('err', `${esc(reason(e))} The set goes on with what is written.`); const again = D.secs.slice(1, -1).slice(-6); add((again.length ? again : D.secs).map(s => ({ ...s }))); }
  }
  function add(secs) { const n = D.secs.length, bar = D.secs.reduce((k, s) => k + s.bars, 0); D.secs.push(...secs); ev = [...ev, ...score(secs, 0, bar)].sort((a, b) => a.step - b.step); map(); return n; }

  // ======================= THE WHOLE THING =======================
  D.perform = async (task, persona) => {
    if (A.busy) return; A.abort = false; A.setBusy(true); A.startT = performance.now(); A.log('sys', `<b>${esc(task)}</b>`);
    try {
      const b = await read(task, persona); A.log('sys', esc(b.reading)); b.unsure.forEach(u => A.log('sys', `my best guess: ${esc(u)}`));
      if (b.kind === 'accompany') { A.setBusy(false); return A.perform(task, persona, 'local'); }
      if (b.kind === 'change') return await change(task, persona, b);
      D.brief = b; D.checks = []; D.playing = false; D.snap = null; D.secs = []; card();
      Song.stop(); A.songForm = null; const base = A.parseBrief(task, persona); A.prof = { ...base, genre: b.genre || base.genre, mode: 'perform', dur: b.minutes * 60, directed: true };
      if (b.listen.length) A.log('ear', `working from what I heard on ${esc(Library.records().filter(r => b.listen.includes(r.id)).map(r => [r.artist, r.album].filter(Boolean).join(', ')).join(' · '))}`);
      E.stop(); clear(); A.sections = null; A.parts.drawTimeline(); await rack(b); if (A.abort) return;
      await finish(b);
    } catch (e) { failed(e, task); }
    finally { end(); }
  };
  async function finish(b) {
    let w; try { w = await compose(b); } catch (e) {
      if (e.stopped || A.abort || b.at < b.parts.length) throw e; w = b.w; A.log('err', `${esc(reason(e))} Playing the parts in the order that was planned.`); // everything is written but the form
    }
    if (A.abort) return; if (b.at > b.parts.length) await repair(b, w); if (A.abort) return; await house(); if (!w.secs.length) w.secs.push(...planned(b));
    D.secs = w.secs; D.checks = b.asks.map(a => test(a.check, D.secs)); card(); report(w); D.snap = Layers.snapshot(0); await play(b);
  }
  // it broke off: say so where it is seen, and offer to take it up from there
  function failed(e, task) {
    if (e.stopped || A.abort) return; if (!e.code) console.error(e); const t = reason(e), b = D.brief?.task === task ? D.brief : null; A.log('err', esc(t));
    if (!b) { A.think('Nothing was changed', t); return; } b.stuck = t; A.think('Not finished', `${t} ${E.running ? 'What is written keeps playing.' : 'The rack is as far as I got.'} Press Carry on to take it up from here.`);
  }
  D.carryOn = async () => { const b = D.brief; if (A.busy || !b?.stuck) return; if (E.ctx.state !== 'running') await E.ctx.resume(); b.stuck = null; A.abort = false; A.setBusy(true); card(); try { await finish(b); } catch (e) { failed(e, b.task); } finally { end(); } };
  function end() { if (A.abort) { if (D.brief && !D.secs.length && D.brief.parts) D.brief.stuck = 'You stopped it before it was finished.'; D.playing = false; ev = []; ramps = []; A.think('Stopped', 'You stopped the AI. The patch keeps playing as it is.'); A.log('sys', 'stopped by you'); } A.setBusy(false); card(); }
  function report(w) { D.brief.asks.forEach((a, i) => A.log(D.checks[i] === false ? 'err' : 'sys', `${D.checks[i] === false ? 'not managed' : D.checks[i] ? 'checked' : 'done my way'}: ${esc(a.ask)}`)); if (w.bad.length) A.log('sys', `${w.bad.length} line${w.bad.length > 1 ? 's' : ''} of the score could not be carried out and ${w.bad.length > 1 ? 'were' : 'was'} left out`); }
  D.again = async () => { if (A.busy || !D.snap) return; if (E.ctx.state !== 'running') await E.ctx.resume(); A.abort = false; A.setBusy(true); try { E.stop(); E.within(0, () => Layers.clear(0)); Layers.load(0, D.snap); UI.syncCables(); UI.layout(); await play(D.brief); } catch (e) { console.error(e); A.log('err', esc(e.message)); } finally { end(); } };

  // ----- one change to what is in the rack -----
  async function change(text, persona, b) {
    A.stateName = 'Changing it'; A.think(A.stateName, b?.reading || text); const live = D.playing, on = D.now, i = D.secs.indexOf(on), rest = live ? D.secs.slice(i + 1) : [], ids = [...new Set([...Library.find(text), ...(b?.listen || [])])];
    const r = await write(`You are the musician inside a browser modular synthesizer. ${E.running ? 'The patch below is playing.' : 'The patch below is in the rack.'} Make the one change asked for, exactly, and leave everything else as it is.

CHANGE: ${JSON.stringify(text)}
PERSONALITY (only for what the change leaves open): ${JSON.stringify(persona)}
${b?.asks?.length ? b.asks.map(a => `- ${a.ask}: ${a.how}`).join('\n') + '\n' : ''}${D.brief ? `THE PIECE: ${D.brief.reading} "${D.brief.plan.title}"\n` : ''}${ids.length ? `MEASURED BY LISTENING:\n${Library.text(ids)}\n` : ''}${HOUSE}

THE RACK
${Manual.rack()}
CABLES: ${Manual.cables()}
${live ? `NOW PLAYING: section "${on?.name}". STILL TO COME: ${rest.map(s => `"${s.name}" ${s.bars} bars [${s.acts.map(x => JSON.stringify({ ...x.a, at: x.at })).join(',').slice(0, 1200)}]`).join('\n') || 'nothing'}\nIf what is still to come would undo the change, write ALL the remaining sections again. Otherwise write no sections.\nSECTIONS: ${SECTION}\n` : ''}WHAT EACH PATTERN HOLDS: ${holds(E.order)}

MODULE TYPES YOU CAN ADD: ${Object.keys(Mods.TYPES).join(', ')}
HOW TO PROGRAM THESE MODULES
${Manual.how()}
ACTIONS
${Manual.ACTIONS}
{"do":"select","mod":"id","pat":"B"} changes pattern at the end of the current one.

Reply with one JSON object per line and nothing else. Start with {"do":"say","text":"what you are changing, in a few plain words"}. If the change cannot be done here, say so in that line and stop.`, { h: live ? 1 : 0, live });
    if (A.abort) return; if (r.secs.length && live) { D.secs = [...D.secs.slice(0, D.secs.indexOf(on) + 1)]; ev = ev.filter(x => x.step < (on.bar + on.bars) * 16); add(r.secs); }
    for (const x of r.bad) A.log('err', `could not do part of it: ${esc(x.why)}`); await house(); if (!E.running && !live) await A.run({ do: 'transport', run: true });
    if (!r.done && !r.secs.length) A.log('err', 'nothing was changed'); return r;
  }
  // the Next step field: a change that slips in while the piece plays
  D.step = async (text, persona) => { const mine = !A.busy; if (mine) { A.abort = false; A.setBusy(true); } A.startT = A.startT || performance.now(); A.log('sys', `<b>Next step:</b> ${esc(text)}`); try { await change(text, persona); if (mine && !A.abort) A.think('Idle', 'Done. Type the next step, or press Perform for a new piece.'); } catch (e) { if (!e.stopped && !A.abort) { if (!e.code) console.error(e); A.think('Nothing was changed', reason(e)); A.log('err', esc(reason(e))); } } finally { if (mine) A.setBusy(false); } };
  const stop = A.stop; A.stop = () => { stop(); D.ctl?.abort(); };
  D.on = () => !!A.claude && $('#brain').value === 'claude';
  // what the critic judges against
  D.context = () => D.brief && A.prof?.directed ? `WHAT WAS ASKED FOR: ${D.brief.reading}\n${D.brief.asks.map(a => `- ${a.ask}`).join('\n')}\n${D.brief.reference ? `REFERENCE: ${D.brief.reference.name}: ${D.brief.reference.character.join('; ')}\n` : ''}SECTION NOW: ${D.now?.name || '-'}, meant to be at ${Math.round((D.now?.energy ?? 0.5) * 100)}% energy. Judge it against this, not against a genre, and never suggest a fix that goes against what was asked.` : '';

  // ======================= THE CARD: what it understood =======================
  function card() {
    const el = $('#brief'), b = D.brief; if (!el) return; el.textContent = ''; el.hidden = !b; if (!b) return; const add = (tag, text, cls, to = el) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; to.append(x); return x; }, link = (url, text, to) => { const x = add('a', text, '', to); x.href = url; x.target = '_blank'; x.rel = 'noopener noreferrer'; return x; };
    if (b.stuck) { const s = add('p', b.stuck, 'stuck'), g = add('button', 'Carry on', 'btn'); s.setAttribute('role', 'alert'); g.type = 'button'; g.disabled = A.busy; g.onclick = D.carryOn; }
    add('h2', 'What I understood'); add('p', b.reading, 'said');
    const ul = add('ul', null, 'asks'); b.asks.forEach((a, i) => { const c = D.checks[i], li = add('li', null, c === false ? 'no' : c ? 'yes' : '', ul); add('b', a.ask, '', li); add('span', a.how, '', li); li.title = c === false ? 'Checked: this did not work out' : c ? 'Checked against the finished piece' : D.checks.length ? 'Done, but only your ears can judge it' : 'Not checked yet'; });
    if (b.unsure.length) add('p', `Best guess: ${b.unsure.join(' ')}`, 'hint');
    const heardOn = Library.records().filter(r => b.listen.includes(r.id));
    if (b.reference || heardOn.length || b.sources.length) { const d = add('details'), s = add('summary', `What I found out${b.reference ? ` about ${b.reference.name}` : ''}`, '', d), u = add('ul', null, '', d); void s; b.reference?.character.forEach(c => add('li', c, '', u)); b.reference?.facts.forEach(f => { const li = add('li', f.text + ' ', 'fact', u); if (f.url) link(f.url, new URL(f.url).hostname.replace(/^www\./, ''), li); }); if (heardOn.length) add('li', `Listened to: ${heardOn.map(r => `${r.album || r.songs[0].t}${r.artist ? ` by ${r.artist}` : ''} (${r.songs.length} song${r.songs.length > 1 ? 's' : ''})`).join(', ')}`, '', u); b.sources.forEach(x => link(x.url, x.title, add('li', null, 'fact', u))); }
    const row = add('p', `${b.plan.title} · ${Math.round(b.plan.bpm)} BPM · ${b.plan.root} ${b.plan.scale.toLowerCase()}`, 'hint'); void row; if (D.snap) { const g = add('button', 'Play it again', 'btn'); g.type = 'button'; g.disabled = A.busy; g.onclick = D.again; }
  }
  D.card = card;
  return D;
})();
