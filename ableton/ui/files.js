// ------------------------------------------------------------ files and gestures
// SAMPLER, CDJ DECKS and TAPE play buffer~ ---pmf<k> (CAT.files lists which
// instance owns which k). Click a module's screen (a CDJ half for that deck)
// to pick a file, or drop a file on the rack window or on the device: it goes
// to the file module you last pointed at. Once buffer~ has read it, the window
// writes the file's sample rate, and after a short analysis its BPM and first
// beat, into hidden params at CAT.FILE_AT, and draws its waveform.
// SCRIBE: drag on its screen to draw a gesture; it is resampled to CAT.SCR_N
// points of x and y in the control buffer.
var fileBufs = [];        // Buffer objects, index k
var files = {};           // k -> path
var fileInfo = {};        // k -> {name, n, sr, ch, peaks[], bpm, beat, state}
var pendingFile = -1, fileTarget = -1;

function fileIndex(m, f) {
	for (var j = 0; j < CAT.files.length; j++) {
		var e = CAT.files[j];
		if (e[0] === m.type.id && e[1] === m.i && e[2] === f) return e[3];
	}
	return -1;
}
function fileOwner(k) {
	for (var j = 0; j < CAT.files.length; j++) {
		var e = CAT.files[j];
		if (e[3] === k) {
			for (var q = 0; q < mods.length; q++) if (mods[q].type.id === e[0] && mods[q].i === e[1]) return { m: mods[q], f: e[2] };
		}
	}
	return null;
}
function baseName(p) {
	p = String(p);
	var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'), p.lastIndexOf(':'));
	return i >= 0 ? p.substr(i + 1) : p;
}
function loadWaitingFiles() {
	for (var k in files) if (fileInfo[k] && fileInfo[k].state === 'waiting') loadFile(+k, files[k]);
}
// which file of module m a click at local x picks (CDJ: left half deck A, right half deck B)
function fileAt(m, lx) {
	if (!m.type.files) return -1;
	if (m.type.files > 1) return fileIndex(m, lx < m.type.w / 2 ? 0 : 1);
	return fileIndex(m, 0);
}
function askFile(k) {
	if (k < 0) return;
	pendingFile = k;
	fileTarget = k;
	outlet(0, 'askfile');
}
function filechosen(path) {
	if (pendingFile >= 0 && path) loadFile(pendingFile, path);
	pendingFile = -1;
}
function filedropped(path) {
	var k = fileTarget;
	if (k < 0 || !fileOwner(k)) {
		k = -1;
		for (var q = 0; q < mods.length && k < 0; q++) if (mods[q].type.files) k = fileIndex(mods[q], 0);
	}
	if (k < 0) { say('Add a SAMPLER, CDJ or TAPE to drop files on'); return; }
	loadFile(k, path);
}
function loadFile(k, path) {
	files[k] = String(path);
	fileInfo[k] = { name: baseName(path), n: 0, sr: 0, ch: 0, peaks: [], bpm: 0, beat: 0, state: 'waiting' };
	// a set restores the rack before the buffers are bound: set_buffers loads it then
	if (!fileBufs[k]) return;
	fileInfo[k].state = 'loading';
	fileBufs[k].send('replace', String(path));
	say('Loading ' + baseName(path));
	changed();
}
function fileParam(k, j, v) {
	var o = fileOwner(k);
	if (!o) return;
	var idx = CAT.FILE_AT + o.f * 3 + j;
	o.m.vals[idx] = v;
	writeParam(o.m, idx);
}
// buffer~ k finished reading: measure it, draw the overview, start the analysis
function fileready(k) {
	var b = fileBufs[k];
	if (!b) return;
	// only a file this window asked for (a resize for a CDJ recording is not a new file)
	if (!fileInfo[k] || (fileInfo[k].state !== 'loading' && fileInfo[k].state !== 'waiting')) return;
	var n = b.framecount(), ms = b.length(), ch = b.channelcount();
	var inf = fileInfo[k] || { name: files[k] ? baseName(files[k]) : 'TAKE' };
	inf.n = n; inf.ch = ch; inf.sr = ms > 0 ? n / (ms / 1000) : 44100;
	inf.peaks = []; inf.bpm = 0; inf.beat = 0; inf.state = 'analysing';
	fileInfo[k] = inf;
	fileParam(k, 0, inf.sr / 100000);
	var own = fileOwner(k);
	if (own && own.m.L.cdj) cdjFileLoaded(own.m, own.f, k);
	fileOverview(k);
	if (n < inf.sr * 2) { inf.state = 'ready'; fileParam(k, 1, 0); changed(); return; }
	anaStart(k);
	changed();
}
// 400 bins of peak level, from short reads (cheap even for long tracks)
function fileOverview(k) {
	var b = fileBufs[k], inf = fileInfo[k], n = inf.n, bins = 400, win = 192;
	var pk = [];
	for (var i = 0; i < bins; i++) {
		var at = Math.floor(i * n / bins), cnt = Math.min(win, n - at), mx = 0;
		if (cnt > 0) {
			var a = b.peek(1, at, cnt);
			if (typeof a === 'number') a = [a];
			for (var j = 0; j < a.length; j++) { var v = Math.abs(a[j]); if (v > mx) mx = v; }
		}
		pk.push(mx);
	}
	inf.peaks = pk;
}
// BPM and beatgrid: energy envelope (one value a hop), onsets, autocorrelation
// over 70-180 BPM, then the beat phase with the strongest onsets. Runs in steps
// on a Task so the window stays responsive; the first 3 minutes are enough.
var ana = null, anaQueue = [];
var anaTask = new Task(function () { anaStep(); }, this);
// one file at a time: later ones wait in the queue
function anaStart(k) {
	if (ana && ana.k !== k) { if (anaQueue.indexOf(k) < 0) anaQueue.push(k); return; }
	anaBegin(k);
}
function anaBegin(k) {
	var inf = fileInfo[k];
	var hop = Math.max(64, Math.round(inf.sr / 100));
	ana = { k: k, hop: hop, at: 0, end: Math.min(inf.n, Math.round(inf.sr * 180)), env: [], acc: 0, cnt: 0 };
	// CDJ decks also get a three-band waveform of the whole track (about 40 bins a second)
	var own = fileOwner(k);
	if (own && own.m.L.cdj) {
		var nb = Math.max(200, Math.min(8000, Math.round(inf.n / inf.sr * 40)));
		ana.bands = { n: nb, lo: [], mi: [], hi: [], per: inf.n / nb, i: 0, l1: 0, l2: 0, a: 0, b: 0, c: 0, cnt: 0,
			k1: 1 - Math.exp(-2 * Math.PI * 200 / inf.sr), k2: 1 - Math.exp(-2 * Math.PI * 2500 / inf.sr) };
		ana.bpmEnd = ana.end;
		ana.end = inf.n;
	}
	anaTask.cancel();
	anaTask.interval = 15;
	anaTask.repeat();
}
function anaStep() {
	if (!ana) { anaTask.cancel(); return; }
	var b = fileBufs[ana.k];
	if (!b) { ana = null; anaTask.cancel(); return; }
	var B = ana.bands, be = ana.bpmEnd || ana.end;
	for (var c = 0; c < 4 && ana.at < ana.end; c++) {
		var cnt = Math.min(16384, ana.end - ana.at);
		var a = b.peek(1, ana.at, cnt);
		if (typeof a === 'number') a = [a];
		var lim = Math.max(0, Math.min(a.length, be - ana.at));
		for (var j = 0; j < lim; j++) {
			ana.acc += a[j] * a[j];
			if (++ana.cnt >= ana.hop) { ana.env.push(Math.sqrt(ana.acc / ana.cnt)); ana.acc = 0; ana.cnt = 0; }
		}
		if (B) {
			var l1 = B.l1, l2 = B.l2, k1 = B.k1, k2 = B.k2, pa = B.a, pb = B.b, pc = B.c, bc = B.cnt, per = B.per;
			for (j = 0; j < a.length; j++) {
				var x = a[j];
				l1 += (x - l1) * k1;
				l2 += (x - l2) * k2;
				var lo = l1 < 0 ? -l1 : l1, md = l2 - l1, hi = x - l2;
				if (md < 0) md = -md;
				if (hi < 0) hi = -hi;
				if (lo > pa) pa = lo;
				if (md > pb) pb = md;
				if (hi > pc) pc = hi;
				if (++bc >= per) { B.lo.push(pa); B.mi.push(pb); B.hi.push(pc); pa = 0; pb = 0; pc = 0; bc -= per; }
			}
			B.l1 = l1; B.l2 = l2; B.a = pa; B.b = pb; B.c = pc; B.cnt = bc;
		}
		ana.at += cnt;
	}
	if (ana.at >= ana.end) {
		anaTask.cancel();
		anaFinish();
	}
}
function anaFinish() {
	var k = ana.k, inf = fileInfo[k], env = ana.env, fps = inf.sr / ana.hop, i, L;
	if (ana.bands) {
		var B = ana.bands, mx = 1e-6;
		for (i = 0; i < B.lo.length; i++) mx = Math.max(mx, B.lo[i], B.mi[i], B.hi[i]);
		for (i = 0; i < B.lo.length; i++) { B.lo[i] = Math.min(1, B.lo[i] / mx); B.mi[i] = Math.min(1, B.mi[i] / (mx * 0.7)); B.hi[i] = Math.min(1, B.hi[i] / (mx * 0.7)); }
		B.n = B.lo.length;
		inf.bands = { n: B.n, lo: B.lo, mi: B.mi, hi: B.hi };
	}
	if (inf.take) {
		// a recorded take keeps the rack's tempo and starts on the beat
		inf.state = 'ready';
		ana = null;
		anaNext();
		changed();
		return;
	}
	var on = [];
	for (i = 0; i < env.length; i++) on.push(i ? Math.max(0, env[i] - env[i - 1]) : 0);
	var lo = Math.floor(fps * 60 / 180), hi = Math.ceil(fps * 60 / 70), best = 0, bestL = 0, sc = [];
	for (L = lo; L <= hi; L++) {
		var s = 0;
		for (i = 0; i + 2 * L < on.length; i++) s += on[i] * (on[i + L] + 0.5 * on[i + 2 * L]);
		sc[L] = s;
		if (s > best) { best = s; bestL = L; }
	}
	var bpm = 0, beat = 0;
	if (bestL > lo && bestL < hi) {
		// parabolic refinement of the peak lag
		var y0 = sc[bestL - 1], y1 = sc[bestL], y2 = sc[bestL + 1], den = y0 - 2 * y1 + y2;
		var lag = bestL + (den !== 0 ? 0.5 * (y0 - y2) / den : 0);
		bpm = 60 * fps / lag;
		while (bpm < 78) bpm *= 2;
		while (bpm > 175) bpm /= 2;
		bpm = Math.round(bpm * 10) / 10;
		var per = 60 * fps / bpm, bp = 0, bs = -1;
		for (var p = 0; p < per; p++) {
			var t = 0;
			for (var x = p; x < on.length; x += per) t += on[Math.floor(x)];
			if (t > bs) { bs = t; bp = p; }
		}
		beat = bp / fps;
	}
	inf.bpm = bpm; inf.beat = beat; inf.state = 'ready';
	fileParam(k, 1, bpm / 300);
	fileParam(k, 2, beat / 600);
	ana = null;
	say(inf.name + (bpm ? '  ' + bpm.toFixed(1) + ' BPM' : ''));
	var own = fileOwner(k);
	if (own && own.m.L.cdj) cdjDefaultCues(own.m, own.f, inf);
	changed();
	anaNext();
}
function anaNext() {
	while (anaQueue.length) {
		var nk = anaQueue.shift();
		if (fileInfo[nk] && fileInfo[nk].state === 'analysing') { anaBegin(nk); break; }
	}
}

