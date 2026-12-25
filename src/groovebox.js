// groovebox.js — the sequencer and screen shared by Fathom (FM, after the Elektron Digitone) and Brick (samples, after
// the Elektron Digitakt). A box has tracks, each with a sound (pages of eight parameters) and up to 64 steps in each of
// eight patterns. A step can hold a chord, a length, a condition, repeats, a nudge in time, and its own value for any
// sound parameter (a parameter lock).
'use strict';
const Groovebox = (() => {
  const E = Engine, { clamp } = DSP, F = HW.F;
  const PATS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const CONDS = ['100%', '75%', '50%', '25%', '1:2', '2:2', '1:3', '1:4', '3:4', '4:4', '1ST', 'NOT 1ST', 'PRE', 'NOT PRE', 'FILL', 'NOT FILL'];
  const CHORDS = { OFF: [0], '3RD': [0, 2], '5TH': [0, 4], TRIAD: [0, 2, 4], '7TH': [0, 2, 4, 6], SUS4: [0, 3, 4], ADD9: [0, 2, 4, 8], WIDE: [0, 4, 9] };
  const RETRIGS = [1, 2, 3, 4, 6, 8], ARPS = ['OFF', 'TRUE', 'UP', 'DOWN', 'CYCL'], ARPSPD = ['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32'], ARPLEN = [4, 2, 4 / 3, 1, 2 / 3, 0.5];
  // one parameter of a page. `n` is where its knob sits (0..1), and it is what the tracks and the locks store
  const P = (k, l, o = {}) => ({ k, l, min: 0, max: 1, def: 0, ...o });
  const valOf = (p, n) => p.steps ? Math.round(n * (p.steps.length - 1)) : p.curve === 'exp' ? p.min * Math.pow(p.max / p.min, n) : p.min + (p.max - p.min) * n;
  const normOf = (p, v) => p.steps ? Math.max(0, typeof v === 'number' && !p.steps.includes(v) ? v : p.steps.findIndex(s => String(s) === String(v))) / Math.max(1, p.steps.length - 1) : clamp(p.curve === 'exp' ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min));
  const show = (p, n) => { const v = valOf(p, n); return p.steps ? String(p.steps[v]) : p.fmt ? p.fmt(v) : String(Math.round(v * 127)); };
  const TRIG = [P('note', 'NOTE', { min: -7, max: 7, def: 0.5, bip: true, fmt: v => (v > 0 ? '+' : '') + Math.round(v) }), P('oct', 'OCT', { steps: [-3, -2, -1, 0, 1, 2], def: 0.6 }), P('len', 'LEN', { min: 0.1, max: 4, curve: 'exp', def: 0.62, fmt: v => '×' + v.toFixed(2) }), P('prob', 'PROB', { def: 1, fmt: F.pct }),
    P('arp', 'ARP', { steps: ARPS }), P('aspd', 'SPD', { steps: ARPSPD, def: 0.6 }), P('arng', 'RNG', { steps: [1, 2, 3], def: 0 }), P('vel', 'VELO', { def: 0.8 })];
  const STEP = [P('d', 'NOTE', { min: -7, max: 14, def: 1 / 3, bip: true, fmt: v => (v > 0 ? '+' : '') + Math.round(v) }), P('ch', 'CHRD', { steps: Object.keys(CHORDS) }), P('v', 'VELO', { def: 0.8 }), P('l', 'LEN', { steps: [0.5, 1, 2, 3, 4, 6, 8, 12, 16, 32], def: 1 / 9 }),
    P('c', 'COND', { steps: CONDS }), P('r', 'RTRG', { steps: RETRIGS }), P('mt', 'µTIM', { min: -0.5, max: 0.5, def: 0.5, bip: true, fmt: v => (v > 0 ? '+' : '') + Math.round(v * 48) + '/48' }), P('x', 'LOCKS', { steps: ['KEEP', 'CLEAR'] })];

  // cfg: { tracks, names, pages: [{ name, of: track => [params] }], play(track, { time, midi, vel, dur, locks, root }), live(track) }
  function make(m, cfg) {
    const pagesOf = t => cfg.pages.map(p => typeof p.of === 'function' ? p.of(m.tr[t]) : p.of);
    const all = t => [TRIG, ...pagesOf(t)].flat();
    const every = [TRIG, ...cfg.pages.flatMap(p => p.all || (Array.isArray(p.of) ? [p.of] : []))].flat(), byKey = {};
    for (const p of every) byKey[p.k] = p;
    m.box = { cfg, TRIG, STEP, byKey, pagesOf, valOf, normOf, show };
    m.tr = cfg.names.map(name => ({ name, mute: false, s: Object.fromEntries(every.map(p => [p.k, p.def])) }));
    const blank = () => cfg.names.map(() => ({ len: 16, steps: {} }));
    m.banks = PATS.map(blank); m.cur = 0; m.next = null; m.act = 0; m.pos = -1; m.bar0 = 0; m.fill = false; m.pre = cfg.names.map(() => true); m.hit = cfg.names.map(() => 0);
    m.val = (t, k, locks) => valOf(byKey[k], locks?.[k] ?? m.tr[t].s[k]);
    m.ch = (t, k) => { const p = byKey[k]; return p.steps[valOf(p, m.tr[t].s[k])]; };
    // the sound of a track, by real values or step names: sound(0, { algo: 3, freq: 900, type: 'LP' })
    m.sound = function (t, set) { for (const [k, v] of Object.entries(set)) if (byKey[k]) this.tr[t].s[k] = normOf(byKey[k], v); cfg.live(t); this.ui?.redraw?.(); };
    m.nudge = function (t, k, n) { this.tr[t].s[k] = clamp(n); cfg.live(t); this.ui?.redraw?.(); };
    // write a track's steps: { len, steps: { 0: { d: 0, l: 2, v: 0.8, c: '1:2', p: { freq: 800 } } } }; locks are given as real values
    m.write = function (pat, t, d) {
      const T = this.banks[pat][t]; if (d.len) T.len = clamp(Math.round(d.len), 1, 64);
      if (d.steps) { T.steps = {}; for (const [i, s] of Object.entries(d.steps)) if (+i < 64) { const q = { d: 0, v: 0.8, l: 1, ...s }; if (s.p) q.p = Object.fromEntries(Object.entries(s.p).filter(([k]) => byKey[k]).map(([k, v]) => [k, normOf(byKey[k], v)])); T.steps[i] = q; } }
      this.ui?.redraw?.();
    };
    m.has = i => m.banks[i].some(T => Object.keys(T.steps).length);
    m.queue = function (i) { if (!E.running || !this.has(this.cur)) { this.cur = i; this.next = null; this.bar0 = Math.max(0, this.pos); } else this.next = i === this.cur ? null : i; this.ui?.redraw?.(); };
    m.getData = () => JSON.parse(JSON.stringify({ tr: m.tr, banks: m.banks, act: m.act, cur: m.cur, ...(cfg.save?.() || {}) }));
    m.setData = d => {
      if (!d) return; if (d.tr) d.tr.forEach((t, i) => { if (m.tr[i]) { m.tr[i].mute = !!t.mute; Object.assign(m.tr[i].s, t.s); } });
      if (d.banks) m.banks = PATS.map((_, i) => blank().map((b, t) => ({ ...b, ...JSON.parse(JSON.stringify(d.banks[i]?.[t] || {})) })));
      m.act = clamp(d.act | 0, 0, cfg.names.length - 1); if (d.cur != null) { m.cur = d.cur; m.next = null; } cfg.load?.(d); m.tr.forEach((_, t) => cfg.live(t)); m.ui?.redraw?.();
    };
    const cond = (c, loop, t) => { switch (c) {
      case undefined: case '100%': return true; case '75%': return Math.random() < 0.75; case '50%': return Math.random() < 0.5; case '25%': return Math.random() < 0.25;
      case '1ST': return loop === 0; case 'NOT 1ST': return loop > 0; case 'PRE': return m.pre[t]; case 'NOT PRE': return !m.pre[t]; case 'FILL': return m.fill; case 'NOT FILL': return !m.fill;
      default: { const [a, b] = c.split(':').map(Number); return loop % b === a - 1; }
    } };
    // play a step of a track: chord, arpeggio and repeats
    const fire = (t, s, time, dur, step) => {
      const T = m.tr[t].s, lk = s.p, nudge = Math.round(m.val(t, 'note', lk)), vel = clamp((s.v ?? 0.8) * m.val(t, 'vel', lk) * 1.25), hold = (s.l ?? 1) * dur * m.val(t, 'len', lk) * 0.9;
      const oct = byKey.oct.steps[m.val(t, 'oct', lk)], base = d => cfg.pitched === false ? 60 + d + nudge : HW.pitchIn(m, d + nudge, oct, step) + Math.round(m.v('trans') || 0);
      const notes = (CHORDS[s.ch] || CHORDS.OFF).map(x => base(s.d + x)); E.at(time, () => { m.hit[t] = performance.now(); });
      const out = (tt, midi, v, d) => cfg.play(t, { time: tt, midi, vel: v, dur: Math.max(0.02, d), locks: lk, s });
      const arp = ARPS[m.val(t, 'arp', lk)], rep = s.r || 1;
      if (arp !== 'OFF') {
        const rng = m.val(t, 'arng', lk) + 1, gap = ARPLEN[m.val(t, 'aspd', lk)] * dur; let seq = []; for (let o = 0; o < rng; o++) seq.push(...(arp === 'TRUE' ? notes : [...notes].sort((a, b) => a - b)).map(n => n + 12 * o));
        if (arp === 'DOWN') seq.reverse(); if (arp === 'CYCL' && seq.length > 2) seq = [...seq, ...seq.slice(1, -1).reverse()];
        for (let k = 0; k * gap < (s.l ?? 1) * dur - 0.001 && k < 128; k++) out(time + k * gap, seq[k % seq.length], vel * (k % 4 ? 0.8 : 1), gap * 0.8 * Math.min(1.2, m.val(t, 'len', lk)));
      } else if (rep > 1) for (let k = 0; k < rep; k++) notes.forEach(n => out(time + k * dur / rep, n, vel * (1 - 0.45 * k / rep), dur / rep * 0.8));
      else notes.forEach(n => out(time, n, vel / Math.sqrt(1 + (notes.length - 1) * 0.4), hold));
    };
    m.advance = function (e) {
      const step = e.step ?? this.pos + 1, dur = e.dur || E.sixteenth();
      if (this.pos < 0 || step < this.bar0) this.bar0 = step - step % 16;
      this.pos = step;
      if (this.next != null && step % 16 === 0) { this.cur = this.next; this.next = null; this.bar0 = step; E.at(e.time, () => this.ui?.redraw?.()); }
      const P_ = this.banks[this.cur], n = step - this.bar0;
      P_.forEach((T, t) => {
        const i = n % T.len, s = T.steps[i]; if (!s) return;
        const ok = cond(s.c, Math.floor(n / T.len), t); this.pre[t] = ok;
        if (!ok || this.tr[t].mute || Math.random() >= this.val(t, 'prob', s.p)) return;
        fire(t, s, e.time + (s.mt || 0) * dur, dur, step);
      });
      E.at(e.time, () => { this.shown = n; });
    };
    m.inEvent('CLK', function (e) { this.advance(e); }, 'clock in: runs the sequencer');
    m.inEvent('RST', function () { this.pos = -1; }, 'back to step 1');
    return m;
  }

  // ---------- the panel ----------
  // a black screen with the pattern, the tempo, eight parameters with little dials, and a picture of the page; below it
  // the page buttons, the tracks and sixteen step keys
  function panel(m, box, look) {
    const el = HW.side(m, box, look.knobs, look.cols || 5);
    const B = m.box, h = UI.h, G = '#f4f1e6', D = '#f4f1e666', K = '#f4f1e62a', mono = s => `${s}px ${HW.FONT}`, U = m.gbv = m.gbv || { page: 1, bar: 0, edit: false, sel: null };
    let cell = [], held = null; const LW = 0.64;
    const pages = () => [{ name: 'TRIG', p: B.TRIG }, ...B.pagesOf(m.act).map((p, i) => ({ name: B.cfg.pages[i].name, p }))];
    const step = () => U.edit && U.sel != null ? m.banks[m.cur][m.act].steps[U.sel] : null;
    const cur = () => U.page === -1 ? { name: 'STEP ' + ((U.sel ?? 0) + 1), p: B.STEP } : pages()[Math.min(U.page, pages().length - 1)];
    const read = p => { const s = step(); if (U.page === -1) return s ? (p.k === 'x' ? 0 : B.normOf(p, s[p.k] ?? B.valOf(p, p.def))) : p.def; return s?.p?.[p.k] ?? m.tr[m.act].s[p.k]; };
    const put = (p, n) => {
      const s = step();
      if (U.page === -1) { if (!s) return; if (p.k === 'x') { if (n > 0.5) delete s.p; } else { const v = B.valOf(p, clamp(n)); s[p.k] = p.steps ? p.steps[v] : p.k === 'd' ? Math.round(v) : v; } paint(); return; }
      if (s) { (s.p = s.p || {})[p.k] = clamp(n); paint(); } else m.nudge(m.act, p.k, n);
    };
    const c = HW.screen(m, el, 176, (g, w) => {
      const pg = cur(), T = m.tr[m.act], lw = w * LW, cw = lw / 4, s = step();
      g.fillStyle = '#050505'; g.fillRect(0, 0, w, 176);
      g.fillStyle = G; g.fillRect(0, 0, w, 17); g.fillStyle = '#050505'; g.font = 'bold ' + mono(11); g.textBaseline = 'middle';
      g.fillText(`${'ABCDEFGH'[m.cur]}01`, 6, 9); g.font = mono(10); g.fillText(look.title(m), 38, 9);
      g.textAlign = 'right'; g.fillText(`${m.fill ? 'FILL  ' : ''}♩${E.bpm.toFixed(1)}`, w - 6, 9); g.textAlign = 'left';
      cell = [];
      pg.p.forEach((p, i) => {
        const x = (i % 4) * cw, y = 22 + Math.floor(i / 4) * 66, n = read(p), lock = s && U.page !== -1 && s.p?.[p.k] != null; cell.push({ x, y, w: cw, h: 64, p });
        if (lock || held === p) { g.fillStyle = lock ? '#f4f1e6' : '#f4f1e61c'; g.fillRect(x + 2, y, cw - 4, 63); }
        const ink = lock ? '#050505' : G, dim = lock ? '#05050555' : D, X = x + cw / 2, Y = y + 29, r = 12;
        g.textAlign = 'center'; g.font = mono(9); g.fillStyle = dim; g.fillText(p.l, X, y + 8);
        g.lineWidth = 2; g.strokeStyle = lock ? '#05050533' : K; g.beginPath(); g.arc(X, Y, r, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
        g.strokeStyle = ink; g.beginPath(); const a0 = p.bip ? Math.PI * 1.5 : Math.PI * 0.75, a1 = Math.PI * (0.75 + 1.5 * n); g.arc(X, Y, r, Math.min(a0, a1), Math.max(a0, a1) + 0.001); g.stroke();
        g.beginPath(); g.moveTo(X + Math.cos(a1) * 4, Y + Math.sin(a1) * 4); g.lineTo(X + Math.cos(a1) * (r - 1), Y + Math.sin(a1) * (r - 1)); g.stroke();
        g.fillStyle = ink; g.font = 'bold ' + mono(10); g.fillText(B.show(p, n), X, y + 54); g.textAlign = 'left';
      });
      g.fillStyle = K; g.fillRect(lw + 2, 22, 1, 128);
      g.save(); g.translate(lw + 8, 22); g.beginPath(); g.rect(0, 0, w - lw - 12, 128); g.clip(); look.picture(g, w - lw - 14, 128, pg.name, T, { ink: G, dim: D, faint: K, mono, get: k => B.valOf(B.byKey[k], s?.p?.[k] ?? T.s[k]), name: k => B.byKey[k].steps[B.valOf(B.byKey[k], s?.p?.[k] ?? T.s[k])] }); g.restore();
      // the bottom line: track, its level, the page name and dots
      g.fillStyle = G; g.fillRect(0, 155, 22, 21); g.fillStyle = '#050505'; g.font = 'bold ' + mono(12); g.textAlign = 'center'; g.fillText(String(m.act + 1), 11, 166); g.textAlign = 'left';
      g.fillStyle = G; g.font = mono(10); g.fillText(`${T.name}${T.mute ? ' (muted)' : ''} · ${pg.name}${s ? ' · LOCKING STEP ' + (U.sel + 1) : U.edit ? ' · pick a step' : ''}`, 28, 166);
      const lv = m.v('l' + (m.act + 1)); g.strokeStyle = D; g.lineWidth = 1; g.strokeRect(w - 76.5, 161.5, 70, 9); g.fillStyle = G; g.fillRect(w - 75, 163, 67 * lv, 6);
      paintPos();
    }, 20);
    c.title = 'Drag a dial up or down. Double-click puts it back. With a step selected (EDIT), dragging writes a lock for that step only.';
    HW.drag(c, (x, y) => { const q = cell.find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h); if (!q) return null; held = q.p; return { p: q.p, n: read(q.p) }; }, (T, dx, dy) => { const st = T.p.steps?.length; put(T.p, clamp(T.n - dy / (st ? Math.max(60, Math.min(150, st * 14)) : 150))); }, () => { held = null; });
    c.addEventListener('dblclick', e => { const r = c.getBoundingClientRect(), z = r.width / c.clientWidth || 1, x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z, q = cell.find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h); if (!q) return; const s = step(); if (s?.p?.[q.p.k] != null) { delete s.p[q.p.k]; paint(); } else put(q.p, q.p.def); });
    const btn = HW.button;
    const row = cls => { const r = h('div', 'gbrow ' + cls); el.append(r); return r; };
    const pr = row('gbpages'), pb = pages().map((p, i) => { const b = btn(p.name, `Show the ${p.name} page`, () => { U.page = i; paint(); }); pr.append(b); return b; });
    const eb = btn('EDIT', 'Edit steps: pick a step to change its note, condition and parameter locks', () => { U.edit = !U.edit; U.sel = null; if (!U.edit && U.page === -1) U.page = 1; paint(); }, 'gbmode'), sb = btn('STEP', 'The selected step: note, chord, length, condition, repeats, timing', () => { U.page = -1; paint(); }, 'gbmode'); pr.append(eb, sb);
    const tr = row('gbtracks'), tb = m.tr.map((T, i) => { const b = btn(look.track ? look.track(i) : 'T' + (i + 1), `${T.name}: click to select, click again (or right-click) to mute`, () => { if (m.act === i) T.mute = !T.mute; m.act = i; U.sel = null; if (U.page > B.cfg.pages.length) U.page = 1; paint(); }); b.oncontextmenu = e => { e.preventDefault(); T.mute = !T.mute; paint(); }; tr.append(b); return b; });
    const fb = btn('FILL', 'Hold for a fill: steps with the FILL condition play', () => {}, 'gbmode'); fb.onpointerdown = () => { m.fill = true; }; for (const k of ['pointerup', 'pointerleave', 'pointercancel']) fb.addEventListener(k, () => { m.fill = false; }); tr.append(fb);
    const st = row('gbsteps'), keys = Array.from({ length: 16 }, (_, i) => { const b = btn('', '', () => key(i), 'gbkey'); b.setAttribute('aria-label', 'Step ' + (i + 1)); st.append(b); return b; });
    const bt = row('gbbars'), bb = [0, 1, 2, 3].map(i => { const b = btn(`${i * 16 + 1}-${i * 16 + 16}`, `Steps ${i * 16 + 1} to ${i * 16 + 16}; right-click makes the track end here`, () => { U.bar = i; U.sel = null; paint(); }); b.oncontextmenu = e => { e.preventDefault(); m.banks[m.cur][m.act].len = (i + 1) * 16; paint(); }; bt.append(b); return b; });
    const ln = btn('', 'Length of this track in steps: click for longer, right-click for shorter', () => { const T = m.banks[m.cur][m.act]; T.len = T.len % 64 + 1; paint(); }, 'gblen'); ln.oncontextmenu = e => { e.preventDefault(); const T = m.banks[m.cur][m.act]; T.len = T.len > 1 ? T.len - 1 : 64; paint(); }; bt.append(ln);
    const clr = btn('CLEAR', 'Clear this track in this pattern', () => { m.banks[m.cur][m.act].steps = {}; U.sel = null; paint(); }); bt.append(clr);
    function key(i) {
      const T = m.banks[m.cur][m.act], n = U.bar * 16 + i;
      if (U.edit) { if (!T.steps[n]) T.steps[n] = { d: 0, v: 0.8, l: 1 }; U.sel = U.sel === n ? null : n; if (U.sel != null && U.page === -1) { /* stay on the step page */ } }
      else if (T.steps[n]) delete T.steps[n]; else { T.steps[n] = { d: 0, v: 0.8, l: 1 }; if (n >= T.len) T.len = (U.bar + 1) * 16; }
      paint();
    }
    function paint() {
      const T = m.banks[m.cur][m.act]; pb.forEach((b, i) => b.classList.toggle('on', U.page === i)); eb.classList.toggle('on', U.edit); sb.classList.toggle('on', U.page === -1); sb.disabled = !U.edit;
      tb.forEach((b, i) => { b.classList.toggle('on', m.act === i); b.classList.toggle('mute', m.tr[i].mute); });
      keys.forEach((b, i) => { const n = U.bar * 16 + i, s = T.steps[n]; b.className = 'gbb gbkey' + (s ? s.p && Object.keys(s.p).length ? ' lock' : ' trig' : '') + (U.sel === n && U.edit ? ' sel' : '') + (n >= T.len ? ' off' : '') + (i % 4 === 0 ? ' beat' : ''); });
      bb.forEach((b, i) => { b.classList.toggle('on', U.bar === i); b.classList.toggle('off', i * 16 >= T.len); }); ln.textContent = 'LEN ' + T.len; at = -1;
    }
    let at = -1;
    function paintPos() {
      const now = performance.now(); tb.forEach((b, i) => b.classList.toggle('hit', now - m.hit[i] < 110));
      const T = m.banks[m.cur][m.act], i = E.running && m.shown != null ? m.shown % T.len : -1; if (i === at) return; at = i;
      keys.forEach((b, k) => b.classList.toggle('now', U.bar * 16 + k === i));
    }
    // what the dial at x, y of the screen is, for the Help panel
    const helpAt = (x, y) => { const q = cell.find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h); return q && { page: cur().name, p: q.p, value: B.show(q.p, read(q.p)) }; };
    m.ui = Object.assign(m.ui || {}, { redraw: paint, helpAt, helpPage: n => pages().find(p => p.name === n)?.p }); paint();
  }
  // pictures the two boxes share: envelopes, the filter's shape, an LFO wave
  const pics = {
    env(g, w, H, o, a, d, s, r, title) { const T = a + d + r + 0.15, X = x => 4 + (w - 8) * x / T, Y = v => H - 26 - v * (H - 52); g.strokeStyle = o.ink; g.lineWidth = 1.6; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(a), Y(1)); for (let i = 1; i <= 16; i++) g.lineTo(X(a + d * i / 16), Y(s + (1 - s) * Math.exp(-4 * i / 16))); g.lineTo(X(a + d + 0.15), Y(s)); for (let i = 1; i <= 12; i++) g.lineTo(X(a + d + 0.15 + r * i / 12), Y(s * Math.exp(-4 * i / 12))); g.stroke(); g.fillStyle = o.dim; g.font = o.mono(9); g.fillText(title, 4, H - 10); },
    filter(g, w, H, o, type, f, q) { const X = hz => 4 + (w - 8) * Math.log(hz / 30) / Math.log(600); g.strokeStyle = o.ink; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i <= 60; i++) { const hz = 30 * Math.pow(600, i / 60), r = hz / f, den = Math.hypot(1 - r * r, r / q); const a = (type === 'HP' ? r * r : type === 'BP' ? r / q : 1) / den, v = clamp((20 * Math.log10(a + 1e-4) + 36) / 60), y = H - 26 - v * (H - 44); i ? g.lineTo(X(hz), y) : g.moveTo(X(hz), y); } g.stroke(); g.fillStyle = o.dim; g.font = o.mono(9); g.fillText(`${type} ${F.hz(f)}`, 4, H - 10); },
    lfo(g, w, H, o, wave, title) { const fn = { TRI: p => 1 - 4 * Math.abs(p - 0.5), SIN: p => Math.sin(p * 2 * Math.PI), SQR: p => p < 0.5 ? 1 : -1, SAW: p => 1 - 2 * p, RMP: p => 2 * p - 1, EXP: p => 2 * Math.exp(-4 * p) - 1, RND: p => Math.sin(Math.floor(p * 6) * 57.3 + 1) }[wave]; g.strokeStyle = o.ink; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i <= 90; i++) { const y = H / 2 - 8 - fn((i / 45) % 1) * 34; i ? g.lineTo(4 + (w - 8) * i / 90, y) : g.moveTo(4, y); } g.stroke(); g.fillStyle = o.dim; g.font = o.mono(9); g.fillText(title, 4, H - 10); }
  };
  return { make, panel, pics, P, CONDS, CHORDS, RETRIGS, ARPS, PATS };
})();
