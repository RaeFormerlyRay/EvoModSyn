// aisections.js: what a section change does without a song form: logic, the 808 and the arrangement of a set.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const {
    E, $, clamp, fmtT, esc, K, routed, voiceCut, activeSeqs, withFx, nudge, MOVES
  } = ai;

  // ======================= SECTIONS / TIMELINE =======================
  const ARC = [['Intro', 0.08, 0.3], ['Build', 0.14, 0.55], ['Drop', 0.2, 0.9], ['Break', 0.12, 0.35], ['Build', 0.1, 0.7], ['Peak', 0.22, 1], ['Outro', 0.14, 0.25]];
  function drawTimeline() {
    const el = $('#timeline'); el.innerHTML = '';
    if (!A.sections) { el.innerHTML = '<div class="sec">No performance running</div>'; return; }
    A.sections.forEach(s => { const d = document.createElement('div'); d.className = 'sec'; d.style.flex = s.frac; d.innerHTML = `${esc(s.name)}<i style="height:${Math.round(s.energy * 100)}%"></i>`; el.append(d); });
    const hd = document.createElement('div'); hd.className = 'head'; hd.id = 'tlhead'; el.append(hd);
    $('#tlend').textContent = fmtT((A.endT - A.startT) / 1000);
  }
  setInterval(() => {
    if (!A.sections || !A.startT) return;
    const now = performance.now(), f = clamp((now - A.startT) / (A.endT - A.startT));
    const hd = $('#tlhead'); if (hd) hd.style.left = `calc(${(f * 100).toFixed(2)}% - 1px)`;
    $('#tlnow').textContent = fmtT((now - A.startT) / 1000);
    const cur = A.sections.find(s => f >= s.start && f < s.start + s.frac) || A.sections[A.sections.length - 1];
    $('#tlsec').textContent = cur.name;
    [...$('#timeline').querySelectorAll('.sec')].forEach((d, i) => d.classList.toggle('now', A.sections[i] === cur));
  }, 250);

  // how each kind of section sets the logic: sparse and spacious for intros and breaks, syncopated for verses, busy for drops
  // tm/mask/rc: the Timing module's mode, step mask and ratchet count; n: Count's phrase length in bars
  const LOGIC_ROLE = {
    intro: { fn: 'AND', thr: 0.9, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x...', n: '4' }, verse: { fn: 'ONEHOT', thr: 0.4, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x.xx.x..', n: '4' },
    pre: { fn: 'XOR', thr: 0.15, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xx.x', n: '2' }, build: { fn: 'XOR', thr: 0.1, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxx', n: '8' },
    chorus: { fn: 'OR', thr: 0, w: 0.4, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxx', n: '2' }, drop: { fn: 'OR', thr: -0.2, w: 0.45, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxxxxxxxxxx.x.x', n: '2' },
    post: { fn: 'XOR', thr: 0.1, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xx.x', n: '4' }, peak: { fn: 'OR', thr: -0.25, w: 0.5, inv: 'OFF', snap: '1/16', tm: 'RATCHET', rc: '2', n: '2' },
    solo: { fn: 'XOR', thr: 0.2, w: 0.35, inv: 'ON', snap: '1/16', tm: 'MASK', mask: 'x..x..x.', n: '4' }, bridge: { fn: 'ONEHOT', thr: 0.5, w: 0.55, inv: 'ON', snap: '1/8', tm: 'MASK', mask: '.x.x', n: '8' },
    break: { fn: 'AND', thr: 0.95, w: 0.6, inv: 'ON', snap: '1/8', tm: 'MASK', mask: 'x.......', n: '8' }, outro: { fn: 'AND', thr: 0.9, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x...', n: '8' }
  };
  A.LOGIC_ROLE = LOGIC_ROLE;
  const logicMods = k => E.order.filter(id => E.mods[id].kind === k && E.cablesFrom(id).length);
  // knob turns that put every patched logic module into a section's setting
  function logicShift(role, why) {
    const R = LOGIC_ROLE[role] || LOGIC_ROLE.verse, acts = [], tag = why ? ` (${why})` : '';
    const set = (id, k, v, w) => { const p = E.mods[id].params[k], n = typeof v === 'string' ? p.normOf(v) : v; if (n != null && Math.abs(n - p.n) > 1e-3) acts.push(K(id, k, v, w + tag)); };
    for (const id of logicMods('Logic')) set(id, 'fn', R.fn, { AND: 'AND: only where the rhythms agree, sparse', OR: 'OR: every hit of both, busy', XOR: 'XOR: only where they disagree, syncopated', ONEHOT: 'ONEHOT: where exactly one is on' }[R.fn]);
    for (const id of logicMods('Compare')) { set(id, 'thr', (R.thr + 1) / 2, R.thr > 0.7 ? 'line raised high: hardly any crossings' : R.thr < 0 ? 'line lowered: long switch-ons' : 'line in the middle'); set(id, 'snap', R.snap, 'snap to ' + R.snap); }
    for (const id of logicMods('Edge')) { set(id, 'width', R.w, R.w ? 'longer gates from the edges' : 'short triggers'); set(id, 'inv', R.inv, R.inv === 'ON' ? 'flip it: the gaps become the hits' : 'edges the right way up'); }
    for (const id of logicMods('Timing')) { set(id, 'mode', R.tm, R.tm === 'RATCHET' ? 'ratchet: every hit becomes a roll' : 'a step mask on the logic rhythm'); if (R.mask) set(id, 'mask', R.mask, `mask ${R.mask}`); if (R.rc) set(id, 'count', R.rc, `${R.rc} hits per step`); }
    for (const id of logicMods('Count')) set(id, 'n', R.n, `${R.n}-bar phrases`);
    if (acts.length) acts.unshift({ do: 'say', text: `Logic for the ${role}: ${R.fn}${logicMods('Timing').length ? `, Timing ${R.tm === 'RATCHET' ? 'ratchets' : 'mask ' + R.mask}` : ''}${logicMods('Compare').length ? `, comparator line at ${R.thr.toFixed(2)}` : ''}${logicMods('Edge').length && R.inv === 'ON' ? ', edges inverted' : ''}.` });
    return acts;
  }
  A.logicShift = logicShift;
  // the SC-808 per section: which rows play (SC808.ROLE_ROWS) and pattern B for the big sections, as visible hand moves
  const BIG808 = new Set(['chorus', 'drop', 'peak', 'build']);
  function sc808Shift(role, why) {
    const m = E.mods.sc808; if (!m || !routed('sc808')) return [];
    const want = new Set(SC808.ROLE_ROWS[role] || SC808.ROLE_ROWS.verse), acts = [], tag = why ? ` (${why})` : '';
    m.INST.forEach((ins, r) => { if (!m.pats[m.cur][r].some(Boolean) && !m.pats[1][r].some(Boolean)) return; const mute = !want.has(ins); if (m.mute[r] !== mute) acts.push({ do: 'mute', mod: 'sc808', inst: ins, on: mute, why: (mute ? `808 ${m.NAMES[ins]} rests in the ${role}` : `808 ${m.NAMES[ins]} in for the ${role}`) + tag }); });
    const slot = BIG808.has(role) && m.hasNotes(1) ? 1 : 0;
    if (!m.songOn && m.cur !== slot && m.next !== slot) acts.push({ do: 'select', mod: 'sc808', pat: 'AB'[slot], why: slot ? 'the busier 808 pattern for the big section' : 'back to the main 808 groove' });
    if (acts.length) acts.unshift({ do: 'say', text: `SC-808 for the ${role}: ${[...want].filter(ins => m.INST.includes(ins)).length === m.INST.length ? 'everything plays' : [...want].join(' ')}.` });
    return acts;
  }
  A.sc808Shift = sc808Shift;
  const secPat = (L, why) => activeSeqs().filter(id => !E.mods[id].songOn && E.mods[id].hasNotes('ABCDEFGH'.indexOf(L))).map(id => ({ do: 'select', mod: id, pat: L, why }));
  // every move that adds and routes a new sound also gives it an effect (directive 1B)
  for (const mv of Object.values(MOVES)) { const mk = mv.make; mv.make = (...a) => withFx(mk(...a)); }
  const SECTION_MOVES = {
    intro: () => [...secPat('C', 'intro pattern'), { do: 'mute', inst: 'BD', on: true, why: 'start without the kick' }, { do: 'mute', inst: 'SD', on: true }, { do: 'mute', inst: 'CP', on: true }, ...voiceCut().map(([m, k]) => K(m, k, 0.15, 'start dark', 2500))],
    build: () => [...secPat('A', 'build pattern'), { do: 'mute', inst: 'CH', on: false }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...voiceCut().slice(0, 1).map(([m, k]) => nudge(m, k, 0.2, 'rising filter for the build', 6000))],
    drop: () => [...(routed('grains') ? [K('grains', 'freeze', 'OFF', 'unfreeze for the drop')] : []), ...(E.mods.swarm ? [K('swarm', 'depth', 0.55, 'more movement for the drop')] : []), ...secPat('B', 'drop pattern'), { do: 'mute', inst: 'BD', on: false, why: 'here comes the drop' }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...voiceCut().map(([m, k]) => nudge(m, k, 0.25, 'open up', 900)), K('mixer', 'master', 0.85)],
    break: () => [...secPat('C', 'break pattern'), { do: 'mute', inst: 'BD', on: true, why: 'breakdown' }, nudge('mixer', 'verb', 0.25, 'wash it out', 2500), ...(routed('grains') ? [K('grains', 'freeze', 'ON', 'freeze the texture for the break')] : [])],
    peak: () => [...secPat('B', 'peak pattern'), { do: 'mute', inst: 'BD', on: false }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...(routed('acid') ? [nudge('acid', 'drive', 0.2, 'peak-time grit')] : []), ...(routed('titan') ? [nudge('titan', 'drive', 0.2)] : []), K('mixer', 'verb', 0.3)],
    outro: () => [...secPat('C', 'outro pattern'), { do: 'mute', inst: 'SD', on: true }, { do: 'mute', inst: 'CP', on: true }, ...voiceCut().map(([m, k]) => nudge(m, k, -0.25, 'wind it down', 5000))]
  };

  Object.assign(ai, { ARC, drawTimeline, LOGIC_ROLE, logicMods, logicShift, sc808Shift, SECTION_MOVES });
})();
