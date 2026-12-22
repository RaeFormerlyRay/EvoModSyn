// brick.js — Brick, an eight-track sample drum machine inspired by the Elektron Digitakt (2017), one of the
// best-selling grooveboxes of its decade. Every track plays a sample from one of the sampled kits (or a slice of a
// break) through its own filter with an envelope, an amp page, an overdrive, an LFO and sends to a delay and a reverb.
// The sequencer and the screen are shared with Fathom (groovebox.js): 64 steps, parameter locks, conditions, repeats.
// There is no cowbell in it, and the closed hats are held back.
'use strict';
const Brick = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F, { P, pics } = Groovebox;
  const LANES = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CY'], SAMPS = [...LANES, 'BREAK'], KITS = Samples.KITS.map(k => k[0]), BREAKS = Samples.names(null, 'breaks');
  const TYPES = ['LP', 'BP', 'HP', 'EQ'], WAVES = ['SIN', 'TRI', 'SQR', 'SAW', 'RMP', 'EXP', 'RND'], SPDS = ['8 BAR', '4 BAR', '2 BAR', '1 BAR', '1/2', '1/4', '1/8', '1/16', '1/32'], SPDB = [32, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125], DESTS = ['OFF', 'TUNE', 'STRT', 'FREQ', 'RESO', 'VOL', 'PAN', 'DRV'];
  const st = (min, max) => ({ min, max, curve: 'exp', fmt: F.secs });
  const SRC = [P('tune', 'TUNE', { min: -24, max: 24, def: 0.5, bip: true, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) }), P('play', 'PLAY', { steps: ['FWD', 'REV'], def: 0 }), P('bitr', 'BITR', { def: 0 }), P('samp', 'SAMP', { steps: SAMPS, def: 0 }), P('strt', 'STRT', { def: 0, fmt: v => String(Math.round(v * 120)) }), P('slen', 'LEN', { min: 0.02, max: 1, def: 1, fmt: v => String(Math.round(v * 120)) }), P('slic', 'SLICE', { steps: Array.from({ length: 16 }, (_, i) => i + 1), def: 0 }), P('kit', 'KIT', { steps: ['ALL', ...KITS], def: 0 })];
  const FLTR = [P('fa', 'ATK', { ...st(0.001, 4), def: 0 }), P('fd', 'DEC', { ...st(0.01, 8), def: 0.45 }), P('fs', 'SUS', { def: 0 }), P('fr', 'REL', { ...st(0.01, 8), def: 0.4 }), P('freq', 'FREQ', { min: 40, max: 16000, curve: 'exp', def: 1, fmt: F.hz }), P('reso', 'RESO', { def: 0.1 }), P('type', 'TYPE', { steps: TYPES, def: 0 }), P('fenv', 'ENV', { min: -1, max: 1, def: 0.5, bip: true, fmt: v => String(Math.round(v * 63)) })];
  const AMP = [P('atk', 'ATK', { ...st(0.0005, 2), def: 0 }), P('hold', 'HOLD', { ...st(0.005, 4), def: 0.55 }), P('dec', 'DEC', { ...st(0.01, 8), def: 0.5 }), P('drv', 'OVER', { def: 0.05 }), P('sdel', 'DEL', { def: 0 }), P('srev', 'REV', { def: 0.06 }), P('pan', 'PAN', { min: -1, max: 1, def: 0.5, bip: true, fmt: v => Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'L' : 'R') + Math.round(Math.abs(v) * 63) }), P('vol', 'VOL', { def: 0.8 })];
  const LFO = [P('spd', 'SPD', { steps: SPDS, def: 0.4 }), P('fade', 'FADE', { def: 0 }), P('dst', 'DEST', { steps: DESTS, def: 0 }), P('wav', 'WAVE', { steps: WAVES, def: 0 }), P('phs', 'SPH', { def: 0 }), P('mod', 'MODE', { steps: ['FREE', 'TRIG', 'HOLD'], def: 0 }), P('dep', 'DEP', { min: -1, max: 1, def: 0.65, bip: true, fmt: v => String(Math.round(v * 63)) }), P('chk', 'CHOKE', { steps: ['OFF', '1', '2'], def: 0 })];
  const PAGES = [{ name: 'SRC', of: SRC }, { name: 'FLTR', of: FLTR }, { name: 'AMP', of: AMP }, { name: 'LFO', of: LFO }], KEYS = PAGES.flatMap(p => p.of);
  const DEF = Object.fromEntries(KEYS.map(p => [p.k, p.def]));

  function core(sr, L) {
    const S = { level: 0.6, comp: 0.3, cut: 0.5, dtime: 0.75, dfb: 0.4, rsize: 0.4, bpm: 120 }, B = {}, T = Array.from({ length: 8 }, () => ({ s: {}, lev: 0.7 }));
    const V = Array.from({ length: 12 }, () => ({ on: false, age: 0, ef: new L.Env(), am: new L.Env(), f: new L.SVF(), o: {} })), sp = new L.Space(); let age = 0, tk = 0, env = 0, free = 0;
    const wave = (w, p, r) => { p -= Math.floor(p); switch (w) { case 0: return L.sin(p); case 1: return L.tri((p + 0.25) % 1); case 2: return p < 0.5 ? 1 : -1; case 3: return 1 - 2 * p; case 4: return 2 * p - 1; case 5: return Math.exp(-5 * p); default: return r; } };
    function ctl(v) {
      const s = v.s, o = v.o; let tu = 0, fq = 0, rs = 0, vo = 1, pn = 0, dr = 0; v.t += 16 / sr;
      if (s.dst) { if (s.mod !== 2) v.lp += 16 / sr / (s.spd * 60 / S.bpm); if (Math.floor(v.lp * 4) !== v.lq) { v.lq = Math.floor(v.lp * 4); v.lr = L.noise(); } const x = wave(s.wav, v.lp, v.lr) * s.dep * (s.fade > 0.01 ? Math.min(1, v.t / (s.fade * 3)) : 1); if (s.dst === 1) tu = x * 12; else if (s.dst === 3) fq = x * 3; else if (s.dst === 4) rs = x * 0.6; else if (s.dst === 5) vo = Math.max(0, 1 + x); else if (s.dst === 6) pn = x; else if (s.dst === 7) dr = x; }
      o.inc = v.rate * Math.pow(2, (s.tune + tu) / 12); const f = s.freq * Math.pow(2, (S.cut - 0.5) * 6 + fq + s.fenv * v.ef.v * 6); o.by = s.type === 0 && f > 15000; v.f.set(Math.min(f, 16000), 0.6 + Math.pow(L.clamp(s.reso + rs), 2) * 8);
      const p = L.clamp(s.pan + pn, -1, 1); o.l = Math.cos((p + 1) * Math.PI / 4) * 1.3; o.r = Math.sin((p + 1) * Math.PI / 4) * 1.3; o.g = s.vol * s.vol * vo * T[v.k].lev * (0.3 + 0.7 * v.vel) * 1.5; o.d = L.clamp(s.drv + dr); o.bit = s.bitr > 0.02 ? Math.pow(2, 15 - s.bitr * 12) : 0; o.sr = s.bitr > 0.4 ? 1 + (s.bitr - 0.4) * 14 : 0;
    }
    return {
      data(d) { B[d.key] = d; }, idle: () => !V.some(v => v.on) && sp.sleep, msg: () => ({ gr: env }),
      set(o) { for (const k in o) { if (k === 'tr') { for (const q of o.tr) { T[q.k].s = q.s; for (const v of V) if (v.on && v.k === q.k) Object.setPrototypeOf(v.s, q.s); } } else if (/^l[1-8]$/.test(k)) T[+k[1] - 1].lev = o[k] * o[k] * 2; else S[k] = o[k]; } sp.set({ time: S.dtime * 60 / S.bpm, fb: S.dfb, size: S.rsize }); },
      on(e) {
        const t = T[e.k], s = Object.assign(Object.create(t.s), e.s || {}), b = B[e.b]; if (!b) return; for (const v of V) if (v.on && (v.k === e.k || (s.chk && v.s.chk === s.chk))) { v.am.st = 3; v.am.r = 1 - Math.exp(-1 / (0.004 * sr)); }
        const v = L.pick(V); v.s = s; v.k = e.k; v.on = true; v.age = ++age; v.vel = e.vel; v.b = b.d; v.t = 0; v.lr = L.noise(); v.lq = 0; v.lp = s.mod === 0 ? free / (s.spd * 60 / S.bpm) : s.phs; v.rate = b.sr / sr * (e.rate || 1) * Math.pow(2, (e.semi || 0) / 12);
        const a = e.a != null ? e.a * b.sr : 0, z = e.z != null ? e.z * b.sr : b.d.length, n = z - a, off = L.clamp(s.strt + (s.dst === 2 ? wave(s.wav, v.lp, v.lr) * s.dep : 0), 0, 0.97); v.p = s.play ? z - 2 - off * n : a + off * n; v.lo = a; v.hi = Math.min(z, v.p + (s.play ? 0 : s.slen * n)); v.lo2 = s.play ? Math.max(a, v.p - s.slen * n) : a; v.dir = s.play ? -1 : 1;
        v.am.on(s.atk, 0.01, 1, s.dec, s.atk + s.hold, true); v.ef.on(s.fa, s.fd, s.fs, s.fr, s.hold + s.dec, true); v.f.clear(); v.hold = 0; v.edge = 0; ctl(v);
      },
      render(oL, oR, a, b) {
        const lv = S.level * S.level * 1.7, th = 0.5 - S.comp * 0.42, ra = S.comp * 0.8, mk = 1 + S.comp * 0.9;
        for (let i = a; i < b; i++) {
          let l = 0, r = 0, d = 0, h = 0; const k = (tk = (tk + 1) & 15) === 0; free += 1 / sr;
          for (let n = 0; n < 12; n++) {
            const v = V[n]; if (!v.on) continue; const s = v.s, am = v.am.next(); v.ef.next(); if (!v.am.st) { v.on = false; continue; } if (k) ctl(v); const o = v.o, ix = Math.floor(v.p), fr = v.p - ix, left = v.dir > 0 ? v.hi - v.p : v.p - v.lo2; if (left <= 2) { v.on = false; continue; }
            let y = v.b[ix] + ((v.b[ix + 1] || 0) - v.b[ix]) * fr; if (left < 64) y *= left / 64; if (v.edge < 1) { v.edge += 0.03; y *= v.edge; } v.p += o.inc * v.dir;
            if (o.sr) { v.hold -= 1; if (v.hold <= 0) { v.hold += o.sr; v.hy = y; } y = v.hy; } if (o.bit) y = Math.round(y * o.bit) / o.bit;
            if (!o.by) { const lp = v.f.run(y); y = s.type === 0 ? lp : s.type === 1 ? v.f.bp * v.f.k * 1.4 : s.type === 2 ? v.f.hp : y + v.f.bp * v.f.k * 1.2; } if (o.d > 0.01) y = L.tanh(y * (1 + o.d * 8)) * (1 - o.d * 0.45);
            y *= am * o.g; l += y * o.l; r += y * o.r; d += y * s.sdel; h += y * s.srev;
          }
          sp.run(0, d * 0.7, h * 0.7); l += sp.L; r += sp.R; const pk = Math.max(Math.abs(l), Math.abs(r)); env += (pk - env) * (pk > env ? 0.004 : 0.00025); const g = env > th && ra ? Math.pow(th / env, ra) * mk : mk; oL[i] = L.tanh(l * g) * lv; oR[i] = L.tanh(r * g) * lv;
        }
      }
    };
  }

  const NAMES = ['KICK', 'SNARE', 'CLAP', 'HAT', 'OPEN', 'TOM', 'RIM', 'BREAK'], PICK = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'RS', 'BREAK'];
  const START = [{ vol: 0.92, srev: 0, drv: 0.12 }, { vol: 0.8, srev: 0.12 }, { vol: 0.68, srev: 0.2, pan: 0.1 }, { vol: 0.5, chk: '1', freq: 9000, pan: -0.15 }, { vol: 0.5, chk: '1', freq: 9000, pan: -0.15 }, { vol: 0.72, sdel: 0.1, srev: 0.15, pan: 0.25 }, { vol: 0.6, sdel: 0.15, srev: 0.15, pan: -0.3 }, { vol: 0.6, freq: 5000, srev: 0.05 }];
  function BrickBox(id) {
    const m = new M(id, { name: 'Brick', sub: 'eight-track sample drum machine', width: 900, stripe: '#d9d2c0', family: 'drums' });
    const h = HW.host(m, 'brick', core), sent = new Set();
    const num = (t, lk) => { const B = m.box, o = {}; for (const p of KEYS) { const n = lk ? lk[p.k] : m.tr[t].s[p.k]; if (n == null) continue; const v = B.valOf(p, n); o[p.k] = p.k === 'spd' ? SPDB[v] : v; } return o; };
    const need = (key, buf) => { if (sent.has(key)) return; sent.add(key); const d = new Float32Array(buf.getChannelData(0)); h.data({ key, d, sr: buf.sampleRate }); };
    // find the sample a track points at: a drum of a kit, or a slice of the break (fitted to the tempo)
    m.find = (t, lk, step) => {
      const s = m.box.cfg.keys && SAMPS[m.val(t, 'samp', lk)];
      if (s === 'BREAK') { const n = m.params.brk.choice, b = Samples.get(n); if (!b) { Samples.load(n); return null; } need(n, b.zones[0].buf); const i = m.val(t, 'slic', lk) % b.slices.length; return { b: n, a: b.slices[i], z: b.ends[i], rate: b.bpm ? clamp(E.bpm / b.bpm, 0.5, 2) : 1, buf: b.zones[0].buf }; }
      const own = m.val(t, 'kit', lk), kit = own ? KITS[own - 1] : m.params.kit.choice, b = Samples.get(kit); if (!b) { Samples.load(kit); return null; }
      const z = b.lanes[s] || b.lanes.SD; if (!z?.length) return null; const i = 0, key = `${kit}/${s}/${i}`; need(key, z[i]); return { b: key, buf: z[i] };
    };
    m.playTrack = (t, e, lk) => { const f = m.find(t, lk); if (!f) return; const { buf, ...w } = f; h.ev({ t: e.time, k: t, vel: e.vel ?? 0.8, semi: e.semi || 0, s: lk ? num(t, lk) : null, ...w }); };
    Groovebox.make(m, {
      names: NAMES, pages: PAGES, keys: KEYS, pitched: false,
      live: t => { (m._live = m._live || new Set()).add(t); if (m._live.size === 1) queueMicrotask(() => { const s = [...m._live]; m._live.clear(); h.send({ tr: s.map(k => ({ k, s: num(k) })) }); }); },
      play: (t, n) => { m.playTrack(t, { ...n, semi: n.midi - 60 }, n.locks); m.emit('HITS', { kind: 'trig', time: n.time, vel: n.vel, inst: PICK[t] === 'BREAK' ? 'SD' : PICK[t] }); }
    });
    const load = () => { Samples.load(m.params.kit.choice); if (m.params.brk) Samples.load(m.params.brk.choice); };
    m.p('kit', { label: 'Kit', steps: KITS, def: Math.max(0, KITS.indexOf('BOOMBAP')) / (KITS.length - 1), apply: load });
    m.p('brk', { label: 'Break', steps: BREAKS, def: 0, apply: load });
    m.p('pat', { label: 'Pattern', steps: Groovebox.PATS, def: 0, apply: v => m.queue(v) });
    for (let i = 1; i <= 8; i++) HW.knob(m, h, 'l' + i, NAMES[i - 1], { def: 0.7, fmt: F.pct, small: true });
    HW.knob(m, h, 'cut', 'Filter', { def: 0.5, fmt: v => F.bip(v * 2 - 1) }); HW.knob(m, h, 'comp', 'Compress', { def: 0.3, fmt: F.pct }); const DT = [['1/16', 0.25], ['1/8', 0.5], ['1/8.', 0.75], ['1/4', 1], ['1/4.', 1.5]]; m.p('dtime', { label: 'Delay', steps: DT.map(d => d[0]), def: 0.5, apply: v => h.send({ dtime: DT[v][1] }) });
    HW.knob(m, h, 'dfb', 'Feedback', { max: 0.85, def: 0.4, fmt: F.pct }); HW.knob(m, h, 'rsize', 'Reverb', { def: 0.35, fmt: F.pct }); HW.knob(m, h, 'level', 'Level', { def: 0.7, fmt: F.pct });
    START.forEach((s, i) => m.sound(i, { samp: PICK[i], ...s }));
    const laneOf = x => Math.max(0, PICK.indexOf(x === 'HT' ? 'LT' : x === 'CY' ? 'OH' : x));
    m.inEvent('TRIG', function (e) { const t = e.inst ? laneOf(e.inst) : this.act; if (e.inst === 'CB' || this.tr[t].mute) return; this.playTrack(t, e); m.hit[t] = performance.now(); }, 'plays the selected track, or the drum a rhythm module names');
    m.inEvent('NOTE', function (e) { if (this.tr[this.act].mute) return; this.playTrack(this.act, { ...e, semi: e.kind === 'note' ? e.midi - 60 : 0 }); m.hit[this.act] = performance.now(); }, 'plays the selected track in tune (C3 is its own pitch)');
    m.outAudio('OUT', h.out, 'all eight tracks with their delay and reverb'); m.outEvent('HITS', 'every hit as a trigger that names its drum');
    // a short starter groove, so it plays as soon as a clock is plugged in (CLEAR wipes a track)
    const beat = (t, at, v = 0.75, more = {}) => m.write(0, t, { len: 16, steps: Object.fromEntries(at.map(i => [i, { v }]).concat(Object.entries(more))) });
    beat(0, [0, 7, 10], 0.85, { 15: { v: 0.5, c: '2:2' } }); beat(1, [4, 12], 0.85, { 14: { v: 0.4, r: 2, c: '1:4' } }); beat(3, [0, 2, 4, 6, 8, 10, 12, 14], 0.5); beat(6, [3, 11], 0.5, { 9: { v: 0.4, c: '50%' } });
    m.layout = [{ custom: 'brick' }];
    return m;
  }
  const peaks = new WeakMap(); // the outline of a sample for the screen, worked out once
  const outline = buf => { if (peaks.has(buf)) return peaks.get(buf); const d = buf.getChannelData(0), n = 160, o = new Float32Array(n), w = Math.floor(d.length / n) || 1; for (let i = 0; i < n; i++) { let p = 0; for (let k = i * w; k < (i + 1) * w; k += 3) p = Math.max(p, Math.abs(d[k] || 0)); o[i] = p; } peaks.set(buf, o); return o; };
  UI.customs.brick = (m, el) => Groovebox.panel(m, el, {
    knobs: ['kit', 'brk', 'pat', 'level', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'cut', 'comp', 'dtime', 'dfb', 'rsize'], cols: 5,
    title: m => `${m.params.kit.choice} KIT`, track: i => NAMES[i],
    picture(g, w, H, page, T, o) {
      if (page === 'FLTR') return pics.filter(g, w, H, o, o.name('type') === 'EQ' ? 'BP' : o.name('type'), o.get('freq'), 0.7 + o.get('reso') * 5);
      if (page === 'AMP') return pics.env(g, w, H, o, o.get('atk'), Math.min(1.2, o.get('hold')), 0.98, Math.min(1.5, o.get('dec')), 'AMP');
      if (page === 'LFO') return pics.lfo(g, w, H, o, o.name('wav'), `${o.name('spd')} → ${o.name('dst')}`);
      const f = m.find(m.act, null); g.fillStyle = o.dim; g.font = o.mono(9); g.fillText(f ? `${o.name('samp')}${o.name('samp') === 'BREAK' ? ' ' + o.name('slic') : ''} · ${f.buf.duration.toFixed(2)}s` : 'LOADING', 2, H - 10); if (!f) return;
      const pk = outline(f.buf), D = f.buf.duration, a = (f.a || 0) / D, z = (f.z || D) / D, sa = a + (z - a) * o.get('strt'), sz = Math.min(z, sa + (z - a) * o.get('slen')); for (let i = 0; i < 160; i++) { const x = i / 160, v = pk[i] * 46; g.fillStyle = x >= sa && x <= sz ? o.ink : o.faint; g.fillRect(2 + x * (w - 4), H / 2 - 8 - v, Math.max(1, (w - 4) / 200), v * 2 + 1); }
    }
  });
  Mods.TYPES.Brick = { label: 'Brick sample drum machine', desc: 'eight-track sample drum machine with its own 64-step sequencer and screen (after the Elektron Digitakt): KICK SNARE CLAP HAT OPEN TOM RIM and a sliced BREAK, each with tune, filter, envelope, overdrive, LFO, delay and reverb sends; Kit, Break, Pattern A-H, a level per track, Filter, Compress, Delay/Feedback, Reverb; steps have parameter locks and conditions; CLK runs it, TRIG and NOTE play it, OUT, HITS', prefix: 'brick', make: id => BrickBox(id) };
  return { BrickBox, core, NAMES };
})();
