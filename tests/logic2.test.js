// Unit tests for Phase 2 of the logic core: FLIP, COUNT and TIMING (src/logic.js). Run with: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/logic.js');

function rig(make, cfg = {}) {
  const r = { emits: [], levels: {}, ...cfg, patched: new Set(cfg.patched || []) };
  const io = {
    emit: (port, ev) => r.emits.push({ port, ev }),
    level: (port, v, t) => { (r.levels[port] = r.levels[port] || []).push([t, v]); },
    patched: p => r.patched.has(p),
    mode: c => (typeof r.mode === 'object' ? r.mode[c] : r.mode),
    mod: () => r.N ?? 4, width: () => r.width || 'TRIG',
    time: () => r.time ?? 0.1, retrig: () => !!r.retrig, count: () => r.count ?? 4, mask: () => r.mask || 'xxxx'
  };
  r.node = make(io); r.node.initLevels?.(0);
  r.feed = (port, evs) => evs.forEach(e => L.deliver(r.node, port, e));
  r.settle = (h = Infinity) => L.settle([r.node], h);
  r.out = port => r.emits.filter(e => e.port === port).map(e => e.ev);
  r.lvl = port => r.levels[port] || [];
  r.at = (port, t) => { let v = 0; for (const [ct, cv] of r.lvl(port)) if (ct <= t + 1e-9) v = cv; return v; };
  return r;
}
const trig = t => ({ kind: 'trig', time: t });
const gate = (t, dur) => ({ kind: 'trig', time: t, dur });
const ticks = (n, per, t0 = 0) => Array.from({ length: n }, (_, i) => ({ kind: 'tick', time: t0 + i * per, dur: per, step: i }));
const close = (a, b) => Math.abs(a - b) < 1e-9;

