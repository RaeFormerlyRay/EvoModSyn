// listen.js: listens to a real recording and writes down what is in it. Drop a track on the performer and this measures
// its tempo, key, swing, what the kick, the middle and the tops play on a 16-step grid, how much the bars change, the
// bass notes, the chords and the form. The director (director.js) reads that as numbers and as a picture.
// The page never sends the audio anywhere: only the measurements and one spectrogram picture go to Claude.
'use strict';
const Listen = (() => {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const HOP = 256, median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }, mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function fft(re, im) {
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  }
  // three bands (kick and bass, middle, tops) as energy per frame, and the hits in each
  function bands(x, sr) {
    const nF = Math.floor(x.length / HOP), en = [0, 1, 2].map(() => new Float32Array(nF)), k = f => 1 - Math.exp(-2 * Math.PI * f / sr), kl = k(130), ka = k(300), kb = k(3000), kh = k(6000);
    let l1 = 0, l2 = 0, a1 = 0, b1 = 0, h1 = 0, h2 = 0;
    for (let f = 0; f < nF; f++) { let e0 = 0, e1 = 0, e2 = 0; for (let i = f * HOP, z = i + HOP; i < z; i++) { const v = x[i]; l1 += (v - l1) * kl; l2 += (l1 - l2) * kl; a1 += (v - a1) * ka; b1 += (v - a1 - b1) * kb; h1 += (v - h1) * kh; const h = v - h1; h2 += (h - h2) * kh; const t = h - h2; e0 += l2 * l2; e1 += b1 * b1; e2 += t * t; } en[0][f] = e0 / HOP; en[1][f] = e1 / HOP; en[2][f] = e2 / HOP; }
    // a hit is where the level just after is well above the level just before. A low note swings slowly, so the low band
    // is averaged over a longer stretch, or every swing of the wave would count as a hit
    const fps = sr / HOP, hits = en.map((e, b) => {
      const w = [6, 3, 2][b], gap = Math.round(fps * [0.075, 0.045, 0.035][b]), need = [1.1, 0.8, 0.8][b], c = new Float64Array(nF + 1); let top = 1e-9; for (let i = 0; i < nF; i++) c[i + 1] = c[i] + e[i]; const avg = (a, z) => (c[Math.min(nF, z)] - c[Math.max(0, a)]) / w; for (let i = 0; i < nF; i++) top = Math.max(top, avg(i, i + w));
      const fl = top * 1e-3, on = new Float32Array(nF); for (let i = 1; i < nF - w; i++) on[i] = Math.log((avg(i, i + w) + fl) / (avg(i - w, i) + fl));
      const out = []; for (let i = 1; i < nF - w; i++) { if (on[i] < need || avg(i, i + w) < top * 0.012) continue; let peak = true; for (let j = Math.max(0, i - w); j <= i + w; j++) if (on[j] > on[i] || (on[j] === on[i] && j < i)) { peak = false; break; } if (!peak) continue; const h = { t: i / fps, s: Math.sqrt(avg(i, i + w) / top), o: on[i] }, q = out[out.length - 1]; if (q && i / fps - q.t < gap / fps) { if (h.o > q.o) out[out.length - 1] = h; } else out.push(h); } return out;
    });
    return { en, hits, fps, nF };
  }
  // the note in a slice of low, slowed-down audio (autocorrelation), as a MIDI number, or null
  function lowNote(d, sr, from, n) {
    const a = Math.floor(from), lo = Math.floor(sr / 220), hi = Math.floor(sr / 32); if (a + n + hi > d.length) return null; let e = 0; for (let i = 0; i < n; i++) e += d[a + i] ** 2; if (e / n < 1e-5) return null;
    let m = 0; const c = []; for (let l = lo; l <= hi; l++) { let s = 0, q = 0; for (let i = 0; i < n; i++) { s += d[a + i] * d[a + i + l]; q += d[a + i + l] ** 2; } c[l] = s / Math.sqrt(e * q + 1e-12); if (c[l] > m) m = c[l]; } if (m < 0.75) return null;
    let l = lo + 1; while (l < hi && !(c[l] > 0.93 * m && c[l] >= c[l - 1] && c[l] >= c[l + 1])) l++; return Math.round(69 + 12 * Math.log2(sr / l / 440));
  }
  function shrink(x, sr, f) { const N = Math.floor(x.length / f), o = new Float32Array(N), k = 1 - Math.exp(-2 * Math.PI * (sr / f * 0.35) / sr); let a = 0, b = 0, i = 0; for (let n = 0; n < N; n++) { for (let j = 0; j < f; j++, i++) { a += (x[i] - a) * k; b += (a - b) * k; } o[n] = b; } return o; }
  function chordAt(d, sr, from, len) {
    const N = 8192, re = new Float64Array(N), im = new Float64Array(N), a = Math.floor(from), n = Math.min(N, Math.floor(len), d.length - a); if (n < 1024) return null; for (let i = 0; i < n; i++) re[i] = d[a + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); fft(re, im);
    const c = new Float64Array(12), k0 = Math.ceil(65 * N / sr), k1 = Math.floor(1600 * N / sr), g = new Float64Array(k1 + 2); let top = 0; for (let k = k0 - 1; k <= k1 + 1; k++) { g[k] = Math.hypot(re[k], im[k]); if (g[k] > top) top = g[k]; }
    for (let k = k0; k <= k1; k++) if (g[k] > top * 0.06 && g[k] > g[k - 1] && g[k] >= g[k + 1]) c[((Math.round(69 + 12 * Math.log2(k * sr / N / 440)) % 12) + 12) % 12] += Math.sqrt(g[k]); // only peaks that stand out: the noise floor has hundreds
    const all = c.reduce((p, q) => p + q, 0); if (all < 1e-3) return null; let best = null; for (let r = 0; r < 12; r++) for (const [t, iv] of [['', [0, 4, 7]], ['m', [0, 3, 7]]]) { const v = iv.reduce((p, q, i) => p + c[(r + q) % 12] * [1.1, 0.9, 1][i], 0) / all; if (!best || v > best.v) best = { v, name: NAMES[r] + t }; } return best.v > 0.36 ? best.name : null;
  }
  // Half a percent of error in the tempo is a whole 16th after half a minute, so the grid is fitted to the hits themselves:
  // the tempo near the first guess (or at a simple ratio of it) whose 16ths the hits agree on best, and where they start.
  function tighten(hits, an) {
    const H = [...hits[0], ...hits[2], ...hits[1]]; if (H.length < 12) return an; const T = Float64Array.from(H, h => h.t), W = Float64Array.from(H, h => h.s), all = W.reduce((a, b) => a + b, 0);
    const pull = six => { let c = 0, s = 0; for (let i = 0; i < T.length; i++) { const a = 2 * Math.PI * T[i] / six; c += W[i] * Math.cos(a); s += W[i] * Math.sin(a); } return [Math.hypot(c, s) / all, Math.atan2(s, c)]; };
    let best = null, home = 0; for (const r of [1, 4 / 3, 3 / 4, 3 / 2, 2 / 3]) for (let d = -0.012; d <= 0.012; d += 0.0002) { const bpm = an.bpm * r * (1 + d); if (bpm < 65 || bpm > 200) continue; const [R, ph] = pull(15 / bpm); if (r === 1) home = Math.max(home, R); if ((r === 1 || R > home + 0.15) && (!best || R > best.R)) best = { R, ph, bpm }; }
    const six = 15 / best.bpm, g = best.ph / (2 * Math.PI) * six; return { bpm: Math.round(best.bpm * 10) / 10, fb: g + Math.round((an.fb - g) / six) * six, exact: best.bpm };
  }
  // x: mono samples. an: { bpm, fb (the first downbeat, seconds), pc, minor, keyConf } from CDJ.analyze
  function profile(x, sr, an) {
    const dur = x.length / sr, { en, hits, fps, nF } = bands(x, sr), fit = tighten(hits, an), bar = 240 / (fit.exact || fit.bpm), six = bar / 16, first = ((fit.fb % bar) + bar) % bar, nBars = Math.max(0, Math.floor((dur - first) / bar));
    // every bar as 16 steps for each band, and how far the hits sit from the grid
    const grid = Array.from({ length: nBars }, () => [0, 1, 2].map(() => new Float32Array(16))), off = [], odd = [], even = [];
    hits.forEach((H, b) => H.forEach(h => { const p = (h.t - first) / six, q = Math.round(p), k = Math.floor(q / 16); if (k < 0 || k >= nBars) return; const s = q - k * 16; grid[k][b][s] = Math.max(grid[k][b][s], h.s); if (b !== 1) { off.push(Math.abs(p - q)); (s % 2 ? odd : even).push(p - q); } }));
    const loud = Array.from({ length: nBars }, (_, k) => { let e = 0, h = 0, n = 0; for (let f = Math.floor((first + k * bar) * fps); f < Math.min(nF, (first + (k + 1) * bar) * fps); f++, n++) { e += en[0][f] + en[1][f] + en[2][f]; h += en[2][f]; } return { db: 10 * Math.log10(e / Math.max(1, n) + 1e-10), high: h / (e + 1e-12) }; });
    // the main passage: the loudest eight bars
    const W = Math.min(8, nBars); let main = 0, bv = -1e9; for (let k = 0; k + W <= nBars; k++) { const v = mean(loud.slice(k, k + W).map(l => l.db)); if (v > bv) { bv = v; main = k; } }
    const line = b => { const top = Math.max(0.05, ...grid.slice(main, main + W).flatMap(g => [...g[b]])); return Array.from({ length: 16 }, (_, s) => { const v = grid.slice(main, main + W).map(g => g[b][s] / top), on = v.filter(q => q > 0.2).length / Math.max(1, W), a = mean(v.filter(q => q > 0.2)); return on > 0.6 ? (a > 0.7 ? 'X' : 'x') : on > 0.3 ? 'o' : '.'; }).join(''); };
    const bars = Array.from({ length: Math.min(4, W) }, (_, i) => [0, 1, 2].map(b => { const top = Math.max(0.05, ...grid.slice(main, main + W).flatMap(g => [...g[b]])); return [...grid[main + i][b]].map(v => v / top > 0.7 ? 'X' : v / top > 0.2 ? 'x' : '.').join(''); }));
    // how much one bar differs from the next, 0 a loop, 1 never the same twice
    let diff = 0, dn = 0; for (let k = main; k < main + W - 1; k++) for (const b of [0, 2]) { let u = 0, i = 0; for (let s = 0; s < 16; s++) { const p = grid[k][b][s] > 0.15, q = grid[k + 1][b][s] > 0.15; if (p || q) u++; if (p && q) i++; } if (u) { diff += 1 - i / u; dn++; } }
    const near = H => { let n = 0; for (let i = 1; i < H.length; i++) if (H[i].t - H[i - 1].t < six * 0.72) n++; return n / Math.max(1, H.length - 1); }, inMain = H => H.filter(h => h.t >= first + main * bar && h.t < first + (main + W) * bar);
    const f = Math.max(1, Math.round(sr / 3000)), low = shrink(x, sr, f), lr = sr / f, g = Math.max(1, Math.round(sr / 11025)), midS = shrink(x, sr, g), mr = sr / g;
    const bass = []; for (let k = main; k < main + Math.min(4, W); k++) bass.push(Array.from({ length: 8 }, (_, i) => { const n = lowNote(low, lr, (first + k * bar + i * bar / 8 + bar / 40) * lr, Math.floor(bar / 10 * lr)); return n == null ? '.' : NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1); }).join(' '));
    const chords = []; for (let k = main; k < main + W; k++) chords.push(chordAt(midS, mr, (first + k * bar) * mr, bar * mr) || '?');
    // the form: runs of bars that sound alike, in blocks of four
    const top = Math.max(...loud.map(l => l.db), -90), blocks = []; for (let k = 0; k < nBars; k += 4) { const L = loud.slice(k, k + 4), G = grid.slice(k, k + 4); blocks.push({ k, n: L.length, db: mean(L.map(l => l.db)) - top, kick: mean(G.map(q => q[0].filter(v => v > 0.2).length)), tops: mean(G.map(q => q[2].filter(v => v > 0.15).length)) }); }
    const form = []; for (const b of blocks) { const p = form[form.length - 1]; if (p && Math.abs(p.db - b.db) < 4 && Math.abs(p.kick - b.kick) < 2.5 && Math.abs(p.tops - b.tops) < 4) p.n += b.n; else form.push({ ...b }); }
    const how = b => `${b.db > -3 ? 'full' : b.db > -9 ? 'medium' : 'quiet'}${b.kick < 0.7 && b.tops < 1 ? ', no drums' : b.kick < 0.7 ? ', no kick' : b.tops < 1 ? ', no hats' : ''}`;
    return {
      dur, bpm: fit.bpm, key: NAMES[an.pc] + (an.minor ? ' minor' : ' major'), keyConf: +(an.keyConf ?? 0).toFixed(2), grid: off.length ? +(1 - clamp(median(off) * 4)).toFixed(2) : 0, swing: odd.length > 8 ? +clamp((median(odd) - median(even)) * 2, 0, 1).toFixed(2) : 0,
      steps: { low: line(0), mid: line(1), high: line(2) }, bars, change: +(dn ? diff / dn : 0).toFixed(2), rolls: +Math.max(near(inMain(hits[0])), near(inMain(hits[2])), near(inMain(hits[1]))).toFixed(2), density: +(inMain(hits[0]).length / (W * bar || 1) + inMain(hits[2]).length / (W * bar || 1)).toFixed(1),
      bass, chords, form: form.slice(0, 16).map(b => ({ at: +(first + b.k * bar).toFixed(1), bars: b.n, how: how(b) })), main: { at: first + main * bar, len: W * bar }, range: +(top - Math.min(top, ...loud.map(l => l.db).filter(v => v > -70))).toFixed(1)
    };
  }
  // ---------- the short form kept in the library, and the words made from it ----------
  // t is added by the library; everything else: tempo, grid, swing, key and its certainty, four bars of low|mid|tops, the
  // usual bar, change, rolls, density, bass, chords, then the sound: sub low mid high, brightness, noise, roughness, motion
  const compact = ({ p, m }) => ({ bpm: p.bpm, grid: p.grid, sw: p.swing, key: p.key, kc: p.keyConf, avg: [p.steps.low, p.steps.mid, p.steps.high].join('|'), bars: p.bars.map(b => b.join('|')), ch: p.change, ro: p.rolls, den: p.density, bass: p.bass, cho: p.chords.join(' '), ...(p.dur > 60 ? { dur: Math.round(p.dur), form: p.form.map(f => `${clock(f.at)} ${f.bars} bars ${f.how}`).join('; ') } : {}), snd: [m.sub, m.low, m.mid, m.high, m.centroidHz, m.noisiness, m.roughness, m.motion].map(v => +(+v || 0).toFixed(3)) });
  const say = s => `"${s.t}": ${s.bpm} BPM (${s.grid > 0.6 ? 'tight to the grid' : s.grid > 0.35 ? 'loose' : 'no steady grid, so the tempo is a guess'}; half or double is possible), swing ${Math.round(s.sw * 100)}%, ${s.key} (certainty ${s.kc})
  usual bar in 16ths, low|middle|tops (X strong, x usual, o sometimes): ${s.avg}
  four bars in a row: ${s.bars.join('  ')}
  bar-to-bar change ${s.ch} (0 a loop, 1 never repeats), ${Math.round(s.ro * 100)}% of hits closer than a 16th, ${s.den} hits a second
  bass, eight notes a bar: ${s.bass.join(' / ')}; chords by ear, one a bar: ${s.cho}${s.form ? `\n  form: ${s.form}` : ''}
  sound: sub ${s.snd[0]} low ${s.snd[1]} mid ${s.snd[2]} high ${s.snd[3]}, centre ${s.snd[4]} Hz, noise ${s.snd[5]}, roughness ${s.snd[6]}, movement ${s.snd[7]}`;

  // ---------- in the page: a recording in, measurements out ----------
  const L = { profile, compact, say, bands };
  L.measure = async buf => {
    const n = Math.min(buf.length, Math.floor(buf.sampleRate * 600)), C = Math.min(2, buf.numberOfChannels), x = new Float32Array(n); for (let c = 0; c < C; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) x[i] += d[i] / C; }
    if (n < buf.sampleRate * 4) throw new Error('that recording is shorter than four seconds');
    const p = profile(x, buf.sampleRate, await CDJ.analyze(buf)), a = Math.floor(p.main.at * buf.sampleRate), M = await Critic.measure(x.slice(a, a + Math.floor(clamp(p.main.len, 6, 12) * buf.sampleRate)), buf.sampleRate), { frames, ...m } = M;
    return { p, m, M };
  };
  return L;
})();
if (typeof module !== 'undefined') module.exports = Listen;
