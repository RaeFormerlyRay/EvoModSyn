// ------------------------------------------------------------ step patterns
// PRIME and TERRAIN patterns are worked out here from the knobs and written to
// hidden params (CAT.PAT_AT + step), so gen~ plays exactly what the screen
// shows. Shared with the Node tests. ES5 only.

function imul32(a, b) {
	var ah = (a >>> 16) & 0xffff, al = a & 0xffff, bh = (b >>> 16) & 0xffff, bl = b & 0xffff;
	return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
}
function primeHash(a, b) {
	var x = imul32(a * 374761393 + b * 668265263, 1274126177);
	x ^= x >>> 13;
	x = imul32(x, 1103515245);
	return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
var PRIME_BANKS = ['EUCLID', 'NUMERIC', 'TIMELINE', 'BREAK'];
var PRIME_LENS = [8, 12, 16, 24, 32];
var PRIME_TL = ['X..x..x...x.x...', 'X..x...x..x.x...', 'X..x..x...x..x..', 'X..x..x.X..x..x.', 'X.xx.xx.X.xx.xx.',
	'X..x..x...x...x.', 'X...x.x...x.x...', 'X..x..x...xx....', 'X.x.x..x.x.x..x.', 'X...x..x..x.x...'];
var PRIME_BR = ['....X..x.x..X...', '..x.X....x..X.x.', '....X.x...x.X..x', 'x...X..x..x.X...', '....X...x.x.X.x.',
	'..x.X..x...xX...', '.x..X....x..X..x', '....X.xx..x.X...'];
var PRIME_COUNT = [14, 15, 10, 8];
function primeFit(str, n) { var o = []; for (var i = 0; i < n; i++) { var ch = str.charAt(i % str.length); o.push(ch === 'X' ? 2 : (ch === 'x' ? 1 : 0)); } return o; }
function primeBase(bank, idx, n) {
	var o = [], i;
	if (bank === 0) {
		var k = 2 + idx % Math.max(1, n - 2), first = true;
		for (i = 0; i < n; i++) { var v = ((i * k) % n) < k ? 1 : 0; if (v && first) { v = 2; first = false; } o.push(v); }
		return o;
	}
	if (bank === 1) {
		var P = [3, 5, 7, 11, 13], D = [0.25, 0.4, 0.55], pr = P[idx % 5], dd = D[Math.floor(idx / 5) % 3];
		for (i = 0; i < n; i++) o.push(((i * pr) % n) < dd * n ? (i % 4 === 0 ? 2 : 1) : 0);
		return o;
	}
	if (bank === 2) return primeFit(PRIME_TL[idx % PRIME_TL.length], n);
	return primeFit(PRIME_BR[idx % PRIME_BR.length], n);
}
function primeDensity(p, f, salt) {
	var o = [];
	for (var s = 0; s < p.length; s++) {
		var v = p[s];
		if (f < 0.5) o.push(v === 2 || (v && primeHash(s, salt) < f * 2) ? v : 0);
		else o.push(v || (primeHash(s, salt + 7) < (f - 0.5) * 0.7 ? 1 : 0));
	}
	return o;
}
function primeChannel(ch, bank, idx, n, f) {
	var b = primeBase(bank, idx, n), o = [], i;
	if (ch === 0) return primeDensity(b, f, 11);
	if (ch === 1) { var r = Math.round(f * (n - 1)); for (i = 0; i < n; i++) o.push(b[((i - r) % n + n) % n]); return o; }
	if (ch === 2) return primeDensity(primeBase(bank, idx + 1 + Math.round(f * 3), n), 0.5 + f * 0.25, 23);
	for (i = 0; i < n; i++) o.push(b[i] ? 0 : (i % 2 ? 1 : 0));
	return primeDensity(o, f, 37);
}
// vals: the module's knob values. Returns 4 lanes and the step codes.
function primePattern(vals) {
	var bank = Math.round(vals[0] * 3), n = PRIME_LENS[Math.round(vals[2] * 4)];
	var idx = Math.floor(vals[1] * 0.999 * PRIME_COUNT[bank]);
	var lanes = [], codes = [], ch, i;
	for (ch = 0; ch < 4; ch++) lanes.push(primeChannel(ch, bank, idx, n, vals[3 + ch]));
	for (i = 0; i < 32; i++) {
		var c = 0;
		if (i < n) for (ch = 0; ch < 4; ch++) c += lanes[ch][i] * Math.pow(3, ch);
		codes.push(c / 81);
	}
	return { lanes: lanes, codes: codes, n: n, idx: idx, bank: bank };
}

function terrA(hits, ghost) {
	var o = [], i;
	for (i = 0; i < 16; i++) o.push(0);
	for (i = 0; i < hits.length; i++) o[hits[i][0]] = hits[i][1];
	if (ghost) for (i = 0; i < 16; i++) o[i] = Math.max(o[i], i % 2 ? ghost[0] : ghost[1]);
	return o;
}
var TERRAIN_ARCH = [
	[terrA([[0, 1], [4, 0.95], [8, 1], [12, 0.95], [14, 0.25], [7, 0.15]]), terrA([[4, 0.9], [12, 1], [15, 0.2], [10, 0.12]]), terrA([[2, 1], [6, 1], [10, 1], [14, 1]], [0.3, 0.12])],
	[terrA([[0, 1], [4, 0.9], [8, 1], [12, 0.9], [3, 0.35], [11, 0.3], [15, 0.2]]), terrA([[4, 0.7], [12, 0.85], [7, 0.25], [13, 0.2]]), terrA([[2, 0.95], [6, 0.95], [10, 0.95], [14, 0.95]], [0.55, 0.35])],
	[terrA([[0, 1], [6, 0.8], [10, 0.9], [3, 0.3], [13, 0.25]]), terrA([[4, 1], [12, 1], [9, 0.3], [15, 0.35], [7, 0.15]]), terrA([[0, 0.8], [4, 0.6], [8, 0.8], [12, 0.6]], [0.45, 0.3])],
	[terrA([[0, 1], [10, 0.95], [2, 0.35], [13, 0.3], [7, 0.2]]), terrA([[4, 1], [12, 1], [7, 0.3], [9, 0.35], [14, 0.25], [15, 0.2]]), terrA([[0, 0.9], [2, 0.7], [4, 0.9], [6, 0.7], [8, 0.9], [10, 0.7], [12, 0.9], [14, 0.7]], [0.35, 0])],
	[terrA([[0, 1], [11, 0.75], [3, 0.3], [14, 0.25]]), terrA([[8, 1], [15, 0.2], [6, 0.15]]), terrA([[0, 0.8], [4, 0.7], [8, 0.8], [12, 0.7]], [0.25, 0.4])]
];
function terrainPattern(vals) {
	var a = TERRAIN_ARCH[Math.round(vals[1] * 4)], y = vals[2], lanes = [[], [], []], codes = [], i, l;
	for (i = 0; i < 16; i++) {
		var c = 0;
		for (l = 0; l < 3; l++) {
			var h = a[l][i], tx = Math.sin((i + 1) * (l + 3) * 12.9898) * 43758.5453;
			tx = ((tx % 1) + 1) % 1;
			if (h < 0.5) h = h + y * 0.42 * tx * tx;
			h = Math.max(0, Math.min(1, h));
			var q = Math.round(h * 15);
			lanes[l].push(q);
			c += q * Math.pow(16, l);
		}
		codes.push(c / 4096);
	}
	return { lanes: lanes, codes: codes };
}
var PATTERNS = {
	prime: function (vals) { return primePattern(vals).codes; },
	terrain: function (vals) { return terrainPattern(vals).codes; }
};
if (typeof module !== 'undefined') module.exports = { PATTERNS: PATTERNS, primePattern: primePattern, terrainPattern: terrainPattern };
