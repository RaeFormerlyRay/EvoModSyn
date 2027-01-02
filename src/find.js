// find.js: what the search box in Add a module looks through. It knows the words people use for things (VCO, low-pass,
// 909), accepts small typing mistakes, and says which word matched when the card itself does not show it. The performer
// uses Catalog.match instead, so nothing here changes what the AI picks.
'use strict';
const Find = (() => {
  // Other words for what a module does, or the gear it is modelled on or inspired by. Separate them with commas.
  // A new module is found by its name, description, category, tags and presets without a line here.
  const ALSO = {
    VCO: 'voltage controlled oscillator, Moog, Minimoog, Korg MS-20, Roland Jupiter-8, Prophet-5, ARP 2600, Juno-106, TB-303, Yamaha CS-80, EMS VCS3, Buchla, JP-8000 supersaw, hard sync, sub oscillator', Wavetable: 'NI Massive, wavetable synth, PPG, Serum, growl, unison, bend, formant, wobble', Additive: 'Hammond organ, drawbars, harmonics, Verbos, Shepard tone, sine', Operator: 'FM synthesis, phase modulation, Yamaha DX7, Casio CZ, VOSIM, phase distortion', StrangeOsc: 'chaos oscillator, Chua, Lorenz, Xenakis GENDY, bytebeat, scanned synthesis, cellular automata, glitch', Noise: 'white noise, pink noise, vinyl crackle, wind, rain, radio static, breath', Undertone: 'Trautonium, subharmonic oscillator, octave divider, suboscillator', Resonator: 'physical modelling, Karplus, Mutable Instruments Rings, string, drum skin, tube, wood',
    LowPass: 'VCF, low-pass filter, Moog ladder, TB-303, Korg MS-20, Jupiter-8, Prophet-5, Oberheim SEM, ARP, EMS, Steiner, Polivoks, Wasp, vactrol, cutoff, resonance', HighPass: 'VCF, high-pass filter, HPF, Korg MS-20, Moog 904B, Jupiter-8, CS-80, Oberheim, dub desk, King Tubby, cutoff, ducking', MultiFilter: 'VCF, low-pass, high-pass, band-pass, notch, NI Massive filter, Scream, Daft, Oberheim Xpander, formant, cutoff', Comb: 'flanger, phaser, barber pole, Karplus-Strong, Shepard, allpass', FilterBank: 'fixed filter bank, Moog 914, Buchla 296, Serge, graphic equalizer, vocoder, EQ, band-pass',
    VCA: 'amplifier, voltage controlled amplifier, Moog 902, tremolo, low-pass gate, ducking, volume, sidechain', Shaper: 'wavefolder, waveshaper, distortion, Buchla 259, Serge, Lockhart, bitcrusher, sample rate, fuzz, NI Massive insert, Chebyshev', RingMod: 'ring modulator, frequency shifter, Bode, Dalek, XOR, bitwise', Dimension: 'chorus, Roland Dimension D, Juno-106 chorus, string ensemble, Solina, detune, doubler, Haas, stereo widener, NI Massive dimension expander', Feedback: 'delay, echo, dub, feedback loop, freeze, no-input',
    Envelope: 'ADSR, EG, envelope generator, attack decay, Moog 911, DX7, Serge slope, function generator', LFO: 'low-frequency oscillator, vibrato, tremolo, wobble, random, chaos, pendulum, heartbeat', StepMod: 'step sequencer, NI Massive stepper and performer, trance gate, modulation sequencer', SampleHold: 'sample and hold, S&H, random voltage, Buchla 266, Turing machine, shift register, track and hold, quantizer', PitchCV: 'MIDI to CV, V/oct, glide, portamento, slide, vibrato, glissando, pitch bend', Vector: 'crossfader, joystick, Prophet VS, vector synthesis, mixer, morph',
    StepSeq: 'acid sequencer, 303 slides and accents, song mode, pattern', Entropy: 'random sequencer, generative', Marbles: 'random voltage, sample and hold, quantizer, Mutable Instruments Marbles', Workout: "clock divider, clock multiplier, Euclidean, Pamela's Workout",
    Comper: 'chord generator, strum, voicing', Weave: 'arpeggiator, arp', Terrain: 'Mutable Instruments Grids, drum sequencer', Prime: 'Euclidean, Numeric Repetitor, trigger sequencer', Tumbler: 'binary sequencer', Scribe: 'XY pad, gesture, automation', Ricochet: 'bouncing ball, ratchet', Flourish: 'drum roll, flam',
    Sieve: 'wavetable filter, formant, vowel, talking, morphing filter, resonant peaks, evil twin, body, wah', Whetstone: 'comb, comb filter, resonator, karplus, string, physical model, distortion, bit crush, saturation, freeze, drone, Serratus', Tableau: 'buchla, music easel, west coast, enigma, complex oscillator, low pass gate, wavefolder, pulser, sequential voltage source', Switchyard: 'router, routing, switch, scenes, presets, signal path, matrix, Pathing', Holdfast: 'delay, echo, two tap, prime time, repeat hold, freeze, looper, sampler, dub', Tidemark: 'gesture, time extractor, GTE, zones, cv to gate, cv to notes, rhythm from lfo, quantizer', Bittern: 'woodwind, reed, clarinet, saxophone, flute, multiphonic, extended technique, CROAK, duet', Nerve: 'random voltage, sample and hold, random lfo, correlated random, Ecorche, spasm, twitch', Augur: 'chord generator, Turing Machine, Bombe, generative chords, progression', Stride: 'step sequencer, eight stages', Scrawl: 'Euclidean, text sequencer, live coding', Dial: 'chord progression', Palm: 'touch keyboard, pads, controller', Keys: 'MIDI keyboard, computer keyboard, controller, note input',
    Brick: 'Elektron Digitakt, sampler, breakbeat', Drums: 'TR-808, TR-909, Roland, kick, snare, clap, hi-hat, tom, cymbal, acoustic kit', SC808: 'TR-808, Roland, kick, snare, clap, hi-hat, tom, conga, maracas', Vellum: 'snare, clap, rimshot, physical modelling',
    Analog: 'VCO, oscillator, subtractive, analogue synth, Moog ladder, MS-20, TB-303, Jupiter-8, Prophet-5, Oberheim SEM, ARP Odyssey, Roland, Korg, polysynth, mono synth', Titan: 'NI Massive, wavetable, oscillator, wobble, growl, reese, supersaw', Chip: 'chiptune, 8-bit, pulse wave, noise, NES, Game Boy', Bodies: 'physical modelling, string, marimba, membrane, tube, resonator',
    Reel: 'Mellotron, strings, flute, choir, cello', Sampler: 'piano, electric piano, organ, sax, flute, harp, guitar, drum breaks', Helix: 'VCO, oscillator, Buchla, FM, wavefolder, west coast', Facet: 'FM synthesis, 4-operator, electric piano', Fathom: 'Elektron Digitone, FM synthesis', Knuckle: 'Moog DFAM, VCO, analogue drum', Undertow: 'Moog Subharmonicon, VCO, polyrhythm',
    Murmur: 'SOMA Lyra-8, drone synth', Oddling: 'Arturia MicroFreak, oscillator, wavetable, supersaw, Karplus, speech, FM', Marrow: 'ASM Hydrasynth, wavetable, oscillator sync, polysynth', Satchel: 'Teenage Engineering OP-1, tape, portable', Mantle: 'drone synth, oscillator, chord', Chameleon: 'Mutable Instruments, macro oscillator, VCO, FM, supersaw, formant, noise', Cubit: 'oscillator, bytebeat, bitcrushed, wavetable', Tangle: 'Benjolin, rungler, Rob Hordijk, oscillator', Geiger: 'radiation, random triggers, clicks',
    VCFQ: 'VCF, low-pass, high-pass, band-pass, notch, resonance, Serge, cutoff', Twin: 'VCF, low-pass, high-pass, band-pass, notch, cutoff', Molt: 'VCF, low-pass, auto-wah, envelope filter, Mutronics Mutator, cutoff', Kiln: 'VCF, low-pass, band-pass, ladder, saturation, cutoff', Strata: 'VCF, low-pass, high-pass, band-pass, cutoff', Treadle: 'VCF, low-pass, trance gate, cutoff', Vowel: 'formant, talk box, wah',
    Petri: 'Hologram Microcosm, granular, delay, looper', Dusk: 'Chase Bliss MOOD, reverb, delay, looper', Smudge: 'SP-404, vinyl simulator, isolator, DJ looper, chorus, reverb, delay, bitcrusher', Halls: 'plate, spring, hall, room, cathedral, gated reverb, shimmer', Echoes: 'tape echo, ping-pong delay, multi-head', Ensemble: 'chorus, flanger, vibrato, string ensemble, dimension', Phaser: 'phase shifter, sweep', Heat: 'tube, valve, tape saturation, fuzz, overdrive, distortion, bitcrusher, rectifier',
    Fold: 'Serge, wave multiplier, distortion, west coast', Bode: 'ring modulator, Moog Bode, detune', Sympathy: 'resonator, sitar, strings', Pump: 'compressor, OTT, multiband, sidechain, limiter, ducking', Stutter: 'beat repeat, reverse, tape stop', Prism: 'pitch shifter, harmony, octave', Cassette: 'wow and flutter, hiss, vinyl, lo-fi', Horizon: 'feedback, drone', Grains: 'granular, freeze, Mutable Instruments Clouds', Glacier: 'Paulstretch, freeze, slow down', Spools: 'tape loop, looper, Disintegration Loops', Cipher: 'talk box, robot voice',
    CDJ: 'turntable, Pioneer, DJ deck, three-band EQ, crossfader, load MP3', Duet: 'microphone, guitar input, audio interface, line in, accompaniment', Bounce: 'four-track, Portastudio, looper, overdub',
    Leveler: 'compressor, limiter, Teletronix LA-2A, UREI 1176, Fairchild 670, Neve 33609, 2254, SSL bus compressor, dbx 160, opto, tube, valve, VCA, sidechain, 70s', ProgramEQ: 'equalizer, Pultec EQP-1A, MEQ-5, Neve 1073, API 550, SSL, Helios, Baxandall, tube, valve, 70s', Preamp: 'tube preamp, valve, microphone preamp, Telefunken V72, REDD 47, Neve 1073, API 312, Ampex 351, fuzz, saturation, transformer, 70s',
    Transient: 'SPL Transient Designer, noise gate, Drawmer DS201, Kepex, expander, de-esser, ducking, trance gate', Multitrack: 'tape machine, tape saturation, Studer A800, Ampex, reel to reel, Portastudio, cassette, wow and flutter, tape stop, 70s', EchoRoom: 'reverb, plate, EMT 140, EMT 250, spring, echo chamber, Fender, 70s', EchoMachine: 'tape delay, Roland RE-201 Space Echo, Binson Echorec, Echoplex, Copicat, oil can, Memory Man, BBD, analogue delay, dub, tube, valve, 70s',
    Rotary: 'Leslie, rotating speaker, Uni-Vibe, chorus, tremolo, organ, Hammond, tube, valve, 70s', ValveAmp: 'guitar amp, tube amp, Fender, Marshall, Vox AC30, Ampeg SVT, Roland JC-120, cabinet, overdrive, tremolo, feedback, 70s', Exciter: 'Aphex Aural Exciter, BBE Sonic Maximizer, enhancer, sub bass, Dolby trick, harmonics', Harmonizer: 'pitch shifter, Eventide H910, H949, AMS, detune, micro pitch, shimmer, octaver, POG, 70s', Parametric: 'equalizer, EQ, dynamic EQ, FabFilter, eight-band, 8 band, notch, high-pass, low-pass, shelf, mid side', MeterBridge: 'VU meter, PPM, LUFS, loudness, goniometer, spectrum, magic eye, nixie, limiter, level rider',
    Almanac: 'slow LFO, very slow oscillator, Olivia Artz Patience, generative, evolving, drift', Slope: 'Serge, ADSR, attack decay, slew, function generator', Contour: 'Make Noise Maths, ADSR, attack decay, slew, function generator', Swarm: 'low-frequency oscillator, vibrato, tremolo', Orbit: 'low-frequency oscillator, vibrato, tremolo', Performer: 'NI Massive performer, step LFO, drawn curve', Attractor: 'random modulation, Lorenz', Macros: 'macro knob, riser, drop', Follower: 'ducking, trigger, audio to CV', LPG: 'VCA, vactrol, Buchla, amplifier', Climb: 'staircase, step CV, riser',
    Logic: 'boolean, gate combiner', Compare: 'comparator, threshold, window', Edge: 'pulse width, trigger, gate converter', Flip: 'T flip-flop, latch, clock divider', Count: 'clock divider, counter', Timing: 'gate delay, one-shot, ratchet',
    Mixer: 'VCA, channel strip, sends, volume, pan, mixing console, equalizer, EQ, compressor, low cut, aux, Neve, API, SSL, bus compressor', Lattice: 'matrix, routing, VCA', Toolbox: 'VCA, attenuator, attenuverter, offset, sample and hold, S&H, slew limiter, crossfader', Lens: 'oscilloscope, spectrum analyser, tuner, meter'
  };

  // the same thing written different ways becomes one word, in the index and in what is typed
  const SAME = [[/\bhi(gh)?[\s-]*pass\b|\bhpf?\b/g, 'highpass'], [/\blow?[\s-]*pass\b|\blpf?\b/g, 'lowpass'], [/\bband[\s-]*pass\b|\bbpf?\b/g, 'bandpass'], [/\b(tr|tb|ms|sh|op|sp|dx)[\s-]?(\d+)/g, '$1$2 $2'], [/\b(jupiter|prophet|lyra)[\s-]?(\d+)/g, '$1 $2'], [/\bhi[\s-]?hats?\b/g, 'hihat'], [/\blo[\s-]?fi\b/g, 'lofi'],
    [/\bre?verbs?\b/g, 'reverb'], [/\bequali[sz]ers?\b/g, 'eq'], [/\banalogue\b/g, 'analog'], [/\bmodelling\b/g, 'modeling'], [/\banalyser\b/g, 'analyzer'], [/\bs\s?&\s?h\b/g, 'sample hold'], [/\blow[\s-]frequency[\s-]oscillator/g, 'lfo'], [/\b(\d+)[\s-]?bit\b/g, '$1bit']];
  const SKIP = new Set('a an and the of for to with in on or that it some my module synthesizer'.split(' '));
  const canon = s => { s = String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, ''); for (const [a, b] of SAME) s = s.replace(a, b); return s; };
  const every = s => (canon(s).match(/[a-z0-9]+/g) || []).map(w => w.length > 3 ? w.replace(/([^s])s$/, '$1') : w);
  const words = s => { const w = every(s), x = w.filter(v => !SKIP.has(v)); return x.length ? x : w; };

  // where a word can be found, and how much each place counts
  let index = null, size = -1;
  function build() {
    const kinds = Object.keys(Catalog.KINDS).filter(k => Mods.TYPES[k] && k !== 'Tape'); if (index && size === kinds.length) return index; size = kinds.length;
    return index = kinds.map(k => {
      const d = Catalog.KINDS[k], f = []; let seen = ''; const put = (text, w, say) => { const ws = words(text); f.push({ ws, w, say: say && !seen.includes(` ${ws.join(' ')} `) ? say : null }); };
      const name = Mods.TYPES[k].label || k; seen = ' ' + words(name + ' ' + d.desc).join(' ') + ' '; put(k + ' ' + name, 10); put(k, 3); put(d.cat, 4); d.tags.forEach(t => put(t, 4, t)); (ALSO[k] || '').split(/,\s*/).filter(Boolean).forEach(t => put(t, 6, t)); put(d.desc, 2); Object.keys(d.presets).forEach(n => put(n, 2, `preset ${n}`));
      return { k, f }; // `say` is what a result shows as its reason, unless its name or description says it already
    });
  }
  // typing mistakes: letters added, dropped, changed or swapped
  function slips(a, b) {
    const m = []; for (let i = 0; i <= a.length; i++) { m[i] = [i]; for (let j = 1; j <= b.length; j++) { m[i][j] = !i ? j : Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1); } }
    return m[a.length][b.length];
  }
  const near = (q, w) => q.length >= 4 && w.length >= 4 && slips(q, w) <= (q.length >= 8 ? 2 : 1);
  const fit = (q, w) => w === q ? 1.5 : w.startsWith(q) ? 1 : q.length >= 4 && w.includes(q) ? 0.5 : 0;

  // → { hits: [{ k, why }], close }: best first. `close` means no module matches every word, so these match some of them
  function search(text) {
    const qs = [...new Set(words(text))], ix = build(); if (!qs.length) return { hits: [], close: false };
    // a word nothing contains is taken as a typing mistake
    const test = qs.map(q => ix.some(m => m.f.some(f => f.ws.some(w => fit(q, w)))) ? fit : (a, w) => near(a, w) ? 0.8 : 0);
    const out = [];
    ix.forEach((m, i) => {
      let s = 0, n = 0; const why = new Set();
      qs.forEach((q, j) => {
        let best = 0, sum = 0, say = null;
        for (const f of m.f) { const x = f.w * Math.max(0, ...f.ws.map(w => test[j](q, w))); sum += x; if (x > best) { best = x; say = f.say; } }
        if (best) { n++; s += best + sum / 10; if (say) why.add(say); }
      });
      if (n) out.push({ k: m.k, n, s, i, why: [...why].join(', ') });
    });
    const full = out.filter(x => x.n === qs.length), top = Math.max(0, ...out.map(x => x.n)), r = full.length ? full : out.filter(x => x.n === top);
    return { hits: r.sort((a, b) => b.s - a.s || a.i - b.i), close: !full.length && r.length > 0 };
  }
  return { search, words, ALSO };
})();
