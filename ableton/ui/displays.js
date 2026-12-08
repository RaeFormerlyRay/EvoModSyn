// older Max js engines have no Math.tanh
if (!Math.tanh) Math.tanh = function (x) { if (x > 20) return 1; if (x < -20) return -1; var e = Math.exp(2 * x); return (e - 1) / (e + 1); };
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
	return (d[65] > 0.5 ? noteName(d[70]) + '  VEL ' + Math.round((d[66] || 0) * 127) : 'MIDI-CV ' + (m.i + 1)) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (m.vals[5] > 0.1 ? '  V' + fmtVal(m.type.knobs[5], m.vals[5]) : '');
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
		s = kn.label + '  ' + fmtVal(kn, m.vals[focus.k], m);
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

// ================================================================ batch 2
// shared: a history trace (values -1..1 or 0..1) across a rectangle
function traceLine(g, a, x, y, w, h, c, lw, alpha, uni) {
	var p = [];
	for (var i = 0; i < a.length; i++) {
		var v = Math.max(uni ? 0 : -1, Math.min(1, a[i]));
		p.push(x + w * i / (a.length - 1), uni ? y + h - v * h : y + h / 2 - v * h / 2);
	}
	glow(g, p, c, lw || 1.2, alpha === undefined ? 1 : alpha);
}
function gateLane(g, a, x, y, w, h, c) {
	var sw = w / a.length;
	for (var i = 0; i < a.length; i++) if (a[i] > 0.5) box(g, x + i * sw, y, sw + 0.4, h, c, 0.3 + 0.7 * i / a.length);
}
// lanes of hit history driven by counters in the display values
function hitLanes(m, base, n, len) {
	var lanes = hist(m, 'lanes', n * len), lc = hist(m, 'lastc', n);
	for (var k = 0; k < n; k++) {
		for (var i = 0; i < len - 1; i++) lanes[k * len + i] = lanes[k * len + i + 1];
		var hit = m.d[base + k] !== lc[k];
		lc[k] = m.d[base + k];
		lanes[k * len + len - 1] = hit ? 1 : 0;
	}
}
var ORBIT_C = [[0.32, 0.95, 1, 1], [1, 0.62, 0.3, 1], [0.7, 0.5, 1, 1], [0.5, 1, 0.55, 1]];
function hshJS(k, l) { var x = Math.sin(k * 12.9898 + l * 78.233) * 43758.5453; return x - Math.floor(x); }
function oshapeJS(i, ph, cyc, ln) {
	switch (i) {
		case 0: return Math.sin(6.2831853 * ph);
		case 1: return 1 - 4 * Math.abs(((ph + 0.25) % 1) - 0.5);
		case 2: return 1 - 2 * ph;
		case 3: return 2 * ph - 1;
		case 4: return ph < 0.5 ? 1 : -1;
		case 5: return ph < 0.22 ? 1 : -1;
		case 6: return hshJS(cyc, ln) * 2 - 1;
		case 7: { var a = hshJS(cyc, ln), b = hshJS(cyc + 1, ln); return (a + (b - a) * (1 - Math.cos(Math.PI * ph)) / 2) * 2 - 1; }
		case 8: return Math.abs(Math.cos(Math.PI * 4 * Math.pow(ph, 0.7))) * (1 - ph) * 2 - 1;
		case 9: return Math.floor(ph * 4) / 3 * 2 - 1;
		default: return Math.exp(-6 * ph) * 2 - 1;
	}
}
DISPLAYS.orbit = function (g, m, x, y, w, h, c) {
	var d = m.d, pw = (w - 6) / 2, ph = (h - 4) / 2;
	for (var i = 0; i < 4; i++) {
		var px = x + (i % 2) * (pw + 6), py = y + Math.floor(i / 2) * (ph + 4), col = ORBIT_C[i];
		var sx = Math.max(0, Math.min(1, m.vals[i * 3 + 1])) * 10, k = Math.min(9, Math.floor(sx)), f = sx - k;
		var dep = m.vals[i * 3 + 2] * 2 - 1, cyc = d[72 + i] || 0, pts = [];
		for (var j = 0; j <= 40; j++) {
			var p = j / 40, v = (oshapeJS(k, p, cyc, i) * (1 - f) + oshapeJS(k + 1, p, cyc, i) * f) * dep;
			pts.push(px + pw * p, py + ph / 2 - v * (ph / 2 - 2));
		}
		box(g, px, py + ph / 2, pw, 1, [1, 1, 1], 0.08);
		glow(g, pts, col, 1, 0.75);
		var hp = d[68 + i] || 0, hv = d[64 + i] || 0;
		if (m.vals[16] > 0.5) hv = hv * 2 - Math.abs(dep);
		dot(g, px + pw * hp, py + ph / 2 - Math.max(-1, Math.min(1, hv)) * (ph / 2 - 2), 1.8, col, 1);
		small(g, '' + (i + 1), px + 1, py + 7, [col[0], col[1], col[2], 0.7], 'l', 6.5);
	}
};
DISPLAYS.orbit.title = function (m) { return 'ORBIT ' + (m.i + 1) + '  ' + (m.vals[12] > 0.5 ? 'SYNC' : 'FREE') + '  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

DISPLAYS.attract = function (g, m, x, y, w, h, c) {
	var tr = m.h.trail || [], n = tr.length / 2, cx = x + w / 2, cy = y + h / 2, rx = w / 2 - 4, ry = h / 2 - 3;
	box(g, x, cy, w, 1, [1, 1, 1], 0.06);
	box(g, cx, y, 1, h, [1, 1, 1], 0.06);
	var chunk = 24;
	for (var s0 = 0; s0 < n - 1; s0 += chunk) {
		var p = [];
		for (var i = s0; i <= Math.min(n - 1, s0 + chunk); i++) p.push(cx + tr[i * 2] * rx, cy - tr[i * 2 + 1] * ry);
		var a = (s0 + chunk / 2) / n;
		faint(g, p, c, 2.6, 0.08 * a);
		faint(g, p, c, 1, 0.15 + 0.85 * a * a);
	}
	if (n) dot(g, cx + tr[(n - 1) * 2] * rx, cy - tr[(n - 1) * 2 + 1] * ry, 2.2, [1, 1, 1], 1);
	var d = m.d;
	box(g, x + w - 4, y + h / 2, 3, -(d[67] || 0) * (h / 2 - 2), c, 0.9);
};
DISPLAYS.attract.poll = function (m) {
	var d = m.d, cnt = d[64] || 0, last = m.h.tcount === undefined ? cnt : m.h.tcount;
	var tr = m.h.trail || (m.h.trail = []);
	var nnew = Math.min(32, cnt - last);
	if (cnt < last) nnew = 0;
	for (var j = nnew; j >= 1; j--) {
		var idx = ((cnt - j) % 32 + 32) % 32;
		tr.push(d[idx * 2] || 0, d[idx * 2 + 1] || 0);
	}
	if (tr.length > 1400) tr.splice(0, tr.length - 1400);
	m.h.tcount = cnt;
};
DISPLAYS.attract.title = function (m) { return 'ATTRACTOR ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  CHAOS ' + Math.round(m.vals[2] * 100) + '%'; };

// ---- PERFORMER: shapes and the step field
var PERF_N = ['HOLD', 'UP', 'DOWN', 'TRI', 'HUMP', 'EXP UP', 'EXP DN', 'DOUBLE', 'WOBBLE', 'OFF'];
function pfnJS(sh, x) { return [1, x, 1 - x, 1 - Math.abs(2 * x - 1), Math.sin(Math.PI * x), x * x * x, Math.pow(1 - x, 3), 1 - ((x * 2) % 1), 0.5 - 0.5 * Math.cos(4 * Math.PI * x), 0][sh] || 0; }
function perfShape(v) { return Math.min(9, Math.floor(Math.max(0, Math.min(0.99999, v)) * 10)); }
function perfLevel(v) { var c = Math.max(0, Math.min(0.99999, v)) * 10; return Math.min(1, (c - Math.floor(c)) / 0.999); }
function perfCode(sh, lv) { return (sh + Math.max(0, Math.min(1, lv)) * 0.999) / 10; }
function setPerfStep(m, k, sh, lv) {
	var v = perfCode(sh, lv);
	if (m.vals[k] === v) return;
	m.vals[k] = v; writeParam(m, k); m.dirty = true; changed();
}
var PERF_PRE = {
	PUMP: function (i) { return [i % 4 === 0 ? 5 : 0, 1]; },
	GATE: function (i) { return ['x.xxx.x.x.xxx.xx'.charAt(i) === 'x' ? 0 : 9, 1]; },
	RISE: function (i) { return [0, (i + 1) / 16]; },
	WOB8: function (i) { return [i % 2 ? 1 : 2, 1]; },
	WOB16: function (i) { return [3, 1]; },
	WOB3: function (i) { return i % 3 === 2 ? [1, 1] : [2, 0.9]; },
	SWEEP: function (i) { return [0, 0.5 - 0.5 * Math.cos(Math.PI * 2 * i / 16)]; },
	STAIRS: function (i) { return [0, Math.round(Math.random() * 6) / 6]; },
	STUTTER: function (i) { return i >= 12 ? [7, 1] : (i % 2 ? [9, 1] : [0, 1]); },
	DUB: function (i) { return [[8, 1], [8, 1], [4, 1], [9, 1], [2, 1], [2, 1], [8, 0.8], [1, 1], [3, 1], [3, 1], [4, 0.7], [9, 1], [7, 1], [7, 1], [8, 1], [1, 1]][i]; },
	TALK: function (i) { return [[4, 3, 5, 8, 2][Math.floor(Math.random() * 5)], 0.5 + Math.random() * 0.5]; }
};
function applyPerfPreset(m, lane, write) {
	var kn = m.type.knobs[6 + lane], name = fmtVal(kn, m.vals[6 + lane]), f = PERF_PRE[name];
	if (!f) return;
	for (var i = 0; i < 16; i++) {
		var st = f(i);
		m.vals[16 + lane * 16 + i] = perfCode(st[0], st[1]);
		if (write) writeParam(m, 16 + lane * 16 + i);
	}
	m.dirty = true;
}
function drawPerfField(g, m, col) {
	var P = m.L.perf, lh = P[3] / 2, cw = P[2] / 16;
	rrect(g, P[0] - 2, P[1] - 2, P[2] + 4, P[3] + 4, 5);
	g.set_source_rgba(1, 1, 1, 0.4);
	g.fill();
	drawLCD(g, P[0], P[1], P[2], P[3]);
	for (var l = 0; l < 2; l++) {
		var ly = P[1] + l * lh, c = l ? [1, 0.62, 0.3, 1] : traceCol(m.type);
		for (var i = 0; i < 16; i++) {
			var v = m.vals[16 + l * 16 + i], sh = perfShape(v), lv = perfLevel(v), cx = P[0] + i * cw, p = [];
			rrect(g, cx + 1.5, ly + 3, cw - 3, lh - 6, 2);
			g.set_source_rgba(1, 1, 1, i % 4 === 0 ? 0.07 : 0.035);
			g.fill();
			for (var j = 0; j <= 10; j++) p.push(cx + 3 + (cw - 6) * j / 10, ly + lh - 6 - lv * pfnJS(sh, j / 10) * (lh - 12));
			if (sh !== 9) glow(g, p, c, 1.1, 0.95);
			else { g.set_source_rgba(1, 1, 1, 0.2); g.rectangle(cx + cw / 2 - 1, ly + lh - 7, 2, 2); g.fill(); }
		}
		small(g, 'P' + (l + 1), P[0] + 2, ly + 9, [1, 1, 1, 0.45], 'l', 6.5);
	}
}
function drawPerfHeads(g, m) {
	var P = m.L.perf, lh = P[3] / 2, cw = P[2] / 16, d = m.d;
	if (!d) return;
	for (var l = 0; l < 2; l++) {
		var st = Math.round(d[66 + l] || 0), fr = d[68 + l] || 0, ly = P[1] + l * lh;
		var c = l ? [1, 0.62, 0.3, 1] : traceCol(m.type);
		g.rectangle(P[0] + st * cw + 1, ly + 2, cw - 2, lh - 4);
		g.set_source_rgba(c[0], c[1], c[2], 0.15);
		g.fill();
		dot(g, P[0] + st * cw + 3 + (cw - 6) * fr, ly + lh - 6 - Math.max(0, Math.min(1, d[64 + l] || 0)) * (lh - 12), 1.8, c, 1);
	}
}
DISPLAYS.perf = function (g, m, x, y, w, h, c) {
	var lh = h / 2 - 2;
	for (var l = 0; l < 2; l++) {
		var a = hist(m, 'p' + l, 90), col = l ? [1, 0.62, 0.3, 1] : c, ly = y + l * (lh + 4);
		traceLine(g, a, x, ly, w - 10, lh, col, 1.2, 1, true);
		var v = Math.max(0, Math.min(1, a[a.length - 1]));
		box(g, x + w - 6, ly + lh * (1 - v), 5, lh * v, col, 0.9);
	}
};
DISPLAYS.perf.poll = function (m) { histPush(m, 'p0', m.d[64] || 0, 90); histPush(m, 'p1', m.d[65] || 0, 90); };
DISPLAYS.perf.title = function (m) { return 'PERFORMER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[6], m.vals[6]) + ' / ' + fmtVal(m.type.knobs[7], m.vals[7]); };

DISPLAYS.follow = function (g, m, x, y, w, h, c) {
	var a = hist(m, 'env', 90), fl = m.h.flash || 0, p = [];
	for (var i = 0; i < a.length; i++) p.push(x + w * i / (a.length - 1), y + h - Math.min(1, a[i]) * h);
	pathPts(g, p); g.line_to(x + w, y + h); g.line_to(x, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.35]], [1, [c[0], c[1], c[2], 0.03]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
	var ty = y + h - (m.d[65] || 0) * h;
	box(g, x, ty, w, 1, [1, 0.8, 0.3], 0.8);
	if (fl > 0.05) { box(g, x, y, w, h, [1, 1, 1], 0.12 * fl); dot(g, x + w - 4, ty, 2.2, [1, 0.8, 0.3], fl); }
};
DISPLAYS.follow.poll = function (m) {
	histPush(m, 'env', m.d[64] || 0, 90);
	m.h.flash = (m.h.flash || 0) * 0.8;
	if (m.d[66] !== m.h.lastHit) { m.h.lastHit = m.d[66]; m.h.flash = 1; }
};

DISPLAYS.build = function (g, m, x, y, w, h, c) {
	var d = m.d, k = d[68] || 2, pr = d[64] || 0, run = d[66] > 0.5, p = [];
	for (var i = 0; i <= 40; i++) p.push(x + w * i / 40, y + h - 2 - Math.pow(i / 40, k) * (h - 4));
	glow(g, p, c, 1.1, 0.4);
	if (run) {
		var tr = [];
		for (i = 0; i <= 40 * pr; i++) tr.push(x + w * i / 40, y + h - 2 - Math.pow(i / 40, k) * (h - 4));
		glow(g, tr, c, 1.8, 1);
		dot(g, x + w * pr, y + h - 2 - Math.pow(pr, k) * (h - 4), 2.4, c, 1);
		small(g, (d[67] - pr * d[67]).toFixed(1) + ' BARS', x, y + 7, c, 'l', 7.5);
	} else if (d[65] > 0.5) small(g, 'ARMED', x, y + 7, frame % 16 < 8 ? [1, 0.8, 0.3, 1] : [1, 0.8, 0.3, 0.3], 'l', 8);
	else small(g, 'READY', x, y + 7, [1, 1, 1, 0.4], 'l', 7.5);
};

DISPLAYS.slope = function (g, m, x, y, w, h, c) {
	var d = m.d, R = Math.log(1 + (d[67] || 0.5) * 50), F = Math.log(1 + (d[68] || 0.5) * 50), sh = m.vals[2] * 2 - 1;
	var xr = x + w * R / (R + F);
	function Y(u) { var yv = u; if (sh > 0.02) yv = Math.pow(u, 1 + 3 * sh); else if (sh < -0.02) yv = 1 - Math.pow(1 - u, 1 - 3 * sh); return y + h - 2 - yv * (h - 4); }
	var p = [];
	for (var i = 0; i <= 24; i++) p.push(x + (xr - x) * i / 24, Y(i / 24));
	for (i = 1; i <= 24; i++) p.push(xr + (x + w - xr) * i / 24, Y(1 - i / 24));
	pathPts(g, p); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.25]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.1, 0.5);
	if (d[66] > 0.5 || (d[64] || 0) < 2) {
		var pp = d[64] || 0, hx = pp < 1 ? x + (xr - x) * pp : xr + (x + w - xr) * (pp - 1);
		var tr = [];
		for (i = 0; i < p.length; i += 2) if (p[i] <= hx) tr.push(p[i], p[i + 1]);
		tr.push(hx, Y(pp < 1 ? pp : 2 - pp));
		glow(g, tr, c, 1.8, 1);
		dot(g, hx, Y(pp < 1 ? pp : 2 - pp), 2.4, c, 1);
	}
};
DISPLAYS.slope.title = function (m) { return 'SLOPE ' + (m.i + 1) + '  ' + (m.vals[3] > 0.5 ? 'CYCLE' : 'ONE-SHOT') + '  ' + fmtVal(m.type.knobs[2], m.vals[2]); };