// ---- SCRIBE gestures
function gestureBase(m) { return CAT.SCR + m.i * 2 * CAT.SCR_N; }
function writeGesture(m) {
	if (!ctlBuf || !m.g) return;
	ctlBuf.poke(1, gestureBase(m), m.g.x);
	ctlBuf.poke(1, gestureBase(m) + CAT.SCR_N, m.g.y);
}
function padRect(m) { return [14, DSP_Y + 18, m.type.w - 28, DSP_H - 22]; }
function drawStart(m, lx, ly) {
	drag = { kind: 'draw', m: m, pts: [] };
	drawAdd(lx, ly);
}
function drawAdd(lx, ly) {
	var r = padRect(drag.m);
	var gx = Math.max(-1, Math.min(1, (lx - r[0]) / r[2] * 2 - 1));
	var gy = Math.max(-1, Math.min(1, 1 - (ly - r[1]) / r[3] * 2));
	drag.pts.push([gx, gy]);
	drag.m.live = drag.pts;
}
// resample the drawn points to SCR_N evenly spaced along the drawing
function drawEnd() {
	var m = drag.m, p = drag.pts, N = CAT.SCR_N, gx = [], gy = [];
	m.live = null;
	if (p.length < 3) return;
	for (var i = 0; i < N; i++) {
		var f = i / N * (p.length - 1), a = Math.floor(f), b = Math.min(p.length - 1, a + 1), fr = f - a;
		gx.push(Math.round((p[a][0] * (1 - fr) + p[b][0] * fr) * 1000) / 1000);
		gy.push(Math.round((p[a][1] * (1 - fr) + p[b][1] * fr) * 1000) / 1000);
	}
	m.g = { x: gx, y: gy };
	writeGesture(m);
	say('Gesture recorded: it loops in time');
	changed();
}

