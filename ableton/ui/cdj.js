// ------------------------------------------------------------ CDJ DECKS
// The two-deck DJ module, laid out like the web CDJ Deck: a screen per deck
// (zoomed waveform round the playhead over the whole-track overview; click
// either to move the playhead there), a row of transport switches, eight hot
// cues, a loop / jump / nudge row and two rows of knobs per deck, with the
// mixer in the middle. Switches are params (a gate cable can flip them);
// momentary actions go to gen~ through command cells at CAT.CDJC (16 per
// deck: counter, code, argument, cue, 8 hot cues, loop in, takes).
// Appended to rack_ui.js by build.py. ES5 only.

var CDJ_CUECOL = ['#e8453c', '#ef7d2e', '#f2b632', '#45c46a', '#2fd0c0', '#3e8ef0', '#a46ff0', '#ff5fa2'];
var CDJ_SCR = [[8, DSP_Y, 404, DSP_H], [420, DSP_Y, 160, DSP_H], [588, DSP_Y, 404, DSP_H]];
var CDJ = { CUE: 1, SEEK: 2, HOT: 3, DELHOT: 4, LOOP: 5, IN: 6, OUT: 7, HALF: 8, DOUBLE: 9, ROLL: 10, UNROLL: 11,
	JUMP: 12, BRAKE: 13, SPIN: 14, REC: 15, NUDGE: 16, LOOPOFF: 17, RESET: 18 };

function cdjLayout(m, L) {
	var dk, i, x0, bw, b;
	L.knobs = [];
	L.cbtns = [];
	for (dk = 0; dk < 2; dk++) {
		x0 = dk ? 594 : 14;
		var kb = dk * 24;
		// row 1: LOAD, PLAY, CUE, SYNC, KEY, Q
		bw = (392 - 5 * 6) / 6;
		var row1 = ['load', 0, 'cue', 1, 2, 3], lab1 = ['LOAD', 'PLAY', 'CUE', 'SYNC', 'KEY', 'Q'];
		for (i = 0; i < 6; i++) {
			var bx = x0 + i * (bw + 6);
			if (typeof row1[i] === 'number') L.knobs[kb + row1[i]] = [bx + bw / 2, 144, 9, bw, 18, lab1[i]];
			else L.cbtns.push({ x: bx, y: 135, w: bw, h: 18, label: lab1[i], dk: dk, act: row1[i] });
		}
		// row 2: hot cues 1-8, REV, BRK, HP
		bw = (392 - 10 * 4) / 11;
		for (i = 0; i < 11; i++) {
			var x2 = x0 + i * (bw + 4);
			if (i < 8) L.cbtns.push({ x: x2, y: 159, w: bw, h: 18, label: '' + (i + 1), dk: dk, act: 'hot', n: i });
			else if (i === 8) L.knobs[kb + 4] = [x2 + bw / 2, 168, 9, bw, 18, 'REV'];
			else if (i === 9) L.cbtns.push({ x: x2, y: 159, w: bw, h: 18, label: 'BRK', dk: dk, act: 'brake' });
			else L.knobs[kb + 5] = [x2 + bw / 2, 168, 9, bw, 18, 'HP'];
		}
		// row 3: loop, jump, nudge, rec
		var row3 = [['LOOP', 'loop'], ['1/2', 'half'], ['X2', 'double'], ['IN', 'in'], ['OUT', 'out'], ['ROLL', 'roll'],
			['<<', 'back'], ['>>', 'fwd'], ['-', 'slow'], ['+', 'fast'], ['REC', 'rec']];
		for (i = 0; i < 11; i++) L.cbtns.push({ x: x0 + i * (bw + 4), y: 183, w: bw, h: 18, label: row3[i][0], dk: dk, act: row3[i][1] });
		// knobs: two rows of nine
		var r1 = [6, 7, 8, 9, 10, 11, 12, 13, 14], r2 = [15, 16, 17, 18, 19, 20, 21, 22, 23], sp = 392 / 9;
		for (i = 0; i < 9; i++) {
			L.knobs[kb + r1[i]] = [x0 + sp * (i + 0.5), 232, 14];
			L.knobs[kb + r2[i]] = [x0 + sp * (i + 0.5), 302, 14];
		}
	}
	// mixer column
	L.knobs[48] = [500, 146, 16];
	L.knobs[50] = [452, 206, 13];
	L.knobs[51] = [500, 206, 13];
	L.knobs[49] = [548, 206, 13];
	L.knobs[53] = [452, 266, 9, 44, 18];
	L.knobs[52] = [500, 266, 13];
	L.knobs[54] = [548, 266, 13];
	L.knobs[55] = [500, 326, 13];
	L.cdj = true;
	return L;
}
// value text of the CDJ's own knob kinds
function fmtCdj(kn, v, m) {
	var t = kn.fmt[0];
	if (t === 'cdjpitch') {
		var rg = [0.08, 0.16, 0.5][m ? knobChoice(m.type.knobs[52], m.vals[52]) : 0];
		var p = (v * 2 - 1) * rg * 100;
		return (p >= 0 ? '+' : '') + p.toFixed(1) + '%';
	}
	if (t === 'cdjspd') {
		var r = m ? 0.05 * Math.pow(320, m.vals[kn.fmt[1]]) : 2, x = v * 2 - 1;
		var sp = x >= 0 ? Math.pow(1 + r, x) : 1 + x * Math.min(r, 4);
		return Math.abs(sp) < 0.005 ? 'STOP' : (sp < 0 ? 'REV ' : '') + 'x' + Math.abs(sp).toFixed(2);
	}
	if (t === 'cdjspr') { var rr = 0.05 * Math.pow(320, v); return 'max x' + (1 + rr).toFixed(rr < 9 ? 1 : 0); }
	if (t === 'cdjeq') {
		var db = v < 0.5 ? (v < 0.02 ? -40 : -26 * Math.pow(1 - v * 2, 1.4)) : (v - 0.5) * 12;
		return db <= -39 ? 'KILL' : (db > 0 ? '+' : '') + db.toFixed(1) + 'dB';
	}
	if (t === 'cdjfilt') return Math.abs(v - 0.5) < 0.02 ? 'OFF' : (v < 0.5 ? 'LP ' : 'HP ') + Math.round(Math.abs(v - 0.5) * 200) + '%';
	if (t === 'cdjsr') { var hz = 48000 / Math.pow(2, (1 - v) * 6.5); return v > 0.995 ? 'OFF' : (hz >= 1000 ? (hz / 1000).toFixed(1) + 'k' : Math.round(hz) + ''); }
	if (t === 'cdjbits') { var b = 2 + 14 * v; return b > 15.95 ? 'OFF' : b.toFixed(1); }
	if (t === 'cdjxf') return v < 0.03 ? 'A' : (v > 0.97 ? 'B' : '' + Math.round(v * 100));
	return v.toFixed(2);
}
function cdjIsBtn(kp) { return kp && kp[3] && kp[5]; }

