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
// the same 8 s, 120 BPM loop the preview loads into the file buffers
const files = {};
for (let f = 0; f < cat.NF; f++) {
  const n = 44100 * 8, a = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / 44100, tb = t % 0.5, e = Math.exp(-tb * 18);
    a[i] = 0.7 * e * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-tb * 40)) * tb) + 0.12 * Math.sin(2 * Math.PI * (220 + f * 30) * t) * (0.6 + 0.4 * Math.sin(t * 1.3));
  }
  files['f' + f] = { n, ch: [a] };
}
const k = compile(code, { sr: 48000, buffers: Object.assign({ ctl: cat.CTL_SIZE, mon: cat.MON_SIZE }, files) });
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
cat.files.forEach(([mid, i, f]) => {
  const s = M[mid].base + i;
  ctl[s * cat.NP + cat.FILE_AT + f * 3] = 0.441;
  ctl[s * cat.NP + cat.FILE_AT + f * 3 + 1] = 120 / 300;
});
ctl[M.cdj.base * cat.NP + 0] = 1;
ctl[M.cdj.base * cat.NP + 24] = 1;
for (let d = 0; d < 2; d++) for (let j = 3; j < 13; j++) ctl[cat.CDJC + d * 16 + j] = -1;
for (let i = 0; i < cat.SCR_N; i++) {
  const u = i / cat.SCR_N;
  ctl[cat.SCR + i] = Math.sin(2 * Math.PI * u) * 0.7; ctl[cat.SCR + cat.SCR_N + i] = Math.sin(4 * Math.PI * u + 1) * 0.5;
}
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
