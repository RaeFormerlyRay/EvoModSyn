// PatchMind Rack window: a jsui that draws the modules in 2000s VST panel style
// (brushed aluminium, anodised headers, glossy knobs, LCDs, hex-nut jacks) with
// patch cables, and writes knobs and cables into the shared control buffer
// that the gen~ engine reads. ES5 only (classic jsui engine).
// The catalogue below is filled in by ableton/build.py.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

inlets = 1;
outlets = 1;

var CAT = /*@CATALOG@*/null;
var PRESETS = /*@PRESETS@*/[];
var NP = CAT.NP, NI = CAT.NI, NO = CAT.NO;
var TYPES = CAT.modules;
var TYPE_BY_ID = {};
for (var ti = 0; ti < TYPES.length; ti++) { TYPES[ti].index = ti; TYPE_BY_ID[TYPES[ti].id] = TYPES[ti]; }

var W = 1280, H = 940;
var TOOL_H = 34, PH = 430, ROW_PITCH = 444, ROW0 = TOOL_H + 8, SCROLL_H = 14;
var DSP_Y = 48, DSP_H = 78, KNOB_TOP = 134;   // display screen and first knob row
var RACK_X0 = 10;

var ctlBuf = null, monBuf = null;
var mon = [];
var mods = [];          // {type, i, slot, x, row, vals[64], img, dirty}
var cab = {};           // dstSlot*8+inp -> srcSlot*8+out
var routes = [];        // knob modulation: {src: bus index, slot, k, depth, steps, t}
var cabT = {};          // cable key -> when it was placed (right-click a jack removes the newest)
var stamp = 0;
var monG = [];          // engine globals (meters, bars, tempo)
var frame = 0;
var bgImg = null, bgKey = '';
var scrollX = 0;
var cableAlpha = 0.85;
var focus = null;       // {m, k}
var drag = null;        // current drag action
var menuOpen = false;
var presetOpen = false;
var restored = false;
var status = '';
var statusT = 0;

// ------------------------------------------------------------ colours
function hex(c, a) {
	var r = parseInt(c.substr(1, 2), 16) / 255, g = parseInt(c.substr(3, 2), 16) / 255, b = parseInt(c.substr(5, 2), 16) / 255;
	return [r, g, b, a === undefined ? 1 : a];
}
function shade(c, f) {
	return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f), c[3]];
}
var KIND_COL = { a: hex('#e0453a'), c: hex('#2a6dff'), g: hex('#43c95a') };

// ------------------------------------------------------------ value text
function knobChoice(kn, v) {
	var n = kn.fmt[1].length;
	return Math.floor(v * (n - 1) + 0.5);
}
function fmtNum(x) {
	var a = Math.abs(x);
	if (a >= 1000) return (x / 1000).toFixed(a >= 10000 ? 1 : 2) + 'k';
	if (a >= 100) return x.toFixed(0);
	if (a >= 10) return x.toFixed(1);
	return x.toFixed(2);
}
function fmtVal(kn, v, m) {
	var f = kn.fmt, t = f[0];
	if (t === 'orate') return (m && m.vals[12] > 0.5) ? f[1][Math.round(v * (f[1].length - 1))] : (0.01 * Math.pow(4000, v)).toFixed(2) + ' Hz';
	if (t === 'morph') { var xm = v * (f[1].length - 1), km = Math.round(xm); return Math.abs(xm - km) < 0.12 ? f[1][km] : f[1][Math.floor(xm)] + '>' + f[1][Math.min(f[1].length - 1, Math.floor(xm) + 1)]; }
	if (t === 'list') return f[1][knobChoice(kn, v)];
	if (t.substr(0, 3) === 'cdj') return fmtCdj(kn, v, m);
	if (t === 'pct') return Math.round(v * 100) + '%';
	if (t === 'exp') return fmtNum(f[1] * Math.pow(f[2] / f[1], v)) + ' ' + f[3];
	if (t === 'lin') { var x = f[1] + (f[2] - f[1]) * v; return (f[3] === 'st' && x > 0 ? '+' : '') + fmtNum(x) + (f[3] ? ' ' + f[3] : ''); }
	if (t === 'int') { var n = f[2] - f[1]; var i = f[1] + Math.floor(v * n + 0.5); return (f[1] < 0 && i > 0 ? '+' : '') + i + (f[3] ? ' ' + f[3] : ''); }
	if (t === 'note') { var nn = f[1] + Math.floor(v * (f[2] - f[1]) + 0.5); return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][nn % 12] + (Math.floor(nn / 12) - 2); }
	if (t === 'wave') { return v < 0.02 ? 'SAW' : (v < 0.48 ? 'SAW>SQR' : (v < 0.52 ? 'SQUARE' : 'PULSE ' + Math.round((0.5 - (v - 0.5) * 0.85) * 100) + '%')); }
	return v.toFixed(2);
}
function knobSteps(kn) {
	var t = kn.fmt[0];
	if (t === 'list') return kn.fmt[1].length;
	if (t === 'int') return kn.fmt[2] - kn.fmt[1] + 1;
	if (t === 'note') return kn.fmt[2] - kn.fmt[1] + 1;
	return 0;
}

// ------------------------------------------------------------ layout
var KNOB_SIZES = [[62, 64, 16], [54, 58, 14], [48, 52, 12], [42, 48, 10]];
function layoutModule(m) {
	var T = m.type, w = T.w, L = { knobs: [], ins: [], outs: [], steps: null, meter: null };
	var perRow = Math.max(1, Math.floor((w - 16) / 38));
	var nI = T.ins.length, nO = T.outs.length, jrows, y, k, i, x0;
	var jackTop;
	if (nI + nO + (nI && nO ? 1 : 0) <= perRow) {
		jrows = (nI + nO) ? 1 : 0;
		jackTop = PH - 10 - jrows * 46;
		var tot = nI + nO + (nI && nO ? 1 : 0);
		x0 = (w - tot * 38) / 2 + 19;
		for (i = 0; i < nI; i++) L.ins.push([x0 + i * 38, jackTop + 28]);
		for (i = 0; i < nO; i++) L.outs.push([x0 + (nI + (nI ? 1 : 0) + i) * 38, jackTop + 28]);
		L.inPlate = nI ? [x0 - 19, jackTop + 2, nI * 38, 44] : null;
		L.outPlate = nO ? [x0 - 19 + (nI + (nI ? 1 : 0)) * 38, jackTop + 2, nO * 38, 44] : null;
	} else {
		var ri = Math.ceil(nI / perRow), ro = Math.ceil(nO / perRow);
		jrows = ri + ro;
		jackTop = PH - 10 - jrows * 46;
		y = jackTop;
		var cols = Math.min(perRow, Math.max(nI, 1));
		x0 = (w - cols * 38) / 2 + 19;
		for (i = 0; i < nI; i++) L.ins.push([x0 + (i % perRow) * 38, y + 28 + Math.floor(i / perRow) * 46]);
		L.inPlate = nI ? [x0 - 19, y + 2, cols * 38, ri * 46 - 2] : null;
		y += ri * 46;
		cols = Math.min(perRow, Math.max(nO, 1));
		x0 = (w - cols * 38) / 2 + 19;
		for (i = 0; i < nO; i++) L.outs.push([x0 + (i % perRow) * 38, y + 28 + Math.floor(i / perRow) * 46]);
		L.outPlate = nO ? [x0 - 19, y + 2, cols * 38, ro * 46 - 2] : null;
	}
	L.jackTop = jackTop;
	if (T.ui === 'cdj') return cdjLayout(m, L);
	var top = KNOB_TOP, avail = jackTop - 6 - top;
	var nk = T.knobs.length;
	if (T.ui === 'steps') avail -= 118;
	if (T.ui === 'perf') avail -= 118;
	if (T.ui === 'meter') avail -= 120;
	if (T.ui === 'mixer') {
		// six channel strips on the left, effects on the right
		var cw = 50, ch = 52, r = 12;
		for (k = 0; k < 24; k++) {
			var c = Math.floor(k / 4), rr = k % 4;
			L.knobs.push([14 + cw / 2 + c * cw, top + 18 + rr * ch, r]);
		}
		for (k = 24; k < nk; k++) {
			var j = k - 24;
			L.knobs.push([330 + 30 + (j % 3) * 62, top + 20 + Math.floor(j / 3) * 64, 16]);
		}
		L.strips = true;
		return L;
	}
	for (var si = 0; si < KNOB_SIZES.length; si++) {
		var S = KNOB_SIZES[si];
		var cols2 = Math.max(1, Math.min(nk, Math.floor((w - 12) / S[0])));
		var rows = Math.ceil(nk / cols2);
		if (rows * S[1] <= avail || si === KNOB_SIZES.length - 1) {
			var cw2 = (w - 12) / cols2;
			for (k = 0; k < nk; k++) {
				var rowk = Math.floor(k / cols2), colk = k % cols2;
				var inRow = Math.min(cols2, nk - rowk * cols2);
				var off = (cols2 - inRow) * cw2 / 2;
				L.knobs.push([6 + off + cw2 * (colk + 0.5), top + S[2] + 6 + rowk * S[1], S[2]]);
			}
			L.knobBottom = top + rows * S[1];
			break;
		}
	}
	if (T.ui === 'steps') L.steps = [12, L.knobBottom + 6, w - 24, 110];
	if (T.ui === 'perf') L.perf = [12, L.knobBottom + 6, w - 24, 110];
	if (T.ui === 'meter') L.meter = [w / 2 - 30, L.knobBottom + 6, 60, 112];
	return L;
}

