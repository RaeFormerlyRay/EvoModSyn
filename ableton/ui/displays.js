// ------------------------------------------------------------ module displays
// Every module has a screen under its header that shows what it is doing,
// fed by gen~ through the ---pmmon buffer: m.d holds the slot's 128 display
// values (0..63 a scope trace, 64..127 module state, see dsp/rack.genexpr),
// and m.h keeps short histories that the poll task fills at 30 frames/s.
// Appended to rack_ui.js by build.py. ES5 only.

var NOTE_N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function noteName(n) { n = Math.round(n); return NOTE_N[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 2); }
function traceCol(T) {
	var c = hex(T.color);
	return [c[0] + (1 - c[0]) * 0.35, c[1] + (1 - c[1]) * 0.35, c[2] + (1 - c[2]) * 0.35, 1];
}
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

// the screen itself, drawn once into the static panel layer
function drawScreen(g, x, y, w, h, col) {
	rrect(g, x - 2, y - 2, w + 4, h + 4, 5);
	lin(g, 0, y - 2, 0, y + h + 2, [[0, [0.3, 0.31, 0.34, 1]], [1, [0.92, 0.93, 0.95, 1]]]);
	g.fill();
	rrect(g, x, y, w, h, 4);
	lin(g, x, y, x, y + h, [[0, [0.02, 0.03, 0.05, 1]], [1, [0.05, 0.08, 0.12, 1]]]);
	g.fill();
	// dot grid
	g.set_source_rgba(col[0], col[1], col[2], 0.13);
	for (var gx = x + 6; gx < x + w - 3; gx += 8) {
		for (var gy = y + 20; gy < y + h - 2; gy += 8) {
			g.rectangle(gx, gy, 1, 1);
		}
	}
	g.fill();
	// title rule
	g.set_source_rgba(col[0], col[1], col[2], 0.25);
	g.rectangle(x + 4, y + 15, w - 8, 1);
	g.fill();
	// glass
	rrect(g, x + 1, y + 1, w - 2, h * 0.42, 4);
	lin(g, 0, y, 0, y + h * 0.42, [[0, [1, 1, 1, 0.09]], [1, [1, 1, 1, 0.01]]]);
	g.fill();
}

// an illuminated push switch, used for every two-way choice
function drawToggle(g, x, y, r, on, col, label) {
	var bw = Math.max(34, r * 2 + 10), bh = Math.max(18, r + 8);
	var bx = x - bw / 2, by = y - bh / 2;
	rrect(g, bx - 2, by - 2, bw + 4, bh + 5, 5);
	g.set_source_rgba(0, 0, 0, 0.3);
	g.fill();
	rrect(g, bx, by, bw, bh, 4);
	if (on) lin(g, 0, by, 0, by + bh, [[0, shade(col, 1.5)], [0.5, shade(col, 1.1)], [1, shade(col, 0.75)]]);
	else lin(g, 0, by, 0, by + bh, [[0, [0.42, 0.44, 0.48, 1]], [0.5, [0.24, 0.25, 0.28, 1]], [1, [0.16, 0.17, 0.19, 1]]]);
	g.fill();
	if (on) {
		rrect(g, bx - 3, by - 3, bw + 6, bh + 6, 6);
		g.set_source_rgba(col[0], col[1], col[2], 0.25);
		g.set_line_width(3);
		g.stroke();
	}
	rrect(g, bx + 1, by + 1, bw - 2, bh * 0.45, 3);
	g.set_source_rgba(1, 1, 1, on ? 0.35 : 0.12);
	g.fill();
	rrect(g, bx + 0.5, by + 0.5, bw - 1, bh - 1, 4);
	g.set_source_rgba(0, 0, 0, 0.6);
	g.set_line_width(1);
	g.stroke();
	var light = on && (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 0.6;
	text(g, label, x, y + 3.5, 8, on ? (light ? [0.05, 0.06, 0.08, 1] : [1, 1, 1, 1]) : [0.75, 0.78, 0.82, 1], 'c', true);
}

// ---- drawing primitives
function pathPts(g, p) {
	if (p.length < 4) return;
	g.move_to(p[0], p[1]);
	for (var i = 2; i < p.length; i += 2) g.line_to(p[i], p[i + 1]);
}
function glow(g, p, c, lw, a) {
	a = a === undefined ? 1 : a;
	g.set_line_join('round');
	g.set_line_cap('round');
	pathPts(g, p); g.set_line_width(lw * 4.5); g.set_source_rgba(c[0], c[1], c[2], 0.08 * a); g.stroke();
	pathPts(g, p); g.set_line_width(lw * 2.2); g.set_source_rgba(c[0], c[1], c[2], 0.22 * a); g.stroke();
	pathPts(g, p); g.set_line_width(lw); g.set_source_rgba(c[0], c[1], c[2], a); g.stroke();
	g.set_line_cap('butt');
}
function faint(g, p, c, lw, a) {
	pathPts(g, p); g.set_line_width(lw); g.set_source_rgba(c[0], c[1], c[2], a); g.stroke();
}
function dot(g, x, y, r, c, a) {
	a = a === undefined ? 1 : a;
	rad(g, x, y, 0.5, x, y, r * 3.2, [[0, [c[0], c[1], c[2], 0.55 * a]], [1, [c[0], c[1], c[2], 0]]]);
	g.ellipse(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
	g.fill();
	g.ellipse(x - r, y - r, 2 * r, 2 * r);
	g.set_source_rgba(1, 1, 1, 0.9 * a);
	g.fill();
}
function box(g, x, y, w, h, c, a) {
	g.rectangle(x, y, w, h);
	g.set_source_rgba(c[0], c[1], c[2], a);
	g.fill();
}
function small(g, s, x, y, c, align, size) { text(g, s, x, y, size || 7, c, align || 'l', true); }
// the scope trace (display 0..63) across a rectangle
function scopePts(d, x, y, w, h, gain) {
	var p = [];
	for (var i = 0; i < 64; i++) p.push(x + w * i / 63, y + h / 2 - Math.max(-1, Math.min(1, (d[i] || 0) * gain)) * h / 2);
	return p;
}
function hist(m, key, n) {
	var a = m.h[key];
	if (!a) { a = []; for (var i = 0; i < n; i++) a.push(0); m.h[key] = a; }
	return a;
}
function histPush(m, key, v, n) {
	var a = hist(m, key, n);
	a.shift();
	a.push(v);
}
function knobv(m, key) {
	var T = m.type;
	for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].key === key) return m.vals[k];
	return 0;
}
function knobexp(m, key) {
	var T = m.type;
	for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].key === key) {
		var f = T.knobs[k].fmt;
		return f[1] * Math.pow(f[2] / f[1], m.vals[k]);
	}
	return 1;
}

