// aiperform.js: the top level. Designs a patch, plays a set, plays along with you, and the hooks for the critic.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const {
    E, $, clamp, rnd, pick, fmtT, esc, setBusy, ears, target, saveQ, drawSkills, MIXCH, CORE_MODS, run, FXK, MODK,
    LOGK, runAll, toLayer, buildLayerB, parseBrief, keyOf, K, P, L, RECIPES, routed, voiceCut, activeSeqs, CORE_IDS,
    variation, songify, PROC, fullFx, bodyModel, newLayer, nudge, drumsOn, envTargets, freeCV, grainSources,
    idleVoices, duetId, routedSeq, leadOf, chanOf, MODT, safeDepth, fxWords, MOVES, shapeOnce, ARC, drawTimeline,
    LOGIC_ROLE, logicShift, sc808Shift, SECTION_MOVES, catalog, askClaude
  } = ai;

  // ======================= MAIN ENTRY =======================
  // ======================= ACCOMPANY =======================
  // "Accompany my guitar", "play along with the deck": Duet listens (an audio interface, or a deck in the patch),
  // a band in the brief's genre is built in the player's key, and then the band follows the player: tempo, key,
  // chords and the learned progression come from Duet; the AI reacts with the moves its toggles allow.
  async function accompany(p) {
    Song.stop(); A.songForm = null;
    if (A.wipe) { A.wipe(false, new Set(['Duet', 'CDJ'])); A.log('sys', 'cleared the rack (your Duet and decks stay): starting from scratch'); }
    A.startT = performance.now(); A.endT = A.startT + (p.dur || 3600) * 1000; A.sections = null; drawTimeline();
    A.stateName = 'Getting ready to play with you';
    A.log('sys', `<b>${esc(p.task)}</b> — as: ${esc(p.persona)}`);
    A.log('sys', `interpreted as <b>accompaniment</b>: a ${esc(Genres.get(p.genre)?.label || p.genre)} band follows ${p.fromDeck ? 'the deck' : 'you'} (listening for ${p.listen.toLowerCase()})`);
    A.think(A.stateName, 'First an ear: Duet listens to what you play and tells the band your tempo, key and chords.');
    target.bright = clamp(Genres.get(p.genre)?.bright ?? 0.55) - p.tr.dark * 0.5; target.energy = 0.5; target.loud = -16 + p.tr.aggression * 5;
    if (!E.findCable('monitor', 'IN')) await run(P('mixer.OUT', 'monitor.IN', 'connect the mixer to the speakers'));
    let d = duetId();
    if (!d) { await run({ do: 'add', type: 'Duet', id: 'duet', why: 'an ear for what you play' }); d = duetId(); }
    if (!d || A.abort) return;
    const D = E.mods[d]; Duet.setAiDriven(true); Duet.band = null;
    // where the music comes from
    if (p.fromDeck && Mods.TYPES.CDJ) {
      let c = E.order.find(id => E.mods[id]?.kind === 'CDJ');
      if (!c) { if (L.cdjOn) await runAll(L.cdjOn()); else await run({ do: 'add', type: 'CDJ', id: 'cdj', why: 'decks for the track the band plays along with' }); c = E.order.find(id => E.mods[id]?.kind === 'CDJ'); }
      if (c) {
        const cm = E.mods[c], dk = cm.decks?.find(x => x.track);
        if (dk && !cm.decks.some(x => x.playing)) await run({ do: 'cdj', mod: c, deck: dk.i, op: 'play', why: 'start the track' });
        if (!E.cables.some(x => x.from.mod === c && x.to.mod === d)) await run(P(`${c}.OUT`, `${d}.IN`, 'Duet listens to the decks'));
        if (!routed(c)) await run({ do: 'route', mod: c, level: 0.7, send: 0.05, why: 'the decks into the mix' });
        if (!dk) A.think(A.stateName, 'Load a track onto a deck (drop a file on it) and press play: the band follows it.');
      }
      await run(K(d, 'src', 'PATCH', 'listen to the patch, not the interface')); await run(K(d, 'kind', 'TRACK', 'a full track: the kick carries the tempo'));
    } else {
      await run(K(d, 'src', D.micState === 'on' && D.params.src.choice !== 'PATCH' ? D.params.src.choice : 'INTERFACE', 'listen to your audio interface'));
      await run(K(d, 'kind', p.listen, p.listen === 'GUITAR' ? 'tuned for strums and picking' : p.listen === 'SYNTH' ? 'tuned for synth lines and pads' : p.listen === 'TRACK' ? 'tuned for a full mix' : 'works it out from what comes in'));
      if (D.micState !== 'on') {
        A.think(A.stateName, 'Asking the browser for your audio interface. Allow the microphone if it asks.');
        if (!(await D.connectInterface())) A.think('No audio input yet', `${D.micErr}. Press Connect on Duet when you are ready, or patch a source into its IN.`);
      }
      if (/hear (me|myself)|monitor|through the (rack|effects)|thru/i.test(p.task)) await run({ do: 'route', mod: d, port: 'THRU', level: 0.55, send: 0.2, why: 'your instrument through the rack' }, 0), await run(K(d, 'thru', 0.8));
    }
    // how the band reacts: everything on unless the brief says otherwise
    const no = re => new RegExp(`(no|don'?t|do not|without|never)\\s+(\\w+\\s+){0,3}(${re})`, 'i').test(p.task);
    const TG = [['sync', 'tempo|bpm|speed', 'the clock follows your tempo'], ['fkey', 'key', 'the band moves into your key'], ['chords', 'chords?|progression|harmon', 'the chords follow yours'],
      ['groove', 'groove|rhythm|strum', 'drums and bass lock to your strumming'], ['dyn', 'dynamic|energy|volume', 'play harder and the band digs in'], ['space', 'space|answer|call|solo', 'the lead leaves room and answers your gaps']];
    const deckLeads = p.fromDeck && E.order.some(id => E.mods[id]?.kind === 'CDJ' && E.mods[id].params.clock?.choice === 'LEAD');
    for (const [k, re, why] of TG) { if (A.abort) return; if (k === 'sync' && deckLeads) { await run(K(d, k, 'OFF', 'the deck already leads the clock')); continue; } await run(K(d, k, no(re) ? 'OFF' : 'ON', no(re) ? 'as asked' : why)); }
    const startMode = no('wait|start') || p.fromDeck ? 'OFF' : /lock|count|wait for (the )?(tempo|beat)/i.test(p.task) ? 'LOCKED' : '1ST NOTE';
    // the band: the genre's recipe, in your key when Duet already knows it
    const k0 = D.key && (D.key.steady ?? 0) > 0.5 ? D.key : null;
    A.forcedKey = k0 ? { root: DSP.NOTE_NAMES[k0.root], scale: k0.scale } : null;
    A.stateName = 'Building your band';
    ai.songKey = null; const Gn = Genres.get(p.genre);
    const r = Gn && !Gn.legacy ? L.genre(p, Gn) : (RECIPES[p.genre] || RECIPES.techno)(p);
    let acts = r.acts.filter(a => a.do !== 'transport').map(a => a.do === 'steps' ? { ...a, do: 'pattern', pat: 'A' } : a);
    const tempo = D.tempo?.bpm, bpm = tempo || (r.exact ? r.bpm : r.bpm + Math.round(p.tr.aggression * 6 - p.tr.calm * 10));
    if (Gn) A.log('sys', `genre knowledge: <b>${esc(Gn.label)}</b> · ${esc(Gn.notes)}`);
    await run(K(d, 'start', startMode, startMode === 'OFF' ? 'the band keeps time on its own' : startMode === 'LOCKED' ? 'the band comes in once your tempo locks' : 'the band starts on your first note'));
    await run(K('clock', 'bpm', clamp((bpm - 60) / 140), tempo ? `your tempo: ${tempo.toFixed(1)} BPM` : `${bpm} BPM until I hear yours`));
    await runAll(acts);
    if (A.abort) return;
    // the sequencers follow the chords Duet hears
    for (const sq of ['seq1', 'seq2']) if (routedSeq(sq)) await run(K(sq, 'follow', 'SONG', 'follow the chords you play'));
    if (k0) Duet.band = { root: k0.root, scale: k0.scale, name: k0.name };
    { const f = Theory.unfart('sound design check: no farty synths'); if (f.length && !A.abort) await runAll(f); }
    if (!A.abort && rnd() < 0.8) await runAll(L.fxPack(p));
    if (!A.abort) { const w = L.wildcards(p, 1); if (w.length) { A.stateName = 'Wildcard modules'; await runAll(w); } }
    if (!A.abort) { const fe = L.fxEvery(p); if (fe.length) { A.stateName = 'Effects on every sound'; await runAll(fe); } }
    { const g = Mix.ungrate(); if (g.length && !A.abort) await runAll(g); }
    if (Mix.on && !A.abort) await Mix.pass({ why: 'balance the band' });
    if (startMode === 'OFF' && !E.running) await run({ do: 'transport', run: true });
    const lead = leadOf(), lch = lead && chanOf(lead); A.duetLead = lch ? E.mods[lch[0]].params['l' + lch[1]].n : null;
    // ----- playing together -----
    let heard = D.firstHeard, quietSince = performance.now(), lastShape = performance.now(), ducked = false, lastKeyTry = 0;
    A.stateName = 'Playing along';
    while (!A.abort) {
      const t = performance.now();
      if (p.dur && t > A.endT) break;
      if (!E.mods[d]) { A.log('sys', 'Duet was removed: the band plays on by itself'); break; }
      if (D.playing) { if (!heard) A.log('ear', 'heard you: playing along'); heard = true; quietSince = t; }
      if (!heard) {
        A.think('Waiting for you', D.micState === 'on' || E.findCable(d, 'IN') ? (D.armed ? 'Ready. Play your first note and the band comes in with you.' : 'Listening. Start playing whenever you like.') : 'Connect your interface on Duet (or patch a source into its IN) and start playing.');
        await UI.sleep(700); continue;
      }
      if (!p.dur && t - quietSince > 45000) { A.log('sys', 'you have stopped playing: wrapping up'); break; }
      const st = D.status();
      A.think('Playing along', `${st.bpm ? st.bpm.toFixed(1) + ' BPM' : 'finding your tempo'} · ${st.key || 'finding your key'} · ${st.chord || '–'}${st.loop ? ' · loop ' + st.loop.join(' ') : ''} · ${D.playing ? 'you are playing' : 'you are resting'}`);
      // KEY: retune the band (visibly) once Duet is sure
      if (D.v('fkey') && D.key && (D.key.steady ?? 0) > 0.6 && Duet.band?.name !== D.key.name && t - lastKeyTry > 4000) { lastKeyTry = t; A.curMove = 'follow your key'; await runAll(L.duetRetune(D)); continue; }
      // DYN: the energy target follows how hard and how busy you play
      if (D.v('dyn')) target.energy = clamp(0.22 + D.level * 0.5 + Math.min(1, D.density / 4) * 0.25 - p.tr.calm * 0.1);
      // SPACE: the lead backs off under you and answers your gaps
      if (D.v('space') && lch && A.duetLead != null) {
        if (D.playing && D.density > 0.9 && !ducked) { ducked = true; await run(K(lch[0], 'l' + lch[1], A.duetLead * 0.45, 'leave room for you', 1200)); continue; }
        if (!D.playing && ducked && t - quietSince > 2200) { ducked = false; A.curMove = 'answer the player'; A.lastAnswer = performance.now(); await runAll(L.duetAnswer()); continue; }
      }
      // GROOVE: every so often the kick and bass are rewritten from where you strike
      if (MOVES['strum groove'].ok()) { A.curMove = 'strum groove'; await runAll(MOVES['strum groove'].make()); continue; }
      if (A.fixQueue.length) { await runAll(A.fixQueue.splice(0)); continue; }
      if (Mix.needs(E.L)) { await Mix.pass({ L: E.L, why: 'the balance drifted' }); continue; }
      if (t - lastShape > 9000 + rnd() * 6000) { lastShape = t; await shapeOnce('playing along'); continue; }
      await UI.sleep(600);
    }
    if (!A.abort) {
      A.stateName = 'Ending the set'; A.think('Ending the set', 'Fading the band out.');
      await run(K('mixer', 'master', 0.05, 'fade out', 5000));
      await run({ do: 'transport', run: false });
      await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
      A.log('sys', 'accompaniment finished');
    }
  }
  // a motif unlike the last few songs'
  const oldMotifs = [];
  function freshMotif(p) {
    const bar = m => { const o = Array(16).fill(null); m.s.forEach((s, i) => { o[s] = m.n[i]; }); return o; }; let m, tries = 0;
    do m = Motif.make({ dens: clamp(0.5 + p.tr.aggression * 0.3 - p.tr.calm * 0.4) }); while (++tries < 12 && oldMotifs.some(x => Motif.likeness(bar(x), bar(m)) > 0.7));
    oldMotifs.push(m); if (oldMotifs.length > 8) oldMotifs.shift(); return m;
  }
  // modules nothing is plugged into leave the rack: they come back by themselves when a step needs them
  const STAYS = new Set(['clock', 'mixer', 'monitor', 'seq1', 'drums']);
  async function clearIdle(why = 'nothing is plugged into it') {
    const idle = E.order.filter(id => !STAYS.has(id) && !E.mods[id].mine && E.mods[id].kind !== 'Keys' && !E.mods[id].paramOrder.some(k => E.mods[id].params[k].locked) && !E.cables.some(c => c.from.mod === id || c.to.mod === id)); if (!idle.length) return;
    A.log('sys', `clearing ${idle.length} unused module${idle.length > 1 ? 's' : ''} out of the rack`); const sp = UI.speed; UI.speed = Math.min(sp, 0.25); try { for (const id of idle) { if (A.abort) break; await run({ do: 'remove', mod: id, why }); } } finally { UI.speed = sp; }
  }
  A.clearIdle = clearIdle;
  // the standing sound rules, checked on the finished patch: no bells, no cowbell, nothing shrill
  async function soundCheck() {
    const bad = SoundRules.check(E, routed); if (bad.length) await runAll([{ do: 'say', text: `Sound check: ${bad.map(b => b.why).join('; ')}.` }, ...bad.map(b => b.fix)]);
    // whatever came after the first round of effects (the SC-808, a wildcard) gets one too, now that the rack has been tidied
    const fe = L.fxEvery(A.prof, 32); if (fe.length && !A.abort) await runAll(fe);
    const g = Mix.ungrate(); if (g.length && !A.abort) await runAll(g);
  }
  A.soundCheck = soundCheck;
  A.perform = async function (task, persona, brain) {
    if (A.busy) return;
    A.abort = false; setBusy(true);
    const p = parseBrief(task, persona); A.prof = p;
    if (p.mode === 'accompany') { try { await accompany(p); } catch (e) { console.error(e); A.log('err', 'accompaniment failed: ' + esc(e.message)); } finally { Duet.setAiDriven(false); A.forcedKey = null; } return finish(); }
    // a new design or set always starts from a blank rack: nothing left over from the last one
    if (p.mode !== 'tweak') { Song.stop(); if (A.wipe) { A.wipe(false); A.log('sys', 'cleared the rack: starting from scratch'); } } A.songForm = Song.choice(p);
    A.startT = performance.now(); A.endT = A.startT + Math.max(p.dur, 60) * 1000; A.sections = null; drawTimeline();
    A.stateName = 'Reading the brief';
    A.log('sys', `<b>${esc(task)}</b> — as: ${esc(persona)}`);
    const traits = Object.entries(p.tr).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ');
    A.think('Reading the brief', `Heard: ${p.genre} · ${p.mode}${p.dur ? ' · ' + fmtT(p.dur) : ''}. Personality: ${traits}.`);
    A.log('sys', `interpreted as <b>${p.genre}</b> ${p.mode}${p.dur ? ' for ' + fmtT(p.dur) : ''}; personality ${traits}`);
    await UI.sleep(900);
    target.bright = clamp(Genres.get(p.genre)?.bright ?? 0.55) - p.tr.dark * 0.5 + p.tr.aggression * 0.1;
    target.energy = clamp(0.55 + p.tr.aggression * 0.3 - p.tr.calm * 0.35);
    target.loud = -16 + p.tr.aggression * 6 - p.tr.calm * 4;

    let plan = null;
    if (brain === 'claude' && p.mode !== 'tweak') plan = await askClaude(p);
    if (A.abort) return finish();

    A.stateName = p.mode === 'tweak' ? 'Adjusting' : 'Designing the patch';
    if (p.mode !== 'tweak') { A.motif = freshMotif(p); A.log('sys', `starting from a motif: ${A.motif.n.map(v => v + 1).join(' ')} (scale steps), the seed for every melody in this song`); }
    if (p.mode !== 'tweak') {
      if (!E.findCable('monitor', 'IN')) await run(P('mixer.OUT', 'monitor.IN', 'connect the mixer to the speakers'));
      let acts, bpm;
      if (plan) { acts = plan.design; if (plan.targets) { target.energy = clamp(+plan.targets.energy || target.energy); target.bright = clamp(+plan.targets.brightness || target.bright); } }
      else {
        ai.songKey = null; const Gn = Genres.get(p.genre);
        const r = Gn && !Gn.legacy ? L.genre(p, Gn) : (RECIPES[p.genre] || RECIPES.techno)(p); acts = r.acts; bpm = r.exact ? r.bpm : r.bpm + Math.round(p.tr.aggression * 6 - p.tr.calm * 10);
        if (Gn) A.log('sys', `genre knowledge: <b>${esc(Gn.label)}</b> · ${esc(Gn.notes)}`);
        // every main sequencer gets B/C/D patterns and a song; song mode plays it for designs, the performer switches by hand in a set
        const songOn = p.mode !== 'perform';
        const extra = [];
        acts.filter(a => a.do === 'steps').forEach(a => { a.do = 'pattern'; a.pat = 'A'; if (!A.songForm) extra.push(...songify(a.mod, a, songOn)); });
        acts = acts.concat(extra);
        const reserved = new Set(CORE_IDS);
        const nLayers = Gn && !Gn.legacy ? (p.complex >= 3 ? 1 : 0) : p.complex; // a genre build already has its full band
        for (let i = 0; i < nLayers; i++) acts = acts.concat(newLayer(p, reserved, songOn || p.songWanted));
      }
      // Bring back any built-in module the plan needs that was removed from the rack
      const CORE = CORE_MODS;
      const used = new Set(); const addIds = new Set(acts.filter(a => a.do === 'add').map(a => a.id));
      acts.forEach(a => { [a.mod, a.from, a.to].forEach(v => { if (typeof v === 'string') used.add(v.split('.')[0]); }); });
      for (const id of used) if (!E.mods[id] && CORE[id] && !addIds.has(id)) { if (A.abort) break; const [type, o = {}] = CORE[id]; await run({ do: 'add', type, id, ...o, why: 'this patch needs it back' }); }
      // Unplug what the new patch does not use (keeps the mixer → monitor connection)
      const keep = new Set(acts.filter(a => a.do === 'patch').map(a => a.to));
      acts.filter(a => a.do === 'route').forEach(a => keep.add(`mixer.IN${MIXCH[a.mod] || 0}`));
      keep.add('monitor.IN');
      const stale = E.cables.filter(c => !keep.has(`${c.to.mod}.${c.to.port}`));
      if (stale.length) { A.think(A.stateName, `Clearing ${stale.length} cable${stale.length > 1 ? 's' : ''} this patch does not need.`); for (const c of stale) { if (A.abort) break; await run({ do: 'unpatch', to: `${c.to.mod}.${c.to.port}` }); } }
      if (bpm) await run(K('clock', 'bpm', clamp((bpm - 60) / 140), `${bpm} BPM suits ${Genres.get(p.genre)?.label || p.genre}`));
      A.think(A.stateName, plan ? plan.summary || 'Following Claude\'s plan.' : `Building a ${p.genre} patch shaped by the personality.`);
      if (!plan) await run({ do: 'transport', run: true });
      await runAll(acts);
      if (!E.running) await run({ do: 'transport', run: true });
      { const f = Theory.unfart('sound design check: no farty synths'); if (f.length && !A.abort) { A.log('sys', 'checking the sound design: avoiding farty, blatty synth settings'); await runAll(f); } }
      // make room: built-in voices this patch does not use leave the rack (they come back when a step needs them)
      if (!A.abort && E.order.length > 18) { const idle = ['geiger', 'fold', 'vcfq', 'chip', 'titan', 'acid', 'bodies', 'lead', 'slope', 'ent'].filter(id => E.mods[id] && !E.cables.some(c => c.from.mod === id || c.to.mod === id)); for (const id of idle.slice(0, E.order.length - 18)) { if (A.abort) break; await run({ do: 'remove', mod: id, why: 'not used in this patch: room for wildcards and effects' }); } }
      // effects and modulation on almost every design: tidy away unused ones first, then pick fresh ones
      if (!A.abort) { const idle = E.order.filter(id => (FXK.has(E.mods[id].kind) || MODK.has(E.mods[id].kind) || LOGK.has(E.mods[id].kind)) && !E.cables.some(c => c.from.mod === id || c.to.mod === id)); for (const id of idle) { if (A.abort) break; await run({ do: 'remove', mod: id, why: 'not part of this patch' }); } }
      A._want808 = (/808|conga|bongo|\btoms?\b|latin|percussion|electro|miami/i.test(task + ' ' + persona) || rnd() < ({ house: 0.85, trap: 0.8, acid: 0.7, techno: 0.65 }[p.genre] ?? 0.6));
      if (!A.abort && !E.mods.sc808 && routed('drums') && E.order.length < 25 && A._want808) { A.stateName = 'Adding the SC-808'; await runAll(L.sc808(p)); }
      if (!plan && !A.abort && rnd() < 0.9) await runAll(L.fxPack(p));
      if (!plan && !A.abort && rnd() < 0.85) await runAll(L.modPack(p));
      if (!plan && !A.abort && p.mode === 'perform' && rnd() < 0.6) await runAll(L.macroPack());
      // wildcards: one or two modules this recipe would not normally use, rotating through the least-used (directive 1A)
      if (!A.abort && /\bdj\b|\bcdj|\bdecks?\b|serato|turntabl|crossfad|beat.?match|my tracks?|my songs?/i.test(task) && !E.mods.cdj) { A.stateName = 'DJ decks'; await runAll(L.cdjOn()); }
      if (!A.abort) { const w = L.wildcards(p, 1 + (E.order.length < 22 && rnd() < 0.45 + p.tr.chaos * 0.3 ? 1 : 0)); if (w.length) { A.stateName = 'Wildcard modules'; await runAll(w); } }
      // every sound source through at least one effect: chorus, phaser, ensemble, echo, room or tape (directive 1B)
      if (!A.abort) { const fe = L.fxEvery(p); if (fe.length) { A.stateName = 'Effects on every sound'; await runAll(fe); } }
      if (!A.abort && p.mode !== 'tweak') await clearIdle(); // what the recipe left unused makes room for the ideas that follow
      // one or two logic ideas when they suit the song (always when the brief asks for logic): the sections reshape them
      if (!A.abort && !(plan && plan.logic === false)) { const lp = L.logicPack(p, { all: /\blogic\b|boolean/i.test(task) }); if (lp.length) { A.stateName = 'Patching logic'; await runAll(lp); } }
      // the SC-808 joins most designs, ahead of the effects while the rack has room,
      // otherwise right after the logic (always when the brief asks for 808s, congas or toms); Claude's plan may already have it
      if (!A.abort && !E.mods.sc808 && routed('drums') && E.order.length < 32 && A._want808) { A.stateName = 'Adding the SC-808'; await runAll(L.sc808(p)); }
      if (!A.abort && p.mode !== 'tweak') await clearIdle();
      if (!A.abort) await soundCheck(); // the last word: nothing is added to the patch after this
      Chance.note(E.order.filter(routed).map(id => E.mods[id].kind)); // the next songs lean away from these
      if (Mix.on && !A.abort) { A.stateName = 'Mixing'; await Mix.pass({ why: 'balance the new patch' }); }
    } else {
      // tweak: change targets from adjectives
      const t = task;
      if (/dark|darker|warm|muffl/i.test(t)) target.bright = clamp(ears.bright - 0.25);
      if (/bright|brighter|crisp|harsh/i.test(t)) target.bright = clamp(ears.bright + 0.25);
      if (/more energy|harder|heavier|louder|intense|aggress/i.test(t)) target.energy = clamp(ears.energy + 0.25);
      if (/calm|softer|chill|quiet|less/i.test(t)) target.energy = clamp(ears.energy - 0.25);
      const fast = t.match(/faster|slower/i); if (fast) await run(nudge('clock', 'bpm', /faster/i.test(t) ? 0.06 : -0.06, fast[0]));
      if (/geiger|radiation/i.test(t)) await runAll(L.geiger(p));
      if (/chip|8.?bit/i.test(t)) await runAll([P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'chip.NOTE'), { do: 'route', mod: 'chip', level: 0.5, send: 0.3 }]);
      if (/bell|string|marimba|physical/i.test(t)) await runAll(L.bodies(p, /string/i.test(t) ? 'STRING' : /marimba/i.test(t) ? 'MARIMBA' : bodyModel()));
      { const fxw = fxWords(t); if (fxw.length) await runAll(fxw); }
      if (/lfo|modulat|movement|wobble|evolv|massive|performer|chaos|attractor|macro/i.test(t)) await runAll(L.modPack(p, { kind: /performer|wobble/i.test(t) ? 'Performer' : /chaos|attractor/i.test(t) ? 'Attractor' : null, drama: /dramatic|extreme|wild|heavy/i.test(t) ? 1 : /subtle|gentle|slight/i.test(t) ? 0 : null }));
      if (/wobble|dubstep|bass/i.test(t) && !routed('titan')) await runAll(L.titan(p, true));
      if (/acid|303/i.test(t) && !routed('acid')) await runAll(L.acid(p));
      if (/grain|granular|texture|cloud|freeze/i.test(t) && !E.mods.grains) { const v = grainSources(); if (v.length) await runAll(L.grainsOn(pick(v))); }
      if (/swarm/i.test(t) && !E.mods.swarm && freeCV().length) await runAll(L.swarmTo(freeCV().slice(0, 3)));
      if (/random|marbles|generative/i.test(t) && !E.mods.marbles && idleVoices().length) await runAll(L.marblesLayer(p, pick(idleVoices())));
      if (/envelope|maths|contour|pluck|function gen/i.test(t) && !E.mods.contour && envTargets().length) await runAll(L.contourEnv(...pick(envTargets())));
      if (/euclid|polyrhythm|workout|clock div/i.test(t) && !E.mods.work && drumsOn()) await runAll(L.workoutDrums('RS', '1/16', 5, 0.85));
      if (/sample.?(and|&|n).?hold|s&h|toolbox|utilit/i.test(t) && !E.mods.tools && freeCV().length) await runAll(L.shTo(pick(freeCV()), 'clock.BEAT'));
      if (/\bdj\b|\bcdj|\bdecks?\b|serato|turntabl|crossfad|beat.?match|my tracks?|my songs?/i.test(t)) { if (!E.mods.cdj) await runAll(L.cdjOn()); else { const mv = /crossfad|mix|blend|transition/i.test(t) ? (MOVES['dj crossfade'].ok() ? 'dj crossfade' : 'dj bring in deck') : /roll/i.test(t) ? 'dj loop roll' : /tape stop|slow (it )?down/i.test(t) ? 'dj tape stop' : /revers|backwards/i.test(t) ? 'dj reverse swell' : /lo-?fi|sample rate|bit ?crush|crunch/i.test(t) ? 'dj lofi' : /wow|flutter|warp/i.test(t) ? 'dj wow' : /drive|saturat/i.test(t) ? 'dj drive' : /echo/i.test(t) ? 'dj echo out' : /backspin|brake|spin/i.test(t) ? 'dj backspin' : /resampl|sample/i.test(t) ? 'dj resample' : 'dj bring in deck'; if (MOVES[mv]) { try { if (mv === 'dj backspin' || MOVES[mv].ok()) await runAll(MOVES[mv].make()); } catch (e) { console.error(e); } } } }
      if (/logic|boolean|\bxor\b|\band gate|\bor gate|one.?hot|compar|threshold|edge|note.?off|gate|flip|toggle|latch|count|divid|mask|timing|one.?shot|delay the/i.test(t)) { const lp = L.logicPack(p, { all: true, fn: /\bxor\b/i.test(t) ? 'XOR' : /one.?hot/i.test(t) ? 'ONEHOT' : /\band\b/i.test(t) ? 'AND' : null }); if (lp.length) await runAll(lp); else await runAll(logicShift(/sparse|less|calm/i.test(t) ? 'break' : /busy|more|big|drop|chorus/i.test(t) ? 'drop' : 'verse', 'as asked')); }
      if (!E.running) await run({ do: 'transport', run: true });
    }
    if (A.abort) return finish();

    // song structure: plan the form and the first section, then the song engine runs on the bar line
    const djA = !!E.layers[0].mods.cdj?.decks?.some(d => d.track?.user); if (djA) A.log('sys', 'the CDJ decks play your tracks on Layer A, so the song stays on Layer A');
    const aOnly = djA || $('#layermode')?.value === 'a' || /(only|just)\s+(use\s+)?layer\s*a\b|layer\s*a\s+only|no\s+layer\s*b|without\s+layer\s*b/i.test(task);
    if (aOnly && E.hasLayer(1) && E.layers[1].bus.gain.value > 0.01) { Layers.crossfade(0, 2); A.log('sys', 'Layer A only: faded Layer B out'); }
    const twoLayers = A.songForm && p.mode !== 'tweak' && !aOnly;
    if (twoLayers && !A.abort) await buildLayerB(p);
    if (A.abort) return finish();
    if (A.songForm && p.mode !== 'tweak') { A.stateName = 'Arranging the song'; await toLayer(0); if (!(await Song.begin(p, { loop: p.mode !== 'perform', layers: twoLayers }))) A.songForm = null; }
    if (A.abort) return finish();

    if (p.mode === 'perform' && A.songForm) {
      A.stateName = 'Performing the song';
      await Song.performLoop(p);
      if (!A.abort) {
        A.stateName = 'Ending the set'; A.think('Ending the set', 'The song is over. Fading out and stopping the clock.');
        Song.stop();
        if (E.hasLayer(1)) { const other = 1 - E.V; if (E.layers[other].bus.gain.value > 0.01) E.fadeLayer(other, 0, 6); }
        await run(K('mixer', 'master', 0.05, 'fade out', 6000));
        await run({ do: 'transport', run: false });
        await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
        A.log('sys', 'song finished');
      }
    } else if (p.mode === 'perform') {
      const src = plan && Array.isArray(plan.sections) && plan.sections.length ? plan.sections.map(s => [s.name || 'Section', +s.fraction || 1 / plan.sections.length, clamp(+s.energy || 0.5), s.actions || []]) : ARC.map(a => [...a, null]);
      const tot = src.reduce((a, s) => a + s[1], 0); let acc = 0;
      A.sections = src.map(([name, frac, energy, acts]) => { const o = { name, frac: frac / tot, start: acc, energy: clamp(energy * (1 - p.tr.calm * 0.35) + p.tr.aggression * 0.08), acts }; acc += o.frac; return o; });
      A.startT = performance.now(); A.endT = A.startT + p.dur * 1000; drawTimeline();
      A.log('sys', `starting a ${fmtT(p.dur)} set in ${A.sections.length} sections`);
      let curSec = null;
      while (!A.abort && performance.now() < A.endT) {
        const f = (performance.now() - A.startT) / (A.endT - A.startT);
        const s = A.sections.find(x => f >= x.start && f < x.start + x.frac) || A.sections[A.sections.length - 1];
        if (s !== curSec) {
          curSec = s; A.stateName = `Performing · ${s.name}`; target.energy = s.energy;
          A.log('sys', `— <b>${esc(s.name)}</b> (energy target ${Math.round(s.energy * 100)}%) —`);
          const key = s.name.toLowerCase().replace(/[^a-z]/g, '');
          const role808 = Object.keys(LOGIC_ROLE).find(k => key.includes(k)) || (s.energy > 0.75 ? 'drop' : s.energy < 0.4 ? 'break' : 'verse');
          const scripted = [...(s.acts && s.acts.length ? s.acts : (SECTION_MOVES[Object.keys(SECTION_MOVES).find(k => key.includes(k))] || (() => []))()), ...logicShift(role808, s.name), ...sc808Shift(role808, s.name), ...ai.hwShift(role808)];
          A.think(A.stateName, `Entering ${s.name}. Aiming for ${Math.round(s.energy * 100)}% energy.`);
          await runAll(scripted);
          continue;
        }
        if (A.fixQueue.length) { await runAll(A.fixQueue.splice(0)); continue; }
        if (Mix.needs(E.L)) { await Mix.pass({ L: E.L, why: 'the balance drifted' }); continue; }
        if (E.order.length > 26) await clearIdle('it has fallen silent');
        await shapeOnce();
        const pause = (2200 + rnd() * 3500) * (1 + p.tr.calm) * (1 - p.tr.chaos * 0.4);
        await UI.sleep(pause);
      }
      if (!A.abort) {
        A.stateName = 'Ending the set'; A.think('Ending the set', 'Fading out and stopping the clock.');
        await run(K('mixer', 'master', 0.05, 'fade out', 6000));
        await run({ do: 'transport', run: false });
        await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
        A.log('sys', 'set finished');
      }
    } else {
      A.stateName = 'Listening and tuning';
      // a few ideas, each judged over a phrase of four bars; what does not help is taken back
      const n = p.mode === 'tweak' ? 3 : 2;
      for (let i = 0; i < n && !A.abort; i++) { if (A.fixQueue.length) await runAll(A.fixQueue.splice(0)); if (Mix.needs(E.L)) await Mix.pass({ L: E.L, why: 'the balance drifted' }); await shapeOnce(i === 0 ? 'first listen' : 'second listen', { len: 4 }); await ai.settled(); }
      if (!A.abort) { A.think('Patch ready', A.songForm ? `Done. The ${p.genre} song keeps playing and I keep writing each next section while it loops. Ask for changes, or run a live set.` : `Done. The ${p.genre} patch keeps playing. Ask for changes like "make it darker" or "add the geiger counter", or run a live set.`); A.log('sys', 'patch ready'); }
    }
    finish();
  };
  function finish() {
    if (A.abort) { A.think('Stopped', 'You stopped the AI. The patch keeps playing as it is.'); A.log('sys', 'stopped by you'); }
    A.sections = A.sections && !A.abort ? A.sections : A.sections; A.trial = null; Copilot.withdraw(); setBusy(false);
  }
  A.stop = () => { A.abort = true; Song.stop(); };
  // ----- hooks for the self-critic (critic.js) -----
  A.fixQueue = []; A.blocked = new Set();
  A.runAll = runAll; A.variation = variation; A.setBusy = setBusy; A.shapeOnce = shapeOnce; A.fmtT = fmtT;
  A.catalog = catalog; A.target = target; A.moves = MOVES; A.activeSeqs = activeSeqs; A.routed = routed; A.voiceCut = voiceCut;
  // the next-step field (nextstep.js) builds on the same recipes, key and safety rules
  A.kit = { parseBrief, L, keyOf, safeDepth, fullFx, MODT, PROC, idleVoices, setKey: k => { ai.songKey = k; }, finish: () => setBusy(false) };
  // run fixes now if the AI is idle, otherwise hand them to the performer between moves
  A.applyFixes = async function (list) {
    if (!list.length) return;
    if (A.busy) { A.fixQueue.push(...list); return; }
    A.abort = false; setBusy(true); A.stateName = 'Correcting course';
    try { await runAll(list); } finally { setBusy(false); }
  };
  // nudge the learned value of the moves made since the last critique
  A.creditMoves = function (r) {
    const names = A.movesSince || []; A.movesSince = [];
    for (const name of new Set(names)) { const q = A.q[name] || { v: 0, n: 0 }; q.v += 0.15 * (r - q.v); q.n++; A.q[name] = q; }
    if (names.length) { saveQ(); drawSkills(); }
    return names;
  };
  A.parseBrief = parseBrief;
})();