// ------------------------------------------------------------ module records
function slotOf(T, i) { return T.base + i; }
function newModule(T, i, x, row) {
	var m = { type: T, i: i, slot: slotOf(T, i), x: x, row: row, vals: [], img: null, dirty: true, h: {}, d: null };
	for (var k = 0; k < NP; k++) m.vals.push(0);
	for (k = 0; k < T.knobs.length; k++) m.vals[k] = T.knobs[k].def;
	if (T.ui === 'perf') { applyPerfPreset(m, 0); applyPerfPreset(m, 1); }
	if (PATTERNS[T.id]) updatePattern(m, false);
	if (T.ui === 'steps') {
		for (k = 0; k < 16; k++) { m.vals[16 + k] = [0, 2, 4, 0, 7, 4, 2, 9, 0, 4, 7, 11, 9, 7, 4, 2][k] / 14; m.vals[32 + k] = (k % 4 === 3) ? 0 : 1; m.vals[48 + k] = (k % 8 === 0) ? 1 : 0; }
	}
	if (T.ui === 'pad') {
		// a starting gesture: a slow loop round the pad
		var gx = [], gy = [];
		for (k = 0; k < CAT.SCR_N; k++) { var u = k / CAT.SCR_N; gx.push(Math.round(Math.sin(2 * Math.PI * u) * 700) / 1000); gy.push(Math.round(Math.sin(4 * Math.PI * u + 1) * 500) / 1000); }
		m.g = { x: gx, y: gy };
	}
	if (T.ui === 'cdj') m.cues = cdjNewCues();
	m.L = layoutModule(m);
	return m;
}
function freeIndex(T) {
	for (var i = 0; i < T.count; i++) {
		var used = false;
		for (var j = 0; j < mods.length; j++) if (mods[j].type === T && mods[j].i === i) used = true;
		if (!used) return i;
	}
	return -1;
}
function rowEnd(row) {
	var e = RACK_X0;
	for (var j = 0; j < mods.length; j++) if (mods[j].row === row) e = Math.max(e, mods[j].x + mods[j].type.w + 4);
	return e;
}
function addModule(T, row, x) {
	var i = freeIndex(T);
	if (i < 0) { say('All ' + T.count + ' ' + T.name + ' slots are in use'); return null; }
	if (row === undefined) row = rowEnd(0) <= rowEnd(1) ? 0 : 1;
	if (x === undefined) x = rowEnd(row);
	var m = newModule(T, i, x, row);
	mods.push(m);
	packRow(row);
	writeModule(m);
	return m;
}
function removeModule(m) {
	var k;
	for (k in cab) {
		if (Math.floor(k / NI) === m.slot || Math.floor(cab[k] / NO) === m.slot) delete cab[k];
	}
	for (k = routes.length - 1; k >= 0; k--) if (routes[k].slot === m.slot || Math.floor(routes[k].src / NO) === m.slot) routes.splice(k, 1);
	writeRoutes();
	for (k = 0; k < mods.length; k++) if (mods[k] === m) { mods.splice(k, 1); break; }
	if (ctlBuf) {
		ctlBuf.poke(1, CAT.ACT + m.slot, 0);
		for (k = 0; k < NI; k++) ctlBuf.poke(1, CAT.CAB + m.slot * NI + k, 0);
	}
	writeCables();
	packRow(m.row);
	changed();
}
function packRow(row) {
	var list = [];
	for (var j = 0; j < mods.length; j++) if (mods[j].row === row) list.push(mods[j]);
	list.sort(function (a, b) { return a.x - b.x; });
	var x = RACK_X0;
	for (j = 0; j < list.length; j++) {
		if (list[j].x < x) list[j].x = x;
		x = list[j].x + list[j].type.w + 4;
	}
}
function moduleAtSlot(s) {
	for (var j = 0; j < mods.length; j++) if (mods[j].slot === s) return mods[j];
	return null;
}

// ------------------------------------------------------------ buffer writes
// PRIME / TERRAIN: rewrite the hidden step params from the knobs
function updatePattern(m, write) {
	var f = PATTERNS[m.type.id];
	if (!f) return;
	var codes = f(m.vals);
	for (var i = 0; i < codes.length; i++) {
		if (m.vals[CAT.PAT_AT + i] !== codes[i]) { m.vals[CAT.PAT_AT + i] = codes[i]; if (write) writeParam(m, CAT.PAT_AT + i); }
	}
}
function writeParam(m, k) {
	if (ctlBuf) ctlBuf.poke(1, m.slot * NP + k, m.vals[k]);
}
function writeModule(m) {
	if (!ctlBuf) return;
	var a = [];
	for (var k = 0; k < NP; k++) a.push(m.vals[k]);
	ctlBuf.poke(1, m.slot * NP, a);
	ctlBuf.poke(1, CAT.ACT + m.slot, 1);
	if (m.g) writeGesture(m);
	if (m.cues) cdjWriteCues(m);
}
function writeCables() {
	if (!ctlBuf) return;
	var a = [];
	for (var k = 0; k < CAT.NS * NI; k++) a.push(cab[k] === undefined ? 0 : cab[k] + 1);
	ctlBuf.poke(1, CAT.CAB, a);
}
function writeAll() {
	if (!ctlBuf) return;
	var z = [];
	for (var k = 0; k < CAT.NS; k++) z.push(0);
	ctlBuf.poke(1, CAT.ACT, z);
	for (k = 0; k < mods.length; k++) writeModule(mods[k]);
	writeCables();
	writeRoutes();
}

// ------------------------------------------------------------ state
var saveTask = new Task(function () { emitState(); }, this);
function changed() {
	saveTask.cancel();
	saveTask.schedule(400);
	mgraphics.redraw();
}
// a switch flipped by a cable: save later, without forcing an extra redraw
function changedQuiet() {
	saveTask.cancel();
	saveTask.schedule(1500);
}

// ------------------------------------------------------------ knob modulation
function srcKind(src) {
	var sm = moduleAtSlot(Math.floor(src / NO));
	return sm ? sm.type.outs[src % NO][1] : 'c';
}
function routesOn(slot, k) {
	var out = [];
	for (var r = 0; r < routes.length; r++) if (routes[r].slot === slot && routes[r].k === k) out.push(routes[r]);
	return out;
}
function modSum(slot, k) {
	var s = 0;
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (R.slot === slot && R.k === k && R.steps < 2) s += R.depth * monVal(Math.floor(R.src / NO), R.src % NO);
	}
	return s;
}
function addRoute(src, m, k) {
	var kn = m.type.knobs[k];
	for (var r = 0; r < routes.length; r++) if (routes[r].src === src && routes[r].slot === m.slot && routes[r].k === k) return routes[r];
	if (routes.length >= CAT.NMOD) { say('All ' + CAT.NMOD + ' knob modulations are in use'); return null; }
	var steps = 0;
	if (!kn) { if (!isStepToggle(m, k)) return null; steps = 2; }
	else if (srcKind(src) === 'g' && kn.fmt[0] === 'list') steps = kn.fmt[1].length;
	var R = { src: src, slot: m.slot, k: k, depth: steps ? 1 : 0.5, steps: steps, t: ++stamp };
	routes.push(R);
	writeRoutes();
	say(kn ? (steps ? kn.label + ': each gate ' + (steps === 2 ? 'flips it' : 'steps it') : kn.label + ': modulated. Hold Ctrl and drag the knob to set the range') : 'Step modulated');
	return R;
}
function isStepToggle(m, k) { return m.type.ui === 'steps' && k >= 32 && k < 64; }
function removeRoute(R) {
	for (var r = 0; r < routes.length; r++) if (routes[r] === R) { routes.splice(r, 1); break; }
	writeRoutes();
}
function writeRoutes() {
	if (!ctlBuf) return;
	var a = [];
	for (var r = 0; r < CAT.NMOD; r++) {
		var R = routes[r];
		if (R) a.push(R.src + 1, R.slot * NP + R.k + 1, R.depth, R.steps);
		else a.push(0, 0, 0, 0);
	}
	ctlBuf.poke(1, CAT.MOD, a);
}
// where a modulation cable plugs into a knob (or a sequencer step button)
function modPlugPos(m, k) {
	if (k < m.type.knobs.length) {
		var kp = m.L.knobs[k];
		if (!kp) return [0, 0];
		if (isToggle(m.type.knobs[k])) { var ts = toggleSize(kp); return [kp[0] + ts[0] / 2 - 3, kp[1] - ts[1] / 2 + 1]; }
		return [kp[0], kp[1]];
	}
	var S = m.L.steps, cw = S[2] / 16, st = (k - 32) % 16;
	return [S[0] + st * cw + cw / 2, S[1] + (k < 48 ? 82 : 97)];
}
function stateList() {
	var a = [3, mods.length];
	for (var j = 0; j < mods.length; j++) {
		var m = mods[j];
		a.push(m.type.index, m.i, Math.round(m.x), m.row);
		for (var k = 0; k < NP; k++) a.push(Math.round(m.vals[k] * 10000) / 10000);
	}
	var keys = [];
	for (var c in cab) keys.push(+c);
	a.push(keys.length);
	for (j = 0; j < keys.length; j++) a.push(keys[j], cab[keys[j]]);
	a.push(Math.round(cableAlpha * 100));
	a.push(routes.length);
	for (j = 0; j < routes.length; j++) a.push(routes[j].src, routes[j].slot, routes[j].k, Math.round(routes[j].depth * 1000), routes[j].steps);
	return a.concat(extraState());
}
function emitState() {
	outlet(0, ['state'].concat(stateList()));
}
function loadList(a) {
	if (!a || a.length < 2 || (a[0] !== 1 && a[0] !== 2 && a[0] !== 3)) return false;
	var p = 1, n = a[p++];
	var nm = [];
	for (var j = 0; j < n; j++) {
		var T = TYPES[a[p++]], i = a[p++], x = a[p++], row = a[p++];
		if (!T) return false;
		var m = newModule(T, i, x, row);
		for (var k = 0; k < NP; k++) m.vals[k] = a[p++];
		if (PATTERNS[T.id]) updatePattern(m, false);
		nm.push(m);
	}
	var nc = a[p++], nc2 = {};
	for (j = 0; j < nc; j++) { var d = a[p++]; nc2[d] = a[p++]; }
	if (p < a.length) cableAlpha = a[p++] / 100;
	var nr = [];
	if (a[0] >= 2 && p < a.length) {
		var cnt = a[p++];
		for (j = 0; j < cnt; j++) { nr.push({ src: a[p], slot: a[p + 1], k: a[p + 2], depth: a[p + 3] / 1000, steps: a[p + 4] }); p += 5; }
	}
	mods = nm;
	cab = nc2;
	routes = nr;
	if (a[0] >= 3 && p < a.length) loadExtra(a, p);
	else { files = {}; fileInfo = {}; }
	writeAll();
	mgraphics.redraw();
	return true;
}
function restore() {
	var a = arrayfromargs(arguments);
	if (loadList(a)) { restored = true; say('Rack restored'); }
}
function savefile(path) {
	var s = JSON.stringify({ patchmind_rack: 1, state: stateList() });
	var f = new File(path, 'write', 'TEXT');
	if (!f.isopen) { say('Could not write ' + path); return; }
	f.eof = 0;
	for (var i = 0; i < s.length; i += 4000) f.writestring(s.substr(i, 4000));
	f.close();
	say('Saved');
}
function loadfile(path) {
	var f = new File(path, 'read', 'TEXT');
	if (!f.isopen) { say('Could not open ' + path); return; }
	var s = '';
	while (f.position < f.eof) s += f.readstring(4000);
	f.close();
	try {
		var o = JSON.parse(s);
		if (loadList(o.state)) { say('Loaded'); changed(); }
	} catch (e) { say('Not a PatchMind rack file'); }
}