// ---- static panel parts: the three screens, deck letters, button bodies
function cdjBg(g, m, col) {
	for (var i = 0; i < 3; i++) drawScreen(g, CDJ_SCR[i][0], CDJ_SCR[i][1], CDJ_SCR[i][2], CDJ_SCR[i][3], col);
	for (var dk = 0; dk < 2; dk++) {
		var x0 = dk ? 594 : 14;
		rrect(g, x0 - 4, 130, 400, 230, 5);
		g.set_source_rgba(0, 0, 0, 0.05);
		g.fill();
	}
	rrect(g, 422, 130, 156, 230, 5);
	g.set_source_rgba(0, 0, 0, 0.08);
	g.fill();
	var L = m.L;
	for (var b = 0; b < L.cbtns.length; b++) cdjBtn(g, L.cbtns[b], col, false);
}
function cdjBtn(g, b, col, lit, litCol) {
	var c = litCol || col;
	rrect(g, b.x - 1, b.y - 1, b.w + 2, b.h + 3, 4);
	g.set_source_rgba(0, 0, 0, 0.3);
	g.fill();
	rrect(g, b.x, b.y, b.w, b.h, 3);
	if (lit) lin(g, 0, b.y, 0, b.y + b.h, [[0, shade(c, 1.5)], [0.5, shade(c, 1.1)], [1, shade(c, 0.75)]]);
	else lin(g, 0, b.y, 0, b.y + b.h, [[0, [0.42, 0.44, 0.48, 1]], [0.5, [0.24, 0.25, 0.28, 1]], [1, [0.16, 0.17, 0.19, 1]]]);
	g.fill();
	rrect(g, b.x + 1, b.y + 1, b.w - 2, b.h * 0.45, 2);
	g.set_source_rgba(1, 1, 1, lit ? 0.35 : 0.1);
	g.fill();
	if (b.act === 'hot' && !lit) {
		var hc = hex(CDJ_CUECOL[b.n]);
		g.rectangle(b.x + 3, b.y + b.h - 4, b.w - 6, 2);
		g.set_source_rgba(hc[0], hc[1], hc[2], 0.7);
		g.fill();
	}
	var light = lit && (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) > 0.6;
	text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 3, 7.5, lit ? (light ? [0.05, 0.06, 0.08, 1] : [1, 1, 1, 1]) : [0.75, 0.78, 0.82, 1], 'c', true);
}

