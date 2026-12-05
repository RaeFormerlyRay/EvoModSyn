// tumbler.js — daily-run module (2026-12-05): Tumbler, an eight-step "bit counter" melody sequencer, in the spirit of
// the Otter Mods OTTeR reviewed in Sound On Sound (a slider sequencer whose steps are picked by three clock-divided bit
// counters). Eight sliders hold scale degrees. Instead of walking 1-2-3...8, the step number is built from three bits,
// and each bit flips at its own clock division (Bit A every A clocks, Bit B every B, Bit C every C). With 1, 2 and 4 it
// plays straight through; any other setting tumbles the same eight notes into a new order that still repeats, so a
// melody keeps its notes but finds new shapes. NOTE plays the full line, HALF plays it squeezed into half the range
// (a calmer counter-line from the same sliders). Inhibit holds the current step, Transpose shifts by an incoming note.
// The line follows the song's chords and the octave stays in the middle: no high, fast, repeating squeals.
'use strict';
const Tumbler = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const pct = v => Math.round(v * 100) + '%';
  const RATES = ['1/4', '1/8', '1/16'], STEPS = { '1/4': 4, '1/8': 2, '1/16': 1 };
  const DIVS = [1, 2, 3, 4, 5, 6, 7, 8];
  const DEGS = 15; // a slider spans scale degrees 0..14 (two octaves and a bit)

  function TumblerMod(id) {
    const m = new M(id, { name: 'Tumbler', sub: 'bit-counter melodies · 3 dividers', width: 400, stripe: '#e0a96d', family: 'seq' });
    const DEF = [0, 4, 2, 7, 5, 3, 9, 4];
    for (let k = 1; k <= 8; k++) m.p('s' + k, { label: 'Step ' + k, steps: Array.from({ length: DEGS }, (_, i) => i), def: DEF[k - 1] / (DEGS - 1), small: true, fmt: v => '°' + (v + 1) });
    m.p('diva', { label: 'Bit A', steps: DIVS, def: 0, small: true, fmt: v => '÷' + v });
    m.p('divb', { label: 'Bit B', steps: DIVS, def: 2 / 7, small: true, fmt: v => '÷' + v });
    m.p('divc', { label: 'Bit C', steps: DIVS, def: 4 / 7, small: true, fmt: v => '÷' + v });
    m.p('rate', { label: 'Rate', steps: RATES, def: 0.5, small: true });
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('follow', { label: 'Harmony', steps: ['SONG', 'OWN'], def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4], def: 0.5, small: true });
    m.p('gate', { label: 'Gate', min: 0.1, max: 1, def: 0.5, fmt: pct, small: true });
    m.p('prob', { label: 'Chance', def: 1, fmt: pct, small: true });
    m.n = -1; m.cur = 0; m.bits = [0, 0, 0]; m.tr = 0; m.held = false; m.pos = -1;
    // which step plays on clock count n: three bits, each flipping every div clocks
    m.addr = function (n) {
      const d = ['diva', 'divb', 'divc'].map(k => this.params[k].choice), b = d.map(x => Math.floor(n / x) & 1);
      return { step: b[0] | (b[1] << 1) | (b[2] << 2), bits: b };
    };
    m.noteFor = function (k, step, half) {
      let deg = this.params['s' + (k + 1)].choice;
      if (half) deg = Math.round(deg / 2);
      if (this.params.follow.choice === 'SONG' && E.harmony.length) deg += E.chordAt(step);
      const base = 12 * (this.params.oct.choice + 1) + this.v('root');
      return base + DSP.degreeToSemi(this.params.scale.choice, deg) + this.tr;
    };
    m.fire = function (t, step, dur) {
      if (!this.held) this.n++;
      const a = this.addr(Math.max(0, this.n)); this.cur = a.step; this.bits = a.bits;
      E.at(t, () => this.ui?.hit?.(a.step));
      if (Math.random() > this.v('prob')) return;
      const g = Math.max(0.04, dur * this.v('gate')), vel = a.step === 0 ? 0.88 : 0.66 + Math.random() * 0.14;
      this.emit('NOTE', { kind: 'note', time: t, midi: this.noteFor(a.step, step, false), dur: g, vel, acc: a.step === 0 });
      this.emit('HALF', { kind: 'note', time: t, midi: this.noteFor(a.step, step, true) - 12, dur: g * 1.6, vel: vel * 0.9 });
      this.emit('GATE', { kind: 'trig', time: t, vel });
    };
    m.inEvent('CLK', function (e) {
      const step = e.step ?? (this.pos + 1); this.pos = step;
      if (E.findCable(this.id, 'ADV')) return;
      const s = STEPS[this.params.rate.choice] || 2, sd = e.dur || E.sixteenth();
      if (((step % s) + s) % s === 0) this.fire(e.time, step, sd * s);
    }, 'clock in (16ths)');
    m.inEvent('ADV', function (e) { this.fire(e.time, Math.max(0, this.pos), E.sixteenth() * 2); }, 'step from a trigger instead of the clock');
    m.inEvent('RST', function () { this.n = -1; }, 'start the counters over');
    m.inEvent('INH', function () { this.held = !this.held; }, 'inhibit: hold the current step (toggle)');
    m.inEvent('TR', function (e) { if (e.kind === 'note') this.tr = clamp(e.midi - 60, -12, 12); }, 'transpose: a note above or below middle C shifts the line');
    m.outEvent('NOTE', 'the melody'); m.outEvent('HALF', 'the same line in half the range, an octave down: a counter-line');
    m.outEvent('GATE', 'a trigger on every note');
    // fresh melody: a contour that starts on the root, moves mostly by steps and leaps once or twice
    m.newLine = function (span = 9) {
      const out = [0]; let d = 0;
      for (let k = 1; k < 8; k++) { d += Math.random() < 0.25 ? (Math.random() < 0.5 ? -3 : 4) : Math.floor(Math.random() * 5) - 2; d = clamp(d, 0, span); out.push(d); }
      return out;
    };
    m.layout = [{ custom: 'tumbler' }, { k: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 'diva', 'divb', 'divc', 'rate', 'root', 'scale', 'follow', 'oct', 'gate', 'prob'], cls: 'kgrid grid8' }];
    return m;
  }
  Mods.TYPES.Tumbler = { label: 'Tumbler bit-counter sequencer', desc: 'eight-step melody sequencer whose step is chosen by three clock-divided bits (Bit A, B, C dividers 1-8: 1/2/4 plays straight through, anything else tumbles the same eight notes into a new repeating order); sliders s1-s8 are scale degrees; Rate, Root, Scale, Harmony (follows the song chords), Octave, Gate, Chance; NOTE out plus HALF (same line in half the range, an octave down) and GATE; CLK, ADV, RST, INH (hold step), TR (transpose) in', prefix: 'tumbler', make: id => TumblerMod(id) };

  // panel: the eight sliders as bars you can drag, the playing step lit, and the three bit lamps underneath
  UI.customs.tumbler = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, lit = -1, lt = 0, drag = null;
    m.ui = Object.assign(m.ui || {}, { hit: s => { lit = s; lt = performance.now(); } });
    const col = ev => { const r = c.getBoundingClientRect(), k = Math.floor((ev.clientX - r.left - 4) / ((r.width - 8) / 8)); return k >= 0 && k < 8 ? { k, r } : null; };
    const set = ev => { const h = col(ev); if (!h) return; const y = clamp(1 - (ev.clientY - h.r.top - 4) / (h.r.height - 22)); m.params['s' + (h.k + 1)].setNorm(Math.round(y * (DEGS - 1)) / (DEGS - 1)); };
    c.addEventListener('pointerdown', ev => { drag = true; c.setPointerCapture?.(ev.pointerId); set(ev); ev.preventDefault(); });
    c.addEventListener('pointermove', ev => { if (drag) set(ev); });
    c.addEventListener('pointerup', () => { drag = null; }); c.addEventListener('pointercancel', () => { drag = null; });
    c.style.cursor = 'ns-resize'; c.title = 'drag a bar up or down to set that step\'s note';
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 96);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const bw = (w - 8) / 8, top = 4, bh = H - 26, fresh = performance.now() - lt < 400;
      for (let k = 0; k < 8; k++) {
        const v = m.params['s' + (k + 1)].choice / (DEGS - 1), x = 4 + k * bw;
        g.fillStyle = '#e0a96d18'; g.fillRect(x + 2, top, bw - 4, bh);
        g.fillStyle = k === lit && fresh ? '#fff1dc' : k === m.cur ? '#f2c38f' : '#e0a96d99';
        const hh = Math.max(2, v * bh); g.fillRect(x + 2, top + bh - hh, bw - 4, hh);
      }
      // the three bit lamps and their dividers
      g.font = '9px "JetBrains Mono", monospace';
      ['A', 'B', 'C'].forEach((n, i) => { const x = 6 + i * 58; g.fillStyle = m.bits[i] ? '#ffcf8a' : '#ffcf8a30'; g.beginPath(); g.arc(x + 4, H - 9, 4, 0, Math.PI * 2); g.fill(); g.fillStyle = '#f5e6d2'; g.fillText(`${n}÷${m.params['div' + n.toLowerCase()].choice}`, x + 11, H - 5); });
      const txt = `${m.held ? 'HOLD · ' : ''}step ${m.cur + 1}${m.tr ? ` · ${m.tr > 0 ? '+' : ''}${m.tr}st` : ''}`;
      g.fillStyle = '#f5e6d2'; g.fillText(txt, w - 6 - g.measureText(txt).width, H - 5);
    });
  };
  return { TumblerMod, RATES };
})();