// ------------------------------------------------------------ starter patch
function initPatch() {
	mods = [];
	cab = {};
	routes = [];
	var cv = addModule(TYPE_BY_ID.midicv, 0, RACK_X0);
	var vo = addModule(TYPE_BY_ID.voice, 0);
	var en = addModule(TYPE_BY_ID.contour, 0);
	var lf = addModule(TYPE_BY_ID.swarm, 0);
	var tr = addModule(TYPE_BY_ID.miditrig, 1, RACK_X0);
	var dr = addModule(TYPE_BY_ID.drums, 1);
	var mx = addModule(TYPE_BY_ID.mixdesk, 1);
	var mo = addModule(TYPE_BY_ID.monitor, 1);
	addModule(TYPE_BY_ID.pulse, 0);
	tr.vals[0] = 1 / 8;        // drums listen to PatchMind MIDI Send 1
	lf.vals[3] = 0.25;
	en.vals[5] = 0.6;
	connect(cv.slot, 0, vo.slot, 0);
	connect(cv.slot, 1, vo.slot, 1);
	connect(cv.slot, 3, vo.slot, 2);
	connect(lf.slot, 0, vo.slot, 3);
	connect(vo.slot, 0, mx.slot, 0);
	for (var k = 0; k < 8; k++) connect(tr.slot, k, dr.slot, k);
	connect(dr.slot, 0, mx.slot, 1);
	connect(mx.slot, 0, mo.slot, 0);
	connect(mx.slot, 1, mo.slot, 1);
	mx.vals[4] = 0.75;
	mx.vals[2] = 0.2;
	addRoute(lf.slot * NO + 1, vo, 13).depth = 0.12;   // slow triangle onto DRIVE: shows knob modulation
	for (k = 0; k < mods.length; k++) writeModule(mods[k]);
	writeCables();
	changed();
}
function connect(srcSlot, out, dstSlot, inp) {
	cab[dstSlot * NI + inp] = srcSlot * NO + out;
}

// ------------------------------------------------------------ messages from Max
function set_buffers(a, b) {
	ctlBuf = new Buffer(a);
	monBuf = new Buffer(b);
	fileBufs = [];
	for (var fi = 2; fi < arguments.length; fi++) fileBufs.push(new Buffer(arguments[fi]));
	loadWaitingFiles();
	writeAll();
	if (!restored && mods.length === 0) {
		var t = new Task(function () { if (!restored && mods.length === 0) initPatch(); }, this);
		t.schedule(700);
	}
	writeRoutes();
	pollTask.cancel();
	pollTask.interval = 33;
	pollTask.repeat();
}
// 30 frames a second: read the engine feed for what is on screen, step the
// display histories, pick up switches that cables flipped, redraw
var pollTask = new Task(function () {
	frame++;
	if (monBuf) {
		var v = monBuf.peek(1, 0, CAT.MON_G + 16);
		mon = (typeof v === 'number') ? [v] : v;
		monG = mon.slice(CAT.MON_G, CAT.MON_G + 16);
		for (var j = 0; j < mods.length; j++) {
			var m = mods[j];
			if (!visible(m)) continue;
			var dv = monBuf.peek(1, CAT.DISP + m.slot * 128, 128);
			m.d = (typeof dv === 'number') ? [dv] : dv;
			var D = DISPLAYS[m.type.id];
			if (D) {
				if (D.poll) D.poll(m);
				if (m.type.id === 'midicv') { histPush(m, 'pitch', m.d[64] || 0, 64); histPush(m, 'gate', m.d[65] > 0.5 ? 1 : 0, 64); }
			}
		}
	}
	if (ctlBuf) {
		for (var q = 0; q < mods.length; q++) if (mods[q].L.cdj) cdjPoll(mods[q]);
		for (var r = 0; r < routes.length; r++) {
			var R = routes[r];
			if (R.steps < 2) continue;
			var mm = moduleAtSlot(R.slot);
			var cv = ctlBuf.peek(1, R.slot * NP + R.k, 1);
			if (mm && typeof cv === 'number' && cv !== mm.vals[R.k]) { mm.vals[R.k] = cv; mm.dirty = true; changedQuiet(); updatePattern(mm, true); }
		}
	}
	if (statusT > 0) statusT--;
	mgraphics.redraw();
}, this);
function visible(m) { var mx = m.x - scrollX; return !(mx > W || mx + m.type.w < 0); }
function say(s) { status = s; statusT = 60; mgraphics.redraw(); }
function bang() { mgraphics.redraw(); }

// ------------------------------------------------------------ drawing helpers
var G = mgraphics;
function rgba(g, c, a) { g.set_source_rgba(c[0], c[1], c[2], a === undefined ? c[3] : a); }
function rrect(g, x, y, w, h, r) { g.rectangle_rounded(x, y, w, h, r * 2, r * 2); }
function text(g, s, x, y, size, col, align, bold, slant) {
	g.select_font_face('Arial', slant || 'normal', bold ? 'bold' : 'normal');
	g.set_font_size(size);
	var tw = g.text_measure(s)[0];
	var xx = align === 'c' ? x - tw / 2 : (align === 'r' ? x - tw : x);
	rgba(g, col);
	g.move_to(xx, y);
	g.show_text(s);
	return tw;
}
function emboss(g, s, x, y, size, col, align, bold) {
	text(g, s, x, y + 1, size, [1, 1, 1, 0.55], align, bold);
	text(g, s, x, y, size, col, align, bold);
}
function lin(g, x1, y1, x2, y2, stops) {
	var p = g.pattern_create_linear(x1, y1, x2, y2);
	for (var i = 0; i < stops.length; i++) p.add_color_stop_rgba(stops[i][0], stops[i][1][0], stops[i][1][1], stops[i][1][2], stops[i][1][3]);
	g.set_source(p);
}
function rad(g, x0, y0, r0, x1, y1, r1, stops) {
	var p = g.pattern_create_radial(x0, y0, r0, x1, y1, r1);
	for (var i = 0; i < stops.length; i++) p.add_color_stop_rgba(stops[i][0], stops[i][1][0], stops[i][1][1], stops[i][1][2], stops[i][1][3]);
	g.set_source(p);
}
function screw(g, x, y) {
	g.ellipse(x - 5, y - 5, 10, 10);
	rad(g, x - 2, y - 2, 0.5, x, y, 6, [[0, [1, 1, 1, 1]], [0.5, [0.72, 0.74, 0.77, 1]], [1, [0.35, 0.37, 0.4, 1]]]);
	g.fill();
	g.set_line_width(1);
	g.set_source_rgba(0, 0, 0, 0.45);
	g.ellipse(x - 5, y - 5, 10, 10);
	g.stroke();
	g.set_line_width(1.6);
	g.set_source_rgba(0.15, 0.15, 0.17, 0.85);
	g.move_to(x - 3.2, y - 1.2); g.line_to(x + 3.2, y + 1.2);
	g.move_to(x - 1.2, y + 3.2); g.line_to(x + 1.2, y - 3.2);
	g.stroke();
}
// deterministic pseudo-random for the brushed texture
var seed = 1;
function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

