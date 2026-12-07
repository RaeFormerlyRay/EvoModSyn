// Runs the rack's gen~ code offline (through tests/gensim.js) with a small
// patch and MIDI, and checks that the modules actually make sound.
//   node --test ableton/tests/rack.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { execFileSync } = require('child_process');
const { compile } = require('./gensim');

const ROOT = path.join(__dirname, '..');
const code = execFileSync('python3', ['-c', 'import build; print(build.gen_code())'], { cwd: ROOT }).toString();
const cat = JSON.parse(execFileSync('python3', ['-c', 'import build, json; print(json.dumps(build.ui_catalog()))'], { cwd: ROOT }).toString());

function makeRack(sr) {
  const k = compile(code, { sr: sr || 48000, buffers: { ctl: 4096, mon: 512 } });
  const ctl = k.buffers.ctl.ch[0];
  const mods = {};
  cat.modules.forEach(m => { mods[m.id] = m; });
  const R = {
    k, ctl, sr: k.sr, fifo: 0, phase: 0, bpm: 120, running: false,
    slot(id, i) { return mods[id].base + (i || 0); },
    add(id, i) {
      const s = R.slot(id, i);
      ctl[cat.ACT + s] = 1;
      mods[id].knobs.forEach((kn, j) => { ctl[s * cat.NP + j] = kn.def; });
      return s;
    },
    knob(s, key, v) {
      const m = cat.modules.find(mm => s >= mm.base && s < mm.base + mm.count);
      const j = m.knobs.findIndex(kn => kn.key === key);
      assert.ok(j >= 0, key);
      ctl[s * cat.NP + j] = v;
    },
    cable(src, out, dst, inp) { ctl[cat.CAB + dst * cat.NI + inp] = src * cat.NO + out + 1; },
    midi(port, bytes) { bytes.forEach(b => { ctl[2400 + R.fifo] = (port * 256 + b + 1) / 4096; R.fifo = (R.fifo + 1) % 1024; ctl[2398] = (R.fifo === 0 ? 1024 : R.fifo) / 4096; }); },
    run(seconds) {
      const n = Math.round(seconds * R.sr);
      const L = new Float64Array(n), Rr = new Float64Array(n);
      ctl[2344] = R.running ? 1 : 0;
      for (let i = 0; i < n; i++) {
        if (R.running) { R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1; }
        const o = k.main(R.phase, 0);
        L[i] = o[0]; Rr[i] = o[1];
      }
      return { L, R: Rr };
    },
    bus(s, o) { return k.data.bus.ch[0][s * 8 + o]; },
  };
  return R;
}

function rms(a, from, to) {
  let s = 0; from = from || 0; to = to || a.length;
  for (let i = from; i < to; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, to - from));
}
function finite(a) { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return false; return true; }
function peak(a) { let p = 0; for (let i = 0; i < a.length; i++) p = Math.max(p, Math.abs(a[i])); return p; }

function basicPatch() {
  const R = makeRack();
  const cv = R.add('midicv'), vo = R.add('voice'), mx = R.add('mixdesk'), mon = R.add('monitor');
  R.cable(cv, 0, vo, 0); R.cable(cv, 1, vo, 1); R.cable(cv, 3, vo, 2);
  R.cable(vo, 0, mx, 0); R.cable(mx, 0, mon, 0); R.cable(mx, 1, mon, 1);
  return { R, cv, vo, mx, mon };
}

test('silent without notes, sound with a MIDI note, quiet after release', () => {
  const { R, cv } = basicPatch();
  let o = R.run(0.2);
  assert.ok(finite(o.L) && finite(o.R));
  assert.ok(peak(o.L) < 1e-4, 'no note, no sound');
  R.midi(0, [0x90, 45, 100]);
  o = R.run(0.5);
  assert.ok(finite(o.L));
  assert.ok(R.bus(cv, 1) === 1, 'gate high');
  assert.ok(Math.abs(R.bus(cv, 0) - (45 - 60) / 12) < 1e-9, 'pitch cv');
  const on = rms(o.L, 4800);
  assert.ok(on > 0.01, 'note sounds, rms ' + on);
  assert.ok(peak(o.L) <= 1.0, 'limited');
  R.midi(0, [0x80, 45, 0]);
  o = R.run(1.5);
  assert.ok(R.bus(cv, 1) === 0, 'gate low');
  const tail = rms(o.L, o.L.length - 4800);
  assert.ok(tail < on * 0.05, 'released, tail ' + tail);
});

test('last-note priority and legato', () => {
  const { R, cv } = basicPatch();
  R.midi(0, [0x90, 60, 100, 0x90, 64, 90]);
  R.run(0.01);
  assert.strictEqual(R.bus(cv, 0), 4 / 12);
  R.midi(0, [0x80, 64, 0]);
  R.run(0.01);
  assert.strictEqual(R.bus(cv, 0), 0, 'falls back to held C4');
  assert.strictEqual(R.bus(cv, 1), 1);
  // running status note-off as note-on velocity 0
  R.midi(0, [0x90, 60, 0]);
  R.run(0.01);
  assert.strictEqual(R.bus(cv, 1), 0);
  // pitch bend +full = 2 semitones by default
  R.midi(0, [0x90, 60, 100, 0xE0, 0x7F, 0x7F]);
  R.run(0.01);
  assert.ok(Math.abs(R.bus(cv, 0) - 2 / 12) < 0.01);
});

