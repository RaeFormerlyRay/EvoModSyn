// aihardware.js: how the performer plays the eleven hardware-inspired modules and Totentanz. Patches for the voices, patterns for the
// two grooveboxes, moves that add and shape each of them, and what they do when the song moves to another section.
'use strict';
(() => {
  const A = AI, ai = AI.parts;
  const { E, clamp, rnd, pick, wpick, K, P, MOVES, WILD, PROC, MODT, nudge, canAdd, routed, melody, bassLine, keyRoot, keyScale, mixEnd, isFx } = ai;

  const say = text => ({ do: 'say', text });
  // an action that programs a module's own data (steps, patterns, a matrix, pads): see 'program' in aihands.js
  const prog = (mod, call, args, why) => ({ do: 'program', mod, call, args, why });
  const prof = () => A.prof || { tr: {}, genre: '' }, tr = (k, d = 0.4) => prof().tr?.[k] ?? d;
  const hard = () => /techno|industrial|noise|acid|hardstyle|dubstep|dnb|drum|jungle|metal/.test(prof().genre || ''), soft = () => tr('calm') > 0.55 || /ambient|classical|lofi|boc|hecker/.test(prof().genre || '');
  const key = id => [K(id, 'root', keyRoot(prof())), K(id, 'scale', keyScale(prof()))];
  const clk = id => P('clock.CLK', `${id}.CLK`, 'on the clock');
  const songy = () => typeof Song !== 'undefined' && Song.on;
  const started = (kind, id, text, acts, level, send) => { A.lastAdd = performance.now(); return [say(text), { do: 'add', type: kind, id, why: Catalog.get(kind)?.desc }, ...acts, { do: 'route', mod: id, level, send }]; };
  // the two grooveboxes and the sequenced voices bring their own notes, so a rack needs at most one of each
  const addOk = id => canAdd() && !E.mods[id];

  // ---------- patches for the three keyboard voices, by role ----------
  // Every tone stays under the shrill range and nothing is a struck, high FM sine (no bells).
  function oddPatch(id, p, role, set) {
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, low = role === 'bass', pad = role === 'chords' || role === 'pad';
    const type = set || (low ? pick(['BASIC', 'V.ANLG', 'SHAPER', 'SUPER']) : pad ? pick(['SUPER', 'WAVETBL', 'HARMO', 'V.ANLG']) : wpick([['BASIC', 1], ['SUPER', 1], ['WAVETBL', 1.3], ['HARMO', 1], ['KARPLUS', 1.1], ['V.ANLG', 1], ['SHAPER', 0.6 + ag], ['FORMANT', 0.8], ['SPEECH', 0.35]]));
    return [K(id, 'type', type, `the ${type.toLowerCase()} oscillator`), K(id, 'wave', clamp(0.2 + rnd() * 0.45)), K(id, 'timb', clamp(0.2 + ag * 0.25 + rnd() * 0.15)), K(id, 'shap', clamp(0.1 + rnd() * 0.3)), K(id, 'oct', low ? '-1' : '0'),
      K(id, 'cut', low ? 0.42 + ag * 0.1 : 0.52 + ag * 0.12, 'the warm analog-style filter kept low'), K(id, 'res', clamp(0.12 + ag * 0.25)), K(id, 'famt', low ? 0.65 : 0.6), K(id, 'atk', pad ? 0.6 : 0.08), K(id, 'dec', pad ? 0.7 : low ? 0.4 : 0.35 + calm * 0.25), K(id, 'sus', pad ? 0.75 : low ? 0.5 : 0.3),
      K(id, 'cho', low ? 0.05 : 0.3), prog(id, 'setMatrix', ['CYC ENV', 'TIMBRE', clamp(0.2 + rnd() * 0.3)], 'the cycling envelope moves the timbre'), K(id, 'level', pad ? 0.55 : 0.62)];
  }
  function marrowPatch(id, p, role, set) {
    const ag = p.tr?.aggression ?? 0.4, low = role === 'bass', pad = role === 'chords' || role === 'pad', st = set || (low ? pick(['SOFT', 'HOLLOW', 'GRIT']) : pad ? pick(['SOFT', 'VOX', 'REEDS', 'HOLLOW']) : pick(['VOX', 'REEDS', 'BRIGHT', 'SOFT']));
    const mut = pick(low ? ['PW-SQUEEZE', 'WAVESTACK', 'PHAZDIFF'] : ['WAVESTACK', 'PW-ORIG', 'HARMONIC', 'PHAZDIFF', 'OSC SYNC']);
    return [K(id, 'set', st, `the ${st.toLowerCase()} wave list`), K(id, 'sc1', 0.15 + rnd() * 0.45), K(id, 'mt1', mut, `a ${mut.toLowerCase()} mutant bends the first wave`), K(id, 'md1', clamp(0.15 + ag * 0.25 + rnd() * 0.15)), K(id, 'sc2', 0.1 + rnd() * 0.5), K(id, 'oct', low ? '-1' : '0'),
      K(id, 'cut', low ? 0.45 : pad ? 0.55 : 0.6), K(id, 'res', clamp(0.1 + ag * 0.2)), K(id, 'warm', clamp(0.2 + ag * 0.3)), K(id, 'atk', pad ? 0.62 : 0.08), K(id, 'dec', pad ? 0.7 : 0.45), K(id, 'sus', pad ? 0.8 : 0.5), K(id, 'rel', pad ? 0.62 : 0.35),
      K(id, 'd1', 'SCAN', 'an LFO scans the wave list'), K(id, 'r1', pad ? 0.2 : 0.35), K(id, 'a1', 0.2 + rnd() * 0.25), K(id, 'cho', low ? 0.05 : 0.35), K(id, 'level', pad ? 0.52 : 0.6)];
  }
  function satchelPatch(id, p, role, set) {
    const low = role === 'bass', pad = role === 'chords' || role === 'pad', e = set || (low ? pick(['VOLT', 'PULSE', 'PHASE']) : pad ? pick(['SWARM', 'STRING', 'PHASE']) : pick(['STRING', 'REED', 'PULSE', 'PHASE', 'SWARM', 'VOLT']));
    return [K(id, 'eng', e, `the ${e.toLowerCase()} engine`), K(id, 'c1', 0.25 + rnd() * 0.35), K(id, 'c2', 0.25 + rnd() * 0.35), K(id, 'c3', 0.2 + rnd() * 0.3), K(id, 'c4', 0.15 + rnd() * 0.3), K(id, 'oct', low ? '-1' : '0'),
      K(id, 'atk', pad ? 0.55 : 0.1), K(id, 'dec', pad ? 0.7 : 0.45), K(id, 'sus', pad ? 0.7 : 0.4), K(id, 'rel', pad ? 0.6 : 0.4), K(id, 'fx', low ? 'PUNCH' : pick(['SPRING', 'DELAY', 'PHONE', 'DELAY'])), K(id, 'mix', low ? 0.25 : 0.32), K(id, 'level', 0.62)];
  }
  const HWPATCH = { Oddling: oddPatch, Marrow: marrowPatch, Satchel: satchelPatch };
  // specs a genre recipe or a new layer can use next to its own list; acoustic styles keep to their own instruments
  const HWSPECS = { bass: ['Oddling:BASIC', 'Oddling:V.ANLG', 'Marrow:HOLLOW', 'Satchel:VOLT'], chords: ['Marrow:SOFT', 'Marrow:VOX', 'Oddling:SUPER', 'Satchel:SWARM'], lead: ['Oddling:WAVETBL', 'Oddling:KARPLUS', 'Marrow:REEDS', 'Satchel:STRING', 'Satchel:REED'] };
  const hwSpec = (list, role, G) => (G?.fam === 'edm' && rnd() < 0.3 && !E.order.some(id => HWPATCH[E.mods[id].kind])) || rnd() < (G?.fam === 'edm' ? 0.12 : 0.04) ? HWSPECS[role] : list;

  // ---------- Fathom ----------
  const fold = d => { while (d > 14) d -= 7; while (d < -7) d += 7; return d; };
  // a line from the composer as Fathom steps; `lock(i)` can return parameter locks for a step
  const toSteps = (l, { len = 1, vel = 0.7, lock } = {}) => Object.fromEntries((l.notes || []).slice(0, 16).map((d, i) => [i, d]).filter(x => x[1] != null).map(([i, d]) => [i, { d: fold(d), l: len, v: (l.accents || []).includes(i) ? 0.95 : vel, ...(lock?.(i) || {}) }]));
  // which part each sound plays
  const PART = { BASS: 'bass', SUB: 'bass', KEYS: 'chords', PAD: 'pad', BRASS: 'chords', SAWS: 'chords', PLUCK: 'arp', LEAD: 'lead', KICK: 'kick', SNARE: 'snare', HAT: 'hat', TOM: 'tom' };
  const CHORD_AT = [[0, 6, 10], [0, 7], [2, 6, 10, 14], [0, 3, 6, 11], [4, 12]];
  function fathomPart(part, p, sec) {
    const busy = sec === 'B', thin = sec === 'C', ch = p.tr?.chaos ?? 0.3;
    if (part === 'bass') { const b = bassLine(p) || melody(p); return { len: 16, steps: thin ? { 0: { d: 0, l: 8, v: 0.7 }, 8: { d: pick([0, -3, 4]), l: 8, v: 0.65 } } : toSteps(b, { vel: 0.75, lock: i => (rnd() < 0.25 ? { p: { harm: 0.1 + rnd() * 0.25 } } : {}) }) }; }
    if (part === 'chords') { const at = thin ? [0] : pick(CHORD_AT), c = pick(['TRIAD', '7TH', 'ADD9', 'WIDE']); return { len: 16, steps: Object.fromEntries(at.map((i, k) => [i, { d: 0, ch: c, l: thin ? 12 : pick([2, 3]), v: k ? 0.6 : 0.75, ...(k === at.length - 1 && !busy ? { c: '1:2' } : {}) }])) }; }
    if (part === 'pad') return { len: 32, steps: { 0: { d: 0, ch: 'WIDE', l: 16, v: 0.6 }, 16: { d: pick([0, 2, -3]), ch: pick(['ADD9', '7TH', 'WIDE']), l: 16, v: 0.55 } } };
    if (part === 'arp') { // an uneven length so it drifts against the bar, and conditions so it is never quite the same twice
      const len = thin ? 16 : pick([12, 14, 16, 10]), degs = pick([[0, 2, 4, 7], [0, 4, 2, 5], [4, 2, 0, 2]]), steps = {}; let k = 0;
      for (let i = 0; i < len; i += thin ? 4 : 2) if (rnd() > 0.2) steps[i] = { d: degs[k++ % degs.length], l: 1, v: 0.5 + rnd() * 0.3, c: rnd() < 0.3 ? pick(['1:2', '2:2', '75%', '50%']) : '100%', ...(rnd() < 0.3 ? { p: { mix: -0.6 + rnd() * 0.8 } } : {}) };
      return { len, steps };
    }
    if (part === 'lead') { const m = melody(p), s = toSteps(m, { len: 2, vel: 0.7 }); if (thin) for (const i of Object.keys(s)) if (+i % 8) delete s[i]; if (busy && ch > 0.3) for (const i of Object.keys(s)) if (rnd() < 0.2) s[i].r = 2; return { len: 16, steps: s }; }
    if (part === 'kick') return { len: 16, steps: thin ? { 0: { v: 0.8 } } : Object.fromEntries((busy ? [0, 4, 8, 12] : pick([[0, 4, 8, 12], [0, 6, 10], [0, 7, 8]])).map(i => [i, { v: 0.85 }])) };
    if (part === 'snare') return { len: 16, steps: thin ? {} : { 4: { v: 0.8 }, 12: { v: 0.85 }, ...(busy ? { 15: { v: 0.45, r: 2, c: '2:2' } } : {}) } };
    if (part === 'hat') return { len: 16, steps: Object.fromEntries((thin ? [2, 10] : [2, 6, 10, 14]).map(i => [i, { v: 0.45 }])) };
    return { len: 16, steps: { 7: { v: 0.6, c: '1:2' }, 11: { v: 0.65 }, 14: { v: 0.6, c: '50%' } } };
  }
  function fathomKit() { const g = prof().genre || '', drums = routed('drums') || routed('sc808'); return soft() ? 'AMBIENT' : /dub|reggae/.test(g) ? 'DUB' : /trance|progressive/.test(g) ? 'TRANCE' : !drums && /electro|techno|breaks/.test(g) ? 'ELECTRO' : !drums && /house|garage|disco/.test(g) ? 'HOUSE' : /pop|funk|synth/.test(g) && rnd() < 0.4 ? 'BRASS' : 'KEYS + BASS'; }
  const resting = new Set(); // Fathom tracks another module already covers
  // four tracks × three patterns. Another bass or drum machine in the rack keeps its job: that track is muted here.
  function fathomSong(id, kit) {
    const p = prof(), names = Fathom.KITS[kit], acts = [], hasBass = ['titan', 'acid', 'crate'].some(routed) || E.order.some(x => x !== id && E.mods[x].kind === 'StepSeq' && +E.mods[x].params.oct.choice <= 2 && E.cablesFrom(x, 'NOTE').length), hasDrums = routed('drums') || routed('sc808');
    'ABC'.split('').forEach((L, pat) => names.forEach((n, t) => acts.push(prog(id, 'write', [pat, t, fathomPart(PART[n], p, L)], t ? null : `pattern ${L}: ${['the main groove', 'a busier one for the big sections', 'a sparse one for breaks'][pat]}`))));
    names.forEach((n, t) => { const mute = (PART[n] === 'bass' && hasBass) || (['kick', 'snare', 'hat'].includes(PART[n]) && hasDrums); resting[mute ? 'add' : 'delete'](t); acts.push(prog(id, 'mute', [t, mute], mute ? `track ${t + 1} rests: the rack already has ${PART[n] === 'bass' ? 'a bass' : 'drums'}` : null)); });
    return acts;
  }

  // ---------- Brick ----------
  const rowSteps = (s, v = 0.7) => Object.fromEntries([...(s || '')].slice(0, 16).map((c, i) => [i, c]).filter(([, c]) => c === 'x' || c === 'X').map(([i, c]) => [i, { v: c === 'X' ? 0.92 : v }]));
  function brickKit() { const g = prof().genre || ''; return /trap|drill|phonk/.test(g) ? 'TRAP' : /house|garage|disco/.test(g) ? 'HOUSE' : /techno|industrial|hard|edm|electro/.test(g) ? 'HARD' : /jazz|bossa/.test(g) ? 'JAZZ' : /latin|samba|afro|reggaeton/.test(g) ? 'LATIN' : /rock|indie|pop|funk|soul/.test(g) ? 'ACOUSTIC' : 'BOOMBAP'; }
  function brickSong(id) {
    const G = Genres.get(prof().genre), main = G?.drums?.main || {}, under = routed('drums') || routed('sc808'), acts = [], lanes = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'RS'];
    const slices = (len, dens) => { const st = {}; for (let i = 0; i < len; i += 2) if (rnd() < dens) st[i] = { v: 0.65 + rnd() * 0.2, p: { slic: ri(0, 15) }, c: rnd() < 0.25 ? pick(['1:2', '2:2', '75%', '1:4']) : '100%', ...(rnd() < 0.12 ? { r: pick([2, 3, 4]) } : {}) }; return st; };
    'ABC'.split('').forEach((L, pat) => {
      lanes.forEach((ins, t) => {
        let st = {}; if (!under) { st = rowSteps(main[ins], ins === 'CH' || ins === 'OH' ? 0.5 : 0.75); if (L === 'C' && t !== 6) st = t ? {} : { 0: { v: 0.7 } }; if (L === 'B' && ins === 'SD') st[15] = { v: 0.45, r: 2, c: '2:2' }; } else if (L !== 'C' && (ins === 'LT' || ins === 'RS')) st = ins === 'RS' ? { 3: { v: 0.5 }, 10: { v: 0.6, c: '75%' }, ...(L === 'B' ? { 13: { v: 0.5 } } : {}) } : { 7: { v: 0.55, c: '1:2' }, 14: { v: 0.6, c: '2:2' } };
        acts.push(prog(id, 'write', [pat, t, { len: 16, steps: st }], t ? null : `pattern ${L}`));
      });
      acts.push(prog(id, 'write', [pat, 7, { len: L === 'B' ? 32 : 16, steps: L === 'C' ? { 0: { v: 0.6, l: 8, p: { slic: 0 } } } : slices(L === 'B' ? 32 : 16, under ? 0.45 : 0.7) }], 'the break, cut into slices and put back in another order'));
    });
    return acts;
  }
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  // ---------- where an effect can go ----------
  const colour = kind => E.order.filter(id => routed(id) && SoundRules.SOURCES.has(E.mods[id].kind) && !['Titan', 'Drums', 'SC808', 'Brick', 'Knuckle', 'Vellum'].includes(E.mods[id].kind) && !/^(acid|titan|crate)/.test(id) && mixEnd(id) && !E.order.some(x => E.mods[x].kind === kind));
  const breakable = () => E.order.filter(id => routed(id) && mixEnd(id) && (['Sampler', 'Brick', 'Drums'].includes(E.mods[id].kind) || colour('Smudge').includes(id)));
  const insert = (type, id, into, set, text) => { A.lastAdd = performance.now(); return [say(text), { do: 'insert', into, type, id, set, why: Catalog.get(type)?.desc }]; };
  const nm = id => E.mods[id]?.name || id;
  const PETRI = { calm: { algo: ['MOSAIC', 'HAZE', 'GLIDE', 'STRUM'], room: ['HALL', 'AMBIENT', 'DARK'] }, busy: { algo: ['SEQ', 'BLOCKS', 'INTERRUPT', 'ARP', 'PATTERN', 'WARP', 'MOSAIC'], room: ['DARK', 'HALL'] } };
  const petriSet = () => { const c = PETRI[soft() ? 'calm' : 'busy']; return { algo: pick(c.algo), vari: pick(['A', 'B', 'C', 'D']), act: 0.35 + rnd() * 0.3, rep: 0.3 + rnd() * 0.3, time: pick(['1/8', '1/8.', '1/4', '1/2']), room: pick(c.room), space: soft() ? 0.45 : 0.25, cut: 0.62, mix: 0.38 + rnd() * 0.12 }; };
  const duskSet = () => ({ wmode: pick(['REVERB', 'DELAY', 'SLIP']), wtime: 0.4 + rnd() * 0.3, wmod: 0.3 + rnd() * 0.3, lmode: pick(['ENV', 'TAPE', 'STRETCH']), lmod: 0.75, llen: 0.4 + rnd() * 0.3, clk: pick(['16k', '18k', '24k', '32k']), tone: 0.55, mix: 0.4 });
  const smudgeSet = () => soft() ? { a: pick(['CASSETTE', 'VINYL SIM', 'LO-FI']), a1: 0.35, a2: 0.2, a3: 0.25, b: pick(['TAPE ECHO', 'REVERB', 'CHORUS']), b1: 0.4, b2: 0.3, b3: 0.25, mix: 0.7 } : { a: pick(['VINYL SIM', 'FILTER+DRV', 'LO-FI', 'COMPRESSOR']), a1: 0.45, a2: 0.2, a3: 0.3, b: pick(['TAPE ECHO', 'SYNC DELAY', 'SLICER']), b1: 0.4, b2: 0.3, b3: 0.2, mix: 0.75 };

  const seqVoice = (kind, id, seq, patch, role, text) => { // one of the keyboard voices with a sequencer of its own
    const p = prof(), l = role === 'bass' ? bassLine(p) : melody(p); seq = E.newId('seq', new Set(ai.CORE_IDS));
    return started(kind, id, text, [{ do: 'add', type: 'StepSeq', id: seq, why: `a sequencer for ${kind}` }, ...patch(id, p, role), P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, `${id}.NOTE`, 'its notes'), ...key(seq), K(seq, 'oct', role === 'bass' ? 2 : 3), K(seq, 'gate', 0.6), K(seq, 'len', l.len || 16), { do: 'pattern', mod: seq, pat: 'A', ...l, why: `a line for it: ${l.idea}` }, ...(A.songForm ? [] : ai.songify(seq, l, songy()))], 0.42, 0.3);
  };

  // ---------- the moves ----------
  Object.assign(MOVES, {
    'add FM groovebox': { fx: { novelty: 1.2, energy: 0.3, motion: 0.4 }, ok: () => addOk('fathom'), make: () => {
      const kit = fathomKit();
      return started('Fathom', 'fathom', `Adding Fathom, a four-track FM groovebox, with the ${kit} set of sounds. Its tracks have their own lengths and conditions, so the parts keep shifting against each other.`,
        [K('fathom', 'kit', kit, 'the four sounds'), ...key('fathom'), ...fathomSong('fathom', kit), clk('fathom'), K('fathom', 'bright', 0.35 + tr('aggression') * 0.25, 'FM amount by the mood'), K('fathom', 'dfb', 0.4)], 0.44, 0.15); } },
    'groovebox pattern': { fx: { novelty: 0.7, energy: 0.2 }, ok: () => boxes().length > 0, make: () => { const id = pick(boxes()), m = E.mods[id], o = [0, 1, 2, 3].filter(i => i !== m.cur && m.has(i)); return o.length ? [prog(id, 'queue', [pick(o)], `${m.name} moves to another pattern at the next bar`)] : []; } },
    'groovebox rewrite': { fx: { novelty: 0.9 }, ok: () => routed('fathom'), make: () => { const m = E.mods.fathom, t = ri(0, 3), part = PART[m.tr[t].name] || 'arp'; return [prog('fathom', 'write', [m.cur, t, fathomPart(part, prof(), 'ABC'[m.cur] || 'A')], `a new ${part} part on track ${t + 1}`)]; } },
    'groovebox sound': { fx: { novelty: 0.8 }, ok: () => routed('fathom'), make: () => { const m = E.mods.fathom, t = ri(0, 3), part = PART[m.tr[t].name], alt = Object.keys(PART).filter(n => n !== m.tr[t].name && PART[n] === part); const n = pick(alt.length ? alt : ['PLUCK', 'KEYS']); return [prog('fathom', 'load', [t, n], `track ${t + 1} changes to the ${n.toLowerCase()} sound`)]; } },
    'groovebox filter': { fx: { bright: 0.2, motion: 0.5 }, ok: () => boxes().length > 0, make: () => { const id = pick(boxes()), n = E.mods[id].params.cut.n; return [K(id, 'cut', n < 0.42 || n > 0.58 ? 0.5 : pick([0.3, 0.36, 0.62]), 'one filter over every track', 2500)]; } },
    'groovebox track mute': { fx: { novelty: 0.4, energy: -0.2 }, ok: () => boxes().length > 0, make: () => { const id = pick(boxes()), m = E.mods[id], on = m.tr.map((T, i) => i).filter(i => !m.tr[i].mute), off = m.tr.map((T, i) => i).filter(i => m.tr[i].mute && !(id === 'fathom' && resting.has(i))); const back = off.length && rnd() < 0.6; if (!back && on.length < 2) return []; const t = pick(back ? off : on); return [prog(id, 'mute', [t, !back], back ? `track ${t + 1} comes back` : `track ${t + 1} drops out`)]; } },
    'add sample groovebox': { fx: { novelty: 1.1, energy: 0.5 }, ok: () => addOk('brick'), make: () => {
      const under = routed('drums') || routed('sc808'), g = prof().genre || '';
      return started('Brick', 'brick', `Adding Brick, an eight-track sample groovebox: ${under ? 'a chopped break and some percussion around the main drums' : 'the drums, with a chopped break behind them'}.`,
        [K('brick', 'kit', brickKit()), K('brick', 'brk', /jungle|dnb|drum/.test(g) ? 'BREAK_JUNGLE' : /latin|afro/.test(g) ? 'BREAK_LATIN' : soft() ? 'BREAK_HALF' : pick(['BREAK_FUNK', 'BREAK_BOOMBAP', 'BREAK_SHUFFLE'])), ...brickSong('brick'), clk('brick'), K('brick', 'comp', 0.3 + tr('aggression') * 0.3), K('brick', 'cut', soft() ? 0.4 : 0.5)], under ? 0.34 : 0.55, 0.1); } },
    'break reshuffle': { fx: { novelty: 0.8, chaos: 0.3 }, ok: () => routed('brick'), make: () => { const st = {}; for (let i = 0; i < 16; i += 2) if (rnd() < 0.6) st[i] = { v: 0.75, p: { slic: ri(0, 15), ...(rnd() < 0.15 ? { play: 'REV' } : {}) }, ...(rnd() < 0.15 ? { r: pick([2, 4]) } : {}) }; return [prog('brick', 'write', [E.mods.brick.cur, 7, { len: 16, steps: st }], 'the slices of the break in a new order')]; } },
    'add percussion synth': { fx: { novelty: 1.1, energy: 0.4 }, ok: () => addOk('knuckle'), make: () => {
      const h = hard();
      return started('Knuckle', 'knuckle', 'Adding Knuckle, an analog percussion synth: eight steps of pitch and velocity, each hit bending down as it lands.',
        [...key('knuckle'), K('knuckle', 'f1', 0.2 + rnd() * 0.18), K('knuckle', 'f2', 0.25 + rnd() * 0.2), K('knuckle', 'fm', clamp(0.1 + tr('chaos', 0.3) * 0.3)), K('knuckle', 'noise', 0.08 + rnd() * 0.15), K('knuckle', 'cut', h ? 0.52 : 0.42), K('knuckle', 'res', 0.2 + rnd() * 0.25), K('knuckle', 'adec', soft() ? 0.5 : 0.36), K('knuckle', 'drive', h ? 0.4 : 0.15), K('knuckle', 'div', pick(['1/16', '1/16', '1/8'])),
          prog('knuckle', 'setSteps', [knuckleSteps()], 'eight steps, some of them silent'), clk('knuckle')], 0.36, 0.15); } },
    'percussion steps': { fx: { novelty: 0.7 }, ok: () => routed('knuckle'), make: () => [prog('knuckle', 'setSteps', [knuckleSteps()], 'a new eight-step pattern of pitch and velocity')] },
    'percussion decay': { fx: { motion: 0.4, energy: 0.2 }, ok: () => routed('knuckle'), make: () => [nudge('knuckle', 'adec', (rnd() - 0.5) * 0.3, 'the hits get longer or shorter', 3000), nudge('knuckle', 'cut', (rnd() - 0.5) * 0.2, null, 3000)] },
    'add subharmonic synth': { fx: { novelty: 1.1, motion: 0.5 }, ok: () => addOk('undertow'), make: () => {
      const r = pick([[3, 4, 5, 16], [3, 8, 5, 12], [2, 3, 7, 16], [4, 6, 5, 8]]);
      return started('Undertow', 'undertow', `Adding Undertow, a subharmonic synth: six oscillators in whole-number divisions, played by rhythms of every ${r[0]}, ${r[1]} and ${r[2]} steps that only line up now and then.`,
        [...key('undertow'), ...r.map((n, i) => K('undertow', 'r' + (i + 1), String(n), i ? null : `rhythm one plays every ${n} steps`)), K('undertow', 'g1', 'SEQ 1'), K('undertow', 'g2', 'SEQ 2'), K('undertow', 'g3', pick(['BOTH', 'OFF', 'SEQ 1'])), K('undertow', 'g4', 'OFF'), K('undertow', 's11', pick(['2', '3'])), K('undertow', 's12', pick(['4', '5', '6'])), K('undertow', 's21', '2'), K('undertow', 's22', pick(['3', '4'])),
          prog('undertow', 'setSeq', [subSeq()], 'two four-step sequences'), K('undertow', 'cut', 0.4 + tr('aggression') * 0.12), K('undertow', 'res', 0.25), K('undertow', 'adec', soft() ? 0.6 : 0.42), clk('undertow')], 0.4, 0.25); } },
    'subharmonic divisions': { fx: { novelty: 0.8 }, ok: () => routed('undertow'), make: () => [K('undertow', pick(['s11', 's12', 's21', 's22']), String(pick([2, 3, 4, 5, 6, 8])), 'another division of the main note, so the chord underneath changes')] },
    'subharmonic rhythm': { fx: { novelty: 0.7, motion: 0.3 }, ok: () => routed('undertow'), make: () => [K('undertow', pick(['r1', 'r2', 'r3']), String(pick([2, 3, 4, 5, 6, 7])), 'one of the rhythms gets another length'), ...(rnd() < 0.5 ? [prog('undertow', 'setSeq', [subSeq()], 'and the two short sequences change')] : [])] },
    'add drone organism': { fx: { novelty: 1.1, motion: 0.6, energy: -0.1 }, ok: () => addOk('murmur'), make: () => started('Murmur', 'murmur', 'Adding Murmur, an eight-voice drone: the voices lean on each other in pairs, follow the song\'s chords and swell in and out of a double delay.',
      [...key('murmur'), K('murmur', 'play', 'SONG', 'it brings its voices in with the chords'), K('murmur', 'h1', 0.35 + rnd() * 0.2), K('murmur', 'h2', 0.15 + rnd() * 0.2), ...[1, 2, 3, 4].map(i => K('murmur', 'm' + i, clamp(0.08 + tr('chaos', 0.3) * 0.3 * rnd()))), K('murmur', 'tone', 0.45 + tr('aggression') * 0.12, 'dark, under the other parts'), K('murmur', 'dist', hard() ? 0.4 : 0.15), K('murmur', 'dmix', 0.35), clk('murmur')], 0.28, 0.35) },
    'drone tension': { fx: { chaos: 0.4, motion: 0.4 }, ok: () => routed('murmur'), make: () => { const i = ri(1, 4); return [nudge('murmur', 'm' + i, (rnd() - 0.4) * 0.35, 'one pair of voices presses harder on each other, or lets go', 4000), nudge('murmur', 'sh' + i, (rnd() - 0.5) * 0.2, null, 4000)]; } },
    'drone delay': { fx: { motion: 0.5 }, ok: () => routed('murmur'), make: () => [nudge('murmur', pick(['dt1', 'dt2']), (rnd() - 0.5) * 0.25, 'the delay time glides and drags the pitch with it', 5000), nudge('murmur', 'dfb', (rnd() - 0.5) * 0.15, null, 3000)] },
    'add hybrid synth': { fx: { novelty: 1.1 }, ok: () => addOk('oddling'), make: () => seqVoice('Oddling', 'oddling', null, oddPatch, !E.order.some(id => /titan|acid|crate/.test(id) && routed(id)) && rnd() < 0.4 ? 'bass' : 'lead', 'Adding Oddling, a small hybrid synth: a digital oscillator with twelve characters into a warm filter, with a cycling envelope on its timbre.') },
    'hybrid oscillator': { fx: { novelty: 0.9 }, ok: () => routed('oddling'), make: () => [K('oddling', 'type', pick(['BASIC', 'SUPER', 'WAVETBL', 'HARMO', 'KARPLUS', 'V.ANLG', 'SHAPER', 'FORMANT'].filter(x => x !== E.mods.oddling.params.type.choice)), 'the same notes on another oscillator')] },
    'hybrid spice': { fx: { novelty: 0.6, chaos: 0.4 }, ok: () => routed('oddling'), make: () => [K('oddling', 'arp', pick(['PATTERN', 'UP', 'OFF'].filter(x => x !== E.mods.oddling.params.arp.choice)), 'the arpeggiator breaks its notes up'), K('oddling', 'spice', rnd() * 0.5, 'a little variation on every pass')] },
    'hybrid matrix': { fx: { motion: 0.6 }, ok: () => routed('oddling'), make: () => [prog('oddling', 'setMatrix', [pick(['CYC ENV', 'LFO']), pick(['TIMBRE', 'WAVE', 'CUTOFF']), Math.round((rnd() * 0.7 - 0.25) * 100) / 100], 'another connection in the modulation matrix')] },
    'add morphing polysynth': { fx: { novelty: 1.1, motion: 0.3 }, ok: () => addOk('marrow'), make: () => {
      const comp = E.order.find(id => E.mods[id].kind === 'Comper' && routed(E.cablesFrom(id, 'NOTE')[0]?.to.mod)), p = prof();
      if (comp) return started('Marrow', 'marrow', 'Adding Marrow, an eight-voice wave-morphing polysynth, as a second colour on the chords.', [...marrowPatch('marrow', p, 'chords'), P(`${comp}.NOTE`, 'marrow.NOTE', 'it doubles the chord player')], 0.32, 0.35);
      return seqVoice('Marrow', 'marrow', null, marrowPatch, 'lead', 'Adding Marrow, a wave-morphing polysynth: two scanned wave lists, each bent by a mutant, into two filters.'); } },
    'mutant swap': { fx: { novelty: 0.9 }, ok: () => routed('marrow'), make: () => [K('marrow', pick(['mt1', 'mt2']), pick(['WAVESTACK', 'OSC SYNC', 'PW-ORIG', 'PW-SQUEEZE', 'HARMONIC', 'PHAZDIFF', 'OFF']), 'another mutant bends the wave'), nudge('marrow', 'md1', (rnd() - 0.5) * 0.3, null, 2000)] },
    'wave scan': { fx: { motion: 0.6, bright: 0.1 }, ok: () => routed('marrow'), make: () => [K('marrow', 'sc1', clamp(rnd() * 0.8), 'slowly through the wave list', 6000), nudge('marrow', 'morph', (rnd() - 0.5) * 0.5, 'and the second filter changes shape', 4000)] },
    'add pocket studio': { fx: { novelty: 1.1, chaos: 0.3 }, ok: () => addOk('satchel'), make: () => {
      const toy = soft() ? 'TOMBOLA' : pick(['TOMBOLA', 'ENDLESS', 'ENDLESS']), line = (melody(prof()).notes || []).slice(0, 16).map(d => d == null ? null : fold(d));
      return started('Satchel', 'satchel', `Adding Satchel, a pocket studio: ${toy === 'TOMBOLA' ? 'notes tumble inside a spinning cage and sound when they hit a wall' : 'an endless sequencer plays a line on its synth'}, and its tape can loop what it plays.`,
        [...satchelPatch('satchel', prof(), 'lead'), ...key('satchel'), K('satchel', 'toy', toy), K('satchel', 'trate', toy === 'TOMBOLA' ? '1/8' : pick(['1/8', '1/16'])), K('satchel', 'spin', 0.2 + rnd() * 0.3), prog('satchel', 'line', [line], toy === 'ENDLESS' ? 'the line it repeats' : null), clk('satchel')], 0.36, 0.25); } },
    'pocket studio toy': { fx: { novelty: 0.6 }, ok: () => routed('satchel') && !E.findCable('satchel', 'NOTE'), make: () => [K('satchel', 'toy', pick(['TOMBOLA', 'ENDLESS'].filter(x => x !== E.mods.satchel.params.toy.choice)), 'the other way of playing itself'), prog('satchel', 'drop', [pick([0, 2, 4, 5])], 'one more note in the cage')] },
    'pocket studio tape': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => routed('satchel'), make: () => rnd() < 0.6 ? [prog('satchel', 'record', [ri(0, 1)], 'the next bars go onto a tape loop')] : [K('satchel', 'tape', pick(['×0.5', '×1', '×0.75', '×-1']), 'the tape runs at another speed')] },
    'pocket studio engine': { fx: { novelty: 0.9 }, ok: () => routed('satchel'), make: () => [K('satchel', 'eng', pick(['SWARM', 'STRING', 'PULSE', 'PHASE', 'VOLT', 'REED'].filter(x => x !== E.mods.satchel.params.eng.choice)), 'another synth engine for the same notes')] },
    'add grain pedal': { fx: { novelty: 1, motion: 0.6, chaos: 0.3 }, ok: () => canAdd() && !E.mods.petri && colour('Petri').length > 0, make: () => { const s = pick(colour('Petri')), o = petriSet(); return insert('Petri', 'petri', s, o, `Adding Petri on ${nm(s)}: a granular looper that picks up what is played and grows ${soft() ? 'a cloud' : 'new patterns'} from it (${o.algo.toLowerCase()}).`); } },
    'grain culture': { fx: { novelty: 0.8, chaos: 0.3 }, ok: () => fxOn('petri'), make: () => { const o = petriSet(); return [K('petri', 'algo', o.algo, 'the grains are arranged another way'), K('petri', 'vari', o.vari), K('petri', 'act', o.act)]; } },
    'grain hold': { fx: { motion: 0.5, novelty: 0.4 }, ok: () => fxOn('petri'), make: () => [K('petri', 'hold', E.mods.petri.params.hold.choice === 'ON' ? 'OFF' : 'ON', 'holds on to what it has, or lets go')] },
    'add slow clock pedal': { fx: { novelty: 1, motion: 0.5, bright: -0.2 }, ok: () => canAdd() && !E.mods.dusk && colour('Dusk').length > 0, make: () => { const s = pick(colour('Dusk')), o = duskSet(); return insert('Dusk', 'dusk', s, o, `Adding Dusk on ${nm(s)}: a ${o.wmode.toLowerCase()} and a micro-looper on one slow clock, for a soft, worn halo.`); } },
    'clock drop': { fx: { motion: 0.6, bright: -0.3 }, ok: () => fxOn('dusk'), make: () => [K('dusk', 'clk', pick(['12k', '16k', '24k', '32k'].filter(x => x !== E.mods.dusk.params.clk.choice)), 'the whole pedal drops or climbs to another speed')] },
    'micro loop': { fx: { novelty: 0.7 }, ok: () => fxOn('dusk'), make: () => [K('dusk', 'lon', E.mods.dusk.params.lon.choice === 'LOOP' ? 'LISTEN' : 'LOOP', 'catches the last moment, or goes back to listening'), K('dusk', 'llev', 0.5)] },
    'add performance effects': { fx: { novelty: 0.9, energy: 0.2 }, ok: () => canAdd() && !E.mods.smudge && breakable().length > 0, make: () => { const s = pick(breakable()), o = smudgeSet(); return insert('Smudge', 'smudge', s, o, `Adding Smudge on ${nm(s)}: two sampler-style effects in a row (${o.a.toLowerCase()} into ${o.b.toLowerCase()}) and pads that can grab the last bar.`); } },
    'skip back': { fx: { novelty: 0.7, chaos: 0.3 }, ok: () => fxOn('smudge'), make: () => { const m = E.mods.smudge, on = m.pads.findIndex(p => p.on); if (on >= 0) return [prog('smudge', 'press', [on, false], 'the loop stops')]; const i = ri(0, 7); return [prog('smudge', 'grab', [i], 'grabs the bar that just went by and loops it'), ...(rnd() < 0.35 ? [prog('smudge', 'speed', [i, pick([-1, 0.5])], 'played another way')] : [])]; } },
    'performance effect': { fx: { novelty: 0.8 }, ok: () => fxOn('smudge'), make: () => { const o = smudgeSet(); return [K('smudge', 'a', o.a, 'another first effect'), K('smudge', 'a1', o.a1), K('smudge', 'b', o.b, 'and another second one'), K('smudge', 'b1', o.b1)]; } }
  });
  const boxes = () => ['fathom', 'brick'].filter(routed), fxOn = id => isFx(id) && routed(id);
  const knuckleSteps = () => { const d = pick([[0, 0, 12, 0, 7, 0, 3, -5], [0, 12, 0, 5, 0, 0, 7, 12], [0, 0, 0, 7, 0, 3, 0, 10]]), v = pick([[1, 0, 0.6, 0.3, 0.8, 0, 0.5, 0.4], [0.9, 0.4, 0, 0.7, 0, 0.6, 0.3, 0], [1, 0.3, 0.5, 0, 0.8, 0.3, 0, 0.6]]); return d.map((p, i) => ({ p, v: v[i] })); };
  const subSeq = () => [pick([[0, 2, 4, 2], [0, 0, 4, 7], [0, -3, 2, 4]]), pick([[0, 4, 2, 0], [0, 2, 0, -3], [4, 0, 2, 0]])];

  // ---------- Totentanz ----------
  // one bar for the guitar: chugs around the lowest string, with an open chord or two that leave it
  const riffLine = () => { const s = pick(['x.xX..x.x.xX.xx.', 'X..xx.x.X..xx.xx', 'x.x.X...x.xx..X.', 'xx.xx.X.xx.x..X.', 'X.....xxX...x.x.']), away = pick([[1, 0, 3], [0, -2, 1], [3, 1, 0], [0, 4, 1]]); let n = 0; return [s, [...s].map(c => c === 'X' ? away[n++ % 3] : 0)]; };
  const throatLine = () => pick(['......x.......X.', 'X...........x...', '..........x.x...', '....X...........', '......x...x.....']);
  const scrapLine = () => pick(['....X.......X..x', '....X..x....X...', '......x.....X...', '..x...X...x...X.']);
  // the kick stays off the floor when the rack already has drums, and the riff when it has a bass line of its own
  const crowded = () => [...(routed('drums') || routed('sc808') || routed('brick') ? ['KICK'] : []), ...(['titan', 'acid'].some(routed) && rnd() < 0.5 ? ['RIFF'] : [])];
  Object.assign(MOVES, {
    'add riot machine': { fx: { novelty: 1.2, energy: 0.8, chaos: 0.3 }, ok: () => addOk('totentanz') && !soft(), make: () => {
      const off = crowded(), h = hard(), ag = tr('aggression'), [s, deg] = riffLine();
      return started('Totentanz', 'totentanz', `Adding Totentanz, a riot machine from a Cyberpunk club: ${off.includes('KICK') ? 'its guitar, scrap metal and throat over the drums that are already here' : 'a piledriver kick, a down-tuned guitar, scrap metal and a growling throat'}, all through one overdriven PA.`,
        [...key('totentanz'), K('totentanz', 'groove', pick(['PIT', 'MARCH', 'MACHINE', ...(h ? ['BLAST'] : ['CRAWL'])]), 'who is on the floor'), prog('totentanz', 'write', ['RIFF', s, deg], 'a riff around the lowest string'), ...off.map(l => prog('totentanz', 'dance', [l, false], `the ${l.toLowerCase()} sits out: the rack already has one`)),
          K('totentanz', 'danc', songy() ? '3' : '4'), K('totentanz', 'gain', clamp(0.35 + ag * 0.4)), K('totentanz', 'pa', clamp(0.25 + ag * 0.3), 'the PA is pushed'), K('totentanz', 'riot', clamp(0.1 + ag * 0.35)), K('totentanz', 'cab', 0.55 + rnd() * 0.12, 'the cabinet keeps the top end dark'), clk('totentanz')], off.length ? 0.38 : 0.52, 0.08); } },
    'riot riff': { fx: { novelty: 0.8 }, ok: () => routed('totentanz'), make: () => [prog('totentanz', 'write', ['RIFF', ...riffLine()], 'another riff on the low string')] },
    'riot voices': { fx: { novelty: 0.6, chaos: 0.2 }, ok: () => routed('totentanz'), make: () => [prog('totentanz', 'write', ['THROAT', throatLine()], 'the throat growls somewhere else in the bar'), K('totentanz', 'vow', clamp(0.1 + rnd() * 0.6), null, 2000), ...(rnd() < 0.5 ? [prog('totentanz', 'write', ['SCRAP', scrapLine()], 'and the scrap metal falls differently')] : [])] },
    'riot level': { fx: { energy: 0.5, chaos: 0.4 }, ok: () => routed('totentanz'), make: () => { const n = E.mods.totentanz.params.riot.n; return [K('totentanz', 'riot', n > 0.45 ? 0.1 + rnd() * 0.15 : 0.5 + rnd() * 0.25, n > 0.45 ? 'the crowd calms down' : 'the crowd kicks off', 4000)]; } },
    'riot concrete': { fx: { motion: 0.4 }, ok: () => routed('totentanz'), make: () => [nudge('totentanz', 'conc', (rnd() - 0.5) * 0.3, 'closer to the speakers, or further back in the room', 4000), nudge('totentanz', 'cab', (rnd() - 0.6) * 0.2, null, 4000)] }
  });

  // ---------- registering ----------
  for (const w of [['add FM groovebox', 'Fathom'], ['add sample groovebox', 'Brick'], ['add percussion synth', 'Knuckle'], ['add subharmonic synth', 'Undertow'], ['add drone organism', 'Murmur'], ['add hybrid synth', 'Oddling'], ['add morphing polysynth', 'Marrow'], ['add pocket studio', 'Satchel'], ['add grain pedal', 'Petri'], ['add slow clock pedal', 'Dusk'], ['add performance effects', 'Smudge'], ['add riot machine', 'Totentanz']]) WILD.push(w);
  for (const k of ['Petri', 'Dusk', 'Smudge']) PROC.add(k);
  Object.assign(MODT, {
    Fathom: [['cut', 0.08, 0.2], ['bright', 0.1, 0.3]], Brick: [['cut', 0.08, 0.2]], Knuckle: [['cut', 0.12, 0.3], ['fm', 0.12, 0.35], ['adec', 0.1, 0.25]], Undertow: [['cut', 0.12, 0.3], ['res', 0.1, 0.25]], Murmur: [['tone', 0.1, 0.25], ['m1', 0.12, 0.3], ['m3', 0.12, 0.3]],
    Oddling: [['timb', 0.15, 0.4], ['wave', 0.2, 0.45], ['cut', 0.1, 0.25]], Marrow: [['sc1', 0.2, 0.45], ['md1', 0.15, 0.35], ['morph', 0.2, 0.45], ['cut', 0.08, 0.22]], Satchel: [['c1', 0.15, 0.4], ['c2', 0.15, 0.4], ['spin', 0.15, 0.3]],
    Petri: [['act', 0.15, 0.35], ['shape', 0.2, 0.4]], Dusk: [['wmod', 0.15, 0.35], ['tone', 0.1, 0.25]], Smudge: [['a1', 0.12, 0.3]],
    Totentanz: [['vow', 0.15, 0.4], ['cab', 0.08, 0.2], ['st', 0.1, 0.25]]
  });

  // ---------- when the song moves on ----------
  // pattern A for verses, the busy B for the big sections, the sparse C for intros and breaks
  const PAT = { chorus: 1, drop: 1, peak: 1, post: 1, build: 0, pre: 0, verse: 0, solo: 0, intro: 2, break: 2, bridge: 2, outro: 2 };
  function hwShift(role) {
    const i = PAT[role] ?? 0, acts = [], names = [];
    for (const id of boxes()) { const m = E.mods[id]; if ((m.next ?? m.cur) !== i && m.has(i)) { acts.push(prog(id, 'queue', [i], `pattern ${'ABC'[i]} for the ${role}`)); names.push(m.name); } }
    if (routed('knuckle')) { const lv = [0.3, 0.75, 0.5][i ? (i === 1 ? 1 : 0) : 2], p = E.mods.knuckle.params.adec; if (Math.abs(p.n - lv * 0.7) > 0.1) acts.push(K('knuckle', 'adec', clamp(lv * 0.7), `${i === 1 ? 'longer' : 'shorter'} hits for the ${role}`, 1500)); }
    if (routed('totentanz')) { // one dancer more or less with every step up or down
      const n = role === 'intro' || role === 'outro' ? 2 : [3, 4, 2][i], p = E.mods.totentanz.params; if (p.danc.choice !== n) acts.push(K('totentanz', 'danc', String(n), `${n} on the floor for the ${role}`)); if (i === 1 && p.short.choice === 'SHORT' && !E.findCable('totentanz', '@short')) acts.push(K('totentanz', 'short', 'OFF', 'the power is back'));
    }
    if (fxOn('petri') && E.mods.petri.params.hold.choice === 'ON' && i === 1) acts.push(K('petri', 'hold', 'OFF', 'lets go for the big section'));
    if (routed('murmur')) acts.push(K('murmur', 'h2', i === 1 ? 0.45 : 0.2, i === 1 ? 'all eight voices up for the big section' : 'the upper voices settle back', 4000));
    return acts.length ? [say(`${names.length ? names.join(' and ') + ` to pattern ${'ABC'[i]}` : 'The hardware voices follow'} for the ${role}.`), ...acts] : acts;
  }
  A.hwShift = hwShift;
  Object.assign(ai, { HWPATCH, hwSpec, hwShift, fathomSong, brickSong, petriSet, duskSet, smudgeSet, prog });
})();