function drawKnob(g, x, y, r, v, col, kn, solid) {
	// shadow and skirt
	if (!solid) {
		g.ellipse(x - r - 3, y - r - 1, 2 * r + 6, 2 * r + 7);
		g.set_source_rgba(0, 0, 0, 0.28);
		g.fill();
	}
	// LED ring track
	var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
	if (solid) {
		// cover the ring drawn in the cached panel
		g.set_line_width(Math.max(2, r * 0.18) + 2);
		g.set_line_cap('round');
		g.set_source_rgba(0.1, 0.1, 0.12, 1);
		g.arc(x, y, r + 3.5, a0, a1);
		g.stroke();
	}
	g.set_line_width(Math.max(2, r * 0.18));
	g.set_line_cap('round');
	g.set_source_rgba(0.1, 0.1, 0.12, 0.85);
	g.arc(x, y, r + 3.5, a0, a1);
	g.stroke();
	var bip = kn && kn.fmt[0] === 'lin' && kn.fmt[1] < 0;
	var av = a0 + (a1 - a0) * v;
	rgba(g, col);
	if (bip) {
		var am = (a0 + a1) / 2;
		if (av >= am) g.arc(x, y, r + 3.5, am, av); else g.arc(x, y, r + 3.5, av, am);
	} else {
		g.arc(x, y, r + 3.5, a0, Math.max(a0 + 0.001, av));
	}
	g.stroke();
	// metal skirt
	g.ellipse(x - r, y - r, 2 * r, 2 * r);
	lin(g, x, y - r, x, y + r, [[0, [0.92, 0.93, 0.95, 1]], [0.5, [0.55, 0.57, 0.6, 1]], [1, [0.25, 0.26, 0.28, 1]]]);
	g.fill();
	// glossy cap
	var rc = r * 0.78;
	g.ellipse(x - rc, y - rc, 2 * rc, 2 * rc);
	rad(g, x - rc * 0.35, y - rc * 0.45, rc * 0.1, x, y, rc * 1.05, [[0, [0.55, 0.57, 0.62, 1]], [0.55, [0.16, 0.17, 0.2, 1]], [1, [0.05, 0.05, 0.07, 1]]]);
	g.fill();
	// specular highlight
	g.ellipse(x - rc * 0.62, y - rc * 0.82, rc * 1.24, rc * 0.8);
	lin(g, x, y - rc, x, y - rc * 0.1, [[0, [1, 1, 1, 0.42]], [1, [1, 1, 1, 0]]]);
	g.fill();
	// pointer
	var ang = a0 + (a1 - a0) * v;
	g.set_line_width(Math.max(1.6, r * 0.13));
	g.set_source_rgba(1, 1, 1, 0.95);
	g.move_to(x + Math.cos(ang) * rc * 0.25, y + Math.sin(ang) * rc * 0.25);
	g.line_to(x + Math.cos(ang) * rc * 0.92, y + Math.sin(ang) * rc * 0.92);
	g.stroke();
	g.set_line_cap('butt');
}
function drawJack(g, x, y, kind) {
	// hex nut
	var r = 9.5;
	g.move_to(x + r, y);
	for (var i = 1; i < 6; i++) g.line_to(x + Math.cos(i * Math.PI / 3) * r, y + Math.sin(i * Math.PI / 3) * r);
	g.close_path();
	lin(g, x - r, y - r, x + r, y + r, [[0, [0.97, 0.97, 0.98, 1]], [0.5, [0.66, 0.68, 0.71, 1]], [1, [0.36, 0.37, 0.4, 1]]]);
	g.fill_preserve();
	g.set_source_rgba(0, 0, 0, 0.5);
	g.set_line_width(0.8);
	g.stroke();
	// coloured ring = signal kind
	g.ellipse(x - 6.5, y - 6.5, 13, 13);
	rgba(g, KIND_COL[kind]);
	g.fill();
	g.ellipse(x - 4.6, y - 4.6, 9.2, 9.2);
	rad(g, x, y + 1, 0.5, x, y, 5, [[0, [0, 0, 0, 1]], [1, [0.18, 0.18, 0.2, 1]]]);
	g.fill();
}
function drawLCD(g, x, y, w, h) {
	rrect(g, x - 1, y - 1, w + 2, h + 2, 4);
	g.set_source_rgba(1, 1, 1, 0.5);
	g.fill();
	rrect(g, x, y, w, h, 3);
	lin(g, x, y, x, y + h, [[0, [0.04, 0.09, 0.16, 1]], [1, [0.08, 0.2, 0.32, 1]]]);
	g.fill();
	rrect(g, x, y, w, h * 0.45, 3);
	g.set_source_rgba(1, 1, 1, 0.06);
	g.fill();
}
var LCD_TXT = [0.45, 0.88, 1, 1];

// ------------------------------------------------------------ module panel art (cached)
// static layer: metal, header, screen, labels, jacks (built once per module)
function renderBg(m) {
	var T = m.type, w = T.w, h = PH, L = m.L;
	var g = new MGraphics(w, h);
	g.relative_coords = 0;
	g.autofill = 0;
	var col = hex(T.color);
	// body: brushed aluminium
	rrect(g, 0, 0, w, h, 6);
	lin(g, 0, 0, 0, h, [[0, [0.86, 0.87, 0.89, 1]], [0.5, [0.76, 0.77, 0.8, 1]], [1, [0.64, 0.66, 0.69, 1]]]);
	g.fill();
	seed = 7 + m.slot * 131;
	g.set_line_width(1);
	for (var yy = 2; yy < h - 2; yy += 1) {
		var a = rnd() * 0.07;
		g.set_source_rgba(rnd() > 0.5 ? 1 : 0, rnd() > 0.5 ? 1 : 0.02, 1, a * 0.9);
		var xs = rnd() * w * 0.3, xe = w - rnd() * w * 0.3;
		g.move_to(xs, yy + 0.5);
		g.line_to(xe, yy + 0.5);
		g.stroke();
	}
	// bevel
	g.set_line_width(2);
	rrect(g, 1, 1, w - 2, h - 2, 6);
	g.set_source_rgba(1, 1, 1, 0.6);
	g.stroke();
	g.set_line_width(1);
	rrect(g, 0.5, 0.5, w - 1, h - 1, 6);
	g.set_source_rgba(0.1, 0.1, 0.12, 0.8);
	g.stroke();
	// anodised header with gloss
	rrect(g, 5, 5, w - 10, 38, 5);
	lin(g, 0, 5, 0, 43, [[0, shade(col, 1.25)], [0.48, shade(col, 0.95)], [0.52, shade(col, 0.78)], [1, shade(col, 0.55)]]);
	g.fill();
	rrect(g, 6, 6, w - 12, 17, 4);
	lin(g, 0, 6, 0, 23, [[0, [1, 1, 1, 0.55]], [1, [1, 1, 1, 0.08]]]);
	g.fill();
	rrect(g, 5.5, 5.5, w - 11, 37, 5);
	g.set_source_rgba(0, 0, 0, 0.5);
	g.stroke();
	var light = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 0.7;
	var tc = light ? [0.1, 0.12, 0.16, 1] : [1, 1, 1, 1];
	text(g, T.name + (T.count > 1 ? ' ' + (m.i + 1) : ''), 16, 26, 15, [0, 0, 0, light ? 0.15 : 0.45], 'l', true, 'italic');
	text(g, T.name + (T.count > 1 ? ' ' + (m.i + 1) : ''), 15, 25, 15, tc, 'l', true, 'italic');
	text(g, T.sub.toUpperCase(), 15, 38, 7.5, [tc[0], tc[1], tc[2], 0.8], 'l', false);
	screw(g, 12, h - 12);
	screw(g, w - 12, h - 12);
	// close button
	g.ellipse(w - 24, 13, 13, 13);
	rad(g, w - 19, 16, 1, w - 17.5, 19.5, 8, [[0, [1, 0.75, 0.7, 1]], [1, [0.6, 0.12, 0.1, 1]]]);
	g.fill();
	g.set_source_rgba(1, 1, 1, 0.9);
	g.set_line_width(1.5);
	g.move_to(w - 20.5, 16.5); g.line_to(w - 14.5, 22.5);
	g.move_to(w - 14.5, 16.5); g.line_to(w - 20.5, 22.5);
	g.stroke();
	// display screen: bezel, glass, dot grid
	if (L.cdj) cdjBg(g, m, col);
	else drawScreen(g, 8, DSP_Y, w - 16, DSP_H, col);
	// channel strip guides for the mixer
	if (L.strips) {
		for (var c = 0; c < 6; c++) {
			rrect(g, 14 + c * 50 + 3, KNOB_TOP, 44, 214, 4);
			g.set_source_rgba(0, 0, 0, 0.06);
			g.fill();
			emboss(g, 'CH ' + (c + 1), 14 + c * 50 + 25, KNOB_TOP + 228, 8, [0.15, 0.17, 0.2, 1], 'c', true);
		}
		rrect(g, 330, KNOB_TOP, 184, 214, 4);
		g.set_source_rgba(0, 0, 0, 0.06);
		g.fill();
		emboss(g, 'ECHO  /  PLATE  /  MASTER', 422, KNOB_TOP + 228, 8, [0.15, 0.17, 0.2, 1], 'c', true);
	}
	// jack plates
	function plate(p, dark) {
		if (!p) return;
		rrect(g, p[0], p[1], p[2], p[3], 5);
		if (dark) lin(g, 0, p[1], 0, p[1] + p[3], [[0, [0.24, 0.25, 0.28, 1]], [1, [0.14, 0.15, 0.17, 1]]]);
		else lin(g, 0, p[1], 0, p[1] + p[3], [[0, [0.66, 0.68, 0.71, 1]], [1, [0.56, 0.58, 0.61, 1]]]);
		g.fill();
		rrect(g, p[0] + 0.5, p[1] + 0.5, p[2] - 1, p[3] - 1, 5);
		g.set_source_rgba(0, 0, 0, 0.45);
		g.set_line_width(1);
		g.stroke();
	}
	plate(L.inPlate, false);
	plate(L.outPlate, true);
	for (var i = 0; i < L.ins.length; i++) {
		emboss(g, T.ins[i][0], L.ins[i][0], L.ins[i][1] - 14, 6.5, [0.1, 0.11, 0.13, 1], 'c', true);
		drawJack(g, L.ins[i][0], L.ins[i][1], T.ins[i][1]);
	}
	for (i = 0; i < L.outs.length; i++) {
		text(g, T.outs[i][0], L.outs[i][0], L.outs[i][1] - 14, 6.5, [0.95, 0.96, 1, 1], 'c', true);
		drawJack(g, L.outs[i][0], L.outs[i][1], T.outs[i][1]);
	}
	if (L.meter) {
		drawLCD(g, L.meter[0], L.meter[1], L.meter[2], L.meter[3]);
	}
	// knob labels
	for (var k = 0; k < L.knobs.length; k++) {
		var kp = L.knobs[k], kn = T.knobs[k];
		if (!kp || cdjIsBtn(kp)) continue;
		var lb = L.cdj ? kn.label.replace(/ [AB]$/, '') : kn.label;
		if (kp[3]) emboss(g, lb, kp[0], kp[1] - kp[4] / 2 - 4, 7, [0.12, 0.13, 0.16, 1], 'c', true);
		else emboss(g, lb, kp[0], kp[1] + kp[2] + 13, kp[2] >= 14 || L.cdj ? 8 : 7, [0.12, 0.13, 0.16, 1], 'c', true);
	}
	return new Image(g);
}
function isToggle(kn) { return kn.fmt[0] === 'list' && kn.fmt[1].length === 2; }
// the value window under a knob: choices on every big knob, every value on the CDJ.
// Fixed width (the widest choice), so a knob redrawn while it turns covers the old one.
function lcdWidth(g, m, kn) {
	if (kn.lw) return kn.lw;
	g.select_font_face('Arial', 'normal', 'bold');
	g.set_font_size(7);
	var w = 30;
	if (kn.fmt[0] === 'list') for (var i = 0; i < kn.fmt[1].length; i++) w = Math.max(w, g.text_measure(kn.fmt[1][i])[0] + 8);
	else w = 40;
	kn.lw = Math.min(w, 42);
	return kn.lw;
}
function knobValue(g, m, k, kp, kn) {
	if (!(kn.fmt[0] === 'list' && kp[2] >= 13) && !m.L.cdj) return;
	var ly = kp[1] + kp[2] + 13, s = fmtVal(kn, m.vals[k], m), tw = lcdWidth(g, m, kn);
	drawLCD(g, kp[0] - tw / 2, ly + 3, tw, 11);
	text(g, s, kp[0], ly + 11.5, 7, LCD_TXT, 'c', true);
}
// value layer: the static layer plus knobs, switches and steps
function renderPanel(m) {
	var T = m.type, w = T.w, h = PH, L = m.L;
	if (!m.bg) m.bg = renderBg(m);
	var g = new MGraphics(w, h);
	g.relative_coords = 0;
	g.autofill = 0;
	g.image_surface_draw(m.bg);
	var col = hex(T.color);
	// knobs and switches
	for (var k = 0; k < L.knobs.length; k++) {
		var kp = L.knobs[k], kn = T.knobs[k];
		if (!kp) continue;
		if (isToggle(kn)) { drawToggle(g, kp[0], kp[1], kp[2], m.vals[k] > 0.5, col, cdjIsBtn(kp) ? kp[5] : fmtVal(kn, m.vals[k]), kp[3], kp[4]); continue; }
		drawKnob(g, kp[0], kp[1], kp[2], m.vals[k], col, kn);
		knobValue(g, m, k, kp, kn);
	}
	// sequencer step field
	if (L.steps) {
		var S = L.steps;
		rrect(g, S[0] - 2, S[1] - 2, S[2] + 4, S[3] + 4, 5);
		g.set_source_rgba(1, 1, 1, 0.4);
		g.fill();
		drawLCD(g, S[0], S[1], S[2], S[3]);
		var cw = S[2] / 16;
		for (var st = 0; st < 16; st++) {
			var sx = S[0] + st * cw;
			var on = m.vals[32 + st] > 0.5;
			var pv = m.vals[16 + st];
			var bh = 8 + pv * 58;
			rrect(g, sx + 3, S[1] + 70 - bh, cw - 6, bh, 2);
			g.set_source_rgba(col[0], col[1], col[2], on ? 0.9 : 0.25);
			g.fill();
			// gate button
			rrect(g, sx + 3, S[1] + 76, cw - 6, 13, 3);
			if (on) lin(g, 0, S[1] + 76, 0, S[1] + 89, [[0, shade(col, 1.4)], [1, shade(col, 0.8)]]);
			else g.set_source_rgba(0.2, 0.24, 0.3, 1);
			g.fill();
			// accent
			rrect(g, sx + 3, S[1] + 93, cw - 6, 9, 3);
			if (m.vals[48 + st] > 0.5) g.set_source_rgba(1, 0.75, 0.25, 1); else g.set_source_rgba(0.2, 0.24, 0.3, 1);
			g.fill();
			if (st % 4 === 0) text(g, '' + (st + 1), sx + cw / 2, S[1] + 10, 7, [0.6, 0.8, 1, 0.8], 'c', true);
		}
	}
	if (L.perf) drawPerfField(g, m, col);
	m.img = new Image(g);
	m.dirty = false;
}

