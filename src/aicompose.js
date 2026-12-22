// aicompose.js: writes melodies, bass lines and drum patterns, and keeps one key per design.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const { E, clamp, rnd, pick } = ai;

  // ======================= PATTERN WRITERS =======================
  // ======================= COMPOSER =======================
  // Each line gets a freshly chosen rhythm, a pitch idea and a way of developing it, and is
  // checked against the lines written recently so the AI does not keep writing the same thing.
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const wpick = list => { let r = rnd() * list.reduce((s, x) => s + x[1], 0); for (const [v, w] of list) if ((r -= w) <= 0) return v; return list[0][0]; };
  const RHYTHMS = {
    euclid(d) { const k = clamp(Math.round(4 + d * 9 + ri(-1, 1)), 3, 13), rot = ri(0, 15), o = []; for (let i = 0; i < 16; i++) o.push(Math.floor((i + 1) * k / 16) > Math.floor(i * k / 16)); return { on: o.map((_, i) => o[(i + rot) % 16]), name: `euclidean ${k}-in-16 rhythm` }; },
    additive(d) { const g = []; let s = 0; while (s < 16) { const x = Math.min(16 - s, wpick([[2, 2], [3, 3], [4, 1]])); g.push(x); s += x; } const on = Array(16).fill(false); let q = 0; for (const x of g) { on[q] = true; for (let i = 1; i < x; i++) if (rnd() < d * 0.45) on[q + i] = true; q += x; } return { on, name: `${g.join('+')} grouping` }; },
    callResponse(d) { const h = Array.from({ length: 8 }, (_, i) => i === 0 || rnd() < 0.25 + d * 0.5), a = h.map(v => rnd() < 0.22 ? !v : v); return { on: [...h, ...a], name: 'call-and-response rhythm' }; },
    driving(d) { const on = Array(16).fill(true), n = ri(1, Math.max(2, Math.round(7 - d * 5))); for (let i = 0; i < n; i++) on[ri(1, 15)] = false; return { on, name: 'driving 16ths' }; },
    syncopated(d) { const on = Array.from({ length: 16 }, (_, i) => rnd() < (i % 4 === 0 ? 0.3 : i % 2 ? 0.4 + d * 0.35 : 0.3 + d * 0.2)); on[ri(0, 3)] = true; return { on, name: 'syncopated rhythm' }; },
    dotted(d) { const on = Array(16).fill(false), gap = pick([3, 3, 5, 6]), st = ri(0, 2); for (let i = st; i < 16; i += gap) on[i] = true; for (let i = 0; i < 16; i++) if (!on[i] && rnd() < d * 0.25) on[i] = true; return { on, name: `dotted rhythm (every ${gap} steps)` }; },
    sparse(d) { const on = Array(16).fill(false), n = ri(3, 4 + Math.round(d * 3)); on[pick([0, 0, 2, 3])] = true; for (let k = 1; k < n; k++) on[ri(0, 15)] = true; return { on, name: 'sparse rhythm' }; }
  };
  const TRANSFORMS = {
    transposed: m => { const t = pick([-3, -2, -1, 1, 2, 3, 4]); return m.map(v => v + t); },
    inverted: m => m.map(v => 2 * m[0] - v),
    reversed: m => m.slice().reverse(),
    repeated: m => m.slice(),
    widened: m => m.map(v => m[0] + (v - m[0]) * 2),
    'with a new ending': m => { const o = m.slice(); o[o.length - 1] += pick([-2, -1, 1, 2, 4]); return o; }
  };
  const PITCH = {
    motif(pos, R) {
      const len = ri(2, 5); let v = ri(R.lo + 1, R.mid); const m = [v];
      for (let i = 1; i < len; i++) { v += wpick([[1, 3], [-1, 3], [2, 2], [-2, 2], [3, 1], [-3, 1], [4, 0.6], [5, 0.3], [0, 1]]); m.push(v); }
      if (m.every(x => x === m[0])) m[m.length - 1] += pick([2, -2, 3, 4]);
      const out = [], plan = []; let cur = m;
      while (out.length < pos.length) { out.push(...cur); const t = pick(Object.keys(TRANSFORMS)); plan.push(t); cur = TRANSFORMS[t](rnd() < 0.6 ? m : cur); }
      return { deg: out.slice(0, pos.length), name: `a ${len}-note motif, then ${[...new Set(plan.slice(0, 2))].join(' and ')}` };
    },
    walk(pos, R) {
      let v = ri(R.lo, R.mid), dir = rnd() < 0.5 ? 1 : -1;
      const deg = pos.map(() => { if (rnd() < 0.28) dir = -dir; v += dir * wpick([[1, 4], [2, 2], [0, 1], [3, 1], [4, 0.5], [6, 0.3]]); if (v > R.hi) { v = R.hi - 1; dir = -1; } if (v < R.lo) { v = R.lo + 1; dir = 1; } return v; });
      return { deg, name: 'a wandering line with the odd leap' };
    },
    arp(pos, R) {
      const prog = pick([[0, 5, 3, 4], [0, 3], [0, -2, -3, -4], [0, 4, 5, 3], [0, 2, 5, 4], [0, -1], [0, 5, 1, 4], [0, 3, 6, 2], [0, 6, 5, 4]]).map(x => x + R.base);
      const shape = pick(['rising', 'falling', 'up-down', 'random', 'skipping']), T = [0, 2, 4, 6];
      const deg = pos.map((p, i) => { const ch = prog[Math.floor(p / 16 * prog.length)]; const k = shape === 'rising' ? i % 4 : shape === 'falling' ? 3 - i % 4 : shape === 'up-down' ? [0, 1, 2, 3, 2, 1][i % 6] : shape === 'skipping' ? [0, 2, 1, 3][i % 4] : ri(0, 3); return ch + T[k]; });
      return { deg, name: `${shape} arpeggios over a ${prog.length}-chord loop` };
    },
    contour(pos, R) {
      const shape = pick(['arch', 'valley', 'rising', 'falling', 'zigzag']);
      const f = { arch: x => Math.sin(x * Math.PI), valley: x => 1 - Math.sin(x * Math.PI), rising: x => x, falling: x => 1 - x, zigzag: x => Math.abs((x * 3) % 2 - 1) }[shape];
      return { deg: pos.map(p => Math.round(R.lo + f(p / 15) * (R.hi - R.lo)) + ri(-1, 1)), name: `${shape}-shaped line` };
    },
    pedal(pos, R) {
      const ped = R.base + (rnd() < 0.3 ? 7 : 0); let v = R.base + ri(2, 5);
      return { deg: pos.map((p, i) => { if (i % 2 === 0 || rnd() < 0.15) return ped; v = clamp(v + pick([-2, -1, 1, 2, 3]), R.lo, R.hi); return v; }), name: 'a melody bouncing off a pedal note' };
    }
  };
  const KINDS = {
    acid: { R: { lo: -3, hi: 9, mid: 3, base: 0 }, rh: [['driving', 3], ['syncopated', 2], ['euclid', 2], ['additive', 2], ['callResponse', 1]], pi: [['motif', 3], ['walk', 2], ['pedal', 3], ['arp', 1], ['contour', 1]], slide: 0.24, root: true },
    bass: { R: { lo: -3, hi: 7, mid: 2, base: 0 }, rh: [['euclid', 2], ['additive', 2], ['syncopated', 2], ['dotted', 2], ['sparse', 1], ['callResponse', 1]], pi: [['motif', 2], ['pedal', 3], ['walk', 1], ['arp', 1]], slide: 0.25, root: true },
    half: { R: { lo: -3, hi: 5, mid: 1, base: 0 }, rh: [['sparse', 3], ['dotted', 2], ['euclid', 1], ['additive', 1]], pi: [['pedal', 3], ['motif', 2], ['walk', 1]], slide: 0.3, root: true, dens: 0.25 },
    lead: { R: { lo: -2, hi: 11, mid: 5, base: 0 }, rh: [['callResponse', 2], ['syncopated', 2], ['additive', 2], ['euclid', 1], ['dotted', 1], ['sparse', 1], ['driving', 0.5]], pi: [['motif', 3], ['walk', 2], ['arp', 2], ['contour', 2], ['pedal', 1]], slide: 0.1 },
    chip: { R: { lo: -2, hi: 12, mid: 5, base: 0 }, rh: [['driving', 2], ['euclid', 2], ['additive', 1], ['callResponse', 2], ['syncopated', 1]], pi: [['arp', 3], ['motif', 2], ['contour', 1], ['walk', 1]], slide: 0.05 },
    pad: { R: { lo: -2, hi: 9, mid: 4, base: 0 }, rh: [['sparse', 3], ['dotted', 1], ['callResponse', 1]], pi: [['arp', 2], ['motif', 1], ['contour', 1], ['walk', 1]], slide: 0.3, calm: true }
  };
  const recentLines = [];
  const same = (a, b) => a.reduce((s, v, i) => s + (v === b[i] ? 1 : 0), 0) / 16;
  let turn = 0;
  function compose(kind, p) {
    // the lead and the arps grow out of the song's motif most of the time, so the parts belong together
    if (A.motif && (kind === 'lead' || kind === 'chip') && rnd() < 0.75) { const role = ['chorus', 'verse', 'chorus', 'bridge', 'solo'][turn++ % 5], d = Motif.develop(A.motif, role, { nth: Math.floor(turn / 5) }); return { notes: d.notes, accents: d.accents, slides: d.slides, probs: Array(16).fill(1), ratchets: Array(16).fill(1), len: 16, idea: d.idea }; }
    const K0 = KINDS[kind] || KINDS.lead, ch = p?.tr?.chaos ?? 0.2, ag = p?.tr?.aggression ?? 0.3;
    const d = clamp((K0.dens ?? 0.5) + (rnd() - 0.5) * 0.5 + ch * 0.2 - (p?.tr?.calm ?? 0) * 0.2);
    let best = null;
    for (let tries = 0; tries < 8; tries++) {
      const rName = wpick(K0.rh), pName = wpick(K0.pi), rh = RHYTHMS[rName](d);
      if (rh.on.filter(Boolean).length < 2) rh.on[0] = rh.on[8] = true;
      const pos = rh.on.map((v, i) => v ? i : -1).filter(i => i >= 0);
      const pc = PITCH[pName](pos, K0.R);
      const notes = Array(16).fill(null);
      pos.forEach((s, i) => { let v = pc.deg[i]; while (v > K0.R.hi + 2) v -= 7; while (v < K0.R.lo - 2) v += 7; notes[s] = clamp(Math.round(v), -7, 14); });
      if (K0.root) { notes[pos[0]] = K0.R.base; pos.forEach(s => { if (s % 8 === 0 && rnd() < 0.5) notes[s] = pick([0, 0, 4, 7, -3]); }); }
      const score = Math.max(0, ...recentLines.map(r => same(r, notes)));
      if (!best || score < best.score) best = { notes, pos, score, idea: `${pc.name} on a ${rh.name}` };
      if (score < 0.6) break;
    }
    const { notes, pos } = best;
    recentLines.push(notes); if (recentLines.length > 30) recentLines.shift();
    const accStyle = K0.calm ? 'none' : pick(['beats', 'random', 'offbeats', 'peaks']);
    const accents = pos.filter((s, i) => accStyle === 'beats' ? s % 4 === 0 && rnd() < 0.8 : accStyle === 'offbeats' ? s % 4 === 2 : accStyle === 'peaks' ? notes[s] >= Math.max(...pos.map(q => notes[q])) - 1 : accStyle === 'random' ? rnd() < 0.2 + ag * 0.25 : false);
    const slides = pos.filter(s => notes[s + 1] != null && rnd() < K0.slide * (0.7 + rnd() * 0.6));
    const probs = Array(16).fill(1), ratchets = Array(16).fill(1);
    pos.slice(1).forEach(s => { if (rnd() < 0.06 + ch * 0.2) probs[s] = pick([0.5, 0.65, 0.8]); if (!K0.calm && rnd() < 0.03 + ch * 0.08) ratchets[s] = pick([2, 2, 3]); });
    const len = (kind === 'lead' || kind === 'chip') && rnd() < 0.12 + ch * 0.25 ? pick([12, 14, 15, 10, 13, 7]) : 16;
    return { notes, accents, slides, probs, ratchets, len, idea: best.idea + (len < 16 ? `, ${len} steps long against the 16-step drums` : '') };
  }
  A.compose = compose;
  const acidLine = p => compose('acid', p);
  const bassLine = (p, half) => compose(half ? 'half' : 'bass', p);
  const melody = (p, kind = 'lead') => compose(kind, p);
  const SCALE_MOOD = { dark: ['MINOR', 'PHRYG', 'HARM', 'DORIAN', 'BLUES'], bright: ['MAJOR', 'DORIAN', 'PENT', 'BLUES', 'MINOR'], odd: ['WHOLE', 'HARM', 'PHRYG', 'BLUES', 'PENT'] };
  const scaleFor = (p, mood) => pick(SCALE_MOOD[mood || (p?.tr?.chaos > 0.6 && rnd() < 0.4 ? 'odd' : p?.tr?.dark > 0 ? 'dark' : rnd() < 0.5 ? 'dark' : 'bright')]);
  const rootAny = () => pick(DSP.NOTE_NAMES);
  // one key per design so every layer agrees; the first writer picks it, in the mood it asks for
  let songKey = null;
  const keyOf = (p, mood) => songKey || (songKey = { root: rootAny(), scale: scaleFor(p, mood) });
  const keyScale = (p, mood) => keyOf(p, mood).scale, keyRoot = p => keyOf(p).root;
  const DR = {
    four: { BD: 'X...x...X...x...', CP: '....x.......x...', CH: 'x.x.x.x.x.x.x.x.', OH: '..x...x...x...x.' },
    acid: { BD: 'X...x...X...x...', CP: '....x.......x...', CH: 'xxXxxxXxxxXxxxXx', OH: '..x...x...x...x.', RS: '...x......x...x.' },
    techno: { BD: 'X...x...X...x...', RS: '..x..x....x..x..', CH: '..x...x...x...x.', OH: '..x...x...x...x.', CP: '....x.......x...', LT: '.......x.......x' },
    half: { BD: 'X.........x.....', SD: '........X.......', CH: 'x.x.x.x.x.x.x.x.', OH: '..............x.' },
    dnb: { BD: 'X.........x.....', SD: '....X.......X...', CH: 'x.xxx.x.x.xxx.x.', OH: '......x.........' },
    trap: { BD: 'X......x..x.....', SD: '........X.......', CH: 'x.x.xxx.x.x.xxxx', OH: '..............x.' },
    chip: { BD: 'x...x...x...x...', SD: '....x.......x...', CH: '..x...x...x...x.' },
    noise: { BD: 'X..x..x...x.x..x', SD: '....X..x....X...', CP: '.x.....x..x.....', CY: 'x...............', CH: 'xxxxxxxxxxxxxxxx' },
    sparse: { RS: 'x.....x.....x...', CH: '........x.......' },
    house: { BD: 'x...x...x...x...', CP: '....x.......x...', CH: 'x.x.x.x.x.x.x.x.', OH: '..X...X...X...X.' }
  };
  // patch another module's rhythm into one of the SC-808's per-drum trigger inputs: a conga or tom that follows the
  // bass line's gates, a rhythm generator channel or the Geiger counter (never a logic output). chance: how likely to do it
  function sc808Follow(chance) {
    if (rnd() > chance) return [];
    const evOut = (id, port) => E.mods[id]?.outs[port]?.jt === 'ev';
    const srcs = [['seq2', 'GATE', 'the low conga doubles the bass line'], ['seq1', 'GATE', 'a conga answers every lead note'], ['prime', 'T3', 'a rhythm generator channel plays a tom'], ['work', 'O3', 'a euclidean clock plays a conga'], ['geiger', 'TRIG', 'radioactive decays hit the rimshot'], ['marbles', 'TRIG', 'random gates play a conga']]
      .filter(([id, port]) => evOut(id, port) && (id === 'prime' || id === 'work' || id === 'geiger' || E.cablesFrom(id, 'NOTE').length));
    if (!srcs.length) return [];
    const [id, port, why] = pick(srcs), drum = id === 'seq2' ? 'LC' : id === 'geiger' ? 'RS' : id === 'prime' ? pick(['LT', 'MT']) : pick(['MC', 'HC']);
    if (E.findCable('sc808', drum)) return [];
    return [{ do: 'say', text: `Patching ${E.mods[id].name} ${port} into the SC-808's ${drum} trigger: ${why}.` }, ai.P(`${id}.${port}`, `sc808.${drum}`, why)];
  }
  A.sc808Follow = sc808Follow;
  // an SC-808 groove as two pattern writes: A as written (roughened by chaos), and a busier B for the big sections
  // with ghost notes on the congas and a tom answer at the end of the bar
  function sc808Groove(name, ch, why) {
    const G = SC808.GROOVES[name], rows = Object.fromEntries(Object.entries(G.rows).map(([k, v]) => [k, roughen(v, ch)]));
    const rowsB = { ...rows }; for (const k of ['LC', 'MC', 'HC']) if (rowsB[k]) rowsB[k] = rowsB[k].split('').map((c, i) => c === '.' && rnd() < 0.18 && i % 2 ? 'x' : c).join('');
    rowsB.HT = (rowsB.HT || '................').slice(0, 13) + 'x..'; rowsB.LT = (rowsB.LT || '................').slice(0, 14) + 'x.';
    return [{ do: 'drumbank', mod: 'sc808', pat: 'A', rows, why: why || G.why }, { do: 'drumbank', mod: 'sc808', pat: 'B', rows: rowsB, why: 'a busier version for the big sections' }];
  }
  const roughen = (pat, ch) => !pat ? pat : pat.split('').map(c => (c === '.' && rnd() < ch * 0.15) ? 'x' : c).join('');
  function drumActs(style, p) {
    const pat = style === 'noise' || typeof Chance === 'undefined' ? DR[style] : Chance.vary(DR[style], p.genre), acts = [];
    for (const ins of E.mods.drums.INST) acts.push({ do: 'drums', inst: ins, pattern: roughen(pat[ins], p.tr.chaos) || '................' });
    acts.push(...E.mods.drums.INST.map(ins => ({ do: 'mute', inst: ins, on: false })));
    return acts;
  }

  Object.assign(ai, {
    ri, wpick, compose, acidLine, bassLine, melody, rootAny, keyOf, keyScale, keyRoot, sc808Follow, sc808Groove,
    roughen, drumActs
  });
  Object.defineProperty(ai, 'songKey', { get: () => songKey, set: v => { songKey = v; } });
})();