// ---- engine state the window keeps: cue points and hot cues (fractions of the track, -1 = none)
function cdjNewCues() {
	var a = [];
	for (var i = 0; i < 32; i++) a.push((i % 16) >= 3 && (i % 16) <= 12 ? -1 : 0);
	return a;
}
function cdjWriteCues(m) {
	if (!ctlBuf || !m.cues) return;
	for (var dk = 0; dk < 2; dk++) ctlBuf.poke(1, CAT.CDJC + dk * 16 + 3, m.cues.slice(dk * 16 + 3, dk * 16 + 13));
}
function cdjCmd(m, dk, code, arg) {
	if (!ctlBuf) return;
	var cb = CAT.CDJC + dk * 16;
	if (!m.cmdc) m.cmdc = [0, 0];
	var cur = ctlBuf.peek(1, cb, 1);
	m.cmdc[dk] = (Math.round((typeof cur === 'number' ? cur : 0) * 4096) + 1) % 4096;
	ctlBuf.poke(1, cb + 1, [code / 64, arg || 0]);
	ctlBuf.poke(1, cb, m.cmdc[dk] / 4096);
}
// what gen~ changed: switches (play stops at the end, CUE, brake), the loop size, cues, takes
var CDJ_BACK = [0, 19, 24, 43, 56, 57, 58, 59, 60, 61, 62, 63];
function cdjPoll(m) {
	if (!ctlBuf) return;
	var v = ctlBuf.peek(1, m.slot * NP, NP);
	if (typeof v !== 'number') {
		for (var i = 0; i < CDJ_BACK.length; i++) {
			var k = CDJ_BACK[i];
			if (Math.abs(v[k] - m.vals[k]) > 1e-6) { m.vals[k] = v[k]; if (k < 56) m.dirty = true; changedQuiet(); }
		}
	}
	var c = ctlBuf.peek(1, CAT.CDJC, 32);
	if (typeof c === 'number') return;
	if (!m.cues) m.cues = cdjNewCues();
	for (var dk = 0; dk < 2; dk++) {
		for (var j = 3; j < 13; j++) if (c[dk * 16 + j] !== m.cues[dk * 16 + j]) { m.cues[dk * 16 + j] = c[dk * 16 + j]; changedQuiet(); }
		var tk = c[dk * 16 + 13];
		if (m.takes === undefined) m.takes = [c[13], c[29]];
		if (tk !== m.takes[dk]) { m.takes[dk] = tk; cdjTakeDone(m, dk); }
	}
}
function cdjTrackLen(m, dk) {
	var k = fileIndex(m, dk), inf = fileInfo[k];
	return inf ? inf.n / Math.max(1, inf.sr) : 0;
}

