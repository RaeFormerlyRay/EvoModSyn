// motif.js: one small idea per song. The performer writes a cell of three to five notes first, and every section then
// develops it: the verse thins it out, the chorus states and answers it, a build breaks it up and climbs, the bridge
// turns it upside down and slows it. Notes are scale steps above the current chord (0 root, 2 third, 4 fifth, 7 octave).
// Pure functions: `rnd` can be replaced, so the tests are repeatable.
'use strict';
const Motif = (() => {
  const CELLS = [[0, 3, 6], [0, 2, 3, 6], [0, 4, 6, 7], [0, 3, 4], [2, 3, 4, 6], [0, 1, 4, 6], [0, 6, 7], [0, 2, 4, 5, 6], [3, 4, 6], [0, 3, 5, 6]]; // where the notes fall in eight steps
  const CHORD = [-3, 0, 2, 4, 7, 9, 11, 14], clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const near = (v, set = CHORD) => set.reduce((b, x) => Math.abs(x - v) < Math.abs(b - v) ? x : b, set[0]);
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  // { s: steps, n: notes } in eight steps, with a shape you can sing: mostly steps, one leap, ending on a chord tone
  function make(o = {}) {
    const r = o.rnd || Math.random, dens = o.dens ?? 0.5, cells = CELLS.filter(c => dens < 0.35 ? c.length <= 3 : dens > 0.7 ? c.length >= 4 : true), s = pick(cells, r).slice();
    const n = [pick([0, 2, 4, 4], r)], leap = 1 + Math.floor(r() * (s.length - 1)); let dir = r() < 0.5 ? 1 : -1;
    for (let i = 1; i < s.length; i++) { const d = i === leap ? pick([3, 4, 5], r) : pick([1, 1, 2], r); let v = n[i - 1] + dir * d; if (v > 9 || v < -2) { dir = -dir; v = n[i - 1] + dir * d; } n.push(clamp(v, -3, 9)); if (i === leap) dir = -dir; } // after a leap, step back the other way
    n[n.length - 1] = near(n[n.length - 1]); if (n.every(x => x === n[0])) n[Math.floor(n.length / 2)] += 2;
    return { s, n };
  }
  const put = (out, cell, at, shift = 0, keep = () => true) => cell.s.forEach((s, i) => { if (at + s < 16 && at + s >= 0 && keep(i)) out[at + s] = clamp(cell.n[i] + shift, -7, 14); });
  const last = o => { for (let i = 15; i >= 0; i--) if (o[i] != null) return i; return -1; };
  const resolve = (o, to) => { const i = last(o); if (i >= 0) o[i] = to != null ? to : near(o[i]); return o; };
  // the motif as section `role` plays it; `nth` is how often that kind of section has been heard (0 first)
  function develop(m, role, o = {}) {
    const r = o.rnd || Math.random, nth = o.nth || 0, out = Array(16).fill(null), slides = []; let idea, ratchets = Array(16).fill(1);
    const up = Math.max(...m.n) < 7 ? 2 : 0; // a chorus sits higher than the verse
    if (role === 'chorus' || role === 'drop' || role === 'peak') {
      put(out, m, 0, up); const answer = pick([1, -1, 2], r); put(out, m, 8, up + answer); resolve(out);
      if (nth > 0 || o.final) { const e = 15; if (out[e] == null) { out[e] = near((out[0] ?? 0) + 1); slides.push(e); } }
      if (o.final) { const hi = out.reduce((b, v, i) => v != null && (b < 0 || v > out[b]) ? i : b, -1); out[hi] = clamp(out[hi] + 7, -7, 14); }
      idea = o.final ? 'the motif at its biggest: the peak note up an octave' : nth ? 'the motif and its answer, with a pickup into the next bar' : 'the motif, then the same shape moved as an answer';
    } else if (role === 'pre' || role === 'build') {
      const h = Math.min(2, m.s.length); for (let k = 0; k < 4; k++) for (let i = 0; i < h; i++) { const at = k * 4 + Math.min(3, m.s[i] - m.s[0]); out[at] = clamp(m.n[i] + k + (nth ? 1 : 0), -7, 14); }
      for (let i = 12; i < 16; i++) if (out[i] != null) ratchets[i] = 2; idea = 'the first notes of the motif, repeated and climbing';
    } else if (role === 'bridge') {
      const inv = m.n.map(v => 2 * m.n[0] - v), low = Math.min(...inv); m.s.forEach((s, i) => { if (s * 2 < 16) out[s * 2] = clamp(inv[i] + (low < -3 ? 3 : 0), -7, 14); }); resolve(out); idea = 'the motif upside down at half speed';
    } else if (role === 'intro' || role === 'break') {
      put(out, m, 0, 0, i => i < 2); if (role === 'break') { const i = last(out); if (i >= 0) slides.push(i); } idea = 'only the first two notes of the motif, left hanging';
    } else if (role === 'outro') { put(out, m, 0, 0, i => i >= m.n.length - 2); resolve(out, 0); idea = 'the end of the motif, coming to rest on the root'; }
    else if (role === 'solo') {
      put(out, m, 0, up); put(out, { s: m.s, n: m.n.slice().reverse() }, 8, up); for (let i = 1; i < 16; i++) if (out[i] == null && out[i - 1] != null && r() < 0.45) out[i] = clamp(out[i - 1] + pick([1, -1], r), -7, 14); resolve(out); idea = 'the motif, then backwards, with runs between its notes';
    } else { // verse and anything else: lower, thinner, more air; later verses fill it in
      const down = Math.min(...m.n) > -1 ? -2 : 0; put(out, m, 0, down); if (nth) put(out, m, 8, down, i => i < 3); else put(out, m, 8, down, i => i === 0 || i === m.n.length - 1);
      if (nth) for (let i = 1; i < 16; i++) if (out[i] != null && out[i - 1] == null && r() < 0.25) out[i - 1] = clamp(out[i] + pick([1, -1], r), -7, 14);
      resolve(out); idea = nth ? 'the verse motif with neighbour notes added' : 'the motif, lower and with room around it';
    }
    const on = out.map((v, i) => v == null ? -1 : i).filter(i => i >= 0);
    return { notes: out, accents: on.filter(i => i % 4 === 0), slides, ratchets, idea };
  }
  // how alike two bars are: 1 the same, 0 nothing in common (rhythm and contour, not pitch)
  function likeness(a, b) {
    const ra = a.map(v => v != null), rb = b.map(v => v != null), hit = ra.filter((v, i) => v && rb[i]).length, all = ra.filter((v, i) => v || rb[i]).length; if (!all) return 1;
    const dir = x => { const v = x.filter(y => y != null); return v.slice(1).map((y, i) => Math.sign(y - v[i])); }, da = dir(a), db = dir(b), k = Math.min(da.length, db.length); const same = k ? da.slice(0, k).filter((d, i) => d === db[i]).length / k : 0;
    return hit / all * 0.6 + same * 0.4;
  }
  // Answering a player. `bars`: what they played, one array of 16 notes per bar. Returns as many bars back: their rhythm
  // with the line turned round, then moved, then broken up, and an ending that comes home.
  function answer(bars, o = {}) {
    const r = o.rnd || Math.random, heard = bars.filter(b => b.some(v => v != null)); if (!heard.length) { const m = o.motif || make(o); return bars.map((_, i) => develop(m, i === bars.length - 1 ? 'outro' : i % 2 ? 'verse' : 'chorus', { rnd: r }).notes); }
    const flat = heard.flat().filter(v => v != null), mid = flat.reduce((a, b) => a + b, 0) / flat.length, src = i => heard[i % heard.length];
    return bars.map((_, i) => {
      const b = src(i), t = i % 4; let out;
      if (i === bars.length - 1) { out = b.map((v, s) => v != null && s < 12 ? v : null); if (!out.some(v => v != null)) out[0] = near(mid); resolve(out, near(mid, [0, 7])); }
      else if (t === 0) out = b.map(v => v == null ? null : clamp(Math.round(2 * mid - v), -7, 14)); // the contour turned round
      else if (t === 1) { const d = pick([2, -2, 1], r); out = b.map(v => v == null ? null : clamp(v + d, -7, 14)); }
      else { out = b.slice(); for (let s = 1; s < 16; s++) if (out[s] == null && out[s - 1] != null && r() < 0.3) out[s] = clamp(out[s - 1] + pick([1, -1], r), -7, 14); }
      return out;
    });
  }
  return { make, develop, likeness, answer, near };
})();
if (typeof module !== 'undefined') module.exports = Motif;
