// play.js: play the rack yourself. The computer keyboard and any MIDI keyboard can play every voice, hardware knobs
// can be learned onto any knob, and what you play can be written into a sequencer. A Keys module sends the same notes
// out of jacks. Play.phrase() gives the last thing you played, which the AI uses to trade phrases.
'use strict';
const Play = (() => {
  const E = Engine, ctx = E.ctx, $ = s => document.querySelector(s), h = UI.h, now = () => ctx.currentTime;
  const P = { on: false, target: null, layer: 0, oct: 4, vel: 0.8, chord: 'OFF', lock: false, hold: false, rec: null, log: [], midi: null, midiState: 'off', learn: false, map: {} };
  const ROW = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16 };
  const CH = { OFF: [0], POWER: [0, 7, 12], TRIAD: 't', '7TH': 's', OCT: [0, 12] };
  const down = new Map(); // what is sounding: source key -> { midis, targets }

  // ---------- where the notes go ----------
  const playable = L => E.within(L, () => E.order.filter(id => { const m = E.mods[id]; return m.ins.NOTE && m.kind !== 'Duet'; }));
  function target() {
    if (P.target && E.layers[P.layer].mods[P.target]) return E.layers[P.layer].mods[P.target];
    const ids = playable(E.V); P.layer = E.V; const heard = id => E.within(E.V, () => E.cables.some(c => c.from.mod === id)); const routed = ids.find(id => id === 'lead' && heard(id)) || ids.find(heard) || ids[0]; P.target = routed || null; // prefers a voice that is patched somewhere, so a key is heard
    return routed ? E.layers[E.V].mods[routed] : null;
  }
  const keyOf = () => { const id = E.within(P.layer, () => AI.activeSeqs?.()[0] || E.order.find(x => E.mods[x].kind === 'StepSeq')), m = E.layers[P.layer].mods[id]; return m ? { root: m.v('root'), scale: m.params.scale.choice } : { root: 0, scale: 'MINOR' }; };
  const inKey = (midi, k) => { const s = DSP.SCALES[k.scale]; for (let d = 0; d < 7; d++) for (const x of d ? [midi - d, midi + d] : [midi]) if (s.includes((((x - k.root) % 12) + 12) % 12)) return x; return midi; };
  function voicing(midi) {
    const k = keyOf(); if (P.lock) midi = inKey(midi, k); const c = CH[P.chord]; if (Array.isArray(c)) return c.map(x => midi + x);
    // triads and sevenths take their notes from the key, so every key gives a chord that belongs to the song
    const s = DSP.SCALES[k.scale], pc = (((midi - k.root) % 12) + 12) % 12; let i = s.indexOf(pc); if (i < 0) { midi = inKey(midi, k); i = s.indexOf((((midi - k.root) % 12) + 12) % 12); }
    const base = midi - DSP.degreeToSemi(k.scale, i); return (c === 's' ? [0, 2, 4, 6] : [0, 2, 4]).map(d => base + DSP.degreeToSemi(k.scale, i + d));
  }
  const DRUMKEYS = ['BD', 'RS', 'SD', 'CP', 'LT', 'CH', 'HT', 'OH', 'CY'];
  function noteOn(src, midi, vel = P.vel) {
    if (ctx.state !== 'running') { ctx.resume(); }
    if (down.has(src)) noteOff(src, true); const t = now() + 0.004, midis = voicing(midi), hit = [];
    const go = (m, port) => { E.within(m.layer ?? 0, () => { const held = !!m.release; m.ins[port].handler({ kind: 'note', time: t, midi: midis[0], midis: midis.length > 1 ? midis : undefined, dur: held ? 60 : 1.2, vel, acc: vel > 0.95 ? 1 : 0, live: true, stepId: -1 }); if (held) hit.push(m); }); };
    const m = target(); if (m) go(m, 'NOTE');
    for (const Ly of E.layers) for (const id of Ly.order) { const k = Ly.mods[id]; if (k.kind === 'Keys') { k.play(midis, t, vel); hit.push(k); } }
    down.set(src, { midis, hit }); E.audio.flush(); capture(midis, t, vel); paintKeys();
  }
  function noteOff(src, force) {
    const d = down.get(src); if (!d || (P.hold && !force)) return; down.delete(src);
    const t = now() + 0.004; for (const m of d.hit) E.within(m.layer ?? 0, () => m.release?.(d.midis, t)); E.audio.flush();
    for (const x of P.log.slice(-12)) if (d.midis.includes(x.midi) && !x.end) x.end = t; paintKeys();
  }
  function drumOn(i, vel) { for (const id of E.layers[P.layer].order) { const m = E.layers[P.layer].mods[id]; if (m.kind === 'Drums') { E.within(P.layer, () => m.hit(DRUMKEYS[i % DRUMKEYS.length], now() + 0.004, vel, -1)); E.audio.flush(); return; } } }
  P.allOff = () => { P.hold = false; for (const s of [...down.keys()]) noteOff(s, true); };

  // ---------- remember what was played, and write it into a sequencer ----------
  const stepAt = t => E.running ? E.step - (E.nextTime - t) / E.sixteenth() : t / E.sixteenth();
  function capture(midis, t, vel) {
    const step = stepAt(t); P.log.push(...midis.map(midi => ({ midi, t, step, vel, end: 0 }))); if (P.log.length > 600) P.log.splice(0, 200); P.last = performance.now(); E.fire('played', { midis, t, step, vel });
    if (P.rec) writeStep(P.rec, midis[0], step, vel);
  }
  // nearest sixteenth, as scale degrees of that sequencer, in the pattern it is playing
  function writeStep({ L, id }, midi, step, vel) {
    const m = E.layers[L].mods[id]; if (!m) { P.rec = null; return; } const len = m.v('len') + 1, i = ((Math.round(step) % len) + len) % len, st = m.pats[m.cur][i];
    Object.assign(st, { n: degree(m, midi), g: 1, a: vel > 0.95 ? 1 : 0 }); m.ui?.renderAll?.();
  }
  function degree(m, midi) { const base = 12 * (m.params.oct.choice + 1) + m.v('root'), sc = m.params.scale.choice; let best = 0, bd = 99; for (let d = -7; d <= 14; d++) { const x = Math.abs(base + DSP.degreeToSemi(sc, d + (+m.params.trans.choice || 0)) - midi); if (x < bd) { bd = x; best = d; } } return best; }
  P.degree = degree;
  // the notes played in the bars [from, to) as { step, midi, len }; used by the AI to answer you
  P.phrase = (from, to) => P.log.filter(n => n.step >= from - 0.5 && n.step < to - 0.5).map(n => ({ step: Math.max(0, Math.round(n.step) - from), midi: n.midi, vel: n.vel, len: Math.max(1, Math.round(((n.end || n.t + 0.2) - n.t) / E.sixteenth())) }));

  // ---------- computer keyboard ----------
  const typing = e => e.target.closest?.('textarea, select, input:not([type=range]):not([type=checkbox]), [contenteditable]');
  document.addEventListener('keydown', e => {
    if (!P.on || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return; const k = e.key.toLowerCase();
    if (k in ROW) { e.preventDefault(); e.stopPropagation(); noteOn('k' + k, 12 * (P.oct + 1) + ROW[k]); }
    else if (/^[1-9]$/.test(k)) { e.preventDefault(); drumOn(+k - 1, P.vel); }
    else if (k === 'z' || k === 'x') { P.oct = DSP.clamp(P.oct + (k === 'z' ? -1 : 1), 0, 7); redraw(); }
  }, true);
  document.addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (down.has('k' + k)) { e.stopPropagation(); noteOff('k' + k); } }, true);
  window.addEventListener('blur', () => { for (const s of [...down.keys()]) if (s[0] === 'k') noteOff(s); });

  // ---------- MIDI ----------
  try { P.map = JSON.parse(localStorage.getItem('patchmind.midimap') || '{}'); } catch (e) { P.map = {}; }
  const saveMap = () => { try { localStorage.setItem('patchmind.midimap', JSON.stringify(P.map)); } catch (e) { /* no storage */ } };
  let learnKnob = null;
  P.message = (d, dev = 'midi') => {
    const [st, a, b] = d, type = st >> 4, ch = st & 15;
    if (type === 9 && b > 0) { P.midiNote = performance.now(); ch === 9 ? drumOn(Math.max(0, a - 36), b / 127) : noteOn(`m${dev}${ch}.${a}`, a, 0.35 + b / 127 * 0.65); }
    else if (type === 8 || (type === 9 && !b)) noteOff(`m${dev}${ch}.${a}`);
    else if (type === 11) {
      if (a === 64) { const was = P.hold; P.hold = b > 63; if (was && !P.hold) for (const s of [...down.keys()]) if (s[0] === 'm') noteOff(s); return; }
      if (a === 123) { P.allOff(); return; }
      const cc = `${ch}.${a}`;
      if (learnKnob) { P.map[cc] = learnKnob; saveMap(); const { L, mod, key } = learnKnob, m = E.layers[L].mods[mod]; UI.flashMsg(`Hardware knob ${a} now turns ${m?.name} ${m?.params[key]?.label}`); setLearn(null); redraw(); }
      const t = P.map[cc], p = t && E.layers[t.L].mods[t.mod]?.params[t.key]; if (p && !p.locked) E.within(t.L, () => p.setNorm(b / 127));
    } else if (type === 14) for (const Ly of E.layers) for (const id of Ly.order) if (Ly.mods[id].kind === 'Keys') Ly.mods[id].bend(((b << 7 | a) - 8192) / 8192);
  };
  P.connectMidi = async () => {
    if (!navigator.requestMIDIAccess) { P.midiState = 'none'; redraw(); return; }
    try { P.midi = await navigator.requestMIDIAccess(); } catch (e) { P.midiState = 'blocked'; redraw(); return; }
    const hook = () => { P.midi.inputs.forEach(i => { i.onmidimessage = e => P.message(e.data, i.id.slice(0, 6)); }); P.midiState = P.midi.inputs.size ? 'on' : 'empty'; redraw(); };
    P.midi.onstatechange = hook; hook();
  };
  const setLearn = k => { document.querySelectorAll('.knob.learn').forEach(e => e.classList.remove('learn')); learnKnob = k; if (k) E.within(k.L, () => UI.knobs[k.mod + '.' + k.key]?.classList.add('learn')); };
  P.setLearnMode = on => { P.learn = on; document.body.classList.toggle('midilearn', on); setLearn(null); redraw(); };
  document.addEventListener('pointerdown', e => { if (!P.learn) return; const k = e.target.closest?.('.knob'); if (!k) return; e.preventDefault(); e.stopPropagation(); setLearn({ L: +k.closest('.mod').dataset.layer, mod: k.dataset.mod, key: k.dataset.key }); UI.flashMsg('Now move a knob or fader on your MIDI controller'); }, true);

  // ---------- the Keys module: the same notes as jacks ----------
  function Keys(id) {
    const m = new E.Module(id, { name: 'Keys', sub: 'your keyboard · notes, gate, velocity, bend', width: 230, stripe: '#f0e6c8', family: 'seq' });
    const src = () => { const c = ctx.createConstantSource(); c.offset.value = 0; c.start(); return c; }, pitch = src(), vel = src(), bend = src(), gate = src();
    m.p('bendr', { label: 'Bend range', min: 0, max: 1, def: 1, fmt: v => Math.round(v * 100) + '%' });
    m.p('glide', { label: 'CV glide', min: 0, max: 0.5, def: 0, fmt: v => Math.round(v * 1000) + 'ms' });
    m.outEvent('NOTE', 'what you play (chords travel down one cable)'); m.outEvent('GATE', 'a trigger for every key'); m.outAudio('PITCH', pitch, 'pitch as CV', true); m.outAudio('HELD', gate, '1 while a key is down', true); m.outAudio('VEL', vel, 'velocity', true); m.outAudio('BEND', bend, 'pitch wheel', true);
    let held = 0;
    m.play = function (midis, t, v) { held++; pitch.offset.setTargetAtTime((midis[0] - 48) / 36, t, this.v('glide') / 3 + 1e-4); vel.offset.setValueAtTime(v, t); gate.offset.setValueAtTime(1, t); E.within(this.layer ?? 0, () => { for (const i of this.outs.NOTE.targets) { const hold = !!i.mod.release; i.handler({ kind: 'note', time: t, midi: midis[0], midis: midis.length > 1 ? midis : undefined, dur: hold ? 60 : 1.2, vel: v, acc: 0, live: true, stepId: -1 }); } this.emit('GATE', { kind: 'trig', time: t, vel: v }); }); };
    m.release = function (midis, t) { held = Math.max(0, held - 1); if (!held) gate.offset.setValueAtTime(0, t); for (const i of this.outs.NOTE.targets) i.mod.release?.(midis, t); };
    m.bend = v => bend.offset.setTargetAtTime(v * m.v('bendr'), now(), 0.005);
    m.layout = [{ custom: 'keysart' }, { k: ['bendr', 'glide'], cls: 'kgrid c' }]; return m;
  }
  Mods.TYPES.Keys = { label: 'Keys (you play)', desc: 'the notes you play on the computer or MIDI keyboard: NOTE (chords too), GATE, PITCH, HELD, VEL and BEND outputs', prefix: 'keys', make: id => Keys(id) };
  UI.customs.keysart = (m, el) => { const b = h('button', 'btn', 'Keyboard settings'); b.type = 'button'; b.dataset.pop = ''; b.onclick = () => Session.openPanel('keys', b); el.append(b); };

  // ---------- panel ----------
  let box = null; const redraw = () => { if (box?.isConnected) draw(); };
  function paintKeys() { const s = new Set([...down.values()].flatMap(d => d.midis)); box?.querySelectorAll('.pk').forEach(k => k.classList.toggle('on', s.has(+k.dataset.m))); }
  function draw() {
    const p = box, B = Session.btn; p.innerHTML = ''; p.append(h('h3', '', 'Play it yourself'));
    const sel = (lab, opts, val, fn) => { const l = h('label', 'popsel'); l.append(h('span', '', lab)); const s = h('select'); for (const [v, t] of opts) { const o = h('option'); o.value = v; o.textContent = t; if (v === val) o.selected = true; s.append(o); } s.onchange = () => { fn(s.value); s.blur(); }; l.append(s); return l; };
    const chk = (lab, on, fn) => { const l = h('label', 'check'), c = h('input'); c.type = 'checkbox'; c.checked = on; c.onchange = () => { fn(c.checked); c.blur(); }; l.append(c, document.createTextNode(' ' + lab)); return l; };
    target(); const vs = []; for (const L of [0, 1]) for (const id of playable(L)) vs.push([L + ':' + id, E.layers[L].mods[id].name + (L ? ' (B)' : '')]);
    p.append(chk('Computer keyboard plays notes (A to ; keys, 1 to 9 drums, Z and X octave)', P.on, v => { P.on = v; btn(); }));
    const g = h('div', 'popgrid'); g.append(sel('Voice', vs, P.layer + ':' + P.target, v => { const i = v.indexOf(':'); P.layer = +v.slice(0, i); P.target = v.slice(i + 1); }), sel('Chord', Object.keys(CH).map(c => [c, c === 'OFF' ? 'Single notes' : c === 'TRIAD' ? 'Triads in key' : c === '7TH' ? 'Sevenths in key' : c === 'OCT' ? 'Octaves' : 'Power chords']), P.chord, v => { P.chord = v; }));
    const seqs = [['', 'Do not record']]; for (const L of [0, 1]) for (const id of E.layers[L].order) if (E.layers[L].mods[id].kind === 'StepSeq') seqs.push([L + ':' + id, E.layers[L].mods[id].name + (L ? ' (B)' : '')]);
    g.append(sel('Record steps into', seqs, P.rec ? P.rec.L + ':' + P.rec.id : '', v => { P.rec = v ? { L: +v[0], id: v.slice(2) } : null; }), sel('Loudness', [[0.5, 'Soft'], [0.8, 'Medium'], [1, 'Hard']].map(([a, b]) => [String(a), b]), String(P.vel), v => { P.vel = +v; })); p.append(g);
    p.append(chk('Stay in the key of the song', P.lock, v => { P.lock = v; }));
    const kb = h('div', 'pianokeys'), base = 12 * (P.oct + 1); for (let i = 0; i < 25; i++) { const k = h('button', 'pk' + ([1, 3, 6, 8, 10].includes(i % 12) ? ' b' : '')); k.type = 'button'; k.dataset.m = base + i; k.setAttribute('aria-label', DSP.NOTE_NAMES[i % 12] + (P.oct + Math.floor(i / 12))); k.onpointerdown = e => { e.preventDefault(); k.setPointerCapture(e.pointerId); noteOn('p' + i, base + i); }; k.onpointerup = k.onpointercancel = () => noteOff('p' + i); kb.append(k); }
    p.append(kb); const st = { off: 'Not connected', on: P.midi ? [...P.midi.inputs.values()].map(i => i.name).join(', ') : '', empty: 'No MIDI device found. Plug one in and it will appear here.', none: 'This browser has no MIDI support. Chrome, Edge and Firefox do.', blocked: 'MIDI is blocked on this page. A copy opened outside Claude can use it.' }[P.midiState];
    p.append(h('h3', '', 'MIDI')); const row = h('div', 'poprow'); const s = h('span', 'hint'); s.textContent = st; if (P.midiState !== 'on') row.append(B('Connect MIDI', P.connectMidi)); row.append(s); p.append(row);
    if (P.midiState === 'on') { const n = Object.keys(P.map).length, r2 = h('div', 'poprow'); r2.append(B(P.learn ? 'Done learning' : 'Learn a knob', () => P.setLearnMode(!P.learn), P.learn ? 'primary' : ''), B('Forget all', () => { P.map = {}; saveMap(); redraw(); }), h('span', 'hint', `${n} knob${n === 1 ? '' : 's'} learned`)); p.append(r2); }
  }
  const btn = () => $('#keysbtn').classList.toggle('lit', P.on);
  P.setKeys = on => { P.on = !!on; btn(); };
  Session.PANELS.keys = p => { box = p; draw(); };
  $('#keysbtn').onclick = e => { if (!P.on) { P.on = true; btn(); } Session.openPanel('keys', e.currentTarget); };
  return Object.assign(P, { noteOn, noteOff, keyOf, getTarget: target, voicing });
})();