// ADSR / AD shape with a glowing head that travels in real time.
// st: 0 idle, 1 attack, 2 decay (then sustain), 3 release; tms = ms in stage
function drawEnv(g, x, y, w, h, A, D, S, R, mode, st, tms, lv0, lvl, c) {
	var tA = Math.log(1 + A / 3), tD = Math.log(1 + D / 3), tR = Math.log(1 + R / 3);
	var ad = mode > 0.5;
	var tS = ad ? 0 : (tA + tD + tR) * 0.3 + 0.3;
	var tot = tA + tD + tS + (ad ? 0 : tR);
	var sx = w / Math.max(tot, 0.001);
	var pts = [], i, f;
	function Y(v) { return y + h - 2 - v * (h - 6); }
	var x0 = x, x1 = x0 + tA * sx, x2 = x1 + tD * sx, x3 = x2 + tS * sx, x4 = x3 + (ad ? 0 : tR * sx);
	pts.push(x0, Y(0), x1, Y(1));
	for (i = 1; i <= 14; i++) { f = i / 14; pts.push(x1 + (x2 - x1) * f, Y(ad ? 1 - f : S + (1 - S) * Math.exp(-4.6 * f))); }
	if (!ad) {
		pts.push(x3, Y(S));
		for (i = 1; i <= 14; i++) { f = i / 14; pts.push(x3 + (x4 - x3) * f, Y(S * Math.exp(-4.6 * f))); }
	}
	// stage markers
	g.set_source_rgba(c[0], c[1], c[2], 0.18);
	g.rectangle(x1, y + 2, 1, h - 4); g.rectangle(x2, y + 2, 1, h - 4);
	if (!ad) g.rectangle(x3, y + 2, 1, h - 4);
	g.fill();
	// fill under the curve
	pathPts(g, pts); g.line_to(pts[pts.length - 2], Y(0)); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.22]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, pts, c, 1.2, 0.45);
	if (st < 0.5) return;
	// head position from the real stage timing; height from the real level
	var hx = x0;
	if (st < 1.5) hx = x0 + (x1 - x0) * clamp01(tms / Math.max(A, 0.5));
	else if (st < 2.5) {
		f = clamp01(tms / Math.max(D, 1));
		hx = x1 + (x2 - x1) * f;
		if (f >= 1 && !ad) hx = x2 + (x3 - x2) * (0.5 + 0.5 * Math.sin(frame * 0.12)) ;
	} else hx = x3 + (x4 - x3) * clamp01(tms / Math.max(R, 1));
	var hy = Y(clamp01(lvl));
	// bright trail along the curve up to the head
	var tr = [];
	for (i = 0; i < pts.length; i += 2) { if (pts[i] <= hx) tr.push(pts[i], pts[i + 1]); }
	tr.push(hx, hy);
	glow(g, tr, c, 1.8, 1);
	g.set_source_rgba(c[0], c[1], c[2], 0.35);
	g.rectangle(hx, y + 2, 1, h - 4);
	g.fill();
	dot(g, hx, hy, 2.4, c, 1);
}

