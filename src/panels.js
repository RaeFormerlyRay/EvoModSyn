// panels.js: the faceplate every module wears. One line each: panel colour, ink, accent, the drawing printed on it and
// the lettering of its name. tools/make_faceplates.js paints the pictures in assets/panels from this same table, so the
// labels the app prints on top always match the plate underneath.
'use strict';
const Panels = (() => {
  const FONTS = {
    block: '400 15px "Archivo Black"', slab: '400 17px "Alfa Slab One"', script: '400 20px "Lobster"', wide: '400 13px "Michroma"', round: '400 17px "Righteous"', roman: '700 14px "Cinzel"', neon: '400 18px "Monoton"', fist: '400 15px "Bowlby One"',
    pixel: '400 24px "VT323"', stencil: '400 16px "Black Ops One"', deco: '400 18px "Limelight"', type: '700 15px "Special Elite"', cond: '600 21px "Barlow Condensed"', gothic: '400 23px "Pirata One"'
  };
  // key: [panel, ink, accent, drawing, lettering, finish]   finish: p = powder coat (default), m = brushed metal
  const F = {
    clock: ['#d3d5d7', '#15161a', '#d2371f', 'rule', 'block', 'm'], seq: ['#cfc8b4', '#1b1a17', '#c8452a', 'skyline', 'cond'], ent: ['#2b2047', '#ece4ff', '#b08cff', 'static', 'wide'], drums: ['#de8a1f', '#1b1208', '#1b1208', 'drumhead', 'slab'],
    analog: ['#1a1a1c', '#eeeae0', '#f0a23a', 'response', 'round'], acid: ['#e3cf2a', '#17160c', '#17160c', 'melt', 'fist'], lead: ['#1b3b69', '#eaf1ff', '#7fc0ff', 'sails', 'round'], titan: ['#8c1a20', '#fbe9d6', '#ffb35a', 'wavetable', 'slab'],
    chip: ['#2a72b4', '#f3fbff', '#ffe14a', 'invaders', 'pixel'], bodies: ['#6a4b22', '#ffeccb', '#ffc872', 'modes', 'deco'], geiger: ['#4c5833', '#f3f0d2', '#ffd83a', 'trefoil', 'stencil'], serge: ['#1a2f49', '#dcecf7', '#5fd0dc', 'slopes', 'wide'],
    mixer: ['#cdd0d2', '#15161a', '#d2371f', 'rule', 'block', 'm'], monitor: ['#16181c', '#e6edf2', '#52d8ea', 'graticule', 'wide'], contour: ['#141416', '#efe2c0', '#d8b04a', 'peaks', 'roman'], swarm: ['#1c4736', '#e9f7e6', '#ffd64a', 'murmuration', 'round'],
    workout: ['#333b46', '#eef2f6', '#ff9d3c', 'euclid', 'stencil'], grains: ['#d9d1b8', '#1e1b14', '#1b7f8f', 'grainfall', 'type'], marbles: ['#1b4a54', '#eefaf7', '#ff8a5c', 'marbles', 'round'], toolbox: ['#a4a8a6', '#141513', '#a8391c', 'blueprint', 'stencil', 'm'],
    tape: ['#5b1d19', '#ffe7d2', '#ffb35a', 'reels', 'deco'], reel: ['#49301e', '#ffe9c9', '#e6a44e', 'reels', 'deco'], lpg: ['#2f5a45', '#eaf8ea', '#b7f07a', 'ripples', 'wide'], halls: ['#e6e5df', '#1c1d22', '#2f4fa8', 'arches', 'roman'],
    echoes: ['#dba124', '#1a1208', '#1a1208', 'arcs', 'neon'], ensemble: ['#1d5f5b', '#eafffa', '#ffcf6a', 'moire', 'script'], phaser: ['#58267a', '#fbeaff', '#ff9ce6', 'notches', 'round'], heat: ['#b23a16', '#fff0dc', '#ffd15a', 'flames', 'fist'],
    bode: ['#6f7c86', '#0f1418', '#f4f7f8', 'barber', 'wide', 'm'], sympathy: ['#dfcea3', '#2a1c0c', '#8a3a1a', 'strings', 'roman'], vowel: ['#96286a', '#ffeaf6', '#ffd0a0', 'mouths', 'script'], pump: ['#28481f', '#effbe2', '#c6ff5a', 'squash', 'fist'],
    stutter: ['#8a1526', '#ffeae4', '#ffffff', 'glitch', 'block'], prism: ['#3f3872', '#f1edff', '#ffffff', 'prism', 'wide'], cassette: ['#cbb48c', '#22180c', '#c5432a', 'seventies', 'type'], horizon: ['#0f0f1e', '#f3e7d8', '#ff9d4a', 'horizon', 'wide'],
    orbit: ['#173c74', '#eaf2ff', '#ffc94a', 'orbits', 'round'], performer: ['#3a2917', '#ffecc9', '#ffb03b', 'curves', 'deco'], attractor: ['#22153a', '#f0e6ff', '#7ff0ff', 'lorenz', 'wide'], macros: ['#cda9b2', '#23121a', '#8a1f4a', 'quarters', 'round'],
    follower: ['#56675f', '#f1f8f2', '#ffd27a', 'envelope', 'cond'], prime: ['#a4361d', '#fff0df', '#ffd84a', 'primes', 'slab'], logic: ['#133528', '#e4f7ea', '#e8b84a', 'circuit', 'pixel'], compare: ['#17343f', '#e2f4f8', '#e8b84a', 'circuit', 'pixel'],
    edge: ['#3a2a14', '#fbeed3', '#e8b84a', 'circuit', 'pixel'], flip: ['#33203c', '#f6e8fb', '#e8b84a', 'circuit', 'pixel'], count: ['#1c2c50', '#e5ecff', '#e8b84a', 'circuit', 'pixel'], timing: ['#4a1c1c', '#ffe9e2', '#e8b84a', 'circuit', 'pixel'],
    crate: ['#71462a', '#ffecd2', '#ffb04a', 'records', 'slab'], comper: ['#1e344d', '#eaf3fb', '#f0d9a0', 'pianokeys', 'script'], twin: ['#133f55', '#e6f7ff', '#ff9a6a', 'twins', 'round'], helix: ['#291a4a', '#f0e9ff', '#7de0c0', 'helix', 'wide'],
    weave: ['#cabb98', '#1f180c', '#1f5f6f', 'basket', 'deco'], terrain: ['#2f4b2f', '#edf6e0', '#e8c86a', 'topo', 'cond'], facet: ['#1a5767', '#e9fbff', '#ffc27a', 'facets', 'wide'], sc808: ['#1b1b1c', '#f6efe0', '#ff6a2b', 'bars', 'block'],
    lattice: ['#3b4022', '#f7f6da', '#ffcf4a', 'lattice', 'wide'], spools: ['#6b522f', '#fff0d6', '#ffb35a', 'reels', 'type'], cipher: ['#0f2a1e', '#d8ffe4', '#5cff9c', 'glyphs', 'pixel'], glacier: ['#bfd5de', '#10222c', '#1f6f9c', 'ice', 'roman'],
    tumbler: ['#432f50', '#f9ecff', '#ffb95c', 'tumbling', 'fist'], scribe: ['#e5ddc7', '#1f1a12', '#b2331f', 'scribble', 'script'], mantle: ['#3b1e17', '#ffe9d9', '#ff8f4a', 'strata', 'roman'], cham: ['#37702f', '#f3ffe6', '#ffe34a', 'scales', 'script'],
    cubit: ['#1f242d', '#e9f0fa', '#ff6f91', 'tumbling', 'pixel'], strata: ['#8a4c2c', '#fff0dd', '#ffd59a', 'strata', 'slab'], rico: ['#cfd4d6', '#13171b', '#d2461f', 'bounces', 'round'], flo: ['#7b1c3b', '#ffeaf0', '#ffc65a', 'burst', 'script'],
    stride: ['#28406f', '#eaf1ff', '#ffb35a', 'stairs', 'stencil'], treadle: ['#564636', '#fdeeda', '#e8b04a', 'gears', 'slab'], climb: ['#c6cebd', '#161b12', '#c24a22', 'stairs', 'cond'], lens: ['#121a22', '#e6f4ff', '#7fd0ff', 'lens', 'wide'],
    tangle: ['#1c1c1f', '#f2efe6', '#ff5a4a', 'tangle', 'type'], kiln: ['#391610', '#ffe6d2', '#ff8a3a', 'kiln', 'slab'], scrawl: ['#e9e3d1', '#1c1912', '#b2331f', 'typed', 'type'], dial: ['#1e2b48', '#f1ead2', '#e8b84a', 'clockface', 'roman'],
    vellum: ['#ebe3ce', '#221b10', '#a5382a', 'drumhead', 'deco'], bounce: ['#bd8a4c', '#1c1206', '#6f1f14', 'seventies', 'cond'], palm: ['#dcb096', '#2b140c', '#1f6a58', 'leaves', 'script'], molt: ['#2c3a22', '#effbe0', '#b6f06a', 'ripples', 'round'], almanac: ['#ded2b4', '#2a2214', '#7a5a1e', 'orbits', 'roman'], augur: ['#2a2140', '#efe8ff', '#c9b0ff', 'orbits', 'deco'], nerve: ['#3a1f1c', '#f3e4df', '#e09a88', 'mycelium', 'deco'], bittern: ['#cfc7a4', '#26301a', '#5d7034', 'leaves', 'script'], tidemark: ['#1f3238', '#e3f0f2', '#7fb4c4', 'ripples', 'wide'], holdfast: ['#2b2418', '#f3e3c4', '#d8a45a', 'tapepath', 'slab'], switchyard: ['#3b2e1a', '#f2e6c8', '#e9c46a', 'circuit', 'cond'], tableau: ['#e8d9c0', '#2a1a10', '#c25a2e', 'sunset', 'roman'], whetstone: ['#5a676d', '#eef3f5', '#c9d6dc', 'ripples', 'slab'], sieve: ['#c9a36a', '#221608', '#6b3a12', 'leaves', 'wide'], keys: ['#ece6d6', '#15130f', '#15130f', 'pianokeys', 'roman'],
    fathom: ['#17181b', '#eeeae0', '#ff6a2b', 'soundings', 'wide'], brick: ['#c8c5bd', '#17171a', '#c7371f', 'bricks', 'slab'], knuckle: ['#1a1718', '#efe3c8', '#d8301f', 'hazard', 'fist'], undertow: ['#10343f', '#e6f6f4', '#7fd8c8', 'seigaiha', 'script'],
    murmur: ['#27594b', '#f0e6c8', '#f0e6c8', 'contours', 'script'], oddling: ['#e0653c', '#1d0c06', '#fff0d2', 'blobs', 'round'], marrow: ['#e6dfcf', '#231c16', '#8c2f22', 'ribs', 'roman'], satchel: ['#eeede7', '#191a1c', '#ff5a2b', 'dots', 'cond'],
    petri: ['#0d1512', '#e6cb74', '#d8b45a', 'mycelium', 'round'], dusk: ['#2a1a3f', '#ffd7ae', '#ff7d3c', 'sunset', 'script'], smudge: ['#d56a3e', '#1c0c06', '#fff0dc', 'halftone', 'fist'], cdj: ['#131416', '#eef0f2', '#ff4a3a', 'grooves', 'wide'], duet: ['#2c1813', '#ffe6cd', '#ffb35a', 'duet', 'script'],
    totentanz: ['#170d0e', '#e8dcc6', '#e0201c', 'danse', 'gothic']
  };
  const BY_ID = { acid: 'acid', lead: 'lead' };
  const NAME = { StepSeq: 'seq', Entropy: 'ent', Slope: 'serge', Fold: 'serge', VCFQ: 'serge', Sampler: 'crate', Chameleon: 'cham', Ricochet: 'rico', Flourish: 'flo' };
  // the first knobs of these modules are the big ones: the plate has room for them (tools/make_heroes.js measures it)
  const HERO = { Analog: ['cutoff'], Titan: ['cut'], Chip: ['decay'], Bodies: ['decay'], Geiger: ['level', 'burst'], Slope: ['rise', 'fall'], Fold: ['fold', 'sym'], VCFQ: ['freq', 'q'], Grains: ['size', 'pos', 'dens'], Halls: ['decay', 'size'], Echoes: ['time'], Ensemble: ['rate', 'depth', 'fb'], Phaser: ['rate'], Heat: ['drive', 'bias', 'bits'], Bode: ['shift', 'fb', 'dtime'], Vowel: ['vowel'], Pump: ['glue', 'ott', 'pump'], Stutter: ['decay'], Prism: ['time'], Cassette: ['age', 'wow', 'flutter'], Horizon: ['size', 'gravity', 'damp'], Attractor: ['speed'], Follower: ['gain', 'speed', 'thr'], Reel: ['age'], LPG: ['o1', 'd1'], Prime: ['prime', 'prob'], Edge: ['width'], Timing: ['time'], Sampler: ['drive'], SC808: ['bdtone', 'bddecay', 'sntone'], Cipher: ['shift', 'q'], Glacier: ['stretch', 'fade'], Mantle: ['color', 'beat', 'drift'], Chameleon: ['decay'], Flourish: ['ghost', 'vary'], Stride: ['gate'], Lens: ['gain'], Vellum: ['decay', 'pitch', 'timbre'], Bounce: ['t1', 't2'], Nerve: ['spread', 'morph'], Switchyard: ['glide'], Keys: ['bendr', 'glide'] };
  const SRC = {/*BUILD:PANELS*/}, HW = {/*BUILD:HW*/};
  const file = (dir, k) => new URL(`assets/${dir}/${k}.webp`, document.baseURI).href;
  const key = m => { if (m.plate && F[m.plate]) return m.plate; const k = BY_ID[m.id] || NAME[m.kind] || String(m.kind || '').toLowerCase(); return F[k] ? k : null; };
  const url = k => SRC[k] || file('panels', k), hw = n => HW[n] || file('hw', n);
  return {
    F, FONTS, HERO, key, url, hw,
    // dark ink means a light plate
    light: k => { const n = parseInt(F[k][1].slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3 < 100; },
    metal: m => F[key(m)]?.[5] === 'm', font: k => k && FONTS[F[k][4]],
    dress: (el, k) => { const [bg, ink, acc, , font] = F[k], s = el.style; s.setProperty('--panel-img', `url("${url(k)}")`); s.setProperty('--pb', bg); s.setProperty('--pi', ink); s.setProperty('--pa', acc); s.setProperty('--pf', FONTS[font]); },
    // a row of n small pictures cut into separate ones, for places that cannot show part of a sheet
    slice: (name, n) => new Promise((ok, no) => { const im = new Image(); im.onerror = no; im.onload = () => { const w = im.naturalWidth / n, h = im.naturalHeight; ok(Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, -i * w, 0); return c.toDataURL('image/webp', 0.9); })); }; im.src = hw(name); })
  };
})();
