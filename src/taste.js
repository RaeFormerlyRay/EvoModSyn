// taste.js: what this listener likes, kept apart for each genre and each kind of section. Everything the AI can choose has
// a name here ('move:add drone', 'inst:Reel', 'logic:staircase'); ratings, picks and phrase scores move its value.
'use strict';
const Taste = (() => {
  const KEY = 'patchmind.taste', clamp = (v, a, b) => Math.max(a, Math.min(b, v)), T = { d: {} };
  try { T.d = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { T.d = {}; }
  let due = 0; const save = () => { clearTimeout(due); due = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(T.d)); } catch (e) { /* storage off */ } }, 300); due?.unref?.(); };
  const levels = c => [`${c?.genre || '*'}|${c?.role || '*'}`, `${c?.genre || '*'}|*`, '*|*'].filter((k, i, a) => a.indexOf(k) === i);
  // -1 (never) to 1 (always): the value for this very section when there is evidence, leaning on the genre and then on everything
  T.value = (name, c) => { let v = 0, left = 1; for (const k of levels(c)) { const x = T.d[k]?.[name]; if (!x) continue; const w = left * x.n / (x.n + 1.5); v += x.v * w; left -= w; } return v; };
  T.weight = (name, c) => Math.exp(1.3 * T.value(name, c)); // for weighted picks: 1 when nothing is known
  // r from -1 to 1; `by` is how much one rating counts (a person's word more than a measurement)
  T.learn = (names, r, c, by = 0.25) => {
    r = clamp(r, -1, 1); levels(c).forEach((k, i) => { const t = T.d[k] || (T.d[k] = {}), w = by * [1, 0.6, 0.35][Math.min(2, i)]; for (const nm of new Set([].concat(names))) { const x = t[nm] || (t[nm] = { v: 0, n: 0 }); x.v = +(x.v + w * (r - x.v)).toFixed(4); x.n = +(x.n + by * 4).toFixed(2); } }); save();
  };
  T.top = (c, n = 6) => { const all = new Set(levels(c).flatMap(k => Object.keys(T.d[k] || {}))); return [...all].map(k => [k, T.value(k, c)]).filter(x => Math.abs(x[1]) > 0.03).sort((a, b) => b[1] - a[1]).slice(0, n); };
  T.forget = () => { T.d = {}; save(); };
  T.nice = k => { const [t, ...x] = k.split(':'), n = x.join(':'); return { move: n, way: n.toLowerCase(), inst: `the ${n} sound`, fx: `${n} on a part`, logic: `the ${n} logic idea`, form: `songs with ${n}`, beat: n, fill: `“${n}” as a fill`, build: `builds where ${n}`, pull: `builds that end with ${n}` }[t] || k; };
  return T;
})();
if (typeof module !== 'undefined') module.exports = Taste;
