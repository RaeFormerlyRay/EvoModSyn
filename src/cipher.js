// cipher.js — daily-run module (2026-12-03): Cipher, a 12-band vocoder (wishlist item 17). The MOD input (a voice,
// vocal samples, even the drums) is split into twelve bands from 120 Hz to 6.5 kHz. Each band's loudness opens the
// same band of the carrier, so the carrier "speaks" with the modulator's shape. The carrier is the CAR input, or the
// built-in saw voice played from NOTE (chords welcome: four voices), or both. Shift slides the carrier bands up or
// down for smaller or bigger mouths, React sets how fast the bands follow, Hiss adds breath on the S and T sounds.
// The top band stops at 6.5 kHz and Tone caps the output at 7 kHz so the robot never turns shrill.
'use strict';
const Cipher = (() => {
  const E = Engine, ctx = E.ctx, { clamp, mtof } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const hz = v => v < 1000 ? Math.round(v) + 'Hz' : (v / 1000).toFixed(1) + 'k';
  const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const smooth = (p, v, tc = 0.03) => { p.cancelScheduledValues(now()); p.setTargetAtTime(v, now(), tc); };
  const NB = 12, F = Array.from({ length: NB }, (_, i) => 120 * Math.pow(6500 / 120, i / (NB - 1)));
  const ABS = (() => { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = Math.abs(i / (n - 1) * 2 - 1); return c; })();
  let noiseBuf = null;

  function CipherMod(id) {
    const m = new M(id, { name: 'Cipher', sub: '12-band vocoder · shift · hiss · built-in voice', width: 400, stripe: '#8ad1c2' });
    m.family = 'fx';
    const modIn = gain(1), carIn = gain(1), intBus = gain(0.6), carBus = gain(1), sum = gain(1), dry = gain(0), tone = ctx.createBiquadFilter(), out = gain(1);
    tone.type = 'lowpass'; tone.Q.value = 0.4;
    modIn.connect(dry); dry.connect(out); carIn.connect(carBus); intBus.connect(carBus); sum.connect(tone); tone.connect(out);
    const modPre = gain(2.5); modIn.connect(modPre);
    m.bands = F.map((f, i) => {
      const mb = ctx.createBiquadFilter(), r = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), amt = gain(10 + i * 1.5), cb = ctx.createBiquadFilter(), vca = gain(0), an = ctx.createAnalyser();
      mb.type = cb.type = 'bandpass'; mb.frequency.value = cb.frequency.value = f; r.curve = ABS; lp.type = 'lowpass'; lp.Q.value = 0.5; an.fftSize = 32;
      modPre.connect(mb); mb.connect(r); r.connect(lp); lp.connect(amt); amt.connect(vca.gain); lp.connect(an);
      carBus.connect(cb); cb.connect(vca); vca.connect(sum);
      return { f, mb, lp, cb, an, amt, vca };
    });
    // hiss: noise opened by the top two bands, for the S and T sounds
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const nz = ctx.createBufferSource(); nz.buffer = noiseBuf; nz.loop = true; nz.start();
    const nhp = ctx.createBiquadFilter(), nvca = gain(0), nAmt = gain(0); nhp.type = 'highpass'; nhp.frequency.value = 4000;
    nz.connect(nhp); nhp.connect(nvca); nvca.connect(sum); m.bands[NB - 1].lp.connect(nAmt); m.bands[NB - 2].lp.connect(nAmt); nAmt.connect(nvca.gain);
    const setBands = () => {
      if (!m.params.shift || !m.params.q || !m.params.react) return;
      const sh = m.v('shift'), q = m.v('q'), re = m.v('react');
      m.bands.forEach(b => { smooth(b.mb.Q, q); smooth(b.cb.Q, q); smooth(b.cb.frequency, clamp(b.f * sh, 60, 7500)); smooth(b.lp.frequency, re); });
    };
    m.p('shift', { label: 'Shift', min: 0.5, max: 2, curve: 'exp', def: 0.5, fmt: v => '×' + v.toFixed(2), apply: setBands });
    m.p('q', { label: 'Sharp', min: 2, max: 14, curve: 'exp', def: 0.55, fmt: v => 'Q ' + v.toFixed(1), apply: setBands });
    m.p('react', { label: 'React', min: 4, max: 60, curve: 'exp', def: 0.55, fmt: v => Math.round(v) + 'Hz', apply: setBands });
    m.p('hiss', { label: 'Hiss', def: 0.25, fmt: pct, apply: v => smooth(nAmt.gain, v * 6) });
    m.p('int', { label: 'Voice', def: 0.7, fmt: pct, apply: v => smooth(intBus.gain, v * 0.8) });
    m.p('wave', { label: 'Wave', steps: ['SAW', 'PULSE', 'BUZZ'], def: 0 });
    m.p('oct', { label: 'Octave', steps: [-1, 0, 1], def: 0.5 });
    m.p('tone', { label: 'Tone', min: 1500, max: 7000, curve: 'exp', def: 0.7, fmt: hz, apply: v => smooth(tone.frequency, v) });
    m.p('dry', { label: 'Dry', def: 0, fmt: pct, apply: v => smooth(dry.gain, v * 0.8) });
    // Freeze: cut the bands loose from the talker and hold each at its current opening, so the voice sings one vowel
    const buf32 = new Float32Array(32);
    m.freeze = function (on) {
      this.frozen = !!on;
      this.bands.forEach(b => {
        try { b.amt.disconnect(b.vca.gain); } catch (e) { /* not connected */ }
        b.vca.gain.cancelScheduledValues(now());
        if (on) { b.an.getFloatTimeDomainData(buf32); let v = 0; for (const x of buf32) v = Math.max(v, x); b.vca.gain.setValueAtTime(0, now()); b.vca.gain.setTargetAtTime(Math.max(0, v) * b.amt.gain.value, now(), 0.05); }
        else { b.vca.gain.setValueAtTime(0, now()); b.amt.connect(b.vca.gain); }
      });
    };
    m.p('hold', { label: 'Freeze', steps: ['OFF', 'ON'], def: 0, apply: v => { if (m.bands && !!v !== !!m.frozen) m.freeze(!!v); } });
    m.p('level', { label: 'Level', def: 0.7, fmt: pct, apply: v => smooth(out.gain, v * 1.3) });
    // the built-in carrier: up to four saw (or pulse, or buzz) voices, each a slightly detuned pair
    const PW = ctx.createPeriodicWave(new Float32Array(32), Float32Array.from({ length: 32 }, (_, h) => h % 2 ? 1 / h : 0)); // square-ish
    const BZ = ctx.createPeriodicWave(new Float32Array(32), Float32Array.from({ length: 32 }, (_, h) => h ? 1 / Math.sqrt(h) : 0)); // bright buzz, rich in highs for the bands
    m.voices = [];
    m.note = function (e) {
      const t = Math.max(e.time, now() + 0.003), f = mtof(e.midi + 12 * this.params.oct.choice), dur = Math.max(0.05, e.dur || 0.3), w = this.params.wave.choice;
      this.voices = this.voices.filter(v => v.end > now());
      if (this.voices.length >= 4) { const o = this.voices.shift(); o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.01); o.oscs.forEach(x => x.stop(t + 0.08)); }
      const g = gain(0), oscs = [-6, 6].map(c => { const o = ctx.createOscillator(); if (w === 'SAW') o.type = 'sawtooth'; else o.setPeriodicWave(w === 'PULSE' ? PW : BZ); o.frequency.value = f; o.detune.value = c; o.connect(g); o.start(t); return o; });
      g.connect(intBus); const end = t + dur + 0.25;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.01); g.gain.setTargetAtTime(0, t + dur, 0.06);
      oscs.forEach(o => o.stop(end)); oscs[0].onended = () => { try { g.disconnect(); } catch (x) { /* gone */ } };
      this.voices.push({ g, oscs, end });
    };
    m.inEvent('FRZ', function (e) { this.params.hold.setNorm(this.frozen ? 0 : 1); }, 'toggle Freeze (hold the current vowel)');
    m.inEvent('NOTE', function (e) { if (e.kind === 'note') this.note(e); }, 'notes for the built-in carrier voice (chords: up to four)');
    m.inAudio('MOD', modIn, 'modulator: the voice that does the talking');
    m.inAudio('CAR', carIn, 'carrier: what gets shaped (adds to the built-in voice)');
    m.outAudio('OUT', out, 'vocoded out');
    m.layout = [{ custom: 'cipher' }, { k: ['shift', 'q', 'react', 'hiss', 'int', 'wave', 'oct', 'tone', 'dry', 'level', 'hold'], cls: 'kgrid six' }];
    setBands();
    return m;
  }
  Mods.TYPES.Cipher = { label: 'Cipher vocoder', desc: '12-band vocoder: MOD (the talker: vocals, a voice, drums) shapes CAR plus a built-in saw/pulse/buzz voice played from NOTE (chords up to 4); Shift moves the carrier bands, Sharp (Q), React (band speed), Hiss (breath on S and T), Voice level, Tone, Dry; robot vocals and talking pads', prefix: 'cipher', make: id => CipherMod(id) };

  // panel: the twelve bands as bars (how open each one is right now), the shift shown as a slanted floor line
  UI.customs.cipher = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const buf = new Float32Array(32), lv = new Float32Array(NB);
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 92);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const bw = (w - 8) / NB;
      m.bands.forEach((b, i) => {
        b.an.getFloatTimeDomainData(buf); let v = 0; for (const x of buf) v = Math.max(v, x); lv[i] = Math.max(v * (6 + i * 0.6), lv[i] * 0.85);
        const hgt = Math.min(1, lv[i]) * (H - 18);
        g.fillStyle = '#8ad1c222'; g.fillRect(4 + i * bw + 1, 4, bw - 2, H - 18);
        g.fillStyle = lv[i] > 0.9 ? '#e8fff9' : '#8ad1c2'; g.fillRect(4 + i * bw + 1, H - 14 - hgt, bw - 2, hgt);
      });
      const sh = Math.log2(m.v('shift')); g.strokeStyle = '#ffcf8a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(4, H - 10 - sh * 6); g.lineTo(w - 4, H - 10 + sh * 6); g.stroke();
      g.fillStyle = '#d8f5ef'; g.font = '9px "JetBrains Mono", monospace';
      g.fillText(`${E.findCable(m.id, 'MOD') ? 'MOD' : 'no MOD'} · ${m.params.wave.choice} ${m.voices.filter(v => v.end > ctx.currentTime).length}/4 · shift ×${m.v('shift').toFixed(2)}${m.frozen ? ' · FROZEN' : ''}`, 4, H - 2);
    });
  };
  return { CipherMod, F };
})();
