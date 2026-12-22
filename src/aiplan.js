// aiplan.js: reads the brief (genre, mode, length, personality) and, with the Claude brain, asks Claude for a plan.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const { E, clamp, rnd, esc } = ai;

  // ======================= READING THE BRIEF =======================
  const GENRES = {
    acid: /acid|303|squelch|rave/i, dubstep: /dubstep|wobble|brostep|riddim|growl|massive|bass music/i, dnb: /drum ?(and|&|n|'n') ?bass|dnb|jungle|breakbeat|neuro/i,
    chip: /chip|8[- ]?bit|game ?boy|nes\b|retro game|video game/i, ambient: /ambient|drone|meditat|soundscape|pad/i, noise: /noise|harsh|power electronics|geiger|radiation|industrial/i,
    house: /house|disco|garage/i, trap: /trap|hip ?hop|boom ?bap/i, experimental: /serge|west coast|buchla|experimental|generative|modular|physical model/i, techno: /techno|warehouse|berlin|minimal/i
  };
  function parseBrief(task, persona) {
    const both = task + ' ' + persona;
    const t = (re, s = both) => re.test(s);
    const tr = {
      aggression: clamp((t(/aggress|hard|heavy|brutal|violent|angry|rage|punish|banger|hit/i) ? 0.55 : 0.15) + (t(/distort|loud|filthy|dirty|nasty|metal|punk/i) ? 0.3 : 0) + (t(/very|extremely|super|insanely/i) ? 0.1 : 0)),
      chaos: clamp((t(/noise|chaos|random|glitch|unpredict|weird|wild|mad|insane/i) ? 0.55 : 0.12) + (t(/experiment|avant|abstract/i) ? 0.25 : 0)),
      calm: t(/calm|gentle|soft|meditat|chill|dreamy|sooth|relax|quiet|subtle/i) ? 0.7 : 0.1,
      melodic: t(/melod|pretty|beautiful|harmon|jazz|lyric|romantic|emotional/i) ? 0.7 : 0.25,
      dark: t(/dark|evil|sinister|gloom|doom|menac/i) ? 0.3 : t(/bright|happy|uplift|euphor|sunny|joy/i) ? -0.3 : 0
    };
    let genre = Genres.detect(task, persona);
    if (!genre) for (const [g, re] of Object.entries(GENRES)) if (re.test(task)) { genre = g; break; }
    if (!genre) for (const [g, re] of Object.entries(GENRES)) if (re.test(persona)) { genre = g; break; }
    if (!genre) genre = t(/edm|club|dance|banger/i) ? (tr.aggression > 0.5 ? 'dubstep' : 'house') : 'techno';
    let mode = 'design';
    if (/perform|play|live|set\b|jam|show|gig|concert|improvis/i.test(task)) mode = 'perform';
    else if (!/design|make|create|build|patch|program|sound|bass|lead|pad|preset|beat|groove/i.test(task) && /more|less|darker|brighter|faster|slower|harder|softer|louder|quieter|add|remove|bring|drop|tweak|change/i.test(task)) mode = 'tweak';
    let dur = 0; const dm = task.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b|minutes?|mins?|m\b|seconds?|secs?|s\b)/i);
    if (dm) { const v = parseFloat(dm[1]), u = dm[2].toLowerCase(); dur = u[0] === 'h' ? v * 3600 : u[0] === 'm' ? v * 60 : v; }
    // accompany: the player (or a deck) leads and the band follows them through Duet (duet.js)
    const listen = /\b(guitar|bass guitar|strum|acoustic|uke|ukulele|mandolin|banjo)\b/i.test(task) ? 'GUITAR' : /\b(synth|keys|keyboard|piano|organ|pad|rhodes)\b/i.test(task) ? 'SYNTH' : /\b(track|song|record|mix|deck|cdj|dj|mp3|vinyl|music)\b/i.test(task) ? 'TRACK' : 'AUTO';
    if (/accompan|play(ing)? along|jam (with|along)|back (me|my)\b|backing (band|me|for)|follow (me|my|along|the (deck|track|record))|listen(ing)? to (me|my|the (deck|track|record))|play(s)? with me|join (me|in)|duet with/i.test(task)) mode = 'accompany';
    const fromDeck = mode === 'accompany' && /\b(deck|cdj|dj|the track|a track|the record|the song playing|vinyl)\b/i.test(task);
    if (mode === 'perform' && !dur) dur = 5 * 60;
    if (mode === 'design' && dur) mode = 'perform';
    const complex = (/complex|layer|rich|dense|epic|full|big|song|arrang|orchestr|massive|huge/i.test(task) ? 2 : 0) + (mode === 'perform' ? 1 : 0) + (tr.chaos > 0.6 ? 1 : 0);
    const songWanted = /song|arrang|structure|verse|chorus/i.test(task);
    const focus = { bass: /bass/i.test(task), lead: /lead|melod/i.test(task), drums: /drum|beat|groove|rhythm/i.test(task), pad: /pad|drone/i.test(task) };
    const flavour = genre === 'ambient' && mode !== 'tweak' ? Genres.flavour(task, persona, tr) : null; // Boards of Canada, Tim Hecker or SAW2
    if (mode === 'accompany' && !Genres.detect(task, persona) && !Object.values(GENRES).some(re => re.test(task + ' ' + persona))) genre = listen === 'GUITAR' ? 'rock' : listen === 'SYNTH' ? 'synthwave' : 'pop';
    return { genre, flavour, mode, dur: Math.min(dur, 3 * 3600), tr, focus, task, persona, complex: Math.min(3, complex), songWanted, listen, fromDeck };
  }

  // ======================= CLAUDE PLANNER =======================
  function catalog() {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id];
      const knobs = m.paramOrder.map(k => { const p = m.params[k]; return p.steps ? `${k}[${p.steps.join('|')}]` : `${k}(0..1, now ${p.n.toFixed(2)} = ${p.display()})`; });
      out.push(`- ${id} "${m.name}" (${m.sub}). inputs: ${Object.entries(m.ins).map(([n, d]) => `${n}:${d.jt}`).join(', ') || 'none'}. outputs: ${Object.entries(m.outs).map(([n, d]) => `${n}:${d.jt}`).join(', ')}. knobs: ${knobs.join(', ')}`);
    }
    return out.join('\n');
  }
  async function askClaude(p) {
    const sample = A.claude; if (!sample) return null;
    const cables = E.cables.map(c => `${c.from.mod}.${c.from.port} -> ${c.to.mod}.${c.to.port}`).join('; ') || 'none';
    const prompt = `You are the brain of an AI performer playing a browser modular synthesizer. Plan what to patch and turn.

PERSONALITY: ${p.persona}
TASK: ${p.task}
MODE: ${p.mode}${p.dur ? ` for ${Math.round(p.dur / 60)} minutes` : ''}

MODULES (id "name": ports with types audio|cv|ev; ev = clock/gate/note events and only connects ev->ev; audio and cv connect to each other):
${catalog()}

CURRENT CABLES: ${cables}
Mixer channel convention: acid IN1, drums IN2, titan IN3, lead IN4, chip IN5, bodies IN6, vcfq/fold chain IN7, geiger IN8. mixer.OUT must reach monitor.IN to be heard.
Sequencer notes are scale degrees (0 = root, 7 = octave in a 7-note scale), null = rest. Drum patterns are 16 chars: x hit, X accent, . rest. Instruments: BD SD CP CH OH LT HT RS CB CY.

ACTIONS (JSON objects):
{"do":"patch","from":"mod.PORT","to":"mod.PORT","why":"..."}
{"do":"unpatch","to":"mod.PORT"}
{"do":"knob","mod":"id","key":"knob","to":0.0-1.0 or a step label,"ms":optional turn time,"why":"..."}
{"do":"steps","mod":"seq1|seq2","notes":[16 items],"accents":[step indexes],"slides":[step indexes]}
{"do":"drums","inst":"BD","pattern":"x...x...x...x..."}
{"do":"mute","inst":"BD","on":true}
{"do":"route","mod":"id","level":0-1,"send":0-1}  (patches mod.OUT to its mixer channel)
{"do":"transport","run":true}
{"do":"pattern","mod":"seqId","pat":"A".."H","notes":[16],"accents":[],"slides":[],"probs":[16 values 0-1],"ratchets":[16 values 1-4]}  (each sequencer holds 8 patterns)
{"do":"copy","mod":"seqId","from":"A","to":"B"}
{"do":"select","mod":"seqId","pat":"B"}  (switches when the current pattern ends)
{"do":"song","mod":"seqId","chain":[["A",4],["B",2],["C",1]],"on":true}  (song mode chains patterns with repeat counts)
{"do":"add","type":"<module type>","id":"newId","model":"for Analog: ${Mods.MODELS.join('|')}"}  (adds a new module to the rack; choose an unused id, then patch it)
{"do":"remove","mod":"id"}
{"do":"insert","type":"Heat","into":"titan","set":{"model":"FUZZ","drive":0.5,"mix":0.8}}  (adds an effect after a module's output and before wherever it went; works on "drums" and on "mixer" for the whole mix)
{"do":"mod","from":"orbit2.O1","to":"titan.p1","depth":-1..1}  (drops a modulation cable from any CV output onto ANY continuous knob, Massive-style; depth is in knob units)
{"do":"moddepth","mod":"titan","key":"p1","depth":0.4}  {"do":"unmod","mod":"titan","key":"p1"}
{"do":"performer","mod":"perf2","lane":1,"preset":"WOB8"}  (${Object.keys(LFO.PRESETS).join(' ')})
{"do":"build","mod":"macro2","bars":8}  (Macros RISE ramps over the bars from the next bar, DROP fires when it lands)
{"do":"fire","mod":"stut2","type":"REPEAT|REVERSE|STOP|SPIN"}  (a glitch right now)
{"do":"program","mod":"fathom","call":"write","args":[0,1,{"len":16,"steps":{"0":{"d":0,"v":0.8,"l":2},"6":{"d":4,"ch":"TRIAD","c":"1:2"}}}]}  (Fathom and Brick patterns: pattern 0-7, track, steps with degree d, velocity v, length l, chord ch, condition c, retrig r; call "load" [track, sound] on Fathom, "queue" [pattern] on both; Knuckle "setSteps" [[8 x {"p":semitones,"v":0-1}]]; Undertow "setSeq" [[4 degrees],[4 degrees]] inside args)
{"do":"say","text":"short first-person narration of your intent"}

ADDABLE MODULE TYPES: ${Object.entries(Mods.TYPES).map(([k, t]) => `${k} (${t.label}${t.desc ? ': ' + t.desc : ''}, ids like ${t.prefix}3)`).join('; ')}. CV outputs swing about -1..1 (Contour 0..1); a voice CUT input moves the cutoff 2 octaves per unit. Modulation modules (Contour, Swarm, Toolbox) make complex patches: patch their outputs into CUT, FOLD, CV, POS and similar inputs. Workout and Marbles outputs are events (ev) for TRIG/CLK/NOTE inputs. Logic modules: Logic combines two or three event streams (AND, OR, XOR, ONEHOT; OUT on, INV off) and is the way to merge two trigger sources into one input or to make a new rhythm out of two; Edge gives RISE/FALL/BOTH triggers from gates and notes; Compare turns a CV (an LFO, attractor or Follower ENV) into UP/DOWN triggers and 0/1 GT/LT/WIN signals. Their GATE outputs are 0/1 control signals you can drop on knobs. THE LOGIC MODULES ARE OPTIONAL: use one or two ideas from this list when the genre suits them and the result can be heard, and none for calm or acoustic music. Ideas: (1) add a Logic and patch two rhythms into it (for example the drums' current TRIG source or a sequencer GATE into A, clock.BEAT or another sequencer GATE into B; unpatch drums.TRIG first if something already plays it), then logic.OUT into drums.TRIG with "pass" LAST; (2) add an Edge on the bass sequencer's NOTE and patch edge.FALL into logic.C so the note-offs shape the rhythm too; (3) add a Compare watching a slow Orbit or Attractor output (cmp.A), patch cmp.UP to a trigger input (prime.NEXT, a Stutter TRIG, grains.TRIG or slope.TRIG) and drop cmp.GT on a knob with "mod" as a 0/1 switch. If you used one, let it help build the song's structure, for example: Logic fn AND for intros, breaks and outros (sparse), ONEHOT or XOR for verses (syncopated), OR for choruses and drops (busy); raise Compare thr (0.9-0.97 normalized) for quiet sections and lower it (0.4-0.5) for big ones; Edge width 0 for verses, 0.3-0.6 for choruses, inv ON for breaks and bridges. More ideas: (4) a Timing between logic.OUT and drums.TRIG (logic.OUT -> timing.IN, clock.CLK -> timing.CLK, timing.OUT -> drums.TRIG, mode MASK), whose "mask" each section changes (x... for intros and outros, x.xx.x.. for verses, xxxx for choruses, x....... for breaks) and which goes to mode RATCHET with count 3 or 4 for fills and peaks; (5) a Count on clock.BAR (n 4) whose STEP is dropped on a knob with "mod" (a stepped rise across each phrase) and whose DIV goes to timing.RST; set n per section (8 for builds and breaks, 2 for choruses); (6) a Flip with mode1 TOGGLE on clock.BAR and CLK2 from count.DIV, its L1 and L2 dropped on knobs with "mod" so parts alternate every bar and every phrase. Effects (Halls, Echoes, Ensemble, Phaser, Heat, Bode, Sympathy, Vowel, Pump, Stutter, Prism, Cassette, Horizon, Twin) go in with "insert". Modulation sources (Orbit, Performer, Attractor, Macros, Follower, Swarm, Contour) should be used OFTEN: drop their outputs onto synth, filter and effect knobs with "mod", subtle depths (0.05-0.2) for verses, dramatic ones (0.3-0.6) for drops and choruses. USE THE SC-808 (type SC808, id sc808) in most designs for congas, toms and rimshot under the main drums: patch clock.CLK to sc808.CLK, write its rows with {"do":"drumbank","mod":"sc808","rows":{"LC":"x.....x...","HC":"..x..."}} or {"do":"drums","mod":"sc808","inst":"MT","pattern":"..."}, route it at about 0.5, patch other rhythms (a sequencer GATE, prime.T1-T4, geiger.TRIG, logic or timing OUT) into its per-drum trigger inputs (sc808.LC, sc808.MT, sc808.RS and so on), and change it per section with {"do":"mute","mod":"sc808","inst":"HC","on":true}. Do not use the cowbell (CB) or bells more than rarely, and keep high repeating sounds low in the mix. Vary the instruments: do not default to the Bodies bell. You may add as many as the music needs (rack limit 32 modules). A new voice needs a sequencer (or ent/geiger) feeding its NOTE input and a "route" to be heard; "route" finds a free mixer channel and adds a mixer when all are taken.

Reply with JSON only:
{"summary":"one sentence","targets":{"energy":0-1,"brightness":0-1},
 "design":[30-70 actions that build the patch from the current state, starting with a say, ending with transport run true],
 "sections":${p.mode === 'perform' ? '[5-9 sections, each {"name":"...","fraction":share of the set,"energy":0-1,"actions":[3-10 actions fired when the section starts]}]' : '[]'}}
${Theory.PRIMER}
${Genres.primer(p.genre)}
${A.songForm ? 'A song engine will arrange the song form after your design (verse, build, chorus and so on), so design the sound and the main patterns; leave "sections" empty.\n' : ''}NEVER use logic modules (Logic, Edge, Compare, Flip, Count, Timing) to make drum rolls: no RATCHET mode on the way to a drum, no continuous 16ths into a drum trigger, and set drums.gap to 1/8 whenever a logic module plays drums.TRIG.
Build complex, layered patches: add extra sequencers and voices when they serve the music, give sequencers several patterns and a song. Make it musical and true to the personality. Be spontaneous with melodies: invent fresh motifs instead of stock riffs, vary rhythm (syncopation, rests, odd groupings, call and response), use leaps as well as steps, develop ideas across patterns (invert, transpose, answer, displace), and pick an unexpected key or mode when it suits. Random seed for this plan: ${Math.floor(rnd() * 1e6)}. Use the modules the task and personality call for.`;
    A.think('Asking Claude', 'Claude is composing a plan for the patch and the set. This can take up to a minute.');
    A.log('sys', 'sent the brief, module catalog and current patch to Claude');
    let chars = 0;
    try {
      const plan = await sample.json(prompt, { modelTier: 'default', onText: ({ text }) => { if (text.length - chars > 200) { chars = text.length; A.think('Claude is writing', `Plan so far: ${chars} characters…`); } } });
      if (!plan || !Array.isArray(plan.design)) throw new Error('plan had no design list');
      A.log('sys', `Claude's plan: ${esc(plan.summary || '')} (${plan.design.length} design actions, ${(plan.sections || []).length} sections)`);
      return plan;
    } catch (e) {
      A.log('err', `Claude planning unavailable (${esc(e.code || e.message)}), using the built-in brain`);
      return null;
    }
  }

  Object.assign(ai, { parseBrief, catalog, askClaude });
})();