// ---------------------------------------------------------------- per module
var DISPLAYS = {};

DISPLAYS.midicv = function (g, m, x, y, w, h, c) {
	var d = m.d, i, n;
	var held = {}, nh = Math.min(16, Math.round(d[79] || 0));
	for (i = 0; i < nh; i++) held[Math.round(d[80 + i])] = 1;
	var last = Math.round(d[70] || 60);
	var base = Math.max(0, Math.min(104, Math.floor(last / 12) * 12 - 6));
	if (base % 12 !== 0) base = Math.floor(base / 12) * 12;
	// keyboard: two octaves
	var kw = Math.min(96, w * 0.42), wk = kw / 14, wi = 0;
	var whites = [0, 2, 4, 5, 7, 9, 11], blacks = [1, 3, 6, 8, 10];
	for (var o = 0; o < 2; o++) {
		for (i = 0; i < 7; i++) {
			n = base + o * 12 + whites[i];
			var on = held[n];
			rrect(g, x + wi * wk + 0.5, y, wk - 1, h, 1.5);
			g.set_source_rgba(on ? c[0] : 0.78, on ? c[1] : 0.8, on ? c[2] : 0.84, on ? 1 : 0.85);
			g.fill();
			if (on) dot(g, x + wi * wk + wk / 2, y + h - 6, 1.6, c, 1);
			wi++;
		}
	}
	for (o = 0; o < 2; o++) {
		for (i = 0; i < 5; i++) {
			n = base + o * 12 + blacks[i];
			var bx = x + (o * 7 + [1, 2, 4, 5, 6][i]) * wk - wk * 0.32;
			g.rectangle(bx, y, wk * 0.64, h * 0.58);
			g.set_source_rgba(held[n] ? c[0] : 0.06, held[n] ? c[1] : 0.07, held[n] ? c[2] : 0.09, 1);
			g.fill();
		}
	}
	// piano roll of the pitch over the last two seconds
	var rx = x + kw + 6, rw = w - kw - 22;
	var ph = hist(m, 'pitch', 64), gh = hist(m, 'gate', 64);
	var lo = 99, hi = -99;
	for (i = 0; i < ph.length; i++) if (gh[i]) { lo = Math.min(lo, ph[i]); hi = Math.max(hi, ph[i]); }
	if (lo > hi) { lo = -1; hi = 1; }
	var mid = (lo + hi) / 2, span = Math.max(hi - lo, 1) + 0.4;
	function PY(p) { return y + h / 2 - (p - mid) / span * (h - 8); }
	var seg = rw / ph.length;
	for (i = 0; i < ph.length; i++) {
		if (!gh[i]) continue;
		var a = 0.25 + 0.75 * i / ph.length;
		box(g, rx + i * seg, PY(ph[i]) - 1.5, seg + 0.6, 3, c, a);
	}
	if (d[65] > 0.5) dot(g, rx + rw, PY(d[64]), 2.2, c, 1);
	// velocity and mod wheel bars
	var bx2 = x + w - 12;
	box(g, bx2, y, 4, h, [1, 1, 1], 0.08);
	box(g, bx2, y + h * (1 - clamp01(d[66])), 4, h * clamp01(d[66]), c, 0.9);
	box(g, bx2 + 6, y, 4, h, [1, 1, 1], 0.08);
	box(g, bx2 + 6, y + h * (1 - clamp01(d[68])), 4, h * clamp01(d[68]), [1, 0.75, 0.3], 0.9);
	var bend = d[67] || 0;
	box(g, rx + rw / 2, y + h - 2, rw / 2 * bend, 2, [1, 0.75, 0.3], 0.9);
};
DISPLAYS.midicv.title = function (m) {
	var d = m.d;
	return (d[65] > 0.5 ? noteName(d[70]) + '  VEL ' + Math.round((d[66] || 0) * 127) : 'MIDI-CV ' + (m.i + 1)) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]);
};

