// The listener against recordings whose contents are known: drums, bass and chords made here from sines and noise.
'use strict';
const test = require('node:test'), assert = require('node:assert');
globalThis.document = undefined;
const Listen = require('../src/listen.js');
const SR = 44100, hz = m => 440 * 2 ** ((m - 69) / 12);

function make({ bpm, bars, kick, snare, hat, bass, chords, swing = 0, fb = 0.1 }) {
  const six = 15 / bpm, x = new Float32Array(Math.ceil((bars * 16 * six + fb + 0.5) * SR)); let seed = 1; const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const add = (t, dur, f) => { const a = Math.round(t * SR); for (let i = 0; i < dur * SR && a + i < x.length; i++) x[a + i] += f(i / SR); };
  for (let s = 0; s < bars * 16; s++) {
    const t = fb + (s + (s % 2 ? swing / 2 : 0)) * six, q = s % 16;
    if (kick[q] === 'x') add(t, 0.12, u => 0.8 * Math.sin(2 * Math.PI * (50 * u + 4 * (1 - Math.exp(-u * 40)))) * Math.exp(-u * 28));
    if (snare[q] === 'x') add(t, 0.1, u => 0.35 * Math.sin(2 * Math.PI * 900 * u) * Math.exp(-u * 40));
    if (hat[q] === 'x') { let p = 0; add(t, 0.04, u => { const n = noise(), h = n - p; p = n; return 0.16 * h * Math.exp(-u * 90); }); }
    if (bass && q % 4 === 2) add(t, six * 1.8, u => 0.22 * Math.sin(2 * Math.PI * hz(bass[(s >> 4) % bass.length]) * u) * Math.min(1, u * 80));
    if (chords && q === 0) for (const m of chords[(s >> 4) % chords.length]) add(t, six * 16, u => 0.05 * Math.sin(2 * Math.PI * hz(m) * u) * Math.min(1, u * 5));
  }
  return { x, fb };
}

test('drums land on the right steps, and a loop reads as a loop', () => {
  const kick = 'x..x..x...x.....', snare = '....x.......x...', hat = 'x.x.x.x.x.x.x.xx';
  const { x, fb } = make({ bpm: 126, bars: 8, kick, snare, hat }), p = Listen.profile(x, SR, { bpm: 126, fb, pc: 0, minor: true, keyConf: 0 }), on = s => s.replace(/[X]/g, 'x').replace(/o/g, '.');
  assert.equal(on(p.steps.low), kick); assert.equal(on(p.steps.high), hat); assert.ok(snare.split('').every((c, i) => c !== 'x' || on(p.steps.mid)[i] === 'x'), p.steps.mid);
  assert.ok(p.change < 0.15, `change ${p.change}`); assert.ok(p.grid > 0.7, `grid ${p.grid}`); assert.ok(p.rolls < 0.1, `rolls ${p.rolls}`);
});

test('swing is measured', () => {
  const { x, fb } = make({ bpm: 96, bars: 8, kick: 'x.......x.......', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx', swing: 0.4 }), p = Listen.profile(x, SR, { bpm: 96, fb, pc: 0, minor: true, keyConf: 0 });
  assert.ok(Math.abs(p.swing - 0.4) < 0.12, `swing ${p.swing}`);
});

test('bass notes and chords are named', () => {
  const { x, fb } = make({ bpm: 100, bars: 8, kick: '................', snare: '................', hat: 'x...x...x...x...', bass: [33, 41], chords: [[57, 60, 64], [53, 57, 60]] }), p = Listen.profile(x, SR, { bpm: 100, fb, pc: 9, minor: true, keyConf: 0.8 });
  assert.match(p.bass[0], /A1/); assert.match(p.bass[1], /F2/); assert.equal(p.chords[0], 'Am'); assert.equal(p.chords[1], 'F');
});

test('a rhythm that never repeats scores high for change', () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, six = 15 / 160, x = new Float32Array(SR * 13);
  for (let i = 0; i < 128; i++) if (r() < 0.4) { const a = Math.round((0.1 + i * six) * SR); for (let k = 0; k < SR * 0.07; k++) x[a + k] += 0.8 * Math.sin(2 * Math.PI * 60 * k / SR) * Math.exp(-k / SR * 45); }
  assert.ok(Listen.profile(x, SR, { bpm: 160, fb: 0.1, pc: 0, minor: true, keyConf: 0 }).change > 0.45);
});
