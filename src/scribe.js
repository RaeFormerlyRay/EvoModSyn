// scribe.js — daily-run module (2026-12-06): Scribe, a gesture recorder (wishlist item 22), modelled on the controls in
// the Bela Trails and Intellijel Planar 2 manuals (Sunday manual study). Draw on the pad and the movement is recorded;
// let go and it loops, stretched to a whole number of bars so it stays in time. X and Y come out as two modulation
// signals for any knob, and the same gesture plays a melody: on the clock, X picks a note of the scale and Y sets how
// hard it is played. Steps turns the smooth line into a staircase (sample and hold), Smooth rounds it off again,
// Density thins the notes into an even (Euclidean) spread, Speed plays the loop at half, normal or double time, and the
// AI can draw its own gestures (circle, swell, zigzag, drift, spiral) when nobody is touching the pad.
'use strict';
const Scribe = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime, TAU = Math.PI * 2;
  const pct = v => Math.round(v * 100) + '%';
  const NP = 256; // points per loop
  const LENS = ['1 BAR', '2 BARS', '4 BARS', '8 BARS'], LBARS = { '1 BAR': 1, '2 BARS': 2, '4 BARS': 4, '8 BARS': 8 };
  const STEPS = ['OFF', '4', '8', '16', '32'], SPEEDS = ['1/2', '1', '2'], SPV = { '1/2': 0.5, 1: 1, 2: 2 };
  const RATES = ['1/4', '1/8', '1/16'], RSTEP = { '1/4': 4, '1/8': 2, '1/16': 1 };
  const SHAPES = ['CIRCLE', 'SWELL', 'ZIGZAG', 'DRIFT', 'SPIRAL'];
  const constSrc = () => { const c = ctx.createConstantSource(); c.offset.value = 0; c.start(); return c; };
  const beatAt = t => (typeof LFO !== 'undefined' && LFO.beatAt) ? LFO.beatAt(t) : t * E.bpm / 60;
  // an even spread of k hits over n steps
  const eucl = (k, n, i) => k >= n || (Math.floor((i * k) / n) !== Math.floor(((i - 1) * k) / n)) || (i === 0 && k > 0);

  // gesture shapes the AI can draw: arrays of NP x/y points in -1..1
  function shape(kind, seed = Math.random()) {
    const X = new Float32Array(NP), Y = new Float32Array(NP);
    let wx = 0, wy = 0;
    for (let i = 0; i < NP; i++) {
      const u = i / NP;
      if (kind === 'CIRCLE') { X[i] = Math.cos(TAU * u) * 0.8; Y[i] = Math.sin(TAU * u) * 0.8; }
      else if (kind === 'SWELL') { const s = Math.sin(Math.PI * u); X[i] = -0.8 + 1.6 * s * s; Y[i] = s * 1.6 - 0.8; }
      else if (kind === 'ZIGZAG') { const z = 1 - 4 * Math.abs(((u * 3 + 0.25) % 1) - 0.5); X[i] = z * 0.8; Y[i] = Math.sin(TAU * u) * 0.5; }
      else if (kind === 'SPIRAL') { const r = 0.2 + 0.7 * Math.sin(Math.PI * u); X[i] = Math.cos(TAU * 2 * u + seed * 6) * r; Y[i] = Math.sin(TAU * 2 * u + seed * 6) * r; }
      else { wx += (Math.random() - 0.5) * 0.08; wy += (Math.random() - 0.5) * 0.08; wx *= 0.985; wy *= 0.985; X[i] = clamp(wx * 4, -0.9, 0.9); Y[i] = clamp(wy * 4, -0.9, 0.9); }
    }
    // a drift has to come back to where it started so the loop point does not jump
    if (kind === 'DRIFT') { const dx = X[NP - 1] - X[0], dy = Y[NP - 1] - Y[0]; for (let i = 0; i < NP; i++) { X[i] -= dx * i / NP; Y[i] -= dy * i / NP; } }
    return { X, Y };
  }

  function ScribeMod(id) {
    const m = new M(id, { name: 'Scribe', sub: 'gesture recorder · draw · loop · play', width: 360, stripe: '#9fd6a8', family: 'mod' });
    const ox = constSrc(), oy = constSrc();
    const g0 = shape('CIRCLE'); m.X = g0.X; m.Y = g0.Y; m.shapeName = 'CIRCLE';
    m.live = null; m.take = null; m.pos = 0; m.vx = 0; m.vy = 0; m.phase0 = 0; m.cpos = -1; m.lastNote = null;
    m.p('len', { label: 'Length', steps: LENS, def: 1 / 3 });
    m.p('speed', { label: 'Speed', steps: SPEEDS, def: 0.5 });
    m.p('steps', { label: 'Steps', steps: STEPS, def: 0 });
    m.p('smooth', { label: 'Smooth', def: 0.3, fmt: pct });
    m.p('depth', { label: 'Depth', def: 0.8, fmt: pct });
    m.p('rate', { label: 'Note rate', steps: RATES, def: 0.5 });
    m.p('dens', { label: 'Density', def: 0.6, fmt: pct });
    m.p('range', { label: 'Range', steps: [5, 8, 12], def: 0.5 });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('follow', { label: 'Harmony', steps: ['SONG', 'OWN'], def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4], def: 0.5, small: true });
    const sample = (A, u) => { const f = ((u % 1) + 1) % 1 * NP, i = Math.floor(f), k = f - i; return A[i] * (1 - k) + A[(i + 1) % NP] * k; };
    // where in the loop we are at time t (0..1)
    m.posAt = function (t) {
      const bars = LBARS[this.params.len.choice] || 2, sp = SPV[this.params.speed.choice] ?? 1;
      let u = ((beatAt(t) - this.phase0) / (bars * 4)) * sp; u = ((u % 1) + 1) % 1;
      const st = this.params.steps.choice; if (st !== 'OFF') { const n = +st; u = Math.floor(u * n) / n; }
      return u;
    };
    m.valueAt = function (t) {
      if (this.live) return [this.live.x, this.live.y];
      const u = this.posAt(t); this.pos = u; return [sample(this.X, u), sample(this.Y, u)];
    };
    // control-rate output: a few hundred points a second, scheduled a little ahead (like the LFO modules)
    const DT = 1 / 250, N = 12; let tEnd = 0, lastEnd = 0;
    m.tick = function (t0, horizon) {
      if (tEnd < t0) tEnd = t0 + 0.005;
      const a = 1 - Math.pow(0.0005, DT / (0.002 + this.v('smooth') * 0.35)), d = this.v('depth');
      let guard = 0;
      while (tEnd + N * DT <= horizon + 0.03 && guard++ < 40) {
        const ax = new Float32Array(N), ay = new Float32Array(N);
        for (let i = 0; i < N; i++) { const [x, y] = this.valueAt(tEnd + i * DT); this.vx += (x - this.vx) * a; this.vy += (y - this.vy) * a; ax[i] = this.vx * d; ay[i] = this.vy * d; }
        const t1 = Math.max(tEnd, lastEnd + 2e-4), dur = (N - 1) * DT;
        for (const [o, arr] of [[ox, ax], [oy, ay]]) { try { o.offset.setValueCurveAtTime(arr, t1, dur); } catch (e) { try { o.offset.cancelScheduledValues(t1); o.offset.setValueAtTime(arr[N - 1], t1 + dur); } catch (e2) { /* skip */ } } }
        lastEnd = t1 + dur; tEnd = t1 + N * DT;
      }
    };
    // a hand-drawn take: points {t (seconds), x, y}; resampled to NP points around the loop
    m.commit = function (pts) {
      if (!pts || pts.length < 4) return false;
      const T0 = pts[0].t, T = pts[pts.length - 1].t - T0 || 1, X = new Float32Array(NP), Y = new Float32Array(NP);
      let j = 0;
      for (let i = 0; i < NP; i++) {
        const tt = T0 + T * i / NP; while (j < pts.length - 2 && pts[j + 1].t < tt) j++;
        const a = pts[j], b = pts[j + 1], k = clamp((tt - a.t) / Math.max(1e-6, b.t - a.t));
        X[i] = a.x + (b.x - a.x) * k; Y[i] = a.y + (b.y - a.y) * k;
      }
      // fade the last 6% back towards the start so the loop point is smooth
      const f = Math.floor(NP * 0.06); for (let i = 0; i < f; i++) { const k = (i + 1) / f, n = NP - f + i; X[n] = X[n] * (1 - k) + X[0] * k; Y[n] = Y[n] * (1 - k) + Y[0] * k; }
      // pick the loop length nearest to how long the take lasted, then start the loop on the next downbeat
      const beats = T * E.bpm / 60, best = LENS.reduce((b, L) => Math.abs(LBARS[L] * 4 - beats) < Math.abs(LBARS[b] * 4 - beats) ? L : b, LENS[0]);
      this.params.len.setNorm(LENS.indexOf(best) / (LENS.length - 1));
      this.X = X; this.Y = Y; this.shapeName = 'DRAWN'; this.phase0 = Math.ceil(beatAt(now()) / 4) * 4;
      return true;
    };
    m.draw = function (kind) { const g = shape(kind); this.X = g.X; this.Y = g.Y; this.shapeName = kind; return kind; };
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.cpos + 1); this.cpos = step;
      const r = RSTEP[this.params.rate.choice] || 2; if (((step % r) + r) % r) return;
      const bars = LBARS[this.params.len.choice] || 2, n = Math.round(bars * 16 / r / (SPV[this.params.speed.choice] ?? 1)), i = Math.floor(step / r) % Math.max(1, n);
      if (!eucl(Math.round(this.v('dens') * n), n, i)) return;
      const [x, y] = this.valueAt(e.time), rg = this.params.range.choice;
      let deg = Math.round((x + 1) / 2 * (rg - 1));
      if (this.params.follow.choice === 'SONG' && E.harmony.length) deg += E.chordAt(step);
      const midi = 12 * (this.params.oct.choice + 1) + this.v('root') + DSP.degreeToSemi(this.params.scale.choice, deg);
      const vel = 0.45 + (y + 1) / 2 * 0.5, dur = E.sixteenth() * r * 0.8;
      this.lastNote = midi;
      this.emit('NOTE', { kind: 'note', time: e.time, midi, dur, vel });
      this.emit('GATE', { kind: 'trig', time: e.time, vel });
    }, 'clock in (16ths): the gesture plays notes on the Note rate');
    m.inEvent('RST', function (e) { this.phase0 = beatAt(e.time); }, 'restart the loop from its beginning');
    m.inEvent('NEXT', function () { this.draw(SHAPES[(SHAPES.indexOf(this.shapeName) + 1) % SHAPES.length]); }, 'switch to the next built-in gesture');
    m.outAudio('X', ox, 'the gesture across (modulation)', true);
    m.outAudio('Y', oy, 'the gesture up and down (modulation)', true);
    m.outEvent('NOTE', 'notes: X picks the pitch, Y how hard');
    m.outEvent('GATE', 'a trigger with every note');
    m.getData = function () { return { X: Array.from(this.X), Y: Array.from(this.Y), name: this.shapeName }; };
    m.setData = function (d) { if (d?.X?.length === NP) { this.X = Float32Array.from(d.X); this.Y = Float32Array.from(d.Y); this.shapeName = d.name || 'DRAWN'; } };
    m.layout = [{ custom: 'scribe' }, { k: ['len', 'speed', 'steps', 'smooth', 'depth', 'rate', 'dens', 'range', 'oct', 'follow'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Scribe = { label: 'Scribe gesture recorder', desc: 'draw on the pad to record a gesture; it loops in time (Length 1-8 bars, Speed 1/2 1 2), X and Y out as modulation for any knob; Steps makes it a staircase, Smooth rounds it; on CLK it also plays NOTE (X picks a scale note within Range, Y sets velocity) at Note rate with Density (even spread); follows the song chords; RST restarts, NEXT switches built-in gestures (CIRCLE SWELL ZIGZAG DRIFT SPIRAL)', prefix: 'scribe', make: id => ScribeMod(id) };

  // panel: the pad. The loop's path is drawn faintly with a moving dot; drag on it to record a new take
  UI.customs.scribe = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, pts = null;
    const at = ev => { const r = c.getBoundingClientRect(); return { x: clamp((ev.clientX - r.left) / r.width * 2 - 1, -1, 1), y: clamp(1 - (ev.clientY - r.top) / (r.height - 14) * 2, -1, 1), t: now() }; };
    c.addEventListener('pointerdown', ev => { const p = at(ev); pts = [p]; m.live = p; c.setPointerCapture?.(ev.pointerId); ev.preventDefault(); });
    c.addEventListener('pointermove', ev => { if (!pts) return; const p = at(ev); pts.push(p); m.live = p; });
    const end = () => { if (!pts) return; const ok = m.commit(pts); m.live = null; pts = null; if (!ok) UI.flashMsg?.('Draw for a little longer to record a gesture'); };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    c.style.cursor = 'crosshair'; c.style.touchAction = 'none'; c.title = 'draw here: the movement is recorded and loops in time';
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 128);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const ph = H - 14, px = x => (x + 1) / 2 * w, py = y => (1 - (y + 1) / 2) * ph;
      g.strokeStyle = '#9fd6a81a'; g.lineWidth = 1; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, ph); g.moveTo(0, ph / 2); g.lineTo(w, ph / 2); g.stroke();
      g.strokeStyle = '#9fd6a866'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i <= 256; i += 2) { const k = i % 256; i ? g.lineTo(px(m.X[k]), py(m.Y[k])) : g.moveTo(px(m.X[k]), py(m.Y[k])); } g.stroke();
      if (pts && pts.length > 1) { g.strokeStyle = '#ffe6a8'; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(px(p.x), py(p.y)) : g.moveTo(px(p.x), py(p.y))); g.stroke(); }
      const d = m.v('depth') || 1, vx = clamp(m.vx, -1, 1), vy = clamp(m.vy, -1, 1);
      g.fillStyle = m.live ? '#ffe6a8' : '#e6fbe9'; g.beginPath(); g.arc(px(m.live ? m.live.x : vx), py(m.live ? m.live.y : vy), 4, 0, TAU); g.fill(); void d;
      g.fillStyle = '#e6fbe9'; g.font = '9px "JetBrains Mono", monospace';
      const txt = `${m.live ? '● REC' : m.shapeName.toLowerCase()} · ${m.params.len.choice.toLowerCase()} · ×${m.params.speed.choice}${m.params.steps.choice !== 'OFF' ? ' · ' + m.params.steps.choice + ' steps' : ''}${m.lastNote != null ? ' · ' + DSP.NOTE_NAMES[m.lastNote % 12] + Math.floor(m.lastNote / 12 - 1) : ''}`;
      g.fillText(txt, 4, H - 3);
    });
  };
  return { ScribeMod, SHAPES, shape };
})();