// ------------------------------------------------------------ frame
function rowY(row) { return ROW0 + row * ROW_PITCH; }
function totalWidth() { return Math.max(rowEnd(0), rowEnd(1)) + 200; }
function jackPos(slot, isOut, idx) {
	var m = moduleAtSlot(slot);
	if (!m) return null;
	var p = isOut ? m.L.outs[idx] : m.L.ins[idx];
	if (!p) return null;
	return [m.x - scrollX + p[0], rowY(m.row) + p[1]];
}
function monVal(slot, o) { var v = mon[CAT.MON_CUR + slot * NO + o]; return v === undefined ? 0 : v; }
function holdVal(slot, o) { var v = mon[CAT.MON_HOLD + slot * NO + o]; return v === undefined ? 0 : v; }

function paint() {
	var g = mgraphics;
	var sz = mgraphics.size;
	if (sz && sz[0] > 0) { W = sz[0]; H = sz[1]; }
	// rack background: dark carbon with rails (cached; redrawn when the size or rail offset changes)
	var key = W + 'x' + H + ':' + Math.floor(scrollX % 30);
	if (bgKey !== key) {
		var bg = new MGraphics(W, H);
		bg.relative_coords = 0;
		bg.autofill = 0;
		bg.rectangle(0, 0, W, H);
		lin(bg, 0, 0, 0, H, [[0, [0.13, 0.14, 0.16, 1]], [1, [0.07, 0.07, 0.08, 1]]]);
		bg.fill();
		for (var r = 0; r < 2; r++) {
			var ry = rowY(r);
			var rails = [ry - 5, ry + PH - 3];
			for (var q = 0; q < 2; q++) {
				bg.rectangle(0, rails[q], W, 8);
				lin(bg, 0, rails[q], 0, rails[q] + 8, [[0, [0.8, 0.81, 0.84, 1]], [0.5, [0.5, 0.52, 0.55, 1]], [1, [0.3, 0.31, 0.33, 1]]]);
				bg.fill();
				for (var hx = 14 - (scrollX % 30); hx < W; hx += 30) bg.ellipse(hx - 2, rails[q] + 2, 4, 4);
				bg.set_source_rgba(0.08, 0.08, 0.1, 1);
				bg.fill();
			}
		}
		bgImg = new Image(bg);
		bgKey = key;
	}
	g.image_surface_draw(bgImg);
	// modules
	var j, m;
	for (j = 0; j < mods.length; j++) {
		m = mods[j];
		var mx = m.x - scrollX, my = rowY(m.row);
		if (mx > W || mx + m.type.w < 0) continue;
		if (m.dirty || !m.img) renderPanel(m);
		g.save();
		g.translate(mx, my);
		g.image_surface_draw(m.img);
		paintDynamic(g, m);
		g.restore();
	}
	// cables
	paintCables(g);
	// cable being dragged
	if (drag && drag.kind === 'cable') {
		var a = drag.from;
		drawCable(g, a[0], a[1], drag.x, drag.y, KIND_COL[drag.jkind], 0.9, 0, drag.jkind);
	}
	paintToolbar(g);
	if (menuOpen) paintMenu(g);
	if (presetOpen) paintPresets(g);
	// scrollbar
	var tw = totalWidth();
	g.rectangle(0, H - SCROLL_H, W, SCROLL_H);
	g.set_source_rgba(0.05, 0.05, 0.06, 1);
	g.fill();
	if (tw > W) {
		var bw = Math.max(40, W * W / tw), bx = (W - bw) * scrollX / (tw - W);
		rrect(g, bx + 2, H - SCROLL_H + 2, bw - 4, SCROLL_H - 4, 5);
		lin(g, 0, H - SCROLL_H, 0, H, [[0, [0.75, 0.77, 0.8, 1]], [1, [0.4, 0.42, 0.45, 1]]]);
		g.fill();
	}
}

function paintDynamic(g, m) {
	var T = m.type, L = m.L, w = T.w, col = hex(T.color);
	// the knob being turned is drawn live over the cached panel (no panel re-render per mouse move)
	if (m.live >= 0 && L.knobs[m.live]) {
		var lk = L.knobs[m.live];
		drawKnob(g, lk[0], lk[1], lk[2], m.vals[m.live], col, T.knobs[m.live], true);
		knobValue(g, m, m.live, lk, T.knobs[m.live]);
	}
	if (L.cdj) cdjDynamic(g, m, col);
	paintDisplay(g, m);
	// output activity LEDs (peak over the last frame, so short gates show)
	for (var o = 0; o < L.outs.length; o++) {
		var v = Math.min(1, holdVal(m.slot, o));
		var p = L.outs[o];
		var kc = KIND_COL[T.outs[o][1]];
		g.ellipse(p[0] + 8, p[1] - 12, 5, 5);
		g.set_source_rgba(kc[0] * (0.25 + 0.75 * v), kc[1] * (0.25 + 0.75 * v), kc[2] * (0.25 + 0.75 * v), 1);
		g.fill();
		if (v > 0.2) {
			g.ellipse(p[0] + 5, p[1] - 15, 11, 11);
			g.set_source_rgba(kc[0], kc[1], kc[2], 0.25 * v);
			g.fill();
		}
	}
	// modulated knobs: depth arc and the live value
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (R.slot !== m.slot) continue;
		var kp = L.knobs[R.k], kn = T.knobs[R.k];
		if (!kp) continue;
		var sk = srcKind(R.src), kc2 = KIND_COL[sk];
		if (R.steps > 1) continue;
		var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, base = m.vals[R.k];
		var lo = Math.max(0, Math.min(1, base - Math.abs(R.depth))), hi = Math.max(0, Math.min(1, base + Math.abs(R.depth)));
		// dark under-stroke so the range reads on the light panels too
		var aa = a0 + (a1 - a0) * lo, ab = a0 + (a1 - a0) * Math.max(hi, lo + 0.001);
		g.set_line_width(5);
		g.set_source_rgba(0.04, 0.05, 0.1, 0.55);
		g.arc(kp[0], kp[1], kp[2] + 7.5, aa, ab);
		g.stroke();
		g.set_line_width(3);
		g.set_source_rgba(kc2[0], kc2[1], kc2[2], 0.95);
		g.arc(kp[0], kp[1], kp[2] + 7.5, aa, ab);
		g.stroke();
		var ev = Math.max(0, Math.min(1, base + modSum(m.slot, R.k)));
		var ang = a0 + (a1 - a0) * ev;
		dot(g, kp[0] + Math.cos(ang) * (kp[2] + 7.5), kp[1] + Math.sin(ang) * (kp[2] + 7.5), 1.8, kc2, 1);
	}
	if (L.steps) {
		var cur = Math.round(monVal(m.slot, 5) * 16);
		var S = L.steps, cw = S[2] / 16;
		if (monVal(m.slot, 5) > 0 || monVal(m.slot, 1) > 0) {
			rrect(g, S[0] + cur * cw + 1, S[1] + 2, cw - 2, S[3] - 4, 3);
			g.set_source_rgba(1, 1, 1, 0.13 + 0.25 * monVal(m.slot, 1));
			g.fill();
		}
	}
	if (L.perf) drawPerfHeads(g, m);
	if (L.meter) {
		var M = L.meter;
		var lv = [monG[0] || 0, monG[1] || 0];
		for (var c = 0; c < 2; c++) {
			var segs = 20;
			for (var i = 0; i < segs; i++) {
				var db = -48 + i * 2.6;
				var lit = (lv[c] > 0 && 20 * Math.log(lv[c]) / Math.LN10 >= db);
				var sc = i > 16 ? [1, 0.25, 0.2] : (i > 12 ? [1, 0.8, 0.2] : [0.3, 0.95, 0.5]);
				g.rectangle(M[0] + 10 + c * 24, M[1] + M[3] - 8 - (i + 1) * 5, 16, 3.5);
				g.set_source_rgba(sc[0], sc[1], sc[2], lit ? 1 : 0.12);
				g.fill();
			}
		}
		var gr = monG[2] || 0;
		if (gr > 0.01) text(g, 'LIMIT', M[0] + M[2] / 2, M[1] + 10, 7, [1, 0.6, 0.3, 1], 'c', true);
	}
}

