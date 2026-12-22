// judge.js: scores music by the phrase, not by the moment. Every bar gets a grade from what the AI's ears heard and what
// that section was aiming for; a move is judged by the eight bars after it against the eight before.
'use strict';
const Judge = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
  const spread = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
  const J = { bars: [] };
  // one bar, 0 (wrong) to 1 (right): near the energy and brightness wanted, not too loud, not silent, not harsh
  J.grade = b => clamp(1 - Math.abs(b.energy - b.want.energy) * 1.1 - Math.abs(b.bright - b.want.bright) * 0.7 - Math.max(0, b.rms - b.want.loud - 3) / 12 - (b.rms < -50 ? 0.8 : 0) - b.clip * 0.4 - Math.max(0, b.high - 0.3) * 1.2);
  // a phrase: its bars, a little for movement inside it, a little less when it repeats without any change
  J.phrase = bars => {
    if (!bars.length) return null; const life = Math.min(0.08, spread(bars.map(b => b.energy)) * 0.6 + spread(bars.map(b => b.flux)) * 0.4), stale = bars.length >= 8 && bars.every(b => b.sig === bars[0].sig) ? 0.07 : 0;
    return clamp(mean(bars.map(J.grade)) + life - stale);
  };
  // -1 to 1, or null when there is too little music to compare
  J.verdict = (before, after) => { if (before.length < 2 || after.length < 3) return null; return clamp((J.phrase(after) - J.phrase(before)) * 2.4, -1, 1); };
  J.words = r => r == null ? 'not enough music to judge' : r > 0.25 ? 'clearly better' : r > 0.06 ? 'a little better' : r > -0.06 ? 'about the same' : r > -0.25 ? 'a little worse' : 'clearly worse';

  // ---------- listening (browser only) ----------
  J.start = (E, ears, target, sig) => {
    let cur = null;
    setInterval(() => {
      if (!E.running) { cur = null; return; } const n = Math.floor((E.step - (E.nextTime - E.ctx.currentTime) / E.sixteenth()) / 16);
      if (!cur || cur.n !== n) { if (cur && cur.k >= 3) { const b = { n: cur.n, sig: cur.sig, want: cur.want, clip: cur.clip / cur.k }; for (const k of ['energy', 'bright', 'rms', 'flux', 'high']) b[k] = cur[k] / cur.k; J.bars.push(b); if (J.bars.length > 64) J.bars.shift(); J.onbar?.(b); } cur = { n, k: 0, energy: 0, bright: 0, rms: 0, flux: 0, high: 0, clip: 0, sig: sig(), want: { ...target } }; }
      cur.k++; for (const k of ['energy', 'bright', 'rms', 'flux', 'high', 'clip']) cur[k] += ears[k];
    }, 200);
  };
  J.last = (n = 8) => J.bars.slice(-n);
  J.now = () => J.bars.length ? J.bars[J.bars.length - 1].n : -1;
  return J;
})();
if (typeof module !== 'undefined') module.exports = Judge;
