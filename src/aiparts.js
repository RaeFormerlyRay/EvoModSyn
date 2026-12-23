// aiparts.js: how the performer uses the workshop's parts. It builds whole voices from them (oscillator, filter, amplifier,
// envelope, with a sequencer of their own), puts single parts into sounds that are already playing, and keeps changing
// their circuits and cross-patches. Loaded after aihardware.js.
'use strict';
(() => {
  const A = AI, ai = AI.parts;
  const { E, clamp, rnd, pick, wpick, K, P, MOVES, WILD, MODT, nudge, canAdd, routed, melody, bassLine, keyRoot, keyScale, mixEnd, modTargets, safeDepth } = ai;
  const prof = () => A.prof || { tr: {}, genre: '' }, tr = (k, d = 0.4) => prof().tr?.[k] ?? d, r = (a, b) => a + rnd() * (b - a), soft = () => tr('calm') > 0.55;
  const say = text => ({ do: 'say', text }), nm = id => E.mods[id]?.name || id, first = s => String(s).split(' · ')[0];
  const has = kind => E.order.some(id => E.mods[id].kind === kind), all = kind => E.order.filter(id => E.mods[id].kind === kind && routed(id));

  for (const k of ['LowPass', 'HighPass', 'MultiFilter', 'Comb', 'FilterBank', 'VCA', 'Shaper', 'RingMod', 'Dimension', 'Feedback', 'Vector']) ai.INLINE.add(k); // a sound goes in and comes out
  for (const k of ['HighPass', 'Comb', 'FilterBank', 'Shaper', 'RingMod', 'Dimension', 'Feedback']) ai.PROC.add(k); // enough of an effect by itself: a filter or an amplifier is not

  // ---------- voices ----------
  // Each drawing is a small patch: parts [kind, short name, knobs], cables between the short names, modulation cables
  // [from, to, depth], who gets the notes, and which part goes to the mixer. Everything opens below the shrill range and
  // nothing is a struck, high FM sine (no bells).
  const env = (a, d, s, rel, type = 'CURTIS ADSR') => ({ type, a, d, s, r: rel });
  const low = role => role === 'bass';
  const VOICES = {
    'build analog voice': { kind: 'VCO', roles: ['bass', 'lead', 'chords'], draw(role) {
      if (role === 'chords') return { say: 'four oscillators through a smooth low-pass each, with a slow envelope for every note, and a chorus that makes it wide', voices: '4',
        parts: [['VCO', 'vco', { type: pick(['DCO 82', 'JOVE 81', 'SWARM 96']), wave: 0.6667, color: r(0.2, 0.4), sub: 0.15, age: 0.3 }], ['LowPass', 'vcf', { type: pick(['JOVE 81', 'FIVE 78']), cut: r(0.42, 0.5), res: 0.15, env: 0.68 }], ['VCA', 'vca', { type: 'CURTIS' }], ['Envelope', 'env', env(r(0.55, 0.68), 0.7, 0.75, 0.68)], ['Dimension', 'wide', { type: pick(['DIMENSION 79', 'CHORUS I', 'ENSEMBLE 75']), amt: 0.6 }]],
        cables: ['vco.OUT>vcf.IN', 'vcf.OUT>vca.IN', 'env.ENV>vcf.CUT', 'env.ENV>vca.CV', 'vca.OUT>wide.IN'], notes: ['vco', 'env'], out: 'wide', level: 0.5, send: 0.35 };
      const [osc, vcf, words] = low(role) ? pick([['LADDER 70', 'LADDER 70', 'a fat oscillator with its sub into a transistor ladder'], ['SILVER 82', 'SILVER 82', 'a silver-box saw into a diode ladder'], ['SEMI 71', 'KRUGLY', 'a raw saw into a rude eastern filter']]) : pick([['PATCH 78', 'PATCH 78', 'a patch-panel synth: two filters in a row that scream when pushed'], ['FIVE 78', 'FIVE 78', 'a brass-like saw into a smooth four-pole'], ['EASEL 73', 'VACTROL', 'a folded sine into a filter that opens like a plucked string'], ['CASE 69', 'CASE 69', 'an unsteady oscillator into a rubbery diode ladder']]);
      const two = osc === 'PATCH 78';
      return { say: words, parts: [['VCO', 'vco', { type: osc, wave: low(role) || rnd() < 0.7 ? 0.6667 : 1, oct: low(role) ? '-1' : '0', sub: low(role) ? 0.45 : 0.1, color: r(0.25, 0.5), glide: low(role) ? 0.1 : 0 }], ...(two ? [['HighPass', 'hpf', { type: 'PATCH 78', cut: 0.25, res: 0.35 }]] : []), ['LowPass', 'vcf', { type: vcf, cut: low(role) ? r(0.28, 0.38) : r(0.4, 0.48), res: clamp(r(0.2, 0.4) + tr('aggression') * 0.25), env: r(0.7, 0.8), drive: 0.2 + tr('aggression') * 0.3 }], ['VCA', 'vca', { type: pick(['LADDER 902', 'OTA 3080']) }], ['Envelope', 'env', env(0.1, r(0.45, 0.58), low(role) ? 0.45 : 0.3, 0.42, 'CONTOUR 911')]],
        cables: [two ? 'vco.OUT>hpf.IN' : 'vco.OUT>vcf.IN', ...(two ? ['hpf.OUT>vcf.IN'] : []), 'vcf.OUT>vca.IN', 'env.ENV>vcf.CUT', 'env.ENV>vca.CV'], notes: ['vco', 'env', 'vcf'], out: 'vca' };
    } },
    'build wavetable voice': { kind: 'Wavetable', roles: ['bass', 'lead', 'chords'], draw(role) {
      const pad = role === 'chords', table = low(role) ? pick(['GROWL', 'THROAT', 'TALK BOX', 'SUB BLOOM', 'RAZOR']) : pick(['VOWELS', 'STRINGS', 'REED', 'HOLLOW', 'WOOD', 'PULSE WIDTH']);
      return { say: `${low(role) ? 'a growling' : 'a slowly turning'} wavetable, scanned by ${low(role) ? 'a wobble locked to the beat' : 'an envelope'}, into one of sixteen filter shapes`, voices: pad ? '4' : '1',
        parts: [['Wavetable', 'wt', { table, type: low(role) ? pick(['BEND +/-', 'BEND +', 'SPECTRUM']) : pick(['SPECTRUM', 'FORMANT', 'MIRROR', 'SMEAR']), pos: r(0.1, 0.4), amt: low(role) ? 0.65 : 0.8, uni: low(role) ? '3' : pad ? '2' : '3', det: 0.2, level: 0.6, oct: low(role) ? '-1' : '0' }], ['MultiFilter', 'vcf', { type: low(role) ? pick(['SCREAM', 'ACID', 'DAFT']) : pick(['LOW 2', 'BAND', 'DAFT']), env: low(role) ? 0.6 : 0.66, cut: low(role) ? r(0.4, 0.5) : r(0.5, 0.58), res: r(0.15, 0.35) }], ['VCA', 'vca', { type: 'CURTIS' }], ['Envelope', 'env', pad ? env(0.62, 0.7, 0.7, 0.68, 'LOOPER') : env(0.1, 0.55, low(role) ? 0.7 : 0.4, 0.42)], ['LFO', 'lfo', { type: low(role) ? 'WOBBLE' : 'CROSSFADE', sync: low(role) ? pick(['1/4', '1/8', '1/2', '1/8T']) : pick(['1 bar', '2 bars']) }]],
        cables: ['wt.OUT>vcf.IN', 'vcf.OUT>vca.IN', 'env.ENV>vca.CV', 'env.ENV>vcf.CUT'], mods: [['lfo.OUT', 'wt.pos', low(role) ? 0.35 : 0.2], ['lfo.OUT', 'vcf.cut', low(role) ? 0.16 : 0.08]], notes: ['wt', 'env'], out: 'vca', send: low(role) ? 0.08 : 0.3 };
    } },
    'build FM voice': { kind: 'Operator', roles: ['bass', 'lead'], draw(role) {
      const type = low(role) ? pick(['PAIR', 'FEEDBACK', 'CZ RESONANT', 'STACK']) : pick(['CZ SAW', 'CZ RESONANT', 'VOSIM', 'FORMANT', 'SHAPER']);
      return { say: 'an oscillator whose own phase is bent by a second one, with one envelope for how much and how loud',
        parts: [['Operator', 'op', { type, lock: 'WHOLE', ratio: pick([0.064, 0.149]), idx: r(0.15, 0.35), warp: r(0.2, 0.5), oct: low(role) ? '-1' : '0' }], ['VCA', 'vca', { type: pick(['VACTROL', 'CURTIS', 'TUBE']) }], ['Envelope', 'env', env(low(role) ? 0.1 : 0.25, r(0.5, 0.62), low(role) ? 0.45 : 0.4, 0.5, 'FOUR RATE')]],
        cables: ['op.OUT>vca.IN', 'env.ENV>vca.CV', 'env.ENV>op.INDEX'], notes: ['op', 'env'], out: 'vca' };
    } },
    'build additive pad': { kind: 'Additive', roles: ['chords', 'lead'], draw: role => ({ say: 'thirty-two sine waves per note, tilted and drifting, then spread wide', voices: '4',
      parts: [['Additive', 'sines', { type: pick(['DRAWBAR', 'VOICE', 'HARMONIC', 'CLOUD', 'HOLLOW', 'OCTAVES']), center: r(0.05, 0.25), spread: r(0.4, 0.6), tilt: 0.35, drift: r(0.3, 0.6) }], ['VCA', 'vca', { type: 'SPECTRAL' }], ['Envelope', 'env', role === 'lead' ? env(0.4, 0.62, 0.6, 0.6) : env(0.66, 0.72, 0.75, 0.7, 'SWELL')], ['Dimension', 'wide', { type: pick(['EXPANDER', 'ENSEMBLE 75', 'ORBIT']), amt: 0.6 }]],
      cables: ['sines.OUT>vca.IN', 'env.ENV>vca.CV', 'vca.OUT>wide.IN'], notes: ['sines', 'env'], out: 'wide', level: 0.5, send: 0.4 }) },
    'build strange voice': { kind: 'StrangeOsc', roles: ['lead', 'bass'], draw(role) {
      const type = pick(['SCANNED', 'GENDY', 'DOUBLE SCROLL', 'FRACTAL', 'TWO LINES', 'CELLS']);
      return { say: `an oscillator nobody designed (${type.toLowerCase()}), tamed by a low-pass and an amplifier that opens like a drum`,
        parts: [['StrangeOsc', 'odd', { type, order: r(0.25, 0.5), bend: r(0.25, 0.55), lock: 0.85, tone: 0.6, oct: low(role) ? '-1' : '0' }], ['LowPass', 'vcf', { type: pick(['VACTROL', 'SEM 74', 'STEINER']), cut: low(role) ? 0.36 : 0.46, res: 0.25, env: 0.7 }], ['VCA', 'vca', { type: pick(['VACTROL', 'PUNCH']) }], ['Envelope', 'env', env(0.1, 0.55, 0.35, 0.5, pick(['CONTOUR 911', 'SLOPE', 'STAIRS']))]],
        cables: ['odd.OUT>vcf.IN', 'vcf.OUT>vca.IN', 'env.ENV>vca.CV', 'env.ENV>vcf.CUT', 'odd.SLOW>vcf.RES'], notes: ['odd', 'env'], out: 'vca' };
    } },
    'build undertone voice': { kind: 'Undertone', roles: ['bass', 'lead'], draw() {
      const d = pick([['÷1', '÷2', '÷3', '÷4'], ['÷2', '÷3', '÷4', '÷5'], ['÷1', '÷3', '÷4', '÷6'], ['÷2', '÷4', '÷5', '÷8']]);
      return { say: `one note divided into four lower ones (${d.join(' ')}), the way the Trautonium did it`,
        parts: [['Undertone', 'under', { type: pick(['TRAUTONIUM', 'DIVIDER', 'ORGAN', 'RATCHET']), d1: d[0], d2: d[1], d3: d[2], d4: d[3], tone: 0.55, oct: '1' }], ['LowPass', 'vcf', { type: pick(['LADDER 70', 'SEM 74']), cut: 0.38, res: 0.2, env: 0.72 }], ['VCA', 'vca', { type: 'TUBE' }], ['Envelope', 'env', env(0.2, 0.6, 0.5, 0.55)]],
        cables: ['under.OUT>vcf.IN', 'vcf.OUT>vca.IN', 'env.ENV>vcf.CUT', 'env.ENV>vca.CV'], notes: ['under', 'env'], out: 'vca' };
    } },
    'build struck body': { kind: 'Resonator', roles: ['lead', 'bass'], draw(role) {
      const type = pick(low(role) ? ['WOUND STRING', 'SKIN', 'STRING'] : ['STRING', 'TWELVE', 'TUBE', 'WOOD']);
      return { say: `a ${type === 'WOOD' ? 'wooden bar' : type === 'TUBE' ? 'closed pipe' : type === 'SKIN' ? 'drum skin' : 'string'} that is struck softly, with a tape loop behind it`,
        parts: [['Resonator', 'body', { type, decay: soft() ? 0.62 : 0.5, damp: r(0.45, 0.6), mallet: r(0.1, 0.35), pos: r(0.15, 0.4), noise: rnd() < 0.3 ? 0.2 : 0, oct: low(role) ? '-1' : '0' }], ['Feedback', 'loop', { type: pick(['TAPE', 'CRUMBLE', 'TUBE']), sync: pick(['3/16', '1/8', '1/4']), amt: r(0.3, 0.45), hi: 0.5, mix: 0.25 }]],
        cables: ['body.OUT>loop.IN'], notes: ['body'], out: 'loop', level: 0.7, send: 0.25 };
    } },
    'build noise texture': { kind: 'Noise', roles: ['texture'], draw() {
      const type = pick(soft() ? ['VINYL', 'WIND', 'RAIN', 'BROWN', 'BREATH'] : ['RADIO', 'PINK', 'REGISTER', 'WIND']);
      return { say: `${type.toLowerCase()} through twelve bands that a drifting voltage walks across`,
        parts: [['Noise', 'air', { type, dens: r(0.3, 0.5), move: r(0.4, 0.7), color: 0.45, level: 0.95 }], ['FilterBank', 'bank', { type: pick(['SPECTRAL', 'VOCAL', 'BARK', 'SEVENTHS']), focus: r(0.45, 0.7), tilt: 0.4, level: 1 }], ['SampleHold', 'chance', { type: pick(['FLUCTUATING', 'WALK']), rate: 0.35, slew: 0.6 }]],
        cables: ['air.OUT>bank.IN', 'chance.A>bank.SCAN', 'chance.B>air.COLOR'], notes: [], out: 'bank', level: 0.55, send: 0.35 };
    } }
  };
  // a drawing as actions, with a line written for it. The modules' names on the rack are the short names, made unique
  function build(name, role) {
    const V = VOICES[name], p = prof(); role = role || wpick(V.roles.map(x => [x, x === 'bass' ? (['titan', 'acid', 'knuckle', 'undertow'].some(routed) || E.order.some(id => /bass/.test(id)) ? 0.15 : 1) : x === 'chords' ? (soft() ? 1.4 : 0.7) : 1]));
    const d = V.draw(role), taken = new Set([...ai.CORE_IDS, ...E.order]), id = {}, acts = []; A.lastAdd = performance.now();
    const at = s => { const [m, port] = s.split('.'); return `${id[m]}.${port}`; };
    for (const [kind, short, set] of d.parts) {
      const x = E.mods[short] || taken.has(short) ? E.newId(short, taken) : short; id[short] = x; taken.add(x); acts.push({ do: 'add', type: kind, id: x, why: Catalog.get(kind)?.desc });
      if (d.voices && d.voices !== '1' && Parts.KINDS[kind].knobs.some(k => k[0] === 'voices')) set.voices = d.voices;
      for (const [k, v] of Object.entries(set)) acts.push(K(x, k, v, k === 'type' ? 'the circuit' : null));
    }
    for (const c of d.cables) { const [a, b] = c.split('>'); acts.push(P(at(a), at(b))); }
    for (const [a, b, depth] of d.mods || []) acts.push({ do: 'mod', from: at(a), to: at(b), depth, why: 'movement' });
    if (d.notes.length) {
      const comp = role === 'chords' && E.order.find(i => E.mods[i].kind === 'Comper' && routed(E.cablesFrom(i, 'NOTE')[0]?.to.mod));
      let src = comp;
      if (!comp && role === 'chords') { // a chord player holds the chords as long as a pad needs
        src = E.newId('comp', taken); acts.push({ do: 'add', type: 'Comper', id: src, why: 'a chord player for the pad' }, P('clock.CLK', `${src}.CLK`), K(src, 'style', 'PAD'), K(src, 'root', keyRoot(p)), K(src, 'scale', keyScale(p)), K(src, 'oct', '3'), K(src, 'bass', 'OFF'), K(src, 'gate', 1, 'held for the whole chord'));
      } else if (!comp) {
        const l = (role === 'bass' && bassLine(p)) || melody(p); src = E.newId('seq', taken);
        acts.push({ do: 'add', type: 'StepSeq', id: src, why: 'a sequencer for the new voice' }, P('clock.CLK', `${src}.CLK`), K(src, 'root', keyRoot(p)), K(src, 'scale', keyScale(p)), K(src, 'oct', role === 'bass' ? '2' : '3'), K(src, 'gate', 0.6), K(src, 'follow', 'SONG'), K(src, 'len', l.len || 16), { do: 'pattern', mod: src, pat: 'A', ...l, why: `a line for it: ${l.idea}` }, ...(A.songForm ? [] : ai.songify(src, l, typeof Song !== 'undefined' && Song.on)));
      }
      for (const n of d.notes) acts.push(P(`${src}.NOTE`, `${id[n]}.NOTE`, n === d.notes[0] ? 'its notes' : 'the same notes'));
    }
    return [say(`Building ${role === 'texture' ? 'a texture' : `a ${role === 'chords' ? 'pad' : role === 'bass' ? 'bass' : 'lead'}`} from single parts: ${d.say}.`), ...acts, { do: 'route', mod: id[d.out], level: d.level ?? 0.55, send: d.send ?? (role === 'bass' ? 0.08 : 0.25) }];
  }

  // ---------- single parts inside sounds that are already there ----------
  const LEAVE = new Set(['Drums', 'SC808', 'Brick', 'Knuckle', 'Vellum', 'Totentanz']);
  const hosts = (kind, o = {}) => E.order.filter(id => routed(id) && SoundRules.SOURCES.has(E.mods[id].kind) && (o.bass || !(E.mods[id].kind === 'Titan' || /^(acid|titan)|bass/.test(id))) && !LEAVE.has(E.mods[id].kind) && mixEnd(id));
  const INSERTS = {
    'add dimension': ['Dimension', () => ({ type: pick(['DIMENSION 79', 'EXPANDER', 'CHORUS I', 'ENSEMBLE 75', 'DETUNER', 'DOUBLER']), amt: r(0.4, 0.65) }), 'makes a plain sound wide', { motion: 0.4 }],
    'add feedback loop': ['Feedback', () => ({ type: pick(['TAPE', 'TUBE', 'CRUMBLE', 'CLIMB', 'CLEAN']), sync: pick(['3/16', '1/8', '1/4']), amt: r(0.35, 0.6), hi: r(0.42, 0.55), lo: 0.35, mix: r(0.2, 0.35) }), 'a loop that cannot run away, and gets darker each time', { motion: 0.5 }],
    'add tuned comb': ['Comb', () => ({ type: pick(['FLANGE', 'PHASER', 'BARBER', 'DIFFUSE', 'COMB −', 'TWO COMBS']), fb: r(0.72, 0.84), damp: 0.5, rate: r(0.15, 0.3), depth: r(0.2, 0.4), mix: r(0.3, 0.45) }), 'echoes so short they colour the sound', { motion: 0.6, chaos: 0.1 }],
    'add band painter': ['FilterBank', () => ({ type: pick(['SPECTRAL', 'SEVENTHS', 'VOCAL', 'FIXED 914', 'BARK']), focus: r(0.3, 0.6), motion: r(0.2, 0.45), rate: 0.25, tilt: 0.42, mix: 0.8 }), 'twelve bands with a window that walks across them', { motion: 0.7 }],
    'add wave bender': ['Shaper', () => ({ type: tr('aggression') > 0.6 ? pick(['FUZZ', 'PARABOLA', 'SINE SHAPER', 'DIODE', 'BIT CRUSH']) : pick(['SOFT', 'EASEL 259', 'MIDDLE', 'LOCKHART', 'SAMPLE HOLD']), fold: r(0.2, 0.35) + tr('aggression') * 0.15, tone: 0.72, mix: r(0.4, 0.65) }), 'bends the wave a little', { energy: 0.3, chaos: 0.2 }],
    'add frequency shift': ['RingMod', () => ({ type: 'SHIFT', hz: pick([0.505, 0.51, 0.49, 0.52]), fb: r(0.1, 0.35), mix: r(0.3, 0.45) }), 'every harmonic moves by the same few hertz, so it slowly turns', { motion: 0.6, chaos: 0.3 }],
    'add room for the kick': ['HighPass', () => ({ type: pick(['JOVE 81', 'BIG KNOB', 'HOLLOW', 'CHORUS 82']), cut: r(0.12, 0.2), duck: 0.6 }), 'lifts out of the way whenever the drums play', { energy: 0.2 }, id => E.mods.drums && routed('drums') ? [P('drums.OUT', `${id}.DUCK`, 'the drums push it up')] : []]
  };
  // voltages from the strange corners of the workshop, onto knobs that are worth moving
  const cable = (from, n, big) => { const out = [], used = new Set(); for (const [m, k, a, b] of modTargets().sort(() => rnd() - 0.5)) { if (out.length >= n || used.has(m)) continue; used.add(m); out.push({ do: 'mod', from: from[out.length % from.length], to: `${m}.${k}`, depth: safeDepth(m, k, big ? b : a), why: `moves ${nm(m)}'s ${E.mods[m].params[k].label.toLowerCase()}` }); } return out; };
  const row = kind => { const e = pick([[1, 0, 0.6, 0, 0.8, 0, 0.4, 0.2], [0.2, 0.4, 0.6, 1, 0.1, 0.3, 0.8, 0.5], [1, 0.7, 0.45, 0.2]]); return Array.from({ length: 16 }, (_, i) => clamp((kind === 'steps' ? e[i % e.length] : 0.5 + 0.45 * Math.sin(i / 16 * 6.283 * pick([1, 1, 2]))) * r(0.85, 1))); };
  const START = {
    'add drawn rhythm': ['StepMod', 'steps', 'Drawing a row of sixteen steps that moves two knobs in time', id => [K(id, 'type', pick(['STEPPER', 'PERFORMER', 'GLIDE', 'PLUCKS', 'MIRROR'])), K(id, 'rate', pick(['1/16', '1/8', '1/16'])), K(id, 'len', pick(['16', '16', '12', '14'])), K(id, 'glide', r(0.05, 0.3)), { do: 'program', mod: id, call: 'write', args: ['A', row('steps')], why: 'sixteen heights' }, ...cable([`${id}.OUT`], 2, tr('aggression') > 0.5)]],
    'add living lfo': ['LFO', 'tide', 'Adding a slow voltage that behaves like something alive', id => [K(id, 'type', pick(['CHAOS', 'PENDULUM', 'HEART', 'HILLS', 'BREATH', 'DRIFT', 'TERRACES'])), K(id, 'rate', r(0.25, 0.4)), ...cable([`${id}.OUT`, `${id}.QUAD`], 2, false)]],
    'add uncertain voltage': ['SampleHold', 'chance', 'Adding a source of uncertainty: a voltage that is chosen again on the beat', id => [K(id, 'type', pick(['MEMORY', 'FLUCTUATING', 'WOGGLE', 'SHIFT REGISTER', 'STORED', 'WALK'])), P('clock.CLK', `${id}.CLK`, 'chosen on the beat'), K(id, 'slew', r(0.1, 0.4)), K(id, 'chance', r(0.5, 0.9)), ...cable([`${id}.A`, `${id}.B`], 2, false)]]
  };

  for (const [name, V] of Object.entries(VOICES)) MOVES[name] = { fx: { novelty: 1.15, energy: 0.2, motion: 0.3 }, ok: () => canAdd() && E.order.length <= 23 && !has(V.kind), make: () => build(name) };
  for (const [name, [type, set, text, fx, more]] of Object.entries(INSERTS)) MOVES[name] = { fx: { novelty: 1, ...fx }, ok: () => canAdd() && !has(type) && hosts(type).length > 0, make: () => {
    const into = pick(hosts(type)), id = E.newId(Mods.TYPES[type].prefix, new Set(ai.CORE_IDS)), s = set(); A.lastAdd = performance.now();
    return [say(`Adding ${Parts.KINDS[type].name} (${s.type.toLowerCase()}) on ${nm(into)}: it ${text}.`), { do: 'insert', into, type, id, set: s, why: Catalog.get(type)?.desc }, ...(more?.(id) || [])]; } };
  for (const [name, [type, short, text, acts]] of Object.entries(START)) MOVES[name] = { fx: { novelty: 1, motion: 1 }, ok: () => canAdd() && !has(type) && modTargets().length >= 2, make: () => { const id = E.newId(short, new Set(ai.CORE_IDS)); A.lastAdd = performance.now(); return [say(text + '.'), { do: 'add', type, id, why: Catalog.get(type)?.desc }, ...acts(id)]; } };
  for (const [n, V] of Object.entries(VOICES)) WILD.push([n, V.kind]); for (const [n, x] of [...Object.entries(INSERTS), ...Object.entries(START)]) WILD.push([n, x[0]]);

  // ---------- playing them ----------
  // circuits that may be swapped while the music plays without a jump in level or a shriek
  const SWAP = {
    VCO: ['LADDER 70', 'PATCH 78', 'JOVE 81', 'FIVE 78', 'SEMI 71', 'DCO 82', 'GRAND 77', 'CASE 69', 'EASEL 73', 'SWARM 96'], Wavetable: ['SPECTRUM', 'BEND +/-', 'BEND −', 'FORMANT', 'MIRROR', 'QUANTIZE', 'ODD/EVEN', 'SMEAR'], Operator: ['PAIR', 'STACK', 'CZ SAW', 'CZ RESONANT', 'VOSIM', 'FORMANT', 'SHAPER'],
    LowPass: ['LADDER 70', 'PATCH 78', 'JOVE 81', 'FIVE 78', 'SEM 74', 'SEMI 71', 'CASE 69', 'STEINER', 'KRUGLY', 'VACTROL', 'MELT'], VCA: ['LADDER 902', 'CURTIS', 'OTA 3080', 'TUBE', 'VACTROL', 'SPECTRAL'], Undertone: ['TRAUTONIUM', 'DIVIDER', 'ORGAN', 'RATCHET', 'STACK'], Additive: ['HARMONIC', 'DRAWBAR', 'HOLLOW', 'OCTAVES', 'PRIMES', 'VOICE', 'COMB', 'CLOUD'],
    Dimension: ['DIMENSION 79', 'EXPANDER', 'CHORUS I', 'CHORUS II', 'ENSEMBLE 75', 'DETUNER', 'DOUBLER', 'ORBIT'], Shaper: ['EASEL 259', 'MIDDLE', 'LOCKHART', 'SINE SHAPER', 'SOFT', 'DIODE'], Envelope: ['CONTOUR 911', 'CURTIS ADSR', 'SLOPE', 'FOUR RATE', 'STAIRS', 'SHIVER'], LFO: ['CHAOS', 'PENDULUM', 'HEART', 'HILLS', 'BREATH', 'DRIFT'], FilterBank: ['SPECTRAL', 'SEVENTHS', 'VOCAL', 'BARK', 'HARMONIC']
  };
  const live = kinds => E.order.filter(id => kinds[E.mods[id].kind] && (routed(id) || E.cablesFrom(id).some(c => routed(c.to.mod))) && !E.mods[id].params.type.locked);
  // patches between the parts of one voice that a plain synthesizer cannot make: [from kind, port, to kind, port, knob to open, words]
  const CROSS = [['VCO', 'SINE', 'LowPass', 'FM', ['fm', 0.3], 'the oscillator shakes the filter at the speed of the note'], ['Envelope', 'INV', 'LowPass', 'RES', null, 'the resonance grows as the note fades'], ['VCO', 'SUB', 'VCA', 'AM', ['am', 0.35], 'the octave below tremolos the amplifier'], ['Envelope', 'ENV', 'VCO', 'PWM', null, 'every note bends the pulse width'], ['LowPass', 'BAND', 'VCO', 'FM', ['fm', 0.12], 'the filter talks back to the oscillator'], ['Envelope', 'ENV', 'Wavetable', 'AMT', null, 'every note bends the wave as it opens'], ['Undertone', 'S4', 'LowPass', 'FM', ['fm', 0.25], 'the lowest note shakes the filter'], ['Envelope', 'ENV', 'Additive', 'CENTER', null, 'the bright spot climbs with each note'], ['StrangeOsc', 'SLOW', 'VCA', 'PAN', null, 'its own slow voltage moves it from side to side'], ['Resonator', 'ODD', 'Feedback', 'RETURN', null, 'half of the body goes back round the loop'], ['Envelope', 'PEAK', 'Wavetable', 'RESET', null, 'the wave starts again at the top of each note']];
  const crosses = () => CROSS.flatMap(x => { const a = live({ [x[0]]: 1 })[0], b = all(x[2])[0]; return a && b && !E.findCable(b, x[3]) && !E.cables.some(c => c.from.mod === a && c.from.port === x[1]) ? [[a, b, x]] : []; });
  Object.assign(MOVES, {
    'swap a circuit': { fx: { novelty: 0.9 }, ok: () => live(SWAP).length > 0, make: () => { const id = pick(live(SWAP)), m = E.mods[id], t = pick(SWAP[m.kind].filter(x => x !== first(m.params.type.choice))); return [K(id, 'type', t, `the same patch through another circuit: ${t.toLowerCase()}`)]; } },
    'cross-patch the parts': { fx: { novelty: 1, motion: 0.4, chaos: 0.3 }, ok: () => crosses().length > 0, make: () => { const [a, b, x] = pick(crosses()); return [...(x[4] ? [K(b, x[4][0], x[4][1])] : []), P(`${a}.${x[1]}`, `${b}.${x[3]}`, x[5])]; } },
    'reshape the envelope': { fx: { motion: 0.5, energy: 0.1 }, ok: () => live({ Envelope: 1 }).length > 0, make: () => { const id = pick(live({ Envelope: 1 })), long = E.mods[id].params.d.n < 0.5; return [K(id, 'd', long ? r(0.55, 0.68) : r(0.36, 0.46), long ? 'longer notes' : 'shorter notes', 3000), K(id, 'shape', r(0.4, 0.85), null, 3000)]; } },
    'turn the wave': { fx: { motion: 0.6, bright: 0.1 }, ok: () => live({ VCO: 1, Wavetable: 1, StrangeOsc: 1, Additive: 1, Operator: 1 }).length > 0, make: () => { const id = pick(live({ VCO: 1, Wavetable: 1, StrangeOsc: 1, Additive: 1, Operator: 1 })), k = { VCO: 'color', Wavetable: 'pos', StrangeOsc: 'bend', Additive: 'center', Operator: 'warp' }[E.mods[id].kind]; return [K(id, k, r(0.1, 0.65), 'slowly to another shape', 6000)]; } },
    'redraw the rhythm': { fx: { novelty: 0.7, motion: 0.8 }, ok: () => live({ StepMod: 1 }).length > 0, make: () => [{ do: 'program', mod: pick(live({ StepMod: 1 })), call: 'write', args: ['A', row(rnd() < 0.7 ? 'steps' : 'wave')], why: 'another row of heights' }] },
    'divide it differently': { fx: { novelty: 0.8 }, ok: () => live({ Undertone: 1 }).length > 0, make: () => [K(live({ Undertone: 1 })[0], pick(['d2', 'd3', 'd4']), '÷' + pick([2, 3, 4, 5, 6, 8]), 'another division, so the chord underneath changes')] }
  });
  Object.assign(MODT, {
    VCO: [['pw', 0.15, 0.35], ['color', 0.15, 0.4]], Wavetable: [['pos', 0.2, 0.5], ['amt', 0.15, 0.35]], Additive: [['center', 0.12, 0.3], ['tilt', 0.08, 0.2]], Operator: [['idx', 0.08, 0.2], ['warp', 0.15, 0.35]], StrangeOsc: [['bend', 0.15, 0.4], ['order', 0.12, 0.3]], Noise: [['color', 0.12, 0.25], ['dens', 0.12, 0.3]], Undertone: [['tilt', 0.15, 0.35], ['tone', 0.08, 0.2]], Resonator: [['damp', 0.12, 0.3], ['pos', 0.15, 0.4]],
    LowPass: [['cut', 0.08, 0.2], ['chr', 0.15, 0.35]], HighPass: [['cut', 0.06, 0.15]], MultiFilter: [['cut', 0.08, 0.2], ['wid', 0.15, 0.4]], Comb: [['tune', 0.05, 0.15], ['depth', 0.12, 0.3]], FilterBank: [['scan', 0.2, 0.45], ['shift', 0.06, 0.15]], VCA: [['pan', 0.2, 0.4]], Shaper: [['fold', 0.12, 0.3], ['lean', 0.15, 0.35]], RingMod: [['hz', 0.01, 0.03]], Dimension: [['amt', 0.15, 0.35]], Feedback: [['amt', 0.08, 0.15]], Vector: [['x', 0.25, 0.5], ['y', 0.25, 0.5]]
  });

  // when the song moves on: longer, more open notes for the big sections, short closed ones for the thin ones
  const old = ai.hwShift, BIG = { chorus: 1, drop: 1, peak: 1, post: 1, intro: -1, break: -1, bridge: -1, outro: -1 };
  const shift = role => {
    const acts = old(role), b = BIG[role] || 0, vcf = E.order.filter(id => ['LowPass', 'MultiFilter'].includes(E.mods[id].kind) && routed(id) && !E.mods[id].params.cut.locked);
    for (const id of vcf) { const m = E.mods[id], home = m.home ?? (m.home = m.params.cut.n); acts.push(K(id, 'cut', clamp(home + b * 0.07, 0.22, 0.66), b > 0 ? 'opens for the big section' : b ? 'closes for the thin section' : 'back to where it was', 4000)); }
    for (const id of live({ StepMod: 1 })) acts.push(K(id, 'amp', b > 0 ? 1 : b ? 0.65 : 0.85, null, 2000));
    return acts;
  };
  ai.hwShift = A.hwShift = shift; Object.assign(ai, { buildVoice: build, PARTVOICES: VOICES });
})();