// lvl (0..1): how much signal runs through the cable right now. The cable
// glows with it and bright pulses travel from the output to the input.
function drawCable(g, x1, y1, x2, y2, c, alpha, lvl, kind) {
	var dx = x2 - x1, dy = y2 - y1;
	var dist = Math.sqrt(dx * dx + dy * dy);
	var sag = 20 + dist * 0.16;
	var lim = H - SCROLL_H - 8 - Math.max(y1, y2);
	if (sag > lim) sag = Math.max(0, lim);
	g.set_line_cap('round');
	lvl = lvl ? Math.min(1, lvl) : 0;
	if (lvl > 0.02) {
		g.move_to(x1, y1);
		g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
		g.set_line_width(13);
		g.set_source_rgba(c[0], c[1], c[2], 0.22 * lvl * Math.max(alpha, 0.4));
		g.stroke();
	}
	g.move_to(x1, y1);
	g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
	g.set_line_width(7);
	g.set_source_rgba(0, 0, 0, 0.35 * alpha);
	g.stroke();
	g.move_to(x1, y1);
	g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
	g.set_line_width(5);
	g.set_source_rgba(c[0], c[1], c[2], alpha);
	g.stroke();
	g.move_to(x1, y1 - 1.2);
	g.curve_to(x1 + dx * 0.15, y1 + sag - 1.2, x2 - dx * 0.15, y2 + sag - 1.2, x2, y2 - 1.2);
	g.set_line_width(1.4);
	g.set_source_rgba(1, 1, 1, 0.35 * alpha);
	g.stroke();
	g.set_line_cap('butt');
	if (lvl > 0.02) {
		var speed = kind === 'a' ? 0.045 : (kind === 'g' ? 0.03 : 0.015), np = Math.max(2, Math.min(6, Math.round(dist / 90)));
		for (var pI = 0; pI < np; pI++) {
			var t = ((frame * speed) + pI / np) % 1, u = 1 - t;
			var bx = u * u * u * x1 + 3 * u * u * t * (x1 + dx * 0.15) + 3 * u * t * t * (x2 - dx * 0.15) + t * t * t * x2;
			var by = u * u * u * y1 + 3 * u * u * t * (y1 + sag) + 3 * u * t * t * (y2 + sag) + t * t * t * y2;
			var pr = 2 + 3 * lvl;
			rad(g, bx, by, 0.5, bx, by, pr * 2.2, [[0, [1, 1, 1, 0.85 * lvl * Math.max(alpha, 0.5)]], [0.35, [c[0], c[1], c[2], 0.6 * lvl * Math.max(alpha, 0.5)]], [1, [c[0], c[1], c[2], 0]]]);
			g.ellipse(bx - pr * 2.2, by - pr * 2.2, pr * 4.4, pr * 4.4);
			g.fill();
		}
	}
	// plugs
	var ends = [[x1, y1], [x2, y2]];
	for (var i = 0; i < 2; i++) {
		g.ellipse(ends[i][0] - 5.5, ends[i][1] - 5.5, 11, 11);
		rad(g, ends[i][0] - 2, ends[i][1] - 2, 0.5, ends[i][0], ends[i][1], 6, [[0, shade(c, 1.6)], [1, shade(c, 0.6)]]);
		g.fill();
	}
}
function paintCables(g) {
	for (var k in cab) {
		var dst = +k, src = cab[k];
		var a = jackPos(Math.floor(src / NO), true, src % NO);
		var b = jackPos(Math.floor(dst / NI), false, dst % NI);
		if (!a || !b) continue;
		if (drag && drag.kind === 'cable' && drag.lifted === dst) continue;
		var sm = moduleAtSlot(Math.floor(src / NO));
		var kind = sm.type.outs[src % NO][1];
		drawCable(g, a[0], a[1], b[0], b[1], KIND_COL[kind], cableAlpha, cableLevel(src, kind), kind);
	}
	// modulation cables into knobs and switches
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (drag && drag.kind === 'cable' && drag.liftedRoute === R) continue;
		var a2 = jackPos(Math.floor(R.src / NO), true, R.src % NO);
		var tm = moduleAtSlot(R.slot);
		if (!a2 || !tm) continue;
		var pp = modPlugPos(tm, R.k);
		var k2 = srcKind(R.src);
		drawCable(g, a2[0], a2[1], tm.x - scrollX + pp[0], rowY(tm.row) + pp[1], KIND_COL[k2], cableAlpha, cableLevel(R.src, k2), k2);
	}
}
// cable glow: audio by its peak (dB scaled), CV by its size, gates when high
function cableLevel(src, kind) {
	var v = holdVal(Math.floor(src / NO), src % NO);
	if (kind === 'a') return v > 0.001 ? Math.max(0, Math.min(1, (20 * Math.log(v) / Math.LN10 + 48) / 48)) : 0;
	return Math.min(1, v);
}

// toolbar buttons
var BTNS = [
	{ id: 'add', label: '+ ADD MODULE', w: 112 },
	{ id: 'init', label: 'INIT PATCH', w: 84 },
	{ id: 'clear', label: 'CLEAR', w: 60 },
	{ id: 'save', label: 'SAVE', w: 52 },
	{ id: 'load', label: 'LOAD', w: 52 },
	{ id: 'presets', label: 'PRESETS', w: 76 },
	{ id: 'alpha', label: 'CABLES', w: 72 }
];
function btnRects() {
	var x = 196, out = [];
	for (var i = 0; i < BTNS.length; i++) { out.push([x, 6, BTNS[i].w, 22]); x += BTNS[i].w + 6; }
	return out;
}
function paintToolbar(g) {
	g.rectangle(0, 0, W, TOOL_H);
	lin(g, 0, 0, 0, TOOL_H, [[0, [0.32, 0.34, 0.38, 1]], [0.5, [0.18, 0.19, 0.22, 1]], [1, [0.1, 0.1, 0.12, 1]]]);
	g.fill();
	g.rectangle(0, TOOL_H - 1, W, 1);
	g.set_source_rgba(0, 0, 0, 1);
	g.fill();
	g.select_font_face('Arial', 'italic', 'bold');
	g.set_font_size(18);
	lin(g, 0, 8, 0, 26, [[0, [1, 1, 1, 1]], [0.5, [0.75, 0.8, 0.88, 1]], [1, [0.45, 0.5, 0.58, 1]]]);
	g.move_to(12, 24);
	g.show_text('PatchMind');
	g.set_font_size(10);
	g.set_source_rgba(0.4, 0.8, 1, 1);
	g.move_to(112, 24);
	g.show_text('RACK');
	var R = btnRects();
	for (var i = 0; i < BTNS.length; i++) {
		var r = R[i];
		rrect(g, r[0], r[1], r[2], r[3], 11);
		var hot = (BTNS[i].id === 'add' && menuOpen) || (BTNS[i].id === 'presets' && presetOpen);
		lin(g, 0, r[1], 0, r[1] + r[3], hot ? [[0, [0.5, 0.8, 1, 1]], [1, [0.1, 0.35, 0.7, 1]]] : [[0, [0.85, 0.87, 0.9, 1]], [0.5, [0.6, 0.62, 0.66, 1]], [0.51, [0.48, 0.5, 0.54, 1]], [1, [0.62, 0.64, 0.68, 1]]]);
		g.fill();
		rrect(g, r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1, 11);
		g.set_source_rgba(0, 0, 0, 0.6);
		g.set_line_width(1);
		g.stroke();
		var lbl = BTNS[i].label;
		if (BTNS[i].id === 'alpha') lbl = 'CABLES ' + Math.round(cableAlpha * 100) + '%';
		text(g, lbl, r[0] + r[2] / 2, r[1] + 15, 9, hot ? [1, 1, 1, 1] : [0.08, 0.09, 0.12, 1], 'c', true);
	}
	// transport LCD
	var lx = W - 380;
	drawLCD(g, lx, 6, 370, 22);
	var run = monG[4] > 0.5;
	var bars = monG[3] || 0;
	var s = (run ? '▶ LIVE  ' : '■ LIVE  ') + 'BAR ' + (Math.floor(bars) + 1) + '.' + (Math.floor((bars % 1) * 4) + 1);
	s += '   ' + (monG[5] || 120).toFixed(1) + ' BPM   MIDI ' + (monG[6] > 0 ? Math.round(monG[6]) : '-');
	if (statusT > 0) s = status;
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(11);
	rgba(g, LCD_TXT);
	g.move_to(lx + 8, 21);
	g.show_text(s.toUpperCase());
}
// menus run in columns so every entry fits the window
var MENU_ROW = 21, MENU_W = 196;
function colRects(n, x0) {
	var rows = Math.floor((H - TOOL_H - 24) / MENU_ROW), out = [];
	for (var i = 0; i < n; i++) out.push([x0 + Math.floor(i / rows) * (MENU_W + 4), TOOL_H + 2 + (i % rows) * MENU_ROW, MENU_W, MENU_ROW]);
	return out;
}
function menuBack(g, R) {
	var x1 = 0, y1 = 0;
	for (var i = 0; i < R.length; i++) { x1 = Math.max(x1, R[i][0] + R[i][2]); y1 = Math.max(y1, R[i][1] + R[i][3]); }
	rrect(g, R[0][0] - 3, R[0][1] - 3, x1 - R[0][0] + 6, y1 - R[0][1] + 6, 6);
	g.set_source_rgba(0, 0, 0, 0.6);
	g.fill();
}
function menuRects() { return colRects(TYPES.length, btnRects()[0][0]); }
function presetRects() { return colRects(PRESETS.length, btnRects()[0][0]); }
function paintPresets(g) {
	var R = presetRects();
	if (!R.length) return;
	menuBack(g, R);
	for (var i = 0; i < PRESETS.length; i++) {
		var r = R[i], P = PRESETS[i];
		g.rectangle(r[0], r[1], r[2], r[3]);
		lin(g, 0, r[1], 0, r[1] + r[3], [[0, [0.9, 0.91, 0.93, 1]], [1, [0.72, 0.74, 0.77, 1]]]);
		g.fill();
		g.rectangle(r[0], r[1], 6, r[3]);
		rgba(g, hex(P.color));
		g.fill();
		text(g, P.name, r[0] + 12, r[1] + 14, 9.5, [0.08, 0.09, 0.12, 1], 'l', true);
		text(g, P.cat, r[0] + r[2] - 6, r[1] + 14, 7.5, [0.3, 0.32, 0.36, 1], 'r', true);
	}
}
function paintMenu(g) {
	var R = menuRects();
	menuBack(g, R);
	for (var i = 0; i < TYPES.length; i++) {
		var r = R[i], T = TYPES[i];
		var used = 0;
		for (var j = 0; j < mods.length; j++) if (mods[j].type === T) used++;
		g.rectangle(r[0], r[1], r[2], r[3]);
		lin(g, 0, r[1], 0, r[1] + r[3], [[0, [0.9, 0.91, 0.93, 1]], [1, [0.72, 0.74, 0.77, 1]]]);
		g.fill();
		g.rectangle(r[0], r[1], 6, r[3]);
		rgba(g, hex(T.color));
		g.fill();
		var full = used >= T.count;
		text(g, T.name, r[0] + 14, r[1] + 14, 9.5, full ? [0.5, 0.5, 0.5, 1] : [0.08, 0.09, 0.12, 1], 'l', true);
		text(g, used + '/' + T.count, r[0] + r[2] - 8, r[1] + 14, 8.5, [0.25, 0.27, 0.3, 1], 'r', true);
	}
}

