// Runs the rack's gen~ code offline (through tests/gensim.js) with a small
// patch and MIDI, and checks that the modules actually make sound.
//   node --test ableton/tests/rack.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { execFileSync } = require('child_process');
const { compile } = require('./gensim');
const { PATTERNS } = require('../ui/patterns');

const ROOT = path.join(__dirname, '..');
const code = execFileSync('python3', ['-c', 'import build; print(build.gen_code())'], { cwd: ROOT }).toString();
const cat = JSON.parse(execFileSync('python3', ['-c', 'import build, json; print(json.dumps(build.ui_catalog()))'], { cwd: ROOT }).toString());

function makeRack(sr, files) {
  const k = compile(code, { sr: sr || 48000, buffers: Object.assign({ ctl: cat.CTL_SIZE, mon: cat.MON_SIZE }, files || {}) });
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
      R.pattern(s, id);
      return s;
    },
    pattern(s, id) {
      if (!PATTERNS[id]) return;
      const vals = []; for (let j = 0; j < cat.NP; j++) vals.push(ctl[s * cat.NP + j]);
      PATTERNS[id](vals).forEach((v, i) => { ctl[s * cat.NP + cat.PAT_AT + i] = v; });
    },
    knob(s, key, v) {
      const m = cat.modules.find(mm => s >= mm.base && s < mm.base + mm.count);
      const j = m.knobs.findIndex(kn => kn.key === key);
      assert.ok(j >= 0, key);
      ctl[s * cat.NP + j] = v;
    },
    cable(src, out, dst, inp) { ctl[cat.CAB + dst * cat.NI + inp] = src * cat.NO + out + 1; },
    midi(port, bytes) { bytes.forEach(b => { ctl[cat.FIFO + R.fifo] = (port * 256 + b + 1) / 4096; R.fifo = (R.fifo + 1) % 1024; ctl[cat.FIFO_WR] = (R.fifo === 0 ? 1024 : R.fifo) / 4096; }); },
    run(seconds) {
      const n = Math.round(seconds * R.sr);
      const L = new Float64Array(n), Rr = new Float64Array(n);
      ctl[cat.RUN] = R.running ? 1 : 0;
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
  R.ctl[cat.RUN] = 1;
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

function route(R, r, srcSlot, out, dstSlot, k, depth, steps) {
  const b = R.k.buffers.ctl.ch[0], o = cat.MOD + r * 4;
  b[o] = srcSlot * cat.NO + out + 1;
  b[o + 1] = dstSlot * cat.NP + k + 1;
  b[o + 2] = depth;
  b[o + 3] = steps || 0;
}

test('a CV cable on a knob modulates it, and removing it clears the offset', () => {
  const R = makeRack();
  const lf = R.add('swarm'), vo = R.add('voice');
  R.knob(lf, 'rate', 0.9);
  route(R, 0, lf, 3, vo, 6, 0.4);            // square LFO onto CUTOFF
  const moff = R.k.data.moff.ch[0], idx = vo * cat.NP + 6;
  let lo = 0, hi = 0;
  for (let i = 0; i < 20; i++) { R.run(0.01); lo = Math.min(lo, moff[idx]); hi = Math.max(hi, moff[idx]); }
  assert.ok(hi > 0.35 && lo < -0.35, 'offset swings +-depth: ' + lo + ' ' + hi);
  R.k.buffers.ctl.ch[0][cat.MOD] = 0;       // unplug
  R.run(0.01);
  assert.strictEqual(moff[idx], 0, 'offset cleared');
});

test('a gate cable on a switch steps it on every gate', () => {
  const R = makeRack();
  const pu = R.add('pulse'), en = R.add('contour');
  R.running = true;
  route(R, 0, pu, 3, en, 4, 1, 3);           // BEAT gates onto MODE (3 choices)
  const ctl = R.k.buffers.ctl.ch[0], idx = en * cat.NP + 4;
  const seen = new Set();
  for (let i = 0; i < 40; i++) { R.run(0.05); seen.add(Math.round(ctl[idx] * 2)); }
  assert.deepStrictEqual([...seen].sort(), [0, 1, 2], 'MODE visits every choice');
});

test('display feeds: voice scope, envelope stage and drum hit counters', () => {
  const { R, vo } = basicPatch();
  R.midi(0, [0x90, 57, 100]);
  R.run(0.3);
  const mon = R.k.buffers.mon.ch[0], base = cat.DISP + vo * 128;
  let span = 0;
  for (let i = 0; i < 64; i++) span = Math.max(span, Math.abs(mon[base + i]));
  assert.ok(span > 0.1, 'scope trace captured');
  assert.ok(mon[base + 64] > 0.1 && mon[base + 67] === 1, 'envelope level and gate shown');
  assert.ok(mon[cat.MON_G + 5] > 30, 'tempo shown');
});

test('batch 2: every modulation, clock and logic module runs and moves', () => {
  const R = makeRack();
  R.running = true;
  const ids = ['pulse', 'orbit', 'attract', 'perf', 'follow', 'build', 'slope', 'workout', 'marbles', 'entropy',
    'logic', 'compare', 'edge', 'flip', 'count', 'timing'];
  const S = {};
  ids.forEach(id => { S[id] = R.add(id); });
  // Performer steps: default lanes (HUMP level 1)
  for (let i = 0; i < 32; i++) R.k.buffers.ctl.ch[0][S.perf * cat.NP + 16 + i] = (4 + 0.999) / 10;
  R.knob(S.attract, 'speed', 0.9);
  R.cable(S.pulse, 3, S.logic, 0);            // BEAT into LOGIC A (OR passes it)
  R.knob(S.logic, 'fn', 1 / 3);
  R.cable(S.orbit, 0, S.compare, 0);          // LFO into COMPARE
  R.cable(S.pulse, 1, S.count, 0);            // 16ths into COUNT
  R.cable(S.pulse, 3, S.flip, 0);             // BEAT toggles FLIP 1
  R.cable(S.pulse, 3, S.edge, 0);
  R.cable(S.pulse, 3, S.timing, 0);
  R.cable(S.orbit, 0, S.follow, 0);
  R.knob(S.build, 'arm', 1);
  const seen = {};
  const watch = [['orbit', 0], ['attract', 0], ['attract', 2], ['perf', 0], ['slope', 0], ['workout', 0], ['workout', 7],
    ['marbles', 1], ['marbles', 3], ['entropy', 0], ['entropy', 1], ['logic', 2], ['compare', 0],
    ['edge', 0], ['flip', 0], ['count', 2], ['count', 6], ['timing', 0], ['follow', 0], ['build', 0]];
  for (let f = 0; f < 300; f++) {
    R.run(0.02);
    watch.forEach(([id, o]) => {
      const v = R.bus(S[id], o);
      assert.ok(Number.isFinite(v), id + ' out ' + o + ' finite');
      const k = id + o;
      seen[k] = seen[k] || { lo: v, hi: v };
      seen[k].lo = Math.min(seen[k].lo, v); seen[k].hi = Math.max(seen[k].hi, v);
    });
  }
  const dead = watch.filter(([id, o]) => seen[id + o].hi - seen[id + o].lo < 1e-3).map(([id, o]) => id + ':' + o);
  assert.deepStrictEqual(dead, [], 'outputs that never moved');
  const mon = R.k.buffers.mon.ch[0];
  assert.ok(mon[cat.DISP + S.compare * 128 + 69] > 2, 'COMPARE fired UP triggers');
  assert.ok(mon[cat.DISP + S.attract * 128 + 64] > 10, 'ATTRACTOR trail written');
});

test('batch 3: every sound source sounds, in every model, and stays bounded', () => {
  const R = makeRack();
  R.running = true;
  const S = {};
  ['midicv', 'pulse', 'voice', 'titan', 'bodies', 'geiger', 'vcfq', 'lpg', 'mantle', 'facet', 'helix', 'reel'].forEach(id => { S[id] = R.add(id); });
  ['titan', 'facet', 'helix', 'reel', 'voice'].forEach(id => { R.cable(S.midicv, 0, S[id], 0); R.cable(S.midicv, 1, S[id], 1); });
  R.cable(S.midicv, 0, S.bodies, 0);
  R.cable(S.pulse, 3, S.bodies, 1);
  R.cable(S.pulse, 3, S.lpg, 1);
  R.cable(S.pulse, 2, S.lpg, 4);
  R.cable(S.voice, 0, S.vcfq, 0);
  R.cable(S.pulse, 4, S.mantle, 1);
  const outs = { titan: 0, bodies: 0, geiger: 0, vcfq: 0, lpg: 2, mantle: 0, facet: 0, helix: 0, reel: 0 };
  const lists = { titan: ['t1', 6, 't2', 6, 'flt', 4, 'wshape', 4], bodies: ['model', 5], geiger: ['src', 8], vcfq: ['mode', 4],
    lpg: ['m1', 3], mantle: ['voicing', 6], facet: ['alg', 8], helix: ['mwave', 3, 'env', 3], reel: ['tape', 6, 'chord', 6] };
  const cycles = 8;
  const energy = {}, pk = {};
  Object.keys(outs).forEach(id => { energy[id] = 0; pk[id] = 0; });
  for (let cy = 0; cy < cycles; cy++) {
    Object.keys(lists).forEach(id => {
      const l = lists[id];
      for (let i = 0; i < l.length; i += 2) R.knob(S[id], l[i], (cy % l[i + 1]) / (l[i + 1] - 1));
    });
    R.midi(0, [0x90, 45 + cy * 3, 100]);
    for (let f = 0; f < 30; f++) {
      R.run(0.01);
      Object.keys(outs).forEach(id => {
        const v = R.bus(S[id], outs[id]);
        assert.ok(Number.isFinite(v), id + ' finite in cycle ' + cy);
        energy[id] += v * v; pk[id] = Math.max(pk[id], Math.abs(v));
      });
    }
    R.midi(0, [0x80, 45 + cy * 3, 0]);
    R.run(0.05);
  }
  // Geiger clicks are 12 ms long, so sample its output densely
  R.knob(S.geiger, 'src', 1);
  let gp = 0;
  for (let f = 0; f < 600; f++) { R.run(0.0005); gp = Math.max(gp, Math.abs(R.bus(S.geiger, 0))); }
  assert.ok(gp > 0.02 && gp < 3, 'geiger click peak ' + gp + ' ' + Array.from(R.k.data.st.ch[0].slice(S.geiger * 128, S.geiger * 128 + 10)));
  delete outs.geiger;
  Object.keys(outs).forEach(id => {
    assert.ok(energy[id] > 1e-4, id + ' made sound (' + energy[id] + ')');
    assert.ok(pk[id] < 3, id + ' peak ' + pk[id]);
    if (process.env.PM_LEVELS) console.log(id, pk[id].toFixed(3), Math.sqrt(energy[id] / (cycles * 30)).toFixed(3));
  });
  const mon = R.k.buffers.mon.ch[0];
  assert.ok(mon[cat.DISP + S.geiger * 128 + 65] > 2, 'GEIGER clicked');
  assert.ok(mon[cat.DISP + S.bodies * 128 + 65] > 2, 'BODIES was struck');
  assert.ok(mon[cat.DISP + S.titan * 128 + 65] > 20, 'TITAN cutoff reported');
});

test('batch 4: every effect passes sound, in every mode, stays bounded, and tails ring on', () => {
  const R = makeRack();
  R.running = true;
  const fx = ['halls', 'echoes', 'ensemble', 'phaser', 'heat', 'bode', 'sympathy', 'vowel', 'pump', 'stutter', 'prism', 'cassette', 'horizon', 'twin'];
  const S = { midicv: R.add('midicv'), bodies: R.add('bodies'), pulse: R.add('pulse') };
  R.cable(S.midicv, 0, S.bodies, 0);
  R.cable(S.pulse, 2, S.bodies, 1);
  fx.forEach(id => { S[id] = R.add(id); R.cable(S.bodies, 0, S[id], 0); });
  R.knob(S.stutter, 'chance', 1);
  R.knob(S.pump, 'pump', 0.8);
  const lists = { halls: ['type', 6], echoes: ['mode', 5], ensemble: ['mode', 5], phaser: ['stages', 4], heat: ['model', 6],
    bode: ['mode', 3], sympathy: ['body', 3], twin: ['mode', 3], stutter: ['type', 4] };
  const e = {}, pk = {};
  fx.forEach(id => { e[id] = 0; pk[id] = 0; });
  for (let cy = 0; cy < 6; cy++) {
    Object.keys(lists).forEach(id => { const [k, n] = lists[id]; R.knob(S[id], k, (cy % n) / (n - 1)); });
    for (let f = 0; f < 50; f++) {
      R.run(0.01);
      fx.forEach(id => {
        for (let o = 0; o < 2; o++) {
          const v = R.bus(S[id], o);
          assert.ok(Number.isFinite(v), id + ' finite in cycle ' + cy);
          e[id] += v * v; pk[id] = Math.max(pk[id], Math.abs(v));
        }
      });
    }
  }
  fx.forEach(id => {
    assert.ok(e[id] > 1e-3, id + ' passed sound (' + e[id] + ')');
    assert.ok(pk[id] < 3, id + ' peak ' + pk[id]);
    if (process.env.PM_LEVELS) console.log(id, pk[id].toFixed(3), Math.sqrt(e[id] / 600).toFixed(3));
  });
  // stop the input: reverbs and echoes keep ringing for a moment
  R.cable(0, 0, S.bodies, 1);
  R.ctl[cat.CAB + S.bodies * cat.NI + 1] = 0;
  R.knob(S.halls, 'mix', 1); R.knob(S.echoes, 'mix', 1); R.knob(S.echoes, 'mode', 1);
  R.run(1.5);
  let tail = { halls: 0, echoes: 0 };
  for (let f = 0; f < 30; f++) { R.run(0.01); tail.halls = Math.max(tail.halls, Math.abs(R.bus(S.halls, 0))); tail.echoes = Math.max(tail.echoes, Math.abs(R.bus(S.echoes, 0))); }
  assert.ok(tail.halls > 1e-4, 'halls tail ' + tail.halls);
  const mon = R.k.buffers.mon.ch[0];
  assert.ok(mon[cat.DISP + S.stutter * 128 + 67] >= 1, 'stutter fired on a bar');
});


test('batch 5: sequencers step, Grains, Glacier, Lattice and Cipher make sound', () => {
  const R = makeRack();
  R.running = true;
  const S = {};
  ['pulse', 'bodies', 'prime', 'terrain', 'tumbler', 'weave', 'grains', 'glacier', 'lattice', 'cipher'].forEach(id => { S[id] = R.add(id); });
  R.cable(S.pulse, 2, S.bodies, 1);
  R.cable(S.tumbler, 0, S.bodies, 0);
  ['grains', 'glacier', 'lattice', 'cipher'].forEach(id => R.cable(S.bodies, 0, S[id], 0));
  R.knob(S.glacier, 'take', 0);
  const watch = [['prime', 0], ['prime', 1], ['prime', 2], ['prime', 3], ['terrain', 0], ['terrain', 1], ['terrain', 2],
    ['tumbler', 0], ['tumbler', 1], ['weave', 0], ['weave', 1], ['weave', 2], ['weave', 3]];
  const seen = {}, e = { grains: 0, glacier: 0, lattice: 0, cipher: 0 }, pk = {};
  Object.keys(e).forEach(k => { pk[k] = 0; });
  for (let f = 0; f < 2000; f++) {
    R.run(0.002);
    watch.forEach(([id, o]) => {
      const v = R.bus(S[id], o); const k = id + o;
      seen[k] = seen[k] || { lo: v, hi: v }; seen[k].lo = Math.min(seen[k].lo, v); seen[k].hi = Math.max(seen[k].hi, v);
    });
    Object.keys(e).forEach(id => { const v = R.bus(S[id], 0); assert.ok(Number.isFinite(v), id); e[id] += v * v; pk[id] = Math.max(pk[id], Math.abs(v)); });
  }
  const dead = watch.filter(([id, o]) => seen[id + o].hi - seen[id + o].lo < 1e-3).map(([id, o]) => id + ':' + o);
  assert.deepStrictEqual(dead, [], 'outputs that never moved');
  Object.keys(e).forEach(id => {
    if (process.env.PM_LEVELS) console.log(id, pk[id].toFixed(3), e[id].toExponential(2));
    assert.ok(e[id] > 1e-4, id + ' made sound ' + e[id]);
    assert.ok(pk[id] < 3, id + ' peak ' + pk[id]);
  });
});

// ---------------------------------------------------------------- factory presets
const PRESETS = JSON.parse(execFileSync('python3', ['-c', 'import sys, json; sys.path.insert(0, "tools"); import presets; print(json.dumps(presets.build_presets()))'], { cwd: ROOT }).toString());

// writes a preset's state into the control buffer the way the rack window's loadList/writeAll does
function loadPreset(R, a) {
  const ctl = R.ctl;
  assert.strictEqual(a[0], 2);
  let p = 1;
  const n = a[p++];
  for (let j = 0; j < n; j++) {
    const T = cat.modules[a[p++]], i = a[p++]; p += 2;
    assert.ok(T && i < T.count, 'module type');
    const s = T.base + i;
    const vals = a.slice(p, p + cat.NP); p += cat.NP;
    if (PATTERNS[T.id]) PATTERNS[T.id](vals).forEach((v, q) => { vals[cat.PAT_AT + q] = v; });
    vals.forEach((v, k) => { ctl[s * cat.NP + k] = v; });
    ctl[cat.ACT + s] = 1;
  }
  const nc = a[p++];
  for (let j = 0; j < nc; j++) { const d = a[p++]; ctl[cat.CAB + d] = a[p++] + 1; }
  p++; // cable alpha
  const nr = a[p++];
  for (let j = 0; j < nr; j++) {
    const b = cat.MOD + j * 4;
    ctl[b] = a[p] + 1; ctl[b + 1] = a[p + 1] * cat.NP + a[p + 2] + 1; ctl[b + 2] = a[p + 3] / 1000; ctl[b + 3] = a[p + 4];
    p += 5;
  }
  assert.strictEqual(p, a.length, 'whole state read');
}

test('every factory preset loads and makes sound', () => {
  assert.ok(PRESETS.length >= 30);
  const names = new Set();
  const report = [];
  for (const pr of PRESETS) {
    assert.ok(!names.has(pr.name), 'unique name ' + pr.name); names.add(pr.name);
    const R = makeRack();
    loadPreset(R, pr.state);
    R.running = true;
    const notes = [48, 55, 60, 63, 67];
    let sum = 0, cnt = 0, pk = 0, ok = true;
    const secs = 4, blk = 0.25;
    for (let b = 0; b < secs / blk; b++) {
      // a held chord for the keyboard presets, re-struck every second
      if (b % 4 === 0) { R.midi(0, notes.flatMap(nn => [0x80, nn, 0])); R.midi(0, notes.flatMap(nn => [0x90, nn, 100])); }
      const N = Math.round(blk * R.sr);
      for (let i = 0; i < N; i++) {
        R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1;
        const t = (b * N + i) / R.sr;
        // Live audio on every input: a plucked two-note figure with a pulse
        const env = Math.exp(-((t * 4) % 1) * 3);
        const x = 0.3 * env * (Math.sin(2 * Math.PI * 196 * t) + 0.6 * Math.sin(2 * Math.PI * 293.7 * t) + 0.3 * ((t * 110) % 1 - 0.5));
        R.ctl[cat.RUN] = 1;
        const o = R.k.main(R.phase, x, x, x, x, x, x, x, x);
        if (!Number.isFinite(o[0]) || !Number.isFinite(o[1])) ok = false;
        if (t > 1) { sum += o[0] * o[0] + o[1] * o[1]; cnt += 2; }
        pk = Math.max(pk, Math.abs(o[0]), Math.abs(o[1]));
      }
    }
    const r = Math.sqrt(sum / cnt);
    report.push(pr.cat + ' / ' + pr.name + ': rms ' + r.toFixed(3) + ' peak ' + pk.toFixed(2));
    assert.ok(ok, pr.name + ' finite');
    assert.ok(r > 0.01, pr.name + ' audible, rms ' + r);
    assert.ok(pk <= 1.0001, pr.name + ' limited, peak ' + pk);
  }
  if (process.env.PM_LEVELS) console.log(report.join('\n'));
});

test('gen~ compile traps: no peek() in an else-if condition or a ternary branch', () => {
  // Max reported "variable peek_NNNN is not defined" for peek() in an else-if condition
  const bad = code.split('\n').filter(l => /else if \(.*peek\(/.test(l) || /\?[^;:]*peek\(/.test(l));
  assert.deepStrictEqual(bad, []);
});

test('gen~ trap: module code reads no top-level variable (Live saw a stale display tick)', () => {
  // in Live, a variable set at the top level and read inside the slot loops kept
  // its first value, so every display gated on it froze; share such values through Data glob
  const lines = code.split('\n');
  const start = lines.findIndex(l => /^\tisact = /.test(l)) - 1;
  const end = lines.findIndex((l, i) => i > start && l.startsWith('}') && !lines.slice(i + 1).some(x => x.startsWith('for (q = ')));
  const body = lines.slice(start, end + 1).join('\n');
  const decl = new Set([...code.matchAll(/^(?:Data|Buffer) (\w+)/gm)].map(m => m[1]));
  const ids = new Set([...body.matchAll(/\b([a-z][a-z0-9]*)\b(?!\s*\()/g)].map(m => m[1]));
  const ok = new Set(['q', 'chk', 'isact', 'wasa', 'for', 'if', 'else', 'return', 'samplerate', 'pi', 'twopi', 'halfpi', 'int']);
  const bad = [...ids].filter(v => !decl.has(v) && !ok.has(v));
  assert.deepStrictEqual(bad, []);
});

test('MIDI-CV VOICE 1-4 share a chord, one note each, and keep their notes', () => {
  const R = makeRack();
  const v = [0, 1, 2, 3].map(i => { const s = R.add('midicv', i); R.knob(s, 'poly', (i + 1) / 4); return s; });
  R.midi(0, [0x90, 60, 100, 0x90, 64, 100, 0x90, 67, 100]);
  R.run(0.01);
  const pitches = v.map(s => Math.round(R.bus(s, 0) * 12 + 60));
  const gates = v.map(s => R.bus(s, 1));
  assert.deepStrictEqual(gates, [1, 1, 1, 0]);
  assert.deepStrictEqual(pitches.slice(0, 3).sort(), [60, 64, 67]);
  const who64 = v.find(s => Math.round(R.bus(s, 0) * 12 + 60) === 64);
  const before = v.map(s => R.bus(s, 0));
  R.midi(0, [0x80, 64, 0]);
  R.run(0.01);
  assert.strictEqual(R.bus(who64, 1), 0, 'released voice closes');
  v.forEach((s, i) => { if (s !== who64 && i < 3) { assert.strictEqual(R.bus(s, 1), 1); assert.strictEqual(R.bus(s, 0), before[i]); } });
  R.midi(0, [0x90, 70, 100]);
  R.run(0.01);
  const now = v.map(s => R.bus(s, 1) ? Math.round(R.bus(s, 0) * 12 + 60) : null).filter(x => x !== null).sort();
  assert.deepStrictEqual(now, [60, 67, 70]);
});

// ---------------------------------------------------------------- batch 6: files and recording
function fileBuf(seconds, sr, fn, stereo) {
  const n = Math.round(seconds * sr);
  const ch = [new Float64Array(n)];
  if (stereo) ch.push(new Float64Array(n));
  for (let i = 0; i < n; i++) { const v = fn(i / sr, i); ch[0][i] = Array.isArray(v) ? v[0] : v; if (stereo) ch[1][i] = Array.isArray(v) ? v[1] : v; }
  return { n, ch };
}
function zcFreq(a, sr) { let z = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] <= 0 && a[i] > 0) z++; return z / (a.length / sr); }
function fileParam(R, s, f, srv, bpm, beat) {
  R.ctl[s * cat.NP + cat.FILE_AT + f * 3] = srv / 100000;
  R.ctl[s * cat.NP + cat.FILE_AT + f * 3 + 1] = (bpm || 0) / 300;
  R.ctl[s * cat.NP + cat.FILE_AT + f * 3 + 2] = (beat || 0) / 600;
}

test('SAMPLER plays a file by note, chops it into slices, one-shots end with EOC', () => {
  const sr = 48000;
  // a 1 s stereo file at 44.1 kHz: 441 Hz sine on L, silence on R
  const f0 = fileBuf(1, 44100, t => [0.5 * Math.sin(2 * Math.PI * 441 * t), 0], true);
  const R = makeRack(sr, { f0 });
  const cv = R.add('midicv'), sm = R.add('sampler'), mon = R.add('monitor');
  fileParam(R, sm, 0, 44100);
  R.cable(cv, 0, sm, 0); R.cable(cv, 1, sm, 1); R.cable(sm, 0, mon, 0); R.cable(sm, 1, mon, 1);
  R.knob(sm, 'att', 0); R.knob(sm, 'tone', 1);
  R.midi(0, [0x90, 60, 100]);
  let o = R.run(0.3);
  const f1 = zcFreq(o.L.slice(4800), sr);
  assert.ok(Math.abs(f1 - 441) < 8, 'root plays at the file pitch (44.1k file in 48k): ' + f1);
  assert.ok(rms(o.R, 4800) < 0.02, 'right channel is the file right channel');
  R.midi(0, [0x80, 60, 0, 0x90, 72, 100]);
  o = R.run(0.3);
  const f2 = zcFreq(o.L.slice(4800), sr);
  assert.ok(Math.abs(f2 - 882) < 15, 'octave up: ' + f2);
  // ONE-SHOT ends by itself and fires EOC
  R.knob(sm, 'mode', 1);
  R.midi(0, [0x80, 72, 0, 0x90, 60, 100]);
  let eoc = 0;
  for (let i = 0; i < sr * 1.3; i++) { R.k.main(0, 0, 0, 0, 0, 0, 0, 0, 0); if (R.bus(sm, 3) > 0.5) eoc++; }
  assert.ok(eoc > 0, 'EOC after the one-shot');
  o = R.run(0.2);
  assert.ok(rms(o.L) < 0.001, 'one-shot is over');
  // CHOP: 4 slices, slice CV 0.6 picks slice 2: the playhead starts at 50 %
  const f3 = fileBuf(1, 48000, (t, i) => (i % 4800 < 2400 ? 0.4 : -0.4));
  const R2 = makeRack(sr, { f0: f3 });
  const cv2 = R2.add('midicv'), s2 = R2.add('sampler'), m2 = R2.add('monitor');
  R2.cable(cv2, 1, s2, 1); R2.cable(s2, 0, m2, 0);
  R2.knob(s2, 'mode', 0.5); R2.knob(s2, 'slices', 3 / 31); R2.knob(s2, 'att', 0);
  R2.ctl[cat.CAB + s2 * cat.NI + 2] = R2.slot('macros') * cat.NO + 0 + 1;
  R2.add('macros'); R2.ctl[cat.MAC] = 0.6;
  R2.run(0.5);
  R2.midi(0, [0x90, 60, 100]);
  R2.run(0.02);
  const pos = R2.k.buffers.mon.ch[0][cat.DISP + s2 * 128 + 65];
  assert.ok(pos > 0.5 && pos < 0.53, 'slice 3 of 4 starts at 50%: ' + pos);
});

// a CDJ action, the way the rack window sends it
function cdjCmd(R, deck, code, arg) {
  const cb = cat.CDJC + deck * 16;
  R.ctl[cb + 1] = code / 64; R.ctl[cb + 2] = arg || 0;
  R.ctl[cb] = ((Math.round(R.ctl[cb] * 4096) + 1) % 4096) / 4096;
}
function cdjInit(R) { for (let d = 0; d < 2; d++) for (let j = 3; j < 13; j++) R.ctl[cat.CDJC + d * 16 + j] = -1; }
function cdjPos(R, cd, deck) { return R.k.buffers.mon.ch[0][cat.DISP + cd * 128 + 64 + deck * 16]; }

test('CDJ DECKS: play, crossfade, sync to Live, beat triggers', () => {
  const sr = 48000;
  const fa = fileBuf(4, 48000, t => 0.4 * Math.sin(2 * Math.PI * 220 * t), true);
  const R = makeRack(sr, { f2: fa });
  const cd = R.add('cdj'), mon = R.add('monitor');
  cdjInit(R);
  R.cable(cd, 0, mon, 0); R.cable(cd, 1, mon, 1);
  fileParam(R, cd, 0, 48000, 100, 0);
  R.knob(cd, 'syncA', 0); R.knob(cd, 'klockA', 0);
  let o = R.run(0.2);
  assert.ok(rms(o.L) < 1e-4, 'stopped');
  R.knob(cd, 'playA', 1);
  o = R.run(0.4);
  assert.ok(rms(o.L, 9600) > 0.05, 'deck A plays');
  assert.ok(Math.abs(zcFreq(o.L.slice(9600), sr) - 220) < 8, 'normal speed ' + zcFreq(o.L.slice(9600), sr));
  R.knob(cd, 'xf', 1);
  o = R.run(0.3);
  assert.ok(rms(o.L, 4800) < 0.005, 'crossfader on B mutes A');
  R.knob(cd, 'xf', 0.5);
  // SYNC: a 100 BPM track in a 120 BPM set plays 1.2x
  R.knob(cd, 'syncA', 1);
  R.running = true; R.bpm = 120;
  R.k.data.glob.ch[0][2] = sr * 60 / 120;
  let beats = 0, prev = 0;
  const n = sr * 2, L = new Float64Array(n);
  R.ctl[cat.RUN] = 1;
  for (let i = 0; i < n; i++) {
    R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1;
    L[i] = R.k.main(R.phase, 0)[0];
    const bt = R.bus(cd, 6); if (bt > 0.5 && prev <= 0.5) beats++; prev = bt;
  }
  const fz = zcFreq(L.slice(sr), sr);
  assert.ok(Math.abs(fz - 264) < 8, 'synced rate 1.2x: ' + fz);
  assert.ok(beats >= 3 && beats <= 5, 'a beat trigger per beat at 120 BPM: ' + beats);
});

test('CDJ DECKS: seek by click, hot cues, loops, speed range, key lock, every FX stays bounded', () => {
  const sr = 48000;
  // a 120 BPM ramp track: the sample value tells where the deck is
  const fa = fileBuf(8, 48000, t => [t / 8, t / 8], true);
  const R = makeRack(sr, { f2: fa });
  const cd = R.add('cdj'), mon = R.add('monitor');
  cdjInit(R);
  R.cable(cd, 2, mon, 0);
  fileParam(R, cd, 0, 48000, 120, 0);
  R.knob(cd, 'syncA', 0); R.knob(cd, 'klockA', 0); R.knob(cd, 'trimA', 0.5808);   // unity gain
  R.knob(cd, 'playA', 1);
  R.run(0.5);
  let p = cdjPos(R, cd, 0);
  assert.ok(Math.abs(p - 0.5 / 8) < 0.01, 'plays from the start: ' + p);
  cdjCmd(R, 0, 2, 0.5);                      // click the middle of the waveform
  R.run(0.1);
  p = cdjPos(R, cd, 0);
  assert.ok(Math.abs(p - (0.5 + 0.1 / 8)) < 0.01, 'seek to the middle: ' + p);
  // hot cue 3: set here, jump back to it later
  cdjCmd(R, 0, 3, 2 / 64);
  R.run(0.05);
  const h3 = R.ctl[cat.CDJC + 4 + 2];
  assert.ok(h3 > 0.49 && h3 < 0.53, 'hot cue 3 set on a beat near here: ' + h3);
  R.run(0.5);
  cdjCmd(R, 0, 3, 2 / 64);
  R.run(0.02);
  p = cdjPos(R, cd, 0);
  assert.ok(Math.abs(p - h3) < 0.066, 'jumped back to hot cue 3 (quantized: same place in the beat): ' + p + ' vs ' + h3);
  // auto loop of 1 beat (LOOP knob at 1): stays inside half a second
  R.knob(cd, 'loopbA', 3 / 8);
  cdjCmd(R, 0, 5, 0);
  R.run(0.02);
  const m0 = R.k.buffers.mon.ch[0], ls = m0[cat.DISP + cd * 128 + 71], le = m0[cat.DISP + cd * 128 + 72];
  assert.ok(Math.abs((le - ls) * 8 - 0.5) < 0.01, 'loop is one beat: ' + (le - ls) * 8);
  R.run(1.3);
  p = cdjPos(R, cd, 0);
  assert.ok(p >= ls - 1e-4 && p <= le + 1e-4, 'still looping');
  cdjCmd(R, 0, 5, 0);
  R.run(0.02);
  assert.ok(m0[cat.DISP + cd * 128 + 70] < 0.5, 'loop off');
  // speed: centre normal, full right with SPD RNG 16 is x17, below centre stops then reverses
  R.knob(cd, 'sprA', 1); R.knob(cd, 'spdA', 1);
  R.run(0.02);
  assert.ok(Math.abs(m0[cat.DISP + cd * 128 + 66] - 17) < 0.05, 'x17: ' + m0[cat.DISP + cd * 128 + 66]);
  R.knob(cd, 'sprA', 0.6365); R.knob(cd, 'spdA', 0);
  R.run(0.02);
  assert.ok(m0[cat.DISP + cd * 128 + 66] < -0.9, 'full left plays backwards: ' + m0[cat.DISP + cd * 128 + 66]);
  R.knob(cd, 'spdA', 0.5);
  // every FX type, wet, plus crush, drive, wow, key shift, filter and EQ kills
  const sb = fileBuf(4, 48000, t => 0.4 * Math.sin(2 * Math.PI * 330 * t), true);
  const R2 = makeRack(sr, { f2: sb });
  const c2 = R2.add('cdj'), m2 = R2.add('monitor');
  cdjInit(R2);
  R2.cable(c2, 0, m2, 0); R2.cable(c2, 1, m2, 1);
  fileParam(R2, c2, 0, 48000, 120, 0);
  R2.knob(c2, 'syncA', 0); R2.knob(c2, 'playA', 1); R2.knob(c2, 'fxwA', 0.7);
  for (let ft = 0; ft < 6; ft++) {
    R2.knob(c2, 'fxA', ft / 5);
    const o = R2.run(0.4);
    assert.ok(finite(o.L) && peak(o.L) < 1.2 && rms(o.L, 9600) > 0.02, 'fx ' + ft + ' bounded and sounding: ' + rms(o.L, 9600));
  }
  R2.knob(c2, 'fxwA', 0);
  R2.knob(c2, 'srateA', 0.3); R2.knob(c2, 'bitsA', 0.2); R2.knob(c2, 'driveA', 0.8); R2.knob(c2, 'wowA', 0.8);
  R2.knob(c2, 'keyA', 1); R2.knob(c2, 'filtA', 0.2); R2.knob(c2, 'hiA', 0); R2.knob(c2, 'lowA', 1);
  let o = R2.run(0.5);
  assert.ok(finite(o.L) && peak(o.L) < 1.2 && rms(o.L, 9600) > 0.01, 'colour knobs bounded: ' + rms(o.L, 9600));
  // key lock: pitch +8% with lock keeps 330 Hz
  R2.knob(c2, 'srateA', 1); R2.knob(c2, 'bitsA', 1); R2.knob(c2, 'driveA', 0); R2.knob(c2, 'wowA', 0);
  R2.knob(c2, 'keyA', 0.5); R2.knob(c2, 'filtA', 0.5); R2.knob(c2, 'hiA', 0.5); R2.knob(c2, 'lowA', 0.5);
  R2.knob(c2, 'pitchA', 1); R2.knob(c2, 'klockA', 0);
  o = R2.run(0.4);
  assert.ok(Math.abs(zcFreq(o.L.slice(9600), sr) - 356.4) < 8, 'pitch +8% without lock: ' + zcFreq(o.L.slice(9600), sr));
  R2.knob(c2, 'klockA', 1);
  o = R2.run(0.6);
  assert.ok(Math.abs(zcFreq(o.L.slice(19200), sr) - 330) < 12, 'key lock holds the pitch: ' + zcFreq(o.L.slice(19200), sr));
});

test('CDJ DECKS: REC samples the rack onto a deck, then it loops the take', () => {
  const sr = 48000;
  const R = makeRack(sr, { f3: fileBuf(4, 48000, () => [0, 0], true) });
  const cv = R.add('midicv'), vo = R.add('voice'), cd = R.add('cdj'), mon = R.add('monitor');
  cdjInit(R);
  R.cable(cv, 0, vo, 0); R.cable(cv, 1, vo, 1); R.cable(cv, 3, vo, 2);
  R.cable(vo, 0, cd, 1);                       // IN B
  R.cable(cd, 3, mon, 0);
  R.knob(cd, 'recb', 0);                       // 1 bar
  R.knob(cd, 'syncB', 0);
  R.midi(0, [0x90, 60, 100]);
  R.run(0.05);
  cdjCmd(R, 1, 15, 0);
  R.run(2.2);                                  // 1 bar at 120 BPM (not running: starts now)
  const take = R.ctl[cat.CDJC + 16 + 13];
  assert.ok(Math.abs(take - 1 / 4096) < 1e-6, 'one take recorded');
  const len = R.ctl[cd * cat.NP + 63] * 16777216;
  assert.ok(Math.abs(len - 96000) < 2, 'one bar long: ' + len);
  R.midi(0, [0x80, 60, 0]);
  R.knob(cd, 'playB', 1);
  const o = R.run(3);
  assert.ok(rms(o.L, 96000) > 0.02, 'the take plays (and loops past its end)');
});

test('TAPE records a bar, then plays it back in time; DUB layers', () => {
  const sr = 48000;
  const f4 = { n: sr * 8, ch: [new Float64Array(sr * 8), new Float64Array(sr * 8)] };
  const R = makeRack(sr, { f4 });
  const tp = R.add('tape'), mon = R.add('monitor'), ai = R.add('audioin');
  R.cable(ai, 0, tp, 0); R.cable(ai, 1, tp, 1); R.cable(tp, 0, mon, 0); R.cable(tp, 1, mon, 1);
  R.knob(tp, 'bars', 1 / 7); R.knob(tp, 'mode', 1 / 3); R.knob(tp, 'age', 0); R.knob(tp, 'wow', 0);
  R.running = true; R.bpm = 120;
  const n = sr * 2;   // one bar at 120
  for (let i = 0; i < n * 1.1; i++) {
    R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1;
    R.ctl[cat.RUN] = 1;
    const x = 0.4 * Math.sin(2 * Math.PI * 330 * i / sr);
    R.k.main(R.phase, x, x, 0, 0, 0, 0, 0, 0);
  }
  R.knob(tp, 'mode', 0);
  const L = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    R.phase += R.bpm / 240 / R.sr; if (R.phase >= 1) R.phase -= 1;
    L[i] = R.k.main(R.phase, 0, 0, 0, 0, 0, 0, 0, 0)[0];
  }
  assert.ok(rms(L) > 0.1, 'the take plays back: ' + rms(L));
  assert.ok(Math.abs(zcFreq(L, sr) - 330) < 6, 'at the recorded pitch');
});

test('SPOOLS records loops from its input and keeps playing them', () => {
  const R = makeRack();
  const cv = R.add('midicv'), vo = R.add('voice'), sp = R.add('spools'), mon = R.add('monitor'), mt = R.add('macros');
  R.cable(cv, 0, vo, 0); R.cable(cv, 1, vo, 1); R.cable(vo, 0, sp, 0); R.cable(sp, 0, mon, 0); R.cable(sp, 1, mon, 1);
  R.cable(mt, 0, sp, 2);
  R.knob(vo, 'sus', 1);
  R.midi(0, [0x90, 57, 100]);
  R.running = true;
  R.run(1.2);
  R.ctl[cat.MAC] = 1;    // REC: every loop with a level records now
  R.run(0.05);
  R.ctl[cat.MAC] = 0;
  R.run(3);
  R.midi(0, [0x80, 57, 0]);
  R.run(0.8);
  const o = R.run(1);
  assert.ok(finite(o.L) && finite(o.R));
  assert.ok(rms(o.L) > 0.01 && rms(o.R) > 0.01, 'loops keep playing after the input stops: ' + rms(o.L));
});

test('SCRIBE loops a drawn gesture as CV and plays notes from it', () => {
  const R = makeRack();
  const sc = R.add('scribe');
  const pb = cat.SCR;
  for (let i = 0; i < cat.SCR_N; i++) { R.ctl[pb + i] = Math.sin(2 * Math.PI * i / cat.SCR_N) * 0.8; R.ctl[pb + cat.SCR_N + i] = 0.5; }
  R.knob(sc, 'smooth', 0);
  R.running = true;
  let xs = [], gates = 0, lastG = 0, pitches = new Set();
  for (let b = 0; b < 200; b++) {
    R.run(0.02);
    xs.push(R.bus(sc, 0));
    const gt = R.bus(sc, 3);
    if (gt > 0.5 && lastG <= 0.5) { gates++; pitches.add(R.bus(sc, 2).toFixed(3)); }
    lastG = gt;
  }
  assert.ok(Math.max(...xs) > 0.5 && Math.min(...xs) < -0.5, 'X follows the gesture');
  assert.ok(gates >= 8, 'notes on the clock: ' + gates);
  assert.ok(pitches.size >= 3, 'pitches follow X: ' + pitches.size);
});
