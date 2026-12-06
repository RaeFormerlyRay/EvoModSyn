// spools.js — daily-run module (2026-12-02): Spools, six tape loops in the spirit of the norns tape-loop scripts
// talked about on lines (llllllll.co) and the Frippertronics / Disintegration Loops tradition Rae's ambient taste
// comes from. Everything that reaches IN is kept in a 16-second memory. Each of six loops grabs its own length
// (in beats) from that memory and plays it round and round at its own speed: half speed, reverse, an octave up. Because
// the lengths differ, the loops drift against each other and the texture never quite repeats. On every bar each loop
// may re-record itself (Refresh), so the loops slowly follow the music. Wow and a soft Tone low-pass make it sound
// like worn tape rather than a clean sampler, and the top end stays dark on purpose.
'use strict';
const Spools = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime, rnd = Math.random;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.05) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const LENS = [1, 2, 3, 4, 5, 6, 7, 8, 12, 16]; // beats
  const RATES = ['-1', '-1/2', '1/2', '1', '2'];
  const RV = { '-1': -1, '-1/2': -0.5, '1/2': 0.5, 1: 1, 2: 2 };
  const DEF = [[3, 3], [5, 2], [7, 3], [9, 0], [6, 1], [8, 2]]; // [length index, rate index] for loops 1-6

  function SpoolsMod(id) {
    const m = new M(id, { name: 'Spools', sub: 'six tape loops · drift · refresh · wow', width: 440, stripe: '#b9875a', family: 'fx' });
    const SEC = 16, sr = ctx.sampleRate, N = SEC * sr, ring = new Float32Array(N); let w = 0;
    const inp = gain(1), dry = gain(0), bus = gain(1), tone = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), out = gain(0.8), tap = ctx.createAnalyser();
    tone.type = 'lowpass'; tone.Q.value = 0.3; hp.type = 'highpass'; hp.frequency.value = 60; tap.fftSize = 512;
    inp.connect(dry); dry.connect(out); bus.connect(hp); hp.connect(tone); tone.connect(out); out.connect(tap);
    const sp = ctx.createScriptProcessor(2048, 1, 1), rec = gain(1); inp.connect(rec); rec.connect(sp); sp.connect(E.layers[E.L].sink);
    sp.onaudioprocess = ev => {
      if (m.disposed) { sp.onaudioprocess = null; try { sp.disconnect(); rec.disconnect(); } catch (e) { /* gone */ } return; }
      const d = ev.inputBuffer.getChannelData(0); for (let i = 0; i < d.length; i++) { ring[w] = d[i]; w = (w + 1) % N; }
      m.wTime = ctx.currentTime; m.w = w;
    };
    m.w = 0; m.wTime = 0; m.tap = tap;
    // wow: one slow LFO bends the pitch of every loop a little (each loop gets it through its own depth)
    const wow = ctx.createOscillator(); wow.frequency.value = 0.35; wow.start(); const wowG = gain(0); wow.connect(wowG);
    m.loops = Array.from({ length: 6 }, (_, k) => {
      const g = gain(0), pan = ctx.createStereoPanner(); pan.pan.value = [-0.6, 0.6, -0.25, 0.25, -0.85, 0.85][k]; g.connect(pan); pan.connect(bus);
      return { k, g, pan, src: null, buf: null, peaks: new Float32Array(64), t0: 0, len: 0, rate: 1 };
    });
    const beat = () => 60 / (E.bpm || 120);
    // take the last `secs` seconds from the memory into a buffer (short fades at both ends so the loop point never clicks)
    const grab = secs => {
      const n = Math.max(256, Math.min(N - 1, Math.floor(secs * sr))), buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
      let s = ((m.w - n) % N + N) % N; const first = Math.min(n, N - s); d.set(ring.subarray(s, s + first)); if (first < n) d.set(ring.subarray(0, n - first), first);
      const f = Math.min(Math.floor(n / 8), Math.floor(0.012 * sr)); for (let i = 0; i < f; i++) { const a = i / f; d[i] *= a; d[n - 1 - i] *= a; }
      return buf;
    };
    // fade a loop's current take out and free it
    const retire = (L, t, tc) => { const o = L.src, og = L.sg; og.gain.cancelScheduledValues(t); og.gain.setTargetAtTime(0, t, tc); o.stop(t + tc * 8); o.onended = () => { try { wowG.disconnect(o.detune); og.disconnect(); o.disconnect(); } catch (e) { /* gone */ } }; };
    // record loop k now and start it playing (crossfading out the old take)
    m.capture = function (k, t = now() + 0.02) {
      const L = this.loops[k], lenB = this.params['len' + (k + 1)].choice, rate = RV[this.params['rate' + (k + 1)].choice] ?? 1;
      const buf = grab(lenB * beat()), d = buf.getChannelData(0); let pk = 0; for (let i = 0; i < d.length; i += 64) pk = Math.max(pk, Math.abs(d[i]));
      if (pk < 0.002) return false; // nothing on the input yet: keep the old take
      // Degrade: like Frippertronics, a refresh keeps a little of the old take under the new one, a bit fainter each pass
      const dg = this.v('degrade'); if (dg > 0.01 && L.buf) { const o = L.buf.getChannelData(0), on = o.length, rev = L.rate < 0; for (let i = 0; i < d.length; i++) d[i] = d[i] * (1 - dg * 0.35) + o[rev ? on - 1 - (i % on) : i % on] * dg * 0.75; }
      const pkN = new Float32Array(64), step = d.length / 64; for (let b = 0; b < 64; b++) { let mx = 0; for (let i = Math.floor(b * step); i < Math.floor((b + 1) * step); i += 8) mx = Math.max(mx, Math.abs(d[i])); pkN[b] = mx; }
      const s = ctx.createBufferSource(), sg = gain(0); s.buffer = buf; s.loop = true; s.playbackRate.value = Math.abs(rate);
      if (rate < 0) { const r = buf.getChannelData(0); r.reverse(); } // reverse: play the take backwards
      wowG.connect(s.detune); s.connect(sg); sg.connect(L.g); s.start(t);
      sg.gain.setValueAtTime(0, t); sg.gain.linearRampToValueAtTime(1, t + 0.4);
      if (L.src) retire(L, t, 0.15);
      Object.assign(L, { src: s, sg, buf, peaks: pkN, t0: t, len: buf.duration, rate });
      return true;
    };
    m.captureAll = function () { let n = 0; this.loops.forEach((_, k) => { if (this.v('lvl' + (k + 1)) > 0.01 && this.capture(k, now() + 0.02 + k * 0.03)) n++; }); return n; };
    m.clear = function () { const t = now(); this.loops.forEach(L => { if (L.src) { retire(L, t, 0.3); L.src = null; L.buf = null; } }); };
    for (let k = 1; k <= 6; k++) {
      m.p('len' + k, { label: 'Len ' + k, steps: LENS, def: DEF[k - 1][0] / (LENS.length - 1), small: true });
      m.p('rate' + k, { label: 'Speed ' + k, steps: RATES, def: DEF[k - 1][1] / (RATES.length - 1), small: true, apply: v => { const L = m.loops?.[k - 1]; if (L?.src) { const r = RV[RATES[v]]; if (Math.sign(r) !== Math.sign(L.rate)) m.capture(k - 1); else { L.src.playbackRate.setTargetAtTime(Math.abs(r), now(), 0.4); L.rate = r; } } } });
      m.p('lvl' + k, { label: 'Level ' + k, def: k <= 4 ? 0.6 : 0, fmt: pct, small: true, apply: v => { const L = m.loops?.[k - 1]; if (L) smooth(L.g.gain, v * 1.4, 0.2); } });
    }
    m.p('refresh', { small: true, label: 'Refresh', def: 0.15, fmt: v => Math.round(v * 100) + '%/bar' });
    m.p('hold', { label: 'Hold', steps: ['NEVER', 'BREAKS'], def: 1, small: true }); // stop refreshing in the song's breaks
    m.p('degrade', { small: true, label: 'Degrade', def: 0, fmt: pct }); // how much of the old take each refresh keeps
    m.p('wow', { small: true, label: 'Wow', def: 0.25, fmt: pct, apply: v => smooth(wowG.gain, v * 18) });
    m.p('tone', { small: true, label: 'Tone', min: 400, max: 6000, curve: 'exp', def: 0.55, fmt: hz, apply: v => smooth(tone.frequency, v) });
    m.p('dry', { small: true, label: 'Dry', def: 0, fmt: pct, apply: v => smooth(dry.gain, v) });
    m.p('level', { small: true, label: 'Level', def: 0.75, fmt: pct, apply: v => smooth(out.gain, v * 1.5) });
    m.inAudio('IN', inp, 'audio to loop (every loop records from here)');
    m.pos = -1; m.bars = 0;
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      if (((step % 16) + 16) % 16 !== 0) return;
      this.bars++;
      const empty = this.loops.filter(L => !L.src).length;
      // in a breakdown or bridge of the song the loops hold what they have (no refresh), so they carry the quiet part
      const sec = typeof Song !== 'undefined' && Song.on ? Song.sections?.[Song.cur] : null, hold = this.params.hold.choice === 'BREAKS' && sec && ['break', 'bridge', 'outro'].includes(sec.role);
      this.held = !!hold;
      this.loops.forEach((L, k) => { if (this.v('lvl' + (k + 1)) < 0.01) return; if (!L.src ? this.bars >= 2 + k : !hold && rnd() < this.v('refresh') * 0.5) this.capture(k, e.time); });
      if (empty) E.at(e.time, () => this.ui?.flash?.());
    }, 'clock in (16ths): loops fill in one by one, then refresh on the bar');
    m.inEvent('REC', function () { this.captureAll(); }, 'record every loop now');
    m.inEvent('CLR', function () { this.clear(); }, 'stop and empty every loop');
    m.outAudio('OUT', out, 'the loops in stereo');
    m.layout = [{ custom: 'spools' }, { k: ['len1', 'len2', 'len3', 'len4', 'len5', 'len6', 'refresh', 'wow', 'rate1', 'rate2', 'rate3', 'rate4', 'rate5', 'rate6', 'tone', 'level', 'lvl1', 'lvl2', 'lvl3', 'lvl4', 'lvl5', 'lvl6', 'dry', 'degrade'], cls: 'kgrid grid8' }];
    return m;
  }
  Mods.TYPES.Spools = { label: 'Spools six tape loops', desc: 'six tape loops: IN is kept in a 16 s memory; each loop grabs its own Len (beats) and plays it at its own Speed (-1 reverse, -1/2, 1/2, 1, 2) and Level; loops fill in one by one on the CLK bars and Refresh re-records them; Wow, Tone, Dry; REC records all now, CLR empties; feed it a voice for drifting ambient loops', prefix: 'spools', make: id => SpoolsMod(id) };

  // panel: six tape strips, each with its take's shape and a moving playhead; a button to record all and one to clear
  UI.customs.spools = (m, el) => {
    const c = UI.h('canvas', 'scr'), row = UI.h('div', 'row'), rec = UI.h('button', 'pb', '● REC ALL'), clr = UI.h('button', 'pb', 'CLEAR'), hb = UI.h('button', 'pb', 'HOLD IN BREAKS');
    rec.type = clr.type = 'button'; rec.style.flex = clr.style.flex = '0 0 auto'; rec.style.padding = clr.style.padding = '1px 8px';
    rec.title = 'record every loop from the last few seconds of the input'; clr.title = 'stop and empty every loop';
    hb.type = 'button'; hb.style.flex = '0 0 auto'; hb.style.padding = '1px 8px'; hb.title = 'when lit, the loops stop re-recording in the song\'s breaks, bridges and outros';
    const hbSync = () => hb.classList.toggle('cur', m.params.hold.choice === 'BREAKS'); hb.onclick = () => { m.params.hold.setNorm(m.params.hold.choice === 'BREAKS' ? 0 : 1); hbSync(); }; hbSync();
    rec.onclick = () => { if (!m.captureAll()) UI.flashMsg?.('Nothing on the input yet: patch a voice into Spools IN'); }; clr.onclick = () => m.clear();
    row.style.cssText = 'position:absolute;left:14px;bottom:2px;gap:4px;z-index:2'; row.append(rec, clr, hb); const wrap = UI.h('div'); wrap.style.position = 'relative'; wrap.append(c, row); el.append(wrap);
    let cx = null, fl = 0;
    m.ui = Object.assign(m.ui || {}, { flash: () => { fl = performance.now(); } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 78);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const rh = H / 6, t = ctx.currentTime;
      m.loops.forEach((L, k) => {
        const y = k * rh, on = m.v('lvl' + (k + 1)) > 0.01;
        g.fillStyle = '#ffffff0a'; g.fillRect(2, y + 1, w - 4, rh - 2);
        g.fillStyle = on ? '#e8c39a' : '#e8c39a40';
        if (L.buf) for (let b = 0; b < 64; b++) { const v = Math.min(1, L.peaks[b] * 2.5) * (rh - 4) / 2; g.fillRect(2 + b * (w - 4) / 64, y + rh / 2 - v, (w - 4) / 64 - 1, v * 2 || 1); }
        else { g.fillStyle = '#ffffff30'; g.font = '8px "JetBrains Mono", monospace'; g.fillText('empty', 6, y + rh / 2 + 3); }
        if (L.src && L.len) { let ph = ((t - L.t0) * Math.abs(L.rate) / L.len) % 1; if (ph < 0) ph = 0; const x = 2 + ph * (w - 4); g.fillStyle = '#ffffff'; g.fillRect(x, y + 1, 1.5, rh - 2); }
        g.fillStyle = '#ffffffa0'; g.font = '8px "JetBrains Mono", monospace'; g.fillText(`${k + 1} ${m.params['len' + (k + 1)].choice}b ×${m.params['rate' + (k + 1)].choice}`, w - 62, y + 9);
      });
      if (performance.now() % 500 < 20) hbSync();
      if (m.held) { g.fillStyle = '#ffcf8a'; g.font = '8px "JetBrains Mono", monospace'; g.fillText('HOLD', w - 30, H - 3); }
      if (performance.now() - fl < 200) { g.fillStyle = '#ff5a3640'; g.fillRect(0, 0, w, H); }
    });
  };
  return { SpoolsMod, LENS, RATES };
})();
