// Unit tests for Duet's listening core (src/duet.js: DuetCore): tempo, chords, key, keys from a deck, loops.
// Signals are synthesized here (plucked strings, drums), so the test needs no audio files. Run: node --test tests/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '../src/duet.js'), 'utf8');
const SCALES = { MINOR: [0, 2, 3, 5, 7, 8, 10], MAJOR: [0, 2, 4, 5, 7, 9, 11] };
const sandbox = { DSP: { SCALES }, Math, Float32Array, Array, Object, String, Number, Set, Blob: function () {}, URL: {}, console };
vm.createContext(sandbox);
vm.runInContext(src.slice(0, src.indexOf('const Duet = (() =>')) + '\nthis.DuetCore = DuetCore;', sandbox);
const C = sandbox.DuetCore;
const SR = 48000;

// a deterministic random source and a Karplus-Strong string
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
function pluck(out, t, midi, amp) {
  const f = 440 * 2 ** ((midi - 69) / 12), p = Math.round(SR / f), buf = Float32Array.from({ length: p }, rnd), s = Math.round(t * SR), n = Math.min(out.length - s, SR * 0.9);
  for (let i = 0; i < n; i++) { const k = i % p, v = buf[k]; out[s + i] += v * amp; buf[k] = 0.996 * 0.5 * (v + buf[(k + 1) % p]); }
}
const CH = { Am: [45, 52, 57, 60, 64], F: [41, 48, 53, 57, 60], C: [48, 52, 55, 60, 64], G: [43, 47, 50, 55, 59] };
function strums(bpm, secs, prog = ['Am', 'F', 'C', 'G']) {
  const out = new Float32Array(SR * secs), beat = 60 / bpm, pat = [[0, 1], [1, 0.5], [1.5, 0.6], [2.5, 0.5], [3, 0.8], [3.5, 0.5]];
  for (let bar = 0; (bar + 1) * 4 * beat < secs - 1; bar++) for (const [b, a] of pat) CH[prog[bar % prog.length]].forEach((m, k) => pluck(out, 0.5 + (bar * 4 + b) * beat + k * 0.008, m, a * 0.1));
  return out;
}
function drums(bpm, secs) { // kick on every beat, hats off the beat: a full-track style pulse
  const out = new Float32Array(SR * secs), beat = 60 / bpm;
  for (let b = 0; (b + 1) * beat < secs; b++) {
    const s = Math.round((0.3 + b * beat) * SR); let ph = 0;
    for (let i = 0; i < SR * 0.3 && s + i < out.length; i++) { const t = i / SR; ph += (50 + 110 * Math.exp(-t * 30)) / SR; out[s + i] += Math.sin(2 * Math.PI * ph) * Math.exp(-t * 8) * 0.8; }
    const h = Math.round((0.3 + (b + 0.5) * beat) * SR); for (let i = 0; i < SR * 0.04 && h + i < out.length; i++) out[h + i] += rnd() * Math.exp(-i / SR * 70) * 0.15;
  }
  return out;
}

test('tempo: strummed guitar at 80, 96 and 128 BPM', () => {
  for (const bpm of [80, 96, 128]) {
    const { odf, fps } = C.odfFrames(strums(bpm, 12), SR, 512, 'GUITAR');
    const r = C.tempo(odf.slice(-Math.round(fps * 7)), fps, { prior: C.KINDS.GUITAR.prior });
    assert.ok(r, `${bpm}: a tempo`);
    assert.ok(Math.abs(r.bpm - bpm) / bpm < 0.03, `${bpm}: heard ${r.bpm.toFixed(1)}`);
  }
});

test('tempo: a full track (kick and hats) at 124 BPM', () => {
  const { odf, fps } = C.odfFrames(drums(124, 10), SR, 512, 'TRACK');
  const r = C.tempo(odf.slice(-Math.round(fps * 7)), fps, { prior: C.KINDS.TRACK.prior });
  assert.ok(Math.abs(r.bpm - 124) < 2, `heard ${r?.bpm}`);
});

test('chords: templates pick the right triad and quality from a chroma', () => {
  const chromaOf = notes => { const c = new Float32Array(12); notes.forEach((n, i) => { c[n % 12] += i ? 0.8 : 1; }); return c; };
  assert.equal(C.chord(chromaOf([57, 60, 64])).name, 'Am');
  assert.equal(C.chord(chromaOf([43, 47, 50])).name, 'G');
  assert.equal(C.chord(chromaOf([50, 53, 57, 60])).name, 'Dm7');
  assert.equal(C.chord(new Float32Array(12)), null);
});

test('chroma: a plucked A minor chord reads as Am from its spectrum', () => {
  // a crude dB spectrum of the chord's partials, the way an analyser would report it
  const fft = 8192, db = new Float32Array(fft / 2).fill(-120), bin = SR / fft;
  for (const m of CH.Am) for (let h = 1; h <= 5; h++) { const f = 440 * 2 ** ((m - 69) / 12) * h, i = Math.round(f / bin); if (i < db.length - 1) db[i] = Math.max(db[i], -20 - h * 7); }
  assert.equal(C.chord(C.chroma(db, SR, fft)).name, 'Am');
});

test('key: an A minor progression is A minor or its relative C major; the tonic chord tips it to A minor', () => {
  const acc = new Float32Array(12); for (const ch of ['Am', 'F', 'C', 'G', 'Am', 'Am']) for (const m of CH[ch]) acc[m % 12] += 1;
  const k = C.key(acc, { Am: 6, F: 2, C: 2, G: 2 });
  assert.equal(k.name, 'A minor');
});

test('deck keys: names, flats and Camelot codes', () => {
  assert.equal(C.parseKey('Am').name, 'A minor');
  assert.equal(C.parseKey('F# major').name, 'F# major');
  assert.equal(C.parseKey('Bbm').name, 'A# minor');
  assert.equal(C.parseKey('8A').name, 'A minor');
  assert.equal(C.parseKey('8B').name, 'C major');
  assert.equal(C.parseKey('nonsense'), null);
});

test('degrees: chord roots map into the band key', () => {
  const k = { root: 9, scale: 'MINOR' }; // A minor
  assert.equal(C.degreeIn(k, 9), 0); assert.equal(C.degreeIn(k, 5), 5); assert.equal(C.degreeIn(k, 0), 2); assert.equal(C.degreeIn(k, 7), 6);
  assert.equal(C.degreeIn(k, 1), null);
});

test('loops: a 4-bar progression is learned after two rounds, a 2-bar one after three', () => {
  const h = {}; ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'].forEach((c, i) => { h[i] = c; });
  assert.deepEqual({ ...C.findLoop(h, 7) }, { n: 4, anchor: 4 });
  const h2 = {}; ['Am', 'G', 'Am', 'G'].forEach((c, i) => { h2[i] = c; });
  assert.equal(C.findLoop(h2, 3), null);
  h2[4] = 'Am'; h2[5] = 'G'; assert.equal(C.findLoop(h2, 5).n, 2);
  const h3 = { 0: 'Am', 1: 'Am', 2: 'Am', 3: 'Am', 4: 'Am', 5: 'Am' }; assert.equal(C.findLoop(h3, 5), null); // a vamp is followed live
});
