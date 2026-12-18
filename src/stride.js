// stride.js — daily-run module (2026-12-13, Sunday manual study): Stride, an eight-stage performance sequencer,
// inspired by the manual of Intellijel's Metropolix (wishlist #12). Each stage has a pitch (a scale degree), a PULSE
// count (how many clock pulses it lasts, 1-8), a gate type (MULTI: a note on every pulse; SINGLE: one note held for the
// stage; HOLD: tied legato into the next stage; REST: silent), RATCHETS (2-4 quick repeats), SLIDE, an ACCUMULATOR
// (the stage climbs one degree each time it comes round, up to Acc range, then starts again), PROBABILITY and SKIP.
// Two tracks read the same eight stages: track 2 has its own order, clock division and octave, so one row of stages
// gives a lead and a counter-line (or a bass) that drift against each other. Orders: FWD, REV, PING, RANDOM, BROWN
// (forward half the time, stay a quarter, back a quarter). Notes follow the song's chords like the other sequencers.
'use strict';
const Stride = (() => {
  const E = Engine, ctx = E.ctx, { clamp } = DSP, M = E.Module;
  const now = () => ctx.currentTime;
  const pct = v => Math.round(v * 100) + '%';
  const ORDERS = ['FWD', 'REV', 'PING', 'RANDOM', 'BROWN'], GATES = ['MULTI', 'SINGLE', 'HOLD', 'REST'], DIVS = ['OFF', '1', '2', '4'];
  const blank = i => ({ deg: [0, 2, 4, 2, 5, 4, 2, 1][i], pul: 1, gate: 'MULTI', rat: 1, slide: false, acc: false, prob: 1, skip: false });

  function StrideMod(id) {
    const m = new M(id, { name: 'Stride', sub: 'eight-stage performance sequencer', width: 440, stripe: '#7ab0d8', family: 'seq' });
    m.st = Array.from({ length: 8 }, (_, i) => blank(i));
    m.tr = [0, 1].map(() => ({ i: -1, left: 0, dir: 1, tick: 0, slideNext: false, cur: -1 })); m.visits = Array(8).fill(0); m.pos = -1;
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0 });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0 });
    m.p('len', { label: 'Length', steps: [1, 2, 3, 4, 5, 6, 7, 8], def: 1 });
    m.p('order', { label: 'Order 1', steps: ORDERS, def: 0 });
    m.p('oct', { label: 'Octave 1', steps: [-2, -1, 0, 1, 2], def: 0.5 });
    m.p('gate', { label: 'Gate', min: 0.1, max: 1, def: 0.55, fmt: pct });
    m.p('accr', { label: 'Acc range', steps: [1, 2, 3, 4, 5, 7], def: 0.4 });
    m.p('div2', { label: 'Track 2 ÷', steps: DIVS, def: 0 });
    m.p('order2', { label: 'Order 2', steps: ORDERS, def: 0.5 });
    m.p('oct2', { label: 'Octave 2', steps: [-2, -1, 0, 1, 2], def: 0.25 });
    m.p('follow', { label: 'Chords', steps: ['OFF', 'ON'], def: 1, small: true });
    m.getData = () => ({ stages: m.st.map(s => ({ ...s })) });
    m.setData = d => { if (d?.stages) m.setStages(d.stages); };
    m.setStages = function (arr) { (arr || []).slice(0, 8).forEach((s, i) => { this.st[i] = { ...blank(i), ...this.st[i], ...s, deg: clamp(Math.round(s.deg ?? this.st[i].deg), -7, 14), pul: clamp(Math.round(s.pul ?? 1), 1, 8), rat: clamp(Math.round(s.rat ?? 1), 1, 4) }; }); this.ui?.redraw?.(); };
    // the next stage for a track, by its order, skipping SKIP stages
    const next = (T, ord, L, tr) => {
      const live = [...Array(L).keys()].filter(i => !m.st[i].skip); if (!live.length) return -1;
      const at = live.indexOf(T.i); let k = at;
      switch (ord) {
        case 'REV': k = at < 0 ? live.length - 1 : (at - 1 + live.length) % live.length; break;
        case 'PING': if (live.length < 2) { k = 0; break; } if (at < 0) { k = 0; T.dir = 1; break; } if (at + T.dir < 0 || at + T.dir >= live.length) T.dir = -T.dir; k = at + T.dir; break;
        case 'RANDOM': k = Math.floor(Math.random() * live.length); break;
        case 'BROWN': { const r = Math.random(); k = at < 0 ? 0 : clamp(at + (r < 0.5 ? 1 : r < 0.75 ? 0 : -1), 0, live.length - 1); if (at === live.length - 1 && r < 0.5) k = 0; break; }
        default: k = at < 0 ? 0 : (at + 1) % live.length;
      }
      if (!tr && at >= 0 && ((ord === 'FWD' && k <= at) || (ord === 'REV' && k >= at) || (ord === 'PING' && k === 0))) m.emit('END', { kind: 'trig', time: T.t, vel: 0.8 });
      return live[k];
    };
    const midiOf = (s, tr, i) => {
      const accOff = s.acc ? m.visits[i] % (m.params.accr.choice + 1) : 0;
      const ch = m.params.follow.choice === 'ON' && E.harmony.length ? E.chordAt(Math.max(0, m.pos)) : 0;
      return 48 + m.v('root') + 12 * m.params[tr ? 'oct2' : 'oct'].choice + DSP.degreeToSemi(m.params.scale.choice, s.deg + accOff + ch);
    };
    const note = (tr, t, midi, dur, slide, vel) => { m.emit(tr ? 'NOTE2' : 'NOTE1', { kind: 'note', time: t, midi, dur: Math.max(0.03, dur), vel, slide }); if (!tr) m.emit('GATE1', { kind: 'trig', time: t, vel }); };
    // one clock pulse for a track: enter a new stage when the last one has used its pulses
    m.pulse = function (tr, t, pd) {
      const T = this.tr[tr], L = this.params.len.choice; T.t = t;
      if (T.left <= 0) {
        const i = next(T, this.params[tr ? 'order2' : 'order'].choice, L, tr); if (i < 0) return;
        T.i = i; T.cur = i; const s = this.st[i]; T.left = s.pul; T.stage = s; T.on = Math.random() < s.prob; T.first = true;
        if (tr === 0) { this.visits[i]++; E.at(t, () => this.ui?.hit?.(0, i)); } else E.at(t, () => this.ui?.hit?.(1, i));
        T.midi = midiOf(s, tr, i);
      }
      const s = T.stage, g = this.v('gate'), sl = T.slideNext;
      if (T.on && s.gate !== 'REST') {
        const vel = tr ? 0.7 : 0.8, reps = s.rat;
        if (s.gate === 'MULTI') for (let r = 0; r < reps; r++) note(tr, t + r * pd / reps, T.midi, pd / reps * g, sl && r === 0 && T.first, vel * (r ? 0.8 : 1));
        else if (T.first) {
          const whole = s.pul * pd;
          if (reps > 1) for (let r = 0; r < reps; r++) note(tr, t + r * pd / reps, T.midi, r < reps - 1 ? pd / reps * g : whole - r * pd / reps, sl && r === 0, vel * (r ? 0.8 : 1));
          else note(tr, t, T.midi, s.gate === 'HOLD' ? whole * 1.02 : whole * g, sl, vel);
        }
      }
      if (T.first) T.slideNext = false;
      T.first = false; T.left--;
      if (T.left <= 0) T.slideNext = s.gate === 'HOLD' || !!this.st[(T.i + 1) % 8]?.slide;
    };
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const pd = e.dur || E.sixteenth();
      this.pulse(0, e.time, pd);
      const d = this.params.div2.choice;
      if (d !== 'OFF') { const T = this.tr[1]; T.tick = (T.tick + 1) % +d; if (T.tick === 0) this.pulse(1, e.time, pd * +d); }
    }, 'clock in (16ths): one pulse per tick');
    m.inEvent('RST', function () { this.tr.forEach(T => { T.i = -1; T.left = 0; T.dir = 1; T.tick = 0; }); this.visits.fill(0); }, 'back to stage 1, accumulators cleared');
    m.outEvent('NOTE1', 'track 1 notes (with slides)'); m.outEvent('NOTE2', 'track 2 notes (when Track 2 runs)');
    m.outEvent('GATE1', 'a trigger with every track 1 note'); m.outEvent('END', 'a trigger each time track 1 wraps round');
    m.layout = [{ custom: 'stride' }, { k: ['root', 'scale', 'len', 'order', 'oct', 'gate', 'accr', 'div2', 'order2', 'oct2', 'follow'], cls: 'kgrid six' }];
    return m;
  }
  Mods.TYPES.Stride = { label: 'Stride stage sequencer', desc: 'an 8-stage performance sequencer: each stage has a pitch (scale degree), Pulses (1-8 clock pulses long), a gate type (MULTI a note per pulse, SINGLE one held note, HOLD tied legato, REST), Ratchets (2-4 repeats), Slide, an Accumulator (climbs a degree per visit up to Acc range), Probability and Skip; edit them on the panel. Order FWD REV PING RANDOM BROWN, Length, Gate, Octave; Track 2 reads the same stages at its own division, order and octave (NOTE2). Follows the song chords. Outs NOTE1, NOTE2, GATE1, END', prefix: 'stride', make: id => StrideMod(id) };

  // panel: eight stage columns — pitch bars you drag, pulse dots, gate type, ratchet / slide / accumulate marks; click
  // the lower rows to cycle pulses, gate type and ratchets
  UI.customs.stride = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, hit = [-1, -1], glow = [0, 0];
    m.ui = Object.assign(m.ui || {}, { hit: (tr, i) => { hit[tr] = i; glow[tr] = 1; }, redraw: () => {} });
    const H = 100, BAR = 54, geo = () => { const w = c.clientWidth || 400; return { w, cw: (w - 8) / 8 }; };
    c.title = 'drag a bar: pitch · click the dots: pulses · click the label: gate type · click R: ratchets · S: slide · A: accumulate · right-click: skip';
    let drag = -1;
    const at = ev => { const r = c.getBoundingClientRect(), { cw } = geo(); return { i: clamp(Math.floor((ev.clientX - r.left - 4) / cw), 0, 7), x: ev.clientX - r.left - 4 - Math.floor((ev.clientX - r.left - 4) / cw) * cw, y: ev.clientY - r.top, cw }; };
    const setDeg = ev => { const p = at(ev); m.st[p.i].deg = clamp(Math.round((1 - (p.y - 12) / BAR) * 14), 0, 14); };
    c.addEventListener('pointerdown', ev => {
      const p = at(ev), s = m.st[p.i];
      if (ev.button === 2) { s.skip = !s.skip; return; }
      if (p.y < 12 + BAR) { drag = p.i; c.setPointerCapture(ev.pointerId); setDeg(ev); return; }
      if (p.y < 12 + BAR + 10) s.pul = s.pul % 8 + 1;
      else if (p.y < 12 + BAR + 21) s.gate = GATES[(GATES.indexOf(s.gate) + 1) % 4];
      else { const third = p.x / p.cw; if (third < 0.33) s.rat = s.rat % 4 + 1; else if (third < 0.66) s.slide = !s.slide; else s.acc = !s.acc; }
    });
    c.addEventListener('pointermove', ev => { if (drag >= 0) setDeg(ev); });
    c.addEventListener('pointerup', () => { drag = -1; });
    c.addEventListener('contextmenu', ev => ev.preventDefault());
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, H);
      const { g, w } = cx, cw = (w - 8) / 8, L = m.params.len.choice; g.clearRect(0, 0, w, H);
      g.font = '9px "JetBrains Mono", monospace';
      m.st.forEach((s, i) => {
        const x = 4 + i * cw, off = i >= L || s.skip, bh = Math.max(2, (s.deg / 14) * BAR);
        g.fillStyle = off ? '#ffffff10' : s.gate === 'REST' ? '#7ab0d833' : '#7ab0d8aa'; g.fillRect(x + 3, 12 + BAR - bh, cw - 6, bh);
        [0, 1].forEach(tr => { if (hit[tr] === i && glow[tr] > 0.05) { g.strokeStyle = tr ? `rgba(255,190,90,${glow[tr]})` : `rgba(140,230,255,${glow[tr]})`; g.lineWidth = 2; g.strokeRect(x + 2 + tr * 2, 12 + tr * 2, cw - 4 - tr * 4, BAR - tr * 4); } });
        for (let k = 0; k < 8; k++) { g.fillStyle = k < s.pul ? '#dcefff' : '#ffffff1a'; g.fillRect(x + 3 + k * (cw - 6) / 8, 12 + BAR + 3, Math.max(2, (cw - 6) / 8 - 2), 4); }
        g.fillStyle = off ? '#ffffff44' : '#eaf4ff'; g.fillText(s.skip ? 'SKIP' : s.gate, x + 3, 12 + BAR + 18);
        g.fillStyle = '#eaf4ffcc'; g.fillText((s.rat > 1 ? 'R' + s.rat : 'r') + ' ' + (s.slide ? 'S' : 's') + ' ' + (s.acc ? 'A' : 'a'), x + 3, 12 + BAR + 28);
        if (s.prob < 1) { g.fillStyle = '#ffd27a'; g.fillText(Math.round(s.prob * 100) + '%', x + cw - 26, 22); }
      });
      g.fillStyle = '#eaf4ff'; g.font = '10px "JetBrains Mono", monospace';
      g.fillText(`${m.params.order.choice} · ${L} stages${m.params.div2.choice !== 'OFF' ? ' · track 2 ÷' + m.params.div2.choice + ' ' + m.params.order2.choice : ''}`, 4, 9);
      glow = glow.map(v => v * 0.9);
    });
  };
  return { StrideMod, ORDERS, GATES };
})();
