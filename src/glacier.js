// glacier.js — daily-run module (2026-12-04): Glacier, an extreme time-stretcher in the spirit of the Paulstretch
// modules that just arrived in the VCV Rack library (and of the stretched-tape washes on Tim Hecker and SAW II records).
// Everything that reaches IN is kept in an 8-second memory. GRAB (a button, a trigger, or the clock every few bars) takes
// the last few seconds and smears them out 2 to 40 times longer: each slice of sound keeps its spectrum but gets random
// phases, so a chord or a vocal turns into a slow, still cloud with no attack left. The left and right sides get
// different random phases for width. The render runs in small slices between frames so the rack never stalls, and the
// finished cloud loops with long crossfades. Tone tops out at 6 kHz on purpose: the cloud stays warm, never glassy.
'use strict';
const Glacier = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime, rnd = Math.random;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.05) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const WINS = { TIGHT: 4096, SMOOTH: 8192, VAST: 16384 };
  const TAKES = [1, 2, 4, 8]; // seconds of input per grab
  const AUTOS = ['HOLD', '8 BARS', '16 BARS', '32 BARS'];
  const MAXOUT = 40; // seconds: longest cloud we render

  // in-place radix-2 complex FFT (inv = true for the inverse, unscaled)
  const fft = (re, im, inv) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a), h = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < h; k++) {
          const p = i + k, q = p + h, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
          re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  };

  // the stretch itself, done a few frames at a time; calls back with an AudioBuffer (stereo)
  function render(src, stretch, W, onProgress, onDone, alive) {
    const H = W >> 1, win = new Float32Array(W); for (let i = 0; i < W; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / W);
    const outLen = Math.min(Math.floor(src.length * stretch), Math.floor(MAXOUT * ctx.sampleRate)) + W;
    const L = new Float32Array(outLen), R = new Float32Array(outLen), frames = Math.floor((outLen - W) / H);
    const re = new Float32Array(W), im = new Float32Array(W), mag = new Float32Array(W);
    let f = 0;
    const step = () => {
      if (!alive()) return;
      const t0 = performance.now();
      while (f < frames && performance.now() - t0 < 6) {
        const pos = Math.floor(f * H / stretch);
        for (let i = 0; i < W; i++) { const s = pos + i; re[i] = (s < src.length ? src[s] : 0) * win[i]; im[i] = 0; }
        fft(re, im, false);
        for (let i = 0; i < W; i++) mag[i] = Math.hypot(re[i], im[i]);
        for (const out of [L, R]) {
          // random phases, kept conjugate-symmetric so the result is real
          re[0] = mag[0]; im[0] = 0; re[W >> 1] = mag[W >> 1]; im[W >> 1] = 0;
          for (let k = 1; k < W >> 1; k++) { const ph = rnd() * 2 * Math.PI, a = mag[k] * Math.cos(ph), b = mag[k] * Math.sin(ph); re[k] = a; im[k] = b; re[W - k] = a; im[W - k] = -b; }
          fft(re, im, true);
          const o = f * H; for (let i = 0; i < W; i++) out[o + i] += re[i] * win[i] / W;
        }
        f++;
      }
      onProgress(f / frames);
      if (f < frames) { setTimeout(step, 0); return; }
      // normalise, then fade both ends so the loop point is a slow swell
      const n = outLen - W; let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
      const g = pk > 1e-5 ? 0.7 / pk : 0, fd = Math.min(Math.floor(n / 4), Math.floor(1.5 * ctx.sampleRate));
      const buf = ctx.createBuffer(2, n, ctx.sampleRate), bl = buf.getChannelData(0), br = buf.getChannelData(1);
      for (let i = 0; i < n; i++) { let a = g; if (i < fd) a *= Math.sin(i / fd * Math.PI / 2); else if (i > n - fd) a *= Math.sin((n - i) / fd * Math.PI / 2); bl[i] = L[i] * a; br[i] = R[i] * a; }
      onDone(buf, pk);
    };
    setTimeout(step, 0);
  }

  function GlacierMod(id) {
    const m = new M(id, { name: 'Glacier', sub: 'extreme time-stretch · 2-40× · spectral smear', width: 360, stripe: '#9cc4e4', family: 'fx' });
    const SEC = 8, sr = ctx.sampleRate, N = SEC * sr, ring = new Float32Array(N); let w = 0;
    const inp = gain(1), dry = gain(0), bus = gain(1), tone = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), out = gain(0.8), tap = ctx.createAnalyser();
    tone.type = 'lowpass'; tone.Q.value = 0.3; hp.type = 'highpass'; hp.frequency.value = 50; tap.fftSize = 512;
    inp.connect(dry); dry.connect(out); bus.connect(hp); hp.connect(tone); tone.connect(out); out.connect(tap);
    const sp = ctx.createScriptProcessor(2048, 1, 1), rec = gain(1); inp.connect(rec); rec.connect(sp); sp.connect(E.layers[E.L].sink);
    sp.onaudioprocess = ev => {
      if (m.disposed) { sp.onaudioprocess = null; try { sp.disconnect(); rec.disconnect(); } catch (e) { /* gone */ } return; }
      const d = ev.inputBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) { ring[w] = d[i]; w = (w + 1) % N; }
    };
    m.tap = tap; m.cloud = null; m.peaks = new Float32Array(96); m.progress = 0; m.busy = false; m.players = []; m.bars = 0; m.pos = -1;
    // drift: a very slow wobble on the pitch of the cloud
    const drift = ctx.createOscillator(); drift.frequency.value = 0.07; drift.start(); const driftG = gain(0); drift.connect(driftG);
    const grabRing = secs => { const n = Math.min(N - 1, Math.floor(secs * sr)), d = new Float32Array(n); let s = ((w - n) % N + N) % N; const first = Math.min(n, N - s); d.set(ring.subarray(s, s + first)); if (first < n) d.set(ring.subarray(0, n - first), first); return d; };
    // start a player of the current cloud at time t, fading in over fadeS
    const play = (t, fadeS) => {
      const s = ctx.createBufferSource(), g = gain(0); s.buffer = m.cloud; driftG.connect(s.detune); s.connect(g); g.connect(bus); s.start(t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fadeS);
      const p = { s, g, t0: t, dur: m.cloud.duration, buf: m.cloud }; m.players.push(p); return p;
    };
    const stop = (p, t, fadeS) => { if (p.stopped) return; p.stopped = true; p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(0, t + fadeS); p.s.stop(t + fadeS + 0.1); p.s.onended = () => { try { driftG.disconnect(p.s.detune); p.g.disconnect(); } catch (e) { /* gone */ } m.players = m.players.filter(x => x !== p); }; };
    // keep the cloud going: before the newest player ends, start the next one so the two overlap through their fades
    const tick = () => {
      if (m.disposed) { clearInterval(timer); m.players.forEach(p => stop(p, now(), 0.2)); return; }
      const live = m.players.filter(p => !p.stopped), last = live[live.length - 1];
      if (m.cloud && last && last.buf === m.cloud && last.t0 + last.dur - 2 < now() + 0.5) { const t = Math.max(now() + 0.05, last.t0 + last.dur - 1.6); play(t, 1.4); stop(last, t, 1.6); }
    };
    const timer = setInterval(tick, 250);
    m.grab = function () {
      if (this.busy) return 'busy';
      const src = grabRing(this.params.take.choice); let pk = 0; for (let i = 0; i < src.length; i += 32) pk = Math.max(pk, Math.abs(src[i]));
      if (pk < 0.003) return 'silent';
      this.busy = true; this.progress = 0;
      render(src, this.v('stretch'), WINS[this.params.win.choice] || 8192, p => { this.progress = p; }, buf => {
        this.busy = false; if (this.disposed) return;
        const d = buf.getChannelData(0), step = d.length / 96; for (let b = 0; b < 96; b++) { let mx = 0; for (let i = Math.floor(b * step); i < Math.floor((b + 1) * step); i += 64) mx = Math.max(mx, Math.abs(d[i])); this.peaks[b] = mx; }
        const t = now() + 0.05, fadeS = this.v('fade'); this.cloud = buf; this.grabs = (this.grabs || 0) + 1;
        this.players.filter(p => !p.stopped).forEach(p => stop(p, t, fadeS)); play(t, fadeS);
      }, () => !this.disposed);
      return 'ok';
    };
    m.melt = function () { const t = now(); this.players.forEach(p => stop(p, t, 2)); this.cloud = null; };
    m.p('stretch', { label: 'Stretch', min: 2, max: 40, curve: 'exp', def: 0.5, fmt: v => '×' + (v < 10 ? v.toFixed(1) : Math.round(v)) });
    m.p('win', { label: 'Smear', steps: Object.keys(WINS), def: 0.5 });
    m.p('take', { label: 'Take', steps: TAKES, def: 0.67, fmt: v => v + 's' });
    m.p('auto', { label: 'Regrab', steps: AUTOS, def: 0.67 });
    m.p('fade', { label: 'Fade', min: 0.5, max: 12, curve: 'exp', def: 0.6, fmt: v => v.toFixed(1) + 's' });
    m.p('drift', { label: 'Drift', def: 0.2, fmt: pct, apply: v => smooth(driftG.gain, v * 25) });
    m.p('tone', { label: 'Tone', min: 400, max: 6000, curve: 'exp', def: 0.6, fmt: hz, apply: v => smooth(tone.frequency, v) });
    m.p('dry', { label: 'Dry', def: 0, fmt: pct, apply: v => smooth(dry.gain, v) });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, apply: v => smooth(out.gain, v * 2) });
    m.inAudio('IN', inp, 'audio to stretch (kept in an 8 s memory)');
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      if (((step % 16) + 16) % 16 !== 0) return;
      this.bars++;
      const ev = { '8 BARS': 8, '16 BARS': 16, '32 BARS': 32 }[this.params.auto.choice];
      // the first cloud comes after two bars; then a fresh one every N bars (never in a song's break: the cloud holds there)
      const sec = typeof Song !== 'undefined' && Song.on ? Song.sections?.[Song.cur] : null, held = sec && ['break', 'bridge', 'outro'].includes(sec.role);
      if ((!this.cloud && this.bars >= 2) || (ev && !held && this.bars % ev === 0)) E.at(e.time, () => this.grab());
    }, 'clock in (16ths): first cloud after two bars, then Regrab every N bars');
    m.inEvent('GRAB', function () { this.grab(); }, 'stretch the last Take seconds now');
    m.inEvent('MELT', function () { this.melt(); }, 'fade the cloud away');
    m.outAudio('OUT', out, 'the stretched cloud in stereo');
    m.layout = [{ custom: 'glacier' }, { k: ['stretch', 'win', 'take', 'auto', 'fade', 'drift', 'tone', 'dry', 'level'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Glacier = { label: 'Glacier time-stretch', desc: 'extreme time-stretcher (Paulstretch-style): IN is kept in an 8 s memory; GRAB (or the CLK every Regrab bars) smears the last Take seconds out by Stretch (2-40x) into a still, wide cloud with no attacks, looping with long Fade crossfades; Smear sets the window (TIGHT/SMOOTH/VAST), Drift wobbles pitch, Tone (max 6k), Dry; MELT fades it out; ambient washes from any voice', prefix: 'glacier', make: id => GlacierMod(id) };

  // panel: the cloud's shape as a frozen ridge with a slow playhead, a render bar while it works, GRAB and MELT buttons
  UI.customs.glacier = (m, el) => {
    const c = UI.h('canvas', 'scr'), row = UI.h('div', 'row'), gb = UI.h('button', 'pb', '❄ GRAB'), ml = UI.h('button', 'pb', 'MELT');
    gb.type = ml.type = 'button'; gb.style.flex = ml.style.flex = '0 0 auto'; gb.style.padding = ml.style.padding = '1px 8px';
    gb.title = 'stretch the last few seconds of the input'; ml.title = 'fade the cloud away';
    gb.onclick = () => { const r = m.grab(); if (r === 'silent') UI.flashMsg?.('Nothing on the input yet: patch a voice into Glacier IN'); };
    ml.onclick = () => m.melt();
    row.style.cssText = 'position:absolute;left:6px;bottom:4px;gap:4px;z-index:2'; row.append(gb, ml);
    const wrap = UI.h('div'); wrap.style.position = 'relative'; wrap.append(c, row); el.append(wrap);
    let cx = null;
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 96);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const mid = (H - 20) / 2 + 4, bw = (w - 8) / 96;
      g.fillStyle = m.cloud ? '#bfe0f7' : '#bfe0f730';
      for (let b = 0; b < 96; b++) { const v = Math.min(1, m.peaks[b] * 1.3) * (mid - 6); g.fillRect(4 + b * bw, mid - v, Math.max(1, bw - 0.5), v * 2 || 1); }
      const p = m.players.filter(x => !x.stopped).pop();
      if (p) { const ph = clamp((ctx.currentTime - p.t0) / p.dur); g.fillStyle = '#ffffffcc'; g.fillRect(4 + ph * (w - 8), 4, 1.5, H - 24); }
      if (m.busy) { g.fillStyle = '#9cc4e440'; g.fillRect(4, H - 16, w - 8, 4); g.fillStyle = '#9cc4e4'; g.fillRect(4, H - 16, (w - 8) * m.progress, 4); }
      g.fillStyle = '#e6f3fb'; g.font = '9px "JetBrains Mono", monospace';
      const txt = m.busy ? `freezing… ${Math.round(m.progress * 100)}%` : m.cloud ? `cloud ${m.cloud.duration.toFixed(1)}s · ×${m.v('stretch').toFixed(1)} · ${m.params.auto.choice.toLowerCase()}` : (E.findCable(m.id, 'IN') ? 'waiting for a grab' : 'patch a voice into IN');
      g.fillText(txt, w - 8 - g.measureText(txt).width, H - 3);
    });
  };
  return { GlacierMod, render, fft };
})();