// Freeze all (2026-12-05 feature): one button that suspends the moment. Every module that can hold its sound does so:
// Grains freezes, Cipher holds its vowel, Glacier stops regrabbing, Spools stops refreshing. Press again to let go.
const FreezeAll = (() => {
  const E = Engine;
  const TARGETS = { Grains: ['freeze', 'ON', 'OFF'], Cipher: ['hold', 'ON', 'OFF'], Glacier: ['auto', 'HOLD', null], Spools: ['refresh', 0, null] };
  let saved = null;
  // the knob moves to freeze (or release) everything, as {mod, key, val} with val a choice or a normalised number
  const plan = on => {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id], t = TARGETS[m?.kind]; if (!t || !m.params[t[0]]) continue;
      const p = m.params[t[0]];
      if (on) { saved = saved || {}; saved[id] = p.n; out.push({ mod: id, key: t[0], val: t[1] }); }
      else if (saved && id in saved) out.push({ mod: id, key: t[0], val: t[2] ?? saved[id] });
    }
    if (!on) saved = null;
    return out;
  };
  const isOn = () => !!saved;
  const setVal = (m, key, val) => { const p = m.params[key]; if (typeof val === 'number') p.setNorm(val); else if (p.steps) { const i = p.steps.map(String).indexOf(String(val)); if (i >= 0) p.setNorm(p.steps.length > 1 ? i / (p.steps.length - 1) : 0); } };
  const toggle = () => { const on = !isOn(), list = plan(on); list.forEach(a => setVal(E.mods[a.mod], a.key, a.val)); btn && (btn.classList.toggle('on', on), btn.textContent = on ? '❄ Frozen' : '❄ Freeze all'); return list.length; };
  let btn = null;
  const mount = () => {
    const ref = document.getElementById('resetknobs'); if (!ref || document.getElementById('freezeall')) return;
    btn = document.createElement('button'); btn.className = 'btn'; btn.id = 'freezeall'; btn.type = 'button'; btn.textContent = '❄ Freeze all';
    btn.title = 'Hold the moment: Grains freezes, Cipher holds its vowel, Glacier and Spools stop re-recording. Press again to let go.';
    btn.onclick = () => { if (!toggle()) UI.flashMsg?.('Nothing to freeze yet: add Grains, Cipher, Glacier or Spools'); };
    ref.before(btn);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  return { plan, isOn, toggle, sync: on => btn && (btn.classList.toggle('on', on), btn.textContent = on ? '❄ Frozen' : '❄ Freeze all') };
})();