// ---- saved with the rack (state v3): files, then gestures
function extraState() {
	var a = [], k, n = 0;
	for (k in files) n++;
	a.push(n);
	for (k in files) a.push(+k, files[k]);
	var gs = [];
	for (var q = 0; q < mods.length; q++) if (mods[q].g) gs.push(mods[q]);
	a.push(gs.length);
	for (q = 0; q < gs.length; q++) {
		a.push(gs[q].slot);
		for (var i = 0; i < CAT.SCR_N; i++) a.push(gs[q].g.x[i]);
		for (i = 0; i < CAT.SCR_N; i++) a.push(gs[q].g.y[i]);
	}
	return a.concat(cdjExtra());
}
function loadExtra(a, p) {
	var nf = a[p++], loads = [];
	for (var j = 0; j < nf; j++) { loads.push([a[p], a[p + 1]]); p += 2; }
	var ng = a[p++] || 0;
	for (j = 0; j < ng; j++) {
		var m = moduleAtSlot(a[p++]), gx = a.slice(p, p + CAT.SCR_N), gy = a.slice(p + CAT.SCR_N, p + 2 * CAT.SCR_N);
		p += 2 * CAT.SCR_N;
		if (m) { m.g = { x: gx, y: gy }; writeGesture(m); }
	}
	p = cdjLoadExtra(a, p);
	files = {};
	fileInfo = {};
	for (j = 0; j < loads.length; j++) if (loads[j][1]) { loadFile(loads[j][0], loads[j][1]); fileInfo[loads[j][0]].keep = true; }
	// a CDJ take is not kept with the set: its deck starts empty
	for (var q2 = 0; q2 < mods.length; q2++) {
		var cm = mods[q2];
		if (!cm.L.cdj) continue;
		for (var dk = 0; dk < 2; dk++) {
			if (files[fileIndex(cm, dk)]) continue;
			for (var z = 0; z < 3; z++) cm.vals[CAT.FILE_AT + dk * 3 + z] = 0;
			cm.vals[62 + dk] = 0;
		}
	}
	return p;
}
