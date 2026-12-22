// Render a short demo of the rack's gen~ engine offline (through the test
// translator) to a WAV: MIDI-CV -> VOICE (acid) and MIDI DRUMS -> RHYTHM
// COMPOSER into the MIX DESK, driven by MIDI as Live would send it.
//   node ableton/tools/render_demo.js out.wav
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { compile } = require('../tests/gensim');

const ROOT = path.join(__dirname, '..');
const code = execFileSync('python3', ['-c', 'import build; print(build.gen_code())'], { cwd: ROOT }).toString();
const cat = JSON.parse(execFileSync('python3', ['-c', 'import build, json; print(json.dumps(build.ui_catalog()))'], { cwd: ROOT }).toString());
const SR = 44100;
const k = compile(code, { sr: SR, buffers: { ctl: cat.CTL_SIZE, mon: cat.MON_SIZE } });
const ctl = k.buffers.ctl.ch[0];
const T = {};
cat.modules.forEach(m => { T[m.id] = m; });
function add(id, i) { const m = T[id], s = m.base + (i || 0); ctl[cat.ACT + s] = 1; m.knobs.forEach((kn, j) => { ctl[s * 64 + j] = kn.def; }); return s; }
function knob(s, id, key, v) { ctl[s * 64 + T[id].knobs.findIndex(kn => kn.key === key)] = v; }
function cable(a, o, b, i) { ctl[cat.CAB + b * 8 + i] = a * 8 + o + 1; }
let fifo = 0;
function midi(port, bytes) { bytes.forEach(b => { ctl[cat.FIFO + fifo] = (port * 256 + b + 1) / 4096; fifo = (fifo + 1) % 1024; ctl[cat.FIFO_WR] = (fifo || 1024) / 4096; }); }

const cv = add('midicv'), vo = add('voice'), tr = add('miditrig'), dr = add('drums'), mx = add('mixdesk'), mo = add('monitor');
const lf = add('swarm');
knob(tr, 'miditrig', 'port', 1 / 8);
knob(vo, 'voice', 'model', 0);
knob(vo, 'voice', 'cut', 0.3);
knob(vo, 'voice', 'res', 0.72);
knob(vo, 'voice', 'envamt', 0.55);
knob(vo, 'voice', 'dec', 0.38);
knob(vo, 'voice', 'sus', 0.1);
knob(vo, 'voice', 'glide', 0.35);
knob(lf, 'swarm', 'sync', 3 / 7);
knob(lf, 'swarm', 'depth', 0.35);
cable(cv, 0, vo, 0); cable(cv, 1, vo, 1); cable(cv, 3, vo, 2); cable(lf, 0, vo, 3);
for (let i = 0; i < 8; i++) cable(tr, i, dr, i);
cable(vo, 0, mx, 0); cable(dr, 0, mx, 1); cable(mx, 0, mo, 0); cable(mx, 1, mo, 1);
knob(mx, 'mixdesk', 'sa1', 0.3); knob(mx, 'mixdesk', 'sb1', 0.2); knob(mx, 'mixdesk', 'sb2', 0.12);
knob(mx, 'mixdesk', 'lev2', 0.62);
knob(mx, 'mixdesk', 'dtime', 0.4);

const bpm = 124, bars = 8;
const sixteenth = 60 / bpm / 4;
const bass = [33, 33, 45, 33, 36, 33, 43, 33, 33, 45, 33, 40, 33, 38, 45, 31];
const acc = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
const rest = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0];
const events = [];
for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) {
  const t = (b * 16 + s) * sixteenth;
  const n = bass[s] + (b % 4 === 3 && s >= 8 ? 5 : 0);
  if (!rest[s]) {
    events.push([t, 0, [0x90, n, acc[s] ? 120 : 80]]);
    events.push([t + sixteenth * (s % 3 === 2 ? 1.05 : 0.5), 0, [0x80, n, 0]]);
  }
  if (s % 4 === 0) events.push([t, 1, [0x99, 36, 120]]);
  if (s % 8 === 4 && b >= 2) events.push([t, 1, [0x99, 38, 100]]);
  if (s % 2 === 1 && b >= 1) events.push([t, 1, [0x99, 39, s % 4 === 3 ? 90 : 55]]);
  if (s === 14 && b % 2 === 1) events.push([t, 1, [0x99, 40, 70]]);
  if (s === 15 && b === bars - 1) events.push([t, 1, [0x99, 42, 100]]);
}
events.sort((a, b) => a[0] - b[0]);
const total = Math.round((bars * 16 * sixteenth + 2) * SR);
ctl[cat.RUN] = 1;
const L = new Float32Array(total), R = new Float32Array(total);
let ev = 0, ph = 0;
for (let i = 0; i < total; i++) {
  const t = i / SR;
  while (ev < events.length && events[ev][0] <= t) { midi(events[ev][1], events[ev][2]); ev++; }
  ph += bpm / 240 / SR; if (ph >= 1) ph -= 1;
  const o = k.main(ph, 0);
  L[i] = o[0]; R[i] = o[1];
}
const out = process.argv[2] || '/tmp/patchmind_rack_demo.wav';
const buf = Buffer.alloc(44 + total * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + total * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(total * 4, 40);
let pk = 0;
for (let i = 0; i < total; i++) {
  pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
}
fs.writeFileSync(out, buf);
console.log('wrote', out, (total / SR).toFixed(1) + ' s, peak ' + pk.toFixed(3));
