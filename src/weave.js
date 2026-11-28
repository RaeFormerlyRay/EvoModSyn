// weave.js — daily-run module (2026-11-28): Weave, a dual arpeggiator inspired by the Trilling Synth DARP. Two
// arpeggiators share one chord (the song's chord when it follows the song, or its own root, scale and chord), and
// each has its own pattern, rate, floor note, range, gate and chance. Each arp has a NOTE output, a GATE trigger on
// every step and a WRAP trigger when its pattern comes back to the start, and can step from the clock or from its
// own ADV trigger. Rates stop at 1/16 and the floor stays in the middle of the keyboard on purpose: fast, high
// arpeggios that never change are exactly the grating sound to avoid.
'use strict';
const Weave = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const pct = v => Math.round(v * 100) + '%';
  const CHORDS = { TRIAD: [0, 2, 4], '7TH': [0, 2, 4, 6], SUS2: [0, 1, 4], SUS4: [0, 3, 4], ADD9: [0, 2, 4, 8], POWER: [0, 4], OPEN: [0, 4, 9] };
  const MODES = ['UP', 'DOWN', 'UPDN', 'CONVERGE', 'RANDOM', 'WALK'];
  const RATES = ['1/4', '1/8', '1/8T', '1/16'];
  // the order an arp walks through n notes; one full pass = one cycle (WRAP fires at its start)
  function order(mode, n) {
    const up = Array.from({ length: n }, (_, i) => i);
    if (mode === 'DOWN') return up.slice().reverse();
    if (mode === 'UPDN') return n < 3 ? up : [...up, ...up.slice(1, -1).reverse()];
    if (mode === 'CONVERGE') { const o = []; for (let lo = 0, hi = n - 1; lo <= hi; lo++, hi--) { o.push(lo); if (hi !== lo) o.push(hi); } return o; }
    return up; // RANDOM and WALK pick as they go
  }

  function WeaveMod(id) {
    const m = new M(id, { name: 'Weave', sub: 'dual arpeggiator · one chord, two patterns', width: 440, stripe: '#d9a441', family: 'seq' });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('chord', { label: 'Chord', steps: Object.keys(CHORDS), def: 0, small: true });
    m.p('follow', { label: 'Harmony', steps: ['SONG', 'OWN'], def: 0, small: true });
    for (const k of ['a', 'b']) {
      const N = k.toUpperCase();
      m.p('mode' + k, { label: 'Mode ' + N, steps: MODES, def: k === 'a' ? 0 : 2 / (MODES.length - 1) });
      m.p('rate' + k, { label: 'Rate ' + N, steps: RATES, def: k === 'a' ? 1 / 3 : 0 });
      m.p('floor' + k, { label: 'Floor ' + N, steps: [2, 3, 4], def: k === 'a' ? 0.5 : 1 });
      m.p('range' + k, { label: 'Range ' + N, steps: [1, 2, 3], def: k === 'a' ? 0.5 : 0 });
      m.p('gate' + k, { label: 'Gate ' + N, min: 0.1, max: 1, def: k === 'a' ? 0.45 : 0.7, fmt: pct, small: true });
      m.p('prob' + k, { label: 'Chance ' + N, def: k === 'a' ? 1 : 0.85, fmt: pct, small: true });
    }
    m.prog = [0]; m.pos = -1; m.chordName = '';
    m.arps = { a: { i: -1, last: null, step: 0, notes: [] }, b: { i: -1, last: null, step: 0, notes: [] } };
    m.degreeAt = function (step) {
      if (this.params.follow.choice === 'SONG' && E.harmony.length) return E.chordAt(step);
      const bar = Math.floor(step / 16); return this.prog[((bar % this.prog.length) + this.prog.length) % this.prog.length] || 0;
    };
    // the notes an arp can play: the chord tones from its floor up through its range, low to high
    m.ladder = function (k, deg) {
      const sc = this.params.scale.choice, iv = CHORDS[this.params.chord.choice] || CHORDS.TRIAD;
      const base = 12 * (this.params['floor' + k].choice + 1) + this.v('root'), out = [];
      for (let o = 0; o < this.params['range' + k].choice; o++) for (const d of iv) out.push(base + 12 * o + DSP.degreeToSemi(sc, deg + d));
      return [...new Set(out)].sort((x, y) => x - y);
    };
    // play the next note of arp k at time t
    m.fire = function (k, t, step, dur) {
      const A = this.arps[k], deg = this.degreeAt(step), notes = this.ladder(k, deg), n = notes.length, mode = this.params['mode' + k].choice;
      A.notes = notes;
      let ix, wrap = false;
      if (mode === 'RANDOM') { ix = Math.floor(Math.random() * n); A.i++; wrap = A.i % n === 0; }
      else if (mode === 'WALK') { const prev = A.last ?? Math.floor(n / 2); const st = Math.random() < 0.5 ? -1 : 1; ix = prev + st; if (ix < 0 || ix > n - 1) ix = clamp(prev - st, 0, n - 1); A.i++; wrap = A.i % n === 0; }
      else { const o = order(mode, n); A.i = (A.i + 1) % o.length; ix = o[A.i]; wrap = A.i === 0; }
      A.last = ix;
      this.chordName = Theory.chordName ? Theory.chordName(this.params.scale.choice, deg) : String(deg);
      if (wrap) this.emit('WRAP' + (k === 'a' ? 1 : 2), { kind: 'trig', time: t, vel: 1 });
      if (Math.random() > this.v('prob' + k)) return;
      const vel = ix === 0 ? 0.9 : 0.68 + Math.random() * 0.12;
      this.emit('NOTE' + (k === 'a' ? 1 : 2), { kind: 'note', time: t, midi: notes[ix], dur: Math.max(0.04, dur * this.v('gate' + k)), vel, acc: ix === 0 });
      this.emit('GATE' + (k === 'a' ? 1 : 2), { kind: 'trig', time: t, vel });
      E.at(t, () => this.ui?.hit?.(k, ix));
    };
    const STEPS = { '1/4': 4, '1/8': 2, '1/16': 1 };
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      const t = e.time, sd = e.dur || E.sixteenth();
      for (const k of ['a', 'b']) {
        if (E.findCable(this.id, 'ADV' + (k === 'a' ? 1 : 2))) continue; // this arp steps from its own trigger
        const r = this.params['rate' + k].choice;
        if (r === '1/8T') { if (step % 4 === 0) for (let j = 0; j < 3; j++) this.fire(k, t + j * sd * 4 / 3, step, sd * 4 / 3); }
        else if (step % STEPS[r] === 0) this.fire(k, t, step, sd * STEPS[r]);
      }
    }, 'clock in (16ths)');
    m.inEvent('RST', function () { this.arps.a.i = this.arps.b.i = -1; this.arps.a.last = this.arps.b.last = null; }, 'restart both patterns');
    m.inEvent('ADV1', function (e) { this.fire('a', e.time, Math.max(0, this.pos), E.sixteenth() * 2); }, 'step arp A from a trigger instead of the clock');
    m.inEvent('ADV2', function (e) { this.fire('b', e.time, Math.max(0, this.pos), E.sixteenth() * 2); }, 'step arp B from a trigger instead of the clock');
    m.outEvent('NOTE1', 'arp A notes'); m.outEvent('NOTE2', 'arp B notes');
    m.outEvent('GATE1', 'a trigger on every arp A note'); m.outEvent('GATE2', 'a trigger on every arp B note');
    m.outEvent('WRAP1', 'a trigger each time arp A starts its pattern again'); m.outEvent('WRAP2', 'a trigger each time arp B starts its pattern again');
    m.getData = function () { return { prog: this.prog }; };
    m.setData = function (d) { if (Array.isArray(d?.prog)) this.prog = d.prog.slice(); };
    m.layout = [{ custom: 'weave' }, { k: ['root', 'scale', 'chord', 'follow', 'modea', 'ratea', 'floora', 'rangea', 'gatea', 'proba', 'modeb', 'rateb', 'floorb', 'rangeb', 'gateb', 'probb'], cls: 'kgrid' }];
    return m;
  }
  Mods.TYPES.Weave = { label: 'Weave dual arpeggiator', desc: 'two arpeggiators on one chord (follows the song or its own root/scale/chord: TRIAD 7TH SUS2 SUS4 ADD9 POWER OPEN); each arp has Mode (UP DOWN UPDN CONVERGE RANDOM WALK), Rate (1/4 1/8 1/8T 1/16), Floor octave, Range, Gate, Chance; CLK and RST in, ADV1/ADV2 step an arp from a trigger; NOTE1/NOTE2 to voices, GATE1/2 and WRAP1/2 triggers', prefix: 'weave', make: id => WeaveMod(id) };

  // panel: two note ladders (A amber, B teal), the note each arp just played lit, the chord on the LCD
  UI.customs.weave = (m, el) => {
    const c = UI.h('canvas', 'scr'), lcd = UI.h('div', 'lcd'); el.append(c, lcd);
    let cx = null; const lit = { a: { ix: -1, t: 0 }, b: { ix: -1, t: 0 } };
    m.ui = Object.assign(m.ui || {}, { hit: (k, ix) => { lit[k] = { ix, t: performance.now() }; } });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 64);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      [['a', '#ffc35c', 4], ['b', '#6fe0d0', H / 2 + 2]].forEach(([k, col, y0]) => {
        const notes = m.arps[k].notes.length ? m.arps[k].notes : m.ladder(k, 0), n = notes.length, cw = (w - 8) / Math.max(1, n), rh = H / 2 - 6;
        notes.forEach((note, i) => {
          const age = (performance.now() - lit[k].t) / 300, on = i === lit[k].ix && age < 1;
          const hgt = rh * (0.35 + 0.65 * (note - notes[0]) / Math.max(1, notes[n - 1] - notes[0]));
          g.fillStyle = on ? col : col + '40'; g.fillRect(4 + i * cw + 1, y0 + rh - hgt, cw - 2, hgt);
        });
      });
      lcd.textContent = `A ${m.params.modea.choice} ${m.params.ratea.choice} · B ${m.params.modeb.choice} ${m.params.rateb.choice} · ${m.chordName || m.params.chord.choice}`;
    });
  };
  return { WeaveMod, MODES, RATES, CHORDS };
})();