// ------------------------------------------------------------ hit testing
function hitModule(x, y) {
	for (var j = mods.length - 1; j >= 0; j--) {
		var m = mods[j], mx = m.x - scrollX, my = rowY(m.row);
		if (x >= mx && x < mx + m.type.w && y >= my && y < my + PH) return { m: m, lx: x - mx, ly: y - my };
	}
	return null;
}
function hitIn(h) {
	var L = h.m.L, i;
	if (L.cbtns) {
		for (i = 0; i < L.cbtns.length; i++) {
			var cbt = L.cbtns[i];
			if (h.lx >= cbt.x && h.lx < cbt.x + cbt.w && h.ly >= cbt.y && h.ly < cbt.y + cbt.h) return { what: 'cbtn', b: cbt };
		}
	}
	for (i = 0; i < routes.length; i++) {
		if (routes[i].slot !== h.m.slot) continue;
		// a cable on a knob plugs into its centre: the knob still turns there (right-click removes the cable)
		if (routes[i].k < h.m.type.knobs.length && !isToggle(h.m.type.knobs[routes[i].k])) continue;
		var pp = modPlugPos(h.m, routes[i].k);
		if (Math.abs(h.lx - pp[0]) < 7 && Math.abs(h.ly - pp[1]) < 7) return { what: 'plug', R: routes[i], k: routes[i].k };
	}
	for (i = 0; i < L.knobs.length; i++) {
		var k = L.knobs[i];
		if (!k) continue;
		var dx = h.lx - k[0], dy = h.ly - k[1];
		if (isToggle(h.m.type.knobs[i])) {
			var tsz = toggleSize(k);
			if (Math.abs(dx) <= tsz[0] / 2 + 2 && Math.abs(dy) <= tsz[1] / 2 + 2) return { what: 'knob', k: i, toggle: true };
			continue;
		}
		if (dx * dx + dy * dy <= (k[2] + 5) * (k[2] + 5)) return { what: 'knob', k: i };
	}
	for (i = 0; i < L.ins.length; i++) if (Math.abs(h.lx - L.ins[i][0]) < 11 && Math.abs(h.ly - L.ins[i][1]) < 11) return { what: 'in', k: i };
	for (i = 0; i < L.outs.length; i++) if (Math.abs(h.lx - L.outs[i][0]) < 11 && Math.abs(h.ly - L.outs[i][1]) < 11) return { what: 'out', k: i };
	var w = h.m.type.w;
	if (h.lx >= w - 26 && h.lx <= w - 8 && h.ly >= 11 && h.ly <= 29) return { what: 'close' };
	if (h.ly < 44) return { what: 'header' };
	if (L.perf) {
		var P = L.perf;
		if (h.lx >= P[0] && h.lx < P[0] + P[2] && h.ly >= P[1] && h.ly < P[1] + P[3]) {
			var lane = h.ly - P[1] < P[3] / 2 ? 0 : 1;
			return { what: 'pstep', k: 16 + lane * 16 + Math.min(15, Math.floor((h.lx - P[0]) / (P[2] / 16))) };
		}
	}
	if (L.steps) {
		var S = L.steps;
		if (h.lx >= S[0] && h.lx < S[0] + S[2] && h.ly >= S[1] && h.ly < S[1] + S[3]) {
			var st = Math.floor((h.lx - S[0]) / (S[2] / 16));
			var yy = h.ly - S[1];
			if (yy >= 93) return { what: 'acc', k: st };
			if (yy >= 76) return { what: 'gate', k: st };
			return { what: 'pitch', k: st, y: yy };
		}
	}
	return { what: 'panel' };
}