DISPLAYS.miditrig = function (g, m, x, y, w, h, c) {
	var d = m.d, fl = hist(m, 'flash', 8);
	var pw = (w - 9) / 4, phh = (h - 3) / 2;
	for (var k = 0; k < 8; k++) {
		var px = x + (k % 4) * (pw + 3), py = y + Math.floor(k / 4) * (phh + 3);
		var f = fl[k];
		rrect(g, px, py, pw, phh, 3);
		g.set_source_rgba(c[0] * (0.15 + 0.85 * f), c[1] * (0.15 + 0.85 * f), c[2] * (0.15 + 0.85 * f), 1);
		g.fill();
		if (f > 0.05) {
			rrect(g, px - 2, py - 2, pw + 4, phh + 4, 4);
			g.set_source_rgba(c[0], c[1], c[2], 0.3 * f);
			g.set_line_width(2);
			g.stroke();
		}
		small(g, noteName((d[80] || 36) + k), px + pw / 2, py + phh / 2 + 3, f > 0.5 ? [0, 0, 0, 0.8] : [1, 1, 1, 0.5], 'c', 6.5);
	}
};
DISPLAYS.miditrig.poll = function (m) {
	var d = m.d, fl = hist(m, 'flash', 8), lc = hist(m, 'lastc', 8);
	for (var k = 0; k < 8; k++) {
		fl[k] *= 0.8;
		if (d[64 + k] !== lc[k]) { lc[k] = d[64 + k]; fl[k] = 0.5 + 0.5 * clamp01(d[72 + k]); }
	}
};

DISPLAYS.pulse = function (g, m, x, y, w, h, c) {
	var d = m.d, ph = d[64] || 0, run = d[66] > 0.5;
	var r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2;
	var cur = Math.floor(ph * 16);
	for (var i = 0; i < 16; i++) {
		var a = -Math.PI / 2 + i / 16 * Math.PI * 2;
		var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
		var age = (cur - i + 16) % 16;
		var lit = run ? Math.max(0, 1 - age / 4) : 0;
		var big = i % 4 === 0 ? 2.4 : 1.5;
		g.ellipse(px - big, py - big, big * 2, big * 2);
		g.set_source_rgba(c[0], c[1], c[2], 0.2 + 0.8 * lit);
		g.fill();
		if (age === 0 && run) dot(g, px, py, 2, c, 1);
	}
	// sweeping hand
	var ha = -Math.PI / 2 + ph * Math.PI * 2;
	glow(g, [cx, cy, cx + Math.cos(ha) * (r - 5), cy + Math.sin(ha) * (r - 5)], c, 1.2, run ? 1 : 0.3);
	var tx = cx + r + 8;
	var bars = Math.floor(d[65] || 0) + 1, beat = Math.floor(ph * 4) + 1;
	text(g, bars + '.' + beat, tx, y + 18, 17, c, 'l', true);
	small(g, (d[67] || 120).toFixed(1) + ' BPM', tx, y + 30, [c[0], c[1], c[2], 0.8], 'l', 8);
	small(g, d[69] > 0.5 ? 'FREE' : 'LIVE', tx, y + h - 1, [1, 1, 1, 0.5], 'l', 7);
	box(g, tx + 32, y + h - 6, 40, 3, [1, 1, 1], 0.1);
	box(g, tx + 32, y + h - 6, 40 * clamp01((d[68] || 0) * 4), 3, c, 0.9);
};
DISPLAYS.pulse.title = function (m) { return 'PULSE  ' + (m.d[66] > 0.5 ? '▶ RUN' : '■ STOP'); };

DISPLAYS.macros = function (g, m, x, y, w, h, c) {
	var bw = (w - 14) / 8;
	for (var k = 0; k < 8; k++) {
		var v = clamp01(m.d[64 + k] || 0), bx = x + k * (bw + 2);
		box(g, bx, y, bw, h - 9, [1, 1, 1], 0.06);
		var segs = 10;
		for (var sI = 0; sI < segs; sI++) {
			var on = v * segs > sI + 0.25;
			box(g, bx + 1, y + h - 11 - (sI + 1) * ((h - 11) / segs) + 1, bw - 2, (h - 11) / segs - 1.5, c, on ? 0.95 : 0.1);
		}
		small(g, '' + (k + 1), bx + bw / 2, y + h, [1, 1, 1, 0.55], 'c', 6.5);
	}
};

