// sc808.js — SC-808: a TR-808 drum machine ported from Yoshinosuke Horiuchi's SC-808, a free and open-source 808
// emulation written in SuperCollider (https://www.patreon.com/4H, written up by CDM on 2020-08-18:
// https://cdm.link/the-best-tr-news-is-this-free-808-emulator-made-in-supercollider/). SuperCollider cannot run in the
// browser, so each of its SynthDefs is translated here, oscillator for oscillator and filter for filter, into Web Audio.
// The original carries no formal licence text; its author released it free for anyone to learn from and modify, and
// Sonic Pi bundles adaptations of it on the same terms. Credit for the voice designs goes to Yoshinosuke Horiuchi.
//
// Translation notes: SuperCollider's Env curves of -100 and steeper fall like an exponential with a time constant of
// (segment time / |curve|), so they become setTargetAtTime calls. HPF/LPF are 2-pole Butterworths (Q 0.707), BPF and
// the B* filters take rq (Q = 1/rq). LFPulse is a 0..1 square (half the swing of an OscillatorNode square). The
// cosine-phase sines (SinOsc with phase pi/2) keep the click at the start of each hit. Limiter becomes a soft clip.
// The metal voices (hats and cymbal) share one bank of six square oscillators at the 808's own frequencies and keep
// their filter chains running; each hit only moves a VCA, like the circuit. The cowbell is left out on purpose.
'use strict';
const SC808 = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(2) + 's';
  const hz = v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v) + 'Hz';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.02) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const filt = (type, f, q, db) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; if (db != null) b.gain.value = db; return b; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
  const BW = Math.SQRT1_2;
  // the 15 voices of SC-808, cowbell left out
  const INST = ['BD', 'SD', 'CP', 'LT', 'MT', 'HT', 'LC', 'MC', 'HC', 'RS', 'CL', 'MA', 'CH', 'OH', 'CY'];
  const NAMES = { BD: 'bass drum', SD: 'snare', CP: 'clap', LT: 'low tom', MT: 'mid tom', HT: 'high tom', LC: 'low conga', MC: 'mid conga', HC: 'high conga', RS: 'rimshot', CL: 'claves', MA: 'maracas', CH: 'closed hat', OH: 'open hat', CY: 'cymbal' };
  const METAL = [203.52, 366.31, 301.77, 518.19, 811.16, 538.75]; // the six square oscillators of the 808 metal section
  // per-voice output trims so every voice peaks near the same level as the Rhythm Composer (measured offline)
  const TRIM = { BD: 2.05, SD: 0.58, CP: 1.9, LT: 0.42, MT: 0.58, HT: 0.54, LC: 0.38, MC: 0.53, HC: 0.49, RS: 0.55, CL: 1.06, MA: 0.72, CH: 0.48, OH: 0.87, CY: 0.22 };
  // SuperCollider's [0, peak, 0] envelope with a steep curve: jump to the peak (after a hold) and fall exponentially
  function fall(g, t, peak, tau, hold = 0, from = 0) {
    const p = g.gain; p.cancelScheduledValues(t); p.setValueAtTime(from, t); p.linearRampToValueAtTime(peak, t + 0.0005); if (hold) p.setValueAtTime(peak, t + hold); p.setTargetAtTime(0, t + hold + 0.0005, tau);
  }
  let COS = null; const cosWave = () => COS || (COS = ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0])));
  let PUL = null; const pulseWave = () => PUL || (PUL = DSP.waveFromFn(ctx, DSP.shapes.pulse(0.8), 48, 512));
  let SOFT = null; const softClip = () => SOFT || (SOFT = (() => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = 0.5 * Math.tanh(x * 4 / 0.5) / Math.tanh(4 / 0.5); } return c; })()); // Limiter.ar(sig, 0.5), input scaled by 1/4
  const cosOsc = (f, t, stop) => { const o = ctx.createOscillator(); o.setPeriodicWave(cosWave()); o.frequency.setValueAtTime(f, t); o.start(t); o.stop(stop); return o; };

  function SC808Mod(id) {
    const m = new M(id, { name: 'SC-808', sub: 'TR-808 ported from Y. Horiuchi\'s SuperCollider SC-808', width: 740, stripe: '#f08a24', family: 'drums' });
    const bus = gain(1), hicut = filt('lowpass', 12000, 0.5), out = gain(0.8);
    chain(bus, hicut, out);
    const voice = {}; INST.forEach(ins => { voice[ins] = gain(TRIM[ins]); voice[ins].connect(bus); });
    // shared sources: one looping white noise and the six-oscillator metal bank (always running, very cheap)
    const nz = ctx.createBufferSource(); nz.buffer = E.noise; nz.loop = true; nz.start();
    const metal = gain(0.5); METAL.forEach(f => { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.start(); o.connect(metal); });
    // taps: each voice's filter chain is plugged into the shared sources only while that voice sounds, so idle chains
    // cost no audio processing (the browser skips nodes that nothing reaches). A hit plugs its tap in when it is
    // scheduled, ahead of the sound; a sweep unplugs taps whose tails have died away.
    const taps = {};
    const tap = (name, src) => { const g = gain(1); taps[name] = { src, g, until: 0, on: false }; return g; };
    const wake = (name, t, dur) => { const k = taps[name]; k.until = Math.max(k.until, t + dur); if (!k.on) { k.src.connect(k.g); k.on = true; } };
    const sweep = setInterval(() => {
      if (m.disposed) { clearInterval(sweep); return; }
      const now0 = ctx.currentTime; for (const k of Object.values(taps)) if (k.on && now0 > k.until + 0.3) { try { k.src.disconnect(k.g); } catch (e) { /* already apart */ } k.on = false; }
    }, 1000);

    // ---- SN: noise HPF 1800 → LPF 8850 × snappy, two cosines at tone2/tone; everything through HPF 340
    const snHP = filt('highpass', 340, BW); snHP.connect(voice.SD);
    const snNoise = gain(0); chain(tap('sn', nz), filt('highpass', 1800, BW), filt('lowpass', 8850, BW), snNoise, snHP);
    // ---- CP: cpRaw (noise HPF 500 → BPF 1062 rq 0.5) and cpReverb (noise HPF 500 → LPF 1000)
    const cpRaw = gain(0), cpRev = gain(0);
    const cpTap = tap('cp', nz); chain(cpTap, filt('highpass', 500, BW), cpRaw, filt('highpass', 500, BW), filt('bandpass', 1062, 2), gain(1.5), voice.CP);
    chain(cpTap, cpRev, filt('highpass', 500, BW), filt('lowpass', 1000, BW), voice.CP);
    // ---- MA: noise HPF 5500
    const maV = gain(0); chain(tap('ma', nz), maV, filt('highpass', 5500, BW), voice.MA);
    // ---- RS: peak EQ 464 (+8 dB, rq 0.44) → HPF 315 → LPF 7300; the noise part taps the shared noise
    const rsIn = gain(1); chain(rsIn, filt('peaking', 464, 1 / 0.44, 8), filt('highpass', 315, BW), filt('lowpass', 7300, BW), voice.RS);
    const rsNoise = gain(0); chain(tap('rs', nz), rsNoise, rsIn);
    // ---- CH (hat): two parallel band chains summed, peak EQ 9700
    const chV = gain(0), chSum = gain(1);
    const chTap = tap('ch', metal);
    chain(chTap, filt('bandpass', 8900, 1), filt('highpass', 9000, BW), chSum);
    chain(chTap, filt('bandpass', 8900, 1.78), filt('highpass', 9000, 1 / 0.3), chSum);
    chain(chSum, filt('peaking', 9700, 1 / 0.8, 0.7), chV, voice.CH);
    // ---- OH: low shelf 990 −3 → BPF 7700 → peak 7200 +5 → 4-pole HPF 8100 → high shelf 9400 +5; two envelopes; LPF 4000
    const ohSig = chain(tap('oh', metal), filt('lowshelf', 990, null, -3), filt('bandpass', 7700, 1), filt('peaking', 7200, 2, 5), filt('highpass', 8100, 1 / 0.7), filt('highpass', 8100, 1 / 0.7), filt('highshelf', 9400, null, 5));
    const ohA = gain(0), ohB = gain(0), ohOut = gain(2); ohSig.connect(ohA); ohSig.connect(ohB); [ohA, ohB].forEach(g => g.connect(ohOut)); chain(ohOut, filt('lowpass', 4000, BW), voice.OH);
    // ---- CY: three bands of the metal bank with four envelopes, summed through LPF 4000
    const cyTap = tap('cy', metal);
    const cy1 = chain(cyTap, filt('lowshelf', 2000, null, 5), filt('bandpass', 3000, 1), filt('peaking', 2400, 2, 5), filt('highpass', 1550, 1 / 0.7), filt('lowpass', 3000, BW));
    const cy2 = chain(cyTap, filt('lowshelf', 990, null, -5), filt('bandpass', 7400, 1), filt('peaking', 7200, 2, 5), filt('highpass', 6800, 1 / 0.7), filt('highpass', 6800, 1 / 0.7), filt('highshelf', 10000, null, -4));
    const cy3 = chain(cyTap, filt('lowshelf', 990, null, -15), filt('bandpass', 6500, 1), filt('peaking', 7400, 1 / 0.35, 10), filt('highpass', 10500, 1 / 0.8), filt('highpass', 10500, 1 / 0.8));
    const cyE1 = gain(0), cyE2a = gain(0), cyE2b = gain(0), cyE3 = gain(0), cyOut = gain(1);
    cy1.connect(cyE1); cy2.connect(cyE2a); cy2.connect(cyE2b); cy3.connect(cyE3); [cyE1, cyE2a, cyE2b, cyE3].forEach(g => g.connect(cyOut)); chain(cyOut, filt('lowpass', 4000, BW), voice.CY);
    // ---- BD: summed parts → ×2.5 → limiter
    const bdSum = gain(2.5 / 4), bdLim = ctx.createWaveShaper(); bdLim.curve = softClip(); bdLim.oversample = '2x'; chain(bdSum, bdLim, voice.BD);

    // ---- knobs: the SC-808 GUI's ranges
    m.p('bdtone', { label: 'BD Tone', min: 50, max: 70, curve: 'exp', def: 0.35, fmt: hz });
    m.p('bddecay', { label: 'BD Decay', min: 6, max: 110, def: 0.23, fmt: v => secs(v / 225 * 3) });
    m.p('sntone', { label: 'SD Tone', min: 0.62, max: 1.15, def: 0.72, fmt: v => Math.round(340 * v) + 'Hz' });
    m.p('snappy', { label: 'Snappy', min: 0.002, max: 0.45, def: 0.66, fmt: v => pct(v / 0.45) });
    m.p('toms', { label: 'Toms', min: 0.7, max: 1.2, def: 0.45, fmt: v => '×' + v.toFixed(2) });
    m.p('congas', { label: 'Congas', min: 0.7, max: 1.15, def: 0.55, fmt: v => '×' + v.toFixed(2) });
    m.p('ohdecay', { label: 'OH Decay', min: 0.1, max: 1, curve: 'exp', def: 0.7, fmt: secs });
    m.p('cydecay', { label: 'CY Decay', min: 0.5, max: 4, curve: 'exp', def: 0.65, fmt: secs });
    m.p('cytone', { label: 'CY Tone', min: 0.0002, max: 0.005, curve: 'exp', def: 0.65, fmt: v => pct(Math.log(v / 0.0002) / Math.log(25)) });
    m.p('accent', { label: 'Accent', def: 0.55, fmt: pct });
    m.p('hicut', { label: 'Hi Cut', min: 3000, max: 18000, curve: 'exp', def: 0.75, fmt: hz, apply: v => smooth(hicut.frequency, v) });
    m.p('trigv', { label: 'Trig→', steps: INST, def: INST.indexOf('LC') / (INST.length - 1) });
    m.p('level', { label: 'Level', def: 0.75, fmt: pct, apply: v => smooth(out.gain, v * 1.1) });

    // ---- 8 pattern banks (A–H), bar-line switching and a song chain, the same as the Rhythm Composer
    m.INST = INST; m.NAMES = NAMES;
    m.pats = Array.from({ length: 8 }, () => INST.map(() => Array(16).fill(0))); m.cur = 0; m.next = null; m.view = null;
    Object.defineProperty(m, 'pat', { get() { return this.pats[this.view ?? this.cur]; }, set(v) { this.pats[this.view ?? this.cur] = v; } });
    m.song = [{ pat: 0, rep: 4 }]; m.songOn = false; m.songIx = 0; m.loops = 0;
    m.mute = INST.map(() => false); m.pos = -1; m.lvl = INST.map(ins => ins === 'CL' ? 0.5 : ins === 'MA' ? 0.55 : 1);
    m.hasNotes = i => m.pats[i].some(r => r.some(v => v));
    m.queue = function (i) { if (!E.running) { this.cur = i; this.next = null; } else this.next = i; this.ui?.renderGrid(); };
    m.setSong = function (chain, on) {
      if (chain && chain.length) this.song = chain.map(c => ({ pat: clamp(c.pat | 0, 0, 7), rep: clamp(c.rep | 0 || 1, 1, 64) }));
      if (on != null) { this.songOn = !!on; if (this.songOn) { this.songIx = 0; this.loops = 0; this.cur = this.song[0].pat; this.next = null; } }
      this.ui?.renderGrid();
    };
    m.setRow = function (i, arr) { this.pat[i] = arr.slice(0, 16); this.ui?.renderGrid(); };
    m.inEvent('RST', function () { this.pos = -1; this.loops = 0; this.songIx = 0; if (this.songOn) this.cur = this.song[0].pat; }, 'reset');
    m.inEvent('CLK', function (e) {
      const np = e.step != null ? e.step % 16 : (this.pos + 1) % 16;
      if (np === 0 && this.pos >= 0) {
        this.loops++;
        if (this.songOn) { if (this.loops >= this.song[this.songIx].rep) { this.songIx = (this.songIx + 1) % this.song.length; this.loops = 0; this.cur = this.song[this.songIx].pat; } }
        else if (this.next != null) { this.cur = this.next; this.next = null; this.loops = 0; }
        E.at(e.time, () => this.ui?.renderGrid());
      }
      this.pos = np;
      const p = this.pos, t = e.time;
      E.at(t, () => this.ui?.cursor(p));
      INST.forEach((ins, i) => { const v = this.pat[i][p]; if (v && !this.mute[i]) this.hit(ins, t, v === 2 ? 1 : 0.7); });
    }, 'clock in (plays the grid)');
    m.inEvent('TRIG', function (e) { const ins = e.inst === 'SN' ? 'SD' : e.inst; this.hit(ins && INST.includes(ins) ? ins : this.params.trigv.choice, e.time, e.vel ?? 0.8); }, 'trigger one voice (or the instrument a rhythm generator names)');
    // one trigger input per drum, for external sequencers, rhythm generators and logic
    INST.forEach(ins => m.inEvent(ins, function (e) { this.hit(ins, e.time, e.vel ?? 0.8); }, `trigger the ${NAMES[ins]}`));
    m.outAudio('OUT', out, 'SC-808 mix');

    // ---- the voices, one per SynthDef
    const V = {
      BD(t, a) { // \bd
        const tone = m.v('bdtone'), dec = m.v('bddecay'), tau = dec / 225, stop = t + tau * 9 + 0.05;
        const fenv = (o, t1, k) => { const f = o.frequency; f.setValueAtTime(tone * 7, t); f.setTargetAtTime(tone * 1.35, t, t1 / k); f.setTargetAtTime(tone, t + t1, 0.6 / k); };
        const sig = cosOsc(tone * 7, t, stop), sub = ctx.createOscillator(), punch = cosOsc(tone * 7, t, stop);
        sub.type = 'triangle'; sub.start(t); sub.stop(stop);
        fenv(sig, 0.05, 14); fenv(sub, 0.05, 14); fenv(punch, 0.03, 10);
        const gs = gain(0), gt = gain(0), gp = gain(0), hp = filt('highpass', 350, BW);
        sig.connect(gs); sub.connect(gt); punch.connect(gp); gp.connect(hp);
        [gs, gt, hp].forEach(n => n.connect(bdSum));
        fall(gs, t, a, tau); fall(gt, t, a * 0.6 * 0.05, dec / 230); fall(gp, t, a * 2, tau);
      },
      SD(t, a) { // \sn
        const tone = 340 * m.v('sntone'), tone2 = 189 * m.v('sntone'), snappy = m.v('snappy');
        const amp2 = Math.exp(Math.log(0.6) * ((snappy - 0.002) / 0.448)); // the GUI ties tone level to Snappy: 1 → 0.6
        fall(snNoise, t, a * snappy * 2.5, 4.2 / 115);
        const g = gain(0), o1 = cosOsc(tone2, t, t + 0.12), o2 = cosOsc(tone, t, t + 0.12), g1 = gain(0.6), g2 = gain(0.7);
        o1.connect(g1); o2.connect(g2); g1.connect(g); g2.connect(g); g.connect(snHP);
        fall(g, t, a * amp2 * 2.5, 0.8 / 95);
      },
      CP(t, a) { // \cpRaw + \cpReverb
        const p = cpRaw.gain; p.cancelScheduledValues(t); p.setValueAtTime(a * 1.4, t); p.setTargetAtTime(0, t, 0.3 / 160);
        p.setValueAtTime(a, t + 0.026); p.setTargetAtTime(0, t + 0.026, 6 / 157);
        const r = cpRev.gain; r.cancelScheduledValues(t); r.setValueAtTime(0, t); r.linearRampToValueAtTime(a * 0.02 * 3.2, t + 0.1); r.setTargetAtTime(0, t + 0.1, 4 / 9);
      },
      tom(t, a, f0, r1, r2, tau, amp, dest) { // \LT \MT \HT \LC \MC \HC
        const o = cosOsc(f0 * r1, t, t + tau * 9 + 0.05), g = gain(0), f = o.frequency;
        f.setTargetAtTime(f0 * r2, t, 0.1 / 4); f.setTargetAtTime(f0, t + 0.1, 0.5 / 4);
        o.connect(g); g.connect(dest); fall(g, t, a * amp, tau);
      },
      LT(t, a) { V.tom(t, a, 80 * m.v('toms'), 1.25, 1.125, 20 / 250, 3, voice.LT); },
      MT(t, a) { V.tom(t, a, 120 * m.v('toms'), 1.33333, 1.125, 16 / 250, 2, voice.MT); },
      HT(t, a) { V.tom(t, a, 165 * m.v('toms'), 1.333333, 1.121212, 11 / 250, 2, voice.HT); },
      LC(t, a) { V.tom(t, a, 165 * m.v('congas'), 1.333333, 1.121212, 18 / 250, 3, voice.LC); },
      MC(t, a) { V.tom(t, a, 250 * m.v('congas'), 1.24, 1.12, 9 / 250, 2, voice.MC); },
      HC(t, a) { V.tom(t, a, 370 * m.v('congas'), 1.22972, 1.08108, 6 / 250, 2, voice.HC); },
      RS(t, a) { // \rimshot
        const stop = t + 0.03, tri = ctx.createOscillator(), pul = ctx.createOscillator(), g = gain(0);
        tri.type = 'triangle'; tri.frequency.value = 1667 * 1.1; pul.setPeriodicWave(pulseWave()); pul.frequency.value = 455 * 1.1;
        const pg = gain(0.5); pul.connect(pg); tri.connect(g); pg.connect(g); g.connect(rsIn);
        [tri, pul].forEach(o => { o.start(t); o.stop(stop); });
        fall(g, t, a, 0.07 / 42, 0.00272); fall(rsNoise, t, a * 0.46, 0.07 / 42, 0.00272);
      },
      CL(t, a) { const o = cosOsc(2500, t, t + 0.06), g = gain(0); o.connect(g); g.connect(voice.CL); fall(g, t, a, 0.1 / 20); }, // \claves
      MA(t, a) { const p = maV.gain; p.cancelScheduledValues(t); p.setValueAtTime(a * 0.3, t); p.linearRampToValueAtTime(a, t + 0.004); p.setValueAtTime(a, t + 0.027); p.setTargetAtTime(0, t + 0.027, 0.0012); }, // \maracas
      CH(t, a) { // \hat; a closed hat chokes the open one, as on the real machine
        fall(chV, t, a * 1.5, 0.42 / 30, 0.005);
        [ohA, ohB].forEach(g => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, 0.004); });
      },
      OH(t, a) { // \openhihat
        const d = m.v('ohdecay');
        const p = ohA.gain; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.setTargetAtTime(a * 0.6 * 0.6 * 4 * 1.04, t, 0.1 / 3.2); p.setTargetAtTime(0, t + 0.1, d / 3.5); // Env.perc(0.1, d, curve: -3)
        fall(ohB, t, a * 0.6 * 4, d * 5 / 150);
      },
      CY(t, a) { // \cymbal
        const d = m.v('cydecay'), amp = a * 12, tone = m.v('cytone');
        const p = cyE1.gain; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.setTargetAtTime(amp * 0.6 * tone * 100 * 1.04, t, 0.3 / 3.2); p.setTargetAtTime(0, t + 0.3, d / 3.5);
        const q = cyE2a.gain; q.cancelScheduledValues(t); q.setValueAtTime(0, t); q.setTargetAtTime(amp * 0.6 * 0.6 * 0.3, t, 0.02); q.setTargetAtTime(0, t + 0.1, d * 0.7 / 5);
        const r = cyE2b.gain; r.cancelScheduledValues(t); r.setValueAtTime(0, t); r.setTargetAtTime(amp * 0.6 * 0.3 * 0.6, t, 0.1 / 120 * 10); r.setTargetAtTime(0, t + 0.1, d * 20 / 120);
        fall(cyE3, t, amp * 0.6, d * 5 / 150);
      }
    };
    m.V = V;
    m.hit = function (ins, t, vel) {
      const i = INST.indexOf(ins); if (i < 0 || !V[ins]) return;
      const a = vel * (vel >= 1 ? 1 + this.v('accent') * 0.8 : 1) * this.lvl[i];
      const T = Math.max(t, now()), W = { SD: ['sn', 0.4], CP: ['cp', 3], MA: ['ma', 0.15], RS: ['rs', 0.15], CH: ['ch', 0.3], OH: ['oh', this.v('ohdecay') * 3 + 0.5], CY: ['cy', this.v('cydecay') * 5 + 1] }[ins];
      if (W) wake(W[0], T, W[1]);
      V[ins](T, a);
      E.at(t, () => this.ui?.flash?.(i));
    };
    m.layout = [{ custom: 'sc808grid' }, { k: ['bdtone', 'bddecay', 'sntone', 'snappy', 'toms', 'congas', 'ohdecay', 'cydecay', 'cytone', 'accent', 'hicut', 'trigv', 'level'], cls: 'kgrid sc808k' }];
    return m;
  }

  // ---- 808 percussion grooves for the AI: congas, toms, rim and a little shaker, written around the main drums
  const GROOVES = {
    tumbao: { why: 'a conga tumbao: low conga on the and of two, high conga slaps on four', rows: { LC: '......x.......x.', MC: '..x.......x.....', HC: '...x...X...x...X', MA: '..x...x...x...x.' } },
    electro: { why: 'electro toms answering the kick, rimshot off the beat', rows: { LT: '..........x..x..', MT: '.......x........', HT: '...x............', RS: '..x...x...x....x' } },
    miami: { why: 'Miami-bass congas bouncing around the kick', rows: { LC: 'x.....x.........', MC: '...x......x.x...', HC: '.x.......x....x.' } },
    toms: { why: 'a falling tom melody across the bar', rows: { HT: 'x.......x.......', MT: '...x.......x....', LT: '......x.......xx', RS: '....x.......x...' } },
    clave: { why: 'a son-clave shape on the rimshot, congas filling the gaps', rows: { RS: 'x..x..x...x.x...', LC: '.......x.......x', HC: '.x...x.....x....', CL: '............x...' } },
    shuffle: { why: 'conga shuffle in the gaps of the hats', rows: { LC: 'x..x....x..x....', MC: '......x.......x.', HC: '..x.x.....x.x...' } },
    sparse: { why: 'just a low conga and a rim, lots of space', rows: { LC: 'x.........x.....', RS: '....x.......x...' } }
  };
  // which rows play in each kind of song section: sparse at the edges, everything in the big sections
  const ROLE_ROWS = {
    intro: ['LC', 'RS'], verse: ['LC', 'MC', 'RS', 'LT'], pre: ['LC', 'MC', 'HC', 'LT', 'MT', 'RS'], build: ['LT', 'MT', 'HT', 'LC', 'MC', 'HC', 'RS', 'MA'],
    chorus: INST, drop: INST, peak: INST, post: ['LC', 'MC', 'HC', 'RS', 'MA'], solo: ['LC', 'HC', 'RS'], bridge: ['MC', 'HC', 'CL', 'MA'], break: ['LC'], outro: ['LC', 'RS']
  };

  Mods.TYPES.SC808 = { label: 'SC-808 drum machine', desc: 'a TR-808 ported from Yoshinosuke Horiuchi\'s SuperCollider SC-808: 15 voices (BD SD CP LT MT HT LC MC HC RS CL MA CH OH CY, no cowbell) on a 16-step grid with 8 patterns; knobs BD Tone/Decay, SD Tone, Snappy, Toms, Congas, OH/CY Decay, CY Tone, Accent, Hi Cut; CLK plays the grid, TRIG plays one voice (or the inst a rhythm generator names); write its rows with {"do":"drums","mod":"sc808","inst":"LC","pattern":"x..."}', prefix: 'sc808', make: id => SC808Mod(id) };

  UI.customs.sc808grid = (m, el) => {
    el.classList.add('sc808g');
    UI.customs.drumgrid(m, el);
    const grid = m.ui, labels = grid.labels;
    labels.forEach((l, r) => { l.title = `${m.NAMES[m.INST[r]]} · click to mute`; });
    m.ui.flash = r => { const l = labels[r]; if (!l) return; l.classList.add('hit'); setTimeout(() => l.classList.remove('hit'), 90); };
  };
  return { INST, NAMES, GROOVES, ROLE_ROWS, SC808Mod };
})();