// ---- buttons
function cdjPress(m, b, shift, rclick) {
	var dk = b.dk, a = b.act, k = fileIndex(m, dk);
	if (a === 'load') { askFile(k); return null; }
	if (a === 'cue') { cdjCmd(m, dk, CDJ.CUE); return null; }
	if (a === 'hot') {
		if (shift || rclick) { cdjCmd(m, dk, CDJ.DELHOT, b.n / 64); say('Hot cue ' + (b.n + 1) + ' cleared'); }
		else cdjCmd(m, dk, CDJ.HOT, b.n / 64);
		return null;
	}
	if (a === 'brake') { cdjCmd(m, dk, shift ? CDJ.SPIN : CDJ.BRAKE); return null; }
	if (a === 'loop') { cdjCmd(m, dk, CDJ.LOOP); return null; }
	if (a === 'half') { cdjCmd(m, dk, CDJ.HALF); return null; }
	if (a === 'double') { cdjCmd(m, dk, CDJ.DOUBLE); return null; }
	if (a === 'in') { cdjCmd(m, dk, CDJ.IN); return null; }
	if (a === 'out') { cdjCmd(m, dk, CDJ.OUT); return null; }
	if (a === 'back' || a === 'fwd') { cdjCmd(m, dk, CDJ.JUMP, a === 'fwd' ? 1 : 0); return null; }
	if (a === 'roll') { cdjCmd(m, dk, CDJ.ROLL); return { code: CDJ.UNROLL, arg: 0 }; }
	if (a === 'slow' || a === 'fast') { cdjCmd(m, dk, CDJ.NUDGE, (a === 'slow' ? 1 : 2) / 64); return { code: CDJ.NUDGE, arg: 0 }; }
	if (a === 'rec') { cdjRec(m, dk); return null; }
	return null;
}
function cdjRec(m, dk) {
	var o = 64 + dk * 16;
	if (m.d && m.d[o + 11] > 0.5) { cdjCmd(m, dk, CDJ.REC); say('Recording stopped'); return; }
	var k = fileIndex(m, dk), fb = fileBufs[k];
	var bars = [1, 2, 4, 8, 16][knobChoice(m.type.knobs[54], m.vals[54])];
	var bpm = monG[5] > 20 ? monG[5] : 120, ms = bars * 4 * 60000 / bpm;
	if (fb) {
		var n = fb.framecount(), len = fb.length(), bsr = len > 0 ? n / (len / 1000) : 48000;
		if (n < ms / 1000 * bsr * 1.1 + bsr * 0.2) fb.send('size', Math.ceil(ms * 1.1 + 500));
	}
	delete files[k];
	fileInfo[k] = { name: 'REC', n: 0, sr: 0, ch: 2, peaks: [], bpm: 0, beat: 0, state: 'rec' };
	cdjCmd(m, dk, CDJ.REC);
	say('REC ' + bars + (bars > 1 ? ' bars' : ' bar') + ' onto deck ' + 'AB'[dk] + ': IN ' + 'AB'[dk] + ', or the rack when nothing is patched');
}
var cdjTakeN = 0;
function cdjTakeDone(m, dk) {
	var k = fileIndex(m, dk), fb = fileBufs[k];
	if (!fb) return;
	var len = Math.round(m.vals[62 + dk] * 16777216), srv = m.vals[CAT.FILE_AT + dk * 3] * 100000;
	var inf = { name: 'TAKE ' + (++cdjTakeN) + '  ' + Math.round(m.vals[CAT.FILE_AT + dk * 3 + 1] * 300) + ' BPM', n: len || fb.framecount(), sr: srv || 48000, ch: 2,
		peaks: [], bpm: m.vals[CAT.FILE_AT + dk * 3 + 1] * 300, beat: 0, state: 'analysing', take: true };
	fileInfo[k] = inf;
	fileOverview(k);
	anaStart(k);
	say('Deck ' + 'AB'[dk] + ': take recorded, looping');
	mgraphics.redraw();
}
// a new file on deck dk: clear its cues (unless the set restored them) and send the deck back to the start
function cdjFileLoaded(m, dk, k) {
	var inf = fileInfo[k];
	m.vals[62 + dk] = 0;
	writeParam(m, 62 + dk);
	if (!m.cues) m.cues = cdjNewCues();
	if (!inf.keep) {
		for (var j = 3; j < 13; j++) m.cues[dk * 16 + j] = -1;
		cdjWriteCues(m);
	}
	cdjCmd(m, dk, CDJ.RESET);
}
// after the analysis: phrase starts (bars 1, 17, 33, 65) as the first hot cues, like the web deck
function cdjDefaultCues(m, dk, inf) {
	if (!m.cues || inf.keep || inf.take || !inf.bpm) return;
	for (var j = 4; j < 12; j++) if (m.cues[dk * 16 + j] > -0.5) return;
	var bar = 4 * 60 / inf.bpm, dur = inf.n / inf.sr, at = [0, 16, 32, 64];
	for (var i = 0; i < 4; i++) {
		var p = inf.beat + at[i] * bar;
		if (p < dur - bar) m.cues[dk * 16 + 4 + i] = p / dur;
	}
	cdjWriteCues(m);
}

