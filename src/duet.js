// duet.js — Duet, the audio input the AI listens to (2026-12-04). It takes your instrument from a USB audio
// interface (or any signal in the patch: a CDJ deck, a sampler, the drums) and works out what you are playing:
//  * tempo and beat phase from your strumming (onset energy, autocorrelation, a phase search), with CLK/BEAT/BAR
//    outs locked to your playing and a SYNC toggle that pulls the master clock along with you
//  * the chord under your hands (a 12-note chroma matched against major, minor and 7th chords), the key over the
//    last ~20 seconds (Krumhansl profiles, helped by which chords you keep coming home to), and the progression:
//    once a loop of 1, 2, 4 or 8 bars repeats, Duet sets each next bar's chord ahead of time
//  * START: the transport waits for your first note (or for the tempo to lock) and the band comes in with you
//  * toggles for how the AI reacts: SYNC tempo, KEY, CHORDS, GROOVE (drums and bass lock to your strum
//    pattern), DYN (the band's energy follows how hard you play), SPACE (the lead backs off while you play and
//    answers when you rest)
// The analysis is light: one tiny AudioWorklet (or an analyser fallback) for onsets, one FFT read 10× a second.
'use strict';
const DuetCore = (() => {
  // ---------- onset detection function: high-passed energy, positive log-energy jumps per hop ----------
  // This class is also sent to the AudioWorklet as source text, so it must stay self-contained.
  class OdfState {
    // two bands: the lows (kicks, bass notes) and the highs above 250 Hz (picks, strums, hats). The weights change
    // with what is plugged in: a guitar leans on the highs, a full track on the kick, a synth on both.
    constructor(sr, hop) { this.hop = hop; this.a = Math.exp(-2 * Math.PI * 250 / sr); this.b = 1 - Math.exp(-2 * Math.PI * 150 / sr); this.y = 0; this.xp = 0; this.l = 0; this.eh = 0; this.el = 0; this.s = 0; this.n = 0; this.ph = 0; this.pl = 0; this.wl = 0.35; this.wh = 1; }
    weights(wl, wh) { this.wl = wl; this.wh = wh; }
    push(x) { // one sample in; returns true when a hop is complete (read this.odf and this.rms)
      const y = this.a * (this.y + x - this.xp); this.xp = x; this.y = y; this.l += this.b * (x - this.l);
      this.eh += y * y; this.el += this.l * this.l; this.s += x * x;
      if (++this.n < this.hop) return false;
      const ch = Math.log(1 + 100 * Math.sqrt(this.eh / this.n)), cl = Math.log(1 + 60 * Math.sqrt(this.el / this.n));
      this.odf = this.wh * Math.max(0, ch - this.ph) + this.wl * Math.max(0, cl - this.pl); this.rms = Math.sqrt(this.s / this.n);
      this.ph = ch; this.pl = cl; this.eh = 0; this.el = 0; this.s = 0; this.n = 0; return true;
    }
  }
  // what each source type changes: onset band weights, the pitch range read, how slowly chords settle, the tempo prior
  const KINDS = {
    GUITAR: { wl: 0.35, wh: 1, f0: 70, f1: 2100, ema: 0.55, minScore: 0.6, prior: 105 },
    SYNTH: { wl: 0.7, wh: 0.9, f0: 50, f1: 2600, ema: 0.7, minScore: 0.62, prior: 115 },
    TRACK: { wl: 1.1, wh: 0.6, f0: 62, f1: 1800, ema: 0.7, minScore: 0.55, prior: 122 },
    AUTO: { wl: 0.7, wh: 0.85, f0: 55, f1: 2000, ema: 0.68, minScore: 0.58, prior: 115 }
  };
  // offline: a whole buffer to ODF frames (used by the tests and by the analyser fallback)
  function odfFrames(x, sr, hop = 512, kind = 'GUITAR') { const st = new OdfState(sr, hop), K = KINDS[kind] || KINDS.AUTO; st.weights(K.wl, K.wh); const odf = [], rms = []; for (let i = 0; i < x.length; i++) if (st.push(x[i])) { odf.push(st.odf); rms.push(st.rms); } return { odf, rms, fps: sr / hop }; }

  // ---------- tempo: autocorrelation of the ODF, a comb over 2× the lag, a prior around 110 BPM ----------
  function tempo(odf, fps, o = {}) {
    const n = odf.length; if (n < fps * 2.5) return null;
    const lo = o.lo || 60, hi = o.hi || 200, prior = o.prior || 110;
    // smear each onset over a few frames, so lags that fall between frames (and their multiples) still line up
    const sm = new Float32Array(n), KER = [0.15, 0.5, 1, 0.5, 0.15];
    for (let i = 0; i < n; i++) { let v = 0; for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < n) v += odf[j] * KER[k + 2]; } sm[i] = v; }
    let mu = 0; for (const v of sm) mu += v; mu /= n;
    const x = new Float32Array(n); let e0 = 0; for (let i = 0; i < n; i++) { x[i] = sm[i] - mu; e0 += x[i] * x[i]; }
    if (e0 < 1e-6) return null;
    const Lmin = Math.max(2, Math.floor(fps * 60 / hi)), Lmax = Math.ceil(fps * 60 / lo), top = Math.min(n - 1, 4 * Lmax + 2);
    const ac = new Float32Array(top + 2);
    for (let L = Lmin >> 1; L <= top; L++) { let s = 0; for (let i = L; i < n; i++) s += x[i] * x[i - L]; ac[L] = s / e0 * n / (n - L); }
    const at = v => { if (v > top) return null; const i = Math.floor(v), f = v - i; return ac[i] * (1 - f) + ac[i + 1] * f; };
    // a comb: the true beat also lines up at 2, 3 and 4 beats (a bar), a dotted or triplet lag does not
    const sc = new Float32Array(Lmax + 2);
    let best = -1, bs = -1e9;
    for (let L = Lmin; L <= Lmax; L++) {
      let comb = 0, w = 0; for (let k = 1; k <= 4; k++) { const v = at(k * L); if (v == null) break; comb += v / Math.sqrt(k); w += 1 / Math.sqrt(k); }
      comb = comb / (w || 1) + 0.2 * at(L / 2);
      const bpm = 60 * fps / L, pw = Math.exp(-0.5 * Math.pow(Math.log2(bpm / prior) / 0.9, 2));
      sc[L] = comb * pw; if (sc[L] > bs) { bs = sc[L]; best = L; }
    }
    if (best < 0 || ac[best] <= 0.02) return null;
    let Lf = best; if (best > Lmin && best < Lmax) { const a = sc[best - 1], b = sc[best], c = sc[best + 1], d = a - 2 * b + c; if (d < 0) Lf = best + 0.5 * (a - c) / d; }
    // phase: where along the last few periods the onsets line up best (frames back from the newest frame)
    const span = Math.min(n - 1, Math.round(fps * 4)); let ph = 0, pb = -1;
    for (let p = 0; p < Math.ceil(Lf); p++) { let s = 0; for (let k = 0; p + k * Lf <= span; k++) { const i = n - 1 - Math.round(p + k * Lf); s += odf[i] + 0.5 * ((odf[i - 1] || 0) + (odf[i + 1] || 0)); } if (s > pb) { pb = s; ph = p; } }
    return { bpm: 60 * fps / Lf, period: Lf / fps, conf: Math.max(0, Math.min(1, ac[best])), phase: ph / fps };
  }

  // ---------- pitch: chroma from an analyser's dB spectrum (peaks only, upper harmonics tamed) ----------
  function chroma(db, sr, fft, out = new Float32Array(12), f0 = 70, f1 = 2100) {
    out.fill(0); const bin = sr / fft, i0 = Math.max(2, Math.ceil(f0 / bin)), i1 = Math.min(db.length - 2, Math.floor(f1 / bin));
    let mx = -200; for (let i = i0; i <= i1; i++) if (db[i] > mx) mx = db[i];
    const floor = Math.max(-100, mx - 42);
    for (let i = i0; i <= i1; i++) {
      const b = db[i]; if (b < floor || b < db[i - 1] || b < db[i + 1]) continue;
      const a = db[i - 1], c = db[i + 1], d = a - 2 * b + c, p = d < 0 ? 0.5 * (a - c) / d : 0, f = (i + p) * bin;
      const midi = 69 + 12 * Math.log2(f / 440), r = Math.round(midi); if (Math.abs(midi - r) > 0.38) continue;
      const w = Math.pow(10, (b - mx) / 20) * (f < 520 ? 1 : 520 / f);
      out[((r % 12) + 12) % 12] += w;
    }
    let m = 0; for (const v of out) m = Math.max(m, v); if (m > 0) for (let i = 0; i < 12; i++) out[i] /= m;
    return out;
  }
  const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const QUAL = [['', [0, 4, 7], 1], ['m', [0, 3, 7], 1], ['7', [0, 4, 7, 10], 0.95], ['m7', [0, 3, 7, 10], 0.95]];
  const TEMPL = []; for (let r = 0; r < 12; r++) for (const [q, iv, bias] of QUAL) { const t = new Float32Array(12); iv.forEach((x, k) => { t[(r + x) % 12] = k ? 1 : 1.25; }); let nn = 0; for (const v of t) nn += v * v; TEMPL.push({ root: r, q, name: NN[r] + q, t, norm: Math.sqrt(nn), bias, minor: q[0] === 'm' }); }
  function chord(c) {
    let nn = 0; for (const v of c) nn += v * v; if (nn < 1e-6) return null; nn = Math.sqrt(nn);
    let best = null, bs = -1;
    for (const T of TEMPL) { let s = 0; for (let i = 0; i < 12; i++) s += c[i] * T.t[i]; s = s / (nn * T.norm) * T.bias; if (s > bs) { bs = s; best = T; } }
    return best && { root: best.root, q: best.q, name: best.name, minor: best.minor, score: bs };
  }
  // ---------- key: Krumhansl-Kessler profiles, plus a bonus for the key whose tonic chord you keep playing ----------
  const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const pearson = (a, b, sh) => { let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12; let s = 0, sa = 0, sb = 0; for (let i = 0; i < 12; i++) { const x = a[(i + sh) % 12] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; } return s / Math.sqrt(sa * sb + 1e-12); };
  function key(acc, chordCount = {}) {
    let tot = 0; for (const v of acc) tot += v; if (tot < 1e-6) return null;
    let cn = 0; for (const k in chordCount) cn += chordCount[k];
    const all = [];
    for (let r = 0; r < 12; r++) for (const minor of [false, true]) {
      const tonic = NN[r] + (minor ? 'm' : ''), share = cn ? ((chordCount[tonic] || 0) + (chordCount[tonic + '7'] || 0) * 0.6) / cn : 0;
      all.push({ root: r, minor, s: pearson(acc, minor ? KMIN : KMAJ, r) + 0.35 * share });
    }
    const scores = all.map(k => k.s); // index r*2 + minor, for callers that smooth over time
    all.sort((a, b) => b.s - a.s);
    return { ...keyOf(all[0].root, all[0].minor), conf: Math.max(0, Math.min(1, (all[0].s - all[1].s) * 4 + (all[0].s - 0.5))), scores };
  }
  const keyOf = (root, minor) => ({ root, minor, scale: minor ? 'MINOR' : 'MAJOR', name: NN[root] + (minor ? ' minor' : ' major') });
  // a key written by someone else (a CDJ deck's tag): 'Am', 'A minor', 'F#', 'Gb major', '8A' (Camelot)
  const FLAT = { DB: 'C#', EB: 'D#', GB: 'F#', AB: 'G#', BB: 'A#', CB: 'B', FB: 'E' };
  const CAM_MIN = { 1: 'G#', 2: 'D#', 3: 'A#', 4: 'F', 5: 'C', 6: 'G', 7: 'D', 8: 'A', 9: 'E', 10: 'B', 11: 'F#', 12: 'C#' }, CAM_MAJ = { 1: 'B', 2: 'F#', 3: 'C#', 4: 'G#', 5: 'D#', 6: 'A#', 7: 'F', 8: 'C', 9: 'G', 10: 'D', 11: 'A', 12: 'E' };
  function parseKey(s) {
    if (!s) return null; s = String(s).trim();
    const cm = s.match(/^(\d{1,2})\s*([AB])$/i); if (cm) { const minor = cm[2].toUpperCase() === 'A', nm = (minor ? CAM_MIN : CAM_MAJ)[+cm[1]]; if (!nm) return null; const r = NN.indexOf(nm); return { root: r, minor, scale: minor ? 'MINOR' : 'MAJOR', name: nm + (minor ? ' minor' : ' major'), conf: 1 }; }
    const m = s.match(/^([A-Ga-g])([#b♯♭]?)\s*(maj(?:or)?|m(?:in(?:or)?)?)?/); if (!m) return null;
    let nm = m[1].toUpperCase() + (m[2] === '#' || m[2] === '♯' ? '#' : m[2] === 'b' || m[2] === '♭' ? 'B' : '');
    nm = FLAT[nm] || nm.replace(/B$/, '') ; const r = NN.indexOf(nm.length > 1 && nm[1] === '#' ? nm : nm[0]); if (r < 0) return null;
    const minor = !!m[3] && /^m(?!aj)/i.test(m[3]);
    return { root: r, minor, scale: minor ? 'MINOR' : 'MAJOR', name: NN[r] + (minor ? ' minor' : ' major'), conf: 1 };
  }
  // the scale degree of a chord root inside a key (null when the chord is outside the scale)
  function degreeIn(k, chordRoot) {
    const sc = DSP.SCALES[k.scale] || DSP.SCALES.MINOR, st = ((chordRoot - k.root) % 12 + 12) % 12, i = sc.indexOf(st);
    return i < 0 ? null : i;
  }
  // the smallest loop (1, 2, 4 or 8 bars) the last bars repeat; hist maps bar → chord name (or null)
  function findLoop(hist, last) {
    // 2-bar loops must repeat three times, 4- and 8-bar loops twice; a one-chord vamp is just followed live
    for (const n of [2, 4, 8]) {
      const need = n === 2 ? 3 * n : 2 * n; let ok = true; const set = new Set();
      for (let i = last - need + 1; i <= last; i++) { const a = hist[i]; if (a == null) { ok = false; break; } if (i - n > last - need && hist[i - n] !== a) { ok = false; break; } set.add(a); }
      if (ok && set.size > 1) return { n, anchor: last - n + 1 };
    }
    return null;
  }
  // worklet source: the ODF state above plus a processor that posts frames in small batches
  const workletSrc = () => `${OdfState.toString()}
class DuetTap extends AudioWorkletProcessor {
  constructor() { super(); this.st = new OdfState(sampleRate, 512); this.odf = []; this.rms = []; this.t0 = 0; this.port.onmessage = e => { if (e.data && e.data.end) this.end = true; if (e.data && e.data.w) this.st.weights(e.data.w[0], e.data.w[1]); }; }
  process(inputs) {
    if (this.end) return false;
    const ins = inputs[0], ch = ins && ins[0];
    if (ch) {
      const c2 = ins[1];
      for (let i = 0; i < ch.length; i++) {
        if (this.st.push(c2 ? (ch[i] + c2[i]) * 0.5 : ch[i])) {
          if (!this.odf.length) this.t0 = currentTime + (i + 1) / sampleRate;
          this.odf.push(this.st.odf); this.rms.push(this.st.rms);
          if (this.odf.length >= 4) { this.port.postMessage({ t0: this.t0, dt: 512 / sampleRate, odf: this.odf, rms: this.rms }); this.odf = []; this.rms = []; }
        }
      }
    }
    return true;
  }
}
registerProcessor('duet-tap', DuetTap);`;
  let wk = null;
  const loadWorklet = ctx => wk || (wk = (async () => {
    if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return false;
    try { const url = URL.createObjectURL(new Blob([workletSrc()], { type: 'text/javascript' })); await ctx.audioWorklet.addModule(url); return true; }
    catch (e) { console.warn('Duet: no AudioWorklet here, using the analyser fallback', e); return false; }
  })());
  return { OdfState, KINDS, odfFrames, tempo, chroma, chord, key, keyOf, parseKey, degreeIn, findLoop, loadWorklet, NN, TEMPL };
})();

const Duet = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module, C = DuetCore;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.03) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const OO = ['OFF', 'ON'];
  const D = { band: null, aiDriven: false, last: null };
  const log = (cls, s) => { try { AI.log?.(cls, s); } catch (e) { /* the AI is not up yet */ } };
  let devices = [];
  async function listDevices() { try { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch (e) { devices = []; } return devices; }

  function DuetMod(id) {
    const m = new M(id, { name: 'Duet', sub: 'audio in · follows your tempo, key & chords', width: 470, stripe: '#e0a15a' });
    m.family = 'fx'; m.alwaysOn = true; // it listens to your interface without a cable
    // ---- signal path: interface and/or patch → input gain → analysis taps and the THRU out ----
    const patchIn = gain(1), patchIn2 = gain(1), patchGate = gain(0), micGate = gain(1), pre = gain(1), thru = gain(0), envOut = ctx.createConstantSource(), tempoOut = ctx.createConstantSource();
    envOut.offset.value = 0; tempoOut.offset.value = 0; envOut.start(); tempoOut.start();
    patchIn.connect(patchGate); patchIn2.connect(patchGate); patchGate.connect(pre); micGate.connect(pre); pre.connect(thru);
    const split = ctx.createChannelSplitter(2), chSel = [gain(1), gain(0)]; split.connect(chSel[0], 0); split.connect(chSel[1], 1); chSel.forEach(g => g.connect(micGate));
    const fan = ctx.createAnalyser(); fan.fftSize = 8192; fan.smoothingTimeConstant = 0.35; fan.minDecibels = -110; pre.connect(fan); // pitch (also feeds the layer sink)
    const tan = ctx.createAnalyser(); tan.fftSize = 1024; pre.connect(tan); m.tan = tan; // levels, scope, and the onset fallback
    m.mic = null; m.micState = 'off'; m.deviceId = '';
    // ---- state the analysis keeps ----
    const fpsGuess = ctx.sampleRate / 512, RING = Math.round(fpsGuess * 7);
    const odf = new Float32Array(RING), rmsR = new Float32Array(RING); let ri = 0, nFrames = 0, lastFrameT = 0, fps = fpsGuess;
    m.onsets = []; m.level = 0; m.levelDb = -90; m.peakDb = -30; m.playing = false; m.lastOnset = -9; m.firstHeard = false; m.armed = false;
    m.tempo = null; m.key = null; m.chord = null; m.loop = null; m.barHist = {}; m.chordCount = {}; m.groove = new Float32Array(16); m.density = 0;
    const chAcc = new Float32Array(12), chEma = new Float32Array(12), chBuf = new Float32Array(12), dbBuf = new Float32Array(fan.frequencyBinCount);
    const keyEma = new Float32Array(24); let keyN = 0, firstChord = null, phaseLocked = false, changeBeats = [], lastAnchor = -99;
    let cand = null, candN = 0, lastChromaT = 0, lastTempoT = 0, tempoVotes = [], barNow = null, barAcc = {}, lastBeatAdj = 0, lastBpmSet = 0, grid = null, lastFb = 0, oddLive = 0;

    m.p('src', { label: 'Source', steps: ['INTERFACE', 'PATCH', 'BOTH'], def: 0, apply: (v, p) => { const c = p.choice; smooth(micGate.gain, c !== 'PATCH' ? 1 : 0); smooth(patchGate.gain, c !== 'INTERFACE' ? 1 : 0); m.ui?.paint?.(); } });
    m.p('chan', { label: 'Input', steps: ['1', '2', '1+2'], def: 0, apply: (v, p) => { const c = p.choice; smooth(chSel[0].gain, c === '2' ? 0 : c === '1+2' ? 0.7 : 1); smooth(chSel[1].gain, c === '1' ? 0 : c === '1+2' ? 0.7 : 1); } });
    m.p('gain', { label: 'Gain', min: 0.25, max: 8, curve: 'exp', def: 0.5, fmt: v => (20 * Math.log10(v) >= 0 ? '+' : '') + Math.round(20 * Math.log10(v)) + 'dB', ar: v => [[pre.gain, v, 0.03]] });
    m.p('sens', { label: 'Sens', def: 0.55, fmt: pct });
    m.p('kind', { label: 'Listen to', steps: ['AUTO', 'GUITAR', 'SYNTH', 'TRACK'], def: 0, apply: (v, p) => { const K = C.KINDS[p.choice]; node?.port.postMessage({ w: [K.wl, K.wh] }); fbState?.weights(K.wl, K.wh); } });
    m.p('feel', { label: 'Feel', steps: ['HALF', 'AUTO', 'DOUBLE'], def: 0.5 });
    m.p('thru', { label: 'Thru', def: 0, fmt: pct, ar: v => [[thru.gain, v * 0.9, 0.03]] });
    // the reaction toggles (the AI reads these; SYNC, CHORDS and START also act on their own)
    m.p('sync', { label: 'BPM sync', steps: OO, def: 1 });
    m.p('fkey', { label: 'Key', steps: OO, def: 1 });
    m.p('chords', { label: 'Chords', steps: OO, def: 1 });
    m.p('groove', { label: 'Groove', steps: OO, def: 1 });
    m.p('dyn', { label: 'Dynamics', steps: OO, def: 1 });
    m.p('space', { label: 'Space', steps: OO, def: 1 });
    m.p('start', { label: 'Start', steps: ['OFF', '1ST NOTE', 'LOCKED'], def: 0, apply: (v, p) => m.arm(p.choice !== 'OFF') });

    m.inAudio('IN', patchIn, 'audio from the patch (a CDJ deck, a sampler, the mix): set Source to PATCH or BOTH');
    m.inAudio('IN2', patchIn2, 'a second patch input, summed with IN');
    m.outAudio('THRU', thru, 'your instrument, to send through the rack\'s effects (Thru sets the level)');
    m.outEvent('CLK', '16th notes locked to your playing'); m.outEvent('BEAT', 'quarter notes locked to your playing'); m.outEvent('BAR', 'every 4 beats');
    m.outEvent('ONSET', 'a trigger on every strum or note you play'); m.outEvent('ROOT', 'the chord root as a note on every strum (for a bass that plays with you)');
    m.outAudio('TEMPO', tempoOut, 'your tempo as a voltage (BPM / 200)', true); m.outAudio('ENV', envOut, 'how loud you are playing (0 to 1)', true);
    m.layout = [{ custom: 'duet' }, { k: ['src', 'kind', 'chan', 'gain', 'sens', 'feel', 'thru'], cls: 'kgrid seven' }];

    // ---- connect the USB audio interface ----
    m.connectInterface = async function (deviceId) {
      if (!navigator.mediaDevices?.getUserMedia) { m.micState = 'blocked'; m.micErr = 'this browser gives no access to audio inputs'; m.ui?.paint?.(); return false; }
      try {
        if (ctx.state !== 'running') { const pw = document.querySelector('#power'); if (pw) pw.click(); else await ctx.resume(); }
        m.micState = 'asking'; m.ui?.paint?.();
        const want = deviceId ?? m.deviceId;
        const st = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: want ? { exact: want } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } } });
        m.disconnectInterface(true);
        m.stream = st; m.mic = ctx.createMediaStreamSource(st); m.mic.connect(split);
        const tr = st.getAudioTracks()[0]; m.deviceId = tr?.getSettings?.().deviceId || want || ''; m.deviceLabel = tr?.label || 'audio input';
        m.micState = 'on'; m.micErr = ''; await listDevices(); m.ui?.paint?.(); m.ui?.fillDevices?.();
        if (m.params.src.choice === 'PATCH') m.params.src.setNorm(m.params.src.normOf('BOTH'));
        log('sys', `Duet is listening to <b>${String(m.deviceLabel).replace(/[<>&]/g, '')}</b>`);
        if (m.v('start')) m.arm(true);
        return true;
      } catch (e) {
        m.micState = 'blocked'; m.micErr = e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'audio input was blocked (allow the microphone for this page, or open PatchMind as a downloaded file)' : e.name === 'NotFoundError' ? 'no audio input found: plug in the interface and press Connect again' : (e.message || String(e));
        m.ui?.paint?.(); log('err', 'Duet: ' + m.micErr); return false;
      }
    };
    m.disconnectInterface = function (quiet) { if (m.mic) { try { m.mic.disconnect(); } catch (e) { /* gone */ } m.mic = null; } if (m.stream) { m.stream.getTracks().forEach(t => t.stop()); m.stream = null; } if (!quiet) { m.micState = 'off'; m.ui?.paint?.(); } };

    // ---- START: hold the transport until you play ----
    m.arm = function (on) {
      m.armed = !!on;
      if (on && E.running && !m.firstHeard) { E.stop(); log('sys', 'Duet: the clock waits for your first note'); }
      m.ui?.paint?.();
    };
    const onTransport = r => { if (m.disposed) return; if (!r) { phaseLocked = false; m.anchorT = null; } if (!r && m.v('start') && !A_busyEnding()) { m.armed = true; m.firstHeard = false; } m.ui?.paint?.(); };
    const A_busyEnding = () => typeof AI !== 'undefined' && AI.stateName === 'Ending the set';
    E.on('transport', onTransport);

    // where is the transport (in 16ths) at audio time t
    const stepAt = t => E.step - (E.nextTime - t) / E.sixteenth();
    const deck = () => { const c = E.findCable(m.id, 'IN') || E.findCable(m.id, 'IN2'); const s = c && E.mods[c.from.mod]; try { return s?.deckInfo && m.params.src.choice !== 'INTERFACE' ? s.deckInfo() : null; } catch (e) { return null; } };

    // ---- per-frame: onsets ----
    function frame(t, v, r) {
      odf[ri] = v; rmsR[ri] = r; ri = (ri + 1) % RING; nFrames++; lastFrameT = t;
      const db = 20 * Math.log10(r + 1e-9), gate = -62 + (1 - m.v('sens')) * 22;
      m.levelDb = m.levelDb * 0.9 + db * 0.1; m.level = clamp((m.levelDb + 60) / 54);
      if (db > m.peakDb) m.peakDb = db; else m.peakDb -= 0.004;
      // a peak: the previous frame stood above its neighbours and above the local average
      const i1 = (ri - 2 + RING) % RING, i0 = (ri - 3 + RING) % RING, p = odf[i1];
      if (p >= odf[i0] && p > v) {
        let mu = 0; for (let k = 3; k < 40; k++) mu += odf[(ri - k + RING) % RING]; mu /= 37;
        const thr = Math.max(0.05 + (1 - m.v('sens')) * 0.3, mu * 1.5 + 0.03), tOn = t - 1 / fps;
        if (p > thr && 20 * Math.log10(rmsR[i1] + 1e-9) > gate && tOn - m.lastOnset > 0.085) onset(tOn, clamp(p / (thr * 3)));
      }
      m.playing = now() - m.lastOnset < 2.2 && db > gate - 6;
    }
    function onset(t, vel) {
      m.lastOnset = t; m.onsets.push({ t, vel }); if (m.onsets.length > 64) m.onsets.shift();
      const tt = Math.max(now() + 0.005, t);
      m.emit('ONSET', { kind: 'trig', time: tt, vel: 0.5 + vel * 0.5 });
      if (m.chord) m.emit('ROOT', { kind: 'note', time: tt, midi: 36 + m.chord.root, dur: 0.22, vel: 0.6 + vel * 0.4 });
      for (let k = 0; k < 12; k++) chEma[k] *= 0.45; // a new strum: forget the old chord faster
      // the groove: where in the bar you strike, weighted by how hard
      if (E.running) { const s = stepAt(t), ix = ((Math.round(s) % 16) + 16) % 16; m.groove[ix] += 0.4 + vel; }
      if (m.armed && !m.firstHeard) {
        m.firstHeard = true;
        if (m.params.start.choice === '1ST NOTE' && !E.running && ctx.state === 'running') { E.start(); E.nextTime = now() + 0.008; m.anchorT = E.nextTime; phaseLocked = false; m.armed = false; log('sys', 'Duet: heard your first note, the band starts with you'); }
      }
      m.ui?.blip?.(vel);
    }
    // the worklet (or, without one, the analyser fallback) feeds frame()
    let node = null, fbState = null; const fbBuf = new Float32Array(1024);
    C.loadWorklet(ctx).then(ok => {
      if (m.disposed) return;
      if (ok) {
        try {
          node = new AudioWorkletNode(ctx, 'duet-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); pre.connect(node); node.connect(E.layers[m.layer ?? 0].sink);
          node.port.onmessage = e => { const d = e.data; fps = 1 / d.dt; for (let k = 0; k < d.odf.length; k++) frame(d.t0 + k * d.dt, d.odf[k], d.rms[k]); };
          { const K = C.KINDS[m.params.kind.choice]; node.port.postMessage({ w: [K.wl, K.wh] }); } m.engine = 'worklet'; return;
        } catch (e) { console.warn('Duet worklet', e); }
      }
      m.engine = 'analyser'; fbState = new C.OdfState(ctx.sampleRate, 512); { const K = C.KINDS[m.params.kind.choice]; fbState.weights(K.wl, K.wh); }
    });
    function fallback(t) {
      if (!fbState) return;
      const sr = ctx.sampleRate, n = clamp(Math.round((t - (lastFb || t - 0.025)) * sr), 0, 1024); lastFb = t; if (!n) return;
      tan.getFloatTimeDomainData(fbBuf);
      for (let i = 1024 - n; i < 1024; i++) if (fbState.push(fbBuf[i])) frame(t - (1023 - i) / sr, fbState.odf, fbState.rms);
    }

    // ---- slower analysis: chords and key 10×/s, tempo 2×/s ----
    function analyse(t) {
      const live = m.micState === 'on' || (m.params.src.choice !== 'INTERFACE' && (E.findCable(m.id, 'IN') || E.findCable(m.id, 'IN2')));
      if (!live) return;
      const dk = deck();
      if (t - lastChromaT > 0.1) {
        lastChromaT = t;
        if (m.levelDb > -58 + (1 - m.v('sens')) * 18) {
          const K = C.KINDS[m.params.kind.choice]; fan.getFloatFrequencyData(dbBuf); C.chroma(dbBuf, ctx.sampleRate, fan.fftSize, chBuf, K.f0, K.f1);
          for (let k = 0; k < 12; k++) { chEma[k] = chEma[k] * K.ema + chBuf[k] * (1 - K.ema); chAcc[k] = chAcc[k] * 0.995 + chBuf[k] * 0.05; }
          const c = C.chord(chEma);
          if (c && c.score > K.minScore) {
            if (cand && cand.name === c.name) candN++; else { cand = c; candN = 1; }
            if (candN >= 2 && (!m.chord || m.chord.name !== c.name)) chordChange(c, t);
          }
          if (m.chord && E.running) barAcc[m.chord.name] = (barAcc[m.chord.name] || 0) + 0.1;
        }
        // key: from the long chroma and the chords you keep landing on (a deck's tag wins when there is one)
        // the scores are smoothed over ~8 s and the key only moves when another one stays clearly ahead for 4 s,
        // so A minor and its relative C major do not flip back and forth with every chord
        const dkKey = dk?.key && C.parseKey(dk.key);
        if (dkKey) m.key = { ...dkKey, steady: 1, fromDeck: true };
        else if (m.levelDb > -58 + (1 - m.v('sens')) * 18) {
          const k = C.key(chAcc, m.chordCount);
          if (k) {
            for (let i = 0; i < 24; i++) keyEma[i] = keyEma[i] * 0.988 + k.scores[i] * 0.012 + (firstChord && i === firstChord.root * 2 + (firstChord.minor ? 1 : 0) ? 0.0012 : 0);
            let bi = 0; for (let i = 1; i < 24; i++) if (keyEma[i] > keyEma[bi]) bi = i;
            const cur = m.key && !m.key.fromDeck ? m.key.root * 2 + (m.key.minor ? 1 : 0) : -1;
            if (cur < 0) { if (++keyN > 25) m.key = { ...C.keyOf(bi >> 1, !!(bi & 1)), conf: k.conf }; }
            else if (bi !== cur && keyEma[bi] - keyEma[cur] > 0.015) { if (++keyN > 40) { m.key = { ...C.keyOf(bi >> 1, !!(bi & 1)), conf: k.conf }; keyN = 0; log('ear', `Duet hears a new key: <b>${m.key.name}</b>`); } }
            else { keyN = 0; m.key.conf = m.key.conf * 0.9 + k.conf * 0.1; }
            if (m.key) { const sorted = [...keyEma].sort((a, b) => b - a); m.key.steady = clamp((sorted[0] - sorted[1]) * 30 + 0.5); }
          }
        }
        // the bar line: write down which chord held this bar, then look for a repeating loop
        if (E.running) { const b = Math.floor(stepAt(t) / 16); if (barNow == null) barNow = b; if (b !== barNow) { closeBar(barNow); barNow = b; } }
      }
      if (t - lastTempoT > 0.5) {
        lastTempoT = t;
        let est = null;
        if (dk?.bpm > 30) est = { bpm: +dk.bpm, period: 60 / dk.bpm, conf: 1, nextBeat: dk.beatPhase != null ? t + (1 - (dk.beatPhase % 1)) * 60 / dk.bpm : null, deck: true };
        else if (nFrames > fps * 3 && t - m.lastOnset < 3) {
          const n = Math.min(nFrames, RING), arr = new Float32Array(n); for (let k = 0; k < n; k++) arr[k] = odf[(ri - n + k + RING) % RING];
          const r = C.tempo(arr, fps, { prior: C.KINDS[m.params.kind.choice].prior }); if (r) { const f = m.params.feel.choice, mul = f === 'HALF' ? 0.5 : f === 'DOUBLE' ? 2 : 1; est = { bpm: clamp(r.bpm * mul, 40, 220), period: r.period / mul, conf: r.conf, lastBeat: lastFrameT - r.phase }; }
        }
        if (est) tempoIn(est, t);
      }
    }
    function tempoIn(est, t) {
      if (!est.deck) {
        tempoVotes.push(est.bpm); if (tempoVotes.length > 6) tempoVotes.shift();
        const near = tempoVotes.filter(b => Math.abs(b / est.bpm - 1) < 0.04).length;
        if (m.tempo && Math.abs(est.bpm / m.tempo.bpm - 1) < 0.04) est.bpm = m.tempo.bpm * 0.7 + est.bpm * 0.3; // steady: glide
        else if (near < (m.tempo ? 3 : 2)) return; // the first tempo needs two votes, a jump three
        else if (m.tempo) phaseLocked = false; // a new tempo: find the beat and the bar line again
        est.nextBeat = est.lastBeat + Math.ceil((t - est.lastBeat) / est.period + 1e-6) * est.period; est.period = 60 / est.bpm;
      }
      const was = m.tempo; m.tempo = { ...est, t };
      tempoOut.offset.setTargetAtTime(est.bpm / 200, now(), 0.05);
      if (!grid && est.conf > 0.15 && est.nextBeat) grid = { t: est.nextBeat, step: 0 };
      if (grid && est.nextBeat) { // keep the CLK/BEAT/BAR grid on your beat
        let next = grid.t + ((4 - grid.step % 4) % 4) * est.period / 4, err = est.nextBeat - next; err -= Math.round(err / est.period) * est.period;
        grid.t += clamp(err * 0.35, -0.02, 0.02);
      }
      // START LOCKED: come in on the next beat once the tempo is found
      if (m.armed && !E.running && m.params.start.choice === 'LOCKED' && est.conf > 0.2 && est.nextBeat && ctx.state === 'running') { setMaster(est.bpm, true); E.start(); E.nextTime = Math.max(now() + 0.01, est.nextBeat); m.armed = false; log('sys', `Duet: locked to ${est.bpm.toFixed(1)} BPM, the band comes in on the beat`); }
      if (!was) log('ear', `Duet hears <b>${est.bpm.toFixed(1)} BPM</b>${est.deck ? ' from the deck' : ''}`);
    }
    const setMaster = (bpm, force) => {
      if (!force && performance.now() - lastBpmSet < 900) return; lastBpmSet = performance.now();
      for (const L of [0, 1]) E.within(L, () => { const c = E.mods.clock; if (c && !c.params.bpm.locked && Math.abs(E.bpm - bpm) > 0.25) c.params.bpm.setNorm((bpm - 60) / 140); });
    };
    // SYNC: the master tempo follows you, and the transport's beat is nudged onto yours once per beat
    function syncMaster(t) {
      const tp = m.tempo; if (!m.v('sync') || !tp || tp.conf < 0.12 || !E.running || t - tp.t > 6) return;
      setMaster(tp.bpm);
      if (!tp.nextBeat || t - lastBeatAdj < tp.period * 0.9) return; lastBeatAdj = t;
      const P = tp.period, nb = tp.nextBeat;
      const six = E.sixteenth(), tn = E.nextTime + ((4 - E.step % 4) % 4) * six;
      let err = nb - tn; err -= Math.round(err / P) * P;
      if (!phaseLocked && Math.abs(err) > 0.06) {
        // the first lock: jump straight onto your beat (always forward, so nothing plays twice), then count the bars
        E.nextTime += err < 0 ? err + P : err; phaseLocked = true;
        const tb = E.nextTime + ((4 - E.step % 4) % 4) * six; reAnchor(tb, P);
      } else {
        if (Math.abs(err) > 0.004) E.nextTime += clamp(err * 0.3, -0.015, 0.015);
        if (!phaseLocked) { phaseLocked = true; reAnchor(tn, P); }
      }
    }
    // put the transport's bar line where your bar line is: your first note was a downbeat (START), or later on,
    // the beat where your chords keep changing is beat 1
    const shiftBars = (d, why) => {
      d = ((d % 16) + 16) % 16; if (d > 8) d -= 16; if (!d) return;
      E.step += d; m.barHist = {}; m.loop = null; barNow = null; barAcc = {}; changeBeats = []; lastAnchor = now();
      log('ear', `Duet moved the bar line ${Math.abs(d / 4)} beat${Math.abs(d) > 4 ? 's' : ''} ${d > 0 ? 'later' : 'earlier'}: ${why}`);
    };
    function reAnchor(tb, P) {
      if (m.anchorT == null) return;
      const beats = Math.round((tb - m.anchorT) / P), want = ((beats % 4) + 4) % 4, have = ((Math.round(stepAt(tb) / 4) % 4) + 4) % 4;
      shiftBars((want - have) * 4, 'your first note was the downbeat');
    }
    function barFromChords(t) {
      if (!m.v('sync') || !E.running || !m.tempo) return;
      // the strum that brought the chord in: the strongest onset in the window the chord detector lags behind by
      const lag = 0.25 + C.KINDS[m.params.kind.choice].ema * 0.5; let best = null; for (const o of m.onsets) if (o.t > t - lag && o.t <= t && (!best || o.vel > best.vel)) best = o;
      if (!best) return;
      const b = ((Math.round(stepAt(best.t) / 4) % 4) + 4) % 4;
      changeBeats.push(b); if (changeBeats.length > 8) changeBeats.shift();
      const cnt = [0, 0, 0, 0]; changeBeats.forEach(x => cnt[x]++);
      const top = cnt.indexOf(Math.max(...cnt));
      if (top && changeBeats.length >= 6 && cnt[top] >= changeBeats.length - 1 && now() - lastAnchor > 16) shiftBars(-top * 4, 'your chords change there');
    }
    function chordChange(c, t) {
      const prev = m.chord; m.chord = { ...c, t }; if (!firstChord) firstChord = c; m.chordCount[c.name] = (m.chordCount[c.name] || 0) * 0.98 + 1;
      m.ui?.paint?.();
      if (!E.running) return;
      if (prev) barFromChords(t);
      if (!m.v('chords')) return;
      const pred = m.loop && predicted(Math.floor(stepAt(t + 0.05) / 16));
      if (pred && pred === c.name) return; // the loop already put this chord here
      applyChord(c, Math.ceil(stepAt(now() + 0.03)));
      if (!prev) log('ear', `Duet hears <b>${c.name}</b>`);
    }
    const bandKey = () => D.band || (m.key && m.key.conf > 0.05 ? m.key : null);
    function applyChord(c, step) {
      const k = bandKey(); if (!k) return;
      const deg = C.degreeIn(k, c.root); if (deg == null) return;
      E.within(m.layer ?? 0, () => { const cur = E.harmony.length && E.chordAt(step); if (cur !== deg || !E.harmony.length) E.setHarmony(step, [deg], 1000); });
    }
    const predicted = b => { const L = m.loop; if (!L) return null; return m.barHist[L.anchor + (((b - L.anchor) % L.n) + L.n) % L.n] || null; };
    function closeBar(b) {
      let best = null, bt = 0, tot = 0; for (const [k, v] of Object.entries(barAcc)) { tot += v; if (v > bt) { bt = v; best = k; } }
      barAcc = {}; m.barHist[b] = tot > 0.6 && bt / tot > 0.45 ? best : null;
      for (const k of Object.keys(m.barHist)) if (+k < b - 40) delete m.barHist[k];
      for (let i = 0; i < 16; i++) m.groove[i] *= 0.82;
      // two bars in a row that do not match the loop: you have moved on, so follow live until a new loop repeats
      if (m.loop) { const pr = predicted(b); if (m.barHist[b] && pr && m.barHist[b] !== pr) { if (++oddLive >= 2) { m.loop = null; oddLive = 0; log('ear', 'Duet: you left the loop, following you live again'); } } else oddLive = 0; }
      const L = C.findLoop(m.barHist, b);
      if (L && (!m.loop || m.loop.n !== L.n) && !(m.loop && L.n > m.loop.n)) { m.loop = L; oddLive = 0; const seq = []; for (let i = 0; i < L.n; i++) seq.push(m.barHist[L.anchor + i]); m.loop.chords = seq; log('ear', `Duet learned your progression: <b>${seq.join(' → ')}</b> (${L.n} bar${L.n > 1 ? 's' : ''})`); }
      m.ui?.paint?.();
    }
    // a bar is about to start: when the loop is known, set its chord ahead of time
    const onBar = ev => { if (m.disposed || E.L !== (m.layer ?? 0) || !m.loop || !m.v('chords')) return; const name = predicted(ev.bar); const T = name && C.TEMPL.find(x => x.name === name); if (T) applyChord(T, ev.step); };
    E.on('bar', onBar);
    // KEY on its own (when the AI is not driving): retune every sequencer, chord player and quantizer to your key
    m.retuneTargets = () => E.order.map(id => E.mods[id]).filter(x => x && x.params.root?.steps && x.params.scale?.steps && x !== m);
    function keyFollow() {
      const k = m.key; if (!m.v('fkey') || D.aiDriven || !k || (k.steady ?? 0) < 0.6) return;
      if (D.band && D.band.name === k.name) return;
      E.within(m.layer ?? 0, () => m.retuneTargets().forEach(x => { const r = x.params.root, s = x.params.scale; if (!r.locked) r.setNorm(r.normOf(C.NN[k.root]) ?? r.n); if (!s.locked) s.setNorm(s.normOf(k.scale) ?? s.normOf('MINOR') ?? s.n); }));
      D.band = { root: k.root, scale: k.scale, name: k.name }; log('ear', `Duet: everything retuned to your key, <b>${k.name}</b>`);
    }

    m.tick = function (t0, horizon) {
      if (this.disposed) return;
      const t = now();
      if (!node) fallback(t);
      analyse(t);
      syncMaster(t);
      if (t - (this._kt || 0) > 1) { this._kt = t; keyFollow(); }
      envOut.offset.setTargetAtTime(this.playing ? this.level : 0, t, 0.05);
      // the player-locked grid
      if (grid && this.tempo) {
        const P = this.tempo.period / 4;
        if (grid.t < t0 - 0.2) { const k = Math.ceil((t0 - grid.t) / P); grid.t += k * P; grid.step += k; }
        while (grid.t < horizon) {
          const tt = Math.max(grid.t, t0), s = grid.step;
          this.emit('CLK', { kind: 'tick', time: tt, step: s, dur: P });
          if (s % 4 === 0) this.emit('BEAT', { kind: 'tick', time: tt, step: s / 4, dur: P * 4 });
          if (s % 16 === 0) this.emit('BAR', { kind: 'tick', time: tt, step: s / 16, dur: P * 16 });
          if (s % 4 === 0) E.at(tt, () => this.ui?.beat?.(s % 16 === 0));
          grid.step++; grid.t += P;
        }
      }
      // density: strums per second over the last 4 s
      let n = 0; for (const o of this.onsets) if (t - o.t < 4) n++; this.density = n / 4;
    };
    m.dispose = () => { m.disconnectInterface(true); E.endNode(node); };
    m.status = () => ({ bpm: m.tempo?.bpm, conf: m.tempo?.conf, key: m.key?.name, keyConf: m.key?.conf, chord: m.chord?.name, loop: m.loop?.chords, playing: m.playing, level: m.level, density: m.density, engine: m.engine, mic: m.micState });
    D.last = m;
    return m;
  }
  Mods.TYPES.Duet = { label: 'Duet audio in (plays along with you)', desc: 'audio input from a USB interface (or IN/IN2 from the patch, e.g. a CDJ deck): detects tempo (CLK/BEAT/BAR outs locked to your playing, TEMPO CV, BPM SYNC pulls the master clock), the chord and key you play and your progression (sets the song chords), ONSET trigger and ROOT note on each strum, ENV follower; toggles for how the AI reacts: KEY, CHORDS, GROOVE, DYNAMICS, SPACE; START waits for your first note', prefix: 'duet', make: id => DuetMod(id) };

  // ---------- panel: connect row, the read-out screen, the reaction toggles ----------
  const TOG = [['sync', 'BPM SYNC'], ['fkey', 'KEY'], ['chords', 'CHORDS'], ['groove', 'GROOVE'], ['dyn', 'DYN'], ['space', 'SPACE'], ['start', 'START']];
  UI.customs.duet = (m, el) => {
    const h = UI.h, row = h('div', 'duet-row'), btn = h('button', 'duet-btn', 'Connect interface'), sel = h('select', 'duet-dev'), st = h('span', 'duet-st');
    btn.type = 'button'; sel.title = 'Which audio input to listen to';
    row.append(btn, sel, st); el.append(row);
    const fillDevices = async () => { const ds = devices.length ? devices : await listDevices(); sel.innerHTML = ''; const o0 = h('option', '', ds.length ? 'Default input' : 'Inputs appear after Connect'); o0.value = ''; sel.append(o0); ds.forEach(d => { const o = h('option', '', d.label || 'Input ' + d.deviceId.slice(0, 5)); o.value = d.deviceId; sel.append(o); }); sel.value = m.deviceId || ''; };
    fillDevices();
    btn.onclick = () => m.micState === 'on' ? m.disconnectInterface() : m.connectInterface(sel.value || undefined);
    sel.onchange = () => { m.deviceId = sel.value; if (m.micState === 'on') m.connectInterface(sel.value); };
    const c = h('canvas', 'scr'); el.append(c);
    const tg = h('div', 'duet-togs'); el.append(tg);
    TOG.forEach(([k, lab]) => {
      const p = m.params[k], t = h('div', 'tog');
      t.innerHTML = `<button type="button" class="dial" aria-pressed="false"><span class="led"></span></button><span class="lab">${lab}</span><span class="val"></span>`;
      const b = t.querySelector('.dial'), val = t.querySelector('.val');
      const draw = () => { const on = p.value > 0; t.classList.toggle('on', on); b.setAttribute('aria-pressed', on); val.textContent = p.steps.length > 2 ? p.choice : on ? 'ON' : 'OFF'; b.title = `${lab}: ${p.choice}`; };
      p.listeners.push(draw); draw();
      b.onclick = () => { const at = Math.round(p.n * (p.steps.length - 1)); p.setNorm(at + 1 >= p.steps.length ? 0 : (at + 1) / (p.steps.length - 1)); };
      b.oncontextmenu = e => { e.preventDefault(); p.locked = !p.locked; t.classList.toggle('locked', p.locked); };
      UI.modTarget(t, m, k); tg.append(t);
    });
    let cx = null, blipV = 0, beatV = 0, bar = false;
    const td = new Float32Array(256);
    m.ui = Object.assign(m.ui || {}, { blip: v => { blipV = Math.max(blipV, 0.4 + v * 0.6); }, beat: b => { beatV = 1; bar = b; }, fillDevices });
    const paint = () => {
      btn.textContent = m.micState === 'on' ? 'Disconnect' : m.micState === 'asking' ? 'Asking…' : 'Connect interface';
      btn.classList.toggle('on', m.micState === 'on');
      st.textContent = m.micState === 'on' ? 'listening' : m.micState === 'blocked' ? m.micErr : m.params.src.choice === 'PATCH' ? (E.findCable(m.id, 'IN') ? 'listening to the patch' : 'patch something into IN') : 'not connected';
      st.classList.toggle('err', m.micState === 'blocked');
    };
    m.ui.paint = paint; paint();
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 122);
      const { g, w, h: H } = cx, t = now(); g.clearRect(0, 0, w, H);
      const ink = '#f4dcb8', dim = '#f4dcb855', amber = '#e0a15a';
      // left: tempo, beat light, confidence
      const tp = m.tempo;
      g.fillStyle = dim; g.font = '9px "JetBrains Mono", monospace'; g.fillText('TEMPO', 8, 13);
      g.fillStyle = ink; g.font = 'bold 24px "JetBrains Mono", monospace'; g.fillText(tp ? tp.bpm.toFixed(1) : '---.-', 8, 40);
      g.fillStyle = dim; g.fillRect(8, 48, 84, 3); g.fillStyle = amber; g.fillRect(8, 48, 84 * (tp ? clamp(tp.conf * 2.5) : 0), 3);
      beatV *= 0.86; g.beginPath(); g.arc(104, 32, 6, 0, 7); g.fillStyle = beatV > 0.1 ? (bar ? `rgba(255,214,140,${beatV})` : `rgba(224,161,90,${beatV})`) : '#3a2a1a'; g.fill();
      // middle: key, chord, learned progression
      g.fillStyle = dim; g.font = '9px "JetBrains Mono", monospace'; g.fillText('KEY', 130, 13); g.fillText('CHORD', 250, 13);
      g.fillStyle = ink; g.font = 'bold 13px "JetBrains Mono", monospace'; g.fillText(m.key ? m.key.name : '…', 130, 30);
      g.font = 'bold 24px "JetBrains Mono", monospace'; g.fillText(m.chord ? m.chord.name : '–', 250, 40);
      g.font = '9px "JetBrains Mono", monospace'; g.fillStyle = dim;
      g.fillText(D.band ? `band in ${D.band.name}` : 'band key: not set', 130, 45);
      if (m.loop?.chords) { g.fillStyle = amber; g.fillText('LOOP ' + m.loop.chords.join(' · '), 130, 62); }
      else { g.fillStyle = dim; g.fillText('learning your progression…', 130, 62); }
      // right: level meter and onset blip
      const lx = w - 26; g.fillStyle = '#2a2018'; g.fillRect(lx, 8, 8, 52); g.fillStyle = m.level > 0.92 ? '#ff7b5a' : amber; const lh = 52 * m.level; g.fillRect(lx, 60 - lh, 8, lh);
      blipV *= 0.85; g.beginPath(); g.arc(lx - 12, 14, 4, 0, 7); g.fillStyle = blipV > 0.08 ? `rgba(255,236,200,${blipV})` : '#3a2a1a'; g.fill();
      // bottom: the input wave and the last 4 s of strums on a time line, beat marks above
      m.tan.getFloatTimeDomainData(td);
      g.strokeStyle = '#e0a15a88'; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i < 256; i++) { const y = 100 + td[i] * 18; i ? g.lineTo(i / 255 * (w * 0.3), y) : g.moveTo(0, y); } g.stroke();
      const x0 = w * 0.32, ww = w - x0 - 8;
      g.fillStyle = '#ffffff10'; g.fillRect(x0, 84, ww, 34);
      for (const o of m.onsets) { const a = (t - o.t) / 4; if (a < 0 || a > 1) continue; const x = x0 + ww * (1 - a); g.fillStyle = `rgba(255,220,170,${0.35 + o.vel * 0.65})`; g.fillRect(x - 1, 118 - 6 - o.vel * 24, 2, 6 + o.vel * 24); }
      if (tp?.nextBeat) { g.fillStyle = '#e0a15a66'; for (let b = tp.nextBeat; b > t - 4; b -= tp.period) { const a = (t - b) / 4; if (a < 0 || a > 1) continue; g.fillRect(x0 + ww * (1 - a) - 0.5, 84, 1, 5); } }
      g.fillStyle = dim; g.fillText(`${m.playing ? 'playing' : 'resting'} · ${m.density.toFixed(1)} strums/s${m.armed ? ' · waiting for your first note' : ''}`, x0, 79);
    });
  };
  return { DuetMod, D, listDevices, get band() { return D.band; }, set band(k) { D.band = k; }, setAiDriven(on) { D.aiDriven = !!on; } };
})();