test('every voice model and the chip voice play without blowing up', () => {
  for (let model = 0; model < 7; model++) {
    const { R, vo } = basicPatch();
    R.knob(vo, 'model', model / 6);
    R.knob(vo, 'res', 0.95);
    R.midi(0, [0x90, 36, 127]);
    const o = R.run(0.4);
    assert.ok(finite(o.L), 'model ' + model + ' finite');
    assert.ok(rms(o.L, 4800) > 0.005, 'model ' + model + ' audible ' + rms(o.L, 4800));
  }
  const R = makeRack();
  const cv = R.add('midicv'), bb = R.add('bitbox'), mon = R.add('monitor');
  R.cable(cv, 0, bb, 0); R.cable(cv, 1, bb, 1); R.cable(bb, 0, mon, 0);
  for (let w = 0; w < 5; w++) {
    R.knob(bb, 'wave', w / 4);
    R.knob(bb, 'arp', 2 / 3);
    R.midi(0, [0x90, 60, 100]);
    const o = R.run(0.2);
    assert.ok(finite(o.L) && rms(o.L) > 0.01, 'bitbox wave ' + w);
    R.midi(0, [0x80, 60, 0]);
    R.run(0.1);
  }
});

test('MIDI from a Send device drives MIDI DRUMS into the Rhythm Composer', () => {
  const R = makeRack();
  const tr = R.add('miditrig'), dr = R.add('drums'), mon = R.add('monitor');
  R.knob(tr, 'port', 1 / 8);           // SEND 1
  for (let i = 0; i < 8; i++) R.cable(tr, i, dr, i);
  R.cable(dr, 0, mon, 0);
  const names = ['BD', 'SD', 'CLAP', 'CH', 'OH', 'LT', 'HT', 'RIM'];
  for (let i = 0; i < 8; i++) {
    R.midi(1, [0x99, 36 + i, 120]);
    const o = R.run(0.25);
    R.midi(1, [0x89, 36 + i, 0]);
    assert.ok(finite(o.L), names[i]);
    assert.ok(peak(o.L) > 0.05, names[i] + ' audible, peak ' + peak(o.L));
    assert.ok(peak(o.L) <= 1.0, names[i] + ' bounded');
  }
  // port 0 notes must not trigger the SEND 1 module
  R.run(1.0);
  R.midi(0, [0x90, 36, 120]);
  const o = R.run(0.2);
  assert.ok(rms(o.L) < 1e-3, 'other ports ignored');
});

test('Live transport clocks the sequencer, which plays the chip voice', () => {
  const R = makeRack();
  const pu = R.add('pulse'), sq = R.add('seq'), bb = R.add('bitbox'), mon = R.add('monitor');
  for (let i = 0; i < 16; i++) { R.ctl[sq * 64 + 32 + i] = i % 2 === 0 ? 1 : 0; R.ctl[sq * 64 + 16 + i] = (i % 5) / 14; }
  R.cable(sq, 0, bb, 0); R.cable(sq, 1, bb, 1); R.cable(bb, 0, mon, 0);
  let o = R.run(0.3);
  assert.ok(peak(o.L) < 1e-4, 'stopped transport: silent');
  R.running = true;
  let gates = 0, last = 0;
  const n = Math.round(R.sr * 2);
  R.ctl[2344] = 1;
  for (let i = 0; i < n; i++) {
    R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1;
    R.k.main(R.phase, 0);
    const g = R.bus(sq, 1);
    if (g > 0.5 && last <= 0.5) gates++;
    last = g;
  }
  // 2 s at 120 bpm = 16 sixteenths, every other step gated
  assert.ok(gates >= 7 && gates <= 9, 'gates ' + gates);
  assert.strictEqual(R.bus(pu, 6), 1, 'pulse RUN out');
});

test('mix desk echo and plate, LFO and envelope stay finite and bounded', () => {
  const { R, cv, vo, mx } = basicPatch();
  const lf = R.add('swarm'), en = R.add('contour'), tb = R.add('toolbox'), fo = R.add('fold');
  R.cable(lf, 0, vo, 3);
  R.cable(cv, 1, en, 0); R.cable(vo, 0, tb, 0); R.cable(en, 0, tb, 1);
  R.cable(tb, 0, fo, 0); R.cable(fo, 0, mx, 1);
  R.knob(mx, 'sa1', 0.8); R.knob(mx, 'sb1', 0.8); R.knob(mx, 'dfb', 1.0);
  R.running = true;
  R.midi(0, [0x90, 50, 110]);
  let o = R.run(0.3);
  R.midi(0, [0x80, 50, 0]);
  o = R.run(1.5);
  assert.ok(finite(o.L) && finite(o.R));
  assert.ok(rms(o.L, o.L.length - 9600) > 1e-4, 'echo/plate tail continues after release');
  assert.ok(peak(o.L) <= 1.0 && peak(o.R) <= 1.0);
});

test('AUDIO IN takes Live audio from bus 2 with an envelope and gate', () => {
  const R = makeRack();
  const ai = R.add('audioin'), mon = R.add('monitor');
  R.knob(ai, 'bus', 1 / 3);
  R.cable(ai, 0, mon, 0); R.cable(ai, 1, mon, 1);
  let sumL = 0, envMax = 0, gateHi = 0;
  const n = R.sr / 2;
  for (let i = 0; i < n; i++) {
    const x = 0.5 * Math.sin(2 * Math.PI * 220 * i / R.sr);
    // bus 1 silent, bus 2 carries the signal (in4/in5)
    const o = R.k.main(0, 0, 0, x, x, 0, 0, 0, 0);
    sumL += o[0] * o[0];
    envMax = Math.max(envMax, R.bus(ai, 3));
    gateHi += R.bus(ai, 4);
  }
  assert.ok(Math.sqrt(sumL / n) > 0.1, 'audio passes');
  assert.ok(envMax > 0.5, 'envelope follows');
  assert.ok(gateHi > n * 0.9, 'gate open');
  R.knob(ai, 'bus', 0);
  const o = R.run(0.1);
  assert.ok(peak(o.L) < 0.02, 'bus 1 is silent');
});