// ---- clicks on the screens: seek (zoom strip: relative, overview: absolute), or load
function cdjScreenAt(lx, ly) {
	for (var dk = 0; dk < 2; dk++) {
		var S = CDJ_SCR[dk * 2];
		if (lx >= S[0] && lx < S[0] + S[2] && ly >= S[1] && ly < S[1] + S[3]) return dk;
	}
	return -1;
}
function cdjScreenClick(m, lx, ly) {
	var dk = cdjScreenAt(lx, ly);
	if (dk < 0) return false;
	var k = fileIndex(m, dk), inf = fileInfo[k], S = CDJ_SCR[dk * 2];
	if (!inf || !inf.n || inf.state === 'rec' || !m.d || !(m.d[64 + dk * 16 + 5] > 0)) { askFile(k); return true; }
	var R = cdjRects(S), f;
	if (ly >= R.ov[1] - 2) f = (lx - R.ov[0]) / R.ov[2];
	else {
		var z = cdjZoom(m, dk, inf);
		f = (z.t + (lx - (R.zm[0] + R.zm[2] / 2)) * z.spp) / (inf.n / inf.sr);
	}
	cdjCmd(m, dk, CDJ.SEEK, Math.max(0, Math.min(0.9999, f)));
	return true;
}
function cdjRects(S) {
	return { zm: [S[0] + 4, S[1] + 15, S[2] - 8, 36], ov: [S[0] + 4, S[1] + 55, S[2] - 8, 18] };
}
// zoom window: 8 beats of the track (4 s without a tempo), centred on the playhead
function cdjZoom(m, dk, inf) {
	var d = m.d || [], pos = d[64 + dk * 16] || 0, dur = inf.n / Math.max(1, inf.sr);
	var win = inf.bpm > 20 ? 8 * 60 / inf.bpm : 4;
	return { t: pos * dur, win: win, spp: win / (CDJ_SCR[0][2] - 8), dur: dur };
}

