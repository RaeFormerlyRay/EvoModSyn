// rules.js: Rae's sound rules, as code. The performer checks every design against them and the tests check every recipe.
//   no bells, from any module · no cowbell · no shrill sounds that repeat · every sound source through an effect
//   no drum rolls made with logic modules
'use strict';
const SoundRules = (() => {
  // switch positions that ring like a bell, whatever the other knobs say
  const NEVER = { Bodies: { model: ['BELL', 'GLASS', 'TUBE'] }, Chip: { wave: ['METAL'] }, Sympathy: { mode: ['METAL', 'GLASS'] } };
  const INSTEAD = { Bodies: 'MARIMBA', Chip: 'P25', Sympathy: 'STRINGS' };
  const banned = (kind, key, v) => !!NEVER[kind]?.[key]?.includes(String(v).toUpperCase());
  const instead = kind => INSTEAD[kind];
  // Settings that only ring together with others. Each test reads a module and returns a fix, [knob, position, why], or null.
  const n = (m, k) => m.params[k]?.n ?? 0, c = (m, k) => String(m.params[k]?.choice);
  const RINGS = {
    // a plucked, strongly modulated sine at an odd ratio is what an FM bell is
    Helix: m => c(m, 'env') === 'PLUCK' && n(m, 'fm') > 0.5 && n(m, 'decay') > 0.45 && !/^(1|2|1\/2|1:1|2:1)$/.test(c(m, 'ratio')) ? ['fm', 0.35, 'less FM: a long pluck at that ratio rings like a bell'] : null,
    Chameleon: m => c(m, 'engine') === 'FM' && c(m, 'env') === 'PLUCK' && n(m, 'harm') > 0.55 && n(m, 'timbre') > 0.35 && n(m, 'decay') > 0.4 ? ['timbre', 0.25, 'less FM: it was turning into a bell'] : null,
    Facet: m => n(m, 'bright') > 0.7 && n(m, 'sus') < 0.3 && n(m, 'd1') > 0.55 && m.params.oct.value >= 3 ? ['bright', 0.45, 'a bright, high FM pluck rings like a bell'] : null,
    Vellum: m => c(m, 'engine') === 'FM' && n(m, 'pitch') > 0.7 && n(m, 'decay') > 0.6 ? ['decay', 0.4, 'a short snare, not a bell'] : null,
    Oddling: m => ['2-OP FM', 'KARPLUS', 'HARMO'].includes(c(m, 'type')) && n(m, 'timb') > 0.6 && n(m, 'sus') < 0.4 && m.params.oct.value >= 3 ? ['timb', 0.35, 'softer: a bright, high pluck rings like a bell'] : null,
    Satchel: m => c(m, 'eng') === 'STRING' && n(m, 'c1') > 0.8 && m.params.oct.value >= 3 ? ['c1', 0.45, 'softer: a bright, high string rings like a bell'] : null,
    Marrow: m => n(m, 'ring') > 0.5 && n(m, 'sus') < 0.4 ? ['ring', 0.2, 'less ring modulation: struck, it rings like a bell'] : null,
    Smudge: m => (c(m, 'a') === 'RESONATOR' && n(m, 'a2') > 0.75) ? ['a2', 0.5, 'a shorter resonance, so it does not ring like a bell'] : (c(m, 'b') === 'RESONATOR' && n(m, 'b2') > 0.75) ? ['b2', 0.5, 'a shorter resonance, so it does not ring like a bell'] : null,
    ValveAmp: m => n(m, 'howl') > 0.55 && n(m, 'note') > 0.6 ? ['note', 0.4, 'feedback that high screams'] : null,
    Parametric: m => { if (c(m, 'type') !== 'Ringing') return null; for (let i = 1; i <= 8; i++) if (/BELL|BAND/.test(c(m, 't' + i)) && n(m, 'g' + i) > 0.85 && n(m, 'f' + i) > 0.6) return ['g' + i, 0.65, 'a ringing band that high whistles']; return null; },
    VCFQ: m => n(m, 'q') > 0.88 && n(m, 'freq') > 0.55 ? ['q', 0.6, 'a resonance that high whistles'] : null,
    Analog: m => n(m, 'res') > 0.85 && n(m, 'cutoff') > 0.7 ? ['res', 0.5, 'a resonant peak this high screams'] : null,
    Operator: m => /^(PAIR|STACK|RING FM)/.test(c(m, 'type')) && c(m, 'lock') === 'FREE' && n(m, 'idx') > 0.35 && m.params.oct.value >= 3 ? ['lock', 'WHOLE', 'whole ratios: high FM at odd ones rings like a bell'] : null,
    Resonator: m => /^(IRON|IMPOSSIBLE|WOOD|TUBE)/.test(c(m, 'type')) && n(m, 'damp') < 0.3 && n(m, 'decay') > 0.6 && m.params.oct.value >= 3 ? ['damp', 0.55, 'more damping, so it is wood and not a bell'] : null,
    RingMod: m => /^(RING|DIODES|TRANSFORMER)/.test(c(m, 'type')) && n(m, 'mix') > 0.5 && n(m, 'ratio') > 0.6 ? ['mix', 0.3, 'ring modulation this strong turns notes into bells'] : null,
    LowPass: m => n(m, 'res') > 0.88 && n(m, 'cut') > 0.62 ? ['res', 0.55, 'a resonant peak this high screams'] : null,
    Bode: m => c(m, 'mode') === 'RING' && n(m, 'mix') > 0.5 && Math.abs(n(m, 'shift') - 0.5) > 0.2 ? ['mix', 0.3, 'ring modulation this strong turns notes into bells'] : null
  };
  // drum rolls made by logic (Rae, 22 Dec 2026: "always pretty bad"): a drum a logic module plays never ratchets, and its
  // trigger input rests an 8th note between hits
  const LOGIC = new Set(['Logic', 'Edge', 'Compare', 'Flip', 'Count', 'Timing']);
  const logicDrums = E => E.cables.filter(x => ['Drums', 'SC808', 'Vellum'].includes(E.mods[x.to.mod]?.kind) && LOGIC.has(E.mods[x.from.mod]?.kind));
  const cowbell = m => m?.kind === 'Drums' && !(typeof Samples !== 'undefined' && Samples.isKit(m.params.kit.choice));
  // everything in a rack that breaks a rule: [{ mod, rule, why, fix }]; a fix is a performer action. `heard(id)` says
  // whether a module can be heard, `E` is the engine (its current layer is checked).
  function check(E, heard = id => E.cables.some(x => x.from.mod === id)) {
    const out = [], add = (mod, rule, why, fix) => out.push({ mod, rule, why, fix });
    for (const id of E.order) {
      const m = E.mods[id]; if (!heard(id)) continue;
      for (const [k, bad] of Object.entries(NEVER[m.kind] || {})) if (bad.includes(c(m, k))) add(id, 'bell', `${m.name} is set to ${c(m, k)}`, { do: 'knob', mod: id, key: k, to: INSTEAD[m.kind], why: 'no bells' });
      const r = RINGS[m.kind]?.(m); if (r) add(id, 'ring', `${m.name}: ${r[2]}`, { do: 'knob', mod: id, key: r[0], to: r[1], why: r[2] });
      if (m.kind === 'Drums') {
        // the sampled kits have a shaker or a tambourine in the cowbell's lane: only the synthesised kits ring there
        const cb = cowbell(m) ? m.INST.indexOf('CB') : -1;
        if (cb >= 0) m.pats.forEach((p, i) => { if (p[cb].some(Boolean)) add(id, 'cowbell', `${m.name} plays the cowbell in pattern ${'ABCDEFGH'[i]}`, { do: 'drums', mod: id, inst: 'CB', pat: 'ABCDEFGH'[i], pattern: '................', why: 'no cowbell' }); });
        if (cb >= 0) for (const k of ['trigv']) if (c(m, k) === 'CB' && E.findCable(id, 'TRIG')) add(id, 'cowbell', `${m.name}'s trigger input plays the cowbell`, { do: 'knob', mod: id, key: k, to: 'RS', why: 'no cowbell' });
      }
      if (m.kind === 'StepSeq' && +m.params.oct.choice >= 6 && E.cablesFrom(id, 'NOTE').length) add(id, 'shrill', `${m.name} plays in the top octave`, { do: 'knob', mod: id, key: 'oct', to: '5', why: 'out of the piercing top octave' });
      if ((m.kind === 'Chip' || m.kind === 'Bodies') && m.params.oct.value >= m.params.oct.steps.length - 1) add(id, 'shrill', `${m.name} is two octaves up`, { do: 'knob', mod: id, key: 'oct', to: '1', why: 'too high, it would whistle' });
    }
    for (const x of logicDrums(E)) {
      const d = E.mods[x.to.mod];
      if (d.params.gap && ['OFF', '1/16'].includes(c(d, 'gap'))) add(d.id, 'roll', `logic could roll ${d.name}`, { do: 'knob', mod: d.id, key: 'gap', to: '1/8', why: 'no drum rolls from logic: each drum rests an 8th note between hits' });
      // back up the chain: a ratchet anywhere before the drum is a roll
      const seen = new Set(), up = id => { if (seen.has(id)) return; seen.add(id); const m = E.mods[id]; if (!LOGIC.has(m?.kind)) return; if (m.kind === 'Timing' && c(m, 'mode') === 'RATCHET') add(id, 'roll', `${m.name} ratchets a drum`, { do: 'knob', mod: id, key: 'mode', to: 'MASK', why: 'no drum rolls from logic' }); E.cables.filter(y => y.to.mod === id).forEach(y => up(y.from.mod)); };
      up(x.from.mod);
    }
    return out;
  }
  // sources that reach a mixer without passing through any effect
  const SOURCES = new Set(['Analog', 'Titan', 'Chip', 'Bodies', 'Reel', 'Sampler', 'Helix', 'Facet', 'Mantle', 'Chameleon', 'Cubit', 'Tangle', 'Drums', 'SC808', 'Vellum', 'Fathom', 'Brick', 'Knuckle', 'Undertow', 'Murmur', 'Oddling', 'Marrow', 'Satchel', 'Totentanz', 'VCO', 'Wavetable', 'Additive', 'Operator', 'StrangeOsc', 'Noise', 'Undertone', 'Resonator']);
  // a filter and an amplifier belong to a voice built from parts: behind them the sound is still without an effect
  const VOICEPART = new Set(['LowPass', 'MultiFilter', 'VCA', 'Vector']);
  const bare = (E, id, d = 0) => { const k = E.mods[id]?.kind; return SOURCES.has(k) || (d < 6 && VOICEPART.has(k) && E.cables.some(c => c.to.mod === id && /^(IN|[ABCD])$/.test(c.to.port) && bare(E, c.from.mod, d + 1))); };
  const dry = E => E.cables.filter(x => E.mods[x.to.mod]?.kind === 'Mixer' && bare(E, x.from.mod)).map(x => x.from.mod);
  return { NEVER, LOGIC, logicDrums, cowbell, banned, instead, check, dry, SOURCES };
})();
if (typeof module !== 'undefined') module.exports = SoundRules;
