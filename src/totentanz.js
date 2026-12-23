// totentanz.js — Totentanz, a riot machine for the Maelstrom club of the same name in Cyberpunk 2077: a loud, dark room
// at the top of an unfinished hotel in Watson, known for "neo-death metal" and for calling any night with fewer than a
// dozen bodies boring. The name is the old German word for the dance of death, so the panel is one: four skeletons with
// red optics, and each of them is a part.
//  * KICK, a piledriver with a rumble that rolls under it    * RIFF, a down-tuned guitar stack, palm-muted or left open
//  * SCRAP, sheet metal hit with noise, short on purpose (it must never ring like a bell)   * THROAT, a cyberware growl
// All four go through the club: the PA (overdrive), the Cab (what the speakers let through) and the Concrete (the room).
// Anything patched into IN is played over the same PA and ducks under the same kick. Riot raises the drive, throws in
// extra hits and speeds up the body count; BODY fires a trigger at every dozen. Short pulls the power: the last eighth
// note loops and sags until it comes back. Everything here is written from scratch: no sound or picture from the game.
'use strict';
const Totentanz = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F;
  const LANES = ['KICK', 'RIFF', 'SCRAP', 'THROAT']; // also the order in which Dancers lets them onto the floor
  // x is a normal hit, X a hard one; on RIFF x is a palm-muted chug and X rings open, on THROAT x barks and X holds
  const GROOVES = {
    PIT: { KICK: 'X...x...X...x...', RIFF: 'x.xX..x.x.xX.xx.', SCRAP: '....X.......X..x', THROAT: '......x.......X.', deg: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 1, 0] },
    MARCH: { KICK: 'X.....x.X.......', RIFF: 'X...xx..X...xx.x', SCRAP: '....X.......X...', THROAT: 'X...........x...', deg: [0, 0, 0, 0, 0, 0, 0, 0, -2, 0, 0, 0, 0, 0, 0, 1] },
    CRAWL: { KICK: 'X.........x.....', RIFF: 'X.......X.....x.', SCRAP: '........X.......', THROAT: '....X...........', deg: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, -1, 0] },
    BLAST: { KICK: 'X.x.X.x.X.x.X.x.', RIFF: 'xxx.xxx.xxx.X...', SCRAP: '..x...X...x...X.', THROAT: '............X...', deg: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 4, 0, 0, 0] },
    MACHINE: { KICK: 'X..x..x.X..x..x.', RIFF: 'x..x..x..x..x.X.', SCRAP: '....x.......X...', THROAT: '..........x.....', deg: [0, 0, 0, 0, 0, 0, 3, 0, 0, 1, 0, 0, 0, 0, -2, 0] }
  };

  function core(sr, L) {
    const S = { kt: 48, kd: 0.35, rum: 0.4, st: 700, sd: 0.14, gain: 0.6, palm: 0.5, chord: 1, vow: 0.3, grl: 0.5, size: 0.5, pa: 0.4, cab: 3600, conc: 0.25, duck: 0.6, riot: 0.2, short: 0, level: 0.6, bpm: 120 };
    const sp = new L.Space(), roll = new L.Delay(1.2), rl = new L.SVF(), nf = new L.SVF(), mf = new L.SVF(), gh = new L.SVF(), gl = new L.SVF(), gb = new L.SVF(), cl = new L.SVF(), cr = new L.SVF(), F1 = new L.SVF(), F2 = new L.SVF(), F3 = new L.SVF(), VOW = [[620, 1000, 2300], [430, 780, 2250], [330, 640, 2100], [520, 1500, 2350], [300, 1850, 2500]];
    const N = 1 << Math.ceil(Math.log2(sr * 3)), bl = new Float32Array(N), br = new Float32Array(N), K = { on: 0, p: 0, a: 0, b: 0, t: 0, v: 1 }, X = { a: 0, p: [0, 0.3, 0.6], v: 1, j: 0 }, R = { env: new L.Env(), f: 41, pf: 0, p: new Float64Array(6), pm: 0, v: 1 }, T = { env: new L.Env(), f: 55, p: 0, q: 0, v: 1, age: 0, j: 0, w: 0 };
    let w = 0, k = 0, dcl = 0, dcr = 0, sh = 0, pos = 0, len = 1, start = 0, rate = 1, duck = 0, il = 0, lev = [0, 0, 0, 0], sleep = 0;
    const SPREAD = [0.997, 1.0035], CH = [[0], [0, 7], [0, 7, 12], [0, 5]];
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 0.2, fb: 0, size: 0.38, damp: 0.6 }); nf.set(S.st * 1.7, 1.1); mf.set(S.st, 1.3); cl.set(S.cab, 0.8); cr.set(S.cab, 0.8); gh.set(85, 0.7); gb.set(120, 1.1); rl.set(95, 0.8); },
      msg: () => ({ lev: lev.map(x => +x.toFixed(3)), sh }),
      idle: () => sleep > sr,
      on(e) {
        const v = e.vel;
        if (e.k === 0) { K.on = 1; K.a = 1; K.b = 1; K.t = 0; K.p = 0; K.v = v; }
        else if (e.k === 1) { R.f = L.mtof(e.midi); R.pm = e.mute ? 1 : 0; R.v = v; R.pf = 1; R.env.on(0.002, e.mute ? 0.09 + (1 - S.palm) * 0.12 : 1.4, e.mute ? 0.12 : 0.75, 0.05, e.dur, false); }
        else if (e.k === 2) { X.a = 1; X.v = v; }
        else { T.f = L.mtof(e.midi); T.v = v; T.age = 0; T.w = L.rnd() * 0.25 * S.riot; T.env.on(0.012, 0.3, 0.8, 0.09, e.dur, false); }
      },
      render(oL, oR, a, b, iL, iR) {
        const kb = Math.exp(-1 / (0.022 * sr)), ka = Math.exp(-1 / (S.kd * sr / 2.6)), xa = Math.exp(-1 / (S.sd * sr / 3)), ch = CH[S.chord], six = Math.min(1.1, 15 / S.bpm) * sr, pa = 1 + (S.pa + S.riot * 0.25) * (S.pa + S.riot * 0.25) * 9, mk = 1 / Math.pow(pa, 0.62), lv = S.level * S.level * 1.5, gd = 2 + S.gain * S.gain * 45, gm = 0.55 / Math.pow(gd, 0.12);
        for (let i = a; i < b; i++) {
          const ctl = (k = (k + 1) & 15) === 0;
          // kick: a sine that falls hard onto its note, overdriven
          let kick = 0; if (K.on) { K.a *= ka; K.b *= kb; K.t++; K.p += S.kt * (1 + 5.5 * K.b) / sr; if (K.p >= 1) K.p -= 1; kick = L.tanh(L.sin(K.p) * (2.2 + 2.4 * K.v) * K.a + (K.t < 90 ? L.noise() * 0.5 * (1 - K.t / 90) : 0)) * Math.min(1, K.t / 24) * Math.min(1, K.a * 4) * (0.55 + 0.45 * K.v); if (K.a < 0.0006) K.on = 0; }
          duck += ((K.on ? K.a : 0) - duck) * 0.01; const under = 1 - S.duck * Math.min(1, duck * 1.5);
          // the rumble: the kick again and again a sixteenth later, dark, and out of the way when the next one lands
          const tail = rl.run(roll.get(six)); roll.put(L.tanh(kick * 0.8 + tail * 0.78)); const rum = L.tanh(tail * 2.6) * S.rum * (1 - 0.85 * Math.min(1, duck * 1.4));
          // scrap: three squares that noise shakes out of tune, so the plate clanks and never sings
          let scrap = 0; if (X.a > 0.0004) { X.a *= xa; const n = L.noise(); X.j += (n - X.j) * 0.25; let y = 0; for (let j = 0; j < 3; j++) { X.p[j] += S.st * [0.41, 0.67, 1.13][j] * (1 + X.j * 0.9 + X.a * 0.35) / sr; if (X.p[j] >= 1) X.p[j] -= 1; y += X.p[j] < 0.5 ? 1 : -1; } mf.run(y * 0.4 + n * 0.5); nf.run(n * X.a); scrap = L.tanh((mf.bp * 1.5 + nf.bp * 0.8) * X.a * X.a * 2.6) * (0.4 + 0.5 * X.v); }
          // riff: two detuned saws a string, tightened, slammed into a gain stage, then darkened by the palm
          let riff = 0; const re = R.env.next(); if (re > 0) {
            R.pf *= 0.9992; let y = 0; for (let c = 0; c < ch.length; c++) { const f = R.f * Math.pow(2, ch[c] / 12) * (1 + R.pf * 0.012) / sr; for (let u = 0; u < 2; u++) { const z = c * 2 + u, d = f * SPREAD[u]; R.p[z] += d; if (R.p[z] >= 1) R.p[z] -= 1; y += L.saw(R.p[z], d); } }
            if (ctl) gl.set(R.pm ? 650 + (1 - S.palm) * 2200 + R.pf * 2400 : 2900 + S.gain * 1800, 0.9);
            gh.run(y / (ch.length * 1.6)); const g = L.tanh(L.tanh(gh.hp * gd * (0.3 + 0.7 * re)) * 1.5 + 0.12) - 0.119; gb.run(g); riff = (gl.run(g) + gb.bp * 0.45) * re * gm * (0.55 + 0.45 * R.v);
          }
          // throat: a pulse with a second one an octave under it, through three formants that move while it growls
          let thr = 0; const te = T.env.next(); if (te > 0) {
            T.age += 1 / sr; if (ctl) { T.j += (L.noise() - T.j) * 0.12; const q = L.clamp(S.vow + T.w + 0.28 * L.sin(T.age * 1.7) * S.grl) * 3.999, n = q | 0, m = q - n, sz = 1.25 - S.size * 0.55; const z = h => (VOW[n][h] + (VOW[n + 1][h] - VOW[n][h]) * m) * sz; F1.set(z(0), 5); F2.set(z(1), 6); F3.set(z(2), 6); }
            const d = T.f * (1 + T.j * 0.12 * S.grl + 0.06 * (1 - te)) / sr; T.p += d; if (T.p >= 1) T.p -= 1; T.q += d / 2; if (T.q >= 1) T.q -= 1;
            const y = (L.saw(T.p, d) + L.sqr(T.q, d / 2, 0.3) * S.grl) * (1 - S.grl * 0.55 * (0.5 + 0.5 * L.sin(T.q))) + L.noise() * (0.12 + 0.3 * S.grl); F1.run(y); F2.run(y); F3.run(y);
            thr = L.tanh((F1.bp * 0.42 + F2.bp * 0.34 + F3.bp * 0.13) * (1.4 + S.grl * 2.6)) * te * 0.62 * (0.55 + 0.45 * T.v);
          }
          // the club: PA, cabinet, room
          const mid = kick * 0.95 + rum * 0.8 + (scrap * 0.62 + riff * 0.6 + thr * 0.72) * under, wide = (riff * 0.16 - scrap * 0.12) * under;
          let l = cl.run(L.tanh((mid + wide + iL[i] * under) * pa) * mk), r = cr.run(L.tanh((mid - wide + iR[i] * under) * pa) * mk);
          sp.run(0, 0, ((l + r) * 0.5 - rum * 0.4) * S.conc * 0.9); l += sp.L; r += sp.R;
          // Short: the last eighth note loops and sags like a rig losing its power
          bl[w] = l; br[w] = r; w = (w + 1) & (N - 1);
          if (S.short && !start) { start = 1; len = Math.max(400, Math.min(N / 2, Math.round(30 / S.bpm * sr))); pos = 0; rate = 1; il = w - len + N; }
          if (!S.short && start && sh < 0.002) start = 0;
          sh += ((S.short ? 1 : 0) - sh) * 0.003;
          if (start) { const u = il + pos, z = Math.floor(u), f = u - z, e = Math.min(1, pos / 90, (len - pos) / 90), c = z & (N - 1), n = (z + 1) & (N - 1), sag = 0.6 + 0.4 * rate; const gl_ = (bl[c] + (bl[n] - bl[c]) * f) * e * sag, gr_ = (br[c] + (br[n] - br[c]) * f) * e * sag; l += (gl_ - l) * sh; r += (gr_ - r) * sh; rate += (0.45 - rate) * 0.000012; pos += rate; if (pos >= len) pos -= len; }
          dcl += (l - dcl) * 0.0015; dcr += (r - dcr) * 0.0015; oL[i] = L.tanh((l - dcl) * 1.1) * lv; oR[i] = L.tanh((r - dcr) * 1.1) * lv;
          if (ctl) { lev[0] = Math.max(K.on ? K.a : 0, lev[0] * 0.99); lev[1] = Math.max(re, lev[1] * 0.99); lev[2] = Math.max(X.a, lev[2] * 0.99); lev[3] = Math.max(te, lev[3] * 0.99); }
        }
      }
    };
  }

  function TotentanzMod(id) {
    const m = new M(id, { name: 'Totentanz', sub: 'riot machine · neo-death metal', width: 800, stripe: '#e0201c', family: 'voice' }), h = HW.host(m, 'totentanz', core, { input: true }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    m.lines = {}; m.deg = Array(16).fill(0); m.out4 = [false, false, false, false]; m.bodies = 0; m.at = -1; m.cnt = -1; m.hits = [0, 0, 0, 0]; m.flips = [0, 0, 0, 0];
    const tidy = s => (String(s).replace(/[^xX.]/g, '.') + '.'.repeat(16)).slice(0, 16);
    let loading = false;
    const own = () => { if (!loading && m.params.groove.choice !== 'OWN') { loading = true; m.params.groove.setNorm(1); loading = false; } };
    const lay = g => { for (const l of LANES) m.lines[l] = GROOVES[g][l]; m.deg = [...GROOVES[g].deg]; }; lay('PIT');
    // write('RIFF', 'x.xX....', [16 scale degrees]): one part's sixteen steps. dance('KICK', false) sends a part off the floor
    m.write = (lane, line, deg) => { const l = LANES[lane] || String(lane).toUpperCase(); if (!LANES.includes(l)) return; m.lines[l] = tidy(line); if (l === 'RIFF' && Array.isArray(deg)) m.deg = Array.from({ length: 16 }, (_, i) => clamp(Math.round(+deg[i] || 0), -7, 7)); own(); };
    m.dance = (lane, on) => { const i = LANES[lane] ? +lane : LANES.indexOf(String(lane).toUpperCase()); if (i >= 0) m.out4[i] = !on; };
    // what is wrong with an instruction, in words, or null (manual.js asks before the performer's hands try it)
    m.refuse = (call, [lane, x]) => !['write', 'dance'].includes(call) ? `${id} cannot be told to "${call}" (write, dance)` : !LANES[lane] && !LANES.includes(String(lane).toUpperCase()) ? `${id} has no part ${lane} (${LANES.join(', ')})` : call === 'write' && !/^[xX.]{16}$/.test(x) ? `${id}: a line is 16 characters of x, X and .` : null;
    m.getData = () => ({ lines: { ...m.lines }, deg: [...m.deg], out: [...m.out4] });
    m.setData = d => { if (!d) return; for (const l of LANES) if (d.lines?.[l]) m.lines[l] = tidy(d.lines[l]); if (Array.isArray(d.deg)) m.deg = Array.from({ length: 16 }, (_, i) => +d.deg[i] || 0); if (Array.isArray(d.out)) m.out4 = LANES.map((_, i) => !!d.out[i]); };

    const hz = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.hz }), sec = (min, max, def) => ({ min, max, curve: 'exp', def, fmt: F.secs }), pc = (def, o) => ({ def, fmt: F.pct, ...o });
    k('kt', 'Kick tune', hz(32, 80, 0.42)); k('kd', 'Kick decay', sec(0.12, 1.1, 0.5)); k('rum', 'Rumble', pc(0.4));
    k('st', 'Scrap tune', hz(220, 1500, 0.5)); k('sd', 'Scrap decay', sec(0.04, 0.4, 0.55)); k('riot', 'Riot', pc(0.25));
    k('gain', 'Gain', pc(0.6)); k('palm', 'Palm mute', pc(0.55)); k('chord', 'Strings', { steps: ['ROOT', 'POWER', 'STACK', 'FOURTH'], def: 1 / 3 });
    k('vow', 'Throat', pc(0.3)); k('grl', 'Growl', pc(0.55)); k('size', 'Neck', pc(0.55, { fmt: v => v < 0.33 ? 'THIN' : v > 0.75 ? 'HUGE' : F.pct(v) }));
    k('pa', 'PA', pc(0.4)); k('cab', 'Cab', hz(900, 6500, 0.68)); k('conc', 'Concrete', pc(0.28)); k('duck', 'Duck', pc(0.6));
    k('short', 'Short', { steps: ['OFF', 'SHORT'] });
    m.p('groove', { label: 'Groove', steps: [...Object.keys(GROOVES), 'OWN'], def: 0, apply: v => { const g = Object.keys(GROOVES)[v]; if (g && !loading) lay(g); } });
    m.p('danc', { label: 'Dancers', steps: [1, 2, 3, 4], def: 1 }); HW.keyKnobs(m); k('level', 'Level', pc(0.62));

    m.playing = i => i < m.params.danc.choice && !m.out4[i];
    const flash = (i, t) => E.at(t, () => { m.hits[i] = performance.now(); m.flips[i]++; });
    // the lowest string is an E, whatever the key: the root is found on it or just above
    const low = () => 28 + (m.v('root') + 8) % 12;
    const note = (deg, pos) => { const ch = m.params.follow.choice === 'ON' && E.harmony.length ? E.chordAt(Math.max(0, pos)) : 0; let s = DSP.degreeToSemi(m.params.scale.choice, ch); if (s > 6) s -= 12; const n = low() + s + DSP.degreeToSemi(m.params.scale.choice, deg); return n < 26 ? n + 12 : n; };
    const kick = (t, vel) => {
      h.ev({ t, k: 0, vel }); flash(0, t); m.emit('KICK', { kind: 'trig', time: t, vel });
      if (vel > 0.85 && Math.random() < 0.12 + m.v('riot') * 0.6) { const n = ++m.bodies; E.at(t, () => { m.shown = n; if (n % 12 === 0) m.dozen = performance.now(); }); if (n % 12 === 0) m.emit('BODY', { kind: 'trig', time: t, vel: 1 }); }
    };
    m.inEvent('CLK', function (e) {
      const n = e.step ?? ++this.cnt, i = ((n % 16) + 16) % 16, six = e.dur || E.sixteenth(), riot = this.v('riot'), at = l => this.lines[l][i], on = LANES.map((_, j) => this.playing(j)); E.at(e.time, () => { this.at = i; });
      const until = l => { let c = 1; while (c < 16 && this.lines[l][(i + c) % 16] === '.') c++; return c; };
      if (on[0] && at('KICK') !== '.') kick(e.time, at('KICK') === 'X' ? 1 : 0.75);
      if (on[1] && !E.findCable(this.id, 'NOTE') && at('RIFF') !== '.') { const open = at('RIFF') === 'X'; h.ev({ t: e.time, k: 1, midi: note(this.deg[i], n), mute: !open, vel: open ? 1 : 0.75, dur: open ? Math.min(8, until('RIFF')) * six * 0.95 : six * 0.8 }); flash(1, e.time); }
      // Riot throws extra scrap onto empty off-beat eighths: never closer together than that, so it cannot turn into a roll
      const extra = i % 4 === 2 && at('SCRAP') === '.' && Math.random() < riot * 0.4;
      if (on[2] && (at('SCRAP') !== '.' || extra)) { h.ev({ t: e.time, k: 2, vel: extra ? 0.45 : at('SCRAP') === 'X' ? 1 : 0.65 }); flash(2, e.time); }
      if (on[3] && at('THROAT') !== '.') { const held = at('THROAT') === 'X'; h.ev({ t: e.time, k: 3, midi: note(0, n) + 12 + (Math.random() < riot * 0.3 ? 5 : 0), vel: held ? 1 : 0.8, dur: held ? Math.min(6, until('THROAT')) * six * 0.9 : six * 1.3 }); flash(3, e.time); }
    }, 'clock in: runs the four dancers');
    m.inEvent('NOTE', function (e) { if (e.kind !== 'note') return; let n = e.midi; while (n > 52) n -= 12; while (n < 26) n += 12; const v = e.vel ?? 0.8; h.ev({ t: e.time, k: 1, midi: n, mute: v < 0.85 && (e.dur || 0.2) < 0.22, vel: v, dur: e.dur || 0.2 }); flash(1, e.time); }, 'plays the riff from outside instead of its own steps (short notes are palm-muted)');
    m.inEvent('TRIG', function (e) { kick(e.time, e.vel ?? 0.9); }, 'strikes the kick');
    m.inEvent('RST', function () { this.cnt = -1; }, 'back to step 1');
    m.ins.IN.desc = 'any sound, played over the club PA and ducked by the kick';
    m.outAudio('OUT', h.out, 'the whole room'); m.outEvent('KICK', 'a trigger with every kick'); m.outEvent('BODY', 'a trigger at every dozen on the body count');
    m.layout = [{ custom: 'totentanz' }];
    return m;
  }

  // ---------- the panel: the dance, the body count and the steps ----------
  const RED = '#ff2a22', BONE = '#d9cfbb';
  // two poses a dancer swaps between, as joint angles: [lean, upper arm, forearm, thigh, shin] for the left and right side
  const POSES = [
    [[0.10, [2.5, 3.5], [-2.0, -2.9], [0.55, -0.15], [-0.5, -0.1]], [-0.12, [1.9, 2.8], [-2.6, -3.6], [0.15, 0.1], [-0.65, 0.55]]],
    [[-0.16, [0.9, 1.9], [-0.7, -1.5], [0.35, 0.1], [-0.35, -0.1]], [0.05, [1.1, 2.3], [-0.9, -1.2], [0.4, -0.35], [-0.25, 0.1]]],
    [[0.2, [2.9, 3.0], [-0.8, 0.3], [0.7, -0.4], [-0.2, 0.0]], [-0.05, [0.7, 0.2], [-2.8, -3.1], [0.1, 0.05], [-0.75, 0.7]]],
    [[-0.08, [2.2, 1.2], [-2.2, -1.2], [0.5, -0.5], [-0.55, 0.5]], [0.12, [2.7, 3.4], [-2.7, -3.4], [0.2, 0.0], [-0.2, 0.0]]]
  ];
  const OPTICS = [[[-3.5, -1], [3, -2], [3.5, 2], [-1, -4.5]], [[-3, 0], [-4, -3.5], [0, -2], [3.5, 0]], [[3, 0], [0, -4], [-3.5, 1]], [[-3.5, -1], [-0.5, -1.5], [2.8, -1], [-2, -5], [1.6, -5]]];
  const mix = (a, b, t) => a + (b - a) * t;
  function dancer(g, i, x, y, s, t, alive, hit, riot) {
    const [A, B] = POSES[i], p = (j, q) => q == null ? mix(A[j], B[j], t) : mix(A[j][q], B[j][q], t), wob = alive ? riot * 0.12 * Math.sin(performance.now() / 47 + i * 2) : 0;
    g.save(); g.translate(x, y - (alive ? hit * 7 : -5)); g.scale(s, s); g.globalAlpha = alive ? 1 : 0.28; g.strokeStyle = g.fillStyle = BONE; g.lineCap = 'round'; g.lineJoin = 'round';
    const bone = (X, Y, a, l, w) => { const u = X + Math.sin(a) * l, v = Y + Math.cos(a) * l; g.lineWidth = w; g.beginPath(); g.moveTo(X, Y); g.lineTo(u, v); g.stroke(); g.beginPath(); g.arc(X, Y, w * 0.85, 0, 7); g.arc(u, v, w * 0.8, 0, 7); g.fill(); return [u, v]; };
    const lean = alive ? p(0) + wob : 0.3, hipY = -46, neck = [Math.sin(lean) * 34, hipY - Math.cos(lean) * 34];
    for (const q of [0, 1]) { const sd = q ? 1 : -1, knee = bone(sd * 5, hipY + 2, alive ? sd * 0.18 + p(3, q) * (q ? 1 : -1) : sd * 0.2, 23, 2.6), foot = bone(knee[0], knee[1], alive ? p(4, q) * (q ? 1 : -1) : sd * 0.1, 22, 2.1); bone(foot[0], foot[1], sd * 1.4, 6, 1.8); }
    g.lineWidth = 2; g.beginPath(); g.moveTo(-7, hipY - 3); g.quadraticCurveTo(0, hipY + 6, 7, hipY - 3); g.stroke();
    g.save(); g.translate(0, hipY); g.rotate(lean); g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -34); g.stroke(); g.lineWidth = 1.7; for (let r = 0; r < 5; r++) { const W = 10 - Math.abs(r - 3) * 1.4, Y = -13 - r * 4.4; g.beginPath(); g.moveTo(-W, Y + 3); g.quadraticCurveTo(-W * 0.9, Y - 2, 0, Y - 1); g.quadraticCurveTo(W * 0.9, Y - 2, W, Y + 3); g.stroke(); } g.restore();
    for (const q of [0, 1]) { const sd = q ? 1 : -1, sx = neck[0] + sd * 9, sy = neck[1] + 3, up = alive ? sd * p(1, q) * 0.86 : sd * 0.12, el = bone(sx, sy, up + wob, 17, 2.2), hand = bone(el[0], el[1], alive ? up - sd * p(2, q) * -0.32 : sd * 0.05, 16, 1.9); g.lineWidth = 1.1; for (const f of [-0.5, 0, 0.5]) { const a = (alive ? up - sd * p(2, q) * -0.32 : 0) + f; g.beginPath(); g.moveTo(...hand); g.lineTo(hand[0] + Math.sin(a) * 6, hand[1] + Math.cos(a) * 6); g.stroke(); } }
    // the skull, half of it replaced: a cluster of red optics where a face was
    g.translate(neck[0] + Math.sin(lean) * 11, neck[1] - 11 + (alive ? hit * 3 : 4)); g.rotate(alive ? lean * 1.4 + (i === 1 ? hit * 0.35 : 0) : 0.6);
    g.beginPath(); g.ellipse(0, -2, 8.4, 8.8, 0, 0, 7); g.fill(); g.fillRect(-4.6, 4, 9.2, 6 + (i === 3 && alive ? hit * 4 : 0)); g.fillStyle = '#0b0708'; g.beginPath(); g.ellipse(0, -1.5, 6, 5, 0, 0, 7); g.fill(); for (let q = -3; q <= 3; q += 2) g.fillRect(q - 0.4, 6, 0.9, 4);
    if (alive) for (const [u, v] of OPTICS[i]) { g.fillStyle = `rgba(255,30,24,${0.16 + hit * 0.3})`; g.beginPath(); g.arc(u, v, 4 + hit * 4, 0, 7); g.fill(); g.fillStyle = hit > 0.4 ? '#ffd0c4' : RED; g.beginPath(); g.arc(u, v, 1.5, 0, 7); g.fill(); }
    g.restore();
  }
  UI.customs.totentanz = (m, box) => {
    const el = HW.side(m, box, ['kt', 'kd', 'rum', 'st', 'sd', 'riot', 'gain', 'palm', 'chord', 'vow', 'grl', 'size', 'pa', 'cab', 'conc', 'duck', 'short', 'level', 'groove', 'danc', 'root', 'scale', 'follow'], 6, 350), H = 262, FLOOR = 150, TOP = 164, ROW = 23, LEFT = 46, pose = [0, 0, 0, 0];
    const cell = w => (w - LEFT - 6) / 16;
    const c = HW.screen(m, el, H, (g, w) => {
      const now = performance.now(), riot = m.v('riot'), run = E.running, sh = m.seen.sh || 0, hit = i => run ? Math.max(0, 1 - (now - m.hits[i]) / 260) : 0, big = Math.max(0, 1 - (now - (m.dozen || -1e9)) / 1600), K = hit(0);
      // the room: red light from behind, brighter with the kick; it fails while the power is out
      const dim = sh > 0.5 ? 0.3 + 0.5 * Math.random() : 1, q = g.createRadialGradient(w / 2, FLOOR, 10, w / 2, FLOOR - 30, w * 0.55); q.addColorStop(0, `rgba(200,16,14,${(0.32 + K * 0.38 + big * 0.3) * dim})`); q.addColorStop(1, 'rgba(60,0,4,0)'); g.fillStyle = q; g.fillRect(0, 0, w, FLOOR + 10);
      g.fillStyle = '#ff2a2218'; for (let k = 0; k < 9; k++) g.fillRect(w * (0.06 + k * 0.11), 0, 2, FLOOR);
      g.strokeStyle = '#7a1512'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, FLOOR + 1); g.lineTo(w, FLOOR + 1); g.stroke();
      for (let i = 0; i < 4; i++) { const to = m.flips[i] % 2; pose[i] += (to - pose[i]) * 0.38; const on = m.playing(i), x = w * (0.14 + i * 0.24); dancer(g, i, x, FLOOR - 2, 1.14, pose[i], on, on ? hit(i) : 0, riot); g.font = `600 9px ${HW.FONT}`; }
      // body count
      const n = m.shown || 0; g.textAlign = 'right'; g.font = `600 10px ${HW.FONT}`; g.fillStyle = big > 0 ? '#ffd0c4' : '#ff5a50'; g.fillText(sh > 0.5 ? 'NO POWER' : big > 0 ? `${n - n % 12} BODIES` : `BODIES ${n}`, w - 5, 12); g.textAlign = 'left'; g.fillStyle = '#ff5a50'; g.fillText(m.params.groove.choice, 5, 12);
      // sixteen steps for each dancer
      const cw = cell(w); LANES.forEach((l, r) => {
        const y = TOP + r * ROW, on = m.playing(r); g.globalAlpha = on ? 1 : 0.35; g.font = `600 9px ${HW.FONT}`; g.fillStyle = BONE; g.fillText(l, 5, y + 14);
        for (let i = 0; i < 16; i++) { const v = m.lines[l][i], X = LEFT + i * cw; g.fillStyle = v === 'X' ? RED : v === 'x' ? '#8c1b18' : i % 4 ? '#1d1213' : '#2b1819'; g.fillRect(X, y, cw - 2, ROW - 3); if (r === 1 && v !== '.') { g.fillStyle = '#fff1e6'; g.textAlign = 'center'; g.fillText(m.deg[i] > 0 ? '+' + m.deg[i] : String(m.deg[i]), X + cw / 2 - 1, y + 14); g.textAlign = 'left'; } if (i === m.at && run) { g.strokeStyle = '#ffe2d6'; g.lineWidth = 1.4; g.strokeRect(X + 0.7, y + 0.7, cw - 3.4, ROW - 4.4); } }
        g.globalAlpha = 1; });
    }, 30);
    c.title = 'Click a skeleton to send that part off the floor or bring it back. Click a step for a hit, again for a hard one, again for none. Drag a RIFF step up or down to change its note.';
    HW.drag(c, (x, y, w) => {
      if (y < FLOOR) { const i = clamp(Math.round((x / w - 0.14) / 0.24), 0, 3); if (i >= m.params.danc.choice) { m.params.danc.setNorm(i / 3); m.out4[i] = false; } else m.out4[i] = !m.out4[i]; return null; }
      const r = Math.floor((y - TOP) / ROW), i = Math.floor((x - LEFT) / cell(w)); return r < 0 || r > 3 || i < 0 || i > 15 ? null : { r, i, d: m.deg[i], moved: false };
    }, (T, dx, dy) => { if (T.r !== 1 || m.lines.RIFF[T.i] === '.' || (!T.moved && Math.abs(dy) < 5)) return; T.moved = true; const d = clamp(T.d - Math.round(dy / 9), -7, 7); if (d !== m.deg[T.i]) { const deg = [...m.deg]; deg[T.i] = d; m.write('RIFF', m.lines.RIFF, deg); } }, T => { if (T.moved) return; const l = LANES[T.r], v = m.lines[l][T.i], s = [...m.lines[l]]; s[T.i] = v === '.' ? 'x' : v === 'x' ? 'X' : '.'; m.write(l, s.join('')); });
  };

  Mods.TYPES.Totentanz = { label: 'Totentanz riot machine', desc: 'the sound of the Maelstrom club in Cyberpunk 2077: industrial techno and neo-death metal in one box, sequenced by CLK. Four parts of 16 steps: KICK (Kick tune, decay, Rumble), RIFF (a down-tuned distorted guitar: Gain, Palm mute, Strings ROOT/POWER/STACK/FOURTH), SCRAP (sheet metal: tune, decay) and THROAT (a growling voice: Throat vowel, Growl, Neck size). PA is overdrive on everything, Cab the speaker low-pass, Concrete the room, Duck the pump under the kick, Riot adds drive and stray hits, Short loops the last eighth note while the power sags. Groove PIT/MARCH/CRAWL/BLAST/MACHINE/OWN; Dancers 1-4 is how many parts play, in the order kick, riff, scrap, throat. IN plays any sound over the PA, NOTE plays the riff, TRIG the kick; OUT, KICK triggers, BODY a trigger now and then', prefix: 'totentanz', make: id => TotentanzMod(id) };
  return { TotentanzMod, core, LANES, GROOVES };
})();
