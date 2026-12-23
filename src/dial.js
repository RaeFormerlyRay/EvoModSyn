// dial.js — daily-run module (2026-12-19): Dial, a chord clock.
// Inspired by Elektrofon's KLANG (a four-voice chord sequencer drawn as a clock face; DivKid video, Dec 2026) and
// wishlist #19 (chord / harmony sequencer). Dial holds a progression of up to eight chords. Each chord is a scale
// degree and a shape (triad, seventh, sus2, sus4, add9, sixth), voiced on four voices and voice-led to the last chord.
// The panel is a clock face: twelve notes around the rim, four coloured hands pointing at the chord's notes (longer hand,
// higher octave), and the progression along the bottom. It steps every 1, 2 or 4 bars (or on ADV), forwards, backwards,
// ping-pong or at random. In LEAD mode it also sets the rack's harmony, so every sequencer and chord player that follows
// the song follows Dial instead (only while no AI song is running, so the two never fight). No audio, events only.
'use strict';
const Dial = (() => {
  const E = Engine, { clamp } = DSP, M = E.Module;
  const SHAPES = { TRIAD: [0, 2, 4, 7], '7TH': [0, 2, 4, 6], SUS2: [0, 1, 4, 7], SUS4: [0, 3, 4, 7], ADD9: [0, 2, 4, 8], '6TH': [0, 2, 4, 5] };
  const SHAPE_NAMES = Object.keys(SHAPES);
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const HANDS = ['#ffb46a', '#7fd3c4', '#c9a2ff', '#f3e38a'];

  function DialMod(id) {
    const m = new M(id, { name: 'Dial', sub: 'chord clock · four voices · progression', width: 440, stripe: '#e0b07a', family: 'seq' });
    m.prog = [{ deg: 0, shape: 'TRIAD' }, { deg: 5, shape: 'TRIAD' }, { deg: 3, shape: 'TRIAD' }, { deg: 4, shape: 'SUS4' }, { deg: 0, shape: '7TH' }, { deg: 3, shape: 'ADD9' }, { deg: 4, shape: 'TRIAD' }, { deg: 0, shape: 'TRIAD' }];
    m.cur = 0; m.dirSign = 1; m.notes = []; m.prev = null; m.pos = -1; m.lastStep = 0;
    const len = () => m.params.len.choice;
    // the four notes of chord i, voice-led toward the last chord when Lead is on
    m.voice = function (i) {
      const c = this.prog[i] || this.prog[0], sc = this.params.scale.choice, base = 12 * (this.params.oct.choice + 1) + this.v('root');
      const tr = this.params.trans ? Number(this.params.trans.choice) : 0, raw = SHAPES[c.shape].map(k => base + DSP.degreeToSemi(sc, c.deg + tr + k));
      if (this.params.lead.choice !== 'ON' || !this.prev) return raw;
      // try the inversions (lowest note up an octave, one by one) and both octaves; keep the one that moves least
      let best = raw, bd = 1e9;
      for (let inv = 0; inv < 4; inv++) for (const o of [-12, 0]) {
        const v = raw.map((n, k) => n + (k < inv ? 12 : 0) + o).sort((a, b) => a - b);
        if (v[0] < base - 7 || v[3] > base + 26) continue;
        const d = v.reduce((s, n, k) => s + Math.abs(n - this.prev[k]), 0); if (d < bd) { bd = d; best = v; }
      }
      return best;
    };
    m.setProg = function (arr) { (arr || []).slice(0, 8).forEach((c, i) => { this.prog[i] = { deg: clamp(Math.round(c.deg ?? 0), -3, 13), shape: SHAPES[c.shape] ? c.shape : 'TRIAD' }; }); if (arr?.length) this.params.len.setNorm((clamp(arr.length, 1, 8) - 1) / 7); this.syncEdit(); this.ui?.redraw?.(); };
    // show the edited slot's chord on the Degree and Shape knobs (the knobs write back the same values, so this is safe)
    m.syncEdit = function () { const c = this.prog[(this.params.slot?.choice || 1) - 1]; if (!c || !this.params.deg || !this.params.shape) return; this.params.deg.setNorm((((c.deg % 7) + 7) % 7) / 6); this.params.shape.setNorm(SHAPE_NAMES.indexOf(c.shape) / (SHAPE_NAMES.length - 1)); };
    m.getData = () => ({ prog: m.prog.map(c => ({ ...c })), cur: m.cur });
    m.setData = d => { if (d?.prog) m.setProg(d.prog); if (d?.cur != null) m.cur = d.cur; };
    const lead = () => m.params.mode.choice === 'LEAD' && !(typeof Song !== 'undefined' && Song.on);
    m.play = function (t, step) {
      const notes = this.voice(this.cur); this.prev = notes.slice().sort((a, b) => a - b); this.notes = this.prev;
      const bars = { '1 BAR': 1, '2 BARS': 2, '4 BARS': 4, ADV: 2 }[this.params.every.choice] || 1, dur = E.sixteenth() * 16 * bars * this.v('gate');
      this.prev.forEach((n, k) => { this.emit('NOTE', { kind: 'note', time: t + k * 0.004, midi: n, dur, vel: 0.7 - k * 0.03 }); this.emit('N' + (k + 1), { kind: 'note', time: t, midi: n, dur, vel: 0.72 }); });
      const c = this.prog[this.cur]; this.emit('ROOT', { kind: 'note', time: t, midi: 12 * this.params.oct.choice + this.v('root') + DSP.degreeToSemi(this.params.scale.choice, c.deg + Number(this.params.trans.choice)), dur, vel: 0.75 });
      this.emit('STEP', { kind: 'trig', time: t, vel: 1 });
      if (lead()) E.setHarmony(step ?? E.step, [this.prog[this.cur].deg + Number(this.params.trans.choice)], 999);
      E.at(t, () => this.ui?.flash?.());
    };
    m.advance = function () {
      const n = len(), d = this.params.dir.choice;
      if (d === 'RANDOM') { let k = Math.floor(Math.random() * n); if (n > 1 && k === this.cur) k = (k + 1) % n; this.cur = k; }
      else if (d === 'PING') { if (n < 2) this.cur = 0; else { if (this.cur + this.dirSign >= n || this.cur + this.dirSign < 0) this.dirSign *= -1; this.cur += this.dirSign; } }
      else this.cur = ((this.cur + (d === 'REV' ? -1 : 1)) % n + n) % n;
    };
    m.p('root', { label: 'Root', steps: DSP.NOTE_NAMES, def: 0, small: true });
    m.p('scale', { label: 'Scale', steps: DSP.SCALE_NAMES, def: 0, small: true });
    m.p('oct', { label: 'Octave', steps: [2, 3, 4, 5], def: 1 / 3, small: true });
    m.p('len', { label: 'Chords', steps: [1, 2, 3, 4, 5, 6, 7, 8], def: 3 / 7 });
    m.p('every', { label: 'Every', steps: ['1 BAR', '2 BARS', '4 BARS', 'ADV'], def: 0 });
    m.p('dir', { label: 'Direction', steps: ['FWD', 'REV', 'PING', 'RANDOM'], def: 0 });
    m.p('trans', { label: 'Transpose', steps: ['-7', '-6', '-5', '-4', '-3', '-2', '-1', '0', '+1', '+2', '+3', '+4', '+5', '+6', '+7'], def: 0.5, small: true });
    m.p('mode', { label: 'Harmony', steps: ['LEAD', 'OWN'], def: 0, small: true });
    m.p('lead', { label: 'Voice lead', steps: ['ON', 'OFF'], def: 0, small: true });
    m.p('gate', { label: 'Gate', min: 0.2, max: 1, def: 0.95, fmt: v => Math.round(v * 100) + '%', small: true });
    // edit one chord of the progression: Slot picks it, Degree and Shape set it
    m.p('slot', { label: 'Edit slot', steps: [1, 2, 3, 4, 5, 6, 7, 8], def: 0, small: true, apply: () => m.syncEdit() });
    m.p('deg', { label: 'Degree', steps: ROMAN, def: 0, small: true, apply: v => { const s = m.params.slot?.choice; if (s) m.prog[s - 1].deg = v; m.ui?.redraw?.(); } });
    m.p('shape', { label: 'Shape', steps: SHAPE_NAMES, def: 0, small: true, apply: (v, p) => { const s = m.params.slot?.choice; if (s) m.prog[s - 1].shape = p.choice; m.ui?.redraw?.(); } });
    m.inEvent('CLK', function (e) {
      this.pos = e.step ?? (this.pos + 1); const ev = this.params.every.choice; if (ev === 'ADV') return;
      const bars = { '1 BAR': 1, '2 BARS': 2, '4 BARS': 4 }[ev], per = 16 * bars;
      if (((this.pos % per) + per) % per !== 0) return;
      if (this.started) this.advance(); this.started = true; this.play(e.time, e.step);
    }, 'clock in (16ths): moves to the next chord every 1, 2 or 4 bars');
    m.inEvent('ADV', function (e) { this.advance(); this.started = true; this.play(e.time ?? E.ctx.currentTime, E.step); }, 'trigger: the next chord now');
    m.inEvent('RST', function () { this.cur = 0; this.dirSign = 1; this.started = false; }, 'reset to the first chord');
    m.outEvent('NOTE', 'all four notes of each chord (for a chord instrument)');
    for (let i = 1; i <= 4; i++) m.outEvent('N' + i, 'voice ' + i + ' (low to high), one note per chord');
    m.outEvent('ROOT', 'the chord\'s lowest note an octave down (for a bass)');
    m.outEvent('STEP', 'a trigger on every chord change');
    m.chordLabel = i => { const c = m.prog[i]; return Theory.chordName(m.params.scale.choice, c.deg) + (c.shape === 'TRIAD' ? '' : ' ' + c.shape.toLowerCase()); };
    m.layout = [{ custom: 'dial' }, { k: ['len', 'every', 'dir', 'root', 'scale', 'oct', 'trans', 'mode', 'lead', 'gate', 'slot', 'deg', 'shape'], cls: 'kgrid seven' }];
    return m;
  }
  Mods.TYPES.Dial = { label: 'Dial chord clock', desc: 'a chord sequencer drawn as a clock: up to eight chords (Chords), each a scale Degree and a Shape (TRIAD, 7TH, SUS2, SUS4, ADD9, 6TH) in Root and Scale, voiced on four voices and voice-led (Voice lead). Steps Every 1, 2 or 4 bars, or on ADV; Direction FWD, REV, PING or RANDOM. Transpose shifts the whole progression by -7 to +7 scale degrees (patch an LFO, Climb or Stride into @trans to modulate the harmony). Harmony LEAD sets the rack\'s chords so sequencers and Comper follow Dial (when no AI song is running). Edit slot + Degree + Shape change one chord. Outs: NOTE (all four notes), N1-N4 (one voice each), ROOT (bass note), STEP. Ins: CLK, ADV, RST', prefix: 'dial', make: id => DialMod(id) };

  // panel: the clock face (twelve notes, four hands) and the progression strip
  UI.customs.dial = (m, el) => {
    const c = UI.h('canvas', 'scr'); el.append(c);
    let cx = null, glow = 0;
    m.ui = Object.assign(m.ui || {}, { flash: () => { glow = 1; }, redraw: () => {} });
    UI.anim(() => {
      if (!cx) cx = UI.fitCanvas(c, 126);
      const { g, w, h: H } = cx; g.clearRect(0, 0, w, H);
      const R = 44, ox = 60, oy = 62, notes = m.notes.length ? m.notes : m.voice(m.cur);
      g.strokeStyle = `rgba(224,176,122,${0.35 + glow * 0.4})`; g.lineWidth = 1.2; g.beginPath(); g.arc(ox, oy, R, 0, Math.PI * 2); g.stroke();
      g.font = '9px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const pcs = new Set(notes.map(n => ((n % 12) + 12) % 12));
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 - Math.PI / 2, on = pcs.has(k); g.fillStyle = on ? '#fbe8d2' : '#fbe8d255'; g.fillText(DSP.NOTE_NAMES[k], ox + Math.cos(a) * (R + 9), oy + Math.sin(a) * (R + 9)); }
      const lo = Math.min(...notes);
      notes.slice().sort((a, b) => a - b).forEach((n, k) => {
        const a = (((n % 12) + 12) % 12) / 12 * Math.PI * 2 - Math.PI / 2, len = clamp(16 + (n - lo) * 1.2, 14, R - 4);
        g.strokeStyle = HANDS[k]; g.lineWidth = 3 - k * 0.4; g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + Math.cos(a) * len, oy + Math.sin(a) * len); g.stroke();
      });
      g.fillStyle = '#e0b07a'; g.beginPath(); g.arc(ox, oy, 3, 0, Math.PI * 2); g.fill();
      // progression strip
      const n = m.params.len.choice, x0 = 124, cw = (w - x0 - 4) / 4, rh = 24;
      g.textAlign = 'left';
      for (let i = 0; i < 8; i++) {
        const x = x0 + (i % 4) * cw, y = 14 + Math.floor(i / 4) * (rh + 6), act = i < n, cur = i === m.cur, ed = i === m.params.slot.choice - 1;
        g.fillStyle = cur ? `rgba(224,176,122,${0.45 + glow * 0.4})` : act ? '#ffffff14' : '#ffffff06'; g.fillRect(x + 1, y, cw - 3, rh);
        if (ed) { g.strokeStyle = '#fbe8d288'; g.lineWidth = 1; g.strokeRect(x + 1.5, y + 0.5, cw - 4, rh - 1); }
        g.fillStyle = act ? '#fbe8d2' : '#fbe8d244'; g.font = '10px "JetBrains Mono", monospace'; g.fillText(m.chordLabel(i), x + 5, y + 9);
        g.font = '8px "JetBrains Mono", monospace'; g.fillStyle = act ? '#fbe8d288' : '#fbe8d222'; g.fillText(String(i + 1), x + 5, y + 19);
      }
      g.font = '9px "JetBrains Mono", monospace'; g.fillStyle = '#fbe8d299';
      g.fillText(`${m.params.every.choice.toLowerCase()} · ${m.params.dir.choice.toLowerCase()} · ${m.params.mode.choice === 'LEAD' ? ((typeof Song !== 'undefined' && Song.on) ? 'song leads' : 'leads the rack') : 'own'}`, x0 + 1, H - 8);
      glow *= 0.9;
    });
  };
  return { DialMod, SHAPES, SHAPE_NAMES };
})();