// ---------------- FLIP ----------------
test('FLIP TOGGLE halves a clock: Q is a 50% square at half the rate', () => {
  const r = rig(L.flipNode, { mode: { 1: 'TOGGLE', 2: 'TOGGLE' } });
  r.feed('CLK1', ticks(8, 0.5)); r.settle();
  assert.deepEqual(r.lvl('L1').slice(1).map(x => x[1]), [1, 0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(r.out('Q1').map(e => e.time), [0, 1, 2, 3]);
  assert.deepEqual(r.out('NQ1').map(e => e.time), [0.5, 1.5, 2.5, 3.5]);
  assert.equal(r.out('Q1')[0].dur, 0.5, 'best-known length is the clock period');
});

test('FLIP D: Q takes D at each clock, including a data edge at exactly the clock time', () => {
  const r = rig(L.flipNode, { mode: { 1: 'D', 2: 'D' } });
  // D high from 0.5 to 1.5 (the 0.5 rise is at the same instant as a clock)
  r.feed('D1', [gate(0.5, 1)]);
  r.feed('CLK1', [trig(0), trig(0.5), trig(1), trig(1.5), trig(2)]); r.settle();
  assert.deepEqual(r.lvl('L1').slice(1), [[0.5, 1], [1.5, 0]], 'D before clock; a fall at the clock reads low');
});

test('FLIP transition tables: T, JK and SR', () => {
  // T: flips only while T is high at the clock
  let r = rig(L.flipNode, { mode: { 1: 'T', 2: 'T' } });
  r.feed('D1', [gate(1, 1.2)]); r.feed('CLK1', [trig(0), trig(1), trig(2), trig(3)]); r.settle();
  assert.deepEqual(r.lvl('L1').slice(1), [[1, 1], [2, 0]]);
  // JK: J only sets, K only resets, J+K toggles, neither holds
  const cases = [[0, 0, 0, 0], [0, 0, 1, 1], [1, 0, 0, 1], [1, 0, 1, 1], [0, 1, 0, 0], [0, 1, 1, 0], [1, 1, 0, 1], [1, 1, 1, 0]];
  for (const [j, k, q0, q1] of cases) {
    r = rig(L.flipNode, { mode: { 1: q0 ? 'TOGGLE' : 'JK', 2: 'JK' } });
    if (q0) { r.feed('CLK1', [trig(0)]); r.settle(); r.mode[1] = 'JK'; }
    if (j) r.feed('D1', [gate(0.9, 0.2)]); if (k) r.feed('K1', [gate(0.9, 0.2)]);
    r.feed('CLK1', [trig(1)]); r.settle();
    assert.equal(r.node.q()[0] ? 1 : 0, q1, `JK J=${j} K=${k} Q=${q0}`);
  }
  // SR: set, reset, both high holds the last state (never undefined)
  r = rig(L.flipNode, { mode: { 1: 'SR', 2: 'SR' } });
  r.feed('D1', [gate(1, 0.5), gate(3, 2)]); r.feed('K1', [gate(2, 0.5), gate(3.5, 0.5)]); r.settle();
  assert.deepEqual(r.lvl('L1').slice(1), [[1, 1], [2, 0], [3, 1]], 'S at 3 sets; R at 3.5 while S is high holds');
});

test('FLIP RST wins over a clock at the same instant, and channels are independent', () => {
  const r = rig(L.flipNode, { mode: { 1: 'TOGGLE', 2: 'TOGGLE' } });
  r.feed('CLK1', [trig(0), trig(1)]); r.feed('CLK2', [trig(0)]); r.feed('RST', [trig(1)]); r.settle();
  assert.deepEqual(r.node.q(), [false, false]);
  assert.deepEqual(r.lvl('L2').slice(1), [[0, 1], [1, 0]]);
  assert.deepEqual(r.lvl('L1').slice(1), [[0, 1], [1, 0]], 'the clock at 1 was ignored, the reset won');
});

// ---------------- COUNT ----------------
test('COUNT: after k clocks the bits equal k mod N, for N = 2..16', () => {
  for (let N = 2; N <= 16; N++) {
    const r = rig(L.countNode, { N });
    for (let k = 1; k <= 40; k++) {
      r.feed('CLK', [trig(k * 0.1)]); r.settle();
      const want = k % N, bits = [1, 2, 4, 8].reduce((s, b) => s + (r.at('G' + b, k * 0.1) ? b : 0), 0);
      assert.equal(r.node.count(), want, `N=${N} k=${k}`); assert.equal(bits, want, `bits N=${N} k=${k}`);
    }
  }
});

test('COUNT: DIV every N, CARRY at the wrap, STEP is a staircase, DIR counts down', () => {
  const r = rig(L.countNode, { N: 3 });
  r.feed('CLK', ticks(9, 0.25)); r.settle();
  // counts 1 2 0 1 2 0 1 2 0
  assert.deepEqual(r.out('DIV').map(e => e.time), [0.5, 1.25, 2]);
  assert.deepEqual(r.out('CARRY').map(e => e.time), [0.5, 1.25, 2]);
  assert.deepEqual(r.lvl('STEP').slice(1, 4).map(x => x[1]), [0.5, 1, 0]);
  const d = rig(L.countNode, { N: 4 });
  d.feed('DIR', [gate(0, 10)]); d.feed('CLK', [trig(0.1), trig(0.2), trig(0.3)]); d.settle();
  assert.equal(d.node.count(), 1, '0 → 3 → 2 → 1');
});

test('COUNT: reset and clock at the same instant land on step one (count 0); width options', () => {
  const r = rig(L.countNode, { N: 4, width: 'HALF' });
  r.feed('CLK', ticks(3, 0.5)); r.feed('RST', [trig(1)]); r.settle();
  assert.equal(r.node.count(), 0);
  const div = r.out('DIV'); assert.equal(div.length, 1); assert.equal(div[0].time, 1); assert.equal(div[0].dur, 0.5 * 4 / 2);
  r.feed('CLK', [{ kind: 'tick', time: 1.5, dur: 0.5 }]); r.settle(); assert.equal(r.node.count(), 1);
  // N lowered below the count wraps to 0 at the next clock
  const w = rig(L.countNode, { N: 8 }); w.feed('CLK', ticks(6, 0.1, 0.1)); w.settle(); w.N = 4; w.feed('CLK', [trig(1)]); w.settle();
  assert.equal(w.node.count(), 0);
});

test('COUNT: DIV timing stays exact over 10,000 clocks', () => {
  const r = rig(L.countNode, { N: 5 }), per = 60 / 126 / 4;
  for (let i = 0; i < 10000; i += 250) { r.feed('CLK', ticks(250, per, i * per).map((e, k) => ({ ...e, step: i + k }))); r.settle(); }
  const div = r.out('DIV');
  assert.equal(div.length, 2000);
  div.forEach((e, k) => assert.ok(close(e.time, (5 * k + 4) * per), `DIV ${k}`));
  assert.ok(r.node.inbox.length === 0, 'nothing left queued');
});

// ---------------- TIMING ----------------
test('TIMING DELAY: every gate comes out Time later with the same length, level exact', () => {
  const r = rig(L.timingNode, { mode: 'DELAY', time: 0.3 });
  r.feed('IN', [gate(0, 0.1), gate(0.5, 0.2)]); r.settle(0.2);
  assert.equal(r.out('OUT').length, 0, 'nothing is sent before its time comes within the horizon');
  r.settle();
  assert.deepEqual(r.out('OUT').map(e => [e.time, e.dur]), [[0.3, 0.1], [0.8, 0.2]]);
  assert.deepEqual(r.lvl('GATE').slice(1), [[0.3, 1], [0.4, 0], [0.8, 1], [1, 0]]);
  assert.deepEqual(r.out('EOG').map(e => e.time), [0.4, 1]);
});

test('TIMING ONESHOT and STRETCH: retrigger and non-retrigger', () => {
  let r = rig(L.timingNode, { mode: 'ONESHOT', time: 0.5, retrig: false });
  r.feed('IN', [trig(0), trig(0.3), trig(0.6)]); r.settle();
  assert.deepEqual(r.lvl('GATE').slice(1), [[0, 1], [0.5, 0], [0.6, 1], [1.1, 0]], 'the rise at 0.3 is ignored');
  r = rig(L.timingNode, { mode: 'ONESHOT', time: 0.5, retrig: true });
  r.feed('IN', [trig(0), trig(0.3)]); r.settle();
  assert.deepEqual(r.lvl('GATE').slice(1), [[0, 1], [0.8, 0]], 'retrigger restarts the time');
  r = rig(L.timingNode, { mode: 'STRETCH', time: 0.5 });
  r.feed('IN', [gate(0, 0.1), gate(1, 0.8)]); r.settle();
  assert.deepEqual(r.lvl('GATE').slice(1), [[0, 1], [0.5, 0], [1, 1], [1.8, 0]], 'short gates stretch, long ones keep their length');
});

test('TIMING RATCHET: count and spacing exact at 126 BPM, with and without swing', () => {
  const per = 60 / 126;
  for (const swing of [0, 0.08]) {
    const r = rig(L.timingNode, { mode: 'RATCHET', count: 3 });
    r.feed('IN', [{ kind: 'tick', time: 1 + swing, dur: per }]); r.settle();
    const t = r.out('OUT').map(e => e.time);
    assert.equal(t.length, 3);
    t.forEach((x, i) => assert.ok(close(x, 1 + swing + i * per / 3), `hit ${i} swing ${swing}`));
    assert.ok(r.out('OUT').every(e => close(e.dur, per / 6)));
  }
  // a plain trigger uses the clock period measured on CLK
  const c = rig(L.timingNode, { mode: 'RATCHET', count: 4, patched: ['CLK'] });
  c.feed('CLK', [trig(0), trig(0.4)]); c.feed('IN', [trig(0.4)]); c.settle();
  assert.deepEqual(c.out('OUT').map(e => +e.time.toFixed(6)), [0.4, 0.5, 0.6, 0.7]);
});

test('TIMING MASK: only the allowed steps pass; RST + clock lands on step one', () => {
  const r = rig(L.timingNode, { mode: 'MASK', mask: 'x..x', patched: ['CLK'] });
  const cl = ticks(8, 0.125);
  r.feed('CLK', cl); r.feed('IN', cl.map(e => trig(e.time))); r.settle();
  assert.deepEqual(r.out('OUT').map(e => e.time), [0, 0.375, 0.5, 0.875]);
  r.feed('RST', [trig(1.25)]); r.feed('CLK', [trig(1)]); r.feed('IN', [trig(1), trig(1.25)]); r.feed('CLK', [trig(1.25)]); r.settle();
  assert.deepEqual(r.out('OUT').map(e => e.time).slice(4), [1, 1.25], 'the clock at 1 wraps to step one; the reset at 1.25 puts it back on step one');
  // without CLK, every IN moves the mask
  const s = rig(L.timingNode, { mode: 'MASK', mask: 'x.' });
  s.feed('IN', [trig(0), trig(1), trig(2), trig(3)]); s.settle();
  assert.deepEqual(s.out('OUT').map(e => e.time), [0, 2]);
});

test('TIMING: notes pass through, the queue is bounded, RST clears it', () => {
  const r = rig(L.timingNode, { mode: 'DELAY', time: 1 });
  r.feed('IN', [{ kind: 'note', time: 0, dur: 0.1, midi: 64, vel: 0.5 }]); r.settle();
  const o = r.out('OUT')[0]; assert.equal(o.midi, 64); assert.equal(o.kind, 'note'); assert.equal(o.vel, 0.5);
  const q = rig(L.timingNode, { mode: 'DELAY', time: 1.5 });
  q.feed('IN', Array.from({ length: 200 }, (_, i) => trig(i * 0.001))); q.settle(0.5);
  assert.ok(q.node.inbox.filter(e => e.kind === 'timer').length <= L.MAX_PENDING);
  q.feed('RST', [trig(0.6)]); q.settle(0.7);
  assert.equal(q.node.inbox.filter(e => e.kind === 'timer').length, 0); q.settle(); assert.equal(q.out('OUT').length, 0);
});