DISPLAYS.workout = function (g, m, x, y, w, h, c) {
	var n = 48, lanes = hist(m, 'lanes', 8 * n), lh = h / 8, lw = (w - 32) / n;
	for (var k = 0; k < 8; k++) {
		var ly = y + k * lh;
		small(g, fmtVal(m.type.knobs[k], m.vals[k]), x, ly + lh - 1, [1, 1, 1, 0.5], 'l', 5.5);
		for (var i = 0; i < n; i++) if (lanes[k * n + i] > 0) box(g, x + 30 + i * lw, ly + 1, Math.max(1, lw - 0.6), lh - 2, ORBIT_C[k % 4], 0.3 + 0.7 * i / n);
		if (lanes[k * n + n - 1] > 0) dot(g, x + w - 2, ly + lh / 2, 1.6, ORBIT_C[k % 4], 1);
	}
};
DISPLAYS.workout.poll = function (m) { hitLanes(m, 64, 8, 48); };

DISPLAYS.marbles = function (g, m, x, y, w, h, c) {
	var a = m.h.mb || [], n = a.length / 2;
	for (var i = 0; i < n; i++) {
		var age = (n - i) / 40, px = x + (w - 40) * (1 - age), v = a[i * 2], coin = a[i * 2 + 1];
		if (px < x) continue;
		var col = coin ? [1, 0.75, 0.3, 1] : c;
		var r = 1.2 + 1.8 * (1 - age);
		g.ellipse(px - r, y + h - 3 - v * (h - 6) - r, 2 * r, 2 * r);
		g.set_source_rgba(col[0], col[1], col[2], 0.25 + 0.75 * (1 - age));
		g.fill();
	}
	if (n) dot(g, x + w - 40, y + h - 3 - a[(n - 1) * 2] * (h - 6), 2.2, a[(n - 1) * 2 + 1] ? [1, 0.75, 0.3] : c, 1);
	// loop ring
	var len = Math.max(1, Math.round(m.d[69] || 8)), cur = Math.round(m.d[70] || 0), cx = x + w - 16, cy = y + h / 2, rr = 13;
	for (i = 0; i < len; i++) {
		var an = -Math.PI / 2 + i / len * Math.PI * 2;
		box(g, cx + Math.cos(an) * rr - 1.5, cy + Math.sin(an) * rr - 1.5, 3, 3, c, i === cur ? 1 : 0.25);
	}
	small(g, Math.round(m.vals[3] * 100) + '', cx, cy + 3, [1, 1, 1, 0.6], 'c', 7);
};
DISPLAYS.marbles.poll = function (m) {
	var a = m.h.mb || (m.h.mb = []);
	if (m.d[64] !== m.h.lastc) { m.h.lastc = m.d[64]; a.push(m.d[72] || 0, m.d[65] > 0.5 ? 1 : 0); if (a.length > 80) a.splice(0, 2); }
};