// ------------------------------------------------------------ mouse
function onclick(x, y, but, cmd, shift, caps, opt, ctrl) {
	var i, R;
	if (presetOpen) {
		R = presetRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) {
				if (loadList(PRESETS[i].state)) { scrollX = 0; say('Preset: ' + PRESETS[i].name); changed(); }
				break;
			}
		}
		presetOpen = false;
		mgraphics.redraw();
		return;
	}
	if (menuOpen) {
		R = menuRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) {
				var m = addModule(TYPES[i]);
				if (m) { scrollTo(m); changed(); }
				break;
			}
		}
		menuOpen = false;
		mgraphics.redraw();
		return;
	}
	if (y < TOOL_H) {
		R = btnRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) toolbar(BTNS[i].id);
		}
		return;
	}
	if (y >= H - SCROLL_H) { drag = { kind: 'scroll', x0: x, s0: scrollX }; return; }
	var h = hitModule(x, y);
	if (!h) { drag = { kind: 'pan', x0: x, s0: scrollX }; return; }
	var t = hitIn(h), m2 = h.m;
	var rclick = !!ctrl;
	if (t.what === 'cbtn') {
		var hold = cdjPress(m2, t.b, shift, rclick);
		if (hold) drag = { kind: 'hold', m: m2, dk: t.b.dk, code: hold.code, arg: hold.arg };
	} else if (t.what === 'plug' && rclick) {
		removeRoute(t.R); changed(); say('Modulation cable removed');
	} else if (t.what === 'plug') {
		// lift a modulation cable off its knob
		var ps = t.R.src;
		drag = { kind: 'cable', from: jackPos(Math.floor(ps / NO), true, ps % NO), src: ps, jkind: srcKind(ps), x: x, y: y, liftedRoute: t.R };
	} else if (t.what === 'knob' && t.toggle && !opt) {
		focus = { m: m2, k: t.k };
		m2.vals[t.k] = m2.vals[t.k] > 0.5 ? 0 : 1;
		writeParam(m2, t.k); m2.dirty = true; changed();
	} else if (t.what === 'knob') {
		focus = { m: m2, k: t.k };
		var rk = routesOn(m2.slot, t.k);
		// Ctrl (or Alt / Cmd) drag on a modulated knob sets the modulation range;
		// a right-click (Ctrl-click) that does not move removes the newest cable on it
		if ((ctrl || opt || cmd) && rk.length) drag = { kind: 'depth', R: rk[rk.length - 1], y0: y, d0: rk[rk.length - 1].depth, rclick: rclick, moved: false };
		else drag = { kind: 'knob', m: m2, k: t.k, y0: y, v0: m2.vals[t.k], acc: 0 };
	} else if (t.what === 'out' && rclick) {
		removeNewest(m2.slot * NO + t.k);
	} else if (t.what === 'in' && rclick) {
		var rkey = m2.slot * NI + t.k;
		if (cab[rkey] !== undefined) { delete cab[rkey]; delete cabT[rkey]; writeCables(); changed(); say('Cable removed'); }
	} else if (t.what === 'out') {
		drag = { kind: 'cable', from: jackPos(m2.slot, true, t.k), src: m2.slot * NO + t.k, jkind: m2.type.outs[t.k][1], x: x, y: y };
		if (opt) {   // alt-click an output: pull every cable from it
			for (var c in cab) if (cab[c] === m2.slot * NO + t.k) delete cab[c];
			writeCables(); changed(); drag = null;
		}
	} else if (t.what === 'in') {
		var key = m2.slot * NI + t.k;
		if (cab[key] !== undefined) {
			// lift the existing cable off this input
			var src = cab[key];
			var sm = moduleAtSlot(Math.floor(src / NO));
			drag = { kind: 'cable', from: jackPos(Math.floor(src / NO), true, src % NO), src: src, jkind: sm.type.outs[src % NO][1], x: x, y: y, lifted: key };
		} else {
			// an empty input: drag the cable the other way, onto an output
			drag = { kind: 'cable', from: jackPos(m2.slot, false, t.k), dst: key, jkind: m2.type.ins[t.k][1], x: x, y: y };
		}
	} else if (t.what === 'panel' && m2.L.cdj && cdjScreenClick(m2, h.lx, h.ly)) {
		// handled: seek or load
	} else if (t.what === 'panel' && h.ly >= DSP_Y && h.ly < DSP_Y + DSP_H && m2.type.files) {
		askFile(fileAt(m2, h.lx));
	} else if (t.what === 'panel' && h.ly >= DSP_Y && h.ly < DSP_Y + DSP_H && m2.type.ui === 'pad') {
		drawStart(m2, h.lx, h.ly);
	} else if (t.what === 'close') {
		removeModule(m2);
	} else if (t.what === 'header') {
		drag = { kind: 'move', m: m2, x0: x, y0: y, mx0: m2.x, row0: m2.row };
	} else if (t.what === 'gate' || t.what === 'acc') {
		var idx = (t.what === 'gate' ? 32 : 48) + t.k;
		m2.vals[idx] = m2.vals[idx] > 0.5 ? 0 : 1;
		writeParam(m2, idx); m2.dirty = true; changed();
	} else if (t.what === 'pitch') {
		setStepPitch(m2, t.k, t.y);
		drag = { kind: 'steps', m: m2 };
	} else if (t.what === 'pstep') {
		drag = { kind: 'pstep', m: m2, k: t.k, y0: y, v0: perfLevel(m2.vals[t.k]), moved: false, back: shift };
	}
	mgraphics.redraw();
}
function setStepPitch(m, st, yy) {
	var v = Math.max(0, Math.min(1, (70 - yy - 8) / 58));
	v = Math.round(v * 14) / 14;
	if (m.vals[16 + st] !== v) { m.vals[16 + st] = v; writeParam(m, 16 + st); m.dirty = true; changed(); }
}
function ondrag(x, y, but, cmd, shift, caps, opt, ctrl) {
	if (!drag) return;
	var d = drag;
	if (d.kind === 'draw') {
		drawAdd(x - (d.m.x - scrollX), y - rowY(d.m.row));
		if (!but) { drawEnd(); drag = null; }
		mgraphics.redraw();
		return;
	}
	if (d.kind === 'hold') {
		if (!but) { cdjCmd(d.m, d.dk, d.code, d.arg); drag = null; mgraphics.redraw(); }
		return;
	}
	if (d.kind === 'knob') {
		var kn = d.m.type.knobs[d.k];
		var nv = d.v0 + (d.y0 - y) / (shift ? 900 : 180);
		nv = Math.max(0, Math.min(1, nv));
		var n = knobSteps(kn);
		if (n > 1) nv = Math.round(nv * (n - 1)) / (n - 1);
		// the value goes to gen~ at once; the panel picture is rebuilt only on release
		d.m.live = d.k;
		if (!but) { d.m.live = -1; d.m.dirty = true; }
		if (nv !== d.m.vals[d.k]) {
			d.m.vals[d.k] = nv; writeParam(d.m, d.k); changedQuiet();
			updatePattern(d.m, true);
			if (d.m.type.ui === 'perf' && (kn.key === 'pre1' || kn.key === 'pre2')) { applyPerfPreset(d.m, kn.key === 'pre1' ? 0 : 1, true); d.m.dirty = true; }
		}
	} else if (d.kind === 'depth') {
		if (Math.abs(y - d.y0) > 2) d.moved = true;
		if (d.R.steps < 2 && d.moved) {
			d.R.depth = Math.max(-1, Math.min(1, Math.round((d.d0 + (d.y0 - y) / (shift ? 600 : 150)) * 100) / 100));
			writeRoutes(); changedQuiet();
		}
		if (!but) {
			if (!d.moved && d.rclick) { removeRoute(d.R); changed(); say('Modulation cable removed'); }
			else if (d.moved && d.R.depth === 0) { removeRoute(d.R); changed(); say('Range at zero: modulation cable removed'); }
			else changed();
		}
	} else if (d.kind === 'cable') {
		d.x = x; d.y = y;
		if (!but) finishCable(x, y);
	} else if (d.kind === 'move') {
		var row = (y - ROW0) > ROW_PITCH - 20 ? 1 : 0;
		d.m.x = Math.max(RACK_X0, d.mx0 + (x - d.x0));
		d.m.row = row;
		if (!but) { packRow(0); packRow(1); changed(); }
	} else if (d.kind === 'scroll') {
		var tw = totalWidth();
		var bw = Math.max(40, W * W / tw);
		scrollX = Math.max(0, Math.min(tw - W, d.s0 + (x - d.x0) * (tw - W) / Math.max(1, W - bw)));
	} else if (d.kind === 'pan') {
		scrollX = Math.max(0, Math.min(Math.max(0, totalWidth() - W), d.s0 - (x - d.x0)));
	} else if (d.kind === 'pstep') {
		if (Math.abs(y - d.y0) > 3) d.moved = true;
		if (d.moved) setPerfStep(d.m, d.k, perfShape(d.m.vals[d.k]), Math.max(0, Math.min(1, d.v0 + (d.y0 - y) / 50)));
		if (!but && !d.moved) {
			var sh = perfShape(d.m.vals[d.k]), lv = perfLevel(d.m.vals[d.k]);
			setPerfStep(d.m, d.k, (sh + (d.back ? 9 : 1)) % 10, lv < 0.05 ? 1 : lv);
		}
	} else if (d.kind === 'steps') {
		var h = hitModule(x, y);
		if (h && h.m === d.m) { var t = hitIn(h); if (t.what === 'pitch') setStepPitch(d.m, t.k, t.y); }
	}
	if (!but) drag = null;
	mgraphics.redraw();
}
function finishCable(x, y) {
	var d = drag;
	if (d.lifted !== undefined) delete cab[d.lifted];
	if (d.liftedRoute) removeRoute(d.liftedRoute);
	var h = hitModule(x, y);
	if (h && d.dst !== undefined) {
		// started on an input: finish on an output
		var to = hitIn(h);
		if (to.what === 'out') { cab[d.dst] = h.m.slot * NO + to.k; cabT[d.dst] = ++stamp; }
	} else if (h) {
		var t = hitIn(h);
		if (t.what === 'knob' || t.what === 'plug') addRoute(d.src, h.m, t.k);
		else if (t.what === 'gate' || t.what === 'acc') addRoute(d.src, h.m, (t.what === 'gate' ? 32 : 48) + t.k);
		else if (t.what === 'in') {
			var ik = h.m.type.ins[t.k][1];
			if (ik === 'g' && d.jkind !== 'g' && d.jkind !== 'c') {
				say('Audio into a gate input: patched anyway');
			}
			cab[h.m.slot * NI + t.k] = d.src;
			cabT[h.m.slot * NI + t.k] = ++stamp;
		}
	}
	writeCables();
	changed();
}
// right-click an output: remove the cable (or knob modulation) placed from it most recently
function removeNewest(src) {
	var best = null, bt = -1, c;
	for (c in cab) if (cab[c] === src && (cabT[c] || 0) >= bt) { bt = cabT[c] || 0; best = { c: c }; }
	for (var r = 0; r < routes.length; r++) if (routes[r].src === src && (routes[r].t || 0) >= bt) { bt = routes[r].t || 0; best = { R: routes[r] }; }
	if (!best) return;
	if (best.R) removeRoute(best.R);
	else { delete cab[best.c]; delete cabT[best.c]; writeCables(); }
	changed();
	say('Cable removed');
}
function ondblclick(x, y, but, cmd, shift, caps, opt, ctrl) {
	var h = hitModule(x, y);
	if (!h) return;
	var t = hitIn(h);
	if (t.what === 'knob') {
		h.m.vals[t.k] = h.m.type.knobs[t.k].def;
		writeParam(h.m, t.k); h.m.dirty = true; changed();
		updatePattern(h.m, true);
	} else if (t.what === 'in') {
		delete cab[h.m.slot * NI + t.k];
		writeCables(); changed();
	} else if (t.what === 'plug') {
		removeRoute(t.R); changed();
	}
}
function onidle(x, y) {
	var h = hitModule(x, y);
	var f = null;
	if (h) {
		var t = hitIn(h);
		if (t.what === 'knob') f = { m: h.m, k: t.k };
		// a file dropped on the window goes to the file module last pointed at
		if (h.m.type.files) fileTarget = fileAt(h.m, h.lx);
	}
	if ((f && (!focus || focus.m !== f.m || focus.k !== f.k)) || (!f && focus)) { focus = f; mgraphics.redraw(); }
}
function onidleout() { if (focus) { focus = null; mgraphics.redraw(); } }
function onwheel(x, y, wx, wy) {
	scrollX = Math.max(0, Math.min(Math.max(0, totalWidth() - W), scrollX - (wx || 0) * 40 - (wy || 0) * 40));
	mgraphics.redraw();
}
function scrollTo(m) {
	if (m.x - scrollX + m.type.w > W) scrollX = Math.max(0, m.x + m.type.w - W + 20);
	if (m.x < scrollX) scrollX = Math.max(0, m.x - 20);
}
function toolbar(id) {
	if (id === 'add') { menuOpen = !menuOpen; presetOpen = false; }
	else if (id === 'presets') { presetOpen = !presetOpen; menuOpen = false; }
	else if (id === 'init') { initPatch(); say('Starter patch'); }
	else if (id === 'clear') { mods = []; cab = {}; routes = []; writeAll(); changed(); say('Rack cleared'); }
	else if (id === 'save') { outlet(0, 'savedialog'); }
	else if (id === 'load') { outlet(0, 'opendialog'); }
	else if (id === 'alpha') { cableAlpha = cableAlpha > 0.8 ? 0.45 : (cableAlpha > 0.4 ? 0.15 : 0.85); changed(); }
	mgraphics.redraw();
}
function onresize(w, h) { mgraphics.redraw(); }
