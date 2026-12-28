// tidemark.js — daily-run module (2026-12-28, Monday): Tidemark, rhythms and notes read off a moving signal.
// Inspired by Make Noise's GTE (Gestural Time Extractor), which rose into ModularGrid's "popular in racks" list this
// week: it turns any control voltage into up to eight channel pulses (one per zone the signal passes), a pulse stream
// whose speed follows how fast the signal moves, and odd/even gates. Tidemark is an original design on that idea:
//   - IN takes any signal (a slow LFO, Almanac, Nerve, a Follower, even audio). Its range is learned as it plays, so
//     it needs no setting up. With nothing patched, Tidemark reads a gesture of its own: a slow, wandering line.
//   - The range is cut into 2-8 zones (marks). Each time the signal enters a new zone, that zone's trigger fires and
//     NOTE plays the zone's scale degree, so a slow wave becomes a melody that climbs and falls with it.
//     ODD and EVEN fire for odd and even zones. Space widens the dead band at each mark, so a wobbling signal doesn't
//     chatter across it.
//   - MOVE fires every time the signal has travelled a set distance (Pace): still signals stay silent, fast ones rush.
//   - With CLK patched and Snap on, everything waits for the next clock step, so the rhythms sit on the grid.
// No audio: one analyser read per engine tick.
'use strict';
const Tidemark = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';

  function TidemarkMod(id) {
    const m = new M(id, { name: 'Tidemark', sub: 'rhythms read off a moving signal', width: 420, stripe: '#7fb4c4', family: 'mod' });
    const inG = ctx.createGain(), an = ctx.createAnalyser(); an.fftSize = 1024; inG.connect(an);
    const lvl = ctx.createConstantSource(); lvl.offset.value = 0; lvl.start();
    const buf = new Float32Array(an.fftSize);
    m.lo = 0; m.hi = 0; m.x = 0.5; m.zone = -1; m.travel = 0; m.prev = null; m.pending = null; m.marks = 0; m.moves = 0; m.trail = []; m.selfPh = Math.random() * 10; m.lastT = 0;
    m.p('zones', { label: 'Marks', steps: [2, 3, 4, 5, 6, 7, 8], def: 4 / 6 });
    m.p('space', { label: 'Space', def: 0.25, fmt: pct });
    m.p('pace', { label: 'Pace', def: 0.4, fmt: v => v < 0.05 ? 'OFF' : pct(v) });
    m.p('snap', { label: 'Snap', steps: ['FREE', '1/16', '1/8'], def: 0.5, small: true });
    m.p('learn', { label: 'Learn', min: 2, max: 60, curve: 'exp', def: 0.4, fmt: v => Math.round(v) + 's', small: true });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4, 5], def: 1 / 3, small: true });
    m.p('wander', { label: 'Wander', def: 0.35, fmt: pct, small: true });
    const patchedIn = () => E.cables.some(c => c.to.mod === m.id && c.to.port === 'IN');
    // the time an event goes out: now, or the next clock step when Snap is on and the clock is running
    const when = t0 => { const s = m.params.snap.choice; if (s === 'FREE' || !E.running) return t0 + 0.01; const g = E.sixteenth() * (s === '1/8' ? 2 : 1), ref = E.nextTime; let w = ref; while (w - g > t0 + 0.005) w -= g; while (w < t0 + 0.005) w += g; return w; };
    m.enterZone = function (z, t0) {
      const n = this.params.zones.choice, deg = z, t = when(t0), six = E.sixteenth();
      this.zone = z; this.marks++;
      this.emit('Z' + Math.min(8, z + 1), { kind: 'trig', time: t, vel: 0.9 });
      this.emit(z % 2 ? 'EVEN' : 'ODD', { kind: 'trig', time: t, vel: 0.9 }); // zone 1 is odd
      const midi = 12 * (this.params.oct.choice + 1) + this.v('root') + DSP.degreeToSemi(this.params.scale.choice, deg + (n <= 4 ? deg : 0));
      this.emit('NOTE', { kind: 'note', time: t, midi, dur: six * 2, vel: 0.62 + 0.25 * (z / Math.max(1, n - 1)) });
      E.at(t, () => { this.ui?.mark?.(z); });
    };
    m.tick = function (t0) {
      const t = now(), dt = this.lastT ? Math.min(0.5, t - this.lastT) : 0.03; this.lastT = t;
      let raw;
      if (patchedIn()) { an.getFloatTimeDomainData(buf); let s = 0; for (let i = buf.length - 64; i < buf.length; i++) s += buf[i]; raw = s / 64; }
      else { // a gesture of its own: two slow waves and a little drift
        this.selfPh += dt * (0.15 + this.v('wander') * 0.6);
        raw = 0.5 + 0.32 * Math.sin(this.selfPh) + 0.14 * Math.sin(this.selfPh * 2.71 + 1) + 0.04 * Math.sin(this.selfPh * 7.3);
      }
      // learn the range: the edges follow the signal out at once and creep back in over Learn seconds
      const k = Math.min(1, dt / this.v('learn'));
      if (this.prev == null) { this.lo = raw - 0.05; this.hi = raw + 0.05; }
      this.lo = Math.min(raw, this.lo + (raw - this.lo) * k * 0.5); this.hi = Math.max(raw, this.hi + (raw - this.hi) * k * 0.5);
      const span = Math.max(0.02, this.hi - this.lo), x = clamp((raw - this.lo) / span, 0, 1); this.x = x;
      lvl.offset.setTargetAtTime(x, t, 0.02);
      const n = this.params.zones.choice, sp = this.v('space') * 0.45 / n, z = Math.min(n - 1, Math.floor(x * n));
      // enter a new zone only once the signal is clear of the mark by the dead band (Space)
      if (z !== this.zone) { const edge = z > this.zone ? z / n : (z + 1) / n; if (this.zone < 0 || Math.abs(x - edge) >= sp) this.enterZone(z, t0); }
      // MOVE: a pulse each time the signal has travelled Pace's distance
      if (this.prev != null && this.v('pace') > 0.05) {
        this.travel += Math.abs(x - this.prev); const step = 0.04 + (1 - this.v('pace')) * 0.5;
        if (this.travel >= step) { this.travel = Math.min(this.travel - step, step); this.moves++; this.emit('MOVE', { kind: 'trig', time: when(t0), vel: 0.8 }); }
      }
      this.prev = x;
      this.trail.push(x); if (this.trail.length > 160) this.trail.shift();
    };
    m.inAudio('IN', inG, 'the signal to read: an LFO, a slow modulator, a follower, even audio. Empty: Tidemark reads its own wandering line');
    m.inEvent('CLK', function () { }, 'clock in: with Snap on, rhythms wait for the next step');
    m.inEvent('RST', function () { this.prev = null; this.zone = -1; this.travel = 0; }, 'forget the learned range and start again');
    for (let i = 1; i <= 8; i++) m.outEvent('Z' + i, `fires when the signal enters zone ${i}`);
    m.outEvent('NOTE', 'the zone as a note in the key: a melody that climbs and falls with the signal');
    m.outEvent('MOVE', 'a pulse each time the signal has moved Pace\'s distance: fast motion, fast pulses');
    m.outEvent('ODD', 'fires on entering zones 1, 3, 5, 7'); m.outEvent('EVEN', 'fires on entering zones 2, 4, 6, 8');
    m.outAudio('LVL', lvl, 'the signal scaled to 0..1 by the learned range', true);
    m.dispose = () => { try { lvl.stop(); lvl.disconnect(); } catch (e) { /* gone */ } };
    m.alwaysOn = true;
    m.layout = [{ custom: 'tidemark' }, { k: ['zones', 'space', 'pace', 'snap', 'learn', 'wander', 'root', 'scale', 'oct'], cls: 'kgrid five' }];
    return m;
  }
  Mods.TYPES.Tidemark = { label: 'Tidemark gesture reader', desc: 'reads rhythms and notes off any moving signal at IN (its range is learned as it plays; empty, it reads a wandering line of its own, Wander sets its speed). Marks (2-8) cut the range into zones: entering one fires its Z trigger, ODD or EVEN, and a NOTE on that degree of Root/Scale/Octave, so a slow wave becomes a melody. Space: dead band at each mark against chatter. Pace: MOVE fires each time the signal travels that far. Snap FREE, 1/16, 1/8 puts events on the clock. LVL: the signal scaled 0..1', prefix: 'tide', make: id => TidemarkMod(id) };

  // panel: the signal's recent path left to right, the marks as horizontal tide lines; the zone it sits in is lit
  UI.customs.tidemark = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, hit = -1, glow = 0; const H = 76;
    m.ui = Object.assign(m.ui || {}, { mark: z => { hit = z; glow = 1; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx; g.clearRect(0, 0, w, H);
      const n = m.params.zones.choice, top = 6, bot = H - 20, y = v => bot - v * (bot - top), sp = m.v('space') * 0.45 / n;
      for (let z = 0; z < n; z++) { if (z === m.zone) { g.fillStyle = `rgba(127,180,196,${0.12 + glow * 0.3})`; g.fillRect(0, y((z + 1) / n), w, (bot - top) / n); } }
      for (let z = 1; z < n; z++) { g.fillStyle = '#7fb4c41c'; g.fillRect(0, y(z / n + sp), w, (y(z / n - sp) - y(z / n + sp))); g.strokeStyle = '#7fb4c488'; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(0, y(z / n)); g.lineTo(w, y(z / n)); g.stroke(); g.setLineDash([]); }
      const tr = m.trail; g.strokeStyle = '#e8f3f5'; g.lineWidth = 1.6; g.beginPath();
      tr.forEach((v, i) => { const x = w - (tr.length - i) * (w / 160); i ? g.lineTo(x, y(v)) : g.moveTo(x, y(v)); }); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w - 3, y(m.x), 3.5, 0, 7); g.fill();
      g.fillStyle = '#dcebee'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${E.cables.some(c => c.to.mod === m.id && c.to.port === 'IN') ? 'reading IN' : 'reading its own line'} · zone ${m.zone + 1}/${n} · marks ${m.marks} · moves ${m.moves}`, 4, H - 5);
      glow *= 0.92;
    });
  };
  return { TidemarkMod };
})();
