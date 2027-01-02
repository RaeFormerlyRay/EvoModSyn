// aihands.js: carries out actions with the two on-screen hands (turn, patch, program, add, route), remembers them for undo, and builds Layer B.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const { E, clamp, rnd, pick, esc, saveQ, drawSkills } = ai;

  // ======================= ACTION EXECUTOR =======================
  const speedMs = ms => ms;
  const split = s => { const [mod, port] = String(s).split('.'); return { mod, port }; };
  const normFor = (p, to) => {
    if (typeof to === 'string') { const n = p.normOf(to); if (n != null) return n; const num = parseFloat(to); if (!isNaN(num)) return clamp(num); return null; }
    if (typeof to === 'number') { if (p.steps) { const n = p.normOf(String(to)); if (n != null) return n; } return clamp(to); }
    return null;
  };
  const MIXCH = { acid: 1, drums: 2, titan: 3, lead: 4, chip: 5, bodies: 6, vcfq: 7, fold: 7, geiger: 8 };

  // Rae's rule: never any bell sounds. rules.js names the settings the AI may not choose, from any source.
  const BELLISH = SoundRules.NEVER, BANNED = (m, key, to) => SoundRules.banned(m?.kind, key, to);
  A.BELLISH = BELLISH;
  // the built-in modules: when a step needs one that was removed from the rack, it comes back first
  const CORE_MODS = { seq1: ['StepSeq', { name: 'Sequencer A', stripe: '#f2b632' }], seq2: ['StepSeq', { name: 'Sequencer B', stripe: '#3e8ef0' }], ent: ['Entropy'], drums: ['Drums'], acid: ['Analog', { model: 'ACID', name: 'Voice 303', stripe: '#f2b632' }], lead: ['Analog', { model: 'JOVE', name: 'Voice Poly', stripe: '#3e8ef0' }], geiger: ['Geiger'], titan: ['Titan'], chip: ['Chip'], bodies: ['Bodies'], slope: ['Slope'], fold: ['Fold'], vcfq: ['VCFQ'] };
  async function run(a, h = 0) {
    if (typeof Tutor !== 'undefined' && Tutor.on && !a.tutored && !A.abort) return Tutor.step(a, h, () => run({ ...a, tutored: true }, h)); // Tutor Mode explains each step
    const HU = UI.hand(h);
    if (A.abort) return;
    try {
      if (!['add', 'remove', 'unpatch', 'say'].includes(a.do)) for (const v of [a.mod, a.from, a.to, a.into]) {
        const id = typeof v === 'string' && v.split('.')[0];
        if (id && !E.mods[id] && CORE_MODS[id]) { const [type, o = {}] = CORE_MODS[id]; await run({ do: 'add', type, id, ...o, why: 'this step needs it back in the rack' }, h); }
      }
      switch (a.do) {
        case 'say': A.think(A.stateName || 'Thinking', a.text); A.log('sys', esc(a.text)); await UI.sleep(500 * UI.speed); break;
        case 'knob': {
          const m = E.mods[a.mod], p = m?.params[a.key];
          if (!p) { A.log('err', `skipped unknown knob ${esc(a.mod)}.${esc(a.key)}`); break; }
          if (p.locked) { A.log('sys', `left ${esc(m.name)} ${esc(p.label)} alone: you locked it`); break; }
          if (BANNED(m, a.key, a.to)) { a = { ...a, to: SoundRules.instead(m.kind) }; A.log('sys', `no bells: ${esc(m.name)} gets ${a.to} instead`); }
          const n = normFor(p, a.to); if (n == null) { A.log('err', `skipped ${esc(a.mod)}.${esc(a.key)}: bad value`); break; }
          if (Math.abs(n - p.n) < 0.004) break;
          const before = p.display();
          remember({ kind: 'knob', mod: a.mod, key: a.key, from: p.n, h });
          await HU.aiKnob(a.mod, a.key, n, a.ms);
          A.log('act', `<b>turn</b> ${m.name} ${p.label} ${esc(before)} → ${esc(p.display())}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'patch': {
          const from = split(a.from), to = split(a.to);
          if (!E.canConnect(from, to)) { A.log('err', `skipped patch ${esc(a.from)} → ${esc(a.to)} (jacks do not match)`); break; }
          { const old = E.findCable(to.mod, to.port); remember({ kind: 'patch', to, prev: old && { from: { ...old.from }, to: { ...old.to } }, h }); }
          await HU.aiPatch(from, to);
          A.log('act', `<b>patch</b> ${E.mods[from.mod].name} ${from.port} → ${E.mods[to.mod].name} ${to.port}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'unpatch': {
          const to = split(a.to), c = E.findCable(to.mod, to.port);
          if (c) { await HU.aiUnpatch(c); A.log('act', `<b>unplug</b> ${E.mods[c.from.mod].name} ${c.from.port} ✕ ${E.mods[to.mod].name} ${to.port}${a.why ? ' · ' + esc(a.why) : ''}`); }
          break;
        }
        case 'steps': case 'pattern': {
          const m = E.mods[a.mod]; if (!m?.pats) { A.log('err', `skipped pattern for ${esc(a.mod)} (not a step sequencer)`); break; }
          const pi = a.pat == null ? m.cur : patIx(a.pat); if (pi < 0) break;
          const fit = (arr, d) => { const o = (arr || []).slice(0, 16); while (o.length < 16) o.push(d); return o; };
          const notes = fit(a.notes, null), probs = fit(a.probs, 1), rats = fit(a.ratchets, 1);
          const acc = new Set(a.accents || []), sl = new Set(a.slides || []);
          const L = 'ABCDEFGH'[pi];
          if (pi !== m.cur) { await HU.aiPoint(m.ui.pbs[pi], a.mod, `edit ${m.name} pattern ${L}`); if (!m.ui) break; m.view = pi; m.ui.renderAll(); } // removed while the hand was on its way
          await HU.aiCells(m.ui.cells, a.mod, `program ${m.name} pattern ${L}`, i => {
            const v = notes[i], cur = m.pats[pi][i];
            m.pats[pi][i] = { n: v == null ? cur.n : clamp(Math.round(v), -7, 14), g: v == null ? 0 : 1, a: acc.has(i) ? 1 : 0, s: sl.has(i) ? 1 : 0, p: clamp(+probs[i] || (probs[i] === 0 ? 0 : 1)), r: clamp(Math.round(+rats[i] || 1), 1, 4) };
            m.ui?.renderAll(); // the module can leave the rack mid-edit (reset, abort)
          });
          m.view = null; m.ui?.renderAll();
          A.log('act', `<b>program</b> ${m.name} ${L}: ${notes.map((v, i) => v == null ? '·' : v + (rats[i] > 1 ? '×' + rats[i] : '')).join(' ')}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'copy': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const f = patIx(a.from), t = patIx(a.to); if (f < 0 || t < 0 || f === t) break;
          await HU.aiPoint(m.ui.pbs[f], a.mod, `copy pattern ${'ABCDEFGH'[f]}`); await HU.aiPoint(m.ui.pbs[t], a.mod, `paste into ${'ABCDEFGH'[t]}`);
          m.pats[t] = m.pats[f].map(s => ({ ...s })); m.ui.renderAll();
          A.log('act', `<b>copy</b> ${m.name} pattern ${'ABCDEFGH'[f]} → ${'ABCDEFGH'[t]}`);
          break;
        }
        case 'select': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const pi = patIx(a.pat); if (pi < 0 || (pi === m.cur && m.next == null)) break;
          if (m.songOn) { await HU.aiPoint(m.ui.songBtn, a.mod, 'leave song mode'); m.setSong(null, false); }
          await HU.aiPoint(m.ui.pbs[pi], a.mod, `${m.name}: switch to ${'ABCDEFGH'[pi]}`);
          m.queue(pi);
          A.log('act', `<b>switch</b> ${m.name} to pattern ${'ABCDEFGH'[pi]}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'song': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const chain = (a.chain || []).map(c => Array.isArray(c) ? { pat: patIx(c[0]), rep: +c[1] || 1 } : { pat: patIx(c.pat), rep: +c.rep || 1 }).filter(c => c.pat >= 0);
          await HU.aiPoint(m.ui.songBtn, a.mod, `${m.name}: write the song`);
          m.setSong(chain.length ? chain : null, a.on == null ? true : a.on);
          A.log('act', `<b>song</b> ${m.name}: ${m.song.map(e => 'ABCDEFGH'[e.pat] + '×' + e.rep).join(' → ')} ${m.songOn ? '(song mode on)' : '(off)'}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'add': {
          if (a.id && E.mods[a.id]) break;
          if (!Mods.TYPES[a.type]) { A.log('err', `skipped adding unknown module type "${esc(a.type)}"`); break; }
          if (E.order.length >= E.RACK + (a.over ? 1 : 0)) { A.log('err', `the rack is full (${E.RACK} modules), skipped adding`); break; } // a.over: Bounce may take one slot more, since it frees slots
          const id = UI.createModule(a.type, { id: a.id, model: a.model, name: a.name, stripe: a.stripe });
          const el = UI.modEls[id]; U_scroll(el);
          await UI.sleep(350 * UI.speed);
          await HU.aiPoint(el.querySelector('.nm'), id, `add ${E.mods[id].name}`);
          A.log('act', `<b>add module</b> ${esc(E.mods[id].name)} (${id})${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'remove': {
          const m = E.mods[a.mod]; if (!m || ['clock', 'mixer', 'monitor'].includes(a.mod)) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.modx') || UI.modEls[a.mod], a.mod, `remove ${m.name}`);
          UI.removeModule(a.mod); A.log('act', `<b>remove module</b> ${esc(m.name)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'drums': case 'drumbank': {
          // one instrument ("drums") or a whole bank ("drumbank": rows {BD: 'x...'}; missing rows are cleared)
          const did = a.mod && E.mods[a.mod]?.INST ? a.mod : 'drums', m = E.mods[did]; if (!m) break;
          const bi = a.pat == null ? (m.view ?? m.cur) : patIx(a.pat); if (bi < 0) break;
          const rows = a.do === 'drumbank' ? Object.fromEntries(m.INST.map(ins => [ins, (a.rows || {})[ins] || ''])) : { [String(a.inst).toUpperCase()]: a.pattern };
          if (/x/i.test(rows.CB || '') && SoundRules.cowbell(m)) { delete rows.CB; if (a.do === 'drums') break; } // never a cowbell
          const changed = [];
          for (const [ins, txt] of Object.entries(rows)) { const r = m.INST.indexOf(ins); if (r < 0) continue; const pat = String(txt || '').padEnd(16, '.').slice(0, 16); for (let s = 0; s < 16; s++) { const v = pat[s] === 'X' ? 2 : (pat[s] === 'x' || pat[s] === 'o') ? 1 : 0; if (v !== m.pats[bi][r][s]) changed.push([r, s, v]); } }
          if (!changed.length) break;
          const L = 'ABCDEFGH'[bi], other = bi !== m.cur;
          if (other) { await HU.aiPoint(m.ui.pbs[bi], did, `edit drum pattern ${L}`); m.view = bi; m.ui.renderGrid(); }
          await HU.aiCells(changed.map(([r, s]) => m.ui.cells[r][s]), did, a.do === 'drumbank' ? `write drum pattern ${L}` : `write ${a.inst} pattern`, i => { const [r, s, v] = changed[i]; m.pats[bi][r][s] = v; m.ui.renderGrid(); }, a.fast ? 25 : 70);
          if (other) { m.view = null; m.ui.renderGrid(); }
          A.log('act', a.do === 'drumbank' ? `<b>${did === 'drums' ? 'drums' : esc(m.name)}</b> pattern ${L}: ${esc(Object.entries(rows).filter(([, v]) => v && /[xX]/.test(v)).map(([k]) => k).join(' '))}${a.why ? ' · ' + esc(a.why) : ''}` : `<b>${did === 'drums' ? 'drums' : esc(m.name)}</b> ${esc(a.inst)} ${esc(rows[String(a.inst).toUpperCase()])}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'mute': {
          const did = a.mod && E.mods[a.mod]?.INST ? a.mod : 'drums', m = E.mods[did]; if (!m) break;
          const r = m.INST.indexOf(String(a.inst).toUpperCase()); if (r < 0) break;
          if (m.mute[r] === !!a.on) break;
          await HU.aiPoint(m.ui.labels[r], did, `${a.on ? 'mute' : 'unmute'} ${a.inst}${did === 'drums' ? '' : ' on ' + m.name}`);
          m.mute[r] = !!a.on; m.ui.renderGrid();
          A.log('act', `<b>${a.on ? 'mute' : 'unmute'}</b> ${esc(a.inst)}${did === 'drums' ? '' : ' (' + esc(m.name) + ')'}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'transport': {
          if (!!a.run === E.running) break;
          const btn = UI.modEls.clock.querySelector('button');
          await HU.aiPoint(btn, 'clock', a.run ? 'start the clock' : 'stop the clock');
          a.run ? E.start() : E.stop(); A.log('act', `<b>${a.run ? 'start' : 'stop'}</b> clock`); break;
        }
        case 'route': { // send a module's output into a free mixer channel (adds a mixer if every channel is taken)
          let port = a.port || 'OUT', srcMod = a.mod;
          for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === srcMod && c.from.port === port && isFx(c.to.mod) && !isTap(c)); if (!c) break; srcMod = c.to.mod; port = 'OUT'; }
          const ex = E.cables.find(c => c.from.mod === srcMod && c.from.port === port && E.mods[c.to.mod]?.kind === 'Mixer');
          let mix, ch;
          if (ex) { mix = ex.to.mod; ch = +ex.to.port.slice(2); }
          else if (a.ch) { mix = 'mixer'; ch = a.ch; }
          else if (MIXCH[a.mod] && !E.findCable('mixer', 'IN' + MIXCH[a.mod])) { mix = 'mixer'; ch = MIXCH[a.mod]; }
          else { const f = freeSlot(); if (f) [mix, ch] = f; else { mix = await addMixer(h); ch = 1; } }
          if (!mix) break;
          if (!ex) await run({ do: 'patch', from: `${srcMod}.${port}`, to: `${mix}.IN${ch}`, why: a.why || 'into the mix' }, h);
          if (a.level != null) await run({ do: 'knob', mod: mix, key: 'l' + ch, to: a.level }, h);
          if (a.send != null) await run({ do: 'knob', mod: mix, key: 's' + ch, to: a.send }, h);
          break;
        }
        case 'mod': { // drop a modulation cable on a knob, then open up its depth
          const from = split(a.from), [tm, tk] = String(a.to).split('.'), m = E.mods[tm], p = m?.params[tk];
          if (!p || !E.mods[from.mod]?.outs[from.port]) { A.log('err', `skipped modulation ${esc(a.from)} → ${esc(a.to)} (no such knob or output)`); break; }
          if (!p.modable) { A.log('err', `skipped modulation: ${esc(m.name)} ${esc(p.label)} cannot be modulated`); break; }
          const to = { mod: tm, port: '@' + tk }, d = clamp(a.depth ?? (p.steps ? p.modDepth || 0.5 : 0.25), -1, 1);
          { const old = E.findCable(tm, to.port); remember({ kind: 'patch', to, prev: old && { from: { ...old.from }, to: { ...old.to } }, h }); }
          if (!E.findCable(tm, to.port)) E.setModDepth(tm, tk, 0);
          await HU.aiPatch(from, to, `modulate ${m.name} ${p.label}`);
          await modDepthTo(HU, tm, tk, d, a.ms);
          A.log('act', `<b>modulate</b> ${esc(m.name)} ${esc(p.label)} with ${esc(E.mods[from.mod].name)} ${from.port}, depth ${d >= 0 ? '+' : ''}${Math.round(d * 100)}%${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'moddepth': {
          const m = E.mods[a.mod], p = m?.params[a.key]; if (!p || !E.findCable(a.mod, '@' + a.key)) break;
          const d0 = p.modDepth, d = clamp(a.depth, -1, 1); if (Math.abs(d - d0) < 0.01) break;
          await modDepthTo(HU, a.mod, a.key, d, a.ms);
          A.log('act', `<b>mod depth</b> ${esc(m.name)} ${esc(p.label)} ${Math.round(d0 * 100)}% → ${Math.round(d * 100)}%${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'unmod': { const c = E.findCable(a.mod, '@' + a.key); if (c) { await HU.aiUnpatch(c, `stop modulating ${E.mods[a.mod].params[a.key].label}`); A.log('act', `<b>unmodulate</b> ${esc(E.mods[a.mod].name)} ${esc(E.mods[a.mod].params[a.key].label)}${a.why ? ' · ' + esc(a.why) : ''}`); } break; }
        case 'insert': { // put an effect after a module's output, before wherever that output went
          if (!Mods.TYPES[a.type] || !E.mods[a.into]) { A.log('err', `skipped insert ${esc(a.type)} after ${esc(a.into)}`); break; }
          if (E.order.length >= E.RACK) { A.log('err', `the rack is full (${E.RACK} modules), skipped the effect`); break; }
          if (a.ifBare) { // only if this output still goes straight into the mixer (directive 1B: every sound through an effect)
            if (ai.PROC.has(E.mods[a.into].kind)) break;
            const c0 = E.cables.find(c => c.from.mod === a.into && c.from.port === (a.port || 'OUT') && c.to.port[0] !== '@' && !isTap(c));
            if (!c0 || E.mods[c0.to.mod]?.kind !== 'Mixer') break;
            if (a.lazy) { const f = ai.fullFx(a.into, A.prof, a.port); a = { ...a, type: f.type, set: f.set, why: f.why }; }
          }
          let cur = { mod: a.into, port: a.port || 'OUT' };
          for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod) && !isTap(c)); if (!c) break; cur = { mod: c.to.mod, port: 'OUT' }; }
          const outs = E.cables.filter(c => c.from.mod === cur.mod && c.from.port === cur.port && c.to.port[0] !== '@'), dest = outs.find(c => !isTap(c)) || outs[0];
          const id = a.id && !E.mods[a.id] ? a.id : E.newId(Mods.TYPES[a.type].prefix);
          await run({ do: 'add', type: a.type, id, why: a.why || `${Mods.TYPES[a.type].label} on ${E.mods[a.into].name}` }, h);
          if (!E.mods[id]) break;
          for (const [k, v] of Object.entries(a.set || {})) if (E.mods[id].params[k]) E.mods[id].params[k].setNorm(normFor(E.mods[id].params[k], v) ?? E.mods[id].params[k].n);
          if (dest) await run({ do: 'patch', from: `${id}.OUT`, to: `${dest.to.mod}.${dest.to.port}`, why: 'the effect takes over the old path' }, h);
          await run({ do: 'patch', from: `${cur.mod}.${cur.port}`, to: `${id}.IN`, why: `${E.mods[cur.mod].name} into ${E.mods[id].name}` }, h);
          if (['Petri', 'Smudge'].includes(a.type)) await run({ do: 'patch', from: 'clock.CLK', to: `${id}.CLK`, why: 'its loops and repeats stay in time' }, h);
          if (!dest) await run({ do: 'route', mod: id, level: 0.5, send: 0.2 }, h);
          for (const k of Object.keys(a.set || {}).slice(0, 2)) await run(ai.K(id, k, a.set[k]), h); // show the two settings that matter most
          break;
        }
        case 'type': { // type a line into Scrawl, a few characters at a time, so you can watch it being written
          const m = E.mods[a.mod]; if (!m?.setLine) break;
          await HU.aiPoint(UI.modEls[a.mod]?.querySelectorAll('.scrawl-in')[a.lane] || UI.modEls[a.mod]?.querySelector('.nm'), a.mod, `type lane ${a.lane + 1} of ${m.name}`);
          const txt = String(a.text || ''), n = Math.min(6, Math.max(1, Math.ceil(txt.length / 4)));
          for (let k = 1; k <= n; k++) { m.setLine(a.lane, txt.slice(0, Math.ceil(txt.length * k / n)) + (k < n ? m.lines[a.lane].slice(Math.ceil(txt.length * k / n)) : '')); if (k < n) await new Promise(z => setTimeout(z, 60 * (UI.speed || 1))); }
          A.log('act', `<b>type</b> ${esc(m.name)} lane ${a.lane + 1}: <code>${esc(txt)}</code>${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'chords': { // write a progression into Dial
          const m = E.mods[a.mod]; if (!m?.setProg) break;
          await HU.aiPoint(UI.modEls[a.mod]?.querySelector('canvas') || UI.modEls[a.mod]?.querySelector('.nm'), a.mod, `write chords into ${m.name}`);
          m.setProg(a.prog); A.log('act', `<b>chords</b> ${esc(m.name)}: ${esc(a.prog.map((c, i) => m.chordLabel(i)).join(' → '))}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'drummute': { // mute or unmute one drum of the drum machine (for a voice that replaces it)
          const d = E.mods[a.mod || 'drums'], I = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CB', 'CY'].indexOf(a.inst); if (!d?.mute || I < 0) break;
          d.mute[I] = !!a.on; if (a.by && E.mods[a.by]) E.mods[a.by].took = !!a.on; d.ui?.renderGrid?.(); A.log('act', `<b>${a.on ? 'mute' : 'unmute'}</b> ${esc(d.name)} ${esc(a.inst)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'bounce': { // record a part onto a Bounce track; when the loop is on tape, run a.then (remove the original)
          const B = E.mods[a.mod], k = a.track; if (!B?.record || !E.mods[a.from.split('.')[0]]) break;
          await run({ do: 'patch', from: a.from, to: `${a.mod}.IN${k + 1}`, why: 'the part goes to tape as well' }, h);
          if (a.gain != null) B.params['t' + (k + 1)].setNorm(clamp(a.gain));
          if (a.then?.length) B.after[k] = () => { if (E.mods[a.mod]) runAll(a.then); };
          B.record(k, a.bars); A.log('act', `<b>bounce</b> ${esc(E.mods[a.from.split('.')[0]].name)} → ${esc(B.name)} track ${k + 1}, ${a.bars} bar${a.bars > 1 ? 's' : ''}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'pads': { // Palm: set the pad heights, then press pads one by one (in SEQ the walk jumps to each)
          const m = E.mods[a.mod]; if (!m?.setPads) break;
          if (a.values) { await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `shape ${m.name}'s pads`); m.setPads(a.values, a.skip); A.log('act', `<b>pads</b> ${esc(m.name)} reshaped${a.why ? ' · ' + esc(a.why) : ''}`); }
          for (const [j, i] of (a.press || []).entries()) { if (AI.abort || !E.mods[a.mod]) break; if (j) await UI.sleep((a.gap || 0.8) * 1000 * UI.speed); m.press(i); A.log('act', `<b>press</b> ${esc(m.name)} pad ${i + 1}${a.why && !j ? ' · ' + esc(a.why) : ''}`); }
          break;
        }
        case 'stages': {
          const m = E.mods[a.mod]; if (!m?.setStages) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `program ${m.name}'s stages`);
          m.setStages(a.stages); A.log('act', `<b>stages</b> ${esc(m.name)}: ${esc(a.stages.map(s => (s.gate === 'REST' ? '–' : s.deg) + (s.pul > 1 ? '×' + s.pul : '') + (s.rat > 1 ? 'r' : '')).join(' '))}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'program': { // program a hardware-style module's own data: { mod, call, args }
          const m = E.mods[a.mod], args = Array.isArray(a.args) ? a.args : []; if (!m) break;
          const DO = { write: 'writes a pattern', load: 'loads a sound', sound: 'shapes a sound', queue: 'lines up the next pattern', setSteps: 'sets the steps', setSeq: 'sets the sequences', setMatrix: 'patches the matrix', drop: 'drops a note in', record: 'records a loop', grab: 'grabs the last bar', press: 'presses a pad', speed: 'changes a loop\'s speed', mute: 'mutes or unmutes a track', line: 'writes a line', dance: 'sends a part on or off the floor' };
          if (!DO[a.call]) { A.log('err', `skipped program ${esc(a.call)}: not something a module can be told`); break; }
          if (a.why) await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `${m.name}: ${DO[a.call]}`);
          if (a.call === 'mute') { if (m.tr?.[args[0]]) { m.tr[args[0]].mute = !!args[1]; m.ui?.redraw?.(); } }
          else if (a.call === 'line') m.setData?.({ line: args[0] });
          else if (typeof m[a.call] === 'function') m[a.call](...args); else break;
          if (a.why) A.log('act', `<b>program</b> ${esc(m.name)} ${DO[a.call]} · ${esc(a.why)}`);
          break;
        }
        case 'scribe': {
          const m = E.mods[a.mod || 'scribe']; if (!m?.draw) break;
          m.draw(a.shape || 'CIRCLE'); A.log('act', `<b>scribe</b> ${esc(m.name)} draws a ${esc((a.shape || 'circle').toLowerCase())}`);
          break;
        }
        case 'performer': {
          const m = E.mods[a.mod], l = (a.lane || 1) - 1; if (!m?.setPreset || !LFO.PRESETS[a.preset]) break;
          const nx = LFO.PRESETS[a.preset]();
          if (m.ui?.cells) await HU.aiCells(m.ui.cells[l], a.mod, `${m.name} lane ${l + 1}: ${a.preset}`, i => { m.lanes[l][i] = nx[i]; m.ui.render(); }, 45);
          m.lanes[l] = nx; m.preset[l] = a.preset; m.ui?.render?.();
          A.log('act', `<b>performer</b> ${esc(m.name)} lane ${l + 1} → ${esc(a.preset)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'build': {
          const m = E.mods[a.mod]; if (!m?.startBuild) break;
          if (m.ui?.btn) await HU.aiPoint(m.ui.btn, a.mod, `${m.name}: build over ${a.bars || m.params.bars.choice}`);
          if (m.startBuild(a.bars)) A.log('act', `<b>build</b> ${esc(m.name)} rises over ${a.bars || m.params.bars.choice}${typeof (a.bars) === 'number' ? ' bars' : ''}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'fire': {
          const m = E.mods[a.mod]; if (!m?.fire) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `${m.name}: ${a.type || 'glitch'}`);
          m.fire(E.ctx.currentTime + 0.05, a.type, a.beats); A.log('act', `<b>glitch</b> ${esc(m.name)} ${esc(a.type || m.params.type.choice)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'cdj': { // press a button on a CDJ deck (cdj.js): the hand goes to the button, the button lights up
          const m = E.mods[a.mod || 'cdj'], d = a.deck | 0; if (!m?.djOp) break;
          const bk = { start: 'play', stop: 'play', hot: 'hot' + (a.arg | 0), delhot: 'hot' + (a.arg | 0), loopoff: 'loop', unroll: 'roll', spin: 'brake', jump: (a.arg || 1) < 0 ? 'jumpb' : 'jumpf', bend: (a.arg || 0) < 0 ? 'bendm' : 'bendp' }[a.op] || a.op;
          const el = m.ui?.btns?.[d]?.[bk]; await HU.aiPoint(el?.isConnected ? el : UI.modEls[m.id].querySelector('.nm'), m.id, `${m.name} ${'AB'[d]}: ${a.label || a.op}`);
          const r = m.djOp(d, a.op, a.arg);
          if (r) A.log('act', `<b>deck ${'AB'[d]}</b> ${esc(r)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'wait': await UI.sleep((a.sec || 1) * 1000); break;
        default: A.log('err', `skipped unknown action "${esc(a.do)}"`);
      }
    } catch (e) { if (A.abort) return; console.error(e); A.log('err', 'action failed: ' + esc(e.message)); } // a stopped AI's half-done move is dropped quietly
  }
  A.run = run;
  // turn a modulation depth with the hand on the knob, so the coloured ring visibly grows or shrinks
  async function modDepthTo(HU, mod, key, d, ms) {
    const el = UI.knobs[mod + '.' + key], p = E.mods[mod].params[key];
    if (el) { const c = UI.elCenter(el.querySelector('.dial') || el); await HU.handTo(c.x, c.y, `${E.mods[mod].name} · ${p.label} mod depth`); el.classList.add('ai'); }
    const d0 = p.modDepth, prog = UI.clock(ms ?? 500 + Math.abs(d - d0) * 900);
    await new Promise(res => { const st = () => { const k = prog(); E.setModDepth(mod, key, d0 + (d - d0) * k); k < 1 ? UI.frame(st) : res(); }; st(); });
    E.setModDepth(mod, key, d);
    if (el) setTimeout(() => el.classList.remove('ai'), 1200);
  }
  const FXK = new Set(Object.keys(FX.TYPES)), MODK = new Set(Object.keys(LFO.TYPES)), LOGK = new Set(['Logic', 'Edge', 'Compare', 'Flip', 'Count', 'Timing']);
  const INLINE = new Set(['Strata', 'Treadle', 'Kiln', 'Molt', 'Petri', 'Dusk', 'Smudge', 'Holdfast', 'Switchyard', 'Whetstone', 'Sieve']); // sound goes in and comes out: other files add their effects here
  const isFx = id => FXK.has(E.mods[id]?.kind) || INLINE.has(E.mods[id]?.kind);
  // a cable into a Meter Bridge that only listens (beside the drums, its OUT unpatched) is not the way to the mixer
  const isTap = c => E.mods[c.to.mod]?.kind === 'MeterBridge' && !E.cables.some(x => x.from.mod === c.to.mod && x.from.port === 'OUT');
  function freeChannel() { for (let i = 1; i <= 8; i++) if (!E.findCable('mixer', 'IN' + i)) return i; return 8; }
  const patIx = v => typeof v === 'number' ? (v >= 0 && v < 8 ? v | 0 : -1) : 'ABCDEFGH'.indexOf(String(v || '').toUpperCase().trim());
  const kindIs = (id, ...k) => k.includes(E.mods[id]?.kind);
  const U_scroll = el => { if (UI.follow && el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); };
  function freeSlot() {
    for (const id of E.order) if (kindIs(id, 'Mixer')) for (let i = 1; i <= 8; i++) if (!E.findCable(id, 'IN' + i)) return [id, i];
    return null;
  }
  async function addMixer(h = 0) {
    const port = ['IN', 'IN2', 'IN3', 'IN4'].find(p => !E.findCable('monitor', p));
    if (!port) { A.log('err', 'every mixer channel and monitor input is taken'); return null; }
    const id = E.newId('mixer');
    await run({ do: 'add', type: 'Mixer', id, why: 'every channel is taken, so add another mixer' }, h);
    await run({ do: 'patch', from: `${id}.OUT`, to: `monitor.${port}`, why: 'second mixer to the speakers' }, h);
    return id;
  }
  // Two hands, each with its own queue: lists on the same hand take turns, the two hands work at the same time.
  // With two hands on, back-to-back knob turns on different knobs are shared out so both hands turn at once.
  const handLock = [Promise.resolve(), Promise.resolve()], handBusy = [0, 0];
  // ----- undo: every knob turn and patch the AI makes is remembered, grouped by the list it came from -----
  const group = [0, 0], groupName = [null, null]; let groupN = 0;
  const history = [];
  function remember(x) { history.push({ ...x, g: group[x.h] || 0, name: groupName[x.h] || null, L: E.V, t: performance.now() }); if (history.length > 400) history.shift(); }
  // the opposite of undo: reward the AI's last move so it picks moves like it more often
  A.like = function () {
    const mv = A.moveLog[A.moveLog.length - 1]; if (!mv) { A.log('sys', 'the AI has not made a move yet to like'); return; }
    const q = A.q[mv.name] || { v: 0, n: 0 }; q.v += 0.35 * (1 - q.v); q.n++; A.q[mv.name] = q; saveQ(); Taste.learn('move:' + mv.name, 1, mv.ctx, 0.45); drawSkills(); mv.liked = true;
    A.log('sys', `you liked the AI's move "<b>${esc(mv.name)}</b>": it will reach for it more often in ${esc(ctxName(mv.ctx))}`);
  };
  const ctxName = c => `${c.genre && c.genre !== '*' ? c.genre : 'any'} ${c.role && c.role !== '*' ? c.role + 's' : 'sections'}`;
  A.ctxName = ctxName;
  // ----- the move log: what each move changed, as a before and an after, so it can be heard both ways or put back -----
  A.moveLog = [];
  // runs a list as one named move and records exactly what it changed (what the song engine changed meanwhile is left out)
  A.recordMove = async function (name, list, info = {}, h = 0) {
    const H = Session.History, a = H.shot(); A.curMove = name; await runAll(list, h); const touched = new Set(), knobs = new Set(), data = new Set();
    for (const x of list) { if (x.do === 'knob') knobs.add(x.mod + '.' + x.key); if (x.mod && !['knob', 'route'].includes(x.do)) data.add(x.mod); }
    const ds = H.diff(a, H.shot()); for (const d of ds) { d.mods.forEach(m => touched.add(m.id)); d.params = d.params.filter(x => knobs.has(x.id + '.' + x.k) || touched.has(x.id) || (x.id.startsWith('mixer') && /^[ls]\d$/.test(x.k))); d.data = d.data.filter(x => data.has(x.id) || touched.has(x.id)); d.order = null; }
    const keep = ds.filter(d => d.mods.length || d.params.length || d.data.length || d.cables.length);
    const mv = { id: ++moveN, name, ds: keep, acts: list, ctx: A.context(), side: 'after', t: performance.now(), ...info }; if (!keep.length) return mv;
    A.moveLog.push(mv); if (A.moveLog.length > 40) A.moveLog.shift(); return mv;
  };
  let moveN = 0;
  // hear a recorded move without it ('before') or with it ('after')
  A.moveSide = (mv, side) => { if (mv.side === side || mv.gone) return; Session.History.play(mv.ds, side === 'before' ? 'a' : 'b'); mv.side = side; };
  A.takeBack = mv => { A.moveSide(mv, 'before'); mv.gone = true; A.moveLog = A.moveLog.filter(x => x !== mv); if (A.trial?.mv === mv) A.trial = null; };
  A.undo = function () {
    const mv = A.moveLog[A.moveLog.length - 1], last = history[history.length - 1];
    if (mv && (!last || mv.t >= last.t - 1500 || last.name === mv.name)) {
      A.takeBack(mv); while (history.length && history[history.length - 1].name === mv.name) history.pop();
      const q = A.q[mv.name] || { v: 0, n: 0 }; q.v += 0.35 * (-1 - q.v); q.n++; A.q[mv.name] = q; saveQ(); Taste.learn('move:' + mv.name, -1, mv.ctx, 0.45); drawSkills();
      A.log('sys', `you undid the AI's move "<b>${esc(mv.name)}</b>". It learned you did not like that here.`); return;
    }
    if (!last) { A.log('sys', 'nothing of the AI\'s to undo yet'); return; }
    const batch = []; while (history.length && history[history.length - 1].g === last.g) batch.push(history.pop());
    let n = 0;
    for (const x of batch) E.within(x.L, () => {
      if (x.kind === 'knob') { const p = E.mods[x.mod]?.params[x.key]; if (p) { p.setNorm(x.from); n++; } }
      else if (x.kind === 'patch') { const c = E.findCable(x.to.mod, x.to.port); if (c) E.disconnect(c); if (x.prev && E.mods[x.prev.from.mod]) E.connect(x.prev.from, x.prev.to); n++; }
    });
    A.log('sys', `you undid the AI's last step: ${n} change${n === 1 ? '' : 's'} put back`);
  };
  const isKnob = a => a && a.do === 'knob';
  function runAll(list, h = 0) {
    h = UI.twoHands ? h : 0;
    const go = handLock[h].then(async () => {
      handBusy[h]++; group[h] = ++groupN; groupName[h] = A.curMove || null; A.curMove = null;
      try {
        for (let i = 0; i < list.length; i++) {
          if (A.abort) return;
          const a = list[i], b = list[i + 1], o = 1 - h;
          if (UI.twoHands && isKnob(a) && isKnob(b) && !(a.mod === b.mod && a.key === b.key) && !handBusy[o]) {
            // the free hand takes the second knob
            const other = runAll([b], o);
            await Promise.all([run(a, h), other]); i++;
          } else await run(a, h);
        }
      } finally { handBusy[h]--; setTimeout(() => { if (!handBusy[h]) UI.handOff(h); }, 1500); }
    });
    handLock[h] = go.catch(() => {});
    return go;
  }
  // Switch the layer the hands work on (and the view) once both hands have finished what they are doing.
  // Work queued after this lands on the new layer.
  A.pendingView = null;
  const viewTarget = () => A.pendingView ?? E.L; // the layer the AI is working on (or about to)
  function toLayer(L, why) {
    if (!E.hasLayer(L) || viewTarget() === L) return Promise.resolve();
    A.pendingView = L;
    const go = Promise.all([handLock[0], handLock[1]]).then(() => {
      // the view follows the AI unless you picked a layer to watch, or both are on screen
      if (UI.pinView || UI.split) { if (E.L !== L) { E.L = L; if (UI.split) UI.showLayer(L); A.log('sys', `working on <b>${E.layerName(L)}</b>${why ? ' · ' + esc(why) : ''}`); } }
      else if (E.V !== L) { UI.showLayer(L); A.log('sys', `now on <b>${E.layerName(L)}</b>${why ? ' · ' + esc(why) : ''}`); }
      if (A.pendingView === L) A.pendingView = null;
    });
    handLock[0] = handLock[1] = go.catch(() => {});
    return go;
  }
  A.toLayer = toLayer; A.viewTarget = viewTarget;
  // Give Layer B its own character: same key and tempo, different voices, kit and space (choruses live there)
  function contrastActs(p) {
    const acts = [{ do: 'say', text: 'Giving Layer B a contrasting sound: different voice models, kit and space, so the switch to it feels like a lift.' }];
    const out = id => E.cablesFrom(id, 'OUT').length > 0;
    for (const id of E.order) {
      const m = E.mods[id];
      if (m.kind === 'Analog' && out(id)) {
        if (m.params.model.choice !== 'ACID') acts.push(ai.K(id, 'model', pick(Mods.MODELS.filter(x => x !== 'ACID' && x !== m.params.model.choice)), 'a different voice model for this layer'));
        acts.push(ai.K(id, 'cutoff', clamp(m.params.cutoff.n + 0.08 + rnd() * 0.08), 'a little brighter'));
      }
      if (m.kind === 'Titan' && out(id)) acts.push(ai.K(id, 'cut', clamp(m.params.cut.n + 0.1), 'open the bass up'));
      if (m.kind === 'Bodies' && out(id)) acts.push(ai.K(id, 'model', pick(['MARIMBA', 'STRING', 'MEMBRANE'].filter(x => x !== m.params.model.choice)), 'a different body'));
      if (m.kind === 'StepSeq' && E.cablesFrom(id, 'NOTE').length && +m.params.oct.choice >= 3 && +m.params.oct.choice <= 3 && rnd() < 0.5) acts.push(ai.K(id, 'oct', '4', 'lift the line an octave on this layer'));
    }
    const gk = (Genres.get(p.genre)?.kits || Mods.KITS.slice(0, 4)).filter(k => k !== E.mods.drums?.params.kit.choice);
    if (E.mods.drums && ai.routed('drums') && gk.length) acts.push(ai.K('drums', 'kit', pick(gk), 'a different kit for this layer'), ai.K('drums', 'drive', clamp(E.mods.drums.params.drive.n + 0.1), 'a bit more punch'));
    if (E.mods.mixer) acts.push(ai.K('mixer', 'verb', clamp(E.mods.mixer.params.verb.n + 0.08), 'a wider space'), ai.K('mixer', 'dtime', pick(['1/8', '3/16', '1/4']), 'a different echo'));
    if (E.mods.sc808 && ai.routed('sc808')) { const name = pick(Object.keys(SC808.GROOVES).filter(k => k !== 'sparse')), G = SC808.GROOVES[name]; acts.push(...ai.sc808Groove(name, p.tr.chaos * 0.5, `a new 808 groove for this layer: ${G.why}`), ai.K('sc808', 'congas', clamp(E.mods.sc808.params.congas.n + (rnd() - 0.5) * 0.3), 'retune the congas for this layer')); }
    if (E.order.length < 24 && rnd() < 0.5) acts.push(...ai.newLayer(p, new Set(ai.CORE_IDS), false));
    else if (E.order.length < 22 && rnd() < (Genres.get(p.genre)?.fam === 'edm' ? 0.4 : 0.2)) acts.push(...(!E.mods.tumbler && rnd() < 0.5 ? ai.tumblerLayer(p) : ai.weaveLayer(p)));
    return acts;
  }
  // duplicate the finished Layer A into Layer B, then make B its own system
  async function buildLayerB(p) {
    A.stateName = 'Building Layer B';
    const n = Layers.duplicate(0, 1);
    A.log('sys', `duplicated the whole rack (${n} modules, ${E.layers[1].cables.length} cables) into <b>Layer B</b>, a second independent modular system`);
    A.think('Building Layer B', 'Layer B is a full copy of the rack. I am giving it a contrasting sound for the choruses; the song will crossfade between the two layers.');
    await toLayer(1, 'giving Layer B its own sound');
    await runAll(contrastActs(p));
    if (A.abort) return;
    const f = [...Theory.unfart('Layer B: no farty synths'), ...Mix.ungrate('Layer B')]; if (f.length) await runAll(f);
    if (Mix.on && !A.abort) await Mix.pass({ L: 1, why: 'balance Layer B' });
    await toLayer(0, 'back to Layer A to start the song');
  }

  Object.assign(ai, {
    MIXCH, CORE_MODS, run, FXK, MODK, LOGK, INLINE, isFx, kindIs, runAll, viewTarget, toLayer, buildLayerB
  });
})();
