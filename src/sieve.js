// sieve.js — daily-run module (2027-01-02, Saturday): Sieve, a stereo wavetable filter.
// Inspired by EAR's Model 11 Evil Twin MKII (announced 1 January 2027, a stereo wavetable filter): instead of one
// filter shape with a cutoff, the filter's whole response is a frame in a table, and Position scans through the frames,
// so a sound can move from one vowel or body to the next the way a wavetable oscillator moves between waves.
// Sieve is an original design on that idea:
//   - Three tables of eight frames each. VOICE: vowels and throats (four formant peaks). HARMONIC: peaks on harmonics of
//     a note (Root, or the notes on NOTE), so the filter plays in key. WOOD: hollow bodies, boxes and tubes.
//   - Position scans the table (frames blend smoothly: peak frequencies in pitch, gains in level). Shift moves every
//     peak up or down together, Focus narrows them, Body keeps some of the low end under the peaks.
//   - Scan sweeps Position by itself at Rate over Depth. Twin pushes the right channel further along the table than the
//     left, so the two sides speak different frames. React lets the input's loudness push Position (drums talk).
//   - KEY (a voltage or sound cable) moves Position from outside. NEXT (trigger) jumps to the next whole frame.
//   - Follow SONG gives each song section its own frame, gliding there when the section changes.
// Rae keeps the high end in check: no peak goes above 5 kHz, peaks never ring like bells (Focus is capped), and the
// output has a fixed 7 kHz roll-off. Runs in one small audio worklet (hwcore): five filters a side.
'use strict';
const Sieve = (() => {
  const E = Engine, { F } = HW, M = E.Module;
  const TABLES = ['VOICE', 'HARMONIC', 'WOOD'];
  const FRAMES = {
    VOICE: ['OO', 'OH', 'AH', 'AE', 'EH', 'ER', 'EE', 'NG'],
    HARMONIC: ['1 2 3 4', '1 3 5 7', '2 3 4 5', '1 2 4 8', '3 4 5 6', '1 1½ 2 3', '2 4 6 8', '4 5 6 7'],
    WOOD: ['BOX', 'CRATE', 'TUBE', 'BARREL', 'CELLO', 'GOURD', 'PIPE', 'DRUM']
  };

  function core(sr, L) {
    const S = { table: 0, pos: 0, shift: 0.5, focus: 0.4, body: 0.3, scan: 0, rate: 0.2, depth: 0.5, twin: 0.2, react: 0, drive: 0.2, mix: 0.8, level: 0.9, root: 0, oct: 2, note: -1, keyed: 0 };
    // frames: four peaks each as [frequency (Hz, or harmonic number for HARMONIC), gain]
    const T = [
      [[300, 1, 870, 0.5, 2240, 0.22, 3000, 0.12], [500, 1, 900, 0.6, 2400, 0.2, 3000, 0.1], [800, 1, 1150, 0.7, 2900, 0.25, 3900, 0.12], [660, 1, 1720, 0.5, 2410, 0.3, 3300, 0.12],
        [450, 1, 1900, 0.5, 2600, 0.3, 3400, 0.1], [490, 1, 1350, 0.6, 1690, 0.5, 3000, 0.12], [280, 1, 2250, 0.4, 2900, 0.3, 3500, 0.12], [250, 1, 1000, 0.3, 2000, 0.2, 2800, 0.1]],
      [[1, 1, 2, 0.7, 3, 0.5, 4, 0.35], [1, 1, 3, 0.7, 5, 0.5, 7, 0.35], [2, 1, 3, 0.8, 4, 0.6, 5, 0.4], [1, 1, 2, 0.7, 4, 0.5, 8, 0.3],
        [3, 1, 4, 0.8, 5, 0.6, 6, 0.45], [1, 1, 1.5, 0.8, 2, 0.6, 3, 0.4], [2, 1, 4, 0.7, 6, 0.5, 8, 0.35], [4, 1, 5, 0.8, 6, 0.6, 7, 0.45]],
      [[180, 1, 420, 0.6, 1100, 0.3, 2300, 0.15], [140, 1, 360, 0.8, 900, 0.4, 1800, 0.2], [220, 1, 660, 0.7, 1100, 0.5, 1540, 0.3], [110, 1, 250, 0.7, 520, 0.4, 1300, 0.2],
        [200, 1, 440, 0.8, 1000, 0.5, 2600, 0.2], [160, 1, 480, 0.5, 1500, 0.35, 3100, 0.15], [330, 1, 990, 0.6, 1650, 0.4, 2310, 0.25], [90, 1, 190, 0.6, 700, 0.3, 1600, 0.15]]
    ];
    const BP = [0, 1].map(() => [0, 1, 2, 3].map(() => new L.SVF())), LO = [new L.SVF(), new L.SVF()], OUT = [new L.SVF(), new L.SVF()];
    const GN = [new Float64Array(4), new Float64Array(4)];
    let tick = 0, ph = 0, env = 0, pos = 0, off = 0, offS = 0, cur = [0, 0], kv = 0;
    OUT[0].set(7000, 0.6); OUT[1].set(7000, 0.6);
    const frameAt = (ti, p, ch, f0, shiftF, q) => {
      const n = 8, x = ((p % n) + n) % n, i = Math.floor(x), j = (i + 1) % n, f = x - i, A = T[ti][i], B = T[ti][j];
      for (let k = 0; k < 4; k++) {
        let fa = A[k * 2], fb = B[k * 2]; if (ti === 1) { fa *= f0; fb *= f0; }
        const hz = Math.min(5000, Math.max(40, Math.exp(Math.log(fa) * (1 - f) + Math.log(fb) * f) * shiftF));
        BP[ch][k].set(hz, q * (k ? 0.85 : 1)); GN[ch][k] = A[k * 2 + 1] * (1 - f) + B[k * 2 + 1] * f;
      }
      cur[ch] = x;
    };
    return {
      set(o) { Object.assign(S, o); if (o.pos != null) off = offS = 0; },
      idle: () => false,
      msg: () => ({ l: cur[0], r: cur[1], e: Math.min(1, env * 3) }),
      on(e) { if (e.note != null) S.note = e.note; if (e.next) off = Math.floor(pos + off + 1.0001) - pos; },
      render(oL, oR, a, b, iL, iR, kL) {
        const f0 = L.mtof(S.note >= 0 ? S.note : 36 + 12 * S.oct + S.root), shiftF = Math.pow(2, (S.shift - 0.5) * 4), q = 1.2 + S.focus * S.focus * 10;
        const lowG = S.body, drv = 1 + S.drive * 4;
        for (let i = a; i < b; i++) {
          if (S.keyed) kv += (kL[i] - kv) * 0.002;
          if ((tick = (tick + 1) & 31) === 0) {
            ph += 32 * (0.02 + S.rate * S.rate * 1.5) / sr; if (ph >= 1) ph -= 1;
            offS += (off - offS) * 0.03; // NEXT glides to the next whole frame and stays there
            const base = S.pos * 7 + (S.scan ? L.sin(ph) * S.depth * 3.5 : 0) + env * S.react * 6 + (S.keyed ? kv * 3.5 : 0);
            pos = base; const p = pos + offS;
            frameAt(S.table, p, 0, f0, shiftF, q); frameAt(S.table, p + S.twin * 2, 1, f0, shiftF, q);
            LO[0].set(180 * shiftF, 0.7); LO[1].set(180 * shiftF, 0.7);
          }
          const xl = iL[i], xr = iR[i];
          env += ((Math.abs(xl) + Math.abs(xr)) * 0.5 - env) * (env < Math.abs(xl) ? 0.01 : 0.0005);
          let yl = LO[0].run(xl) * lowG, yr = LO[1].run(xr) * lowG;
          const a0 = BP[0], a1 = BP[1], g0 = GN[0], g1 = GN[1];
          for (let k = 0; k < 4; k++) { a0[k].run(xl); yl += a0[k].bp * g0[k] * 1.6; a1[k].run(xr); yr += a1[k].bp * g1[k] * 1.6; }
          yl = OUT[0].run(L.tanh(yl * drv) / Math.sqrt(drv)); yr = OUT[1].run(L.tanh(yr * drv) / Math.sqrt(drv));
          oL[i] = L.tanh((xl * (1 - S.mix) + yl * S.mix * 1.5) * S.level);
          oR[i] = L.tanh((xr * (1 - S.mix) + yr * S.mix * 1.5) * S.level);
        }
      }
    };
  }

  function SieveMod(id) {
    const m = new M(id, { name: 'Sieve', sub: 'stereo wavetable filter', width: 500, stripe: '#b88a4a', family: 'fx' });
    const h = HW.host(m, 'sieve', core, { input: true, key: 'moves Position through the table (a slow voltage, or sound for growls)' }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    k('table', 'Table', { steps: TABLES, def: 0 });
    k('pos', 'Position', { def: 0.3, fmt: v => { const f = FRAMES[m.params?.table?.choice || 'VOICE'], x = v * 7, i = Math.floor(x); return i >= 7 ? f[7] : f[i] + (x - i > 0.5 ? '›' : ''); } });
    k('shift', 'Shift', { def: 0.5, fmt: v => ((v - 0.5) * 24 > 0 ? '+' : '') + Math.round((v - 0.5) * 24) + 'st' });
    k('focus', 'Focus', { def: 0.4, fmt: F.pct }); k('body', 'Body', { def: 0.3, fmt: F.pct });
    k('scan', 'Scan', { steps: ['OFF', 'ON'], def: 0 }); k('rate', 'Rate', { def: 0.2, fmt: v => (0.02 + v * v * 1.5).toFixed(2) + 'Hz' }); k('depth', 'Depth', { def: 0.5, fmt: F.pct });
    k('twin', 'Twin', { def: 0.2, fmt: F.pct }); k('react', 'React', { def: 0, fmt: F.pct });
    k('drive', 'Drive', { def: 0.2, fmt: F.pct }); k('mix', 'Mix', { def: 0.8, fmt: F.pct });
    k('root', 'Root', { steps: DSP.NOTE_NAMES, def: 0, small: true }); k('oct', 'Octave', { steps: ['1', '2', '3', '4', '5'], def: 2 / 4, small: true });
    // the small feature: Follow SONG gives each song section its own frame
    m.p('follow', { label: 'Follow', steps: ['OFF', 'SONG'], def: 0, small: true });
    k('level', 'Level', { def: 0.85, fmt: F.pct, small: true });
    const hostTick = m.tick;
    m.tick = function (t0, hz) {
      hostTick.call(this, t0, hz);
      if (this.params.follow.choice !== 'SONG' || typeof Song === 'undefined' || !Song.on || Song.cur === this.sec) return;
      this.sec = Song.cur; const sec = Song.sections?.[Song.cur]; if (!sec) return;
      const ROLE = { intro: 0, verse: 1, build: 3, chorus: 5, drop: 6, break: 2, bridge: 4, outro: 0 }, f = (ROLE[sec.role] ?? Song.cur) % 8;
      this.params.pos.setNorm(f / 7);
    };
    m.inEvent('NEXT', function () { h.ev({ t: HW.now(), next: 1 }); }, 'trigger: glide to the next whole frame');
    m.inEvent('NOTE', function (e) { if (e.kind === 'note' || e.midi != null) h.ev({ t: e.time ?? HW.now(), note: e.midi }); }, 'notes tune the HARMONIC table, so its peaks follow a melody');
    m.outAudio('OUT', h.out, 'the filtered sound (stereo: Twin puts the right side further along the table)');
    m.layout = [{ custom: 'sieve' }];
    return m;
  }
  Mods.TYPES.Sieve = { fx: true, label: 'Sieve stereo wavetable filter', desc: 'a filter whose whole shape is a frame in a table: Table VOICE (vowels), HARMONIC (peaks on the harmonics of Root or the NOTE input) or WOOD (hollow bodies), eight frames each; Position scans them, Shift moves every peak, Focus narrows them (capped, never bell-like), Body keeps the lows; Scan sweeps Position at Rate over Depth, Twin puts the right side further along, React lets loudness push it, KEY moves it from a cable and NEXT glides to the next frame; Follow SONG gives each section its own frame. Peaks stay under 5 kHz', prefix: 'sieve', make: id => SieveMod(id) };

  // panel: the eight frames as a strip, the left and right read heads, and the response of each side
  UI.customs.sieve = (m, box) => {
    const el = HW.side(m, box, ['table', 'pos', 'shift', 'focus', 'body', 'scan', 'rate', 'depth', 'twin', 'react', 'drive', 'mix', 'root', 'oct', 'follow', 'level'], 4, 240);
    HW.screen(m, el, 130, (g, w, H) => {
      const s = m.seen || {}, names = FRAMES[m.params.table.choice], cw = (w - 16) / 8;
      g.fillStyle = '#120e09'; g.fillRect(0, 0, w, H);
      g.font = `9px ${HW.FONT}`; g.textAlign = 'center';
      for (let i = 0; i < 8; i++) { const x = 8 + i * cw; g.fillStyle = i % 2 ? '#2a2015' : '#231a10'; g.fillRect(x, 20, cw - 2, H - 62); g.fillStyle = '#e9d3ad'; g.fillText(names[i], x + cw / 2, H - (i % 2 ? 20 : 29)); } // names staggered so they never overlap
      [['L', s.l ?? m.v('pos') * 7, '#f1c27a'], ['R', s.r ?? m.v('pos') * 7, '#9fc7c0']].forEach(([n, p, c], j) => { const x = 8 + (p % 8) * cw; g.fillStyle = c; g.fillRect(x, 20 + j * 4, 3, H - 60); g.fillText(n, x + 2 + j * 10, 14); });
      const e = s.e || 0; g.fillStyle = `rgba(241,194,122,${0.2 + e * 0.8})`; g.fillRect(8, H - 14, (w - 16) * e, 4);
      g.fillStyle = '#e9d3ad'; g.fillText(`${m.params.table.choice.toLowerCase()} · ${m.params.scan.choice === 'ON' ? 'scanning' : 'still'}${m.params.follow.choice === 'SONG' ? ' · follows the song' : ''}`, w / 2, H - 2); g.textAlign = 'left';
    });
  };
  return { SieveMod, TABLES, FRAMES };
})();
