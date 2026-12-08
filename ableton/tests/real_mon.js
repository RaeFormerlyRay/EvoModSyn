// Runs every module at once in the gen simulator (slot = base, as the UI's
// "every module" rack places them), patched from a MIDI voice, an LFO and the
// clock, and saves snapshots of the monitor buffer for ui_preview.js (REAL=1).
//   node tests/real_mon.js /tmp/real_mon.json
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { compile } = require('./gensim');
const { PATTERNS } = require('../ui/patterns');
const ROOT = path.join(__dirname, '..');
const code = execFileSync('python3', ['-c', 'import build; print(build.gen_code())'], { cwd: ROOT }).toString();
const cat = JSON.parse(execFileSync('python3', ['-c', 'import build, json; print(json.dumps(build.ui_catalog()))'], { cwd: ROOT }).toString());
const k = compile(code, { sr: 48000, buffers: { ctl: cat.CTL_SIZE, mon: cat.MON_SIZE } });
const ctl = k.buffers.ctl.ch[0], mon = k.buffers.mon.ch[0];
const M = {}; cat.modules.forEach(m => { M[m.id] = m; });
function add(id) {
  const m = M[id], s = m.base;
  ctl[cat.ACT + s] = 1;
  const vals = m.knobs.map(kn => kn.def); while (vals.length < cat.NP) vals.push(0);
  if (m.ui === 'steps') for (let j = 0; j < 16; j++) { vals[16 + j] = [0, 2, 4, 0, 7, 4, 2, 9, 0, 4, 7, 11, 9, 7, 4, 2][j] / 14; vals[32 + j] = j % 4 === 3 ? 0 : 1; vals[48 + j] = j % 8 === 0 ? 1 : 0; }
  if (PATTERNS[id]) PATTERNS[id](vals).forEach((v, i) => { vals[cat.PAT_AT + i] = v; });
  vals.forEach((v, j) => { ctl[s * cat.NP + j] = v; });
  return s;
}
function cable(src, out, dst, inp) { ctl[cat.CAB + dst * cat.NI + inp] = src * cat.NO + out + 1; }
cat.modules.forEach(m => add(m.id));
const cv = M.midicv.base, vo = M.voice.base, sw = M.swarm.base, pu = M.pulse.base;
cable(cv, 0, vo, 0); cable(cv, 1, vo, 1);
cat.modules.forEach(T => {
  if (['midicv', 'voice', 'swarm', 'pulse'].includes(T.id)) return;
  T.ins.forEach((inp, i) => {
    if (inp[1] === 'a') cable(vo, 0, T.base, i);
    else if (inp[1] === 'g') cable(i === 0 ? pu : cv, 1, T.base, i);
    else cable(i === 0 ? cv : sw, 0, T.base, i);
  });
});
ctl[cat.RUN] = 1;
let fifo = 0;
[0x90, 57, 100].forEach(b => { ctl[cat.FIFO + fifo] = (b + 1) / 4096; fifo++; ctl[cat.FIFO_WR] = fifo / 4096; });
let phase = 0;
const snaps = [];
const sr = 48000, total = Math.round(1.6 * sr), every = Math.round(0.033 * sr), from = Math.round(1.2 * sr);
for (let i = 0; i < total; i++) {
  phase += 120 / 240 / sr; if (phase >= 1) phase -= 1;
  k.main(phase, 0, 0, 0, 0, 0, 0, 0, 0);
  if (i >= from && (i - from) % every === 0) snaps.push(Array.from(mon, v => Math.round(v * 1e5) / 1e5));
}
fs.writeFileSync(process.argv[2] || '/tmp/real_mon.json', JSON.stringify(snaps));
console.log('snapshots', snaps.length);
