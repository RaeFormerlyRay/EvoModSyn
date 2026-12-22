// dusk.js — Dusk, a two-channel ambient effect inspired by the Chase Bliss MOOD (2019). The wet channel is a reverb, a
// delay or SLIP (which samples itself and plays the pieces back at other speeds); the loop channel is always listening
// and, when switched on, holds the last moment as a micro-loop: ENV fades it with your playing, TAPE changes its speed,
// STRETCH smears it out. Both run on one slow clock that moves in musical steps: turn it down and everything drops in
// pitch and turns soft and grainy together. The wet channel can hear the input, the loop, or both.
'use strict';
const Dusk = (() => {
  const E = Engine, M = E.Module, { clamp } = DSP, F = HW.F, CLK = [1 / 12, 1 / 8, 1 / 6, 1 / 4, 1 / 3, 3 / 8, 1 / 2, 2 / 3, 3 / 4, 1], CN = ['4k', '6k', '8k', '12k', '16k', '18k', '24k', '32k', '36k', '48k'];
  const SPD = [-2, -1, -0.5, 0.25, 0.5, 0.75, 1, 1.5, 2];
  function core(sr, L) {
    const S = { wmode: 0, wtime: 0.5, wmod: 0.4, won: 1, lmode: 0, llen: 0.4, lmod: 0.7, lon: 0, clk: 0.5, src: 0, wlev: 0.8, llev: 0.7, tone: 5000, mix: 0.5, level: 1 };
    const N = 1 << 19, A = N - 1, b = new Float32Array(N), d = new L.Delay(3), e2 = new L.Delay(3), sp = new L.Space(), sl = new Float32Array(1 << 17); let ph = 0, il = 0, ir = 0, pl = 0, pr = 0, cl = 0, cr = 0, ck = 0.5, w = 0, lp = 0, st = 0, len = 20000, was = 0, env = 0, fbL = 0, fbR = 0, dt = 0.4, sw = 0, spd = 1, sr2 = 0, sn = 12000, z1 = 0, z2 = 0, aL = 0, aR = 0, gr = [0, 0.5], go = [0, 0], fade = 0, look = 0, vis = 0;
    const SP = [-2, -1, -0.5, 0.25, 0.5, 0.75, 1, 1.5, 2];
    return {
      set(o) { Object.assign(S, o); sp.set({ time: 0.4, fb: 0, size: S.wmode === 0 ? S.wtime : 0.5, damp: 0.25 + 0.3 * (1 - S.wmod), tone: 6000 }); }, idle: () => false, msg: () => ({ p: lp / Math.max(1, len), look, env, vis }), on() { },
      render(oL, oR, a, c, iL, iR) {
        const dl = Math.cos(S.mix * Math.PI / 2), wl = Math.sin(S.mix * Math.PI / 2) * 1.2, al = 1 - Math.exp(-2 * Math.PI * Math.min(0.45, S.clk * 0.42)), tn = L.lp1(S.tone);
        for (let i = a; i < c; i++) {
          il += (iL[i] - il) * al; ir += (iR[i] - ir) * al; ck += (S.clk - ck) * 0.0005; ph += ck;
          if (ph >= 1) { // one tick of the slow clock: both channels make one sample
            ph -= 1; pl = cl; pr = cr; const x = (il + ir) * 0.5, m = Math.abs(x); env += (m - env) * (m > env ? 0.01 : 0.0002);
            if (S.lon && !was) { len = Math.round((0.06 + S.llen * S.llen * 4.5) * sr * 0.5); st = w - len; lp = 0; fade = 0; go = [0, 0]; gr = [0, 0.5]; } was = S.lon; if (!S.lon) { b[w & A] = x; w++; }
            let lo = 0; if (S.lon) {
              fade = Math.min(1, fade + 0.002); const n = Math.max(400, Math.min(len, Math.round((0.06 + S.llen * S.llen * 4.5) * sr * 0.5))); look = n / (sr * 0.5);
              const rd = p => { p = ((p % n) + n) % n; const q = st + len - n + p, j = Math.floor(q), f = q - j; let y = b[j & A] + (b[(j + 1) & A] - b[j & A]) * f; const e = Math.min(1, p / 300, (n - p) / 300); return y * e; };
              if (S.lmode === 0) { lp += 1; const o = S.lmod; lo = rd(lp) * (o < 0.5 ? 1 - (1 - o * 2) * (0.5 - 0.5 * Math.cos(2 * Math.PI * lp / n)) : 1 - (o - 0.5) * 2 * L.clamp(env * 6)); }
              else if (S.lmode === 1) { spd += (SP[Math.round(S.lmod * 8)] - spd) * 0.0004; lp += spd; lo = rd(lp); }
              else { lp += 0.02 + (1 - S.lmod) * 0.98; const gl = Math.min(n * 0.5, 2600); for (let g = 0; g < 2; g++) { gr[g] += 1 / gl; if (gr[g] >= 1) { gr[g] -= 1; go[g] = lp + L.rnd() * gl * 0.4; } const e = Math.sin(Math.PI * gr[g]); lo += rd(go[g] + gr[g] * gl) * e * e; } }
              lp = ((lp % n) + n) % n; len = Math.max(len, n); lo *= S.llev * fade * 1.1;
            }
            const inn = S.src === 0 ? x : S.src === 1 ? x + lo : lo; let wL = 0, wR = 0; if (S.won) {
              if (S.wmode === 0) { sp.run(0, 0, inn * 0.95 + sw * S.wmod * 0.1); wL = sp.L; wR = sp.R; sr2 += 3 * (S.wmod - 0.3) / sr; if (S.wmod > 0.5) { const t = L.sin(sr2 * 4); const q = wL; wL = wL * (1 - (S.wmod - 0.5) * 0.7 * (0.5 + 0.5 * t)); wR = wR * (1 - (S.wmod - 0.5) * 0.7 * (0.5 - 0.5 * t)); } sw = (wL + wR) * 0.5; }
              else if (S.wmode === 1) { dt += ((0.03 + S.wtime * S.wtime * 1.3) * sr * 0.5 - dt) * 0.0006; const p = d.get(Math.max(4, dt)), q = e2.get(Math.max(4, dt * 0.997)); z1 += (p - z1) * 0.4; z2 += (q - z2) * 0.4; d.put(L.tanh(inn + z2 * S.wmod * 0.95)); e2.put(L.tanh(z1 * (0.5 + S.wmod * 0.45))); wL = p; wR = q; }
              else { sn = Math.round((0.05 + S.wtime * 0.9) * sr * 0.5); const M = sl.length - 1; sl[sw & M] = inn; sw++; if (sw % sn < 1) { fbL = sw - sn; fbR = 0; } const s = SP[Math.round(S.wmod * 8)]; fbR += s; const q = ((fbR % sn) + sn) % sn, j = Math.floor(fbL + q), f = q % 1, e = Math.min(1, q / 200, (sn - q) / 200); const y = (sl[j & M] + (sl[(j + 1) & M] - sl[j & M]) * f) * e; z1 += (y - z1) * 0.6; wL = z1; d.put(z1); wR = d.get(700); }
            } if (!isFinite(wL + wR)) wL = wR = 0;
            cl = wL * S.wlev + lo; cr = wR * S.wlev + lo; vis += (Math.abs(cl) - vis) * 0.002;
          }
          const l = pl + (cl - pl) * ph, r = pr + (cr - pr) * ph; aL += (l - aL) * tn; aR += (r - aR) * tn; oL[i] = L.tanh(iL[i] * dl + aL * wl) * S.level; oR[i] = L.tanh(iR[i] * dl + aR * wl) * S.level;
        }
      }
    };
  }
  function DuskMod(id) {
    const m = new M(id, { name: 'Dusk', sub: 'reverb, delay and micro-looper on one slow clock', width: 420, stripe: '#a98fd0', family: 'fx' }), h = HW.host(m, 'dusk', core, { input: true }), k = (a, b, o) => HW.knob(m, h, a, b, o);
    k('wmode', 'Wet', { steps: ['REVERB', 'DELAY', 'SLIP'] }); k('wtime', 'Time', { def: 0.55, fmt: F.pct }); k('wmod', 'Modify', { def: 0.4, fmt: F.pct }); k('wlev', 'Wet level', { def: 0.8, fmt: F.pct, small: true }); k('won', 'Wet on', { steps: ['OFF', 'ON'], def: 1, small: true }); m.p('clk', { label: 'Clock', steps: CN, def: 6 / 9, apply: v => h.send({ clk: CLK[v] }) });
    k('lmode', 'Loop', { steps: ['ENV', 'TAPE', 'STRETCH'] }); k('llen', 'Length', { def: 0.45, fmt: F.pct }); k('lmod', 'Loop modify', { def: 0.75, fmt: v => m.params.lmode?.choice === 'TAPE' ? '×' + SPD[Math.round(v * 8)] : F.pct(v) }); k('llev', 'Loop level', { def: 0.7, fmt: F.pct, small: true }); k('lon', 'Hold loop', { steps: ['LISTEN', 'LOOP'], small: true }); k('src', 'Wet hears', { steps: ['IN', 'IN+LOOP', 'LOOP'], small: true }); k('tone', 'Tone', { min: 400, max: 12000, curve: 'exp', def: 0.75, fmt: F.hz, small: true }); k('mix', 'Mix', { def: 0.45, fmt: F.pct });
    m.inEvent('TRIG', function (e) { E.at(e.time, () => { this.params.lon.setNorm(this.v('lon') ? 0 : 1); }); }, 'each trigger catches a loop, or lets it go'); m.outAudio('OUT', h.out, 'dry and both channels'); m.layout = [{ custom: 'dusk' }, { k: ['wmode', 'wtime', 'wmod', 'wlev', 'won', 'clk', 'mix', 'lmode', 'llen', 'lmod', 'llev', 'lon', 'src', 'tone'], cls: 'kgrid seven' }]; return m;
  }
  UI.customs.dusk = (m, el) => {
    const trail = []; const c = HW.screen(m, el, 138, (g, w, H, t) => { // a low sun over water: the clock sets its height, the loop turns round it
      const s = m.seen, ck = CLK[m.v('clk')], hy = 92, sy = hy - 6 - 50 * Math.sqrt(ck), v = Math.min(1, (s.vis || 0) * 9), step = Math.max(2, Math.round(3 / Math.sqrt(ck))); const G = g.createLinearGradient(0, 0, 0, hy); G.addColorStop(0, '#1b1233'); G.addColorStop(1, `rgb(${150 + 70 * v | 0},${74 + 50 * v | 0},${96})`); g.fillStyle = G; g.fillRect(0, 0, w, hy); g.fillStyle = '#ffd9a8'; g.beginPath(); g.arc(w / 2, sy, 19 + v * 5, 0, 7); g.fill();
      if (m.v('lon')) { g.strokeStyle = '#ffffffcc'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, sy, 32, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (s.p || 0)); g.stroke(); g.strokeStyle = '#ffffff33'; g.beginPath(); g.arc(w / 2, sy, 32, 0, 7); g.stroke(); }
      g.fillStyle = '#120c22'; g.fillRect(0, hy, w, H - hy); const b = HW.wave(m, 400); for (let y = 0; y < 5; y++) { g.fillStyle = `rgba(255,${190 - y * 14},${150 + y * 10},${0.65 - y * 0.1})`; for (let x = 0; x < w; x += step) { const q = Math.abs(x - w / 2) / (w / 2), d = (b[Math.floor((x / w * 390 + y * 40) % 400)] || 0) * 26 * (1 - q * 0.7); g.fillRect(x, hy + 5 + y * 8 + d * 0.3, step - 1, 1.5 + Math.abs(d) * 0.25); } }
      g.fillStyle = '#fff4e6'; g.font = `bold 10px ${HW.FONT}`; g.fillText(m.v('won') ? m.params.wmode.choice : 'WET OFF', 6, 14); g.textAlign = 'right'; g.fillText(m.v('lon') ? m.params.lmode.choice + ' LOOP' : 'LISTENING', w - 6, 14); g.textAlign = 'left'; g.font = `9px ${HW.FONT}`; g.fillStyle = '#fff4e699'; g.fillText('CLOCK ' + m.params.clk.choice, 6, 27);
    }); c.title = 'Click to catch a loop of the last moment, click again to let it go'; c.addEventListener('click', () => m.params.lon.setNorm(m.v('lon') ? 0 : 1));
  };
  Mods.TYPES.Dusk = { fx: true, label: 'Dusk ambient looper', desc: 'two-channel ambient effect (after the Chase Bliss MOOD): Wet REVERB, DELAY or SLIP with Time and Modify; an always-listening micro-looper (Hold loop) in ENV, TAPE (speed) or STRETCH with Length; one Clock 4k-48k lowers pitch and fidelity of both in musical steps; Wet hears IN, IN+LOOP or LOOP, Tone, Mix; IN, TRIG catches a loop, OUT', prefix: 'dusk', make: id => DuskMod(id) };
  return { DuskMod, core };
})();