DISPLAYS.audioin = function (g, m, x, y, w, h, c) {
	var d = m.d;
	faint(g, scopePts(d, x, y, w, h * 0.55, 1.2), c, 1, 0.28);
	var pk = hist(m, 'pk', 2);
	var lv = [d[64] || 0, d[65] || 0];
	for (var ch = 0; ch < 2; ch++) {
		var db = lv[ch] > 0 ? 20 * Math.log(lv[ch]) / Math.LN10 : -90;
		var f = clamp01((db + 54) / 54);
		pk[ch] = Math.max(pk[ch] * 0.985, f);
		var my = y + h * 0.58 + ch * 9, segs = 24, sw = w / segs;
		for (var i = 0; i < segs; i++) {
			var on = f * segs > i;
			var sc = i >= 21 ? [1, 0.3, 0.25] : (i >= 17 ? [1, 0.8, 0.25] : c);
			box(g, x + i * sw, my, sw - 1, 6, sc, on ? 1 : 0.1);
		}
		box(g, x + Math.min(segs - 1, Math.floor(pk[ch] * segs)) * sw, my - 1, 2, 8, [1, 1, 1], 0.9);
		small(g, ch ? 'R' : 'L', x - 1, my + 6, [1, 1, 1, 0.5], 'r', 6);
	}
	// follower and threshold
	var ey = y + h - 2;
	box(g, x, ey, w, 2, [1, 1, 1], 0.08);
	box(g, x, ey, w * clamp01(d[66]), 2, [1, 0.8, 0.3], 1);
	box(g, x + w * clamp01(d[68]), ey - 3, 1.5, 5, [1, 1, 1], 0.9);
	if (d[67] > 0.5) dot(g, x + w - 4, y + 4, 2, [0.4, 1, 0.5], 1);
};
DISPLAYS.audioin.title = function (m) { return 'AUDIO IN  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

DISPLAYS.seq = function (g, m, x, y, w, h, c) {
	var d = m.d, len = Math.max(1, Math.round(d[68] || 16)), cur = Math.round(d[64] || 0);
	var cw = w / 16, p = [];
	for (var st = 0; st < 16; st++) {
		var on = m.vals[32 + st] > 0.5, v = m.vals[16 + st];
		var py = y + h - 4 - v * (h - 10);
		if (st < len) p.push(x + st * cw + cw / 2, py);
		box(g, x + st * cw + 2, y + h - 2, cw - 4, 2, c, st < len ? (on ? 0.8 : 0.2) : 0.05);
	}
	glow(g, p, c, 1.2, 0.6);
	for (st = 0; st < len; st++) {
		if (m.vals[32 + st] > 0.5) {
			var vy = y + h - 4 - m.vals[16 + st] * (h - 10);
			g.ellipse(x + st * cw + cw / 2 - 2, vy - 2, 4, 4);
			g.set_source_rgba(c[0], c[1], c[2], 0.9);
			g.fill();
		}
	}
	var hx = x + cur * cw + cw / 2, hy = y + h - 4 - m.vals[16 + cur] * (h - 10);
	g.rectangle(x + cur * cw, y, cw, h);
	g.set_source_rgba(c[0], c[1], c[2], 0.12 + 0.2 * (d[65] || 0));
	g.fill();
	if (d[65] > 0.5) dot(g, hx, hy, 2.6, d[67] > 0.5 ? [1, 0.75, 0.3] : c, 1);
};
DISPLAYS.seq.title = function (m) {
	var d = m.d;
	return 'STEP ' + (Math.round(d[64] || 0) + 1) + '/' + Math.round(d[68] || 16) + '  ' + noteName(60 + (d[66] || 0) * 12) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]);
};

