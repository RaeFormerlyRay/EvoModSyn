// ailisten.js: the AI performer's ears. Reads the output five times a second: loudness, brightness, bands, motion, energy.
'use strict';
(() => {
  const A = AI, ai = AI.parts; // everything the parts of the performer share; ai.name is used for what a later file defines
  const { E, $, clamp } = ai;

  // ======================= EARS =======================
  const ears = { rms: -90, peak: -90, cent: 0, sub: 0, low: 0, mid: 0, high: 0, flux: 0, energy: 0, bright: 0, clip: 0 };
  A.ears = ears;
  const target = { energy: 0.5, bright: 0.5, loud: -14 };
  let prevSpec = null;
  function listen() {
    const an = E.mods.monitor?.analyser; if (!an) return; // the page is still loading
    const n = an.frequencyBinCount;
    const td = new Float32Array(an.fftSize), fd = new Float32Array(n);
    an.getFloatTimeDomainData(td); an.getFloatFrequencyData(fd);
    let s = 0, pk = 0; for (let i = 0; i < td.length; i++) { s += td[i] * td[i]; pk = Math.max(pk, Math.abs(td[i])); }
    const rms = 10 * Math.log10(s / td.length + 1e-12), peak = 20 * Math.log10(pk + 1e-9);
    const ny = E.ctx.sampleRate / 2; let num = 0, den = 0; const band = [0, 0, 0, 0]; let flux = 0;
    const mag = new Float32Array(n);
    for (let i = 1; i < n; i++) {
      const m = Math.pow(10, fd[i] / 20); mag[i] = m; const f = i / n * ny;
      num += f * m * m; den += m * m;
      band[f < 90 ? 0 : f < 300 ? 1 : f < 2500 ? 2 : 3] += m * m;
      if (prevSpec) flux += Math.max(0, m - prevSpec[i]);
    }
    prevSpec = mag;
    const tot = band.reduce((a, b) => a + b, 1e-12);
    const k = 0.25;
    ears.rms += (rms - ears.rms) * k; ears.peak = Math.max(peak, ears.peak - 0.6);
    ears.cent += ((den > 0 ? num / den : 0) - ears.cent) * k;
    ears.sub += (band[0] / tot - ears.sub) * k; ears.low += (band[1] / tot - ears.low) * k; ears.mid += (band[2] / tot - ears.mid) * k; ears.high += (band[3] / tot - ears.high) * k;
    ears.flux += (Math.min(1, flux / 3) - ears.flux) * 0.15;
    ears.bright = clamp(Math.log2(Math.max(150, ears.cent) / 300) / Math.log2(7000 / 300));
    const loudN = clamp((ears.rms + 42) / 32);
    ears.energy = clamp(loudN * 0.6 + ears.flux * 0.45 + ears.high * 0.25 + ears.sub * 0.1 - 0.08);
    ears.clip = E.mods.monitor.limiter.reduction < -9 ? 1 : 0;
    drawEars();
  }
  const earRows = [
    ['LOUD', () => clamp((ears.rms + 42) / 32), () => clamp((target.loud + 42) / 32), () => ears.rms > -80 ? ears.rms.toFixed(1) + 'dB' : '—'],
    ['BRIGHT', () => ears.bright, () => target.bright, () => Math.round(ears.cent) + 'Hz'],
    ['LOW END', () => clamp((ears.sub + ears.low) * 1.2), null, () => Math.round((ears.sub + ears.low) * 100) + '%'],
    ['MOTION', () => ears.flux, null, () => Math.round(ears.flux * 100) + '%'],
    ['ENERGY', () => ears.energy, () => target.energy, () => Math.round(ears.energy * 100) + '%']
  ];
  const earEls = earRows.map(([lbl]) => {
    const l = document.createElement('span'); l.className = 'lbl'; l.textContent = lbl;
    const m = document.createElement('div'); m.className = 'meter'; m.innerHTML = '<i></i><b></b>';
    const v = document.createElement('span'); v.className = 'val';
    $('#ears').append(l, m, v); return { i: m.querySelector('i'), b: m.querySelector('b'), v };
  });
  function drawEars() {
    earRows.forEach(([, f, t, txt], k) => {
      const e = earEls[k]; e.i.style.width = (f() * 100).toFixed(1) + '%'; e.v.textContent = txt();
      if (t) { e.b.style.display = ''; e.b.style.left = `calc(${(t() * 100).toFixed(1)}% - 1px)`; } else e.b.style.display = 'none';
    });
  }
  setInterval(listen, 200);
  // the phrase judge (judge.js) hears the same thing; a bar's signature is what its patterns hold, so it can tell a loop from a change
  setTimeout(() => Judge.start(E, ears, target, () => E.order.map(id => { const m = E.mods[id]; return m.pats?.[m.cur] ? m.cur + JSON.stringify(m.pats[m.cur]) : ''; }).join() + E.cables.length + E.order.reduce((s, id) => s + E.mods[id].paramOrder.reduce((t, k) => t + (E.mods[id].params[k].n * 20 | 0), 0), 0)), 0);

  Object.assign(ai, { ears, target });
})();
