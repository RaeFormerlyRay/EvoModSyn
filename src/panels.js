// panels.js — which worn front-panel texture each module wears (made by tools/make_panels.py).
'use strict';
const Panels = (() => {
  const BY_ID = { acid: 'acid', lead: 'lead' };
  const BY_KIND = {
    Clock: 'clock', StepSeq: 'seq', Entropy: 'ent', Drums: 'drums', Analog: 'analog', Titan: 'titan', Chip: 'chip', Bodies: 'bodies',
    Geiger: 'geiger', Slope: 'serge', Fold: 'serge', VCFQ: 'serge', Mixer: 'mixer', Monitor: 'monitor',
    Contour: 'contour', Swarm: 'swarm', Workout: 'workout', Grains: 'grains', Marbles: 'marbles', Toolbox: 'toolbox', Tape: 'tape', Reel: 'reel', LPG: 'lpg', Prime: 'prime', Sampler: 'crate', Comper: 'comper', Twin: 'twin', Logic: 'logic', Compare: 'compare', Edge: 'edge', Helix: 'helix', Weave: 'weave', Terrain: 'terrain', Facet: 'facet', SC808: 'sc808', Lattice: 'lattice', Spools: 'spools', Cipher: 'cipher', CDJ: 'cdj', Glacier: 'glacier', Tumbler: 'tumbler', Scribe: 'scribe', Mantle: 'mantle', Chameleon: 'cham', Cubit: 'cubit', Strata: 'strata', Ricochet: 'rico', Flourish: 'flo', Stride: 'stride', Treadle: 'treadle', Climb: 'climb', Lens: 'lens', Tangle: 'tangle', Kiln: 'kiln', Scrawl: 'scrawl', Dial: 'dial', Vellum: 'vellum', Bounce: 'bounce', Palm: 'palm', Flip: 'flip', Count: 'count', Timing: 'timing', Duet: 'duet',
    Fathom: 'fathom', Brick: 'brick', Knuckle: 'knuckle', Undertow: 'undertow', Murmur: 'murmur', Oddling: 'oddling', Marrow: 'marrow', Satchel: 'satchel', Petri: 'petri', Dusk: 'dusk', Smudge: 'smudge',
    Halls: 'halls', Echoes: 'echoes', Ensemble: 'ensemble', Phaser: 'phaser', Heat: 'heat', Bode: 'bode', Sympathy: 'sympathy', Vowel: 'vowel',
    Pump: 'pump', Stutter: 'stutter', Prism: 'prism', Cassette: 'cassette', Horizon: 'horizon', Orbit: 'orbit', Performer: 'performer', Attractor: 'attractor', Macros: 'macros', Follower: 'follower'
  };
  const LIGHT = new Set(['satchel', 'weave', 'clock', 'seq', 'drums', 'mixer', 'grains', 'toolbox', 'halls', 'cassette', 'macros', 'sympathy']);
  const SRC = {/*BUILD:PANELS*/};
  return {
    key: m => BY_ID[m.id] || BY_KIND[m.kind] || null,
    url: k => SRC[k] || new URL(`assets/panels/${k}.webp`, document.baseURI).href,
    light: k => LIGHT.has(k)
  };
})();