function waveShape(wv, x, y, w, h) {
	var sqmix = clamp01(wv * 2), pw = wv > 0.5 ? 0.5 - (wv - 0.5) * 0.85 : 0.5, p = [];
	for (var i = 0; i <= 96; i++) {
		var ph = (i / 96 * 2) % 1;
		var saw = 2 * ph - 1, sq = ph < pw ? 1 : -1;
		var v = saw * (1 - sqmix) + sq * sqmix;
		p.push(x + w * i / 96, y + h / 2 - v * h * 0.42);
	}
	return p;
}
DISPLAYS.voice = function (g, m, x, y, w, h, c) {
	var d = m.d;
	var w1 = w * 0.36, w2 = w * 0.27, w3 = w - w1 - w2 - 12;
	// wave: live scope behind, the chosen shape in front
	faint(g, scopePts(d, x, y, w1, h, 1.6), c, 1.4, 0.3);
	glow(g, waveShape(knobv(m, 'wave'), x, y + 4, w1, h - 8), c, 1.2, 0.9);
	// filter: response at the live cutoff
	var fx = x + w1 + 6, fc = d[66] || 1000, q = 0.55 + knobv(m, 'res') * 7, p = [];
	for (var i = 0; i <= 48; i++) {
		var f = 20 * Math.pow(1000, i / 48), r = f / fc;
		var mag = 1 / Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		var db = 20 * Math.log(mag * mag) / Math.LN10;
		p.push(fx + w2 * i / 48, y + 10 - Math.max(-40, Math.min(18, db)) / 58 * (h - 12) + 8);
	}
	glow(g, p, [1, 0.8, 0.35], 1.2, 0.9);
	var fpx = fx + w2 * Math.log(Math.max(20, Math.min(20000, fc)) / 20) / Math.log(1000);
	box(g, fpx, y, 1, h, [1, 0.8, 0.35], 0.35);
	small(g, fc >= 1000 ? (fc / 1000).toFixed(1) + 'k' : Math.round(fc) + '', fx + w2, y + h, [1, 0.8, 0.35, 0.8], 'r', 6.5);
	// envelope
	drawEnv(g, fx + w2 + 6, y, w3, h, knobexp(m, 'att'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		0, d[65] || 0, d[71] || 0, d[72] || 0, d[64] || 0, c);
};
DISPLAYS.voice.title = function (m) {
	var d = m.d;
	return 'VOICE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[69] || 0) * 12) : '');
};

DISPLAYS.bitbox = function (g, m, x, y, w, h, c) {
	var d = m.d, px = 3, cols = Math.floor((w - 24) / px), i;
	// chunky pixel scope
	for (i = 0; i < cols; i++) {
		var v = d[Math.floor(i * 64 / cols)] || 0;
		var q = Math.round(v * 2 * 7) / 7;
		var py = y + h / 2 - q * (h / 2 - 3);
		g.rectangle(x + i * px, Math.round(py / px) * px, px - 0.5, px - 0.5);
	}
	g.set_source_rgba(c[0], c[1], c[2], 1);
	g.fill();
	// volume: 16 steps
	var vx = x + w - 18, vol = Math.round((d[64] || 0) * 15);
	for (i = 0; i < 15; i++) box(g, vx, y + h - (i + 1) * (h / 15), 7, h / 15 - 1, c, i < vol ? 1 : 0.12);
	// arp position
	for (i = 0; i < 3; i++) box(g, vx + 10, y + i * 7, 5, 5, [1, 0.8, 0.3], (d[65] === i && m.vals[2] > 0.1) ? 1 : 0.15);
};
DISPLAYS.bitbox.title = function (m) { return 'BITBOX ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

var DRUM_N = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RM'];
DISPLAYS.drums = function (g, m, x, y, w, h, c) {
	var d = m.d, lh = h / 8, n = 48, lanes = hist(m, 'lanes', 8 * n);
	faint(g, scopePts(d, x + 18, y, w - 60, h, 1), c, 1, 0.18);
	var lw = (w - 64) / n;
	for (var k = 0; k < 8; k++) {
		var ly = y + k * lh;
		small(g, DRUM_N[k], x, ly + lh - 1, [1, 1, 1, 0.55], 'l', 6);
		for (var i = 0; i < n; i++) {
			var v = lanes[k * n + i];
			if (v > 0) box(g, x + 18 + i * lw, ly + 1, Math.max(lw - 0.5, 1), lh - 2, c, 0.25 + 0.75 * v * (0.3 + 0.7 * i / n));
		}
		var e = clamp01(d[64 + k] || 0);
		box(g, x + w - 42, ly + 1, 40, lh - 2, [1, 1, 1], 0.06);
		box(g, x + w - 42, ly + 1, 40 * e, lh - 2, k === 0 ? [1, 0.55, 0.3] : c, 0.95);
	}
};
DISPLAYS.drums.poll = function (m) {
	var d = m.d, n = 48, lanes = hist(m, 'lanes', 8 * n), lc = hist(m, 'lastc', 8);
	for (var k = 0; k < 8; k++) {
		for (var i = 0; i < n - 1; i++) lanes[k * n + i] = lanes[k * n + i + 1];
		var hit = d[72 + k] !== lc[k];
		lc[k] = d[72 + k];
		lanes[k * n + n - 1] = hit ? 1 : 0;
	}
};
DISPLAYS.drums.title = function (m) { return 'RHYTHM COMPOSER ' + (m.i + 1) + '  KIT ' + fmtVal(m.type.knobs[0], m.vals[0]); };

var STAGE_N = ['IDLE', 'ATTACK', 'DECAY', 'RELEASE'];
DISPLAYS.contour = function (g, m, x, y, w, h, c) {
	var d = m.d, mode = Math.round(d[68] || 0);
	drawEnv(g, x, y, w - 14, h, knobexp(m, 'att'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		mode, d[65] || 0, d[67] || 0, d[69] || 0, d[64] || 0, c);
	var lv = clamp01(d[64] || 0);
	box(g, x + w - 8, y, 6, h, [1, 1, 1], 0.07);
	box(g, x + w - 8, y + h * (1 - lv), 6, h * lv, c, 1);
};
DISPLAYS.contour.title = function (m) {
	var d = m.d, st = Math.round(d[65] || 0), mode = Math.round(d[68] || 0);
	var sn = STAGE_N[st] || '';
	if (st === 2 && mode === 0 && (d[67] || 0) > knobexp(m, 'dec')) sn = 'SUSTAIN';
	return 'CONTOUR ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[4], m.vals[4]) + '  ' + sn;
};

var SWARM_C = [[0.85, 0.45, 1, 1], [0.35, 0.85, 1, 1], [1, 0.75, 0.3, 1], [0.45, 1, 0.55, 1]];
DISPLAYS.swarm = function (g, m, x, y, w, h, c) {
	var d = m.d, r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2, i, k;
	// orbit: the three sines as bodies on a ring, the S&H as a square
	g.ellipse(cx - r, cy - r, 2 * r, 2 * r);
	g.set_source_rgba(c[0], c[1], c[2], 0.25);
	g.set_line_width(1);
	g.stroke();
	var ph = d[72] || 0, sp = knobv(m, 'spread');
	for (k = 0; k < 3; k++) {
		var a = (ph + sp * k / 3) * Math.PI * 2 - Math.PI / 2;
		dot(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, k === 0 ? 2.4 : 1.6, k === 0 ? c : SWARM_C[1], 1);
	}
	var sh = d[68] || 0;
	box(g, cx - 3 + sh * r * 0.6, cy - 3, 6, 6, SWARM_C[2], 0.9);
	// strip chart: sine, saw, s&h, drift
	var sx = x + 2 * r + 10, sw = w - 2 * r - 10, keys = ['s0', 's2', 's4', 's5'];
	for (k = 0; k < 4; k++) {
		var a2 = hist(m, keys[k], 72), p = [];
		for (i = 0; i < a2.length; i++) p.push(sx + sw * i / (a2.length - 1), cy - a2[i] * (h / 2 - 3));
		glow(g, p, k === 0 ? c : SWARM_C[k], 1, k === 0 ? 1 : 0.7);
		dot(g, sx + sw, cy - a2[a2.length - 1] * (h / 2 - 3), 1.6, k === 0 ? c : SWARM_C[k], 1);
	}
};
DISPLAYS.swarm.poll = function (m) {
	var d = m.d;
	histPush(m, 's0', d[64] || 0, 72);
	histPush(m, 's2', d[66] || 0, 72);
	histPush(m, 's4', d[68] || 0, 72);
	histPush(m, 's5', d[69] || 0, 72);
};
DISPLAYS.swarm.title = function (m) {
	var d = m.d;
	return 'SWARM ' + (m.i + 1) + '  ' + (m.vals[1] < 0.05 ? (d[73] || 0).toFixed(2) + ' HZ' : fmtVal(m.type.knobs[1], m.vals[1]));
};

DISPLAYS.toolbox = function (g, m, x, y, w, h, c) {
	var d = m.d, bw = w * 0.42;
	var rows = [[d[64], d[65], 'VCA 1', d[70]], [d[66], d[67], 'VCA 2', d[71]]];
	for (var r = 0; r < 2; r++) {
		var ry = y + r * (h / 2) + 2;
		small(g, rows[r][2], x, ry + 6, [1, 1, 1, 0.55], 'l', 6.5);
		box(g, x, ry + 9, bw, 4, [1, 1, 1], 0.08);
		box(g, x, ry + 9, bw * clamp01(Math.abs(rows[r][0] || 0)), 4, c, 0.5);
		box(g, x, ry + 15, bw, 4, [1, 1, 1], 0.08);
		box(g, x, ry + 15, bw * clamp01(Math.abs(rows[r][1] || 0)), 4, c, 1);
		small(g, Math.round((rows[r][3] || 0) * 100) + '%', x + bw, ry + 6, [c[0], c[1], c[2], 0.9], 'r', 6.5);
	}
	// sample & hold staircase
	var sx = x + bw + 10, sw = w - bw - 10, a = hist(m, 'sh', 48), p = [];
	for (var i = 0; i < a.length; i++) {
		var py = y + h / 2 - Math.max(-1, Math.min(1, a[i])) * (h / 2 - 3);
		if (i) p.push(sx + sw * i / a.length, p[p.length - 1]);
		p.push(sx + sw * i / a.length, py);
	}
	glow(g, p, [1, 0.8, 0.35], 1.2, 1);
	small(g, 'S&H', sx, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
};
DISPLAYS.toolbox.poll = function (m) { histPush(m, 'sh', m.d[68] || 0, 48); };

DISPLAYS.fold = function (g, m, x, y, w, h, c) {
	var d = m.d, gain = d[64] || 1, sym = d[65] || 0, mx = d[67] === undefined ? 1 : d[67], lvl = d[68] || 0.7;
	var tw = Math.min(h, w * 0.45), p = [];
	function tf(v) { return (v * (1 - mx) + Math.sin((v * gain + sym * 0.5) * 1.5707963) * mx) * lvl; }
	for (var i = 0; i <= 64; i++) {
		var v = i / 32 - 1;
		p.push(x + (v + 1) / 2 * tw, y + h / 2 - tf(v) * (h / 2 - 2));
	}
	box(g, x, y + h / 2, tw, 1, [1, 1, 1], 0.12);
	box(g, x + tw / 2, y, 1, h, [1, 1, 1], 0.12);
	glow(g, p, c, 1.2, 0.9);
	var xi = Math.max(-1, Math.min(1, d[66] || 0));
	dot(g, x + (xi + 1) / 2 * tw, y + h / 2 - tf(xi) * (h / 2 - 2), 2.2, [1, 0.8, 0.35], 1);
	var sx = x + tw + 8;
	glow(g, scopePts(d, sx, y, w - tw - 8, h, 1), c, 1, 0.8);
};

DISPLAYS.mixdesk = function (g, m, x, y, w, h, c) {
	var d = m.d, i, k;
	function meter(mx, v, col) {
		var db = v > 0 ? 20 * Math.log(v) / Math.LN10 : -90, f = clamp01((db + 54) / 54), segs = 14;
		for (var sI = 0; sI < segs; sI++) {
			var sc = sI >= 12 ? [1, 0.3, 0.25] : (sI >= 9 ? [1, 0.8, 0.25] : col);
			box(g, mx, y + h - 8 - (sI + 1) * ((h - 9) / segs), 10, (h - 9) / segs - 1, sc, f * segs > sI ? 1 : 0.1);
		}
	}
	for (k = 0; k < 6; k++) {
		meter(x + 14 + k * 50, d[64 + k] || 0, c);
		small(g, '' + (k + 1), x + 19 + k * 50, y + h, [1, 1, 1, 0.5], 'c', 6.5);
	}
	var ex = x + 318;
	// echo taps: spaced by the echo time, fading with feedback
	var dm = d[74] || 0.25, fb = d[75] || 0, el = clamp01((d[72] || 0) * 3);
	small(g, 'ECHO', ex, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
	for (i = 0; i < 8; i++) {
		var tx = ex + 4 + i * dm * 36;
		if (tx > ex + 110) break;
		var a = Math.pow(Math.max(fb, 0.05), i) * (0.25 + 0.75 * el);
		box(g, tx, y + h - 10 - 30 * Math.pow(Math.max(fb, 0.2), i), 3, 30 * Math.pow(Math.max(fb, 0.2), i), c, 0.15 + 0.85 * a);
	}
	// plate: a cloud whose density follows the reverb level
	var pl = clamp01((d[73] || 0) * 4), px = ex + 118;
	small(g, 'PLATE', px, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
	seed = 99 + Math.floor(frame / 2);
	for (i = 0; i < 40 * pl + 3; i++) {
		var rx = px + rnd() * 40, ry = y + 12 + rnd() * (h - 20);
		box(g, rx, ry, 1.5, 1.5, [0.7, 0.9, 1], 0.3 + 0.7 * rnd() * pl);
	}
	meter(x + w - 26, d[70] || 0, c);
	meter(x + w - 13, d[71] || 0, c);
	small(g, 'L R', x + w - 15, y + h, [1, 1, 1, 0.5], 'c', 6.5);
};

DISPLAYS.monitor = function (g, m, x, y, w, h, c) {
	var d = m.d, cx = x + w / 2, cy = y + h / 2, r = h / 2 - 2, p = [];
	g.set_source_rgba(c[0], c[1], c[2], 0.2);
	g.rectangle(cx - r, cy, 2 * r, 1); g.rectangle(cx, cy - r, 1, 2 * r);
	g.fill();
	for (var i = 0; i < 32; i++) {
		var l = d[i * 2] || 0, rr = d[i * 2 + 1] || 0;
		p.push(cx + Math.max(-1, Math.min(1, (rr - l) * 0.9)) * r, cy - Math.max(-1, Math.min(1, (l + rr) * 0.6)) * r);
	}
	glow(g, p, c, 1, 0.9);
	small(g, 'L', cx - r, y + 7, [1, 1, 1, 0.4], 'l', 6);
	small(g, 'R', cx + r, y + 7, [1, 1, 1, 0.4], 'r', 6);
};

// title line and screen contents for one module
function paintDisplay(g, m) {
	var T = m.type, w = T.w, D = DISPLAYS[T.id] || {};
	var c = traceCol(T);
	var s;
	if (focus && focus.m === m) {
		var kn = T.knobs[focus.k];
		s = kn.label + '  ' + fmtVal(kn, m.vals[focus.k]);
		var rt = routesOn(m.slot, focus.k);
		if (rt.length) s += '  MOD ' + (rt[rt.length - 1].steps > 1 ? 'STEP' : (rt[rt.length - 1].depth > 0 ? '+' : '') + Math.round(rt[rt.length - 1].depth * 100) + '%');
	} else if (D.title && m.d) s = D.title(m);
	else {
		s = T.name + (T.count > 1 ? ' ' + (m.i + 1) : '');
		for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].fmt[0] === 'list') { s += '  ' + fmtVal(T.knobs[k], m.vals[k]); break; }
	}
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(10);
	rgba(g, c);
	s = s.toUpperCase();
	while (s.length > 3 && g.text_measure(s)[0] > w - 28) s = s.substr(0, s.length - 1);
	g.move_to(14, DSP_Y + 11);
	g.show_text(s);
	if (typeof D === 'function' && m.d) {
		g.save();
		D(g, m, 14, DSP_Y + 20, w - 28, DSP_H - 24, c);
		g.restore();
	}
}
