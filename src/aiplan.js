// aiplan.js: the built-in reader. It finds a genre, a mode, a length and a personality in a request by their words, and
// nothing else. With Claude, requests are read by the director instead (director.js).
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

  // the rack in words, one line a module (the critic sends it to Claude; the director has its own, manual.js)
  function catalog() {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id];
      const knobs = m.paramOrder.map(k => { const p = m.params[k]; return p.steps ? `${k}[${p.steps.join('|')}]` : `${k}(0..1, now ${p.n.toFixed(2)} = ${p.display()})`; });
      out.push(`- ${id} "${m.name}" (${m.sub}). inputs: ${Object.entries(m.ins).map(([n, d]) => `${n}:${d.jt}`).join(', ') || 'none'}. outputs: ${Object.entries(m.outs).map(([n, d]) => `${n}:${d.jt}`).join(', ')}. knobs: ${knobs.join(', ')}`);
    }
    return out.join('\n');
  }
  Object.assign(ai, { parseBrief, catalog });
})();