DISPLAYS.entropy = function (g, m, x, y, w, h, c) {
	var d = m.d, len = Math.round(d[80] || 8), cw = w / 16;
	for (var i = 0; i < 16; i++) {
		var v = d[64 + i] || 0, tap = i === 16 - len;
		box(g, x + i * cw + 1, y + h - 4 - v * (h - 8), cw - 2, v * (h - 8), tap ? [1, 0.75, 0.3] : c, tap ? 1 : (i > 15 - len ? 0.75 : 0.25));
	}
	var fl = m.h.flash || 0;
	if (fl > 0.05) dot(g, x + (16 - len) * cw + cw / 2, y + 4, 2.4, [1, 0.75, 0.3], fl);
	box(g, x, y + h - 2, w * (d[84] || 0), 2, [1, 1, 1], 0.5);
};
DISPLAYS.entropy.poll = function (m) {
	m.h.flash = (m.h.flash || 0) * 0.82;
	if (m.d[82] !== m.h.lastc) { m.h.lastc = m.d[82]; if (m.d[81] > 0.5) m.h.flash = 1; }
};
DISPLAYS.entropy.title = function (m) { return 'ENTROPY ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + '  LOCK ' + Math.round(m.vals[1] * 100) + '%'; };

DISPLAYS.logic = function (g, m, x, y, w, h, c) {
	var d = m.d, names = ['A', 'B', 'C', 'Q'], lh = h / 4;
	for (var k = 0; k < 4; k++) {
		var a = hist(m, 'l' + k, 60), ly = y + k * lh, col = k === 3 ? [1, 0.8, 0.3, 1] : c;
		small(g, names[k], x, ly + lh - 2, [1, 1, 1, 0.55], 'l', 6.5);
		gateLane(g, a, x + 10, ly + 1, w - 28, lh - 2, col);
		box(g, x + w - 14, ly + 1, 12, lh - 2, col, a[a.length - 1] > 0.5 ? 1 : 0.12);
	}
};
DISPLAYS.logic.poll = function (m) { for (var k = 0; k < 4; k++) histPush(m, 'l' + k, m.d[64 + k] || 0, 60); };

DISPLAYS.compare = function (g, m, x, y, w, h, c) {
	var d = m.d, a = hist(m, 'a', 90), bv = d[65] || 0, win = d[66] || 0;
	var cy = y + h / 2;
	function Y(v) { return cy - Math.max(-1, Math.min(1, v)) * (h / 2 - 2); }
	box(g, x, Y(bv + win), w, Y(bv - win) - Y(bv + win), [1, 1, 1], 0.06);
	box(g, x, Y(bv), w, 1, [1, 0.8, 0.3], 0.8);
	traceLine(g, a, x, y + 2, w - 12, h - 4, c, 1.2, 1);
	box(g, x + w - 8, y, 6, h, d[68] > 0.5 ? [0.4, 1, 0.5] : [1, 0.35, 0.3], 0.85);
};
DISPLAYS.compare.poll = function (m) { histPush(m, 'a', m.d[64] || 0, 90); };

DISPLAYS.edge = function (g, m, x, y, w, h, c) {
	var a = hist(m, 'in', 70), r = hist(m, 'r', 70), f = hist(m, 'f', 70), sw = (w - 4) / 70;
	gateLane(g, a, x, y + h * 0.3, w - 4, h * 0.4, c);
	for (var i = 0; i < 70; i++) {
		if (r[i]) { box(g, x + i * sw, y, 2, h * 0.3, [0.4, 1, 0.5], 1); }
		if (f[i]) { box(g, x + i * sw, y + h * 0.7, 2, h * 0.3, [1, 0.5, 0.35], 1); }
	}
	small(g, 'RISE', x + w, y + 7, [0.4, 1, 0.5, 0.7], 'r', 6);
	small(g, 'FALL', x + w, y + h, [1, 0.5, 0.35, 0.7], 'r', 6);
};
DISPLAYS.edge.poll = function (m) {
	histPush(m, 'in', m.d[64] || 0, 70);
	histPush(m, 'r', m.d[65] !== m.h.lr ? 1 : 0, 70); m.h.lr = m.d[65];
	histPush(m, 'f', m.d[66] !== m.h.lf ? 1 : 0, 70); m.h.lf = m.d[66];
};

DISPLAYS.flip = function (g, m, x, y, w, h, c) {
	for (var k = 0; k < 2; k++) {
		var a = hist(m, 'q' + k, 60), ly = y + k * (h / 2), on = a[a.length - 1] > 0.5, col = k ? [1, 0.8, 0.3, 1] : c;
		small(g, 'Q' + (k + 1) + ' ' + fmtVal(m.type.knobs[k], m.vals[k]), x, ly + 8, [1, 1, 1, 0.55], 'l', 6.5);
		gateLane(g, a, x, ly + 11, w - 26, h / 2 - 14, col);
		g.ellipse(x + w - 20, ly + 6, 16, 16);
		g.set_source_rgba(col[0], col[1], col[2], on ? 1 : 0.12);
		g.fill();
		if (on) dot(g, x + w - 12, ly + 14, 2.5, col, 0.8);
	}
};
DISPLAYS.flip.poll = function (m) { histPush(m, 'q0', m.d[64] || 0, 60); histPush(m, 'q1', m.d[65] || 0, 60); };

DISPLAYS.count = function (g, m, x, y, w, h, c) {
	var d = m.d, n = Math.max(2, Math.round(d[65] || 4)), cur = Math.round(d[64] || 0), cx = x + h / 2, cy = y + h / 2, r = h / 2 - 3;
	for (var i = 0; i < n; i++) {
		var a0 = -Math.PI / 2 + i / n * Math.PI * 2 + 0.06, a1 = -Math.PI / 2 + (i + 1) / n * Math.PI * 2 - 0.06;
		g.set_line_width(5);
		g.arc(cx, cy, r, a0, a1);
		g.set_source_rgba(c[0], c[1], c[2], i === cur ? 1 : (i < cur ? 0.45 : 0.12));
		g.stroke();
	}
	text(g, '' + (cur + 1), cx, cy + 6, 15, c, 'c', true);
	var bx = x + h + 8;
	for (var b = 0; b < 4; b++) {
		var on = (cur >> b) & 1;
		box(g, bx + b * 16, y + h - 14, 12, 12, [1, 0.8, 0.3], on ? 1 : 0.12);
		small(g, '' + (1 << b), bx + b * 16 + 6, y + h - 17, [1, 1, 1, 0.5], 'c', 6);
	}
	small(g, 'OF ' + n, bx, y + 10, [1, 1, 1, 0.6], 'l', 8);
};

DISPLAYS.timing = function (g, m, x, y, w, h, c) {
	var d = m.d, a = hist(m, 'in', 70), o = hist(m, 'out', 70);
	small(g, 'IN', x, y + 8, [1, 1, 1, 0.5], 'l', 6.5);
	gateLane(g, a, x + 18, y + 1, w - 18, h * 0.3, c);
	small(g, 'OUT', x, y + h * 0.36 + 8, [1, 1, 1, 0.5], 'l', 6.5);
	gateLane(g, o, x + 18, y + h * 0.36 + 1, w - 18, h * 0.3, [1, 0.8, 0.3, 1]);
	var len = Math.round(d[67] || 4), mk = Math.round(d[68] || 0), pat = m.type.knobs[4].fmt[1][mk] || 'xxxx', st = Math.round(d[66] || 0);
	var cw = Math.min(14, (w - 18) / Math.max(1, len));
	for (var i = 0; i < len; i++) box(g, x + 18 + i * cw, y + h - 9, cw - 2, 8, pat.charAt(i) === 'x' ? c : [1, 1, 1], (i === st ? 1 : 0.35) * (pat.charAt(i) === 'x' ? 1 : 0.4));
};
DISPLAYS.timing.poll = function (m) { histPush(m, 'in', m.d[64] || 0, 70); histPush(m, 'out', m.d[65] || 0, 70); };
DISPLAYS.timing.title = function (m) { return 'TIMING ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]); };

// ================================================================ batch 3
function knobi(m, key, n) { return Math.floor(knobv(m, key) * (n - 1) + 0.5); }
function fmtHz(f) { return f >= 1000 ? (f / 1000).toFixed(1) + 'k' : Math.round(f) + ''; }
// a filter magnitude response (0 LP, 1 BP, 2 HP, 3 NOTCH) across 20 Hz..20 kHz
function respPts(mode, fc, q, x, y, w, h, top) {
	var p = [];
	for (var i = 0; i <= 56; i++) {
		var f = 20 * Math.pow(1000, i / 56), r = f / fc, den = Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		var mag = [1 / den, (r / q) / den, r * r / den, Math.abs(1 - r * r) / den][mode] || 0;
		var db = 20 * Math.log(Math.max(mag, 1e-4)) / Math.LN10;
		p.push(x + w * i / 56, y + h * (top / (top + 42)) - Math.max(-42, Math.min(top, db)) / (top + 42) * h);
	}
	return p;
}
function fcX(fc, x, w) { return x + w * Math.log(Math.max(20, Math.min(20000, fc)) / 20) / Math.log(1000); }

// ---- TITAN: a wavetable stack, the live wobble and the cutoff it drives
function titanJS(t, ph, pos) {
	var T = 2 * Math.PI;
	if (t === 0) { var sw = 2 * ph - 1, sq = ph < 0.5 ? 1 : -1; return sw + (sq - sw) * pos; }
	if (t === 1) return Math.sin(T * ph + (1.2 + 5.8 * pos) * Math.sin(T * ph));
	if (t === 2) return Math.sin(T * ph * (3 + 10 * pos)) * (0.5 - 0.5 * Math.cos(T * ph)) * 1.4;
	if (t === 3) return Math.sin(Math.PI / 2 * (1.2 + 4.8 * pos) * Math.sin(T * ph));
	if (t === 4) return Math.sin(T * ph * (1 + 2.7 * pos)) * (1 - ph * 0.6);
	var pw = 0.5 - 0.38 * pos, s2 = 2 * ph - 1, pu = ph < pw ? 1 : -1;
	return s2 + (pu - s2) * pos;
}
DISPLAYS.titan = function (g, m, x, y, w, h, c) {
	var d = m.d, t1 = knobi(m, 't1', 6), pa = d[68] || knobv(m, 'p1'), i, k;
	var ww = w * 0.46, fr = 8, dx = 2.6, dy = 3.2, fw = ww - fr * dx - 4, fh = h - fr * dy - 2;
	// frames from the back (pos 1) to the front (pos 0); the live position glows
	for (k = fr - 1; k >= 0; k--) {
		var pos = k / (fr - 1), ox = x + k * dx, oy = y + (fr - 1 - k) * dy, p = [];
		for (i = 0; i <= 48; i++) p.push(ox + fw * i / 48, oy + fh / 2 - titanJS(t1, i / 48, pos) * fh * 0.42);
		faint(g, p, c, 1, 0.12 + 0.2 * (1 - Math.abs(pos - pa)));
	}
	var ox2 = x + pa * (fr - 1) * dx, oy2 = y + (1 - pa) * (fr - 1) * dy, pl = [];
	faint(g, scopePts(d, ox2, oy2, fw, fh, 1.1), c, 1.6, 0.25);
	for (i = 0; i <= 64; i++) pl.push(ox2 + fw * i / 64, oy2 + fh / 2 - titanJS(t1, i / 64, pa) * fh * 0.42);
	glow(g, pl, c, 1.3, 1);
	// wobble lane and the cutoff riding on it
	var rx = x + ww + 8, rw = w - ww - 8;
	var wb = hist(m, 'wob', 80), fcH = hist(m, 'fc', 80);
	box(g, rx, y + h * 0.5, rw, 1, [1, 1, 1], 0.07);
	traceLine(g, wb, rx, y + 2, rw, h * 0.55, c, 1.2, 1);
	var pf = [];
	for (i = 0; i < fcH.length; i++) pf.push(rx + rw * i / (fcH.length - 1), y + h - 2 - clamp01(Math.log(Math.max(fcH[i], 20) / 20) / Math.log(700)) * (h * 0.5));
	glow(g, pf, [1, 0.8, 0.35], 1.1, 0.9);
	dot(g, rx + rw, pf[pf.length - 1], 2.2, [1, 0.8, 0.35], 1);
	small(g, fmtHz(d[65] || 0), rx + rw, y + h - 1, [1, 0.8, 0.35, 0.8], 'r', 6.5);
	if (d[67] > 0.5) dot(g, rx + 4, y + 4, 2, [0.4, 1, 0.5], 1);
	box(g, x + w - 3, y + h, 3, -h * clamp01(d[71] || 0), c, 0.8);
};
DISPLAYS.titan.poll = function (m) { histPush(m, 'wob', m.d[64] || 0, 80); histPush(m, 'fc', m.d[65] || 20, 80); };
DISPLAYS.titan.title = function (m) {
	return 'TITAN ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  WOB ' + fmtVal(m.type.knobs[12], m.vals[12]) + (m.d[67] > 0.5 ? '  ' + noteName(60 + (m.d[70] || 0) * 12) : '');
};

// ---- BODIES: the struck body vibrating in its modes, and the mode spectrum
var BODY_R = [[1, 2.003, 3.009, 4.02, 5.04, 6.07], [1, 3.93, 9.23, 16.7, 25.8, 36.4], [1, 1.59, 2.14, 2.30, 2.65, 2.92],
	[1, 2.32, 4.25, 6.63, 9.38, 12.5], [1, 3, 5, 7, 9, 11]];
DISPLAYS.bodies = function (g, m, x, y, w, h, c) {
	var d = m.d, mdl = knobi(m, 'model', 5), i, n, fl = m.h.flash || 0;
	var bw = w * 0.66, cy = y + h / 2;
	var e = [];
	for (n = 0; n < 6; n++) e.push(Math.min(1.5, (d[80 + n] || 0) * 3));
	if (mdl === 2) {
		// membrane: rings breathing with each mode
		for (n = 0; n < 6; n++) {
			var rr = (h / 2 - 2) * (n + 1) / 6 * (1 + e[n] * 0.12 * Math.cos(frame * 0.9 * BODY_R[2][n]));
			g.ellipse(x + bw / 2 - rr * 1.6, cy - rr, rr * 3.2, rr * 2);
			g.set_source_rgba(c[0], c[1], c[2], 0.15 + 0.6 * Math.min(1, e[n]));
			g.set_line_width(1.2);
			g.stroke();
		}
	} else {
		var p = [];
		for (i = 0; i <= 64; i++) {
			var u = i / 64, v = 0;
			for (n = 0; n < 6; n++) v += e[n] * Math.sin((n + 1) * Math.PI * u) * Math.cos(frame * (0.45 + 0.4 * n) + n);
			p.push(x + u * bw, cy - Math.max(-1, Math.min(1, v * 0.6)) * (h / 2 - 3));
		}
		box(g, x, cy, bw, 1, [1, 1, 1], 0.08);
		glow(g, p, c, 1.4, 1);
	}
	var sx = x + bw * (knobv(m, 'pos') * 0.9 + 0.05);
	box(g, sx, y, 1, h, [1, 0.8, 0.35], 0.35 + 0.6 * fl);
	dot(g, sx, y + 3, 2 + fl * 2, [1, 0.8, 0.35], 0.6 + 0.4 * fl);
	// mode spectrum
	var rx = x + bw + 8, rw = w - bw - 8, top = BODY_R[mdl][5];
	for (n = 0; n < 6; n++) {
		var mx = rx + rw * Math.log(BODY_R[mdl][n]) / Math.log(top * 1.15);
		box(g, mx, y + h, 2.5, -(h - 4) * Math.min(1, e[n]), c, 0.9);
		box(g, mx, y + 2, 2.5, h - 2, [1, 1, 1], 0.05);
	}
};
DISPLAYS.bodies.poll = function (m) {
	m.h.flash = (m.h.flash || 0) * 0.82;
	if (m.d[65] !== m.h.hits) { if (m.h.hits !== undefined) m.h.flash = 1; m.h.hits = m.d[65]; }
};
DISPLAYS.bodies.title = function (m) { return 'BODIES ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  DECAY ' + Math.round(m.vals[2] * 100) + '%'; };

// ---- GEIGER: a needle meter in counts per minute and the click raster
DISPLAYS.geiger = function (g, m, x, y, w, h, c) {
	var d = m.d, cx = x + w * 0.32, cy = y + h + 6, R = Math.min(w * 0.3, h + 2), i;
	var a0 = Math.PI * 1.2, a1 = Math.PI * 1.8;
	g.arc(cx, cy, R, a0, a1);
	g.set_source_rgba(c[0], c[1], c[2], 0.35);
	g.set_line_width(1.2);
	g.stroke();
	for (i = 0; i <= 4; i++) {
		var a = a0 + (a1 - a0) * i / 4;
		g.move_to(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5));
		g.line_to(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
		if (i > 0) small(g, ['', '10', '100', '1k', '10k'][i], cx + Math.cos(a) * (R + 7), cy + Math.sin(a) * (R + 7) + 2, [1, 1, 1, 0.45], 'c', 5.5);
	}
	g.set_source_rgba(c[0], c[1], c[2], 0.6);
	g.stroke();
	// red zone
	g.arc(cx, cy, R - 2, a0 + (a1 - a0) * 0.78, a1);
	g.set_source_rgba(1, 0.3, 0.25, 0.7);
	g.set_line_width(2.5);
	g.stroke();
	var nv = m.h.needle || 0, an = a0 + (a1 - a0) * nv;
	glow(g, [cx, cy, cx + Math.cos(an) * (R - 3), cy + Math.sin(an) * (R - 3)], [1, 0.95, 0.85], 1, 1);
	dot(g, cx, cy - 1, 3, c, 1);
	// tube flash and the click raster
	var rx = x + w * 0.66, rw = w - w * 0.66, fl = m.h.flash || 0;
	rrect(g, rx, y, rw, 9, 4);
	g.set_source_rgba(c[0], c[1], c[2], 0.15 + 0.85 * fl);
	g.fill();
	var ras = hist(m, 'ras', 40), lh = (h - 14) / 4;
	for (i = 0; i < ras.length; i++) {
		var k = ras[i];
		for (var j = 0; j < Math.min(k, 4); j++) box(g, rx + rw * i / ras.length, y + 13 + j * lh, Math.max(1, rw / ras.length - 0.5), lh - 1.5, c, 0.3 + 0.7 * i / ras.length);
	}
	small(g, Math.round(d[64] || 0) + ' CPM', x + w * 0.32, y + h - 1, [1, 1, 1, 0.7], 'c', 7);
};
DISPLAYS.geiger.poll = function (m) {
	var d = m.d, cnt = d[65] || 0, last = m.h.cnt === undefined ? cnt : m.h.cnt, nn = Math.max(0, cnt - last);
	m.h.cnt = cnt;
	histPush(m, 'ras', nn, 40);
	m.h.flash = nn > 0 ? 1 : (m.h.flash || 0) * 0.7;
	var tgt = clamp01(Math.log(1 + (d[64] || 0)) / Math.LN10 / 4);
	m.h.needle = (m.h.needle || 0) + (tgt - (m.h.needle || 0)) * 0.15 + (nn > 0 ? 0.01 : 0);
};
DISPLAYS.geiger.title = function (m) { return 'GEIGER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

// ---- VCF-Q: the response at the live cutoff over what passes through
DISPLAYS.vcfq = function (g, m, x, y, w, h, c) {
	var d = m.d, fc = d[64] || 800, q = d[65] || 1, md = Math.round(d[66] || 0);
	faint(g, scopePts(d, x, y + h * 0.15, w, h * 0.7, 1.2), c, 1.2, 0.22);
	var p = respPts(md, fc, q, x, y, w, h, 24);
	pathPts(g, p); g.line_to(x + w, y + h); g.line_to(x, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.25]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.3, 1);
	var px = fcX(fc, x, w);
	box(g, px, y, 1, h, [1, 0.8, 0.35], 0.4);
	dot(g, px, y + 4, 2.2, [1, 0.8, 0.35], 1);
	box(g, x + w - 3, y + h, 3, -h * clamp01((d[67] || 0) * 1.5), [1, 1, 1], 0.6);
};
DISPLAYS.vcfq.title = function (m) { var d = m.d; return 'VCF-Q ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]) + '  ' + fmtHz(d[64] || 0) + 'Hz  Q ' + (d[65] || 0).toFixed(1); };

// ---- LPG DUO: two vactrol bulbs and their openness over time
DISPLAYS.lpg = function (g, m, x, y, w, h, c) {
	var d = m.d;
	for (var k = 0; k < 2; k++) {
		var ly = y + k * (h / 2), lh = h / 2 - 3, op = clamp01(d[64 + k] || 0), fl = (m.h['fl' + k] || 0);
		var bx = x + 10, by = ly + lh / 2;
		g.ellipse(bx - 10, by - 10, 20, 20);
		g.set_source_rgba(c[0], c[1], c[2], 0.06 + 0.2 * op);
		g.fill();
		g.ellipse(bx - 5, by - 5, 10, 10);
		g.set_source_rgba(1, 0.75 + 0.2 * op, 0.4 + 0.5 * op, 0.15 + 0.85 * op);
		g.fill();
		if (fl > 0.05) {
			g.ellipse(bx - 8 - fl * 4, by - 8 - fl * 4, 16 + fl * 8, 16 + fl * 8);
			g.set_source_rgba(c[0], c[1], c[2], 0.5 * fl);
			g.set_line_width(1.2);
			g.stroke();
		}
		var a = hist(m, 'op' + k, 70), p = [], tx = x + 26, tw = w - 26;
		for (var i = 0; i < a.length; i++) p.push(tx + tw * i / (a.length - 1), ly + lh - a[i] * (lh - 2));
		pathPts(g, p); g.line_to(tx + tw, ly + lh); g.line_to(tx, ly + lh); g.close_path();
		g.set_source_rgba(c[0], c[1], c[2], 0.15);
		g.fill();
		glow(g, p, c, 1.1, 1);
		small(g, fmtVal(m.type.knobs[k * 3 + 1], m.vals[k * 3 + 1]), x + w, ly + 7, [1, 1, 1, 0.5], 'r', 6);
	}
};
DISPLAYS.lpg.poll = function (m) {
	for (var k = 0; k < 2; k++) {
		histPush(m, 'op' + k, clamp01(m.d[64 + k] || 0), 70);
		var hc = m.d[66 + k];
		m.h['fl' + k] = (m.h['fl' + k] || 0) * 0.8;
		if (hc !== m.h['hc' + k]) { if (m.h['hc' + k] !== undefined) m.h['fl' + k] = 1; m.h['hc' + k] = hc; }
	}
};

// ---- MANTLE: four breathing voices, each a slow wave that beats against itself
DISPLAYS.mantle = function (g, m, x, y, w, h, c) {
	var d = m.d, br = d[72] || 0, lh = h / 4, beat = knobv(m, 'beat') * 14;
	rrect(g, x, y, w, h, 3);
	g.set_source_rgba(c[0], c[1], c[2], 0.03 + 0.05 * (br * 0.5 + 0.5) * knobv(m, 'breath'));
	g.fill();
	var cols = [c, [0.75, 0.6, 1, 1], [0.5, 0.9, 1, 1], [1, 0.8, 0.5, 1]];
	for (var i = 0; i < 4; i++) {
		var pv = d[64 + i] || 0, lv = clamp01(d[68 + i] || 0), cy = y + h - (i + 0.5) * lh, p = [];
		var cyc = 2 + ((pv % 24) + 24) % 24 / 4;
		var ph = frame * 0.03 * (1 + i * 0.25);
		for (var k = 0; k <= 80; k++) {
			var u = k / 80;
			var env = Math.cos(Math.PI * (u * beat / 14 + frame * 0.004 * beat));
			p.push(x + 22 + (w - 22) * u, cy - Math.sin(2 * Math.PI * (u * cyc + ph)) * (lh / 2 - 1) * lv * (0.55 + 0.45 * env));
		}
		glow(g, p, cols[i], 1, 0.35 + 0.65 * lv);
		small(g, noteName(60 + pv), x, cy + 3, [cols[i][0], cols[i][1], cols[i][2], 0.5 + 0.5 * lv], 'l', 6.5);
	}
};
DISPLAYS.mantle.title = function (m) {
	var d = m.d, ch = ['I', 'vi', 'IV', 'V'][Math.round(d[74] || 0)] || 'I';
	return 'MANTLE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + ch;
};

// ---- FACET: the algorithm drawn as an operator graph, and the envelope
// op positions in a 3x3 grid (col, row) and modulation edges [from, to]
var FACET_G = [
	{ p: [[1, 2], [1, 1.33], [1, 0.67], [1, 0]], e: [[4, 3], [3, 2], [2, 1]] },
	{ p: [[1, 2], [1, 1], [0.4, 0], [1.6, 0]], e: [[3, 2], [4, 2], [2, 1]] },
	{ p: [[0.4, 2], [0.4, 0.8], [1.6, 2], [1.6, 0.8]], e: [[2, 1], [4, 3]] },
	{ p: [[0.2, 2], [1, 2], [1.8, 2], [1, 0.6]], e: [[4, 1], [4, 2], [4, 3]] },
	{ p: [[1, 2], [0.2, 0.7], [1, 0.7], [1.8, 0.7]], e: [[2, 1], [3, 1], [4, 1]] },
	{ p: [[0.4, 2], [1.6, 2], [1.6, 1], [1.6, 0]], e: [[4, 3], [3, 2]] },
	{ p: [[0.2, 2], [1, 2], [1.8, 2], [1.8, 0.8]], e: [[4, 3]] },
	{ p: [[0.1, 2], [0.7, 2], [1.3, 2], [1.9, 2]], e: [] }
];
var FACET_CAR = [[1], [1], [1, 3], [1, 2, 3], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4]];
DISPLAYS.facet = function (g, m, x, y, w, h, c) {
	var d = m.d, alg = Math.round(d[70] !== undefined ? d[70] : knobi(m, 'alg', 8)), G = FACET_G[alg] || FACET_G[0];
	var gw = w * 0.38, ce = clamp01(d[64] || 0), me = clamp01(d[66] || 0), i;
	faint(g, scopePts(d, x, y, w * 0.6, h, 1.1), c, 1.2, 0.18);
	function P(k) { var q = G.p[k - 1]; return [x + 8 + q[0] / 2 * (gw - 16), y + 6 + (2 - q[1]) / 2 * (h - 14)]; }
	for (i = 0; i < G.e.length; i++) {
		var a = P(G.e[i][0]), b = P(G.e[i][1]);
		glow(g, [a[0], a[1], b[0], b[1]], [1, 0.8, 0.35], 1, 0.25 + 0.75 * me);
	}
	var car = FACET_CAR[alg];
	for (var k = 1; k <= 4; k++) {
		var q = P(k), isC = car.indexOf(k) >= 0, lv = isC ? ce : me, col = isC ? c : [1, 0.8, 0.35];
		rrect(g, q[0] - 7, q[1] - 6, 14, 12, 2);
		g.set_source_rgba(col[0] * (0.2 + 0.8 * lv), col[1] * (0.2 + 0.8 * lv), col[2] * (0.2 + 0.8 * lv), 1);
		g.fill();
		small(g, '' + k, q[0], q[1] + 3, lv > 0.5 ? [0, 0, 0, 0.85] : [1, 1, 1, 0.7], 'c', 7);
		if (k === 4 && knobv(m, 'fb') > 0.05) {
			g.arc(q[0] + 9, q[1] - 6, 4, Math.PI, Math.PI * 2.6);
			g.set_source_rgba(1, 0.8, 0.35, 0.3 + 0.6 * me);
			g.set_line_width(1);
			g.stroke();
		}
	}
	for (i = 0; i < car.length; i++) { var o = P(car[i]); box(g, o[0] - 0.5, o[1] + 6, 1, y + h - o[1] - 6, c, 0.25 + 0.6 * ce); }
	drawEnv(g, x + gw + 8, y, w - gw - 8, h, knobexp(m, 'atk'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		0, d[65] || 0, d[71] || 0, d[72] || 0, ce, c);
};
DISPLAYS.facet.title = function (m) {
	var d = m.d;
	return 'FACET ' + (m.i + 1) + '  ALG ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[68] || 0) * 12) : '');
};

// ---- HELIX: the folded waveform and its timbre sequence
var HELIX_RAT = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
DISPLAYS.helix = function (g, m, x, y, w, h, c) {
	var d = m.d, te = d[65] !== undefined ? d[65] : knobv(m, 'timbre'), fe = d[66] !== undefined ? d[66] : knobv(m, 'fm');
	var rat = HELIX_RAT[knobi(m, 'ratio', 8)], mw = knobi(m, 'mwave', 3), sym = knobv(m, 'sym') * 2 - 1;
	var ww = w * 0.55, p = [], i;
	faint(g, scopePts(d, x, y + 2, ww, h - 4, 1), c, 1.4, 0.25);
	for (i = 0; i <= 96; i++) {
		var ph = i / 96, mp = (ph * rat) % 1;
		var mo = mw === 0 ? Math.sin(2 * Math.PI * mp) : (mw === 1 ? 1 - 4 * Math.abs(mp - 0.5) : 1 - 2 * mp);
		var ca = Math.sin(2 * Math.PI * ph + fe * fe * 6 * mo);
		var fo = Math.sin(Math.PI / 2 * (ca * (1 + te * 5) + sym * 0.8));
		p.push(x + ww * ph, y + h / 2 - fo * (h / 2 - 3));
	}
	glow(g, p, c, 1.2, 0.9 * (0.4 + 0.6 * clamp01((d[67] || 0) * 1.5)) + 0.1);
	// sequence: timbre (bar) and FM (dot) per step
	var sl = d[68] || 8, cur = Math.round(d[64] || 0), seed = d[69] || 0, sqa = knobv(m, 'seqamt');
	var sx = x + ww + 8, sw = (w - ww - 8) / sl;
	for (i = 0; i < sl; i++) {
		var tv = clamp01(knobv(m, 'timbre') + sqa * 0.5 * (hshJS(i + seed * 17, m.slot) * 2 - 1));
		var fv = clamp01(knobv(m, 'fm') + sqa * 0.4 * (hshJS(i + seed * 17 + 40, m.slot + 3) * 2 - 1));
		var on = i === cur;
		box(g, sx + i * sw + 0.5, y + h, Math.max(1, sw - 1.5), -(h - 8) * tv, on ? [1, 1, 1] : c, on ? 0.95 : 0.45);
		dot(g, sx + i * sw + sw / 2 - 0.5, y + h - (h - 8) * fv, on ? 2 : 1.2, [1, 0.8, 0.35], on ? 1 : 0.6);
	}
};
DISPLAYS.helix.title = function (m) { return 'HELIX ' + (m.i + 1) + '  RATIO ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[9], m.vals[9]); };

// ---- REEL: two turning tape reels, the tape running out, the wow
function drawReel(g, cx, cy, r, hub, ang, c, lit) {
	g.ellipse(cx - r, cy - r, r * 2, r * 2);
	g.set_source_rgba(0.25, 0.17, 0.1, 0.9);
	g.fill();
	g.ellipse(cx - hub - 3, cy - hub - 3, hub * 2 + 6, hub * 2 + 6);
	g.set_source_rgba(c[0], c[1], c[2], 0.2 + 0.4 * lit);
	g.set_line_width(1.2);
	g.stroke();
	for (var k = 0; k < 3; k++) {
		var a = ang + k * Math.PI * 2 / 3;
		g.move_to(cx + Math.cos(a) * 2, cy + Math.sin(a) * 2);
		g.line_to(cx + Math.cos(a) * (hub + 2), cy + Math.sin(a) * (hub + 2));
	}
	g.set_source_rgba(c[0], c[1], c[2], 0.5 + 0.5 * lit);
	g.set_line_width(1.6);
	g.stroke();
	dot(g, cx, cy, 1.6, [1, 1, 1], 0.8);
}
DISPLAYS.reel = function (g, m, x, y, w, h, c) {
	var d = m.d, en = clamp01(d[64] || 0), tp = d[65] || 0, ln = d[66] || 8, fr = clamp01(tp / ln);
	if (d[67] < 0.5 && en < 0.01) fr = 0;
	var rmax = Math.min(h / 2 - 1, w * 0.13), hub = rmax * 0.32;
	var r1 = hub + (rmax - hub) * Math.sqrt(1 - fr * 0.85), r2 = hub + (rmax - hub) * Math.sqrt(0.15 + fr * 0.85);
	var c1 = x + rmax + 2, c2 = x + w * 0.5 - rmax, cy = y + h / 2 - 2, ang = m.h.ang || 0;
	// tape path under the heads
	g.move_to(c1, cy + r1); g.line_to(c1 + 6, y + h - 1); g.line_to(c2 - 6, y + h - 1); g.line_to(c2, cy + r2);
	g.set_source_rgba(0.45, 0.3, 0.18, 0.9);
	g.set_line_width(1.5);
	g.stroke();
	box(g, (c1 + c2) / 2 - 5, y + h - 4, 10, 4, c, 0.4 + 0.6 * en);
	drawReel(g, c1, cy, r1, hub, ang, c, en);
	drawReel(g, c2, cy, r2, hub, ang * r1 / r2, c, en);
	// right half: tape counter, wow trace and level
	var rx = x + w * 0.5 + 8, rw = w * 0.5 - 8;
	box(g, rx, y + 2, rw, 4, [1, 1, 1], 0.08);
	box(g, rx, y + 2, rw * fr, 4, fr > 0.85 ? [1, 0.4, 0.3] : c, 0.9);
	traceLine(g, hist(m, 'wow', 70), rx, y + 10, rw, h * 0.45, [1, 0.8, 0.35], 1, 0.9);
	var lv = hist(m, 'env', 70), p = [];
	for (var i = 0; i < lv.length; i++) p.push(rx + rw * i / (lv.length - 1), y + h - 1 - lv[i] * (h * 0.4));
	glow(g, p, c, 1.2, 1);
	small(g, tp.toFixed(1) + 's / ' + ln.toFixed(1) + 's', rx + rw, y + h * 0.55, [1, 1, 1, 0.55], 'r', 6);
};
DISPLAYS.reel.poll = function (m) {
	var d = m.d, en = d[64] || 0;
	if (en > 0.01) m.h.ang = (m.h.ang || 0) + 0.22 * (1 + (d[68] || 0) / 120);
	histPush(m, 'wow', Math.max(-1, Math.min(1, (d[68] || 0) / 30)), 70);
	histPush(m, 'env', clamp01(en), 70);
};
DISPLAYS.reel.title = function (m) {
	var d = m.d;
	return 'REEL ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[70] || 0) * 12) : '');
};

// ================================================================ batch 4 (effects)
var COL_B = [1, 0.8, 0.35, 1];
function meterV(g, x, y, h, v, c) {
	box(g, x, y, 3, h, [1, 1, 1], 0.07);
	box(g, x, y + h, 3, -h * clamp01(v), c, 0.9);
}

// ---- HALLS: the decay shape after the pre-delay, and the 8-line network
DISPLAYS.halls = function (g, m, x, y, w, h, c) {
	var d = m.d, t60 = knobexp(m, 'decay'), pre = knobv(m, 'pre') * 0.25, ww = w * 0.55, i;
	var span = Math.max(1, t60 * 0.8 + pre), px = x + ww * pre / span, p = [];
	faint(g, scopePts(d, x, y, ww, h, 1.4), c, 1, 0.18);
	p.push(x, y + h - 1, px, y + h - 1);
	for (i = 0; i <= 40; i++) {
		var tt = i / 40 * (span - pre);
		p.push(px + (x + ww - px) * i / 40, y + h - 1 - (h - 6) * Math.pow(10, -3 * tt / t60) * (i === 0 ? 1 : 0.9 + 0.1 * Math.sin(i * 1.7)));
	}
	pathPts(g, p); g.line_to(x + ww, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.3]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.1, 0.9);
	small(g, t60.toFixed(1) + 's', x + ww, y + 8, [1, 1, 1, 0.5], 'r', 6.5);
	// network: 8 nodes, all coupled, lit by their energy
	var cx = x + ww + (w - ww) / 2, cy = y + h / 2, r = Math.min((w - ww) / 2 - 8, h / 2 - 4), pts = [];
	for (i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2 + frame * 0.004; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
	g.set_line_width(0.6);
	for (i = 0; i < 8; i++) for (var j = i + 1; j < 8; j++) {
		var en = clamp01(((d[80 + i] || 0) + (d[80 + j] || 0)) * 2);
		g.move_to(pts[i][0], pts[i][1]); g.line_to(pts[j][0], pts[j][1]);
		g.set_source_rgba(c[0], c[1], c[2], 0.04 + 0.3 * en);
		g.stroke();
	}
	for (i = 0; i < 8; i++) dot(g, pts[i][0], pts[i][1], 1.5 + 2.5 * clamp01((d[80 + i] || 0) * 4), c, 0.4 + 0.6 * clamp01((d[80 + i] || 0) * 4));
	meterV(g, x + w - 3, y, h, (d[65] || 0) * 1.5, c);
};
DISPLAYS.halls.title = function (m) { return 'HALLS ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  MIX ' + Math.round(m.vals[10] * 100) + '%'; };

// ---- ECHOES: repeats as a fading row of taps along the tape
DISPLAYS.echoes = function (g, m, x, y, w, h, c) {
	var d = m.d, fb = knobv(m, 'fb') * 1.1, dl = d[64] || 0.3, frz = knobv(m, 'freeze') > 0.5, i;
	var span = Math.max(dl * 6, 0.5), md = knobi(m, 'mode', 5);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	// moving tape
	var off = (m.h.tape || 0) % 12;
	for (i = -1; i < w / 12; i++) box(g, x + i * 12 + off, y + h - 3, 6, 1, [1, 1, 1], 0.12);
	box(g, x, y + h * 0.75, w, 1, [1, 1, 1], 0.07);
	var lv = clamp01((d[66] || 0) * 2), a = 1;
	for (i = 1; i <= 12; i++) {
		a = a * (frz ? 1 : Math.min(fb, 1.05));
		var tx = x + w * (i * dl) / span;
		if (tx > x + w || a < 0.02) break;
		var hh = (h * 0.7) * Math.min(1, a);
		box(g, tx - 1.5, y + h * 0.75, 3, -hh, i % 2 && md === 2 ? COL_B : c, 0.35 + 0.5 * Math.min(1, a));
		if (md === 3) { box(g, x + w * (i * dl * 0.66) / span - 1, y + h * 0.75, 2, -hh * 0.6, c, 0.3); }
	}
	dot(g, x + 3, y + h * 0.75 - lv * h * 0.6, 2.4, [1, 1, 1], 0.5 + 0.5 * lv);
	traceLine(g, hist(m, 'wet', 60), x + w * 0.55, y + 1, w * 0.45, h * 0.3, c, 1, 0.7, true);
	if ((d[67] || 1) < 0.95) box(g, x, y, w * (1 - (d[67] || 1)), 2, COL_B, 0.8);
};
DISPLAYS.echoes.poll = function (m) {
	m.h.tape = (m.h.tape || 0) + 0.8 + Math.sin((m.d[69] || 0) * 6.283) * knobv(m, 'wow') * 0.6;
	histPush(m, 'wet', clamp01((m.d[65] || 0) * 1.5), 60);
};
DISPLAYS.echoes.title = function (m) {
	var t = knobv(m, 'sync') > 0.5 ? fmtVal(m.type.knobs[2], m.vals[2]) : fmtVal(m.type.knobs[3], m.vals[3]);
	return 'ECHOES ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + t + (m.vals[10] > 0.5 ? '  FROZEN' : '');
};

// ---- ENSEMBLE: the voices weaving around each other
DISPLAYS.ensemble = function (g, m, x, y, w, h, c) {
	var d = m.d, md = knobi(m, 'mode', 5), nv = md === 1 ? 3 : 2, dep = knobv(m, 'depth'), ph = d[64] || 0, i, k;
	faint(g, scopePts(d, x, y, w, h, 1.3), c, 1, 0.15);
	var cols = [c, COL_B, [0.7, 0.6, 1, 1]];
	for (k = 0; k < nv; k++) {
		var off = k / nv + (k ? knobv(m, 'width') * 0.5 : 0), p = [];
		for (i = 0; i <= 60; i++) {
			var u = i / 60;
			p.push(x + w * u, y + h / 2 - Math.sin(2 * Math.PI * (u * 1.5 - ph + off)) * (h / 2 - 3) * (0.25 + 0.75 * dep));
		}
		glow(g, p, cols[k], 1.1, 0.8);
		dot(g, x + w, p[p.length - 1], 2.2, cols[k], 1);
	}
	small(g, (d[65] || 0).toFixed(1) + ' ms', x + w, y + h, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.ensemble.title = function (m) { return 'ENSEMBLE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

// ---- PHASE 12: the comb of notches the stages carve, L and R
function phaserPts(fc, spr, ns, x, y, w, h) {
	var p = [];
	for (var i = 0; i <= 80; i++) {
		var f = 20 * Math.pow(1000, i / 80), ph = 0;
		for (var k = 0; k < ns; k++) ph += 2 * Math.atan(f / (k % 2 ? fc / spr : fc * spr));
		p.push(x + w * i / 80, y + 2 + (1 - Math.abs(Math.cos(ph / 2))) * (h - 4));
	}
	return p;
}
DISPLAYS.phaser = function (g, m, x, y, w, h, c) {
	var d = m.d, ns = d[66] || 8, spr = d[67] || 1.5;
	faint(g, phaserPts(d[65] || 500, spr, ns, x, y, w, h), COL_B, 1.2, 0.5);
	var p = phaserPts(d[64] || 500, spr, ns, x, y, w, h);
	pathPts(g, p); g.line_to(x + w, y); g.line_to(x, y); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.22]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
	dot(g, fcX(d[64] || 500, x, w), y + 3, 2, c, 1);
	dot(g, fcX(d[65] || 500, x, w), y + 3, 2, COL_B, 1);
};
DISPLAYS.phaser.title = function (m) { return 'PHASE 12 ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' STAGES  ' + fmtVal(m.type.knobs[8], m.vals[8]); };

// ---- HEAT: the transfer curve with the signal riding it
function heatJS(mdl, u, bias) {
	if (mdl === 0) return Math.tanh(u + bias * 0.4) - Math.tanh(bias * 0.4);
	if (mdl === 1) { var v = u * 0.7 + bias * 0.2; return v / (1 + Math.abs(v)) * 1.4; }
	if (mdl === 2) return Math.max(-1, Math.min(1, u * 3 + bias * 0.5)) * 0.8;
	if (mdl === 3) return Math.sin(u * 1.5 + bias * Math.PI / 2);
	if (mdl === 4) return Math.tanh(Math.abs(u) * 2 - 0.6 * (1 - bias)) * 0.9;
	return Math.round(Math.tanh(u) * 8) / 8;
}
DISPLAYS.heat = function (g, m, x, y, w, h, c) {
	var d = m.d, mdl = knobi(m, 'model', 6), bias = knobv(m, 'bias') * 2 - 1, gn = d[66] || 1, ww = w - 14, p = [], i;
	box(g, x + ww / 2, y, 1, h, [1, 1, 1], 0.07);
	box(g, x, y + h / 2, ww, 1, [1, 1, 1], 0.07);
	faint(g, [x, y + h, x + ww, y], [1, 1, 1], 1, 0.12);
	for (i = 0; i <= 80; i++) {
		var u = (i / 40 - 1);
		p.push(x + ww * i / 80, y + h / 2 - Math.max(-1.1, Math.min(1.1, heatJS(mdl, u * gn * 0.3, bias))) * (h / 2 - 2));
	}
	glow(g, p, c, 1.3, 1);
	var lv = clamp01(d[64] || 0), ox = x + ww / 2 + lv * ww / 2;
	dot(g, ox, y + h / 2 - Math.max(-1.1, Math.min(1.1, heatJS(mdl, lv * gn * 0.3, bias))) * (h / 2 - 2), 2.6, COL_B, 1);
	meterV(g, x + w - 10, y, h, d[64] || 0, [1, 1, 1]);
	meterV(g, x + w - 4, y, h, d[65] || 0, c);
};
DISPLAYS.heat.title = function (m) { return 'HEAT ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  DRIVE ' + Math.round(m.vals[1] * 100) + '%'; };

// ---- BODE: a turning phasor and the spectrum sliding by the shift
DISPLAYS.bode = function (g, m, x, y, w, h, c) {
	var d = m.d, shf = d[64] || 0, ph = d[65] || 0, r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2, i;
	g.ellipse(cx - r, cy - r, r * 2, r * 2);
	g.set_source_rgba(c[0], c[1], c[2], 0.25);
	g.set_line_width(1);
	g.stroke();
	var a = -ph * Math.PI * 2;
	glow(g, [cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r], c, 1.2, 1);
	dot(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, [1, 1, 1], 1);
	// harmonic comb at 110 Hz and its shifted copy, 0..2 kHz
	var sx = x + r * 2 + 10, sw = w - r * 2 - 10, lv = clamp01((d[66] || 0) * 2);
	for (i = 1; i <= 16; i++) {
		var f = 110 * i, hgt = (h - 6) / Math.sqrt(i) * (0.3 + 0.7 * lv);
		box(g, sx + sw * f / 2000, y + h, 1, -hgt, [1, 1, 1], 0.2);
		var f2 = f + shf;
		if (f2 > 0 && f2 < 2000) box(g, sx + sw * f2 / 2000, y + h, 2, -hgt, c, 0.9);
		if (knobi(m, 'mode', 3) === 1 && f - shf > 0 && f - shf < 2000) box(g, sx + sw * (f - shf) / 2000, y + h, 2, -hgt * 0.7, COL_B, 0.8);
	}
};
DISPLAYS.bode.title = function (m) { var v = Math.round(m.d[64] || 0); return 'BODE ' + (m.i + 1) + '  ' + (v > 0 ? '+' : '') + v + ' Hz  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

// ---- SYMPATHY: six strings ringing in sympathy
DISPLAYS.sympathy = function (g, m, x, y, w, h, c) {
	var d = m.d, lh = h / 6;
	for (var k = 0; k < 6; k++) {
		var e = Math.min(1, (d[80 + k] || 0) * 6), cy = y + lh * (k + 0.5), p = [];
		var nt = d[88 + k] || 0, cyc = 1 + k * 0.5;
		for (var i = 0; i <= 60; i++) {
			var u = i / 60;
			p.push(x + 22 + (w - 22) * u, cy + Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * cyc * u * 3 + frame * (0.5 + k * 0.13)) * (lh / 2 - 0.5) * e);
		}
		glow(g, p, c, 0.9, 0.25 + 0.75 * e);
		small(g, noteName(60 + nt), x, cy + 3, [c[0], c[1], c[2], 0.4 + 0.6 * e], 'l', 6);
	}
};
DISPLAYS.sympathy.title = function (m) { return 'SYMPATHY ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]); };

// ---- VOWEL: the vowel cursor and the formant response
var VOWELS_F = [[800, 1150, 2900], [400, 1600, 2700], [350, 2300, 3000], [450, 800, 2830], [325, 700, 2530]];
DISPLAYS.vowel = function (g, m, x, y, w, h, c) {
	var d = m.d, vp = d[64] !== undefined ? d[64] : knobv(m, 'vowel') * 4, shf = d[65] || 1, q = knobexp(m, 'res') * 3;
	var vi = Math.min(3, Math.floor(vp)), vf = vp - vi, i, k;
	var L = ['A', 'E', 'I', 'O', 'U'];
	for (i = 0; i < 5; i++) {
		var on = Math.max(0, 1 - Math.abs(vp - i));
		small(g, L[i], x + 6 + (w - 12) * i / 4, y + 8, [c[0], c[1], c[2], 0.3 + 0.7 * on], 'c', 8 + on * 3);
	}
	box(g, x + 6 + (w - 12) * vp / 4 - 6, y + 11, 12, 1.5, COL_B, 1);
	var p = [], fy = y + 14, fh = h - 14;
	for (i = 0; i <= 80; i++) {
		var f = 100 * Math.pow(50, i / 80), mag = 0;
		for (k = 0; k < 3; k++) {
			var ff = (VOWELS_F[vi][k] + (VOWELS_F[vi + 1][k] - VOWELS_F[vi][k]) * vf) * shf, r = f / ff;
			mag += [1, 0.6, 0.35][k] * (r / q) / Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		}
		p.push(x + w * i / 80, fy + fh - Math.min(1, mag) * (fh - 2));
	}
	pathPts(g, p); g.line_to(x + w, fy + fh); g.line_to(x, fy + fh); g.close_path();
	lin(g, 0, fy, 0, fy + fh, [[0, [c[0], c[1], c[2], 0.3]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
};
DISPLAYS.vowel.title = function (m) { return 'VOWEL ' + (m.i + 1) + '  ' + ['A', 'E', 'I', 'O', 'U'][Math.round(m.d[64] || 0)] + '  RESO ' + fmtVal(m.type.knobs[2], m.vals[2]); };

// ---- PUMP: the pump curve with its playhead, gain reduction and band levels
DISPLAYS.pump = function (g, m, x, y, w, h, c) {
	var d = m.d, pmp = knobv(m, 'pump'), rel = knobexp(m, 'rel') / 1000, cyc = d[70] || 0.5, ww = w - 26, p = [], i;
	for (i = 0; i <= 60; i++) {
		var tt = i / 60 * cyc;
		p.push(x + ww * i / 60, y + 2 + (1 - (1 - pmp * 0.92 * Math.exp(-tt / (rel / 3)))) * (h - 4));
	}
	glow(g, p, c, 1.2, 0.5 + 0.5 * Math.min(1, pmp * 3));
	var hx = x + ww * clamp01((d[66] || 0) / cyc);
	box(g, hx, y, 1, h, COL_B, 0.6);
	dot(g, hx, y + 2 + (1 - (d[64] || 1)) * (h - 4), 2.4, COL_B, 1);
	// gain reduction from the top, band levels
	box(g, x + ww + 4, y, 4, h, [1, 1, 1], 0.07);
	box(g, x + ww + 4, y, 4, h * (1 - (d[65] || 1) * (d[64] || 1)), [1, 0.35, 0.3], 0.9);
	for (i = 0; i < 3; i++) meterV(g, x + ww + 11 + i * 5, y, h, (d[67 + i] || 0) * 3, [c, COL_B, [0.7, 0.6, 1, 1]][i]);
};
DISPLAYS.pump.title = function (m) { return 'PUMP ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + '  ' + fmtVal(m.type.knobs[5], m.vals[5]); };

// ---- STUTTER: the captured slice repeating, reversing or slowing down
DISPLAYS.stutter = function (g, m, x, y, w, h, c) {
	var d = m.d, act = d[64] > 0.5, left = d[65] || 0, sl = Math.max(0.02, d[66] || 0.25), typ = knobi(m, 'type', 4), i;
	faint(g, scopePts(d, x, y, w, h * 0.6, 1.3), c, 1, 0.25);
	var n = Math.max(1, Math.round(1 / sl)), bw = w / n, prog = act ? 1 - left : 0;
	for (i = 0; i < n; i++) {
		var on = act && i / n <= prog, a = typ === 0 ? Math.pow(1 - knobv(m, 'decay') * 0.6, i) : 1;
		if (typ === 2 || typ === 3) a = 1 - i / n;
		rrect(g, x + i * bw + 1, y + h - 12, bw - 2, 10, 2);
		g.set_source_rgba(c[0], c[1], c[2], (on ? 0.85 : 0.15) * a + 0.05);
		g.fill();
		if (typ === 1 && on) small(g, '<', x + i * bw + bw / 2, y + h - 4, [0, 0, 0, 0.8], 'c', 7);
	}
	if (act) { box(g, x + w * prog, y, 1.5, h, [1, 1, 1], 0.9); rrect(g, x, y, w, h, 3); g.set_source_rgba(c[0], c[1], c[2], 0.08 + 0.06 * Math.sin(frame)); g.fill(); }
};
DISPLAYS.stutter.title = function (m) { return 'STUTTER  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + (m.d[64] > 0.5 ? 'ON' : 'CHANCE ' + Math.round(m.vals[1] * 100) + '%'); };

// ---- PRISM: two staircases of echoes climbing by their intervals
DISPLAYS.prism = function (g, m, x, y, w, h, c) {
	var d = m.d, fb = knobv(m, 'fb') * 0.9, i, k;
	var ivs = [d[64] || 7, d[65] || 12], lv = [d[66] || 0, d[67] || 0], cols = [c, COL_B];
	box(g, x, y + h / 2, w, 1, [1, 1, 1], 0.08);
	dot(g, x + 3, y + h / 2, 2 + clamp01((d[68] || 0) * 2) * 2, [1, 1, 1], 0.8);
	for (k = 0; k < 2; k++) {
		var a = 1, pit = 0, p = [x + 3, y + h / 2];
		for (i = 1; i <= 7; i++) {
			pit += ivs[k];
			var px = x + 3 + (w - 8) * i / 7 + k * 3, py = y + h / 2 - Math.max(-1, Math.min(1, pit / 36)) * (h / 2 - 3);
			p.push(px, py);
			dot(g, px, py, 1 + 2.5 * a * (0.4 + clamp01(lv[k] * 3)), cols[k], 0.3 + 0.7 * a);
			a *= fb;
			if (a < 0.05) break;
		}
		faint(g, p, cols[k], 1, 0.5);
	}
};
DISPLAYS.prism.title = function (m) { return 'PRISM  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' / ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtVal(m.type.knobs[4], m.vals[4]); };

// ---- CASSETTE: a tape in the window, hubs turning with the wow
DISPLAYS.cassette = function (g, m, x, y, w, h, c) {
	var d = m.d, cw = Math.min(w * 0.6, h * 2.1), cx = x, dg = d[65] === undefined ? 1 : d[65];
	rrect(g, cx, y, cw, h, 4);
	g.set_source_rgba(0.85, 0.78, 0.62, 0.12);
	g.fill();
	rrect(g, cx + cw * 0.15, y + h * 0.22, cw * 0.7, h * 0.5, 3);
	g.set_source_rgba(0.05, 0.05, 0.06, 0.8);
	g.fill();
	var r = h * 0.2, ang = m.h.ang || 0;
	drawReel(g, cx + cw * 0.32, y + h * 0.47, r, r * 0.55, ang, c, dg);
	drawReel(g, cx + cw * 0.68, y + h * 0.47, r, r * 0.55, ang * 1.1, c, dg);
	box(g, cx + cw * 0.3, y + h - 6, cw * 0.4, 3, dg < 0.6 ? [1, 0.3, 0.25] : c, 0.8);
	var rx = x + cw + 8, rw = w - cw - 8;
	traceLine(g, hist(m, 'dl', 60), rx, y, rw, h * 0.6, COL_B, 1, 0.9);
	meterV(g, x + w - 3, y + h * 0.65, h * 0.35, (d[66] || 0) * 1.5, c);
	small(g, (d[64] || 0).toFixed(1) + ' ms', rx, y + h - 1, [1, 1, 1, 0.5], 'l', 6);
};
DISPLAYS.cassette.poll = function (m) {
	m.h.ang = (m.h.ang || 0) + 0.15;
	histPush(m, 'dl', Math.max(-1, Math.min(1, ((m.d[64] || 6) - 6) / 4)), 60);
};
DISPLAYS.cassette.title = function (m) { return 'CASSETTE ' + (m.i + 1) + '  AGE ' + Math.round(m.vals[0] * 100) + '%' + ((m.d[65] || 1) < 0.6 ? '  DROPOUT' : ''); };

// ---- HORIZON: the four lines and the stereo field they draw
DISPLAYS.horizon = function (g, m, x, y, w, h, c) {
	var d = m.d, tr = m.h.trail || [], n = tr.length / 2, cx = x + w * 0.62, cy = y + h / 2, rx = w * 0.36, ry = h / 2 - 2, i;
	for (i = 1; i < n; i++) {
		var a = i / n;
		faint(g, [cx + tr[i * 2 - 2] * rx, cy - tr[i * 2 - 1] * ry, cx + tr[i * 2] * rx, cy - tr[i * 2 + 1] * ry], c, 1, 0.1 + 0.8 * a * a);
	}
	var gk = d[70] || 0;
	for (i = 0; i < 4; i++) {
		var e = clamp01((d[64 + i] || 0) * 3), nx = x + 8 + (i % 2) * 22, ny = y + 8 + Math.floor(i / 2) * 22;
		dot(g, nx, ny, 2 + e * 4, gk > 1 ? [1, 0.45, 0.35] : c, 0.3 + 0.7 * e);
	}
	faint(g, [x + 8, y + 8, x + 30, y + 30], c, 1, 0.3);
	faint(g, [x + 30, y + 8, x + 8, y + 30], c, 1, 0.3);
};
DISPLAYS.horizon.poll = function (m) {
	var tr = m.h.trail || (m.h.trail = []);
	var gn = 3;
	tr.push(Math.max(-1, Math.min(1, (m.d[68] || 0) * gn)), Math.max(-1, Math.min(1, (m.d[69] || 0) * gn)));
	if (tr.length > 240) tr.splice(0, 2);
};
DISPLAYS.horizon.title = function (m) { return 'HORIZON  GRAVITY ' + Math.round(m.vals[1] * 108) + '%' + (m.vals[5] > 0.5 ? '  FROZEN' : ''); };

// ---- TWIN: the left and right filters, spread apart and moving
DISPLAYS.twin = function (g, m, x, y, w, h, c) {
	var d = m.d, md = Math.round(d[67] || 0), q = 1 / (d[66] || 1.4);
	faint(g, respPts(md, d[65] || 1000, q, x, y, w, h, 24), COL_B, 1.2, 0.8);
	var p = respPts(md, d[64] || 1000, q, x, y, w, h, 24);
	glow(g, p, c, 1.3, 1);
	dot(g, fcX(d[64] || 1000, x, w), y + 3, 2.2, c, 1);
	dot(g, fcX(d[65] || 1000, x, w), y + 3, 2.2, COL_B, 1);
	small(g, 'L', fcX(d[64] || 1000, x, w), y + h, [c[0], c[1], c[2], 0.8], 'c', 6);
	small(g, 'R', fcX(d[65] || 1000, x, w), y + h, [1, 0.8, 0.35, 0.8], 'c', 6);
};
DISPLAYS.twin.title = function (m) { return 'TWIN ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtHz(m.d[64] || 0) + ' / ' + fmtHz(m.d[65] || 0); };

// ================================================================ batch 5
function flashOn(m, key, cnt) {
	m.h[key + 'f'] = (m.h[key + 'f'] || 0) * 0.75;
	if (cnt !== m.h[key]) { if (m.h[key] !== undefined) m.h[key + 'f'] = 1; m.h[key] = cnt; }
}

// ---- PRIME: four lanes of the pattern, accents bright, the playhead sweeping
DISPLAYS.prime = function (g, m, x, y, w, h, c) {
	var P = m.h.pat;
	if (!P || m.h.patKey !== m.vals.slice(0, 8).join(',')) { P = m.h.pat = primePattern(m.vals); m.h.patKey = m.vals.slice(0, 8).join(','); }
	var n = P.n, cur = Math.round(m.d[64] || 0), cw = w / n, lh = h / 4, cols = [c, COL_B, [0.7, 0.6, 1, 1], [0.5, 0.95, 0.7, 1]];
	box(g, x + cur * cw, y, cw, h, [1, 1, 1], 0.1 + 0.15 * (m.h.hitsf || 0));
	for (var l = 0; l < 4; l++) for (var i = 0; i < n; i++) {
		var v = P.lanes[l][i];
		var on = i === cur && v > 0;
		rrect(g, x + i * cw + 0.8, y + l * lh + 1, cw - 1.6, lh - 2, 1.5);
		var col = cols[l];
		g.set_source_rgba(col[0], col[1], col[2], v === 0 ? 0.07 : (v === 2 ? 0.95 : 0.45) + (on ? 0.3 : 0));
		g.fill();
	}
};
DISPLAYS.prime.poll = function (m) { flashOn(m, 'hits', m.d[66]); };
DISPLAYS.prime.title = function (m) {
	var P = m.h.pat || primePattern(m.vals);
	return 'PRIME ' + (m.i + 1) + '  ' + PRIME_BANKS[P.bank] + ' #' + (P.idx + 1) + '  ' + P.n + ' STEPS';
};

// ---- TERRAIN: the height map for each drum with the fill line cutting it
DISPLAYS.terrain = function (g, m, x, y, w, h, c) {
	var T = terrainPattern(m.vals), cur = Math.round(m.d[64] || 0), cw = w / 16, lh = h / 3, euc = m.vals[0] > 0.5;
	var cols = [c, COL_B, [0.55, 0.85, 1, 1]];
	for (var l = 0; l < 3; l++) {
		var ly = y + l * lh, fill = m.vals[4 + l], fl = m.h['l' + l + 'f'] || 0, kk = Math.round(fill * 16);
		for (var i = 0; i < 16; i++) {
			var hv = euc ? (((i * kk) % 16) < kk ? 1 : 0) : T.lanes[l][i] / 15;
			var hit = euc ? hv > 0 : (hv > 1 - fill && hv > 0.04);
			box(g, x + i * cw + 1, ly + lh - 1, cw - 2, -(lh - 3) * Math.max(hv, 0.04), cols[l], hit ? (i === cur ? 1 : 0.7) : 0.18);
		}
		if (!euc) box(g, x, ly + lh - 1 - (lh - 3) * (1 - fill), w, 1, [1, 1, 1], 0.5);
		if (fl > 0.05) box(g, x + cur * cw, ly, cw, lh, [1, 1, 1], 0.25 * fl);
	}
	box(g, x + cur * cw + cw / 2, y, 1, h, [1, 1, 1], 0.3);
};
DISPLAYS.terrain.poll = function (m) { for (var l = 0; l < 3; l++) flashOn(m, 'l' + l, m.d[65 + l]); };
DISPLAYS.terrain.title = function (m) { return 'TERRAIN ' + (m.i + 1) + '  ' + (m.vals[0] > 0.5 ? 'EUCLID' : fmtVal(m.type.knobs[1], m.vals[1]) + '  Y ' + Math.round(m.vals[2] * 100) + '%'); };

// ---- TUMBLER: the three counter bits running and the melody they spell
DISPLAYS.tumbler = function (g, m, x, y, w, h, c) {
	var d = m.d, cnt = d[64] || 0, dv = [d[68] || 1, d[69] || 3, d[70] || 5], bw = w * 0.5, cw = bw / 16, i, k;
	for (k = 0; k < 3; k++) {
		for (i = 0; i < 16; i++) {
			var cc = cnt - 15 + i, bit = cc >= 0 ? Math.floor(cc / dv[k]) % 2 : 0;
			box(g, x + i * cw + 0.5, y + k * (h / 3) + 2, cw - 1, h / 3 - 5, k === 0 ? c : (k === 1 ? COL_B : [0.7, 0.6, 1, 1]), bit ? (i === 15 ? 1 : 0.55) : 0.07);
		}
		small(g, 'ABC'.charAt(k), x - 1, y + k * (h / 3) + 9, [1, 1, 1, 0.5], 'r', 6);
	}
	var hs = hist(m, 'deg', 32), gs = hist(m, 'gt', 32), rx = x + bw + 8, rw = w - bw - 8, sw = rw / 32;
	for (i = 0; i < 32; i++) if (gs[i]) box(g, rx + i * sw, y + h - 3 - hs[i] / 7 * (h - 8), sw + 0.3, 3, c, 0.3 + 0.7 * i / 32);
	if (d[66] > 0.5) dot(g, rx + rw, y + h - 3 - (d[65] || 0) / 7 * (h - 8) + 1.5, 2.2, c, 1);
};
DISPLAYS.tumbler.poll = function (m) { histPush(m, 'deg', m.d[65] || 0, 32); histPush(m, 'gt', m.d[66] > 0.5 ? 1 : 0, 32); };
DISPLAYS.tumbler.title = function (m) { return 'TUMBLER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + ' ' + fmtVal(m.type.knobs[4], m.vals[4]) + (m.d[66] > 0.5 ? '  ' + noteName(60 + (m.d[67] || 0) * 12) : ''); };

// ---- WEAVE: two arpeggio lines climbing the chord ladder
DISPLAYS.weave = function (g, m, x, y, w, h, c) {
	var d = m.d, cols = [c, COL_B], i;
	for (var v = 0; v < 2; v++) {
		var L = Math.max(1, d[68 + v] || 3), a = hist(m, 'ix' + v, 48), gt = hist(m, 'g' + v, 48), sw = w / 48, p = [];
		for (i = 0; i < 48; i++) {
			var py = y + h - 3 - (a[i] / Math.max(1, L - 1)) * (h - 6) + v * 2;
			p.push(x + i * sw + sw / 2, py);
			if (gt[i]) dot(g, x + i * sw + sw / 2, py, 1.6, cols[v], 0.35 + 0.65 * i / 48);
		}
		faint(g, p, cols[v], 1, 0.35);
		if (d[66 + v] > 0.5) dot(g, x + w - sw / 2, p[p.length - 1], 2.8, cols[v], 1);
	}
};
DISPLAYS.weave.poll = function (m) {
	for (var v = 0; v < 2; v++) { histPush(m, 'ix' + v, m.d[64 + v] || 0, 48); histPush(m, 'g' + v, m.d[66 + v] > 0.5 ? 1 : 0, 48); }
};
DISPLAYS.weave.title = function (m) { return 'WEAVE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + ' / ' + fmtVal(m.type.knobs[4], m.vals[4]); };

// ---- GRAINS: the recent past as a strip, grains as glowing seeds in it
DISPLAYS.grains = function (g, m, x, y, w, h, c) {
	var d = m.d, frz = m.vals[6] > 0.5, i;
	faint(g, scopePts(d, x, y + h * 0.15, w, h * 0.7, 1.2), c, 1, 0.2);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	box(g, x + w - 1, y, 1, h, [1, 1, 1], 0.4);
	for (i = 0; i < 8; i++) {
		var a = d[88 + i] || 0;
		if (a < 0.02) continue;
		var back = clamp01((d[80 + i] || 0) * 1.3), px = x + w - back * w, py = y + 4 + (d[96 + i] || 0.5) * (h - 8);
		g.ellipse(px - 6 * a, py - 6 * a, 12 * a, 12 * a);
		g.set_source_rgba(c[0], c[1], c[2], 0.18 * a);
		g.fill();
		dot(g, px, py, 1 + 2 * a, c, 0.4 + 0.6 * a);
	}
	small(g, Math.round(d[64] || 0) + ' GRAINS', x + w - 3, y + h - 1, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.grains.title = function (m) { return 'GRAINS ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + (m.vals[6] > 0.5 ? '  FROZEN' : ''); };

// ---- GLACIER: the take as a sheet of ice, the head crawling, grains melting off it
DISPLAYS.glacier = function (g, m, x, y, w, h, c) {
	var d = m.d, rec = d[64] || 0, hd = d[65] || 0, wn = d[67] || 0.1, i;
	rrect(g, x, y + h * 0.3, w, h * 0.4, 3);
	lin(g, 0, y + h * 0.3, 0, y + h * 0.7, [[0, [0.75, 0.9, 1, 0.22]], [1, [0.4, 0.6, 0.85, 0.08]]]);
	g.fill();
	for (i = 0; i < 24; i++) box(g, x + (hshJS(i, 3) * w), y + h * 0.3 + hshJS(i, 7) * h * 0.4, 1, 2 + hshJS(i, 9) * 6, [1, 1, 1], 0.15);
	if (rec > 0) { box(g, x, y + h * 0.3, w * rec, h * 0.4, [1, 0.35, 0.3], 0.35); small(g, 'GRABBING', x + 2, y + 8, [1, 0.5, 0.4, 0.9], 'l', 6.5); }
	for (i = 0; i < 4; i++) {
		var a = d[84 + i] || 0, gx = x + clamp01(d[80 + i] || 0) * w;
		g.ellipse(gx - w * wn / 2, y + h * 0.5 - 8 * a - 2, w * wn, 16 * a + 4);
		g.set_source_rgba(c[0], c[1], c[2], 0.12 + 0.3 * a);
		g.fill();
	}
	box(g, x + hd * w, y + 2, 1.5, h - 4, [1, 1, 1], 0.9);
	meterV(g, x + w - 3, y, h, (d[68] || 0) * 1.5, c);
	small(g, (d[66] || 0).toFixed(1) + 's', x + w - 6, y + h - 1, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.glacier.title = function (m) { return 'GLACIER  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  REGRAB ' + fmtVal(m.type.knobs[3], m.vals[3]); };

// ---- LATTICE: the 4x4 matrix, each cross point sized by its gain and lit by its signal
DISPLAYS.lattice = function (g, m, x, y, w, h, c) {
	var d = m.d, gx = x + 14, cw = (w - 24) / 4, ch = (h - 8) / 4, r = Math.min(cw, ch) * 0.46, i, o;
	for (i = 0; i < 4; i++) box(g, gx + i * cw + 4, y + h - 3, cw - 8, 2, c, 0.2 + 0.8 * clamp01((d[68 + i] || 0) * 2));
	for (o = 0; o < 4; o++) {
		box(g, x + 2, y + o * ch + 2, 3, ch - 4, COL_B, 0.2 + 0.8 * clamp01((d[64 + o] || 0) * 2));
		for (i = 0; i < 4; i++) {
			var gn = m.vals[o * 4 + i] * 2 - 1, cx = gx + i * cw + cw / 2, cy = y + o * ch + ch / 2, a = Math.abs(gn);
			var lv = clamp01((d[68 + i] || 0) * 2) * a, col = gn >= 0 ? c : [1, 0.4, 0.35, 1];
			box(g, gx + i * cw + 2, cy - 0.5, cw - 4, 1, [1, 1, 1], 0.06);
			g.ellipse(cx - r * a, cy - r * a, r * 2 * a, r * 2 * a);
			g.set_source_rgba(col[0], col[1], col[2], 0.15 + 0.75 * lv);
			g.fill();
		}
	}
};
DISPLAYS.lattice.title = function (m) { return 'LATTICE  LOOP ' + fmtVal(m.type.knobs[16], m.vals[16]); };

// ---- CIPHER: the twelve bands as a glowing spectrum
DISPLAYS.cipher = function (g, m, x, y, w, h, c) {
	var d = m.d, frz = d[64] > 0.5, bw = w / 12, pk = hist(m, 'pk', 12);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	for (var k = 0; k < 12; k++) {
		var v = clamp01(Math.sqrt((d[80 + k] || 0) * 8));
		pk[k] = Math.max(pk[k] * 0.96, v);
		var segs = 12;
		for (var s2 = 0; s2 < segs; s2++) {
			var on = v * segs > s2;
			box(g, x + k * bw + 1, y + h - (s2 + 1) * (h / segs) + 1, bw - 2, h / segs - 1.5, k >= 8 ? COL_B : c, on ? 0.9 : 0.08);
		}
		box(g, x + k * bw + 1, y + h - pk[k] * h, bw - 2, 1.5, [1, 1, 1], 0.8);
	}
};
DISPLAYS.cipher.title = function (m) { return 'CIPHER  ' + fmtVal(m.type.knobs[5], m.vals[5]) + '  SHIFT ' + fmtVal(m.type.knobs[0], m.vals[0]) + (m.d[64] > 0.5 ? '  FROZEN' : ''); };

// ================================================================ batch 6: files and recording
function fileOf(m, f) { var k = fileIndex(m, f || 0); return k >= 0 ? fileInfo[k] : null; }
function noFile(g, x, y, w, h, c, msg) {
	g.set_source_rgba(c[0], c[1], c[2], 0.25 + 0.15 * Math.sin(frame * 0.08));
	g.set_line_width(1);
	g.rectangle(x + 3.5, y + 3.5, w - 7, h - 7);
	g.stroke();
	small(g, msg || 'CLICK HERE OR DROP AN AUDIO FILE', x + w / 2, y + h / 2 + 3, [c[0], c[1], c[2], 0.8], 'c', 7);
}
// waveform overview (mirrored peaks), the part before the playhead brighter
function waveStrip(g, pk, x, y, w, h, c, play, lo, hi) {
	var n = pk.length, mid = y + h / 2;
	if (!n) return;
	lo = lo || 0; hi = hi === undefined ? 1 : hi;
	var bw = w / n;
	for (var i = 0; i < n; i++) {
		var u = i / n, v = Math.min(1, pk[i] * 1.6) * (h / 2 - 1);
		var inR = u >= lo && u <= hi;
		var a = inR ? (u <= play ? 0.95 : 0.55) : 0.15;
		box(g, x + i * bw, mid - v, Math.max(1, bw - 0.2), Math.max(1, v * 2), c, a);
	}
	var px = x + w * clamp01(play);
	g.set_source_rgba(1, 1, 1, 0.9);
	g.rectangle(px, y, 1.5, h);
	g.fill();
	dot(g, px + 0.7, mid, 1.6, c, 0.9);
}
DISPLAYS.sampler = function (g, m, x, y, w, h, c) {
	var d = m.d, inf = fileOf(m);
	if (!inf || !inf.peaks.length) { noFile(g, x, y, w, h, c, inf && inf.state !== 'ready' ? 'LOADING ' + inf.name.toUpperCase() : null); return; }
	var mode = knobi(m, 'mode', 3), lo = knobv(m, 'start'), hi = Math.max(lo + 0.01, knobv(m, 'end'));
	waveStrip(g, inf.peaks, x, y, w - 12, h - 10, c, d[65] || 0, lo, hi);
	if (mode === 1) {
		var ns = Math.round(knobv(m, 'slices') * 31) + 1, cur = Math.round(d[67] || 0);
		for (var i = 0; i <= ns; i++) {
			var sx = x + (w - 12) * (lo + (hi - lo) * i / ns);
			g.set_source_rgba(1, 1, 1, i === cur || i === cur + 1 ? 0.7 : 0.18);
			g.rectangle(sx, y, 1, h - 10);
			g.fill();
		}
		var s0 = x + (w - 12) * (lo + (hi - lo) * cur / ns);
		box(g, s0, y, (w - 12) * (hi - lo) / ns, h - 10, c, 0.12 * (d[66] || 0) + 0.04);
	}
	var ev = clamp01(d[66] || 0);
	box(g, x + w - 8, y, 6, h - 10, [1, 1, 1], 0.07);
	box(g, x + w - 8, y + (h - 10) * (1 - ev), 6, (h - 10) * ev, c, 1);
	small(g, (d[68] || 0).toFixed(1) + 's  ' + Math.round(inf.sr / 100) / 10 + 'k' + (inf.ch > 1 ? ' ST' : ' MONO') + (inf.bpm ? '  ' + inf.bpm.toFixed(1) + ' BPM' : ''), x, y + h, [1, 1, 1, 0.55], 'l', 6.5);
};
DISPLAYS.sampler.title = function (m) {
	var inf = fileOf(m);
	return 'SAMPLER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + (inf ? inf.name : 'NO FILE');
};
// one CDJ deck: platter, waveform, BPM, tempo, beat lights
function cdjDeck(g, m, x, y, w, h, c, f, inf, d0) {
	var d = m.d, play = d[d0 + 2] > 0.5, pos = d[d0 + 1] || 0, rate = d[d0 + 3] || 0, bph = d[d0 + 5] || 0;
	var r = Math.min(h / 2 - 4, 26), cx = x + r + 2, cy = y + r + 2;
	// platter: spins with the track position
	g.ellipse(cx - r, cy - r, 2 * r, 2 * r);
	rad(g, cx, cy, 2, cx, cy, r, [[0, [0.25, 0.27, 0.3, 1]], [1, [0.06, 0.07, 0.08, 1]]]);
	g.fill();
	var secs = inf ? pos * inf.n / Math.max(1, inf.sr) : 0, ang = secs * 1.8 * Math.PI * 2 * (33.3 / 60);
	for (var i = 0; i < 3; i++) {
		var a = ang + i * 2.094;
		g.move_to(cx, cy);
		g.line_to(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
	}
	g.set_source_rgba(c[0], c[1], c[2], play ? 0.9 : 0.35);
	g.set_line_width(1.5);
	g.stroke();
	g.ellipse(cx - r, cy - r, 2 * r, 2 * r);
	g.set_source_rgba(c[0], c[1], c[2], play ? 0.6 : 0.2);
	g.stroke();
	dot(g, cx + Math.cos(ang) * r * 0.75, cy + Math.sin(ang) * r * 0.75, 1.6, c, play ? 1 : 0.3);
	var wx = x + 2 * r + 10, ww = w - 2 * r - 12;
	if (!inf || !inf.peaks.length) {
		noFile(g, wx, y, ww, h - 12, c, inf && inf.state !== 'ready' ? 'LOADING...' : 'CLICK OR DROP A TRACK');
		return;
	}
	waveStrip(g, inf.peaks, wx, y + 12, ww, h - 26, c, pos);
	// loop region
	var lst = d[d0 === 64 ? 84 : 85] || 0;
	if (lst > 0) box(g, wx + ww * lst, y + 12, 2, h - 26, [1, 0.8, 0.3], 0.9);
	small(g, (inf.bpm ? (inf.bpm * (rate || 1)).toFixed(1) : '---.-') + ' BPM', wx, y + 7, [1, 1, 1, 0.85], 'l', 7.5);
	var pct = (rate - 1) * 100;
	small(g, (play ? (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%' : 'STOP'), wx + ww, y + 7, play ? [c[0], c[1], c[2], 1] : [1, 0.5, 0.4, 1], 'r', 7);
	// beat lights
	var bb = Math.floor(bph), cur = ((bb % 4) + 4) % 4;
	for (i = 0; i < 4; i++) box(g, wx + i * 10, y + h - 10, 8, 4, i === 0 ? [1, 0.45, 0.3] : c, play && inf.bpm && i === cur ? 1 : 0.15);
	var mm = Math.floor(secs / 60), ss2 = secs - mm * 60;
	small(g, mm + ':' + (ss2 < 10 ? '0' : '') + ss2.toFixed(1) + '  ' + inf.name.substr(0, 22).toUpperCase(), wx + 46, y + h - 5, [1, 1, 1, 0.55], 'l', 6);
}
DISPLAYS.cdj = function (g, m, x, y, w, h, c) {
	var hw = w / 2 - 6, d = m.d;
	cdjDeck(g, m, x, y, hw, h, c, 0, fileOf(m, 0), 64);
	cdjDeck(g, m, x + w / 2 + 6, y, hw, h, COL_B, 1, fileOf(m, 1), 74);
	// crossfader
	var xf = d[86] || 0, cx = x + w / 2;
	box(g, cx - 1, y + 2, 2, h - 4, [1, 1, 1], 0.12);
	box(g, cx - 4, y + h / 2 - 1 + xf * (h / 2 - 6), 8, 3, [1, 1, 1], 0.9);
};
DISPLAYS.cdj.title = function (m) {
	var a = fileOf(m, 0), b = fileOf(m, 1);
	return 'CDJ  A ' + (a && a.bpm ? a.bpm.toFixed(1) : '--') + '  B ' + (b && b.bpm ? b.bpm.toFixed(1) : '--') + '  XF ' + Math.round(((m.d[86] || 0) + 1) * 50) + '%';
};
DISPLAYS.tape = function (g, m, x, y, w, h, c) {
	var d = m.d, inf = fileOf(m), pos = d[65] || 0, rec = d[66] > 0.5, dub = d[67] > 0.5;
	var rmax = Math.min(h / 2 - 3, 24), hub = rmax * 0.32, cy = y + h / 2 - 3;
	var r1 = hub + (rmax - hub) * Math.sqrt(1 - pos * 0.85), r2 = hub + (rmax - hub) * Math.sqrt(0.15 + pos * 0.85);
	var c1 = x + rmax + 2, c2 = x + rmax * 3 + 12, ang = m.h.ang || 0;
	drawReel(g, c1, cy, r1, hub, ang, c, 1);
	drawReel(g, c2, cy, r2, hub, ang * r1 / r2, c, 1);
	g.ellipse(x + rmax * 2 + 3, y + h - 12, 8, 8);
	g.set_source_rgba(1, 0.2, 0.15, rec || dub ? 0.6 + 0.4 * Math.sin(frame * 0.3) : 0.12);
	g.fill();
	small(g, rec ? 'REC' : (dub ? 'DUB' : 'PLAY'), x + rmax * 2 + 15, y + h - 5, rec || dub ? [1, 0.4, 0.35, 1] : [1, 1, 1, 0.6], 'l', 7);
	var wx = x + rmax * 4 + 22, ww = w - rmax * 4 - 24;
	var pk = (m.h.live && m.h.live.length) ? m.h.live : (inf ? inf.peaks : []);
	if (pk.length) waveStrip(g, pk, wx, y + 4, ww, h - 18, rec || dub ? [1, 0.45, 0.4, 1] : c, pos);
	else small(g, 'RECORD INTO IT, OR CLICK / DROP A FILE', wx + ww / 2, y + h / 2, [c[0], c[1], c[2], 0.7], 'c', 6.5);
	small(g, (d[68] || 0).toFixed(1) + 's  ' + (inf ? inf.name.substr(0, 26).toUpperCase() : 'EMPTY TAPE'), wx, y + h, [1, 1, 1, 0.55], 'l', 6.5);
};
DISPLAYS.tape.poll = function (m) {
	var d = m.d;
	m.h.ang = (m.h.ang || 0) + 0.15;
	// while recording, redraw the tape's own waveform about twice a second
	if ((d[66] > 0.5 || d[67] > 0.5) && frame % 15 === 0) {
		var k = fileIndex(m, 0), b = fileBufs[k];
		if (b) {
			var n = b.framecount(), pk = [], bins = 200, win = 96;
			var span = Math.max(1, Math.min(n, (d[68] || 0) > 0 ? n : n));
			for (var i = 0; i < bins; i++) {
				var a = b.peek(1, Math.floor(i * span / bins), win), mx = 0;
				if (typeof a === 'number') a = [a];
				for (var j = 0; j < a.length; j++) mx = Math.max(mx, Math.abs(a[j]));
				pk.push(mx);
			}
			m.h.live = pk;
		}
	}
};
DISPLAYS.tape.title = function (m) { return 'TAPE  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  x' + (m.vals[2] * 4 - 2).toFixed(2); };
DISPLAYS.spools = function (g, m, x, y, w, h, c) {
	var d = m.d, rh = h / 6;
	for (var k = 0; k < 6; k++) {
		var yy = y + k * rh, on = m.vals[12 + k] > 0.01, has = (d[64 + k] || 0) > 0.01, rec = d[76 + k] > 0.5;
		box(g, x, yy + 1, w - 70, rh - 2, [1, 1, 1], 0.04);
		if (has) {
			// the take as tape: stripes that slide with the loop's playhead
			var ph = d[70 + k] || 0, n = 40;
			for (var i = 0; i < n; i++) {
				var u = (i / n + ph) % 1, v = 0.4 + 0.6 * Math.abs(Math.sin((u * 7 + k) * 3.1));
				box(g, x + (w - 70) * i / n, yy + rh / 2 - v * (rh / 2 - 2), (w - 70) / n - 1, v * (rh - 4), rec ? [1, 0.45, 0.4] : COL_B, on ? 0.75 : 0.2);
			}
			g.set_source_rgba(1, 1, 1, 0.9);
			g.rectangle(x + (w - 70) * ph, yy + 1, 1.5, rh - 2);
			g.fill();
		} else small(g, on ? 'waiting for the bar...' : 'off', x + 4, yy + rh / 2 + 3, [1, 1, 1, 0.3], 'l', 6);
		small(g, (k + 1) + '  ' + m.type.knobs[k].fmt[1][Math.round(m.vals[k] * 9)] + 'b  x' + m.type.knobs[6 + k].fmt[1][Math.round(m.vals[6 + k] * 4)], x + w - 4, yy + rh / 2 + 3, rec ? [1, 0.5, 0.45, 1] : [1, 1, 1, 0.65], 'r', 6.5);
	}
};
DISPLAYS.spools.title = function (m) { return 'SPOOLS  REFRESH ' + Math.round(m.vals[18] * 100) + '%  DEGRADE ' + Math.round(m.vals[19] * 100) + '%'; };
DISPLAYS.scribe = function (g, m, x, y, w, h, c) {
	var d = m.d, i, p = [];
	// grid
	g.set_source_rgba(c[0], c[1], c[2], 0.08);
	for (i = 1; i < 4; i++) { g.rectangle(x + w * i / 4, y, 1, h); g.rectangle(x, y + h * i / 4, w, 1); }
	g.fill();
	function P(gx, gy) { return [x + (gx + 1) / 2 * w, y + (1 - gy) / 2 * h]; }
	if (m.live && m.live.length > 1) {
		for (i = 0; i < m.live.length; i++) { var q = P(m.live[i][0], m.live[i][1]); p.push(q[0], q[1]); }
		glow(g, p, [1, 1, 1, 1], 1.4, 1);
		return;
	}
	if (m.g) {
		for (i = 0; i < m.g.x.length; i += 2) { var q2 = P(m.g.x[i], m.g.y[i]); p.push(q2[0], q2[1]); }
		faint(g, p, c, 1, 0.35);
		// a bright trail behind the playhead
		var ph = d[64] || 0, n = m.g.x.length, tr = [];
		for (i = 24; i >= 0; i--) {
			var j = Math.floor(((ph * n - i * 2) % n + n) % n), q3 = P(m.g.x[j], m.g.y[j]);
			tr.push(q3[0], q3[1]);
		}
		glow(g, tr, c, 1.6, 1);
	}
	var hd = P(d[65] || 0, d[66] || 0);
	dot(g, hd[0], hd[1], d[67] > 0.5 ? 3.4 : 2.2, d[67] > 0.5 ? [1, 1, 1, 1] : c, 1);
	small(g, 'DRAW HERE', x + w - 2, y + h - 2, [1, 1, 1, 0.3], 'r', 6);
};
DISPLAYS.scribe.title = function (m) { var d = m.d; return 'SCRIBE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[68] || 0) * 12) : ''); };
