// aimoves.js: the moves the performer can make while playing, how it scores them, and the loop that picks one and learns.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const {
    E, clamp, rnd, pick, esc, ears, target, saveQ, drawSkills, FXK, isFx, kindIs, runAll, viewTarget, ri, wpick,
    compose, bassLine, melody, keyScale, keyRoot, sc808Follow, sc808Groove, K, P, L
  } = ai;

  // ======================= SOUND-SHAPING MOVES (the learning part) =======================
  // heard: patched into a mixer, directly or through a chain of effects
  const reachesMix = (id, d = 0) => d < 7 && E.cables.some(c => c.from.mod === id && c.to.port[0] !== '@' && (E.mods[c.to.mod]?.kind === 'Mixer' || (isFx(c.to.mod) && reachesMix(c.to.mod, d + 1))));
  const routed = id => reachesMix(id);
  const CUTKEY = { Analog: 'cutoff', Titan: 'cut', VCFQ: 'freq', Oddling: 'cut', Marrow: 'cut', Undertow: 'cut', LowPass: 'cut', MultiFilter: 'cut' };
  const voiceCut = () => E.order.filter(id => CUTKEY[E.mods[id].kind] && routed(id)).map(id => [id, CUTKEY[E.mods[id].kind]]);
  const activeSeqs = () => E.order.filter(id => kindIs(id, 'StepSeq') && E.cablesFrom(id, 'NOTE').length);
  const VOICE_KINDS = ['Analog', 'Titan', 'Chip', 'Bodies', 'VCFQ', 'Reel', 'Helix', 'Facet', 'Chameleon', 'Oddling', 'Marrow', 'Satchel'];
  const CORE_IDS = ['duet', 'seq1', 'seq2', 'ent', 'drums', 'acid', 'lead', 'geiger', 'titan', 'chip', 'bodies', 'slope', 'fold', 'vcfq', 'contour', 'swarm', 'work', 'grains', 'marbles', 'tools', 'reel', 'lpg', 'crate', 'keys', 'comp', 'horn', 'brk', 'tex', 'tex2', 'fxs', 'reel2', 'helix', 'weave', 'arpv', 'arpv2', 'terrain', 'facet', 'sc808', 'lattice', 'spools', 'cipher', 'glacier', 'tumbler', 'scribe', 'mantle', 'cham', 'cubit', 'strata', 'rico', 'flo', 'stride', 'treadle', 'climb', 'lens', 'tangle', 'kiln', 'scrawl', 'dial', 'vellum', 'bounce', 'palm', 'fathom', 'brick', 'knuckle', 'undertow', 'murmur', 'oddling', 'marrow', 'satchel', 'petri', 'dusk', 'smudge', 'totentanz', 'molt', 'alm', 'augur', 'nerve', 'bittern', 'tide', 'hfast', 'yard', 'tab', 'whet', 'sieve', 'cdj'];

  // ----- pattern variations and songs -----
  // B: a development of A, C: a stripped-back version, D: a fill. Each picks one of several ways to do it.
  function variation(notes, kind) {
    let n = notes.slice(); const rats = Array(16).fill(1), probs = Array(16).fill(1);
    const hits = n.map((v, i) => v == null ? -1 : i).filter(i => i >= 0), last = hits.length ? n[hits[hits.length - 1]] : 0;
    let why;
    if (kind === 'B') {
      const how = pick(['answer', 'invert', 'shift', 'octave', 'rotate', 'swap', 'echo']);
      if (how === 'answer') { let v = n.slice(0, 8).filter(x => x != null).pop() ?? 0; for (let i = 8; i < 16; i++) if (n[i] != null) { v += pick([-2, -1, 1, 2, 3, -3]); n[i] = v; } why = 'same question, new answer in the second half'; }
      else if (how === 'invert') { const piv = n[hits[0]] ?? 0; n = n.map(v => v == null ? null : 2 * piv - v); why = 'the line turned upside down'; }
      else if (how === 'shift') { const t = pick([-3, -2, 2, 3, 4]); n = n.map((v, i) => v == null || i < 8 ? v : v + t); why = `second half moved ${t > 0 ? 'up' : 'down'} ${Math.abs(t)} steps`; }
      else if (how === 'octave') { n = n.map(v => v != null && rnd() < 0.3 ? v + (v > 4 ? -7 : 7) : v); why = 'some notes jump octaves'; }
      else if (how === 'rotate') { const r = pick([1, 2, 3, 5, 6]); n = notes.map((_, i) => notes[(i + 16 - r) % 16]); why = `the whole line pushed ${r} step${r > 1 ? 's' : ''} later`; }
      else if (how === 'echo') { const k = pick([3, 4, 6]); n = n.map((v, i) => v != null ? v : (i >= k && notes[i - k] != null && rnd() < 0.5 ? notes[i - k] + pick([0, 0, 2, -2]) : null)); why = `ghostly echoes ${k} steps behind`; }
      else { for (let k = 0, c = ri(2, 4); k < c; k++) { const j = ri(0, 15); n[j] = rnd() < 0.3 ? null : (n[j] ?? last ?? 0) + pick([-2, -1, 1, 2, 3]); } why = 'a few notes swapped'; }
      if (rnd() < 0.4) rats[pick([7, 15])] = 2;
    }
    if (kind === 'C') {
      const mode = pick(['beats', 'alternate', 'skeleton', 'long']);
      n = n.map((v, i) => v == null ? null : mode === 'beats' ? (i % 4 === 0 ? v : null) : mode === 'alternate' ? (hits.indexOf(i) % 2 === 0 ? v : null) : mode === 'skeleton' ? ([hits[0], hits.find(h => h >= 8), hits[hits.length - 1]].includes(i) ? v : null) : (i < 8 ? v : null));
      if (n.filter(v => v != null).length < 2) { n = notes.map((v, i) => hits.indexOf(i) % 2 === 0 ? v : null); why = null; }
      if (!n.some(v => v != null)) n[0] = notes[hits[0]] ?? 0;
      why = why === null ? 'every other note' : { beats: 'only the notes on the beat', alternate: 'every other note', skeleton: 'just the bones of the line', long: 'first half only, then space' }[mode];
    }
    if (kind === 'D') {
      const how = pick(['run up', 'run down', 'roll', 'stutter']);
      for (let i = 12; i < 16; i++) {
        if (how === 'run up') n[i] = (last ?? 0) + (i - 11);
        else if (how === 'run down') n[i] = (last ?? 0) - (i - 11);
        else if (how === 'roll') { if (n[i] == null) n[i] = pick([0, 2, 4, 7]); rats[i] = pick([2, 3, 4]); }
        else { n[i] = n[12] ?? last ?? 0; rats[i] = i % 2 ? 3 : 1; }
      }
      for (let i = 0; i < 12; i++) if (n[i] != null && rnd() < 0.3) probs[i] = 0.6;
      why = how;
    }
    n = n.map(v => v == null ? null : clamp(Math.round(v), -7, 14));
    return { notes: n, ratchets: rats, probs, why };
  }
  // Write patterns B (variation), C (sparse) and D (fill) from A, then chain them into a song
  function songify(seq, base, songOn, why) {
    const acts = [];
    for (const k of ['B', 'C', 'D']) { const v = variation(base.notes, k); acts.push({ do: 'pattern', mod: seq, pat: k, ...v, accents: base.accents || [], slides: k === 'C' ? [] : base.slides || [], why: { B: 'variation', C: 'breakdown', D: 'fill' }[k] + ': ' + v.why }); }
    acts.push({ do: 'song', mod: seq, chain: pick([[['A', 4], ['B', 4], ['A', 4], ['C', 2], ['D', 1], ['B', 4], ['C', 2]], [['C', 2], ['A', 4], ['B', 2], ['A', 2], ['D', 1], ['B', 4]], [['A', 2], ['B', 2], ['A', 2], ['D', 1], ['C', 4], ['B', 4], ['D', 1]], [['A', 8], ['C', 4], ['B', 8], ['D', 1]], [['B', 4], ['A', 4], ['C', 2], ['A', 2], ['B', 2], ['D', 1]]]), on: songOn, why: songOn ? 'arrange the patterns into a song' : 'song written, I will switch patterns by hand during the set' });
    return acts;
  }
  const LAYERS = {
    acid: ['Analog:LADDER', 'Reel', 'Chip', 'Analog:SCREAM', 'Titan', 'Bodies'], dubstep: ['Chip', 'Analog:SCREAM', 'Reel', 'Titan', 'Analog:ODYSSEY'], dnb: ['Analog:JOVE', 'Reel', 'Chip', 'Titan', 'Bodies'],
    ambient: ['Reel', 'Analog:JOVE', 'Bodies', 'Analog:SEM', 'Reel', 'Helix'], chip: ['Chip', 'Analog:ODYSSEY', 'Reel'], noise: ['Analog:SCREAM', 'Titan', 'Reel', 'Bodies', 'Chip'],
    experimental: ['Bodies', 'Chip', 'Analog:PROPHECY', 'Reel', 'Titan', 'Helix', 'Facet'], default: ['Analog:PROPHECY', 'Bodies', 'Chip', 'Analog:SEM', 'Reel', 'Titan', 'Analog:ODYSSEY', 'Helix', 'Facet']
  };
  // ----- wildcards and every-source effects (Rae 2026-11-28, directives 1A and 1B) -----
  // [performer move that adds it, module kind]: the pool L.wildcards rotates through, least-used first
  const WILD = [['add envelope', 'Contour'], ['add lfo swarm', 'Swarm'], ['add grains', 'Grains'], ['add clock brain', 'Workout'], ['add random melody', 'Marbles'], ['add sample and hold', 'Toolbox'],
    ['add rhythm generator', 'Prime'], ['add complex oscillator', 'Helix'], ['add dual arpeggiator', 'Weave'], ['add tape keyboard', 'Reel'], ['add low-pass gate', 'LPG'], ['add 808 percussion', 'SC808'], ['add FM voice', 'Facet'], ['add matrix mixer', 'Lattice'], ['add tape loops', 'Spools'], ['add vocoder', 'Cipher'], ['add listener', 'Duet'], ['add time-stretch', 'Glacier'], ['add bit sequencer', 'Tumbler'], ['add gesture recorder', 'Scribe'], ['add drone', 'Mantle'], ['add macro oscillator', 'Chameleon'], ['add wave cube', 'Cubit'], ['add filter bank', 'Strata'], ['add bouncing ball', 'Ricochet'], ['add drummer', 'Flourish'], ['add stage sequencer', 'Stride'], ['add pattern filter', 'Treadle'], ['add slow climb', 'Climb'], ['add scope', 'Lens'], ['add chaos synth', 'Tangle'], ['add warm filter', 'Kiln'], ['add typed rhythm', 'Scrawl'], ['add chord clock', 'Dial'], ['add snare voice', 'Vellum'], ['bounce a part', 'Bounce'], ['add touch pads', 'Palm'], ['add animated filter', 'Molt'], ['add slow almanac', 'Almanac'], ['add chord oracle', 'Augur'], ['add nervous randoms', 'Nerve'], ['add reed duet', 'Bittern'], ['add gesture reader', 'Tidemark'], ['add hold echo', 'Holdfast'], ['add path switcher', 'Switchyard'], ['add pulsing tableau', 'Tableau'], ['add tuned combs', 'Whetstone'], ['add wavetable filter', 'Sieve'], ['add cdj decks', 'CDJ']];
  let wildUse = {}; try { wildUse = JSON.parse(localStorage.getItem('patchmind.wild') || '{}'); } catch (e) { /* no storage */ }
  A.wildUse = () => wildUse;
  // modules whose output is already processing: they do not need an effect of their own on the way to the mixer
  const PROC = new Set([...FXK, 'Twin', 'Grains', 'Mixer', 'Monitor', 'Lattice', 'Spools', 'Glacier', 'Cipher', 'Strata', 'Treadle', 'Kiln', 'Molt', 'CDJ', 'Holdfast', 'Switchyard', 'Whetstone', 'Sieve']);
  // a "fullness" effect for one source, picked for its role, weighted by the genre and away from types the rack already has
  // Scrawl: four typed drum lanes. A back beat or clave up front, ghost notes, and one Euclidean lane of another length
  // that drifts against the bar. No hats by default (the drum machine has its own, and Rae keeps the highs down).
  function scrawlOn(p) {
    const g = p.genre || '', calm = (p.tr?.calm ?? 0.4) > 0.55, P5 = Scrawl.PRESETS;
    const one = /house|disco|techno/.test(g) ? P5.back : /dnb|jungle|break|trap|hiphop/.test(g) ? P5.break : /dub|reggae/.test(g) ? P5.dub : calm ? P5.sparse : pick([P5.back, P5.clave, P5.tresillo + P5.tresillo]);
    const two = pick([P5.ghosts, P5.shuffle, P5.offhat.replace(/x/g, 'o')]), three = pick(['e(3,8)', 'e(5,16,2)', 'e(3,7)', 'e(5,12,1)', P5.clave]), four = calm ? '' : pick(['e(2,5)', 'e(3,10,3)', P5.roll, '']);
    const port = freeIn('drums.TRIG') ? 'TRIG' : 'TRIG2';
    const lanes = [one, two, three, four];
    const kit = [/house|disco/.test(g) ? 'CP' : 'SD', 'SD', pick(['RS', 'LT', 'RS']), pick(['LT', 'HT'])];
    return [{ do: 'say', text: `Adding Scrawl and typing a rhythm into it: ${kit[0] === 'CP' ? 'claps' : 'snares'} on the back beat, ghost notes, and ${/e\(3,7\)|e\(5,12/.test(three) ? 'a lane of a different length that drifts against the bar' : 'a Euclidean rim pattern'}.` },
      { do: 'add', type: 'Scrawl', id: 'scrawl', why: 'a rhythm written as text' },
      ...kit.map((d, i) => K('scrawl', 'd' + (i + 1), d)), K('scrawl', 'ghost', calm ? 0.35 : 0.55), K('scrawl', 'chance', calm ? 0.8 : 0.95),
      ...lanes.map((t, i) => ({ do: 'type', mod: 'scrawl', lane: i, text: t, why: ['the main hits', 'ghost notes in between', 'a pattern that cuts across', 'the odd one out'][i] })),
      P('clock.CLK', 'scrawl.CLK', 'follows the master clock'), P('scrawl.ALL', 'drums.' + port, 'all four lanes play the drum machine')];
  }
  // Dial: a chord clock that leads the rack's harmony. A progression in the key, shapes that suit the genre; if nothing
  // plays chords yet, an electric piano or organ (through an effect) plays Dial's chords; Comper and sequencers that
  // follow the song follow Dial.
  // Augur: a chord loop that sometimes draws a new chord. Lock and Colour come from the mood: calm sets lock it tight and
  // plain, restless or jazzy ones let it wander and borrow. It leads the harmony like Dial, plays a keys sound, and its
  // CHANGE trigger can flick the comp's style so a new chord also sounds new.
  function augurOn(p) {
    const g = p.genre || '', calm = p.tr?.calm ?? 0.4, chaos = p.tr?.chaos ?? 0.3, jazzy = /jazz|lofi|hiphop|soul|neo|house|boc/.test(g), airy = /ambient|saw2|hecker|drone/.test(g);
    const lock = clamp(0.92 - chaos * 0.25 - (jazzy ? 0.05 : 0) + calm * 0.05, 0.6, 0.97), colour = clamp((jazzy ? 0.5 : airy ? 0.3 : 0.2) + chaos * 0.25 + (rnd() - 0.5) * 0.15, 0.05, 0.85);
    const len = pick(['4', '4', '6', '8', '8', '12']), word = colour < 0.2 ? 'plain' : colour < 0.45 ? 'rich' : colour < 0.8 ? 'borrowed' : 'strange';
    const acts = [{ do: 'say', text: `Adding Augur, a chord oracle: a loop of ${len} ${word} chords that holds about ${Math.round(lock * 100)}% of the time, and draws a new chord for a slot the rest. It leads the harmony while no song is running.` },
      { do: 'add', type: 'Augur', id: 'augur', why: 'chords that keep their shape but change their mind now and then' },
      K('augur', 'root', keyRoot(p)), K('augur', 'scale', keyScale(p)), K('augur', 'oct', '3'), K('augur', 'len', len), K('augur', 'every', calm > 0.55 || airy ? '2 BARS' : pick(['1 BAR', '2 BARS'])),
      K('augur', 'lock', lock, 'how often a chord stays'), K('augur', 'colour', colour, `${word} chords`), K('augur', 'mode', 'LEAD'), P('clock.CLK', 'augur.CLK', 'a chord on the bar')];
    const taken = new Set([...CORE_IDS, ...E.order]), id = E.newId('akeys', taken), bank = airy ? pick(['ORGAN', 'EPIANO']) : jazzy ? 'EPIANO' : pick(['EPIANO', 'PIANO', 'ORGAN']);
    acts.push({ do: 'add', type: 'Sampler', id, model: bank, why: 'something to play the chords' }, K(id, 'bank', bank), K(id, 'hold', 'GATE'), K(id, 'att', airy ? 0.2 : 0.03), K(id, 'rel', 0.5), K(id, 'tone', 0.68, 'kept warm'),
      P('augur.NOTE', id + '.NOTE', 'Augur plays its chords'), { do: 'route', mod: id, level: 0.34, send: 0.3 },
      { do: 'insert', into: id, type: 'Ensemble', set: { mode: 'ENSEMBLE', depth: 0.45, mix: 0.4 }, why: 'a little width on the chords' });
    return acts;
  }
  A.augurOn = augurOn;
  function dialOn(p) {
    const g = p.genre || '', calm = (p.tr?.calm ?? 0.4) > 0.55, sc = keyScale(p), degs = Theory.progressionFor('verse', sc).slice(0, 8);
    const jazzy = /jazz|lofi|hiphop|soul|neo|house|boc/.test(g), airy = /ambient|saw2|hecker|drone/.test(g) || calm;
    const shape = i => airy ? pick(['SUS2', 'ADD9', 'TRIAD', 'SUS2']) : jazzy ? pick(['7TH', '7TH', 'ADD9', '6TH']) : i === degs.length - 1 && rnd() < 0.5 ? 'SUS4' : pick(['TRIAD', 'TRIAD', '7TH', 'ADD9']);
    const prog = degs.map((d, i) => ({ deg: d, shape: shape(i) }));
    const acts = [{ do: 'say', text: `Adding Dial, a chord clock: a ${prog.length}-chord progression in the key, voiced on four voices that move as little as they can. It leads the harmony, so the parts that follow the song follow it.` },
      { do: 'add', type: 'Dial', id: 'dial', why: 'a chord progression you can see' },
      K('dial', 'root', keyRoot(p)), K('dial', 'scale', sc), K('dial', 'oct', '3'), K('dial', 'every', calm ? '2 BARS' : pick(['1 BAR', '2 BARS'])), K('dial', 'mode', 'LEAD'), K('dial', 'lead', 'ON'),
      { do: 'chords', mod: 'dial', prog, why: 'a progression from the composer' }, P('clock.CLK', 'dial.CLK', 'the chords change on the bar')];
    if (!E.mods.comp) {
      const bank = airy ? pick(['ORGAN', 'EPIANO']) : jazzy ? 'EPIANO' : pick(['EPIANO', 'PIANO', 'ORGAN']), id = E.newId('dkeys');
      acts.push({ do: 'add', type: 'Sampler', id, model: bank, why: 'something to play the chords' }, K(id, 'bank', bank), K(id, 'hold', 'GATE'), K(id, 'att', airy ? 0.15 : 0.03), K(id, 'rel', 0.45), K(id, 'tone', 0.7, 'kept warm'),
        P('dial.NOTE', id + '.NOTE', 'Dial plays its chords'), { do: 'route', mod: id, level: 0.36, send: 0.3 },
        { do: 'insert', into: id, type: 'Ensemble', set: { mode: 'ENSEMBLE', depth: 0.45, mix: 0.4 }, why: 'a little width on the chords' });
    }
    return acts;
  }
  // Bounce: record a looping voice (its whole effect chain) onto tape, then remove the voice and its effects to free CPU.
  // Only voices played by a sequencer qualify, so the loop is a real part, and never the drums (they carry the song).
  const bounceSources = () => spoolsSources().filter(id => E.findCable(id, 'NOTE') && mixEnd(id) && !['drums', 'bounce'].includes(id) && !E.cables.some(c => c.to.mod === 'bounce' && (c.from.mod === id || c.from.mod === mixEnd(id).cur.mod)));
  function bounceOn(id) {
    const me = mixEnd(id), chain = [id]; let cur = { mod: id, port: 'OUT' };
    for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod)); if (!c) break; chain.push(c.to.mod); cur = { mod: c.to.mod, port: 'OUT' }; }
    const mix = E.mods[me.dest.to.mod], ch = me.dest.to.port.slice(2), vo = mix?.params['l' + ch]?.value ?? 0.6, Lb = 0.6, bars = typeof Song !== 'undefined' && Song.on ? 4 : pick([2, 4, 4]);
    const has = !!E.mods.bounce, k = has ? E.mods.bounce.freeTrack() : 0, gain = clamp((vo * vo) / (0.8 * Lb * Lb), 0.2, 1);
    const name = E.mods[id]?.name || id, heavy = typeof LoadMeter !== 'undefined' && LoadMeter.heavy();
    const acts = [{ do: 'say', text: `${heavy ? 'The rack is working hard, so I' : 'I'}'ll bounce ${name} to tape: ${bars} bars recorded from the next bar line, then the loop plays on and ${name}${chain.length > 1 ? ' and its effects' : ''} can go, freeing CPU.` }];
    if (!has) acts.push({ do: 'add', type: 'Bounce', id: 'bounce', over: true, why: 'a four-track tape recorder' }, K('bounce', 'tape', 0.3), K('bounce', 'level', 0.8), { do: 'route', mod: 'bounce', level: Lb, send: 0.12 });
    acts.push({ do: 'bounce', mod: 'bounce', track: k, from: `${me.cur.mod}.${me.cur.port}`, bars, gain, why: `${name} at the same level as its channel`,
      then: [{ do: 'say', text: `${name} is on tape now, so it comes out of the rack.` }, ...chain.map(m => ({ do: 'remove', mod: m, why: 'bounced to tape' }))] });
    return acts;
  }
  function fullFx(id, p, port, tally = {}) {
    const m = E.mods[id], kd = m?.kind, fam = kd === 'Sampler' ? Samples.INFO[m.params.bank?.choice]?.family : null;
    const drums = kd === 'Drums' || kd === 'SC808' || fam === 'breaks', bass = !drums && (kd === 'Titan' || fam === 'bass' || /bass|titan|acid/.test(id));
    const tex = fam === 'texture' || fam === 'fx';
    const opts = drums ? [['Heat', { model: 'TAPE', drive: 0.22, tone: -0.15, mix: 0.4 }, 1.2], ['Ensemble', { mode: 'DIMENSION', depth: 0.3, mix: 0.3 }, 1], ['Halls', { type: 'ROOM', decay: 0.25, shim: 0, mix: 0.14 }, 0.9], ['Phaser', { stages: 4, rate: 0.12, regen: 0.15, mix: 0.2 }, 0.5]]
      : bass ? [['Ensemble', { mode: 'DIMENSION', depth: 0.25, mix: 0.25 }, 1.2], ['Heat', { model: 'TUBE', drive: 0.2, tone: -0.2, mix: 0.4 }, 1], ['Phaser', { stages: 4, rate: 0.12, regen: 0.2, mix: 0.22 }, 0.6], ['Kiln', { slope: '24dB', cut: 0.5, res: 0.12, heat: 0.08, body: 'ON', mix: 1 }, 0.5]]
      : tex ? [['Echoes', { mode: 'TAPE', time: 0.5, fb: 0.25, mix: 0.2 }, 1], ['Halls', { type: 'HALL', decay: 0.5, shim: 0, mix: 0.3 }, 1]]
      : [['Ensemble', { mode: pick(['CHORUS', 'ENSEMBLE', 'DIMENSION']), depth: 0.5, mix: 0.45 }, 1.4], ['Phaser', { stages: pick([4, 8]), rate: 0.18, regen: 0.35, mix: 0.4 }, 1.1], ['Echoes', { mode: pick(['TAPE', 'PINGPONG']), time: pick([0.43, 0.5, 0.57]), fb: 0.3, mix: 0.22 }, 1],
        ['Halls', { type: pick(['HALL', 'PLATE', 'BLOOM']), decay: 0.5, shim: 0, mix: 0.25 }, 0.9], ['Cassette', { age: 0.3, wow: 0.25, mix: 0.6 }, 0.7],
        ['Strata', { route: 'PARALLEL', type: pick(['BP', 'MIX', 'LP']), freq: 0.4, spread: 0.45, res: 0.2, scan: rnd() * 0.6, width: 0.55, motion: pick(['4', '8', '16']), depth: 0.5, mix: 0.8 }, 0.9],
        ['Kiln', { slope: pick(['18dB', '24dB']), cut: 0.55, res: 0.18, heat: 0.15, body: 'ON', mix: 1 }, 0.7],
        ['Molt', { cut: 0.5, res: 0.22, sweep: 0.7, sens: 0.5, att: 0.15, rel: 0.4, mode: 'ENV', sync: 'ON', lrate: pick([0.2, 0.3, 0.4]), lshape: pick(['TRI', 'RAMP']), ldepth: 0.2, ldest: 'VCF', stereo: 'INVERT', mix: 1 }, 0.6],
        ...(E.order.some(x => ['Petri', 'Dusk', 'Smudge'].includes(E.mods[x].kind)) ? [] : [['Petri', ai.petriSet(), 0.45], ['Dusk', ai.duskSet(), 0.6], ['Smudge', ai.smudgeSet(), 0.45]])];
    opts.push(...(ai.studioFx?.(drums ? 'drums' : bass ? 'bass' : tex ? 'texture' : 'voice') || []));
    const fw = Genres.get(p?.genre)?.fxw || {}, inRack = t => E.order.filter(x => E.mods[x].kind === t).length + (tally[t] || 0);
    const [type, set] = wpick(opts.map(o => [o, o[2] * (fw[o[0]] ?? 1) * Chance.unused(o[0]) / (1 + inRack(o[0]) * 0.8)]));
    tally[type] = (tally[type] || 0) + 1;
    return { do: 'insert', into: id, port: port && port !== 'OUT' ? port : undefined, type, set, ifBare: true, why: `${Mods.TYPES[type].label.split(' (')[0]} on ${m?.name || id}: every sound goes through an effect` };
  }
  // after a move adds and routes new sources, give each one an effect too
  const withFx = acts => { const r = (acts || []).filter(a => a.do === 'route' && a.mod), t = {}; return r.length ? acts.concat(r.map(a => ({ ...fullFx(a.mod, A.prof, a.port, t), lazy: true }))) : acts; };
  // ----- variety: remember which instruments the AI has leaned on lately and favour the ones it has not -----
  const NEWER = { Oddling: 1.7, Marrow: 1.7, Satchel: 1.5, Chameleon: 1.7, Facet: 1.5, Helix: 1.4, Reel: 1.8, Titan: 1.3, Chip: 1.1, Bodies: 0.45 }; // Bodies is picked less on purpose (and never as a bell)
  let usage = {}; try { usage = JSON.parse(localStorage.getItem('patchmind.usage') || '{}'); } catch (e) { /* no storage */ }
  const fresh = list => wpick(list.map(k => [k, (NEWER[k.split(':')[0]] ?? 1) / (1 + (usage[k] || 0) * 0.9) * Taste.weight('inst:' + k.split(':')[0], A.context())]));
  const used = k => { for (const x in usage) usage[x] *= 0.93; usage[k] = (usage[k] || 0) + 1; try { localStorage.setItem('patchmind.usage', JSON.stringify(usage)); } catch (e) { /* no storage */ } };
  A.usage = () => usage;
  // physical-model bodies: Rae never wants bell sounds, so the bell-like bodies (BELL, GLASS, TUBE) are banned outright
  const bodyModel = () => wpick([['MARIMBA', 3], ['STRING', 3], ['MEMBRANE', 2]]);
  // A brand-new layer: add a sequencer and a voice module, patch them, write patterns and a song
  function newLayer(p, reserved, songOn) {
    const Gn = Genres.get(p.genre), gpal = Gn && !Gn.legacy ? [...[].concat(Gn.lead?.v || []), ...[].concat(Gn.chords?.v || [])].filter(v => !/^Titan|^Reel/.test(v)) : null;
    const pool = gpal?.length ? [...gpal] : [...(LAYERS[p.genre] || LAYERS.default)];
    if (gpal?.length && Gn?.fam === 'edm' && !pool.includes('Helix')) pool.push('Helix'); // the complex oscillator suits electronic styles
    if (gpal?.length && !pool.some(v => v.startsWith('Facet'))) pool.push('Facet'); // the FM voice fits almost any style
    if (!pool.includes('Chameleon')) pool.push('Chameleon'); // the macro oscillator has an engine for every style
    if (Gn?.fam !== 'other' && !E.order.some(id => ai.HWPATCH[E.mods[id].kind])) pool.push('Oddling', 'Marrow', 'Satchel');
    const spec = fresh(pool); let [type, model] = spec.split(':'); used(spec);
    if (type === 'Crate') type = 'Sampler';
    const seq = E.newId('seq', reserved); reserved.add(seq);
    const vid = E.newId(type === 'Analog' ? 'voice' : Mods.TYPES[type].prefix, reserved); reserved.add(vid);
    const ref = E.mods.seq1, low = type === 'Titan' || (type === 'Analog' && rnd() < 0.5) || (type === 'Sampler' && Samples.INFO[model]?.family === 'bass');
    const base = type === 'Chip' ? melody(p, 'chip') : low ? bassLine(p, p.genre === 'dubstep') : melody(p);
    const acts = [{ do: 'say', text: `Adding a new layer: a sequencer driving a ${type === 'Analog' ? model + ' analog voice' : type === 'Sampler' ? 'Crate sampler with ' + (Samples.INFO[model]?.label || model).toLowerCase() : Mods.TYPES[type].label}.` },
      { do: 'add', type: 'StepSeq', id: seq, why: 'a new sequencer for the new layer' },
      { do: 'add', type, id: vid, model, why: 'a new voice for more depth' },
      P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, `${vid}.NOTE`),
      K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', low ? 1 : 3), K(seq, 'gate', low ? 0.8 : 0.5),
      K(seq, 'len', low ? 16 : base.len), { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'new layer: ' + base.idea },
      ...(A.songForm ? [] : songify(seq, base, songOn)),
      { do: 'route', mod: vid, level: low ? 0.55 : 0.45, send: low ? 0.1 : 0.4 }];
    if (type === 'Analog') acts.push(K(vid, 'cutoff', 0.45), K(vid, 'res', 0.35 + p.tr.aggression * 0.3));
    if (type === 'Bodies') acts.push(K(vid, 'model', bodyModel()));
    if (type === 'Chip') acts.push(K(vid, 'arp', pick(['MAJ', 'MIN', 'OCT', 'OFF'])));
    if (type === 'Reel') acts.push(K(vid, 'tape', pick(['STRINGS', 'CHOIR', 'FLUTE', 'CELLO'])), K(vid, 'sus', 0.55, 'let the tape notes ring'), K(seq, 'gate', 0.95));
    if (type === 'Helix') acts.push(...helixPatch(vid, p, low));
    if (type === 'Chameleon') acts.push(...chamPatch(vid, p, low ? 'bass' : 'lead'));
    if (type === 'Facet') acts.push(...facetPatch(vid, p, 'lead', model));
    if (ai.HWPATCH[type]) acts.push(...ai.HWPATCH[type](vid, p, low ? 'bass' : 'lead'));
    if (type === 'Sampler') acts.push(K(vid, 'bank', model, 'load the ' + (Samples.INFO[model]?.label || model).toLowerCase()), K(vid, 'rel', 0.5));
    return acts;
  }
  A.newLayer = newLayer;
  // a West Coast patch for the complex oscillator: plucked folds for melodies, a gentler gate for basses
  function helixPatch(id, p, low) {
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, ch = p.tr?.chaos ?? 0.3;
    return [K(id, 'ratio', low ? pick(['1', '1/2', '2']) : pick(['2', '3/2', '3', '1', '7/2'])), K(id, 'mwave', low ? 'SINE' : pick(['SINE', 'SINE', 'TRI'])),
      K(id, 'fm', clamp((low ? 0.12 : 0.18) + ag * 0.2), 'FM for a woody, inharmonic edge'), K(id, 'timbre', clamp((low ? 0.12 : 0.2) + ag * 0.2), 'a little wavefolding'),
      K(id, 'seqamt', clamp(0.25 + ch * 0.4), 'the timbre sequence colours every note differently'), K(id, 'seqlen', pick(['4', '8', '8', '16'])),
      K(id, 'env', low ? 'GATE' : calm > 0.6 ? 'GATE' : 'PLUCK'), K(id, 'decay', low ? 0.3 : clamp(0.3 + calm * 0.3)), K(id, 'tone', low ? 0.35 : 0.5, 'tone kept below the shrill range'),
      K(id, 'oct', low ? '-1' : '0'), K(id, 'level', 0.6)];
  }
  A.helixPatch = helixPatch;
  // Chameleon macro oscillator: pick an engine that suits the role and the mood, then set its three macro knobs
  function chamPatch(id, p, role) {
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, low = role === 'bass', pad = role === 'chords' || role === 'pad';
    const eng = low ? pick(['VA', 'FM', 'FOLD', 'WAVES']) : pad ? pick(['CHORD', 'SUPER', 'WAVES', 'FORMANT']) : wpick([['VA', 1], ['SUPER', 0.8 + ag], ['FM', 1], ['FORMANT', 1], ['WAVES', 1.2], ['FOLD', 0.8 + ag], ['NOISE', 0.3]]);
    return [K(id, 'engine', eng, `the ${eng.toLowerCase()} engine`), K(id, 'harm', clamp(0.2 + rnd() * 0.5)), K(id, 'timbre', clamp((low ? 0.2 : 0.3) + ag * 0.25 + rnd() * 0.15), 'how bright or busy the engine is'),
      K(id, 'morph', clamp(0.2 + rnd() * 0.5)), K(id, 'env', pad ? 'GATE' : low ? 'GATE' : calm > 0.6 ? 'GATE' : 'PLUCK'), K(id, 'attack', pad ? 0.5 : 0.08), K(id, 'decay', pad ? 0.7 : low ? 0.4 : clamp(0.35 + calm * 0.3)),
      K(id, 'lpg', clamp(0.35 + rnd() * 0.3), 'the low-pass gate closes as each note dies'), K(id, 'tone', low ? 0.4 : 0.55, 'the top kept below the shrill range'), K(id, 'oct', low ? '-1' : '0'), K(id, 'level', 0.6)];
  }
  A.chamPatch = chamPatch;
  // a patch for the FM voice: a preset that suits the role, then brightness by how aggressive the set is.
  // Facet itself has no bell ratios and cuts high-ratio modulators short, so no preset here can ring like a bell.
  function facetPatch(id, p, role, set) {
    const ag = p.tr?.aggression ?? 0.4, pre = Facet.PRESETS[set] ? set : role === 'bass' ? pick(['BASS', 'BASS', 'GROWL']) : role === 'chords' ? pick(['ORGAN', 'BRASS', 'PLUCK']) : pick(['PLUCK', 'BRASS', 'WOOD', 'PLUCK']);
    return [K(id, 'patch', pre, `the ${pre.toLowerCase()} FM preset`), K(id, 'bright', clamp((role === 'bass' ? 0.3 : 0.35) + ag * 0.3), 'FM depth by the mood'),
      K(id, 'tone', role === 'bass' ? 0.42 : 0.55, 'the top end kept soft'), K(id, 'velfm', role === 'bass' ? 0.25 : clamp(0.35 + rnd() * 0.35), 'harder notes bite more'), K(id, 'level', role === 'chords' ? 0.5 : 0.6)];
  }
  A.facetPatch = facetPatch;
  // two arpeggios on the song's chords from the dual arpeggiator: arp A on a new plucky voice (or an idle one), arp B
  // slower and an octave up on a second voice. Rates stay at 1/8 or slower for B and the floors stay mid-keyboard.
  function weaveLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), idle = idleVoices();
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, ch = p.tr?.chaos ?? 0.3;
    const acts = [{ do: 'say', text: 'Adding a dual arpeggiator: two patterns weaving through the same chords.' }, { do: 'add', type: 'Weave', id: 'weave', why: 'two arpeggios that share one chord' },
      P('clock.CLK', 'weave.CLK'), K('weave', 'root', keyRoot(p)), K('weave', 'scale', keyScale(p)), K('weave', 'follow', 'SONG', 'follow the song\'s chords'),
      K('weave', 'chord', pick(p.tr.dark > 0 ? ['TRIAD', '7TH', 'SUS2', 'OPEN'] : ['TRIAD', 'ADD9', 'SUS4', 'OPEN'])),
      K('weave', 'modea', pick(['UP', 'UPDN', 'CONVERGE', 'WALK'])), K('weave', 'ratea', calm > 0.6 ? '1/8' : pick(['1/8', '1/16', '1/8T'])), K('weave', 'floora', '3'), K('weave', 'rangea', pick(['1', '2'])), K('weave', 'gatea', clamp(0.3 + calm * 0.4)),
      K('weave', 'modeb', pick(['DOWN', 'RANDOM', 'UPDN', 'WALK'])), K('weave', 'rateb', pick(['1/4', '1/8', '1/8T'])), K('weave', 'floorb', '3'), K('weave', 'rangeb', '1'), K('weave', 'gateb', 0.7), K('weave', 'probb', clamp(0.55 + calm * 0.3), 'arp B leaves gaps')];
    let va = idle[0];
    if (!va) { va = E.newId('arpv', taken); taken.add(va); const helix = rnd() < 0.55;
      acts.push({ do: 'add', type: helix ? 'Helix' : 'Analog', id: va, model: helix ? undefined : pick(['PROPHECY', 'ODYSSEY', 'JOVE']), why: 'a plucky voice for arp A' });
      if (helix) acts.push(...helixPatch(va, p, false), K(va, 'decay', 0.22, 'short plucks for the arp')); else acts.push(K(va, 'cutoff', 0.42), K(va, 'res', 0.25), K(va, 'decay', 0.25), K(va, 'env', 0.4)); }
    acts.push(P('weave.NOTE1', `${va}.NOTE`, 'arp A plays it'), { do: 'route', mod: va, level: 0.38, send: 0.35 });
    const vb = idle.slice(1).find(v => v !== 'chip'); // no chip arpeggios: too easy to turn grating
    if (vb) acts.push(P('weave.NOTE2', `${vb}.NOTE`, 'arp B plays it'), { do: 'route', mod: vb, level: 0.32, send: 0.45 });
    else if (rnd() < 0.6 && E.order.length < 24) { const id = E.newId('arpv', taken); acts.push({ do: 'add', type: 'Reel', id, why: 'a soft tape voice for arp B' }, K(id, 'tape', pick(['FLUTE', 'STRINGS', 'CHOIR'])), K(id, 'sus', 0.3), K(id, 'oct', '0'), P('weave.NOTE2', `${id}.NOTE`, 'arp B plays the tapes'), { do: 'route', mod: id, level: 0.3, send: 0.5 }); }
    void ag; void ch;
    return acts;
  }
  A.weaveLayer = weaveLayer;
  // Tumbler: an eight-step melody whose order is tumbled by three bit counters; NOTE plays a voice, HALF a calmer counter-line
  function tumblerLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), idle = idleVoices().filter(v => v !== 'chip'), calm = p?.tr?.calm ?? 0.4;
    const divs = pick([['1', '2', '4'], ['1', '3', '4'], ['2', '3', '5'], ['1', '2', '3'], ['1', '4', '6']]);
    const acts = [{ do: 'say', text: `Adding Tumbler: eight notes, but three bit counters (÷${divs.join(', ÷')}) choose the order, so the same notes keep finding new shapes.` },
      { do: 'add', type: 'Tumbler', id: 'tumbler', why: 'a bit-counter melody sequencer' }, P('clock.CLK', 'tumbler.CLK'),
      K('tumbler', 'root', keyRoot(p)), K('tumbler', 'scale', keyScale(p)), K('tumbler', 'follow', 'SONG', 'follow the song\'s chords'),
      K('tumbler', 'diva', divs[0]), K('tumbler', 'divb', divs[1]), K('tumbler', 'divc', divs[2], 'the three bit dividers set the order'),
      K('tumbler', 'rate', calm > 0.6 ? '1/4' : pick(['1/8', '1/8', '1/4'])), K('tumbler', 'oct', '3'), K('tumbler', 'gate', clamp(0.35 + calm * 0.4)), K('tumbler', 'prob', clamp(0.75 + rnd() * 0.25)),
      ...tumblerLine('a fresh eight-note line')];
    let va = idle[0];
    if (!va) { va = E.newId('tumv', taken); taken.add(va); const fm = rnd() < 0.5;
      acts.push({ do: 'add', type: fm ? 'Facet' : 'Analog', id: va, model: fm ? undefined : pick(['PROPHECY', 'ODYSSEY', 'JOVE']), why: 'a voice for the tumbling line' });
      if (fm) acts.push(K(va, 'patch', pick(['PLUCK', 'WOOD', 'BRASS']))); else acts.push(K(va, 'cutoff', 0.45), K(va, 'res', 0.2), K(va, 'decay', 0.3), K(va, 'env', 0.35)); }
    acts.push(P('tumbler.NOTE', `${va}.NOTE`, 'the melody plays it'), { do: 'route', mod: va, level: 0.38, send: 0.35 });
    const vb = idle.find(v => v !== va);
    if (vb && rnd() < 0.6) acts.push(P('tumbler.HALF', `${vb}.NOTE`, 'the half-range counter-line, an octave down'), { do: 'route', mod: vb, level: 0.3, send: 0.4 });
    return acts;
  }
  // eight slider moves that set a new melodic contour
  function tumblerLine(why) {
    const d = [0]; let x = 0;
    for (let k = 1; k < 8; k++) { x += rnd() < 0.25 ? (rnd() < 0.5 ? -3 : 4) : Math.floor(rnd() * 5) - 2; x = clamp(x, 0, 9); d.push(x); }
    return d.map((v, k) => K('tumbler', 's' + (k + 1), String(v), k === 0 ? why : undefined));
  }
  A.tumblerLayer = tumblerLayer;
  // Cubit: an 8-bit wave walked by the clock; its bit taps play three drums and its levels play a melody on an idle voice
  function cubitLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), calm = p?.tr?.calm ?? 0.4, k = (key, v, why) => K('cubit', key, v, why);
    const fam = pick(calm > 0.6 ? ['1', '4', '5'] : ['0', '1', '2', '3', '6', '7']), hats = ['CH', 'RS', 'CP', 'LT', 'HT'];
    const acts = [{ do: 'say', text: 'Adding Cubit, an 8-bit wave cube, in slow mode: the clock walks through one wave, its levels become a melody and its top three bits become three interlocking drum parts.' },
      { do: 'add', type: 'Cubit', id: 'cubit', why: 'an 8-bit wave as a sequencer' }, P('clock.CLK', 'cubit.CLK'), k('mode', 'SLOW'),
      k('x', fam, 'the wave family'), k('y', String(Math.floor(rnd() * 8))), k('z', pick(['4', '5', '6', '7']), 'few levels: clear steps and clean bit patterns'), k('rate', calm > 0.6 ? '1/2' : pick(['1/2', '1', '1'])),
      k('root', keyRoot(p)), k('scale', keyScale(p)), k('range', pick(['5', '7', '7', '10'])), k('d1', pick(hats)), k('d2', pick(['RS', 'CP', 'LT'])), k('d3', pick(['CH', 'HT', 'LT']))];
    if (routed('drums') && rnd() < 0.7) acts.push(P('cubit.ALL', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'the bit taps play extra drum parts'));
    let v = idleVoices()[0];
    if (!v) { v = E.newId('cubv', taken); acts.push({ do: 'add', type: 'Cubit', id: v, why: 'a second Cubit as an 8-bit voice' }, K(v, 'mode', 'VOICE'), K(v, 'x', pick(['1', '4', '5'])), K(v, 'z', pick(['1', '2', '3'])), K(v, 'tone', 0.35, 'soft: the 8-bit steps kept warm'), K(v, 'decay', 0.3), K(v, 'sub', 0.25)); }
    acts.push(P('cubit.NOTE', `${v}.NOTE`, 'the wave\'s levels play a melody'), { do: 'route', mod: v, level: 0.36, send: 0.3 });
    const tg = modTargets().filter(([mm]) => mm !== 'cubit');
    if (tg.length && rnd() < 0.5) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'cubit.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb), why: 'the same wave as stepped modulation' }); }
    return acts;
  }
  A.cubitLayer = cubitLayer;
  // Ricochet: a bouncing ball that rolls a drum into every new song section (or every few bars), sometimes a falling melody too
  function ricoLayer(p) {
    const calm = p?.tr?.calm ?? 0.4, song = typeof Song !== 'undefined' && Song.on, k = (key, v, why) => K('rico', key, v, why);
    const drum = pick(calm > 0.6 ? ['LT', 'RS', 'LT'] : ['SD', 'SD', 'LT', 'HT', 'CP']), grid = calm > 0.6 ? 'FREE' : pick(['1/32', '1/32', 'FREE', '1/16']);
    const acts = [{ do: 'say', text: `Adding Ricochet, a bouncing ball: ${song ? 'at the end of every song section' : 'every few bars'} it drops and bounces on the ${drum}, faster and softer, landing on the next downbeat${grid === 'FREE' ? '' : ' as a tight roll'}.` },
      { do: 'add', type: 'Ricochet', id: 'rico', why: 'bouncing-ball fills into each new part' }, P('clock.CLK', 'rico.CLK'),
      k('mode', song ? 'FILLS' : 'BARS'), k('every', pick(['4', '8', '4'])), k('drum', drum), k('grid', grid),
      k('height', calm > 0.6 ? 0.65 : 0.35 + rnd() * 0.25), k('bounce', 0.25 + rnd() * 0.35), k('count', pick(['6', '8', '12'])), k('soften', 0.4 + rnd() * 0.3),
      P('rico.HIT', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'every bounce hits a drum')];
    const v = idleVoices()[0];
    if (v && rnd() < 0.4) acts.push(k('root', keyRoot(p)), k('scale', keyScale(p)), k('step', pick(['-1', '-2', '-1', '+1'])), P('rico.NOTE', `${v}.NOTE`, 'each bounce also plays a note, falling down the scale'), { do: 'route', mod: v, level: 0.3, send: 0.35 });
    const tg = modTargets().filter(([mm]) => mm !== 'rico');
    if (tg.length && rnd() < 0.35) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'rico.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.7, why: 'the ball\'s height flicks a knob on every bounce' }); }
    return acts;
  }
  A.ricoLayer = ricoLayer;
  // Flourish: a drummer on the drum machine: fills into each section (or every few bars), ghost snares, a part resting now and then
  function floLayer(p) {
    const calm = p?.tr?.calm ?? 0.4, song = typeof Song !== 'undefined' && Song.on, g = p?.genre || '', k = (key, v, why) => K('flo', key, v, why);
    const style = /dnb|jungle|break/.test(g) ? pick(['ROLL', 'STUTTER', 'FLAM']) : /house|techno|disco/.test(g) ? pick(['ROLL', 'DROPOUT', 'BUILD', 'MIX', 'SECTION']) : /hip|boom|lofi|soul|funk/.test(g) ? pick(['GHOSTS', 'FLAM', 'DROPOUT', 'SECTION']) : pick(['TOMS', 'ROLL', 'MIX', 'TRIPLET', 'SECTION']);
    const acts = [{ do: 'say', text: `Adding Flourish, a drummer for the drum machine: ${song ? 'at the end of every section' : 'every few bars'} it holds the beat back and plays a ${style.toLowerCase()} fill, with ghost snares in between.` },
      { do: 'add', type: 'Flourish', id: 'flo', why: 'fills and small variations on the drums' }, P('clock.CLK', 'flo.CLK'), P('flo.HIT', 'drums.TRIG2', 'fills, ghosts and accents play the drum machine'),
      k('when', song ? 'SONG' : 'BARS'), k('every', pick(['4', '8', '8'])), k('style', style), k('len', calm > 0.6 ? '1 BEAT' : pick(['1 BEAT', '2 BEATS', '2 BEATS', '1 BAR'])),
      k('acc', pick(['BD', 'BD', 'OH', 'OFF'])), k('ghost', calm > 0.6 ? 0.1 : 0.15 + rnd() * 0.25), k('vary', 0.1 + rnd() * 0.25)];
    const tg = modTargets().filter(([mm]) => mm !== 'flo' && mm !== 'drums');
    if (tg.length && rnd() < 0.4) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'flo.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.6, why: 'the fill opens a knob and lets go on the downbeat' }); }
    return acts;
  }
  A.floLayer = floLayer;
  // Stride: eight stages with pulse counts, gate types, ratchets and an accumulator; track 2 reads the same stages as a counter-line
  function strideStages(p) {
    const calm = p?.tr?.calm ?? 0.4, chaos = p?.tr?.chaos ?? 0.3;
    let d = pick([0, 2, 4, 7]);
    const st = Array.from({ length: 8 }, (_, i) => {
      d += pick([-2, -1, 1, 2, 3, -3, -1, 1]); if (d < 0) d = -d; if (d > 11) d = 22 - d; // bounce off the ends, so the line never sits flat on one note
      const pul = wpick([[1, 3], [2, 2 + calm * 2], [3, 0.6], [4, 0.4 + calm]]), gate = wpick([['MULTI', 2], ['SINGLE', 1.5 + calm], ['HOLD', 0.8], ['REST', 0.5]]);
      return { deg: d, pul, gate: i === 0 && gate === 'REST' ? 'SINGLE' : gate, rat: rnd() < 0.12 + chaos * 0.15 ? pick([2, 3]) : 1, slide: rnd() < 0.15, acc: false, prob: rnd() < 0.15 ? 0.6 : 1, skip: false };
    });
    st[1 + Math.floor(rnd() * 6)].acc = true;
    return st;
  }
  function strideLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), calm = p?.tr?.calm ?? 0.4, k = (key, v, why) => K('stride', key, v, why);
    const order = wpick([['FWD', 2], ['PING', 1], ['BROWN', 0.8 + calm], ['REV', 0.5]]), len = pick(['5', '6', '7', '8', '8']);
    const acts = [{ do: 'say', text: `Adding Stride, a stage sequencer: eight stages that each last a few pulses, some held, some repeated, one that climbs a step every time round, played ${order.toLowerCase()}.` },
      { do: 'add', type: 'Stride', id: 'stride', why: 'a performance sequencer with pulse counts and an accumulator' }, P('clock.CLK', 'stride.CLK'),
      k('root', keyRoot(p)), k('scale', keyScale(p)), k('len', len), k('order', order), k('gate', clamp(0.4 + calm * 0.3)), k('accr', pick(['2', '3', '4'])), k('oct', '0'),
      { do: 'stages', mod: 'stride', stages: strideStages(p), why: 'a line built from stages' }];
    let v = idleVoices()[0];
    if (!v) { v = E.newId('strv', taken); acts.push({ do: 'add', type: 'Chameleon', id: v, why: 'a voice for the stage sequencer' }, ...chamPatch(v, p, 'lead')); taken.add(v); }
    acts.push(P('stride.NOTE1', `${v}.NOTE`, 'track 1 plays the stages'), { do: 'route', mod: v, level: 0.36, send: 0.3 });
    const v2 = idleVoices().find(x => x !== v);
    if (v2 && rnd() < 0.6) acts.push(k('div2', pick(['2', '2', '4'])), k('order2', pick(ORDER2.filter(o => o !== order))), k('oct2', '-1'), P('stride.NOTE2', `${v2}.NOTE`, 'track 2 reads the same stages slower, an octave down: a counter-line'), { do: 'route', mod: v2, level: 0.3, send: 0.25 });
    return acts;
  }
  const ORDER2 = ['FWD', 'REV', 'PING', 'BROWN'];
  // Palm: sixteen touch pads whose heights are a melody; the AI draws a contour across them, walks them on the clock
  // and, now and then, presses a pad so the walk jumps there (as a player would)
  function palmPads(p) {
    const calm = p?.tr?.calm ?? 0.4, shape = pick(['ARCH', 'WAVE', 'STEPS', 'SCATTER']);
    let h = 0.2 + rnd() * 0.2;
    const vals = Array.from({ length: 16 }, (_, i) => {
      if (shape === 'ARCH') h = 0.15 + Math.sin(Math.PI * i / 15) * 0.6 + (rnd() - 0.5) * 0.15;
      else if (shape === 'WAVE') h = 0.4 + Math.sin(i * 0.9 + rnd()) * 0.3;
      else if (shape === 'STEPS') h = i % 4 === 0 ? 0.2 + rnd() * 0.5 : h + pick([0, 0.07, -0.07, 0.14]);
      else h += (rnd() - 0.5) * (0.5 - calm * 0.3);
      return clamp(h, 0, 1);
    });
    const skip = vals.map((_, i) => i > 0 && rnd() < 0.08 + calm * 0.08);
    return { vals, skip, shape };
  }
  A.palmPads = palmPads;
  function palmLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), calm = p?.tr?.calm ?? 0.4, k = (key, v, why) => K('palm', key, v, why);
    const path = wpick([['SNAKE', 1.5], ['ROWS', 1], ['SPIRAL', 1], ['DIAG', 0.8], ['RANDOM', 0.3 + (p?.tr?.chaos ?? 0.3)]]), pads = palmPads(p);
    const acts = [{ do: 'say', text: `Adding Palm, sixteen touch pads: the height of each pad is a note, and the clock walks them in a ${path.toLowerCase()} path. I'll press a pad now and then to make it jump.` },
      { do: 'add', type: 'Palm', id: 'palm', why: 'a melody you can see and play by hand' }, P('clock.CLK', 'palm.CLK'),
      k('mode', 'SEQ'), k('root', keyRoot(p)), k('scale', keyScale(p)), k('path', path), k('len', pick(['8', '12', '16', '16'])), k('div', calm > 0.6 ? '1/8' : pick(['1/8', '1/8', '1/16'])),
      k('range', pick(['7', '7', '10'])), ...(typeof Song !== 'undefined' && Song.on ? [k('song', 'SONG', 'fewer pads in quiet sections, all of them in big ones')] : []), k('gate', clamp(0.35 + calm * 0.35)), k('slew', 0.15 + rnd() * 0.25),
      { do: 'pads', mod: 'palm', values: pads.vals, skip: pads.skip, why: `a ${pads.shape.toLowerCase()} shape across the pads` }];
    let v = idleVoices()[0];
    if (!v) { v = E.newId('palmv', taken); acts.push({ do: 'add', type: 'Facet', id: v, why: 'a voice for the pads' }, ...facetPatch(v, p, 'lead', pick(['PLUCK', 'WOOD', 'PLUCK']))); taken.add(v); }
    acts.push(P('palm.NOTE', `${v}.NOTE`, 'the pads play this voice'), { do: 'route', mod: v, level: 0.34, send: 0.3 },
      { do: 'insert', into: v, type: 'Ensemble', set: { mode: 'CHORUS', mix: 0.35 }, why: 'a little chorus for width' });
    const tg = modTargets().filter(([mm]) => mm !== 'palm' && mm !== v);
    if (tg.length && rnd() < 0.5) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'palm.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.7, why: 'the pad heights also steer a knob' }); }
    acts.push({ do: 'pads', mod: 'palm', press: [Math.floor(rnd() * 16)], why: 'a first press: the walk jumps' });
    return acts;
  }
  A.palmLayer = palmLayer;
  A.strideLayer = strideLayer;
  // Scribe: a looping gesture on two knobs (X and Y), and sometimes a melody from the same gesture on an idle voice
  function scribeLayer(p) {
    const tg = modTargets().sort(() => rnd() - 0.5), calm = p?.tr?.calm ?? 0.4, kind = pick(calm > 0.6 ? ['SWELL', 'DRIFT', 'CIRCLE'] : Scribe.SHAPES);
    if (!tg.length) return [];
    const acts = [{ do: 'say', text: `Adding Scribe, a gesture recorder: it draws a ${kind.toLowerCase()} and loops it in time, moving ${E.mods[tg[0][0]]?.name} ${E.mods[tg[0][0]]?.params[tg[0][1]]?.label}${tg[1] ? ' and ' + E.mods[tg[1][0]]?.name + ' ' + E.mods[tg[1][0]]?.params[tg[1][1]]?.label : ''} like a hand on the knobs.` },
      { do: 'add', type: 'Scribe', id: 'scribe', why: 'a recorded hand movement that loops' }, P('clock.CLK', 'scribe.CLK'), { do: 'scribe', shape: kind },
      K('scribe', 'len', pick(['2 BARS', '4 BARS', '4 BARS', '8 BARS'])), K('scribe', 'speed', '1'), K('scribe', 'steps', calm > 0.6 ? 'OFF' : pick(['OFF', 'OFF', '8', '16'])), K('scribe', 'smooth', calm > 0.6 ? 0.55 : 0.25),
      K('scribe', 'root', keyRoot(p)), K('scribe', 'scale', keyScale(p)), K('scribe', 'follow', 'SONG')];
    tg.slice(0, 2).forEach(([m, k, sub], i) => acts.push({ do: 'mod', from: `scribe.${i ? 'Y' : 'X'}`, to: `${m}.${k}`, depth: safeDepth(m, k, sub), why: i ? 'up and down moves this one' : 'side to side moves this one' }));
    const v = idleVoices().find(x => x !== 'chip');
    if (v && rnd() < 0.5) acts.push(K('scribe', 'rate', pick(['1/8', '1/4'])), K('scribe', 'dens', clamp(0.35 + rnd() * 0.3)), K('scribe', 'oct', '3'), P('scribe.NOTE', `${v}.NOTE`, 'the same gesture plays a melody'), { do: 'route', mod: v, level: 0.34, send: 0.4 });
    return acts;
  }
  A.scribeLayer = scribeLayer;

  const nudge = (mod, key, d, why, ms) => { const p = E.mods[mod].params[key]; return K(mod, key, clamp(p.n + d), why, ms); };
  const drumsOn = () => routed('drums');
  const canAdd = () => E.order.length <= 26 && performance.now() - (A.lastAdd || 0) > 40000 && !(typeof LoadMeter !== 'undefined' && LoadMeter.heavy());
  const freeIn = s => { const [m, port] = s.split('.'); return E.mods[m] && !E.findCable(m, port); };
  // voices whose filter has a free CUT input, with the gate that plays them
  const envTargets = () => ['acid', 'lead', 'titan'].filter(v => routed(v) && freeIn(v + '.CUT')).map(v => {
    const c = E.cables.find(c => c.to.mod === v && c.to.port === 'NOTE'), src = c && E.mods[c.from.mod];
    return [v, src?.kind === 'StepSeq' ? `${c.from.mod}.GATE` : src?.kind === 'Marbles' ? `${c.from.mod}.T2` : 'clock.BEAT'];
  });
  const freeCV = () => ['acid.CUT', 'lead.CUT', 'titan.CUT', 'vcfq.CV', 'fold.FOLD', 'grains.POS', 'grains.DENS'].filter(d => freeIn(d) && (routed(d.split('.')[0]) || d.startsWith('fold') && E.findCable('fold', 'IN') || d.startsWith('grains')));
  // trigger streams a logic gate can combine with the beat, and moving voltages a comparator can watch
  const logicSources = () => [...activeSeqs().map(id => id + '.GATE'), ...['work.O3', 'marbles.T1', 'prime.T1', 'ent.TRIG'].filter(x => E.mods[x.split('.')[0]] && E.cablesFrom(x.split('.')[0]).length)];
  const CV_OUT = { Orbit: 'O1', Attractor: 'X', Swarm: 'O1', Follower: 'ENV', Contour: 'OUT1' };
  const cvSources = () => E.order.filter(id => CV_OUT[E.mods[id].kind]).map(id => `${id}.${CV_OUT[E.mods[id].kind]}`);
  const cmpTargets = () => [...(E.mods.grains ? ['grains.TRIG'] : []), ...(drumsOn() && freeIn('drums.TRIG') ? ['drums.TRIG'] : []), ...(E.mods.slope && freeIn('slope.TRIG') ? ['slope.TRIG'] : [])];
  const grainSources = () => ['bodies', 'lead', 'acid', 'chip', 'titan'].filter(routed);
  const idleVoices = () => ['bodies', 'chip', 'lead', 'reel'].filter(v => E.mods[v] && !E.findCable(v, 'NOTE'));
  // voices played by a sequencer and heard through a mixer channel: candidates for the low-pass gate
  // where a module's sound enters the mixer: the end of its effects chain and the mixer cable it takes
  const mixEnd = id => { let cur = { mod: id, port: 'OUT' }; for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod)); if (!c) break; cur = { mod: c.to.mod, port: 'OUT' }; } const dest = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && E.mods[c.to.mod]?.kind === 'Mixer'); return dest ? { cur, dest } : null; };
  const latticeTargets = () => E.order.filter(id => [...VOICE_KINDS, 'Sampler', 'Helix', 'Facet'].includes(E.mods[id]?.kind) && mixEnd(id));
  // vocoder talkers: vocal samples first, then the drums, then a melody voice; and note sources that play chords or a melody
  const vocoderMods = () => { const r = id => routed(id); const voc = E.order.filter(id => E.mods[id]?.kind === 'Sampler' && Samples.INFO[E.mods[id].params.bank.choice]?.family === 'vocal' && r(id)); return [...voc, ...(r('drums') ? ['drums'] : []), ...E.order.filter(id => ['Analog', 'Reel', 'Facet', 'Helix'].includes(E.mods[id]?.kind) && r(id) && id !== 'acid')]; };
  const vocoderNotes = () => { const cs = E.cables.filter(c => c.to.port === 'NOTE' && E.mods[c.from.mod]?.outs?.[c.from.port]?.kind === 'ev' && !['acid', 'titan', 'cipher'].includes(c.to.mod) && E.mods[c.to.mod]?.kind !== 'Drums'); cs.sort((a, b) => (E.mods[b.from.mod]?.kind === 'Comper') - (E.mods[a.from.mod]?.kind === 'Comper')); return cs.map(c => ({ ...c.from })); };
  const duetId = () => E.order.find(id => E.mods[id]?.kind === 'Duet');
  const duetMod = () => E.mods[duetId()] || null;
  const listenSources = () => E.order.filter(id => (E.mods[id]?.kind === 'CDJ' || id === 'drums' || [...VOICE_KINDS, 'Sampler'].includes(E.mods[id]?.kind)) && routed(id));
  const routedSeq = id => E.mods[id] && E.cablesFrom(id, 'NOTE').some(c => routed(c.to.mod));
  const leadOf = () => { const c = E.cablesFrom('seq1', 'NOTE').find(c => routed(c.to.mod)); return c ? c.to.mod : null; };
  // the mixer channel a module ends up on (through its effects)
  const chanOf = id => { let cur = { mod: id, port: 'OUT' }; for (let k = 0; k < 7; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && c.to.port[0] !== '@'); if (!c) return null; if (E.mods[c.to.mod]?.kind === 'Mixer') return [c.to.mod, +c.to.port.slice(2)]; cur = { mod: c.to.mod, port: 'OUT' }; } return null; };
  // a voice whose effect chain already holds a Strata does not get a second bank
  const bankSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Strata') return false; cur = c.to.mod; } return true; });
  const moltSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Molt') return false; cur = c.to.mod; } return true; });
  // Molt, the animated filter: three ways to use it, chosen by the music. BREATHE: the drum mix in EXT pushes the filter
  // down on every hit (a negative sweep), so the part breathes around the beat. CHOP: GATE mode with the drums in EXT, so
  // the part only sounds while the drums hit. SWEEP: the part's own level opens the filter, and a slow stereo LFO turned
  // upside down on the right channel pans the sweep across the speakers.
  function moltOn(src, p) {
    const g = p?.genre || '', calm = p?.tr?.calm ?? 0.4, dr = E.mods.drums && routed('drums') ? 'drums.OUT' : null;
    const style = !dr ? 'SWEEP' : wpick([['SWEEP', 1 + calm], ['BREATHE', /house|techno|dub|disco|garage|edm|trance/.test(g) ? 1.6 : 0.8], ['CHOP', /dub|break|dnb|jungle|hiphop|experimental|industrial/.test(g) ? 1 : 0.35 * (1 - calm)]]);
    const base = { cut: 0.42 + rnd() * 0.15, res: 0.18 + rnd() * 0.17, sens: 0.45 + rnd() * 0.15, sync: 'ON', lshape: pick(['TRI', 'TRI', 'RAMP', 'SAW']), stereo: 'INVERT', mix: 1, level: 0.75 };
    const set = style === 'SWEEP' ? { ...base, mode: 'ENV', sweep: 0.68 + rnd() * 0.12, att: 0.2, rel: 0.45, lrate: calm > 0.55 ? 0.12 + rnd() * 0.1 : 0.22 + rnd() * 0.15, ldepth: 0.2 + rnd() * 0.15, ldest: 'VCF' }
      : style === 'BREATHE' ? { ...base, cut: 0.68 + rnd() * 0.1, sens: 0.28 + rnd() * 0.08, mode: 'ENV', sweep: 0.3 + rnd() * 0.08, att: 0.05, rel: 0.15 + rnd() * 0.1, lrate: 0.25, ldepth: 0.1, ldest: 'VCF' }
      : { ...base, mode: 'GATE', sweep: 0.6, sens: 0.55, att: 0.05, rel: 0.25 + rnd() * 0.15, lrate: 0.3, ldepth: 0.12, ldest: 'VCF' };
    const what = { SWEEP: 'its own level opens the filter, and a slow LFO sweeps the left and right sides in opposite directions', BREATHE: 'the drums push the filter down on every hit, so the part breathes around the beat', CHOP: 'it only sounds while the drums hit, chopped by them' }[style];
    const acts = [{ do: 'say', text: `Adding Molt on ${E.mods[src]?.name}, an animated filter: ${what}.` },
      { do: 'insert', into: src, type: 'Molt', id: 'molt', set, why: 'a filter that moves by itself' }];
    if (style !== 'SWEEP') acts.push(P(dr, 'molt.EXT', style === 'CHOP' ? 'the drums open and close the part' : 'the drums push the filter on every hit'));
    return acts;
  }
  A.moltOn = moltOn;
  const yardSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Switchyard') return false; cur = c.to.mod; } return true; });
  const sieveSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Sieve') return false; cur = c.to.mod; } return true; });
  const whetSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Whetstone') return false; cur = c.to.mod; } return true; });
  const hfastSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Holdfast') return false; cur = c.to.mod; } return true; });
  const kilnSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Kiln') return false; cur = c.to.mod; } return true; });
  // CDJ helpers: the module when it is in the mix, its decks, and DJ moves on them
  const cdjM = () => (E.mods.cdj?.djOp && routed('cdj') ? E.mods.cdj : null);
  const djOp = (deck, op, arg, why) => ({ do: 'cdj', mod: 'cdj', deck, op, arg, why });
  const djLoud = (m, d) => m.v('vol' + d.L) * (d.i ? m.v('xf') : 1 - m.v('xf')); // roughly how much of a deck is in the mix
  const djPlaying = () => { const m = cdjM(); return m ? m.decks.filter(d => d.playing && d.track && djLoud(m, d) > 0.15) : []; };
  const djIdle = () => { const m = cdjM(); return m ? m.decks.filter(d => d.track && !d.playing && !d.rec) : []; };
  const camOk = (a, b) => { const na = +a.slice(0, -1), nb = +b.slice(0, -1), la = a.slice(-1), lb = b.slice(-1); return (na === nb) || (la === lb && (Math.abs(na - nb) === 1 || Math.abs(na - nb) === 11)); };
  // harmonic mixing: shift deck i's key (with key lock) to the nearest key that sits next to the other deck's on the Camelot wheel
  function djKeyMatch(i) {
    const m = E.mods.cdj, d = m?.decks[i], o = m?.decks[1 - i]; if (!d?.track || !o?.track) return [];
    const ko = m.params['key' + o.L].choice, co = CDJ.camelot(o.track.pc + ko, o.track.minor), cd = CDJ.camelot(d.track.pc + m.params['key' + d.L].choice, d.track.minor);
    if (camOk(cd, co)) return [];
    for (const s of [0, 1, -1, 2, -2, 3, -3]) { const c = CDJ.camelot(d.track.pc + s, d.track.minor); if (camOk(c, co)) return [djOp(i, 'keylock', true, 'key lock, so the shift keeps the tempo'), K('cdj', 'key' + d.L, String(s), `harmonic mixing: ${cd} → ${c} sits next to ${co} on the Camelot wheel`)]; }
    return [];
  }
  A.djKeyMatch = djKeyMatch;
  // the song's sections steer the decks: loops and a low-pass in breaks, everything open again on the drop
  function djSection(role) {
    const m = cdjM(), d = m && m.masterDeck(); if (!d) return [];
    if (['break', 'bridge'].includes(role) && !d.loop) return [{ do: 'say', text: 'Break: deck ' + d.L + ' holds a loop under a low-pass.' }, djOp(d.i, 'loop', pick([4, 8]), 'loop through the break'), K('cdj', 'filt' + d.L, 0.3, 'filter down for the break', 2500)];
    if (['build', 'pre'].includes(role)) return [K('cdj', 'filt' + d.L, 0.62, 'high-pass rising into the drop', 4000)];
    if (['drop', 'chorus', 'peak'].includes(role)) return [...(d.loop ? [djOp(d.i, 'loopoff', null, 'let the track run for the drop')] : []), K('cdj', 'filt' + d.L, 0.5, 'filter open', 300), K('cdj', 'low' + d.L, 0.5)];
    return [];
  }
  A.djSection = djSection;
  const spoolsSources = () => E.order.filter(id => [...VOICE_KINDS, 'Sampler', 'Helix', 'Facet'].includes(E.mods[id]?.kind) && routed(id) && id !== 'acid' && id !== 'titan');
  const lpgTargets = () => ['reel', 'bodies', 'chip', 'lead'].filter(v => E.mods[v] && E.findCable(v, 'NOTE') && E.cables.some(c => c.from.mod === v && c.from.port === 'OUT' && E.mods[c.to.mod]?.kind === 'Mixer'));
  // knobs worth modulating on parts you can hear: [module, knob, subtle depth, dramatic depth]
  const MODT = {
    CDJ: [['filtA', 0.08, 0.25], ['filtB', 0.08, 0.25], ['wowA', 0.15, 0.45], ['wowB', 0.15, 0.45], ['srateA', -0.15, -0.45], ['srateB', -0.15, -0.45], ['driveA', 0.12, 0.35], ['spdA', 0.01, 0.06], ['spdB', 0.01, 0.06]],
    Analog: [['cutoff', 0.12, 0.3], ['res', 0.1, 0.25], ['detune', 0.15, 0.4], ['drive', 0.12, 0.35]],
    Titan: [['p1', 0.18, 0.45], ['p2', 0.18, 0.45], ['cut', 0.12, 0.3], ['drive', 0.12, 0.3], ['uni', 0.15, 0.4]],
    Chip: [['vib', 0.15, 0.4]], Strata: [['scan', 0.2, 0.45], ['freq', 0.1, 0.25]], Ricochet: [['bounce', 0.1, 0.25]], Flourish: [['ghost', 0.1, 0.25]], Stride: [['gate', 0.1, 0.3]], Treadle: [['depth', 0.12, 0.3], ['decay', 0.1, 0.25]], Tangle: [['cut', 0.1, 0.25], ['loop', 0.15, 0.35]], Molt: [['cut', 0.1, 0.25], ['ldepth', 0.1, 0.25]], Kiln: [['cut', 0.1, 0.25], ['heat', 0.08, 0.2]], Vellum: [['timbre', 0.1, 0.25], ['decay', 0.08, 0.2]], Chameleon: [['timbre', 0.12, 0.3], ['morph', 0.15, 0.4], ['harm', 0.1, 0.25]], Mantle: [['tone', 0.1, 0.22], ['color', 0.12, 0.3], ['breath', 0.15, 0.35]], Helix: [['timbre', 0.12, 0.3], ['fm', 0.1, 0.25], ['sym', 0.15, 0.35]], Facet: [['bright', 0.1, 0.25], ['tone', 0.1, 0.2], ['fb', 0.15, 0.3]], Reel: [['tone', 0.12, 0.25], ['wow', 0.2, 0.4]], VCFQ: [['freq', 0.12, 0.3]], Grains: [['pos', 0.2, 0.5], ['size', 0.15, 0.35]],
    Heat: [['drive', 0.15, 0.4], ['bias', 0.2, 0.5], ['rate', -0.1, -0.35]], Bode: [['shift', 0.015, 0.06], ['fb', 0.15, 0.35]], Vowel: [['vowel', 0.25, 0.6], ['shift', 0.15, 0.35]],
    Echoes: [['fb', 0.12, 0.3], ['time', 0.02, 0.06], ['tone', 0.15, 0.3]], Halls: [['mix', 0.12, 0.3], ['shim', 0.15, 0.35], ['tone', 0.12, 0.25]],
    Ensemble: [['depth', 0.2, 0.4], ['rate', 0.15, 0.35]], Phaser: [['center', 0.2, 0.45], ['regen', 0.15, 0.3]], Prism: [['fb', 0.15, 0.3], ['mix', 0.15, 0.35]],
    Horizon: [['size', 0.1, 0.3], ['chaos', 0.15, 0.4]], Cassette: [['age', 0.15, 0.3], ['wow', 0.2, 0.4]], Sympathy: [['bright', 0.2, 0.4], ['mix', 0.15, 0.3]],
    Pump: [['pump', 0.2, 0.45]], Twin: [['cutoff', 0.1, 0.25], ['spread', 0.15, 0.35], ['motion', 0.15, 0.35]], Mixer: []
  };
  const heardBy = id => routed(id) || E.cables.some(c => c.from.mod === id && E.mods[c.to.mod]?.kind === 'Monitor');
  function modTargets() {
    const out = [];
    for (const id of E.order) { const m = E.mods[id], list = MODT[m.kind]; if (!list || !heardBy(id)) continue; for (const [k, a, b] of list) if (m.params[k]?.canMod && !m.params[k].locked && !E.findCable(id, '@' + k)) out.push([id, k, a, b]); }
    return out;
  }
  // keep a modulated brightness knob from swinging into shrill territory
  const BRIGHT = new Set(['cutoff', 'cut', 'freq', 'tone', 'center']);
  function safeDepth(m, k, d) {
    const p = E.mods[m]?.params[k]; if (!p || p.steps) return d;
    if (BRIGHT.has(k) && d > 0) d = Math.min(d, Math.max(0.05, 0.8 - p.n));
    if (d > 0 && p.n + d > 1) d = Math.max(0.05, 1 - p.n); if (d < 0 && p.n + d < 0) d = -Math.max(0.05, p.n);
    return Math.round(d * 100) / 100;
  }
  // ----- gates on switches, and gates that step a selector -----
  // which switches sound good when a gate flips them, and which selectors when a gate steps them, with the pace that suits
  const GATED = {
    Grains: [['freeze', 'bar', 'the grains hold one moment, then move on']], Echoes: [['freeze', 'bar', 'the echoes hold, then let go']], Horizon: [['freeze', 'bar', 'the cloud hangs still for part of the bar']],
    Cipher: [['hold', 'bar', 'the vocoder holds its shape in turn']], Petri: [['hold', 'bar', 'the loop is held in time']], Dusk: [['lon', 'bar', 'the micro loop catches in time']], Sampler: [['rev', 'beat', 'some hits play backwards']],
    Twin: [['poles', 'beat', 'the filter goes steep and gentle in time']], Strata: [['route', 'bar', 'the filters swap between side by side and in a row']], Kiln: [['body', 'beat', 'the weight comes and goes']], Molt: [['mode', 'bar', 'the filter starts chopping, then just follows'], ['stereo', 'bar', 'the two sides sweep together, then apart']], Treadle: [['type', 'bar', 'the pump changes filter']],
    Totentanz: [['short', 'bar', 'the power fails and comes back']], Knuckle: [['sync', 'beat', 'hard sync on and off'], ['mode', 'bar', 'the filter flips']], Murmur: [['vib', 'bar', 'the vibrato comes in turns'], ['link', 'bar', 'the two halves meet and part']], Smudge: [['gate', 'beat', 'the effects switch in rhythm']], Bounce: [['r1', 'bar', 'the tape turns round']], Envelope: [['loop', 'bar', 'the envelope runs round and round for part of the bar']], Operator: [['lock', 'bar', 'the ratios slip out of tune with each other, then lock']]
  };
  const STEPPED = {
    Phaser: [['stages', 'bar']], Ensemble: [['mode', 'bar']], Stutter: [['type', 'bar']], Petri: [['vari', 'bar']], Treadle: [['pat', 'bar']], Titan: [['t1', 'bar']], Facet: [['alg', 'bar']], Oddling: [['type', 'bar']],
    Totentanz: [['chord', 'bar']], Marrow: [['set', 'bar']], Satchel: [['eng', 'bar']], Chameleon: [['engine', 'bar']], Cubit: [['x', 'bar'], ['y', 'beat']], Vellum: [['engine', 'beat']], Molt: [['lshape', 'bar']], Helix: [['ratio', 'bar']],
    Wavetable: [['table', 'bar']], Undertone: [['d2', 'bar'], ['d3', 'bar']], Dimension: [['mode', 'bar']], StepMod: [['len', 'bar']]
  };
  const PACE = { bar: ['4BAR', '2BAR', 'BAR'], beat: ['1/2', '1/4'] };
  // event outputs that run at that pace: the clock, a clock divider set to it, or something that fires by chance
  function gateSources(pace) {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id];
      if (m.kind === 'Clock') out.push(`${id}.${pace === 'bar' ? 'BAR' : 'BEAT'}`);
      if (m.kind === 'Workout') for (let i = 1; i <= 8; i++) { const p = m.params['r' + i]; if (p && PACE[pace].includes(p.display())) out.push(`${id}.O${i}`, `${id}.O${i}`); }
      if (m.kind === 'Marbles' && E.cables.some(c => c.to.mod === id)) out.push(`${id}.T${ri(1, 3)}`);
      if (m.kind === 'Prime' && E.cables.some(c => c.to.mod === id)) out.push(`${id}.A${ri(1, 4)}`);
    }
    return out;
  }
  function gateTargets() {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id]; if (!heardBy(id)) continue;
      const free = k => m.params[k]?.modable && !m.params[k].locked && !E.findCable(id, '@' + k);
      for (const [k, pace, why] of GATED[m.kind] || []) if (free(k)) out.push({ id, k, pace, why });
      for (const [k, pace] of STEPPED[m.kind] || []) if (free(k)) out.push({ id, k, pace, why: `${m.params[k].label.toLowerCase()} steps to its neighbour in time`, step: 1 });
    }
    return out.filter(t => gateSources(t.pace).length);
  }
  const gateCables = () => modCables().filter(c => E.mods[c.to.mod].params[c.to.port.slice(1)].steps && E.mods[c.from.mod]?.outs[c.from.port]?.kind === 'ev');
  L.gatePack = () => {
    const ts = gateTargets(); if (!ts.length) return [];
    const t = pick(ts), p = E.mods[t.id].params[t.k], one = t.step ? 1 / (p.steps.length - 1) : 1;
    return [{ do: 'mod', from: pick(gateSources(t.pace)), to: `${t.id}.${t.k}`, depth: t.step && p.n + one > 1 ? -one : one, why: t.why }];
  };
  // words in a request that name an effect
  function fxWords(t) {
    const map = [[/reverb|hall|room|space|cathedral/i, 'Halls'], [/delay|echo/i, 'Echoes'], [/chorus|ensemble|flang|dimension/i, 'Ensemble'], [/phaser|phasing/i, 'Phaser'], [/distort|drive|fuzz|crush|bitcrush|saturat|fold/i, 'Heat'], [/frequency shift|bode|ring mod|barber/i, 'Bode'], [/resonat|sympathetic/i, 'Sympathy'], [/vowel|formant|talk|yoi/i, 'Vowel'], [/compress|sidechain|pump|ott|squash|glue/i, 'Pump'], [/stutter|glitch|beat repeat|tape stop|reverse/i, 'Stutter'], [/harmoni|pitch shift|shimmer|octaver/i, 'Prism'], [/cassette|lo-?fi|tape wobble|vhs/i, 'Cassette'], [/feedback network|chaos verb|black hole|drone/i, 'Horizon'], [/stereo filter|filter sweep|wah|twin filter/i, 'Twin']];
    const want = map.filter(([re]) => re.test(t)).map(([, ty]) => ty); if (!want.length) return [];
    const bass = ['titan', 'acid'].find(routed), lead = E.order.find(id => routed(id) && ['Analog', 'Chip', 'Bodies', 'Reel', 'Helix', 'Facet'].includes(E.mods[id].kind) && id !== bass) || bass;
    const onDrums = { Pump: 1, Stutter: 1 }, onBass = { Heat: 1, Vowel: 1 };
    return want.map(ty => ({ do: 'insert', type: ty, into: onDrums[ty] && routed('drums') ? 'drums' : onBass[ty] && bass ? bass : lead || 'drums', why: 'you asked for it' })).filter(a => E.mods[a.into]);
  }
  A.fxWords = fxWords; A.modTargets = modTargets;
  const modCables = () => E.cables.filter(c => c.to.port[0] === '@');
  const smoothMods = () => modCables().filter(c => !E.mods[c.to.mod].params[c.to.port.slice(1)].steps); // depth means nothing on a switch
  const modsIn = kind => E.order.filter(id => E.mods[id].kind === kind && E.cablesFrom(id).length);
  const modsInFx = kind => E.order.filter(id => E.mods[id].kind === kind && routed(id));
  // change something about the modulation already patched: rates, shapes, performer curves, chaos
  function modVariation(drama) {
    const o = modsIn('Orbit'), pf = modsIn('Performer'), at = modsIn('Attractor'), mc = smoothMods();
    const opts = [];
    if (o.length) { const id = pick(o), i = 1 + Math.floor(rnd() * 2); opts.push(() => [K(id, 'r' + i, drama ? pick([0.6, 0.67, 0.73, 0.8, 0.87]) : pick([0.07, 0.14, 0.2, 0.27]), drama ? 'LFO ' + i + ' snaps to a rhythmic rate' : 'LFO ' + i + ' slows to a long drift', 1200)], () => [K(id, 's' + i, rnd(), 'morph the LFO shape', 2500)]); if (drama) opts.push(() => [K(id, 'xmod', 0.3 + rnd() * 0.5, 'let the LFOs bend each other', 1500)]); }
    if (pf.length) { const id = pick(pf); opts.push(() => [{ do: 'performer', mod: id, lane: 1 + (rnd() < 0.4), preset: pick(drama ? ['WOB8', 'WOB16', 'WOB3', 'DUB', 'TALK', 'STUTTER', 'GATE'] : ['SWEEP', 'STAIRS', 'RISE', 'PUMP']), why: drama ? 'a new rhythm for the movement' : 'a calmer curve' }]); }
    if (at.length) { const id = pick(at); opts.push(() => [K(id, 'chaos', drama ? 0.75 + rnd() * 0.25 : 0.25 + rnd() * 0.25, drama ? 'more chaos' : 'calmer orbit', 2000)], () => [K(id, 'speed', drama ? 0.6 : 0.25, null, 1500)]); }
    if (mc.length) { const c = pick(mc), k = c.to.port.slice(1), d = E.mods[c.to.mod].params[k].modDepth; opts.push(() => [{ do: 'moddepth', mod: c.to.mod, key: k, depth: safeDepth(c.to.mod, k, drama ? Math.sign(d || 1) * Math.min(0.6, Math.abs(d) * 1.8 + 0.1) : d * 0.5), why: drama ? 'a big swing for this part' : 'just a hint of movement' }]); }
    return opts.length ? pick(opts)() : [];
  }
  A.modVariation = modVariation;
  // the song engine calls this as each section starts: builds ride the macro riser, choruses get big movement, verses small
  A.onSection = function (s) {
    const L = s.layer || 0;
    E.within(L, () => {
      if (s.role === 'build' || s.role === 'pre') for (const id of E.order) if (E.mods[id].kind === 'Macros' && E.cablesFrom(id, 'RISE').length) { E.mods[id].startBuild(s.bars); A.log('act', `<b>build</b> ${esc(E.mods[id].name)} rises over ${s.bars} bars into the next section`); }
      if (!A.busy || L !== viewTarget()) return;
      const drama = ['chorus', 'drop', 'post'].includes(s.role) ? true : ['verse', 'intro', 'outro', 'break', 'bridge'].includes(s.role) ? false : null;
      if (drama == null) return;
      { const dj = djSection(s.role); if (dj.length) A.fixQueue.push(...dj); }
      { const hw = [...ai.hwShift(s.role), ...(ai.studioShift?.(s.role) || [])]; if (hw.length) A.fixQueue.push(...hw); }
      const acts = modVariation(drama); if (acts.length) { A.fixQueue.push({ do: 'say', text: drama ? `${s.name}: bigger movement.` : `${s.name}: movement pulled back to a hint.` }, ...acts); A.lastModVar = performance.now(); }
    });
  };
  const MOVES = {
    'open filter': { fx: { energy: 0.5, bright: 1 }, ok: () => voiceCut().length, make: () => { const [m, k] = pick(voiceCut()); return [nudge(m, k, 0.08 + rnd() * 0.2, 'wants more brightness', 1500 + rnd() * 2500)]; } },
    'close filter': { fx: { energy: -0.4, bright: -1 }, ok: () => voiceCut().some(([m, k]) => E.mods[m].params[k].n > 0.27), make: () => { const [m, k] = pick(voiceCut().filter(([m, k]) => E.mods[m].params[k].n > 0.27)); const p = E.mods[m].params[k]; return [K(m, k, Math.max(0.24, p.n - (0.08 + rnd() * 0.2)), 'too bright, pulling it back', 1500 + rnd() * 2000)]; } },
    'more resonance': { fx: { energy: 0.3, bright: 0.3, chaos: 0.3 }, ok: () => routed('acid') || routed('titan'), make: () => routed('acid') ? [nudge('acid', 'res', 0.12, 'more squelch')] : [nudge('titan', 'res', 0.12)] },
    'less resonance': { fx: { energy: -0.2, bright: -0.2 }, ok: () => routed('acid') || routed('titan'), make: () => routed('acid') ? [nudge('acid', 'res', -0.12)] : [nudge('titan', 'res', -0.12)] },
    'more drive': { fx: { energy: 0.6, bright: 0.4, chaos: 0.2 }, ok: () => routed('acid') || routed('titan') || drumsOn(), make: () => { const o = [routed('acid') && ['acid', 'drive'], routed('titan') && ['titan', 'drive'], drumsOn() && ['drums', 'drive']].filter(Boolean); const [m, k] = pick(o); return [nudge(m, k, 0.15, 'needs more bite')]; } },
    'less drive': { fx: { energy: -0.5, bright: -0.3 }, ok: () => routed('acid') || routed('titan') || drumsOn(), make: () => { const o = [routed('acid') && ['acid', 'drive'], routed('titan') && ['titan', 'drive'], drumsOn() && ['drums', 'drive']].filter(Boolean); const [m, k] = pick(o); return [nudge(m, k, -0.15)]; } },
    'thicken drums': { fx: { energy: 0.6, motion: 1 }, ok: drumsOn, make: () => { const ins = pick(['CH', 'RS', 'CP', 'OH', 'SD', 'LT', 'HT']); const r = E.mods.drums.INST.indexOf(ins); const cur = E.mods.drums.pat[r].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', inst: ins, pattern: cur.split('').map(c => c === '.' && rnd() < 0.25 ? 'x' : c).join(''), why: 'busier groove' }]; } },
    'thin drums': { fx: { energy: -0.5, motion: -1 }, ok: drumsOn, make: () => { const ins = pick(['CH', 'RS', 'CP', 'OH', 'SD', 'LT', 'HT']); const r = E.mods.drums.INST.indexOf(ins); const cur = E.mods.drums.pat[r].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', inst: ins, pattern: cur.split('').map(c => c !== '.' && rnd() < 0.4 ? '.' : c).join(''), why: 'leave some space' }]; } },
    'drop kick': { fx: { energy: -0.9 }, ok: () => drumsOn() && !E.mods.drums.mute[0], make: () => [{ do: 'mute', inst: 'BD', on: true, why: 'pull the kick for tension' }] },
    'bring kick': { fx: { energy: 0.9 }, ok: () => drumsOn() && E.mods.drums.mute[0], make: () => [{ do: 'mute', inst: 'BD', on: false, why: 'kick back in' }] },
    'mutate sequence': { fx: { novelty: 1, chaos: 0.3 }, ok: () => activeSeqs().length, make: () => {
      const id = pick(activeSeqs()), m = E.mods[id], r = rnd();
      const acc = [], sl = []; m.steps.forEach((s, i) => { if (s.a) acc.push(i); if (s.s) sl.push(i); });
      if (r < 0.2) { // a brand-new idea in the same register
        const c = compose(m.params.oct.choice <= 2 ? (rnd() < 0.5 ? 'bass' : 'acid') : rnd() < 0.3 ? 'chip' : 'lead', A.prof);
        return [{ do: 'steps', mod: id, ...c, why: 'fresh idea: ' + c.idea }];
      }
      const cur = m.steps.map(s => s.g ? s.n : null);
      if (r < 0.55) { const v = variation(cur, 'B'); return [{ do: 'steps', mod: id, notes: v.notes, ratchets: v.ratchets, accents: acc, slides: sl, why: 'develop the line: ' + v.why }]; }
      const notes = cur.slice(), k = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < k; i++) { const j = Math.floor(rnd() * 16), nb = notes[j - 1] ?? notes[j + 1] ?? 0; notes[j] = rnd() < 0.25 ? null : nb + pick([-3, -2, -1, 1, 2, 3, 4, 5]); }
      if (rnd() < 0.5) acc.push(Math.floor(rnd() * 16)); if (rnd() < 0.4) sl.push(Math.floor(rnd() * 16));
      return [{ do: 'steps', mod: id, notes: notes.map(v => v == null ? null : clamp(v, -7, 14)), accents: acc, slides: sl, why: 'nudge a few notes' }];
    } },
    'transpose': { fx: { novelty: 0.8 }, ok: () => activeSeqs().length, make: () => { const id = pick(activeSeqs()); return [K(id, 'trans', pick([-2, 0, 0, 2, 3, -3, 4]).toString(), 'harmonic shift')]; } },
    'wobble rate': { fx: { energy: 0.4, novelty: 0.9, motion: 0.6 }, ok: () => routed('titan'), make: () => [K('titan', 'wrate', pick(['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/4T']), 'switch the wobble rhythm', 300)] },
    'table morph': { fx: { novelty: 0.8, bright: 0.3 }, ok: () => routed('titan'), make: () => [K('titan', rnd() < 0.5 ? 'p1' : 'p2', rnd(), 'morph the wavetable', 1800), ...(rnd() < 0.3 ? [K('titan', 't1', pick(DSP.TABLES.map(t => t.name)))] : [])] },
    'more folds': { fx: { bright: 0.8, chaos: 0.7, energy: 0.3 }, ok: () => E.findCable('fold', 'IN') && routed('vcfq'), make: () => [nudge('fold', 'fold', 0.15, 'harsher harmonics')] },
    'fewer folds': { fx: { bright: -0.6, chaos: -0.4 }, ok: () => E.findCable('fold', 'IN') && routed('vcfq'), make: () => [nudge('fold', 'fold', -0.15)] },
    'radiation spike': { fx: { chaos: 1, motion: 0.6, energy: 0.3 }, ok: () => E.cablesFrom('geiger').length, make: () => [nudge('geiger', 'level', 0.25, 'turn the exposure up'), K('geiger', 'burst', clamp(0.4 + rnd() * 0.6))] },
    'radiation calm': { fx: { chaos: -0.8, motion: -0.4 }, ok: () => E.cablesFrom('geiger').length, make: () => [nudge('geiger', 'level', -0.25)] },
    'patch modulation': { fx: { novelty: 1, motion: 0.5 }, ok: () => voiceCut().length && !E.cablesFrom('slope').some(c => c.to.port === 'CUT' || c.to.port === 'CV'), make: () => {
      const dests = [routed('acid') && 'acid.CUT', routed('titan') && 'titan.CUT', routed('lead') && 'lead.CUT', routed('vcfq') && 'vcfq.CV'].filter(Boolean);
      return [K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.4 + rnd() * 0.3), K('slope', 'fall', 0.4 + rnd() * 0.3), K('slope', 'level', 0.5 + rnd() * 0.4), P('slope.OUT', pick(dests), 'add slow movement')];
    } },
    'remove modulation': { fx: { novelty: 0.4, motion: -0.4 }, ok: () => E.cablesFrom('slope', 'OUT').length, make: () => [{ do: 'unpatch', to: (c => `${c.to.mod}.${c.to.port}`)(pick(E.cablesFrom('slope', 'OUT'))), why: 'let it settle' }] },
    'layer in': { fx: { energy: 0.6, novelty: 1 }, ok: () => ['chip', 'bodies', 'lead', 'titan', 'vcfq'].some(m => !routed(m)), make: () => {
      const options = [!routed('bodies') && rnd() < 0.4 && 'bodies', !routed('chip') && 'chip', !routed('vcfq') && 'vcfq', !routed('lead') && !E.cablesFrom('seq2').length && 'lead'].filter(Boolean);
      if (!options.length) options.push(...['chip', 'vcfq'].filter(x => !routed(x)));
      const m = pick(options); if (!m) return [];
      if (m === 'bodies') return L.bodies(A.prof, bodyModel(), pick([1, 2, 4]));
      if (m === 'chip') return [P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'chip.NOTE', 'noise sequencer plays the chip voice'), K('chip', 'arp', pick(['MAJ', 'MIN', 'OCT'])), { do: 'route', mod: 'chip', level: 0.45, send: 0.3 }];
      if (m === 'vcfq') return L.geiger(A.prof);
      return L.lead(A.prof, pick(['JOVE', 'PROPHECY', 'ODYSSEY']));
    } },
    'layer out': { fx: { energy: -0.6, novelty: 0.5 }, ok: () => E.order.filter(id => kindIs(id, ...VOICE_KINDS) && routed(id)).length > 2, make: () => { const m = pick(E.order.filter(id => kindIs(id, ...VOICE_KINDS) && routed(id) && id !== 'acid' && id !== 'titan')); if (!m) return []; const c = E.cables.find(c => c.from.mod === m && E.mods[c.to.mod]?.kind === 'Mixer'); return [{ do: 'unpatch', to: `${c.to.mod}.${c.to.port}`, why: 'thin the arrangement' }]; } },
    'switch pattern': { fx: { novelty: 0.9, energy: 0.1 }, ok: () => activeSeqs().some(id => !E.mods[id].songOn && [0, 1, 2, 3, 4, 5, 6, 7].filter(i => E.mods[id].hasNotes(i)).length > 1), make: () => {
      const id = pick(activeSeqs().filter(id => !E.mods[id].songOn && [0, 1, 2, 3, 4, 5, 6, 7].filter(i => E.mods[id].hasNotes(i)).length > 1)), m = E.mods[id];
      const opts = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== m.cur && m.hasNotes(i));
      return [{ do: 'select', mod: id, pat: pick(opts), why: 'move the arrangement on' }];
    } },
    'write variation': { fx: { novelty: 1.1, chaos: 0.2 }, ok: () => activeSeqs().some(id => !E.mods[id].songOn), make: () => {
      const id = pick(activeSeqs().filter(id => !E.mods[id].songOn)), m = E.mods[id];
      const slot = [0, 1, 2, 3, 4, 5, 6, 7].find(i => i !== m.cur && !m.hasNotes(i)) ?? [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== m.cur)[Math.floor(rnd() * 7)];
      const v = variation(m.pats[m.cur].map(s => s.g ? s.n : null), pick(['B', 'B', 'D']));
      return [{ do: 'pattern', mod: id, pat: slot, ...v, accents: m.pats[m.cur].map((s, i) => s.a ? i : -1).filter(i => i >= 0), why: 'new variation: ' + v.why }, { do: 'select', mod: id, pat: slot }];
    } },
    'add layer': { fx: { energy: 0.6, novelty: 1.3 }, ok: () => E.order.length <= 26 && performance.now() - (A.lastAdd || 0) > 45000, make: () => { A.lastAdd = performance.now(); return newLayer(A.prof, new Set(CORE_IDS), rnd() < 0.5); } },
    // ----- the wishlist modules: add them when the music needs them, then play them -----
    'add envelope': { fx: { energy: 0.5, novelty: 1.2, motion: 0.5 }, ok: () => canAdd() && !E.mods.contour && envTargets().length, make: () => { A.lastAdd = performance.now(); const [v, trig] = pick(envTargets()); return [{ do: 'say', text: `Adding a function generator so every note plucks the ${E.mods[v].name} filter.` }, ...L.contourEnv(v, trig)]; } },
    'add lfo swarm': { fx: { novelty: 1.2, motion: 0.9 }, ok: () => canAdd() && !E.mods.swarm && freeCV().length, make: () => { A.lastAdd = performance.now(); const d = freeCV().sort(() => rnd() - 0.5).slice(0, 3); return [{ do: 'say', text: 'Adding eight related LFOs so several knobs drift at once.' }, ...L.swarmTo(d, pick(['1 BAR', '2 BAR', '4 BAR']))]; } },
    'add grains': { fx: { novelty: 1.3, energy: 0.2, chaos: 0.3 }, ok: () => canAdd() && !E.mods.grains && grainSources().length, make: () => { A.lastAdd = performance.now(); const v = pick(grainSources()); return [{ do: 'say', text: `Sending ${E.mods[v].name} into a granular processor for texture.` }, ...L.grainsOn(v, { pitch: pick(['0', '+12', '-12', '+7']), size: 0.4 + rnd() * 0.4, fb: A.prof.tr.chaos * 0.4 })]; } },
    'add clock brain': { fx: { energy: 0.5, motion: 1, novelty: 1.1 }, ok: () => canAdd() && !E.mods.work && drumsOn(), make: () => { A.lastAdd = performance.now(); return [{ do: 'say', text: 'Adding a clock brain for euclidean extra hits.' }, ...L.workoutDrums(pick(['RS', 'CB', 'CP', 'CH']), pick(['1/16', '1/8T', '1/16T']), pick([3, 5, 7, 9]), 0.8)]; } },
    'add random melody': { fx: { novelty: 1.3, chaos: 0.5, energy: 0.3 }, ok: () => canAdd() && !E.mods.marbles && idleVoices().length, make: () => { A.lastAdd = performance.now(); const v = pick(idleVoices()); return [{ do: 'say', text: `Letting a random generator play ${E.mods[v].name}, in key.` }, ...L.marblesLayer(A.prof, v)]; } },
    'add sample and hold': { fx: { novelty: 1, chaos: 0.8, motion: 0.6 }, ok: () => canAdd() && !E.mods.tools && freeCV().length, make: () => { A.lastAdd = performance.now(); const trig = E.mods.marbles ? 'marbles.T2' : E.mods.work ? 'work.O3' : 'clock.BEAT'; return [{ do: 'say', text: 'Adding sample and hold for stepped random movement.' }, ...L.shTo(pick(freeCV()), trig)]; } },
    'add drum map': { fx: { energy: 0.4, motion: 0.7, novelty: 1.2 }, ok: () => canAdd() && !E.mods.terrain && drumsOn() && (freeIn('drums.TRIG') || freeIn('drums.TRIG2')), make: () => { A.lastAdd = performance.now(); return L.terrainDrums(A.prof, rnd() < 0.5); } },
    'explore the map': { fx: { novelty: 0.9, motion: 0.6 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length, make: () => [nudge('terrain', rnd() < 0.6 ? 'x' : 'y', (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.1), 'move across the drum map: a related groove', 2000)] },
    'map busier': { fx: { energy: 0.6, motion: 0.3 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.y.n < 0.8, make: () => [nudge('terrain', 'y', 0.12, 'a busier part of the map'), nudge('terrain', 'fill3', 0.08)] },
    'map sparser': { fx: { energy: -0.5, motion: -0.2 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.y.n > 0.15, make: () => [nudge('terrain', 'y', -0.12, 'a barer part of the map'), nudge('terrain', 'fill2', -0.06)] },
    'drum rolls': { fx: { chaos: 0.6, energy: 0.3 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.chaos.n < 0.5, make: () => [nudge('terrain', 'chaos', 0.15, 'more ghost notes and rolls', 1500)] },
    'add rhythm generator': { fx: { energy: 0.5, motion: 0.8, novelty: 1.2 }, ok: () => canAdd() && !E.mods.prime && drumsOn(), make: () => { A.lastAdd = performance.now(); return L.primeDrums(A.prof); } },
    'scroll rhythm': { fx: { novelty: 0.9, motion: 0.5 }, ok: () => E.mods.prime && E.cablesFrom('prime').length, make: () => [nudge('prime', 'prime', (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.1), 'scroll to another base rhythm', 1200)] },
    'reshape rhythm': { fx: { novelty: 0.6, motion: 0.6, energy: 0.1 }, ok: () => E.mods.prime && E.cablesFrom('prime').length, make: () => { const f = 'f' + (1 + Math.floor(rnd() * 4)); return [nudge('prime', f, (rnd() - 0.5) * 0.4, 'reshape one percussion line', 1500)]; } },
    'thin the rhythm': { fx: { energy: -0.4, motion: -0.2 }, ok: () => E.mods.prime && E.cablesFrom('prime').length && E.mods.prime.params.prob.n > 0.5, make: () => [nudge('prime', 'prob', -0.2, 'fewer extra hits, more space')] },
    // ----- logic modules: combine rhythms, turn moving voltages into hits -----
    'add logic rhythm': { fx: { novelty: 1.2, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.logic && drumsOn() && freeIn('drums.TRIG') && logicSources().length, make: () => {
      A.lastAdd = performance.now();
      const a = pick(logicSources()), fn = pick(['XOR', 'XOR', 'AND', 'ONEHOT']), inst = pick(['RS', 'LT', 'CP', 'HT']);
      const what = { XOR: 'only where they disagree', AND: 'only where they agree', ONEHOT: 'only where exactly one is on' }[fn];
      return [{ do: 'say', text: `Building a new drum part with logic: ${a.split('.')[0]} against the beat, ${what}.` },
        { do: 'add', type: 'Logic', id: 'logic', why: 'a logic gate that makes a third rhythm out of two' },
        P(a, 'logic.A', 'first rhythm'), P('clock.BEAT', 'logic.B', 'the beat as a square wave'), K('logic', 'fn', fn, `${fn}: ${what}`),
        K('drums', 'trigv', inst), K('drums', 'gap', '1/8', 'never a roll: the drum rests between hits'), P('logic.OUT', 'drums.TRIG', 'the combined rhythm plays a drum')];
    } },
    'add threshold trigger': { fx: { novelty: 1.1, chaos: 0.6, motion: 0.7 }, ok: () => canAdd() && !E.mods.cmp && cvSources().length && cmpTargets().length, make: () => {
      A.lastAdd = performance.now();
      const src = pick(cvSources()), to = pick(cmpTargets()), lvl = 0.2 + rnd() * 0.3, acts = [];
      acts.push({ do: 'say', text: `Turning ${src.split('.')[0]}'s movement into hits: every time it rises past ${lvl.toFixed(2)}, ${to.split('.')[0]} fires on the next 16th.` },
        { do: 'add', type: 'Compare', id: 'cmp', why: 'a comparator turns a moving voltage into triggers' },
        P(src, 'cmp.A', 'the voltage to watch'), K('cmp', 'thr', (lvl + 1) / 2, 'the level it has to cross'), K('cmp', 'hyst', 0.2, 'hysteresis so it does not chatter'), K('cmp', 'snap', '1/16', 'land the hits on the grid'));
      if (to === 'drums.TRIG') acts.push(K('drums', 'trigv', pick(['LT', 'HT', 'RS', 'CP'])), K('drums', 'gap', '1/8', 'never a roll'));
      acts.push(P('cmp.UP', to, 'each crossing fires it'));
      return acts;
    } },
    'logic busier': { fx: { energy: 0.5, motion: 0.5, novelty: 0.6 }, ok: () => ai.logicMods('Logic').some(id => !['OR', 'XOR'].includes(E.mods[id].params.fn.choice)), make: () => { const id = pick(ai.logicMods('Logic').filter(id => !['OR', 'XOR'].includes(E.mods[id].params.fn.choice))), fn = pick(['OR', 'XOR']); return [K(id, 'fn', fn, fn === 'OR' ? 'OR: every hit of both rhythms' : 'XOR: the off-beats between them')]; } },
    'logic sparser': { fx: { energy: -0.4, motion: -0.2, novelty: 0.5 }, ok: () => ai.logicMods('Logic').some(id => !['AND', 'ONEHOT'].includes(E.mods[id].params.fn.choice)), make: () => { const id = pick(ai.logicMods('Logic').filter(id => !['AND', 'ONEHOT'].includes(E.mods[id].params.fn.choice))), fn = pick(['AND', 'ONEHOT']); return [K(id, 'fn', fn, fn === 'AND' ? 'AND: only where they agree' : 'ONEHOT: one at a time')]; } },
    'move compare line': { fx: { novelty: 0.6, motion: 0.6, chaos: 0.3 }, ok: () => ai.logicMods('Compare').length, make: () => { const id = pick(ai.logicMods('Compare')), p = E.mods[id].params.thr, d = (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.1); return [K(id, 'thr', clamp(p.n + d, 0.3, 0.97), d < 0 ? 'lower the line: the switch stays on longer' : 'raise the line: fewer, later hits', 1500)]; } },
    'new mask': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => ai.logicMods('Timing').length, make: () => { const id = pick(ai.logicMods('Timing')), m = E.mods[id], mk = pick(LogicCore.MASKS.filter(x => x !== m.params.mask.choice)); return [K(id, 'mode', 'MASK', 'back to a step mask'), K(id, 'mask', mk, `mask ${mk}`)]; } },
    'phrase length': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => ai.logicMods('Count').length, make: () => { const id = pick(ai.logicMods('Count')), n = pick(['2', '4', '8'].filter(x => x !== E.mods[id].params.n.choice)); return [K(id, 'n', n, `phrases of ${n} bars`)]; } },
    'flip mode': { fx: { novelty: 0.6, chaos: 0.3 }, ok: () => ai.logicMods('Flip').length, make: () => { const id = pick(ai.logicMods('Flip')), md = E.mods[id].params.mode1.choice === 'TOGGLE' ? 'D' : 'TOGGLE'; return [K(id, 'mode1', md, md === 'D' ? 'D mode: holds still until its input changes' : 'toggle again: alternates every bar')]; } },
    'edge width': { fx: { novelty: 0.5, motion: 0.4, energy: 0.1 }, ok: () => ai.logicMods('Edge').length, make: () => { const id = pick(ai.logicMods('Edge')), w = E.mods[id].params.width.n; return [K(id, 'width', w > 0.2 ? 0 : 0.3 + rnd() * 0.3, w > 0.2 ? 'back to short triggers' : 'stretch the edges into gates')]; } },
    'add complex oscillator': { fx: { novelty: 1.3, motion: 0.4, bright: 0.1 }, ok: () => canAdd() && !E.mods.helix, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(CORE_IDS)), base = melody(A.prof);
      return [{ do: 'say', text: 'Adding a West Coast complex oscillator: FM into a wavefolder, with a timbre sequence that colours every note.' },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the complex oscillator' }, { do: 'add', type: 'Helix', id: 'helix', why: 'a complex oscillator voice' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'helix.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', 3), K(seq, 'gate', 0.5), K(seq, 'len', base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'a melody for the folds to colour' }, ...helixPatch('helix', A.prof, false), { do: 'route', mod: 'helix', level: 0.42, send: 0.35 }];
    } },
    'helix new colours': { fx: { novelty: 0.9, chaos: 0.3 }, ok: () => routed('helix'), make: () => { E.mods.helix.newSeq(); return [{ do: 'say', text: 'A new timbre sequence on the complex oscillator: every note gets a new colour.' }, nudge('helix', 'seqamt', (rnd() - 0.4) * 0.2)]; } },
    'helix fold': { fx: { bright: 0.3, energy: 0.3 }, ok: () => routed('helix') && E.mods.helix.params.timbre.n < 0.7, make: () => [nudge('helix', 'timbre', 0.12, 'fold the wave further', 1500)] },
    'helix soften': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('helix') && E.mods.helix.params.timbre.n > 0.15, make: () => [nudge('helix', 'timbre', -0.12, 'fewer folds, rounder tone', 1500), nudge('helix', 'fm', -0.06)] },
    'helix ratio': { fx: { novelty: 0.8 }, ok: () => routed('helix'), make: () => [K('helix', 'ratio', pick(['1', '3/2', '2', '5/2', '3', '7/2'].filter(r => r !== E.mods.helix.params.ratio.choice)), 'a new modulator ratio, a new set of overtones')] },
    'add 808 percussion': { fx: { novelty: 1.2, motion: 0.8, energy: 0.4 }, ok: () => canAdd() && !E.mods.sc808 && drumsOn(), make: () => { A.lastAdd = performance.now(); return L.sc808(A.prof); } },
    '808 new groove': { fx: { novelty: 1, motion: 0.6 }, ok: () => routed('sc808'), make: () => { const name = pick(Object.keys(SC808.GROOVES)), G = SC808.GROOVES[name]; return [{ do: 'say', text: `New SC-808 groove: ${G.why}.` }, ...sc808Groove(name, A.prof.tr.chaos * 0.5)]; } },
    '808 follow': { fx: { novelty: 0.9, motion: 0.6, energy: 0.2 }, ok: () => routed('sc808') && E.mods.sc808.INST.filter(ins => E.findCable('sc808', ins)).length < 3, make: () => sc808Follow(1) },
    '808 retune': { fx: { novelty: 0.6, bright: 0.1 }, ok: () => routed('sc808'), make: () => { const k = pick(['toms', 'congas']); return [K('sc808', k, clamp(E.mods.sc808.params[k].n + (rnd() < 0.5 ? -1 : 1) * (0.12 + rnd() * 0.15)), `retune the 808 ${k}`, 1800)]; } },
    '808 tom fill': { fx: { energy: 0.5, motion: 0.8 }, ok: () => routed('sc808'), make: () => { const m = E.mods.sc808, row = ins => m.pat[m.INST.indexOf(ins)].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', mod: 'sc808', inst: 'HT', pattern: row('HT').slice(0, 12) + 'x...', why: 'tom fill at the end of the bar' }, { do: 'drums', mod: 'sc808', inst: 'MT', pattern: row('MT').slice(0, 13) + 'x..' }, { do: 'drums', mod: 'sc808', inst: 'LT', pattern: row('LT').slice(0, 14) + 'xx' }]; } },
    '808 thin': { fx: { energy: -0.5, motion: -0.6 }, ok: () => routed('sc808') && E.mods.sc808.mute.filter(x => !x).length > 3, make: () => { const m = E.mods.sc808, on = m.INST.filter((ins, r) => !m.mute[r] && m.pat[r].some(Boolean)); return on.length > 1 ? [{ do: 'mute', mod: 'sc808', inst: pick(on), on: true, why: 'thin the 808 percussion out' }] : []; } },
    '808 thicken': { fx: { energy: 0.5, motion: 0.6 }, ok: () => routed('sc808') && E.mods.sc808.mute.some(Boolean), make: () => { const m = E.mods.sc808, off = m.INST.filter((_, r) => m.mute[r]); return [{ do: 'mute', mod: 'sc808', inst: pick(off), on: false, why: 'bring an 808 part back' }]; } },
    'add FM voice': { fx: { novelty: 1.3, energy: 0.2, bright: 0.1 }, ok: () => canAdd() && !E.mods.facet, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(CORE_IDS)), low = rnd() < 0.4, base = low ? bassLine(A.prof) : melody(A.prof);
      return [{ do: 'say', text: `Adding a four-operator FM voice${low ? ' for a second bass line' : ''}: sine operators bending each other into new tones.` },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the FM voice' }, { do: 'add', type: 'Facet', id: 'facet', why: 'an FM voice, a synthesis family the rack had not used' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'facet.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', low ? 1 : 3), K(seq, 'gate', low ? 0.7 : 0.5), K(seq, 'len', low ? 16 : base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: low ? 'a bass line for the FM voice' : 'a melody for the FM voice' }, ...facetPatch('facet', A.prof, low ? 'bass' : 'lead'), { do: 'route', mod: 'facet', level: low ? 0.5 : 0.42, send: low ? 0.1 : 0.3 }];
    } },
    'fm preset': { fx: { novelty: 0.9 }, ok: () => routed('facet'), make: () => { const pre = pick(Object.keys(Facet.PRESETS).filter(x => x !== E.mods.facet.params.patch.choice)); return [K('facet', 'patch', pre, `the FM voice switches to its ${pre.toLowerCase()} preset`), K('facet', 'tone', 0.5)]; } },
    'fm algorithm': { fx: { novelty: 0.8, chaos: 0.2 }, ok: () => routed('facet'), make: () => [K('facet', 'alg', pick(Facet.ALGS.map(a => a.name).filter(x => x !== E.mods.facet.params.alg.choice)), 'rewire the operators: same knobs, a new tone')] },
    'fm brighter': { fx: { bright: 0.3, energy: 0.3 }, ok: () => routed('facet') && E.mods.facet.params.bright.n < 0.65, make: () => [nudge('facet', 'bright', 0.12, 'more FM, more bite', 1500)] },
    'fm rounder': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('facet') && E.mods.facet.params.bright.n > 0.2, make: () => [nudge('facet', 'bright', -0.12, 'less FM, rounder tone', 1500), nudge('facet', 'fb', -0.1)] },
    'add gesture recorder': { fx: { novelty: 1.1, motion: 0.9 }, ok: () => canAdd() && !E.mods.scribe && E.mods.clock && modTargets().length, make: () => { A.lastAdd = performance.now(); return scribeLayer(A.prof); } },
    'gesture redraw': { fx: { novelty: 0.7, motion: 0.5 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => { const k = pick(Scribe.SHAPES.filter(x => x !== E.mods.scribe.shapeName)); return [{ do: 'scribe', shape: k }, { do: 'say', text: `Scribe draws a new ${k.toLowerCase()}.` }]; } },
    'gesture steps': { fx: { novelty: 0.5, motion: 0.3, chaos: 0.2 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => { const cur = E.mods.scribe.params.steps.choice; return [K('scribe', 'steps', cur === 'OFF' ? pick(['8', '16']) : 'OFF', cur === 'OFF' ? 'turn the smooth gesture into steps' : 'back to a smooth gesture')]; } },
    'gesture speed': { fx: { motion: 0.4, energy: 0.2 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => [K('scribe', 'speed', pick(['1/2', '1', '2'].filter(x => x !== E.mods.scribe.params.speed.choice)), 'the hand moves at a new speed')] },
    'loops degrade': { fx: { novelty: 0.4, motion: 0.2 }, ok: () => E.mods.spools && routed('spools'), make: () => { const d = E.mods.spools.params.degrade.n; return [K('spools', 'degrade', d > 0.3 ? 0 : clamp(0.4 + rnd() * 0.3), d > 0.3 ? 'fresh takes again' : 'each refresh keeps a ghost of the last take')]; } },
    'add bit sequencer': { fx: { novelty: 1.2, motion: 0.6, energy: 0.2 }, ok: () => canAdd() && !E.mods.tumbler && E.mods.clock, make: () => { A.lastAdd = performance.now(); return tumblerLayer(A.prof); } },
    'tumble order': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const k = pick(['diva', 'divb', 'divc']), cur = E.mods.tumbler.params[k].choice; return [K('tumbler', k, String(pick([1, 2, 3, 4, 5, 6, 7, 8].filter(x => x !== cur))), 'a new divider: the same notes in a new order')]; } },
    'tumble melody': { fx: { novelty: 0.9, motion: 0.3 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const n = 2 + Math.floor(rnd() * 3), out = []; for (let i = 0; i < n; i++) { const k = 1 + Math.floor(rnd() * 8); out.push(K('tumbler', 's' + k, String(clamp(E.mods.tumbler.params['s' + k].choice + pick([-2, -1, 1, 2, 3]), 0, 10)), i ? undefined : 'move a few notes of the line')); } return out; } },
    'tumble hold': { fx: { motion: -0.2, novelty: 0.4 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const m = E.mods.tumbler; m.held = !m.held; return [{ do: 'say', text: m.held ? 'Tumbler holds one note for a while (inhibit).' : 'Tumbler moves again.' }]; } },
    'freeze moment': { fx: { novelty: 0.7, motion: -0.4, energy: -0.2 }, ok: () => FreezeAll.plan && E.order.some(id => ['Grains', 'Cipher', 'Glacier', 'Spools'].includes(E.mods[id]?.kind) && routed(id)), make: () => { const on = !FreezeAll.isOn(), list = FreezeAll.plan(on); FreezeAll.sync(on); return [{ do: 'say', text: on ? 'Freeze all: every texture holds where it is, a suspended moment.' : 'Letting the frozen textures move again.' }, ...list.map(a => K(a.mod, a.key, a.val))]; } },
    'add dual arpeggiator': { fx: { novelty: 1.2, motion: 0.7, energy: 0.3 }, ok: () => canAdd() && !E.mods.weave, make: () => { A.lastAdd = performance.now(); return weaveLayer(A.prof); } },
    'arp pattern': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => E.mods.weave && E.cablesFrom('weave').length, make: () => { const k = rnd() < 0.6 ? 'a' : 'b'; return [K('weave', 'mode' + k, pick(Weave.MODES.filter(x => x !== E.mods.weave.params['mode' + k].choice)), `a new pattern for arp ${k.toUpperCase()}`)]; } },
    'arp calmer': { fx: { energy: -0.4, motion: -0.3 }, ok: () => E.mods.weave && E.cablesFrom('weave').length && (E.mods.weave.params.ratea.choice === '1/16' || E.mods.weave.params.probb.n > 0.5), make: () => E.mods.weave.params.ratea.choice === '1/16' ? [K('weave', 'ratea', '1/8', 'half speed: let the arp breathe')] : [nudge('weave', 'probb', -0.2, 'arp B plays fewer notes')] },
    'arp wider': { fx: { energy: 0.3, novelty: 0.4 }, ok: () => E.mods.weave && E.cablesFrom('weave').length && E.mods.weave.params.rangea.value < 1, make: () => [K('weave', 'rangea', '2', 'arp A climbs over two octaves')] },
    'arp chord colour': { fx: { novelty: 0.7 }, ok: () => E.mods.weave && E.cablesFrom('weave').length, make: () => [K('weave', 'chord', pick(Object.keys(Weave.CHORDS).filter(c => c !== E.mods.weave.params.chord.choice && c !== 'POWER')), 'a new chord colour for both arps')] },
    'add tape keyboard': { fx: { novelty: 1.2, energy: 0.1, bright: -0.1 }, ok: () => canAdd() && !E.mods.reel, make: () => { A.lastAdd = performance.now(); return L.reelLayer(A.prof); } },
    'add macro oscillator': { fx: { novelty: 1.2, motion: 0.3 }, ok: () => canAdd() && !E.mods.cham, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(E.order)), base = melody(A.prof);
      return [{ do: 'say', text: 'Adding Chameleon, a macro oscillator: one voice with eight engines, played through its own low-pass gate.' },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the macro oscillator' }, { do: 'add', type: 'Chameleon', id: 'cham', why: 'one voice, eight engines' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'cham.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', 3), K(seq, 'gate', 0.5), K(seq, 'len', base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'a line for the new voice' }, ...chamPatch('cham', A.prof, 'lead'), { do: 'route', mod: 'cham', level: 0.4, send: 0.35 }]; } },
    'macro engine': { fx: { novelty: 1, motion: 0.3 }, ok: () => routed('cham'), make: () => { const e = pick(Chameleon.ENGINES.filter(x => x !== E.mods.cham.engine && (x !== 'NOISE' || rnd() < 0.3))); return [K('cham', 'engine', e, `the macro oscillator switches to its ${e.toLowerCase()} engine: same notes, a new instrument`)]; } },
    'macro timbre': { fx: { bright: 0.2, motion: 0.4 }, ok: () => routed('cham'), make: () => [nudge('cham', 'timbre', (rnd() - 0.45) * 0.3, 'the timbre macro moves', 1500), nudge('cham', 'morph', (rnd() - 0.5) * 0.3, null, 1500)] },
    'macro harmonics': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => routed('cham'), make: () => [nudge('cham', 'harm', (rnd() - 0.5) * 0.35, 'new harmonics on the macro oscillator', 1200)] },
    'add wave cube': { fx: { novelty: 1.2, motion: 0.6, energy: 0.2 }, ok: () => canAdd() && !E.mods.cubit && E.mods.clock, make: () => { A.lastAdd = performance.now(); return cubitLayer(A.prof); } },
    'cube shape': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => { const c = E.mods.cubit, ax = pick(['x', 'y', 'y']); return [K('cubit', ax, String((c.params[ax].value + 1 + Math.floor(rnd() * 3)) % 8), ax === 'x' ? 'a new wave family: new melody, new rhythms' : 'the wave bends: the drum parts shift')]; } },
    'cube bits': { fx: { novelty: 0.5, chaos: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => [K('cubit', 'z', String(clamp(E.mods.cubit.params.z.value + (rnd() < 0.5 ? -1 : 1), 2, 7)), 'more or fewer levels: the steps get finer or chunkier')] },
    'cube thin': { fx: { energy: -0.2, motion: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').some(c => /BIT|ALL/.test(c.from.port)), make: () => [nudge('cubit', 'chance', (rnd() - 0.6) * 0.4, 'the bit-tap drums thin out or fill back in', 1500)] },
    'cube rate': { fx: { energy: 0.3, motion: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => [K('cubit', 'rate', pick(['1/2', '1', '2'].filter(r => r !== E.mods.cubit.params.rate.choice)), 'the clock walks the wave at a new speed')] },
    'add bouncing ball': { fx: { novelty: 1, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.rico && E.mods.clock && routed('drums'), make: () => { A.lastAdd = performance.now(); return ricoLayer(A.prof); } },
    'bounce shape': { fx: { novelty: 0.4, motion: 0.3 }, ok: () => E.mods.rico && E.cablesFrom('rico').length, make: () => [nudge('rico', 'bounce', (rnd() - 0.5) * 0.4, 'the ball bounces longer or dies quicker', 1500), nudge('rico', 'height', (rnd() - 0.5) * 0.3, null, 1500)] },
    'bounce drum': { fx: { novelty: 0.5 }, ok: () => E.mods.rico && E.cablesFrom('rico', 'HIT').length, make: () => [K('rico', 'drum', pick(['SD', 'LT', 'HT', 'CP', 'RS'].filter(d => d !== E.mods.rico.params.drum.choice)), 'the ball bounces on another drum'), K('rico', 'grid', pick(['FREE', '1/32', '1/16']))] },
    'drop the ball': { fx: { energy: 0.3, novelty: 0.3 }, ok: () => E.mods.rico && E.cablesFrom('rico', 'HIT').length && !E.mods.rico.q.length, make: () => [{ do: 'fire', mod: 'rico', type: 'drop', why: 'a bounce right now, as a fill' }] },
    'add drummer': { fx: { novelty: 0.9, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.flo && E.mods.clock && E.mods.drums?.kind === 'Drums' && routed('drums'), make: () => { A.lastAdd = performance.now(); return floLayer(A.prof); } },
    'fill style': { fx: { novelty: 0.5 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length, make: () => [K('flo', 'style', pick(Flourish.STYLES.filter(s => s !== E.mods.flo.params.style.choice)), 'the drummer changes the kind of fill'), K('flo', 'len', pick(['1 BEAT', '2 BEATS', '1 BAR']))] },
    'fill now': { fx: { energy: 0.4, novelty: 0.3 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length && !E.mods.flo.pending, make: () => [{ do: 'fire', mod: 'flo', type: 'fill', why: 'a fill at the end of this bar' }] },
    'drummer feel': { fx: { motion: 0.3, novelty: 0.2 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length, make: () => [nudge('flo', 'ghost', (rnd() - 0.5) * 0.3, 'more or fewer ghost snares', 1500), nudge('flo', 'vary', (rnd() - 0.5) * 0.3, null, 1500)] },
    'add stage sequencer': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.stride && E.mods.clock, make: () => { A.lastAdd = performance.now(); return strideLayer(A.prof); } },
    'stride rewrite': { fx: { novelty: 0.8 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => [{ do: 'stages', mod: 'stride', stages: strideStages(A.prof), why: 'new stages: a new line with the same feel' }] },
    'stride order': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => [K('stride', 'order', pick(Stride.ORDERS.filter(o => o !== E.mods.stride.params.order.choice && (o !== 'RANDOM' || rnd() < 0.4))), 'the same stages, walked in another order')] },
    'stride pulses': { fx: { motion: 0.4, novelty: 0.3 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => { const st = E.mods.stride.st.map(s => ({ ...s })), i = Math.floor(rnd() * 8), j = Math.floor(rnd() * 8); st[i].pul = clamp(st[i].pul + pick([-1, 1, 2]), 1, 6); st[j].rat = st[j].rat > 1 ? 1 : pick([2, 3]); return [{ do: 'stages', mod: 'stride', stages: st, why: 'a stage stretches and another one ratchets: the phrase shifts against the bar' }]; } },
    'add pattern filter': { fx: { novelty: 1, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.treadle && E.mods.clock && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const g = A.prof?.genre || '', calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, src = pick(spoolsSources());
      const pat = /house|techno|trance|disco/.test(g) ? pick(['OFFBEAT', 'EIGHTHS', 'TRANCE', 'GALLOP', 'KICK', 'KICK']) : /synthwave|pop|italo/.test(g) ? pick(['EIGHTHS', 'DOTTED', 'GALLOP']) : /hip|boom|lofi|funk|soul/.test(g) ? pick(['SYNC', 'BROKEN', 'TRESILLO']) : calm ? pick(['HALF', 'DOTTED', 'TRESILLO']) : pick(['TRESILLO', 'CLAVE', 'DOTTED', 'RANDOM']);
      const mode = calm ? 'FILTER' : pick(['FILTER', 'FILTER', 'BOTH', 'GATE']);
      return [{ do: 'say', text: `Adding Treadle on ${E.mods[src]?.name}: the ${pat.toLowerCase()} pattern ${mode === 'GATE' ? 'gates it' : 'pumps its filter'} in time, so a held sound becomes a rhythm.` },
        { do: 'insert', into: src, type: 'Treadle', id: 'treadle', set: { pat, mode, type: rnd() < 0.25 ? 'BP' : 'LP', base: calm ? 0.3 : 0.25 + rnd() * 0.15, depth: calm ? 0.35 : 0.45 + rnd() * 0.25, res: 0.15 + rnd() * 0.15, attack: 0.2, decay: calm ? 0.65 : 0.3 + rnd() * 0.25, accent: 0.4, floor: 0.15, mix: 0.9 }, why: 'a pattern-pumped filter' },
        P('clock.CLK', 'treadle.CLK', 'the pattern follows the clock')]; } },
    'pump pattern': { fx: { novelty: 0.6, motion: 0.4 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [K('treadle', 'pat', pick(Treadle.NAMES.filter(n => n !== E.mods.treadle.params.pat.choice)), 'the filter pumps to a new rhythm')] },
    'pump depth': { fx: { energy: 0.3, bright: 0.2 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [nudge('treadle', 'depth', (rnd() - 0.45) * 0.3, 'the pump opens wider or settles', 2000), nudge('treadle', 'decay', (rnd() - 0.5) * 0.2, null, 2000)] },
    'pump shift': { fx: { novelty: 0.4 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [K('treadle', 'shift', String(pick([2, 3, 4, 6, 8, 0].filter(x => x !== E.mods.treadle.params.shift.choice))), 'the same pattern, shifted against the beat')] },
    'pump to kick': { fx: { energy: 0.4, novelty: 0.3 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK') && routed('drums') && E.mods.treadle.params.pat.choice !== 'KICK', make: () => [K('treadle', 'pat', 'KICK', 'the sound now ducks under every kick and swells back, like sidechain pumping'), K('treadle', 'mode', 'GATE'), K('treadle', 'floor', 0.3), K('treadle', 'decay', 0.45)] },
    'add scope': { fx: { novelty: 0.5 }, ok: () => canAdd() && !E.mods.lens && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(spoolsSources()), modc = E.cables.find(c => c.to.port.startsWith('@') && E.mods[c.from.mod]);
      const acts = [{ do: 'say', text: `Adding Lens, a scope, to show what ${E.mods[src]?.name} is doing${modc ? ` and the ${E.mods[modc.from.mod]?.name} modulation moving it` : ''}.` },
        { do: 'add', type: 'Lens', id: 'lens', why: 'a scope to watch the patch' }, P(`${src}.${Object.keys(E.mods[src].outs).find(k => E.mods[src].outs[k].jt === 'audio') || 'OUT'}`, 'lens.A', 'the voice on channel A'), K('lens', 'view', 'WAVE'), K('lens', 'time', '20ms')];
      if (modc) acts.push(P(`${modc.from.mod}.${modc.from.port}`, 'lens.B', 'the modulation on channel B'), K('lens', 'time', '100ms'));
      return acts; } },
    'scope view': { fx: { novelty: 0.3 }, ok: () => E.mods.lens && E.findCable('lens', 'A'), make: () => [K('lens', 'view', pick(['WAVE', 'XY', 'SPECTRUM', 'METER'].filter(v => v !== E.mods.lens.params.view.choice)), 'a different look at the same sound')] },
    'add chaos synth': { fx: { novelty: 1.1, chaos: 0.8, motion: 0.5 }, ok: () => canAdd() && !E.mods.tangle, make: () => {
      A.lastAdd = performance.now(); const g = A.prof?.genre || '', calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, noisy = /noise|experimental|hecker|industrial/.test(g);
      const acts = [{ do: 'say', text: `Adding Tangle, a chaotic two-oscillator synth: one oscillator clocks a shift register that samples the other, so the sound falls into ${calm ? 'slow, half-repeating murmurs' : 'looping, stuttering patterns'} that never quite repeat.` },
        { do: 'add', type: 'Tangle', id: 'tangle', why: 'a Benjolin-style chaos voice' },
        K('tangle', 'f1', calm ? 0.45 + rnd() * 0.1 : 0.55 + rnd() * 0.15), K('tangle', 'f2', calm ? 0.15 + rnd() * 0.1 : 0.28 + rnd() * 0.15), K('tangle', 'r1', 0.2 + rnd() * 0.3), K('tangle', 'r2', 0.1 + rnd() * 0.2),
        K('tangle', 'loop', noisy ? 0.3 : 0.65 + rnd() * 0.3, 'how often new bits come in: higher locks the pattern'), K('tangle', 'cut', calm ? 0.3 : 0.38 + rnd() * 0.12, 'the filter kept low, nothing shrill'), K('tangle', 'res', 0.15 + rnd() * 0.2), K('tangle', 'mode', pick(['LP', 'LP', 'BP'])),
        { do: 'route', mod: 'tangle', level: noisy ? 0.36 : 0.24, send: 0.4 }];
      const tg = modTargets().filter(([mm]) => mm !== 'tangle');
      if (tg.length && rnd() < 0.5) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'tangle.RUNG', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.6, why: 'the rungler\'s steps as stepped modulation' }); }
      return acts; } },
    'tangle rates': { fx: { chaos: 0.5, novelty: 0.4 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'f2', (rnd() - 0.5) * 0.2, 'the clock oscillator speeds up or slows: the pattern changes length', 2000), nudge('tangle', 'f1', (rnd() - 0.5) * 0.12, null, 2000)] },
    'tangle loop': { fx: { chaos: 0.4, motion: 0.3 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'loop', (rnd() - 0.5) * 0.5, 'the shift register locks into a pattern or lets chaos in', 1500)] },
    'tangle filter': { fx: { bright: 0.1, motion: 0.4 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'cut', (rnd() - 0.55) * 0.2, 'the filter opens or closes on the chaos', 2500), nudge('tangle', 'rf', (rnd() - 0.5) * 0.3, null, 2500)] },
    'add warm filter': { fx: { novelty: 1, bright: -0.2, energy: 0.2 }, ok: () => canAdd() && !E.mods.kiln && kilnSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(kilnSources()), calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, g = A.prof?.genre || '', gritty = /techno|industrial|acid|noise|experimental/.test(g);
      const heat = calm ? 0.05 + rnd() * 0.12 : gritty ? 0.3 + rnd() * 0.2 : 0.15 + rnd() * 0.15, songy = typeof Song !== 'undefined' && Song.on;
      return [{ do: 'say', text: `Adding Kiln on ${E.mods[src]?.name}: a warm cascade filter that rounds off the top${heat > 0.3 ? ' and runs hot, so the sound thickens and growls a little' : ' and saturates gently inside its stages'}${songy ? '; it heats up in the loud sections' : ''}.` },
        { do: 'insert', into: src, type: 'Kiln', id: 'kiln', set: { slope: pick(['12dB', '18dB', '24dB', '24dB']), cut: calm ? 0.42 + rnd() * 0.1 : 0.48 + rnd() * 0.12, res: 0.12 + rnd() * 0.2, heat, body: 'ON', mode: rnd() < 0.2 ? 'LP+BP' : 'LP', follow: songy ? 'SONG' : 'OFF', mix: 1, level: 0.75 }, why: 'a warm, saturating filter' }]; } },
    'kiln heat': { fx: { energy: 0.3, chaos: 0.1 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => [nudge('kiln', 'heat', (rnd() - 0.55) * 0.25, 'the filter runs hotter or cools: more or less saturation', 3000)] },
    'kiln sweep': { fx: { motion: 0.5, bright: 0.1 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => [nudge('kiln', 'cut', (rnd() - 0.55) * 0.25, 'the warm filter opens or closes slowly', 4000), nudge('kiln', 'res', (rnd() - 0.5) * 0.15, null, 4000)] },
    'kiln slope': { fx: { novelty: 0.4 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => { const v = pick(['12dB', '18dB', '24dB'].filter(x => x !== E.mods.kiln.params.slope.choice)); return [K('kiln', 'slope', v, v === '12dB' ? 'a gentler, brighter slope that saturates most' : v === '24dB' ? 'the steepest slope: darker and rounder' : 'a middle slope')]; } },
    'add typed rhythm': { fx: { novelty: 1.1, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.scrawl && drumsOn() && E.mods.clock && (freeIn('drums.TRIG') || freeIn('drums.TRIG2')), make: () => {
      A.lastAdd = performance.now(); return scrawlOn(A.prof || {}); } },
    'retype a lane': { fx: { novelty: 0.6, motion: 0.4 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const m = E.mods.scrawl, lanes = [0, 1, 2, 3].filter(i => m.steps[i].length && !/e\(/.test(m.lines[i])); if (!lanes.length) return [];
      const i = pick(lanes), t = m.lines[i].split(''), idx = t.map((c, j) => j).filter(j => j % 4 !== 0 && /[.xo?r-]/.test(t[j])); if (!idx.length) return [];
      const j = pick(idx), was = t[j]; t[j] = was === '.' || was === '-' ? pick(['o', 'x', '?', 'o']) : rnd() < 0.3 ? 'r' : '.';
      return [{ do: 'type', mod: 'scrawl', lane: i, text: t.join(''), why: t[j] === '.' ? 'one hit taken out' : t[j] === 'r' ? 'a quick double hit' : t[j] === 'o' ? 'a ghost note added' : 'one hit added' }]; } },
    'polymeter lane': { fx: { novelty: 0.7, chaos: 0.3, motion: 0.4 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const m = E.mods.scrawl, i = pick([1, 2, 3]), [k, n] = pick([[3, 7], [2, 5], [5, 12], [4, 9], [3, 10], [5, 13]]);
      return [{ do: 'type', mod: 'scrawl', lane: i, text: `e(${k},${n},${Math.floor(rnd() * n)})`, why: `${k} hits over ${n} steps: this lane drifts against the bar and only lines up with it again now and then` }]; } },
    'scrawl a word': { fx: { novelty: 0.8, chaos: 0.2 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const w = pick(['patchmind', 'Tangle', 'oscillator', 'a boa constrictor', 'Ouagadougou', 'Kiln and Dial', 'sixteen', 'Eurorack', 'polymeter', 'the quiet hours', 'Aurora', 'rhythm', 'Analogue', 'idea']);
      return [{ do: 'type', mod: 'scrawl', lane: pick([2, 3]), text: `"${w}"`, why: `the word "${w}" as a rhythm: its vowels are the hits` }]; } },
    'scrawl drums': { fx: { novelty: 0.5 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => { const i = 1 + Math.floor(rnd() * 4), cur = E.mods.scrawl.params['d' + i].choice; return [K('scrawl', 'd' + i, pick(['SD', 'CP', 'RS', 'LT', 'HT'].filter(d => d !== cur)), 'the same typed rhythm on another drum')]; } },
    // Nerve: four related randoms on four knobs of one part, or across parts. Spread from the mood (calm keeps them together),
    // and a small chance of a twitch each bar so the movement has moments of nerves rather than constant jitter.
    // Bittern: two reed voices playing phrases to each other, always through a reverb or a dusky delay so they sit in a room.
    // Colour from the mood: calm and airy sets are breathy and slow to bloom, restless ones bite, rattle and argue.
    // Tidemark: reads a slow modulator already in the rack (Almanac's weather, Nerve, an Orbit or Swarm LFO) and turns it
    // into a melody on a voice and a rhythm on a stepped knob, so the rack's slow movement becomes something you hear.
    // Holdfast: a two-tap echo on a part. Later in the set the AI holds what it just heard as a loop, and can let the
    // part's own sequencer play that loop as pitched one-shots, then lets go again.
    // Switchyard: a part goes through a router. Scene A keeps it on its own path, B sends it only into a new effect on its
    // own mixer channel, C sends it both ways, D the effect again. Following the song: verses dry, breaks wet, choruses
    // both, so the same part sounds different from section to section without new notes.
    // Tableau: a small West Coast instrument that plays its own five-stage pattern on the clock, through a room. Calm sets
    // get slow pulses, long decays and gentle FM; restless ones get quicker pulses, more index and more mutation.
    // Sieve: a wavetable filter on a part. Drums get the VOICE table with React, so loud hits push the filter along and
    // the beat seems to talk; melodic parts get HARMONIC in the song's key or WOOD; calm sets let it scan slowly with the
    // two sides apart. Later the AI steps the frame, changes the table or the scan, or lets it follow the song's sections.
    'add wavetable filter': { fx: { novelty: 0.9, motion: 0.4 }, ok: () => canAdd() && !E.mods.sieve && sieveSources().length, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, src = pick(sieveSources()), calm = p.tr?.calm ?? 0.4, kind = E.mods[src]?.kind || '', drums = /Drum|808|Sampler|Break|Crate|Brk/i.test(kind + src);
      const table = drums ? pick(['VOICE', 'VOICE', 'WOOD']) : pick(Sieve.TABLES), scan = calm > 0.5 || rnd() < 0.4;
      const set = { table, pos: rnd() * 0.8, shift: 0.4 + rnd() * 0.2, focus: 0.3 + rnd() * 0.25, body: 0.25 + rnd() * 0.2, scan: scan ? 'ON' : 'OFF', rate: calm > 0.5 ? 0.1 + rnd() * 0.15 : 0.2 + rnd() * 0.25, depth: 0.4 + rnd() * 0.4,
        twin: 0.15 + calm * 0.3, react: drums ? 0.45 + rnd() * 0.3 : rnd() * 0.2, drive: 0.1 + rnd() * 0.2, mix: 0.6 + rnd() * 0.25, root: keyRoot(p), oct: pick(['2', '3']) };
      return [{ do: 'say', text: `Adding Sieve on ${E.mods[src]?.name}: a wavetable filter on the ${table.toLowerCase()} table${drums ? ', pushed along by the hits so the beat seems to talk' : ''}${scan ? ', scanning slowly with the left and right sides apart' : ''}.` },
        { do: 'insert', into: src, type: 'Sieve', id: 'sieve', set, why: 'a filter that changes shape, not just cutoff' }]; } },
    'sieve next frame': { fx: { novelty: 0.4, motion: 0.2 }, ok: () => routed('sieve') && E.mods.sieve.params.follow.choice === 'OFF', make: () => [nudge('sieve', 'pos', pick([-2, -1, 1, 2]) / 7, 'the filter moves to another frame', 2000)] },
    'sieve changes table': { fx: { novelty: 0.6 }, ok: () => routed('sieve'), make: () => [K('sieve', 'table', pick(Sieve.TABLES.filter(t => t !== E.mods.sieve.params.table.choice)), 'the filter takes its shapes from another table')] },
    'sieve scans': { fx: { novelty: 0.4, motion: 0.4 }, ok: () => routed('sieve'), make: () => E.mods.sieve.params.scan.choice === 'OFF' ? [K('sieve', 'scan', 'ON', 'the filter starts sweeping through its frames'), K('sieve', 'rate', 0.1 + rnd() * 0.3)] : [K('sieve', 'scan', 'OFF', 'the filter holds one shape')] },
    'sieve talks with the drums': { fx: { novelty: 0.5, energy: 0.1 }, ok: () => routed('sieve') && E.mods.sieve.v('react') < 0.3, make: () => [K('sieve', 'react', 0.5 + rnd() * 0.3, 'loud moments push the filter along the table')] },
    // the small feature: each song section gets its own frame
    'sieve follows the song': { fx: { novelty: 0.6, motion: 0.2 }, ok: () => routed('sieve') && typeof Song !== 'undefined' && Song.on && E.mods.sieve.params.follow.choice === 'OFF', make: () => [K('sieve', 'scan', 'OFF'), K('sieve', 'follow', 'SONG', 'each section of the song gets its own filter shape')] },
    // Whetstone: a tuned comb resonator on a part, in the song's key, so drums and noises ring at a pitch. The mood picks
    // the combs and the grit: calm sets get hollow tubes and chords with warm grit, restless ones strings and blocks that
    // jolt. Later the AI morphs between the combs, changes the grit, freezes the ringing, or lets it follow the breaks.
    'add tuned combs': { fx: { novelty: 0.9, motion: 0.3 }, ok: () => canAdd() && !E.mods.whet && whetSources().length, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, src = pick(whetSources()), calm = p.tr?.calm ?? 0.4, chaos = p.tr?.chaos ?? 0.3;
      const ca = calm > 0.55 ? pick(['TUBE', 'CHORD', 'GLASS']) : pick(Whetstone.COMBS), cb = pick(Whetstone.COMBS.filter(c => c !== ca));
      const grit = chaos > 0.55 ? pick(['BLOCKS', 'CRUSH', 'FOLD']) : pick(['WARM', 'WARM', 'FOLD', 'BLOCKS']);
      const set = { root: keyRoot(p), oct: pick(['2', '3', '3']), ca, cb, morph: rnd() * 0.4, fb: 0.6 + calm * 0.3, damp: 0.45 + rnd() * 0.25, grit, gamt: clamp(0.1 + chaos * 0.35, 0.05, 0.45),
        place: pick(['INSIDE', 'INSIDE', 'BEFORE', 'AFTER']), leech: chaos > 0.55 ? 0.6 + rnd() * 0.2 : 0.2 + rnd() * 0.15, mix: 0.3 + rnd() * 0.2, spread: 0.2 + rnd() * 0.3 };
      return [{ do: 'say', text: `Adding Whetstone on ${E.mods[src]?.name}: tuned combs that ring in ${set.root}, ${ca.toLowerCase()} turning towards ${cb.toLowerCase()}, with ${grit.toLowerCase()} grit ${set.place.toLowerCase()} the loop.` },
        { do: 'insert', into: src, type: 'Whetstone', id: 'whet', set, why: 'a part rings at a pitch, roughened' }]; } },
    'whetstone morphs': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => routed('whet'), make: () => { const v = E.mods.whet.v('morph'); return [nudge('whet', 'morph', v > 0.5 ? -0.35 : 0.35, 'the ringing turns from one comb to the other', 3000)]; } },
    'whetstone regrits': { fx: { novelty: 0.5, chaos: 0.2 }, ok: () => routed('whet'), make: () => [K('whet', 'grit', pick(Whetstone.GRITS.filter(g => g !== E.mods.whet.params.grit.choice)), 'the ringing is roughened another way'), nudge('whet', 'gamt', (rnd() - 0.5) * 0.15, 'more or less grit', 1500)] },
    'whetstone freezes': { fx: { novelty: 0.6, energy: -0.2 }, ok: () => routed('whet') && E.mods.whet.params.frz.choice === 'OFF' && E.mods.whet.params.follow.choice === 'OFF', make: () => [K('whet', 'frz', 'ON', 'the combs stop listening and hold what is ringing')] },
    'whetstone thaws': { fx: { energy: 0.1 }, ok: () => routed('whet') && E.mods.whet.params.frz.choice === 'ON' && E.mods.whet.params.follow.choice === 'OFF', make: () => [K('whet', 'frz', 'OFF', 'the combs listen again')] },
    // the small feature: the combs freeze through the song's breaks and bridges by themselves
    'whetstone holds the breaks': { fx: { novelty: 0.6, motion: 0.2 }, ok: () => routed('whet') && typeof Song !== 'undefined' && Song.on && E.mods.whet.params.follow.choice === 'OFF', make: () => [K('whet', 'follow', 'BREAKS', 'the ringing freezes through each break and lets go after')] },
    'add pulsing tableau': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.tab && E.mods.clock, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, calm = p.tr?.calm ?? 0.4, chaos = p.tr?.chaos ?? 0.3, fx = E.newId('halls', new Set([...CORE_IDS, ...E.order]));
      const rate = calm > 0.55 ? pick(['1/4', '1/2']) : pick(['1/8', '1/4', '1/4']), ratio = pick([0.5, 1, 1.5, 2, 2.5]);
      return [{ do: 'say', text: `Adding Tableau, a small West Coast instrument: it pulses every ${rate} through a ${pick([3, 4, 5])}-stage pattern of its own, one oscillator bending another into a wavefolder, through a low-pass gate so each note blooms and dies like struck wood.` },
        { do: 'add', type: 'Tableau', id: 'tab', why: 'a self-playing West Coast voice' }, K('tab', 'root', keyRoot(p)), K('tab', 'scale', keyScale(p)), K('tab', 'oct', pick(['3', '4'])), K('tab', 'pulser', 'CLOCK'), K('tab', 'rate', rate),
        K('tab', 'stages', pick(['3', '4', '5'])), K('tab', 'mutate', clamp(0.05 + chaos * 0.3, 0, 0.5)), K('tab', 'ratio', Math.log(ratio / 0.25) / Math.log(16)), K('tab', 'index', clamp(0.1 + chaos * 0.4, 0.05, 0.6)), K('tab', 'timbre', 0.15 + rnd() * 0.25),
        K('tab', 'gate', pick(['COMBO', 'COMBO', 'LOWPASS'])), K('tab', 'dec', clamp(0.25 + calm * 0.4, 0.15, 0.8)), K('tab', 'bright', 0.35 + rnd() * 0.25, 'kept soft at the top'),
        P('clock.CLK', 'tab.CLK', 'pulses on the clock'), { do: 'route', mod: 'tab', level: 0.3, send: 0.3 },
        rnd() < 0.6 ? { do: 'insert', into: 'tab', type: 'Halls', id: fx, set: { type: pick(['ROOM', 'HALL', 'PLATE']), decay: 0.5, shim: 0, mix: 0.3 }, why: 'a room for the voice' } : { do: 'insert', into: 'tab', type: 'Echoes', set: { mode: 'TAPE', time: 0.5, fb: 0.3, mix: 0.25 }, why: 'a tape echo behind it' }]; } },
    'tableau mutates': { fx: { novelty: 0.6, chaos: 0.3 }, ok: () => routed('tab'), make: () => [nudge('tab', 'mutate', 0.1, 'the pattern drifts more', 1500), nudge('tab', 'index', 0.08, 'the oscillators bend each other harder', 1500)] },
    'tableau settles': { fx: { chaos: -0.3, energy: -0.2 }, ok: () => routed('tab') && E.mods.tab.v('mutate') > 0.02, make: () => [K('tab', 'mutate', 0, 'the pattern holds still'), nudge('tab', 'index', -0.08, 'rounder tone', 1500)] },
    'tableau colour': { fx: { novelty: 0.5, bright: 0.1 }, ok: () => routed('tab'), make: () => [nudge('tab', 'timbre', (rnd() - 0.45) * 0.25, 'the wavefolder folds more or less', 1500), K('tab', 'ratio', pick([0.25, 0.5, 0.65, 0.75]), 'a new ratio between the two oscillators')] },
    // the small feature: Tableau leaves its own pattern and plays the melody's notes with its West Coast tone
    'tableau takes the tune': { fx: { novelty: 0.7, motion: 0.2 }, ok: () => routed('tab') && !E.findCable('tab', 'NOTE') && activeSeqs().length && E.mods.tab.params.pulser.choice === 'CLOCK', make: () => {
      const sq = pick(activeSeqs()); return [K('tab', 'pulser', 'ONCE', 'Tableau stops playing its own pattern'), P(sq + '.NOTE', 'tab.NOTE', 'and plays the melody instead, with a West Coast tone')]; } },
    'add path switcher': { fx: { novelty: 0.9, motion: 0.4 }, ok: () => canAdd() && !E.mods.yard && yardSources().length && E.order.length < E.RACK - 2, make: () => {
      A.lastAdd = performance.now(); const src = pick(yardSources()), taken = new Set([...CORE_IDS, ...E.order]), song = typeof Song !== 'undefined' && Song.on;
      const [type, set, word] = pick([['Echoes', { mode: 'TAPE', time: 0.5, fb: 0.4, mix: 0.7 }, 'a tape echo'], ['Halls', { type: pick(['BLOOM', 'HALL']), decay: 0.7, shim: 0, mix: 0.75 }, 'a big reverb'], ['Phaser', { stages: 8, rate: 0.12, regen: 0.4, mix: 0.7 }, 'a slow phaser']]);
      const fx = E.newId(Mods.TYPES[type].prefix, taken);
      return [{ do: 'say', text: `Adding Switchyard on ${E.mods[src]?.name}: a router with four scenes. A keeps it on its own path, B sends it only into ${word}, C sends it both ways.${song ? ' It follows the song: verses on their own path, breaks into the effect, choruses both.' : ''}` },
        { do: 'insert', into: src, type: 'Switchyard', id: 'yard', set: { glide: 0.15 + rnd() * 0.3, follow: song ? 'SONG' : 'OFF', scene: 'A' }, why: 'four ways for one part to travel' },
        { do: 'add', type, id: fx, why: 'the second path' }, ...Object.entries(set).map(([k, v]) => K(fx, k, v)), P('yard.O2', fx + '.IN', 'the second path goes into the effect'), { do: 'route', mod: fx, level: 0.3, send: 0.2 }]; } },
    'switchyard next scene': { fx: { novelty: 0.6, motion: 0.2 }, ok: () => E.mods.yard && E.cablesFrom('yard').length && E.mods.yard.params.follow.choice === 'OFF', make: () => { const s = E.mods.yard.params.scene.value; return [K('yard', 'scene', Switchyard.SC[(s + 1 + Math.floor(rnd() * 2)) % 4], 'the part takes another path')]; } },
    'switchyard follows the song': { fx: { novelty: 0.3 }, ok: () => E.mods.yard && typeof Song !== 'undefined' && Song.on && E.mods.yard.params.follow.choice === 'OFF', make: () => [K('yard', 'follow', 'SONG', 'the path changes with each section')] },
    // the small feature: the scene steps on each new phrase of a voice, through the router's stepped Scene knob
    'switchyard on the downbeat': { fx: { novelty: 0.5, motion: 0.4 }, ok: () => E.mods.yard && E.cablesFrom('yard').length && E.mods.yard.params.follow.choice === 'OFF' && E.mods.clock && !E.findCable('yard', 'NEXT'), make: () => {
      const id = E.newId('count', new Set([...CORE_IDS, ...E.order])); return [{ do: 'add', type: 'Count', id, why: 'counts bars for the router' }, P('clock.BAR', id + '.CLK', 'counts the bars'), K(id, 'n', pick(['4', '8'])), P(id + '.DIV', 'yard.NEXT', 'every few bars the part takes the next path')]; } },
    'add hold echo': { fx: { novelty: 0.9, motion: 0.4 }, ok: () => canAdd() && !E.mods.hfast && hfastSources().length, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, src = pick(hfastSources()), calm = p.tr?.calm ?? 0.4, chaos = p.tr?.chaos ?? 0.3, dub = /dub|ambient|boc|lofi|hiphop|saw2/.test(p.genre || '');
      const route = chaos > 0.55 ? pick(['CROSS', 'TANGLE']) : dub ? pick(['SERIES', 'CROSS']) : pick(Holdfast.ROUTES);
      const set = { ta: pick(['1/8', '3/16', '1/4']), tb: pick(['3/8', '1/2', '3/4']), fa: 0.3 + rnd() * 0.2 + (dub ? 0.1 : 0), fb: 0.25 + rnd() * 0.2, route, mode: rnd() < 0.65 ? 'HARDWARE' : 'MODERN',
        roll: 0.35 + rnd() * 0.25 - (dub ? 0.1 : 0), cut: 0.2 + rnd() * 0.15, wow: 0.1 + calm * 0.25, mix: 0.3 + rnd() * 0.12, root: keyRoot(p), loop: pick(['2 BEATS', '1 BAR', '1 BAR']) };
      return [{ do: 'say', text: `Adding Holdfast on ${E.mods[src]?.name}: a two-tap echo (${route.toLowerCase()}), ${set.mode === 'HARDWARE' ? 'each repeat a little darker and rougher' : 'clean repeats'}. Later it can hold what it heard as a loop and play it.` },
        { do: 'insert', into: src, type: 'Holdfast', id: 'hfast', set, why: 'echoes with a memory that can be held' }]; } },
    'holdfast holds': { fx: { novelty: 0.7, energy: -0.1 }, ok: () => routed('hfast') && E.mods.hfast.params.hold.choice === 'OFF', make: () => [K('hfast', 'hold', 'ON', 'the echo holds the last bar it heard and loops it')] },
    'holdfast lets go': { fx: { novelty: 0.3, energy: 0.1 }, ok: () => routed('hfast') && E.mods.hfast.params.hold.choice === 'ON', make: () => [K('hfast', 'pitch', 0.5), K('hfast', 'rev', 'OFF'), K('hfast', 'hold', 'OFF', 'the loop lets go and the echo listens again')] },
    'holdfast bends the loop': { fx: { novelty: 0.6, chaos: 0.2 }, ok: () => routed('hfast') && E.mods.hfast.params.hold.choice === 'ON', make: () => rnd() < 0.5 ? [K('hfast', 'pitch', pick([-12, -5, -7, 5, 7]) / 24 + 0.5, 'the held loop drops or climbs')] : [K('hfast', 'rev', E.mods.hfast.params.rev.choice === 'ON' ? 'OFF' : 'ON', 'the held loop turns around')] },
    'holdfast reroutes': { fx: { novelty: 0.4 }, ok: () => routed('hfast'), make: () => [K('hfast', 'route', pick(Holdfast.ROUTES.filter(r => r !== E.mods.hfast.params.route.choice)), 'the two taps feed each other differently')] },
    // the small feature: a melody's sequencer also plays the held loop, so the loop is chopped and pitched along with the tune
    'held loop follows the tune': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => routed('hfast') && E.mods.hfast.params.hold.choice === 'ON' && !E.findCable('hfast', 'NOTE') && activeSeqs().length, make: () => {
      const sq = pick(activeSeqs()); return [P(sq + '.NOTE', 'hfast.NOTE', 'the melody also plays the held loop, pitched to each note'), K('hfast', 'pads', 0.6)]; } },
    'add gesture reader': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.tide && E.mods.clock, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, calm = p.tr?.calm ?? 0.4;
      const SRC = [['alm', 'D'], ['alm', 'A'], ['nerve', 'A'], ['nerve', 'B'], ['orbit', 'O1'], ['swarm', 'OUT1'], ['chaos', 'X']].filter(([mm, o]) => E.mods[mm]?.outs?.[o]);
      const src = SRC.length ? pick(SRC) : null, nm = src ? E.mods[src[0]].name : null;
      const marks = String(pick(calm > 0.55 ? [3, 4, 5] : [4, 5, 6, 8]));
      const acts = [{ do: 'say', text: `Adding Tidemark: it reads ${src ? nm + "'s slow movement" : 'a wandering line of its own'} and cuts it into ${marks} zones. Each zone it enters plays a note, so the movement becomes a melody, and the faster it moves the more pulses it sends.` },
        { do: 'add', type: 'Tidemark', id: 'tide', why: 'slow movement turned into notes and rhythm' }, K('tide', 'root', keyRoot(p)), K('tide', 'scale', keyScale(p)), K('tide', 'oct', pick(['3', '4'])), K('tide', 'zones', marks),
        K('tide', 'space', 0.2 + rnd() * 0.2), K('tide', 'pace', 0.3 + rnd() * 0.3), K('tide', 'snap', calm > 0.55 ? '1/8' : pick(['1/16', '1/8'])), K('tide', 'wander', 0.25 + rnd() * 0.3), P('clock.CLK', 'tide.CLK', 'notes on the grid')];
      if (src) acts.push(P(`${src[0]}.${src[1]}`, 'tide.IN', `Tidemark reads ${nm}`));
      const voice = idleVoices().filter(v => routed(v))[0];
      if (voice) acts.push(P('tide.NOTE', voice + '.NOTE', `${E.mods[voice].name} plays the zones`));
      else { const taken = new Set([...CORE_IDS, ...E.order]), id = E.newId('tkeys', taken), bank = pick(['EPIANO', 'MARIMBA', 'PIANO']);
        acts.push({ do: 'add', type: 'Sampler', id, model: bank, why: 'something to play the zones' }, K(id, 'bank', bank), K(id, 'tone', 0.6, 'kept warm'), P('tide.NOTE', id + '.NOTE', 'Tidemark plays it'), { do: 'route', mod: id, level: 0.3, send: 0.35 },
          { do: 'insert', into: id, type: 'Halls', id: E.newId('halls', taken), set: { type: pick(['ROOM', 'HALL', 'BLOOM']), decay: 0.55, shim: 0, mix: 0.3 }, why: 'a room for the notes' }); }
      return acts; } },
    'tidemark more marks': { fx: { novelty: 0.4, energy: 0.2 }, ok: () => E.mods.tide && E.cablesFrom('tide').length && E.mods.tide.params.zones.choice < 8, make: () => [nudge('tide', 'zones', 1 / 6, 'more zones: a wider melody', 0)] },
    'tidemark fewer marks': { fx: { novelty: 0.3, energy: -0.2 }, ok: () => E.mods.tide && E.cablesFrom('tide').length && E.mods.tide.params.zones.choice > 3, make: () => [nudge('tide', 'zones', -1 / 6, 'fewer zones: a simpler line', 0)] },
    'tidemark pace': { fx: { motion: 0.4, energy: 0.1 }, ok: () => E.mods.tide && E.cablesFrom('tide').length, make: () => [nudge('tide', 'pace', (rnd() - 0.45) * 0.3, 'more or fewer movement pulses', 1500)] },
    // the small feature: MOVE steps a stepped knob, so the faster the rack's slow movement, the more often a part changes
    'tidemark moves a part': { fx: { novelty: 0.6, motion: 0.4 }, ok: () => E.mods.tide && E.cablesFrom('tide').length && !E.cablesFrom('tide').some(c => c.from.port === 'MOVE') && gateTargets().some(t => t.step), make: () => {
      const t = pick(gateTargets().filter(t => t.step)), p = E.mods[t.id].params[t.k], one = 1 / (p.steps.length - 1);
      return [K('tide', 'pace', 0.15, 'only bigger movements count'), { do: 'mod', from: 'tide.MOVE', to: `${t.id}.${t.k}`, depth: p.n + one > 1 ? -one : one, why: `each big movement moves ${E.mods[t.id].name} ${p.label.toLowerCase()} on one place` }]; } },
    'add reed duet': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.bittern && E.mods.clock, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, g = p.genre || '', calm = p.tr?.calm ?? 0.4, chaos = p.tr?.chaos ?? 0.3, airy = /ambient|saw2|hecker|drone|boc|dub/.test(g);
      const ans = chaos > 0.55 ? pick(['ARGUE', 'ECHO']) : calm > 0.55 ? pick(['HARMONY', 'ECHO']) : pick(Bittern.ANSWERS), fx = E.newId('halls', new Set(E.order));
      return [{ do: 'say', text: `Adding Bittern: two reed voices that play short phrases to each other (${ans.toLowerCase()}), breathy and woody, in a room of their own.` },
        { do: 'add', type: 'Bittern', id: 'bittern', why: 'a conversation of reeds over the rest' }, K('bittern', 'root', keyRoot(p)), K('bittern', 'scale', keyScale(p)), K('bittern', 'oct', airy ? '3' : pick(['3', '4'])), K('bittern', 'follow', 'SONG'), K('bittern', 'answer', ans),
        K('bittern', 'busy', clamp(0.25 + chaos * 0.4 - calm * 0.1, 0.15, 0.8)), K('bittern', 'swell', clamp(0.3 + calm * 0.4 + (airy ? 0.15 : 0), 0.1, 0.85)), K('bittern', 'bite', clamp(0.2 + chaos * 0.4, 0.1, 0.7)), K('bittern', 'rattle', clamp(chaos * 0.35 + rnd() * 0.1, 0, 0.45)),
        K('bittern', 'growl', clamp(0.1 + chaos * 0.3, 0.05, 0.45)), K('bittern', 'flutter', rnd() * 0.3), K('bittern', 'emph', 0.3 + rnd() * 0.2, 'kept soft at the top'),
        P('clock.CLK', 'bittern.CLK', 'phrases on the clock'), { do: 'route', mod: 'bittern', level: 0.3, send: 0.35 },
        rnd() < 0.6 ? { do: 'insert', into: 'bittern', type: 'Halls', id: fx, set: { type: pick(['HALL', 'BLOOM', 'ROOM']), decay: 0.6, shim: 0, mix: 0.35 }, why: 'a room for the reeds' }
          : { do: 'insert', into: 'bittern', type: 'Ensemble', set: { mode: 'ENSEMBLE', depth: 0.35, mix: 0.3 }, why: 'a little width on the reeds' }]; } },
    'reeds answer differently': { fx: { novelty: 0.6 }, ok: () => routed('bittern'), make: () => [K('bittern', 'answer', pick(Bittern.ANSWERS.filter(x => x !== E.mods.bittern.params.answer.choice)), 'the second reed answers in a new way')] },
    'reeds bind': { fx: { novelty: 0.4, energy: 0.1 }, ok: () => routed('bittern'), make: () => [K('bittern', 'bind', E.mods.bittern.params.bind.choice === 'ON' ? 'OFF' : 'ON', 'the two reeds fuse into one, or come apart')] },
    'reeds rattle': { fx: { chaos: 0.4, novelty: 0.5 }, ok: () => routed('bittern') && E.mods.bittern.v('rattle') < 0.5, make: () => [nudge('bittern', 'rattle', 0.12, 'the reeds split into rattling multiphonics', 1500), nudge('bittern', 'growl', 0.08, 'and buzz', 1500)] },
    'reeds breathe': { fx: { energy: -0.3, chaos: -0.3 }, ok: () => routed('bittern'), make: () => [nudge('bittern', 'rattle', -0.12, 'cleaner tone', 1500), nudge('bittern', 'swell', 0.12, 'more breath, slower blooms', 1500), nudge('bittern', 'busy', -0.1, 'fewer phrases', 1500)] },
    // the small feature: each reed phrase nudges the drums' next step on, so the band listens to the soloists
    'reeds lead a part': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => routed('bittern') && !E.cablesFrom('bittern').some(c => c.from.port === 'PULSE') && gateTargets().some(t => t.step), make: () => {
      const t = pick(gateTargets().filter(t => t.step)), p = E.mods[t.id].params[t.k], one = 1 / (p.steps.length - 1);
      return [{ do: 'mod', from: 'bittern.PULSE', to: `${t.id}.${t.k}`, depth: p.n + one > 1 ? -one : one, why: `each new reed phrase moves ${E.mods[t.id].name} ${p.label.toLowerCase()} on one place` }]; } },
    'add nervous randoms': { fx: { motion: 0.6, novelty: 0.7, chaos: 0.3 }, ok: () => canAdd() && !E.mods.nerve && E.mods.clock && modTargets().length >= 2, make: () => {
      A.lastAdd = performance.now(); const calm = A.prof?.tr?.calm ?? 0.4, chaos = A.prof?.tr?.chaos ?? 0.3;
      const spread = clamp(0.2 + chaos * 0.5 - calm * 0.15 + (rnd() - 0.5) * 0.2, 0.05, 0.9), spasm = clamp(0.06 + chaos * 0.2, 0.03, 0.3), rate = calm > 0.55 ? pick(['1/2', '1 BAR', '2 BARS']) : pick(['1/8', '1/4', '1/4', '1/2']);
      const tg = modTargets(), used = new Set(), take = () => { const pool = tg.filter(([mm, kk]) => !used.has(mm + '.' + kk)); const t = pick(pool); if (t) used.add(t[0] + '.' + t[1]); return t; };
      const outs = ['A', 'B', 'C', 'D'].slice(0, Math.min(tg.length, 2 + Math.floor(rnd() * 3))), nm = t => `${E.mods[t[0]]?.name} ${E.mods[t[0]]?.params[t[1]]?.label || t[1]}`;
      const ts = outs.map(() => take()).filter(Boolean);
      const acts = [{ do: 'say', text: `Adding Nerve: ${ts.length} random values that move ${spread < 0.3 ? 'nearly together' : spread > 0.6 ? 'mostly apart' : 'loosely together'} every ${rate}, on ${ts.map(nm).join(', ')}. Now and then it twitches for a moment.` },
        { do: 'add', type: 'Nerve', id: 'nerve', why: 'related random movement with moments of nerves' }, K('nerve', 'rate', rate), K('nerve', 'spread', spread), K('nerve', 'morph', 0.3 + rnd() * 0.6), K('nerve', 'drift', 0.2 + rnd() * 0.4), K('nerve', 'spasm', spasm), K('nerve', 'burst', pick(['1', '2', '2', '4'])),
        P('clock.CLK', 'nerve.CLK', 'steps on the clock')];
      ts.forEach((t, i) => acts.push({ do: 'mod', from: 'nerve.' + outs[i], to: `${t[0]}.${t[1]}`, depth: safeDepth(t[0], t[1], t[2]) * 0.7, why: i ? 'a cousin of the first value' : 'a value that wanders' }));
      return acts; } },
    'nerve settles': { fx: { energy: -0.2, chaos: -0.3 }, ok: () => E.mods.nerve && E.cablesFrom('nerve').length && E.mods.nerve.v('spasm') > 0.02, make: () => [nudge('nerve', 'spasm', -0.08, 'fewer twitches', 1500), nudge('nerve', 'spread', -0.15, 'the values move together again', 1500)] },
    'nerve frays': { fx: { energy: 0.2, chaos: 0.4, novelty: 0.4 }, ok: () => E.mods.nerve && E.cablesFrom('nerve').length, make: () => [nudge('nerve', 'spasm', 0.08, 'more twitches', 1500), nudge('nerve', 'spread', 0.15, 'the values pull apart', 1500)] },
    'nerve twitch': { fx: { novelty: 0.5, energy: 0.2 }, ok: () => E.mods.nerve && E.cablesFrom('nerve').length, make: () => { E.mods.nerve.twitch(E.ctx.currentTime + 0.05); return [{ do: 'say', text: 'Nerve twitches.' }]; } },
    // the small feature: a twitch steps a stepped knob, so a moment of nerves also changes a pattern or a type
    'twitch flips a part': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => E.mods.nerve && E.cablesFrom('nerve').length && !E.cablesFrom('nerve').some(c => c.from.port === 'SPASM') && gateTargets().some(t => t.step), make: () => {
      const t = pick(gateTargets().filter(t => t.step)), p = E.mods[t.id].params[t.k], one = 1 / (p.steps.length - 1);
      return [{ do: 'mod', from: 'nerve.SPASM', to: `${t.id}.${t.k}`, depth: p.n + one > 1 ? -one : one, why: `each twitch moves ${E.mods[t.id].name} ${p.label.toLowerCase()} on one place` }]; } },
    'add chord oracle': { fx: { novelty: 1, motion: 0.4, chaos: 0.2 }, ok: () => canAdd() && !E.mods.augur && !E.mods.dial && E.mods.clock && !(typeof Song !== 'undefined' && Song.on), make: () => { A.lastAdd = performance.now(); return augurOn(A.prof || {}); } },
    'oracle shifts a part': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => E.mods.augur && E.cablesFrom('augur').length && !E.cablesFrom('augur').some(c => c.from.port === 'CHANGE') && gateTargets().some(t => t.step), make: () => {
      const t = pick(gateTargets().filter(t => t.step)), p = E.mods[t.id].params[t.k], one = 1 / (p.steps.length - 1);
      return [{ do: 'mod', from: 'augur.CHANGE', to: `${t.id}.${t.k}`, depth: p.n + one > 1 ? -one : one, why: `whenever the oracle draws a new chord, ${E.mods[t.id].name} ${p.label.toLowerCase()} moves on one place too` }]; } },
    'loosen the oracle': { fx: { novelty: 0.7, chaos: 0.3 }, ok: () => E.mods.augur && E.cablesFrom('augur').length && E.mods.augur.v('lock') > 0.55, make: () => [nudge('augur', 'lock', -0.1 - rnd() * 0.1, 'the chord loop lets go a little: more new chords', 2000)] },
    'freeze the oracle': { fx: { novelty: -0.3, energy: 0.1 }, ok: () => E.mods.augur && E.cablesFrom('augur').length && E.mods.augur.v('lock') < 0.99, make: () => [K('augur', 'lock', 1, 'the loop is good: keep it exactly as it is')] },
    'colour the oracle': { fx: { novelty: 0.6, bright: 0.1 }, ok: () => E.mods.augur && E.cablesFrom('augur').length, make: () => [nudge('augur', 'colour', (rnd() - 0.4) * 0.25, 'the new chords stray further from the key, or come back to it', 1500)] },
    'add chord clock': { fx: { novelty: 1, motion: 0.4, energy: 0.1 }, ok: () => canAdd() && !E.mods.dial && E.mods.clock && !(typeof Song !== 'undefined' && Song.on), make: () => {
      A.lastAdd = performance.now(); return dialOn(A.prof || {}); } },
    'rewrite a chord': { fx: { novelty: 0.6 }, ok: () => E.mods.dial && E.cablesFrom('dial').length + (E.mods.dial.params.mode.choice === 'LEAD' ? 1 : 0) > 0, make: () => {
      const m = E.mods.dial, n = m.params.len.choice, i = n > 1 ? 1 + Math.floor(rnd() * (n - 1)) : 0, c = m.prog[i];
      const deg = rnd() < 0.5 ? c.deg % 7 : pick([0, 1, 2, 3, 4, 5].filter(d => d !== c.deg % 7)), shape = pick(['TRIAD', '7TH', 'SUS2', 'SUS4', 'ADD9', '6TH'].filter(x => x !== c.shape));
      return [K('dial', 'slot', String(i + 1), `chord ${i + 1} of the progression`), K('dial', 'deg', ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][deg]), K('dial', 'shape', shape, `now a ${shape.toLowerCase()} chord`)]; } },
    'chord clock direction': { fx: { novelty: 0.5, chaos: 0.2 }, ok: () => E.mods.dial, make: () => [K('dial', 'dir', pick(['FWD', 'REV', 'PING', 'RANDOM'].filter(x => x !== E.mods.dial.params.dir.choice)), 'the progression runs another way round the clock')] },
    'shift the chords': { fx: { novelty: 0.7, energy: 0.2 }, ok: () => E.mods.dial && E.mods.dial.params.mode.choice === 'LEAD', make: () => { const cur = Number(E.mods.dial.params.trans.choice), to = cur !== 0 && rnd() < 0.5 ? 0 : pick([-2, 2, 3, -3, 1, 4].filter(x => x !== cur)); return [K('dial', 'trans', (to > 0 ? '+' : '') + to, to === 0 ? 'the progression comes home to its key' : `the whole progression moves ${Math.abs(to)} step${Math.abs(to) > 1 ? 's' : ''} ${to > 0 ? 'up' : 'down'} the scale, and everything following it moves too`)]; } },
    'chord clock pace': { fx: { motion: 0.3, energy: -0.1 }, ok: () => E.mods.dial && E.mods.dial.params.every.choice !== 'ADV', make: () => [K('dial', 'every', E.mods.dial.params.every.choice === '1 BAR' ? '2 BARS' : '1 BAR', 'the chords change faster or linger')] },
    'add snare voice': { fx: { novelty: 1, energy: 0.3, motion: 0.2 }, ok: () => canAdd() && !E.mods.vellum && drumsOn() && E.mods.drums?.pat, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, g = p.genre || '', D = E.mods.drums, cnt = i => (D.pat[i] || []).filter(Boolean).length;
      const inst = cnt(2) > cnt(1) ? 'CP' : 'SD', soft = /ambient|boc|saw2|lofi|jazz|dub/.test(g);
      const eng = /dnb|jungle|break|funk|hiphop/.test(g) ? pick(['ANALOG', 'MODEL']) : /lofi|jazz|ambient|boc|dub/.test(g) ? pick(['GRAIN', 'MODEL']) : /techno|industrial|acid|experimental/.test(g) ? pick(['FM', 'ANALOG', 'MODEL']) : pick(Vellum.ENGINES);
      const what = { ANALOG: 'a classic analogue snare', MODEL: 'a modelled drumhead with buzzing wires', GRAIN: 'a soft, brushy scatter of grains', FM: 'a tight FM snare' }[eng];
      return [{ do: 'say', text: `Adding Vellum, a snare voice: ${what} takes over the ${inst === 'CP' ? 'clap' : 'snare'} part of the drum machine, a little different on every hit.` },
        { do: 'add', type: 'Vellum', id: 'vellum', why: 'a snare with its own engines' },
        K('vellum', 'engine', eng), K('vellum', 'from', inst), K('vellum', 'pitch', soft ? 0.35 + rnd() * 0.15 : 0.4 + rnd() * 0.25), K('vellum', 'decay', soft ? 0.45 + rnd() * 0.15 : 0.3 + rnd() * 0.2),
        K('vellum', 'timbre', 0.3 + rnd() * 0.4), K('vellum', 'color', soft ? 0.2 + rnd() * 0.15 : 0.3 + rnd() * 0.25, 'the wires kept warm, never fizzy'), K('vellum', 'random', 0.2 + rnd() * 0.15, 'every hit a little different'),
        P('drums.HITS', 'vellum.TRIG', 'Vellum follows the drum pattern'), { do: 'drummute', inst, on: true, by: 'vellum', why: 'Vellum replaces it' },
        { do: 'route', mod: 'vellum', level: soft ? 0.42 : 0.5, send: 0.15 }, { do: 'insert', into: 'vellum', type: 'Halls', set: { type: 'ROOM', decay: 0.25, shim: 0, mix: 0.16 }, why: 'a little room on the snare' }]; } },
    'snare engine': { fx: { novelty: 0.6 }, ok: () => routed('vellum'), make: () => [K('vellum', 'engine', pick(Vellum.ENGINES.filter(x => x !== E.mods.vellum.params.engine.choice)), 'the snare changes engine')] },
    'snare tune': { fx: { motion: 0.3, bright: 0.1 }, ok: () => routed('vellum'), make: () => [nudge('vellum', 'pitch', (rnd() - 0.5) * 0.2, 'the snare retuned', 1500), nudge('vellum', 'timbre', (rnd() - 0.5) * 0.3, null, 1500)] },
    'snare loosen': { fx: { chaos: 0.2, motion: 0.2 }, ok: () => routed('vellum'), make: () => [nudge('vellum', 'random', (rnd() - 0.4) * 0.2, 'more or less variation from hit to hit'), nudge('vellum', 'decay', (rnd() - 0.5) * 0.15, null, 1500)] },
    'bounce a part': { fx: { novelty: 0.6, energy: -0.05 }, ok: () => bounceSources().length && (E.mods.bounce ? E.mods.bounce.freeTrack() >= 0 : E.order.length < 33) && ((typeof LoadMeter !== 'undefined' && LoadMeter.heavy()) || E.order.length >= 24 || rnd() < 0.15), make: () => bounceOn(pick(bounceSources())) },
    'flip a tape track': { fx: { novelty: 0.6, chaos: 0.2 }, ok: () => E.mods.bounce && E.mods.bounce.state.includes('loop'), make: () => { const B = E.mods.bounce, ks = [0, 1, 2, 3].filter(k => B.state[k] === 'loop'), k = pick(ks) + 1, rev = B.params['r' + k].choice === 'FWD'; return [K('bounce', 'r' + k, rev ? 'REV' : 'FWD', rev ? 'the tape loop plays backwards' : 'the tape loop plays forwards again')]; } },
    'tape colour': { fx: { bright: -0.1, motion: 0.2 }, ok: () => E.mods.bounce && E.mods.bounce.state.includes('loop'), make: () => [nudge('bounce', 'tape', (rnd() - 0.45) * 0.3, 'more or less tape warmth on the bounced loops', 3000)] },
    'add animated filter': { fx: { novelty: 1, motion: 0.6 }, ok: () => canAdd() && !E.mods.molt && moltSources().length, make: () => { A.lastAdd = performance.now(); return moltOn(pick(moltSources()), A.prof || {}); } },
    'molt lfo': { fx: { motion: 0.5, novelty: 0.3 }, ok: () => E.mods.molt && E.cablesFrom('molt').length, make: () => [K('molt', 'lshape', pick(Molt.SHAPES.filter(x => x !== E.mods.molt.params.lshape.choice && (x !== 'SQR' || rnd() < 0.3))), 'the sweep takes another shape'), nudge('molt', 'lrate', (rnd() - 0.5) * 0.2, 'a different pace', 1500), nudge('molt', 'ldepth', (rnd() - 0.4) * 0.15, null, 2000)] },
    'molt sweep': { fx: { motion: 0.4, bright: 0.1 }, ok: () => E.mods.molt && E.cablesFrom('molt').length, make: () => [nudge('molt', 'cut', (rnd() - 0.55) * 0.2, 'the animated filter opens or closes', 3000), nudge('molt', 'sweep', (rnd() - 0.5) * 0.2, 'more or less push from the follower', 2000)] },
    'molt sidechain': { fx: { energy: 0.3, novelty: 0.6 }, ok: () => E.mods.molt && E.cablesFrom('molt').length && !E.findCable('molt', 'EXT') && E.mods.drums && routed('drums'), make: () => { const chop = rnd() < 0.35;
      return [P('drums.OUT', 'molt.EXT', chop ? 'the drums now chop the part' : 'the drums now push the filter on every hit'), K('molt', 'mode', chop ? 'GATE' : 'ENV'), K('molt', 'sweep', chop ? 0.6 : 0.25, chop ? null : 'a downward push: the part ducks on each hit')]; } },
    'molt envelope link': { fx: { motion: 0.5, novelty: 0.5 }, ok: () => E.mods.molt && E.cablesFrom('molt').length && !E.cablesFrom('molt').some(c => c.from.port === 'ENV') && modTargets().some(([mm]) => mm !== 'molt'), make: () => {
      const [mm, kk, sb] = pick(modTargets().filter(([mm]) => mm !== 'molt')), src = E.mods.molt.params.mode.choice === 'GATE' || E.findCable('molt', 'EXT') ? 'the drums' : 'the filtered part';
      return [{ do: 'mod', from: 'molt.ENV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.8, why: `Molt's follower also moves ${E.mods[mm]?.name} ${E.mods[mm]?.params[kk]?.label || kk}: ${src} steer another part` }]; } },
    'add touch pads': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.palm && E.mods.clock, make: () => { A.lastAdd = performance.now(); return palmLayer(A.prof || {}); } },
    'press a pad': { fx: { motion: 0.5, novelty: 0.4 }, ok: () => E.mods.palm && E.cablesFrom('palm').length, make: () => {
      const n = pick([1, 2, 3]), pr = Array.from({ length: n }, () => Math.floor(rnd() * 16)).filter(i => !E.mods.palm.skip[i]);
      return [{ do: 'pads', mod: 'palm', press: pr.length ? pr : [0], gap: 0.6 + rnd() * 1.2, why: n > 1 ? 'a few presses: the walk jumps around' : 'the walk jumps to another pad' }]; } },
    'reshape the pads': { fx: { novelty: 0.7, motion: 0.3 }, ok: () => E.mods.palm && E.cablesFrom('palm').length, make: () => {
      const cur = E.mods.palm.vals.slice(), n = 3 + Math.floor(rnd() * 4);
      for (let j = 0; j < n; j++) { const i = Math.floor(rnd() * 16); cur[i] = clamp(cur[i] + (rnd() - 0.5) * 0.5); }
      return [{ do: 'pads', mod: 'palm', values: cur, why: `${n} pads pushed up or down: the tune shifts a little` }]; } },
    'palm path': { fx: { novelty: 0.5, chaos: 0.2 }, ok: () => E.mods.palm && E.mods.palm.params.mode.choice === 'SEQ' && E.cablesFrom('palm').length, make: () => [K('palm', 'path', pick(Palm.PATHS.filter(x => x !== E.mods.palm.params.path.choice && (x !== 'RANDOM' || rnd() < 0.4))), 'the same pads, walked another way')] },
    // Almanac: a cycle of minutes on one knob, a slower one on another, and the weather on a third, so the set keeps
    // changing over minutes instead of repeating every few bars (Rae: avoid same-y loops)
    'add slow almanac': { fx: { motion: 0.5, novelty: 0.7 }, ok: () => canAdd() && !E.mods.alm && modTargets().length >= 2, make: () => {
      A.lastAdd = performance.now(); const calm = A.prof?.tr?.calm ?? 0.4, mins = pick(calm > 0.55 ? [4, 6, 8] : [2, 3, 4, 5]);
      const tg = modTargets(), used = new Set(), take = () => { const pool = tg.filter(([mm, kk]) => !used.has(mm + '.' + kk) && ![...used].some(u => u.startsWith(mm + '.'))); const t = pick(pool.length ? pool : tg.filter(([mm, kk]) => !used.has(mm + '.' + kk))); if (t) used.add(t[0] + '.' + t[1]); return t; };
      const a = take(), d = take(), b = rnd() < 0.5 ? take() : null, nm = t => `${E.mods[t[0]]?.name} ${E.mods[t[0]]?.params[t[1]]?.label || t[1]}`;
      const acts = [{ do: 'say', text: `Adding Almanac, a very slow modulator: one cycle takes ${mins} minutes. It turns ${nm(a)} slowly, and its weather drifts ${nm(d)}${b ? `, while a slower cycle moves ${nm(b)}` : ''}. Over a set, these never line up the same way twice.` },
        { do: 'add', type: 'Almanac', id: 'alm', why: 'changes that take minutes, not bars' }, K('alm', 'unit', 'MIN'), K('alm', 'len', (mins - 1) / 59), K('alm', 'shape', pick(['SINE', 'SINE', 'TRI', 'RISE'])), K('alm', 'phase', rnd()),
        { do: 'mod', from: 'alm.A', to: `${a[0]}.${a[1]}`, depth: safeDepth(a[0], a[1], a[2]), why: `one slow turn every ${mins} minutes` }];
      if (d) acts.push({ do: 'mod', from: 'alm.D', to: `${d[0]}.${d[1]}`, depth: safeDepth(d[0], d[1], d[2]) * 0.8, why: 'the weather: a drift nobody planned' });
      if (b) acts.push({ do: 'mod', from: 'alm.B', to: `${b[0]}.${b[1]}`, depth: safeDepth(b[0], b[1], b[2]) * 0.7, why: 'a slower cycle, out of step with the first' });
      return acts; } },
    'almanac season': { fx: { novelty: 0.4, motion: 0.2 }, ok: () => E.mods.alm && E.cablesFrom('alm').length, make: () => [nudge('alm', 'len', (rnd() - 0.5) * 0.1, 'the slow cycle gets longer or shorter'), K('alm', 'shape', pick(Almanac.SHAPES.filter(x => x !== E.mods.alm.params.shape.choice)), 'the seasons change shape')] },
    'almanac reach': { fx: { motion: 0.4, novelty: 0.4 }, ok: () => E.mods.alm && ['B', 'C', 'D'].some(o => !E.cablesFrom('alm').some(c => c.from.port === o)) && modTargets().length, make: () => {
      const o = pick(['B', 'C', 'D'].filter(o => !E.cablesFrom('alm').some(c => c.from.port === o))), [mm, kk, sb] = pick(modTargets());
      return [{ do: 'mod', from: `alm.${o}`, to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.7, why: o === 'D' ? 'the weather reaches another part' : 'another slow cycle, on another part' }]; } },
    // a new season turns a page: each time Almanac's slow cycle comes round, a stepped knob somewhere moves on one place
    'almanac turns a page': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => E.mods.alm && !E.cablesFrom('alm').some(c => c.from.port === 'TURN') && gateTargets().some(t => t.step), make: () => {
      const t = pick(gateTargets().filter(t => t.step)), p = E.mods[t.id].params[t.k], one = 1 / (p.steps.length - 1);
      return [{ do: 'mod', from: 'alm.TURN', to: `${t.id}.${t.k}`, depth: p.n + one > 1 ? -one : one, why: `every new season, ${E.mods[t.id].name} ${p.label.toLowerCase()} moves on one place` }]; } },
    'add slow climb': { fx: { motion: 0.6, novelty: 0.6 }, ok: () => canAdd() && !E.mods.climb && E.mods.clock && modTargets().length, make: () => {
      A.lastAdd = performance.now(); const [mm, kk, sb] = pick(modTargets()), name = E.mods[mm]?.name, lab = E.mods[mm]?.params[kk]?.label || kk;
      return [{ do: 'say', text: `Adding Climb, a slow staircase: ${name} ${lab} will step up every few bars over a phrase, then start again.` },
        { do: 'add', type: 'Climb', id: 'climb', why: 'a knob that climbs over a phrase' }, P('clock.CLK', 'climb.CLK'), K('climb', 'every', pick(['1', '2', '2', '4'])), K('climb', 'steps', pick(['3', '4', '4', '6'])), K('climb', 'shape', pick(['UP', 'UPDOWN', 'UPDOWN'])), K('climb', 'glide', 0.4), K('climb', 'reset', typeof Song !== 'undefined' && Song.on ? 'SECTION' : 'FREE'),
        { do: 'mod', from: 'climb.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb), why: 'one step further every few bars' }]; } },
    'drone pedal in breaks': { fx: { novelty: 0.4 }, ok: () => routed('mantle') && typeof Song !== 'undefined' && Song.on && !['HOLD', 'BREAKS'].includes(E.mods.mantle.params.follow.choice), make: () => [K('mantle', 'follow', 'BREAKS', 'the drone will hold its chord through the breakdowns and follow the song elsewhere')] },
    'add filter bank': { fx: { novelty: 1, motion: 0.7, bright: -0.1 }, ok: () => canAdd() && !E.mods.strata && bankSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(bankSources()), calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, ty = pick(['BP', 'MIX', 'BP', 'LP']);
      return [{ do: 'say', text: `Adding Strata, a bank of four filters, on ${E.mods[src]?.name}: the scanner walks the sound from band to band${calm ? ' over many bars, like a slow vowel' : ''}.` },
        { do: 'insert', into: src, type: 'Strata', id: 'strata', set: { route: rnd() < 0.3 ? 'CHAIN' : 'PARALLEL', type: ty, freq: 0.35 + rnd() * 0.2, spread: 0.35 + rnd() * 0.3, res: 0.15 + rnd() * 0.2, scan: rnd() * 0.5, width: 0.45, motion: calm ? pick(['8', '16']) : pick(['2', '4', '8']), depth: 0.6, mix: 0.85 }, why: 'a sweeping four-band filter bank' }]; } },
    'bank scan': { fx: { motion: 0.5, bright: 0.1 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [nudge('strata', 'scan', (rnd() - 0.5) * 0.5, 'the scanner moves to another band', 2500)] },
    'bank motion': { fx: { motion: 0.5, novelty: 0.3 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [K('strata', 'motion', pick(['OFF', '2', '4', '8', '16'].filter(x => x !== E.mods.strata.params.motion.choice)), 'the filter sweep changes speed')] },
    'bank type': { fx: { novelty: 0.5 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [K('strata', 'type', pick(['LP', 'BP', 'MIX'].filter(x => x !== E.mods.strata.params.type.choice)), 'the four filters change type'), K('strata', 'route', pick(['PARALLEL', 'CHAIN']))] },
    'add drone': { fx: { novelty: 1.1, motion: 0.4, energy: -0.3 }, ok: () => canAdd() && !E.mods.mantle, make: () => { A.lastAdd = performance.now(); const g = A.prof?.genre || ''; return L.mantleOn(A.prof, { dense: /hecker|noise|experimental/.test(g), dark: /saw2|ambient|dub|boc/.test(g) || undefined }); } },
    'drone voicing': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => routed('mantle'), make: () => { const v = pick(Mantle.VOICINGS.filter(x => x !== E.mods.mantle.params.voicing.choice && (x !== 'CLUSTER' || rnd() < 0.4))); return [K('mantle', 'voicing', v, `the drone re-voices as ${v.toLowerCase()}; the voices glide there one by one`)]; } },
    'drone breathe': { fx: { motion: 0.6, novelty: 0.3 }, ok: () => routed('mantle'), make: () => [nudge('mantle', 'breath', (rnd() - 0.4) * 0.3, 'the drone breathes deeper or shallower', 2500), nudge('mantle', 'rate', (rnd() - 0.5) * 0.25, null, 2500)] },
    'drone drift': { fx: { chaos: 0.4, novelty: 0.4 }, ok: () => routed('mantle'), make: () => [nudge('mantle', 'drift', (rnd() - 0.4) * 0.3, 'the voices wander further out of tune', 3000), nudge('mantle', 'beat', (rnd() - 0.5) * 0.2, null, 3000)] },
    'drone open': { fx: { bright: 0.3, energy: 0.2 }, ok: () => routed('mantle') && E.mods.mantle.params.tone.n < 0.6, make: () => [nudge('mantle', 'tone', 0.12, 'the drone opens up slowly', 4000), nudge('mantle', 'color', 0.08, null, 4000)] },
    'drone pedal': { fx: { novelty: 0.6, energy: -0.1 }, ok: () => routed('mantle') && E.mods.mantle.params.follow.choice !== 'HOLD', make: () => [K('mantle', 'follow', 'HOLD', 'the drone holds its chord as a pedal point while the song moves over it')] },
    'drone follow': { fx: { novelty: 0.3 }, ok: () => routed('mantle') && E.mods.mantle.params.follow.choice === 'HOLD', make: () => [K('mantle', 'follow', 'SONG', 'the drone lets go of its pedal and follows the chords again')] },
    'drone darken': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('mantle') && E.mods.mantle.params.tone.n > 0.15, make: () => [nudge('mantle', 'tone', -0.12, 'the drone sinks back into the dark', 4000), nudge('mantle', 'color', -0.08, null, 4000)] },
    'add time-stretch': { fx: { novelty: 1.1, motion: 0.3, energy: -0.2 }, ok: () => canAdd() && !E.mods.glacier && spoolsSources().length, make: () => { A.lastAdd = performance.now(); const g = A.prof?.genre, calm = g === 'ambient' || (A.prof?.tr?.calm ?? 0) > 0.5; return L.glacierOn(pick(spoolsSources()), { stretch: calm ? 0.8 : 0.55 }); } },
    'glacier freeze': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => E.mods.glacier && routed('glacier') && !E.mods.glacier.busy, make: () => { const r = E.mods.glacier.grab(); return [{ do: 'say', text: r === 'ok' ? 'Freezing the last few seconds into a new cloud.' : 'Glacier has nothing to freeze yet.' }]; } },
    'glacier smear': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => E.mods.glacier && routed('glacier'), make: () => { const st = E.mods.glacier.params.stretch.n; return [K('glacier', 'stretch', st > 0.6 ? clamp(0.35 + rnd() * 0.2) : clamp(0.75 + rnd() * 0.2), st > 0.6 ? 'a shorter stretch: the notes come back a little' : 'stretch further: pure cloud'), K('glacier', 'win', pick(['TIGHT', 'SMOOTH', 'VAST'].filter(x => x !== E.mods.glacier.params.win.choice)))]; } },
    'glacier drift': { fx: { motion: 0.4 }, ok: () => E.mods.glacier && routed('glacier'), make: () => [K('glacier', 'drift', clamp(rnd() * 0.5), 'the cloud\'s pitch wobble'), K('glacier', 'tone', clamp(0.3 + rnd() * 0.35), 'how warm the cloud is')] },
    'add vocoder': { fx: { novelty: 1.2, motion: 0.4, energy: 0.2 }, ok: () => canAdd() && !E.mods.cipher && vocoderMods().length && vocoderNotes().length, make: () => { A.lastAdd = performance.now(); return L.cipherOn(); } },
    'vocoder mouth': { fx: { novelty: 0.6, bright: 0.1 }, ok: () => routed('cipher'), make: () => [K('cipher', 'shift', clamp(0.2 + rnd() * 0.6), 'a bigger or smaller mouth'), K('cipher', 'q', clamp(0.35 + rnd() * 0.4))] },
    'vocoder voice': { fx: { novelty: 0.6 }, ok: () => routed('cipher'), make: () => [K('cipher', 'wave', pick(['SAW', 'PULSE', 'BUZZ'].filter(w => w !== E.mods.cipher.params.wave.choice)), 'a new carrier wave under the words')] },
    'vocoder freeze': { fx: { novelty: 0.6, motion: -0.1 }, ok: () => routed('cipher'), make: () => { const on = !E.mods.cipher.frozen; return [K('cipher', 'hold', on ? 'ON' : 'OFF', on ? 'freeze the vowel: the chords hold one mouth shape' : 'let the talker move the mouth again')]; } },
    // ----- Duet: the band listens to a player, a deck or another part of the patch -----
    'add listener': { fx: { novelty: 1.1, motion: 0.5 }, ok: () => canAdd() && !duetId() && listenSources().length && modTargets().length, make: () => { A.lastAdd = performance.now(); return L.listenerOn(pick(listenSources())); } },
    'follow your key': { fx: { novelty: 0.3 }, ok: () => { const d = duetMod(); return d && d.v('fkey') && d.key && (d.key.steady ?? 0) > 0.6 && Duet.band?.name !== d.key.name; }, make: () => L.duetRetune(duetMod()) },
    'strum groove': { fx: { motion: 0.6, energy: 0.2 }, ok: () => { const d = duetMod(); return d && d.v('groove') && d.playing && Math.max(...d.groove) > 1.5 && performance.now() - (A.lastGroove || 0) > 15000 && (drumsOn() || routedSeq('seq2')); }, make: () => { A.lastGroove = performance.now(); return L.duetGroove(duetMod()); } },
    'answer the player': { fx: { novelty: 0.7, energy: 0.3 }, ok: () => { const d = duetMod(); return d && d.v('space') && !d.playing && d.firstHeard && leadOf() && performance.now() - (A.lastAnswer || 0) > 12000; }, make: () => { A.lastAnswer = performance.now(); return L.duetAnswer(); } },
    'vocoder whisper': { fx: { bright: 0.2, motion: 0.2 }, ok: () => routed('cipher'), make: () => { const h = E.mods.cipher.params.hiss.n; return [K('cipher', 'hiss', h > 0.4 ? 0.15 : 0.55, h > 0.4 ? 'less breath' : 'more breath on the S and T sounds'), K('cipher', 'react', h > 0.4 ? 0.5 : 0.7)]; } },
    // ----- CDJ decks -----
    'add cdj decks': { fx: { novelty: 1.2, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.cdj && E.order.length <= 24 && (CDJ.lib.some(t => t.user) || E.running), make: () => { A.lastAdd = performance.now(); return L.cdjOn(); } },
    'dj bring in deck': { fx: { energy: 0.5, novelty: 0.9, motion: 0.4 }, ok: () => cdjM() && djIdle().length, make: () => {
      const m = E.mods.cdj, d = pick(djIdle()), o = m.decks[1 - d.i], live = o.playing && djLoud(m, o) > 0.15, ac = [djOp(d.i, 'sync', true, 'in time with the master'), ...djKeyMatch(d.i)];
      if (live) ac.push(K('cdj', 'low' + d.L, 0.12, 'bass cut on the incoming track'), K('cdj', 'vol' + d.L, 0.8), djOp(d.i, 'play', null, 'start it on the beat'), K('cdj', 'xf', 0.5, 'crossfader to the middle: both tracks', 7000), K('cdj', 'low' + o.L, 0.12, 'bass swap: the old bass out…', 400), K('cdj', 'low' + d.L, 0.5, '…the new bass in', 400), K('cdj', 'xf', d.i ? 0.94 : 0.06, `over to deck ${d.L}`, 6000));
      else ac.push(K('cdj', 'vol' + d.L, 0, null, 200), djOp(d.i, 'play', null, 'start it on the beat'), K('cdj', 'vol' + d.L, d.track.user ? 0.8 : 0.55, 'fade it in', 5000), K('cdj', 'xf', d.i ? 0.75 : 0.25));
      return ac;
    } },
    'dj crossfade': { fx: { novelty: 0.8, motion: 0.6 }, ok: () => { const m = cdjM(); return m && m.decks.every(d => d.playing && d.track); }, make: () => { const m = E.mods.cdj, to = m.v('xf') < 0.5 ? 1 : 0, a = m.decks[1 - to], b = m.decks[to]; return [K('cdj', 'low' + b.L, 0.15, 'bass cut on the incoming side'), K('cdj', 'xf', 0.5, 'blend', 6000), K('cdj', 'low' + a.L, 0.15, 'bass swap', 300), K('cdj', 'low' + b.L, 0.5, null, 300), K('cdj', 'xf', to ? 0.94 : 0.06, `over to deck ${b.L}`, 5000)]; } },
    'dj take out deck': { fx: { energy: -0.2, novelty: 0.3 }, ok: () => { const m = cdjM(); return m && m.decks.some(d => d.playing && djLoud(m, d) < 0.12) && djPlaying().length; }, make: () => { const m = E.mods.cdj, d = m.decks.find(x => x.playing && djLoud(m, x) < 0.12); return [djOp(d.i, 'stop', null, 'the old track has gone: stop it'), K('cdj', 'low' + d.L, 0.5), K('cdj', 'filt' + d.L, 0.5)]; } },
    'dj echo out': { fx: { energy: -0.6, novelty: 0.7, motion: 0.4 }, ok: () => djPlaying().length && (djPlaying().length > 1 || E.mods.cdj.decks.some(d => !d.track?.user)), make: () => { const d = pick(djPlaying()); return [K('cdj', 'fx' + d.L, 'ECHO', 'echo out'), K('cdj', 'fxb' + d.L, pick(['1/2', '3/4', '1'])), K('cdj', 'fxw' + d.L, 0.55, null, 400), K('cdj', 'vol' + d.L, 0, `deck ${d.L} fades into its echoes`, 3500), djOp(d.i, 'stop', null, 'echoes only'), { do: 'wait', sec: 2 }, K('cdj', 'fxw' + d.L, 0, null, 1500), K('cdj', 'vol' + d.L, 0.8, null, 200)]; } },
    'dj loop roll': { fx: { energy: 0.4, novelty: 0.8, chaos: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), b = pick([0.25, 0.25, 0.125, 0.5]); return [djOp(d.i, 'roll', b, 'a loop roll fill'), { do: 'wait', sec: 60 / E.bpm * pick([2, 4]) }, djOp(d.i, 'unroll', null, 'back in where the track would be')]; } },
    'dj loop': { fx: { energy: -0.1, novelty: 0.5, motion: -0.2 }, ok: () => djPlaying().some(d => !d.loop), make: () => { const d = pick(djPlaying().filter(x => !x.loop)); return [djOp(d.i, 'loop', pick([4, 8, 8, 16]), 'hold this phrase in a loop')]; } },
    'dj release loop': { fx: { energy: 0.3, novelty: 0.4 }, ok: () => djPlaying().some(d => d.loop && !d.roll && d.track.user), make: () => { const d = pick(djPlaying().filter(x => x.loop && !x.roll && x.track.user)); return [djOp(d.i, 'loopoff', null, 'let the track carry on')]; } },
    'dj filter sweep': { fx: { motion: 0.8, novelty: 0.6, bright: -0.2 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), hp = rnd() < 0.5; return [K('cdj', 'filt' + d.L, hp ? 0.78 : 0.2, hp ? 'high-pass sweep up' : 'low-pass sweep down', 3500), { do: 'wait', sec: 1.5 }, K('cdj', 'filt' + d.L, 0.5, 'open again', 2000)]; } },
    'dj bass kill': { fx: { energy: -0.5, novelty: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()); return [K('cdj', 'low' + d.L, 0, 'kill the bass for tension', 200), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'low' + d.L, 0.5, 'bass back on the bar', 150)]; } },
    'dj hot cue': { fx: { novelty: 0.9, chaos: 0.3 }, ok: () => djPlaying().some(d => d.track.cues.filter(c => c != null).length > 1), make: () => { const d = pick(djPlaying()), set = d.track.cues.map((c, i) => c == null ? -1 : i).filter(i => i >= 0); return [djOp(d.i, 'hot', pick(set), 'jump to another part of the track, on the beat')]; } },
    'dj beat fx': { fx: { novelty: 0.8, motion: 0.6 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), fx = pick(['FLANGER', 'PHASER', 'GATE', 'ECHO', 'REVERB', 'LOFI']); return [K('cdj', 'fx' + d.L, fx, `beat ${fx.toLowerCase()} on deck ${d.L}`), K('cdj', 'fxb' + d.L, pick(fx === 'GATE' ? ['1/8', '1/4'] : ['1/2', '1', '2', '4'])), K('cdj', 'fxw' + d.L, fx === 'GATE' ? 0.8 : 0.4, null, 1200), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'fxw' + d.L, 0, null, 1500)]; } },
    'dj backspin': { fx: { energy: -0.4, chaos: 0.8, novelty: 1 }, ok: () => djPlaying().length && (A.prof?.tr?.chaos ?? 0) > 0.3 && rnd() < 0.4, make: () => { const d = pick(djPlaying()); return [djOp(d.i, rnd() < 0.5 ? 'spin' : 'brake', null, 'stop the record'), { do: 'wait', sec: 60 / E.bpm * 4 }, djOp(d.i, 'hot', 0, 'and drop it again from the top'), djOp(d.i, 'start', null, 'play')]; } },
    // the CDJ's modular knobs: speed (tape stop, reverse), sample rate and bits, wow, drive
    'dj tape stop': { fx: { energy: -0.6, novelty: 0.9, chaos: 0.4 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), sp = E.mods.cdj.params['spd' + d.L].n; return [K('cdj', 'spd' + d.L, clamp((1 - 1 / Math.min(4, Math.max(1, E.mods.cdj.v('spr' + d.L)))) / 2), 'tape stop: the Speed knob winds down to a halt', 1400), { do: 'wait', sec: 60 / E.bpm * 2 }, K('cdj', 'spd' + d.L, sp, 'and back up to speed', 500)]; } },
    'dj reverse swell': { fx: { novelty: 1, chaos: 0.6, energy: -0.2 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), sp = E.mods.cdj.params['spd' + d.L].n; return [...(E.mods.cdj.v('spr' + d.L) < 1.6 ? [K('cdj', 'spr' + d.L, 0.66, 'wider Speed range, so it can go backwards')] : []), K('cdj', 'spd' + d.L, 0.02, 'Speed past the stop: the track plays backwards', 900), { do: 'wait', sec: 60 / E.bpm * 4 }, K('cdj', 'spd' + d.L, sp, 'forwards again on the bar', 300)]; } },
    'dj lofi': { fx: { bright: -0.5, novelty: 0.8, chaos: 0.3 }, ok: () => djPlaying().some(d => E.mods.cdj.params['srate' + d.L].n > 0.9), make: () => { const d = pick(djPlaying()); return [K('cdj', 'srate' + d.L, 0.45 + rnd() * 0.15, 'sample rate down: crunchy, dusty', 2000), K('cdj', 'bits' + d.L, 0.45 + rnd() * 0.2, 'fewer bits'), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'srate' + d.L, 1, 'full rate again', 1500), K('cdj', 'bits' + d.L, 1)]; } },
    'dj wow': { fx: { novelty: 0.6, motion: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), w = E.mods.cdj.params['wow' + d.L].n; return [K('cdj', 'wow' + d.L, w > 0.2 ? 0 : 0.35 + rnd() * 0.2, w > 0.2 ? 'tape steady again' : 'warped tape: wow and flutter', 1500)]; } },
    'dj drive': { fx: { energy: 0.4, bright: 0.2 }, ok: () => djPlaying().some(d => E.mods.cdj.params['drive' + d.L].n < 0.3), make: () => { const d = pick(djPlaying().filter(x => E.mods.cdj.params['drive' + x.L].n < 0.3)); return [K('cdj', 'drive' + d.L, 0.3 + rnd() * 0.2, 'push the track into saturation', 1200)]; } },
    'dj resample': { fx: { novelty: 0.9, motion: 0.3 }, ok: () => { const m = cdjM(); return m && E.running && m.decks.some(d => !d.rec && (!d.playing || djLoud(m, d) < 0.05) && !d.track?.user); }, make: () => { const m = E.mods.cdj, d = m.decks.find(x => !x.rec && (!x.playing || djLoud(m, x) < 0.05) && !x.track?.user); return [...(d.playing ? [djOp(d.i, 'stop')] : []), djOp(d.i, 'sync', true), djOp(d.i, 'rec', pick([1, 2, 4]), 'sample what the rack plays now onto deck ' + d.L)]; } },
    'add tape loops': { fx: { novelty: 1.1, motion: 0.6 }, ok: () => canAdd() && !E.mods.spools && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const s = spoolsSources(), g = A.prof?.genre; return L.spoolsOn(pick(s), { slow: g === 'ambient' || (A.prof?.tr?.calm ?? 0) > 0.5 || rnd() < 0.4 });
    } },
    'loops record': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => E.mods.spools && routed('spools'), make: () => { const n = E.mods.spools.captureAll(); return [{ do: 'say', text: n ? `Recorded ${n} fresh tape loops from what is playing now.` : 'The loops kept their old takes: nothing new on the input.' }]; } },
    'loops drift': { fx: { novelty: 0.6, motion: 0.5 }, ok: () => E.mods.spools && routed('spools'), make: () => { const k = 1 + Math.floor(rnd() * 4); return [K('spools', 'rate' + k, pick(Spools.RATES.filter(r => r !== E.mods.spools.params['rate' + k].choice && r !== '2')), `loop ${k} changes speed`), K('spools', 'len' + k, pick(['3', '5', '6', '7', '12']))]; } },
    'loops thicken': { fx: { energy: 0.2, motion: 0.3 }, ok: () => E.mods.spools && routed('spools') && [5, 6].some(k => E.mods.spools.params['lvl' + k].n < 0.1), make: () => { const k = E.mods.spools.params.lvl5.n < 0.1 ? 5 : 6; return [K('spools', 'lvl' + k, 0.45, `a ${k === 5 ? 'fifth' : 'sixth'} loop joins in`), K('spools', 'rate' + k, pick(['1/2', '-1/2']))]; } },
    'loops thin': { fx: { energy: -0.3 }, ok: () => E.mods.spools && routed('spools') && [1, 2, 3, 4, 5, 6].filter(k => E.mods.spools.params['lvl' + k].n > 0.1).length > 2, make: () => { const on = [1, 2, 3, 4, 5, 6].filter(k => E.mods.spools.params['lvl' + k].n > 0.1); const k = pick(on); return [K('spools', 'lvl' + k, 0, `loop ${k} fades out`)]; } },
    'add matrix mixer': { fx: { novelty: 1.1, motion: 0.3, chaos: 0.3 }, ok: () => canAdd() && !E.mods.lattice && latticeTargets().length >= 2, make: () => {
      A.lastAdd = performance.now(); const t = latticeTargets(), a = pick(t), b = pick(t.filter(x => x !== a));
      return L.latticeOn(a, b, rnd() < 0.25 + (A.prof?.tr?.chaos ?? 0.3) * 0.5);
    } },
    'matrix blend': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN2'), make: () => [K('lattice', 'x21', 0.5 + rnd() * 0.25, 'a new blend between the two voices'), K('lattice', 'x12', 0.5 + rnd() * 0.25)] },
    'matrix swap': { fx: { novelty: 0.9, energy: 0.1 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN2'), make: () => {
      const sw = E.mods.lattice.params.x11.n < 0.75; // swapped now? put them back
      return sw ? [K('lattice', 'x11', 1, 'the voices go back to their own channels'), K('lattice', 'x22', 1), K('lattice', 'x21', 0.6), K('lattice', 'x12', 0.6)]
        : [K('lattice', 'x21', 0.95, 'the voices trade channels, and each other\'s effects'), K('lattice', 'x12', 0.95), K('lattice', 'x11', 0.58), K('lattice', 'x22', 0.58)];
    } },
    'matrix feedback': { fx: { chaos: 0.5, motion: 0.4, novelty: 0.5 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN3'), make: () => [nudge('lattice', 'x33', (rnd() - 0.45) * 0.15, 'more or less loop feeding itself', 1500), K('lattice', 'loop', rnd() * 0.8, 'a new loop time, a new feedback pitch')] },
    'add low-pass gate': { fx: { novelty: 1.1, motion: 0.5, energy: -0.1 }, ok: () => canAdd() && !E.mods.lpg && lpgTargets().length, make: () => { A.lastAdd = performance.now(); const t = lpgTargets(); return L.lpgOn(t.includes('reel') ? 'reel' : pick(t)); } },
    'change tape': { fx: { novelty: 0.9 }, ok: () => routed('reel'), make: () => [K('reel', 'tape', pick(Object.keys(Reel.TAPES).filter(t => t !== E.mods.reel.params.tape.choice)), 'swap the tape for another instrument')] },
    'tape wobble': { fx: { novelty: 0.5, chaos: 0.4, motion: 0.3 }, ok: () => routed('reel'), make: () => [nudge('reel', 'wow', rnd() < 0.5 ? 0.15 : -0.15, 'more or less tape wobble', 1500)] },
    'tape chord': { fx: { novelty: 0.6, energy: 0.2 }, ok: () => routed('reel'), make: () => [K('reel', 'chord', pick(Object.keys(Reel.CHORDS).filter(c => c !== E.mods.reel.params.chord.choice)), 'a different chord shape on the tapes')] },
    'gate pluckier': { fx: { energy: 0.3, motion: 0.3 }, ok: () => E.mods.lpg && E.cablesFrom('lpg').length && E.mods.lpg.params.d1.n > 0.2, make: () => [nudge('lpg', 'd1', -0.12, 'shorter, woodier plucks')] },
    'gate ring': { fx: { energy: -0.2, bright: 0.2 }, ok: () => E.mods.lpg && E.cablesFrom('lpg').length && E.mods.lpg.params.d1.n < 0.8, make: () => [nudge('lpg', 'd1', 0.12, 'let the plucks ring longer')] },
    'grain freeze': { fx: { novelty: 1, motion: -0.3 }, ok: () => routed('grains'), make: () => [K('grains', 'freeze', E.mods.grains.frozen ? 'OFF' : 'ON', E.mods.grains.frozen ? 'let the grains follow the music again' : 'freeze the buffer and hold the texture')] },
    'grain shimmer': { fx: { bright: 0.6, novelty: 0.8 }, ok: () => routed('grains'), make: () => [K('grains', 'pitch', pick(['+12', '+7', '+24', '0', '-12']), 'change the grain pitch'), nudge('grains', 'spray', rnd() * 0.3 - 0.1)] },
    'grain smear': { fx: { energy: -0.3, novelty: 0.6, motion: 0.3 }, ok: () => routed('grains'), make: () => [nudge('grains', 'size', 0.15, 'longer grains, smoother wash', 1500), nudge('grains', 'dens', 0.12)] },
    'grain scatter': { fx: { energy: 0.3, chaos: 0.6, motion: 0.6 }, ok: () => routed('grains'), make: () => [nudge('grains', 'size', -0.18, 'short grains, more stutter', 900), nudge('grains', 'spray', 0.2)] },
    'swarm faster': { fx: { motion: 0.8, energy: 0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length && E.mods.swarm.v('sync') < 7, make: () => [nudge('swarm', 'sync', 1 / 7, 'faster movement')] },
    'swarm slower': { fx: { motion: -0.6, energy: -0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length && E.mods.swarm.v('sync') > 1, make: () => [nudge('swarm', 'sync', -1 / 7, 'slower movement')] },
    'swarm deeper': { fx: { motion: 0.6, chaos: 0.3, bright: 0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length, make: () => [nudge('swarm', 'depth', 0.12, 'more modulation depth')] },
    'marbles lock': { fx: { chaos: -0.8, novelty: -0.2 }, ok: () => E.mods.marbles && E.cablesFrom('marbles').length, make: () => [nudge('marbles', 'deja', 0.2, 'repeat the phrase, it found something good')] },
    'marbles loosen': { fx: { chaos: 0.8, novelty: 0.9 }, ok: () => E.mods.marbles && E.cablesFrom('marbles').length, make: () => [nudge('marbles', 'deja', -0.25, 'let the random line wander'), nudge('marbles', 'spread', rnd() * 0.2 - 0.1)] },
    'euclid shift': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.work && E.cablesFrom('work').length, make: () => [K('work', 'shift', String(Math.floor(rnd() * 16)), 'rotate the euclidean hits'), K('work', 'e8', String(pick([3, 5, 7, 9, 11])))] },
    'envelope snap': { fx: { energy: 0.4, bright: 0.3 }, ok: () => E.mods.contour && E.cablesFrom('contour').length && E.mods.contour.params.f1.n > 0.35, make: () => [nudge('contour', 'f1', -0.08, 'shorter, punchier envelope')] },
    'envelope bloom': { fx: { energy: -0.2, bright: 0.2 }, ok: () => E.mods.contour && E.cablesFrom('contour').length && E.mods.contour.params.f1.n < 0.75, make: () => [nudge('contour', 'f1', 0.08, 'longer envelope tail')] },
    'delay throw': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => true, make: () => [K('mixer', 'dfb', 0.7 + rnd() * 0.15, 'dub delay throw', 700), { do: 'wait', sec: 2 }, K('mixer', 'dfb', 0.35, null, 1200)] },
    'reverb wash': { fx: { energy: -0.3, bright: -0.2, novelty: 0.4 }, ok: () => true, make: () => [nudge('mixer', 'verb', 0.2, 'open up the space', 2000)] },
    'dry up': { fx: { energy: 0.2, bright: 0.1 }, ok: () => E.mods.mixer.v('verb') > 0.25, make: () => [nudge('mixer', 'verb', -0.2, 'tighten the space')] },
    // ----- effects and modulation -----
    'add modulation': { fx: { novelty: 1.2, motion: 1.2 }, ok: () => canAdd() && modTargets().length >= 2 && modsIn('Orbit').length + modsIn('Performer').length + modsIn('Attractor').length < 3, make: () => { A.lastAdd = performance.now(); return L.modPack(A.prof); } },
    'add effect': { fx: { novelty: 1.2, energy: 0.2 }, ok: () => canAdd() && E.order.filter(isFx).length < 6, make: () => { A.lastAdd = performance.now(); return L.fxPack(A.prof, 1); } },
    'add macro': { fx: { novelty: 0.9, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !modsIn('Macros').length && modTargets().length >= 2, make: () => { A.lastAdd = performance.now(); return L.macroPack(); } },
    'mod deeper': { fx: { motion: 1, energy: 0.3, chaos: 0.3 }, ok: () => smoothMods().some(c => Math.abs(E.mods[c.to.mod].params[c.to.port.slice(1)].modDepth) < 0.5), make: () => { const c = pick(smoothMods()), k = c.to.port.slice(1), d = E.mods[c.to.mod].params[k].modDepth; return [{ do: 'moddepth', mod: c.to.mod, key: k, depth: safeDepth(c.to.mod, k, d * (1.6 + rnd() * 0.6) || 0.3), why: 'push the movement harder' }]; } },
    'mod subtler': { fx: { motion: -0.8, energy: -0.2 }, ok: () => smoothMods().some(c => Math.abs(E.mods[c.to.mod].params[c.to.port.slice(1)].modDepth) > 0.08), make: () => { const c = pick(smoothMods()), k = c.to.port.slice(1); return [{ do: 'moddepth', mod: c.to.mod, key: k, depth: E.mods[c.to.mod].params[k].modDepth * 0.45, why: 'pull the movement back to a hint' }]; } },
    'lfo variation': { fx: { novelty: 0.8, motion: 0.7 }, ok: () => modsIn('Orbit').length || modsIn('Performer').length || modsIn('Attractor').length, make: () => modVariation(rnd() < 0.5) },
    'gate a switch': { fx: { novelty: 1.1, motion: 0.8, chaos: 0.3 }, ok: () => gateCables().length < 3 && gateTargets().length, make: () => L.gatePack() },
    'free a switch': { fx: { novelty: 0.5, chaos: -0.4 }, ok: () => gateCables().length, make: () => { const c = pick(gateCables()); return [{ do: 'unmod', mod: c.to.mod, key: c.to.port.slice(1), why: 'the gate has made its point, so the switch stays put' }]; } },
    'retarget modulation': { fx: { novelty: 0.9, motion: 0.5 }, ok: () => smoothMods().length && modTargets().length, make: () => { const c = pick(smoothMods()), [m, k, a, b] = pick(modTargets()); return [{ do: 'unmod', mod: c.to.mod, key: c.to.port.slice(1), why: 'that movement has had its turn' }, { do: 'mod', from: `${c.from.mod}.${c.from.port}`, to: `${m}.${k}`, depth: safeDepth(m, k, rnd() < 0.5 ? a : b), why: 'move something else instead' }]; } },
    'macro sweep': { fx: { energy: 0.7, motion: 1, novelty: 0.6 }, ok: () => modsIn('Macros').length, make: () => { const id = pick(modsIn('Macros')); return [K(id, 'm1', 0.85, 'open everything on macro 1', 3500), { do: 'wait', sec: 3 }, K(id, 'm1', 0.05, null, 4000)]; } },
    'stutter fill': { fx: { energy: 0.5, novelty: 0.9, chaos: 0.6 }, ok: () => E.running && modsInFx('Stutter').length, make: () => [{ do: 'fire', mod: pick(modsInFx('Stutter')), type: pick(['REPEAT', 'REVERSE', 'STOP', 'SPIN']), why: 'a glitch fill' }] },
    'echo throw': { fx: { novelty: 0.7, motion: 0.5 }, ok: () => modsInFx('Echoes').length, make: () => { const id = pick(modsInFx('Echoes')), f = E.mods[id].params.fb.n; return [K(id, 'fb', 0.88, 'dub throw: let the echoes run', 800), K(id, 'mix', Math.max(E.mods[id].params.mix.n, 0.5)), { do: 'wait', sec: 2.5 }, K(id, 'fb', f, 'and reel them back in', 1500)]; } },
    'space freeze': { fx: { novelty: 0.9, energy: -0.2 }, ok: () => modsInFx('Horizon').length || modsInFx('Halls').length, make: () => { const h = modsInFx('Horizon'); if (h.length) { const id = pick(h); return [K(id, 'freeze', 'ON', 'freeze the cloud and hold it'), { do: 'wait', sec: 4 }, K(id, 'freeze', 'OFF', 'let it go')]; } const id = pick(modsInFx('Halls')); return [K(id, 'shim', 0.55, 'shimmer swell', 2500), { do: 'wait', sec: 3 }, K(id, 'shim', 0.05, null, 3000)]; } },
    'crush moment': { fx: { energy: 0.4, chaos: 0.6, novelty: 0.7 }, ok: () => modsInFx('Heat').length, make: () => { const id = pick(modsInFx('Heat')), r = E.mods[id].params.rate.n; return [K(id, 'rate', 0.35 + rnd() * 0.2, 'crush it down for a moment', 1200), { do: 'wait', sec: 2 }, K(id, 'rate', r, null, 1500)]; } },
    'spiral shift': { fx: { novelty: 1, chaos: 0.7 }, ok: () => modsInFx('Bode').length, make: () => { const id = pick(modsInFx('Bode')); return [K(id, 'fb', 0.7 + rnd() * 0.2, 'let the spiral climb', 1500), K(id, 'mix', 0.5), { do: 'wait', sec: 3 }, K(id, 'fb', 0.25, null, 2000)]; } },
    'master up': { fx: { energy: 0.4, loud: 1 }, ok: () => E.mods.mixer.v('master') < 0.95, make: () => [nudge('mixer', 'master', 0.08, 'needs to be louder')] },
    'master down': { fx: { energy: -0.4, loud: -1 }, ok: () => E.mods.mixer.v('master') > 0.4, make: () => [nudge('mixer', 'master', -0.08, 'too hot, back off')] }
  };

  function score(name, mv, want) {
    const fx = mv.fx, p = A.prof, q = (A.q[name]?.v || 0) * 0.5 + Taste.value('move:' + name, A.context());
    let s = (fx.energy || 0) * want.energy * 2.4 + (fx.bright || 0) * want.bright * 2 + (fx.loud || 0) * want.loud * 1.6;
    s += (fx.chaos || 0) * (p.tr.chaos - 0.35) * 0.9 + (fx.novelty || 0) * want.bored + (fx.motion || 0) * (p.tr.chaos * 0.3 + want.energy * 0.6);
    s += q * 0.9 + rnd() * (0.35 + p.tr.chaos * 0.4);
    if (name === A.lastMove) s -= 0.6;
    return s;
  }

  async function shapeOnce(reason, o = {}) {
    // modulation keeps the parts moving: every so often vary it, big when the energy is high, small when it is low
    const gap = (30000 - A.prof.tr.chaos * 12000 - A.prof.tr.aggression * 6000) * (0.8 + rnd() * 0.4);
    if (performance.now() - (A.lastModVar || 0) > gap) {
      A.lastModVar = performance.now();
      const drama = target.energy > 0.62 || rnd() < A.prof.tr.chaos * 0.4;
      let acts = modVariation(drama);
      if (!acts.length && modTargets().length >= 2 && E.order.length <= 28 && rnd() < 0.7) acts = L.modPack(A.prof);
      if (acts.length) { A.log('ear', `time for movement: a ${drama ? 'dramatic' : 'subtle'} modulation change`); A.curMove = drama ? 'lfo variation' : 'mod subtler'; await runAll(acts); return; }
    }
    // one idea per phrase: while the last one is still being judged, only small gestures that come back by themselves
    if (A.trial) {
      const half = Judge.now() - A.trial.bar >= A.trial.len / 2 && !A.trial.gesture, g = half && rnd() < 0.5 && Object.keys(MOVES).filter(n => GESTURE.has(n) && !A.blocked.has(n) && ok(n)); if (g?.length) { A.trial.gesture = true; const n = wpick(g.map(x => [x, Taste.weight('move:' + x, A.context())])); A.log('ear', `a passing gesture: <b>${n}</b>`); await runAll(MOVES[n].make()); }
      return;
    }
    const want = o.want || { energy: target.energy - ears.energy, bright: target.bright - ears.bright, loud: (target.loud - ears.rms) / 12, bored: Math.min(1.2, (performance.now() - (A.lastNovel || 0)) / 40000) };
    const [name] = best(want, 1); if (!name) return;
    const mv = MOVES[name];
    // a change this big is yours to pick, if you asked for that: the performer offers directions and plays on
    if (mv.fx.novelty >= 1 && !reason && Copilot.askFirst() && Copilot.offer()) return;
    const goal = Math.abs(want.energy) > 0.12 ? (want.energy > 0 ? 'more energy' : 'less energy') : Math.abs(want.bright) > 0.12 ? (want.bright > 0 ? 'a brighter sound' : 'a darker sound') : want.bored > 0.7 ? 'something new, it has been the same for a while' : 'keep it moving';
    A.log('ear', `hears energy ${Math.round(ears.energy * 100)}% (want ${Math.round(target.energy * 100)}), brightness ${Math.round(ears.cent)}Hz → chooses <b>${name}</b>${reason ? ' · ' + esc(reason) : ''}`);
    A.think(A.stateName || 'Performing', `Wants ${goal}. Trying "${name}" and listening to the next ${o.len || 8} bars before deciding whether it stays.`);
    const before = Judge.last(8), rec = await A.recordMove(name, mv.make(), { goal, heard: { energy: ears.energy, bright: ears.bright }, want: { energy: target.energy, bright: target.bright } });
    if (mv.fx.novelty) A.lastNovel = performance.now();
    A.lastMove = name; (A.movesSince = A.movesSince || []).push(name); Copilot.logMove(rec);
    if (GESTURE.has(name) || !E.running) return;
    A.trial = { mv: rec, name, before, bar: Judge.now(), len: o.len || 8, ctx: rec.ctx };
  }
  const ok = n => { try { return MOVES[n].ok(); } catch (e) { return false; } };
  // moves that undo themselves: heard as a moment, not judged as a phrase
  const GESTURE = new Set(['delay throw', 'macro sweep', 'stutter fill', 'echo throw', 'space freeze', 'crush moment', 'spiral shift', 'dj scratch', 'dj loop roll', 'dj tape stop', 'dj reverse swell']);
  // the moves that suit what is wanted, best first
  function best(want, n = 1, not = () => false) { return Object.keys(MOVES).filter(k => !A.blocked.has(k) && !not(k) && ok(k)).map(k => [k, score(k, MOVES[k], want)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); }
  // when the phrase after a move is complete: score it against the phrase before, learn from it, and take back what hurt
  Judge.onbar = () => {
    const t = A.trial; if (!t) return; const after = Judge.bars.filter(b => b.n > t.bar); const changed = A.context().role !== t.ctx.role;
    if (after.length < t.len && !(changed && after.length >= 3)) { if (changed) A.trial = null; return; }
    A.trial = null; const r = Judge.verdict(t.before, after); t.mv.verdict = r; if (r == null) return;
    const q = A.q[t.name] || { v: 0, n: 0 }; q.v += 0.25 * (r - q.v); q.n++; A.q[t.name] = q; saveQ(); Taste.learn('move:' + t.name, r, t.ctx, 0.2); drawSkills();
    A.log('learn', `"${t.name}" over ${after.length} bars: ${Judge.words(r)} (${r >= 0 ? '+' : ''}${r.toFixed(2)}), filed under ${esc(A.ctxName(t.ctx))}`); Copilot.logMove(t.mv);
    if (r < -0.3 && !t.mv.liked && !t.mv.gone && A.busy && !t.mv.ds.some(d => d.mods.length > 3)) { A.takeBack(t.mv); A.log('ear', `the phrase got worse with "<b>${t.name}</b>", so it is out again`); }
  };
  // wait until the phrase being judged is over (a finished design, not a performance)
  const settled = async () => { while (A.trial && !A.abort && E.running) await UI.sleep(300); };

  Object.assign(ai, {
    settled, best, score, GESTURE,
    routed, voiceCut, activeSeqs, CORE_IDS, variation, songify, WILD, PROC, fullFx, withFx, bodyModel, newLayer,
    helixPatch, chamPatch, facetPatch, weaveLayer, tumblerLayer, scribeLayer, nudge, drumsOn, canAdd, freeIn, envTargets,
    freeCV, cvSources, grainSources, idleVoices, mixEnd, vocoderMods, vocoderNotes, duetId, routedSeq, leadOf, chanOf,
    djKeyMatch, MODT, GATED, STEPPED, modTargets, safeDepth, fxWords, MOVES, shapeOnce
  });
  Object.defineProperty(ai, 'wildUse', { get: () => wildUse, set: v => { wildUse = v; } });
})();
