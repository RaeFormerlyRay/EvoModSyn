// nextstep.js — the "Next step" field (Rae, 2026-12-05). Tell the performer one thing to do to the patch that is
// already on the rack, outside a performance: "Now modulate the pitch of that synth with an LFO", "add reverb to the
// bass", "make it brighter", or bigger ones like "Create a moog-like synth patch" and "Make a funky synth voice with
// the CDJ". Nothing is wiped. Every step runs through the AI's own hands (AI.runAll), so each knob and cable glows and
// animates like the rest of the AI's work, shows on the timeline, and can be put back with "Undo AI move".
// "That synth", "it" and "this" mean the sound you or the AI touched last. Join steps with "then" or a full stop.
// With the Claude brain selected (inside Claude), Claude plans the step from the live patch; otherwise a built-in
// reader understands voices, knobs, modulation, effects, notes, octaves, tempo, mute and remove.
'use strict';
const NextStep = (() => {
  const E = Engine, A = AI, $ = s => document.querySelector(s);
  const clamp = DSP.clamp, rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const K = (mod, key, to, why, ms) => ({ do: 'knob', mod, key, to, why, ms });
  const P = (from, to, why) => ({ do: 'patch', from, to, why });
  const kit = () => A.kit;
  const mod = id => E.mods[id];

  // ======================= WHAT "THAT SYNTH" MEANS =======================
  // the sound source you or the AI touched last (a knob turned, a module added, a cable into it)
  const NOT_SRC = new Set(['Mixer', 'Monitor', 'Tape', 'Lattice']);
  const isSource = id => { const m = mod(id); return !!m && !NOT_SRC.has(m.kind) && !kit().PROC.has(m.kind) && Object.values(m.outs).some(o => o.jt === 'audio'); };
  const isVoice = id => isSource(id) && !!mod(id).ins.NOTE;
  let focus = null;
  const touch = id => { if (id && isSource(id)) focus = { id, L: E.L }; };
  E.on('param', p => { const id = p?.mod?.id; if (id && E.mods[id] === p.mod) touch(id); });
  E.on('modules', ev => { if (ev?.type === 'add') touch(ev.id); });
  E.on('change', ev => { const c = ev?.cable; if (ev?.type === 'connect' && c) { if (c.to.port === 'NOTE') touch(c.to.mod); else if (mod(c.to.mod)?.kind === 'Mixer') touch(c.from.mod); } });
  const focused = () => (focus && mod(focus.id) && focus.L === E.L ? focus.id : null);
  // the most recently added sound you can hear, when nothing has been touched yet
  const lastHeard = () => [...E.order].reverse().find(id => isSource(id) && A.routed(id)) || [...E.order].reverse().find(isVoice);

  // ======================= NAMING MODULES =======================
  const MODEL_WORDS = { ACID: /\b(tb-?)?303\b|\bacid\b/i, LADDER: /\bmoog|minimoog|ladder/i, SCREAM: /\bms-?20\b|\bkorg\b|scream/i, JOVE: /jupiter|\bjuno\b|\bjove\b/i, PROPHECY: /prophet|prophecy|sequential/i, SEM: /oberheim|\bsem\b/i, ODYSSEY: /odyssey|\barp (odyssey|2600)|\b2600\b/i };
  const MODEL_NAMES = { ACID: '303-style acid', LADDER: 'Moog-style', SCREAM: 'MS-20-style', JOVE: 'Jupiter-style', PROPHECY: 'Prophet-style', SEM: 'Oberheim SEM-style', ODYSSEY: 'ARP Odyssey-style' };
  const KIND_WORDS = [
    ['Titan', /massive|wavetable|\btitan|wobble bass|growl|reese/i], ['Facet', /\bfm\b|dx-?7|\bfacet/i], ['Helix', /helix|complex osc|buchla|west coast/i],
    ['Chip', /\bchip|8.?bit|\bnes\b|game ?boy/i], ['Bodies', /physical|marimba|\bstring|bodies|modal/i], ['Reel', /mellotron|\breel\b|tape (voice|keys)|choir|flute|cello/i],
    ['SC808', /sc-?808|\b808\b/i], ['Drums', /\bdrums?\b|drum machine|\bkick|snare|hi-?hats?|\bhats\b|\bclap|909|\bbeat\b/i], ['CDJ', /\bcdj|\bdecks?\b|\bdj\b|turntable/i],
    ['Geiger', /geiger|radiation/i], ['Sampler', /sampler|\bcrate\b/i], ['Duet', /\bduet|guitar|audio in/i], ['Grains', /grain/i], ['Glacier', /glacier|time.?stretch/i],
    ['Cipher', /vocoder|cipher/i], ['Spools', /spools|tape loops?/i], ['Clock', /\bclock\b/i], ['Mixer', /\bmixer|mix desk/i], ['Analog', /\banalog\b/i]
  ];
  const DRUM_WORDS = { BD: /\bkicks?\b|bass ?drum/i, SD: /snares?/i, CP: /claps?/i, CH: /closed hats?|\bhi-?hats?\b|\bhats\b/i, OH: /open hats?/i, LT: /low tom/i, HT: /high tom|\btoms?\b/i, RS: /rim ?shot|\brim\b/i, CY: /cymbal|crash/i };
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  const DRUM_NAMES = { BD: 'kick', SD: 'snare', CP: 'clap', CH: 'closed hats', OH: 'open hats', LT: 'low tom', HT: 'high tom', RS: 'rim shot', CY: 'cymbal' };
  const lc = s => String(s || '').toLowerCase();
  // modules named in the text: by name or id, by synth model, then by kind
  function named(t) {
    const out = [], add = id => { if (id && !out.includes(id)) out.push(id); };
    const ids = E.order.filter(id => !['monitor'].includes(id));
    for (const id of ids) { const n = lc(mod(id).name); if ((n.length > 2 && lc(t).includes(n)) || new RegExp(`\\b${id}\\b`, 'i').test(t)) add(id); }
    for (const [model, re] of Object.entries(MODEL_WORDS)) if (re.test(t)) ids.filter(id => mod(id).kind === 'Analog' && mod(id).params.model.choice === model).forEach(add);
    for (const [kind, re] of KIND_WORDS) if (re.test(t)) ids.filter(id => mod(id).kind === kind).forEach(add);
    // prefer what you can hear
    return out.sort((a, b) => (A.routed(b) ? 1 : 0) - (A.routed(a) ? 1 : 0));
  }
  // the sequencer (or other note source) that plays a voice
  const driver = id => E.findCable(id, 'NOTE')?.from.mod;
  const seqOf = id => { const d = driver(id); return d && mod(d)?.kind === 'StepSeq' ? d : null; };
  const isBass = id => /acid|titan|bass/.test(id) || mod(id)?.kind === 'Titan' || (seqOf(id) && +mod(seqOf(id)).params.oct.choice <= 1);
  // "the bass", "the lead", "the pad": a role among the voices you can hear
  function byRole(t) {
    const voices = E.order.filter(id => isVoice(id) && A.routed(id));
    if (/\bbass/i.test(t)) return voices.find(isBass);
    if (/\blead|melody|\btune\b/i.test(t)) return voices.find(id => !isBass(id));
    if (/\bpad|chords?/i.test(t)) return voices.find(id => ['Reel', 'Analog'].includes(mod(id).kind) && !isBass(id) && mod(id).params.decay?.n > 0.6) || voices.find(id => mod(id).kind === 'Reel');
    return null;
  }
  // who the step is about: a module you named, a role, or "that synth / it / this" (what was touched last).
  // has(id): a test the module must pass, such as having the knob the step talks about
  const SYNTHY = /\b(synth|voice|instrument|bass|lead|pad|keys|pluck)\b/i;
  function subject(t, want, has = () => true) {
    want = want || (SYNTHY.test(t) ? isVoice : isSource);
    const n = named(t).filter(id => want(id) || !isSource(id)); if (n.length) return n.find(has) || n[0];
    const cands = [byRole(t), focused(), ...[...E.order].reverse().filter(id => A.routed(id)), ...[...E.order].reverse()].filter(id => id && want(id));
    return cands.find(has) || cands[0] || null;
  }

  // ======================= NAMING KNOBS =======================
  // [what you call it, words, knob keys, knob labels]
  const PARAMS = [
    ['pitch', /pitch|\btun(e|ing)\b|vibrato|transpos|detune by/i, /^(tune|pitch|fine|transp\w*)$/i, /tune|pitch|fine/i],
    ['cutoff', /cut-?off|filter|bright|\bwah|\btone\b|dark|muffl|open (it )?up|close (it )?down/i, /^(cutoff|cut|freq|tone|bright|center|filt\w*)$/i, /cutoff|freq|tone|bright|center|filter/i],
    ['resonance', /reso(nance|nant)?|\bq\b|emphasis|squelch/i, /^(res|q|regen)$/i, /reso|\bq\b/i],
    ['volume', /volume|\blevel|loud|quiet|amplitude|\bamp\b|tremolo|gain/i, /^(level|vol\w*|gain|lvl\w*)$/i, /level|vol|gain|fader/i],
    ['drive', /drive|distort|dirt|saturat|grit|crunch|fuzz|clean/i, /^(drive|fold|dist)$/i, /drive|fold|saturat/i],
    ['decay', /decay|release|note length|longer notes|shorter notes|sustain|ring out/i, /^(decay|dec|rel|release|fall|f1|sus)$/i, /decay|release|sustain/i],
    ['timbre', /timbre|wavetable|position|\bmorph|wave ?shape|\bshape|vowel|formant|\bfm\b|fm index/i, /^(p1|wpos|pos|timbre|vowel|fm|bright|sym|struct)$/i, /pos|timbre|vowel|fm|structure|symmetry/i],
    ['width', /detune|unison|spread|wid(e|th)|thick|stereo/i, /^(detune|uni|spread|width)$/i, /detune|unison|spread|width/i],
    ['sample rate', /sample ?rate|bit ?depth|lo-?fi|decimat|bitcrush/i, /^(srate\w*|rate|bits\w*|crush)$/i, /sample rate|s\.rate|bits/i],
    ['speed', /speed|\brate\b|playback|tempo of the/i, /^(speed\w*|spd\w*|rate\w*)$/i, /speed|rate/i],
    ['glide', /glide|portamento|slide/i, /^(glide|port\w*)$/i, /glide/i],
    ['envelope', /env(elope)? (amount|mod|depth)|env ?mod/i, /^(env)$/i, /env/i],
    ['mix', /\bmix\b|\bwet\b|\bdry\b/i, /^(mix|dry)$/i, /mix|dry/i],
    ['feedback', /feedback|regen/i, /^(fb|regen)$/i, /feedback|regen|spiral/i],
    ['sub', /\bsub\b/i, /^sub$/i, /sub/i],
  ];
  // the knob a phrase means on one module. o.mod: it must take a modulation cable; o.cont: continuous only
  function knobOf(id, t, o = {}) {
    const m = mod(id); if (!m) return null;
    const ok = k => { const p = m.params[k]; return p && !p.locked && (!o.mod || p.canMod) && (!o.cont || !p.steps); };
    // the knob's own label, said in full ("Pos A", "Env Mod", "Speed 1"), wins
    const byLabel = m.paramOrder.filter(k => ok(k) && m.params[k].label.length > 2 && new RegExp(`\\b${m.params[k].label.replace(/[^\w ]/g, '.')}\\b`, 'i').test(t)).sort((a, b) => m.params[b].label.length - m.params[a].label.length);
    if (byLabel.length) return { key: byLabel[0], what: m.params[byLabel[0]].label.toLowerCase() };
    for (const [what, words, keys, labels] of PARAMS) {
      if (!words.test(t)) continue;
      const k = m.paramOrder.find(k => ok(k) && keys.test(k)) || m.paramOrder.find(k => ok(k) && labels.test(m.params[k].label));
      if (k) return { key: k, what };
      return { key: null, what };
    }
    return null;
  }
  const knobWord = t => PARAMS.find(([, w]) => w.test(t))?.[0] || null;

  // ======================= READING A STEP =======================
  const RE = {
    whole: /\b(from scratch|start over|new song|whole new|full (set|song|track)|live (set|performance)|perform\b|\d+ ?(minute|min|hour)s?\b.*\b(set|performance|song))/i,
    build: /\b(create|make|design|build|add|give me|program|set up|bring in|i want|let'?s (have|get)|layer|throw in|need)\b/i,
    voiceNoun: /\b(synth|voice|patch|bass(line)?|lead|pad|pluck|keys|chords?|arp(eggio)?|stab|drone|riff|hook|sound|tone|line|melody|instrument)\b/i,
    mod: /modulat|\blfo\b|wobbl|vibrato|tremolo|\bsweep|movement|automat|animat|oscillat|wiggle|swirl|random(ly|i[sz]e)|s&h|sample.?(and|&|n).?hold|envelope (on|to)|chaos/i,
    fx: /reverb|\bhall\b|\broom\b|space|delay|echo|chorus|ensemble|flang|phaser|phasing|distort|fuzz|bitcrush|crush|saturat|frequency shift|ring mod|vowel|formant|compress|sidechain|squash|stutter|glitch|tape (wobble|warble)|cassette|lo-?fi|shimmer|resonator/i,
    remove: /\b(remove|delete|get rid of|take (out|away)|throw out)\b/i,
    unmod: /\b(stop|remove|take off|unplug|kill)\b.*\b(modulat|lfo|wobbl|vibrato|movement)/i,
    mute: /\b(mute|silence|cut|kill|drop out)\b/i, unmute: /\b(unmute|bring back|un-?silence)\b/i,
    notes: /\b(new|different|another|fresh|rewrite|change( the)?|re-?write|vary)\b.*\b(melody|line|notes|pattern|riff|bassline|sequence|part)\b/i,
    octave: /\boctave\b/i, up: /\b(up|raise|higher|increase|more|boost|crank|open|brighter|louder|longer|faster|wider|harder|dirtier|max)\b/i,
    down: /\b(down|lower|decrease|less|reduce|close|darker|quieter|softer|shorter|slower|narrower|cleaner|min|tame|back off)\b/i,
    tempo: /\b(\d{2,3}) ?bpm\b|\btempo\b|\b(speed up|slow down)\b/i,
    swap: /\b(make it|turn it into|switch|change)\b.*\b(a |an |into |to )?(moog|minimoog|ms-?20|jupiter|juno|prophet|oberheim|sem|odyssey|303)/i,
    pct: /(\d{1,3}) ?%|\bto (0?\.\d+|1(\.0)?)\b/i
  };
  // how big a move the words ask for
  const amount = t => /\b(a (little|bit|touch|tad)|slightly|subtle|gently|a hair)\b/i.test(t) ? 0.08 : /\b(a lot|way|much|heavily|massively|all the way|fully|really|extreme(ly)?|crank)\b/i.test(t) ? 0.35 : 0.18;
  const drama = t => /\b(dramatic|extreme|wild|heavy|deep|huge|a lot|crazy|intense)\b/i.test(t) ? 1 : /\b(subtle|gentle|slight|a little|a bit|soft|light|touch)\b/i.test(t) ? -1 : 0;

  // ----- modulation: an LFO (or random, envelope, chaos, drawn curve) onto a knob, cable and depth animated -----
  const SHAPES = ['SINE', 'TRI', 'SAW', 'RAMP', 'SQR', 'PULSE', 'S&H', 'DRIFT', 'BOUNCE', 'STAIRS', 'PLUCK'];
  const SYNC = ['8 BAR', '4 BAR', '2 BAR', '1 BAR', '1/2.', '1/2', '1/4.', '1/2T', '1/4', '1/8.', '1/4T', '1/8', '1/8T', '1/16', '1/16T', '1/32'];
  const hzN = hz => clamp(Math.log(hz / 0.01) / Math.log(4000));
  const syncN = s => SYNC.indexOf(s) / (SYNC.length - 1);
  function modulate(t, p) {
    const word = knobWord(t), tgt = subject(t, null, id => !word || !!knobOf(id, t, { mod: true, cont: true })?.key), m = mod(tgt);
    if (!m) return { say: 'There is no sound on the rack to modulate yet. Try "Create a moog-like synth patch" first.' };
    let k = knobOf(tgt, t, { mod: true, cont: true });
    const said = knobWord(t), vib = /vibrato/i.test(t), trem = /tremolo/i.test(t);
    const acts = [], notes = [];
    if (!k?.key && (vib || said === 'pitch')) {
      // no pitch knob on this voice: say so and take the closest thing that moves the pitch feel
      const alt = m.kind === 'Chip' ? 'vib' : m.kind === 'Titan' ? 'p1' : m.kind === 'Facet' ? 'bright' : m.kind === 'Bodies' ? 'pos' : m.kind === 'Reel' ? null : null;
      if (m.kind === 'Reel') { notes.push(`${m.name} has no pitch knob, so I turned up its tape wow instead, which bends the pitch`); return { acts: [K(tgt, 'wow', clamp(m.params.wow.n + 0.3), 'wow bends the tape pitch', 1400)], summary: notes[0] }; }
      if (alt && m.params[alt]) { k = { key: alt, what: m.params[alt].label.toLowerCase() }; notes.push(`${m.name} has no pitch knob, so the LFO goes on ${m.params[alt].label} instead`); }
    }
    if (!k?.key) {
      if (trem) k = m.params.level?.canMod ? { key: 'level', what: 'volume' } : null;
      if (!k?.key) { const tg = (A.modTargets() || []).find(x => x[0] === tgt); if (tg) k = { key: tg[1], what: m.params[tg[1]].label.toLowerCase() }; }
    }
    if (!k?.key) return { say: `${m.name} has no knob I can modulate for "${esc(said || 'that')}".` };
    const pr = m.params[k.key], what = k.what || pr.label;
    // the source: LFO by default; random, envelope, chaos or a drawn curve when asked
    const src = /random|s&h|sample.?(and|&|n).?hold|stepped/i.test(t) ? 'random' : /envelope|contour|each note|every note/i.test(t) ? 'env' : /chaos|chaotic|attractor|strange/i.test(t) ? 'chaos' : /drawn|performer|rhythmic|wobble|dubstep/i.test(t) ? 'drawn' : 'lfo';
    const dr = drama(t), fast = /fast|quick|rapid|vibrato|trill|flutter|tremolo/i.test(t) ? 1 : /slow|drift|lazy|evolv|gradual/i.test(t) ? -1 : 0;
    const syncWord = (t.match(/\b(1\/(?:2|4|8|16|32)[.T]?|[1248] ?bars?)\b/i) || [])[1];
    // depth in knob units: pitch is gentle (the Tune knob spans two octaves), the rest by how much was asked for
    let depth = k.key === 'tune' || k.key === 'fine' || k.key === 'pitch' ? (vib ? 0.012 : dr > 0 ? 0.25 : dr < 0 ? 0.02 : 0.06) : dr > 0 ? 0.45 : dr < 0 ? 0.1 : 0.22;
    depth = kit().safeDepth(tgt, k.key, depth);
    let from;
    if (src === 'env') {
      const trig = driver(tgt) ? `${driver(tgt)}.${mod(driver(tgt)).outs.GATE ? 'GATE' : 'NOTE'}` : 'clock.BEAT';
      const id = E.newId('contour');
      acts.push({ do: 'add', type: 'Contour', id, why: `an envelope to shape ${m.name} ${what}` }, P(trig, `${id}.TRIG1`, 'every note fires the envelope'),
        K(id, 'r1', 0.12), K(id, 'f1', fast > 0 ? 0.35 : 0.55), K(id, 'c1', 0.8, 'snappy curve'), K(id, 'l1', 0.85));
      from = `${id}.OUT1`;
    } else if (src === 'chaos') {
      const id = E.newId('attr'); acts.push({ do: 'add', type: 'Attractor', id, why: 'a chaotic, never-repeating source' }, K(id, 'speed', fast > 0 ? 0.65 : fast < 0 ? 0.2 : 0.4), K(id, 'chaos', dr > 0 ? 0.85 : 0.5));
      from = `${id}.X`;
    } else if (src === 'drawn') {
      const id = E.newId('perf'); acts.push({ do: 'add', type: 'Performer', id, why: 'a drawn modulation curve in time with the clock' }, { do: 'performer', mod: id, lane: 1, preset: dr < 0 ? pick(['SWEEP', 'STAIRS']) : pick(['WOB8', 'WOB3', 'DUB', 'TALK']) });
      from = `${id}.P1`;
    } else {
      // an Orbit: reuse a free LFO on one already in the rack, or add one
      let id = E.order.find(x => mod(x).kind === 'Orbit' && ['O1', 'O2', 'O3', 'O4'].some(o => !E.cablesFrom(x, o).length) && !/new|another|second/i.test(t));
      const fresh = !id; if (fresh) id = E.newId('orbit');
      const o = fresh ? 1 : 1 + ['O1', 'O2', 'O3', 'O4'].findIndex(x => !E.cablesFrom(id, x).length);
      if (fresh) acts.push({ do: 'add', type: 'Orbit', id, why: `an LFO to move ${m.name} ${what}` });
      const shape = src === 'random' ? 'S&H' : /square|on.?off|trill/i.test(t) ? 'SQR' : /saw|ramp|rising/i.test(t) ? 'SAW' : /triangle/i.test(t) ? 'TRI' : /drift|wander/i.test(t) ? 'DRIFT' : 'SINE';
      if (syncWord) acts.push(K(id, 'sync', 'SYNC', 'lock the LFO to the clock'), K(id, 'r' + o, Math.max(0, syncN(syncWord.toUpperCase().replace(/ ?BARS?/, ' BAR'))), `one cycle every ${syncWord}`));
      else if (vib || fast > 0 || src === 'random') acts.push(K(id, 'sync', src === 'random' ? 'SYNC' : 'FREE'), K(id, 'r' + o, src === 'random' ? syncN(pick(['1/8', '1/16', '1/4'])) : hzN(vib ? 5.5 : 3), vib ? 'about 5 Hz, a singer\'s vibrato' : 'a quick wobble'));
      else acts.push(K(id, 'sync', 'SYNC'), K(id, 'r' + o, syncN(fast < 0 ? pick(['4 BAR', '8 BAR']) : pick(['1 BAR', '2 BAR', '1/2'])), fast < 0 ? 'a slow drift over several bars' : 'a sweep every bar or two'));
      acts.push(K(id, 's' + o, SHAPES.indexOf(shape) / (SHAPES.length - 1), `${shape} shape`), K(id, 'd' + o, 1, 'full LFO output; the cable sets how far the knob moves'));
      from = `${id}.O${o}`;
    }
    if (E.findCable(tgt, '@' + k.key)) acts.unshift({ do: 'unmod', mod: tgt, key: k.key, why: 'replace the old modulation' });
    acts.push({ do: 'mod', from, to: `${tgt}.${k.key}`, depth, why: `${src === 'lfo' ? 'LFO' : src} on ${what}` });
    return { acts, summary: `${notes.length ? notes[0] + '. ' : ''}Patching ${src === 'lfo' ? 'an LFO' : src === 'env' ? 'an envelope' : src === 'random' ? 'a random (sample and hold) LFO' : src === 'chaos' ? 'a chaotic attractor' : 'a drawn curve'} onto ${m.name} ${what}.` };
  }

  // ----- effects on the named sound (or the one touched last) -----
  const FXMAP = [[/reverb|\bhall\b|\broom\b|space|shimmer/i, 'Halls', { mix: 0.3 }], [/delay|echo/i, 'Echoes', { mix: 0.25, fb: 0.35 }], [/chorus|ensemble|dimension/i, 'Ensemble', { mix: 0.45 }], [/flang/i, 'Ensemble', { mode: 'FLANGER', mix: 0.4 }], [/phaser|phasing/i, 'Phaser', { mix: 0.4 }],
    [/distort|fuzz|saturat|overdrive/i, 'Heat', { model: 'FUZZ', drive: 0.4, mix: 0.6 }], [/bitcrush|crush|lo-?fi|sample rate/i, 'Heat', { model: 'CRUSH', mix: 0.5 }], [/frequency shift|ring mod/i, 'Bode', { mix: 0.4 }], [/vowel|formant|talk/i, 'Vowel', { mix: 0.7 }],
    [/compress|sidechain|squash|pump/i, 'Pump', { pump: 0.4 }], [/stutter|glitch/i, 'Stutter', {}], [/tape (wobble|warble)|cassette/i, 'Cassette', { mix: 0.6 }], [/resonator|sympathetic/i, 'Sympathy', { mix: 0.3 }]];
  function effects(t) {
    const want = FXMAP.filter(([re]) => re.test(t)); if (!want.length) return null;
    const onMix = /\b(whole|everything|the mix|master|all of it)\b/i.test(t);
    const into = onMix ? 'mixer' : subject(t); if (!mod(into)) return { say: 'There is no sound on the rack to put an effect on yet.' };
    // effects already after this sound: the same kind again just gets turned up
    const chain = []; { let cur = into; for (let k = 0; k < 7; k++) { const c = E.cables.find(c => c.from.mod === cur && c.to.port[0] !== '@' && kit().PROC.has(mod(c.to.mod)?.kind) && mod(c.to.mod)?.kind !== 'Mixer'); if (!c) break; chain.push(c.to.mod); cur = c.to.mod; } }
    const acts = [], said = [];
    for (const [, type, set] of want) {
      if (!Mods.TYPES[type]) continue;
      const have = chain.find(id => mod(id).kind === type);
      if (have && mod(have).params.mix) { acts.push(K(have, 'mix', clamp(Math.max(mod(have).params.mix.n + 0.15, set.mix || 0.3), 0, 0.75), `more of the ${Mods.TYPES[type].label.split(' (')[0]} already on it`, 900)); said.push(`more ${Mods.TYPES[type].label.split(' (')[0]}`); continue; }
      const st = {}; for (const [k, v] of Object.entries(set)) st[k] = v;
      acts.push({ do: 'insert', type, into, set: st, why: 'you asked for it' }); said.push(Mods.TYPES[type].label.split(' (')[0]);
    }
    if (!acts.length) return null;
    return { acts, summary: `Adding ${said.join(' and ')} on ${mod(into).name}.` };
  }

  // ----- one knob up, down or to a value -----
  const ADJ = [[/brighter|open (it )?up/i, 'cutoff', 1], [/darker|muffl|close (it )?down/i, 'cutoff', -1], [/louder/i, 'volume', 1], [/quieter|softer/i, 'volume', -1], [/dirtier|grittier|nastier|harder/i, 'drive', 1], [/cleaner/i, 'drive', -1],
    [/longer/i, 'decay', 1], [/shorter|snappier|tighter/i, 'decay', -1], [/wider|thicker|fatter/i, 'width', 1], [/narrower|thinner/i, 'width', -1], [/squelch|more resonan/i, 'resonance', 1]];
  function knobMove(t) {
    const adj = ADJ.find(([re]) => re.test(t));
    const adjT = adj ? (adj[1] === 'volume' ? 'level' : adj[1] === 'width' ? 'detune spread' : adj[1]) : null;
    const tgt = subject(t, null, id => !!(knobOf(id, t)?.key || (adjT && knobOf(id, adjT)?.key))), m = mod(tgt); if (!m) return null;
    let k = knobOf(tgt, t); if ((!k || !k.key) && adjT) k = knobOf(tgt, adjT);
    if (!k?.key) return null;
    const p = m.params[k.key];
    const pm = t.match(RE.pct);
    let to;
    if (pm && !p.steps) to = pm[1] != null ? clamp(+pm[1] / 100) : clamp(+pm[2]);
    else if (p.steps) { const v = p.steps.find(s => new RegExp(`\\b${String(s).replace(/[^\w]/g, '.')}\\b`, 'i').test(t)); if (v == null) { const dir = adj ? adj[2] : RE.down.test(t) ? -1 : 1; to = clamp(p.n + dir / Math.max(1, p.steps.length - 1)); } else to = String(v); }
    else { const dir = adj ? adj[2] : RE.down.test(t) && !RE.up.test(t) ? -1 : RE.up.test(t) ? 1 : 0; if (!dir) return null; to = clamp(p.n + dir * amount(t)); if (k.what === 'cutoff' && dir > 0) to = Math.min(to, Math.max(p.n, 0.8)); } // never shrill
    return { acts: [K(tgt, k.key, to, 'as you asked', 900)], summary: `Turning ${m.name} ${p.label}.` };
  }

  // ----- the notes: a fresh line, an octave, a new key -----
  function notes(t, p) {
    const v = subject(t, isVoice, id => !!seqOf(id)), s = v && seqOf(v);
    if (!s) return v ? { say: `${mod(v).name} is not played by a step sequencer, so there is no line to rewrite.` } : null;
    const acts = [];
    if (RE.octave.test(t)) {
      const o = mod(s).params.oct, dir = RE.down.test(t) ? -1 : 1;
      acts.push(K(s, 'oct', clamp(o.n + dir / Math.max(1, o.steps.length - 1)), `an octave ${dir > 0 ? 'up' : 'down'}`));
      return { acts, summary: `Moving ${mod(v).name} an octave ${dir > 0 ? 'up' : 'down'}.` };
    }
    const kind = isBass(v) ? (/acid|303/i.test(t) || mod(v).params.model?.choice === 'ACID' ? 'acid' : 'bass') : /pad|chord|slow/i.test(t) ? 'pad' : mod(v).kind === 'Chip' ? 'chip' : 'lead';
    const pp = { ...p, tr: { ...p.tr, chaos: /busy|wild|crazy|random/i.test(t) ? 0.7 : p.tr.chaos, calm: /simple|sparse|calm/i.test(t) ? 0.7 : p.tr.calm } };
    const line = A.compose(kind, pp);
    const funky = /funk/i.test(t);
    if (funky) { line.accents = line.notes.map((n, i) => n != null && i % 4 !== 0 && rnd() < 0.5 ? i : -1).filter(i => i >= 0); }
    acts.push({ do: 'pattern', mod: s, pat: 'ABCDEFGH'[mod(s).cur] || 'A', ...line, why: 'a new line: ' + line.idea });
    return { acts, summary: `Writing a new line for ${mod(v).name}: ${line.idea}.` };
  }

  // ----- build: a whole new voice (sequencer, synth, sound design, effect) added to the patch that is playing -----
  function voiceSpec(t) {
    for (const [model, re] of Object.entries(MODEL_WORDS)) if (re.test(t)) return { type: 'Analog', model };
    const kinds = [['Titan', /massive|wavetable|wobble|growl|reese|dubstep/i], ['Facet', /\bfm\b|dx-?7|electric piano|e-?piano/i], ['Helix', /complex osc|buchla|west coast|helix/i], ['Chip', /chip|8.?bit|nes\b|game ?boy/i],
      ['Bodies', /marimba|physical|plucked string|\bstring|kalimba|mallet/i], ['Reel', /mellotron|tape keys|choir|flute|cello|strings/i]];
    for (const [type, re] of kinds) if (re.test(t)) return { type, model: type === 'Reel' ? (t.match(/choir|flute|cello|strings/i)?.[0] || 'strings').toUpperCase() : undefined };
    if (/funk/i.test(t)) return { type: 'Analog', model: pick(['SEM', 'PROPHECY', 'ODYSSEY']) };
    if (/warm|fat|classic|analog|vintage/i.test(t)) return { type: 'Analog', model: pick(['LADDER', 'SEM', 'JOVE']) };
    return { type: 'Analog', model: pick(['LADDER', 'JOVE', 'PROPHECY', 'SEM', 'ODYSSEY', 'SCREAM']) };
  }
  // a playing sequencer's key, so a new part fits the music already there
  function keyNow() {
    const s = E.order.find(id => mod(id).kind === 'StepSeq' && E.cablesFrom(id, 'NOTE').length);
    return s ? { root: mod(s).params.root.choice, scale: mod(s).params.scale.choice } : null;
  }
  const deckOf = () => E.order.find(id => mod(id).kind === 'CDJ');
  function build(t, p) {
    const spec = voiceSpec(t), role = /\bbass/i.test(t) ? 'bass' : /\bpad|drone|chords?|strings/i.test(t) ? 'pad' : /arp/i.test(t) ? 'arp' : /pluck|stab|keys|funk/i.test(t) ? 'pluck' : 'lead';
    const funky = /funk|groov|disco|slap/i.test(t);
    if (E.order.length > 28) return { say: 'The rack is nearly full (32 modules). Remove something first, for example "remove the geiger counter".' };
    const reserved = new Set([...E.order]);
    const seq = E.newId('seq', reserved); reserved.add(seq);
    const vid = E.newId(spec.type === 'Analog' ? 'voice' : Mods.TYPES[spec.type].prefix, reserved);
    const nice = spec.type === 'Analog' ? `${MODEL_NAMES[spec.model].replace(/-style.*/, '')} ${role === 'pluck' && funky ? 'funk' : role}` : null;
    const acts = [];
    // the clock and the key: the CDJ's beatgrid when you asked for the deck and it is playing, otherwise the rack's
    let clk = 'clock.CLK', key = keyNow(), cdjNote = '';
    if (/\bcdj|\bdecks?\b|\bdj\b|turntable/i.test(t)) {
      let d = deckOf();
      if (!d && Mods.TYPES.CDJ) { d = E.newId('cdj', reserved); reserved.add(d); acts.push({ do: 'add', type: 'CDJ', id: d, why: 'you asked for the CDJ' }, { do: 'route', mod: d, level: 0.6, send: 0.1, why: 'the deck into the mix' }); cdjNote = 'I added a CDJ Deck. Load a track on it (or press REC) and switch Sync to LEAD so the rack follows it.'; }
      if (!d && !Mods.TYPES.CDJ) cdjNote = 'This build has no CDJ Deck yet, so the voice follows the rack clock.';
      const info = d && mod(d)?.deckInfo?.();
      if (info?.playing) {
        clk = `${d}.CLK`;
        const km = String(info.key || '').match(/^([A-G]#?)(m?)$/);
        if (km) key = { root: km[1], scale: km[2] ? (funky ? 'DORIAN' : 'MINOR') : (funky ? 'MIXO' : 'MAJOR') };
        cdjNote = `The voice is clocked by the deck's beatgrid (${Math.round(info.bpm || 0)} BPM) and plays in its key, ${info.key || 'unknown'}.`;
      } else if (d && mod(d)) {
        if (!cdjNote) cdjNote = 'The deck is not playing, so the voice follows the rack clock. Play a track on the deck, switch its Sync to LEAD, and the rack (and this voice) lock to it.';
        if (mod(d).outs.OUT && !A.routed(d)) acts.push({ do: 'route', mod: d, level: 0.6, send: 0.1, why: 'the deck into the mix' });
      }
    }
    if (!key) { const k = kit().keyOf(p, /dark|evil|moody|sad/i.test(t) ? 'dark' : funky ? 'bright' : null); key = { root: k.root, scale: k.scale }; }
    if (funky && /MINOR|PHRYG|HARM/.test(key.scale) && mod('seq1')?.params.scale.normOf('DORIAN') != null) key = { ...key, scale: 'DORIAN' };
    const seqScale = key.scale;
    const kindLine = role === 'bass' ? (spec.model === 'ACID' ? 'acid' : 'bass') : role === 'pad' ? 'pad' : spec.type === 'Chip' ? 'chip' : 'lead';
    const pp = { ...p, tr: { ...p.tr, chaos: funky ? Math.max(p.tr.chaos, 0.45) : p.tr.chaos } };
    const line = A.compose(kindLine, pp);
    if (funky) { // funk: 16th-note syncopation, ghosted offbeats, accents off the beat, short notes
      for (let i = 0; i < 16; i++) if (line.notes[i] == null && i % 2 === 1 && rnd() < 0.3) { line.notes[i] = line.notes[i - 1] ?? 0; line.probs[i] = 0.6; }
      line.accents = line.notes.map((n, i) => n != null && i % 4 !== 0 && rnd() < 0.55 ? i : -1).filter(i => i >= 0);
      line.slides = line.slides.filter(() => rnd() < 0.3);
    }
    acts.push({ do: 'say', text: `Building ${an(nice ? nice + ' voice' : Mods.TYPES[spec.type].label)} on top of what is playing: a new sequencer, the voice, its sound, and an effect.` },
      { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the new voice' },
      { do: 'add', type: spec.type, id: vid, model: spec.model, name: nice ? nice.replace(/^./, c => c.toUpperCase()) : undefined, why: 'the new voice' },
      P(clk, `${seq}.CLK`, clk === 'clock.CLK' ? 'the master clock drives it' : 'the deck\'s beatgrid drives it'), P(`${seq}.NOTE`, `${vid}.NOTE`, 'the sequencer plays the voice'),
      K(seq, 'root', key.root, 'in the key of the music'), K(seq, 'scale', seqScale), K(seq, 'oct', role === 'bass' ? 1 : role === 'pad' ? 3 : 3), K(seq, 'gate', role === 'pad' ? 0.95 : funky ? 0.3 : role === 'pluck' ? 0.35 : 0.55),
      K(seq, 'len', line.len || 16), { do: 'pattern', mod: seq, pat: 'A', ...line, why: (funky ? 'a funky, syncopated line: ' : 'a fresh line: ') + line.idea });
    if (role === 'pad') acts.push(K(seq, 'div', '1/4', 'slow chords for a pad'));
    // the sound
    if (spec.type === 'Analog') {
      const ladder = spec.model === 'LADDER', bass = role === 'bass';
      acts.push(K(vid, 'wave', funky ? pick(['SAW', 'PULSE']) : bass || ladder ? 'SAW' : pick(['SAW', 'PULSE'])),
        K(vid, 'detune', role === 'pad' ? 0.6 : ladder ? 0.3 : 0.2, ladder ? 'two oscillators slightly apart, the classic fat Moog stack' : 'a little detune'),
        K(vid, 'sub', bass ? 0.35 : ladder ? 0.2 : 0),
        K(vid, 'cutoff', funky ? 0.38 : role === 'pad' ? 0.45 : bass ? 0.4 : 0.5, ladder ? 'the 24 dB ladder filter, half open' : 'filter half open'),
        K(vid, 'res', funky ? 0.55 : ladder ? 0.35 : 0.3), K(vid, 'env', funky ? 0.75 : role === 'pad' ? 0.15 : 0.45, funky ? 'a big filter envelope: the "quack" of a funk synth' : 'envelope opens the filter on each note'),
        K(vid, 'decay', funky ? 0.25 : role === 'pad' ? 0.9 : role === 'pluck' ? 0.3 : 0.5), K(vid, 'accent', funky ? 0.85 : 0.6),
        K(vid, 'drive', ladder ? 0.3 : 0.2, ladder ? 'drive the ladder a little for warmth' : null), K(vid, 'glide', ladder && role !== 'pad' ? 0.08 : 0, ladder ? 'a touch of glide, Minimoog style' : null));
    } else if (spec.type === 'Titan') acts.push(K(vid, 'cut', 0.38), K(vid, 'drive', 0.4), K(vid, 'sub', 0.5), K(vid, 'level', 0.6));
    else if (spec.type === 'Facet' && A.facetPatch) acts.push(...A.facetPatch(vid, pp, role === 'bass' ? 'bass' : role === 'pad' ? 'chords' : 'lead'));
    else if (spec.type === 'Helix' && A.helixPatch) acts.push(...A.helixPatch(vid, pp, role === 'bass'));
    else if (spec.type === 'Bodies') acts.push(K(vid, 'model', pick(['MARIMBA', 'STRING', 'MEMBRANE'].filter(x => /string/i.test(t) ? x === 'STRING' : /marimba|mallet/i.test(t) ? x === 'MARIMBA' : true))), K(vid, 'decay', 0.5), K(vid, 'bright', 0.5));
    else if (spec.type === 'Reel') acts.push(K(vid, 'tape', spec.model), K(vid, 'sus', 0.55), K(seq, 'gate', 0.95));
    else if (spec.type === 'Chip') acts.push(K(vid, 'wave', pick(['P25', 'P12'])), K(vid, 'crush', 4));
    acts.push({ do: 'route', mod: vid, level: role === 'bass' ? 0.6 : 0.5, send: role === 'pad' ? 0.5 : 0.25, why: 'into the mix' });
    // its effect: funk gets an auto-wah (formant filter swept by an envelope) or a phaser; others get a fullness effect
    if (funky) {
      if (rnd() < 0.6) {
        const v = E.newId('vowel', reserved); reserved.add(v); const c = E.newId('contour', reserved);
        acts.push({ do: 'insert', type: 'Vowel', id: v, into: vid, set: { mix: 0.55, res: 0.5, drive: 0.15 }, why: 'a wah: the formant filter' },
          { do: 'add', type: 'Contour', id: c, why: 'an envelope to sweep the wah on every note' }, P(`${seq}.GATE`, `${c}.TRIG1`, 'each note fires the wah'),
          K(c, 'r1', 0.1), K(c, 'f1', 0.4), K(c, 'c1', 0.8), K(c, 'l1', 0.85), { do: 'mod', from: `${c}.OUT1`, to: `${v}.vowel`, depth: 0.6, why: 'the wah opens on every note: "wow"' });
      } else acts.push({ do: 'insert', type: 'Phaser', into: vid, set: { stages: 4, rate: 0.25, regen: 0.3, mix: 0.45 }, why: 'a 70s phaser for the funk' });
    } else { const f = kit().fullFx(vid, pp); acts.push({ ...f, ifBare: false }); }
    if (/\bmove|evolv|alive|lfo|modulat|wobbl/i.test(t) || role === 'pad') { const sub = modulate(`subtle slow lfo on the ${spec.type === 'Analog' ? 'cutoff' : 'timbre'} of ${vid}`, p); if (sub.acts) acts.push(...sub.acts); }
    if (!E.running) acts.push({ do: 'transport', run: true });
    return { acts, summary: `Building ${an(nice ? nice + ' voice' : Mods.TYPES[spec.type].label)} in ${key.root} ${seqScale.toLowerCase()} on top of the patch.${cdjNote ? ' ' + cdjNote : ''}`, focus: vid };
  }

  // ----- swap an analog voice's model ("make it a prophet") -----
  function swap(t) {
    const model = Object.entries(MODEL_WORDS).find(([, re]) => re.test(t))?.[0];
    const v = subject(t.replace(MODEL_WORDS[model] || /$^/, ''), id => mod(id)?.kind === 'Analog');
    if (!model || !v || mod(v).kind !== 'Analog') return null;
    return { acts: [K(v, 'model', model, `${MODEL_NAMES[model]} filter and oscillators`, 900)], summary: `Turning ${mod(v).name} into ${an(MODEL_NAMES[model])} voice.` };
  }
  // ----- mute, unmute and remove -----
  function chanOf(id) { // follow a source through its effects to the mixer channel
    let cur = id;
    for (let k = 0; k < 7; k++) { const c = E.cables.find(c => c.from.mod === cur && c.to.port[0] !== '@'); if (!c) return null; if (mod(c.to.mod)?.kind === 'Mixer') return { mix: c.to.mod, ch: +c.to.port.slice(2) }; cur = c.to.mod; }
    return null;
  }
  function muteStep(t, on) {
    const d = E.order.find(id => mod(id).kind === 'Drums'), inst = Object.entries(DRUM_WORDS).filter(([, re]) => re.test(t)).map(([k]) => k);
    if (d && inst.length) return { acts: inst.map(i => ({ do: 'mute', inst: i, on, why: 'as you asked' })), summary: `${on ? 'Muting' : 'Bringing back'} the ${inst.map(i => DRUM_NAMES[i]).join(' and ')}.` };
    const v = subject(t), c = v && chanOf(v); if (!c) return null;
    const p = mod(c.mix).params['l' + c.ch];
    if (on) { muted[v] = p.n; return { acts: [K(c.mix, 'l' + c.ch, 0, `mute ${mod(v).name}`, 600)], summary: `Muting ${mod(v).name}.` }; }
    return { acts: [K(c.mix, 'l' + c.ch, muted[v] ?? 0.6, `bring ${mod(v).name} back`, 900)], summary: `Bringing ${mod(v).name} back.` };
  }
  const muted = {};
  function removeStep(t) {
    if (RE.unmod.test(t)) {
      const v = subject(t, null, id => E.cables.some(c => c.to.mod === id && c.to.port[0] === '@')), k = knobOf(v, t, { mod: true });
      const cs = E.cables.filter(c => c.to.mod === v && c.to.port[0] === '@' && (!k?.key || c.to.port === '@' + k.key));
      if (!cs.length) return { say: `Nothing is modulating ${mod(v)?.name || 'that'}.` };
      return { acts: cs.map(c => ({ do: 'unmod', mod: v, key: c.to.port.slice(1), why: 'as you asked' })), summary: `Taking the modulation off ${mod(v).name}.` };
    }
    const n = named(t)[0] || (/\b(it|that|this)\b/i.test(t) ? focused() : null) || byRole(t);
    if (!n || ['clock', 'mixer', 'monitor'].includes(n)) return null;
    return { acts: [{ do: 'remove', mod: n, why: 'as you asked' }], summary: `Removing ${mod(n).name}.` };
  }
  function tempo(t) {
    const c = mod('clock'); if (!c) return null;
    const m = t.match(/\b(\d{2,3}) ?bpm\b/i) || t.match(/\btempo (?:to |at )?(\d{2,3})\b/i);
    const bpm = m ? clamp(+m[1], 60, 200) : clamp(E.bpm + (/slow|down|lower/i.test(t) ? -1 : 1) * (/a (little|bit|touch)/i.test(t) ? 3 : 8), 60, 200);
    return { acts: [K('clock', 'bpm', (bpm - 60) / 140, `${Math.round(bpm)} BPM`, 1200)], summary: `Setting the tempo to ${Math.round(bpm)} BPM.` };
  }

  // the built-in reader: first match wins
  function plan(t, p) {
    if (RE.tempo.test(t) && !RE.voiceNoun.test(t)) return tempo(t);
    if (RE.unmod.test(t) || (RE.remove.test(t) && !RE.mod.test(t))) return removeStep(t);
    if (RE.unmute.test(t)) return muteStep(t, false);
    if (RE.mute.test(t) && !/\bcut ?off/i.test(t) && !RE.mod.test(t)) return muteStep(t, true);
    if (RE.swap.test(t) && !RE.build.test(t.replace(/make it/i, ''))) { const s = swap(t); if (s) return s; }
    // "make a moog-like synth": a new voice, unless the noun points at something already there ("add reverb to the bass")
    const pointsAt = /\b(to|on|of|onto|for)\b (the|that|this|my|it)\b/i.test(t) || /\b(it|that|this) (synth|voice|sound|one)\b/i.test(t);
    if (RE.build.test(t) && RE.voiceNoun.test(t) && !pointsAt && !/^(now )?(add|put) (some |a |an )?(lfo|reverb|delay|echo|chorus|phaser|distortion)/i.test(t)) {
      const b = build(t, p);
      if (b.acts) { const fx = RE.fx.test(t) && !/funk/i.test(t) ? effects(t.replace(RE.voiceNoun, '') + ` on ${b.focus}`) : null; if (fx?.acts && b.focus) b.acts.push(...fx.acts.map(a => ({ ...a, into: b.focus }))); }
      return b;
    }
    if (RE.mod.test(t)) return modulate(t, p);
    if (RE.fx.test(t)) return effects(t);
    if (RE.notes.test(t) || RE.octave.test(t)) return notes(t, p);
    const k = knobMove(t); if (k) return k;
    return null;
  }

  // ======================= CLAUDE PLANS THE STEP =======================
  async function askClaude(text, persona) {
    const sample = A.claude; if (!sample) return null;
    const cables = E.cables.map(c => `${c.from.mod}.${c.from.port} -> ${c.to.mod}.${c.to.port}`).join('; ') || 'none';
    const f = focused() || lastHeard();
    const prompt = `You are the AI performer at a browser modular synthesizer. The patch below is playing. Do ONE next step the user asked for by changing this patch. Never wipe the rack; change only what the step needs.

PERSONALITY: ${persona}
NEXT STEP: ${text}
"that synth", "it" or "this" means the module touched last: ${f ? `${f} "${mod(f).name}"` : 'none yet'}.

MODULES (id "name": ports with types audio|cv|ev; ev only connects to ev):
${A.catalog()}

CABLES: ${cables}

ACTIONS (JSON objects): {"do":"knob","mod":"id","key":"knob","to":0-1 or a step label,"why":"..."} {"do":"patch","from":"mod.PORT","to":"mod.PORT"} {"do":"unpatch","to":"mod.PORT"}
{"do":"add","type":"<module type>","id":"newId","model":"for Analog: ${Mods.MODELS.join('|')}"} {"do":"remove","mod":"id"} {"do":"route","mod":"id","level":0-1,"send":0-1} (into a free mixer channel)
{"do":"pattern","mod":"seqId","pat":"A","notes":[16 scale degrees or null],"accents":[],"slides":[]} {"do":"insert","type":"Halls|Echoes|Ensemble|Phaser|Heat|Vowel|...","into":"id","set":{"mix":0.3}}
{"do":"mod","from":"orbit2.O1","to":"voice2.cutoff","depth":-1..1} (a modulation cable onto any continuous knob; depth in knob units) {"do":"unmod","mod":"id","key":"knob"} {"do":"mute","inst":"BD","on":true} {"do":"say","text":"..."}
ADDABLE TYPES: ${Object.keys(Mods.TYPES).join(', ')}. Analog models: LADDER is the Moog ladder, SCREAM the MS-20, JOVE the Jupiter-8, PROPHECY the Prophet-5, SEM the Oberheim, ODYSSEY the ARP. Analog has a Tune knob ("tune", +-12 semitones) for pitch modulation: keep its depth small (0.01-0.08). A new voice needs a sequencer clocked by clock.CLK (or a CDJ's CLK) feeding its NOTE, and a route. Never use bell sounds, the cowbell, or shrill repeating high sounds.
Reply with JSON only: {"summary":"one sentence","actions":[3-40 actions]}`;
    A.think('Asking Claude', 'Claude is planning the next step from the patch on the rack.');
    try {
      const r = await sample.json(prompt, { modelTier: 'default' });
      if (!r || !Array.isArray(r.actions) || !r.actions.length) throw new Error('no actions');
      return { acts: r.actions, summary: r.summary || 'Following Claude\'s plan for the step.' };
    } catch (e) { A.log('err', `Claude could not plan the step (${esc(e.code || e.message)}), using the built-in reader`); return null; }
  }

  // ======================= RUNNING A STEP =======================
  const queue = [];
  let running = false;
  const clauses = t => t.split(/\s*(?:;|\n|\.\s+|,?\s+(?:and )?then\s+|,\s*(?:and )?(?=(?:now |also )?(?:add|make|create|turn|modulate|put|mute|remove|set|give|bring|change|switch|write)\b))\s*/i).map(s => s.trim().replace(/\.$/, '')).filter(Boolean);
  async function go(text) {
    text = String(text || '').trim(); if (!text) return;
    if (RE.whole.test(text)) { // a whole new song or set is the Action field's job: hand it over
      A.log('sys', `"${esc(text)}" is a whole new song or set, so it goes through the Action field (it starts from scratch).`);
      $('#task').value = text; $('#run').click(); return;
    }
    const persona = $('#persona').value.trim() || 'You are a versatile electronic musician';
    const p = kit().parseBrief(text, persona);
    const perfOn = A.busy; // during a set the step slips in between the performer's moves
    if (!perfOn) { A.abort = false; A.setBusy(true); }
    if (E.ctx.state !== 'running') { try { await E.ctx.resume(); } catch (e) { /* needs a click */ } }
    A.startT = A.startT || performance.now();
    A.log('sys', `<b>Next step:</b> ${esc(text)}`);
    try {
      const brain = $('#brain').value;
      let steps = null;
      if (brain === 'claude' && A.claude) { const r = await askClaude(text, persona); if (r) steps = [r]; }
      if (!steps) steps = clauses(text).map(c => ({ text: c }));
      for (const s of steps) {
        if (A.abort) break;
        const r = s.acts ? s : plan(s.text, p);
        if (!r) {
          // nothing the reader knows: let the performer's own adjective tweaks have a go (darker, faster, add the geiger...)
          if (p.mode === 'tweak' && !perfOn) { A.setBusy(false); await A.perform(s.text, persona, 'local'); A.setBusy(true); continue; }
          A.think('Next step', `I am not sure how to "${s.text}" yet. Try: modulate the cutoff of that synth with a slow LFO · add reverb to the bass · make it brighter · write a new melody · create a moog-like bass.`);
          A.log('err', `did not understand the step "${esc(s.text)}"`); continue;
        }
        if (r.say) { A.think('Next step', r.say); A.log('sys', esc(r.say)); continue; }
        A.stateName = 'Next step'; A.think('Next step', r.summary); A.log('sys', esc(r.summary));
        await A.runAll(r.acts, perfOn ? 1 : 0);
        if (r.focus && mod(r.focus)) focus = { id: r.focus, L: E.L };
      }
      if (!A.abort && !perfOn) { const f = Theory.unfart('next step: no farty synths'); if (f.length) await A.runAll(f); }
      if (!A.abort && !perfOn && Mix.on && /create|make|build|add|design/i.test(text)) await Mix.pass({ why: 'balance the new part' });
      if (!A.abort) A.think(perfOn ? A.stateName : 'Idle', 'Done. Type the next step, or press Perform for a whole new piece.');
    } catch (e) { console.error(e); A.log('err', 'the step failed: ' + esc(e.message)); }
    finally { if (!perfOn) A.setBusy(false); }
  }
  async function submit() {
    const el = $('#nextstep'), text = el.value.trim(); if (!text) return;
    queue.push(text); el.value = '';
    if (running) { A.log('sys', `queued the next step: ${esc(text)}`); return; }
    running = true;
    try { while (queue.length) { const t = queue.shift(); while (A.busy && !(A.prof?.mode === 'perform')) await new Promise(r => setTimeout(r, 300)); await go(t); } } finally { running = false; }
  }

  // ======================= THE FIELD =======================
  const EXAMPLES = ['Now modulate the pitch of that synth with an LFO', 'Create a moog-like synth patch', 'Make a funky synth voice with the CDJ', 'Add a slow LFO to the cutoff', 'Add reverb to the bass', 'Make it brighter', 'Write a new melody for the lead', 'Take it up an octave', 'Mute the hats', 'Make it a prophet'];
  function mount() {
    const field = $('#nextfield'); if (!field) return;
    const chips = $('#nextchips');
    EXAMPLES.forEach(t => { const b = document.createElement('button'); b.className = 'chip'; b.type = 'button'; b.textContent = t; b.onclick = () => { $('#nextstep').value = t; $('#nextstep').focus(); }; chips.append(b); });
    $('#nextgo').onclick = submit;
    $('#nextstep').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } });
  }
  mount();
  return { go, plan: (t, persona = 'You are a versatile electronic musician') => plan(t, kit().parseBrief(t, persona)), submit, focus: () => focused(), clauses, subject, knobOf };
})();
