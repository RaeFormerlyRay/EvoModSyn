// cores.js: loads the studio modules without a browser and runs their sound cores as plain functions. Not a test file itself.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f + '.js'), 'utf8');
const FILES = [...fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').matchAll(/<script src="src\/([a-z0-9]+)\.js">/g)].map(m => m[1]).filter(f => /Studio\.define|S\.define\(/.test(src(f)));

function load(sr = 48000) {
  const specs = {}, box = { console, Math, Float32Array, Float64Array, Uint8Array, Int32Array, performance, DSP: { clamp: (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), NOTE_NAMES: [], SCALE_NAMES: [] }, Engine: { ctx: { sampleRate: sr }, Module: class {} }, UI: { customs: {}, h() {} }, Mods: { TYPES: {} }, Panels: { F: {} }, window: {}, document: {} };
  vm.createContext(box);
  vm.runInContext(src('hwcore') + '\n' + src('studio') + '\n;this.HW = HW; this.Studio = Studio;', box);
  const Studio = vm.runInContext('Studio', box), HW = vm.runInContext('HW', box); Studio.define = s => { specs[s.kind] = s; };
  for (const f of FILES) vm.runInContext(src(f), box, { filename: f + '.js' });
  // run one core for `sec` seconds. sig(i) → [left, right] or a number; key(i) → side-chain; events: [{t, ...}]
  const run = (kind, set, sig, sec = 1, { key = () => 0, events = [] } = {}) => {
    const sp = specs[kind], r = HW.runner(sr, sp.core, HW.Lib, Studio.Lib2), n = Math.floor(sr * sec / 128) * 128, L = new Float32Array(n), R = new Float32Array(n), cv = (sp.cvs || []).map(() => new Float32Array(n)); let seen = {};
    r.take({ set: { bpm: 120, ...defaults(sp), ...set } }); events.forEach(ev => r.take({ ev })); const a = new Float32Array(128), b = new Float32Array(128), k = new Float32Array(128);
    for (let p = 0; p < n; p += 128) { for (let i = 0; i < 128; i++) { const v = sig(p + i), two = Array.isArray(v); a[i] = two ? v[0] : v; b[i] = two ? v[1] : v; k[i] = key(p + i); } r.process(L.subarray(p, p + 128), R.subarray(p, p + 128), a, b, 128, p / sr, k, cv.map(c => c.subarray(p, p + 128))); if (p % 2048 === 0 && r.c.msg) seen = r.c.msg() || seen; }
    return { L, R, cv, seen, c: r.c };
  };
  return { specs, run, Studio, HW, sr };
}
// the values of the knobs as the panel sets them at the start
function defaults(sp) { const o = { type: 0 }; for (const [k, , q = {}] of sp.knobs) { if (q.steps) { o[k] = q.def || 0; continue; } const { min = 0, max = 1, def = 0.5 } = q; o[k] = q.curve === 'exp' ? min * Math.pow(max / min, def) : min + (max - min) * def; } return o; }
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const db = v => 20 * Math.log10(v + 1e-9);
// level of one frequency in x (Goertzel), as an amplitude
const tone = (x, f, sr, a = x.length >> 1) => { let re = 0, im = 0; const n = x.length - a; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), p = 2 * Math.PI * f * i / sr; re += x[a + i] * w * Math.cos(p); im += x[a + i] * w * Math.sin(p); } return 4 * Math.hypot(re, im) / n; };
module.exports = { load, defaults, rms, db, tone, FILES };
