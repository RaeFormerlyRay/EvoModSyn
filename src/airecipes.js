// airecipes.js: how to build each genre and each kind of part, as lists of actions.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const {
    E, clamp, rnd, pick, wpick, acidLine, bassLine, melody, rootAny, keyScale, keyRoot, sc808Follow, sc808Groove,
    roughen, drumActs
  } = ai;

  // ======================= GENRE RECIPES =======================
  const K = (mod, key, to, why, ms) => ({ do: 'knob', mod, key, to, why, ms });
  const P = (from, to, why) => ({ do: 'patch', from, to, why });
  const agg = p => p.tr.aggression, cha = p => p.tr.chaos;
  const L = {
    drums(p, style, kit) {
      return [P('clock.CLK', 'drums.CLK', 'drum machine follows the master clock'), K('drums', 'kit', kit, `${kit} kit for ${p.genre}`), ...drumActs(style, p),
        K('drums', 'drive', clamp(0.05 + agg(p) * 0.7), agg(p) > 0.5 ? 'push the drums into saturation' : null), K('drums', 'decay', clamp(0.35 + rnd() * 0.25)), { do: 'route', mod: 'drums', level: 0.72, send: 0.08 }];
    },
    acid(p) {
      const line = acidLine(p);
      return [P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', 'acid.NOTE', 'sequencer plays the acid voice'),
        K('seq1', 'scale', keyScale(p, rnd() < 0.7 ? 'dark' : null)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', 2), K('seq1', 'len', 16), K('seq1', 'gate', clamp(0.35 + rnd() * 0.3)),
        { do: 'steps', mod: 'seq1', ...line, why: 'acid line: ' + line.idea },
        K('acid', 'model', 'ACID'), K('acid', 'wave', agg(p) > 0.75 && rnd() < 0.4 ? 'SQR' : 'SAW'), K('acid', 'cutoff', 0.3, 'start fairly closed so the sweeps have room'), K('acid', 'res', clamp(0.68 + agg(p) * 0.25)),
        K('acid', 'env', 0.6), K('acid', 'decay', 0.32), K('acid', 'accent', 0.75), K('acid', 'drive', clamp(0.2 + agg(p) * 0.7)), K('acid', 'sub', 0.0),
        { do: 'route', mod: 'acid', level: 0.72, send: 0.18 }];
    },
    titan(p, half, style) {
      const bl = bassLine(p, half);
      const growl = style !== 'reese';
      return [P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', 'titan.NOTE', 'second sequencer drives the wavetable bass'),
        K('seq2', 'scale', keyScale(p, 'dark')), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', 1), K('seq2', 'gate', 0.95), K('seq2', 'len', 16),
        { do: 'steps', mod: 'seq2', ...bl, why: (half ? 'half-time bass: ' : 'bass line: ') + bl.idea },
        K('titan', 't1', growl ? pick(['GROWL', 'YOI', 'METAL']) : 'SAW→SQR'), K('titan', 't2', growl ? 'SYNC' : 'SUPER'),
        K('titan', 'uni', growl ? 0.3 : 0.8), K('titan', 'sub', 0.6), K('titan', 'cut', growl ? 0.35 : 0.3), K('titan', 'res', clamp(0.3 + agg(p) * 0.4)),
        K('titan', 'wrate', growl ? pick(['1/8', '1/8T', '1/4']) : '1/2'), K('titan', 'wcut', growl ? 0.7 : 0.3), K('titan', 'wpos', growl ? 0.6 : 0.2),
        K('titan', 'drive', clamp(0.35 + agg(p) * 0.6), 'drive it hard for that dubstep bite'), K('titan', 'level', 0.65),
        { do: 'route', mod: 'titan', level: 0.75, send: 0.05 }];
    },
    lead(p, model, seq = 'seq2') {
      const mel = melody(p);
      return [P('clock.CLK', seq + '.CLK'), P(seq + '.NOTE', 'lead.NOTE'), K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', 3), K(seq, 'gate', clamp(0.45 + rnd() * 0.45)), K(seq, 'len', mel.len),
        { do: 'steps', mod: seq, ...mel, why: 'lead melody: ' + mel.idea },
        K('lead', 'model', model), K('lead', 'cutoff', 0.55), K('lead', 'res', 0.3), K('lead', 'env', 0.35), K('lead', 'decay', 0.5), K('lead', 'detune', 0.4),
        { do: 'route', mod: 'lead', level: 0.6, send: 0.35 }];
    },
    pad(p) {
      return [P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', 'lead.NOTE'), K('seq2', 'div', pick(['1/4', '1/4', '1/8'])), K('seq2', 'scale', keyScale(p, rnd() < 0.5 ? 'bright' : null)), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', 2), K('seq2', 'gate', 1),
        (m => ({ do: 'steps', mod: 'seq2', ...m, why: 'slow pad line: ' + m.idea }))(melody(p, 'pad')),
        K('lead', 'model', 'JOVE'), K('lead', 'glide', 0.4), K('lead', 'cutoff', 0.42), K('lead', 'res', 0.2), K('lead', 'env', 0.2), K('lead', 'decay', 0.9), K('lead', 'detune', 0.7),
        { do: 'route', mod: 'lead', level: 0.6, send: 0.6 }];
    },
    chip(p) {
      const mel = melody(p, 'chip');
      return [P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', 'chip.NOTE'), K('seq1', 'scale', keyScale(p, rnd() < 0.7 ? 'bright' : null)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', 3), K('seq1', 'gate', clamp(0.4 + rnd() * 0.4)), K('seq1', 'len', mel.len),
        { do: 'steps', mod: 'seq1', ...mel, why: 'game tune: ' + mel.idea },
        K('chip', 'wave', pick(['P25', 'P12'])), K('chip', 'arp', pick(['MAJ', 'OFF', 'OCT'])), K('chip', 'vib', 0.25), K('chip', 'crush', 4), K('chip', 'oct', 0),
        { do: 'route', mod: 'chip', level: 0.6, send: 0.15 }];
    },
    bodies(p, model, div = 2) {
      return [P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'bodies.NOTE', 'noise sequencer strikes the physical model'), K('ent', 'div', div), K('ent', 'dens', clamp(0.4 + cha(p) * 0.3)), K('ent', 'lock', clamp(0.75 - cha(p) * 0.5)),
        K('ent', 'scale', keyScale(p)), K('ent', 'root', keyRoot(p)), K('bodies', 'model', model), K('bodies', 'decay', 0.55), K('bodies', 'bright', 0.6),
        { do: 'route', mod: 'bodies', level: 0.5, send: 0.5 }];
    },
    geiger(p) {
      return [K('geiger', 'src', cha(p) > 0.5 ? 'TRINITITE' : 'U-GLASS', 'pick a hotter source'), K('geiger', 'burst', clamp(0.2 + cha(p) * 0.6)),
        P('geiger.AUDIO', 'fold.IN', 'radiation clicks into the wavefolder'), K('fold', 'fold', clamp(0.35 + agg(p) * 0.5)), P('fold.OUT', 'vcfq.IN'),
        P('slope.OUT', 'vcfq.CV', 'slow slope sweeps the resonant filter'), K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.55), K('slope', 'fall', 0.6),
        K('vcfq', 'mode', 'BP'), K('vcfq', 'q', 0.7), { do: 'route', mod: 'vcfq', level: 0.45, send: 0.3 }];
    },
    geigerDrums() { return [P('geiger.TRIG', 'drums.TRIG', 'random decays fire extra drum hits'), K('drums', 'trigv', pick(['RS', 'CP', 'SD', 'LT']))]; },
    slopeTo(dest) { return [K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.62), K('slope', 'fall', 0.68), K('slope', 'level', 0.75), P('slope.OUT', dest, 'slow slope modulates the filter')]; },
    // ----- the wishlist modules -----
    contourEnv(voice, trig) {
      return [{ do: 'add', type: 'Contour', id: 'contour', why: 'a function generator to shape the filter' }, P(trig, 'contour.TRIG1', 'every note fires the envelope'),
        K('contour', 'r1', 0.15), K('contour', 'f1', clamp(0.5 + rnd() * 0.12)), K('contour', 'c1', 0.85, 'snappy exponential curve'), K('contour', 'l1', 0.8), P('contour.OUT1', voice + '.CUT', 'envelope opens the filter on each note')];
    },
    swarmTo(dests, sync = '2 BAR') {
      return [{ do: 'add', type: 'Swarm', id: 'swarm', why: 'eight related LFOs for slow movement' }, K('swarm', 'sync', sync), K('swarm', 'spread', 0.25), K('swarm', 'phase', 1), K('swarm', 'depth', 0.35),
        ...dests.map((d, i) => P(`swarm.O${i * 3 + 1}`, d, 'each destination drifts at its own phase'))];
    },
    // tape strings, choir or flute from the tape-replay voice: sparse long notes, chords on top
    reelLayer(p, tape) {
      const seq = E.newId('seq', new Set(ai.CORE_IDS)), T = tape || pick(['STRINGS', 'CHOIR', 'FLUTE', 'CELLO', 'BRASS']);
      const notes = Array(16).fill(null); [0, 8].forEach((i, k) => { notes[i] = pick([0, 2, 4, -3, 5]) + (k ? pick([0, 2, -2]) : 0); }); if (rnd() < 0.5) notes[12] = pick([4, 2, 1]);
      return [{ do: 'say', text: `Adding the tape keyboard: ${T.toLowerCase()} tapes, slow and wobbly, under the lead.` },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the tape keyboard' }, { do: 'add', type: 'Reel', id: 'reel', why: 'a Mellotron-style tape voice' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'reel.NOTE', 'long notes play the tapes'),
        K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', 3), K(seq, 'gate', 0.95), K(seq, 'len', 16),
        { do: 'pattern', mod: seq, pat: 'A', notes, accents: [], slides: [], why: 'sparse sustained notes for the tapes' },
        K('reel', 'tape', T), K('reel', 'chord', pick(p.tr.dark > 0 ? ['MIN', '5TH', 'OCT'] : ['MAJ', 'SUS', 'OCT', '5TH'])), K('reel', 'sus', clamp(0.5 + p.tr.calm * 0.3), 'notes ring until the tape runs out'),
        K('reel', 'wow', clamp(0.2 + p.tr.chaos * 0.4), 'tape wobble'), K('reel', 'age', clamp(0.25 + rnd() * 0.3)),
        { do: 'route', mod: 'reel', level: 0.42, send: 0.45 }];
    },
    // extra percussion from the rhythm generator, played on the drum machine through its TRIG input
    // a groove from the drum map: either it takes over kick, snare and hats from the drum grid (the grid's lanes are
    // muted), or it adds a second percussion layer on toms, rimshot and claps
    terrainDrums(p, lead) {
      const x = { house: 0.05, techno: 0.25, trance: 0.15, dnb: 0.75, jungle: 0.75, breaks: 0.7, trap: 1, dubstep: 1, hiphop: 0.55, garage: 0.55 }[p.genre] ?? rnd();
      const insts = lead ? ['BD', 'SD', 'CH'] : pick([['LT', 'RS', 'CH'], ['RS', 'CP', 'OH'], ['HT', 'RS', 'CH']]);
      const acts = [{ do: 'say', text: lead ? 'Letting a drum map play the kick, snare and hats: I steer the groove by moving around the map.' : 'Adding a drum map for an extra percussion layer.' },
        { do: 'add', type: 'Terrain', id: 'terrain', why: 'a drum sequencer you play by moving around a map' }, P('clock.CLK', 'terrain.CLK', 'follows the master clock'),
        K('terrain', 'x', clamp(x + (rnd() - 0.5) * 0.1), 'where on the map: the style of groove'), K('terrain', 'y', clamp(0.25 + (p.tr?.aggression ?? 0.4) * 0.4), 'how busy'),
        K('terrain', 'chaos', clamp(0.05 + (p.tr?.chaos ?? 0.3) * 0.3)), K('terrain', 'fill1', lead ? 0.55 : 0.35), K('terrain', 'fill2', lead ? 0.5 : 0.35), K('terrain', 'fill3', lead ? 0.55 : 0.4),
        ...insts.map((d, i) => K('terrain', 'i' + (i + 1), d)), P('terrain.ALL', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'the map plays the drum machine')];
      if (lead) acts.push(...['BD', 'SD', 'CH'].map(inst => ({ do: 'mute', inst, on: true, why: 'the map plays this drum now' })));
      return acts;
    },
    primeDrums(p) {
      const bank = { house: 'TIMELINE', techno: 'EUCLID', dnb: 'BREAK', trap: 'BREAK', acid: 'NUMERIC', experimental: 'NUMERIC', noise: 'NUMERIC' }[p.genre] || pick(['EUCLID', 'TIMELINE', 'NUMERIC', 'BREAK']);
      const kit = pick([['RS', 'CH', 'LT', 'CP'], ['RS', 'OH', 'HT', 'SD'], ['CH', 'RS', 'LT', 'CY'], ['SD', 'RS', 'CH', 'HT']]);
      return [{ do: 'say', text: `Adding a rhythm generator: ${bank.toLowerCase()} rhythms on four extra drum lines, reshaped by its faders.` },
        { do: 'add', type: 'Prime', id: 'prime', why: 'four channels of extra percussion' }, P('clock.CLK', 'prime.CLK', 'follows the master clock'),
        K('prime', 'bank', bank), K('prime', 'prime', rnd(), 'pick a base rhythm'), K('prime', 'len', pick(['16', '16', '12', '32'])),
        ...kit.map((d, i) => K('prime', 'i' + (i + 1), d)), K('prime', 'f1', clamp(0.3 + rnd() * 0.3)), K('prime', 'f2', rnd()), K('prime', 'f3', clamp(0.2 + rnd() * 0.3)), K('prime', 'f4', clamp(0.1 + p.tr.chaos * 0.4)),
        K('prime', 'prob', clamp(0.95 - p.tr.chaos * 0.25), 'a little chance keeps it human'),
        P('prime.ALL', 'drums.TRIG', 'all four channels play the drum machine')];
    },
    // SC-808 (sc808.js): 808 percussion from Yoshinosuke Horiuchi's SuperCollider voices, written around the main drums.
    // Congas, toms and rimshot carry it; claves and maracas stay quiet; never a cowbell (the module has none).
    sc808(p, o = {}) {
      const byGenre = { house: ['tumbao', 'clave', 'shuffle'], deephouse: ['tumbao', 'shuffle'], techhouse: ['clave', 'toms'], disco: ['tumbao', 'shuffle'], funk: ['shuffle', 'tumbao'], electro: ['electro', 'miami', 'toms'], breakbeat: ['electro', 'toms'], hiphop: ['miami', 'electro', 'sparse'], trap: ['miami', 'toms', 'sparse'], drill: ['toms', 'sparse'], techno: ['toms', 'sparse', 'electro'], acid: ['electro', 'toms', 'clave'], afrobeats: ['clave', 'tumbao', 'shuffle'], reggaeton: ['clave', 'tumbao'], moombahton: ['clave', 'tumbao'], bossa: ['clave', 'tumbao'], latin: ['tumbao', 'clave'], synthwave: ['toms', 'electro'], dubstep: ['sparse', 'toms'], dnb: ['shuffle', 'sparse'], lofi: ['sparse', 'shuffle'], ambient: ['sparse'], noise: ['electro', 'toms'] };
      const name = o.groove || pick(byGenre[p.genre] || Object.keys(SC808.GROOVES)), G = SC808.GROOVES[name];
      const dark = p.tr.dark > 0, calm = p.tr.calm;
      return [{ do: 'say', text: `Adding the SC-808, a TR-808 ported from Yoshinosuke Horiuchi's SuperCollider code: ${G.why}.` },
        { do: 'add', type: 'SC808', id: 'sc808', why: 'classic 808 congas, toms and rim on top of the drums' }, P('clock.CLK', 'sc808.CLK', 'the SC-808 follows the master clock'),
        ...sc808Groove(name, p.tr.chaos * 0.6),
        K('sc808', 'congas', clamp((dark ? 0.3 : 0.5) + rnd() * 0.3), 'tune the congas to the track'), K('sc808', 'toms', clamp((dark ? 0.25 : 0.45) + rnd() * 0.3), 'tune the toms'),
        K('sc808', 'bddecay', clamp(0.2 + rnd() * 0.3)), K('sc808', 'snappy', clamp(0.45 + p.tr.aggression * 0.3)),
        K('sc808', 'hicut', clamp(0.62 - calm * 0.15 + (Genres.get(p.genre)?.bright ?? 0.5) * 0.1), 'keep the top end soft'), K('sc808', 'accent', clamp(0.4 + p.tr.aggression * 0.3)),
        ...sc808Follow(0.5), { do: 'route', mod: 'sc808', level: 0.5, send: 0.14 }];
    },
    // two voices through the Lattice matrix mixer: each keeps its own channel (and effects) but bleeds into the other's,
    // and with fb a third output loops back into input 3 through the Loop delay for a feedback texture under both
    latticeOn(a, b, fb) {
      const A1 = ai.mixEnd(a), B1 = ai.mixEnd(b), n = v => 0.5 + v / 2; if (!A1 || !B1) return [];
      const acts = [{ do: 'say', text: `Patching ${E.mods[a].name} and ${E.mods[b].name} through a matrix mixer, so they bleed into each other${fb ? ' over a feedback loop' : ''}.` },
        { do: 'add', type: 'Lattice', id: 'lattice', why: 'a 4×4 matrix mixer' },
        { do: 'unpatch', to: `${A1.dest.to.mod}.${A1.dest.to.port}`, why: 'the matrix takes over this channel' }, { do: 'unpatch', to: `${B1.dest.to.mod}.${B1.dest.to.port}`, why: 'and this one' },
        P(`${A1.cur.mod}.${A1.cur.port}`, 'lattice.IN1', `${E.mods[a].name} into matrix input 1`), P(`${B1.cur.mod}.${B1.cur.port}`, 'lattice.IN2', `${E.mods[b].name} into matrix input 2`),
        P('lattice.OUT1', `${A1.dest.to.mod}.${A1.dest.to.port}`, 'output 1 back into the first channel'), P('lattice.OUT2', `${B1.dest.to.mod}.${B1.dest.to.port}`, 'output 2 back into the second channel'),
        K('lattice', 'x21', n(0.2 + rnd() * 0.2), `a little of ${E.mods[b].name} in the first channel`), K('lattice', 'x12', n(0.15 + rnd() * 0.2), `a little of ${E.mods[a].name} in the second`)];
      if (fb) acts.push(P('lattice.OUT3', 'lattice.IN3', 'output 3 patched back into input 3: a feedback loop'), K('lattice', 'x13', n(0.5)), K('lattice', 'x23', n(0.4)),
        K('lattice', 'x33', n(0.5 + rnd() * 0.15), 'how much the loop feeds itself'), K('lattice', 'loop', rnd() * 0.7), K('lattice', 'tone', 0.55, 'the loop kept dark'),
        K('lattice', 'x31', n(0.25), 'the loop under the first voice'), K('lattice', 'x32', n(0.2)));
      return acts;
    },
    // put a voice through a low-pass gate pinged by its own sequencer: plucked, woody notes
    lpgOn(voice) {
      const nc = E.findCable(voice, 'NOTE'), srcM = nc && E.mods[nc.from.mod], trig = srcM ? (srcM.outs.GATE ? `${srcM.id}.GATE` : srcM.outs.TRIG ? `${srcM.id}.TRIG` : null) : null;
      const ex = E.cables.find(c => c.from.mod === voice && c.from.port === 'OUT' && E.mods[c.to.mod]?.kind === 'Mixer');
      const acts = [{ do: 'say', text: `Putting ${E.mods[voice].name} through a low-pass gate, so every note plucks like a struck string or a bongo.` },
        { do: 'add', type: 'LPG', id: 'lpg', why: 'a vactrol low-pass gate' }];
      if (ex) acts.push({ do: 'unpatch', to: `${ex.to.mod}.${ex.to.port}`, why: 'the gate takes over this voice' });
      acts.push(P(`${voice}.OUT`, 'lpg.IN1', 'voice into the gate'), P(trig || 'clock.BEAT', 'lpg.TRIG1', 'each note pings the gate'),
        K('lpg', 'm1', 'COMBO'), K('lpg', 'd1', clamp(0.3 + rnd() * 0.25), 'how long the pluck rings'), K('lpg', 's1', 0.85), K('lpg', 'o1', 0.05),
        ex ? P('lpg.OUT1', `${ex.to.mod}.${ex.to.port}`, 'the gated voice back into its channel') : { do: 'route', mod: 'lpg', port: 'OUT1', level: 0.5, send: 0.3 });
      return acts;
    },
    // the vocoder: a talker (vocal samples, else the drums, else the lead) shapes the built-in voice playing the chords
    cipherOn(o = {}) {
      const md = o.mod || ai.vocoderMods()[0], nt = o.notes || ai.vocoderNotes()[0]; if (!md || !nt) return [];
      const talk = E.mods[md]?.kind === 'Drums' ? 'the drums' : E.mods[md]?.name || md, k = (key, v, why) => K('cipher', key, v, why);
      return [{ do: 'say', text: `Adding a vocoder: ${talk} does the talking, and a built-in voice playing the ${E.mods[nt.mod]?.name || nt.mod} notes gets its shape.` },
        { do: 'add', type: 'Cipher', id: 'cipher', why: 'a 12-band vocoder' }, P(`${md}.OUT`, 'cipher.MOD', `${talk} into the vocoder's talker input`), P(`${nt.mod}.${nt.port}`, 'cipher.NOTE', 'the same notes play the vocoder voice'),
        k('wave', E.mods[md]?.kind === 'Drums' ? 'PULSE' : pick(['SAW', 'SAW', 'BUZZ']), 'a bright carrier gives the bands something to shape'), k('oct', pick(['0', '0', '-1'])),
        k('shift', clamp(0.4 + rnd() * 0.25)), k('q', 0.5), k('react', E.mods[md]?.kind === 'Drums' ? 0.75 : 0.55, 'how fast the bands follow'), k('hiss', 0.25), k('int', 0.75), k('tone', 0.6, 'the robot kept clear of the shrill top'),
        { do: 'route', mod: 'cipher', level: o.level ?? 0.45, send: o.send ?? 0.3 }];
    },
    // Mantle: a four-voice drone holding the song's chords, breathing and drifting, always through a reverb or ensemble
    mantleOn(p, o = {}) {
      const k = (key, v, why) => K('mantle', key, v, why), dark = o.dark ?? rnd() < 0.5, fx = E.newId('halls', new Set(E.order));
      const acts = [{ do: 'say', text: `Adding Mantle, a four-voice drone: it holds the chords, every voice breathing at its own speed and drifting slightly out of tune, so the harmony never sits still.` },
        { do: 'add', type: 'Mantle', id: 'mantle', why: 'a slowly breathing drone under everything' },
        k('root', keyRoot(p)), k('scale', keyScale(p)), k('follow', 'SONG', 'the drone follows the song chords'),
        k('voicing', o.voicing ?? pick(['OPEN', 'OPEN', 'SUS', 'OCTAVES', 'NINTH', ...(o.dense ? ['CLUSTER', 'CLUSTER'] : [])])), k('oct', o.oct ?? pick(['2', '3', '3'])),
        k('color', o.color ?? (dark ? clamp(0.1 + rnd() * 0.2) : clamp(0.3 + rnd() * 0.3)), dark ? 'mostly triangle: soft' : 'some saw for body'),
        k('beat', clamp(0.25 + rnd() * 0.3)), k('drift', clamp(0.2 + rnd() * 0.3)), k('breath', clamp(0.35 + rnd() * 0.35)), k('rate', clamp(0.2 + rnd() * 0.3)),
        k('tone', o.tone ?? (dark ? 0.3 : 0.45), 'the top end kept down'), k('air', clamp(0.05 + rnd() * 0.15)), k('sub', o.sub ?? 0.2), k('glide', clamp(0.45 + rnd() * 0.3), 'chord changes melt voice by voice'), k('spread', 0.7),
        { do: 'route', mod: 'mantle', level: o.level ?? 0.32, send: o.send ?? 0.45 },
        rnd() < 0.6 ? { do: 'insert', into: 'mantle', type: 'Halls', id: fx, set: { type: pick(['HALL', 'BLOOM', 'CATHEDRAL']), decay: 0.8, shim: 0, mix: 0.4 }, why: 'a big dark room around the drone' }
          : { do: 'insert', into: 'mantle', type: 'Ensemble', set: { mode: pick(['ENSEMBLE', 'DIMENSION']), depth: 0.45, mix: 0.4 }, why: 'an ensemble to widen the drone' }];
      const tg = ai.modTargets().filter(([m]) => m !== 'mantle');
      if (tg.length && rnd() < 0.55) { const [mm, kk, sub] = pick(tg); acts.push({ do: 'mod', from: 'mantle.BREATH', to: `${mm}.${kk}`, depth: ai.safeDepth(mm, kk, sub) * 0.7, why: 'the drone\'s breathing also moves this knob' }); }
      return acts;
    },
    // the CDJ decks (Rae 2026-12-04): your own tracks when you have loaded some (the rack then locks to the track's tempo
    // and beat), otherwise the decks sample the rack and the AI DJs with its own patch: rolls, echo outs, backspins
    cdjOn(o = {}) {
      const tr = CDJ.lib.filter(t => t.user), k = (key, v, why, ms) => K('cdj', key, v, why, ms), op = (deck, o2, arg, why) => ({ do: 'cdj', mod: 'cdj', deck, op: o2, arg, why });
      const acts = [{ do: 'say', text: tr.length ? `Bringing in the CDJ decks with your track "${tr[0].name}" (${tr[0].bpm} BPM, ${CDJ.keyName(tr[0].pc, tr[0].minor)}). The rack locks to its tempo and beat.` : 'Bringing in the CDJ decks. No tracks are loaded, so I sample the rack onto deck B and DJ with its own sound.' },
        { do: 'add', type: 'CDJ', id: 'cdj', why: 'two decks and a DJ mixer' }, k('tame', 0.4, 'keep the top end of the tracks in check'), k('master', 0.7)];
      if (tr.length) {
        const a = tr[Math.floor(rnd() * Math.min(2, tr.length))], b = tr.find(t => t !== a);
        acts.push(op(0, 'load', a.id, 'your track on deck A'), k('clock', 'LEAD', 'the rack follows the track: same tempo, same beat'), k('xf', 0.06, 'crossfader over to deck A'));
        if (b) acts.push(op(1, 'load', b.id, 'the next track waits on deck B'), op(1, 'sync', true, 'deck B will match deck A'), ...ai.djKeyMatch(1));
        acts.push(op(0, 'play', null, 'drop the track'));
      } else acts.push(k('clock', 'RACK', 'the decks follow the rack clock'), op(1, 'sync', true, 'deck B locks to the rack'), k('volB', 0, 'deck B waits silent'), k('xf', 0.5), op(1, 'rec', o.bars || pick([2, 4, 4]), 'sample the rack onto deck B'));
      acts.push({ do: 'route', mod: 'cdj', level: o.level ?? (tr.length ? 0.7 : 0.5), send: 0.04 });
      const du = E.order.find(id => E.mods[id]?.kind === 'Duet');
      if (du) { const port = E.findCable(du, 'IN') && E.mods[du].ins.IN2 ? 'IN2' : 'IN', sp = E.mods[du].params.src; acts.push(P('cdj.OUT', `${du}.${port}`, 'Duet listens to the decks')); if (sp) acts.push(K(du, 'src', sp.choice === 'INTERFACE' ? 'BOTH' : 'PATCH', 'Duet hears the patch (the decks)')); }
      return acts;
    },
    // an extreme time-stretch fed from a voice: every few bars it freezes the last seconds into a slow, wide cloud
    glacierOn(src, o = {}) {
      const cl = E.mods.clock ? [P('clock.CLK', 'glacier.CLK', 'a fresh cloud every few bars')] : [], k = (key, v, why) => K('glacier', key, v, why);
      return [{ do: 'say', text: `Adding Glacier on ${E.mods[src]?.name || src}: it takes the last few seconds and smears them out ${o.stretch > 0.75 ? 'thirty' : 'ten'}-odd times longer, so the notes melt into one still cloud.` },
        { do: 'add', type: 'Glacier', id: 'glacier', why: 'an extreme time-stretcher' }, P(`${src}.OUT`, 'glacier.IN', `a copy of ${E.mods[src]?.name || src} to stretch`), ...cl,
        k('stretch', o.stretch ?? clamp(0.5 + rnd() * 0.3), 'how many times longer'), k('win', o.win ?? pick(['SMOOTH', 'VAST'])), k('take', o.take ?? pick(['2', '4'])), k('auto', o.auto ?? pick(['16 BARS', '32 BARS'])),
        k('fade', 0.7, 'long crossfades between clouds'), k('drift', clamp(0.15 + rnd() * 0.2)), k('tone', o.tone ?? 0.5, 'a warm cloud, the top kept down'), k('dry', 0),
        { do: 'route', mod: 'glacier', level: o.level ?? 0.4, send: o.send ?? 0.5 }];
    },
    // six drifting tape loops fed from a voice (the voice keeps its own channel; Spools gets a copy of it)
    spoolsOn(src, o = {}) {
      const cl = E.mods.clock ? [P('clock.CLK', 'spools.CLK', 'the loops fill in and refresh on the bar')] : [];
      const slow = o.slow ?? rnd() < 0.6, k = (key, v) => K('spools', key, v);
      return [{ do: 'say', text: `Adding six tape loops fed from ${E.mods[src]?.name || src}: they fill in one by one and drift against each other${slow ? ', mostly at half speed' : ''}.` },
        { do: 'add', type: 'Spools', id: 'spools', why: 'six tape loops of different lengths' }, P(`${src}.OUT`, 'spools.IN', `a copy of ${E.mods[src]?.name || src} into the loops`), ...cl,
        k('len1', pick(['3', '4', '6'])), k('len2', pick(['5', '7'])), k('len3', pick(['6', '8', '12'])), k('len4', pick(['8', '12', '16'])),
        k('rate1', slow ? '1/2' : '1'), k('rate2', pick(['1/2', '-1/2', '1'])), k('rate3', pick(['-1', '1/2', '-1/2'])), k('rate4', slow ? '1/2' : pick(['1', '2'])),
        k('lvl1', 0.6), k('lvl2', 0.55), k('lvl3', 0.5), k('lvl4', 0.5), k('refresh', o.refresh ?? clamp(0.08 + rnd() * 0.15)), k('wow', o.wow ?? clamp(0.2 + rnd() * 0.3)), k('tone', o.tone ?? 0.45, 'dark tape, the top end rolled off'), k('dry', 0),
        { do: 'route', mod: 'spools', level: o.level ?? 0.42, send: o.send ?? 0.45 }];
    },
    grainsOn(src, o = {}) {
      return [{ do: 'add', type: 'Grains', id: 'grains', why: 'a granular processor to turn the voice into texture' }, P(`${src}.OUT`, 'grains.IN', 'feed the voice into the grains'),
        K('grains', 'size', o.size ?? 0.6), K('grains', 'dens', o.dens ?? 0.55), K('grains', 'pitch', o.pitch ?? '0'), K('grains', 'spray', o.spray ?? 0.3), K('grains', 'fb', o.fb ?? 0.05), K('grains', 'mix', 1, 'all wet, the dry voice has its own channel'),
        { do: 'route', mod: 'grains', level: o.level ?? 0.5, send: o.send ?? 0.4 }];
    },
    workoutDrums(inst, rate, eu, prob) {
      return [{ do: 'add', type: 'Workout', id: 'work', why: 'a clock brain for polyrhythmic extra hits' }, P('clock.CLK', 'work.CLK', 'the clock brain follows the master clock'),
        K('work', 'r8', rate), K('work', 'e8', String(eu)), K('work', 'p8', prob), P('work.O8', 'drums.TRIG', `euclidean ${eu}-hit pattern on top of the grid`), K('drums', 'trigv', inst)];
    },
    marblesLayer(p, voice) {
      return [{ do: 'add', type: 'Marbles', id: 'marbles', why: 'a random generator that stays in key' }, P('clock.CLK', 'marbles.CLK'), K('marbles', 'div', pick(['1/8', '1/16', '1/4'])),
        K('marbles', 'scale', keyScale(p)), K('marbles', 'root', keyRoot(p)), K('marbles', 'steps', 'QUANT'), K('marbles', 'deja', clamp(0.8 - p.tr.chaos * 0.5), 'how often the loop repeats itself'), K('marbles', 'spread', clamp(0.3 + p.tr.chaos * 0.5)),
        P('marbles.NOTE', voice + '.NOTE', 'random notes, quantized, looping with déjà vu'), { do: 'route', mod: voice, level: 0.45, send: 0.35 }];
    },
    shTo(dest, trig) {
      return [{ do: 'add', type: 'Toolbox', id: 'tools', why: 'sample and hold for stepped random modulation' }, P(trig, 'tools.TRIG', 'sample a new random value'), K('tools', 'slew', 0.3), P('tools.HOLD', dest, 'stepped random voltage')];
    },
    // ----- Duet: a listener inside the patch. It hears another part (a deck, the drums, a voice) and its envelope
    // and strums drive the rest: the loudness opens a knob, each hit fires the patch's envelopes or glitches
    listenerOn(src) {
      const name = E.mods[src]?.name || src, d = 'duet', a = [{ do: 'add', type: 'Duet', id: d, why: `an ear on ${name}` },
        K(d, 'src', 'PATCH', 'listen inside the patch, not to the interface'), K(d, 'kind', E.mods[src]?.kind === 'CDJ' ? 'TRACK' : src === 'drums' ? 'TRACK' : 'SYNTH'),
        K(d, 'start', 'OFF'), K(d, 'sync', E.mods[src]?.kind === 'CDJ' ? 'ON' : 'OFF', E.mods[src]?.kind === 'CDJ' ? 'the deck sets the tempo' : 'the clock stays the boss'),
        P(`${src}.OUT`, `${d}.IN`, `${name} into Duet's ear`)];
      const tg = ai.modTargets().filter(([m]) => m !== src); if (tg.length) { const [m, k] = pick(tg); a.push({ do: 'mod', from: `${d}.ENV`, to: `${m}.${k}`, depth: 0.2 + rnd() * 0.15, why: `${name}'s loudness moves ${E.mods[m].name} ${E.mods[m].params[k].label}` }); }
      const trg = ['slope.TRIG', 'contour.TRIG1', 'grains.TRIG'].find(x => E.mods[x.split('.')[0]] && ai.freeIn(x)); if (trg) a.push(P(`${d}.ONSET`, trg, `every hit in ${name} fires it`));
      return a;
    },
    // every sequencer, chord player and quantizer moves to the key Duet hears
    duetRetune(d) {
      const k = d.key, root = DSP.NOTE_NAMES[k.root], a = [{ do: 'say', text: `I hear ${k.name}. Moving the band into your key.` }];
      for (const id of E.order) { const m = E.mods[id]; if (!m || m.kind === 'Duet' || !m.params.root?.steps || !m.params.scale?.steps) continue; a.push(K(id, 'root', root, `${m.name} to ${root}`), K(id, 'scale', m.params.scale.normOf(k.scale) != null ? k.scale : 'MINOR')); }
      ai.songKey = { root, scale: k.scale }; Duet.band = { root: k.root, scale: k.scale, name: k.name };
      return a;
    },
    // lock the kick and the bass to where the player strikes: the strong hits get the kick and the root, the gaps get hats
    duetGroove(d) {
      const g = Array.from(d.groove), mx = Math.max(...g) || 1, n = g.map(v => v / mx), a = [];
      const strong = n.map((v, i) => [v, i]).filter(([v, i]) => v > 0.55 && i % 2 === 0).sort((x, y) => y[0] - x[0]).slice(0, 4).map(x => x[1]);
      if (!strong.includes(0)) strong.push(0);
      const row = f => Array.from({ length: 16 }, (_, i) => f(i)).join('');
      const track = d.params.kind.choice === 'TRACK';
      a.push({ do: 'say', text: `Locking to ${track ? 'the track' : 'your playing'}: ${track ? 'bass' : 'kick and bass'} on the strongest hits (steps ${strong.map(i => i + 1).sort((x, y) => x - y).join(', ')}), hats in your gaps.` });
      if (ai.drumsOn()) {
        // a full track brings its own kick: the band leaves it alone and adds hats around it
        if (!track) a.push({ do: 'drums', inst: 'BD', pattern: row(i => strong.includes(i) ? (n[i] > 0.85 ? 'X' : 'x') : '.'), why: 'kick where you hit hardest' });
        else a.push({ do: 'drums', inst: 'BD', pattern: '................', why: 'the track has the kick' });
        a.push({ do: 'drums', inst: 'CH', pattern: row(i => i % 2 === 0 && n[i] < 0.3 ? 'x' : i % 4 === 2 && n[i] < 0.6 ? 'x' : '.'), why: 'hats fill the spaces you leave' });
      }
      if (ai.routedSeq('seq2')) a.push({ do: 'steps', mod: 'seq2', notes: Array.from({ length: 16 }, (_, i) => strong.includes(i) ? 0 : n[i] > 0.35 && i % 2 === 0 ? pick([4, 7, 0]) : null), accents: strong.filter(i => n[i] > 0.85), why: 'bass on your strums, root of each chord you play' }, K('seq2', 'follow', 'SONG', 'the bass follows your chords'));
      return a;
    },
    // you rest, the lead answers with a fresh line and comes up in the mix
    duetAnswer() {
      const lead = ai.leadOf(), ch = lead && ai.chanOf(lead), a = [{ do: 'say', text: 'You left a gap: the lead answers.' }];
      a.push({ do: 'steps', mod: 'seq1', ...melody(A.prof, 'lead'), why: 'an answer phrase' });
      if (ch) a.push(K(ch[0], 'l' + ch[1], clamp((A.duetLead ?? 0.55) * 1.1), 'bring the answer forward', 900));
      return a;
    },
    // ----- a whole band from the genre knowledge base (genres.js): groove, drums, bass, chords, lead, samples -----
    genre(p, G) {
      const gp = Genres.pick, ag = agg(p), taken = new Set(), acts = [];
      ai.songKey = A.forcedKey ? { ...A.forcedKey } : { root: rootAny(), scale: gp(G.scales) }; // Duet: the band starts in your key
      const bpm = Genres.bpmOf(G, p);
      acts.push({ do: 'say', text: `${G.label} at ${bpm} BPM in ${ai.songKey.root} ${ai.songKey.scale.toLowerCase()}. ${G.notes.split('. ').slice(0, 2).join('. ')}.` });
      // groove: swing amount and which grid swings
      acts.push(K('clock', 'sgrid', G.sgrid || '16TH', G.sgrid === '8TH' ? 'swing the 8th notes' : null), K('clock', 'swing', G.swing || 0, G.swing ? `${Math.round(G.swing * 100)}% swing: ${G.swing > 0.35 ? 'a lazy, triplet-ish feel' : 'a little push and pull'}` : 'straight, machine-tight time'));
      // drums
      if (G.beatless) acts.push({ do: 'say', text: 'No drums: this one is beatless, all of the movement comes from the textures.' });
      else {
        const kit = gp(G.kits || ['909']);
        acts.push(P('clock.CLK', 'drums.CLK', 'drum machine follows the master clock'), K('drums', 'kit', kit, `${kit.toLowerCase()} kit for ${G.label.toLowerCase()}`));
        const main = Genres.noCowbell({ ...(G.drums?.main || {}) }, !Samples.isKit(kit));
        for (const ins of E.mods.drums.INST) acts.push({ do: 'drums', inst: ins, pattern: roughen(main[ins], p.tr.chaos * 0.5) || '................' });
        acts.push(...E.mods.drums.INST.map(ins => ({ do: 'mute', inst: ins, on: false })));
        acts.push(K('drums', 'drive', clamp(0.05 + ag * 0.5)), K('drums', 'decay', G.drums?.decay ?? clamp(0.4 + rnd() * 0.2)), K('drums', 'tune', 0.5), { do: 'route', mod: 'drums', level: G.drums?.level === 'soft' ? 0.58 : 0.72, send: G.fam === 'edm' ? 0.06 : 0.14 });
      }
      // a voice from a spec like "Crate:EPIANO" for a role
      const voice = (spec, role) => {
        const [type, set] = spec.split(':'), a = [];
        const want = { bass: { Crate: 'crate', Analog: 'acid', Titan: 'titan', Reel: 'reel' }, chords: { Crate: 'keys', Reel: 'reel', Analog: 'lead' }, lead: { Crate: 'horn', Analog: 'lead', Chip: 'chip', Bodies: 'bodies', Reel: 'reel2', Helix: 'helix' } }[role][type] || type.toLowerCase();
        let id = want; if (taken.has(id)) id = E.newId(id, new Set([...taken, ...ai.CORE_IDS])); taken.add(id);
        if (type === 'Crate') {
          const fam = Samples.INFO[set]?.family;
          a.push({ do: 'add', type: 'Sampler', id, model: set, why: `a sampler for the ${role}` }, K(id, 'bank', set, `load the ${(Samples.INFO[set]?.label || set).toLowerCase()}`), K(id, 'hold', 'GATE'),
            K(id, 'att', fam === 'wind' || fam === 'vocal' || fam === 'strings' ? 0.12 : 0.02), K(id, 'rel', role === 'bass' ? (set === '808' ? 0.3 : 0.18) : fam === 'keys' ? 0.4 : 0.3),
            K(id, 'tone', role === 'bass' ? 0.62 : G.bright < 0.42 ? 0.7 : 0.82, role === 'bass' ? 'keep the bass round' : null));
          if (G.extras?.includes('dust') && role !== 'bass') a.push(K(id, 'dust', 0.3 + rnd() * 0.2, 'dusty, sampled-off-vinyl grit'));
          if (set === '808') a.push(K(id, 'drive', clamp(0.15 + ag * 0.4), 'a little growl on the 808'));
        } else if (type === 'Analog') {
          if (!E.mods[id]) a.push({ do: 'add', type: 'Analog', id, model: set });
          a.push(K(id, 'model', set), K(id, 'wave', role === 'bass' ? 'SAW' : gp(['SAW', 'PULSE'])), K(id, 'cutoff', role === 'bass' ? 0.36 : 0.5), K(id, 'res', role === 'bass' ? 0.3 : 0.25), K(id, 'env', 0.45), K(id, 'decay', role === 'bass' ? 0.35 : 0.5), K(id, 'drive', clamp(0.15 + ag * 0.4)));
        } else if (type === 'Titan') {
          const growl = set !== 'reese';
          a.push(K(id, 't1', growl ? pick(['GROWL', 'YOI', 'METAL']) : 'SAW→SQR'), K(id, 't2', growl ? 'SYNC' : 'SUPER'), K(id, 'uni', growl ? 0.3 : 0.8), K(id, 'sub', G.extras?.includes('sub') ? 0.75 : 0.55, 'a clean sub under the movement'),
            K(id, 'cut', growl ? 0.38 : 0.3), K(id, 'res', clamp(0.3 + ag * 0.35)), K(id, 'wrate', growl ? pick(['1/8', '1/8T', '1/4']) : '1/2'), K(id, 'wcut', growl ? 0.75 : 0.3), K(id, 'wpos', growl ? 0.65 : 0.2),
            K(id, 'drive', clamp(0.35 + ag * 0.55), growl ? 'drive it hard for the growl' : 'warm saturation on the reese'), K(id, 'level', 0.65));
        } else if (type === 'Reel') { a.push({ do: 'add', type: 'Reel', id }, K(id, 'tape', set), K(id, 'sus', 0.8, 'let the tape notes ring'), K(id, 'chord', 'OFF'), K(id, 'wow', 0.15), K(id, 'oct', role === 'bass' ? '-1' : '0')); }
        else if (type === 'Helix') { a.push({ do: 'add', type: 'Helix', id }, ...ai.helixPatch(id, p, role === 'bass')); }
        else if (type === 'Facet') { a.push({ do: 'add', type: 'Facet', id }, ...ai.facetPatch(id, p, role, set)); }
        else if (type === 'Chameleon') { a.push({ do: 'add', type: 'Chameleon', id }, ...ai.chamPatch(id, p, role)); }
        else if (ai.HWPATCH[type]) { a.push({ do: 'add', type, id }, ...ai.HWPATCH[type](id, p, role, set)); }
        else if (type === 'Chip') a.push(K(id, 'wave', pick(['P25', 'TRI'])), K(id, 'arp', 'OFF'), K(id, 'oct', 0), K(id, 'crush', 4));
        else if (type === 'Bodies') a.push(K(id, 'model', set || ai.bodyModel()), K(id, 'decay', 0.5), K(id, 'bright', 0.45));
        return { id, acts: a, type, set };
      };
      // bass: Sequencer B plays it, written in the genre's bass style
      const bv = voice(gp(ai.hwSpec(G.bass.v, 'bass', G)), 'bass');
      const bl = Theory.bassLine('verse', G.half, G) || bassLine(p, G.half);
      acts.push({ do: 'say', text: `Bass: ${bv.set ? (Samples.INFO[bv.set]?.label || bv.set) : bv.type} playing ${bl.idea}.` }, ...bv.acts,
        P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', `${bv.id}.NOTE`, 'Sequencer B plays the bass'),
        K('seq2', 'scale', keyScale(p)), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', bv.type === 'Titan' ? 1 : G.bass.oct ?? 2), K('seq2', 'gate', bl.long ? 0.95 : 0.6), K('seq2', 'len', 16),
        { do: 'steps', mod: 'seq2', ...bl, why: 'bass: ' + bl.idea }, { do: 'route', mod: bv.id, level: 0.68, send: 0.04 });
      // chords: the Comper voices the song's chords on the genre's comping rhythm
      let chordsId = null, leadId = null;
      if (G.chords && rnd() < (G.chords.p ?? 1)) {
        const cv = voice(gp(ai.hwSpec(G.chords.v, 'chords', G)), 'chords'); chordsId = cv.id; const st = gp(G.chords.style), vc = gp(G.chords.voicing);
        acts.push({ do: 'say', text: `Chords: a Comper playing ${vc.toLowerCase()} voicings in a ${st.toLowerCase()} rhythm on ${cv.set ? (Samples.INFO[cv.set]?.label || cv.set + ' tapes').toLowerCase() : cv.type}.` },
          { do: 'add', type: 'Comper', id: 'comp', why: 'a chord player that voices the chords' }, ...cv.acts,
          P('clock.CLK', 'comp.CLK'), P('comp.NOTE', `${cv.id}.NOTE`, 'the chord player plays the chord instrument'),
          K('comp', 'style', st, `${st.toLowerCase()} rhythm for ${G.label.toLowerCase()}`), K('comp', 'voicing', vc, `${vc.toLowerCase()} voicings`), K('comp', 'root', keyRoot(p)), K('comp', 'scale', keyScale(p)),
          K('comp', 'oct', String(G.chords.oct ?? 3)), K('comp', 'bass', G.chords.bass || 'OFF'), K('comp', 'gate', st === 'PAD' ? 1 : st === 'SKANK' || st === 'OFFBEAT' ? 0.35 : 0.7), K('comp', 'human', G.fam === 'edm' ? 0.1 : 0.45),
          { do: 'route', mod: cv.id, level: 0.5, send: G.fam === 'edm' ? 0.25 : 0.3 });
        if (G.chords.fuzz) acts.push({ do: 'insert', into: cv.id, type: 'Heat', set: { model: 'FUZZ', drive: 0.55, tone: -0.1, mix: 0.9 }, why: 'distorted power chords' });
      }
      // lead: Sequencer A plays the melody in the genre's melodic style
      if (G.lead && rnd() < (G.lead.p ?? 1)) {
        const lv = voice(gp(ai.hwSpec(G.lead.v, 'lead', G)), 'lead'); leadId = lv.id; const ml = Theory.melodyLine('verse', { G, chaos: p.tr.chaos });
        acts.push({ do: 'say', text: `Lead: ${lv.set ? (Samples.INFO[lv.set]?.label || lv.set) : lv.type}, ${ml.idea}.` }, ...lv.acts,
          P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', `${lv.id}.NOTE`, 'Sequencer A plays the lead'),
          K('seq1', 'scale', keyScale(p)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', G.lead.oct ?? 3), K('seq1', 'gate', clamp(0.5 + rnd() * 0.35)), K('seq1', 'len', 16),
          { do: 'steps', mod: 'seq1', ...ml, why: 'lead: ' + ml.idea }, { do: 'route', mod: lv.id, level: 0.52, send: 0.3 });
      }
      // samples and extras
      const ex = G.extras || [];
      if (ex.includes('break') && rnd() < 0.85) {
        const bk = gp(G.breaks || ['BREAK_FUNK']);
        acts.push({ do: 'say', text: `Chopping a breakbeat (${Samples.INFO[bk].label}) under the drums: one slice per 16th, sped to the tempo.` }, { do: 'add', type: 'Sampler', id: 'brk', model: bk, why: 'a sampler for the breakbeat' },
          K('brk', 'bank', bk), K('brk', 'chop', 'STEP'), K('brk', 'fit', 'TEMPO'), K('brk', 'hold', 'GATE'), K('brk', 'att', 0.001), K('brk', 'rel', 0.05), K('brk', 'tone', 0.8),
          P('clock.CLK', 'brk.TRIG', 'the clock plays the break slice by slice'), { do: 'route', mod: 'brk', level: 0.42, send: 0.05 });
      }
      if (ex.includes('vinyl') || ex.includes('rain')) {
        const tx = ex.includes('rain') && rnd() < 0.5 ? 'RAIN' : 'VINYL';
        acts.push({ do: 'add', type: 'Sampler', id: 'tex', model: tx, why: tx === 'RAIN' ? 'rain behind the music' : 'vinyl crackle' }, K('tex', 'bank', tx), K('tex', 'hold', 'GATE'), K('tex', 'att', 0.2), K('tex', 'rel', 0.6), K('tex', 'tone', 0.6),
          P('clock.BAR', 'tex.TRIG', 'restart the texture every bar'), { do: 'route', mod: 'tex', level: 0.2, send: 0.02 });
      }
      if (ex.includes('fx')) acts.push({ do: 'add', type: 'Sampler', id: 'fxs', model: 'FX', why: 'risers before the drops, impacts on them' }, K('fxs', 'bank', 'FX'), K('fxs', 'hold', 'FULL'), K('fxs', 'tone', 0.7), { do: 'route', mod: 'fxs', level: 0.3, send: 0.4 });
      if (ex.includes('perc') && rnd() < 0.7) acts.push(...L.primeDrums(p));
      if (ex.includes('hatrolls')) acts.push({ do: 'say', text: 'Trap hats: rolls in 32nds on top of the 16ths.' }, ...L.workoutDrums('CH', '1/32', pick([5, 7, 9]), 0.45));
      if (ex.includes('pump')) acts.push({ do: 'insert', into: 'mixer', type: 'Pump', set: { glue: 0.3, ott: 0.15, pump: 0.45 + rnd() * 0.15, gain: 0.5 }, why: 'sidechain pump: the mix ducks under every kick' });
      if (ex.includes('dub')) { const tgt = E.mods.keys || acts.some(a => a.id === 'keys') ? 'keys' : null; if (tgt) acts.push({ do: 'insert', into: tgt, type: 'Echoes', set: { mode: 'TAPE', time: 0.5, fb: 0.55, mix: 0.32 }, why: 'dub tape echo on the skank' }); }
      if (G.tex) acts.push(...L.ambientTex(p, G, { bass: bv.id, chords: chordsId, lead: leadId }));
      return { bpm, exact: true, acts };
    },
    // ----- ambient textures (Rae 2026-11-28): what makes each flavour sound like its records, on top of the band -----
    // boc: detuned pads through a stretched, wobbling cassette, a dulled and saturated beat, tape echo on the melody.
    // hecker: held chords driven into saturation, a cathedral, a granular cloud and a feedback network: a blown-out drone.
    // saw2: dark triangle pads under drifting stereo filters, a huge dark hall, a ghost an octave down in the grains.
    ambientTex(p, G, v) {
      const acts = [], ag = agg(p), ids = new Set(E.order), nid = pre => { const id = E.newId(pre, ids); ids.add(id); return id; };
      const kind = id => id && (E.mods[id]?.kind || (acts.find(a => a.do === 'add' && a.id === id)?.type));
      const c = v.chords, lead = v.lead, bass = v.bass, I = (into, type, set, why, id) => ({ do: 'insert', into, type, set, why, id });
      const ob = nid('orbit');
      if (G.tex === 'boc') {
        acts.push({ do: 'say', text: 'Boards of Canada colours: the pads go out of tune and through a stretched cassette, the beat is dulled and pushed back, the melody gets a tape echo.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'SAW'), K(c, 'detune', 0.55, 'detuned oscillators, slightly sour'), K(c, 'cutoff', 0.36, 'warm, the top rolled off'), K(c, 'res', 0.1), K(c, 'env', 0.15), K(c, 'decay', 0.85), K(c, 'glide', 0.12));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'wow', 0.5, 'the tape sags'), K(c, 'age', 0.5));
        const tp = nid('tape');
        if (c) acts.push(I(c, 'Cassette', { age: 0.55, wow: 0.7, flutter: 0.45, warp: 0.5, hiss: 0.25, mix: 0.95 }, 'the stretched-tape pitch wobble', tp));
        if (lead) acts.push(I(lead, 'Echoes', { mode: 'TAPE', time: 0.57, fb: 0.38, mix: 0.3 }, 'tape echo trailing the melody'));
        if (lead && !E.mods.spools && rnd() < 0.6) acts.push(...L.spoolsOn(lead, { slow: true, wow: 0.45, tone: 0.38 }));
        if (!E.mods.mantle && rnd() < 0.3) acts.push(...L.mantleOn(p, { dark: true, voicing: pick(['OPEN', 'NINTH']), level: 0.24 }), { do: 'insert', into: 'mantle', type: 'Cassette', set: { age: 0.5, wow: 0.6, mix: 0.8 }, why: 'the drone on a worn cassette too' });
        if (!G.beatless) acts.push(I('drums', 'Twin', { mode: 'LP', poles: '12dB', cutoff: 0.4, res: 0.08, spread: 0.1, motion: 0.05, mix: 1 }, 'dull the drums like an old sampler'), I('drums', 'Heat', { model: 'TAPE', drive: 0.3, tone: -0.3, mix: 0.6 }, 'saturated, dusty drums'));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'cutoff', 0.3, 'a round, soft bass'), K(bass, 'res', 0.05));
        if (c) acts.push({ do: 'add', type: 'Orbit', id: ob, why: 'a very slow LFO: the tape speed drifts' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.14), K(ob, 's2', 0.3),
          { do: 'mod', from: `${ob}.O1`, to: `${tp}.wow`, depth: 0.25, why: 'the wobble comes and goes' }, ...(kind(c) === 'Analog' ? [{ do: 'mod', from: `${ob}.O2`, to: `${c}.detune`, depth: 0.2, why: 'the detune drifts' }] : []));
        acts.push(K('mixer', 'verb', 0.55), K('mixer', 'dfb', 0.45));
      } else if (G.tex === 'hecker') {
        acts.push({ do: 'say', text: 'Tim Hecker colours: the chords are driven into tape saturation, then smeared through a cathedral, a granular cloud and a feedback network until they turn into one dense drone.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'SAW'), K(c, 'detune', 0.4), K(c, 'cutoff', 0.42), K(c, 'res', 0.1), K(c, 'env', 0.05), K(c, 'decay', 0.95));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'sus', 1, 'hold the tapes'), K(c, 'wow', 0.25));
        const ht = nid('heat'), gr = 'grains';
        if (c) acts.push(I(c, 'Heat', { model: ag > 0.55 ? 'FUZZ' : pick(['TAPE', 'TUBE']), drive: 0.5 + ag * 0.35, tone: -0.4, mix: 0.85 }, 'saturate the chords until they blur', ht),
          I(c, 'Halls', { type: 'CATHEDRAL', decay: 0.92, damp: 0.65, shim: 0, mix: 0.6 }, 'a huge, dark cathedral'),
          ...L.grainsOn(c, { size: 0.92, dens: 0.75, pitch: pick(['0', '-12']), spray: 0.7, fb: 0.55, level: 0.48, send: 0.6 }),
          I(gr, 'Horizon', { gravity: 0.86 + ag * 0.08, chaos: 0.25, damp: 0.6, mix: 0.45 }, 'a feedback network that thickens the cloud'),
          { do: 'add', type: 'Orbit', id: ob, why: 'very slow swells' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.1), K(ob, 's2', 0.5),
          { do: 'mod', from: `${ob}.O1`, to: `${ht}.drive`, depth: 0.2, why: 'the distortion swells and recedes' }, { do: 'mod', from: `${ob}.O2`, to: `${gr}.dens`, depth: 0.25, why: 'the cloud thickens and thins' });
        if (lead) acts.push(I(lead, 'Halls', { type: 'HALL', decay: 0.85, damp: 0.6, shim: 0, mix: 0.5 }, 'the cello far back in the room'));
        if (c && !E.mods.glacier && rnd() < 0.6) acts.push(...L.glacierOn(c, { stretch: 0.85, win: 'VAST', take: '4', level: 0.36 }));
        if (!E.mods.mantle && rnd() < 0.65) acts.push(...L.mantleOn(p, { dense: true, color: clamp(0.45 + ag * 0.3), level: 0.3, oct: '2' }));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'wave', 'TRI'), K(bass, 'cutoff', 0.24, 'a held sub under the drone'), K(bass, 'res', 0));
        acts.push(K('mixer', 'verb', 0.7), K('mixer', 'dfb', 0.4));
      } else if (G.tex === 'saw2') {
        acts.push({ do: 'say', text: 'Selected Ambient Works II colours: dark triangle pads, filters that drift open and closed over minutes, an enormous dark hall and a ghost an octave below.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'TRI'), K(c, 'detune', 0.25), K(c, 'cutoff', 0.3, 'dark'), K(c, 'res', 0.15), K(c, 'env', 0.08), K(c, 'decay', 0.95), K(c, 'glide', 0.25));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'wow', 0.2), K(c, 'tone', 0.3, 'dark tapes'));
        const tw = nid('twin');
        if (c) acts.push(I(c, 'Twin', { mode: 'LP', poles: '24dB', cutoff: 0.36, res: 0.2, spread: 0.3, motion: 0.35, mix: 1 }, 'a stereo filter drifting left and right', tw),
          I(c, 'Halls', { type: pick(['HALL', 'BLOOM']), decay: 0.95, damp: 0.75, shim: 0, mix: 0.55 }, 'an enormous, dark hall'),
          ...L.grainsOn(c, { size: 0.95, dens: 0.35, pitch: '-12', spray: 0.4, fb: 0.3, level: 0.32, send: 0.6 }),
          { do: 'add', type: 'Orbit', id: ob, why: 'a filter drift measured in minutes' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.1), K(ob, 's2', 0),
          { do: 'mod', from: `${ob}.O1`, to: `${tw}.cutoff`, depth: 0.18, why: 'the filter opens and closes over minutes' }, { do: 'mod', from: `${ob}.O2`, to: 'grains.pos', depth: 0.3, why: 'the ghost wanders' });
        if (lead) acts.push(I(lead, 'Echoes', { mode: 'CLOUD', time: 0.57, fb: 0.45, mix: 0.35 }, 'a voice heard through the walls'));
        if (lead && !E.mods.glacier && rnd() < 0.4) acts.push(...L.glacierOn(lead, { stretch: 0.7, win: 'SMOOTH', take: '2', level: 0.3, tone: 0.4 }));
        if (!E.mods.mantle && rnd() < 0.6) acts.push(...L.mantleOn(p, { dark: true, voicing: pick(['OPEN', 'OCTAVES', 'SUS']), tone: 0.25, level: 0.28, sub: 0.3 }));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'wave', 'TRI'), K(bass, 'cutoff', 0.22, 'a sub drone'), K(bass, 'res', 0));
        acts.push(K('mixer', 'verb', 0.75), K('mixer', 'dfb', 0.35));
      }
      return acts;
    },
    // ----- wildcards (Rae 2026-11-28, directive 1A): after the genre recipe, bring in 1-2 modules the recipe did not use,
    // rotating through the least-used ones so every design hears something different. Reuses the performer's own
    // "add ..." moves, so the new module is patched in properly and the performance keeps playing it.
    wildcards(p, n = 1) {
      // modules whose catalogue tags match the brief's words come up a little more often
      const words = new Set(`${p.task} ${p.persona} ${p.genre}`.toLowerCase().split(/[^a-z0-9]+/)), suits = kd => (Catalog.get(kd)?.tags || []).filter(t => words.has(t)).length * 0.6;
      const out = [], have = new Set(E.order.filter(id => E.cablesFrom(id).length || E.cables.some(c => c.to.mod === id)).map(id => E.mods[id].kind));
      for (let k = 0; k < n; k++) {
        const saved = A.lastAdd; A.lastAdd = 0; // the design is allowed to add straight away
        const cands = ai.WILD.filter(([mv, kd]) => !have.has(kd) && ai.MOVES[mv] && (() => { try { return ai.MOVES[mv].ok(); } catch (e) { return false; } })());
        A.lastAdd = saved;
        if (!cands.length) break;
        const [mv, kd] = wpick(cands.map(x => [x, (1 + suits(x[1])) * Taste.weight('inst:' + x[1], { genre: p.genre, role: '*' }) / (1 + (ai.wildUse[x[1]] || 0))]));
        A.lastAdd = 0; let acts = []; try { acts = ai.MOVES[mv].make(); } catch (e) { console.error(e); } A.lastAdd = performance.now();
        if (!acts.length) continue;
        have.add(kd); for (const x in ai.wildUse) ai.wildUse[x] *= 0.85; ai.wildUse[kd] = (ai.wildUse[kd] || 0) + 1; try { localStorage.setItem('patchmind.wild', JSON.stringify(ai.wildUse)); } catch (e) { /* no storage */ }
        out.push({ do: 'say', text: `Wildcard: bringing in ${Mods.TYPES[kd]?.label?.split(' (')[0] || kd}, a module this recipe would not normally reach for.` }, ...acts);
      }
      return out;
    },
    // ----- every sound through an effect (Rae 2026-11-28, directive 1B): any source still going straight into the mixer
    // gets a chorus, phaser, ensemble, echo, room or tape, chosen for its role and varied across the rack
    fxEvery(p, size = 28) {
      const acts = [], room = size - E.order.length; // leave room for the logic ideas that follow
      const bare = E.cables.filter(c => E.mods[c.to.mod]?.kind === 'Mixer' && !ai.PROC.has(E.mods[c.from.mod]?.kind) && E.mods[c.from.mod]);
      const seen = new Set(); bare.sort((a, b) => (a.from.mod === 'drums') - (b.from.mod === 'drums'));
      for (const c of bare) {
        if (acts.length >= room || seen.has(c.from.mod + c.from.port)) continue; seen.add(c.from.mod + c.from.port);
        acts.push(ai.fullFx(c.from.mod, p, c.from.port));
      }
      if (acts.length) acts.unshift({ do: 'say', text: `Every sound gets an effect: ${acts.map(a => `${Mods.TYPES[a.type].label.split(' (')[0]} on ${E.mods[a.into].name}`).join(', ')}.` });
      return acts;
    },
    // ----- effects: 1-3 inserts chosen by the personality and genre, never the same few every time -----
    fxPack(p, max) {
      const ag = agg(p), ch = cha(p), calm = p.tr.calm, g = p.genre, acts = [], room = 30 - E.order.length;
      if (room < 2) return acts;
      const bass = ['titan', 'acid'].find(ai.routed) || E.order.find(id => E.mods[id].kind === 'Titan' && ai.routed(id));
      const leads = E.order.filter(id => ai.routed(id) && ['Analog', 'Chip', 'Bodies', 'Reel', 'LPG', 'Sampler', 'Helix', 'Facet', 'Chameleon', 'Oddling', 'Marrow', 'Satchel'].includes(E.mods[id].kind) && id !== bass && !(E.mods[id].kind === 'Sampler' && ['bass', 'breaks', 'texture', 'fx'].includes(Samples.INFO[E.mods[id].params.bank.choice]?.family)));
      const lead = leads.length ? pick(leads) : null, drums = ai.routed('drums') ? 'drums' : null;
      const has = t => E.order.some(id => E.mods[id].kind === t && E.cables.some(c => c.from.mod === id));
      const I = (into, type, set, why, port) => ({ do: 'insert', into, port, type, set, why });
      const ideas = [];
      if (bass) {
        ideas.push([0.3 + ag * 1.3, () => I(bass, 'Heat', { model: ag > 0.6 ? pick(['FUZZ', 'FOLD', 'RECTIFY', 'TUBE', 'PARABOLA']) : pick(['TUBE', 'TAPE']), drive: 0.25 + ag * 0.4, tone: -0.2, mix: 0.55 + ag * 0.35 }, 'grit on the bass')]);
        ideas.push([g === 'dubstep' ? 1.8 : 0.25 + ch * 0.4, () => I(bass, 'Vowel', { vowel: rnd() * 0.5, res: 0.5, drive: 0.4, mix: 0.75 }, 'a talking formant on the bass')]);
        ideas.push([0.2 + ag * 0.3, () => I(bass, 'Twin', { mode: 'LP', poles: '24dB', cutoff: 0.42 + rnd() * 0.1, res: 0.15 + ag * 0.15, spread: 0.12, motion: 0.1, env: 0.45 + ag * 0.3, mix: 1 }, 'an envelope-opened filter on the bass')]);
        ideas.push([ch * 0.7, () => I(bass, 'Bode', { shift: 0.52 + rnd() * 0.04, fb: 0.15, mix: 0.3 }, 'a slight frequency shift for an inharmonic edge')]);
      }
      if (lead) {
        ideas.push([0.7 + calm * 0.3, () => I(lead, 'Echoes', { mode: pick(['TAPE', 'PINGPONG', 'MULTI', 'CLOUD']), time: pick([0.43, 0.5, 0.57]), fb: 0.35 + ch * 0.25, mix: 0.3 }, 'echoes around the lead')]);
        ideas.push([0.3 + calm * 0.9 + (g === 'ambient' ? 1 : 0), () => I(lead, 'Halls', { type: pick(['HALL', 'PLATE', 'CATHEDRAL', 'BLOOM', 'SPRING']), decay: 0.45 + calm * 0.3, shim: 0, mix: 0.35 }, 'a room of its own')]);
        ideas.push([0.5, () => I(lead, 'Ensemble', { mode: pick(['CHORUS', 'ENSEMBLE', 'DIMENSION', 'FLANGER', 'TZF']), depth: 0.6, mix: 0.5 }, 'width and movement')]);
        ideas.push([0.45 + ch * 0.25, () => I(lead, 'Twin', { mode: pick(['LP', 'BAND', 'BP']), cutoff: 0.5 + rnd() * 0.12, res: 0.2 + ch * 0.2, spread: 0.3 + rnd() * 0.3, motion: 0.2 + calm * 0.3, env: 0.3, mix: 1 }, 'a stereo filter that breathes left and right')]);
        ideas.push([0.35 + ch * 0.3, () => I(lead, 'Phaser', { stages: pick([4, 8, 12]), rate: 0.25, regen: 0.5, mix: 0.6 }, 'a sweeping phaser')]);
        ideas.push([0.25 + calm * 0.4 + ch * 0.3, () => I(lead, 'Prism', { i1: pick([12, 7, 5, -12]), i2: pick([7, 19, -5, 12]), fb: 0.3 + ch * 0.3, mix: 0.3 }, 'cascading harmonies')]);
        ideas.push([g === 'ambient' || calm > 0.5 ? 0.9 : 0.25, () => I(lead, 'Cassette', { age: 0.35 + rnd() * 0.3, wow: 0.35, mix: 0.8 }, 'a worn tape colour')]);
        ideas.push([g === 'ambient' ? 0.15 : 0.25, () => I(lead, 'Sympathy', { chord: pick(['MIN', 'SUS4', 'MIN9', 'FIFTH']), decay: 0.5, mix: 0.35 }, 'sympathetic strings ringing in key')]);
        ideas.push([ch * 1.1 + (g === 'experimental' || g === 'noise' ? 0.8 : 0), () => I(lead, 'Horizon', { gravity: 0.85 + ch * 0.18, chaos: ch * 0.6, mix: 0.3 }, 'a chaotic feedback cloud')]);
        ideas.push([ch * 0.6 + ag * 0.3, () => I(lead, 'Bode', { mode: pick(['SINGLE', 'STEREO']), shift: 0.5 + (rnd() - 0.5) * 0.12, fb: 0.5, mix: 0.35 }, 'a barber-pole frequency spiral')]);
      }
      if (drums) {
        ideas.push([0.25 + ag * 0.9, () => I(drums, 'Pump', { glue: 0.4 + ag * 0.3, ott: ag * 0.5, gain: 0.55 }, 'glue and punch on the drums')]);
        ideas.push([0.2 + ag * 0.6 + ch * 0.4, () => I(drums, 'Stutter', { type: 'MIX', chance: 0.15 + ch * 0.25 }, 'glitch fills at the ends of bars')]);
        ideas.push([g === 'noise' || g === 'chip' ? 0.8 : 0.15, () => I(drums, 'Heat', { model: 'CRUSH', bits: 0.5, rate: 0.55, mix: 0.5 }, 'crushed drums')]);
      }
      // bus effects on the whole mix
      if (E.mods.mixer && E.findCable('monitor', 'IN')?.from.mod === 'mixer') {
        ideas.push([ag > 0.55 ? 0.7 + ag * 0.6 : 0.1, () => I('mixer', 'Pump', { glue: 0.35, ott: 0.25 + ag * 0.3, pump: /edm|dubstep|house|techno|trance|big room/i.test(p.task + ' ' + g) || ag > 0.7 ? 0.45 : 0, gain: 0.5 }, 'squash and sidechain pump on the whole mix')]);
      }
      { const fw = Genres.get(g)?.fxw; if (fw) ideas.forEach(x => { try { const t = x[1]().type; x[0] *= fw[t] ?? 1; } catch (e) { /* keep */ } }); }
      ideas.forEach(x => { try { x[0] *= Chance.unused(x[1]().type); } catch (e) { /* keep */ } }); // not the last songs' effects again
      const n = Math.min(max || (1 + (rnd() < 0.6) + (ag + ch > 1.2 ? 1 : 0)), Math.floor(room / 1));
      const chosen = [];
      for (let k = 0; k < n && ideas.length; k++) { const f = wpick(ideas.map((x, i) => [i, x[0]])); const a = ideas[f][1](); ideas.splice(f, 1); if (!has(a.type) || rnd() < 0.3) chosen.push(a); }
      if (!chosen.length) return acts;
      acts.push({ do: 'say', text: `Adding effects: ${chosen.map(a => Mods.TYPES[a.type].label.split(' (')[0] + ' on ' + E.mods[a.into].name).join(', ')}.` }, ...chosen);
      return acts;
    },
    // ----- modulation: an LFO module wired straight onto 2-4 knobs (synths, filters, effects) -----
    modPack(p, o = {}) {
      const tg = ai.modTargets(); if (tg.length < 1 || E.order.length > 29) return [];
      if (!o.kind && !E.mods.scribe && E.mods.clock && rnd() < 0.25) return ai.scribeLayer(p); // sometimes a recorded hand instead of an LFO
      const ch = cha(p), ag = agg(p), drama = o.drama ?? (ag + ch > 1.1 ? 1 : p.tr.calm > 0.5 ? 0 : rnd() < 0.5 ? 1 : 0);
      const kind = o.kind || wpick([['Orbit', 2], ['Performer', /dubstep|edm|house|techno|trance/i.test(p.genre + p.task) ? 1.6 : 0.6], ['Attractor', 0.3 + ch * 1.2]]);
      const id = E.newId(LFO.TYPES[kind].prefix), acts = [{ do: 'say', text: `Adding ${LFO.TYPES[kind].label.split(' (')[0]} to move ${Math.min(tg.length, 4)} knobs ${drama ? 'dramatically' : 'subtly'}.` }, { do: 'add', type: kind, id, why: drama ? 'big, obvious movement' : 'slow, subtle movement' }];
      let outs;
      if (kind === 'Orbit') {
        acts.push(K(id, 'r1', drama ? pick([0.6, 0.73, 0.8]) : pick([0.07, 0.14, 0.2])), K(id, 's1', rnd() * 0.75), K(id, 'r2', drama ? pick([0.47, 0.67]) : pick([0.14, 0.2, 0.27])), K(id, 's2', rnd()));
        if (ch > 0.5) acts.push(K(id, 'xmod', ch * 0.5, 'the LFOs push each other around'));
        outs = ['O1', 'O2', 'O3', 'O4'];
      } else if (kind === 'Performer') {
        acts.push({ do: 'performer', mod: id, lane: 1, preset: pick(drama ? ['WOB8', 'WOB3', 'DUB', 'TALK', 'STUTTER'] : ['SWEEP', 'RISE', 'STAIRS']) }, { do: 'performer', mod: id, lane: 2, preset: pick(['PUMP', 'GATE', 'SWEEP', 'TALK']) });
        outs = ['P1', 'P2', 'P1', 'P2'];
      } else { acts.push(K(id, 'model', pick(LFO.MODELS.slice(0, 3))), K(id, 'speed', drama ? 0.6 : 0.3), K(id, 'chaos', 0.4 + ch * 0.5)); outs = ['X', 'Y', 'Z', 'X']; }
      const picks = tg.sort(() => rnd() - 0.5).slice(0, drama ? 4 : 3);
      picks.forEach(([m, k, sub, dra], i) => acts.push({ do: 'mod', from: `${id}.${outs[i % outs.length]}`, to: `${m}.${k}`, depth: ai.safeDepth(m, k, drama ? dra : sub), why: drama ? 'big movement' : 'gentle drift' }));
      return acts;
    },
    // a macro knob that sweeps several knobs together, plus a riser for the builds
    macroPack() {
      const tg = ai.modTargets(); if (tg.length < 2 || E.order.length > 29 || E.order.some(id => E.mods[id].kind === 'Macros')) return [];
      const id = E.newId('macro'), all = tg.sort(() => rnd() - 0.5), picks = all.slice(0, 3), riseT = all[3] || null;
      return [{ do: 'say', text: 'Adding a macro: one knob that opens several things at once, and a riser for the builds.' }, { do: 'add', type: 'Macros', id, why: 'one knob for big gestures' },
        ...picks.map(([m, k, , dra]) => ({ do: 'mod', from: `${id}.M1`, to: `${m}.${k}`, depth: ai.safeDepth(m, k, Math.abs(dra)), why: 'macro 1 opens it' })),
        ...(riseT ? [{ do: 'mod', from: `${id}.RISE`, to: `${riseT[0]}.${riseT[1]}`, depth: ai.safeDepth(riseT[0], riseT[1], Math.abs(riseT[3])), why: 'the riser opens it during builds' }] : [])];
    },
    // ----- logic: on every design, Logic, Edge and Compare build rhythms and switches the song sections then reshape -----
    // Logic makes a new drum line out of two rhythms (cutting in front of whatever already plays the drums' TRIG),
    // Edge turns a bass or lead line's note-offs into hits on Logic's third input, and Compare turns a slow LFO
    // into hits and a 0/1 switch. The song engine changes all three per section (see LOGIC_ROLE).
    // One or two ideas per song, chosen for the genre, the personality and your taste, and only when they suit: each is
    // something you can hear, not a module for its own sake. o.all patches every idea (when the brief asks for logic).
    logicIdeas(p, o = {}) {
      const g = p.genre || '', calm = p.tr.calm, ch = cha(p), ctx = { genre: g, role: '*' }, club = /techno|house|acid|dnb|jungle|dubstep|garage|trance|noise|experimental|trap/.test(g);
      const I = [['third rhythm', ['Logic'], club ? 1.2 : 0.5, 'two rhythms combine into a third on the drums'], ['opening mask', ['Logic', 'Timing'], club ? 1.1 : 0.35, 'a step mask that opens as the song grows'], ['staircase', ['Count'], 0.9, 'a knob that climbs one step a bar through each phrase'],
        ['every other bar', ['Count', 'Flip'], 0.8, 'something that switches on one bar and off the next'], ['note ends', ['Logic', 'Edge'], club ? 0.8 : 0.35, 'hits where the bass notes end'], ['crossing the line', ['Compare'], 0.5 + ch * 0.6, 'a slow wave that fires something as it crosses a line']];
      if (o.all) return I;
      // how many: calm or acoustic songs often need none
      const n = /ambient|drone|jazz|gospel|classical|cinematic|folk|soul/.test(g) || calm > 0.6 ? (rnd() < 0.55 ? 0 : 1) : (rnd() < 0.12 ? 0 : 1) + (rnd() < 0.2 + ch * 0.45 ? 1 : 0), out = [], left = I.slice();
      while (out.length < n && left.length) { const x = wpick(left.map(i => [i, i[2] * Taste.weight('logic:' + i[0], ctx) / (1 + (A.lastLogic || []).filter(k => k === i[0]).length)])); out.push(x); left.splice(left.indexOf(x), 1); }
      return out;
    },
    logicPack(p, o = {}) {
      const ideas = L.logicIdeas(p, o), want = new Set(ideas.flatMap(i => i[1])); A.logicNow = ideas.map(i => i[0]); A.lastLogic = [...A.logicNow, ...(A.lastLogic || [])].slice(0, 6);
      if (!ideas.length) { A.log('sys', 'no logic modules in this one: the song does not need them'); return []; }
      const acts = [{ do: 'say', text: `Logic idea${ideas.length > 1 ? 's' : ''} for this song: ${ideas.map(i => i[3]).join('; ')}.` }], used = k => E.order.find(id => E.mods[id].kind === k && E.cablesFrom(id).length);
      const room = () => 32 - E.order.length - acts.filter(a => a.do === 'add').length;
      const seqs = ai.activeSeqs(), bassSeq = seqs.find(id => E.cablesFrom(id, 'NOTE').some(c => ['Titan', 'Analog'].includes(E.mods[c.to.mod]?.kind) && /titan|acid|bass/.test(c.to.mod))) || seqs[0];
      const calm = p.tr.calm, ag = agg(p);
      let lg = used('Logic'), lgC = false, lgDrums = !!(lg && E.findCable('drums', 'TRIG')?.from.mod === lg);
      // knobs this pack drops a 0/1 or stepped level on, one each (modTargets() does not know about this plan yet)
      const taken = new Set(), knobFor = () => { const k = ai.modTargets().filter(([m, kk]) => !taken.has(m + '.' + kk)).sort(() => rnd() - 0.5)[0]; if (k) taken.add(k[0] + '.' + k[1]); return k; };
      // 1. LOGIC: two rhythms in, a third out
      if (want.has('Logic') && !lg && ai.drumsOn() && room() >= 1) {
        lg = E.newId('logic');
        const ex = E.findCable('drums', 'TRIG'), exSrc = ex ? `${ex.from.mod}.${ex.from.port}` : null;
        const gates = seqs.filter(id => id !== bassSeq || seqs.length === 1).map(id => id + '.GATE');
        const other = gates.length ? pick(gates) : 'clock.BEAT';
        const a = exSrc || other, b = exSrc ? other : (other === 'clock.BEAT' ? 'clock.CLK' : 'clock.BEAT');
        const fn = o.fn || (calm > 0.5 ? 'AND' : pick(['XOR', 'XOR', 'ONEHOT', 'OR']));
        const nm = s => s.split('.')[0] === 'clock' ? (s.endsWith('BEAT') ? 'the beat' : 'the 16ths') : E.mods[s.split('.')[0]].name;
        acts.push({ do: 'say', text: `Logic: ${nm(a)} against ${nm(b)} makes a third rhythm for the drums. Each section of the song switches its function (AND sparse, XOR and ONEHOT syncopated, OR busy).` },
          { do: 'add', type: 'Logic', id: lg, why: 'boolean gates that make a new rhythm out of two' });
        if (ex) acts.push({ do: 'unpatch', to: 'drums.TRIG', why: 'Logic cuts in between this rhythm and the drums' });
        acts.push(P(a, `${lg}.A`, exSrc ? 'the rhythm that was playing the drums' : 'first rhythm'), P(b, `${lg}.B`, 'second rhythm'),
          K(lg, 'pass', exSrc ? 'LAST' : 'A', exSrc ? 'keep each hit\'s own drum' : null), K(lg, 'fn', fn, `${fn} for now; the sections will change it`));
        if (!exSrc) acts.push(K('drums', 'trigv', pick(['RS', 'LT', 'CP', 'HT']), 'a mid or low drum, never the cowbell'));
        acts.push(K('drums', 'gap', '1/8', 'never a roll: each drum rests an 8th note between logic hits'), P(`${lg}.OUT`, 'drums.TRIG', 'the combined rhythm plays the drums'));
        lgC = true; lgDrums = true;
      } else if (lg && !E.findCable(lg, 'C')) lgC = true;
      // 1b. TIMING: between Logic and the drums, a step mask that each section changes (never a roll)
      let tm = used('Timing');
      if (want.has('Timing') && !tm && lgDrums && room() >= 1) {
        tm = E.newId('timing');
        acts.push({ do: 'say', text: 'Timing: the logic rhythm goes through a step mask on the 16ths before it reaches the drums. Verses thin it, choruses open it, fills leave a gap.' },
          { do: 'add', type: 'Timing', id: tm, why: 'a clock-controlled gate: only chosen steps pass' },
          { do: 'unpatch', to: 'drums.TRIG', why: 'Timing goes in between' }, P(`${lg}.OUT`, `${tm}.IN`, 'the logic rhythm'), P('clock.CLK', `${tm}.CLK`, 'one mask step per 16th'),
          K(tm, 'mode', 'MASK', 'mask mode'), K(tm, 'mask', calm > 0.5 ? 'x.x.' : pick(['x.xx.x..', 'xx.x', 'x..x..x.']), 'a pattern of open steps'), P(`${tm}.OUT`, 'drums.TRIG', 'the masked rhythm plays the drums'));
      } else if (tm && !E.findCable(tm, 'CLK')) tm = null;
      // 1c. COUNT: counts bars into phrases; STEP climbs across the phrase on a knob, DIV realigns the mask
      let cnt = used('Count');
      if (want.has('Count') && !cnt && room() >= 1) {
        cnt = E.newId('count'); const k = knobFor();
        acts.push({ do: 'say', text: `Count: it counts bars into 4-bar phrases${k ? `, and its staircase raises ${E.mods[k[0]].name} ${E.mods[k[0]].params[k[1]].label} one step per bar` : ''}. Each section sets the phrase length.` },
          { do: 'add', type: 'Count', id: cnt, why: 'a bar counter: phrases, steps and divisions' }, P('clock.BAR', `${cnt}.CLK`, 'one count per bar'), K(cnt, 'n', '4', 'four-bar phrases'));
        if (k) acts.push({ do: 'mod', from: `${cnt}.STEP`, to: `${k[0]}.${k[1]}`, depth: ai.safeDepth(k[0], k[1], k[2]), why: 'a stepped rise across each phrase' });
        if (tm) acts.push(P(`${cnt}.DIV`, `${tm}.RST`, 'the mask starts over on every phrase'));
      }
      // 1d. FLIP: one channel alternates every bar, the other every phrase; each flips a knob
      if (want.has('Flip') && !used('Flip') && room() >= 1) {
        const fl = E.newId('flip'), k1 = knobFor(), k2 = cnt ? knobFor() : null;
        if (k1 || k2) {
          acts.push({ do: 'say', text: `Flip: a toggle that alternates every bar${cnt ? ' and another that alternates every phrase' : ''}, each switching a knob back and forth${k1 ? ` (${E.mods[k1[0]].name} ${E.mods[k1[0]].params[k1[1]].label})` : ''}.` },
            { do: 'add', type: 'Flip', id: fl, why: 'flip-flops: on one bar, off the next' }, K(fl, 'mode1', 'TOGGLE'), K(fl, 'mode2', 'TOGGLE'), P('clock.BAR', `${fl}.CLK1`, 'flips every bar'));
          if (cnt) acts.push(P(`${cnt}.DIV`, `${fl}.CLK2`, 'flips every phrase'));
          if (k1) acts.push({ do: 'mod', from: `${fl}.L1`, to: `${k1[0]}.${k1[1]}`, depth: ai.safeDepth(k1[0], k1[1], k1[2]), why: 'on one bar, off the next' });
          if (k2) acts.push({ do: 'mod', from: `${fl}.L2`, to: `${k2[0]}.${k2[1]}`, depth: ai.safeDepth(k2[0], k2[1], k2[2]), why: 'phrase A, phrase B' });
        }
      }
      // 2. EDGE: the bass or lead line's note-offs (and onsets) become hits
      if (want.has('Edge') && !used('Edge') && bassSeq && room() >= 1) {
        const ed = E.newId('edge'), tgt = [lgC && `${lg}.C`, ai.freeIn('slope.TRIG') && E.mods.slope && 'slope.TRIG', E.mods.grains && ai.freeIn('grains.TRIG') && 'grains.TRIG'].filter(Boolean);
        if (tgt.length) {
          const to = tgt[0], port = to.endsWith('.C') ? 'FALL' : 'BOTH';
          acts.push({ do: 'say', text: `Edge: ${E.mods[bassSeq].name}'s ${port === 'FALL' ? 'note-offs' : 'note starts and ends'} become triggers for ${to.endsWith('.C') ? 'Logic\'s third input, so the bass line shapes the drum rhythm too' : E.mods[to.split('.')[0]].name}.` },
            { do: 'add', type: 'Edge', id: ed, why: 'edge detector: hits from the ends of notes' },
            P(`${bassSeq}.NOTE`, `${ed}.IN`, 'the line to listen to'), K(ed, 'width', 0, 'short triggers for now'), P(`${ed}.${port}`, to, port === 'FALL' ? 'a hit as each note ends' : 'two hits per note'));
          if (to.endsWith('.C')) lgC = false;
        }
      }
      // 3. COMPARE: a slow LFO crossing a line becomes hits and a 0/1 switch
      if (want.has('Compare') && !used('Compare') && room() >= 1) {
        let src = ai.cvSources().find(s => /^orbit|^attr|^swarm/.test(s)) || ai.cvSources()[0];
        if (!src && room() >= 2) {
          const ob = E.newId('orbit');
          acts.push({ do: 'add', type: 'Orbit', id: ob, why: 'a slow LFO for the comparator to watch' }, K(ob, 'r1', pick([0.14, 0.2]), 'slow: a few crossings a phrase'), K(ob, 's1', 0));
          src = `${ob}.O1`;
        }
        const tg = [lgC && `${lg}.C`, E.mods.prime && ai.freeIn('prime.NEXT') && 'prime.NEXT', ...E.order.filter(id => E.mods[id].kind === 'Stutter' && ai.freeIn(id + '.TRIG')).map(id => id + '.TRIG'),
          E.mods.grains && ai.freeIn('grains.TRIG') && 'grains.TRIG', E.mods.slope && ai.freeIn('slope.TRIG') && 'slope.TRIG'].filter(Boolean);
        const knob = knobFor();
        if (src && (tg.length || knob)) {
          const cmp = E.newId('cmp'), lvl = 0.15 + rnd() * 0.25, to = tg[0];
          const what = !to ? '' : to.endsWith('.C') ? 'Logic\'s third input' : to === 'prime.NEXT' ? 'the rhythm generator, stepping it to the next base rhythm' : E.mods[to.split('.')[0]].name;
          acts.push({ do: 'say', text: `Compare: when ${E.mods[src.split('.')[0]]?.name || 'the LFO'} rises past ${lvl.toFixed(2)}${what ? `, it fires ${what} on the grid` : ''}${knob ? `; while it is above, ${E.mods[knob[0]].name} ${E.mods[knob[0]].params[knob[1]].label} jumps` : ''}. Each section moves the line.` },
            { do: 'add', type: 'Compare', id: cmp, why: 'a comparator: turns a moving voltage into hits and switches' },
            P(src, `${cmp}.A`, 'the voltage to watch'), K(cmp, 'thr', (lvl + 1) / 2, 'the line it has to cross'), K(cmp, 'hyst', 0.2, 'hysteresis so it does not chatter'), K(cmp, 'snap', ag > 0.6 ? '1/16' : '1/8', 'land the hits on the grid'));
          if (to) acts.push(P(`${cmp}.UP`, to, 'each upward crossing fires it'));
          if (knob) acts.push({ do: 'mod', from: `${cmp}.GT`, to: `${knob[0]}.${knob[1]}`, depth: ai.safeDepth(knob[0], knob[1], knob[2]), why: 'a 0/1 switch: up while the LFO is above the line' });
        }
      }
      return acts.length > 1 ? acts : [];
    }
  };

  const RECIPES = {
    acid: p => ({ bpm: 128 + Math.round(rnd() * 8), kit: '909', acts: [...L.drums(p, 'acid', '909'), ...L.acid(p), ...L.workoutDrums('RS', '1/16', 5, 0.85), ...(cha(p) > 0.45 || agg(p) > 0.6 ? L.geiger(p) : []), ...(p.mode === 'perform' ? L.slopeTo('acid.CUT') : [])] }),
    dubstep: p => ({ bpm: 140, acts: [...L.drums(p, 'half', '909'), ...L.titan(p, true), ...L.workoutDrums('CH', '1/16T', 7, 0.6), ...(cha(p) > 0.45 ? [...L.geiger(p), ...L.geigerDrums()] : [])] }),
    dnb: p => ({ bpm: 172, acts: [...L.drums(p, 'dnb', '909'), ...L.titan(p, false, 'reese'), ...(rnd() < 0.35 ? L.bodies(p, 'STRING', 4) : L.reelLayer(p, pick(['STRINGS', 'CHOIR', 'CELLO']))), ...L.swarmTo(['titan.CUT'], '1 BAR'), ...(rnd() < 0.6 ? L.primeDrums({ ...p, genre: 'dnb' }) : [])] }),
    techno: p => ({ bpm: 130, acts: [...L.drums(p, 'techno', '909'), ...L.acid(p), K('acid', 'model', 'LADDER'), K('acid', 'decay', 0.2), ...L.bodies(p, 'MEMBRANE', 1), ...L.slopeTo('acid.CUT'), ...L.workoutDrums(pick(['RS', 'LT', 'CP']), '1/16', 3, 0.9), ...L.grainsOn('bodies', { size: 0.45, dens: 0.4, level: 0.35, send: 0.5 })] }),
    house: p => ({ bpm: 124, acts: [...L.drums(p, 'house', '909'), ...(rnd() < 0.5 ? L.primeDrums(p) : []), ...L.lead(p, 'JOVE'), ...L.contourEnv('lead', 'seq2.GATE'), K('lead', 'cutoff', 0.35, 'closed down so the envelope plucks it'), ...L.acid(p), K('acid', 'model', 'LADDER'), K('acid', 'res', 0.3)] }),
    chip: p => ({ bpm: 150, acts: [...L.drums(p, 'chip', 'LOFI'), ...L.chip(p), ...L.lead(p, 'SEM'), K('seq2', 'oct', 1)] }),
    // ambient is no longer a legacy recipe: genres.js holds three flavours and L.genre + L.ambientTex build them
    noise: p => ({ bpm: 145, acts: [...L.drums(p, 'noise', 'DIRT'), ...L.geiger(p), ...L.geigerDrums(), ...L.titan(p, true), K('titan', 't1', 'METAL'), P('ent.CV', 'titan.CUT', 'random voltages tear at the bass filter'), P('clock.CLK', 'ent.CLK'), ...L.shTo('fold.FOLD', 'geiger.TRIG'), ...L.grainsOn('titan', { size: 0.3, dens: 0.8, pitch: '-12', spray: 0.8, fb: 0.5, level: 0.4, send: 0.2 })] }),
    trap: p => ({ bpm: 140, acts: [...L.drums(p, 'trap', '808'), K('drums', 'decay', 0.9), K('drums', 'tune', 0.35), ...L.lead(p, 'PROPHECY'), ...L.workoutDrums('CH', '1/32', 11, 0.55)] }),
    experimental: p => ({ bpm: 100, acts: [...L.bodies(p, 'STRING', 1), ...L.geiger(p), P('geiger.TRIG', 'slope.TRIG'), K('slope', 'cycle', 'OFF'), P('ent.CV', 'fold.FOLD', 'noise CV animates the folds'), ...L.chip(p), K('chip', 'wave', 'METAL'), K('mixer', 'l5', 0.35), ...L.marblesLayer(p, 'lead'), K('lead', 'model', 'PROPHECY'), ...L.contourEnv('lead', 'marbles.T1'), K('contour', 'cy2', 'ON'), P('contour.OUT2', 'vcfq.CV', 'cycling function sweeps the filter'), ...L.shTo('lead.FM', 'marbles.T3')] })
  };

  Object.assign(ai, { K, P, L, RECIPES });
})();