// ---- the display: two deck screens and the mixer screen
function cdjDisplay(g, m, c) {
	cdjDeckScreen(g, m, 0, c);
	cdjDeckScreen(g, m, 1, COL_B);
	cdjMixScreen(g, m, c);
}
function cdjFmtT(s) { s = Math.max(0, s); var mm = Math.floor(s / 60), x = s - mm * 60; return mm + ':' + (x < 10 ? '0' : '') + x.toFixed(1); }
function cdjDeckScreen(g, m, dk, c) {
	var S = CDJ_SCR[dk * 2], d = m.d || [], o = 64 + dk * 16, k = fileIndex(m, dk), inf = fileInfo[k];
	var x = S[0] + 4, y = S[1], w = S[2] - 8;
	box(g, x, y + 3, 11, 10, c, 0.9);
	small(g, 'AB'[dk], x + 5.5, y + 11, [0.05, 0.05, 0.08, 1], 'c', 8);
	var rs = d[o + 11] || 0;
	if (rs > 0.5) {
		var pr = clamp01(d[o + 12] || 0);
		small(g, rs < 1.5 ? 'REC: WAITING FOR THE BAR' : 'RECORDING ' + Math.round(pr * 100) + '%', x + 16, y + 11, [1, 0.45, 0.4, 1], 'l', 7.5);
		box(g, x, y + 30, w, 14, [1, 1, 1], 0.06);
		box(g, x, y + 30, w * pr, 14, [1, 0.3, 0.25], 0.5 + 0.3 * Math.sin(frame * 0.3));
		return;
	}
	if (!inf || !inf.n || !(d[o + 5] > 0)) {
		noFile(g, x, y + 15, w, S[3] - 18, c, inf && (inf.state === 'loading' || inf.state === 'waiting') ? 'LOADING ' + inf.name.toUpperCase() : 'DECK ' + 'AB'[dk] + ':  CLICK TO LOAD, DROP A FILE, OR REC');
		return;
	}
	var rate = d[o + 2] || 0, bnow = d[o + 3] || 0, play = d[o + 1] > 0.5, dur = inf.n / Math.max(1, inf.sr);
	var pos = d[o] || 0, t = pos * dur;
	// header: name, tempo, pitch, time
	var pct = (Math.abs(rate) - 1) * 100;
	small(g, inf.name.toUpperCase().substr(0, 26), x + 16, y + 11, [1, 1, 1, 0.8], 'l', 7);
	small(g, (bnow > 0 ? bnow.toFixed(1) : '---.-') + ' BPM', x + w - 148, y + 11, [c[0], c[1], c[2], 1], 'l', 7.5);
	small(g, play ? (rate < 0 ? 'REV ' : '') + (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%' : 'PAUSE', x + w - 92, y + 11, play ? [1, 1, 1, 0.75] : [1, 0.5, 0.4, 1], 'l', 7);
	small(g, cdjFmtT(t) + ' -' + cdjFmtT(dur - t), x + w, y + 11, [1, 1, 1, 0.6], 'r', 7);
	var R = cdjRects(S), z = cdjZoom(m, dk, inf), Z = R.zm, cx = Z[0] + Z[2] / 2, mid = Z[1] + Z[3] / 2;
	// zoomed waveform: three bands (red lows, green mids, blue highs) or the plain peaks
	var B = inf.bands, step = 2, px, tt, i, v;
	var binDur = B ? dur / B.n : dur / Math.max(1, inf.peaks.length);
	for (px = 0; px < Z[2]; px += step) {
		tt = z.t + (px - Z[2] / 2) * z.spp;
		if (tt < 0 || tt >= dur) continue;
		i = Math.floor(tt / binDur);
		var past = tt <= z.t;
		if (B) {
			var lo = B.lo[i] || 0, mi = B.mi[i] || 0, hi = B.hi[i] || 0;
			box(g, Z[0] + px, mid - lo * Z[3] / 2, step - 0.4, lo * Z[3], [0.95, 0.25, 0.2], past ? 0.55 : 0.9);
			box(g, Z[0] + px, mid - mi * Z[3] / 2.4, step - 0.4, mi * Z[3] / 1.2, [0.35, 0.95, 0.4], past ? 0.45 : 0.75);
			box(g, Z[0] + px, mid - hi * Z[3] / 3, step - 0.4, hi * Z[3] / 1.5, [0.35, 0.6, 1], past ? 0.45 : 0.75);
		} else {
			v = Math.min(1, (inf.peaks[i] || 0) * 1.6);
			box(g, Z[0] + px, mid - v * Z[3] / 2, step - 0.4, v * Z[3], c, past ? 0.5 : 0.85);
		}
	}
	// beat grid: a tick per beat, bars brighter
	if (inf.bpm > 20) {
		var bl = 60 / inf.bpm, b0 = Math.ceil((z.t - z.win / 2 - inf.beat) / bl);
		for (var bb = b0; inf.beat + bb * bl <= z.t + z.win / 2; bb++) {
			var bx = cx + (inf.beat + bb * bl - z.t) / z.spp;
			if (bx < Z[0] || bx > Z[0] + Z[2]) continue;
			var bar = ((bb % 4) + 4) % 4 === 0;
			box(g, bx, Z[1], 1, bar ? 5 : 3, [1, 1, 1], bar ? 0.8 : 0.4);
			box(g, bx, Z[1] + Z[3] - (bar ? 5 : 3), 1, bar ? 5 : 3, [1, 1, 1], bar ? 0.8 : 0.4);
		}
	}
	var lon = d[o + 6] > 0.5, ls = d[o + 7] || 0, le = d[o + 8] || 0;
	if (lon) {
		var lx0 = cx + (ls * dur - z.t) / z.spp, lx1 = cx + (le * dur - z.t) / z.spp;
		lx0 = Math.max(Z[0], lx0); lx1 = Math.min(Z[0] + Z[2], lx1);
		if (lx1 > lx0) box(g, lx0, Z[1], lx1 - lx0, Z[3], d[o + 9] > 0.5 ? [0.4, 0.8, 1] : [1, 0.8, 0.3], 0.16);
	}
	var cues = m.cues || [];
	for (i = 0; i < 8; i++) {
		var hc = cues[dk * 16 + 4 + i];
		if (hc === undefined || hc < -0.5) continue;
		var hx = cx + (hc * dur - z.t) / z.spp, col = hex(CDJ_CUECOL[i]);
		if (hx >= Z[0] && hx <= Z[0] + Z[2]) { box(g, hx, Z[1], 1.5, Z[3], col, 0.9); box(g, hx, Z[1], 8, 7, col, 1); small(g, '' + (i + 1), hx + 4, Z[1] + 6, [0, 0, 0, 1], 'c', 6); }
	}
	box(g, cx - 0.75, Z[1] - 1, 1.5, Z[3] + 2, [1, 1, 1], 0.95);
	// overview: the whole track, the played part brighter, hot cues, loop, playhead
	var V = R.ov, pk = inf.peaks, n = pk.length, bw = V[2] / Math.max(1, n), vm = V[1] + V[3] / 2;
	for (i = 0; i < n; i++) {
		v = Math.min(1, pk[i] * 1.6) * (V[3] / 2 - 1);
		box(g, V[0] + i * bw, vm - v, Math.max(1, bw - 0.2), Math.max(1, v * 2), c, i / n <= pos ? 0.85 : 0.4);
	}
	if (lon) box(g, V[0] + V[2] * ls, V[1], Math.max(1.5, V[2] * (le - ls)), V[3], [1, 0.8, 0.3], 0.3);
	for (i = 0; i < 8; i++) {
		var h2 = cues[dk * 16 + 4 + i];
		if (h2 !== undefined && h2 > -0.5) box(g, V[0] + V[2] * h2, V[1], 1.5, V[3], hex(CDJ_CUECOL[i]), 0.95);
	}
	var cue = cues[dk * 16 + 3];
	if (cue === undefined || cue < -0.5) cue = inf.beat / dur;
	g.move_to(V[0] + V[2] * cue - 3, V[1] - 1); g.line_to(V[0] + V[2] * cue + 3, V[1] - 1); g.line_to(V[0] + V[2] * cue, V[1] + 4); g.close_path();
	g.set_source_rgba(1, 0.6, 0.2, 1); g.fill();
	box(g, V[0] + V[2] * pos - 0.75, V[1] - 2, 1.5, V[3] + 4, [1, 1, 1], 1);
	// status: SYNC / MASTER, beat lights
	var st = d[o + 15] || 0, mst = Math.round(d[100] === undefined ? -1 : d[100]);
	var tag = mst === dk ? 'MASTER' : (st >= 4 ? 'SYNC' : (m.vals[dk * 24 + 1] > 0.5 ? 'SYNC?' : ''));
	if (tag) small(g, tag, x + w, Z[1] + 8, tag === 'MASTER' ? [1, 0.75, 0.3, 1] : [0.4, 1, 0.6, 1], 'r', 6.5);
	var bph = d[o + 4] || 0, cur = ((Math.floor(bph) % 4) + 4) % 4;
	for (i = 0; i < 4; i++) box(g, x + i * 7, Z[1] + 2, 5, 3, i === 0 ? [1, 0.45, 0.3] : c, play && inf.bpm && i === cur ? 1 : 0.15);
}
function cdjMixScreen(g, m, c) {
	var S = CDJ_SCR[1], d = m.d || [], x = S[0] + 6, y = S[1], w = S[2] - 12;
	var s = 'MIXER';
	if (focus && focus.m === m) s = fmtFocus(m, focus.k);
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(8.5);
	rgba(g, c);
	s = s.toUpperCase();
	while (s.length > 3 && g.text_measure(s)[0] > w) s = s.substr(0, s.length - 1);
	g.move_to(x, y + 11);
	g.show_text(s);
	// crossfader track and cap
	var xf = d[96] === undefined ? m.vals[48] : d[96];
	box(g, x + 4, y + 26, w - 8, 3, [1, 1, 1], 0.15);
	box(g, x + 4 + (w - 8) * xf - 4, y + 21, 8, 13, [0.95, 0.35, 0.25], 1);
	small(g, 'A', x, y + 31, [1, 1, 1, 0.6], 'l', 7);
	small(g, 'B', x + w, y + 31, [1, 1, 1, 0.6], 'r', 7);
	// master meters
	var lv = [d[97] || 0, d[98] || 0];
	for (var ch = 0; ch < 2; ch++) {
		for (var i = 0; i < 24; i++) {
			var db = -42 + i * 2;
			var lit = lv[ch] > 0 && 20 * Math.log(lv[ch]) / Math.LN10 >= db;
			box(g, x + 4 + i * ((w - 8) / 24), y + 42 + ch * 7, (w - 8) / 24 - 1, 5, i > 20 ? [1, 0.3, 0.2] : (i > 16 ? [1, 0.8, 0.25] : [0.35, 0.95, 0.5]), lit ? 1 : 0.12);
		}
	}
	var lim = d[99] || 0;
	small(g, (m.vals[53] > 0.5 ? 'SYNC: DECKS' : 'SYNC: LIVE'), x, y + S[3] - 6, [1, 1, 1, 0.55], 'l', 6.5);
	if (lim > 0.02) small(g, 'LIMIT', x + w, y + S[3] - 6, [1, 0.6, 0.3, 1], 'r', 6.5);
}
function fmtFocus(m, k) {
	var kn = m.type.knobs[k];
	var s = kn.label + '  ' + fmtVal(kn, m.vals[k], m);
	var rt = routesOn(m.slot, k);
	if (rt.length) s += '  MOD ' + (rt[rt.length - 1].steps > 1 ? 'STEP' : (rt[rt.length - 1].depth > 0 ? '+' : '') + Math.round(rt[rt.length - 1].depth * 100) + '%');
	return s;
}
// lit buttons: loop, roll, rec, set hot cues, CUE while paused
function cdjDynamic(g, m, col) {
	var L = m.L, d = m.d || [], cues = m.cues || [];
	for (var i = 0; i < L.cbtns.length; i++) {
		var b = L.cbtns[i], o = 64 + b.dk * 16, lit = false, lc = null;
		if (b.act === 'hot') { var h = cues[b.dk * 16 + 4 + b.n]; if (h !== undefined && h > -0.5) { lit = true; lc = hex(CDJ_CUECOL[b.n]); } }
		else if (b.act === 'loop') lit = d[o + 6] > 0.5 && !(d[o + 9] > 0.5);
		else if (b.act === 'roll') lit = d[o + 9] > 0.5;
		else if (b.act === 'rec') { lit = d[o + 11] > 0.5 && (frame % 16) < 10; lc = [1, 0.25, 0.2, 1]; }
		else if (b.act === 'brake') lit = (d[o + 15] % 4) > 0.5;
		else if (b.act === 'cue') { lit = !(d[o + 1] > 0.5) && d[o + 5] > 0 && (frame % 30) < 15; lc = [1, 0.6, 0.2, 1]; }
		else if (b.act === 'in') { var li = cues[b.dk * 16 + 12]; lit = li !== undefined && li > -0.5 && !(d[o + 6] > 0.5); lc = [1, 0.8, 0.3, 1]; }
		if (lit) cdjBtn(g, b, col, true, lc);
	}
}
// saved with the rack: cue, hot cues and loop in of each deck
function cdjExtra() {
	var a = [], list = [];
	for (var q = 0; q < mods.length; q++) if (mods[q].type.ui === 'cdj' && mods[q].cues) list.push(mods[q]);
	a.push(list.length);
	for (q = 0; q < list.length; q++) {
		a.push(list[q].slot);
		for (var dk = 0; dk < 2; dk++) for (var j = 3; j < 13; j++) a.push(Math.round(list[q].cues[dk * 16 + j] * 1e6) / 1e6);
	}
	return a;
}
function cdjLoadExtra(a, p) {
	if (p >= a.length) return p;
	var n = a[p++];
	for (var q = 0; q < n; q++) {
		var m = moduleAtSlot(a[p++]);
		var c = cdjNewCues();
		for (var dk = 0; dk < 2; dk++) for (var j = 3; j < 13; j++) c[dk * 16 + j] = a[p++];
		if (m) { m.cues = c; m.cuesRestored = true; }
	}
	return p;
}
