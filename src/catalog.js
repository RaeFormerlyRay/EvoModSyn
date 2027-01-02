// catalog.js: what every module is, as data. One entry per kind, read by the module browser, the CPU meter, the AI
// performer and the tests: its category, one line of plain English, rough CPU cost (1 = an average module), what it
// pairs well with, the moods it suits, and factory presets.
// Preset values are knob positions from 0 to 1, or the name of a switch position.
'use strict';
const Catalog = (() => {
  const CATS = ['Sequencers & clocks', 'Drums', 'Voices', 'Building blocks', 'Filters', 'Effects', 'Studio gear', 'Modulation', 'Logic', 'Mixing & utility'];
  const [SEQ, DRUM, VOICE, PART, FILT, FX_, STUDIO, MODU, LOGIC, MIX] = CATS;
  const D = (cat, desc, cost, goes, tags = '', presets = {}) => ({ cat, desc, cost, goes, tags: tags.split(' ').filter(Boolean), presets });
  const KINDS = {
    // ---- sequencers and clocks
    StepSeq: D(SEQ, 'Sixteen steps of notes with slides, accents and ratchets, eight patterns and a song chain', 0.2, ['Analog', 'Titan', 'Helix'], 'melody bass lead core', {
      'Rolling sixteenths': { div: '1/16', gate: 0.35, dir: 'FWD' }, 'Slow and long': { div: '1/4', gate: 0.95, dir: 'FWD' }, 'Loose and random': { dir: 'DRUNK', prob: 0.75, ratch: 0.15 } }),
    Entropy: D(SEQ, 'Turns noise into melodies that hold to a scale; lock it when you like what you hear', 0.2, ['Bodies', 'Chip', 'Reel'], 'random melody ambient', {
      'Wandering tune': { dens: 0.4, lock: 0.7, color: 'BROWN' }, 'Restless': { dens: 0.8, lock: 0.2, color: 'WHITE' }, 'Almost still': { dens: 0.18, lock: 0.9, color: 'PINK' } }),
    Marbles: D(SEQ, 'Three random gates and three random voltages that can remember and repeat themselves', 0.3, ['Bodies', 'LPG', 'Drums'], 'random generative ambient', {
      'Loop it': { deja: 0.9, steps: 'QUANT', tbias: 0.5 }, 'Free fall': { deja: 0.1, steps: 'SMOOTH', spread: 0.8 }, 'Gentle scale': { deja: 0.65, steps: 'QUANT', spread: 0.35 } }),
    Workout: D(SEQ, 'Eight clocks at different speeds, each with its own Euclidean pattern', 0.3, ['Drums', 'Logic', 'SC808'], 'clock rhythm polyrhythm'),
    Comper: D(SEQ, 'Plays chords in a style: pads, stabs, house organ, strums', 0.3, ['Sampler', 'Reel', 'Analog'], 'chords house soul harmony', {
      'Held pad': { style: 'PAD', gate: 1, strum: 0.2, human: 0.2 }, 'Loose strum': { strum: 0.8, human: 0.6, gate: 0.7 }, 'Tight stabs': { gate: 0.15, strum: 0, human: 0.1 } }),
    Weave: D(SEQ, 'Two arpeggiators that share one chord and run at their own speeds', 0.3, ['Analog', 'Facet', 'Echoes'], 'arp trance techno melody', {
      'Two against three': { modea: 'UP', ratea: '1/8', modeb: 'DOWN', rateb: '1/8T' }, 'Slow weave': { modea: 'CONVERGE', ratea: '1/4', modeb: 'WALK', rateb: '1/8', proba: 0.8, probb: 0.7 }, 'Busy': { modea: 'UPDN', ratea: '1/16', modeb: 'RANDOM', rateb: '1/8' } }),
    Terrain: D(SEQ, 'Drum rhythms read off a map: move X and Y to change style, Fill to thicken', 0.2, ['Drums', 'SC808', 'Flourish'], 'drums rhythm techno', {
      'Straight': { x: 0.2, y: 0.2, chaos: 0, fill1: 0.5, fill2: 0.35, fill3: 0.5 }, 'Broken': { x: 0.8, y: 0.65, chaos: 0.25, fill1: 0.45, fill2: 0.5, fill3: 0.6 }, 'Sparse': { chaos: 0.1, fill1: 0.3, fill2: 0.2, fill3: 0.3 } }),
    Prime: D(SEQ, 'Four drum lines from maths: Euclid, number patterns, timelines and breaks', 0.2, ['Drums', 'SC808', 'Vellum'], 'drums rhythm polyrhythm', {
      'Euclid groove': { bank: 'EUCLID', f1: 0.4, f2: 0.3, f3: 0.6, f4: 0.3, prob: 1 }, 'Breakbeat': { bank: 'BREAK', f1: 0.6, f2: 0.5, f3: 0.7, f4: 0.4 } }),
    Tumbler: D(SEQ, 'A melody that comes from counting in binary; three dividers set how it turns', 0.2, ['Analog', 'Chip', 'Chameleon'], 'melody generative techno'),
    Scribe: D(SEQ, 'Draw a shape on a pad and it plays back as modulation and as notes', 0.4, ['Helix', 'Strata', 'Kiln'], 'gesture melody modulation'),
    Ricochet: D(SEQ, 'A ball bouncing on a drum: hits that speed up as they fade', 0.2, ['Drums', 'Vellum', 'Halls'], 'fills drums'),
    Flourish: D(SEQ, 'Plays drum fills at the end of a phrase', 0.2, ['Drums', 'Vellum'], 'fills drums song', {
      'Every eight bars': { when: 'BARS', every: '8', len: '1 BAR' }, 'With the song': { when: 'SONG', len: '1 BAR' }, 'Small nudges': { when: 'BARS', every: '4', len: '1 BEAT', ghost: 0.6 } }),
    Stride: D(SEQ, 'A melody built from stages that repeat, hold or rest, with a second line in canon', 0.2, ['Analog', 'Helix', 'Kiln'], 'melody bass techno'),
    Scrawl: D(SEQ, 'Type a rhythm as text and it plays, four lines of it', 0.2, ['Drums', 'SC808', 'LPG'], 'rhythm text drums'),
    Augur: D(SEQ, 'A loop of chords that keeps its shape but now and then draws a new one; Colour sets how far they stray', 0.1, ['Sampler', 'Mantle', 'Comper'], 'chords harmony generative', {
      'Settled': { lock: 0.95, colour: 0.15, every: '2 BARS' }, 'Wandering jazz': { lock: 0.75, colour: 0.55, every: '1 BAR' }, 'Strange dream': { lock: 0.7, colour: 0.85, every: '2 BARS' } }),
    Dial: D(SEQ, 'A clock face of up to eight chords that leads the harmony of the whole rack', 0.2, ['Mantle', 'Comper', 'Weave'], 'chords harmony'),
    Palm: D(SEQ, 'Sixteen touch pads: their heights are a melody the clock walks, or notes and voltages you press', 0.1, ['Facet', 'Ensemble', 'Kiln'], 'melody performance cv', {
      'Snake melody': { mode: 'SEQ', path: 'SNAKE', len: '16', div: '1/8' }, 'Spiral sixteenths': { mode: 'SEQ', path: 'SPIRAL', div: '1/16', gate: 0.35 }, 'Pressed voltages': { mode: 'CV', slew: 0.4 } }),
    Keys: D(SEQ, 'Your own playing, from a MIDI keyboard or the computer keys', 0.1, ['Analog', 'Reel', 'Facet'], 'play live midi'),
    // ---- drums
    Brick: D(DRUM, 'Eight-track sample groovebox: locks on every step, trig conditions and a break cut into slices', 1.2, ['Heat', 'Smudge', 'Fathom'], 'drums breaks house rap sampler groovebox', {
      'Dusty': { cut: 0.42, comp: 0.5, dfb: 0.3 }, 'Dub it out': { cut: 0.45, dtime: '1/8.', dfb: 0.7, rsize: 0.7 }, 'Tight': { cut: 0.5, comp: 0.25, dfb: 0.15, rsize: 0.15 } }),
    Drums: D(DRUM, 'Ten-piece drum machine with twelve kits, eight patterns and an output for each drum', 1, ['Heat', 'Pump', 'Flourish'], 'drums rhythm core', {
      'Tight': { decay: 0.2, drive: 0.15, accent: 0.6 }, 'Long and heavy': { tune: 0.3, decay: 0.75, drive: 0.4, accent: 0.6 }, 'Crushed': { tune: 0.5, decay: 0.45, drive: 0.85 } }),
    SC808: D(DRUM, 'The TR-808, circuit by circuit: long kicks, congas, claps and hats', 1.6, ['Heat', 'Kiln', 'Terrain'], 'drums house rap electro', {
      'Long kick': { bddecay: 0.9, bdtone: 0.3, hicut: 0.6 }, 'Dry and short': { bddecay: 0.25, snappy: 0.35, ohdecay: 0.2, hicut: 0.7 }, 'Soft tops': { hicut: 0.35, cytone: 0.3 } }),
    Vellum: D(DRUM, 'A snare in four ways: analog, drum-skin model, grains or FM', 0.6, ['Scrawl', 'Halls', 'Drums'], 'drums snare', {
      'Fat backbeat': { engine: 'ANALOG', pitch: 0.25, decay: 0.55, timbre: 0.5 }, 'Brushed': { engine: 'GRAIN', decay: 0.4, color: 0.3 }, 'Cracked': { engine: 'FM', pitch: 0.5, decay: 0.3, timbre: 0.7 } }),
    // ---- voices
    Analog: D(VOICE, 'Classic subtractive synth with seven filter circuits; plays up to eight notes at once', 1, ['StepSeq', 'Ensemble', 'Echoes'], 'bass lead pad acid core', {
      'Rubber bass': { model: 'LADDER', wave: 'SAW', sub: 0.6, cutoff: 0.32, res: 0.35, env: 0.45, decay: 0.4, drive: 0.35 },
      'Acid line': { model: 'ACID', wave: 'SAW', sub: 0, cutoff: 0.35, res: 0.72, env: 0.7, decay: 0.35, accent: 0.8, drive: 0.5 },
      'Warm poly pad': { model: 'JOVE', wave: 'SAW', detune: 0.45, sub: 0.25, cutoff: 0.5, res: 0.12, env: 0.2, decay: 0.9, drive: 0.1, voices: '6' },
      'Hollow pluck': { model: 'SEM', wave: 'PULSE', cutoff: 0.42, res: 0.25, env: 0.5, decay: 0.28, sub: 0.15 },
      'Dirty lead': { model: 'SCREAM', wave: 'SAW', detune: 0.3, cutoff: 0.58, res: 0.4, env: 0.35, decay: 0.55, drive: 0.7, glide: 0.25 } }),
    Titan: D(VOICE, 'Two wavetables and a wobble: made for big, moving bass', 1.6, ['StepSeq', 'Heat', 'Pump'], 'bass dubstep heavy', {
      'Talking wobble': { t1: 'YOI', p1: 0.5, flt: 'LP24', cut: 0.45, res: 0.35, wcut: 0.6, wrate: '1/8', wshape: 'SINE', drive: 0.4 },
      'Steady sub': { sub: 0.9, uni: 0, mix2: 0, cut: 0.28, res: 0.05, wcut: 0, wpos: 0, drive: 0.15 }, 'Wide growl': { t1: 'GROWL', t2: 'SUPER', uni: 0.7, mix2: 0.45, cut: 0.6, wcut: 0.35, drive: 0.6 } }),
    Chip: D(VOICE, 'Old game console sounds with built-in arpeggios', 0.6, ['StepSeq', 'Cassette', 'Entropy'], 'lofi arp game', {
      'Round square': { wave: 'P50', arp: 'OFF', vib: 0.15, decay: 0.6, oct: '-1' }, 'Soft triangle': { wave: 'TRI', arp: 'OFF', vib: 0.1, decay: 0.7 }, 'Quick chord': { wave: 'P25', arp: 'MIN', decay: 0.5, oct: '-1' } }),
    Bodies: D(VOICE, 'Models of struck and plucked things: strings, drums, wooden bars, tubes', 1.2, ['Marbles', 'Halls', 'Entropy'], 'plucked acoustic ambient', {
      'Nylon string': { model: 'STRING', bright: 0.35, decay: 0.55, damp: 0.4 }, 'Wooden bar': { model: 'MARIMBA', bright: 0.3, decay: 0.35, damp: 0.5, oct: '-1' }, 'Low tube': { model: 'TUBE', bright: 0.3, decay: 0.6, oct: '-1' }, 'Hand drum': { model: 'MEMBRANE', bright: 0.35, decay: 0.4, oct: '-1' } }),
    Reel: D(VOICE, 'Tape-replay keyboard: strings, cello, flute, choir, brass and organ', 1, ['Comper', 'Halls', 'Phaser'], 'pad strings ambient lofi', {
      'Worn strings': { tape: 'STRINGS', wow: 0.45, flut: 0.35, age: 0.6, tone: 0.45 }, 'Close cello': { tape: 'CELLO', wow: 0.2, age: 0.25, oct: '-1' }, 'Far choir': { tape: 'CHOIR', wow: 0.35, age: 0.5, tone: 0.3, att: 0.7 } }),
    Sampler: D(VOICE, 'Plays recorded instruments, breaks, vocals and textures across the keys', 1, ['Comper', 'StepSeq', 'Cassette'], 'samples keys breaks', {
      'Clean': { drive: 0, dust: 0, tone: 0.9, att: 0 }, 'Old sampler': { drive: 0.35, dust: 0.5, tone: 0.5 }, 'Backwards and soft': { rev: 'ON', att: 0.6, rel: 0.7, tone: 0.45 } }),
    Tableau: D(VOICE, 'A small West Coast instrument that plays itself: a pulser steps five stages of pitch and timbre through FM, a wavefolder and a low-pass gate', 0.9, ['Halls', 'Echoes', 'Dusk'], 'west coast buchla generative pluck', {
      'Slow wood': { pulser: 'CLOCK', rate: '1/2', index: 0.15, timbre: 0.2, dec: 0.6 }, 'Busy pluck': { pulser: 'CLOCK', rate: '1/8', index: 0.3, timbre: 0.35, dec: 0.25 }, 'Played from keys': { pulser: 'ONCE', mutate: 0 } }),
    Helix: D(VOICE, 'West Coast voice: one oscillator bends another, then a wavefolder', 1.2, ['StepSeq', 'LPG', 'Echoes'], 'lead pluck experimental', {
      'Woody pluck': { env: 'PLUCK', fm: 0.2, timbre: 0.25, tone: 0.45, decay: 0.3 }, 'Slow drone': { env: 'DRONE', fm: 0.3, timbre: 0.35, tone: 0.3, oct: '-1' }, 'Snarl': { env: 'GATE', fm: 0.6, timbre: 0.6, sym: 0.7, tone: 0.55, oct: '-1' } }),
    Facet: D(VOICE, 'Four-operator FM kept to whole-number ratios, so it is warm rather than metallic', 1.5, ['StepSeq', 'Comper', 'Ensemble'], 'bass pluck brass keys', {
      'Solid bass': { patch: 'BASS', oct: '-1', bright: 0.4 }, 'Soft brass': { patch: 'BRASS', atk: 0.4, bright: 0.45, rel: 0.5 }, 'Drawbars': { patch: 'ORGAN', bright: 0.4, sus: 0.9 } }),
    Fathom: D(VOICE, 'Four-track FM groovebox with a screen: every step can hold its own sound', 2.2, ['Brick', 'Dusk', 'Phaser'], 'fm groovebox techno electro ambient bass keys', {
      'Keys and bass': { kit: 'KEYS + BASS', bright: 0.45 }, 'Slow pads': { kit: 'AMBIENT', bright: 0.35, dtime: '1/4.', dfb: 0.6, rsize: 0.8 }, 'Electro': { kit: 'ELECTRO', bright: 0.6, drive: 0.3 } }),
    Knuckle: D(VOICE, 'Analog percussion synth: eight steps of pitch and velocity that bend as they land', 0.7, ['Heat', 'Halls', 'Brick'], 'percussion techno analog drums', {
      'Low thud': { f1: 0.15, f2: 0.2, e1: 0.75, pdec: 0.3, cut: 0.35, adec: 0.4 }, 'Metal shop': { fm: 0.5, noise: 0.3, cut: 0.6, res: 0.4, adec: 0.35, drive: 0.5 }, 'Rubber line': { fm: 0.1, noise: 0, cut: 0.45, res: 0.45, adec: 0.5 } }),
    Totentanz: D(VOICE, 'Riot machine from a Cyberpunk club: kick, down-tuned riff, scrap metal and a growling throat over one PA', 1.3, ['Drums', 'Halls', 'Titan'], 'industrial techno metal noise cyberpunk maelstrom club drums bass guitar', {
      'Main floor': { groove: 'PIT', danc: '4', riot: 0.35, gain: 0.6, pa: 0.45, conc: 0.3 }, 'Three in the morning': { groove: 'CRAWL', danc: '4', kd: 0.7, rum: 0.7, gain: 0.8, size: 0.85, cab: 0.55, conc: 0.55 }, 'Just the kick': { groove: 'PIT', danc: '1', rum: 0.65, kd: 0.6, pa: 0.5, conc: 0.4 }, 'Machine shop': { groove: 'MACHINE', danc: '3', st: 0.35, sd: 0.75, riot: 0.6, palm: 0.8 } }),
    Undertow: D(VOICE, 'Two oscillators and their subharmonics, played by four rhythms of different lengths', 1, ['Halls', 'Ensemble', 'Kiln'], 'polyrhythm bass drone generative analog', {
      'Three against four': { r1: '3', r2: '4', r3: '5', cut: 0.45, adec: 0.45 }, 'Low organ': { wave: 'SQUARE', oct: '-1', cut: 0.35, aatk: 0.4, adec: 0.75 }, 'Slow machine': { r1: '8', r2: '6', r3: '16', adec: 0.7, rev: 0.4 } }),
    Murmur: D(VOICE, 'Eight drone voices that press on each other in pairs, through a double delay', 1.6, ['Kiln', 'Halls', 'Orbit'], 'drone ambient noise experimental organism', {
      'Breathing chord': { play: 'SONG', h1: 0.45, h2: 0.3, tone: 0.5, dist: 0.1 }, 'Dark weather': { h1: 0.6, h2: 0.4, m1: 0.5, m2: 0.45, tone: 0.4, dist: 0.45, dfb: 0.6 }, 'Slow tide': { h1: 0.5, h2: 0.2, fa: 0.1, fb: 0.15, dt1: 0.8, dt2: 0.9, dmix: 0.5 } }),
    Oddling: D(VOICE, 'Digital oscillator with twelve characters, a warm filter, a cycling envelope and a matrix', 1, ['StepSeq', 'Phaser', 'Dusk'], 'lead bass digital experimental hybrid', {
      'Talking bass': { type: 'FORMANT', oct: '-1', cut: 0.45, dec: 0.4 }, 'Wide pad': { type: 'SUPER', atk: 0.6, dec: 0.7, sus: 0.8, cut: 0.5, cho: 0.5 }, 'Plucked': { type: 'KARPLUS', wave: 0.35, timb: 0.3, cut: 0.6 } }),
    Marrow: D(VOICE, 'Eight-voice polysynth that morphs through wave lists and bends them with mutants', 1.8, ['Comper', 'Ensemble', 'Petri'], 'pad chords lead wavetable poly', {
      'Voices in fog': { set: 'VOX', atk: 0.6, sus: 0.8, rel: 0.65, cut: 0.5, rev: 0.4 }, 'Reed organ': { set: 'REEDS', mt1: 'WAVESTACK', cut: 0.6, sus: 0.9 }, 'Hard bass': { set: 'GRIT', mt1: 'OSC SYNC', oct: '-1', cut: 0.45, warm: 0.5 } }),
    Satchel: D(VOICE, 'Pocket studio: eight synth engines, toys that play themselves and a four-track tape', 1.1, ['Cassette', 'Dusk', 'Drums'], 'lofi melody toy tape pop', {
      'Tumbling strings': { eng: 'STRING', toy: 'TOMBOLA', spin: 0.3, fx: 'SPRING', mix: 0.35 }, 'Little tune': { eng: 'PULSE', toy: 'ENDLESS', trate: '1/8', fx: 'DELAY' }, 'Half-speed tape': { eng: 'SWARM', tape: '×0.5', fx: 'PHONE', mix: 0.3 } }),
    Bittern: D(VOICE, 'Two reed voices that play phrases to each other: breath, flutter, rattle and growl', 0.9, ['Halls', 'Dusk', 'Ensemble'], 'woodwind melody ambient experimental', {
      'Quiet marsh': { busy: 0.3, swell: 0.7, bite: 0.15, rattle: 0.05, answer: 'ECHO' }, 'Two arguing': { busy: 0.7, bite: 0.6, rattle: 0.3, growl: 0.35, answer: 'ARGUE' }, 'One thick reed': { bind: 'ON', growl: 0.3, swell: 0.4 } }),
    Mantle: D(VOICE, 'A slow drone of several detuned voices that follows the chords', 1.2, ['Dial', 'Halls', 'Kiln'], 'drone ambient pad', {
      'Low bed': { voicing: 'OPEN', oct: '2', color: 0.3, beat: 0.35, tone: 0.3, air: 0.1, sub: 0.5 }, 'Breathing chord': { voicing: 'NINTH', oct: '3', breath: 0.7, drift: 0.4, tone: 0.5, spread: 0.8 } }),
    Chameleon: D(VOICE, 'Eight synth engines in one voice, all shaped by the same three knobs', 1.1, ['StepSeq', 'Weave', 'Phaser'], 'lead chord versatile', {
      'Wide saws': { engine: 'SUPER', harm: 0.4, timbre: 0.45, env: 'GATE', tone: 0.6 }, 'Vowel lead': { engine: 'FORMANT', harm: 0.4, timbre: 0.5, morph: 0.4, env: 'GATE', tone: 0.5 }, 'Folded pluck': { engine: 'FOLD', timbre: 0.35, env: 'PLUCK', decay: 0.35, tone: 0.45 } }),
    Cubit: D(VOICE, 'A cube of 512 small 8-bit waves to move through', 0.8, ['StepSeq', 'Cassette', 'Orbit'], 'lofi digital lead', { 'Grainy bass': { mode: 'VOICE', sub: 0.6, tone: 0.3, oct: '-1', decay: 0.4 }, 'Slow scan': { mode: 'SLOW', rate: '1/2' } }),
    Tangle: D(VOICE, 'Two oscillators and a shift register feeding each other: controlled chaos', 1, ['Kiln', 'Halls', 'Echoes'], 'noise drone experimental', { 'Low rumble': { f1: 0.25, f2: 0.35, r1: 0.4, r2: 0.3, cut: 0.35, res: 0.3 }, 'Chatter': { f1: 0.5, f2: 0.6, r1: 0.6, r2: 0.6, cut: 0.5, res: 0.35 } }),
    Geiger: D(VOICE, 'Radioactive decay: random clicks that also work as triggers', 0.3, ['Bodies', 'Slope', 'Halls'], 'noise random texture'),
    // ---- filters
    VCFQ: D(FILT, 'Clean multimode filter with a resonance that can ring', 0.4, ['Slope', 'Orbit'], 'filter', { 'Warm low-pass': { mode: 'LP', freq: 0.5, q: 0.2 }, 'Thin it out': { mode: 'HP', freq: 0.4, q: 0.1 } }),
    Twin: D(FILT, 'Two filters side by side for stereo sweeps', 0.8, ['Drums', 'Analog', 'Orbit'], 'filter stereo movement', { 'Slow stereo sweep': { mode: 'LP', cutoff: 0.55, spread: 0.6, motion: 0.4, rate: 0.2, res: 0.3 }, 'Band focus': { mode: 'BP', cutoff: 0.5, res: 0.35, spread: 0.3, mix: 0.7 } }),
    Sieve: D(FILT, 'A stereo wavetable filter: its whole shape is a frame in a table of vowels, harmonics or hollow bodies, and Position scans them', 0.9, ['Drums', 'Sampler', 'Helix'], 'filter formant vowel wavetable movement', {
      'Talking drums': { table: 'VOICE', pos: 0.3, focus: 0.45, react: 0.6, mix: 0.75 }, 'Slow vowels': { table: 'VOICE', scan: 'ON', rate: 0.15, depth: 0.7, twin: 0.35 }, 'Harmonic comb in key': { table: 'HARMONIC', focus: 0.55, body: 0.2, mix: 0.7 }, 'Hollow box': { table: 'WOOD', pos: 0.15, focus: 0.35, body: 0.4 } }),
    Molt: D(FILT, 'Stereo filter that moves by itself: a follower and an LFO sweep it, or the drums chop it', 0.9, ['Mantle', 'Comper', 'Drums'], 'filter movement sidechain dub', {
      'Breathing': { mode: 'ENV', sweep: 0.3, rel: 0.4, ldepth: 0.1 }, 'Stereo sweep': { mode: 'ENV', sweep: 0.7, ldepth: 0.35, stereo: 'INVERT', lshape: 'TRI' }, 'Chopped': { mode: 'GATE', sweep: 0.6, rel: 0.3 } }),
    Kiln: D(FILT, 'Warm low-pass that saturates inside each stage', 0.8, ['Analog', 'Facet', 'SC808'], 'filter warm', { 'Gentle warmth': { slope: '12dB', cut: 0.7, res: 0.1, heat: 0.4, mix: 1 }, 'Heavy and dark': { slope: '24dB', cut: 0.42, res: 0.3, heat: 0.7, body: 'ON' } }),
    Strata: D(FILT, 'Four filters stacked across the spectrum, scanned or stepped in time', 0.9, ['Mantle', 'Drums', 'Climb'], 'filter movement', { 'Slow scan': { route: 'PARALLEL', type: 'BP', spread: 0.5, res: 0.25, motion: '4', depth: 0.5, mix: 0.7 } }),
    Treadle: D(FILT, 'A filter pumped by a rhythm pattern, or by the kick', 0.6, ['Mantle', 'Reel', 'Drums'], 'filter rhythm pump', { 'Eighth-note pump': { mode: 'FILTER', type: 'LP', base: 0.3, depth: 0.6, attack: 0.1, decay: 0.4, mix: 1 } }),
    Vowel: D(FILT, 'Makes any sound talk by moving between vowels', 0.5, ['Titan', 'Orbit'], 'filter voice', { 'Soft ah': { vowel: 0, res: 0.35, drive: 0.2, mix: 0.6 }, 'Talking bass': { vowel: 0.5, res: 0.6, drive: 0.5, mix: 0.85, shift: 0.4 } }),
    // ---- effects
    Petri: D(FX_, 'Granular looper that grows clouds, patterns and glitches from what you play', 1.6, ['Marrow', 'Reel', 'Oddling'], 'granular ambient glitch looper', {
      'Slow cloud': { algo: 'HAZE', act: 0.5, space: 0.6, room: 'AMBIENT', mix: 0.5 }, 'Little machines': { algo: 'SEQ', act: 0.6, time: '1/8', mix: 0.45 }, 'Stutter': { algo: 'INTERRUPT', act: 0.55, mix: 0.6 } }),
    Dusk: D(FX_, 'Reverb, delay and micro-looper on one slow clock you can drop', 1, ['Fathom', 'Reel', 'Satchel'], 'ambient lofi reverb looper', {
      'Worn halo': { wmode: 'REVERB', clk: '16k', mix: 0.45, tone: 0.5 }, 'Slipping': { wmode: 'SLIP', wtime: 0.6, clk: '24k', mix: 0.5 }, 'Stretched': { lmode: 'STRETCH', lon: 'LOOP', llev: 0.6, clk: '12k' } }),
    Smudge: D(FX_, 'Two performance effects in a row, and pads that grab the bars you just heard', 1, ['Brick', 'Drums', 'Sampler'], 'lofi rap performance sampler', {
      'Old record': { a: 'VINYL SIM', a1: 0.45, b: 'COMPRESSOR', b1: 0.4, mix: 0.8 }, 'Tape and echo': { a: 'CASSETTE', a1: 0.4, b: 'TAPE ECHO', b1: 0.45, mix: 0.7 }, 'Chopped': { a: 'FILTER+DRV', a1: 0.5, b: 'SLICER', b1: 0.5, mix: 0.7 } }),
    Halls: D(FX_, 'Reverb with eight spaces from a small room to a cathedral, plus shimmer', 2, ['Reel', 'Bodies', 'Mantle'], 'reverb space ambient', {
      'Small room': { type: 'ROOM', mix: 0.25, decay: 0.3, damp: 0.5 }, 'Wide plate': { type: 'PLATE', mix: 0.3, decay: 0.5, damp: 0.4, width: 0.8 }, 'Slow bloom': { type: 'BLOOM', mix: 0.5, decay: 0.8, damp: 0.6, tone: 0.45, locut: 0.4 }, 'Gated': { type: 'GATED', mix: 0.4, decay: 0.35 } }),
    Echoes: D(FX_, 'Delay: tape, digital, ping-pong, multi-tap or a cloud', 1, ['Analog', 'Weave', 'Helix'], 'delay space dub', {
      'Dub tape': { mode: 'TAPE', mix: 0.4, fb: 0.6, wow: 0.35, drive: 0.4, tone: 0.35, locut: 0.35 }, 'Ping-pong': { mode: 'PINGPONG', mix: 0.3, fb: 0.4, tone: 0.55 }, 'Out of the way': { mode: 'DIGITAL', mix: 0.35, fb: 0.4, duck: 0.7 }, 'Cloud': { mode: 'CLOUD', mix: 0.45, fb: 0.55, tone: 0.45 } }),
    Ensemble: D(FX_, 'Chorus, string ensemble, flanger and vibrato', 0.7, ['Analog', 'Reel', 'Facet'], 'chorus width', { 'Light chorus': { mode: 'CHORUS', mix: 0.4, rate: 0.35, depth: 0.35 }, 'String machine': { mode: 'ENSEMBLE', mix: 0.6, depth: 0.5, width: 0.9 }, 'Slow jet': { mode: 'TZF', mix: 0.5, rate: 0.12, depth: 0.7, fb: 0.65 } }),
    Phaser: D(FX_, 'Four to twelve stage phaser that can follow the playing', 0.7, ['Reel', 'Chameleon', 'Sampler'], 'phaser movement', { 'Slow four-stage': { stages: '4', rate: 0.15, depth: 0.6, mix: 0.5 }, 'Deep twelve': { stages: '12', rate: 0.1, depth: 0.8, regen: 0.5, mix: 0.5 } }),
    Heat: D(FX_, 'Drive in eight flavours, from tape to fuzz to bit crushing', 0.8, ['Drums', 'Titan', 'Analog'], 'distortion loud aggressive', { 'Tape glue': { model: 'TAPE', drive: 0.35, mix: 0.6, tone: 0.45 }, 'Tube push': { model: 'TUBE', drive: 0.55, mix: 0.7, tone: 0.45, level: 0.5 }, 'Wrecked': { model: 'FUZZ', drive: 0.8, mix: 0.8, tone: 0.35, level: 0.4 } }),
    Fold: D(FX_, 'Folds the wave back on itself: from sine to rich harmonics', 0.4, ['Analog', 'Slope', 'Orbit'], 'harmonics west coast', { 'One fold': { fold: 0.35, mix: 0.6 }, 'Many folds': { fold: 0.75, mix: 0.7, sym: 0.6 } }),
    Bode: D(FX_, 'Shifts every frequency by the same amount, for barber-pole and detuned sounds', 1, ['Drums', 'Mantle', 'Echoes'], 'strange detune', { 'Slow drift': { mode: 'STEREO', shift: 0.51, mix: 0.5 }, 'Falling echoes': { mode: 'SINGLE', shift: 0.47, fb: 0.6, dtime: 0.6, mix: 0.45, tone: 0.45 } }),
    Sympathy: D(FX_, 'Tuned strings that ring along with whatever you feed them', 1.4, ['Drums', 'Geiger', 'Sampler'], 'resonance ambient', { 'Strings in the room': { mode: 'STRINGS', mix: 0.35, decay: 0.55, bright: 0.3, damp: 0.5 } }),
    Pump: D(FX_, 'Compressor, multiband punch and sidechain ducking', 0.8, ['Drums', 'Mixer', 'Mantle'], 'loud compression edm', { 'Glue': { glue: 0.4, ott: 0.1, pump: 0, mix: 1 }, 'Quarter-note duck': { pump: 0.7, rate: '1/4', rel: 0.45, glue: 0.2, mix: 1 }, 'Squash': { glue: 0.7, ott: 0.5, pump: 0, mix: 0.8 } }),
    Stutter: D(FX_, 'Repeats, reverses and stops the sound in time', 0.6, ['Drums', 'Sampler', 'Titan'], 'glitch rhythm', { 'Now and then': { type: 'REPEAT', chance: 0.2, size: '1/16' }, 'Tape stops': { type: 'STOP', chance: 0.25 }, 'Everything': { type: 'MIX', chance: 0.55 } }),
    Prism: D(FX_, 'Adds two harmony voices', 1.2, ['Reel', 'Helix', 'Halls'], 'harmony pitch', {}),
    Cassette: D(FX_, 'Cassette wear: wobble, hiss, dropouts and warm saturation', 0.7, ['Sampler', 'Chip', 'Reel'], 'lofi tape', { 'Slightly worn': { age: 0.3, wow: 0.25, flutter: 0.2, hiss: 0.1, drop: 0, mix: 0.8 }, 'Left in the sun': { age: 0.75, wow: 0.6, flutter: 0.45, warp: 0.4, hiss: 0.25, drop: 0.3, mix: 1 } }),
    Horizon: D(FX_, 'A network of delays that swallows sound and turns it into a cloud', 2, ['Mantle', 'Reel', 'Tangle'], 'ambient texture chaos', { 'Gentle cloud': { mix: 0.4, size: 0.5, gravity: 0.6, damp: 0.5, chaos: 0.15, warp: 0.1 } }),
    Grains: D(FX_, 'Chops the last few seconds into grains you can stretch, pitch and freeze', 3, ['Reel', 'Bodies', 'Orbit'], 'granular ambient texture', { 'Smear': { size: 0.75, dens: 0.6, spray: 0.4, mix: 0.5, fb: 0.3 }, 'Dust': { size: 0.15, dens: 0.35, spray: 0.7, mix: 0.45 } }),
    Whetstone: D(FX_, 'A tuned comb resonator with grit: two combs to morph between, roughened before, inside or after the loop', 1.1, ['Sampler', 'Drums', 'Tableau'], 'comb resonator distortion drone texture', {
      'Hollow drone': { ca: 'TUBE', cb: 'CHORD', morph: 0.3, fb: 0.85, damp: 0.6, grit: 'WARM', gamt: 0.15, place: 'INSIDE', mix: 0.5 }, 'Rough strings': { ca: 'STRING', cb: 'PLAIN', fb: 0.8, grit: 'BLOCKS', gamt: 0.35, place: 'INSIDE', leech: 0.75 }, 'Crushed glass': { ca: 'GLASS', cb: 'TUBE', grit: 'CRUSH', gamt: 0.3, place: 'AFTER', damp: 0.65, mix: 0.4 } }),
    Holdfast: D(FX_, 'A two-tap echo whose memory you can hold as a loop and play with notes', 1.1, ['Sampler', 'StepSeq', 'Reel'], 'delay echo looper dub', {
      'Dark dub taps': { route: 'CROSS', mode: 'HARDWARE', roll: 0.3, fa: 0.55, fb: 0.45, mix: 0.4 }, 'Clean pair': { route: 'PARALLEL', mode: 'MODERN', roll: 0.7, fa: 0.3, fb: 0.25 }, 'Held and played': { hold: 'ON', loop: '1 BAR', pads: 0.8 } }),
    Glacier: D(FX_, 'Stretches two seconds into a minute', 3, ['Reel', 'Sampler', 'Mantle'], 'ambient drone texture', { 'Bed under the dry sound': { win: 'SMOOTH', dry: 0.7, level: 0.45, tone: 0.45 } }),
    Spools: D(FX_, 'Six tape loops of different lengths that drift against each other', 2.5, ['Reel', 'Bodies', 'Halls'], 'loop ambient tape', {}),
    Cipher: D(FX_, 'A vocoder: the shape of one sound on the tone of another', 3, ['Sampler', 'Comper', 'Drums'], 'voice robot', { 'Clear': { q: 0.5, react: 0.6, hiss: 0.3, dry: 0.1 } }),
    CDJ: D(FX_, 'Two DJ decks for your own tracks, with sync, scratching, hot cues and effects', 2.5, ['Duet', 'Heat'], 'dj sampler tracks'),
    Duet: D(FX_, 'Listens to your instrument and plays along in your key and tempo', 2, ['Analog', 'Drums'], 'live guitar input'),
    Bounce: D(FX_, 'Four-track loop recorder: record a part, then free the modules that played it', 0.8, ['Mixer', 'Cassette'], 'loop record cpu'),
    // ---- studio gear: each one is a family of machines behind one drop-down (Type)
    Leveler: D(STUDIO, 'Compressor in seven designs: valve opto, FET, vari-mu, diode bridge, bus glue, over-easy and all buttons in', 0.7, ['Preamp', 'Drums', 'ProgramEQ'], 'warm loud compression studio', {
      'Gentle bass': { type: 'Opto cell 2A', thr: 0.5, ratio: 0.4, atk: 0.5, rel: 0.55, warm: 0.5 }, 'Drum room smash': { type: 'All buttons in', thr: 0.3, ratio: 0.9, atk: 0.2, rel: 0.15, warm: 0.6, mix: 0.4 }, 'Mix glue': { type: 'Glue bus G', thr: 0.62, ratio: 0.3, atk: 0.75, rel: 0.3, warm: 0.2 }, 'Slow gold': { type: 'Vari-mu 670', thr: 0.5, ratio: 0.5, atk: 0.4, rel: 0.7, warm: 0.6 } }),
    ProgramEQ: D(STUDIO, 'Tone shaping EQ after seven classic units, with real transformer and valve colour', 0.4, ['Leveler', 'Preamp', 'Titan'], 'warm eq studio', {
      'Bigger bottom': { type: 'Valve program EQ 1A', lf: 0.45, lb: 0.6, lc: 0.35, hb: 0.2 }, 'Lift the middle': { type: 'Valve midrange EQ 5', mf: 0.5, mg: 0.68, mq: 0.4 }, 'Air on top': { type: 'Wide shelves B', hf: 0.85, hb: 0.4 }, 'Darker with the level': { type: 'Class A 73', hc: 0.35, touch: 0.3 } }),
    Preamp: D(STUDIO, 'Input stage in seven designs, from broadcast valves to germanium: warmth, then grit', 0.5, ['Leveler', 'Multitrack', 'Titan'], 'warm drive tube studio', {
      'Just warm': { type: 'Broadcast valve 72', gain: 0.3, iron: 0.5 }, 'Beat group': { type: 'Beat group valve 47', gain: 0.55, iron: 0.5, air: 0.55 }, 'Dying battery': { type: 'Germanium 69', gain: 0.55, starve: 0.75, bias: 0.65 }, 'Cheap recorder': { type: 'Field recorder', gain: 0.6, starve: 0.5, hum: 0.25 } }),
    Transient: D(STUDIO, 'Changes the attack and the tail of a sound: transient designer, gates, expander, de-esser', 0.6, ['Drums', 'Vellum', 'Leveler'], 'punch drums gate studio', {
      'More snap': { type: 'Transient designer', pa: 0.8, ps: 0.4 }, 'All body': { type: 'Transient designer', pa: 0.3, ps: 0.75 }, 'Tight and dry': { type: 'Noise gate 201', thr: 0.55, range: 0.8, hold: 0.4, rel: 0.35 }, 'Tame the top': { type: 'De-esser 902', thr: 0.45, range: 0.45 } }),
    Multitrack: D(STUDIO, 'Tape machine in six designs, from a two-inch master to a cassette four-track and a wire recorder', 0.7, ['Preamp', 'Drums', 'Mixer'], 'warm tape lofi studio', {
      'Two-inch drums': { type: 'Swiss two-inch 800', drive: 0.6, speed: '15', bump: 0.65 }, 'Bedroom demo': { type: 'Four-track cassette', drive: 0.55, wow: 0.35, flut: 0.3, hiss: 0.25 }, 'Mastered to half-inch': { type: 'Mastering half-inch 102', drive: 0.35, speed: '30' }, 'Found recording': { type: 'Wire recorder 48', drive: 0.6, wow: 0.45, flut: 0.45, hiss: 0.35 } }),
    EchoRoom: D(STUDIO, 'Studio reverbs: steel plate, springs, gold foil, a tiled chamber and the first digital one', 1.3, ['Mixer', 'Vellum', 'Reel'], 'reverb space ambient studio', {
      'Vocal plate': { type: 'Steel plate 140', decay: 0.5, pre: 0.2, lowcut: 0.6, mix: 0.3 }, 'Surf drip': { type: 'Surf tank', decay: 0.5, drip: 0.75, mix: 0.4 }, 'Stairwell': { type: 'Tiled chamber', decay: 0.6, damp: 0.5, mix: 0.4 }, 'Long blue night': { type: 'Electronic 250', decay: 0.85, damp: 0.55, mix: 0.5 } }),
    EchoMachine: D(STUDIO, 'Echo units with moving parts: tape loop, magnetic drum, sliding head, oil can, bucket brigade', 0.7, ['Mixer', 'Reel', 'EchoRoom'], 'delay dub tape space studio', {
      'Dub throw': { type: 'Space tape 201', sync: '1/8.', reps: 0.62, bass: 0.35, treb: 0.3, mix: 0.45 }, 'Slapback': { type: 'Sliding head 3', sync: 'FREE', time: 0.12, reps: 0.12, mix: 0.35 }, 'Drum heads': { type: 'Magnetic drum', sync: '1/4', reps: 0.35, mix: 0.4 }, 'Murky oil': { type: 'Oil can', sync: '1/8', reps: 0.5, wow: 0.55, mix: 0.45 } }),
    Rotary: D(STUDIO, 'Rotating speakers: horn and drum with real spin-up, guitar drum, lamp vibe, sirens, fairground', 0.9, ['Reel', 'Comper', 'ValveAmp'], 'chorus vibrato organ soul studio', {
      'Slow chorale': { type: 'Walnut cabinet 122', fast: 'SLOW', drive: 0.35 }, 'Full tremolo': { type: 'Walnut cabinet 122', fast: 'FAST', drive: 0.45 }, 'Lamp swirl': { type: 'Lamp vibe', slow: 0.6, mix: 0.7 }, 'Broken carousel': { type: 'Fairground', slow: 0.4, wide: 0.9 } }),
    ValveAmp: D(STUDIO, 'Guitar and bass amplifiers with speaker, microphone, sag, tremolo and a howl you can tune', 0.7, ['Analog', 'EchoMachine', 'Rotary'], 'distortion guitar rock studio', {
      'Edge of breakup': { type: 'Tweed 59', gain: 0.42, sag: 0.5 }, 'Clean with tremolo': { type: 'Blackface twin', gain: 0.25, trem: 0.55, rate: 0.7, room: 0.35 }, 'Stacked': { type: 'Plexi hundred', gain: 0.65, master: 0.6, treb: 0.42 }, 'Kitchen at night': { type: 'Kitchen radio', gain: 0.4, mix: 0.8 } }),
    Exciter: D(STUDIO, 'Adds harmonics that were not there: shine on top, weight below', 0.7, ['Reel', 'Titan', 'Multitrack'], 'bright bass presence studio', {
      'Quiet shine': { type: 'Aural exciter', amt: 0.25, tune: 0.6 }, 'Weight below': { type: 'Underworld', amt: 0.1, low: 0.55, lowf: 0.45 }, 'Wide air': { type: 'Air lifter', amt: 0.3, wide: 0.4 } }),
    Harmonizer: D(STUDIO, 'Pitch shifters of the seventies and eighties: splicing, widening, crystals and octaves', 0.5, ['Analog', 'EchoRoom', 'Vellum'], 'pitch wide harmony studio', {
      'Wide double': { type: 'Micro pitch', fine: 0.3, mix: 0.45, width: 1 }, 'Snare that falls': { type: 'Splicer 910', semi: 0.44, fb: 0.35, dly: 0.35, mix: 0.4 }, 'Climbing crystals': { type: 'Crystals', semi: 0.75, fb: 0.5, dly: 0.8, tone: 0.5, mix: 0.4 }, 'Octave under': { type: 'Tape octaver', semi: 0.25, mix: 0.4 } }),
    Parametric: D(STUDIO, 'Eight-band parametric EQ you draw on the screen; bands can react to level, follow notes and spin', 0.3, ['Mixer', 'Titan', 'Drums'], 'eq precise studio', {
      'Clear the mud': { type: 'Clean digital', t1: 'LOW CUT', f1: 0.09, t3: 'BELL', f3: 0.38, g3: 0.42, q3: 0.3 }, 'Smile': { type: 'Proportional', t1: 'LOW SHELF', f1: 0.23, g1: 0.58, t5: 'BELL', f5: 0.5, g5: 0.45, t8: 'HIGH SHELF', f8: 0.85, g8: 0.56 }, 'Whirlpool': { type: 'Swarm', t4: 'SWIRL', f4: 0.5, spin: 0.62 } }),
    MeterBridge: D(STUDIO, 'Meters in six designs that also ride the level and turn loudness, bass and treble into voltages', 0.4, ['Mixer', 'Leveler', 'Strata'], 'meter level studio', {
      'Watch the mix': { type: 'Twin needles', ride: 0 }, 'Hold the loudness': { type: 'Loudness nixies', ride: 0.6, goal: 0.6, speed: 0.3 } }),
    // ---- modulation
    Slope: D(MODU, 'One rise and fall: an envelope, a slow wave or a slew', 0.3, ['VCFQ', 'Fold'], 'envelope lfo', { 'Slow wave': { rise: 0.7, fall: 0.7, cycle: 'ON' }, 'Snappy envelope': { rise: 0.02, fall: 0.35, cycle: 'OFF' } }),
    Contour: D(MODU, 'Two rise and fall generators with sums and end-of-stage triggers', 0.4, ['Kiln', 'Helix'], 'envelope lfo', { 'Two slow waves': { cy1: 'ON', cy2: 'ON', r1: 0.75, f1: 0.7, r2: 0.8, f2: 0.72 }, 'Quick envelopes': { cy1: 'OFF', cy2: 'OFF', r1: 0.05, f1: 0.45, r2: 0.1, f2: 0.55 } }),
    Swarm: D(MODU, 'Eight related LFOs from one speed knob', 0.4, ['Mixer', 'Strata', 'Facet'], 'lfo movement', { 'Slow tide': { rate: 0.12, sync: 'FREE', spread: 0.4, phase: 0.6, shape: 'SINE', depth: 0.5 }, 'Bar wave': { sync: '1 BAR', shape: 'TRI', phase: 0.5, depth: 0.5 } }),
    Orbit: D(MODU, 'Four LFOs that can change shape and push each other', 0.4, ['Analog', 'Kiln', 'Halls'], 'lfo movement', { 'Barely moving': { r1: 0.1, r2: 0.13, r3: 0.17, r4: 0.08, xmod: 0.1, sync: 'FREE' }, 'Tangled': { r1: 0.35, r2: 0.5, r3: 0.42, r4: 0.6, xmod: 0.6, sync: 'FREE' } }),
    Performer: D(MODU, 'Two drawn curves that repeat in time with the music', 0.3, ['Titan', 'Twin'], 'curve rhythm movement'),
    Attractor: D(MODU, 'Chaos from physics: slow, never-repeating movement', 0.3, ['Grains', 'Mantle', 'Strata'], 'chaos ambient movement', { 'Weather': { model: 'LORENZ', speed: 0.15, chaos: 0.5, smooth: 0.7, depth: 0.5 }, 'Nervous': { model: 'ROSSLER', speed: 0.6, chaos: 0.7, smooth: 0.2, depth: 0.5 } }),
    Macros: D(MODU, 'Four big knobs that each turn many others, plus a riser button', 0.2, ['Scribe', 'Mixer'], 'performance build'),
    Follower: D(MODU, 'Turns loudness into a control signal: let the drums open a filter', 0.3, ['Drums', 'Kiln', 'Duet'], 'envelope sidechain', { 'Quick': { speed: 0.8, gain: 0.5 }, 'Smooth': { speed: 0.2, gain: 0.5 } }),
    LPG: D(MODU, 'Two low-pass gates: sounds that bloom and die like struck wood', 0.5, ['Marbles', 'Helix', 'Bodies'], 'pluck west coast', { 'Short and woody': { d1: 0.25, d2: 0.25, m1: 'COMBO', m2: 'COMBO' }, 'Long tails': { d1: 0.75, d2: 0.75, m1: 'LP', m2: 'LP' } }),
    Tidemark: D(MODU, 'Reads notes and rhythms off any moving signal: each zone it enters plays a note, fast movement sends pulses', 0.1, ['Almanac', 'Nerve', 'Sampler'], 'gesture rhythm melody generative', {
      'Slow climbing line': { zones: '5', snap: '1/8', pace: 0.2 }, 'Busy reader': { zones: '8', snap: '1/16', pace: 0.7 }, 'Two-mark switch': { zones: '2', space: 0.5, pace: 0 } }),
    Nerve: D(MODU, 'Four related random values with a nervous streak: they move together or apart, and now and then twitch', 0.1, ['Strata', 'Kiln', 'Petri'], 'random movement generative', {
      'Loose family': { spread: 0.3, morph: 0.6, spasm: 0.08 }, 'Four strangers': { spread: 0.9, morph: 0.2, spasm: 0.15 }, 'On edge': { rate: '1/8', spread: 0.5, morph: 0.1, spasm: 0.3 } }),
    Almanac: D(MODU, 'Modulation that takes minutes or hours: slow cycles and a drifting weather, so a set never repeats', 0.05, ['Halls', 'Strata', 'Mantle'], 'slow lfo ambient evolve', {
      'A few minutes': { unit: 'MIN', len: 0.05, shape: 'SINE' }, 'Half an hour': { unit: 'MIN', len: 0.49, shape: 'TRI' }, 'Breathing seconds': { unit: 'SEC', len: 0.25, shape: 'SINE' } }),
    Climb: D(MODU, 'A staircase that takes a step every few bars: a slow build', 0.1, ['Strata', 'Kiln', 'Pump'], 'build slow song'),
    // ---- logic
    Logic: D(LOGIC, 'AND, OR, XOR: combine rhythms into new ones', 0.1, ['Workout', 'Drums'], 'logic rhythm'),
    Compare: D(LOGIC, 'Turns a moving voltage into gates', 0.1, ['Orbit', 'Drums'], 'logic rhythm'),
    Edge: D(LOGIC, 'Finds where a gate starts or ends and sets how long it lasts', 0.1, ['Logic', 'Drums'], 'logic rhythm'),
    Flip: D(LOGIC, 'Switches that remember: every hit turns something on or off', 0.1, ['Count', 'Logic'], 'logic rhythm'),
    Count: D(LOGIC, 'Counts hits: do this every third time', 0.1, ['Flip', 'Drums'], 'logic rhythm'),
    Timing: D(LOGIC, 'Delays, stretches, ratchets or masks a stream of hits', 0.1, ['Drums', 'Workout'], 'logic rhythm'),
    // ---- mixing and utility
    Mixer: D(MIX, 'Eight channels with EQ, compression, pan, mute, solo, groups, aux, echo and plate, in six consoles with two stored mixes', 1, ['Leveler', 'Parametric', 'Monitor'], 'mix core', {
      'Glued and wide': { glue: 0.3, wide: 0.58, drive: 0.15 }, 'Warm valve mix': { type: 'Valve desk 51', drive: 0.35, glue: 0.2, tilt: 0.44 }, 'Dub night': { type: 'Dub desk', dtime: '3/8', dfb: 0.65, dly: 0.6, drive: 0.4 } }),
    Switchyard: D(MIX, 'Four inputs, four outputs and four stored routings: a part can change its path, and its effects, by scene or by song section', 0.2, ['Echoes', 'Halls', 'Phaser'], 'routing performance song', {
      'Dry, wet, both': { follow: 'SONG', glide: 0.25 }, 'Quick cuts': { glide: 0.01 }, 'Slow morphs': { glide: 1.5 } }),
    Lattice: D(MIX, 'Four in, four out, every crossing has a level: blends and feedback', 1.2, ['Echoes', 'Heat', 'Grains'], 'matrix feedback'),
    Toolbox: D(MIX, 'Attenuators, sample and hold, logic and a crossfader in one strip', 0.4, ['Orbit', 'Marbles'], 'utility'),
    Lens: D(MIX, 'A scope: waveform, stereo picture or spectrum', 0.4, ['Fold', 'Tangle'], 'scope'),
    // ---- the workshop's parts, to build a sound from nothing (parts.js). Every one has a drop-down of types
    VCO: D(PART, 'A plain oscillator, the start of any sound: Moog, MS-20, Jupiter, Prophet, 303, Buchla and six more', 0.5, ['LowPass', 'VCA', 'Envelope'], 'oscillator analog bass lead scratch', {
      'Fat bass': { type: 'LADDER 70 · after Moog', wave: 0.6667, oct: '-1', sub: 0.5, color: 0.4 }, 'Seven saws': { type: 'SWARM 96 · after JP-8000', wave: 0.6667, color: 0.45, voices: '4' }, 'Moving pulse': { type: 'DCO 82 · after Juno-106', wave: 1, color: 0.6, sub: 0.35, voices: '4' } }),
    Wavetable: D(PART, 'Scans 24 wavetables and bends them the way NI Massive does: Spectrum, Bend, Formant and nine more', 0.7, ['MultiFilter', 'Envelope', 'StepMod'], 'oscillator digital bass scratch', {
      'Growl': { table: 'GROWL', type: 'BEND +/- · both ways', pos: 0.4, amt: 0.6, uni: '3', det: 0.2 }, 'Talking': { table: 'VOWELS', type: 'FORMANT · tone moves, pitch stays', pos: 0.3, amt: 0.3 }, 'Wide saws': { table: 'SAW→SQUARE', type: 'SPECTRUM · harmonics off the top', pos: 0, amt: 1, uni: '7', det: 0.35, width: 1 } }),
    Additive: D(PART, 'Thirty-two sine partials: organ, choir, endless climb, clouds', 0.9, ['VCA', 'Dimension', 'Halls'], 'oscillator pad ambient organ scratch', {
      'Drawbars': { type: 'DRAWBAR · tonewheel organ', center: 0.25, spread: 0.5, voices: '4' }, 'Choir': { type: 'VOICE · moving formants', center: 0.3, spread: 0.4, drift: 0.5, voices: '4' }, 'Endless climb': { type: 'ENDLESS · Shepard climb', center: 0.4, stretch: 0.7 } }),
    Operator: D(PART, 'FM and bent phases: DX pairs and stacks, Casio CZ, VOSIM, formants', 0.5, ['Envelope', 'VCA', 'Dimension'], 'oscillator fm digital scratch', {
      'Hollow wood': { type: 'PAIR · two operators', idx: 0.35, ratio: 0.2 }, 'Resonant sweep': { type: 'CZ RESONANT · a filter that is not', idx: 0.5, warp: 0.5 }, 'Little voice': { type: 'VOSIM · vocal pulses', idx: 0.4, warp: 0.6 } }),
    StrangeOsc: D(PART, 'Oscillators nobody designed: planets, weather, a slow string, living cells, one line of code', 0.6, ['LowPass', 'VCA', 'Comb'], 'oscillator chaos noise experimental scratch', {
      'Slow string': { type: 'SCANNED · a slow string', order: 0.3, speed: 0.4 }, 'Xenakis': { type: 'GENDY · after Xenakis', order: 0.5, bend: 0.4 }, 'Broken code': { type: 'BYTEBEAT · one line of code', order: 0.45, bend: 0.3 } }),
    Noise: D(PART, 'Twelve noises: colours, vinyl, wind, rain, radio, a console\'s shift register', 0.5, ['LowPass', 'VCA', 'Resonator'], 'noise texture ambient percussion scratch', {
      'Vinyl': { type: 'VINYL · dust and hum', dens: 0.4, move: 0.3 }, 'Wind outside': { type: 'WIND · round the house', dens: 0.4, move: 0.7 }, 'Snare wash': { type: 'PINK · equal octaves', decay: 0.4, color: 0.65 } }),
    Undertone: D(PART, 'Divides a note into four lower ones, like the Trautonium', 0.7, ['LowPass', 'VCA', 'Envelope'], 'oscillator drone bass dark scratch', {
      'Dark chord': { type: 'TRAUTONIUM · four saws', d1: '÷2', d2: '÷3', d3: '÷4', d4: '÷5', tone: 0.6 }, 'The Birds': { type: 'MIXTUR · sharp pulses', d1: '÷3', d2: '÷5', d3: '÷7', d4: '÷9', shape: 0.6 } }),
    Resonator: D(PART, 'Strings, tubes, skins, wood and sheets that answer when struck, or when a sound is sent in', 0.8, ['Noise', 'Halls', 'Dimension'], 'physical string percussion pluck scratch', {
      'Nylon': { type: 'STRING · nylon', decay: 0.6, mallet: 0.3, damp: 0.45 }, 'Log drum': { type: 'WOOD · a bar', oct: '-1', mallet: 0.2, decay: 0.5 }, 'Deep skin': { type: 'SKIN · a drum', oct: '-2', struct: 0.5, decay: 0.5 } }),
    LowPass: D(PART, 'Low-pass filter in thirteen circuits: Moog, 303, MS-20, Jupiter, Prophet, Polivoks, vactrol', 0.6, ['VCO', 'Envelope', 'VCA'], 'filter analog acid scratch', {
      'Squelch': { type: 'SILVER 82 · after TB-303', cut: 0.35, res: 0.8, env: 0.85, chr: 0.6 }, 'Scream': { type: 'PATCH 78 · after Korg MS-20', cut: 0.5, res: 0.8, drive: 0.5, chr: 0.6 }, 'Warm': { type: 'LADDER 70 · after Moog 904A', cut: 0.45, res: 0.2, drive: 0.35, chr: 0.6 } }),
    HighPass: D(PART, 'High-pass filter in ten circuits, with a follower that makes room for the kick', 0.5, ['Mixer', 'Noise', 'Feedback'], 'filter dub scratch', {
      'Dub throw': { type: 'BIG KNOB · dub desk', cut: 0.5, chr: 0.6 }, 'Under the kick': { type: 'JOVE 81 · after Jupiter-8', cut: 0.15, duck: 0.8 }, 'Thin air': { type: 'CLIFF · 48 dB', cut: 0.6 } }),
    MultiFilter: D(PART, 'Sixteen shapes: every NI Massive filter, the Xpander\'s fifteen modes, vowels, twin peaks', 0.6, ['Wavetable', 'StepMod', 'Envelope'], 'filter scratch', {
      'Scream': { type: 'SCREAM · feedback inside', cut: 0.45, res: 0.6, wid: 0.5 }, 'Mouth': { type: 'VOWEL · a mouth', wid: 0.3, res: 0.4 }, 'Double notch sweep': { type: 'DOUBLE NOTCH · two holes', cut: 0.5, wid: 0.5 } }),
    Comb: D(PART, 'Echoes so short they make a pitch: combs, plucked string, flanger, barber pole', 0.7, ['Noise', 'VCO', 'Halls'], 'filter comb flanger string scratch', {
      'Plucked': { type: 'STRING · after Karplus', fb: 0.97, damp: 0.4, mix: 1 }, 'For ever up': { type: 'BARBER · for ever', chr: 0.1, fb: 0.85 }, 'Tape flange': { type: 'FLANGE · two reels', rate: 0.2, depth: 0.6, fb: 0.7 } }),
    FilterBank: D(PART, 'Twelve bands whose levels you draw, placed after Moog, Buchla, Serge or a throat', 1, ['Noise', 'VCO', 'LFO'], 'filter bank vocal formant scratch', {
      'Telephone': { type: 'FIXED 914 · after Moog', b0: 0, b1: 0, b2: 0, b3: 0.3, b4: 0.9, b5: 1, b6: 1, b7: 0.8, b8: 0.4, b9: 0, b10: 0, b11: 0 }, 'Walking window': { type: 'SPECTRAL · after Buchla 296', focus: 0.7, motion: 0.4 } }),
    VCA: D(PART, 'Turns the volume with a voltage: Moog, Curtis, vactrol, tube, and stranger amplifiers', 0.4, ['Envelope', 'LowPass', 'VCO'], 'amplifier dynamics scratch', {
      'Plucky gate': { type: 'VACTROL · low-pass gate', att: 0, rel: 0.45, chr: 0.5 }, 'Slow bow': { type: 'SWELL · a slow bow', chr: 0.5 }, 'Tremolo': { trem: 0.6, rate: 0.65 } }),
    Shaper: D(PART, 'Bends the wave: Buchla and Serge folders, tubes, fuzz, and Massive\'s insert effects', 0.6, ['VCO', 'VCA', 'LFO'], 'distortion fold bitcrush scratch', {
      'West coast': { type: 'EASEL 259 · after Buchla', fold: 0.5, lean: 0.6 }, 'Old sampler': { type: 'SAMPLE HOLD · Massive insert', fold: 0.45 }, 'Warm push': { type: 'SOFT · tape and tubes', fold: 0.3, chr: 0.3, tone: 0.8 } }),
    RingMod: D(PART, 'Two sounds make a third: ring, diodes, xor, frequency shift', 0.6, ['VCO', 'Operator', 'Halls'], 'ring shifter metallic scratch', {
      'Slow shift': { type: 'SHIFT · after Bode 1630', hz: 0.56, fb: 0.4, mix: 0.6 }, 'Robot': { type: 'DIODES · after the BBC', ratio: 0.3, amt: 0.8 } }),
    Dimension: D(PART, 'Makes a plain sound wide: Dimension D, Massive\'s expander, Juno chorus, string ensemble', 0.7, ['VCO', 'Additive', 'Mixer'], 'chorus stereo wide scratch', {
      'Button 3': { type: 'DIMENSION 79 · after Roland', mode: '3', amt: 0.8 }, 'String machine': { type: 'ENSEMBLE 75 · string machine', amt: 0.8, depth: 0.5 }, 'Double wall': { type: 'EXPANDER · after NI Massive', amt: 0.6 } }),
    Feedback: D(PART, 'A feedback loop that cannot run away: put your own effects inside it', 0.6, ['LowPass', 'Shaper', 'Halls'], 'feedback delay dub scratch', {
      'Dub tape': { type: 'TAPE · darker each time', sync: '3/16', amt: 0.65, hi: 0.5 }, 'Singing wire': { type: 'OSC · sings', time: 0.3, amt: 0.8 }, 'Hold it': { type: 'FREEZE · for ever', time: 0.8, chr: 0.5 } }),
    Envelope: D(PART, 'A shape for every note, from a Moog contour to a bouncing ball', 0.3, ['VCA', 'LowPass', 'Shaper'], 'envelope modulation scratch', {
      'Pluck': { type: 'CONTOUR 911 · after Moog', a: 0, d: 0.42, s: 0, r: 0.4 }, 'Slow pad': { type: 'SWELL · slow at both ends', a: 0.7, d: 0.6, s: 0.8, r: 0.75 }, 'Bouncing': { type: 'BOUNCE · a falling ball', d: 0.65, chr: 0.7 } }),
    LFO: D(PART, 'Moves things slowly: classic waves, chaos, a real pendulum, a heartbeat, a breath', 0.2, ['LowPass', 'Wavetable', 'Dimension'], 'lfo modulation scratch', {
      'Half-bar wobble': { type: 'WOBBLE · for basses', sync: '1/2' }, 'Weather': { type: 'CHAOS · weather', rate: 0.4 }, 'Asleep': { type: 'BREATH · in, hold, out, wait', rate: 0.35 } }),
    StepMod: D(PART, 'Sixteen steps of movement to draw, like Massive\'s Stepper and Performer', 0.2, ['MultiFilter', 'Wavetable', 'VCA'], 'sequencer modulation rhythm scratch', {
      'Pumping eighths': { type: 'PLUCKS · each falls away', rate: '1/8', chr: 0.4 }, 'Sliding': { type: 'GLIDE · one line', rate: '1/4' }, 'Three against four': { len: '3', rate: '1/16', glide: 0.2 } }),
    SampleHold: D(PART, 'Catches a voltage at every clock: random, canons, a memory that forgets', 0.2, ['PitchCV', 'LowPass', 'Noise'], 'random modulation generative scratch', {
      'Computer room': { type: 'CLASSIC · catch and keep', rate: 0.65, range: 0.7 }, 'Loop that forgets': { type: 'MEMORY · slowly forgets', chr: 0.3, scale: 'PENTATONIC' }, 'Slow cloud': { type: 'FLUCTUATING · after Buchla 266', rate: 0.35 } }),
    PitchCV: D(PART, 'Turns notes into voltages with glide, vibrato, spring or a drunken hand', 0.2, ['VCO', 'Resonator', 'Undertone'], 'glide portamento utility scratch', {
      'Slide': { type: 'SLIDE · after TB-303', glide: 0.4 }, 'Springy': { type: 'SPRING · swings past', glide: 0.45, chr: 0.7 }, 'Falling in': { type: 'DIVE · into place', glide: 0.4, chr: 0.8 } }),
    Vector: D(PART, 'Mixes four sounds with one dot you can drag, or let orbit', 0.7, ['VCO', 'Wavetable', 'Additive'], 'mixer crossfade vector scratch', {
      'Slow orbit': { type: 'JOYSTICK · after Prophet VS', orbit: 0.7, rate: 0.25 }, 'Taking turns': { type: 'SWITCH · with every clock', chr: 0.6 } }),
    Tape: D(MIX, 'The timeline’s audio clips come out here', 0.3, ['Mixer'], 'clips')
  };
  const CORE = { Clock: D(SEQ, 'The master tempo', 0.1, ['StepSeq'], 'core'), Monitor: D(MIX, 'The speakers, with a scope and a spectrum', 0.3, ['Mixer'], 'core') };
  const get = kind => KINDS[kind] || CORE[kind] || null;
  const cost = kind => get(kind)?.cost ?? 0.5;
  const kindsIn = cat => Object.keys(KINDS).filter(k => KINDS[k].cat === cat);
  const names = m => Object.keys(get(m.kind)?.presets || {});
  // the knob position a preset value means on this module (null when the knob or switch position does not exist)
  const normFor = (p, v) => !p ? null : typeof v === 'string' ? p.normOf(v) : DSP.clamp(v);
  // set every knob a preset names; locked knobs stay put. Returns how many knobs changed.
  function applyPreset(m, preset) {
    let n = 0;
    for (const k of m.paramOrder) { if (!(k in preset)) continue; const p = m.params[k], v = normFor(p, preset[k]); if (v == null || p.locked) continue; if (Math.abs(v - p.n) > 1e-6) n++; p.setNorm(v); }
    return n;
  }
  // everything on the panel except its level, so a preset never makes a module jump out of the mix
  const read = m => Object.fromEntries(m.paramOrder.filter(k => k !== 'level').map(k => [k, m.params[k].steps ? String(m.params[k].choice) : +m.params[k].n.toFixed(4)]));
  // the kinds that suit some words ("dark ambient pad"), best first: the AI and the browser's search share this
  function match(text) {
    const ws = String(text).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1); if (!ws.length) return [];
    const out = [];
    for (const [k, d] of Object.entries(KINDS)) {
      const nm = (k + ' ' + (Mods.TYPES[k]?.label || '')).toLowerCase(), ds = d.desc.toLowerCase(), cat = d.cat.toLowerCase(); let s = 0, all = true;
      for (const w of ws) { const x = (nm.startsWith(w) ? 8 : 0) + (nm.includes(w) ? 4 : 0) + (d.tags.some(t => t.startsWith(w)) ? 3 : 0) + (cat.includes(w) ? 2 : 0) + (ds.includes(w) ? 1 : 0); if (!x) all = false; s += x; }
      if (s) out.push({ kind: k, s: s + (all ? 20 : 0), all });
    }
    return out.sort((a, b) => b.s - a.s);
  }
  return { CATS, KINDS, get, cost, kindsIn, names, applyPreset, read, normFor, match };
})();
