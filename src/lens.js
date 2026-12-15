// lens.js — daily-run module (2026-12-15): Lens, a two-channel scope, inspired by a r/modular thread on "the module
// you wish you had got earlier", where the Mordax DATA scope was praised for making patching problems easy to see.
// Patch any audio or CV into A and B (they pass straight through to THRU A and THRU B, so Lens can sit in a chain).
// Views: WAVE (A and B overlaid, held steady by triggering on A's rising zero crossing), XY (B against A, a Lissajous
// figure: phase, detune and stereo width become shapes), SPECTRUM (A's frequencies on a log scale) and METER (peak,
// RMS, DC offset and A's pitch as a note name, for tuning). It draws only while on screen and adds no sound.
'use strict';
const Lens = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const VIEWS = ['WAVE', 'XY', 'SPECTRUM', 'METER'], TIME = ['5ms', '10ms', '20ms', '50ms', '100ms'];
  const NOTE = DSP.NOTE_NAMES;
  // pitch by autocorrelation (cheap enough at panel rate on 2048 samples)
  function pitch(buf, sr) {
    let rms = 0; for (const x of buf) rms += x * x; rms = Math.sqrt(rms / buf.length); if (rms < 0.01) return 0;
    const N = buf.length >> 1; let best = 0, bl = 0, prev = 1;
    for (let lag = 20; lag < N; lag++) { let s = 0; for (let i = 0; i < N; i++) s += buf[i] * buf[i + lag]; s /= N * rms * rms; if (s > best && prev < s) { best = s; bl = lag; } prev = s; if (best > 0.9 && s < best * 0.8) break; }
    return best > 0.5 && bl ? sr / bl : 0;
  }

  function LensMod(id) {
    const m = new M(id, { name: 'Lens', sub: 'two-channel scope · XY · spectrum', width: 400, stripe: '#5ae0c8', family: 'util' });
    const a = ctx.createGain(), b = ctx.createGain(), anA = ctx.createAnalyser(), anB = ctx.createAnalyser();
    anA.fftSize = anB.fftSize = 2048; anA.smoothingTimeConstant = 0.7; a.connect(anA); b.connect(anB);
    m.anA = anA; m.anB = anB;
    m.p('view', { label: 'View', steps: VIEWS, def: 0 });
    m.p('time', { label: 'Time', steps: TIME, def: 0.5 });
    m.p('gain', { label: 'Zoom', min: 0.25, max: 8, curve: 'exp', def: 0.4, fmt: v => '×' + v.toFixed(1) });
    m.p('trig', { label: 'Trigger', steps: ['A', 'FREE'], def: 0 });
    m.p('hold', { label: 'Hold', steps: ['OFF', 'ON'], def: 0 });
    m.inAudio('A', a, 'channel A (audio or CV)'); m.inAudio('B', b, 'channel B (audio or CV)');
    m.outAudio('THRU A', a, 'A passed straight through'); m.outAudio('THRU B', b, 'B passed straight through');
    m.read = function () { // the numbers the METER view shows (also handy for tests and the AI)
      const buf = new Float32Array(anA.fftSize); anA.getFloatTimeDomainData(buf);
      let pk = 0, s = 0, dc = 0; for (const x of buf) { pk = Math.max(pk, Math.abs(x)); s += x * x; dc += x; }
      const f = pitch(buf, ctx.sampleRate), midi = f ? 69 + 12 * Math.log2(f / 440) : null;
      return { peak: pk, rms: Math.sqrt(s / buf.length), dc: dc / buf.length, hz: f, note: midi == null ? '' : NOTE[((Math.round(midi) % 12) + 12) % 12] + (Math.floor(Math.round(midi) / 12) - 1), cents: midi == null ? 0 : Math.round((midi - Math.round(midi)) * 100) };
    };
    m.layout = [{ custom: 'lens' }, { k: ['view', 'time', 'gain', 'trig', 'hold'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Lens = { label: 'Lens scope', desc: 'a two-channel scope for audio or CV: inputs A and B pass through to THRU A and THRU B. View WAVE (both traces, triggered on A), XY (B against A: phase and stereo shapes), SPECTRUM (A, log frequency) or METER (peak, RMS, DC and A\'s pitch as a note, for tuning). Time 5-100 ms, Zoom, Trigger A or FREE, Hold freezes the picture. Makes no sound', prefix: 'lens', make: id => LensMod(id) };

  UI.customs.lens = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null; const A = new Float32Array(2048), B = new Float32Array(2048), F = new Uint8Array(1024);
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 120);
      const { g, w, h: H } = cx, view = m.params.view.choice, z = m.v('gain'), held = m.params.hold.choice === 'ON';
      if (!held) { g.clearRect(0, 0, w, H); g.fillStyle = '#04120f'; g.fillRect(0, 0, w, H); }
      else return;
      g.strokeStyle = '#ffffff14'; g.lineWidth = 1; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(0, H * k / 4); g.lineTo(w, H * k / 4); g.stroke(); g.beginPath(); g.moveTo(w * k / 4, 0); g.lineTo(w * k / 4, H); g.stroke(); }
      g.font = '10px "JetBrains Mono", monospace';
      if (view === 'SPECTRUM') {
        m.anA.getByteFrequencyData(F); const ny = ctx.sampleRate / 2, X = f => Math.log(f / 20) / Math.log(ny / 20) * w;
        g.strokeStyle = '#5ae0c8'; g.beginPath();
        for (let i = 1; i < F.length; i++) { const f = i / F.length * ny; if (f < 20) continue; const y = H - F[i] / 255 * (H - 14); i === 1 ? g.moveTo(X(f), y) : g.lineTo(X(f), y); }
        g.stroke(); g.fillStyle = '#9ff5e5aa'; [100, 1000, 10000].forEach(f => g.fillText(f >= 1000 ? f / 1000 + 'k' : f, X(f) + 2, H - 3));
      } else if (view === 'METER') {
        const r = m.read(); g.fillStyle = '#c8fff2'; g.font = '13px "JetBrains Mono", monospace';
        g.fillText(`peak ${r.peak.toFixed(3)}   rms ${r.rms.toFixed(3)}   dc ${r.dc.toFixed(3)}`, 8, 26);
        g.font = '28px "JetBrains Mono", monospace'; g.fillText(r.note || '—', 8, 70);
        g.font = '13px "JetBrains Mono", monospace'; g.fillText(r.hz ? `${r.hz.toFixed(1)} Hz  ${r.cents >= 0 ? '+' : ''}${r.cents} ct` : 'no steady pitch on A', 90, 66);
        const cx0 = w / 2, cw = w * 0.4; g.fillStyle = '#ffffff22'; g.fillRect(cx0 - cw, 86, cw * 2, 10); g.fillStyle = Math.abs(r.cents) < 6 ? '#7dffb0' : '#ffd27a'; g.fillRect(cx0 + r.cents / 50 * cw - 2, 84, 4, 14);
      } else {
        m.anA.getFloatTimeDomainData(A); m.anB.getFloatTimeDomainData(B);
        if (view === 'XY') {
          g.strokeStyle = '#5ae0c8cc'; g.beginPath();
          for (let i = 0; i < 1024; i++) { const x = w / 2 + clamp(A[i] * z, -1, 1) * (H / 2 - 4), y = H / 2 - clamp(B[i] * z, -1, 1) * (H / 2 - 4); i ? g.lineTo(x, y) : g.moveTo(x, y); }
          g.stroke();
        } else {
          const n = Math.min(2048 - 1, Math.round(parseFloat(m.params.time.choice) / 1000 * ctx.sampleRate)); let s0 = 0;
          if (m.params.trig.choice === 'A') for (let i = 1; i < 2048 - n; i++) if (A[i - 1] <= 0 && A[i] > 0) { s0 = i; break; }
          [[A, '#5ae0c8'], [B, '#ffb35a']].forEach(([buf, col]) => { g.strokeStyle = col; g.beginPath(); for (let i = 0; i < n; i++) { const x = i / n * w, y = H / 2 - clamp(buf[s0 + i] * z, -1.1, 1.1) * (H / 2 - 6); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
        }
      }
      g.fillStyle = '#c8fff2'; g.font = '10px "JetBrains Mono", monospace'; g.fillText(`${view}${view === 'WAVE' ? ' · ' + m.params.time.choice : ''} · ×${z.toFixed(1)}`, 4, 11);
    });
  };
  return { LensMod, pitch };
})();
