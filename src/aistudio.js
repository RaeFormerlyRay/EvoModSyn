// aistudio.js: how the performer works the studio gear and the mixing desk. Which machine suits which part, moves that add
// one and play it (spin the horn up, stop the tape, throw one word into the echo), and what the desk does when the song
// moves to another section. Sounds are chosen to stay dark enough: nothing here may leave a shrill top end on.
'use strict';
(() => {
  const A = AI, ai = AI.parts;
  const { E, clamp, rnd, pick, wpick, K, P, MOVES, WILD, PROC, MODT, GATED, STEPPED, INLINE, canAdd, routed, mixEnd, isFx, modTargets } = ai;
  const KINDS = ['Leveler', 'ProgramEQ', 'Preamp', 'Transient', 'Multitrack', 'EchoRoom', 'EchoMachine', 'Rotary', 'ValveAmp', 'Exciter', 'Harmonizer', 'Parametric'];
  for (const k of [...KINDS, 'MeterBridge']) { INLINE.add(k); PROC.add(k); }

  const say = text => ({ do: 'say', text }), tr = (k, d = 0.4) => A.prof?.tr?.[k] ?? d, genre = () => A.prof?.genre || '';
  const soft = () => tr('calm') > 0.55 || /ambient|classical|lofi|boc|hecker/.test(genre()), old = () => /soul|funk|rock|jazz|blues|disco|reggae|dub|lofi|hiphop|boombap|gospel/.test(genre());
  const nm = id => E.mods[id]?.name || id, first = kind => E.order.find(id => E.mods[id].kind === kind && isFx(id) && routed(id));
  const desk = () => E.mods.mixer?.kind === 'Mixer' ? E.mods.mixer : null, onMix = () => desk() && E.findCable('monitor', 'IN')?.from.mod === 'mixer';

  // ---------- a machine for a part ----------
  // role → settings; `role` is what the mix engineer calls the part (drums, perc, bass, lead, arp, texture, other)
  const SET = {
    Leveler: r => r === 'bass' ? { type: pick(['Opto cell 2A', 'Over-easy 160']), thr: 0.48, ratio: 0.45, warm: 0.45, mix: 1 } : r === 'drums' || r === 'perc' ? pick([{ type: 'All buttons in', thr: 0.35, ratio: 0.85, atk: 0.35, rel: 0.2, warm: 0.5, mix: 0.35 }, { type: 'FET limiter 76', thr: 0.45, ratio: 0.5, atk: 0.6, rel: 0.25, mix: 0.6 }, { type: 'Diode bridge 54', thr: 0.5, ratio: 0.45, atk: 0.6, mix: 0.8 }]) : { type: pick(['Vari-mu 670', 'Opto cell 2A']), thr: 0.48, ratio: 0.45, rel: 0.6, warm: 0.5, mix: 1 },
    ProgramEQ: r => r === 'bass' || r === 'drums' ? { type: pick(['Valve program EQ 1A', 'Olympic 69']), lf: 0.45, lb: 0.38, lc: 0.25, hb: 0.12, drive: 0.35 } : { type: pick(['Class A 73', 'Valve midrange EQ 5', 'E channel 4K', 'American 550']), mf: 0.35 + rnd() * 0.25, mg: 0.6, lb: 0.1, hb: 0.15, hp: 0.4, drive: 0.3 },
    Preamp: r => ({ type: wpick([['Broadcast valve 72', 1.2], ['Beat group valve 47', old() ? 1.6 : 0.8], ['Tape machine valve 351', 1], ['Class A 73', 1.1], ['American 312', 0.7], ['Germanium 69', tr('aggression')], ['Field recorder', r === 'bass' ? 0 : 0.35]]), gain: 0.3 + tr('aggression') * 0.25 + rnd() * 0.08, iron: 0.45, air: 0.45, bias: 0.5 + rnd() * 0.12, load: 0.1, mix: r === 'bass' ? 0.7 : 1 }),
    Transient: r => r === 'drums' || r === 'perc' ? { type: 'Transient designer', pa: 0.62 + rnd() * 0.12, ps: 0.38 + rnd() * 0.2 } : { type: 'Breather', thr: 0.45, range: 0.45, hold: 0.5, rel: 0.5 },
    Multitrack: r => { const t = soft() && r !== 'bass' ? pick(['Four-track cassette', 'Wire recorder 48', 'American valve 351']) : pick(['Swiss two-inch 800', 'American valve 351', 'Disco sixteen-track']); return { type: t, drive: 0.42 + tr('aggression') * 0.2, speed: pick(['7½', '15']), bump: 0.58, wow: /cassette|Wire/.test(t) && r !== 'drums' ? 0.3 : 0.1, flut: 0.12, hiss: /cassette/.test(t) ? 0.12 : 0.05, mix: 1 }; },
    EchoRoom: r => ({ type: wpick([['Steel plate 140', 1.4], ['Gold foil 240', 1], ['Studio spring', old() ? 1.4 : 0.6], ['Tiled chamber', 1], ['Electronic 250', soft() ? 1.5 : 0.7]]), decay: soft() ? 0.62 : 0.38, damp: 0.52, lowcut: r === 'drums' ? 0.75 : 0.55, mix: soft() ? 0.4 : 0.25 }),
    EchoMachine: () => ({ type: pick(['Space tape 201', 'Magnetic drum', 'Sliding head 3', 'Copy cat', 'Oil can', 'Bucket brigade']), sync: pick(['1/8.', '1/4', '1/8', '1/4.']), reps: 0.35 + rnd() * 0.15, treb: 0.36, bass: 0.42, wow: 0.25, duck: 0.35, mix: 0.28 }),
    Rotary: () => ({ type: pick(['Walnut cabinet 122', 'Walnut cabinet 122', 'Big cabinet 147', 'Guitar drum 16', 'Lamp vibe', 'Fairground']), fast: 'SLOW', drive: 0.3, wide: 0.75, mix: 0.75 }),
    ValveAmp: r => r === 'bass' ? { type: 'Fridge bass 300', gain: 0.3 + tr('aggression') * 0.25, treb: 0.4, mix: 0.65 } : { type: pick(tr('aggression') > 0.55 ? ['Plexi hundred', 'Top boost thirty', 'Tweed 59'] : ['Blackface twin', 'Tweed 59', 'Solid state 120', 'Kitchen radio']), gain: 0.28 + tr('aggression') * 0.3, treb: 0.42, pres: 0.3, room: 0.25, trem: soft() ? 0.35 : 0, mix: 0.75 },
    Exciter: r => r === 'bass' ? { type: 'Underworld', amt: 0.08, low: 0.35, lowf: 0.4 } : { type: pick(['Aural exciter', 'Vitaliser', 'Time aligner 882']), amt: 0.16, tune: 0.4, low: 0.15, wide: 0.2 }, // little of it, and tuned low, so nothing starts to hiss
    Harmonizer: r => r === 'texture' && rnd() < 0.5 ? { type: 'Crystals', semi: 0.75, fb: 0.4, dly: 0.75, tone: 0.42, mix: 0.3 } : wpick([[{ type: 'Micro pitch', fine: 0.2, width: 1, mix: 0.45 }, 2], [{ type: 'Tape octaver', semi: 0.25, tone: 0.5, mix: 0.35 }, 0.8], [{ type: 'Studio pair 1580', semi: 0.5, semi2: 0.5, fine: 0.22, width: 0.9, mix: 0.45 }, 1], [{ type: 'Splicer 910', semi: 0.5, fine: 0.25, fb: 0.2, tone: 0.55, mix: 0.4 }, 0.7]]),
    Parametric: r => ({ type: pick(['Clean digital', 'Proportional', 'Valve bands']), ...(r === 'bass' || r === 'drums' ? { t1: 'LOW CUT', f1: 0.05, t3: 'BELL', f3: 0.38, g3: 0.42, q3: 0.3 } : { t1: 'LOW CUT', f1: 0.28, t3: 'BELL', f3: 0.38, g3: 0.44, q3: 0.3, t6: 'BELL', f6: 0.72, g6: 0.46, d6: 0.36, q6: 0.35 }) }) // the top band turns down by itself when it gets loud
  };
  const HEARD = { drums: 'the drums', perc: 'the percussion', bass: 'the bass' };
  const role = id => (typeof Mix !== 'undefined' && Mix.roleOf(id)) || 'other';
  const depth = id => { let n = 0, cur = id; for (; n < 6; n++) { const c = E.cables.find(c => c.from.mod === cur && c.from.port === 'OUT' && isFx(c.to.mod)); if (!c) break; cur = c.to.mod; } return n; };
  // parts a machine can go on: heard, with a plain end at the desk, and not already behind a row of effects
  const spots = roles => E.order.filter(id => SoundRules.SOURCES.has(E.mods[id].kind) && routed(id) && mixEnd(id) && depth(id) < 3 && roles.includes(role(id)));
  const ANY = ['drums', 'perc', 'bass', 'lead', 'arp', 'texture', 'other'], VOICE = ['lead', 'arp', 'other', 'texture'];
  const free = kind => canAdd() && !E.order.some(id => E.mods[id].kind === kind);
  const put = (kind, into, set, text) => { A.lastAdd = performance.now(); return [say(text), { do: 'insert', into, type: kind, id: Mods.TYPES[kind].prefix, set, why: Catalog.get(kind).desc }]; };
  const adder = (kind, roles, fx, text) => ({ fx, ok: () => free(kind) && spots(roles).length > 0, make: () => { const s = pick(spots(roles)), r = role(s), o = SET[kind](r); return put(kind, s, o, text(HEARD[r] || nm(s), o)); } });

  // ---------- the desk ----------
  const chan = roles => (typeof Mix !== 'undefined' ? Mix.channels() : []).filter(c => c.mix === 'mixer' && roles.includes(c.role)), dk = (key, to, why, ms) => K('mixer', key, to, why, ms);
  const at = key => desk().params[key].n;
  // the aux bus as studios use it: the desk's AUX goes out to one room or echo, all wet, and comes back into RET
  const auxFree = () => desk() && !E.findCable('mixer', 'RET') && !E.cables.some(c => c.from.mod === 'mixer' && c.from.port === 'AUX'), auxFx = () => { const c = desk() && E.findCable('mixer', 'RET'); return c && E.mods[c.from.mod] ? c.from.mod : null; };
  const aux = kind => { const id = Mods.TYPES[kind].prefix, set = { ...SET[kind]('other'), mix: 1, duck: undefined }; A.lastAdd = performance.now(); return [say(`Setting up ${kind === 'EchoRoom' ? 'an echo chamber' : 'an echo machine'} on the desk's aux bus (${String(set.type).toLowerCase()}): every channel can send to it.`), { do: 'add', type: kind, id, why: Catalog.get(kind).desc },
    ...Object.entries(set).filter(([, v]) => v !== undefined).map(([k, v]) => K(id, k, v)), P('mixer.AUX', `${id}.IN`, 'the aux sends go out to it'), P(`${id}.OUT`, 'mixer.RET', 'and it comes back on the return'), dk('ret', 0.55), ...chan(VOICE).slice(0, 3).map((c, i) => dk('x' + c.ch, 0.35 - i * 0.08, `some of ${c.name} into it`))]; };

  Object.assign(MOVES, {
    'add leveler': adder('Leveler', ANY, { energy: 0.3, novelty: 0.6 }, (n, o) => `Adding a compressor (${o.type}) on ${n}, to hold it steady and bring it closer.`),
    'add program eq': adder('ProgramEQ', ANY, { novelty: 0.5 }, (n, o) => `Adding a studio EQ (${o.type}) on ${n}: broad strokes, with some transformer in it.`),
    'add studio preamp': adder('Preamp', ['bass', 'lead', 'arp', 'other', 'drums'], { novelty: 0.7, energy: 0.2 }, (n, o) => `Running ${n} through an old input stage (${o.type}), for warmth that comes from the circuit.`),
    'add transient shaper': adder('Transient', ['drums', 'perc', 'arp', 'texture'], { energy: 0.3, novelty: 0.6 }, (n, o) => `Adding Transient (${o.type.toLowerCase()}) on ${n}, to shape how each hit starts and ends.`),
    'add tape machine': adder('Multitrack', ANY, { novelty: 0.8, bright: -0.15 }, (n, o) => `Recording ${n} to tape and playing it straight back (${o.type}).`),
    'add echo chamber': { fx: { motion: 0.4, novelty: 0.8 }, ok: () => free('EchoRoom') && (auxFree() || spots(VOICE).length > 0), make: () => auxFree() ? aux('EchoRoom') : adder('EchoRoom', VOICE, {}, (n, o) => `Sending ${n} into a studio reverb (${o.type}).`).make() },
    'add tape echo': { fx: { motion: 0.5, novelty: 0.8 }, ok: () => free('EchoMachine') && (auxFree() || spots(VOICE).length > 0), make: () => auxFree() ? aux('EchoMachine') : adder('EchoMachine', VOICE, {}, (n, o) => `Adding an echo machine (${o.type}) on ${n}, in time with the song.`).make() },
    'add rotary speaker': adder('Rotary', ['other', 'lead', 'texture'], { motion: 0.7, novelty: 0.9 }, (n, o) => `Playing ${n} through a rotating speaker (${o.type}).`),
    'add valve amp': adder('ValveAmp', ['lead', 'bass', 'arp'], { energy: 0.4, novelty: 0.9 }, (n, o) => `Plugging ${n} into an amplifier (${o.type}) with a microphone in front.`),
    'add exciter': adder('Exciter', ['bass', 'other', 'texture'], { bright: 0.12, novelty: 0.5 }, (n, o) => `Adding an exciter (${o.type}) on ${n}, just enough to notice when it is gone.`),
    'add harmonizer': adder('Harmonizer', VOICE, { novelty: 1, motion: 0.3 }, (n, o) => `Adding a studio pitch shifter (${o.type}) on ${n}.`),
    'add parametric eq': adder('Parametric', ANY, { novelty: 0.4 }, (n, o) => `Carving ${n} with the eight-band EQ (${o.type}), so the parts stop fighting for the same space.`),
    // a meter that does some work: the loudness of the drums moves a knob on another part
    'add meter bridge': { fx: { motion: 0.5, novelty: 0.8 }, ok: () => free('MeterBridge') && routed('drums') && targets().length > 0, make: () => { A.lastAdd = performance.now(); const [id, k, a, b] = pick(targets()), port = pick(['LEVEL', 'BASS', 'TREBLE']); return [say(`Adding a meter bridge that listens to the drums and lets their ${port.toLowerCase()} move ${E.mods[id].params[k].label} on ${nm(id)}.`), { do: 'add', type: 'MeterBridge', id: 'met', why: Catalog.get('MeterBridge').desc }, K('met', 'type', pick(E.mods.met?.types || MeterBridge.TYPES).name), P('drums.OUT', 'met.IN', 'it only listens'), { do: 'mod', from: `met.${port}`, to: `${id}.${k}`, depth: ai.safeDepth(id, k, (a + b) / 2), why: 'louder drums, more movement' }]; } },
    'master to tape': { fx: { novelty: 0.8, energy: 0.2 }, ok: () => onMix() && (free('Multitrack') || free('Leveler')), make: () => free('Multitrack') && rnd() < 0.6 ? put('Multitrack', 'mixer', { type: pick(['Mastering half-inch 102', 'Swiss two-inch 800']), drive: 0.35, speed: '30', wow: 0.02, flut: 0.03, hiss: 0.02, mix: 1 }, 'The whole mix goes through a mastering tape machine now.') : free('Leveler') ? put('Leveler', 'mixer', { type: pick(['Glue bus G', 'Vari-mu 670']), thr: 0.6, ratio: 0.3, atk: 0.75, rel: 0.35, hp: 0.6, mix: 1 }, 'A bus compressor on the whole mix, to hold it together.') : [] },

    // ---------- playing them ----------
    'other machine': { fx: { novelty: 0.8 }, ok: () => machines().length > 0, make: () => { const id = pick(machines()), m = E.mods[id], c = E.cables.find(c => c.to.mod === id && c.to.port === 'IN'), o = SET[m.kind]('other').type; const t = m.params.type.choice !== o ? o : pick(m.types.map(x => x.name).filter(x => x !== m.params.type.choice && !/howl|Siren|Side-chain|Swarm/.test(x))); return [K(id, 'type', t, `another machine for ${c ? nm(c.from.mod) : 'the same part'}: ${t}`)]; } },
    'spin the horn': { fx: { motion: 0.9, energy: 0.2 }, ok: () => !!first('Rotary'), make: () => { const id = first('Rotary'), f = E.mods[id].params.fast.choice === 'FAST'; return [K(id, 'fast', f ? 'SLOW' : 'FAST', f ? 'the speaker winds down' : 'the speaker winds up')]; } },
    'stop the tape': { fx: { chaos: 0.5, novelty: 0.9 }, ok: () => !!first('Multitrack') && E.mods[first('Multitrack')].params.stop.choice === 'OFF', make: () => { const id = first('Multitrack'); return [K(id, 'slow', 0.3 + rnd() * 0.25), K(id, 'stop', 'ON', 'a hand on the reel'), { do: 'wait', sec: 1 + rnd() * 0.6 }, K(id, 'stop', 'OFF', 'and it runs again')]; } },
    'tape wear': { fx: { motion: 0.3, bright: -0.1 }, ok: () => !!first('Multitrack'), make: () => { const id = first('Multitrack'); return [K(id, 'wow', 0.05 + rnd() * 0.25, 'the reels turn less evenly', 4000), K(id, 'drive', 0.35 + rnd() * 0.25, 'a different level onto tape', 3000)]; } },
    'starve the valve': { fx: { chaos: 0.4, novelty: 0.5 }, ok: () => !!first('Preamp'), make: () => { const id = first('Preamp'), s = E.mods[id].params.starve.n; return [K(id, 'starve', s > 0.35 ? 0.05 : 0.45 + rnd() * 0.25, s > 0.35 ? 'full voltage again' : 'the supply voltage sinks until it sputters', 5000)]; } },
    'freeze the room': { fx: { motion: 0.5, novelty: 0.6 }, ok: () => !!first('EchoRoom') || E.mods[auxFx()]?.kind === 'EchoRoom', make: () => { const id = first('EchoRoom') || auxFx(), f = E.mods[id].params.freeze.choice === 'ON'; return f ? [K(id, 'freeze', 'OFF', 'the room breathes again')] : [K(id, 'freeze', 'ON', 'the reverb holds what it has'), { do: 'wait', sec: 3 }, K(id, 'freeze', 'OFF', 'and lets go')]; } },
    'echo heads': { fx: { motion: 0.6, novelty: 0.5 }, ok: () => !!echo(), make: () => { const id = echo(), on = pick([[1, 0, 1, 0], [1, 1, 0, 0], [0, 1, 1, 0], [1, 0, 0, 1], [0, 0, 1, 1]]); return [...on.map((v, i) => K(id, 'h' + (i + 1), v ? 'ON' : 'OFF', i ? null : 'other playback heads, another rhythm')), K(id, 'reps', 0.3 + rnd() * 0.25)]; } },
    'amp settings': { fx: { energy: 0.3, motion: 0.3 }, ok: () => !!first('ValveAmp'), make: () => { const id = first('ValveAmp'); return rnd() < 0.5 ? [K(id, 'gain', clamp(0.25 + rnd() * 0.35 + tr('aggression') * 0.15), 'the amp turned up or down', 3000)] : [K(id, 'trem', E.mods[id].params.trem.n > 0.2 ? 0 : 0.5, 'tremolo in or out', 1500), K(id, 'mic', 0.2 + rnd() * 0.5, 'the microphone moves on the cone', 3000)]; } },
    'compress harder': { fx: { energy: 0.4 }, ok: () => !!first('Leveler'), make: () => { const id = first('Leveler'), t = E.mods[id].params.thr.n; return [K(id, 'thr', t < 0.4 ? 0.52 : 0.33, t < 0.4 ? 'lets the part breathe again' : 'leans on it harder', 3000)]; } },
    'pitch voice': { fx: { novelty: 0.8 }, ok: () => !!first('Harmonizer') && !/Micro/.test(E.mods[first('Harmonizer')].params.type.choice), make: () => { const id = first('Harmonizer'); return [K(id, 'semi', 0.5 + pick([-12, 0, 7, 12]) / 48, 'the shifted voice goes to another interval'), K(id, 'mix', 0.32)]; } }, // octaves and fifths stay in every key
    'spin the eq': { fx: { motion: 0.7, novelty: 0.8 }, ok: () => !!first('Parametric'), make: () => { const id = first('Parametric'), on = Math.abs(E.mods[id].params.spin.n - 0.5) > 0.02; return on ? [K(id, 'spin', 0.5, 'the bands stand still again'), K(id, 'scale', 2 / 3)] : [K(id, 't4', 'BELL'), K(id, 'g4', 0.62), K(id, 'f4', 0.45), K(id, 'spin', 0.5 + pick([-1, 1]) * 0.07, 'the bands of the EQ start to travel')]; } },
    'throw into the echo': { fx: { motion: 0.7, novelty: 0.7 }, ok: () => !!auxFx() && chan(['lead', 'arp', 'perc', 'other']).length > 0, make: () => { const c = pick(chan(['lead', 'arp', 'perc', 'other'])), was = at('x' + c.ch); return [dk('x' + c.ch, 0.85, `one moment of ${c.name} thrown into the aux`, 150), { do: 'wait', sec: 0.5 }, dk('x' + c.ch, Math.min(was, 0.3), 'and the send comes back down', 400)]; } },
    'desk glue': { fx: { energy: 0.3 }, ok: () => !!desk(), make: () => [dk('glue', at('glue') > 0.3 ? 0.12 : 0.28 + rnd() * 0.1, 'how hard the bus compressor holds the mix', 3000)] },
    'other console': { fx: { novelty: 0.7 }, ok: () => !!desk(), make: () => { const t = pick((old() ? ['Valve desk 51', 'British 73', 'Dub desk'] : ['Clean desk', 'British 73', 'American 2520', 'E series 4K', 'Valve desk 51']).filter(x => x !== desk().params.type.choice)); return [dk('type', t, `the mix moves to another console: ${t}`), dk('drive', t === 'Clean desk' ? 0 : 0.12 + tr('aggression') * 0.25, 'pushed a little')]; } },
    'low cut sweep': { fx: { motion: 0.8, energy: -0.1 }, ok: () => !!desk() && chan(['arp', 'other', 'lead', 'texture']).length > 0, make: () => { const c = pick(chan(['arp', 'other', 'lead', 'texture'])), was = at('c' + c.ch); return [dk('c' + c.ch, 0.78, `the bottom drains out of ${c.name}`, 4000), { do: 'wait', sec: 1 }, dk('c' + c.ch, Math.min(was, 0.45), 'and drops back in', 200)]; } },
    'squeeze a channel': { fx: { energy: 0.3 }, ok: () => !!desk() && chan(['drums', 'bass', 'other']).some(c => at('k' + c.ch) < 0.1), make: () => { const c = pick(chan(['drums', 'bass', 'other']).filter(c => at('k' + c.ch) < 0.1)); return [dk('k' + c.ch, 0.25 + rnd() * 0.2, `the channel compressor on ${c.name}`, 1500)]; } }
  });
  const echo = () => first('EchoMachine') || (E.mods[auxFx()]?.kind === 'EchoMachine' ? auxFx() : null), machines = () => E.order.filter(id => KINDS.includes(E.mods[id].kind) && E.mods[id].kind !== 'Parametric' && routed(id));
  const targets = () => modTargets().filter(([id]) => id !== 'drums');

  // ---------- registering ----------
  const ADD = { 'add leveler': 'Leveler', 'add program eq': 'ProgramEQ', 'add studio preamp': 'Preamp', 'add transient shaper': 'Transient', 'add tape machine': 'Multitrack', 'add echo chamber': 'EchoRoom', 'add tape echo': 'EchoMachine', 'add rotary speaker': 'Rotary', 'add valve amp': 'ValveAmp', 'add exciter': 'Exciter', 'add harmonizer': 'Harmonizer', 'add parametric eq': 'Parametric', 'add meter bridge': 'MeterBridge' };
  for (const w of Object.entries(ADD)) WILD.push(w);
  Object.assign(MODT, {
    Leveler: [['thr', -0.08, -0.25], ['warm', 0.15, 0.35]], ProgramEQ: [['shift', 0.12, 0.35], ['lb', 0.1, 0.25]], Preamp: [['bias', 0.12, 0.35], ['starve', 0.1, 0.35]], Transient: [['ps', 0.12, 0.3], ['pa', 0.1, 0.25]], Multitrack: [['wow', 0.08, 0.25], ['drive', 0.1, 0.3]],
    EchoRoom: [['tension', 0.08, 0.25], ['decay', 0.1, 0.25], ['width', 0.15, 0.35]], EchoMachine: [['reps', 0.08, 0.22], ['time', 0.02, 0.06], ['age', 0.15, 0.35]], Rotary: [['bal', 0.15, 0.4], ['dist', 0.15, 0.35]], ValveAmp: [['gain', 0.1, 0.25], ['mic', 0.15, 0.4], ['sag', 0.15, 0.4]],
    Exciter: [['low', 0.08, 0.2], ['wide', 0.15, 0.35]], Harmonizer: [['fine', 0.1, 0.3], ['rough', 0.1, 0.3], ['width', 0.2, 0.4]], Parametric: [['morph', 0.2, 0.6], ['scale', -0.15, -0.4]]
  });
  Object.assign(GATED, {
    Multitrack: [['stop', 'bar', 'a hand on the reel in time']], EchoRoom: [['freeze', 'bar', 'the room holds, then lets go']], EchoMachine: [['hold', 'bar', 'the echo loops on its own for part of the bar'], ['h2', 'beat', 'a second head drops in and out']], Rotary: [['fast', 'bar', 'the speaker winds up and down with the bars'], ['brake', 'bar', 'the brake catches the speaker']]
  });
  Object.assign(STEPPED, { Preamp: [['type', 'bar']], ProgramEQ: [['type', 'bar']], Rotary: [['type', 'bar']] });
  // studio machines among the effects a new part can be given (see fullFx in aimoves.js)
  const studioFx = r => {
    const has = k => E.order.some(id => E.mods[id].kind === k), o = (k, w) => has(k) ? [] : [[k, SET[k](r === 'voice' ? 'lead' : r), w * (old() ? 1.4 : 1)]];
    return r === 'drums' ? [...o('Multitrack', 0.7), ...o('Leveler', 0.6), ...o('Preamp', 0.4)] : r === 'bass' ? [...o('Preamp', 0.7), ...o('ValveAmp', 0.5), ...o('Multitrack', 0.4)] : r === 'texture' ? [...o('EchoRoom', 0.6), ...o('Multitrack', 0.5)] : [...o('EchoMachine', 0.6), ...o('Rotary', 0.55), ...o('Harmonizer', 0.5), ...o('ValveAmp', 0.4), ...o('EchoRoom', 0.45), ...o('Multitrack', 0.35)];
  };

  // ---------- when the song moves on ----------
  const BIG = { chorus: 1, drop: 1, peak: 1, post: 1 }, THIN = { intro: 1, break: 1, bridge: 1, outro: 1 };
  function studioShift(sec) {
    if (typeof sec !== 'string') return []; const big = BIG[sec], thin = THIN[sec], acts = [], d = desk();
    const rot = first('Rotary'); if (rot && !E.findCable(rot, '@fast')) { const to = big ? 'FAST' : 'SLOW'; if (E.mods[rot].params.fast.choice !== to) acts.push(K(rot, 'fast', to, big ? 'the speaker winds up for the big section' : 'the speaker winds down')); }
    if (d && !E.findCable('mixer', '@glue') && (at('glue') > 0.02 || big)) { const to = big ? 0.32 : thin ? 0.1 : 0.2; if (Math.abs(at('glue') - to) > 0.05) acts.push(dk('glue', to, `the mix held ${big ? 'tighter' : 'more loosely'} for the ${sec}`, 2500)); }
    if (d && !E.findCable('mixer', '@wide')) { const to = big ? 0.57 : 0.5; if (Math.abs(at('wide') - to) > 0.02) acts.push(dk('wide', to, big ? 'and a little wider' : 'the width settles back', 2500)); }
    if (auxFx()) { const to = thin ? 0.75 : 0.5; if (Math.abs(at('ret') - to) > 0.05) acts.push(dk('ret', to, thin ? 'more of the room between the notes' : 'the room steps back', 3000)); }
    const tape = first('Multitrack'); if (tape && E.mods[tape].params.stop.choice === 'ON' && !E.findCable(tape, '@stop')) acts.push(K(tape, 'stop', 'OFF', 'the tape runs again'));
    return acts.length ? [say(`The studio gear follows into the ${sec}.`), ...acts] : acts;
  }
  A.studioShift = studioShift;
  Object.assign(ai, { studioFx, studioShift, STUDIO: KINDS });
})();
