// ai.js — the AI performer: reads the brief, patches the rack, listens to the output and learns which moves work.
'use strict';
const AI = (() => {
  const E = Engine, $ = s => document.querySelector(s);
  const clamp = DSP.clamp, rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  const A = { busy: false, abort: false, q: {}, prof: null, sections: null, startT: 0, endT: 0, claude: null };

  // ======================= LOGGING / CONSOLE UI =======================
  const logEl = $('#log');
  const fmtT = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  A.log = (cls, html) => {
    const el = document.createElement('div'); el.className = cls;
    const t = A.startT ? fmtT((performance.now() - A.startT) / 1000) : '--:--';
    el.innerHTML = `<span class="t">${t}</span>${html}`; logEl.append(el);
    while (logEl.children.length > 300) logEl.firstChild.remove();
    logEl.scrollTop = logEl.scrollHeight;
  };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  A.think = (state, text) => { $('#aistate').textContent = state; if (text != null) $('#aitext').textContent = text; };
  const setBusy = b => { A.busy = b; if (!b) { UI.pinView = false; E.L = E.V; } $('#thought').classList.toggle('busy', b); $('#run').disabled = b; $('#stop').disabled = !b; if (!b) UI.handOff(); };

  // ======================= EARS =======================
  const ears = { rms: -90, peak: -90, cent: 0, sub: 0, low: 0, mid: 0, high: 0, flux: 0, energy: 0, bright: 0, clip: 0 };
  A.ears = ears;
  const target = { energy: 0.5, bright: 0.5, loud: -14 };
  let prevSpec = null;
  function listen() {
    const an = E.mods.monitor.analyser, n = an.frequencyBinCount;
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

  // ======================= LEARNED VALUES =======================
  try { A.q = JSON.parse(localStorage.getItem('patchmind.q') || '{}'); } catch (e) { A.q = {}; }
  const saveQ = () => { try { localStorage.setItem('patchmind.q', JSON.stringify(A.q)); } catch (e) { /* storage off */ } };
  function drawSkills() {
    const el = $('#skills'); el.innerHTML = '';
    const rows = Object.entries(A.q).sort((a, b) => b[1].v - a[1].v).slice(0, 12);
    if (!rows.length) { el.innerHTML = '<span style="grid-column:1/-1;color:var(--ink-faint)">Nothing learned yet. Each move the AI makes is scored by how much closer it brought the sound to the target.</span>'; return; }
    for (const [k, o] of rows) {
      const w = Math.min(50, Math.abs(o.v) * 100);
      el.insertAdjacentHTML('beforeend', `<span>${k} <span style="color:var(--ink-faint)">×${o.n}</span></span><div class="bar"><i class="${o.v < 0 ? 'neg' : ''}" style="${o.v < 0 ? `left:${50 - w}%;width:${w}%` : `left:50%;width:${w}%`}"></i></div><span>${o.v >= 0 ? '+' : ''}${o.v.toFixed(2)}</span>`);
    }
  }
  drawSkills();

  // ======================= ACTION EXECUTOR =======================
  const speedMs = ms => ms;
  const split = s => { const [mod, port] = String(s).split('.'); return { mod, port }; };
  const normFor = (p, to) => {
    if (typeof to === 'string') { const n = p.normOf(to); if (n != null) return n; const num = parseFloat(to); if (!isNaN(num)) return clamp(num); return null; }
    if (typeof to === 'number') { if (p.steps) { const n = p.normOf(String(to)); if (n != null) return n; } return clamp(to); }
    return null;
  };
  const MIXCH = { acid: 1, drums: 2, titan: 3, lead: 4, chip: 5, bodies: 6, vcfq: 7, fold: 7, geiger: 8 };

  // Rae's rule: never any bell sounds. Bell-like settings the AI may not choose, from any source.
  const BELLISH = { Bodies: { model: ['BELL', 'GLASS', 'TUBE'] }, Chip: { wave: ['METAL'] } };
  const BANNED = (m, key, to) => !!BELLISH[m?.kind]?.[key]?.includes(String(to).toUpperCase());
  A.BELLISH = BELLISH;
  // the built-in modules: when a step needs one that was removed from the rack, it comes back first
  const CORE_MODS = { seq1: ['StepSeq', { name: 'Sequencer A', stripe: '#f2b632' }], seq2: ['StepSeq', { name: 'Sequencer B', stripe: '#3e8ef0' }], ent: ['Entropy'], drums: ['Drums'], acid: ['Analog', { model: 'ACID', name: 'Voice 303', stripe: '#f2b632' }], lead: ['Analog', { model: 'JOVE', name: 'Voice Poly', stripe: '#3e8ef0' }], geiger: ['Geiger'], titan: ['Titan'], chip: ['Chip'], bodies: ['Bodies'], slope: ['Slope'], fold: ['Fold'], vcfq: ['VCFQ'] };
  async function run(a, h = 0) {
    if (typeof Tutor !== 'undefined' && Tutor.on && !a.tutored && !A.abort) return Tutor.step(a, h, () => run({ ...a, tutored: true }, h)); // Tutor Mode explains each step
    const HU = UI.hand(h);
    if (A.abort) return;
    try {
      if (!['add', 'remove', 'unpatch', 'say'].includes(a.do)) for (const v of [a.mod, a.from, a.to, a.into]) {
        const id = typeof v === 'string' && v.split('.')[0];
        if (id && !E.mods[id] && CORE_MODS[id]) { const [type, o = {}] = CORE_MODS[id]; await run({ do: 'add', type, id, ...o, why: 'this step needs it back in the rack' }, h); }
      }
      switch (a.do) {
        case 'say': A.think(A.stateName || 'Thinking', a.text); A.log('sys', esc(a.text)); await UI.sleep(500 * UI.speed); break;
        case 'knob': {
          const m = E.mods[a.mod], p = m?.params[a.key];
          if (!p) { A.log('err', `skipped unknown knob ${esc(a.mod)}.${esc(a.key)}`); break; }
          if (p.locked) { A.log('sys', `left ${esc(m.name)} ${esc(p.label)} alone: you locked it`); break; }
          if (BANNED(m, a.key, a.to)) { a = { ...a, to: m.kind === 'Chip' ? 'P25' : 'MARIMBA' }; A.log('sys', `no bells: ${esc(m.name)} gets ${a.to} instead`); }
          const n = normFor(p, a.to); if (n == null) { A.log('err', `skipped ${esc(a.mod)}.${esc(a.key)}: bad value`); break; }
          if (Math.abs(n - p.n) < 0.004) break;
          const before = p.display();
          remember({ kind: 'knob', mod: a.mod, key: a.key, from: p.n, h });
          await HU.aiKnob(a.mod, a.key, n, a.ms);
          A.log('act', `<b>turn</b> ${m.name} ${p.label} ${esc(before)} → ${esc(p.display())}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'patch': {
          const from = split(a.from), to = split(a.to);
          if (!E.canConnect(from, to)) { A.log('err', `skipped patch ${esc(a.from)} → ${esc(a.to)} (jacks do not match)`); break; }
          { const old = E.findCable(to.mod, to.port); remember({ kind: 'patch', to, prev: old && { from: { ...old.from }, to: { ...old.to } }, h }); }
          await HU.aiPatch(from, to);
          A.log('act', `<b>patch</b> ${E.mods[from.mod].name} ${from.port} → ${E.mods[to.mod].name} ${to.port}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'unpatch': {
          const to = split(a.to), c = E.findCable(to.mod, to.port);
          if (c) { await HU.aiUnpatch(c); A.log('act', `<b>unplug</b> ${E.mods[c.from.mod].name} ${c.from.port} ✕ ${E.mods[to.mod].name} ${to.port}${a.why ? ' · ' + esc(a.why) : ''}`); }
          break;
        }
        case 'steps': case 'pattern': {
          const m = E.mods[a.mod]; if (!m?.pats) { A.log('err', `skipped pattern for ${esc(a.mod)} (not a step sequencer)`); break; }
          const pi = a.pat == null ? m.cur : patIx(a.pat); if (pi < 0) break;
          const fit = (arr, d) => { const o = (arr || []).slice(0, 16); while (o.length < 16) o.push(d); return o; };
          const notes = fit(a.notes, null), probs = fit(a.probs, 1), rats = fit(a.ratchets, 1);
          const acc = new Set(a.accents || []), sl = new Set(a.slides || []);
          const L = 'ABCDEFGH'[pi];
          if (pi !== m.cur) { await HU.aiPoint(m.ui.pbs[pi], a.mod, `edit ${m.name} pattern ${L}`); m.view = pi; m.ui.renderAll(); }
          await HU.aiCells(m.ui.cells, a.mod, `program ${m.name} pattern ${L}`, i => {
            const v = notes[i], cur = m.pats[pi][i];
            m.pats[pi][i] = { n: v == null ? cur.n : clamp(Math.round(v), -7, 14), g: v == null ? 0 : 1, a: acc.has(i) ? 1 : 0, s: sl.has(i) ? 1 : 0, p: clamp(+probs[i] || (probs[i] === 0 ? 0 : 1)), r: clamp(Math.round(+rats[i] || 1), 1, 4) };
            m.ui?.renderAll(); // the module can leave the rack mid-edit (reset, abort)
          });
          m.view = null; m.ui?.renderAll();
          A.log('act', `<b>program</b> ${m.name} ${L}: ${notes.map((v, i) => v == null ? '·' : v + (rats[i] > 1 ? '×' + rats[i] : '')).join(' ')}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'copy': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const f = patIx(a.from), t = patIx(a.to); if (f < 0 || t < 0 || f === t) break;
          await HU.aiPoint(m.ui.pbs[f], a.mod, `copy pattern ${'ABCDEFGH'[f]}`); await HU.aiPoint(m.ui.pbs[t], a.mod, `paste into ${'ABCDEFGH'[t]}`);
          m.pats[t] = m.pats[f].map(s => ({ ...s })); m.ui.renderAll();
          A.log('act', `<b>copy</b> ${m.name} pattern ${'ABCDEFGH'[f]} → ${'ABCDEFGH'[t]}`);
          break;
        }
        case 'select': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const pi = patIx(a.pat); if (pi < 0 || (pi === m.cur && m.next == null)) break;
          if (m.songOn) { await HU.aiPoint(m.ui.songBtn, a.mod, 'leave song mode'); m.setSong(null, false); }
          await HU.aiPoint(m.ui.pbs[pi], a.mod, `${m.name}: switch to ${'ABCDEFGH'[pi]}`);
          m.queue(pi);
          A.log('act', `<b>switch</b> ${m.name} to pattern ${'ABCDEFGH'[pi]}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'song': {
          const m = E.mods[a.mod]; if (!m?.pats) break;
          const chain = (a.chain || []).map(c => Array.isArray(c) ? { pat: patIx(c[0]), rep: +c[1] || 1 } : { pat: patIx(c.pat), rep: +c.rep || 1 }).filter(c => c.pat >= 0);
          await HU.aiPoint(m.ui.songBtn, a.mod, `${m.name}: write the song`);
          m.setSong(chain.length ? chain : null, a.on == null ? true : a.on);
          A.log('act', `<b>song</b> ${m.name}: ${m.song.map(e => 'ABCDEFGH'[e.pat] + '×' + e.rep).join(' → ')} ${m.songOn ? '(song mode on)' : '(off)'}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'add': {
          if (a.id && E.mods[a.id]) break;
          if (!Mods.TYPES[a.type]) { A.log('err', `skipped adding unknown module type "${esc(a.type)}"`); break; }
          if (E.order.length >= (a.over ? 33 : 32)) { A.log('err', 'the rack is full (32 modules), skipped adding'); break; } // a.over: Bounce may take one slot more, since it frees slots
          const id = UI.createModule(a.type, { id: a.id, model: a.model, name: a.name, stripe: a.stripe });
          const el = UI.modEls[id]; U_scroll(el);
          await UI.sleep(350 * UI.speed);
          await HU.aiPoint(el.querySelector('.nm'), id, `add ${E.mods[id].name}`);
          A.log('act', `<b>add module</b> ${esc(E.mods[id].name)} (${id})${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'remove': {
          const m = E.mods[a.mod]; if (!m || ['clock', 'mixer', 'monitor'].includes(a.mod)) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.modx') || UI.modEls[a.mod], a.mod, `remove ${m.name}`);
          UI.removeModule(a.mod); A.log('act', `<b>remove module</b> ${esc(m.name)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'drums': case 'drumbank': {
          // one instrument ("drums") or a whole bank ("drumbank": rows {BD: 'x...'}; missing rows are cleared)
          const did = a.mod && E.mods[a.mod]?.INST ? a.mod : 'drums', m = E.mods[did]; if (!m) break;
          const bi = a.pat == null ? (m.view ?? m.cur) : patIx(a.pat); if (bi < 0) break;
          const rows = a.do === 'drumbank' ? Object.fromEntries(m.INST.map(ins => [ins, (a.rows || {})[ins] || ''])) : { [String(a.inst).toUpperCase()]: a.pattern };
          const changed = [];
          for (const [ins, txt] of Object.entries(rows)) { const r = m.INST.indexOf(ins); if (r < 0) continue; const pat = String(txt || '').padEnd(16, '.').slice(0, 16); for (let s = 0; s < 16; s++) { const v = pat[s] === 'X' ? 2 : (pat[s] === 'x' || pat[s] === 'o') ? 1 : 0; if (v !== m.pats[bi][r][s]) changed.push([r, s, v]); } }
          if (!changed.length) break;
          const L = 'ABCDEFGH'[bi], other = bi !== m.cur;
          if (other) { await HU.aiPoint(m.ui.pbs[bi], did, `edit drum pattern ${L}`); m.view = bi; m.ui.renderGrid(); }
          await HU.aiCells(changed.map(([r, s]) => m.ui.cells[r][s]), did, a.do === 'drumbank' ? `write drum pattern ${L}` : `write ${a.inst} pattern`, i => { const [r, s, v] = changed[i]; m.pats[bi][r][s] = v; m.ui.renderGrid(); }, a.fast ? 25 : 70);
          if (other) { m.view = null; m.ui.renderGrid(); }
          A.log('act', a.do === 'drumbank' ? `<b>${did === 'drums' ? 'drums' : esc(m.name)}</b> pattern ${L}: ${esc(Object.entries(rows).filter(([, v]) => v && /[xX]/.test(v)).map(([k]) => k).join(' '))}${a.why ? ' · ' + esc(a.why) : ''}` : `<b>${did === 'drums' ? 'drums' : esc(m.name)}</b> ${esc(a.inst)} ${esc(rows[String(a.inst).toUpperCase()])}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'mute': {
          const did = a.mod && E.mods[a.mod]?.INST ? a.mod : 'drums', m = E.mods[did]; if (!m) break;
          const r = m.INST.indexOf(String(a.inst).toUpperCase()); if (r < 0) break;
          if (m.mute[r] === !!a.on) break;
          await HU.aiPoint(m.ui.labels[r], did, `${a.on ? 'mute' : 'unmute'} ${a.inst}${did === 'drums' ? '' : ' on ' + m.name}`);
          m.mute[r] = !!a.on; m.ui.renderGrid();
          A.log('act', `<b>${a.on ? 'mute' : 'unmute'}</b> ${esc(a.inst)}${did === 'drums' ? '' : ' (' + esc(m.name) + ')'}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'transport': {
          if (!!a.run === E.running) break;
          const btn = UI.modEls.clock.querySelector('button');
          await HU.aiPoint(btn, 'clock', a.run ? 'start the clock' : 'stop the clock');
          a.run ? E.start() : E.stop(); A.log('act', `<b>${a.run ? 'start' : 'stop'}</b> clock`); break;
        }
        case 'route': { // send a module's output into a free mixer channel (adds a mixer if every channel is taken)
          let port = a.port || 'OUT', srcMod = a.mod;
          for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === srcMod && c.from.port === port && isFx(c.to.mod)); if (!c) break; srcMod = c.to.mod; port = 'OUT'; }
          const ex = E.cables.find(c => c.from.mod === srcMod && c.from.port === port && E.mods[c.to.mod]?.kind === 'Mixer');
          let mix, ch;
          if (ex) { mix = ex.to.mod; ch = +ex.to.port.slice(2); }
          else if (a.ch) { mix = 'mixer'; ch = a.ch; }
          else if (MIXCH[a.mod] && !E.findCable('mixer', 'IN' + MIXCH[a.mod])) { mix = 'mixer'; ch = MIXCH[a.mod]; }
          else { const f = freeSlot(); if (f) [mix, ch] = f; else { mix = await addMixer(h); ch = 1; } }
          if (!mix) break;
          if (!ex) await run({ do: 'patch', from: `${srcMod}.${port}`, to: `${mix}.IN${ch}`, why: a.why || 'into the mix' }, h);
          if (a.level != null) await run({ do: 'knob', mod: mix, key: 'l' + ch, to: a.level }, h);
          if (a.send != null) await run({ do: 'knob', mod: mix, key: 's' + ch, to: a.send }, h);
          break;
        }
        case 'mod': { // drop a modulation cable on a knob, then open up its depth
          const from = split(a.from), [tm, tk] = String(a.to).split('.'), m = E.mods[tm], p = m?.params[tk];
          if (!p || !E.mods[from.mod]?.outs[from.port]) { A.log('err', `skipped modulation ${esc(a.from)} → ${esc(a.to)} (no such knob or output)`); break; }
          if (!p.canMod) { A.log('err', `skipped modulation: ${esc(m.name)} ${esc(p.label)} cannot be modulated`); break; }
          const to = { mod: tm, port: '@' + tk }, d = clamp(a.depth ?? 0.25, -1, 1);
          { const old = E.findCable(tm, to.port); remember({ kind: 'patch', to, prev: old && { from: { ...old.from }, to: { ...old.to } }, h }); }
          if (!E.findCable(tm, to.port)) E.setModDepth(tm, tk, 0);
          await HU.aiPatch(from, to, `modulate ${m.name} ${p.label}`);
          await modDepthTo(HU, tm, tk, d, a.ms);
          A.log('act', `<b>modulate</b> ${esc(m.name)} ${esc(p.label)} with ${esc(E.mods[from.mod].name)} ${from.port}, depth ${d >= 0 ? '+' : ''}${Math.round(d * 100)}%${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'moddepth': {
          const m = E.mods[a.mod], p = m?.params[a.key]; if (!p || !E.findCable(a.mod, '@' + a.key)) break;
          const d0 = p.modDepth, d = clamp(a.depth, -1, 1); if (Math.abs(d - d0) < 0.01) break;
          await modDepthTo(HU, a.mod, a.key, d, a.ms);
          A.log('act', `<b>mod depth</b> ${esc(m.name)} ${esc(p.label)} ${Math.round(d0 * 100)}% → ${Math.round(d * 100)}%${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'unmod': { const c = E.findCable(a.mod, '@' + a.key); if (c) { await HU.aiUnpatch(c, `stop modulating ${E.mods[a.mod].params[a.key].label}`); A.log('act', `<b>unmodulate</b> ${esc(E.mods[a.mod].name)} ${esc(E.mods[a.mod].params[a.key].label)}${a.why ? ' · ' + esc(a.why) : ''}`); } break; }
        case 'insert': { // put an effect after a module's output, before wherever that output went
          if (!Mods.TYPES[a.type] || !E.mods[a.into]) { A.log('err', `skipped insert ${esc(a.type)} after ${esc(a.into)}`); break; }
          if (E.order.length >= 32) { A.log('err', 'the rack is full (32 modules), skipped the effect'); break; }
          if (a.ifBare) { // only if this output still goes straight into the mixer (directive 1B: every sound through an effect)
            if (PROC.has(E.mods[a.into].kind)) break;
            const c0 = E.cables.find(c => c.from.mod === a.into && c.from.port === (a.port || 'OUT') && c.to.port[0] !== '@');
            if (!c0 || E.mods[c0.to.mod]?.kind !== 'Mixer') break;
            if (a.lazy) { const f = fullFx(a.into, A.prof, a.port); a = { ...a, type: f.type, set: f.set, why: f.why }; }
          }
          let cur = { mod: a.into, port: a.port || 'OUT' };
          for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod)); if (!c) break; cur = { mod: c.to.mod, port: 'OUT' }; }
          const dest = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && c.to.port[0] !== '@');
          const id = a.id && !E.mods[a.id] ? a.id : E.newId(Mods.TYPES[a.type].prefix);
          await run({ do: 'add', type: a.type, id, why: a.why || `${Mods.TYPES[a.type].label} on ${E.mods[a.into].name}` }, h);
          if (!E.mods[id]) break;
          for (const [k, v] of Object.entries(a.set || {})) if (E.mods[id].params[k]) E.mods[id].params[k].setNorm(normFor(E.mods[id].params[k], v) ?? E.mods[id].params[k].n);
          if (dest) await run({ do: 'patch', from: `${id}.OUT`, to: `${dest.to.mod}.${dest.to.port}`, why: 'the effect takes over the old path' }, h);
          await run({ do: 'patch', from: `${cur.mod}.${cur.port}`, to: `${id}.IN`, why: `${E.mods[cur.mod].name} into ${E.mods[id].name}` }, h);
          if (!dest) await run({ do: 'route', mod: id, level: 0.5, send: 0.2 }, h);
          for (const k of Object.keys(a.set || {}).slice(0, 2)) await run(K(id, k, a.set[k]), h); // show the two settings that matter most
          break;
        }
        case 'type': { // type a line into Scrawl, a few characters at a time, so you can watch it being written
          const m = E.mods[a.mod]; if (!m?.setLine) break;
          await HU.aiPoint(UI.modEls[a.mod]?.querySelectorAll('.scrawl-in')[a.lane] || UI.modEls[a.mod]?.querySelector('.nm'), a.mod, `type lane ${a.lane + 1} of ${m.name}`);
          const txt = String(a.text || ''), n = Math.min(6, Math.max(1, Math.ceil(txt.length / 4)));
          for (let k = 1; k <= n; k++) { m.setLine(a.lane, txt.slice(0, Math.ceil(txt.length * k / n)) + (k < n ? m.lines[a.lane].slice(Math.ceil(txt.length * k / n)) : '')); if (k < n) await new Promise(z => setTimeout(z, 60 * (UI.speed || 1))); }
          A.log('act', `<b>type</b> ${esc(m.name)} lane ${a.lane + 1}: <code>${esc(txt)}</code>${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'chords': { // write a progression into Dial
          const m = E.mods[a.mod]; if (!m?.setProg) break;
          await HU.aiPoint(UI.modEls[a.mod]?.querySelector('canvas') || UI.modEls[a.mod]?.querySelector('.nm'), a.mod, `write chords into ${m.name}`);
          m.setProg(a.prog); A.log('act', `<b>chords</b> ${esc(m.name)}: ${esc(a.prog.map((c, i) => m.chordLabel(i)).join(' → '))}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'drummute': { // mute or unmute one drum of the drum machine (for a voice that replaces it)
          const d = E.mods[a.mod || 'drums'], I = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RS', 'CB', 'CY'].indexOf(a.inst); if (!d?.mute || I < 0) break;
          d.mute[I] = !!a.on; if (a.by && E.mods[a.by]) E.mods[a.by].took = !!a.on; d.ui?.renderGrid?.(); A.log('act', `<b>${a.on ? 'mute' : 'unmute'}</b> ${esc(d.name)} ${esc(a.inst)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'bounce': { // record a part onto a Bounce track; when the loop is on tape, run a.then (remove the original)
          const B = E.mods[a.mod], k = a.track; if (!B?.record || !E.mods[a.from.split('.')[0]]) break;
          await run({ do: 'patch', from: a.from, to: `${a.mod}.IN${k + 1}`, why: 'the part goes to tape as well' }, h);
          if (a.gain != null) B.params['t' + (k + 1)].setNorm(clamp(a.gain));
          if (a.then?.length) B.after[k] = () => { if (E.mods[a.mod]) runAll(a.then); };
          B.record(k, a.bars); A.log('act', `<b>bounce</b> ${esc(E.mods[a.from.split('.')[0]].name)} → ${esc(B.name)} track ${k + 1}, ${a.bars} bar${a.bars > 1 ? 's' : ''}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'stages': {
          const m = E.mods[a.mod]; if (!m?.setStages) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `program ${m.name}'s stages`);
          m.setStages(a.stages); A.log('act', `<b>stages</b> ${esc(m.name)}: ${esc(a.stages.map(s => (s.gate === 'REST' ? '–' : s.deg) + (s.pul > 1 ? '×' + s.pul : '') + (s.rat > 1 ? 'r' : '')).join(' '))}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'scribe': {
          const m = E.mods[a.mod || 'scribe']; if (!m?.draw) break;
          m.draw(a.shape || 'CIRCLE'); A.log('act', `<b>scribe</b> ${esc(m.name)} draws a ${esc((a.shape || 'circle').toLowerCase())}`);
          break;
        }
        case 'performer': {
          const m = E.mods[a.mod], l = (a.lane || 1) - 1; if (!m?.setPreset || !LFO.PRESETS[a.preset]) break;
          const nx = LFO.PRESETS[a.preset]();
          if (m.ui?.cells) await HU.aiCells(m.ui.cells[l], a.mod, `${m.name} lane ${l + 1}: ${a.preset}`, i => { m.lanes[l][i] = nx[i]; m.ui.render(); }, 45);
          m.lanes[l] = nx; m.preset[l] = a.preset; m.ui?.render?.();
          A.log('act', `<b>performer</b> ${esc(m.name)} lane ${l + 1} → ${esc(a.preset)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'build': {
          const m = E.mods[a.mod]; if (!m?.startBuild) break;
          if (m.ui?.btn) await HU.aiPoint(m.ui.btn, a.mod, `${m.name}: build over ${a.bars || m.params.bars.choice}`);
          if (m.startBuild(a.bars)) A.log('act', `<b>build</b> ${esc(m.name)} rises over ${a.bars || m.params.bars.choice}${typeof (a.bars) === 'number' ? ' bars' : ''}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'fire': {
          const m = E.mods[a.mod]; if (!m?.fire) break;
          await HU.aiPoint(UI.modEls[a.mod].querySelector('.nm'), a.mod, `${m.name}: ${a.type || 'glitch'}`);
          m.fire(E.ctx.currentTime + 0.05, a.type, a.beats); A.log('act', `<b>glitch</b> ${esc(m.name)} ${esc(a.type || m.params.type.choice)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'cdj': { // press a button on a CDJ deck (cdj.js): the hand goes to the button, the button lights up
          const m = E.mods[a.mod || 'cdj'], d = a.deck | 0; if (!m?.djOp) break;
          const bk = { start: 'play', stop: 'play', hot: 'hot' + (a.arg | 0), delhot: 'hot' + (a.arg | 0), loopoff: 'loop', unroll: 'roll', spin: 'brake', jump: (a.arg || 1) < 0 ? 'jumpb' : 'jumpf', bend: (a.arg || 0) < 0 ? 'bendm' : 'bendp' }[a.op] || a.op;
          const el = m.ui?.btns?.[d]?.[bk]; await HU.aiPoint(el?.isConnected ? el : UI.modEls[m.id].querySelector('.nm'), m.id, `${m.name} ${'AB'[d]}: ${a.label || a.op}`);
          const r = m.djOp(d, a.op, a.arg);
          if (r) A.log('act', `<b>deck ${'AB'[d]}</b> ${esc(r)}${a.why ? ' · ' + esc(a.why) : ''}`);
          break;
        }
        case 'wait': await UI.sleep((a.sec || 1) * 1000); break;
        default: A.log('err', `skipped unknown action "${esc(a.do)}"`);
      }
    } catch (e) { if (A.abort) return; console.error(e); A.log('err', 'action failed: ' + esc(e.message)); } // a stopped AI's half-done move is dropped quietly
  }
  A.run = run;
  // turn a modulation depth with the hand on the knob, so the coloured ring visibly grows or shrinks
  async function modDepthTo(HU, mod, key, d, ms) {
    const el = UI.knobs[mod + '.' + key], p = E.mods[mod].params[key];
    if (el) { const c = UI.elCenter(el.querySelector('.dial')); await HU.handTo(c.x, c.y, `${E.mods[mod].name} · ${p.label} mod depth`); el.classList.add('ai'); }
    const d0 = p.modDepth, prog = UI.clock(ms ?? 500 + Math.abs(d - d0) * 900);
    await new Promise(res => { const st = () => { const k = prog(); E.setModDepth(mod, key, d0 + (d - d0) * k); k < 1 ? requestAnimationFrame(st) : res(); }; st(); });
    E.setModDepth(mod, key, d);
    if (el) setTimeout(() => el.classList.remove('ai'), 1200);
  }
  const FXK = new Set(Object.keys(FX.TYPES)), MODK = new Set(Object.keys(LFO.TYPES)), LOGK = new Set(['Logic', 'Edge', 'Compare', 'Flip', 'Count', 'Timing']);
  const isFx = id => FXK.has(E.mods[id]?.kind) || E.mods[id]?.kind === 'Strata' || E.mods[id]?.kind === 'Treadle' || E.mods[id]?.kind === 'Kiln';
  function freeChannel() { for (let i = 1; i <= 8; i++) if (!E.findCable('mixer', 'IN' + i)) return i; return 8; }
  const patIx = v => typeof v === 'number' ? (v >= 0 && v < 8 ? v | 0 : -1) : 'ABCDEFGH'.indexOf(String(v || '').toUpperCase().trim());
  const kindIs = (id, ...k) => k.includes(E.mods[id]?.kind);
  const U_scroll = el => { if (UI.follow && el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' }); };
  function freeSlot() {
    for (const id of E.order) if (kindIs(id, 'Mixer')) for (let i = 1; i <= 8; i++) if (!E.findCable(id, 'IN' + i)) return [id, i];
    return null;
  }
  async function addMixer(h = 0) {
    const port = ['IN', 'IN2', 'IN3', 'IN4'].find(p => !E.findCable('monitor', p));
    if (!port) { A.log('err', 'every mixer channel and monitor input is taken'); return null; }
    const id = E.newId('mixer');
    await run({ do: 'add', type: 'Mixer', id, why: 'every channel is taken, so add another mixer' }, h);
    await run({ do: 'patch', from: `${id}.OUT`, to: `monitor.${port}`, why: 'second mixer to the speakers' }, h);
    return id;
  }
  // Two hands, each with its own queue: lists on the same hand take turns, the two hands work at the same time.
  // With two hands on, back-to-back knob turns on different knobs are shared out so both hands turn at once.
  const handLock = [Promise.resolve(), Promise.resolve()], handBusy = [0, 0];
  // ----- undo: every knob turn and patch the AI makes is remembered, grouped by the list it came from -----
  const group = [0, 0], groupName = [null, null]; let groupN = 0;
  const history = [];
  function remember(x) { history.push({ ...x, g: group[x.h] || 0, name: groupName[x.h] || null, L: E.V, t: performance.now() }); if (history.length > 400) history.shift(); }
  // the opposite of undo: reward the AI's last move so it picks moves like it more often
  A.like = function () {
    const last = [...history].reverse().find(x => x.name);
    if (!last) { A.log('sys', 'the AI has not made a move yet to like'); return; }
    const q = A.q[last.name] || { v: 0, n: 0 }; q.v += 0.35 * (1 - q.v); q.n++; A.q[last.name] = q; saveQ(); drawSkills();
    A.log('sys', `you liked the AI's move "<b>${esc(last.name)}</b>": it will reach for it more often (value ${q.v.toFixed(2)})`);
  };
  A.undo = function () {
    const last = history[history.length - 1]; if (!last) { A.log('sys', 'nothing of the AI\'s to undo yet'); return; }
    const batch = []; while (history.length && history[history.length - 1].g === last.g) batch.push(history.pop());
    let n = 0;
    for (const x of batch) E.within(x.L, () => {
      if (x.kind === 'knob') { const p = E.mods[x.mod]?.params[x.key]; if (p) { p.setNorm(x.from); n++; } }
      else if (x.kind === 'patch') { const c = E.findCable(x.to.mod, x.to.port); if (c) E.disconnect(c); if (x.prev && E.mods[x.prev.from.mod]) E.connect(x.prev.from, x.prev.to); n++; }
    });
    const name = batch.find(x => x.name)?.name;
    if (name) { const q = A.q[name] || { v: 0, n: 0 }; q.v += 0.35 * (-1 - q.v); q.n++; A.q[name] = q; saveQ(); drawSkills(); }
    A.log('sys', `you undid the AI's last move${name ? ` "<b>${esc(name)}</b>"` : ''}: ${n} change${n === 1 ? '' : 's'} put back${name ? '. It learned you did not like that move.' : ''}`);
  };
  const isKnob = a => a && a.do === 'knob';
  function runAll(list, h = 0) {
    h = UI.twoHands ? h : 0;
    const go = handLock[h].then(async () => {
      handBusy[h]++; group[h] = ++groupN; groupName[h] = A.curMove || null; A.curMove = null;
      try {
        for (let i = 0; i < list.length; i++) {
          if (A.abort) return;
          const a = list[i], b = list[i + 1], o = 1 - h;
          if (UI.twoHands && isKnob(a) && isKnob(b) && !(a.mod === b.mod && a.key === b.key) && !handBusy[o]) {
            // the free hand takes the second knob
            const other = runAll([b], o);
            await Promise.all([run(a, h), other]); i++;
          } else await run(a, h);
        }
      } finally { handBusy[h]--; setTimeout(() => { if (!handBusy[h]) UI.handOff(h); }, 1500); }
    });
    handLock[h] = go.catch(() => {});
    return go;
  }
  // Switch the layer the hands work on (and the view) once both hands have finished what they are doing.
  // Work queued after this lands on the new layer.
  A.pendingView = null;
  const viewTarget = () => A.pendingView ?? E.L; // the layer the AI is working on (or about to)
  function toLayer(L, why) {
    if (!E.hasLayer(L) || viewTarget() === L) return Promise.resolve();
    A.pendingView = L;
    const go = Promise.all([handLock[0], handLock[1]]).then(() => {
      // the view follows the AI unless you picked a layer to watch, or both are on screen
      if (UI.pinView || UI.split) { if (E.L !== L) { E.L = L; if (UI.split) UI.showLayer(L); A.log('sys', `working on <b>${E.layerName(L)}</b>${why ? ' · ' + esc(why) : ''}`); } }
      else if (E.V !== L) { UI.showLayer(L); A.log('sys', `now on <b>${E.layerName(L)}</b>${why ? ' · ' + esc(why) : ''}`); }
      if (A.pendingView === L) A.pendingView = null;
    });
    handLock[0] = handLock[1] = go.catch(() => {});
    return go;
  }
  A.toLayer = toLayer; A.viewTarget = viewTarget;
  // Give Layer B its own character: same key and tempo, different voices, kit and space (choruses live there)
  function contrastActs(p) {
    const acts = [{ do: 'say', text: 'Giving Layer B a contrasting sound: different voice models, kit and space, so the switch to it feels like a lift.' }];
    const out = id => E.cablesFrom(id, 'OUT').length > 0;
    for (const id of E.order) {
      const m = E.mods[id];
      if (m.kind === 'Analog' && out(id)) {
        if (m.params.model.choice !== 'ACID') acts.push(K(id, 'model', pick(Mods.MODELS.filter(x => x !== 'ACID' && x !== m.params.model.choice)), 'a different voice model for this layer'));
        acts.push(K(id, 'cutoff', clamp(m.params.cutoff.n + 0.08 + rnd() * 0.08), 'a little brighter'));
      }
      if (m.kind === 'Titan' && out(id)) acts.push(K(id, 'cut', clamp(m.params.cut.n + 0.1), 'open the bass up'));
      if (m.kind === 'Bodies' && out(id)) acts.push(K(id, 'model', pick(['MARIMBA', 'STRING', 'MEMBRANE'].filter(x => x !== m.params.model.choice)), 'a different body'));
      if (m.kind === 'StepSeq' && E.cablesFrom(id, 'NOTE').length && +m.params.oct.choice >= 3 && +m.params.oct.choice <= 3 && rnd() < 0.5) acts.push(K(id, 'oct', '4', 'lift the line an octave on this layer'));
    }
    const gk = (Genres.get(p.genre)?.kits || Mods.KITS.slice(0, 4)).filter(k => k !== E.mods.drums?.params.kit.choice);
    if (E.mods.drums && routed('drums') && gk.length) acts.push(K('drums', 'kit', pick(gk), 'a different kit for this layer'), K('drums', 'drive', clamp(E.mods.drums.params.drive.n + 0.1), 'a bit more punch'));
    if (E.mods.mixer) acts.push(K('mixer', 'verb', clamp(E.mods.mixer.params.verb.n + 0.08), 'a wider space'), K('mixer', 'dtime', pick(['1/8', '3/16', '1/4']), 'a different echo'));
    if (E.mods.sc808 && routed('sc808')) { const name = pick(Object.keys(SC808.GROOVES).filter(k => k !== 'sparse')), G = SC808.GROOVES[name]; acts.push(...sc808Groove(name, p.tr.chaos * 0.5, `a new 808 groove for this layer: ${G.why}`), K('sc808', 'congas', clamp(E.mods.sc808.params.congas.n + (rnd() - 0.5) * 0.3), 'retune the congas for this layer')); }
    if (E.order.length < 24 && rnd() < 0.5) acts.push(...newLayer(p, new Set(CORE_IDS), false));
    else if (E.order.length < 22 && rnd() < (Genres.get(p.genre)?.fam === 'edm' ? 0.4 : 0.2)) acts.push(...(!E.mods.tumbler && rnd() < 0.5 ? tumblerLayer(p) : weaveLayer(p)));
    return acts;
  }
  // duplicate the finished Layer A into Layer B, then make B its own system
  async function buildLayerB(p) {
    A.stateName = 'Building Layer B';
    const n = Layers.duplicate(0, 1);
    A.log('sys', `duplicated the whole rack (${n} modules, ${E.layers[1].cables.length} cables) into <b>Layer B</b>, a second independent modular system`);
    A.think('Building Layer B', 'Layer B is a full copy of the rack. I am giving it a contrasting sound for the choruses; the song will crossfade between the two layers.');
    await toLayer(1, 'giving Layer B its own sound');
    await runAll(contrastActs(p));
    if (A.abort) return;
    const f = [...Theory.unfart('Layer B: no farty synths'), ...Mix.ungrate('Layer B')]; if (f.length) await runAll(f);
    if (Mix.on && !A.abort) await Mix.pass({ L: 1, why: 'balance Layer B' });
    await toLayer(0, 'back to Layer A to start the song');
  }

  // ======================= READING THE BRIEF =======================
  const GENRES = {
    acid: /acid|303|squelch|rave/i, dubstep: /dubstep|wobble|brostep|riddim|growl|massive|bass music/i, dnb: /drum ?(and|&|n|'n') ?bass|dnb|jungle|breakbeat|neuro/i,
    chip: /chip|8[- ]?bit|game ?boy|nes\b|retro game|video game/i, ambient: /ambient|drone|meditat|soundscape|pad/i, noise: /noise|harsh|power electronics|geiger|radiation|industrial/i,
    house: /house|disco|garage/i, trap: /trap|hip ?hop|boom ?bap/i, experimental: /serge|west coast|buchla|experimental|generative|modular|physical model/i, techno: /techno|warehouse|berlin|minimal/i
  };
  function parseBrief(task, persona) {
    const both = task + ' ' + persona;
    const t = (re, s = both) => re.test(s);
    const tr = {
      aggression: clamp((t(/aggress|hard|heavy|brutal|violent|angry|rage|punish|banger|hit/i) ? 0.55 : 0.15) + (t(/distort|loud|filthy|dirty|nasty|metal|punk/i) ? 0.3 : 0) + (t(/very|extremely|super|insanely/i) ? 0.1 : 0)),
      chaos: clamp((t(/noise|chaos|random|glitch|unpredict|weird|wild|mad|insane/i) ? 0.55 : 0.12) + (t(/experiment|avant|abstract/i) ? 0.25 : 0)),
      calm: t(/calm|gentle|soft|meditat|chill|dreamy|sooth|relax|quiet|subtle/i) ? 0.7 : 0.1,
      melodic: t(/melod|pretty|beautiful|harmon|jazz|lyric|romantic|emotional/i) ? 0.7 : 0.25,
      dark: t(/dark|evil|sinister|gloom|doom|menac/i) ? 0.3 : t(/bright|happy|uplift|euphor|sunny|joy/i) ? -0.3 : 0
    };
    let genre = Genres.detect(task, persona);
    if (!genre) for (const [g, re] of Object.entries(GENRES)) if (re.test(task)) { genre = g; break; }
    if (!genre) for (const [g, re] of Object.entries(GENRES)) if (re.test(persona)) { genre = g; break; }
    if (!genre) genre = t(/edm|club|dance|banger/i) ? (tr.aggression > 0.5 ? 'dubstep' : 'house') : 'techno';
    let mode = 'design';
    if (/perform|play|live|set\b|jam|show|gig|concert|improvis/i.test(task)) mode = 'perform';
    else if (!/design|make|create|build|patch|program|sound|bass|lead|pad|preset|beat|groove/i.test(task) && /more|less|darker|brighter|faster|slower|harder|softer|louder|quieter|add|remove|bring|drop|tweak|change/i.test(task)) mode = 'tweak';
    let dur = 0; const dm = task.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h\b|minutes?|mins?|m\b|seconds?|secs?|s\b)/i);
    if (dm) { const v = parseFloat(dm[1]), u = dm[2].toLowerCase(); dur = u[0] === 'h' ? v * 3600 : u[0] === 'm' ? v * 60 : v; }
    // accompany: the player (or a deck) leads and the band follows them through Duet (duet.js)
    const listen = /\b(guitar|bass guitar|strum|acoustic|uke|ukulele|mandolin|banjo)\b/i.test(task) ? 'GUITAR' : /\b(synth|keys|keyboard|piano|organ|pad|rhodes)\b/i.test(task) ? 'SYNTH' : /\b(track|song|record|mix|deck|cdj|dj|mp3|vinyl|music)\b/i.test(task) ? 'TRACK' : 'AUTO';
    if (/accompan|play(ing)? along|jam (with|along)|back (me|my)\b|backing (band|me|for)|follow (me|my|along|the (deck|track|record))|listen(ing)? to (me|my|the (deck|track|record))|play(s)? with me|join (me|in)|duet with/i.test(task)) mode = 'accompany';
    const fromDeck = mode === 'accompany' && /\b(deck|cdj|dj|the track|a track|the record|the song playing|vinyl)\b/i.test(task);
    if (mode === 'perform' && !dur) dur = 5 * 60;
    if (mode === 'design' && dur) mode = 'perform';
    const complex = (/complex|layer|rich|dense|epic|full|big|song|arrang|orchestr|massive|huge/i.test(task) ? 2 : 0) + (mode === 'perform' ? 1 : 0) + (tr.chaos > 0.6 ? 1 : 0);
    const songWanted = /song|arrang|structure|verse|chorus/i.test(task);
    const focus = { bass: /bass/i.test(task), lead: /lead|melod/i.test(task), drums: /drum|beat|groove|rhythm/i.test(task), pad: /pad|drone/i.test(task) };
    const flavour = genre === 'ambient' && mode !== 'tweak' ? Genres.flavour(task, persona, tr) : null; // Boards of Canada, Tim Hecker or SAW2
    if (mode === 'accompany' && !Genres.detect(task, persona) && !Object.values(GENRES).some(re => re.test(task + ' ' + persona))) genre = listen === 'GUITAR' ? 'rock' : listen === 'SYNTH' ? 'synthwave' : 'pop';
    return { genre, flavour, mode, dur: Math.min(dur, 3 * 3600), tr, focus, task, persona, complex: Math.min(3, complex), songWanted, listen, fromDeck };
  }

  // ======================= PATTERN WRITERS =======================
  // ======================= COMPOSER =======================
  // Each line gets a freshly chosen rhythm, a pitch idea and a way of developing it, and is
  // checked against the lines written recently so the AI does not keep writing the same thing.
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const wpick = list => { let r = rnd() * list.reduce((s, x) => s + x[1], 0); for (const [v, w] of list) if ((r -= w) <= 0) return v; return list[0][0]; };
  const RHYTHMS = {
    euclid(d) { const k = clamp(Math.round(4 + d * 9 + ri(-1, 1)), 3, 13), rot = ri(0, 15), o = []; for (let i = 0; i < 16; i++) o.push(Math.floor((i + 1) * k / 16) > Math.floor(i * k / 16)); return { on: o.map((_, i) => o[(i + rot) % 16]), name: `euclidean ${k}-in-16 rhythm` }; },
    additive(d) { const g = []; let s = 0; while (s < 16) { const x = Math.min(16 - s, wpick([[2, 2], [3, 3], [4, 1]])); g.push(x); s += x; } const on = Array(16).fill(false); let q = 0; for (const x of g) { on[q] = true; for (let i = 1; i < x; i++) if (rnd() < d * 0.45) on[q + i] = true; q += x; } return { on, name: `${g.join('+')} grouping` }; },
    callResponse(d) { const h = Array.from({ length: 8 }, (_, i) => i === 0 || rnd() < 0.25 + d * 0.5), a = h.map(v => rnd() < 0.22 ? !v : v); return { on: [...h, ...a], name: 'call-and-response rhythm' }; },
    driving(d) { const on = Array(16).fill(true), n = ri(1, Math.max(2, Math.round(7 - d * 5))); for (let i = 0; i < n; i++) on[ri(1, 15)] = false; return { on, name: 'driving 16ths' }; },
    syncopated(d) { const on = Array.from({ length: 16 }, (_, i) => rnd() < (i % 4 === 0 ? 0.3 : i % 2 ? 0.4 + d * 0.35 : 0.3 + d * 0.2)); on[ri(0, 3)] = true; return { on, name: 'syncopated rhythm' }; },
    dotted(d) { const on = Array(16).fill(false), gap = pick([3, 3, 5, 6]), st = ri(0, 2); for (let i = st; i < 16; i += gap) on[i] = true; for (let i = 0; i < 16; i++) if (!on[i] && rnd() < d * 0.25) on[i] = true; return { on, name: `dotted rhythm (every ${gap} steps)` }; },
    sparse(d) { const on = Array(16).fill(false), n = ri(3, 4 + Math.round(d * 3)); on[pick([0, 0, 2, 3])] = true; for (let k = 1; k < n; k++) on[ri(0, 15)] = true; return { on, name: 'sparse rhythm' }; }
  };
  const TRANSFORMS = {
    transposed: m => { const t = pick([-3, -2, -1, 1, 2, 3, 4]); return m.map(v => v + t); },
    inverted: m => m.map(v => 2 * m[0] - v),
    reversed: m => m.slice().reverse(),
    repeated: m => m.slice(),
    widened: m => m.map(v => m[0] + (v - m[0]) * 2),
    'with a new ending': m => { const o = m.slice(); o[o.length - 1] += pick([-2, -1, 1, 2, 4]); return o; }
  };
  const PITCH = {
    motif(pos, R) {
      const len = ri(2, 5); let v = ri(R.lo + 1, R.mid); const m = [v];
      for (let i = 1; i < len; i++) { v += wpick([[1, 3], [-1, 3], [2, 2], [-2, 2], [3, 1], [-3, 1], [4, 0.6], [5, 0.3], [0, 1]]); m.push(v); }
      if (m.every(x => x === m[0])) m[m.length - 1] += pick([2, -2, 3, 4]);
      const out = [], plan = []; let cur = m;
      while (out.length < pos.length) { out.push(...cur); const t = pick(Object.keys(TRANSFORMS)); plan.push(t); cur = TRANSFORMS[t](rnd() < 0.6 ? m : cur); }
      return { deg: out.slice(0, pos.length), name: `a ${len}-note motif, then ${[...new Set(plan.slice(0, 2))].join(' and ')}` };
    },
    walk(pos, R) {
      let v = ri(R.lo, R.mid), dir = rnd() < 0.5 ? 1 : -1;
      const deg = pos.map(() => { if (rnd() < 0.28) dir = -dir; v += dir * wpick([[1, 4], [2, 2], [0, 1], [3, 1], [4, 0.5], [6, 0.3]]); if (v > R.hi) { v = R.hi - 1; dir = -1; } if (v < R.lo) { v = R.lo + 1; dir = 1; } return v; });
      return { deg, name: 'a wandering line with the odd leap' };
    },
    arp(pos, R) {
      const prog = pick([[0, 5, 3, 4], [0, 3], [0, -2, -3, -4], [0, 4, 5, 3], [0, 2, 5, 4], [0, -1], [0, 5, 1, 4], [0, 3, 6, 2], [0, 6, 5, 4]]).map(x => x + R.base);
      const shape = pick(['rising', 'falling', 'up-down', 'random', 'skipping']), T = [0, 2, 4, 6];
      const deg = pos.map((p, i) => { const ch = prog[Math.floor(p / 16 * prog.length)]; const k = shape === 'rising' ? i % 4 : shape === 'falling' ? 3 - i % 4 : shape === 'up-down' ? [0, 1, 2, 3, 2, 1][i % 6] : shape === 'skipping' ? [0, 2, 1, 3][i % 4] : ri(0, 3); return ch + T[k]; });
      return { deg, name: `${shape} arpeggios over a ${prog.length}-chord loop` };
    },
    contour(pos, R) {
      const shape = pick(['arch', 'valley', 'rising', 'falling', 'zigzag']);
      const f = { arch: x => Math.sin(x * Math.PI), valley: x => 1 - Math.sin(x * Math.PI), rising: x => x, falling: x => 1 - x, zigzag: x => Math.abs((x * 3) % 2 - 1) }[shape];
      return { deg: pos.map(p => Math.round(R.lo + f(p / 15) * (R.hi - R.lo)) + ri(-1, 1)), name: `${shape}-shaped line` };
    },
    pedal(pos, R) {
      const ped = R.base + (rnd() < 0.3 ? 7 : 0); let v = R.base + ri(2, 5);
      return { deg: pos.map((p, i) => { if (i % 2 === 0 || rnd() < 0.15) return ped; v = clamp(v + pick([-2, -1, 1, 2, 3]), R.lo, R.hi); return v; }), name: 'a melody bouncing off a pedal note' };
    }
  };
  const KINDS = {
    acid: { R: { lo: -3, hi: 9, mid: 3, base: 0 }, rh: [['driving', 3], ['syncopated', 2], ['euclid', 2], ['additive', 2], ['callResponse', 1]], pi: [['motif', 3], ['walk', 2], ['pedal', 3], ['arp', 1], ['contour', 1]], slide: 0.24, root: true },
    bass: { R: { lo: -3, hi: 7, mid: 2, base: 0 }, rh: [['euclid', 2], ['additive', 2], ['syncopated', 2], ['dotted', 2], ['sparse', 1], ['callResponse', 1]], pi: [['motif', 2], ['pedal', 3], ['walk', 1], ['arp', 1]], slide: 0.25, root: true },
    half: { R: { lo: -3, hi: 5, mid: 1, base: 0 }, rh: [['sparse', 3], ['dotted', 2], ['euclid', 1], ['additive', 1]], pi: [['pedal', 3], ['motif', 2], ['walk', 1]], slide: 0.3, root: true, dens: 0.25 },
    lead: { R: { lo: -2, hi: 11, mid: 5, base: 0 }, rh: [['callResponse', 2], ['syncopated', 2], ['additive', 2], ['euclid', 1], ['dotted', 1], ['sparse', 1], ['driving', 0.5]], pi: [['motif', 3], ['walk', 2], ['arp', 2], ['contour', 2], ['pedal', 1]], slide: 0.1 },
    chip: { R: { lo: -2, hi: 12, mid: 5, base: 0 }, rh: [['driving', 2], ['euclid', 2], ['additive', 1], ['callResponse', 2], ['syncopated', 1]], pi: [['arp', 3], ['motif', 2], ['contour', 1], ['walk', 1]], slide: 0.05 },
    pad: { R: { lo: -2, hi: 9, mid: 4, base: 0 }, rh: [['sparse', 3], ['dotted', 1], ['callResponse', 1]], pi: [['arp', 2], ['motif', 1], ['contour', 1], ['walk', 1]], slide: 0.3, calm: true }
  };
  const recentLines = [];
  const same = (a, b) => a.reduce((s, v, i) => s + (v === b[i] ? 1 : 0), 0) / 16;
  function compose(kind, p) {
    const K0 = KINDS[kind] || KINDS.lead, ch = p?.tr?.chaos ?? 0.2, ag = p?.tr?.aggression ?? 0.3;
    const d = clamp((K0.dens ?? 0.5) + (rnd() - 0.5) * 0.5 + ch * 0.2 - (p?.tr?.calm ?? 0) * 0.2);
    let best = null;
    for (let tries = 0; tries < 8; tries++) {
      const rName = wpick(K0.rh), pName = wpick(K0.pi), rh = RHYTHMS[rName](d);
      if (rh.on.filter(Boolean).length < 2) rh.on[0] = rh.on[8] = true;
      const pos = rh.on.map((v, i) => v ? i : -1).filter(i => i >= 0);
      const pc = PITCH[pName](pos, K0.R);
      const notes = Array(16).fill(null);
      pos.forEach((s, i) => { let v = pc.deg[i]; while (v > K0.R.hi + 2) v -= 7; while (v < K0.R.lo - 2) v += 7; notes[s] = clamp(Math.round(v), -7, 14); });
      if (K0.root) { notes[pos[0]] = K0.R.base; pos.forEach(s => { if (s % 8 === 0 && rnd() < 0.5) notes[s] = pick([0, 0, 4, 7, -3]); }); }
      const score = Math.max(0, ...recentLines.map(r => same(r, notes)));
      if (!best || score < best.score) best = { notes, pos, score, idea: `${pc.name} on a ${rh.name}` };
      if (score < 0.6) break;
    }
    const { notes, pos } = best;
    recentLines.push(notes); if (recentLines.length > 30) recentLines.shift();
    const accStyle = K0.calm ? 'none' : pick(['beats', 'random', 'offbeats', 'peaks']);
    const accents = pos.filter((s, i) => accStyle === 'beats' ? s % 4 === 0 && rnd() < 0.8 : accStyle === 'offbeats' ? s % 4 === 2 : accStyle === 'peaks' ? notes[s] >= Math.max(...pos.map(q => notes[q])) - 1 : accStyle === 'random' ? rnd() < 0.2 + ag * 0.25 : false);
    const slides = pos.filter(s => notes[s + 1] != null && rnd() < K0.slide * (0.7 + rnd() * 0.6));
    const probs = Array(16).fill(1), ratchets = Array(16).fill(1);
    pos.slice(1).forEach(s => { if (rnd() < 0.06 + ch * 0.2) probs[s] = pick([0.5, 0.65, 0.8]); if (!K0.calm && rnd() < 0.03 + ch * 0.08) ratchets[s] = pick([2, 2, 3]); });
    const len = (kind === 'lead' || kind === 'chip') && rnd() < 0.12 + ch * 0.25 ? pick([12, 14, 15, 10, 13, 7]) : 16;
    return { notes, accents, slides, probs, ratchets, len, idea: best.idea + (len < 16 ? `, ${len} steps long against the 16-step drums` : '') };
  }
  A.compose = compose;
  const acidLine = p => compose('acid', p);
  const bassLine = (p, half) => compose(half ? 'half' : 'bass', p);
  const melody = (p, kind = 'lead') => compose(kind, p);
  const SCALE_MOOD = { dark: ['MINOR', 'PHRYG', 'HARM', 'DORIAN', 'BLUES'], bright: ['MAJOR', 'DORIAN', 'PENT', 'BLUES', 'MINOR'], odd: ['WHOLE', 'HARM', 'PHRYG', 'BLUES', 'PENT'] };
  const scaleFor = (p, mood) => pick(SCALE_MOOD[mood || (p?.tr?.chaos > 0.6 && rnd() < 0.4 ? 'odd' : p?.tr?.dark > 0 ? 'dark' : rnd() < 0.5 ? 'dark' : 'bright')]);
  const rootAny = () => pick(DSP.NOTE_NAMES);
  // one key per design so every layer agrees; the first writer picks it, in the mood it asks for
  let songKey = null;
  const keyOf = (p, mood) => songKey || (songKey = { root: rootAny(), scale: scaleFor(p, mood) });
  const keyScale = (p, mood) => keyOf(p, mood).scale, keyRoot = p => keyOf(p).root;
  const DR = {
    four: { BD: 'X...x...X...x...', CP: '....x.......x...', CH: 'x.x.x.x.x.x.x.x.', OH: '..x...x...x...x.' },
    acid: { BD: 'X...x...X...x...', CP: '....x.......x...', CH: 'xxXxxxXxxxXxxxXx', OH: '..x...x...x...x.', RS: '...x......x...x.' },
    techno: { BD: 'X...x...X...x...', RS: '..x..x....x..x..', CH: '..x...x...x...x.', OH: '..x...x...x...x.', CP: '....x.......x...', LT: '.......x.......x' },
    half: { BD: 'X.........x.....', SD: '........X.......', CH: 'x.x.x.x.x.x.x.x.', OH: '..............x.' },
    dnb: { BD: 'X.........x.....', SD: '....X.......X...', CH: 'x.xxx.x.x.xxx.x.', OH: '......x.........' },
    trap: { BD: 'X......x..x.....', SD: '........X.......', CH: 'x.x.xxx.x.x.xxxx', OH: '..............x.' },
    chip: { BD: 'x...x...x...x...', SD: '....x.......x...', CH: '..x...x...x...x.' },
    noise: { BD: 'X..x..x...x.x..x', SD: '....X..x....X...', CP: '.x.....x..x.....', CY: 'x...............', CH: 'xxxxxxxxxxxxxxxx' },
    sparse: { RS: 'x.....x.....x...', CH: '........x.......' },
    house: { BD: 'x...x...x...x...', CP: '....x.......x...', CH: 'x.x.x.x.x.x.x.x.', OH: '..X...X...X...X.' }
  };
  // patch another module's rhythm into one of the SC-808's per-drum trigger inputs: a conga or tom that follows the
  // bass line's gates, a rhythm generator channel, the Geiger counter or a logic output. chance: how likely to do it
  function sc808Follow(chance) {
    if (rnd() > chance) return [];
    const evOut = (id, port) => E.mods[id]?.outs[port]?.jt === 'ev';
    const srcs = [['seq2', 'GATE', 'the low conga doubles the bass line'], ['seq1', 'GATE', 'a conga answers every lead note'], ['prime', 'T3', 'a rhythm generator channel plays a tom'], ['work', 'O3', 'a euclidean clock plays a conga'], ['geiger', 'TRIG', 'radioactive decays hit the rimshot'], ['marbles', 'TRIG', 'random gates play a conga'], ['timing', 'OUT', 'the logic rhythm plays a tom too']]
      .filter(([id, port]) => evOut(id, port) && (id === 'prime' || id === 'work' || id === 'geiger' || id === 'timing' || E.cablesFrom(id, 'NOTE').length));
    if (!srcs.length) return [];
    const [id, port, why] = pick(srcs), drum = id === 'seq2' ? 'LC' : id === 'geiger' ? 'RS' : id === 'prime' || id === 'timing' ? pick(['LT', 'MT']) : pick(['MC', 'HC']);
    if (E.findCable('sc808', drum)) return [];
    return [{ do: 'say', text: `Patching ${E.mods[id].name} ${port} into the SC-808's ${drum} trigger: ${why}.` }, P(`${id}.${port}`, `sc808.${drum}`, why)];
  }
  A.sc808Follow = sc808Follow;
  // an SC-808 groove as two pattern writes: A as written (roughened by chaos), and a busier B for the big sections
  // with ghost notes on the congas and a tom answer at the end of the bar
  function sc808Groove(name, ch, why) {
    const G = SC808.GROOVES[name], rows = Object.fromEntries(Object.entries(G.rows).map(([k, v]) => [k, roughen(v, ch)]));
    const rowsB = { ...rows }; for (const k of ['LC', 'MC', 'HC']) if (rowsB[k]) rowsB[k] = rowsB[k].split('').map((c, i) => c === '.' && rnd() < 0.18 && i % 2 ? 'x' : c).join('');
    rowsB.HT = (rowsB.HT || '................').slice(0, 13) + 'x..'; rowsB.LT = (rowsB.LT || '................').slice(0, 14) + 'x.';
    return [{ do: 'drumbank', mod: 'sc808', pat: 'A', rows, why: why || G.why }, { do: 'drumbank', mod: 'sc808', pat: 'B', rows: rowsB, why: 'a busier version for the big sections' }];
  }
  const roughen = (pat, ch) => !pat ? pat : pat.split('').map(c => (c === '.' && rnd() < ch * 0.15) ? 'x' : c).join('');
  function drumActs(style, p) {
    const pat = DR[style], acts = [];
    for (const ins of E.mods.drums.INST) acts.push({ do: 'drums', inst: ins, pattern: roughen(pat[ins], p.tr.chaos) || '................' });
    acts.push(...E.mods.drums.INST.map(ins => ({ do: 'mute', inst: ins, on: false })));
    return acts;
  }

  // ======================= GENRE RECIPES =======================
  const K = (mod, key, to, why, ms) => ({ do: 'knob', mod, key, to, why, ms });
  const P = (from, to, why) => ({ do: 'patch', from, to, why });
  const agg = p => p.tr.aggression, cha = p => p.tr.chaos;
  const L = {
    drums(p, style, kit) {
      return [P('clock.CLK', 'drums.CLK', 'drum machine follows the master clock'), K('drums', 'kit', kit, `${kit} kit for ${p.genre}`), ...drumActs(style, p),
        K('drums', 'drive', clamp(0.05 + agg(p) * 0.7), agg(p) > 0.5 ? 'push the drums into saturation' : null), K('drums', 'decay', clamp(0.35 + rnd() * 0.25)), { do: 'route', mod: 'drums', level: 0.72, send: 0.08 }];
    },
    acid(p) {
      const line = acidLine(p);
      return [P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', 'acid.NOTE', 'sequencer plays the acid voice'),
        K('seq1', 'scale', keyScale(p, rnd() < 0.7 ? 'dark' : null)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', 2), K('seq1', 'len', 16), K('seq1', 'gate', clamp(0.35 + rnd() * 0.3)),
        { do: 'steps', mod: 'seq1', ...line, why: 'acid line: ' + line.idea },
        K('acid', 'model', 'ACID'), K('acid', 'wave', agg(p) > 0.75 && rnd() < 0.4 ? 'SQR' : 'SAW'), K('acid', 'cutoff', 0.3, 'start fairly closed so the sweeps have room'), K('acid', 'res', clamp(0.68 + agg(p) * 0.25)),
        K('acid', 'env', 0.6), K('acid', 'decay', 0.32), K('acid', 'accent', 0.75), K('acid', 'drive', clamp(0.2 + agg(p) * 0.7)), K('acid', 'sub', 0.0),
        { do: 'route', mod: 'acid', level: 0.72, send: 0.18 }];
    },
    titan(p, half, style) {
      const bl = bassLine(p, half);
      const growl = style !== 'reese';
      return [P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', 'titan.NOTE', 'second sequencer drives the wavetable bass'),
        K('seq2', 'scale', keyScale(p, 'dark')), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', 1), K('seq2', 'gate', 0.95), K('seq2', 'len', 16),
        { do: 'steps', mod: 'seq2', ...bl, why: (half ? 'half-time bass: ' : 'bass line: ') + bl.idea },
        K('titan', 't1', growl ? pick(['GROWL', 'YOI', 'METAL']) : 'SAW→SQR'), K('titan', 't2', growl ? 'SYNC' : 'SUPER'),
        K('titan', 'uni', growl ? 0.3 : 0.8), K('titan', 'sub', 0.6), K('titan', 'cut', growl ? 0.35 : 0.3), K('titan', 'res', clamp(0.3 + agg(p) * 0.4)),
        K('titan', 'wrate', growl ? pick(['1/8', '1/8T', '1/4']) : '1/2'), K('titan', 'wcut', growl ? 0.7 : 0.3), K('titan', 'wpos', growl ? 0.6 : 0.2),
        K('titan', 'drive', clamp(0.35 + agg(p) * 0.6), 'drive it hard for that dubstep bite'), K('titan', 'level', 0.65),
        { do: 'route', mod: 'titan', level: 0.75, send: 0.05 }];
    },
    lead(p, model, seq = 'seq2') {
      const mel = melody(p);
      return [P('clock.CLK', seq + '.CLK'), P(seq + '.NOTE', 'lead.NOTE'), K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', 3), K(seq, 'gate', clamp(0.45 + rnd() * 0.45)), K(seq, 'len', mel.len),
        { do: 'steps', mod: seq, ...mel, why: 'lead melody: ' + mel.idea },
        K('lead', 'model', model), K('lead', 'cutoff', 0.55), K('lead', 'res', 0.3), K('lead', 'env', 0.35), K('lead', 'decay', 0.5), K('lead', 'detune', 0.4),
        { do: 'route', mod: 'lead', level: 0.6, send: 0.35 }];
    },
    pad(p) {
      return [P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', 'lead.NOTE'), K('seq2', 'div', pick(['1/4', '1/4', '1/8'])), K('seq2', 'scale', keyScale(p, rnd() < 0.5 ? 'bright' : null)), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', 2), K('seq2', 'gate', 1),
        (m => ({ do: 'steps', mod: 'seq2', ...m, why: 'slow pad line: ' + m.idea }))(melody(p, 'pad')),
        K('lead', 'model', 'JOVE'), K('lead', 'glide', 0.4), K('lead', 'cutoff', 0.42), K('lead', 'res', 0.2), K('lead', 'env', 0.2), K('lead', 'decay', 0.9), K('lead', 'detune', 0.7),
        { do: 'route', mod: 'lead', level: 0.6, send: 0.6 }];
    },
    chip(p) {
      const mel = melody(p, 'chip');
      return [P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', 'chip.NOTE'), K('seq1', 'scale', keyScale(p, rnd() < 0.7 ? 'bright' : null)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', 3), K('seq1', 'gate', clamp(0.4 + rnd() * 0.4)), K('seq1', 'len', mel.len),
        { do: 'steps', mod: 'seq1', ...mel, why: 'game tune: ' + mel.idea },
        K('chip', 'wave', pick(['P25', 'P12'])), K('chip', 'arp', pick(['MAJ', 'OFF', 'OCT'])), K('chip', 'vib', 0.25), K('chip', 'crush', 4), K('chip', 'oct', 0),
        { do: 'route', mod: 'chip', level: 0.6, send: 0.15 }];
    },
    bodies(p, model, div = 2) {
      return [P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'bodies.NOTE', 'noise sequencer strikes the physical model'), K('ent', 'div', div), K('ent', 'dens', clamp(0.4 + cha(p) * 0.3)), K('ent', 'lock', clamp(0.75 - cha(p) * 0.5)),
        K('ent', 'scale', keyScale(p)), K('ent', 'root', keyRoot(p)), K('bodies', 'model', model), K('bodies', 'decay', 0.55), K('bodies', 'bright', 0.6),
        { do: 'route', mod: 'bodies', level: 0.5, send: 0.5 }];
    },
    geiger(p) {
      return [K('geiger', 'src', cha(p) > 0.5 ? 'TRINITITE' : 'U-GLASS', 'pick a hotter source'), K('geiger', 'burst', clamp(0.2 + cha(p) * 0.6)),
        P('geiger.AUDIO', 'fold.IN', 'radiation clicks into the wavefolder'), K('fold', 'fold', clamp(0.35 + agg(p) * 0.5)), P('fold.OUT', 'vcfq.IN'),
        P('slope.OUT', 'vcfq.CV', 'slow slope sweeps the resonant filter'), K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.55), K('slope', 'fall', 0.6),
        K('vcfq', 'mode', 'BP'), K('vcfq', 'q', 0.7), { do: 'route', mod: 'vcfq', level: 0.45, send: 0.3 }];
    },
    geigerDrums() { return [P('geiger.TRIG', 'drums.TRIG', 'random decays fire extra drum hits'), K('drums', 'trigv', pick(['RS', 'CP', 'SD', 'LT']))]; },
    slopeTo(dest) { return [K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.62), K('slope', 'fall', 0.68), K('slope', 'level', 0.75), P('slope.OUT', dest, 'slow slope modulates the filter')]; },
    // ----- the wishlist modules -----
    contourEnv(voice, trig) {
      return [{ do: 'add', type: 'Contour', id: 'contour', why: 'a function generator to shape the filter' }, P(trig, 'contour.TRIG1', 'every note fires the envelope'),
        K('contour', 'r1', 0.15), K('contour', 'f1', clamp(0.5 + rnd() * 0.12)), K('contour', 'c1', 0.85, 'snappy exponential curve'), K('contour', 'l1', 0.8), P('contour.OUT1', voice + '.CUT', 'envelope opens the filter on each note')];
    },
    swarmTo(dests, sync = '2 BAR') {
      return [{ do: 'add', type: 'Swarm', id: 'swarm', why: 'eight related LFOs for slow movement' }, K('swarm', 'sync', sync), K('swarm', 'spread', 0.25), K('swarm', 'phase', 1), K('swarm', 'depth', 0.35),
        ...dests.map((d, i) => P(`swarm.O${i * 3 + 1}`, d, 'each destination drifts at its own phase'))];
    },
    // tape strings, choir or flute from the tape-replay voice: sparse long notes, chords on top
    reelLayer(p, tape) {
      const seq = E.newId('seq', new Set(CORE_IDS)), T = tape || pick(['STRINGS', 'CHOIR', 'FLUTE', 'CELLO', 'BRASS']);
      const notes = Array(16).fill(null); [0, 8].forEach((i, k) => { notes[i] = pick([0, 2, 4, -3, 5]) + (k ? pick([0, 2, -2]) : 0); }); if (rnd() < 0.5) notes[12] = pick([4, 2, 1]);
      return [{ do: 'say', text: `Adding the tape keyboard: ${T.toLowerCase()} tapes, slow and wobbly, under the lead.` },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the tape keyboard' }, { do: 'add', type: 'Reel', id: 'reel', why: 'a Mellotron-style tape voice' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'reel.NOTE', 'long notes play the tapes'),
        K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', 3), K(seq, 'gate', 0.95), K(seq, 'len', 16),
        { do: 'pattern', mod: seq, pat: 'A', notes, accents: [], slides: [], why: 'sparse sustained notes for the tapes' },
        K('reel', 'tape', T), K('reel', 'chord', pick(p.tr.dark > 0 ? ['MIN', '5TH', 'OCT'] : ['MAJ', 'SUS', 'OCT', '5TH'])), K('reel', 'sus', clamp(0.5 + p.tr.calm * 0.3), 'notes ring until the tape runs out'),
        K('reel', 'wow', clamp(0.2 + p.tr.chaos * 0.4), 'tape wobble'), K('reel', 'age', clamp(0.25 + rnd() * 0.3)),
        { do: 'route', mod: 'reel', level: 0.42, send: 0.45 }];
    },
    // extra percussion from the rhythm generator, played on the drum machine through its TRIG input
    // a groove from the drum map: either it takes over kick, snare and hats from the drum grid (the grid's lanes are
    // muted), or it adds a second percussion layer on toms, rimshot and claps
    terrainDrums(p, lead) {
      const x = { house: 0.05, techno: 0.25, trance: 0.15, dnb: 0.75, jungle: 0.75, breaks: 0.7, trap: 1, dubstep: 1, hiphop: 0.55, garage: 0.55 }[p.genre] ?? rnd();
      const insts = lead ? ['BD', 'SD', 'CH'] : pick([['LT', 'RS', 'CH'], ['RS', 'CP', 'OH'], ['HT', 'RS', 'CH']]);
      const acts = [{ do: 'say', text: lead ? 'Letting a drum map play the kick, snare and hats: I steer the groove by moving around the map.' : 'Adding a drum map for an extra percussion layer.' },
        { do: 'add', type: 'Terrain', id: 'terrain', why: 'a drum sequencer you play by moving around a map' }, P('clock.CLK', 'terrain.CLK', 'follows the master clock'),
        K('terrain', 'x', clamp(x + (rnd() - 0.5) * 0.1), 'where on the map: the style of groove'), K('terrain', 'y', clamp(0.25 + (p.tr?.aggression ?? 0.4) * 0.4), 'how busy'),
        K('terrain', 'chaos', clamp(0.05 + (p.tr?.chaos ?? 0.3) * 0.3)), K('terrain', 'fill1', lead ? 0.55 : 0.35), K('terrain', 'fill2', lead ? 0.5 : 0.35), K('terrain', 'fill3', lead ? 0.55 : 0.4),
        ...insts.map((d, i) => K('terrain', 'i' + (i + 1), d)), P('terrain.ALL', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'the map plays the drum machine')];
      if (lead) acts.push(...['BD', 'SD', 'CH'].map(inst => ({ do: 'mute', inst, on: true, why: 'the map plays this drum now' })));
      return acts;
    },
    primeDrums(p) {
      const bank = { house: 'TIMELINE', techno: 'EUCLID', dnb: 'BREAK', trap: 'BREAK', acid: 'NUMERIC', experimental: 'NUMERIC', noise: 'NUMERIC' }[p.genre] || pick(['EUCLID', 'TIMELINE', 'NUMERIC', 'BREAK']);
      const kit = pick([['RS', 'CH', 'LT', 'CP'], ['RS', 'OH', 'HT', 'SD'], ['CH', 'RS', 'LT', 'CY'], ['SD', 'RS', 'CH', 'HT']]);
      return [{ do: 'say', text: `Adding a rhythm generator: ${bank.toLowerCase()} rhythms on four extra drum lines, reshaped by its faders.` },
        { do: 'add', type: 'Prime', id: 'prime', why: 'four channels of extra percussion' }, P('clock.CLK', 'prime.CLK', 'follows the master clock'),
        K('prime', 'bank', bank), K('prime', 'prime', rnd(), 'pick a base rhythm'), K('prime', 'len', pick(['16', '16', '12', '32'])),
        ...kit.map((d, i) => K('prime', 'i' + (i + 1), d)), K('prime', 'f1', clamp(0.3 + rnd() * 0.3)), K('prime', 'f2', rnd()), K('prime', 'f3', clamp(0.2 + rnd() * 0.3)), K('prime', 'f4', clamp(0.1 + p.tr.chaos * 0.4)),
        K('prime', 'prob', clamp(0.95 - p.tr.chaos * 0.25), 'a little chance keeps it human'),
        P('prime.ALL', 'drums.TRIG', 'all four channels play the drum machine')];
    },
    // SC-808 (sc808.js): 808 percussion from Yoshinosuke Horiuchi's SuperCollider voices, written around the main drums.
    // Congas, toms and rimshot carry it; claves and maracas stay quiet; never a cowbell (the module has none).
    sc808(p, o = {}) {
      const byGenre = { house: ['tumbao', 'clave', 'shuffle'], deephouse: ['tumbao', 'shuffle'], techhouse: ['clave', 'toms'], disco: ['tumbao', 'shuffle'], funk: ['shuffle', 'tumbao'], electro: ['electro', 'miami', 'toms'], breakbeat: ['electro', 'toms'], hiphop: ['miami', 'electro', 'sparse'], trap: ['miami', 'toms', 'sparse'], drill: ['toms', 'sparse'], techno: ['toms', 'sparse', 'electro'], acid: ['electro', 'toms', 'clave'], afrobeats: ['clave', 'tumbao', 'shuffle'], reggaeton: ['clave', 'tumbao'], moombahton: ['clave', 'tumbao'], bossa: ['clave', 'tumbao'], latin: ['tumbao', 'clave'], synthwave: ['toms', 'electro'], dubstep: ['sparse', 'toms'], dnb: ['shuffle', 'sparse'], lofi: ['sparse', 'shuffle'], ambient: ['sparse'], noise: ['electro', 'toms'] };
      const name = o.groove || pick(byGenre[p.genre] || Object.keys(SC808.GROOVES)), G = SC808.GROOVES[name];
      const dark = p.tr.dark > 0, calm = p.tr.calm;
      return [{ do: 'say', text: `Adding the SC-808, a TR-808 ported from Yoshinosuke Horiuchi's SuperCollider code: ${G.why}.` },
        { do: 'add', type: 'SC808', id: 'sc808', why: 'classic 808 congas, toms and rim on top of the drums' }, P('clock.CLK', 'sc808.CLK', 'the SC-808 follows the master clock'),
        ...sc808Groove(name, p.tr.chaos * 0.6),
        K('sc808', 'congas', clamp((dark ? 0.3 : 0.5) + rnd() * 0.3), 'tune the congas to the track'), K('sc808', 'toms', clamp((dark ? 0.25 : 0.45) + rnd() * 0.3), 'tune the toms'),
        K('sc808', 'bddecay', clamp(0.2 + rnd() * 0.3)), K('sc808', 'snappy', clamp(0.45 + p.tr.aggression * 0.3)),
        K('sc808', 'hicut', clamp(0.62 - calm * 0.15 + (Genres.get(p.genre)?.bright ?? 0.5) * 0.1), 'keep the top end soft'), K('sc808', 'accent', clamp(0.4 + p.tr.aggression * 0.3)),
        ...sc808Follow(0.5), { do: 'route', mod: 'sc808', level: 0.5, send: 0.14 }];
    },
    // two voices through the Lattice matrix mixer: each keeps its own channel (and effects) but bleeds into the other's,
    // and with fb a third output loops back into input 3 through the Loop delay for a feedback texture under both
    latticeOn(a, b, fb) {
      const A1 = mixEnd(a), B1 = mixEnd(b), n = v => 0.5 + v / 2; if (!A1 || !B1) return [];
      const acts = [{ do: 'say', text: `Patching ${E.mods[a].name} and ${E.mods[b].name} through a matrix mixer, so they bleed into each other${fb ? ' over a feedback loop' : ''}.` },
        { do: 'add', type: 'Lattice', id: 'lattice', why: 'a 4×4 matrix mixer' },
        { do: 'unpatch', to: `${A1.dest.to.mod}.${A1.dest.to.port}`, why: 'the matrix takes over this channel' }, { do: 'unpatch', to: `${B1.dest.to.mod}.${B1.dest.to.port}`, why: 'and this one' },
        P(`${A1.cur.mod}.${A1.cur.port}`, 'lattice.IN1', `${E.mods[a].name} into matrix input 1`), P(`${B1.cur.mod}.${B1.cur.port}`, 'lattice.IN2', `${E.mods[b].name} into matrix input 2`),
        P('lattice.OUT1', `${A1.dest.to.mod}.${A1.dest.to.port}`, 'output 1 back into the first channel'), P('lattice.OUT2', `${B1.dest.to.mod}.${B1.dest.to.port}`, 'output 2 back into the second channel'),
        K('lattice', 'x21', n(0.2 + rnd() * 0.2), `a little of ${E.mods[b].name} in the first channel`), K('lattice', 'x12', n(0.15 + rnd() * 0.2), `a little of ${E.mods[a].name} in the second`)];
      if (fb) acts.push(P('lattice.OUT3', 'lattice.IN3', 'output 3 patched back into input 3: a feedback loop'), K('lattice', 'x13', n(0.5)), K('lattice', 'x23', n(0.4)),
        K('lattice', 'x33', n(0.5 + rnd() * 0.15), 'how much the loop feeds itself'), K('lattice', 'loop', rnd() * 0.7), K('lattice', 'tone', 0.55, 'the loop kept dark'),
        K('lattice', 'x31', n(0.25), 'the loop under the first voice'), K('lattice', 'x32', n(0.2)));
      return acts;
    },
    // put a voice through a low-pass gate pinged by its own sequencer: plucked, woody notes
    lpgOn(voice) {
      const nc = E.findCable(voice, 'NOTE'), srcM = nc && E.mods[nc.from.mod], trig = srcM ? (srcM.outs.GATE ? `${srcM.id}.GATE` : srcM.outs.TRIG ? `${srcM.id}.TRIG` : null) : null;
      const ex = E.cables.find(c => c.from.mod === voice && c.from.port === 'OUT' && E.mods[c.to.mod]?.kind === 'Mixer');
      const acts = [{ do: 'say', text: `Putting ${E.mods[voice].name} through a low-pass gate, so every note plucks like a struck string or a bongo.` },
        { do: 'add', type: 'LPG', id: 'lpg', why: 'a vactrol low-pass gate' }];
      if (ex) acts.push({ do: 'unpatch', to: `${ex.to.mod}.${ex.to.port}`, why: 'the gate takes over this voice' });
      acts.push(P(`${voice}.OUT`, 'lpg.IN1', 'voice into the gate'), P(trig || 'clock.BEAT', 'lpg.TRIG1', 'each note pings the gate'),
        K('lpg', 'm1', 'COMBO'), K('lpg', 'd1', clamp(0.3 + rnd() * 0.25), 'how long the pluck rings'), K('lpg', 's1', 0.85), K('lpg', 'o1', 0.05),
        ex ? P('lpg.OUT1', `${ex.to.mod}.${ex.to.port}`, 'the gated voice back into its channel') : { do: 'route', mod: 'lpg', port: 'OUT1', level: 0.5, send: 0.3 });
      return acts;
    },
    // the vocoder: a talker (vocal samples, else the drums, else the lead) shapes the built-in voice playing the chords
    cipherOn(o = {}) {
      const md = o.mod || vocoderMods()[0], nt = o.notes || vocoderNotes()[0]; if (!md || !nt) return [];
      const talk = E.mods[md]?.kind === 'Drums' ? 'the drums' : E.mods[md]?.name || md, k = (key, v, why) => K('cipher', key, v, why);
      return [{ do: 'say', text: `Adding a vocoder: ${talk} does the talking, and a built-in voice playing the ${E.mods[nt.mod]?.name || nt.mod} notes gets its shape.` },
        { do: 'add', type: 'Cipher', id: 'cipher', why: 'a 12-band vocoder' }, P(`${md}.OUT`, 'cipher.MOD', `${talk} into the vocoder's talker input`), P(`${nt.mod}.${nt.port}`, 'cipher.NOTE', 'the same notes play the vocoder voice'),
        k('wave', E.mods[md]?.kind === 'Drums' ? 'PULSE' : pick(['SAW', 'SAW', 'BUZZ']), 'a bright carrier gives the bands something to shape'), k('oct', pick(['0', '0', '-1'])),
        k('shift', clamp(0.4 + rnd() * 0.25)), k('q', 0.5), k('react', E.mods[md]?.kind === 'Drums' ? 0.75 : 0.55, 'how fast the bands follow'), k('hiss', 0.25), k('int', 0.75), k('tone', 0.6, 'the robot kept clear of the shrill top'),
        { do: 'route', mod: 'cipher', level: o.level ?? 0.45, send: o.send ?? 0.3 }];
    },
    // Mantle: a four-voice drone holding the song's chords, breathing and drifting, always through a reverb or ensemble
    mantleOn(p, o = {}) {
      const k = (key, v, why) => K('mantle', key, v, why), dark = o.dark ?? rnd() < 0.5, fx = E.newId('halls', new Set(E.order));
      const acts = [{ do: 'say', text: `Adding Mantle, a four-voice drone: it holds the chords, every voice breathing at its own speed and drifting slightly out of tune, so the harmony never sits still.` },
        { do: 'add', type: 'Mantle', id: 'mantle', why: 'a slowly breathing drone under everything' },
        k('root', keyRoot(p)), k('scale', keyScale(p)), k('follow', 'SONG', 'the drone follows the song chords'),
        k('voicing', o.voicing ?? pick(['OPEN', 'OPEN', 'SUS', 'OCTAVES', 'NINTH', ...(o.dense ? ['CLUSTER', 'CLUSTER'] : [])])), k('oct', o.oct ?? pick(['2', '3', '3'])),
        k('color', o.color ?? (dark ? clamp(0.1 + rnd() * 0.2) : clamp(0.3 + rnd() * 0.3)), dark ? 'mostly triangle: soft' : 'some saw for body'),
        k('beat', clamp(0.25 + rnd() * 0.3)), k('drift', clamp(0.2 + rnd() * 0.3)), k('breath', clamp(0.35 + rnd() * 0.35)), k('rate', clamp(0.2 + rnd() * 0.3)),
        k('tone', o.tone ?? (dark ? 0.3 : 0.45), 'the top end kept down'), k('air', clamp(0.05 + rnd() * 0.15)), k('sub', o.sub ?? 0.2), k('glide', clamp(0.45 + rnd() * 0.3), 'chord changes melt voice by voice'), k('spread', 0.7),
        { do: 'route', mod: 'mantle', level: o.level ?? 0.32, send: o.send ?? 0.45 },
        rnd() < 0.6 ? { do: 'insert', into: 'mantle', type: 'Halls', id: fx, set: { type: pick(['HALL', 'BLOOM', 'CATHEDRAL']), decay: 0.8, shim: 0, mix: 0.4 }, why: 'a big dark room around the drone' }
          : { do: 'insert', into: 'mantle', type: 'Ensemble', set: { mode: pick(['ENSEMBLE', 'DIMENSION']), depth: 0.45, mix: 0.4 }, why: 'an ensemble to widen the drone' }];
      const tg = modTargets().filter(([m]) => m !== 'mantle');
      if (tg.length && rnd() < 0.55) { const [mm, kk, sub] = pick(tg); acts.push({ do: 'mod', from: 'mantle.BREATH', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sub) * 0.7, why: 'the drone\'s breathing also moves this knob' }); }
      return acts;
    },
    // the CDJ decks (Rae 2026-12-04): your own tracks when you have loaded some (the rack then locks to the track's tempo
    // and beat), otherwise the decks sample the rack and the AI DJs with its own patch: rolls, echo outs, backspins
    cdjOn(o = {}) {
      const tr = CDJ.lib.filter(t => t.user), k = (key, v, why, ms) => K('cdj', key, v, why, ms), op = (deck, o2, arg, why) => ({ do: 'cdj', mod: 'cdj', deck, op: o2, arg, why });
      const acts = [{ do: 'say', text: tr.length ? `Bringing in the CDJ decks with your track "${tr[0].name}" (${tr[0].bpm} BPM, ${CDJ.keyName(tr[0].pc, tr[0].minor)}). The rack locks to its tempo and beat.` : 'Bringing in the CDJ decks. No tracks are loaded, so I sample the rack onto deck B and DJ with its own sound.' },
        { do: 'add', type: 'CDJ', id: 'cdj', why: 'two decks and a DJ mixer' }, k('tame', 0.4, 'keep the top end of the tracks in check'), k('master', 0.7)];
      if (tr.length) {
        const a = tr[Math.floor(rnd() * Math.min(2, tr.length))], b = tr.find(t => t !== a);
        acts.push(op(0, 'load', a.id, 'your track on deck A'), k('clock', 'LEAD', 'the rack follows the track: same tempo, same beat'), k('xf', 0.06, 'crossfader over to deck A'));
        if (b) acts.push(op(1, 'load', b.id, 'the next track waits on deck B'), op(1, 'sync', true, 'deck B will match deck A'), ...djKeyMatch(1));
        acts.push(op(0, 'play', null, 'drop the track'));
      } else acts.push(k('clock', 'RACK', 'the decks follow the rack clock'), op(1, 'sync', true, 'deck B locks to the rack'), k('volB', 0, 'deck B waits silent'), k('xf', 0.5), op(1, 'rec', o.bars || pick([2, 4, 4]), 'sample the rack onto deck B'));
      acts.push({ do: 'route', mod: 'cdj', level: o.level ?? (tr.length ? 0.7 : 0.5), send: 0.04 });
      const du = E.order.find(id => E.mods[id]?.kind === 'Duet');
      if (du) { const port = E.findCable(du, 'IN') && E.mods[du].ins.IN2 ? 'IN2' : 'IN', sp = E.mods[du].params.src; acts.push(P('cdj.OUT', `${du}.${port}`, 'Duet listens to the decks')); if (sp) acts.push(K(du, 'src', sp.choice === 'INTERFACE' ? 'BOTH' : 'PATCH', 'Duet hears the patch (the decks)')); }
      return acts;
    },
    // an extreme time-stretch fed from a voice: every few bars it freezes the last seconds into a slow, wide cloud
    glacierOn(src, o = {}) {
      const cl = E.mods.clock ? [P('clock.CLK', 'glacier.CLK', 'a fresh cloud every few bars')] : [], k = (key, v, why) => K('glacier', key, v, why);
      return [{ do: 'say', text: `Adding Glacier on ${E.mods[src]?.name || src}: it takes the last few seconds and smears them out ${o.stretch > 0.75 ? 'thirty' : 'ten'}-odd times longer, so the notes melt into one still cloud.` },
        { do: 'add', type: 'Glacier', id: 'glacier', why: 'an extreme time-stretcher' }, P(`${src}.OUT`, 'glacier.IN', `a copy of ${E.mods[src]?.name || src} to stretch`), ...cl,
        k('stretch', o.stretch ?? clamp(0.5 + rnd() * 0.3), 'how many times longer'), k('win', o.win ?? pick(['SMOOTH', 'VAST'])), k('take', o.take ?? pick(['2', '4'])), k('auto', o.auto ?? pick(['16 BARS', '32 BARS'])),
        k('fade', 0.7, 'long crossfades between clouds'), k('drift', clamp(0.15 + rnd() * 0.2)), k('tone', o.tone ?? 0.5, 'a warm cloud, the top kept down'), k('dry', 0),
        { do: 'route', mod: 'glacier', level: o.level ?? 0.4, send: o.send ?? 0.5 }];
    },
    // six drifting tape loops fed from a voice (the voice keeps its own channel; Spools gets a copy of it)
    spoolsOn(src, o = {}) {
      const cl = E.mods.clock ? [P('clock.CLK', 'spools.CLK', 'the loops fill in and refresh on the bar')] : [];
      const slow = o.slow ?? rnd() < 0.6, k = (key, v) => K('spools', key, v);
      return [{ do: 'say', text: `Adding six tape loops fed from ${E.mods[src]?.name || src}: they fill in one by one and drift against each other${slow ? ', mostly at half speed' : ''}.` },
        { do: 'add', type: 'Spools', id: 'spools', why: 'six tape loops of different lengths' }, P(`${src}.OUT`, 'spools.IN', `a copy of ${E.mods[src]?.name || src} into the loops`), ...cl,
        k('len1', pick(['3', '4', '6'])), k('len2', pick(['5', '7'])), k('len3', pick(['6', '8', '12'])), k('len4', pick(['8', '12', '16'])),
        k('rate1', slow ? '1/2' : '1'), k('rate2', pick(['1/2', '-1/2', '1'])), k('rate3', pick(['-1', '1/2', '-1/2'])), k('rate4', slow ? '1/2' : pick(['1', '2'])),
        k('lvl1', 0.6), k('lvl2', 0.55), k('lvl3', 0.5), k('lvl4', 0.5), k('refresh', o.refresh ?? clamp(0.08 + rnd() * 0.15)), k('wow', o.wow ?? clamp(0.2 + rnd() * 0.3)), k('tone', o.tone ?? 0.45, 'dark tape, the top end rolled off'), k('dry', 0),
        { do: 'route', mod: 'spools', level: o.level ?? 0.42, send: o.send ?? 0.45 }];
    },
    grainsOn(src, o = {}) {
      return [{ do: 'add', type: 'Grains', id: 'grains', why: 'a granular processor to turn the voice into texture' }, P(`${src}.OUT`, 'grains.IN', 'feed the voice into the grains'),
        K('grains', 'size', o.size ?? 0.6), K('grains', 'dens', o.dens ?? 0.55), K('grains', 'pitch', o.pitch ?? '0'), K('grains', 'spray', o.spray ?? 0.3), K('grains', 'fb', o.fb ?? 0.05), K('grains', 'mix', 1, 'all wet, the dry voice has its own channel'),
        { do: 'route', mod: 'grains', level: o.level ?? 0.5, send: o.send ?? 0.4 }];
    },
    workoutDrums(inst, rate, eu, prob) {
      return [{ do: 'add', type: 'Workout', id: 'work', why: 'a clock brain for polyrhythmic extra hits' }, P('clock.CLK', 'work.CLK', 'the clock brain follows the master clock'),
        K('work', 'r8', rate), K('work', 'e8', String(eu)), K('work', 'p8', prob), P('work.O8', 'drums.TRIG', `euclidean ${eu}-hit pattern on top of the grid`), K('drums', 'trigv', inst)];
    },
    marblesLayer(p, voice) {
      return [{ do: 'add', type: 'Marbles', id: 'marbles', why: 'a random generator that stays in key' }, P('clock.CLK', 'marbles.CLK'), K('marbles', 'div', pick(['1/8', '1/16', '1/4'])),
        K('marbles', 'scale', keyScale(p)), K('marbles', 'root', keyRoot(p)), K('marbles', 'steps', 'QUANT'), K('marbles', 'deja', clamp(0.8 - p.tr.chaos * 0.5), 'how often the loop repeats itself'), K('marbles', 'spread', clamp(0.3 + p.tr.chaos * 0.5)),
        P('marbles.NOTE', voice + '.NOTE', 'random notes, quantized, looping with déjà vu'), { do: 'route', mod: voice, level: 0.45, send: 0.35 }];
    },
    shTo(dest, trig) {
      return [{ do: 'add', type: 'Toolbox', id: 'tools', why: 'sample and hold for stepped random modulation' }, P(trig, 'tools.TRIG', 'sample a new random value'), K('tools', 'slew', 0.3), P('tools.HOLD', dest, 'stepped random voltage')];
    },
    // ----- Duet: a listener inside the patch. It hears another part (a deck, the drums, a voice) and its envelope
    // and strums drive the rest: the loudness opens a knob, each hit fires the patch's envelopes or glitches
    listenerOn(src) {
      const name = E.mods[src]?.name || src, d = 'duet', a = [{ do: 'add', type: 'Duet', id: d, why: `an ear on ${name}` },
        K(d, 'src', 'PATCH', 'listen inside the patch, not to the interface'), K(d, 'kind', E.mods[src]?.kind === 'CDJ' ? 'TRACK' : src === 'drums' ? 'TRACK' : 'SYNTH'),
        K(d, 'start', 'OFF'), K(d, 'sync', E.mods[src]?.kind === 'CDJ' ? 'ON' : 'OFF', E.mods[src]?.kind === 'CDJ' ? 'the deck sets the tempo' : 'the clock stays the boss'),
        P(`${src}.OUT`, `${d}.IN`, `${name} into Duet's ear`)];
      const tg = modTargets().filter(([m]) => m !== src); if (tg.length) { const [m, k] = pick(tg); a.push({ do: 'mod', from: `${d}.ENV`, to: `${m}.${k}`, depth: 0.2 + rnd() * 0.15, why: `${name}'s loudness moves ${E.mods[m].name} ${E.mods[m].params[k].label}` }); }
      const trg = ['slope.TRIG', 'contour.TRIG1', 'grains.TRIG'].find(x => E.mods[x.split('.')[0]] && freeIn(x)); if (trg) a.push(P(`${d}.ONSET`, trg, `every hit in ${name} fires it`));
      return a;
    },
    // every sequencer, chord player and quantizer moves to the key Duet hears
    duetRetune(d) {
      const k = d.key, root = DSP.NOTE_NAMES[k.root], a = [{ do: 'say', text: `I hear ${k.name}. Moving the band into your key.` }];
      for (const id of E.order) { const m = E.mods[id]; if (!m || m.kind === 'Duet' || !m.params.root?.steps || !m.params.scale?.steps) continue; a.push(K(id, 'root', root, `${m.name} to ${root}`), K(id, 'scale', m.params.scale.normOf(k.scale) != null ? k.scale : 'MINOR')); }
      songKey = { root, scale: k.scale }; Duet.band = { root: k.root, scale: k.scale, name: k.name };
      return a;
    },
    // lock the kick and the bass to where the player strikes: the strong hits get the kick and the root, the gaps get hats
    duetGroove(d) {
      const g = Array.from(d.groove), mx = Math.max(...g) || 1, n = g.map(v => v / mx), a = [];
      const strong = n.map((v, i) => [v, i]).filter(([v, i]) => v > 0.55 && i % 2 === 0).sort((x, y) => y[0] - x[0]).slice(0, 4).map(x => x[1]);
      if (!strong.includes(0)) strong.push(0);
      const row = f => Array.from({ length: 16 }, (_, i) => f(i)).join('');
      const track = d.params.kind.choice === 'TRACK';
      a.push({ do: 'say', text: `Locking to ${track ? 'the track' : 'your playing'}: ${track ? 'bass' : 'kick and bass'} on the strongest hits (steps ${strong.map(i => i + 1).sort((x, y) => x - y).join(', ')}), hats in your gaps.` });
      if (drumsOn()) {
        // a full track brings its own kick: the band leaves it alone and adds hats around it
        if (!track) a.push({ do: 'drums', inst: 'BD', pattern: row(i => strong.includes(i) ? (n[i] > 0.85 ? 'X' : 'x') : '.'), why: 'kick where you hit hardest' });
        else a.push({ do: 'drums', inst: 'BD', pattern: '................', why: 'the track has the kick' });
        a.push({ do: 'drums', inst: 'CH', pattern: row(i => i % 2 === 0 && n[i] < 0.3 ? 'x' : i % 4 === 2 && n[i] < 0.6 ? 'x' : '.'), why: 'hats fill the spaces you leave' });
      }
      if (routedSeq('seq2')) a.push({ do: 'steps', mod: 'seq2', notes: Array.from({ length: 16 }, (_, i) => strong.includes(i) ? 0 : n[i] > 0.35 && i % 2 === 0 ? pick([4, 7, 0]) : null), accents: strong.filter(i => n[i] > 0.85), why: 'bass on your strums, root of each chord you play' }, K('seq2', 'follow', 'SONG', 'the bass follows your chords'));
      return a;
    },
    // you rest, the lead answers with a fresh line and comes up in the mix
    duetAnswer() {
      const lead = leadOf(), ch = lead && chanOf(lead), a = [{ do: 'say', text: 'You left a gap: the lead answers.' }];
      a.push({ do: 'steps', mod: 'seq1', ...melody(A.prof, 'lead'), why: 'an answer phrase' });
      if (ch) a.push(K(ch[0], 'l' + ch[1], clamp((A.duetLead ?? 0.55) * 1.1), 'bring the answer forward', 900));
      return a;
    },
    // ----- a whole band from the genre knowledge base (genres.js): groove, drums, bass, chords, lead, samples -----
    genre(p, G) {
      const gp = Genres.pick, ag = agg(p), taken = new Set(), acts = [];
      songKey = A.forcedKey ? { ...A.forcedKey } : { root: rootAny(), scale: gp(G.scales) }; // Duet: the band starts in your key
      const bpm = Genres.bpmOf(G, p);
      acts.push({ do: 'say', text: `${G.label} at ${bpm} BPM in ${songKey.root} ${songKey.scale.toLowerCase()}. ${G.notes.split('. ').slice(0, 2).join('. ')}.` });
      // groove: swing amount and which grid swings
      acts.push(K('clock', 'sgrid', G.sgrid || '16TH', G.sgrid === '8TH' ? 'swing the 8th notes' : null), K('clock', 'swing', G.swing || 0, G.swing ? `${Math.round(G.swing * 100)}% swing: ${G.swing > 0.35 ? 'a lazy, triplet-ish feel' : 'a little push and pull'}` : 'straight, machine-tight time'));
      // drums
      if (G.beatless) acts.push({ do: 'say', text: 'No drums: this one is beatless, all of the movement comes from the textures.' });
      else {
        const kit = gp(G.kits || ['909']);
        acts.push(P('clock.CLK', 'drums.CLK', 'drum machine follows the master clock'), K('drums', 'kit', kit, `${kit.toLowerCase()} kit for ${G.label.toLowerCase()}`));
        const main = Genres.noCowbell({ ...(G.drums?.main || {}) }, !Samples.isKit(kit));
        for (const ins of E.mods.drums.INST) acts.push({ do: 'drums', inst: ins, pattern: roughen(main[ins], p.tr.chaos * 0.5) || '................' });
        acts.push(...E.mods.drums.INST.map(ins => ({ do: 'mute', inst: ins, on: false })));
        acts.push(K('drums', 'drive', clamp(0.05 + ag * 0.5)), K('drums', 'decay', G.drums?.decay ?? clamp(0.4 + rnd() * 0.2)), K('drums', 'tune', 0.5), { do: 'route', mod: 'drums', level: G.drums?.level === 'soft' ? 0.58 : 0.72, send: G.fam === 'edm' ? 0.06 : 0.14 });
      }
      // a voice from a spec like "Crate:EPIANO" for a role
      const voice = (spec, role) => {
        const [type, set] = spec.split(':'), a = [];
        const want = { bass: { Crate: 'crate', Analog: 'acid', Titan: 'titan', Reel: 'reel' }, chords: { Crate: 'keys', Reel: 'reel', Analog: 'lead' }, lead: { Crate: 'horn', Analog: 'lead', Chip: 'chip', Bodies: 'bodies', Reel: 'reel2', Helix: 'helix' } }[role][type] || type.toLowerCase();
        let id = want; if (taken.has(id)) id = E.newId(id, new Set([...taken, ...CORE_IDS])); taken.add(id);
        if (type === 'Crate') {
          const fam = Samples.INFO[set]?.family;
          a.push({ do: 'add', type: 'Sampler', id, model: set, why: `a sampler for the ${role}` }, K(id, 'bank', set, `load the ${(Samples.INFO[set]?.label || set).toLowerCase()}`), K(id, 'hold', 'GATE'),
            K(id, 'att', fam === 'wind' || fam === 'vocal' || fam === 'strings' ? 0.12 : 0.02), K(id, 'rel', role === 'bass' ? (set === '808' ? 0.3 : 0.18) : fam === 'keys' ? 0.4 : 0.3),
            K(id, 'tone', role === 'bass' ? 0.62 : G.bright < 0.42 ? 0.7 : 0.82, role === 'bass' ? 'keep the bass round' : null));
          if (G.extras?.includes('dust') && role !== 'bass') a.push(K(id, 'dust', 0.3 + rnd() * 0.2, 'dusty, sampled-off-vinyl grit'));
          if (set === '808') a.push(K(id, 'drive', clamp(0.15 + ag * 0.4), 'a little growl on the 808'));
        } else if (type === 'Analog') {
          if (!E.mods[id]) a.push({ do: 'add', type: 'Analog', id, model: set });
          a.push(K(id, 'model', set), K(id, 'wave', role === 'bass' ? 'SAW' : gp(['SAW', 'PULSE'])), K(id, 'cutoff', role === 'bass' ? 0.36 : 0.5), K(id, 'res', role === 'bass' ? 0.3 : 0.25), K(id, 'env', 0.45), K(id, 'decay', role === 'bass' ? 0.35 : 0.5), K(id, 'drive', clamp(0.15 + ag * 0.4)));
        } else if (type === 'Titan') {
          const growl = set !== 'reese';
          a.push(K(id, 't1', growl ? pick(['GROWL', 'YOI', 'METAL']) : 'SAW→SQR'), K(id, 't2', growl ? 'SYNC' : 'SUPER'), K(id, 'uni', growl ? 0.3 : 0.8), K(id, 'sub', G.extras?.includes('sub') ? 0.75 : 0.55, 'a clean sub under the movement'),
            K(id, 'cut', growl ? 0.38 : 0.3), K(id, 'res', clamp(0.3 + ag * 0.35)), K(id, 'wrate', growl ? pick(['1/8', '1/8T', '1/4']) : '1/2'), K(id, 'wcut', growl ? 0.75 : 0.3), K(id, 'wpos', growl ? 0.65 : 0.2),
            K(id, 'drive', clamp(0.35 + ag * 0.55), growl ? 'drive it hard for the growl' : 'warm saturation on the reese'), K(id, 'level', 0.65));
        } else if (type === 'Reel') { a.push({ do: 'add', type: 'Reel', id }, K(id, 'tape', set), K(id, 'sus', 0.8, 'let the tape notes ring'), K(id, 'chord', 'OFF'), K(id, 'wow', 0.15), K(id, 'oct', role === 'bass' ? '-1' : '0')); }
        else if (type === 'Helix') { a.push({ do: 'add', type: 'Helix', id }, ...helixPatch(id, p, role === 'bass')); }
        else if (type === 'Facet') { a.push({ do: 'add', type: 'Facet', id }, ...facetPatch(id, p, role, set)); }
        else if (type === 'Chameleon') { a.push({ do: 'add', type: 'Chameleon', id }, ...chamPatch(id, p, role)); }
        else if (type === 'Chip') a.push(K(id, 'wave', pick(['P25', 'TRI'])), K(id, 'arp', 'OFF'), K(id, 'oct', 0), K(id, 'crush', 4));
        else if (type === 'Bodies') a.push(K(id, 'model', set || bodyModel()), K(id, 'decay', 0.5), K(id, 'bright', 0.45));
        return { id, acts: a, type, set };
      };
      // bass: Sequencer B plays it, written in the genre's bass style
      const bv = voice(gp(G.bass.v), 'bass');
      const bl = Theory.bassLine('verse', G.half, G) || bassLine(p, G.half);
      acts.push({ do: 'say', text: `Bass: ${bv.set ? (Samples.INFO[bv.set]?.label || bv.set) : bv.type} playing ${bl.idea}.` }, ...bv.acts,
        P('clock.CLK', 'seq2.CLK'), P('seq2.NOTE', `${bv.id}.NOTE`, 'Sequencer B plays the bass'),
        K('seq2', 'scale', keyScale(p)), K('seq2', 'root', keyRoot(p)), K('seq2', 'oct', bv.type === 'Titan' ? 1 : G.bass.oct ?? 2), K('seq2', 'gate', bl.long ? 0.95 : 0.6), K('seq2', 'len', 16),
        { do: 'steps', mod: 'seq2', ...bl, why: 'bass: ' + bl.idea }, { do: 'route', mod: bv.id, level: 0.68, send: 0.04 });
      // chords: the Comper voices the song's chords on the genre's comping rhythm
      let chordsId = null, leadId = null;
      if (G.chords && rnd() < (G.chords.p ?? 1)) {
        const cv = voice(gp(G.chords.v), 'chords'); chordsId = cv.id; const st = gp(G.chords.style), vc = gp(G.chords.voicing);
        acts.push({ do: 'say', text: `Chords: a Comper playing ${vc.toLowerCase()} voicings in a ${st.toLowerCase()} rhythm on ${cv.set ? (Samples.INFO[cv.set]?.label || cv.set + ' tapes').toLowerCase() : cv.type}.` },
          { do: 'add', type: 'Comper', id: 'comp', why: 'a chord player that voices the chords' }, ...cv.acts,
          P('clock.CLK', 'comp.CLK'), P('comp.NOTE', `${cv.id}.NOTE`, 'the chord player plays the chord instrument'),
          K('comp', 'style', st, `${st.toLowerCase()} rhythm for ${G.label.toLowerCase()}`), K('comp', 'voicing', vc, `${vc.toLowerCase()} voicings`), K('comp', 'root', keyRoot(p)), K('comp', 'scale', keyScale(p)),
          K('comp', 'oct', String(G.chords.oct ?? 3)), K('comp', 'bass', G.chords.bass || 'OFF'), K('comp', 'gate', st === 'PAD' ? 1 : st === 'SKANK' || st === 'OFFBEAT' ? 0.35 : 0.7), K('comp', 'human', G.fam === 'edm' ? 0.1 : 0.45),
          { do: 'route', mod: cv.id, level: 0.5, send: G.fam === 'edm' ? 0.25 : 0.3 });
        if (G.chords.fuzz) acts.push({ do: 'insert', into: cv.id, type: 'Heat', set: { model: 'FUZZ', drive: 0.55, tone: -0.1, mix: 0.9 }, why: 'distorted power chords' });
      }
      // lead: Sequencer A plays the melody in the genre's melodic style
      if (G.lead && rnd() < (G.lead.p ?? 1)) {
        const lv = voice(gp(G.lead.v), 'lead'); leadId = lv.id; const ml = Theory.melodyLine('verse', { G, chaos: p.tr.chaos });
        acts.push({ do: 'say', text: `Lead: ${lv.set ? (Samples.INFO[lv.set]?.label || lv.set) : lv.type}, ${ml.idea}.` }, ...lv.acts,
          P('clock.CLK', 'seq1.CLK'), P('seq1.NOTE', `${lv.id}.NOTE`, 'Sequencer A plays the lead'),
          K('seq1', 'scale', keyScale(p)), K('seq1', 'root', keyRoot(p)), K('seq1', 'oct', G.lead.oct ?? 3), K('seq1', 'gate', clamp(0.5 + rnd() * 0.35)), K('seq1', 'len', 16),
          { do: 'steps', mod: 'seq1', ...ml, why: 'lead: ' + ml.idea }, { do: 'route', mod: lv.id, level: 0.52, send: 0.3 });
      }
      // samples and extras
      const ex = G.extras || [];
      if (ex.includes('break') && rnd() < 0.85) {
        const bk = gp(G.breaks || ['BREAK_FUNK']);
        acts.push({ do: 'say', text: `Chopping a breakbeat (${Samples.INFO[bk].label}) under the drums: one slice per 16th, sped to the tempo.` }, { do: 'add', type: 'Sampler', id: 'brk', model: bk, why: 'a sampler for the breakbeat' },
          K('brk', 'bank', bk), K('brk', 'chop', 'STEP'), K('brk', 'fit', 'TEMPO'), K('brk', 'hold', 'GATE'), K('brk', 'att', 0.001), K('brk', 'rel', 0.05), K('brk', 'tone', 0.8),
          P('clock.CLK', 'brk.TRIG', 'the clock plays the break slice by slice'), { do: 'route', mod: 'brk', level: 0.42, send: 0.05 });
      }
      if (ex.includes('vinyl') || ex.includes('rain')) {
        const tx = ex.includes('rain') && rnd() < 0.5 ? 'RAIN' : 'VINYL';
        acts.push({ do: 'add', type: 'Sampler', id: 'tex', model: tx, why: tx === 'RAIN' ? 'rain behind the music' : 'vinyl crackle' }, K('tex', 'bank', tx), K('tex', 'hold', 'GATE'), K('tex', 'att', 0.2), K('tex', 'rel', 0.6), K('tex', 'tone', 0.6),
          P('clock.BAR', 'tex.TRIG', 'restart the texture every bar'), { do: 'route', mod: 'tex', level: 0.2, send: 0.02 });
      }
      if (ex.includes('fx')) acts.push({ do: 'add', type: 'Sampler', id: 'fxs', model: 'FX', why: 'risers before the drops, impacts on them' }, K('fxs', 'bank', 'FX'), K('fxs', 'hold', 'FULL'), K('fxs', 'tone', 0.7), { do: 'route', mod: 'fxs', level: 0.3, send: 0.4 });
      if (ex.includes('perc') && rnd() < 0.7) acts.push(...L.primeDrums(p));
      if (ex.includes('hatrolls')) acts.push({ do: 'say', text: 'Trap hats: rolls in 32nds on top of the 16ths.' }, ...L.workoutDrums('CH', '1/32', pick([5, 7, 9]), 0.45));
      if (ex.includes('pump')) acts.push({ do: 'insert', into: 'mixer', type: 'Pump', set: { glue: 0.3, ott: 0.15, pump: 0.45 + rnd() * 0.15, gain: 0.5 }, why: 'sidechain pump: the mix ducks under every kick' });
      if (ex.includes('dub')) { const tgt = E.mods.keys || acts.some(a => a.id === 'keys') ? 'keys' : null; if (tgt) acts.push({ do: 'insert', into: tgt, type: 'Echoes', set: { mode: 'TAPE', time: 0.5, fb: 0.55, mix: 0.32 }, why: 'dub tape echo on the skank' }); }
      if (G.tex) acts.push(...L.ambientTex(p, G, { bass: bv.id, chords: chordsId, lead: leadId }));
      return { bpm, exact: true, acts };
    },
    // ----- ambient textures (Rae 2026-11-28): what makes each flavour sound like its records, on top of the band -----
    // boc: detuned pads through a stretched, wobbling cassette, a dulled and saturated beat, tape echo on the melody.
    // hecker: held chords driven into saturation, a cathedral, a granular cloud and a feedback network: a blown-out drone.
    // saw2: dark triangle pads under drifting stereo filters, a huge dark hall, a ghost an octave down in the grains.
    ambientTex(p, G, v) {
      const acts = [], ag = agg(p), ids = new Set(E.order), nid = pre => { const id = E.newId(pre, ids); ids.add(id); return id; };
      const kind = id => id && (E.mods[id]?.kind || (acts.find(a => a.do === 'add' && a.id === id)?.type));
      const c = v.chords, lead = v.lead, bass = v.bass, I = (into, type, set, why, id) => ({ do: 'insert', into, type, set, why, id });
      const ob = nid('orbit');
      if (G.tex === 'boc') {
        acts.push({ do: 'say', text: 'Boards of Canada colours: the pads go out of tune and through a stretched cassette, the beat is dulled and pushed back, the melody gets a tape echo.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'SAW'), K(c, 'detune', 0.55, 'detuned oscillators, slightly sour'), K(c, 'cutoff', 0.36, 'warm, the top rolled off'), K(c, 'res', 0.1), K(c, 'env', 0.15), K(c, 'decay', 0.85), K(c, 'glide', 0.12));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'wow', 0.5, 'the tape sags'), K(c, 'age', 0.5));
        const tp = nid('tape');
        if (c) acts.push(I(c, 'Cassette', { age: 0.55, wow: 0.7, flutter: 0.45, warp: 0.5, hiss: 0.25, mix: 0.95 }, 'the stretched-tape pitch wobble', tp));
        if (lead) acts.push(I(lead, 'Echoes', { mode: 'TAPE', time: 0.57, fb: 0.38, mix: 0.3 }, 'tape echo trailing the melody'));
        if (lead && !E.mods.spools && rnd() < 0.6) acts.push(...L.spoolsOn(lead, { slow: true, wow: 0.45, tone: 0.38 }));
        if (!E.mods.mantle && rnd() < 0.3) acts.push(...L.mantleOn(p, { dark: true, voicing: pick(['OPEN', 'NINTH']), level: 0.24 }), { do: 'insert', into: 'mantle', type: 'Cassette', set: { age: 0.5, wow: 0.6, mix: 0.8 }, why: 'the drone on a worn cassette too' });
        if (!G.beatless) acts.push(I('drums', 'Twin', { mode: 'LP', poles: '12dB', cutoff: 0.4, res: 0.08, spread: 0.1, motion: 0.05, mix: 1 }, 'dull the drums like an old sampler'), I('drums', 'Heat', { model: 'TAPE', drive: 0.3, tone: -0.3, mix: 0.6 }, 'saturated, dusty drums'));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'cutoff', 0.3, 'a round, soft bass'), K(bass, 'res', 0.05));
        if (c) acts.push({ do: 'add', type: 'Orbit', id: ob, why: 'a very slow LFO: the tape speed drifts' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.14), K(ob, 's2', 0.3),
          { do: 'mod', from: `${ob}.O1`, to: `${tp}.wow`, depth: 0.25, why: 'the wobble comes and goes' }, ...(kind(c) === 'Analog' ? [{ do: 'mod', from: `${ob}.O2`, to: `${c}.detune`, depth: 0.2, why: 'the detune drifts' }] : []));
        acts.push(K('mixer', 'verb', 0.55), K('mixer', 'dfb', 0.45));
      } else if (G.tex === 'hecker') {
        acts.push({ do: 'say', text: 'Tim Hecker colours: the chords are driven into tape saturation, then smeared through a cathedral, a granular cloud and a feedback network until they turn into one dense drone.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'SAW'), K(c, 'detune', 0.4), K(c, 'cutoff', 0.42), K(c, 'res', 0.1), K(c, 'env', 0.05), K(c, 'decay', 0.95));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'sus', 1, 'hold the tapes'), K(c, 'wow', 0.25));
        const ht = nid('heat'), gr = 'grains';
        if (c) acts.push(I(c, 'Heat', { model: ag > 0.55 ? 'FUZZ' : pick(['TAPE', 'TUBE']), drive: 0.5 + ag * 0.35, tone: -0.4, mix: 0.85 }, 'saturate the chords until they blur', ht),
          I(c, 'Halls', { type: 'CATHEDRAL', decay: 0.92, damp: 0.65, shim: 0, mix: 0.6 }, 'a huge, dark cathedral'),
          ...L.grainsOn(c, { size: 0.92, dens: 0.75, pitch: pick(['0', '-12']), spray: 0.7, fb: 0.55, level: 0.48, send: 0.6 }),
          I(gr, 'Horizon', { gravity: 0.86 + ag * 0.08, chaos: 0.25, damp: 0.6, mix: 0.45 }, 'a feedback network that thickens the cloud'),
          { do: 'add', type: 'Orbit', id: ob, why: 'very slow swells' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.1), K(ob, 's2', 0.5),
          { do: 'mod', from: `${ob}.O1`, to: `${ht}.drive`, depth: 0.2, why: 'the distortion swells and recedes' }, { do: 'mod', from: `${ob}.O2`, to: `${gr}.dens`, depth: 0.25, why: 'the cloud thickens and thins' });
        if (lead) acts.push(I(lead, 'Halls', { type: 'HALL', decay: 0.85, damp: 0.6, shim: 0, mix: 0.5 }, 'the cello far back in the room'));
        if (c && !E.mods.glacier && rnd() < 0.6) acts.push(...L.glacierOn(c, { stretch: 0.85, win: 'VAST', take: '4', level: 0.36 }));
        if (!E.mods.mantle && rnd() < 0.65) acts.push(...L.mantleOn(p, { dense: true, color: clamp(0.45 + ag * 0.3), level: 0.3, oct: '2' }));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'wave', 'TRI'), K(bass, 'cutoff', 0.24, 'a held sub under the drone'), K(bass, 'res', 0));
        acts.push(K('mixer', 'verb', 0.7), K('mixer', 'dfb', 0.4));
      } else if (G.tex === 'saw2') {
        acts.push({ do: 'say', text: 'Selected Ambient Works II colours: dark triangle pads, filters that drift open and closed over minutes, an enormous dark hall and a ghost an octave below.' });
        if (c && kind(c) === 'Analog') acts.push(K(c, 'wave', 'TRI'), K(c, 'detune', 0.25), K(c, 'cutoff', 0.3, 'dark'), K(c, 'res', 0.15), K(c, 'env', 0.08), K(c, 'decay', 0.95), K(c, 'glide', 0.25));
        if (c && kind(c) === 'Reel') acts.push(K(c, 'wow', 0.2), K(c, 'tone', 0.3, 'dark tapes'));
        const tw = nid('twin');
        if (c) acts.push(I(c, 'Twin', { mode: 'LP', poles: '24dB', cutoff: 0.36, res: 0.2, spread: 0.3, motion: 0.35, mix: 1 }, 'a stereo filter drifting left and right', tw),
          I(c, 'Halls', { type: pick(['HALL', 'BLOOM']), decay: 0.95, damp: 0.75, shim: 0, mix: 0.55 }, 'an enormous, dark hall'),
          ...L.grainsOn(c, { size: 0.95, dens: 0.35, pitch: '-12', spray: 0.4, fb: 0.3, level: 0.32, send: 0.6 }),
          { do: 'add', type: 'Orbit', id: ob, why: 'a filter drift measured in minutes' }, K(ob, 'r1', 0.07), K(ob, 's1', 0), K(ob, 'r2', 0.1), K(ob, 's2', 0),
          { do: 'mod', from: `${ob}.O1`, to: `${tw}.cutoff`, depth: 0.18, why: 'the filter opens and closes over minutes' }, { do: 'mod', from: `${ob}.O2`, to: 'grains.pos', depth: 0.3, why: 'the ghost wanders' });
        if (lead) acts.push(I(lead, 'Echoes', { mode: 'CLOUD', time: 0.57, fb: 0.45, mix: 0.35 }, 'a voice heard through the walls'));
        if (lead && !E.mods.glacier && rnd() < 0.4) acts.push(...L.glacierOn(lead, { stretch: 0.7, win: 'SMOOTH', take: '2', level: 0.3, tone: 0.4 }));
        if (!E.mods.mantle && rnd() < 0.6) acts.push(...L.mantleOn(p, { dark: true, voicing: pick(['OPEN', 'OCTAVES', 'SUS']), tone: 0.25, level: 0.28, sub: 0.3 }));
        if (bass && kind(bass) === 'Analog') acts.push(K(bass, 'wave', 'TRI'), K(bass, 'cutoff', 0.22, 'a sub drone'), K(bass, 'res', 0));
        acts.push(K('mixer', 'verb', 0.75), K('mixer', 'dfb', 0.35));
      }
      return acts;
    },
    // ----- wildcards (Rae 2026-11-28, directive 1A): after the genre recipe, bring in 1-2 modules the recipe did not use,
    // rotating through the least-used ones so every design hears something different. Reuses the performer's own
    // "add ..." moves, so the new module is patched in properly and the performance keeps playing it.
    wildcards(p, n = 1) {
      const out = [], have = new Set(E.order.filter(id => E.cablesFrom(id).length || E.cables.some(c => c.to.mod === id)).map(id => E.mods[id].kind));
      for (let k = 0; k < n; k++) {
        const saved = A.lastAdd; A.lastAdd = 0; // the design is allowed to add straight away
        const cands = WILD.filter(([mv, kd]) => !have.has(kd) && MOVES[mv] && (() => { try { return MOVES[mv].ok(); } catch (e) { return false; } })());
        A.lastAdd = saved;
        if (!cands.length) break;
        const [mv, kd] = wpick(cands.map(x => [x, 1 / (1 + (wildUse[x[1]] || 0))]));
        A.lastAdd = 0; let acts = []; try { acts = MOVES[mv].make(); } catch (e) { console.error(e); } A.lastAdd = performance.now();
        if (!acts.length) continue;
        have.add(kd); for (const x in wildUse) wildUse[x] *= 0.85; wildUse[kd] = (wildUse[kd] || 0) + 1; try { localStorage.setItem('patchmind.wild', JSON.stringify(wildUse)); } catch (e) { /* no storage */ }
        out.push({ do: 'say', text: `Wildcard: bringing in ${Mods.TYPES[kd]?.label?.split(' (')[0] || kd}, a module this recipe would not normally reach for.` }, ...acts);
      }
      return out;
    },
    // ----- every sound through an effect (Rae 2026-11-28, directive 1B): any source still going straight into the mixer
    // gets a chorus, phaser, ensemble, echo, room or tape, chosen for its role and varied across the rack
    fxEvery(p) {
      const acts = [], room = 25 - E.order.length; // leave room for the logic pack that follows (it adds 7 modules, the rack holds 32)
      const bare = E.cables.filter(c => E.mods[c.to.mod]?.kind === 'Mixer' && !PROC.has(E.mods[c.from.mod]?.kind) && E.mods[c.from.mod]);
      const seen = new Set(); bare.sort((a, b) => (a.from.mod === 'drums') - (b.from.mod === 'drums'));
      for (const c of bare) {
        if (acts.length >= room || seen.has(c.from.mod + c.from.port)) continue; seen.add(c.from.mod + c.from.port);
        acts.push(fullFx(c.from.mod, p, c.from.port));
      }
      if (acts.length) acts.unshift({ do: 'say', text: `Every sound gets an effect: ${acts.map(a => `${Mods.TYPES[a.type].label.split(' (')[0]} on ${E.mods[a.into].name}`).join(', ')}.` });
      return acts;
    },
    // ----- effects: 1-3 inserts chosen by the personality and genre, never the same few every time -----
    fxPack(p, max) {
      const ag = agg(p), ch = cha(p), calm = p.tr.calm, g = p.genre, acts = [], room = 30 - E.order.length;
      if (room < 2) return acts;
      const bass = ['titan', 'acid'].find(routed) || E.order.find(id => E.mods[id].kind === 'Titan' && routed(id));
      const leads = E.order.filter(id => routed(id) && ['Analog', 'Chip', 'Bodies', 'Reel', 'LPG', 'Sampler', 'Helix', 'Facet', 'Chameleon'].includes(E.mods[id].kind) && id !== bass && !(E.mods[id].kind === 'Sampler' && ['bass', 'breaks', 'texture', 'fx'].includes(Samples.INFO[E.mods[id].params.bank.choice]?.family)));
      const lead = leads.length ? pick(leads) : null, drums = routed('drums') ? 'drums' : null;
      const has = t => E.order.some(id => E.mods[id].kind === t && E.cables.some(c => c.from.mod === id));
      const I = (into, type, set, why, port) => ({ do: 'insert', into, port, type, set, why });
      const ideas = [];
      if (bass) {
        ideas.push([0.3 + ag * 1.3, () => I(bass, 'Heat', { model: ag > 0.6 ? pick(['FUZZ', 'FOLD', 'RECTIFY', 'TUBE', 'PARABOLA']) : pick(['TUBE', 'TAPE']), drive: 0.25 + ag * 0.4, tone: -0.2, mix: 0.55 + ag * 0.35 }, 'grit on the bass')]);
        ideas.push([g === 'dubstep' ? 1.8 : 0.25 + ch * 0.4, () => I(bass, 'Vowel', { vowel: rnd() * 0.5, res: 0.5, drive: 0.4, mix: 0.75 }, 'a talking formant on the bass')]);
        ideas.push([0.2 + ag * 0.3, () => I(bass, 'Twin', { mode: 'LP', poles: '24dB', cutoff: 0.42 + rnd() * 0.1, res: 0.15 + ag * 0.15, spread: 0.12, motion: 0.1, env: 0.45 + ag * 0.3, mix: 1 }, 'an envelope-opened filter on the bass')]);
        ideas.push([ch * 0.7, () => I(bass, 'Bode', { shift: 0.52 + rnd() * 0.04, fb: 0.15, mix: 0.3 }, 'a slight frequency shift for an inharmonic edge')]);
      }
      if (lead) {
        ideas.push([0.7 + calm * 0.3, () => I(lead, 'Echoes', { mode: pick(['TAPE', 'PINGPONG', 'MULTI', 'CLOUD']), time: pick([0.43, 0.5, 0.57]), fb: 0.35 + ch * 0.25, mix: 0.3 }, 'echoes around the lead')]);
        ideas.push([0.3 + calm * 0.9 + (g === 'ambient' ? 1 : 0), () => I(lead, 'Halls', { type: pick(['HALL', 'PLATE', 'CATHEDRAL', 'BLOOM', 'SPRING']), decay: 0.45 + calm * 0.3, shim: 0, mix: 0.35 }, 'a room of its own')]);
        ideas.push([0.5, () => I(lead, 'Ensemble', { mode: pick(['CHORUS', 'ENSEMBLE', 'DIMENSION', 'FLANGER', 'TZF']), depth: 0.6, mix: 0.5 }, 'width and movement')]);
        ideas.push([0.45 + ch * 0.25, () => I(lead, 'Twin', { mode: pick(['LP', 'BAND', 'BP']), cutoff: 0.5 + rnd() * 0.12, res: 0.2 + ch * 0.2, spread: 0.3 + rnd() * 0.3, motion: 0.2 + calm * 0.3, env: 0.3, mix: 1 }, 'a stereo filter that breathes left and right')]);
        ideas.push([0.35 + ch * 0.3, () => I(lead, 'Phaser', { stages: pick([4, 8, 12]), rate: 0.25, regen: 0.5, mix: 0.6 }, 'a sweeping phaser')]);
        ideas.push([0.25 + calm * 0.4 + ch * 0.3, () => I(lead, 'Prism', { i1: pick([12, 7, 5, -12]), i2: pick([7, 19, -5, 12]), fb: 0.3 + ch * 0.3, mix: 0.3 }, 'cascading harmonies')]);
        ideas.push([g === 'ambient' || calm > 0.5 ? 0.9 : 0.25, () => I(lead, 'Cassette', { age: 0.35 + rnd() * 0.3, wow: 0.35, mix: 0.8 }, 'a worn tape colour')]);
        ideas.push([g === 'ambient' ? 0.15 : 0.25, () => I(lead, 'Sympathy', { chord: pick(['MIN', 'SUS4', 'MIN9', 'FIFTH']), decay: 0.5, mix: 0.35 }, 'sympathetic strings ringing in key')]);
        ideas.push([ch * 1.1 + (g === 'experimental' || g === 'noise' ? 0.8 : 0), () => I(lead, 'Horizon', { gravity: 0.85 + ch * 0.18, chaos: ch * 0.6, mix: 0.3 }, 'a chaotic feedback cloud')]);
        ideas.push([ch * 0.6 + ag * 0.3, () => I(lead, 'Bode', { mode: pick(['SINGLE', 'STEREO']), shift: 0.5 + (rnd() - 0.5) * 0.12, fb: 0.5, mix: 0.35 }, 'a barber-pole frequency spiral')]);
      }
      if (drums) {
        ideas.push([0.25 + ag * 0.9, () => I(drums, 'Pump', { glue: 0.4 + ag * 0.3, ott: ag * 0.5, gain: 0.55 }, 'glue and punch on the drums')]);
        ideas.push([0.2 + ag * 0.6 + ch * 0.4, () => I(drums, 'Stutter', { type: 'MIX', chance: 0.15 + ch * 0.25 }, 'glitch fills at the ends of bars')]);
        ideas.push([g === 'noise' || g === 'chip' ? 0.8 : 0.15, () => I(drums, 'Heat', { model: 'CRUSH', bits: 0.5, rate: 0.55, mix: 0.5 }, 'crushed drums')]);
      }
      // bus effects on the whole mix
      if (E.mods.mixer && E.findCable('monitor', 'IN')?.from.mod === 'mixer') {
        ideas.push([ag > 0.55 ? 0.7 + ag * 0.6 : 0.1, () => I('mixer', 'Pump', { glue: 0.35, ott: 0.25 + ag * 0.3, pump: /edm|dubstep|house|techno|trance|big room/i.test(p.task + ' ' + g) || ag > 0.7 ? 0.45 : 0, gain: 0.5 }, 'squash and sidechain pump on the whole mix')]);
      }
      { const fw = Genres.get(g)?.fxw; if (fw) ideas.forEach(x => { try { const t = x[1]().type; x[0] *= fw[t] ?? 1; } catch (e) { /* keep */ } }); }
      const n = Math.min(max || (1 + (rnd() < 0.6) + (ag + ch > 1.2 ? 1 : 0)), Math.floor(room / 1));
      const chosen = [];
      for (let k = 0; k < n && ideas.length; k++) { const f = wpick(ideas.map((x, i) => [i, x[0]])); const a = ideas[f][1](); ideas.splice(f, 1); if (!has(a.type) || rnd() < 0.3) chosen.push(a); }
      if (!chosen.length) return acts;
      acts.push({ do: 'say', text: `Adding effects: ${chosen.map(a => Mods.TYPES[a.type].label.split(' (')[0] + ' on ' + E.mods[a.into].name).join(', ')}.` }, ...chosen);
      return acts;
    },
    // ----- modulation: an LFO module wired straight onto 2-4 knobs (synths, filters, effects) -----
    modPack(p, o = {}) {
      const tg = modTargets(); if (tg.length < 1 || E.order.length > 29) return [];
      if (!o.kind && !E.mods.scribe && E.mods.clock && rnd() < 0.25) return scribeLayer(p); // sometimes a recorded hand instead of an LFO
      const ch = cha(p), ag = agg(p), drama = o.drama ?? (ag + ch > 1.1 ? 1 : p.tr.calm > 0.5 ? 0 : rnd() < 0.5 ? 1 : 0);
      const kind = o.kind || wpick([['Orbit', 2], ['Performer', /dubstep|edm|house|techno|trance/i.test(p.genre + p.task) ? 1.6 : 0.6], ['Attractor', 0.3 + ch * 1.2]]);
      const id = E.newId(LFO.TYPES[kind].prefix), acts = [{ do: 'say', text: `Adding ${LFO.TYPES[kind].label.split(' (')[0]} to move ${Math.min(tg.length, 4)} knobs ${drama ? 'dramatically' : 'subtly'}.` }, { do: 'add', type: kind, id, why: drama ? 'big, obvious movement' : 'slow, subtle movement' }];
      let outs;
      if (kind === 'Orbit') {
        acts.push(K(id, 'r1', drama ? pick([0.6, 0.73, 0.8]) : pick([0.07, 0.14, 0.2])), K(id, 's1', rnd() * 0.75), K(id, 'r2', drama ? pick([0.47, 0.67]) : pick([0.14, 0.2, 0.27])), K(id, 's2', rnd()));
        if (ch > 0.5) acts.push(K(id, 'xmod', ch * 0.5, 'the LFOs push each other around'));
        outs = ['O1', 'O2', 'O3', 'O4'];
      } else if (kind === 'Performer') {
        acts.push({ do: 'performer', mod: id, lane: 1, preset: pick(drama ? ['WOB8', 'WOB3', 'DUB', 'TALK', 'STUTTER'] : ['SWEEP', 'RISE', 'STAIRS']) }, { do: 'performer', mod: id, lane: 2, preset: pick(['PUMP', 'GATE', 'SWEEP', 'TALK']) });
        outs = ['P1', 'P2', 'P1', 'P2'];
      } else { acts.push(K(id, 'model', pick(LFO.MODELS.slice(0, 3))), K(id, 'speed', drama ? 0.6 : 0.3), K(id, 'chaos', 0.4 + ch * 0.5)); outs = ['X', 'Y', 'Z', 'X']; }
      const picks = tg.sort(() => rnd() - 0.5).slice(0, drama ? 4 : 3);
      picks.forEach(([m, k, sub, dra], i) => acts.push({ do: 'mod', from: `${id}.${outs[i % outs.length]}`, to: `${m}.${k}`, depth: safeDepth(m, k, drama ? dra : sub), why: drama ? 'big movement' : 'gentle drift' }));
      return acts;
    },
    // a macro knob that sweeps several knobs together, plus a riser for the builds
    macroPack() {
      const tg = modTargets(); if (tg.length < 2 || E.order.length > 29 || E.order.some(id => E.mods[id].kind === 'Macros')) return [];
      const id = E.newId('macro'), all = tg.sort(() => rnd() - 0.5), picks = all.slice(0, 3), riseT = all[3] || null;
      return [{ do: 'say', text: 'Adding a macro: one knob that opens several things at once, and a riser for the builds.' }, { do: 'add', type: 'Macros', id, why: 'one knob for big gestures' },
        ...picks.map(([m, k, , dra]) => ({ do: 'mod', from: `${id}.M1`, to: `${m}.${k}`, depth: safeDepth(m, k, Math.abs(dra)), why: 'macro 1 opens it' })),
        ...(riseT ? [{ do: 'mod', from: `${id}.RISE`, to: `${riseT[0]}.${riseT[1]}`, depth: safeDepth(riseT[0], riseT[1], Math.abs(riseT[3])), why: 'the riser opens it during builds' }] : [])];
    },
    // ----- logic: on every design, Logic, Edge and Compare build rhythms and switches the song sections then reshape -----
    // Logic makes a new drum line out of two rhythms (cutting in front of whatever already plays the drums' TRIG),
    // Edge turns a bass or lead line's note-offs into hits on Logic's third input, and Compare turns a slow LFO
    // into hits and a 0/1 switch. The song engine changes all three per section (see LOGIC_ROLE).
    logicPack(p, o = {}) {
      const acts = [], used = k => E.order.find(id => E.mods[id].kind === k && E.cablesFrom(id).length);
      const room = () => 32 - E.order.length - acts.filter(a => a.do === 'add').length;
      const seqs = activeSeqs(), bassSeq = seqs.find(id => E.cablesFrom(id, 'NOTE').some(c => ['Titan', 'Analog'].includes(E.mods[c.to.mod]?.kind) && /titan|acid|bass/.test(c.to.mod))) || seqs[0];
      const calm = p.tr.calm, ag = agg(p);
      let lg = used('Logic'), lgC = false, lgDrums = !!(lg && E.findCable('drums', 'TRIG')?.from.mod === lg);
      // knobs this pack drops a 0/1 or stepped level on, one each (modTargets() does not know about this plan yet)
      const taken = new Set(), knobFor = (not) => { const k = modTargets().filter(([m, kk]) => !taken.has(m + '.' + kk) && !(not && not.test(m))).sort(() => rnd() - 0.5)[0]; if (k) taken.add(k[0] + '.' + k[1]); return k; };
      // 1. LOGIC: two rhythms in, a third out
      if (!lg && drumsOn() && room() >= 1) {
        lg = E.newId('logic');
        const ex = E.findCable('drums', 'TRIG'), exSrc = ex ? `${ex.from.mod}.${ex.from.port}` : null;
        const gates = seqs.filter(id => id !== bassSeq || seqs.length === 1).map(id => id + '.GATE');
        const other = gates.length ? pick(gates) : 'clock.BEAT';
        const a = exSrc || other, b = exSrc ? other : (other === 'clock.BEAT' ? 'clock.CLK' : 'clock.BEAT');
        const fn = o.fn || (calm > 0.5 ? 'AND' : pick(['XOR', 'XOR', 'ONEHOT', 'OR']));
        const nm = s => s.split('.')[0] === 'clock' ? (s.endsWith('BEAT') ? 'the beat' : 'the 16ths') : E.mods[s.split('.')[0]].name;
        acts.push({ do: 'say', text: `Logic: ${nm(a)} against ${nm(b)} makes a third rhythm for the drums. Each section of the song switches its function (AND sparse, XOR and ONEHOT syncopated, OR busy).` },
          { do: 'add', type: 'Logic', id: lg, why: 'boolean gates that make a new rhythm out of two' });
        if (ex) acts.push({ do: 'unpatch', to: 'drums.TRIG', why: 'Logic cuts in between this rhythm and the drums' });
        acts.push(P(a, `${lg}.A`, exSrc ? 'the rhythm that was playing the drums' : 'first rhythm'), P(b, `${lg}.B`, 'second rhythm'),
          K(lg, 'pass', exSrc ? 'LAST' : 'A', exSrc ? 'keep each hit\'s own drum' : null), K(lg, 'fn', fn, `${fn} for now; the sections will change it`));
        if (!exSrc) acts.push(K('drums', 'trigv', pick(['RS', 'LT', 'CP', 'HT', 'SD']), 'a mid or low drum, never the cowbell'));
        acts.push(P(`${lg}.OUT`, 'drums.TRIG', 'the combined rhythm plays the drums'));
        lgC = true; lgDrums = true;
      } else if (lg && !E.findCable(lg, 'C')) lgC = true;
      // 1b. TIMING: between Logic and the drums, a step mask that each section changes (and ratchet rolls for fills)
      let tm = used('Timing');
      if (!tm && lgDrums && room() >= 1) {
        tm = E.newId('timing');
        acts.push({ do: 'say', text: 'Timing: the logic rhythm goes through a step mask on the 16ths before it reaches the drums. Verses thin it, choruses open it, fills turn it into ratchet rolls.' },
          { do: 'add', type: 'Timing', id: tm, why: 'a clock-controlled gate: only chosen steps pass' },
          { do: 'unpatch', to: 'drums.TRIG', why: 'Timing goes in between' }, P(`${lg}.OUT`, `${tm}.IN`, 'the logic rhythm'), P('clock.CLK', `${tm}.CLK`, 'one mask step per 16th'),
          K(tm, 'mode', 'MASK', 'mask mode'), K(tm, 'mask', calm > 0.5 ? 'x.x.' : pick(['x.xx.x..', 'xx.x', 'x..x..x.']), 'a pattern of open steps'), P(`${tm}.OUT`, 'drums.TRIG', 'the masked rhythm plays the drums'));
      } else if (tm && !E.findCable(tm, 'CLK')) tm = null;
      // 1c. COUNT: counts bars into phrases; STEP climbs across the phrase on a knob, DIV realigns the mask
      let cnt = used('Count');
      if (!cnt && room() >= 1) {
        cnt = E.newId('count'); const k = knobFor(/^cmp|^count|^flip/);
        acts.push({ do: 'say', text: `Count: it counts bars into 4-bar phrases${k ? `, and its staircase raises ${E.mods[k[0]].name} ${E.mods[k[0]].params[k[1]].label} one step per bar` : ''}. Each section sets the phrase length.` },
          { do: 'add', type: 'Count', id: cnt, why: 'a bar counter: phrases, steps and divisions' }, P('clock.BAR', `${cnt}.CLK`, 'one count per bar'), K(cnt, 'n', '4', 'four-bar phrases'));
        if (k) acts.push({ do: 'mod', from: `${cnt}.STEP`, to: `${k[0]}.${k[1]}`, depth: safeDepth(k[0], k[1], k[2]), why: 'a stepped rise across each phrase' });
        if (tm) acts.push(P(`${cnt}.DIV`, `${tm}.RST`, 'the mask starts over on every phrase'));
      }
      // 1d. FLIP: one channel alternates every bar, the other every phrase; each flips a knob
      if (!used('Flip') && room() >= 1) {
        const fl = E.newId('flip'), k1 = knobFor(/^cmp|^count|^flip/), k2 = cnt ? knobFor(/^cmp|^count|^flip/) : null;
        if (k1 || k2) {
          acts.push({ do: 'say', text: `Flip: a toggle that alternates every bar${cnt ? ' and another that alternates every phrase' : ''}, each switching a knob back and forth${k1 ? ` (${E.mods[k1[0]].name} ${E.mods[k1[0]].params[k1[1]].label})` : ''}.` },
            { do: 'add', type: 'Flip', id: fl, why: 'flip-flops: on one bar, off the next' }, K(fl, 'mode1', 'TOGGLE'), K(fl, 'mode2', 'TOGGLE'), P('clock.BAR', `${fl}.CLK1`, 'flips every bar'));
          if (cnt) acts.push(P(`${cnt}.DIV`, `${fl}.CLK2`, 'flips every phrase'));
          if (k1) acts.push({ do: 'mod', from: `${fl}.L1`, to: `${k1[0]}.${k1[1]}`, depth: safeDepth(k1[0], k1[1], k1[2]), why: 'on one bar, off the next' });
          if (k2) acts.push({ do: 'mod', from: `${fl}.L2`, to: `${k2[0]}.${k2[1]}`, depth: safeDepth(k2[0], k2[1], k2[2]), why: 'phrase A, phrase B' });
        }
      }
      // 2. EDGE: the bass or lead line's note-offs (and onsets) become hits
      if (!used('Edge') && bassSeq && room() >= 1) {
        const ed = E.newId('edge'), tgt = [lgC && `${lg}.C`, freeIn('slope.TRIG') && E.mods.slope && 'slope.TRIG', E.mods.grains && freeIn('grains.TRIG') && 'grains.TRIG'].filter(Boolean);
        if (tgt.length) {
          const to = tgt[0], port = to.endsWith('.C') ? 'FALL' : 'BOTH';
          acts.push({ do: 'say', text: `Edge: ${E.mods[bassSeq].name}'s ${port === 'FALL' ? 'note-offs' : 'note starts and ends'} become triggers for ${to.endsWith('.C') ? 'Logic\'s third input, so the bass line shapes the drum rhythm too' : E.mods[to.split('.')[0]].name}.` },
            { do: 'add', type: 'Edge', id: ed, why: 'edge detector: hits from the ends of notes' },
            P(`${bassSeq}.NOTE`, `${ed}.IN`, 'the line to listen to'), K(ed, 'width', 0, 'short triggers for now'), P(`${ed}.${port}`, to, port === 'FALL' ? 'a hit as each note ends' : 'two hits per note'));
          if (to.endsWith('.C')) lgC = false;
        }
      }
      // 3. COMPARE: a slow LFO crossing a line becomes hits and a 0/1 switch
      if (!used('Compare') && room() >= 1) {
        let src = cvSources().find(s => /^orbit|^attr|^swarm/.test(s)) || cvSources()[0];
        if (!src && room() >= 2) {
          const ob = E.newId('orbit');
          acts.push({ do: 'add', type: 'Orbit', id: ob, why: 'a slow LFO for the comparator to watch' }, K(ob, 'r1', pick([0.14, 0.2]), 'slow: a few crossings a phrase'), K(ob, 's1', 0));
          src = `${ob}.O1`;
        }
        const tg = [lgC && `${lg}.C`, E.mods.prime && freeIn('prime.NEXT') && 'prime.NEXT', ...E.order.filter(id => E.mods[id].kind === 'Stutter' && freeIn(id + '.TRIG')).map(id => id + '.TRIG'),
          E.mods.grains && freeIn('grains.TRIG') && 'grains.TRIG', E.mods.slope && freeIn('slope.TRIG') && 'slope.TRIG'].filter(Boolean);
        const knob = knobFor(/^cmp|^count|^flip/);
        if (src && (tg.length || knob)) {
          const cmp = E.newId('cmp'), lvl = 0.15 + rnd() * 0.25, to = tg[0];
          const what = !to ? '' : to.endsWith('.C') ? 'Logic\'s third input' : to === 'prime.NEXT' ? 'the rhythm generator, stepping it to the next base rhythm' : E.mods[to.split('.')[0]].name;
          acts.push({ do: 'say', text: `Compare: when ${E.mods[src.split('.')[0]]?.name || 'the LFO'} rises past ${lvl.toFixed(2)}${what ? `, it fires ${what} on the grid` : ''}${knob ? `; while it is above, ${E.mods[knob[0]].name} ${E.mods[knob[0]].params[knob[1]].label} jumps` : ''}. Each section moves the line.` },
            { do: 'add', type: 'Compare', id: cmp, why: 'a comparator: turns a moving voltage into hits and switches' },
            P(src, `${cmp}.A`, 'the voltage to watch'), K(cmp, 'thr', (lvl + 1) / 2, 'the line it has to cross'), K(cmp, 'hyst', 0.2, 'hysteresis so it does not chatter'), K(cmp, 'snap', ag > 0.6 ? '1/16' : '1/8', 'land the hits on the grid'));
          if (to) acts.push(P(`${cmp}.UP`, to, 'each upward crossing fires it'));
          if (knob) acts.push({ do: 'mod', from: `${cmp}.GT`, to: `${knob[0]}.${knob[1]}`, depth: safeDepth(knob[0], knob[1], knob[2]), why: 'a 0/1 switch: up while the LFO is above the line' });
        }
      }
      return acts;
    }
  };

  const RECIPES = {
    acid: p => ({ bpm: 128 + Math.round(rnd() * 8), kit: '909', acts: [...L.drums(p, 'acid', '909'), ...L.acid(p), ...L.workoutDrums('RS', '1/16', 5, 0.85), ...(cha(p) > 0.45 || agg(p) > 0.6 ? L.geiger(p) : []), ...(p.mode === 'perform' ? L.slopeTo('acid.CUT') : [])] }),
    dubstep: p => ({ bpm: 140, acts: [...L.drums(p, 'half', '909'), ...L.titan(p, true), ...L.workoutDrums('CH', '1/16T', 7, 0.6), ...(cha(p) > 0.45 ? [...L.geiger(p), ...L.geigerDrums()] : [])] }),
    dnb: p => ({ bpm: 172, acts: [...L.drums(p, 'dnb', '909'), ...L.titan(p, false, 'reese'), ...(rnd() < 0.35 ? L.bodies(p, 'STRING', 4) : L.reelLayer(p, pick(['STRINGS', 'CHOIR', 'CELLO']))), ...L.swarmTo(['titan.CUT'], '1 BAR'), ...(rnd() < 0.6 ? L.primeDrums({ ...p, genre: 'dnb' }) : [])] }),
    techno: p => ({ bpm: 130, acts: [...L.drums(p, 'techno', '909'), ...L.acid(p), K('acid', 'model', 'LADDER'), K('acid', 'decay', 0.2), ...L.bodies(p, 'MEMBRANE', 1), ...L.slopeTo('acid.CUT'), ...L.workoutDrums(pick(['RS', 'LT', 'CP']), '1/16', 3, 0.9), ...L.grainsOn('bodies', { size: 0.45, dens: 0.4, level: 0.35, send: 0.5 })] }),
    house: p => ({ bpm: 124, acts: [...L.drums(p, 'house', '909'), ...(rnd() < 0.5 ? L.primeDrums(p) : []), ...L.lead(p, 'JOVE'), ...L.contourEnv('lead', 'seq2.GATE'), K('lead', 'cutoff', 0.35, 'closed down so the envelope plucks it'), ...L.acid(p), K('acid', 'model', 'LADDER'), K('acid', 'res', 0.3)] }),
    chip: p => ({ bpm: 150, acts: [...L.drums(p, 'chip', 'LOFI'), ...L.chip(p), ...L.lead(p, 'SEM'), K('seq2', 'oct', 1)] }),
    // ambient is no longer a legacy recipe: genres.js holds three flavours and L.genre + L.ambientTex build them
    noise: p => ({ bpm: 145, acts: [...L.drums(p, 'noise', 'DIRT'), ...L.geiger(p), ...L.geigerDrums(), ...L.titan(p, true), K('titan', 't1', 'METAL'), P('ent.CV', 'titan.CUT', 'random voltages tear at the bass filter'), P('clock.CLK', 'ent.CLK'), ...L.shTo('fold.FOLD', 'geiger.TRIG'), ...L.grainsOn('titan', { size: 0.3, dens: 0.8, pitch: '-12', spray: 0.8, fb: 0.5, level: 0.4, send: 0.2 })] }),
    trap: p => ({ bpm: 140, acts: [...L.drums(p, 'trap', '808'), K('drums', 'decay', 0.9), K('drums', 'tune', 0.35), ...L.lead(p, 'PROPHECY'), ...L.workoutDrums('CH', '1/32', 11, 0.55)] }),
    experimental: p => ({ bpm: 100, acts: [...L.bodies(p, 'STRING', 1), ...L.geiger(p), P('geiger.TRIG', 'slope.TRIG'), K('slope', 'cycle', 'OFF'), P('ent.CV', 'fold.FOLD', 'noise CV animates the folds'), ...L.chip(p), K('chip', 'wave', 'METAL'), K('mixer', 'l5', 0.35), ...L.marblesLayer(p, 'lead'), K('lead', 'model', 'PROPHECY'), ...L.contourEnv('lead', 'marbles.T1'), K('contour', 'cy2', 'ON'), P('contour.OUT2', 'vcfq.CV', 'cycling function sweeps the filter'), ...L.shTo('lead.FM', 'marbles.T3')] })
  };

  // ======================= SOUND-SHAPING MOVES (the learning part) =======================
  // heard: patched into a mixer, directly or through a chain of effects
  const reachesMix = (id, d = 0) => d < 7 && E.cables.some(c => c.from.mod === id && c.to.port[0] !== '@' && (E.mods[c.to.mod]?.kind === 'Mixer' || (isFx(c.to.mod) && reachesMix(c.to.mod, d + 1))));
  const routed = id => reachesMix(id);
  const CUTKEY = { Analog: 'cutoff', Titan: 'cut', VCFQ: 'freq' };
  const voiceCut = () => E.order.filter(id => CUTKEY[E.mods[id].kind] && routed(id)).map(id => [id, CUTKEY[E.mods[id].kind]]);
  const activeSeqs = () => E.order.filter(id => kindIs(id, 'StepSeq') && E.cablesFrom(id, 'NOTE').length);
  const VOICE_KINDS = ['Analog', 'Titan', 'Chip', 'Bodies', 'VCFQ', 'Reel', 'Helix', 'Facet', 'Chameleon'];
  const CORE_IDS = ['duet', 'seq1', 'seq2', 'ent', 'drums', 'acid', 'lead', 'geiger', 'titan', 'chip', 'bodies', 'slope', 'fold', 'vcfq', 'contour', 'swarm', 'work', 'grains', 'marbles', 'tools', 'reel', 'lpg', 'crate', 'keys', 'comp', 'horn', 'brk', 'tex', 'tex2', 'fxs', 'reel2', 'helix', 'weave', 'arpv', 'arpv2', 'terrain', 'facet', 'sc808', 'lattice', 'spools', 'cipher', 'glacier', 'tumbler', 'scribe', 'mantle', 'cham', 'cubit', 'strata', 'rico', 'flo', 'stride', 'treadle', 'climb', 'lens', 'tangle', 'kiln', 'scrawl', 'dial', 'vellum', 'bounce', 'cdj'];

  // ----- pattern variations and songs -----
  // B: a development of A, C: a stripped-back version, D: a fill. Each picks one of several ways to do it.
  function variation(notes, kind) {
    let n = notes.slice(); const rats = Array(16).fill(1), probs = Array(16).fill(1);
    const hits = n.map((v, i) => v == null ? -1 : i).filter(i => i >= 0), last = hits.length ? n[hits[hits.length - 1]] : 0;
    let why;
    if (kind === 'B') {
      const how = pick(['answer', 'invert', 'shift', 'octave', 'rotate', 'swap', 'echo']);
      if (how === 'answer') { let v = n.slice(0, 8).filter(x => x != null).pop() ?? 0; for (let i = 8; i < 16; i++) if (n[i] != null) { v += pick([-2, -1, 1, 2, 3, -3]); n[i] = v; } why = 'same question, new answer in the second half'; }
      else if (how === 'invert') { const piv = n[hits[0]] ?? 0; n = n.map(v => v == null ? null : 2 * piv - v); why = 'the line turned upside down'; }
      else if (how === 'shift') { const t = pick([-3, -2, 2, 3, 4]); n = n.map((v, i) => v == null || i < 8 ? v : v + t); why = `second half moved ${t > 0 ? 'up' : 'down'} ${Math.abs(t)} steps`; }
      else if (how === 'octave') { n = n.map(v => v != null && rnd() < 0.3 ? v + (v > 4 ? -7 : 7) : v); why = 'some notes jump octaves'; }
      else if (how === 'rotate') { const r = pick([1, 2, 3, 5, 6]); n = notes.map((_, i) => notes[(i + 16 - r) % 16]); why = `the whole line pushed ${r} step${r > 1 ? 's' : ''} later`; }
      else if (how === 'echo') { const k = pick([3, 4, 6]); n = n.map((v, i) => v != null ? v : (i >= k && notes[i - k] != null && rnd() < 0.5 ? notes[i - k] + pick([0, 0, 2, -2]) : null)); why = `ghostly echoes ${k} steps behind`; }
      else { for (let k = 0, c = ri(2, 4); k < c; k++) { const j = ri(0, 15); n[j] = rnd() < 0.3 ? null : (n[j] ?? last ?? 0) + pick([-2, -1, 1, 2, 3]); } why = 'a few notes swapped'; }
      if (rnd() < 0.4) rats[pick([7, 15])] = 2;
    }
    if (kind === 'C') {
      const mode = pick(['beats', 'alternate', 'skeleton', 'long']);
      n = n.map((v, i) => v == null ? null : mode === 'beats' ? (i % 4 === 0 ? v : null) : mode === 'alternate' ? (hits.indexOf(i) % 2 === 0 ? v : null) : mode === 'skeleton' ? ([hits[0], hits.find(h => h >= 8), hits[hits.length - 1]].includes(i) ? v : null) : (i < 8 ? v : null));
      if (n.filter(v => v != null).length < 2) { n = notes.map((v, i) => hits.indexOf(i) % 2 === 0 ? v : null); why = null; }
      if (!n.some(v => v != null)) n[0] = notes[hits[0]] ?? 0;
      why = why === null ? 'every other note' : { beats: 'only the notes on the beat', alternate: 'every other note', skeleton: 'just the bones of the line', long: 'first half only, then space' }[mode];
    }
    if (kind === 'D') {
      const how = pick(['run up', 'run down', 'roll', 'stutter']);
      for (let i = 12; i < 16; i++) {
        if (how === 'run up') n[i] = (last ?? 0) + (i - 11);
        else if (how === 'run down') n[i] = (last ?? 0) - (i - 11);
        else if (how === 'roll') { if (n[i] == null) n[i] = pick([0, 2, 4, 7]); rats[i] = pick([2, 3, 4]); }
        else { n[i] = n[12] ?? last ?? 0; rats[i] = i % 2 ? 3 : 1; }
      }
      for (let i = 0; i < 12; i++) if (n[i] != null && rnd() < 0.3) probs[i] = 0.6;
      why = how;
    }
    n = n.map(v => v == null ? null : clamp(Math.round(v), -7, 14));
    return { notes: n, ratchets: rats, probs, why };
  }
  // Write patterns B (variation), C (sparse) and D (fill) from A, then chain them into a song
  function songify(seq, base, songOn, why) {
    const acts = [];
    for (const k of ['B', 'C', 'D']) { const v = variation(base.notes, k); acts.push({ do: 'pattern', mod: seq, pat: k, ...v, accents: base.accents || [], slides: k === 'C' ? [] : base.slides || [], why: { B: 'variation', C: 'breakdown', D: 'fill' }[k] + ': ' + v.why }); }
    acts.push({ do: 'song', mod: seq, chain: pick([[['A', 4], ['B', 4], ['A', 4], ['C', 2], ['D', 1], ['B', 4], ['C', 2]], [['C', 2], ['A', 4], ['B', 2], ['A', 2], ['D', 1], ['B', 4]], [['A', 2], ['B', 2], ['A', 2], ['D', 1], ['C', 4], ['B', 4], ['D', 1]], [['A', 8], ['C', 4], ['B', 8], ['D', 1]], [['B', 4], ['A', 4], ['C', 2], ['A', 2], ['B', 2], ['D', 1]]]), on: songOn, why: songOn ? 'arrange the patterns into a song' : 'song written, I will switch patterns by hand during the set' });
    return acts;
  }
  const LAYERS = {
    acid: ['Analog:LADDER', 'Reel', 'Chip', 'Analog:SCREAM', 'Titan', 'Bodies'], dubstep: ['Chip', 'Analog:SCREAM', 'Reel', 'Titan', 'Analog:ODYSSEY'], dnb: ['Analog:JOVE', 'Reel', 'Chip', 'Titan', 'Bodies'],
    ambient: ['Reel', 'Analog:JOVE', 'Bodies', 'Analog:SEM', 'Reel', 'Helix'], chip: ['Chip', 'Analog:ODYSSEY', 'Reel'], noise: ['Analog:SCREAM', 'Titan', 'Reel', 'Bodies', 'Chip'],
    experimental: ['Bodies', 'Chip', 'Analog:PROPHECY', 'Reel', 'Titan', 'Helix', 'Facet'], default: ['Analog:PROPHECY', 'Bodies', 'Chip', 'Analog:SEM', 'Reel', 'Titan', 'Analog:ODYSSEY', 'Helix', 'Facet']
  };
  // ----- wildcards and every-source effects (Rae 2026-11-28, directives 1A and 1B) -----
  // [performer move that adds it, module kind]: the pool L.wildcards rotates through, least-used first
  const WILD = [['add envelope', 'Contour'], ['add lfo swarm', 'Swarm'], ['add grains', 'Grains'], ['add clock brain', 'Workout'], ['add random melody', 'Marbles'], ['add sample and hold', 'Toolbox'],
    ['add rhythm generator', 'Prime'], ['add complex oscillator', 'Helix'], ['add dual arpeggiator', 'Weave'], ['add tape keyboard', 'Reel'], ['add low-pass gate', 'LPG'], ['add 808 percussion', 'SC808'], ['add FM voice', 'Facet'], ['add matrix mixer', 'Lattice'], ['add tape loops', 'Spools'], ['add vocoder', 'Cipher'], ['add listener', 'Duet'], ['add time-stretch', 'Glacier'], ['add bit sequencer', 'Tumbler'], ['add gesture recorder', 'Scribe'], ['add drone', 'Mantle'], ['add macro oscillator', 'Chameleon'], ['add wave cube', 'Cubit'], ['add filter bank', 'Strata'], ['add bouncing ball', 'Ricochet'], ['add drummer', 'Flourish'], ['add stage sequencer', 'Stride'], ['add pattern filter', 'Treadle'], ['add slow climb', 'Climb'], ['add scope', 'Lens'], ['add chaos synth', 'Tangle'], ['add warm filter', 'Kiln'], ['add typed rhythm', 'Scrawl'], ['add chord clock', 'Dial'], ['add snare voice', 'Vellum'], ['bounce a part', 'Bounce'], ['add cdj decks', 'CDJ']];
  let wildUse = {}; try { wildUse = JSON.parse(localStorage.getItem('patchmind.wild') || '{}'); } catch (e) { /* no storage */ }
  A.wildUse = () => wildUse;
  // modules whose output is already processing: they do not need an effect of their own on the way to the mixer
  const PROC = new Set([...FXK, 'Twin', 'Grains', 'Mixer', 'Monitor', 'Lattice', 'Spools', 'Glacier', 'Cipher', 'Strata', 'Treadle', 'Kiln', 'CDJ']);
  // a "fullness" effect for one source, picked for its role, weighted by the genre and away from types the rack already has
  // Scrawl: four typed drum lanes. A back beat or clave up front, ghost notes, and one Euclidean lane of another length
  // that drifts against the bar. No hats by default (the drum machine has its own, and Rae keeps the highs down).
  function scrawlOn(p) {
    const g = p.genre || '', calm = (p.tr?.calm ?? 0.4) > 0.55, P5 = Scrawl.PRESETS;
    const one = /house|disco|techno/.test(g) ? P5.back : /dnb|jungle|break|trap|hiphop/.test(g) ? P5.break : /dub|reggae/.test(g) ? P5.dub : calm ? P5.sparse : pick([P5.back, P5.clave, P5.tresillo + P5.tresillo]);
    const two = pick([P5.ghosts, P5.shuffle, P5.offhat.replace(/x/g, 'o')]), three = pick(['e(3,8)', 'e(5,16,2)', 'e(3,7)', 'e(5,12,1)', P5.clave]), four = calm ? '' : pick(['e(2,5)', 'e(3,10,3)', P5.roll, '']);
    const port = freeIn('drums.TRIG') ? 'TRIG' : 'TRIG2';
    const lanes = [one, two, three, four];
    const kit = [/house|disco/.test(g) ? 'CP' : 'SD', 'SD', pick(['RS', 'LT', 'RS']), pick(['LT', 'HT'])];
    return [{ do: 'say', text: `Adding Scrawl and typing a rhythm into it: ${kit[0] === 'CP' ? 'claps' : 'snares'} on the back beat, ghost notes, and ${/e\(3,7\)|e\(5,12/.test(three) ? 'a lane of a different length that drifts against the bar' : 'a Euclidean rim pattern'}.` },
      { do: 'add', type: 'Scrawl', id: 'scrawl', why: 'a rhythm written as text' },
      ...kit.map((d, i) => K('scrawl', 'd' + (i + 1), d)), K('scrawl', 'ghost', calm ? 0.35 : 0.55), K('scrawl', 'chance', calm ? 0.8 : 0.95),
      ...lanes.map((t, i) => ({ do: 'type', mod: 'scrawl', lane: i, text: t, why: ['the main hits', 'ghost notes in between', 'a pattern that cuts across', 'the odd one out'][i] })),
      P('clock.CLK', 'scrawl.CLK', 'follows the master clock'), P('scrawl.ALL', 'drums.' + port, 'all four lanes play the drum machine')];
  }
  // Dial: a chord clock that leads the rack's harmony. A progression in the key, shapes that suit the genre; if nothing
  // plays chords yet, an electric piano or organ (through an effect) plays Dial's chords; Comper and sequencers that
  // follow the song follow Dial.
  function dialOn(p) {
    const g = p.genre || '', calm = (p.tr?.calm ?? 0.4) > 0.55, sc = keyScale(p), degs = Theory.progressionFor('verse', sc).slice(0, 8);
    const jazzy = /jazz|lofi|hiphop|soul|neo|house|boc/.test(g), airy = /ambient|saw2|hecker|drone/.test(g) || calm;
    const shape = i => airy ? pick(['SUS2', 'ADD9', 'TRIAD', 'SUS2']) : jazzy ? pick(['7TH', '7TH', 'ADD9', '6TH']) : i === degs.length - 1 && rnd() < 0.5 ? 'SUS4' : pick(['TRIAD', 'TRIAD', '7TH', 'ADD9']);
    const prog = degs.map((d, i) => ({ deg: d, shape: shape(i) }));
    const acts = [{ do: 'say', text: `Adding Dial, a chord clock: a ${prog.length}-chord progression in the key, voiced on four voices that move as little as they can. It leads the harmony, so the parts that follow the song follow it.` },
      { do: 'add', type: 'Dial', id: 'dial', why: 'a chord progression you can see' },
      K('dial', 'root', keyRoot(p)), K('dial', 'scale', sc), K('dial', 'oct', '3'), K('dial', 'every', calm ? '2 BARS' : pick(['1 BAR', '2 BARS'])), K('dial', 'mode', 'LEAD'), K('dial', 'lead', 'ON'),
      { do: 'chords', mod: 'dial', prog, why: 'a progression from the composer' }, P('clock.CLK', 'dial.CLK', 'the chords change on the bar')];
    if (!E.mods.comp) {
      const bank = airy ? pick(['ORGAN', 'EPIANO']) : jazzy ? 'EPIANO' : pick(['EPIANO', 'PIANO', 'ORGAN']), id = E.newId('dkeys');
      acts.push({ do: 'add', type: 'Sampler', id, model: bank, why: 'something to play the chords' }, K(id, 'bank', bank), K(id, 'hold', 'GATE'), K(id, 'att', airy ? 0.15 : 0.03), K(id, 'rel', 0.45), K(id, 'tone', 0.7, 'kept warm'),
        P('dial.NOTE', id + '.NOTE', 'Dial plays its chords'), { do: 'route', mod: id, level: 0.36, send: 0.3 },
        { do: 'insert', into: id, type: 'Ensemble', set: { mode: 'ENSEMBLE', depth: 0.45, mix: 0.4 }, why: 'a little width on the chords' });
    }
    return acts;
  }
  // Bounce: record a looping voice (its whole effect chain) onto tape, then remove the voice and its effects to free CPU.
  // Only voices played by a sequencer qualify, so the loop is a real part, and never the drums (they carry the song).
  const bounceSources = () => spoolsSources().filter(id => E.findCable(id, 'NOTE') && mixEnd(id) && !['drums', 'bounce'].includes(id) && !E.cables.some(c => c.to.mod === 'bounce' && (c.from.mod === id || c.from.mod === mixEnd(id).cur.mod)));
  function bounceOn(id) {
    const me = mixEnd(id), chain = [id]; let cur = { mod: id, port: 'OUT' };
    for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod)); if (!c) break; chain.push(c.to.mod); cur = { mod: c.to.mod, port: 'OUT' }; }
    const mix = E.mods[me.dest.to.mod], ch = me.dest.to.port.slice(2), vo = mix?.params['l' + ch]?.value ?? 0.6, Lb = 0.6, bars = typeof Song !== 'undefined' && Song.on ? 4 : pick([2, 4, 4]);
    const has = !!E.mods.bounce, k = has ? E.mods.bounce.freeTrack() : 0, gain = clamp((vo * vo) / (0.8 * Lb * Lb), 0.2, 1);
    const name = E.mods[id]?.name || id, heavy = typeof LoadMeter !== 'undefined' && LoadMeter.heavy();
    const acts = [{ do: 'say', text: `${heavy ? 'The rack is working hard, so I' : 'I'}'ll bounce ${name} to tape: ${bars} bars recorded from the next bar line, then the loop plays on and ${name}${chain.length > 1 ? ' and its effects' : ''} can go, freeing CPU.` }];
    if (!has) acts.push({ do: 'add', type: 'Bounce', id: 'bounce', over: true, why: 'a four-track tape recorder' }, K('bounce', 'tape', 0.3), K('bounce', 'level', 0.8), { do: 'route', mod: 'bounce', level: Lb, send: 0.12 });
    acts.push({ do: 'bounce', mod: 'bounce', track: k, from: `${me.cur.mod}.${me.cur.port}`, bars, gain, why: `${name} at the same level as its channel`,
      then: [{ do: 'say', text: `${name} is on tape now, so it comes out of the rack.` }, ...chain.map(m => ({ do: 'remove', mod: m, why: 'bounced to tape' }))] });
    return acts;
  }
  function fullFx(id, p, port, tally = {}) {
    const m = E.mods[id], kd = m?.kind, fam = kd === 'Sampler' ? Samples.INFO[m.params.bank?.choice]?.family : null;
    const drums = kd === 'Drums' || kd === 'SC808' || fam === 'breaks', bass = !drums && (kd === 'Titan' || fam === 'bass' || /bass|titan|acid/.test(id));
    const tex = fam === 'texture' || fam === 'fx';
    const opts = drums ? [['Heat', { model: 'TAPE', drive: 0.22, tone: -0.15, mix: 0.4 }, 1.2], ['Ensemble', { mode: 'DIMENSION', depth: 0.3, mix: 0.3 }, 1], ['Halls', { type: 'ROOM', decay: 0.25, shim: 0, mix: 0.14 }, 0.9], ['Phaser', { stages: 4, rate: 0.12, regen: 0.15, mix: 0.2 }, 0.5]]
      : bass ? [['Ensemble', { mode: 'DIMENSION', depth: 0.25, mix: 0.25 }, 1.2], ['Heat', { model: 'TUBE', drive: 0.2, tone: -0.2, mix: 0.4 }, 1], ['Phaser', { stages: 4, rate: 0.12, regen: 0.2, mix: 0.22 }, 0.6], ['Kiln', { slope: '24dB', cut: 0.5, res: 0.12, heat: 0.08, body: 'ON', mix: 1 }, 0.5]]
      : tex ? [['Echoes', { mode: 'TAPE', time: 0.5, fb: 0.25, mix: 0.2 }, 1], ['Halls', { type: 'HALL', decay: 0.5, shim: 0, mix: 0.3 }, 1]]
      : [['Ensemble', { mode: pick(['CHORUS', 'ENSEMBLE', 'DIMENSION']), depth: 0.5, mix: 0.45 }, 1.4], ['Phaser', { stages: pick([4, 8]), rate: 0.18, regen: 0.35, mix: 0.4 }, 1.1], ['Echoes', { mode: pick(['TAPE', 'PINGPONG']), time: pick([0.43, 0.5, 0.57]), fb: 0.3, mix: 0.22 }, 1],
        ['Halls', { type: pick(['HALL', 'PLATE', 'BLOOM']), decay: 0.5, shim: 0, mix: 0.25 }, 0.9], ['Cassette', { age: 0.3, wow: 0.25, mix: 0.6 }, 0.7],
        ['Strata', { route: 'PARALLEL', type: pick(['BP', 'MIX', 'LP']), freq: 0.4, spread: 0.45, res: 0.2, scan: rnd() * 0.6, width: 0.55, motion: pick(['4', '8', '16']), depth: 0.5, mix: 0.8 }, 0.9],
        ['Kiln', { slope: pick(['18dB', '24dB']), cut: 0.55, res: 0.18, heat: 0.15, body: 'ON', mix: 1 }, 0.7]];
    const fw = Genres.get(p?.genre)?.fxw || {}, inRack = t => E.order.filter(x => E.mods[x].kind === t).length + (tally[t] || 0);
    const [type, set] = wpick(opts.map(o => [o, o[2] * (fw[o[0]] ?? 1) / (1 + inRack(o[0]) * 0.8)]));
    tally[type] = (tally[type] || 0) + 1;
    return { do: 'insert', into: id, port: port && port !== 'OUT' ? port : undefined, type, set, ifBare: true, why: `${Mods.TYPES[type].label.split(' (')[0]} on ${m?.name || id}: every sound goes through an effect` };
  }
  // after a move adds and routes new sources, give each one an effect too
  const withFx = acts => { const r = (acts || []).filter(a => a.do === 'route' && a.mod), t = {}; return r.length ? acts.concat(r.map(a => ({ ...fullFx(a.mod, A.prof, a.port, t), lazy: true }))) : acts; };
  // ----- variety: remember which instruments the AI has leaned on lately and favour the ones it has not -----
  const NEWER = { Chameleon: 1.7, Facet: 1.5, Helix: 1.4, Reel: 1.8, Titan: 1.3, Chip: 1.1, Bodies: 0.45 }; // Bodies is picked less on purpose (and never as a bell)
  let usage = {}; try { usage = JSON.parse(localStorage.getItem('patchmind.usage') || '{}'); } catch (e) { /* no storage */ }
  const fresh = list => wpick(list.map(k => [k, (NEWER[k.split(':')[0]] ?? 1) / (1 + (usage[k] || 0) * 0.9)]));
  const used = k => { for (const x in usage) usage[x] *= 0.93; usage[k] = (usage[k] || 0) + 1; try { localStorage.setItem('patchmind.usage', JSON.stringify(usage)); } catch (e) { /* no storage */ } };
  A.usage = () => usage;
  // physical-model bodies: Rae never wants bell sounds, so the bell-like bodies (BELL, GLASS, TUBE) are banned outright
  const bodyModel = () => wpick([['MARIMBA', 3], ['STRING', 3], ['MEMBRANE', 2]]);
  // A brand-new layer: add a sequencer and a voice module, patch them, write patterns and a song
  function newLayer(p, reserved, songOn) {
    const Gn = Genres.get(p.genre), gpal = Gn && !Gn.legacy ? [...[].concat(Gn.lead?.v || []), ...[].concat(Gn.chords?.v || [])].filter(v => !/^Titan|^Reel/.test(v)) : null;
    const pool = gpal?.length ? [...gpal] : [...(LAYERS[p.genre] || LAYERS.default)];
    if (gpal?.length && Gn?.fam === 'edm' && !pool.includes('Helix')) pool.push('Helix'); // the complex oscillator suits electronic styles
    if (gpal?.length && !pool.some(v => v.startsWith('Facet'))) pool.push('Facet'); // the FM voice fits almost any style
    if (!pool.includes('Chameleon')) pool.push('Chameleon'); // the macro oscillator has an engine for every style
    const spec = fresh(pool); let [type, model] = spec.split(':'); used(spec);
    if (type === 'Crate') type = 'Sampler';
    const seq = E.newId('seq', reserved); reserved.add(seq);
    const vid = E.newId(type === 'Analog' ? 'voice' : Mods.TYPES[type].prefix, reserved); reserved.add(vid);
    const ref = E.mods.seq1, low = type === 'Titan' || (type === 'Analog' && rnd() < 0.5) || (type === 'Sampler' && Samples.INFO[model]?.family === 'bass');
    const base = type === 'Chip' ? melody(p, 'chip') : low ? bassLine(p, p.genre === 'dubstep') : melody(p);
    const acts = [{ do: 'say', text: `Adding a new layer: a sequencer driving a ${type === 'Analog' ? model + ' analog voice' : type === 'Sampler' ? 'Crate sampler with ' + (Samples.INFO[model]?.label || model).toLowerCase() : Mods.TYPES[type].label}.` },
      { do: 'add', type: 'StepSeq', id: seq, why: 'a new sequencer for the new layer' },
      { do: 'add', type, id: vid, model, why: 'a new voice for more depth' },
      P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, `${vid}.NOTE`),
      K(seq, 'scale', keyScale(p)), K(seq, 'root', keyRoot(p)), K(seq, 'oct', low ? 1 : 3), K(seq, 'gate', low ? 0.8 : 0.5),
      K(seq, 'len', low ? 16 : base.len), { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'new layer: ' + base.idea },
      ...(A.songForm ? [] : songify(seq, base, songOn)),
      { do: 'route', mod: vid, level: low ? 0.55 : 0.45, send: low ? 0.1 : 0.4 }];
    if (type === 'Analog') acts.push(K(vid, 'cutoff', 0.45), K(vid, 'res', 0.35 + p.tr.aggression * 0.3));
    if (type === 'Bodies') acts.push(K(vid, 'model', bodyModel()));
    if (type === 'Chip') acts.push(K(vid, 'arp', pick(['MAJ', 'MIN', 'OCT', 'OFF'])));
    if (type === 'Reel') acts.push(K(vid, 'tape', pick(['STRINGS', 'CHOIR', 'FLUTE', 'CELLO'])), K(vid, 'sus', 0.55, 'let the tape notes ring'), K(seq, 'gate', 0.95));
    if (type === 'Helix') acts.push(...helixPatch(vid, p, low));
    if (type === 'Chameleon') acts.push(...chamPatch(vid, p, low ? 'bass' : 'lead'));
    if (type === 'Facet') acts.push(...facetPatch(vid, p, 'lead', model));
    if (type === 'Sampler') acts.push(K(vid, 'bank', model, 'load the ' + (Samples.INFO[model]?.label || model).toLowerCase()), K(vid, 'rel', 0.5));
    return acts;
  }
  A.newLayer = newLayer;
  // a West Coast patch for the complex oscillator: plucked folds for melodies, a gentler gate for basses
  function helixPatch(id, p, low) {
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, ch = p.tr?.chaos ?? 0.3;
    return [K(id, 'ratio', low ? pick(['1', '1/2', '2']) : pick(['2', '3/2', '3', '1', '7/2'])), K(id, 'mwave', low ? 'SINE' : pick(['SINE', 'SINE', 'TRI'])),
      K(id, 'fm', clamp((low ? 0.12 : 0.18) + ag * 0.2), 'FM for a woody, inharmonic edge'), K(id, 'timbre', clamp((low ? 0.12 : 0.2) + ag * 0.2), 'a little wavefolding'),
      K(id, 'seqamt', clamp(0.25 + ch * 0.4), 'the timbre sequence colours every note differently'), K(id, 'seqlen', pick(['4', '8', '8', '16'])),
      K(id, 'env', low ? 'GATE' : calm > 0.6 ? 'GATE' : 'PLUCK'), K(id, 'decay', low ? 0.3 : clamp(0.3 + calm * 0.3)), K(id, 'tone', low ? 0.35 : 0.5, 'tone kept below the shrill range'),
      K(id, 'oct', low ? '-1' : '0'), K(id, 'level', 0.6)];
  }
  A.helixPatch = helixPatch;
  // Chameleon macro oscillator: pick an engine that suits the role and the mood, then set its three macro knobs
  function chamPatch(id, p, role) {
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, low = role === 'bass', pad = role === 'chords' || role === 'pad';
    const eng = low ? pick(['VA', 'FM', 'FOLD', 'WAVES']) : pad ? pick(['CHORD', 'SUPER', 'WAVES', 'FORMANT']) : wpick([['VA', 1], ['SUPER', 0.8 + ag], ['FM', 1], ['FORMANT', 1], ['WAVES', 1.2], ['FOLD', 0.8 + ag], ['NOISE', 0.3]]);
    return [K(id, 'engine', eng, `the ${eng.toLowerCase()} engine`), K(id, 'harm', clamp(0.2 + rnd() * 0.5)), K(id, 'timbre', clamp((low ? 0.2 : 0.3) + ag * 0.25 + rnd() * 0.15), 'how bright or busy the engine is'),
      K(id, 'morph', clamp(0.2 + rnd() * 0.5)), K(id, 'env', pad ? 'GATE' : low ? 'GATE' : calm > 0.6 ? 'GATE' : 'PLUCK'), K(id, 'attack', pad ? 0.5 : 0.08), K(id, 'decay', pad ? 0.7 : low ? 0.4 : clamp(0.35 + calm * 0.3)),
      K(id, 'lpg', clamp(0.35 + rnd() * 0.3), 'the low-pass gate closes as each note dies'), K(id, 'tone', low ? 0.4 : 0.55, 'the top kept below the shrill range'), K(id, 'oct', low ? '-1' : '0'), K(id, 'level', 0.6)];
  }
  A.chamPatch = chamPatch;
  // a patch for the FM voice: a preset that suits the role, then brightness by how aggressive the set is.
  // Facet itself has no bell ratios and cuts high-ratio modulators short, so no preset here can ring like a bell.
  function facetPatch(id, p, role, set) {
    const ag = p.tr?.aggression ?? 0.4, pre = Facet.PRESETS[set] ? set : role === 'bass' ? pick(['BASS', 'BASS', 'GROWL']) : role === 'chords' ? pick(['ORGAN', 'BRASS', 'PLUCK']) : pick(['PLUCK', 'BRASS', 'WOOD', 'PLUCK']);
    return [K(id, 'patch', pre, `the ${pre.toLowerCase()} FM preset`), K(id, 'bright', clamp((role === 'bass' ? 0.3 : 0.35) + ag * 0.3), 'FM depth by the mood'),
      K(id, 'tone', role === 'bass' ? 0.42 : 0.55, 'the top end kept soft'), K(id, 'velfm', role === 'bass' ? 0.25 : clamp(0.35 + rnd() * 0.35), 'harder notes bite more'), K(id, 'level', role === 'chords' ? 0.5 : 0.6)];
  }
  A.facetPatch = facetPatch;
  // two arpeggios on the song's chords from the dual arpeggiator: arp A on a new plucky voice (or an idle one), arp B
  // slower and an octave up on a second voice. Rates stay at 1/8 or slower for B and the floors stay mid-keyboard.
  function weaveLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), idle = idleVoices();
    const ag = p.tr?.aggression ?? 0.4, calm = p.tr?.calm ?? 0.4, ch = p.tr?.chaos ?? 0.3;
    const acts = [{ do: 'say', text: 'Adding a dual arpeggiator: two patterns weaving through the same chords.' }, { do: 'add', type: 'Weave', id: 'weave', why: 'two arpeggios that share one chord' },
      P('clock.CLK', 'weave.CLK'), K('weave', 'root', keyRoot(p)), K('weave', 'scale', keyScale(p)), K('weave', 'follow', 'SONG', 'follow the song\'s chords'),
      K('weave', 'chord', pick(p.tr.dark > 0 ? ['TRIAD', '7TH', 'SUS2', 'OPEN'] : ['TRIAD', 'ADD9', 'SUS4', 'OPEN'])),
      K('weave', 'modea', pick(['UP', 'UPDN', 'CONVERGE', 'WALK'])), K('weave', 'ratea', calm > 0.6 ? '1/8' : pick(['1/8', '1/16', '1/8T'])), K('weave', 'floora', '3'), K('weave', 'rangea', pick(['1', '2'])), K('weave', 'gatea', clamp(0.3 + calm * 0.4)),
      K('weave', 'modeb', pick(['DOWN', 'RANDOM', 'UPDN', 'WALK'])), K('weave', 'rateb', pick(['1/4', '1/8', '1/8T'])), K('weave', 'floorb', '3'), K('weave', 'rangeb', '1'), K('weave', 'gateb', 0.7), K('weave', 'probb', clamp(0.55 + calm * 0.3), 'arp B leaves gaps')];
    let va = idle[0];
    if (!va) { va = E.newId('arpv', taken); taken.add(va); const helix = rnd() < 0.55;
      acts.push({ do: 'add', type: helix ? 'Helix' : 'Analog', id: va, model: helix ? undefined : pick(['PROPHECY', 'ODYSSEY', 'JOVE']), why: 'a plucky voice for arp A' });
      if (helix) acts.push(...helixPatch(va, p, false), K(va, 'decay', 0.22, 'short plucks for the arp')); else acts.push(K(va, 'cutoff', 0.42), K(va, 'res', 0.25), K(va, 'decay', 0.25), K(va, 'env', 0.4)); }
    acts.push(P('weave.NOTE1', `${va}.NOTE`, 'arp A plays it'), { do: 'route', mod: va, level: 0.38, send: 0.35 });
    const vb = idle.slice(1).find(v => v !== 'chip'); // no chip arpeggios: too easy to turn grating
    if (vb) acts.push(P('weave.NOTE2', `${vb}.NOTE`, 'arp B plays it'), { do: 'route', mod: vb, level: 0.32, send: 0.45 });
    else if (rnd() < 0.6 && E.order.length < 24) { const id = E.newId('arpv', taken); acts.push({ do: 'add', type: 'Reel', id, why: 'a soft tape voice for arp B' }, K(id, 'tape', pick(['FLUTE', 'STRINGS', 'CHOIR'])), K(id, 'sus', 0.3), K(id, 'oct', '0'), P('weave.NOTE2', `${id}.NOTE`, 'arp B plays the tapes'), { do: 'route', mod: id, level: 0.3, send: 0.5 }); }
    void ag; void ch;
    return acts;
  }
  A.weaveLayer = weaveLayer;
  // Tumbler: an eight-step melody whose order is tumbled by three bit counters; NOTE plays a voice, HALF a calmer counter-line
  function tumblerLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), idle = idleVoices().filter(v => v !== 'chip'), calm = p?.tr?.calm ?? 0.4;
    const divs = pick([['1', '2', '4'], ['1', '3', '4'], ['2', '3', '5'], ['1', '2', '3'], ['1', '4', '6']]);
    const acts = [{ do: 'say', text: `Adding Tumbler: eight notes, but three bit counters (÷${divs.join(', ÷')}) choose the order, so the same notes keep finding new shapes.` },
      { do: 'add', type: 'Tumbler', id: 'tumbler', why: 'a bit-counter melody sequencer' }, P('clock.CLK', 'tumbler.CLK'),
      K('tumbler', 'root', keyRoot(p)), K('tumbler', 'scale', keyScale(p)), K('tumbler', 'follow', 'SONG', 'follow the song\'s chords'),
      K('tumbler', 'diva', divs[0]), K('tumbler', 'divb', divs[1]), K('tumbler', 'divc', divs[2], 'the three bit dividers set the order'),
      K('tumbler', 'rate', calm > 0.6 ? '1/4' : pick(['1/8', '1/8', '1/4'])), K('tumbler', 'oct', '3'), K('tumbler', 'gate', clamp(0.35 + calm * 0.4)), K('tumbler', 'prob', clamp(0.75 + rnd() * 0.25)),
      ...tumblerLine('a fresh eight-note line')];
    let va = idle[0];
    if (!va) { va = E.newId('tumv', taken); taken.add(va); const fm = rnd() < 0.5;
      acts.push({ do: 'add', type: fm ? 'Facet' : 'Analog', id: va, model: fm ? undefined : pick(['PROPHECY', 'ODYSSEY', 'JOVE']), why: 'a voice for the tumbling line' });
      if (fm) acts.push(K(va, 'patch', pick(['PLUCK', 'WOOD', 'BRASS']))); else acts.push(K(va, 'cutoff', 0.45), K(va, 'res', 0.2), K(va, 'decay', 0.3), K(va, 'env', 0.35)); }
    acts.push(P('tumbler.NOTE', `${va}.NOTE`, 'the melody plays it'), { do: 'route', mod: va, level: 0.38, send: 0.35 });
    const vb = idle.find(v => v !== va);
    if (vb && rnd() < 0.6) acts.push(P('tumbler.HALF', `${vb}.NOTE`, 'the half-range counter-line, an octave down'), { do: 'route', mod: vb, level: 0.3, send: 0.4 });
    return acts;
  }
  // eight slider moves that set a new melodic contour
  function tumblerLine(why) {
    const d = [0]; let x = 0;
    for (let k = 1; k < 8; k++) { x += rnd() < 0.25 ? (rnd() < 0.5 ? -3 : 4) : Math.floor(rnd() * 5) - 2; x = clamp(x, 0, 9); d.push(x); }
    return d.map((v, k) => K('tumbler', 's' + (k + 1), String(v), k === 0 ? why : undefined));
  }
  A.tumblerLayer = tumblerLayer;
  // Cubit: an 8-bit wave walked by the clock; its bit taps play three drums and its levels play a melody on an idle voice
  function cubitLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), calm = p?.tr?.calm ?? 0.4, k = (key, v, why) => K('cubit', key, v, why);
    const fam = pick(calm > 0.6 ? ['1', '4', '5'] : ['0', '1', '2', '3', '6', '7']), hats = ['CH', 'RS', 'CP', 'LT', 'HT'];
    const acts = [{ do: 'say', text: 'Adding Cubit, an 8-bit wave cube, in slow mode: the clock walks through one wave, its levels become a melody and its top three bits become three interlocking drum parts.' },
      { do: 'add', type: 'Cubit', id: 'cubit', why: 'an 8-bit wave as a sequencer' }, P('clock.CLK', 'cubit.CLK'), k('mode', 'SLOW'),
      k('x', fam, 'the wave family'), k('y', String(Math.floor(rnd() * 8))), k('z', pick(['4', '5', '6', '7']), 'few levels: clear steps and clean bit patterns'), k('rate', calm > 0.6 ? '1/2' : pick(['1/2', '1', '1'])),
      k('root', keyRoot(p)), k('scale', keyScale(p)), k('range', pick(['5', '7', '7', '10'])), k('d1', pick(hats)), k('d2', pick(['RS', 'CP', 'LT'])), k('d3', pick(['CH', 'HT', 'LT']))];
    if (routed('drums') && rnd() < 0.7) acts.push(P('cubit.ALL', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'the bit taps play extra drum parts'));
    let v = idleVoices()[0];
    if (!v) { v = E.newId('cubv', taken); acts.push({ do: 'add', type: 'Cubit', id: v, why: 'a second Cubit as an 8-bit voice' }, K(v, 'mode', 'VOICE'), K(v, 'x', pick(['1', '4', '5'])), K(v, 'z', pick(['1', '2', '3'])), K(v, 'tone', 0.35, 'soft: the 8-bit steps kept warm'), K(v, 'decay', 0.3), K(v, 'sub', 0.25)); }
    acts.push(P('cubit.NOTE', `${v}.NOTE`, 'the wave\'s levels play a melody'), { do: 'route', mod: v, level: 0.36, send: 0.3 });
    const tg = modTargets().filter(([mm]) => mm !== 'cubit');
    if (tg.length && rnd() < 0.5) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'cubit.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb), why: 'the same wave as stepped modulation' }); }
    return acts;
  }
  A.cubitLayer = cubitLayer;
  // Ricochet: a bouncing ball that rolls a drum into every new song section (or every few bars), sometimes a falling melody too
  function ricoLayer(p) {
    const calm = p?.tr?.calm ?? 0.4, song = typeof Song !== 'undefined' && Song.on, k = (key, v, why) => K('rico', key, v, why);
    const drum = pick(calm > 0.6 ? ['LT', 'RS', 'LT'] : ['SD', 'SD', 'LT', 'HT', 'CP']), grid = calm > 0.6 ? 'FREE' : pick(['1/32', '1/32', 'FREE', '1/16']);
    const acts = [{ do: 'say', text: `Adding Ricochet, a bouncing ball: ${song ? 'at the end of every song section' : 'every few bars'} it drops and bounces on the ${drum}, faster and softer, landing on the next downbeat${grid === 'FREE' ? '' : ' as a tight roll'}.` },
      { do: 'add', type: 'Ricochet', id: 'rico', why: 'bouncing-ball fills into each new part' }, P('clock.CLK', 'rico.CLK'),
      k('mode', song ? 'FILLS' : 'BARS'), k('every', pick(['4', '8', '4'])), k('drum', drum), k('grid', grid),
      k('height', calm > 0.6 ? 0.65 : 0.35 + rnd() * 0.25), k('bounce', 0.25 + rnd() * 0.35), k('count', pick(['6', '8', '12'])), k('soften', 0.4 + rnd() * 0.3),
      P('rico.HIT', E.findCable('drums', 'TRIG') ? 'drums.TRIG2' : 'drums.TRIG', 'every bounce hits a drum')];
    const v = idleVoices()[0];
    if (v && rnd() < 0.4) acts.push(k('root', keyRoot(p)), k('scale', keyScale(p)), k('step', pick(['-1', '-2', '-1', '+1'])), P('rico.NOTE', `${v}.NOTE`, 'each bounce also plays a note, falling down the scale'), { do: 'route', mod: v, level: 0.3, send: 0.35 });
    const tg = modTargets().filter(([mm]) => mm !== 'rico');
    if (tg.length && rnd() < 0.35) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'rico.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.7, why: 'the ball\'s height flicks a knob on every bounce' }); }
    return acts;
  }
  A.ricoLayer = ricoLayer;
  // Flourish: a drummer on the drum machine: fills into each section (or every few bars), ghost snares, a part resting now and then
  function floLayer(p) {
    const calm = p?.tr?.calm ?? 0.4, song = typeof Song !== 'undefined' && Song.on, g = p?.genre || '', k = (key, v, why) => K('flo', key, v, why);
    const style = /dnb|jungle|break/.test(g) ? pick(['ROLL', 'STUTTER', 'FLAM']) : /house|techno|disco/.test(g) ? pick(['ROLL', 'DROPOUT', 'BUILD', 'MIX', 'SECTION']) : /hip|boom|lofi|soul|funk/.test(g) ? pick(['GHOSTS', 'FLAM', 'DROPOUT', 'SECTION']) : pick(['TOMS', 'ROLL', 'MIX', 'TRIPLET', 'SECTION']);
    const acts = [{ do: 'say', text: `Adding Flourish, a drummer for the drum machine: ${song ? 'at the end of every section' : 'every few bars'} it holds the beat back and plays a ${style.toLowerCase()} fill, with ghost snares in between.` },
      { do: 'add', type: 'Flourish', id: 'flo', why: 'fills and small variations on the drums' }, P('clock.CLK', 'flo.CLK'), P('flo.HIT', 'drums.TRIG2', 'fills, ghosts and accents play the drum machine'),
      k('when', song ? 'SONG' : 'BARS'), k('every', pick(['4', '8', '8'])), k('style', style), k('len', calm > 0.6 ? '1 BEAT' : pick(['1 BEAT', '2 BEATS', '2 BEATS', '1 BAR'])),
      k('acc', pick(['BD', 'BD', 'OH', 'OFF'])), k('ghost', calm > 0.6 ? 0.1 : 0.15 + rnd() * 0.25), k('vary', 0.1 + rnd() * 0.25)];
    const tg = modTargets().filter(([mm]) => mm !== 'flo' && mm !== 'drums');
    if (tg.length && rnd() < 0.4) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'flo.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.6, why: 'the fill opens a knob and lets go on the downbeat' }); }
    return acts;
  }
  A.floLayer = floLayer;
  // Stride: eight stages with pulse counts, gate types, ratchets and an accumulator; track 2 reads the same stages as a counter-line
  function strideStages(p) {
    const calm = p?.tr?.calm ?? 0.4, chaos = p?.tr?.chaos ?? 0.3;
    let d = pick([0, 2, 4, 7]);
    const st = Array.from({ length: 8 }, (_, i) => {
      d += pick([-2, -1, 1, 2, 3, -3, -1, 1]); if (d < 0) d = -d; if (d > 11) d = 22 - d; // bounce off the ends, so the line never sits flat on one note
      const pul = wpick([[1, 3], [2, 2 + calm * 2], [3, 0.6], [4, 0.4 + calm]]), gate = wpick([['MULTI', 2], ['SINGLE', 1.5 + calm], ['HOLD', 0.8], ['REST', 0.5]]);
      return { deg: d, pul, gate: i === 0 && gate === 'REST' ? 'SINGLE' : gate, rat: rnd() < 0.12 + chaos * 0.15 ? pick([2, 3]) : 1, slide: rnd() < 0.15, acc: false, prob: rnd() < 0.15 ? 0.6 : 1, skip: false };
    });
    st[1 + Math.floor(rnd() * 6)].acc = true;
    return st;
  }
  function strideLayer(p) {
    const taken = new Set([...CORE_IDS, ...E.order]), calm = p?.tr?.calm ?? 0.4, k = (key, v, why) => K('stride', key, v, why);
    const order = wpick([['FWD', 2], ['PING', 1], ['BROWN', 0.8 + calm], ['REV', 0.5]]), len = pick(['5', '6', '7', '8', '8']);
    const acts = [{ do: 'say', text: `Adding Stride, a stage sequencer: eight stages that each last a few pulses, some held, some repeated, one that climbs a step every time round, played ${order.toLowerCase()}.` },
      { do: 'add', type: 'Stride', id: 'stride', why: 'a performance sequencer with pulse counts and an accumulator' }, P('clock.CLK', 'stride.CLK'),
      k('root', keyRoot(p)), k('scale', keyScale(p)), k('len', len), k('order', order), k('gate', clamp(0.4 + calm * 0.3)), k('accr', pick(['2', '3', '4'])), k('oct', '0'),
      { do: 'stages', mod: 'stride', stages: strideStages(p), why: 'a line built from stages' }];
    let v = idleVoices()[0];
    if (!v) { v = E.newId('strv', taken); acts.push({ do: 'add', type: 'Chameleon', id: v, why: 'a voice for the stage sequencer' }, ...chamPatch(v, p, 'lead')); taken.add(v); }
    acts.push(P('stride.NOTE1', `${v}.NOTE`, 'track 1 plays the stages'), { do: 'route', mod: v, level: 0.36, send: 0.3 });
    const v2 = idleVoices().find(x => x !== v);
    if (v2 && rnd() < 0.6) acts.push(k('div2', pick(['2', '2', '4'])), k('order2', pick(ORDER2.filter(o => o !== order))), k('oct2', '-1'), P('stride.NOTE2', `${v2}.NOTE`, 'track 2 reads the same stages slower, an octave down: a counter-line'), { do: 'route', mod: v2, level: 0.3, send: 0.25 });
    return acts;
  }
  const ORDER2 = ['FWD', 'REV', 'PING', 'BROWN'];
  A.strideLayer = strideLayer;
  // Scribe: a looping gesture on two knobs (X and Y), and sometimes a melody from the same gesture on an idle voice
  function scribeLayer(p) {
    const tg = modTargets().sort(() => rnd() - 0.5), calm = p?.tr?.calm ?? 0.4, kind = pick(calm > 0.6 ? ['SWELL', 'DRIFT', 'CIRCLE'] : Scribe.SHAPES);
    if (!tg.length) return [];
    const acts = [{ do: 'say', text: `Adding Scribe, a gesture recorder: it draws a ${kind.toLowerCase()} and loops it in time, moving ${E.mods[tg[0][0]]?.name} ${E.mods[tg[0][0]]?.params[tg[0][1]]?.label}${tg[1] ? ' and ' + E.mods[tg[1][0]]?.name + ' ' + E.mods[tg[1][0]]?.params[tg[1][1]]?.label : ''} like a hand on the knobs.` },
      { do: 'add', type: 'Scribe', id: 'scribe', why: 'a recorded hand movement that loops' }, P('clock.CLK', 'scribe.CLK'), { do: 'scribe', shape: kind },
      K('scribe', 'len', pick(['2 BARS', '4 BARS', '4 BARS', '8 BARS'])), K('scribe', 'speed', '1'), K('scribe', 'steps', calm > 0.6 ? 'OFF' : pick(['OFF', 'OFF', '8', '16'])), K('scribe', 'smooth', calm > 0.6 ? 0.55 : 0.25),
      K('scribe', 'root', keyRoot(p)), K('scribe', 'scale', keyScale(p)), K('scribe', 'follow', 'SONG')];
    tg.slice(0, 2).forEach(([m, k, sub], i) => acts.push({ do: 'mod', from: `scribe.${i ? 'Y' : 'X'}`, to: `${m}.${k}`, depth: safeDepth(m, k, sub), why: i ? 'up and down moves this one' : 'side to side moves this one' }));
    const v = idleVoices().find(x => x !== 'chip');
    if (v && rnd() < 0.5) acts.push(K('scribe', 'rate', pick(['1/8', '1/4'])), K('scribe', 'dens', clamp(0.35 + rnd() * 0.3)), K('scribe', 'oct', '3'), P('scribe.NOTE', `${v}.NOTE`, 'the same gesture plays a melody'), { do: 'route', mod: v, level: 0.34, send: 0.4 });
    return acts;
  }
  A.scribeLayer = scribeLayer;

  const nudge = (mod, key, d, why, ms) => { const p = E.mods[mod].params[key]; return K(mod, key, clamp(p.n + d), why, ms); };
  const drumsOn = () => routed('drums');
  const canAdd = () => E.order.length <= 26 && performance.now() - (A.lastAdd || 0) > 40000 && !(typeof LoadMeter !== 'undefined' && LoadMeter.heavy());
  const freeIn = s => { const [m, port] = s.split('.'); return E.mods[m] && !E.findCable(m, port); };
  // voices whose filter has a free CUT input, with the gate that plays them
  const envTargets = () => ['acid', 'lead', 'titan'].filter(v => routed(v) && freeIn(v + '.CUT')).map(v => {
    const c = E.cables.find(c => c.to.mod === v && c.to.port === 'NOTE'), src = c && E.mods[c.from.mod];
    return [v, src?.kind === 'StepSeq' ? `${c.from.mod}.GATE` : src?.kind === 'Marbles' ? `${c.from.mod}.T2` : 'clock.BEAT'];
  });
  const freeCV = () => ['acid.CUT', 'lead.CUT', 'titan.CUT', 'vcfq.CV', 'fold.FOLD', 'grains.POS', 'grains.DENS'].filter(d => freeIn(d) && (routed(d.split('.')[0]) || d.startsWith('fold') && E.findCable('fold', 'IN') || d.startsWith('grains')));
  // trigger streams a logic gate can combine with the beat, and moving voltages a comparator can watch
  const logicSources = () => [...activeSeqs().map(id => id + '.GATE'), ...['work.O3', 'marbles.T1', 'prime.T1', 'ent.TRIG'].filter(x => E.mods[x.split('.')[0]] && E.cablesFrom(x.split('.')[0]).length)];
  const CV_OUT = { Orbit: 'O1', Attractor: 'X', Swarm: 'O1', Follower: 'ENV', Contour: 'OUT1' };
  const cvSources = () => E.order.filter(id => CV_OUT[E.mods[id].kind]).map(id => `${id}.${CV_OUT[E.mods[id].kind]}`);
  const cmpTargets = () => [...(E.mods.grains ? ['grains.TRIG'] : []), ...(drumsOn() && freeIn('drums.TRIG') ? ['drums.TRIG'] : []), ...(E.mods.slope && freeIn('slope.TRIG') ? ['slope.TRIG'] : [])];
  const grainSources = () => ['bodies', 'lead', 'acid', 'chip', 'titan'].filter(routed);
  const idleVoices = () => ['bodies', 'chip', 'lead', 'reel'].filter(v => E.mods[v] && !E.findCable(v, 'NOTE'));
  // voices played by a sequencer and heard through a mixer channel: candidates for the low-pass gate
  // where a module's sound enters the mixer: the end of its effects chain and the mixer cable it takes
  const mixEnd = id => { let cur = { mod: id, port: 'OUT' }; for (let k = 0; k < 6; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && isFx(c.to.mod)); if (!c) break; cur = { mod: c.to.mod, port: 'OUT' }; } const dest = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && E.mods[c.to.mod]?.kind === 'Mixer'); return dest ? { cur, dest } : null; };
  const latticeTargets = () => E.order.filter(id => [...VOICE_KINDS, 'Sampler', 'Helix', 'Facet'].includes(E.mods[id]?.kind) && mixEnd(id));
  // vocoder talkers: vocal samples first, then the drums, then a melody voice; and note sources that play chords or a melody
  const vocoderMods = () => { const r = id => routed(id); const voc = E.order.filter(id => E.mods[id]?.kind === 'Sampler' && Samples.INFO[E.mods[id].params.bank.choice]?.family === 'vocal' && r(id)); return [...voc, ...(r('drums') ? ['drums'] : []), ...E.order.filter(id => ['Analog', 'Reel', 'Facet', 'Helix'].includes(E.mods[id]?.kind) && r(id) && id !== 'acid')]; };
  const vocoderNotes = () => { const cs = E.cables.filter(c => c.to.port === 'NOTE' && E.mods[c.from.mod]?.outs?.[c.from.port]?.kind === 'ev' && !['acid', 'titan', 'cipher'].includes(c.to.mod) && E.mods[c.to.mod]?.kind !== 'Drums'); cs.sort((a, b) => (E.mods[b.from.mod]?.kind === 'Comper') - (E.mods[a.from.mod]?.kind === 'Comper')); return cs.map(c => ({ ...c.from })); };
  const duetId = () => E.order.find(id => E.mods[id]?.kind === 'Duet');
  const duetMod = () => E.mods[duetId()] || null;
  const listenSources = () => E.order.filter(id => (E.mods[id]?.kind === 'CDJ' || id === 'drums' || [...VOICE_KINDS, 'Sampler'].includes(E.mods[id]?.kind)) && routed(id));
  const routedSeq = id => E.mods[id] && E.cablesFrom(id, 'NOTE').some(c => routed(c.to.mod));
  const leadOf = () => { const c = E.cablesFrom('seq1', 'NOTE').find(c => routed(c.to.mod)); return c ? c.to.mod : null; };
  // the mixer channel a module ends up on (through its effects)
  const chanOf = id => { let cur = { mod: id, port: 'OUT' }; for (let k = 0; k < 7; k++) { const c = E.cables.find(c => c.from.mod === cur.mod && c.from.port === cur.port && c.to.port[0] !== '@'); if (!c) return null; if (E.mods[c.to.mod]?.kind === 'Mixer') return [c.to.mod, +c.to.port.slice(2)]; cur = { mod: c.to.mod, port: 'OUT' }; } return null; };
  // a voice whose effect chain already holds a Strata does not get a second bank
  const bankSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Strata') return false; cur = c.to.mod; } return true; });
  const kilnSources = () => spoolsSources().filter(id => { let cur = id; for (let i = 0; i < 6; i++) { const c = E.cablesFrom(cur).find(c => E.mods[c.to.mod] && isFx(c.to.mod)); if (!c) return true; if (E.mods[c.to.mod].kind === 'Kiln') return false; cur = c.to.mod; } return true; });
  // CDJ helpers: the module when it is in the mix, its decks, and DJ moves on them
  const cdjM = () => (E.mods.cdj?.djOp && routed('cdj') ? E.mods.cdj : null);
  const djOp = (deck, op, arg, why) => ({ do: 'cdj', mod: 'cdj', deck, op, arg, why });
  const djLoud = (m, d) => m.v('vol' + d.L) * (d.i ? m.v('xf') : 1 - m.v('xf')); // roughly how much of a deck is in the mix
  const djPlaying = () => { const m = cdjM(); return m ? m.decks.filter(d => d.playing && d.track && djLoud(m, d) > 0.15) : []; };
  const djIdle = () => { const m = cdjM(); return m ? m.decks.filter(d => d.track && !d.playing && !d.rec) : []; };
  const camOk = (a, b) => { const na = +a.slice(0, -1), nb = +b.slice(0, -1), la = a.slice(-1), lb = b.slice(-1); return (na === nb) || (la === lb && (Math.abs(na - nb) === 1 || Math.abs(na - nb) === 11)); };
  // harmonic mixing: shift deck i's key (with key lock) to the nearest key that sits next to the other deck's on the Camelot wheel
  function djKeyMatch(i) {
    const m = E.mods.cdj, d = m?.decks[i], o = m?.decks[1 - i]; if (!d?.track || !o?.track) return [];
    const ko = m.params['key' + o.L].choice, co = CDJ.camelot(o.track.pc + ko, o.track.minor), cd = CDJ.camelot(d.track.pc + m.params['key' + d.L].choice, d.track.minor);
    if (camOk(cd, co)) return [];
    for (const s of [0, 1, -1, 2, -2, 3, -3]) { const c = CDJ.camelot(d.track.pc + s, d.track.minor); if (camOk(c, co)) return [djOp(i, 'keylock', true, 'key lock, so the shift keeps the tempo'), K('cdj', 'key' + d.L, String(s), `harmonic mixing: ${cd} → ${c} sits next to ${co} on the Camelot wheel`)]; }
    return [];
  }
  A.djKeyMatch = djKeyMatch;
  // the song's sections steer the decks: loops and a low-pass in breaks, everything open again on the drop
  function djSection(role) {
    const m = cdjM(), d = m && m.masterDeck(); if (!d) return [];
    if (['break', 'bridge'].includes(role) && !d.loop) return [{ do: 'say', text: 'Break: deck ' + d.L + ' holds a loop under a low-pass.' }, djOp(d.i, 'loop', pick([4, 8]), 'loop through the break'), K('cdj', 'filt' + d.L, 0.3, 'filter down for the break', 2500)];
    if (['build', 'pre'].includes(role)) return [K('cdj', 'filt' + d.L, 0.62, 'high-pass rising into the drop', 4000)];
    if (['drop', 'chorus', 'peak'].includes(role)) return [...(d.loop ? [djOp(d.i, 'loopoff', null, 'let the track run for the drop')] : []), K('cdj', 'filt' + d.L, 0.5, 'filter open', 300), K('cdj', 'low' + d.L, 0.5)];
    return [];
  }
  A.djSection = djSection;
  const spoolsSources = () => E.order.filter(id => [...VOICE_KINDS, 'Sampler', 'Helix', 'Facet'].includes(E.mods[id]?.kind) && routed(id) && id !== 'acid' && id !== 'titan');
  const lpgTargets = () => ['reel', 'bodies', 'chip', 'lead'].filter(v => E.mods[v] && E.findCable(v, 'NOTE') && E.cables.some(c => c.from.mod === v && c.from.port === 'OUT' && E.mods[c.to.mod]?.kind === 'Mixer'));
  // knobs worth modulating on parts you can hear: [module, knob, subtle depth, dramatic depth]
  const MODT = {
    CDJ: [['filtA', 0.08, 0.25], ['filtB', 0.08, 0.25], ['wowA', 0.15, 0.45], ['wowB', 0.15, 0.45], ['srateA', -0.15, -0.45], ['srateB', -0.15, -0.45], ['driveA', 0.12, 0.35], ['spdA', 0.01, 0.06], ['spdB', 0.01, 0.06]],
    Analog: [['cutoff', 0.12, 0.3], ['res', 0.1, 0.25], ['detune', 0.15, 0.4], ['drive', 0.12, 0.35]],
    Titan: [['p1', 0.18, 0.45], ['p2', 0.18, 0.45], ['cut', 0.12, 0.3], ['drive', 0.12, 0.3], ['uni', 0.15, 0.4]],
    Chip: [['vib', 0.15, 0.4]], Strata: [['scan', 0.2, 0.45], ['freq', 0.1, 0.25]], Ricochet: [['bounce', 0.1, 0.25]], Flourish: [['ghost', 0.1, 0.25]], Stride: [['gate', 0.1, 0.3]], Treadle: [['depth', 0.12, 0.3], ['decay', 0.1, 0.25]], Tangle: [['cut', 0.1, 0.25], ['loop', 0.15, 0.35]], Kiln: [['cut', 0.1, 0.25], ['heat', 0.08, 0.2]], Vellum: [['timbre', 0.1, 0.25], ['decay', 0.08, 0.2]], Chameleon: [['timbre', 0.12, 0.3], ['morph', 0.15, 0.4], ['harm', 0.1, 0.25]], Mantle: [['tone', 0.1, 0.22], ['color', 0.12, 0.3], ['breath', 0.15, 0.35]], Helix: [['timbre', 0.12, 0.3], ['fm', 0.1, 0.25], ['sym', 0.15, 0.35]], Facet: [['bright', 0.1, 0.25], ['tone', 0.1, 0.2], ['fb', 0.15, 0.3]], Reel: [['tone', 0.12, 0.25], ['wow', 0.2, 0.4]], VCFQ: [['freq', 0.12, 0.3]], Grains: [['pos', 0.2, 0.5], ['size', 0.15, 0.35]],
    Heat: [['drive', 0.15, 0.4], ['bias', 0.2, 0.5], ['rate', -0.1, -0.35]], Bode: [['shift', 0.015, 0.06], ['fb', 0.15, 0.35]], Vowel: [['vowel', 0.25, 0.6], ['shift', 0.15, 0.35]],
    Echoes: [['fb', 0.12, 0.3], ['time', 0.02, 0.06], ['tone', 0.15, 0.3]], Halls: [['mix', 0.12, 0.3], ['shim', 0.15, 0.35], ['tone', 0.12, 0.25]],
    Ensemble: [['depth', 0.2, 0.4], ['rate', 0.15, 0.35]], Phaser: [['center', 0.2, 0.45], ['regen', 0.15, 0.3]], Prism: [['fb', 0.15, 0.3], ['mix', 0.15, 0.35]],
    Horizon: [['size', 0.1, 0.3], ['chaos', 0.15, 0.4]], Cassette: [['age', 0.15, 0.3], ['wow', 0.2, 0.4]], Sympathy: [['bright', 0.2, 0.4], ['mix', 0.15, 0.3]],
    Pump: [['pump', 0.2, 0.45]], Twin: [['cutoff', 0.1, 0.25], ['spread', 0.15, 0.35], ['motion', 0.15, 0.35]], Mixer: []
  };
  const heardBy = id => routed(id) || E.cables.some(c => c.from.mod === id && E.mods[c.to.mod]?.kind === 'Monitor');
  function modTargets() {
    const out = [];
    for (const id of E.order) { const m = E.mods[id], list = MODT[m.kind]; if (!list || !heardBy(id)) continue; for (const [k, a, b] of list) if (m.params[k]?.canMod && !m.params[k].locked && !E.findCable(id, '@' + k)) out.push([id, k, a, b]); }
    return out;
  }
  // keep a modulated brightness knob from swinging into shrill territory
  const BRIGHT = new Set(['cutoff', 'cut', 'freq', 'tone', 'center']);
  function safeDepth(m, k, d) {
    const p = E.mods[m]?.params[k]; if (!p) return d;
    if (BRIGHT.has(k) && d > 0) d = Math.min(d, Math.max(0.05, 0.8 - p.n));
    if (d > 0 && p.n + d > 1) d = Math.max(0.05, 1 - p.n); if (d < 0 && p.n + d < 0) d = -Math.max(0.05, p.n);
    return Math.round(d * 100) / 100;
  }
  // words in a request that name an effect
  function fxWords(t) {
    const map = [[/reverb|hall|room|space|cathedral/i, 'Halls'], [/delay|echo/i, 'Echoes'], [/chorus|ensemble|flang|dimension/i, 'Ensemble'], [/phaser|phasing/i, 'Phaser'], [/distort|drive|fuzz|crush|bitcrush|saturat|fold/i, 'Heat'], [/frequency shift|bode|ring mod|barber/i, 'Bode'], [/resonat|sympathetic/i, 'Sympathy'], [/vowel|formant|talk|yoi/i, 'Vowel'], [/compress|sidechain|pump|ott|squash|glue/i, 'Pump'], [/stutter|glitch|beat repeat|tape stop|reverse/i, 'Stutter'], [/harmoni|pitch shift|shimmer|octaver/i, 'Prism'], [/cassette|lo-?fi|tape wobble|vhs/i, 'Cassette'], [/feedback network|chaos verb|black hole|drone/i, 'Horizon'], [/stereo filter|filter sweep|wah|twin filter/i, 'Twin']];
    const want = map.filter(([re]) => re.test(t)).map(([, ty]) => ty); if (!want.length) return [];
    const bass = ['titan', 'acid'].find(routed), lead = E.order.find(id => routed(id) && ['Analog', 'Chip', 'Bodies', 'Reel', 'Helix', 'Facet'].includes(E.mods[id].kind) && id !== bass) || bass;
    const onDrums = { Pump: 1, Stutter: 1 }, onBass = { Heat: 1, Vowel: 1 };
    return want.map(ty => ({ do: 'insert', type: ty, into: onDrums[ty] && routed('drums') ? 'drums' : onBass[ty] && bass ? bass : lead || 'drums', why: 'you asked for it' })).filter(a => E.mods[a.into]);
  }
  A.fxWords = fxWords; A.modTargets = modTargets;
  const modCables = () => E.cables.filter(c => c.to.port[0] === '@');
  const modsIn = kind => E.order.filter(id => E.mods[id].kind === kind && E.cablesFrom(id).length);
  const modsInFx = kind => E.order.filter(id => E.mods[id].kind === kind && routed(id));
  // change something about the modulation already patched: rates, shapes, performer curves, chaos
  function modVariation(drama) {
    const o = modsIn('Orbit'), pf = modsIn('Performer'), at = modsIn('Attractor'), mc = modCables();
    const opts = [];
    if (o.length) { const id = pick(o), i = 1 + Math.floor(rnd() * 2); opts.push(() => [K(id, 'r' + i, drama ? pick([0.6, 0.67, 0.73, 0.8, 0.87]) : pick([0.07, 0.14, 0.2, 0.27]), drama ? 'LFO ' + i + ' snaps to a rhythmic rate' : 'LFO ' + i + ' slows to a long drift', 1200)], () => [K(id, 's' + i, rnd(), 'morph the LFO shape', 2500)]); if (drama) opts.push(() => [K(id, 'xmod', 0.3 + rnd() * 0.5, 'let the LFOs bend each other', 1500)]); }
    if (pf.length) { const id = pick(pf); opts.push(() => [{ do: 'performer', mod: id, lane: 1 + (rnd() < 0.4), preset: pick(drama ? ['WOB8', 'WOB16', 'WOB3', 'DUB', 'TALK', 'STUTTER', 'GATE'] : ['SWEEP', 'STAIRS', 'RISE', 'PUMP']), why: drama ? 'a new rhythm for the movement' : 'a calmer curve' }]); }
    if (at.length) { const id = pick(at); opts.push(() => [K(id, 'chaos', drama ? 0.75 + rnd() * 0.25 : 0.25 + rnd() * 0.25, drama ? 'more chaos' : 'calmer orbit', 2000)], () => [K(id, 'speed', drama ? 0.6 : 0.25, null, 1500)]); }
    if (mc.length) { const c = pick(mc), k = c.to.port.slice(1), d = E.mods[c.to.mod].params[k].modDepth; opts.push(() => [{ do: 'moddepth', mod: c.to.mod, key: k, depth: safeDepth(c.to.mod, k, drama ? Math.sign(d || 1) * Math.min(0.6, Math.abs(d) * 1.8 + 0.1) : d * 0.5), why: drama ? 'a big swing for this part' : 'just a hint of movement' }]); }
    return opts.length ? pick(opts)() : [];
  }
  A.modVariation = modVariation;
  // the song engine calls this as each section starts: builds ride the macro riser, choruses get big movement, verses small
  A.onSection = function (s) {
    const L = s.layer || 0;
    E.within(L, () => {
      if (s.role === 'build' || s.role === 'pre') for (const id of E.order) if (E.mods[id].kind === 'Macros' && E.cablesFrom(id, 'RISE').length) { E.mods[id].startBuild(s.bars); A.log('act', `<b>build</b> ${esc(E.mods[id].name)} rises over ${s.bars} bars into the next section`); }
      if (!A.busy || L !== viewTarget()) return;
      const drama = ['chorus', 'drop', 'post'].includes(s.role) ? true : ['verse', 'intro', 'outro', 'break', 'bridge'].includes(s.role) ? false : null;
      if (drama == null) return;
      { const dj = djSection(s.role); if (dj.length) A.fixQueue.push(...dj); }
      const acts = modVariation(drama); if (acts.length) { A.fixQueue.push({ do: 'say', text: drama ? `${s.name}: bigger movement.` : `${s.name}: movement pulled back to a hint.` }, ...acts); A.lastModVar = performance.now(); }
    });
  };
  const MOVES = {
    'open filter': { fx: { energy: 0.5, bright: 1 }, ok: () => voiceCut().length, make: () => { const [m, k] = pick(voiceCut()); return [nudge(m, k, 0.08 + rnd() * 0.2, 'wants more brightness', 1500 + rnd() * 2500)]; } },
    'close filter': { fx: { energy: -0.4, bright: -1 }, ok: () => voiceCut().some(([m, k]) => E.mods[m].params[k].n > 0.27), make: () => { const [m, k] = pick(voiceCut().filter(([m, k]) => E.mods[m].params[k].n > 0.27)); const p = E.mods[m].params[k]; return [K(m, k, Math.max(0.24, p.n - (0.08 + rnd() * 0.2)), 'too bright, pulling it back', 1500 + rnd() * 2000)]; } },
    'more resonance': { fx: { energy: 0.3, bright: 0.3, chaos: 0.3 }, ok: () => routed('acid') || routed('titan'), make: () => routed('acid') ? [nudge('acid', 'res', 0.12, 'more squelch')] : [nudge('titan', 'res', 0.12)] },
    'less resonance': { fx: { energy: -0.2, bright: -0.2 }, ok: () => routed('acid') || routed('titan'), make: () => routed('acid') ? [nudge('acid', 'res', -0.12)] : [nudge('titan', 'res', -0.12)] },
    'more drive': { fx: { energy: 0.6, bright: 0.4, chaos: 0.2 }, ok: () => routed('acid') || routed('titan') || drumsOn(), make: () => { const o = [routed('acid') && ['acid', 'drive'], routed('titan') && ['titan', 'drive'], drumsOn() && ['drums', 'drive']].filter(Boolean); const [m, k] = pick(o); return [nudge(m, k, 0.15, 'needs more bite')]; } },
    'less drive': { fx: { energy: -0.5, bright: -0.3 }, ok: () => routed('acid') || routed('titan') || drumsOn(), make: () => { const o = [routed('acid') && ['acid', 'drive'], routed('titan') && ['titan', 'drive'], drumsOn() && ['drums', 'drive']].filter(Boolean); const [m, k] = pick(o); return [nudge(m, k, -0.15)]; } },
    'thicken drums': { fx: { energy: 0.6, motion: 1 }, ok: drumsOn, make: () => { const ins = pick(['CH', 'RS', 'CP', 'OH', 'SD', 'LT', 'HT']); const r = E.mods.drums.INST.indexOf(ins); const cur = E.mods.drums.pat[r].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', inst: ins, pattern: cur.split('').map(c => c === '.' && rnd() < 0.25 ? 'x' : c).join(''), why: 'busier groove' }]; } },
    'thin drums': { fx: { energy: -0.5, motion: -1 }, ok: drumsOn, make: () => { const ins = pick(['CH', 'RS', 'CP', 'OH', 'SD', 'LT', 'HT']); const r = E.mods.drums.INST.indexOf(ins); const cur = E.mods.drums.pat[r].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', inst: ins, pattern: cur.split('').map(c => c !== '.' && rnd() < 0.4 ? '.' : c).join(''), why: 'leave some space' }]; } },
    'drop kick': { fx: { energy: -0.9 }, ok: () => drumsOn() && !E.mods.drums.mute[0], make: () => [{ do: 'mute', inst: 'BD', on: true, why: 'pull the kick for tension' }] },
    'bring kick': { fx: { energy: 0.9 }, ok: () => drumsOn() && E.mods.drums.mute[0], make: () => [{ do: 'mute', inst: 'BD', on: false, why: 'kick back in' }] },
    'mutate sequence': { fx: { novelty: 1, chaos: 0.3 }, ok: () => activeSeqs().length, make: () => {
      const id = pick(activeSeqs()), m = E.mods[id], r = rnd();
      const acc = [], sl = []; m.steps.forEach((s, i) => { if (s.a) acc.push(i); if (s.s) sl.push(i); });
      if (r < 0.2) { // a brand-new idea in the same register
        const c = compose(m.params.oct.choice <= 2 ? (rnd() < 0.5 ? 'bass' : 'acid') : rnd() < 0.3 ? 'chip' : 'lead', A.prof);
        return [{ do: 'steps', mod: id, ...c, why: 'fresh idea: ' + c.idea }];
      }
      const cur = m.steps.map(s => s.g ? s.n : null);
      if (r < 0.55) { const v = variation(cur, 'B'); return [{ do: 'steps', mod: id, notes: v.notes, ratchets: v.ratchets, accents: acc, slides: sl, why: 'develop the line: ' + v.why }]; }
      const notes = cur.slice(), k = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < k; i++) { const j = Math.floor(rnd() * 16), nb = notes[j - 1] ?? notes[j + 1] ?? 0; notes[j] = rnd() < 0.25 ? null : nb + pick([-3, -2, -1, 1, 2, 3, 4, 5]); }
      if (rnd() < 0.5) acc.push(Math.floor(rnd() * 16)); if (rnd() < 0.4) sl.push(Math.floor(rnd() * 16));
      return [{ do: 'steps', mod: id, notes: notes.map(v => v == null ? null : clamp(v, -7, 14)), accents: acc, slides: sl, why: 'nudge a few notes' }];
    } },
    'transpose': { fx: { novelty: 0.8 }, ok: () => activeSeqs().length, make: () => { const id = pick(activeSeqs()); return [K(id, 'trans', pick([-2, 0, 0, 2, 3, -3, 4]).toString(), 'harmonic shift')]; } },
    'wobble rate': { fx: { energy: 0.4, novelty: 0.9, motion: 0.6 }, ok: () => routed('titan'), make: () => [K('titan', 'wrate', pick(['1/4', '1/8', '1/8T', '1/16', '1/16T', '1/4T']), 'switch the wobble rhythm', 300)] },
    'table morph': { fx: { novelty: 0.8, bright: 0.3 }, ok: () => routed('titan'), make: () => [K('titan', rnd() < 0.5 ? 'p1' : 'p2', rnd(), 'morph the wavetable', 1800), ...(rnd() < 0.3 ? [K('titan', 't1', pick(DSP.TABLES.map(t => t.name)))] : [])] },
    'more folds': { fx: { bright: 0.8, chaos: 0.7, energy: 0.3 }, ok: () => E.findCable('fold', 'IN') && routed('vcfq'), make: () => [nudge('fold', 'fold', 0.15, 'harsher harmonics')] },
    'fewer folds': { fx: { bright: -0.6, chaos: -0.4 }, ok: () => E.findCable('fold', 'IN') && routed('vcfq'), make: () => [nudge('fold', 'fold', -0.15)] },
    'radiation spike': { fx: { chaos: 1, motion: 0.6, energy: 0.3 }, ok: () => E.cablesFrom('geiger').length, make: () => [nudge('geiger', 'level', 0.25, 'turn the exposure up'), K('geiger', 'burst', clamp(0.4 + rnd() * 0.6))] },
    'radiation calm': { fx: { chaos: -0.8, motion: -0.4 }, ok: () => E.cablesFrom('geiger').length, make: () => [nudge('geiger', 'level', -0.25)] },
    'patch modulation': { fx: { novelty: 1, motion: 0.5 }, ok: () => voiceCut().length && !E.cablesFrom('slope').some(c => c.to.port === 'CUT' || c.to.port === 'CV'), make: () => {
      const dests = [routed('acid') && 'acid.CUT', routed('titan') && 'titan.CUT', routed('lead') && 'lead.CUT', routed('vcfq') && 'vcfq.CV'].filter(Boolean);
      return [K('slope', 'cycle', 'ON'), K('slope', 'rise', 0.4 + rnd() * 0.3), K('slope', 'fall', 0.4 + rnd() * 0.3), K('slope', 'level', 0.5 + rnd() * 0.4), P('slope.OUT', pick(dests), 'add slow movement')];
    } },
    'remove modulation': { fx: { novelty: 0.4, motion: -0.4 }, ok: () => E.cablesFrom('slope', 'OUT').length, make: () => [{ do: 'unpatch', to: (c => `${c.to.mod}.${c.to.port}`)(pick(E.cablesFrom('slope', 'OUT'))), why: 'let it settle' }] },
    'layer in': { fx: { energy: 0.6, novelty: 1 }, ok: () => ['chip', 'bodies', 'lead', 'titan', 'vcfq'].some(m => !routed(m)), make: () => {
      const options = [!routed('bodies') && rnd() < 0.4 && 'bodies', !routed('chip') && 'chip', !routed('vcfq') && 'vcfq', !routed('lead') && !E.cablesFrom('seq2').length && 'lead'].filter(Boolean);
      if (!options.length) options.push(...['chip', 'vcfq'].filter(x => !routed(x)));
      const m = pick(options); if (!m) return [];
      if (m === 'bodies') return L.bodies(A.prof, bodyModel(), pick([1, 2, 4]));
      if (m === 'chip') return [P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'chip.NOTE', 'noise sequencer plays the chip voice'), K('chip', 'arp', pick(['MAJ', 'MIN', 'OCT'])), { do: 'route', mod: 'chip', level: 0.45, send: 0.3 }];
      if (m === 'vcfq') return L.geiger(A.prof);
      return L.lead(A.prof, pick(['JOVE', 'PROPHECY', 'ODYSSEY']));
    } },
    'layer out': { fx: { energy: -0.6, novelty: 0.5 }, ok: () => E.order.filter(id => kindIs(id, ...VOICE_KINDS) && routed(id)).length > 2, make: () => { const m = pick(E.order.filter(id => kindIs(id, ...VOICE_KINDS) && routed(id) && id !== 'acid' && id !== 'titan')); if (!m) return []; const c = E.cables.find(c => c.from.mod === m && E.mods[c.to.mod]?.kind === 'Mixer'); return [{ do: 'unpatch', to: `${c.to.mod}.${c.to.port}`, why: 'thin the arrangement' }]; } },
    'switch pattern': { fx: { novelty: 0.9, energy: 0.1 }, ok: () => activeSeqs().some(id => !E.mods[id].songOn && [0, 1, 2, 3, 4, 5, 6, 7].filter(i => E.mods[id].hasNotes(i)).length > 1), make: () => {
      const id = pick(activeSeqs().filter(id => !E.mods[id].songOn && [0, 1, 2, 3, 4, 5, 6, 7].filter(i => E.mods[id].hasNotes(i)).length > 1)), m = E.mods[id];
      const opts = [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== m.cur && m.hasNotes(i));
      return [{ do: 'select', mod: id, pat: pick(opts), why: 'move the arrangement on' }];
    } },
    'write variation': { fx: { novelty: 1.1, chaos: 0.2 }, ok: () => activeSeqs().some(id => !E.mods[id].songOn), make: () => {
      const id = pick(activeSeqs().filter(id => !E.mods[id].songOn)), m = E.mods[id];
      const slot = [0, 1, 2, 3, 4, 5, 6, 7].find(i => i !== m.cur && !m.hasNotes(i)) ?? [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i !== m.cur)[Math.floor(rnd() * 7)];
      const v = variation(m.pats[m.cur].map(s => s.g ? s.n : null), pick(['B', 'B', 'D']));
      return [{ do: 'pattern', mod: id, pat: slot, ...v, accents: m.pats[m.cur].map((s, i) => s.a ? i : -1).filter(i => i >= 0), why: 'new variation: ' + v.why }, { do: 'select', mod: id, pat: slot }];
    } },
    'add layer': { fx: { energy: 0.6, novelty: 1.3 }, ok: () => E.order.length <= 26 && performance.now() - (A.lastAdd || 0) > 45000, make: () => { A.lastAdd = performance.now(); return newLayer(A.prof, new Set(CORE_IDS), rnd() < 0.5); } },
    // ----- the wishlist modules: add them when the music needs them, then play them -----
    'add envelope': { fx: { energy: 0.5, novelty: 1.2, motion: 0.5 }, ok: () => canAdd() && !E.mods.contour && envTargets().length, make: () => { A.lastAdd = performance.now(); const [v, trig] = pick(envTargets()); return [{ do: 'say', text: `Adding a function generator so every note plucks the ${E.mods[v].name} filter.` }, ...L.contourEnv(v, trig)]; } },
    'add lfo swarm': { fx: { novelty: 1.2, motion: 0.9 }, ok: () => canAdd() && !E.mods.swarm && freeCV().length, make: () => { A.lastAdd = performance.now(); const d = freeCV().sort(() => rnd() - 0.5).slice(0, 3); return [{ do: 'say', text: 'Adding eight related LFOs so several knobs drift at once.' }, ...L.swarmTo(d, pick(['1 BAR', '2 BAR', '4 BAR']))]; } },
    'add grains': { fx: { novelty: 1.3, energy: 0.2, chaos: 0.3 }, ok: () => canAdd() && !E.mods.grains && grainSources().length, make: () => { A.lastAdd = performance.now(); const v = pick(grainSources()); return [{ do: 'say', text: `Sending ${E.mods[v].name} into a granular processor for texture.` }, ...L.grainsOn(v, { pitch: pick(['0', '+12', '-12', '+7']), size: 0.4 + rnd() * 0.4, fb: A.prof.tr.chaos * 0.4 })]; } },
    'add clock brain': { fx: { energy: 0.5, motion: 1, novelty: 1.1 }, ok: () => canAdd() && !E.mods.work && drumsOn(), make: () => { A.lastAdd = performance.now(); return [{ do: 'say', text: 'Adding a clock brain for euclidean extra hits.' }, ...L.workoutDrums(pick(['RS', 'CB', 'CP', 'CH']), pick(['1/16', '1/8T', '1/16T']), pick([3, 5, 7, 9]), 0.8)]; } },
    'add random melody': { fx: { novelty: 1.3, chaos: 0.5, energy: 0.3 }, ok: () => canAdd() && !E.mods.marbles && idleVoices().length, make: () => { A.lastAdd = performance.now(); const v = pick(idleVoices()); return [{ do: 'say', text: `Letting a random generator play ${E.mods[v].name}, in key.` }, ...L.marblesLayer(A.prof, v)]; } },
    'add sample and hold': { fx: { novelty: 1, chaos: 0.8, motion: 0.6 }, ok: () => canAdd() && !E.mods.tools && freeCV().length, make: () => { A.lastAdd = performance.now(); const trig = E.mods.marbles ? 'marbles.T2' : E.mods.work ? 'work.O3' : 'clock.BEAT'; return [{ do: 'say', text: 'Adding sample and hold for stepped random movement.' }, ...L.shTo(pick(freeCV()), trig)]; } },
    'add drum map': { fx: { energy: 0.4, motion: 0.7, novelty: 1.2 }, ok: () => canAdd() && !E.mods.terrain && drumsOn() && (freeIn('drums.TRIG') || freeIn('drums.TRIG2')), make: () => { A.lastAdd = performance.now(); return L.terrainDrums(A.prof, rnd() < 0.5); } },
    'explore the map': { fx: { novelty: 0.9, motion: 0.6 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length, make: () => [nudge('terrain', rnd() < 0.6 ? 'x' : 'y', (rnd() < 0.5 ? -1 : 1) * (0.08 + rnd() * 0.1), 'move across the drum map: a related groove', 2000)] },
    'map busier': { fx: { energy: 0.6, motion: 0.3 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.y.n < 0.8, make: () => [nudge('terrain', 'y', 0.12, 'a busier part of the map'), nudge('terrain', 'fill3', 0.08)] },
    'map sparser': { fx: { energy: -0.5, motion: -0.2 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.y.n > 0.15, make: () => [nudge('terrain', 'y', -0.12, 'a barer part of the map'), nudge('terrain', 'fill2', -0.06)] },
    'drum rolls': { fx: { chaos: 0.6, energy: 0.3 }, ok: () => E.mods.terrain && E.cablesFrom('terrain').length && E.mods.terrain.params.chaos.n < 0.5, make: () => [nudge('terrain', 'chaos', 0.15, 'more ghost notes and rolls', 1500)] },
    'add rhythm generator': { fx: { energy: 0.5, motion: 0.8, novelty: 1.2 }, ok: () => canAdd() && !E.mods.prime && drumsOn(), make: () => { A.lastAdd = performance.now(); return L.primeDrums(A.prof); } },
    'scroll rhythm': { fx: { novelty: 0.9, motion: 0.5 }, ok: () => E.mods.prime && E.cablesFrom('prime').length, make: () => [nudge('prime', 'prime', (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.1), 'scroll to another base rhythm', 1200)] },
    'reshape rhythm': { fx: { novelty: 0.6, motion: 0.6, energy: 0.1 }, ok: () => E.mods.prime && E.cablesFrom('prime').length, make: () => { const f = 'f' + (1 + Math.floor(rnd() * 4)); return [nudge('prime', f, (rnd() - 0.5) * 0.4, 'reshape one percussion line', 1500)]; } },
    'thin the rhythm': { fx: { energy: -0.4, motion: -0.2 }, ok: () => E.mods.prime && E.cablesFrom('prime').length && E.mods.prime.params.prob.n > 0.5, make: () => [nudge('prime', 'prob', -0.2, 'fewer extra hits, more space')] },
    // ----- logic modules: combine rhythms, turn moving voltages into hits -----
    'add logic rhythm': { fx: { novelty: 1.2, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.logic && drumsOn() && freeIn('drums.TRIG') && logicSources().length, make: () => {
      A.lastAdd = performance.now();
      const a = pick(logicSources()), fn = pick(['XOR', 'XOR', 'AND', 'ONEHOT']), inst = pick(['RS', 'LT', 'CP', 'SD', 'HT']);
      const what = { XOR: 'only where they disagree', AND: 'only where they agree', ONEHOT: 'only where exactly one is on' }[fn];
      return [{ do: 'say', text: `Building a new drum part with logic: ${a.split('.')[0]} against the beat, ${what}.` },
        { do: 'add', type: 'Logic', id: 'logic', why: 'a logic gate that makes a third rhythm out of two' },
        P(a, 'logic.A', 'first rhythm'), P('clock.BEAT', 'logic.B', 'the beat as a square wave'), K('logic', 'fn', fn, `${fn}: ${what}`),
        K('drums', 'trigv', inst), P('logic.OUT', 'drums.TRIG', 'the combined rhythm plays a drum')];
    } },
    'add threshold trigger': { fx: { novelty: 1.1, chaos: 0.6, motion: 0.7 }, ok: () => canAdd() && !E.mods.cmp && cvSources().length && cmpTargets().length, make: () => {
      A.lastAdd = performance.now();
      const src = pick(cvSources()), to = pick(cmpTargets()), lvl = 0.2 + rnd() * 0.3, acts = [];
      acts.push({ do: 'say', text: `Turning ${src.split('.')[0]}'s movement into hits: every time it rises past ${lvl.toFixed(2)}, ${to.split('.')[0]} fires on the next 16th.` },
        { do: 'add', type: 'Compare', id: 'cmp', why: 'a comparator turns a moving voltage into triggers' },
        P(src, 'cmp.A', 'the voltage to watch'), K('cmp', 'thr', (lvl + 1) / 2, 'the level it has to cross'), K('cmp', 'hyst', 0.2, 'hysteresis so it does not chatter'), K('cmp', 'snap', '1/16', 'land the hits on the grid'));
      if (to === 'drums.TRIG') acts.push(K('drums', 'trigv', pick(['LT', 'HT', 'RS', 'CP'])));
      acts.push(P('cmp.UP', to, 'each crossing fires it'));
      return acts;
    } },
    'logic busier': { fx: { energy: 0.5, motion: 0.5, novelty: 0.6 }, ok: () => logicMods('Logic').some(id => !['OR', 'XOR'].includes(E.mods[id].params.fn.choice)), make: () => { const id = pick(logicMods('Logic').filter(id => !['OR', 'XOR'].includes(E.mods[id].params.fn.choice))), fn = pick(['OR', 'XOR']); return [K(id, 'fn', fn, fn === 'OR' ? 'OR: every hit of both rhythms' : 'XOR: the off-beats between them')]; } },
    'logic sparser': { fx: { energy: -0.4, motion: -0.2, novelty: 0.5 }, ok: () => logicMods('Logic').some(id => !['AND', 'ONEHOT'].includes(E.mods[id].params.fn.choice)), make: () => { const id = pick(logicMods('Logic').filter(id => !['AND', 'ONEHOT'].includes(E.mods[id].params.fn.choice))), fn = pick(['AND', 'ONEHOT']); return [K(id, 'fn', fn, fn === 'AND' ? 'AND: only where they agree' : 'ONEHOT: one at a time')]; } },
    'move compare line': { fx: { novelty: 0.6, motion: 0.6, chaos: 0.3 }, ok: () => logicMods('Compare').length, make: () => { const id = pick(logicMods('Compare')), p = E.mods[id].params.thr, d = (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.1); return [K(id, 'thr', clamp(p.n + d, 0.3, 0.97), d < 0 ? 'lower the line: the switch stays on longer' : 'raise the line: fewer, later hits', 1500)]; } },
    'drum roll': { fx: { energy: 0.6, motion: 0.6, novelty: 0.7 }, ok: () => logicMods('Timing').some(id => E.mods[id].params.mode.choice !== 'RATCHET'), make: () => { const id = pick(logicMods('Timing')), c = pick(['2', '3', '4']); return [K(id, 'count', c), K(id, 'mode', 'RATCHET', `each logic hit becomes a ${c}-hit roll`)]; } },
    'new mask': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => logicMods('Timing').length, make: () => { const id = pick(logicMods('Timing')), m = E.mods[id], mk = pick(LogicCore.MASKS.filter(x => x !== m.params.mask.choice)); return [K(id, 'mode', 'MASK', 'back to a step mask'), K(id, 'mask', mk, `mask ${mk}`)]; } },
    'phrase length': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => logicMods('Count').length, make: () => { const id = pick(logicMods('Count')), n = pick(['2', '4', '8'].filter(x => x !== E.mods[id].params.n.choice)); return [K(id, 'n', n, `phrases of ${n} bars`)]; } },
    'flip mode': { fx: { novelty: 0.6, chaos: 0.3 }, ok: () => logicMods('Flip').length, make: () => { const id = pick(logicMods('Flip')), md = E.mods[id].params.mode1.choice === 'TOGGLE' ? 'D' : 'TOGGLE'; return [K(id, 'mode1', md, md === 'D' ? 'D mode: holds still until its input changes' : 'toggle again: alternates every bar')]; } },
    'edge width': { fx: { novelty: 0.5, motion: 0.4, energy: 0.1 }, ok: () => logicMods('Edge').length, make: () => { const id = pick(logicMods('Edge')), w = E.mods[id].params.width.n; return [K(id, 'width', w > 0.2 ? 0 : 0.3 + rnd() * 0.3, w > 0.2 ? 'back to short triggers' : 'stretch the edges into gates')]; } },
    'add complex oscillator': { fx: { novelty: 1.3, motion: 0.4, bright: 0.1 }, ok: () => canAdd() && !E.mods.helix, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(CORE_IDS)), base = melody(A.prof);
      return [{ do: 'say', text: 'Adding a West Coast complex oscillator: FM into a wavefolder, with a timbre sequence that colours every note.' },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the complex oscillator' }, { do: 'add', type: 'Helix', id: 'helix', why: 'a complex oscillator voice' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'helix.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', 3), K(seq, 'gate', 0.5), K(seq, 'len', base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'a melody for the folds to colour' }, ...helixPatch('helix', A.prof, false), { do: 'route', mod: 'helix', level: 0.42, send: 0.35 }];
    } },
    'helix new colours': { fx: { novelty: 0.9, chaos: 0.3 }, ok: () => routed('helix'), make: () => { E.mods.helix.newSeq(); return [{ do: 'say', text: 'A new timbre sequence on the complex oscillator: every note gets a new colour.' }, nudge('helix', 'seqamt', (rnd() - 0.4) * 0.2)]; } },
    'helix fold': { fx: { bright: 0.3, energy: 0.3 }, ok: () => routed('helix') && E.mods.helix.params.timbre.n < 0.7, make: () => [nudge('helix', 'timbre', 0.12, 'fold the wave further', 1500)] },
    'helix soften': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('helix') && E.mods.helix.params.timbre.n > 0.15, make: () => [nudge('helix', 'timbre', -0.12, 'fewer folds, rounder tone', 1500), nudge('helix', 'fm', -0.06)] },
    'helix ratio': { fx: { novelty: 0.8 }, ok: () => routed('helix'), make: () => [K('helix', 'ratio', pick(['1', '3/2', '2', '5/2', '3', '7/2'].filter(r => r !== E.mods.helix.params.ratio.choice)), 'a new modulator ratio, a new set of overtones')] },
    'add 808 percussion': { fx: { novelty: 1.2, motion: 0.8, energy: 0.4 }, ok: () => canAdd() && !E.mods.sc808 && drumsOn(), make: () => { A.lastAdd = performance.now(); return L.sc808(A.prof); } },
    '808 new groove': { fx: { novelty: 1, motion: 0.6 }, ok: () => routed('sc808'), make: () => { const name = pick(Object.keys(SC808.GROOVES)), G = SC808.GROOVES[name]; return [{ do: 'say', text: `New SC-808 groove: ${G.why}.` }, ...sc808Groove(name, A.prof.tr.chaos * 0.5)]; } },
    '808 follow': { fx: { novelty: 0.9, motion: 0.6, energy: 0.2 }, ok: () => routed('sc808') && E.mods.sc808.INST.filter(ins => E.findCable('sc808', ins)).length < 3, make: () => sc808Follow(1) },
    '808 retune': { fx: { novelty: 0.6, bright: 0.1 }, ok: () => routed('sc808'), make: () => { const k = pick(['toms', 'congas']); return [K('sc808', k, clamp(E.mods.sc808.params[k].n + (rnd() < 0.5 ? -1 : 1) * (0.12 + rnd() * 0.15)), `retune the 808 ${k}`, 1800)]; } },
    '808 tom fill': { fx: { energy: 0.5, motion: 0.8 }, ok: () => routed('sc808'), make: () => { const m = E.mods.sc808, row = ins => m.pat[m.INST.indexOf(ins)].map(v => v === 2 ? 'X' : v ? 'x' : '.').join(''); return [{ do: 'drums', mod: 'sc808', inst: 'HT', pattern: row('HT').slice(0, 12) + 'x...', why: 'tom fill at the end of the bar' }, { do: 'drums', mod: 'sc808', inst: 'MT', pattern: row('MT').slice(0, 13) + 'x..' }, { do: 'drums', mod: 'sc808', inst: 'LT', pattern: row('LT').slice(0, 14) + 'xx' }]; } },
    '808 thin': { fx: { energy: -0.5, motion: -0.6 }, ok: () => routed('sc808') && E.mods.sc808.mute.filter(x => !x).length > 3, make: () => { const m = E.mods.sc808, on = m.INST.filter((ins, r) => !m.mute[r] && m.pat[r].some(Boolean)); return on.length > 1 ? [{ do: 'mute', mod: 'sc808', inst: pick(on), on: true, why: 'thin the 808 percussion out' }] : []; } },
    '808 thicken': { fx: { energy: 0.5, motion: 0.6 }, ok: () => routed('sc808') && E.mods.sc808.mute.some(Boolean), make: () => { const m = E.mods.sc808, off = m.INST.filter((_, r) => m.mute[r]); return [{ do: 'mute', mod: 'sc808', inst: pick(off), on: false, why: 'bring an 808 part back' }]; } },
    'add FM voice': { fx: { novelty: 1.3, energy: 0.2, bright: 0.1 }, ok: () => canAdd() && !E.mods.facet, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(CORE_IDS)), low = rnd() < 0.4, base = low ? bassLine(A.prof) : melody(A.prof);
      return [{ do: 'say', text: `Adding a four-operator FM voice${low ? ' for a second bass line' : ''}: sine operators bending each other into new tones.` },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the FM voice' }, { do: 'add', type: 'Facet', id: 'facet', why: 'an FM voice, a synthesis family the rack had not used' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'facet.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', low ? 1 : 3), K(seq, 'gate', low ? 0.7 : 0.5), K(seq, 'len', low ? 16 : base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: low ? 'a bass line for the FM voice' : 'a melody for the FM voice' }, ...facetPatch('facet', A.prof, low ? 'bass' : 'lead'), { do: 'route', mod: 'facet', level: low ? 0.5 : 0.42, send: low ? 0.1 : 0.3 }];
    } },
    'fm preset': { fx: { novelty: 0.9 }, ok: () => routed('facet'), make: () => { const pre = pick(Object.keys(Facet.PRESETS).filter(x => x !== E.mods.facet.params.patch.choice)); return [K('facet', 'patch', pre, `the FM voice switches to its ${pre.toLowerCase()} preset`), K('facet', 'tone', 0.5)]; } },
    'fm algorithm': { fx: { novelty: 0.8, chaos: 0.2 }, ok: () => routed('facet'), make: () => [K('facet', 'alg', pick(Facet.ALGS.map(a => a.name).filter(x => x !== E.mods.facet.params.alg.choice)), 'rewire the operators: same knobs, a new tone')] },
    'fm brighter': { fx: { bright: 0.3, energy: 0.3 }, ok: () => routed('facet') && E.mods.facet.params.bright.n < 0.65, make: () => [nudge('facet', 'bright', 0.12, 'more FM, more bite', 1500)] },
    'fm rounder': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('facet') && E.mods.facet.params.bright.n > 0.2, make: () => [nudge('facet', 'bright', -0.12, 'less FM, rounder tone', 1500), nudge('facet', 'fb', -0.1)] },
    'add gesture recorder': { fx: { novelty: 1.1, motion: 0.9 }, ok: () => canAdd() && !E.mods.scribe && E.mods.clock && modTargets().length, make: () => { A.lastAdd = performance.now(); return scribeLayer(A.prof); } },
    'gesture redraw': { fx: { novelty: 0.7, motion: 0.5 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => { const k = pick(Scribe.SHAPES.filter(x => x !== E.mods.scribe.shapeName)); return [{ do: 'scribe', shape: k }, { do: 'say', text: `Scribe draws a new ${k.toLowerCase()}.` }]; } },
    'gesture steps': { fx: { novelty: 0.5, motion: 0.3, chaos: 0.2 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => { const cur = E.mods.scribe.params.steps.choice; return [K('scribe', 'steps', cur === 'OFF' ? pick(['8', '16']) : 'OFF', cur === 'OFF' ? 'turn the smooth gesture into steps' : 'back to a smooth gesture')]; } },
    'gesture speed': { fx: { motion: 0.4, energy: 0.2 }, ok: () => E.mods.scribe && E.cablesFrom('scribe').length, make: () => [K('scribe', 'speed', pick(['1/2', '1', '2'].filter(x => x !== E.mods.scribe.params.speed.choice)), 'the hand moves at a new speed')] },
    'loops degrade': { fx: { novelty: 0.4, motion: 0.2 }, ok: () => E.mods.spools && routed('spools'), make: () => { const d = E.mods.spools.params.degrade.n; return [K('spools', 'degrade', d > 0.3 ? 0 : clamp(0.4 + rnd() * 0.3), d > 0.3 ? 'fresh takes again' : 'each refresh keeps a ghost of the last take')]; } },
    'add bit sequencer': { fx: { novelty: 1.2, motion: 0.6, energy: 0.2 }, ok: () => canAdd() && !E.mods.tumbler && E.mods.clock, make: () => { A.lastAdd = performance.now(); return tumblerLayer(A.prof); } },
    'tumble order': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const k = pick(['diva', 'divb', 'divc']), cur = E.mods.tumbler.params[k].choice; return [K('tumbler', k, String(pick([1, 2, 3, 4, 5, 6, 7, 8].filter(x => x !== cur))), 'a new divider: the same notes in a new order')]; } },
    'tumble melody': { fx: { novelty: 0.9, motion: 0.3 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const n = 2 + Math.floor(rnd() * 3), out = []; for (let i = 0; i < n; i++) { const k = 1 + Math.floor(rnd() * 8); out.push(K('tumbler', 's' + k, String(clamp(E.mods.tumbler.params['s' + k].choice + pick([-2, -1, 1, 2, 3]), 0, 10)), i ? undefined : 'move a few notes of the line')); } return out; } },
    'tumble hold': { fx: { motion: -0.2, novelty: 0.4 }, ok: () => E.mods.tumbler && E.cablesFrom('tumbler').length, make: () => { const m = E.mods.tumbler; m.held = !m.held; return [{ do: 'say', text: m.held ? 'Tumbler holds one note for a while (inhibit).' : 'Tumbler moves again.' }]; } },
    'freeze moment': { fx: { novelty: 0.7, motion: -0.4, energy: -0.2 }, ok: () => FreezeAll.plan && E.order.some(id => ['Grains', 'Cipher', 'Glacier', 'Spools'].includes(E.mods[id]?.kind) && routed(id)), make: () => { const on = !FreezeAll.isOn(), list = FreezeAll.plan(on); FreezeAll.sync(on); return [{ do: 'say', text: on ? 'Freeze all: every texture holds where it is, a suspended moment.' : 'Letting the frozen textures move again.' }, ...list.map(a => K(a.mod, a.key, a.val))]; } },
    'add dual arpeggiator': { fx: { novelty: 1.2, motion: 0.7, energy: 0.3 }, ok: () => canAdd() && !E.mods.weave, make: () => { A.lastAdd = performance.now(); return weaveLayer(A.prof); } },
    'arp pattern': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => E.mods.weave && E.cablesFrom('weave').length, make: () => { const k = rnd() < 0.6 ? 'a' : 'b'; return [K('weave', 'mode' + k, pick(Weave.MODES.filter(x => x !== E.mods.weave.params['mode' + k].choice)), `a new pattern for arp ${k.toUpperCase()}`)]; } },
    'arp calmer': { fx: { energy: -0.4, motion: -0.3 }, ok: () => E.mods.weave && E.cablesFrom('weave').length && (E.mods.weave.params.ratea.choice === '1/16' || E.mods.weave.params.probb.n > 0.5), make: () => E.mods.weave.params.ratea.choice === '1/16' ? [K('weave', 'ratea', '1/8', 'half speed: let the arp breathe')] : [nudge('weave', 'probb', -0.2, 'arp B plays fewer notes')] },
    'arp wider': { fx: { energy: 0.3, novelty: 0.4 }, ok: () => E.mods.weave && E.cablesFrom('weave').length && E.mods.weave.params.rangea.value < 1, make: () => [K('weave', 'rangea', '2', 'arp A climbs over two octaves')] },
    'arp chord colour': { fx: { novelty: 0.7 }, ok: () => E.mods.weave && E.cablesFrom('weave').length, make: () => [K('weave', 'chord', pick(Object.keys(Weave.CHORDS).filter(c => c !== E.mods.weave.params.chord.choice && c !== 'POWER')), 'a new chord colour for both arps')] },
    'add tape keyboard': { fx: { novelty: 1.2, energy: 0.1, bright: -0.1 }, ok: () => canAdd() && !E.mods.reel, make: () => { A.lastAdd = performance.now(); return L.reelLayer(A.prof); } },
    'add macro oscillator': { fx: { novelty: 1.2, motion: 0.3 }, ok: () => canAdd() && !E.mods.cham, make: () => {
      A.lastAdd = performance.now(); const seq = E.newId('seq', new Set(E.order)), base = melody(A.prof);
      return [{ do: 'say', text: 'Adding Chameleon, a macro oscillator: one voice with eight engines, played through its own low-pass gate.' },
        { do: 'add', type: 'StepSeq', id: seq, why: 'a sequencer for the macro oscillator' }, { do: 'add', type: 'Chameleon', id: 'cham', why: 'one voice, eight engines' },
        P('clock.CLK', `${seq}.CLK`), P(`${seq}.NOTE`, 'cham.NOTE'), K(seq, 'scale', keyScale(A.prof)), K(seq, 'root', keyRoot(A.prof)), K(seq, 'oct', 3), K(seq, 'gate', 0.5), K(seq, 'len', base.len),
        { do: 'pattern', mod: seq, pat: 'A', ...base, why: 'a line for the new voice' }, ...chamPatch('cham', A.prof, 'lead'), { do: 'route', mod: 'cham', level: 0.4, send: 0.35 }]; } },
    'macro engine': { fx: { novelty: 1, motion: 0.3 }, ok: () => routed('cham'), make: () => { const e = pick(Chameleon.ENGINES.filter(x => x !== E.mods.cham.engine && (x !== 'NOISE' || rnd() < 0.3))); return [K('cham', 'engine', e, `the macro oscillator switches to its ${e.toLowerCase()} engine: same notes, a new instrument`)]; } },
    'macro timbre': { fx: { bright: 0.2, motion: 0.4 }, ok: () => routed('cham'), make: () => [nudge('cham', 'timbre', (rnd() - 0.45) * 0.3, 'the timbre macro moves', 1500), nudge('cham', 'morph', (rnd() - 0.5) * 0.3, null, 1500)] },
    'macro harmonics': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => routed('cham'), make: () => [nudge('cham', 'harm', (rnd() - 0.5) * 0.35, 'new harmonics on the macro oscillator', 1200)] },
    'add wave cube': { fx: { novelty: 1.2, motion: 0.6, energy: 0.2 }, ok: () => canAdd() && !E.mods.cubit && E.mods.clock, make: () => { A.lastAdd = performance.now(); return cubitLayer(A.prof); } },
    'cube shape': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => { const c = E.mods.cubit, ax = pick(['x', 'y', 'y']); return [K('cubit', ax, String((c.params[ax].value + 1 + Math.floor(rnd() * 3)) % 8), ax === 'x' ? 'a new wave family: new melody, new rhythms' : 'the wave bends: the drum parts shift')]; } },
    'cube bits': { fx: { novelty: 0.5, chaos: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => [K('cubit', 'z', String(clamp(E.mods.cubit.params.z.value + (rnd() < 0.5 ? -1 : 1), 2, 7)), 'more or fewer levels: the steps get finer or chunkier')] },
    'cube thin': { fx: { energy: -0.2, motion: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').some(c => /BIT|ALL/.test(c.from.port)), make: () => [nudge('cubit', 'chance', (rnd() - 0.6) * 0.4, 'the bit-tap drums thin out or fill back in', 1500)] },
    'cube rate': { fx: { energy: 0.3, motion: 0.3 }, ok: () => E.mods.cubit && E.cablesFrom('cubit').length, make: () => [K('cubit', 'rate', pick(['1/2', '1', '2'].filter(r => r !== E.mods.cubit.params.rate.choice)), 'the clock walks the wave at a new speed')] },
    'add bouncing ball': { fx: { novelty: 1, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.rico && E.mods.clock && routed('drums'), make: () => { A.lastAdd = performance.now(); return ricoLayer(A.prof); } },
    'bounce shape': { fx: { novelty: 0.4, motion: 0.3 }, ok: () => E.mods.rico && E.cablesFrom('rico').length, make: () => [nudge('rico', 'bounce', (rnd() - 0.5) * 0.4, 'the ball bounces longer or dies quicker', 1500), nudge('rico', 'height', (rnd() - 0.5) * 0.3, null, 1500)] },
    'bounce drum': { fx: { novelty: 0.5 }, ok: () => E.mods.rico && E.cablesFrom('rico', 'HIT').length, make: () => [K('rico', 'drum', pick(['SD', 'LT', 'HT', 'CP', 'RS'].filter(d => d !== E.mods.rico.params.drum.choice)), 'the ball bounces on another drum'), K('rico', 'grid', pick(['FREE', '1/32', '1/16']))] },
    'drop the ball': { fx: { energy: 0.3, novelty: 0.3 }, ok: () => E.mods.rico && E.cablesFrom('rico', 'HIT').length && !E.mods.rico.q.length, make: () => [{ do: 'fire', mod: 'rico', type: 'drop', why: 'a bounce right now, as a fill' }] },
    'add drummer': { fx: { novelty: 0.9, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.flo && E.mods.clock && E.mods.drums?.kind === 'Drums' && routed('drums'), make: () => { A.lastAdd = performance.now(); return floLayer(A.prof); } },
    'fill style': { fx: { novelty: 0.5 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length, make: () => [K('flo', 'style', pick(Flourish.STYLES.filter(s => s !== E.mods.flo.params.style.choice)), 'the drummer changes the kind of fill'), K('flo', 'len', pick(['1 BEAT', '2 BEATS', '1 BAR']))] },
    'fill now': { fx: { energy: 0.4, novelty: 0.3 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length && !E.mods.flo.pending, make: () => [{ do: 'fire', mod: 'flo', type: 'fill', why: 'a fill at the end of this bar' }] },
    'drummer feel': { fx: { motion: 0.3, novelty: 0.2 }, ok: () => E.mods.flo && E.cablesFrom('flo', 'HIT').length, make: () => [nudge('flo', 'ghost', (rnd() - 0.5) * 0.3, 'more or fewer ghost snares', 1500), nudge('flo', 'vary', (rnd() - 0.5) * 0.3, null, 1500)] },
    'add stage sequencer': { fx: { novelty: 1, motion: 0.5 }, ok: () => canAdd() && !E.mods.stride && E.mods.clock, make: () => { A.lastAdd = performance.now(); return strideLayer(A.prof); } },
    'stride rewrite': { fx: { novelty: 0.8 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => [{ do: 'stages', mod: 'stride', stages: strideStages(A.prof), why: 'new stages: a new line with the same feel' }] },
    'stride order': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => [K('stride', 'order', pick(Stride.ORDERS.filter(o => o !== E.mods.stride.params.order.choice && (o !== 'RANDOM' || rnd() < 0.4))), 'the same stages, walked in another order')] },
    'stride pulses': { fx: { motion: 0.4, novelty: 0.3 }, ok: () => E.mods.stride && E.cablesFrom('stride').length, make: () => { const st = E.mods.stride.st.map(s => ({ ...s })), i = Math.floor(rnd() * 8), j = Math.floor(rnd() * 8); st[i].pul = clamp(st[i].pul + pick([-1, 1, 2]), 1, 6); st[j].rat = st[j].rat > 1 ? 1 : pick([2, 3]); return [{ do: 'stages', mod: 'stride', stages: st, why: 'a stage stretches and another one ratchets: the phrase shifts against the bar' }]; } },
    'add pattern filter': { fx: { novelty: 1, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.treadle && E.mods.clock && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const g = A.prof?.genre || '', calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, src = pick(spoolsSources());
      const pat = /house|techno|trance|disco/.test(g) ? pick(['OFFBEAT', 'EIGHTHS', 'TRANCE', 'GALLOP', 'KICK', 'KICK']) : /synthwave|pop|italo/.test(g) ? pick(['EIGHTHS', 'DOTTED', 'GALLOP']) : /hip|boom|lofi|funk|soul/.test(g) ? pick(['SYNC', 'BROKEN', 'TRESILLO']) : calm ? pick(['HALF', 'DOTTED', 'TRESILLO']) : pick(['TRESILLO', 'CLAVE', 'DOTTED', 'RANDOM']);
      const mode = calm ? 'FILTER' : pick(['FILTER', 'FILTER', 'BOTH', 'GATE']);
      return [{ do: 'say', text: `Adding Treadle on ${E.mods[src]?.name}: the ${pat.toLowerCase()} pattern ${mode === 'GATE' ? 'gates it' : 'pumps its filter'} in time, so a held sound becomes a rhythm.` },
        { do: 'insert', into: src, type: 'Treadle', id: 'treadle', set: { pat, mode, type: rnd() < 0.25 ? 'BP' : 'LP', base: calm ? 0.3 : 0.25 + rnd() * 0.15, depth: calm ? 0.35 : 0.45 + rnd() * 0.25, res: 0.15 + rnd() * 0.15, attack: 0.2, decay: calm ? 0.65 : 0.3 + rnd() * 0.25, accent: 0.4, floor: 0.15, mix: 0.9 }, why: 'a pattern-pumped filter' },
        P('clock.CLK', 'treadle.CLK', 'the pattern follows the clock')]; } },
    'pump pattern': { fx: { novelty: 0.6, motion: 0.4 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [K('treadle', 'pat', pick(Treadle.NAMES.filter(n => n !== E.mods.treadle.params.pat.choice)), 'the filter pumps to a new rhythm')] },
    'pump depth': { fx: { energy: 0.3, bright: 0.2 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [nudge('treadle', 'depth', (rnd() - 0.45) * 0.3, 'the pump opens wider or settles', 2000), nudge('treadle', 'decay', (rnd() - 0.5) * 0.2, null, 2000)] },
    'pump shift': { fx: { novelty: 0.4 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK'), make: () => [K('treadle', 'shift', String(pick([2, 3, 4, 6, 8, 0].filter(x => x !== E.mods.treadle.params.shift.choice))), 'the same pattern, shifted against the beat')] },
    'pump to kick': { fx: { energy: 0.4, novelty: 0.3 }, ok: () => E.mods.treadle && E.findCable('treadle', 'CLK') && routed('drums') && E.mods.treadle.params.pat.choice !== 'KICK', make: () => [K('treadle', 'pat', 'KICK', 'the sound now ducks under every kick and swells back, like sidechain pumping'), K('treadle', 'mode', 'GATE'), K('treadle', 'floor', 0.3), K('treadle', 'decay', 0.45)] },
    'add scope': { fx: { novelty: 0.5 }, ok: () => canAdd() && !E.mods.lens && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(spoolsSources()), modc = E.cables.find(c => c.to.port.startsWith('@') && E.mods[c.from.mod]);
      const acts = [{ do: 'say', text: `Adding Lens, a scope, to show what ${E.mods[src]?.name} is doing${modc ? ` and the ${E.mods[modc.from.mod]?.name} modulation moving it` : ''}.` },
        { do: 'add', type: 'Lens', id: 'lens', why: 'a scope to watch the patch' }, P(`${src}.${Object.keys(E.mods[src].outs).find(k => E.mods[src].outs[k].jt === 'audio') || 'OUT'}`, 'lens.A', 'the voice on channel A'), K('lens', 'view', 'WAVE'), K('lens', 'time', '20ms')];
      if (modc) acts.push(P(`${modc.from.mod}.${modc.from.port}`, 'lens.B', 'the modulation on channel B'), K('lens', 'time', '100ms'));
      return acts; } },
    'scope view': { fx: { novelty: 0.3 }, ok: () => E.mods.lens && E.findCable('lens', 'A'), make: () => [K('lens', 'view', pick(['WAVE', 'XY', 'SPECTRUM', 'METER'].filter(v => v !== E.mods.lens.params.view.choice)), 'a different look at the same sound')] },
    'add chaos synth': { fx: { novelty: 1.1, chaos: 0.8, motion: 0.5 }, ok: () => canAdd() && !E.mods.tangle, make: () => {
      A.lastAdd = performance.now(); const g = A.prof?.genre || '', calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, noisy = /noise|experimental|hecker|industrial/.test(g);
      const acts = [{ do: 'say', text: `Adding Tangle, a chaotic two-oscillator synth: one oscillator clocks a shift register that samples the other, so the sound falls into ${calm ? 'slow, half-repeating murmurs' : 'looping, stuttering patterns'} that never quite repeat.` },
        { do: 'add', type: 'Tangle', id: 'tangle', why: 'a Benjolin-style chaos voice' },
        K('tangle', 'f1', calm ? 0.45 + rnd() * 0.1 : 0.55 + rnd() * 0.15), K('tangle', 'f2', calm ? 0.15 + rnd() * 0.1 : 0.28 + rnd() * 0.15), K('tangle', 'r1', 0.2 + rnd() * 0.3), K('tangle', 'r2', 0.1 + rnd() * 0.2),
        K('tangle', 'loop', noisy ? 0.3 : 0.65 + rnd() * 0.3, 'how often new bits come in: higher locks the pattern'), K('tangle', 'cut', calm ? 0.3 : 0.38 + rnd() * 0.12, 'the filter kept low, nothing shrill'), K('tangle', 'res', 0.15 + rnd() * 0.2), K('tangle', 'mode', pick(['LP', 'LP', 'BP'])),
        { do: 'route', mod: 'tangle', level: noisy ? 0.36 : 0.24, send: 0.4 }];
      const tg = modTargets().filter(([mm]) => mm !== 'tangle');
      if (tg.length && rnd() < 0.5) { const [mm, kk, sb] = pick(tg); acts.push({ do: 'mod', from: 'tangle.RUNG', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb) * 0.6, why: 'the rungler\'s steps as stepped modulation' }); }
      return acts; } },
    'tangle rates': { fx: { chaos: 0.5, novelty: 0.4 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'f2', (rnd() - 0.5) * 0.2, 'the clock oscillator speeds up or slows: the pattern changes length', 2000), nudge('tangle', 'f1', (rnd() - 0.5) * 0.12, null, 2000)] },
    'tangle loop': { fx: { chaos: 0.4, motion: 0.3 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'loop', (rnd() - 0.5) * 0.5, 'the shift register locks into a pattern or lets chaos in', 1500)] },
    'tangle filter': { fx: { bright: 0.1, motion: 0.4 }, ok: () => routed('tangle'), make: () => [nudge('tangle', 'cut', (rnd() - 0.55) * 0.2, 'the filter opens or closes on the chaos', 2500), nudge('tangle', 'rf', (rnd() - 0.5) * 0.3, null, 2500)] },
    'add warm filter': { fx: { novelty: 1, bright: -0.2, energy: 0.2 }, ok: () => canAdd() && !E.mods.kiln && kilnSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(kilnSources()), calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, g = A.prof?.genre || '', gritty = /techno|industrial|acid|noise|experimental/.test(g);
      const heat = calm ? 0.05 + rnd() * 0.12 : gritty ? 0.3 + rnd() * 0.2 : 0.15 + rnd() * 0.15, songy = typeof Song !== 'undefined' && Song.on;
      return [{ do: 'say', text: `Adding Kiln on ${E.mods[src]?.name}: a warm cascade filter that rounds off the top${heat > 0.3 ? ' and runs hot, so the sound thickens and growls a little' : ' and saturates gently inside its stages'}${songy ? '; it heats up in the loud sections' : ''}.` },
        { do: 'insert', into: src, type: 'Kiln', id: 'kiln', set: { slope: pick(['12dB', '18dB', '24dB', '24dB']), cut: calm ? 0.42 + rnd() * 0.1 : 0.48 + rnd() * 0.12, res: 0.12 + rnd() * 0.2, heat, body: 'ON', mode: rnd() < 0.2 ? 'LP+BP' : 'LP', follow: songy ? 'SONG' : 'OFF', mix: 1, level: 0.75 }, why: 'a warm, saturating filter' }]; } },
    'kiln heat': { fx: { energy: 0.3, chaos: 0.1 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => [nudge('kiln', 'heat', (rnd() - 0.55) * 0.25, 'the filter runs hotter or cools: more or less saturation', 3000)] },
    'kiln sweep': { fx: { motion: 0.5, bright: 0.1 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => [nudge('kiln', 'cut', (rnd() - 0.55) * 0.25, 'the warm filter opens or closes slowly', 4000), nudge('kiln', 'res', (rnd() - 0.5) * 0.15, null, 4000)] },
    'kiln slope': { fx: { novelty: 0.4 }, ok: () => E.mods.kiln && E.cablesFrom('kiln').length, make: () => { const v = pick(['12dB', '18dB', '24dB'].filter(x => x !== E.mods.kiln.params.slope.choice)); return [K('kiln', 'slope', v, v === '12dB' ? 'a gentler, brighter slope that saturates most' : v === '24dB' ? 'the steepest slope: darker and rounder' : 'a middle slope')]; } },
    'add typed rhythm': { fx: { novelty: 1.1, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !E.mods.scrawl && drumsOn() && E.mods.clock && (freeIn('drums.TRIG') || freeIn('drums.TRIG2')), make: () => {
      A.lastAdd = performance.now(); return scrawlOn(A.prof || {}); } },
    'retype a lane': { fx: { novelty: 0.6, motion: 0.4 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const m = E.mods.scrawl, lanes = [0, 1, 2, 3].filter(i => m.steps[i].length && !/e\(/.test(m.lines[i])); if (!lanes.length) return [];
      const i = pick(lanes), t = m.lines[i].split(''), idx = t.map((c, j) => j).filter(j => j % 4 !== 0 && /[.xo?r-]/.test(t[j])); if (!idx.length) return [];
      const j = pick(idx), was = t[j]; t[j] = was === '.' || was === '-' ? pick(['o', 'x', '?', 'o']) : rnd() < 0.3 ? 'r' : '.';
      return [{ do: 'type', mod: 'scrawl', lane: i, text: t.join(''), why: t[j] === '.' ? 'one hit taken out' : t[j] === 'r' ? 'a quick double hit' : t[j] === 'o' ? 'a ghost note added' : 'one hit added' }]; } },
    'polymeter lane': { fx: { novelty: 0.7, chaos: 0.3, motion: 0.4 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const m = E.mods.scrawl, i = pick([1, 2, 3]), [k, n] = pick([[3, 7], [2, 5], [5, 12], [4, 9], [3, 10], [5, 13]]);
      return [{ do: 'type', mod: 'scrawl', lane: i, text: `e(${k},${n},${Math.floor(rnd() * n)})`, why: `${k} hits over ${n} steps: this lane drifts against the bar and only lines up with it again now and then` }]; } },
    'scrawl a word': { fx: { novelty: 0.8, chaos: 0.2 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => {
      const w = pick(['patchmind', 'Tangle', 'oscillator', 'a boa constrictor', 'Ouagadougou', 'Kiln and Dial', 'sixteen', 'Eurorack', 'polymeter', 'the quiet hours', 'Aurora', 'rhythm', 'Analogue', 'idea']);
      return [{ do: 'type', mod: 'scrawl', lane: pick([2, 3]), text: `"${w}"`, why: `the word "${w}" as a rhythm: its vowels are the hits` }]; } },
    'scrawl drums': { fx: { novelty: 0.5 }, ok: () => E.mods.scrawl && E.cablesFrom('scrawl').length, make: () => { const i = 1 + Math.floor(rnd() * 4), cur = E.mods.scrawl.params['d' + i].choice; return [K('scrawl', 'd' + i, pick(['SD', 'CP', 'RS', 'LT', 'HT'].filter(d => d !== cur)), 'the same typed rhythm on another drum')]; } },
    'add chord clock': { fx: { novelty: 1, motion: 0.4, energy: 0.1 }, ok: () => canAdd() && !E.mods.dial && E.mods.clock && !(typeof Song !== 'undefined' && Song.on), make: () => {
      A.lastAdd = performance.now(); return dialOn(A.prof || {}); } },
    'rewrite a chord': { fx: { novelty: 0.6 }, ok: () => E.mods.dial && E.cablesFrom('dial').length + (E.mods.dial.params.mode.choice === 'LEAD' ? 1 : 0) > 0, make: () => {
      const m = E.mods.dial, n = m.params.len.choice, i = n > 1 ? 1 + Math.floor(rnd() * (n - 1)) : 0, c = m.prog[i];
      const deg = rnd() < 0.5 ? c.deg % 7 : pick([0, 1, 2, 3, 4, 5].filter(d => d !== c.deg % 7)), shape = pick(['TRIAD', '7TH', 'SUS2', 'SUS4', 'ADD9', '6TH'].filter(x => x !== c.shape));
      return [K('dial', 'slot', String(i + 1), `chord ${i + 1} of the progression`), K('dial', 'deg', ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][deg]), K('dial', 'shape', shape, `now a ${shape.toLowerCase()} chord`)]; } },
    'chord clock direction': { fx: { novelty: 0.5, chaos: 0.2 }, ok: () => E.mods.dial, make: () => [K('dial', 'dir', pick(['FWD', 'REV', 'PING', 'RANDOM'].filter(x => x !== E.mods.dial.params.dir.choice)), 'the progression runs another way round the clock')] },
    'shift the chords': { fx: { novelty: 0.7, energy: 0.2 }, ok: () => E.mods.dial && E.mods.dial.params.mode.choice === 'LEAD', make: () => { const cur = Number(E.mods.dial.params.trans.choice), to = cur !== 0 && rnd() < 0.5 ? 0 : pick([-2, 2, 3, -3, 1, 4].filter(x => x !== cur)); return [K('dial', 'trans', (to > 0 ? '+' : '') + to, to === 0 ? 'the progression comes home to its key' : `the whole progression moves ${Math.abs(to)} step${Math.abs(to) > 1 ? 's' : ''} ${to > 0 ? 'up' : 'down'} the scale, and everything following it moves too`)]; } },
    'chord clock pace': { fx: { motion: 0.3, energy: -0.1 }, ok: () => E.mods.dial && E.mods.dial.params.every.choice !== 'ADV', make: () => [K('dial', 'every', E.mods.dial.params.every.choice === '1 BAR' ? '2 BARS' : '1 BAR', 'the chords change faster or linger')] },
    'add snare voice': { fx: { novelty: 1, energy: 0.3, motion: 0.2 }, ok: () => canAdd() && !E.mods.vellum && drumsOn() && E.mods.drums?.pat, make: () => {
      A.lastAdd = performance.now(); const p = A.prof || {}, g = p.genre || '', D = E.mods.drums, cnt = i => (D.pat[i] || []).filter(Boolean).length;
      const inst = cnt(2) > cnt(1) ? 'CP' : 'SD', soft = /ambient|boc|saw2|lofi|jazz|dub/.test(g);
      const eng = /dnb|jungle|break|funk|hiphop/.test(g) ? pick(['ANALOG', 'MODEL']) : /lofi|jazz|ambient|boc|dub/.test(g) ? pick(['GRAIN', 'MODEL']) : /techno|industrial|acid|experimental/.test(g) ? pick(['FM', 'ANALOG', 'MODEL']) : pick(Vellum.ENGINES);
      const what = { ANALOG: 'a classic analogue snare', MODEL: 'a modelled drumhead with buzzing wires', GRAIN: 'a soft, brushy scatter of grains', FM: 'a tight FM snare' }[eng];
      return [{ do: 'say', text: `Adding Vellum, a snare voice: ${what} takes over the ${inst === 'CP' ? 'clap' : 'snare'} part of the drum machine, a little different on every hit.` },
        { do: 'add', type: 'Vellum', id: 'vellum', why: 'a snare with its own engines' },
        K('vellum', 'engine', eng), K('vellum', 'from', inst), K('vellum', 'pitch', soft ? 0.35 + rnd() * 0.15 : 0.4 + rnd() * 0.25), K('vellum', 'decay', soft ? 0.45 + rnd() * 0.15 : 0.3 + rnd() * 0.2),
        K('vellum', 'timbre', 0.3 + rnd() * 0.4), K('vellum', 'color', soft ? 0.2 + rnd() * 0.15 : 0.3 + rnd() * 0.25, 'the wires kept warm, never fizzy'), K('vellum', 'random', 0.2 + rnd() * 0.15, 'every hit a little different'),
        P('drums.HITS', 'vellum.TRIG', 'Vellum follows the drum pattern'), { do: 'drummute', inst, on: true, by: 'vellum', why: 'Vellum replaces it' },
        { do: 'route', mod: 'vellum', level: soft ? 0.42 : 0.5, send: 0.15 }, { do: 'insert', into: 'vellum', type: 'Halls', set: { type: 'ROOM', decay: 0.25, shim: 0, mix: 0.16 }, why: 'a little room on the snare' }]; } },
    'snare engine': { fx: { novelty: 0.6 }, ok: () => routed('vellum'), make: () => [K('vellum', 'engine', pick(Vellum.ENGINES.filter(x => x !== E.mods.vellum.params.engine.choice)), 'the snare changes engine')] },
    'snare tune': { fx: { motion: 0.3, bright: 0.1 }, ok: () => routed('vellum'), make: () => [nudge('vellum', 'pitch', (rnd() - 0.5) * 0.2, 'the snare retuned', 1500), nudge('vellum', 'timbre', (rnd() - 0.5) * 0.3, null, 1500)] },
    'snare loosen': { fx: { chaos: 0.2, motion: 0.2 }, ok: () => routed('vellum'), make: () => [nudge('vellum', 'random', (rnd() - 0.4) * 0.2, 'more or less variation from hit to hit'), nudge('vellum', 'decay', (rnd() - 0.5) * 0.15, null, 1500)] },
    'bounce a part': { fx: { novelty: 0.6, energy: -0.05 }, ok: () => bounceSources().length && (E.mods.bounce ? E.mods.bounce.freeTrack() >= 0 : E.order.length < 33) && ((typeof LoadMeter !== 'undefined' && LoadMeter.heavy()) || E.order.length >= 24 || rnd() < 0.15), make: () => bounceOn(pick(bounceSources())) },
    'flip a tape track': { fx: { novelty: 0.6, chaos: 0.2 }, ok: () => E.mods.bounce && E.mods.bounce.state.includes('loop'), make: () => { const B = E.mods.bounce, ks = [0, 1, 2, 3].filter(k => B.state[k] === 'loop'), k = pick(ks) + 1, rev = B.params['r' + k].choice === 'FWD'; return [K('bounce', 'r' + k, rev ? 'REV' : 'FWD', rev ? 'the tape loop plays backwards' : 'the tape loop plays forwards again')]; } },
    'tape colour': { fx: { bright: -0.1, motion: 0.2 }, ok: () => E.mods.bounce && E.mods.bounce.state.includes('loop'), make: () => [nudge('bounce', 'tape', (rnd() - 0.45) * 0.3, 'more or less tape warmth on the bounced loops', 3000)] },
    'add slow climb': { fx: { motion: 0.6, novelty: 0.6 }, ok: () => canAdd() && !E.mods.climb && E.mods.clock && modTargets().length, make: () => {
      A.lastAdd = performance.now(); const [mm, kk, sb] = pick(modTargets()), name = E.mods[mm]?.name, lab = E.mods[mm]?.params[kk]?.label || kk;
      return [{ do: 'say', text: `Adding Climb, a slow staircase: ${name} ${lab} will step up every few bars over a phrase, then start again.` },
        { do: 'add', type: 'Climb', id: 'climb', why: 'a knob that climbs over a phrase' }, P('clock.CLK', 'climb.CLK'), K('climb', 'every', pick(['1', '2', '2', '4'])), K('climb', 'steps', pick(['3', '4', '4', '6'])), K('climb', 'shape', pick(['UP', 'UPDOWN', 'UPDOWN'])), K('climb', 'glide', 0.4), K('climb', 'reset', typeof Song !== 'undefined' && Song.on ? 'SECTION' : 'FREE'),
        { do: 'mod', from: 'climb.CV', to: `${mm}.${kk}`, depth: safeDepth(mm, kk, sb), why: 'one step further every few bars' }]; } },
    'drone pedal in breaks': { fx: { novelty: 0.4 }, ok: () => routed('mantle') && typeof Song !== 'undefined' && Song.on && !['HOLD', 'BREAKS'].includes(E.mods.mantle.params.follow.choice), make: () => [K('mantle', 'follow', 'BREAKS', 'the drone will hold its chord through the breakdowns and follow the song elsewhere')] },
    'add filter bank': { fx: { novelty: 1, motion: 0.7, bright: -0.1 }, ok: () => canAdd() && !E.mods.strata && bankSources().length, make: () => {
      A.lastAdd = performance.now(); const src = pick(bankSources()), calm = (A.prof?.tr?.calm ?? 0.4) > 0.55, ty = pick(['BP', 'MIX', 'BP', 'LP']);
      return [{ do: 'say', text: `Adding Strata, a bank of four filters, on ${E.mods[src]?.name}: the scanner walks the sound from band to band${calm ? ' over many bars, like a slow vowel' : ''}.` },
        { do: 'insert', into: src, type: 'Strata', id: 'strata', set: { route: rnd() < 0.3 ? 'CHAIN' : 'PARALLEL', type: ty, freq: 0.35 + rnd() * 0.2, spread: 0.35 + rnd() * 0.3, res: 0.15 + rnd() * 0.2, scan: rnd() * 0.5, width: 0.45, motion: calm ? pick(['8', '16']) : pick(['2', '4', '8']), depth: 0.6, mix: 0.85 }, why: 'a sweeping four-band filter bank' }]; } },
    'bank scan': { fx: { motion: 0.5, bright: 0.1 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [nudge('strata', 'scan', (rnd() - 0.5) * 0.5, 'the scanner moves to another band', 2500)] },
    'bank motion': { fx: { motion: 0.5, novelty: 0.3 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [K('strata', 'motion', pick(['OFF', '2', '4', '8', '16'].filter(x => x !== E.mods.strata.params.motion.choice)), 'the filter sweep changes speed')] },
    'bank type': { fx: { novelty: 0.5 }, ok: () => E.mods.strata && E.cablesFrom('strata').length, make: () => [K('strata', 'type', pick(['LP', 'BP', 'MIX'].filter(x => x !== E.mods.strata.params.type.choice)), 'the four filters change type'), K('strata', 'route', pick(['PARALLEL', 'CHAIN']))] },
    'add drone': { fx: { novelty: 1.1, motion: 0.4, energy: -0.3 }, ok: () => canAdd() && !E.mods.mantle, make: () => { A.lastAdd = performance.now(); const g = A.prof?.genre || ''; return L.mantleOn(A.prof, { dense: /hecker|noise|experimental/.test(g), dark: /saw2|ambient|dub|boc/.test(g) || undefined }); } },
    'drone voicing': { fx: { novelty: 0.8, motion: 0.3 }, ok: () => routed('mantle'), make: () => { const v = pick(Mantle.VOICINGS.filter(x => x !== E.mods.mantle.params.voicing.choice && (x !== 'CLUSTER' || rnd() < 0.4))); return [K('mantle', 'voicing', v, `the drone re-voices as ${v.toLowerCase()}; the voices glide there one by one`)]; } },
    'drone breathe': { fx: { motion: 0.6, novelty: 0.3 }, ok: () => routed('mantle'), make: () => [nudge('mantle', 'breath', (rnd() - 0.4) * 0.3, 'the drone breathes deeper or shallower', 2500), nudge('mantle', 'rate', (rnd() - 0.5) * 0.25, null, 2500)] },
    'drone drift': { fx: { chaos: 0.4, novelty: 0.4 }, ok: () => routed('mantle'), make: () => [nudge('mantle', 'drift', (rnd() - 0.4) * 0.3, 'the voices wander further out of tune', 3000), nudge('mantle', 'beat', (rnd() - 0.5) * 0.2, null, 3000)] },
    'drone open': { fx: { bright: 0.3, energy: 0.2 }, ok: () => routed('mantle') && E.mods.mantle.params.tone.n < 0.6, make: () => [nudge('mantle', 'tone', 0.12, 'the drone opens up slowly', 4000), nudge('mantle', 'color', 0.08, null, 4000)] },
    'drone pedal': { fx: { novelty: 0.6, energy: -0.1 }, ok: () => routed('mantle') && E.mods.mantle.params.follow.choice !== 'HOLD', make: () => [K('mantle', 'follow', 'HOLD', 'the drone holds its chord as a pedal point while the song moves over it')] },
    'drone follow': { fx: { novelty: 0.3 }, ok: () => routed('mantle') && E.mods.mantle.params.follow.choice === 'HOLD', make: () => [K('mantle', 'follow', 'SONG', 'the drone lets go of its pedal and follows the chords again')] },
    'drone darken': { fx: { bright: -0.4, energy: -0.2 }, ok: () => routed('mantle') && E.mods.mantle.params.tone.n > 0.15, make: () => [nudge('mantle', 'tone', -0.12, 'the drone sinks back into the dark', 4000), nudge('mantle', 'color', -0.08, null, 4000)] },
    'add time-stretch': { fx: { novelty: 1.1, motion: 0.3, energy: -0.2 }, ok: () => canAdd() && !E.mods.glacier && spoolsSources().length, make: () => { A.lastAdd = performance.now(); const g = A.prof?.genre, calm = g === 'ambient' || (A.prof?.tr?.calm ?? 0) > 0.5; return L.glacierOn(pick(spoolsSources()), { stretch: calm ? 0.8 : 0.55 }); } },
    'glacier freeze': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => E.mods.glacier && routed('glacier') && !E.mods.glacier.busy, make: () => { const r = E.mods.glacier.grab(); return [{ do: 'say', text: r === 'ok' ? 'Freezing the last few seconds into a new cloud.' : 'Glacier has nothing to freeze yet.' }]; } },
    'glacier smear': { fx: { novelty: 0.6, motion: 0.3 }, ok: () => E.mods.glacier && routed('glacier'), make: () => { const st = E.mods.glacier.params.stretch.n; return [K('glacier', 'stretch', st > 0.6 ? clamp(0.35 + rnd() * 0.2) : clamp(0.75 + rnd() * 0.2), st > 0.6 ? 'a shorter stretch: the notes come back a little' : 'stretch further: pure cloud'), K('glacier', 'win', pick(['TIGHT', 'SMOOTH', 'VAST'].filter(x => x !== E.mods.glacier.params.win.choice)))]; } },
    'glacier drift': { fx: { motion: 0.4 }, ok: () => E.mods.glacier && routed('glacier'), make: () => [K('glacier', 'drift', clamp(rnd() * 0.5), 'the cloud\'s pitch wobble'), K('glacier', 'tone', clamp(0.3 + rnd() * 0.35), 'how warm the cloud is')] },
    'add vocoder': { fx: { novelty: 1.2, motion: 0.4, energy: 0.2 }, ok: () => canAdd() && !E.mods.cipher && vocoderMods().length && vocoderNotes().length, make: () => { A.lastAdd = performance.now(); return L.cipherOn(); } },
    'vocoder mouth': { fx: { novelty: 0.6, bright: 0.1 }, ok: () => routed('cipher'), make: () => [K('cipher', 'shift', clamp(0.2 + rnd() * 0.6), 'a bigger or smaller mouth'), K('cipher', 'q', clamp(0.35 + rnd() * 0.4))] },
    'vocoder voice': { fx: { novelty: 0.6 }, ok: () => routed('cipher'), make: () => [K('cipher', 'wave', pick(['SAW', 'PULSE', 'BUZZ'].filter(w => w !== E.mods.cipher.params.wave.choice)), 'a new carrier wave under the words')] },
    'vocoder freeze': { fx: { novelty: 0.6, motion: -0.1 }, ok: () => routed('cipher'), make: () => { const on = !E.mods.cipher.frozen; return [K('cipher', 'hold', on ? 'ON' : 'OFF', on ? 'freeze the vowel: the chords hold one mouth shape' : 'let the talker move the mouth again')]; } },
    // ----- Duet: the band listens to a player, a deck or another part of the patch -----
    'add listener': { fx: { novelty: 1.1, motion: 0.5 }, ok: () => canAdd() && !duetId() && listenSources().length && modTargets().length, make: () => { A.lastAdd = performance.now(); return L.listenerOn(pick(listenSources())); } },
    'follow your key': { fx: { novelty: 0.3 }, ok: () => { const d = duetMod(); return d && d.v('fkey') && d.key && (d.key.steady ?? 0) > 0.6 && Duet.band?.name !== d.key.name; }, make: () => L.duetRetune(duetMod()) },
    'strum groove': { fx: { motion: 0.6, energy: 0.2 }, ok: () => { const d = duetMod(); return d && d.v('groove') && d.playing && Math.max(...d.groove) > 1.5 && performance.now() - (A.lastGroove || 0) > 15000 && (drumsOn() || routedSeq('seq2')); }, make: () => { A.lastGroove = performance.now(); return L.duetGroove(duetMod()); } },
    'answer the player': { fx: { novelty: 0.7, energy: 0.3 }, ok: () => { const d = duetMod(); return d && d.v('space') && !d.playing && d.firstHeard && leadOf() && performance.now() - (A.lastAnswer || 0) > 12000; }, make: () => { A.lastAnswer = performance.now(); return L.duetAnswer(); } },
    'vocoder whisper': { fx: { bright: 0.2, motion: 0.2 }, ok: () => routed('cipher'), make: () => { const h = E.mods.cipher.params.hiss.n; return [K('cipher', 'hiss', h > 0.4 ? 0.15 : 0.55, h > 0.4 ? 'less breath' : 'more breath on the S and T sounds'), K('cipher', 'react', h > 0.4 ? 0.5 : 0.7)]; } },
    // ----- CDJ decks -----
    'add cdj decks': { fx: { novelty: 1.2, energy: 0.3, motion: 0.4 }, ok: () => canAdd() && !E.mods.cdj && E.order.length <= 24 && (CDJ.lib.some(t => t.user) || E.running), make: () => { A.lastAdd = performance.now(); return L.cdjOn(); } },
    'dj bring in deck': { fx: { energy: 0.5, novelty: 0.9, motion: 0.4 }, ok: () => cdjM() && djIdle().length, make: () => {
      const m = E.mods.cdj, d = pick(djIdle()), o = m.decks[1 - d.i], live = o.playing && djLoud(m, o) > 0.15, ac = [djOp(d.i, 'sync', true, 'in time with the master'), ...djKeyMatch(d.i)];
      if (live) ac.push(K('cdj', 'low' + d.L, 0.12, 'bass cut on the incoming track'), K('cdj', 'vol' + d.L, 0.8), djOp(d.i, 'play', null, 'start it on the beat'), K('cdj', 'xf', 0.5, 'crossfader to the middle: both tracks', 7000), K('cdj', 'low' + o.L, 0.12, 'bass swap: the old bass out…', 400), K('cdj', 'low' + d.L, 0.5, '…the new bass in', 400), K('cdj', 'xf', d.i ? 0.94 : 0.06, `over to deck ${d.L}`, 6000));
      else ac.push(K('cdj', 'vol' + d.L, 0, null, 200), djOp(d.i, 'play', null, 'start it on the beat'), K('cdj', 'vol' + d.L, d.track.user ? 0.8 : 0.55, 'fade it in', 5000), K('cdj', 'xf', d.i ? 0.75 : 0.25));
      return ac;
    } },
    'dj crossfade': { fx: { novelty: 0.8, motion: 0.6 }, ok: () => { const m = cdjM(); return m && m.decks.every(d => d.playing && d.track); }, make: () => { const m = E.mods.cdj, to = m.v('xf') < 0.5 ? 1 : 0, a = m.decks[1 - to], b = m.decks[to]; return [K('cdj', 'low' + b.L, 0.15, 'bass cut on the incoming side'), K('cdj', 'xf', 0.5, 'blend', 6000), K('cdj', 'low' + a.L, 0.15, 'bass swap', 300), K('cdj', 'low' + b.L, 0.5, null, 300), K('cdj', 'xf', to ? 0.94 : 0.06, `over to deck ${b.L}`, 5000)]; } },
    'dj take out deck': { fx: { energy: -0.2, novelty: 0.3 }, ok: () => { const m = cdjM(); return m && m.decks.some(d => d.playing && djLoud(m, d) < 0.12) && djPlaying().length; }, make: () => { const m = E.mods.cdj, d = m.decks.find(x => x.playing && djLoud(m, x) < 0.12); return [djOp(d.i, 'stop', null, 'the old track has gone: stop it'), K('cdj', 'low' + d.L, 0.5), K('cdj', 'filt' + d.L, 0.5)]; } },
    'dj echo out': { fx: { energy: -0.6, novelty: 0.7, motion: 0.4 }, ok: () => djPlaying().length && (djPlaying().length > 1 || E.mods.cdj.decks.some(d => !d.track?.user)), make: () => { const d = pick(djPlaying()); return [K('cdj', 'fx' + d.L, 'ECHO', 'echo out'), K('cdj', 'fxb' + d.L, pick(['1/2', '3/4', '1'])), K('cdj', 'fxw' + d.L, 0.55, null, 400), K('cdj', 'vol' + d.L, 0, `deck ${d.L} fades into its echoes`, 3500), djOp(d.i, 'stop', null, 'echoes only'), { do: 'wait', sec: 2 }, K('cdj', 'fxw' + d.L, 0, null, 1500), K('cdj', 'vol' + d.L, 0.8, null, 200)]; } },
    'dj loop roll': { fx: { energy: 0.4, novelty: 0.8, chaos: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), b = pick([0.25, 0.25, 0.125, 0.5]); return [djOp(d.i, 'roll', b, 'a loop roll fill'), { do: 'wait', sec: 60 / E.bpm * pick([2, 4]) }, djOp(d.i, 'unroll', null, 'back in where the track would be')]; } },
    'dj loop': { fx: { energy: -0.1, novelty: 0.5, motion: -0.2 }, ok: () => djPlaying().some(d => !d.loop), make: () => { const d = pick(djPlaying().filter(x => !x.loop)); return [djOp(d.i, 'loop', pick([4, 8, 8, 16]), 'hold this phrase in a loop')]; } },
    'dj release loop': { fx: { energy: 0.3, novelty: 0.4 }, ok: () => djPlaying().some(d => d.loop && !d.roll && d.track.user), make: () => { const d = pick(djPlaying().filter(x => x.loop && !x.roll && x.track.user)); return [djOp(d.i, 'loopoff', null, 'let the track carry on')]; } },
    'dj filter sweep': { fx: { motion: 0.8, novelty: 0.6, bright: -0.2 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), hp = rnd() < 0.5; return [K('cdj', 'filt' + d.L, hp ? 0.78 : 0.2, hp ? 'high-pass sweep up' : 'low-pass sweep down', 3500), { do: 'wait', sec: 1.5 }, K('cdj', 'filt' + d.L, 0.5, 'open again', 2000)]; } },
    'dj bass kill': { fx: { energy: -0.5, novelty: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()); return [K('cdj', 'low' + d.L, 0, 'kill the bass for tension', 200), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'low' + d.L, 0.5, 'bass back on the bar', 150)]; } },
    'dj hot cue': { fx: { novelty: 0.9, chaos: 0.3 }, ok: () => djPlaying().some(d => d.track.cues.filter(c => c != null).length > 1), make: () => { const d = pick(djPlaying()), set = d.track.cues.map((c, i) => c == null ? -1 : i).filter(i => i >= 0); return [djOp(d.i, 'hot', pick(set), 'jump to another part of the track, on the beat')]; } },
    'dj beat fx': { fx: { novelty: 0.8, motion: 0.6 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), fx = pick(['FLANGER', 'PHASER', 'GATE', 'ECHO', 'REVERB', 'LOFI']); return [K('cdj', 'fx' + d.L, fx, `beat ${fx.toLowerCase()} on deck ${d.L}`), K('cdj', 'fxb' + d.L, pick(fx === 'GATE' ? ['1/8', '1/4'] : ['1/2', '1', '2', '4'])), K('cdj', 'fxw' + d.L, fx === 'GATE' ? 0.8 : 0.4, null, 1200), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'fxw' + d.L, 0, null, 1500)]; } },
    'dj backspin': { fx: { energy: -0.4, chaos: 0.8, novelty: 1 }, ok: () => djPlaying().length && (A.prof?.tr?.chaos ?? 0) > 0.3 && rnd() < 0.4, make: () => { const d = pick(djPlaying()); return [djOp(d.i, rnd() < 0.5 ? 'spin' : 'brake', null, 'stop the record'), { do: 'wait', sec: 60 / E.bpm * 4 }, djOp(d.i, 'hot', 0, 'and drop it again from the top'), djOp(d.i, 'start', null, 'play')]; } },
    // the CDJ's modular knobs: speed (tape stop, reverse), sample rate and bits, wow, drive
    'dj tape stop': { fx: { energy: -0.6, novelty: 0.9, chaos: 0.4 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), sp = E.mods.cdj.params['spd' + d.L].n; return [K('cdj', 'spd' + d.L, clamp((1 - 1 / Math.min(4, Math.max(1, E.mods.cdj.v('spr' + d.L)))) / 2), 'tape stop: the Speed knob winds down to a halt', 1400), { do: 'wait', sec: 60 / E.bpm * 2 }, K('cdj', 'spd' + d.L, sp, 'and back up to speed', 500)]; } },
    'dj reverse swell': { fx: { novelty: 1, chaos: 0.6, energy: -0.2 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), sp = E.mods.cdj.params['spd' + d.L].n; return [...(E.mods.cdj.v('spr' + d.L) < 1.6 ? [K('cdj', 'spr' + d.L, 0.66, 'wider Speed range, so it can go backwards')] : []), K('cdj', 'spd' + d.L, 0.02, 'Speed past the stop: the track plays backwards', 900), { do: 'wait', sec: 60 / E.bpm * 4 }, K('cdj', 'spd' + d.L, sp, 'forwards again on the bar', 300)]; } },
    'dj lofi': { fx: { bright: -0.5, novelty: 0.8, chaos: 0.3 }, ok: () => djPlaying().some(d => E.mods.cdj.params['srate' + d.L].n > 0.9), make: () => { const d = pick(djPlaying()); return [K('cdj', 'srate' + d.L, 0.45 + rnd() * 0.15, 'sample rate down: crunchy, dusty', 2000), K('cdj', 'bits' + d.L, 0.45 + rnd() * 0.2, 'fewer bits'), { do: 'wait', sec: 60 / E.bpm * 8 }, K('cdj', 'srate' + d.L, 1, 'full rate again', 1500), K('cdj', 'bits' + d.L, 1)]; } },
    'dj wow': { fx: { novelty: 0.6, motion: 0.5 }, ok: () => djPlaying().length, make: () => { const d = pick(djPlaying()), w = E.mods.cdj.params['wow' + d.L].n; return [K('cdj', 'wow' + d.L, w > 0.2 ? 0 : 0.35 + rnd() * 0.2, w > 0.2 ? 'tape steady again' : 'warped tape: wow and flutter', 1500)]; } },
    'dj drive': { fx: { energy: 0.4, bright: 0.2 }, ok: () => djPlaying().some(d => E.mods.cdj.params['drive' + d.L].n < 0.3), make: () => { const d = pick(djPlaying().filter(x => E.mods.cdj.params['drive' + x.L].n < 0.3)); return [K('cdj', 'drive' + d.L, 0.3 + rnd() * 0.2, 'push the track into saturation', 1200)]; } },
    'dj resample': { fx: { novelty: 0.9, motion: 0.3 }, ok: () => { const m = cdjM(); return m && E.running && m.decks.some(d => !d.rec && (!d.playing || djLoud(m, d) < 0.05) && !d.track?.user); }, make: () => { const m = E.mods.cdj, d = m.decks.find(x => !x.rec && (!x.playing || djLoud(m, x) < 0.05) && !x.track?.user); return [...(d.playing ? [djOp(d.i, 'stop')] : []), djOp(d.i, 'sync', true), djOp(d.i, 'rec', pick([1, 2, 4]), 'sample what the rack plays now onto deck ' + d.L)]; } },
    'add tape loops': { fx: { novelty: 1.1, motion: 0.6 }, ok: () => canAdd() && !E.mods.spools && spoolsSources().length, make: () => {
      A.lastAdd = performance.now(); const s = spoolsSources(), g = A.prof?.genre; return L.spoolsOn(pick(s), { slow: g === 'ambient' || (A.prof?.tr?.calm ?? 0) > 0.5 || rnd() < 0.4 });
    } },
    'loops record': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => E.mods.spools && routed('spools'), make: () => { const n = E.mods.spools.captureAll(); return [{ do: 'say', text: n ? `Recorded ${n} fresh tape loops from what is playing now.` : 'The loops kept their old takes: nothing new on the input.' }]; } },
    'loops drift': { fx: { novelty: 0.6, motion: 0.5 }, ok: () => E.mods.spools && routed('spools'), make: () => { const k = 1 + Math.floor(rnd() * 4); return [K('spools', 'rate' + k, pick(Spools.RATES.filter(r => r !== E.mods.spools.params['rate' + k].choice && r !== '2')), `loop ${k} changes speed`), K('spools', 'len' + k, pick(['3', '5', '6', '7', '12']))]; } },
    'loops thicken': { fx: { energy: 0.2, motion: 0.3 }, ok: () => E.mods.spools && routed('spools') && [5, 6].some(k => E.mods.spools.params['lvl' + k].n < 0.1), make: () => { const k = E.mods.spools.params.lvl5.n < 0.1 ? 5 : 6; return [K('spools', 'lvl' + k, 0.45, `a ${k === 5 ? 'fifth' : 'sixth'} loop joins in`), K('spools', 'rate' + k, pick(['1/2', '-1/2']))]; } },
    'loops thin': { fx: { energy: -0.3 }, ok: () => E.mods.spools && routed('spools') && [1, 2, 3, 4, 5, 6].filter(k => E.mods.spools.params['lvl' + k].n > 0.1).length > 2, make: () => { const on = [1, 2, 3, 4, 5, 6].filter(k => E.mods.spools.params['lvl' + k].n > 0.1); const k = pick(on); return [K('spools', 'lvl' + k, 0, `loop ${k} fades out`)]; } },
    'add matrix mixer': { fx: { novelty: 1.1, motion: 0.3, chaos: 0.3 }, ok: () => canAdd() && !E.mods.lattice && latticeTargets().length >= 2, make: () => {
      A.lastAdd = performance.now(); const t = latticeTargets(), a = pick(t), b = pick(t.filter(x => x !== a));
      return L.latticeOn(a, b, rnd() < 0.25 + (A.prof?.tr?.chaos ?? 0.3) * 0.5);
    } },
    'matrix blend': { fx: { novelty: 0.5, motion: 0.3 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN2'), make: () => [K('lattice', 'x21', 0.5 + rnd() * 0.25, 'a new blend between the two voices'), K('lattice', 'x12', 0.5 + rnd() * 0.25)] },
    'matrix swap': { fx: { novelty: 0.9, energy: 0.1 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN2'), make: () => {
      const sw = E.mods.lattice.params.x11.n < 0.75; // swapped now? put them back
      return sw ? [K('lattice', 'x11', 1, 'the voices go back to their own channels'), K('lattice', 'x22', 1), K('lattice', 'x21', 0.6), K('lattice', 'x12', 0.6)]
        : [K('lattice', 'x21', 0.95, 'the voices trade channels, and each other\'s effects'), K('lattice', 'x12', 0.95), K('lattice', 'x11', 0.58), K('lattice', 'x22', 0.58)];
    } },
    'matrix feedback': { fx: { chaos: 0.5, motion: 0.4, novelty: 0.5 }, ok: () => E.mods.lattice && E.findCable('lattice', 'IN3'), make: () => [nudge('lattice', 'x33', (rnd() - 0.45) * 0.15, 'more or less loop feeding itself', 1500), K('lattice', 'loop', rnd() * 0.8, 'a new loop time, a new feedback pitch')] },
    'add low-pass gate': { fx: { novelty: 1.1, motion: 0.5, energy: -0.1 }, ok: () => canAdd() && !E.mods.lpg && lpgTargets().length, make: () => { A.lastAdd = performance.now(); const t = lpgTargets(); return L.lpgOn(t.includes('reel') ? 'reel' : pick(t)); } },
    'change tape': { fx: { novelty: 0.9 }, ok: () => routed('reel'), make: () => [K('reel', 'tape', pick(Object.keys(Reel.TAPES).filter(t => t !== E.mods.reel.params.tape.choice)), 'swap the tape for another instrument')] },
    'tape wobble': { fx: { novelty: 0.5, chaos: 0.4, motion: 0.3 }, ok: () => routed('reel'), make: () => [nudge('reel', 'wow', rnd() < 0.5 ? 0.15 : -0.15, 'more or less tape wobble', 1500)] },
    'tape chord': { fx: { novelty: 0.6, energy: 0.2 }, ok: () => routed('reel'), make: () => [K('reel', 'chord', pick(Object.keys(Reel.CHORDS).filter(c => c !== E.mods.reel.params.chord.choice)), 'a different chord shape on the tapes')] },
    'gate pluckier': { fx: { energy: 0.3, motion: 0.3 }, ok: () => E.mods.lpg && E.cablesFrom('lpg').length && E.mods.lpg.params.d1.n > 0.2, make: () => [nudge('lpg', 'd1', -0.12, 'shorter, woodier plucks')] },
    'gate ring': { fx: { energy: -0.2, bright: 0.2 }, ok: () => E.mods.lpg && E.cablesFrom('lpg').length && E.mods.lpg.params.d1.n < 0.8, make: () => [nudge('lpg', 'd1', 0.12, 'let the plucks ring longer')] },
    'grain freeze': { fx: { novelty: 1, motion: -0.3 }, ok: () => routed('grains'), make: () => [K('grains', 'freeze', E.mods.grains.frozen ? 'OFF' : 'ON', E.mods.grains.frozen ? 'let the grains follow the music again' : 'freeze the buffer and hold the texture')] },
    'grain shimmer': { fx: { bright: 0.6, novelty: 0.8 }, ok: () => routed('grains'), make: () => [K('grains', 'pitch', pick(['+12', '+7', '+24', '0', '-12']), 'change the grain pitch'), nudge('grains', 'spray', rnd() * 0.3 - 0.1)] },
    'grain smear': { fx: { energy: -0.3, novelty: 0.6, motion: 0.3 }, ok: () => routed('grains'), make: () => [nudge('grains', 'size', 0.15, 'longer grains, smoother wash', 1500), nudge('grains', 'dens', 0.12)] },
    'grain scatter': { fx: { energy: 0.3, chaos: 0.6, motion: 0.6 }, ok: () => routed('grains'), make: () => [nudge('grains', 'size', -0.18, 'short grains, more stutter', 900), nudge('grains', 'spray', 0.2)] },
    'swarm faster': { fx: { motion: 0.8, energy: 0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length && E.mods.swarm.v('sync') < 7, make: () => [nudge('swarm', 'sync', 1 / 7, 'faster movement')] },
    'swarm slower': { fx: { motion: -0.6, energy: -0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length && E.mods.swarm.v('sync') > 1, make: () => [nudge('swarm', 'sync', -1 / 7, 'slower movement')] },
    'swarm deeper': { fx: { motion: 0.6, chaos: 0.3, bright: 0.2 }, ok: () => E.mods.swarm && E.cablesFrom('swarm').length, make: () => [nudge('swarm', 'depth', 0.12, 'more modulation depth')] },
    'marbles lock': { fx: { chaos: -0.8, novelty: -0.2 }, ok: () => E.mods.marbles && E.cablesFrom('marbles').length, make: () => [nudge('marbles', 'deja', 0.2, 'repeat the phrase, it found something good')] },
    'marbles loosen': { fx: { chaos: 0.8, novelty: 0.9 }, ok: () => E.mods.marbles && E.cablesFrom('marbles').length, make: () => [nudge('marbles', 'deja', -0.25, 'let the random line wander'), nudge('marbles', 'spread', rnd() * 0.2 - 0.1)] },
    'euclid shift': { fx: { novelty: 0.8, motion: 0.4 }, ok: () => E.mods.work && E.cablesFrom('work').length, make: () => [K('work', 'shift', String(Math.floor(rnd() * 16)), 'rotate the euclidean hits'), K('work', 'e8', String(pick([3, 5, 7, 9, 11])))] },
    'envelope snap': { fx: { energy: 0.4, bright: 0.3 }, ok: () => E.mods.contour && E.cablesFrom('contour').length && E.mods.contour.params.f1.n > 0.35, make: () => [nudge('contour', 'f1', -0.08, 'shorter, punchier envelope')] },
    'envelope bloom': { fx: { energy: -0.2, bright: 0.2 }, ok: () => E.mods.contour && E.cablesFrom('contour').length && E.mods.contour.params.f1.n < 0.75, make: () => [nudge('contour', 'f1', 0.08, 'longer envelope tail')] },
    'delay throw': { fx: { novelty: 0.7, motion: 0.4 }, ok: () => true, make: () => [K('mixer', 'dfb', 0.7 + rnd() * 0.15, 'dub delay throw', 700), { do: 'wait', sec: 2 }, K('mixer', 'dfb', 0.35, null, 1200)] },
    'reverb wash': { fx: { energy: -0.3, bright: -0.2, novelty: 0.4 }, ok: () => true, make: () => [nudge('mixer', 'verb', 0.2, 'open up the space', 2000)] },
    'dry up': { fx: { energy: 0.2, bright: 0.1 }, ok: () => E.mods.mixer.v('verb') > 0.25, make: () => [nudge('mixer', 'verb', -0.2, 'tighten the space')] },
    // ----- effects and modulation -----
    'add modulation': { fx: { novelty: 1.2, motion: 1.2 }, ok: () => canAdd() && modTargets().length >= 2 && modsIn('Orbit').length + modsIn('Performer').length + modsIn('Attractor').length < 3, make: () => { A.lastAdd = performance.now(); return L.modPack(A.prof); } },
    'add effect': { fx: { novelty: 1.2, energy: 0.2 }, ok: () => canAdd() && E.order.filter(isFx).length < 6, make: () => { A.lastAdd = performance.now(); return L.fxPack(A.prof, 1); } },
    'add macro': { fx: { novelty: 0.9, motion: 0.6, energy: 0.3 }, ok: () => canAdd() && !modsIn('Macros').length && modTargets().length >= 2, make: () => { A.lastAdd = performance.now(); return L.macroPack(); } },
    'mod deeper': { fx: { motion: 1, energy: 0.3, chaos: 0.3 }, ok: () => modCables().some(c => Math.abs(E.mods[c.to.mod].params[c.to.port.slice(1)].modDepth) < 0.5), make: () => { const c = pick(modCables()), k = c.to.port.slice(1), d = E.mods[c.to.mod].params[k].modDepth; return [{ do: 'moddepth', mod: c.to.mod, key: k, depth: safeDepth(c.to.mod, k, d * (1.6 + rnd() * 0.6) || 0.3), why: 'push the movement harder' }]; } },
    'mod subtler': { fx: { motion: -0.8, energy: -0.2 }, ok: () => modCables().some(c => Math.abs(E.mods[c.to.mod].params[c.to.port.slice(1)].modDepth) > 0.08), make: () => { const c = pick(modCables()), k = c.to.port.slice(1); return [{ do: 'moddepth', mod: c.to.mod, key: k, depth: E.mods[c.to.mod].params[k].modDepth * 0.45, why: 'pull the movement back to a hint' }]; } },
    'lfo variation': { fx: { novelty: 0.8, motion: 0.7 }, ok: () => modsIn('Orbit').length || modsIn('Performer').length || modsIn('Attractor').length, make: () => modVariation(rnd() < 0.5) },
    'retarget modulation': { fx: { novelty: 0.9, motion: 0.5 }, ok: () => modCables().length && modTargets().length, make: () => { const c = pick(modCables()), [m, k, a, b] = pick(modTargets()); return [{ do: 'unmod', mod: c.to.mod, key: c.to.port.slice(1), why: 'that movement has had its turn' }, { do: 'mod', from: `${c.from.mod}.${c.from.port}`, to: `${m}.${k}`, depth: safeDepth(m, k, rnd() < 0.5 ? a : b), why: 'move something else instead' }]; } },
    'macro sweep': { fx: { energy: 0.7, motion: 1, novelty: 0.6 }, ok: () => modsIn('Macros').length, make: () => { const id = pick(modsIn('Macros')); return [K(id, 'm1', 0.85, 'open everything on macro 1', 3500), { do: 'wait', sec: 3 }, K(id, 'm1', 0.05, null, 4000)]; } },
    'stutter fill': { fx: { energy: 0.5, novelty: 0.9, chaos: 0.6 }, ok: () => E.running && modsInFx('Stutter').length, make: () => [{ do: 'fire', mod: pick(modsInFx('Stutter')), type: pick(['REPEAT', 'REVERSE', 'STOP', 'SPIN']), why: 'a glitch fill' }] },
    'echo throw': { fx: { novelty: 0.7, motion: 0.5 }, ok: () => modsInFx('Echoes').length, make: () => { const id = pick(modsInFx('Echoes')), f = E.mods[id].params.fb.n; return [K(id, 'fb', 0.88, 'dub throw: let the echoes run', 800), K(id, 'mix', Math.max(E.mods[id].params.mix.n, 0.5)), { do: 'wait', sec: 2.5 }, K(id, 'fb', f, 'and reel them back in', 1500)]; } },
    'space freeze': { fx: { novelty: 0.9, energy: -0.2 }, ok: () => modsInFx('Horizon').length || modsInFx('Halls').length, make: () => { const h = modsInFx('Horizon'); if (h.length) { const id = pick(h); return [K(id, 'freeze', 'ON', 'freeze the cloud and hold it'), { do: 'wait', sec: 4 }, K(id, 'freeze', 'OFF', 'let it go')]; } const id = pick(modsInFx('Halls')); return [K(id, 'shim', 0.55, 'shimmer swell', 2500), { do: 'wait', sec: 3 }, K(id, 'shim', 0.05, null, 3000)]; } },
    'crush moment': { fx: { energy: 0.4, chaos: 0.6, novelty: 0.7 }, ok: () => modsInFx('Heat').length, make: () => { const id = pick(modsInFx('Heat')), r = E.mods[id].params.rate.n; return [K(id, 'rate', 0.35 + rnd() * 0.2, 'crush it down for a moment', 1200), { do: 'wait', sec: 2 }, K(id, 'rate', r, null, 1500)]; } },
    'spiral shift': { fx: { novelty: 1, chaos: 0.7 }, ok: () => modsInFx('Bode').length, make: () => { const id = pick(modsInFx('Bode')); return [K(id, 'fb', 0.7 + rnd() * 0.2, 'let the spiral climb', 1500), K(id, 'mix', 0.5), { do: 'wait', sec: 3 }, K(id, 'fb', 0.25, null, 2000)]; } },
    'master up': { fx: { energy: 0.4, loud: 1 }, ok: () => E.mods.mixer.v('master') < 0.95, make: () => [nudge('mixer', 'master', 0.08, 'needs to be louder')] },
    'master down': { fx: { energy: -0.4, loud: -1 }, ok: () => E.mods.mixer.v('master') > 0.4, make: () => [nudge('mixer', 'master', -0.08, 'too hot, back off')] }
  };

  function score(name, mv, want) {
    const fx = mv.fx, q = A.q[name]?.v || 0, p = A.prof;
    let s = (fx.energy || 0) * want.energy * 2.4 + (fx.bright || 0) * want.bright * 2 + (fx.loud || 0) * want.loud * 1.6;
    s += (fx.chaos || 0) * (p.tr.chaos - 0.35) * 0.9 + (fx.novelty || 0) * want.bored + (fx.motion || 0) * (p.tr.chaos * 0.3 + want.energy * 0.6);
    s += q * 0.9 + rnd() * (0.35 + p.tr.chaos * 0.4);
    if (name === A.lastMove) s -= 0.6;
    return s;
  }
  function errNow() { return Math.abs(target.energy - ears.energy) * 1.2 + Math.abs(target.bright - ears.bright) + Math.max(0, ears.rms - target.loud - 4) / 10 + (ears.rms < -55 && E.running ? 1 : 0); }

  async function shapeOnce(reason) {
    // modulation keeps the parts moving: every so often vary it, big when the energy is high, small when it is low
    const gap = (30000 - A.prof.tr.chaos * 12000 - A.prof.tr.aggression * 6000) * (0.8 + rnd() * 0.4);
    if (performance.now() - (A.lastModVar || 0) > gap) {
      A.lastModVar = performance.now();
      const drama = target.energy > 0.62 || rnd() < A.prof.tr.chaos * 0.4;
      let acts = modVariation(drama);
      if (!acts.length && modTargets().length >= 2 && E.order.length <= 28 && rnd() < 0.7) acts = L.modPack(A.prof);
      if (acts.length) { A.log('ear', `time for movement: a ${drama ? 'dramatic' : 'subtle'} modulation change`); A.curMove = drama ? 'lfo variation' : 'mod subtler'; await runAll(acts); return; }
    }
    const want = { energy: target.energy - ears.energy, bright: target.bright - ears.bright, loud: (target.loud - ears.rms) / 12, bored: Math.min(1.2, (performance.now() - (A.lastNovel || 0)) / 40000) };
    const cands = Object.entries(MOVES).filter(([name, mv]) => { if (A.blocked.has(name)) return false; try { return mv.ok(); } catch (e) { return false; } });
    if (!cands.length) return;
    cands.sort((a, b) => score(b[0], b[1], want) - score(a[0], a[1], want));
    const [name, mv] = cands[0];
    const e0 = errNow();
    A.log('ear', `hears energy ${Math.round(ears.energy * 100)}% (want ${Math.round(target.energy * 100)}), brightness ${Math.round(ears.cent)}Hz → chooses <b>${name}</b>${reason ? ' · ' + esc(reason) : ''}`);
    A.think(A.stateName || 'Performing', `Energy ${Math.round(ears.energy * 100)}% vs target ${Math.round(target.energy * 100)}%. Brightness ${Math.round(ears.bright * 100)}% vs ${Math.round(target.bright * 100)}%. Trying "${name}".`);
    A.curMove = name;
    await runAll(mv.make());
    if (mv.fx.novelty) A.lastNovel = performance.now();
    A.lastMove = name; (A.movesSince = A.movesSince || []).push(name);
    await UI.sleep(2600);
    if (A.abort) return;
    const e1 = errNow();
    const r = clamp((e0 - e1) * 2 + (mv.fx.novelty ? 0.1 * A.prof.tr.chaos : 0) - (ears.clip ? 0.3 : 0), -1, 1);
    const q = A.q[name] || { v: 0, n: 0 }; q.v += 0.25 * (r - q.v); q.n++; A.q[name] = q; saveQ(); drawSkills();
    A.log('learn', `learned: "${name}" scored ${r >= 0 ? '+' : ''}${r.toFixed(2)} → value ${q.v.toFixed(2)}`);
  }

  // ======================= SECTIONS / TIMELINE =======================
  const ARC = [['Intro', 0.08, 0.3], ['Build', 0.14, 0.55], ['Drop', 0.2, 0.9], ['Break', 0.12, 0.35], ['Build', 0.1, 0.7], ['Peak', 0.22, 1], ['Outro', 0.14, 0.25]];
  function drawTimeline() {
    const el = $('#timeline'); el.innerHTML = '';
    if (!A.sections) { el.innerHTML = '<div class="sec">No performance running</div>'; return; }
    A.sections.forEach(s => { const d = document.createElement('div'); d.className = 'sec'; d.style.flex = s.frac; d.innerHTML = `${esc(s.name)}<i style="height:${Math.round(s.energy * 100)}%"></i>`; el.append(d); });
    const hd = document.createElement('div'); hd.className = 'head'; hd.id = 'tlhead'; el.append(hd);
    $('#tlend').textContent = fmtT((A.endT - A.startT) / 1000);
  }
  setInterval(() => {
    if (!A.sections || !A.startT) return;
    const now = performance.now(), f = clamp((now - A.startT) / (A.endT - A.startT));
    const hd = $('#tlhead'); if (hd) hd.style.left = `calc(${(f * 100).toFixed(2)}% - 1px)`;
    $('#tlnow').textContent = fmtT((now - A.startT) / 1000);
    const cur = A.sections.find(s => f >= s.start && f < s.start + s.frac) || A.sections[A.sections.length - 1];
    $('#tlsec').textContent = cur.name;
    [...$('#timeline').querySelectorAll('.sec')].forEach((d, i) => d.classList.toggle('now', A.sections[i] === cur));
  }, 250);

  // how each kind of section sets the logic: sparse and spacious for intros and breaks, syncopated for verses, busy for drops
  // tm/mask/rc: the Timing module's mode, step mask and ratchet count; n: Count's phrase length in bars
  const LOGIC_ROLE = {
    intro: { fn: 'AND', thr: 0.9, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x...', n: '4' }, verse: { fn: 'ONEHOT', thr: 0.4, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x.xx.x..', n: '4' },
    pre: { fn: 'XOR', thr: 0.15, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xx.x', n: '2' }, build: { fn: 'XOR', thr: 0.1, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxx', n: '8' },
    chorus: { fn: 'OR', thr: 0, w: 0.4, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxx', n: '2' }, drop: { fn: 'OR', thr: -0.2, w: 0.45, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xxxxxxxxxxxx.x.x', n: '2' },
    post: { fn: 'XOR', thr: 0.1, w: 0.3, inv: 'OFF', snap: '1/16', tm: 'MASK', mask: 'xx.x', n: '4' }, peak: { fn: 'OR', thr: -0.25, w: 0.5, inv: 'OFF', snap: '1/16', tm: 'RATCHET', rc: '2', n: '2' },
    solo: { fn: 'XOR', thr: 0.2, w: 0.35, inv: 'ON', snap: '1/16', tm: 'MASK', mask: 'x..x..x.', n: '4' }, bridge: { fn: 'ONEHOT', thr: 0.5, w: 0.55, inv: 'ON', snap: '1/8', tm: 'MASK', mask: '.x.x', n: '8' },
    break: { fn: 'AND', thr: 0.95, w: 0.6, inv: 'ON', snap: '1/8', tm: 'MASK', mask: 'x.......', n: '8' }, outro: { fn: 'AND', thr: 0.9, w: 0, inv: 'OFF', snap: '1/8', tm: 'MASK', mask: 'x...', n: '8' }
  };
  A.LOGIC_ROLE = LOGIC_ROLE;
  const logicMods = k => E.order.filter(id => E.mods[id].kind === k && E.cablesFrom(id).length);
  // knob turns that put every patched logic module into a section's setting
  function logicShift(role, why) {
    const R = LOGIC_ROLE[role] || LOGIC_ROLE.verse, acts = [], tag = why ? ` (${why})` : '';
    const set = (id, k, v, w) => { const p = E.mods[id].params[k], n = typeof v === 'string' ? p.normOf(v) : v; if (n != null && Math.abs(n - p.n) > 1e-3) acts.push(K(id, k, v, w + tag)); };
    for (const id of logicMods('Logic')) set(id, 'fn', R.fn, { AND: 'AND: only where the rhythms agree, sparse', OR: 'OR: every hit of both, busy', XOR: 'XOR: only where they disagree, syncopated', ONEHOT: 'ONEHOT: where exactly one is on' }[R.fn]);
    for (const id of logicMods('Compare')) { set(id, 'thr', (R.thr + 1) / 2, R.thr > 0.7 ? 'line raised high: hardly any crossings' : R.thr < 0 ? 'line lowered: long switch-ons' : 'line in the middle'); set(id, 'snap', R.snap, 'snap to ' + R.snap); }
    for (const id of logicMods('Edge')) { set(id, 'width', R.w, R.w ? 'longer gates from the edges' : 'short triggers'); set(id, 'inv', R.inv, R.inv === 'ON' ? 'flip it: the gaps become the hits' : 'edges the right way up'); }
    for (const id of logicMods('Timing')) { set(id, 'mode', R.tm, R.tm === 'RATCHET' ? 'ratchet: every hit becomes a roll' : 'a step mask on the logic rhythm'); if (R.mask) set(id, 'mask', R.mask, `mask ${R.mask}`); if (R.rc) set(id, 'count', R.rc, `${R.rc} hits per step`); }
    for (const id of logicMods('Count')) set(id, 'n', R.n, `${R.n}-bar phrases`);
    if (acts.length) acts.unshift({ do: 'say', text: `Logic for the ${role}: ${R.fn}${logicMods('Timing').length ? `, Timing ${R.tm === 'RATCHET' ? 'ratchets' : 'mask ' + R.mask}` : ''}${logicMods('Compare').length ? `, comparator line at ${R.thr.toFixed(2)}` : ''}${logicMods('Edge').length && R.inv === 'ON' ? ', edges inverted' : ''}.` });
    return acts;
  }
  A.logicShift = logicShift;
  // the SC-808 per section: which rows play (SC808.ROLE_ROWS) and pattern B for the big sections, as visible hand moves
  const BIG808 = new Set(['chorus', 'drop', 'peak', 'build']);
  function sc808Shift(role, why) {
    const m = E.mods.sc808; if (!m || !routed('sc808')) return [];
    const want = new Set(SC808.ROLE_ROWS[role] || SC808.ROLE_ROWS.verse), acts = [], tag = why ? ` (${why})` : '';
    m.INST.forEach((ins, r) => { if (!m.pats[m.cur][r].some(Boolean) && !m.pats[1][r].some(Boolean)) return; const mute = !want.has(ins); if (m.mute[r] !== mute) acts.push({ do: 'mute', mod: 'sc808', inst: ins, on: mute, why: (mute ? `808 ${m.NAMES[ins]} rests in the ${role}` : `808 ${m.NAMES[ins]} in for the ${role}`) + tag }); });
    const slot = BIG808.has(role) && m.hasNotes(1) ? 1 : 0;
    if (!m.songOn && m.cur !== slot && m.next !== slot) acts.push({ do: 'select', mod: 'sc808', pat: 'AB'[slot], why: slot ? 'the busier 808 pattern for the big section' : 'back to the main 808 groove' });
    if (acts.length) acts.unshift({ do: 'say', text: `SC-808 for the ${role}: ${[...want].filter(ins => m.INST.includes(ins)).length === m.INST.length ? 'everything plays' : [...want].join(' ')}.` });
    return acts;
  }
  A.sc808Shift = sc808Shift;
  const secPat = (L, why) => activeSeqs().filter(id => !E.mods[id].songOn && E.mods[id].hasNotes('ABCDEFGH'.indexOf(L))).map(id => ({ do: 'select', mod: id, pat: L, why }));
  // every move that adds and routes a new sound also gives it an effect (directive 1B)
  for (const mv of Object.values(MOVES)) { const mk = mv.make; mv.make = (...a) => withFx(mk(...a)); }
  const SECTION_MOVES = {
    intro: () => [...secPat('C', 'intro pattern'), { do: 'mute', inst: 'BD', on: true, why: 'start without the kick' }, { do: 'mute', inst: 'SD', on: true }, { do: 'mute', inst: 'CP', on: true }, ...voiceCut().map(([m, k]) => K(m, k, 0.15, 'start dark', 2500))],
    build: () => [...secPat('A', 'build pattern'), { do: 'mute', inst: 'CH', on: false }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...voiceCut().slice(0, 1).map(([m, k]) => nudge(m, k, 0.2, 'rising filter for the build', 6000))],
    drop: () => [...(routed('grains') ? [K('grains', 'freeze', 'OFF', 'unfreeze for the drop')] : []), ...(E.mods.swarm ? [K('swarm', 'depth', 0.55, 'more movement for the drop')] : []), ...secPat('B', 'drop pattern'), { do: 'mute', inst: 'BD', on: false, why: 'here comes the drop' }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...voiceCut().map(([m, k]) => nudge(m, k, 0.25, 'open up', 900)), K('mixer', 'master', 0.85)],
    break: () => [...secPat('C', 'break pattern'), { do: 'mute', inst: 'BD', on: true, why: 'breakdown' }, nudge('mixer', 'verb', 0.25, 'wash it out', 2500), ...(routed('grains') ? [K('grains', 'freeze', 'ON', 'freeze the texture for the break')] : [])],
    peak: () => [...secPat('B', 'peak pattern'), { do: 'mute', inst: 'BD', on: false }, { do: 'mute', inst: 'SD', on: false }, { do: 'mute', inst: 'CP', on: false }, ...(routed('acid') ? [nudge('acid', 'drive', 0.2, 'peak-time grit')] : []), ...(routed('titan') ? [nudge('titan', 'drive', 0.2)] : []), K('mixer', 'verb', 0.3)],
    outro: () => [...secPat('C', 'outro pattern'), { do: 'mute', inst: 'SD', on: true }, { do: 'mute', inst: 'CP', on: true }, ...voiceCut().map(([m, k]) => nudge(m, k, -0.25, 'wind it down', 5000))]
  };

  // ======================= CLAUDE PLANNER =======================
  function catalog() {
    const out = [];
    for (const id of E.order) {
      const m = E.mods[id];
      const knobs = m.paramOrder.map(k => { const p = m.params[k]; return p.steps ? `${k}[${p.steps.join('|')}]` : `${k}(0..1, now ${p.n.toFixed(2)} = ${p.display()})`; });
      out.push(`- ${id} "${m.name}" (${m.sub}). inputs: ${Object.entries(m.ins).map(([n, d]) => `${n}:${d.jt}`).join(', ') || 'none'}. outputs: ${Object.entries(m.outs).map(([n, d]) => `${n}:${d.jt}`).join(', ')}. knobs: ${knobs.join(', ')}`);
    }
    return out.join('\n');
  }
  async function askClaude(p) {
    const sample = A.claude; if (!sample) return null;
    const cables = E.cables.map(c => `${c.from.mod}.${c.from.port} -> ${c.to.mod}.${c.to.port}`).join('; ') || 'none';
    const prompt = `You are the brain of an AI performer playing a browser modular synthesizer. Plan what to patch and turn.

PERSONALITY: ${p.persona}
TASK: ${p.task}
MODE: ${p.mode}${p.dur ? ` for ${Math.round(p.dur / 60)} minutes` : ''}

MODULES (id "name": ports with types audio|cv|ev; ev = clock/gate/note events and only connects ev->ev; audio and cv connect to each other):
${catalog()}

CURRENT CABLES: ${cables}
Mixer channel convention: acid IN1, drums IN2, titan IN3, lead IN4, chip IN5, bodies IN6, vcfq/fold chain IN7, geiger IN8. mixer.OUT must reach monitor.IN to be heard.
Sequencer notes are scale degrees (0 = root, 7 = octave in a 7-note scale), null = rest. Drum patterns are 16 chars: x hit, X accent, . rest. Instruments: BD SD CP CH OH LT HT RS CB CY.

ACTIONS (JSON objects):
{"do":"patch","from":"mod.PORT","to":"mod.PORT","why":"..."}
{"do":"unpatch","to":"mod.PORT"}
{"do":"knob","mod":"id","key":"knob","to":0.0-1.0 or a step label,"ms":optional turn time,"why":"..."}
{"do":"steps","mod":"seq1|seq2","notes":[16 items],"accents":[step indexes],"slides":[step indexes]}
{"do":"drums","inst":"BD","pattern":"x...x...x...x..."}
{"do":"mute","inst":"BD","on":true}
{"do":"route","mod":"id","level":0-1,"send":0-1}  (patches mod.OUT to its mixer channel)
{"do":"transport","run":true}
{"do":"pattern","mod":"seqId","pat":"A".."H","notes":[16],"accents":[],"slides":[],"probs":[16 values 0-1],"ratchets":[16 values 1-4]}  (each sequencer holds 8 patterns)
{"do":"copy","mod":"seqId","from":"A","to":"B"}
{"do":"select","mod":"seqId","pat":"B"}  (switches when the current pattern ends)
{"do":"song","mod":"seqId","chain":[["A",4],["B",2],["C",1]],"on":true}  (song mode chains patterns with repeat counts)
{"do":"add","type":"<module type>","id":"newId","model":"for Analog: ${Mods.MODELS.join('|')}"}  (adds a new module to the rack; choose an unused id, then patch it)
{"do":"remove","mod":"id"}
{"do":"insert","type":"Heat","into":"titan","set":{"model":"FUZZ","drive":0.5,"mix":0.8}}  (adds an effect after a module's output and before wherever it went; works on "drums" and on "mixer" for the whole mix)
{"do":"mod","from":"orbit2.O1","to":"titan.p1","depth":-1..1}  (drops a modulation cable from any CV output onto ANY continuous knob, Massive-style; depth is in knob units)
{"do":"moddepth","mod":"titan","key":"p1","depth":0.4}  {"do":"unmod","mod":"titan","key":"p1"}
{"do":"performer","mod":"perf2","lane":1,"preset":"WOB8"}  (${Object.keys(LFO.PRESETS).join(' ')})
{"do":"build","mod":"macro2","bars":8}  (Macros RISE ramps over the bars from the next bar, DROP fires when it lands)
{"do":"fire","mod":"stut2","type":"REPEAT|REVERSE|STOP|SPIN"}  (a glitch right now)
{"do":"say","text":"short first-person narration of your intent"}

ADDABLE MODULE TYPES: ${Object.entries(Mods.TYPES).map(([k, t]) => `${k} (${t.label}${t.desc ? ': ' + t.desc : ''}, ids like ${t.prefix}3)`).join('; ')}. CV outputs swing about -1..1 (Contour 0..1); a voice CUT input moves the cutoff 2 octaves per unit. Modulation modules (Contour, Swarm, Toolbox) make complex patches: patch their outputs into CUT, FOLD, CV, POS and similar inputs. Workout and Marbles outputs are events (ev) for TRIG/CLK/NOTE inputs. Logic modules: Logic combines two or three event streams (AND, OR, XOR, ONEHOT; OUT on, INV off) and is the way to merge two trigger sources into one input or to make a new rhythm out of two; Edge gives RISE/FALL/BOTH triggers from gates and notes; Compare turns a CV (an LFO, attractor or Follower ENV) into UP/DOWN triggers and 0/1 GT/LT/WIN signals. Their GATE outputs are 0/1 control signals you can drop on knobs. ALWAYS USE THE LOGIC MODULES, in every design and every song: (1) add a Logic and patch two rhythms into it (for example the drums' current TRIG source or a sequencer GATE into A, clock.BEAT or another sequencer GATE into B; unpatch drums.TRIG first if something already plays it), then logic.OUT into drums.TRIG with "pass" LAST; (2) add an Edge on the bass sequencer's NOTE and patch edge.FALL into logic.C so the note-offs shape the rhythm too; (3) add a Compare watching a slow Orbit or Attractor output (cmp.A), patch cmp.UP to a trigger input (prime.NEXT, a Stutter TRIG, grains.TRIG or slope.TRIG) and drop cmp.GT on a knob with "mod" as a 0/1 switch. Then use them to build the song's structure: every section's actions must turn at least one logic knob: Logic fn AND for intros, breaks and outros (sparse), ONEHOT or XOR for verses (syncopated), OR for choruses and drops (busy); raise Compare thr (0.9-0.97 normalized) for quiet sections and lower it (0.4-0.5) for big ones; Edge width 0 for verses, 0.3-0.6 for choruses, inv ON for breaks and bridges. ALSO ALWAYS USE THE PHASE 2 LOGIC: (4) a Timing between logic.OUT and drums.TRIG (logic.OUT -> timing.IN, clock.CLK -> timing.CLK, timing.OUT -> drums.TRIG, mode MASK), whose "mask" each section changes (x... for intros and outros, x.xx.x.. for verses, xxxx for choruses, x....... for breaks) and which goes to mode RATCHET with count 3 or 4 for fills and peaks; (5) a Count on clock.BAR (n 4) whose STEP is dropped on a knob with "mod" (a stepped rise across each phrase) and whose DIV goes to timing.RST; set n per section (8 for builds and breaks, 2 for choruses); (6) a Flip with mode1 TOGGLE on clock.BAR and CLK2 from count.DIV, its L1 and L2 dropped on knobs with "mod" so parts alternate every bar and every phrase. Effects (Halls, Echoes, Ensemble, Phaser, Heat, Bode, Sympathy, Vowel, Pump, Stutter, Prism, Cassette, Horizon, Twin) go in with "insert". Modulation sources (Orbit, Performer, Attractor, Macros, Follower, Swarm, Contour) should be used OFTEN: drop their outputs onto synth, filter and effect knobs with "mod", subtle depths (0.05-0.2) for verses, dramatic ones (0.3-0.6) for drops and choruses. USE THE SC-808 (type SC808, id sc808) in most designs for congas, toms and rimshot under the main drums: patch clock.CLK to sc808.CLK, write its rows with {"do":"drumbank","mod":"sc808","rows":{"LC":"x.....x...","HC":"..x..."}} or {"do":"drums","mod":"sc808","inst":"MT","pattern":"..."}, route it at about 0.5, patch other rhythms (a sequencer GATE, prime.T1-T4, geiger.TRIG, logic or timing OUT) into its per-drum trigger inputs (sc808.LC, sc808.MT, sc808.RS and so on), and change it per section with {"do":"mute","mod":"sc808","inst":"HC","on":true}. Do not use the cowbell (CB) or bells more than rarely, and keep high repeating sounds low in the mix. Vary the instruments: do not default to the Bodies bell. You may add as many as the music needs (rack limit 32 modules). A new voice needs a sequencer (or ent/geiger) feeding its NOTE input and a "route" to be heard; "route" finds a free mixer channel and adds a mixer when all are taken.

Reply with JSON only:
{"summary":"one sentence","targets":{"energy":0-1,"brightness":0-1},
 "design":[30-70 actions that build the patch from the current state, starting with a say, ending with transport run true],
 "sections":${p.mode === 'perform' ? '[5-9 sections, each {"name":"...","fraction":share of the set,"energy":0-1,"actions":[3-10 actions fired when the section starts]}]' : '[]'}}
${Theory.PRIMER}
${Genres.primer(p.genre)}
${A.songForm ? 'A song engine will arrange the song form after your design (verse, build, chorus and so on), so design the sound and the main patterns; leave "sections" empty.\n' : ''}Build complex, layered patches: add extra sequencers and voices when they serve the music, give sequencers several patterns and a song. Make it musical and true to the personality. Be spontaneous with melodies: invent fresh motifs instead of stock riffs, vary rhythm (syncopation, rests, odd groupings, call and response), use leaps as well as steps, develop ideas across patterns (invert, transpose, answer, displace), and pick an unexpected key or mode when it suits. Random seed for this plan: ${Math.floor(rnd() * 1e6)}. Use the modules the task and personality call for.`;
    A.think('Asking Claude', 'Claude is composing a plan for the patch and the set. This can take up to a minute.');
    A.log('sys', 'sent the brief, module catalog and current patch to Claude');
    let chars = 0;
    try {
      const plan = await sample.json(prompt, { modelTier: 'default', onText: ({ text }) => { if (text.length - chars > 200) { chars = text.length; A.think('Claude is writing', `Plan so far: ${chars} characters…`); } } });
      if (!plan || !Array.isArray(plan.design)) throw new Error('plan had no design list');
      A.log('sys', `Claude's plan: ${esc(plan.summary || '')} (${plan.design.length} design actions, ${(plan.sections || []).length} sections)`);
      return plan;
    } catch (e) {
      A.log('err', `Claude planning unavailable (${esc(e.code || e.message)}), using the built-in brain`);
      return null;
    }
  }

  // ======================= MAIN ENTRY =======================
  // ======================= ACCOMPANY =======================
  // "Accompany my guitar", "play along with the deck": Duet listens (an audio interface, or a deck in the patch),
  // a band in the brief's genre is built in the player's key, and then the band follows the player: tempo, key,
  // chords and the learned progression come from Duet; the AI reacts with the moves its toggles allow.
  async function accompany(p) {
    Song.stop(); A.songForm = null;
    if (A.wipe) { A.wipe(false, new Set(['Duet', 'CDJ'])); A.log('sys', 'cleared the rack (your Duet and decks stay): starting from scratch'); }
    A.startT = performance.now(); A.endT = A.startT + (p.dur || 3600) * 1000; A.sections = null; drawTimeline();
    A.stateName = 'Getting ready to play with you';
    A.log('sys', `<b>${esc(p.task)}</b> — as: ${esc(p.persona)}`);
    A.log('sys', `interpreted as <b>accompaniment</b>: a ${esc(Genres.get(p.genre)?.label || p.genre)} band follows ${p.fromDeck ? 'the deck' : 'you'} (listening for ${p.listen.toLowerCase()})`);
    A.think(A.stateName, 'First an ear: Duet listens to what you play and tells the band your tempo, key and chords.');
    target.bright = clamp(Genres.get(p.genre)?.bright ?? 0.55) - p.tr.dark * 0.5; target.energy = 0.5; target.loud = -16 + p.tr.aggression * 5;
    if (!E.findCable('monitor', 'IN')) await run(P('mixer.OUT', 'monitor.IN', 'connect the mixer to the speakers'));
    let d = duetId();
    if (!d) { await run({ do: 'add', type: 'Duet', id: 'duet', why: 'an ear for what you play' }); d = duetId(); }
    if (!d || A.abort) return;
    const D = E.mods[d]; Duet.setAiDriven(true); Duet.band = null;
    // where the music comes from
    if (p.fromDeck && Mods.TYPES.CDJ) {
      let c = E.order.find(id => E.mods[id]?.kind === 'CDJ');
      if (!c) { if (L.cdjOn) await runAll(L.cdjOn()); else await run({ do: 'add', type: 'CDJ', id: 'cdj', why: 'decks for the track the band plays along with' }); c = E.order.find(id => E.mods[id]?.kind === 'CDJ'); }
      if (c) {
        const cm = E.mods[c], dk = cm.decks?.find(x => x.track);
        if (dk && !cm.decks.some(x => x.playing)) await run({ do: 'cdj', mod: c, deck: dk.i, op: 'play', why: 'start the track' });
        if (!E.cables.some(x => x.from.mod === c && x.to.mod === d)) await run(P(`${c}.OUT`, `${d}.IN`, 'Duet listens to the decks'));
        if (!routed(c)) await run({ do: 'route', mod: c, level: 0.7, send: 0.05, why: 'the decks into the mix' });
        if (!dk) A.think(A.stateName, 'Load a track onto a deck (drop a file on it) and press play: the band follows it.');
      }
      await run(K(d, 'src', 'PATCH', 'listen to the patch, not the interface')); await run(K(d, 'kind', 'TRACK', 'a full track: the kick carries the tempo'));
    } else {
      await run(K(d, 'src', D.micState === 'on' && D.params.src.choice !== 'PATCH' ? D.params.src.choice : 'INTERFACE', 'listen to your audio interface'));
      await run(K(d, 'kind', p.listen, p.listen === 'GUITAR' ? 'tuned for strums and picking' : p.listen === 'SYNTH' ? 'tuned for synth lines and pads' : p.listen === 'TRACK' ? 'tuned for a full mix' : 'works it out from what comes in'));
      if (D.micState !== 'on') {
        A.think(A.stateName, 'Asking the browser for your audio interface. Allow the microphone if it asks.');
        if (!(await D.connectInterface())) A.think('No audio input yet', `${D.micErr}. Press Connect on Duet when you are ready, or patch a source into its IN.`);
      }
      if (/hear (me|myself)|monitor|through the (rack|effects)|thru/i.test(p.task)) await run({ do: 'route', mod: d, port: 'THRU', level: 0.55, send: 0.2, why: 'your instrument through the rack' }, 0), await run(K(d, 'thru', 0.8));
    }
    // how the band reacts: everything on unless the brief says otherwise
    const no = re => new RegExp(`(no|don'?t|do not|without|never)\\s+(\\w+\\s+){0,3}(${re})`, 'i').test(p.task);
    const TG = [['sync', 'tempo|bpm|speed', 'the clock follows your tempo'], ['fkey', 'key', 'the band moves into your key'], ['chords', 'chords?|progression|harmon', 'the chords follow yours'],
      ['groove', 'groove|rhythm|strum', 'drums and bass lock to your strumming'], ['dyn', 'dynamic|energy|volume', 'play harder and the band digs in'], ['space', 'space|answer|call|solo', 'the lead leaves room and answers your gaps']];
    const deckLeads = p.fromDeck && E.order.some(id => E.mods[id]?.kind === 'CDJ' && E.mods[id].params.clock?.choice === 'LEAD');
    for (const [k, re, why] of TG) { if (A.abort) return; if (k === 'sync' && deckLeads) { await run(K(d, k, 'OFF', 'the deck already leads the clock')); continue; } await run(K(d, k, no(re) ? 'OFF' : 'ON', no(re) ? 'as asked' : why)); }
    const startMode = no('wait|start') || p.fromDeck ? 'OFF' : /lock|count|wait for (the )?(tempo|beat)/i.test(p.task) ? 'LOCKED' : '1ST NOTE';
    // the band: the genre's recipe, in your key when Duet already knows it
    const k0 = D.key && (D.key.steady ?? 0) > 0.5 ? D.key : null;
    A.forcedKey = k0 ? { root: DSP.NOTE_NAMES[k0.root], scale: k0.scale } : null;
    A.stateName = 'Building your band';
    songKey = null; const Gn = Genres.get(p.genre);
    const r = Gn && !Gn.legacy ? L.genre(p, Gn) : (RECIPES[p.genre] || RECIPES.techno)(p);
    let acts = r.acts.filter(a => a.do !== 'transport').map(a => a.do === 'steps' ? { ...a, do: 'pattern', pat: 'A' } : a);
    const tempo = D.tempo?.bpm, bpm = tempo || (r.exact ? r.bpm : r.bpm + Math.round(p.tr.aggression * 6 - p.tr.calm * 10));
    if (Gn) A.log('sys', `genre knowledge: <b>${esc(Gn.label)}</b> · ${esc(Gn.notes)}`);
    await run(K(d, 'start', startMode, startMode === 'OFF' ? 'the band keeps time on its own' : startMode === 'LOCKED' ? 'the band comes in once your tempo locks' : 'the band starts on your first note'));
    await run(K('clock', 'bpm', clamp((bpm - 60) / 140), tempo ? `your tempo: ${tempo.toFixed(1)} BPM` : `${bpm} BPM until I hear yours`));
    await runAll(acts);
    if (A.abort) return;
    // the sequencers follow the chords Duet hears
    for (const sq of ['seq1', 'seq2']) if (routedSeq(sq)) await run(K(sq, 'follow', 'SONG', 'follow the chords you play'));
    if (k0) Duet.band = { root: k0.root, scale: k0.scale, name: k0.name };
    { const f = Theory.unfart('sound design check: no farty synths'); if (f.length && !A.abort) await runAll(f); }
    if (!A.abort && rnd() < 0.8) await runAll(L.fxPack(p));
    if (!A.abort) { const w = L.wildcards(p, 1); if (w.length) { A.stateName = 'Wildcard modules'; await runAll(w); } }
    if (!A.abort) { const fe = L.fxEvery(p); if (fe.length) { A.stateName = 'Effects on every sound'; await runAll(fe); } }
    { const g = Mix.ungrate(); if (g.length && !A.abort) await runAll(g); }
    if (Mix.on && !A.abort) await Mix.pass({ why: 'balance the band' });
    if (startMode === 'OFF' && !E.running) await run({ do: 'transport', run: true });
    const lead = leadOf(), lch = lead && chanOf(lead); A.duetLead = lch ? E.mods[lch[0]].params['l' + lch[1]].n : null;
    // ----- playing together -----
    let heard = D.firstHeard, quietSince = performance.now(), lastShape = performance.now(), ducked = false, lastKeyTry = 0;
    A.stateName = 'Playing along';
    while (!A.abort) {
      const t = performance.now();
      if (p.dur && t > A.endT) break;
      if (!E.mods[d]) { A.log('sys', 'Duet was removed: the band plays on by itself'); break; }
      if (D.playing) { if (!heard) A.log('ear', 'heard you: playing along'); heard = true; quietSince = t; }
      if (!heard) {
        A.think('Waiting for you', D.micState === 'on' || E.findCable(d, 'IN') ? (D.armed ? 'Ready. Play your first note and the band comes in with you.' : 'Listening. Start playing whenever you like.') : 'Connect your interface on Duet (or patch a source into its IN) and start playing.');
        await UI.sleep(700); continue;
      }
      if (!p.dur && t - quietSince > 45000) { A.log('sys', 'you have stopped playing: wrapping up'); break; }
      const st = D.status();
      A.think('Playing along', `${st.bpm ? st.bpm.toFixed(1) + ' BPM' : 'finding your tempo'} · ${st.key || 'finding your key'} · ${st.chord || '–'}${st.loop ? ' · loop ' + st.loop.join(' ') : ''} · ${D.playing ? 'you are playing' : 'you are resting'}`);
      // KEY: retune the band (visibly) once Duet is sure
      if (D.v('fkey') && D.key && (D.key.steady ?? 0) > 0.6 && Duet.band?.name !== D.key.name && t - lastKeyTry > 4000) { lastKeyTry = t; A.curMove = 'follow your key'; await runAll(L.duetRetune(D)); continue; }
      // DYN: the energy target follows how hard and how busy you play
      if (D.v('dyn')) target.energy = clamp(0.22 + D.level * 0.5 + Math.min(1, D.density / 4) * 0.25 - p.tr.calm * 0.1);
      // SPACE: the lead backs off under you and answers your gaps
      if (D.v('space') && lch && A.duetLead != null) {
        if (D.playing && D.density > 0.9 && !ducked) { ducked = true; await run(K(lch[0], 'l' + lch[1], A.duetLead * 0.45, 'leave room for you', 1200)); continue; }
        if (!D.playing && ducked && t - quietSince > 2200) { ducked = false; A.curMove = 'answer the player'; A.lastAnswer = performance.now(); await runAll(L.duetAnswer()); continue; }
      }
      // GROOVE: every so often the kick and bass are rewritten from where you strike
      if (MOVES['strum groove'].ok()) { A.curMove = 'strum groove'; await runAll(MOVES['strum groove'].make()); continue; }
      if (A.fixQueue.length) { await runAll(A.fixQueue.splice(0)); continue; }
      if (Mix.needs(E.L)) { await Mix.pass({ L: E.L, why: 'the balance drifted' }); continue; }
      if (t - lastShape > 9000 + rnd() * 6000) { lastShape = t; await shapeOnce('playing along'); continue; }
      await UI.sleep(600);
    }
    if (!A.abort) {
      A.stateName = 'Ending the set'; A.think('Ending the set', 'Fading the band out.');
      await run(K('mixer', 'master', 0.05, 'fade out', 5000));
      await run({ do: 'transport', run: false });
      await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
      A.log('sys', 'accompaniment finished');
    }
  }
  A.perform = async function (task, persona, brain) {
    if (A.busy) return;
    A.abort = false; setBusy(true);
    const p = parseBrief(task, persona); A.prof = p;
    if (p.mode === 'accompany') { try { await accompany(p); } catch (e) { console.error(e); A.log('err', 'accompaniment failed: ' + esc(e.message)); } finally { Duet.setAiDriven(false); A.forcedKey = null; } return finish(); }
    // a new design or set always starts from a blank rack: nothing left over from the last one
    if (p.mode !== 'tweak') { Song.stop(); if (A.wipe) { A.wipe(false); A.log('sys', 'cleared the rack: starting from scratch'); } } A.songForm = Song.choice(p);
    A.startT = performance.now(); A.endT = A.startT + Math.max(p.dur, 60) * 1000; A.sections = null; drawTimeline();
    A.stateName = 'Reading the brief';
    A.log('sys', `<b>${esc(task)}</b> — as: ${esc(persona)}`);
    const traits = Object.entries(p.tr).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ');
    A.think('Reading the brief', `Heard: ${p.genre} · ${p.mode}${p.dur ? ' · ' + fmtT(p.dur) : ''}. Personality: ${traits}.`);
    A.log('sys', `interpreted as <b>${p.genre}</b> ${p.mode}${p.dur ? ' for ' + fmtT(p.dur) : ''}; personality ${traits}`);
    await UI.sleep(900);
    target.bright = clamp(Genres.get(p.genre)?.bright ?? 0.55) - p.tr.dark * 0.5 + p.tr.aggression * 0.1;
    target.energy = clamp(0.55 + p.tr.aggression * 0.3 - p.tr.calm * 0.35);
    target.loud = -16 + p.tr.aggression * 6 - p.tr.calm * 4;

    let plan = null;
    if (brain === 'claude' && p.mode !== 'tweak') plan = await askClaude(p);
    if (A.abort) return finish();

    A.stateName = p.mode === 'tweak' ? 'Adjusting' : 'Designing the patch';
    if (p.mode !== 'tweak') {
      if (!E.findCable('monitor', 'IN')) await run(P('mixer.OUT', 'monitor.IN', 'connect the mixer to the speakers'));
      let acts, bpm;
      if (plan) { acts = plan.design; if (plan.targets) { target.energy = clamp(+plan.targets.energy || target.energy); target.bright = clamp(+plan.targets.brightness || target.bright); } }
      else {
        songKey = null; const Gn = Genres.get(p.genre);
        const r = Gn && !Gn.legacy ? L.genre(p, Gn) : (RECIPES[p.genre] || RECIPES.techno)(p); acts = r.acts; bpm = r.exact ? r.bpm : r.bpm + Math.round(p.tr.aggression * 6 - p.tr.calm * 10);
        if (Gn) A.log('sys', `genre knowledge: <b>${esc(Gn.label)}</b> · ${esc(Gn.notes)}`);
        // every main sequencer gets B/C/D patterns and a song; song mode plays it for designs, the performer switches by hand in a set
        const songOn = p.mode !== 'perform';
        const extra = [];
        acts.filter(a => a.do === 'steps').forEach(a => { a.do = 'pattern'; a.pat = 'A'; if (!A.songForm) extra.push(...songify(a.mod, a, songOn)); });
        acts = acts.concat(extra);
        const reserved = new Set(CORE_IDS);
        const nLayers = Gn && !Gn.legacy ? (p.complex >= 3 ? 1 : 0) : p.complex; // a genre build already has its full band
        for (let i = 0; i < nLayers; i++) acts = acts.concat(newLayer(p, reserved, songOn || p.songWanted));
      }
      // Bring back any built-in module the plan needs that was removed from the rack
      const CORE = CORE_MODS;
      const used = new Set(); const addIds = new Set(acts.filter(a => a.do === 'add').map(a => a.id));
      acts.forEach(a => { [a.mod, a.from, a.to].forEach(v => { if (typeof v === 'string') used.add(v.split('.')[0]); }); });
      for (const id of used) if (!E.mods[id] && CORE[id] && !addIds.has(id)) { if (A.abort) break; const [type, o = {}] = CORE[id]; await run({ do: 'add', type, id, ...o, why: 'this patch needs it back' }); }
      // Unplug what the new patch does not use (keeps the mixer → monitor connection)
      const keep = new Set(acts.filter(a => a.do === 'patch').map(a => a.to));
      acts.filter(a => a.do === 'route').forEach(a => keep.add(`mixer.IN${MIXCH[a.mod] || 0}`));
      keep.add('monitor.IN');
      const stale = E.cables.filter(c => !keep.has(`${c.to.mod}.${c.to.port}`));
      if (stale.length) { A.think(A.stateName, `Clearing ${stale.length} cable${stale.length > 1 ? 's' : ''} this patch does not need.`); for (const c of stale) { if (A.abort) break; await run({ do: 'unpatch', to: `${c.to.mod}.${c.to.port}` }); } }
      if (bpm) await run(K('clock', 'bpm', clamp((bpm - 60) / 140), `${bpm} BPM suits ${Genres.get(p.genre)?.label || p.genre}`));
      A.think(A.stateName, plan ? plan.summary || 'Following Claude\'s plan.' : `Building a ${p.genre} patch shaped by the personality.`);
      if (!plan) await run({ do: 'transport', run: true });
      await runAll(acts);
      if (!E.running) await run({ do: 'transport', run: true });
      { const f = Theory.unfart('sound design check: no farty synths'); if (f.length && !A.abort) { A.log('sys', 'checking the sound design: avoiding farty, blatty synth settings'); await runAll(f); } }
      // make room: built-in voices this patch does not use leave the rack (they come back when a step needs them)
      if (!A.abort && E.order.length > 18) { const idle = ['geiger', 'fold', 'vcfq', 'chip', 'titan', 'acid', 'bodies', 'lead', 'slope', 'ent'].filter(id => E.mods[id] && !E.cables.some(c => c.from.mod === id || c.to.mod === id)); for (const id of idle.slice(0, E.order.length - 18)) { if (A.abort) break; await run({ do: 'remove', mod: id, why: 'not used in this patch: room for wildcards and effects' }); } }
      // effects and modulation on almost every design: tidy away unused ones first, then pick fresh ones
      if (!A.abort) { const idle = E.order.filter(id => (FXK.has(E.mods[id].kind) || MODK.has(E.mods[id].kind) || LOGK.has(E.mods[id].kind)) && !E.cables.some(c => c.from.mod === id || c.to.mod === id)); for (const id of idle) { if (A.abort) break; await run({ do: 'remove', mod: id, why: 'not part of this patch' }); } }
      A._want808 = (/808|conga|bongo|\btoms?\b|latin|percussion|electro|miami/i.test(task + ' ' + persona) || rnd() < ({ house: 0.85, trap: 0.8, acid: 0.7, techno: 0.65 }[p.genre] ?? 0.6));
      if (!A.abort && !E.mods.sc808 && routed('drums') && E.order.length < 25 && A._want808) { A.stateName = 'Adding the SC-808'; await runAll(L.sc808(p)); }
      if (!plan && !A.abort && rnd() < 0.9) await runAll(L.fxPack(p));
      if (!plan && !A.abort && rnd() < 0.85) await runAll(L.modPack(p));
      if (!plan && !A.abort && p.mode === 'perform' && rnd() < 0.6) await runAll(L.macroPack());
      // wildcards: one or two modules this recipe would not normally use, rotating through the least-used (directive 1A)
      if (!A.abort && /\bdj\b|\bcdj|\bdecks?\b|serato|turntabl|crossfad|beat.?match|my tracks?|my songs?/i.test(task) && !E.mods.cdj) { A.stateName = 'DJ decks'; await runAll(L.cdjOn()); }
      if (!A.abort) { const w = L.wildcards(p, 1 + (E.order.length < 22 && rnd() < 0.45 + p.tr.chaos * 0.3 ? 1 : 0)); if (w.length) { A.stateName = 'Wildcard modules'; await runAll(w); } }
      // every sound source through at least one effect: chorus, phaser, ensemble, echo, room or tape (directive 1B)
      if (!A.abort) { const fe = L.fxEvery(p); if (fe.length) { A.stateName = 'Effects on every sound'; await runAll(fe); } }
      // logic on every design (and after Claude's plan if it left any of the three out): the song sections reshape it
      if (!A.abort) { const lp = L.logicPack(p); if (lp.length) { A.stateName = 'Patching logic'; await runAll(lp); } }
      // the SC-808 joins most designs, ahead of the effects while the rack has room for the six logic modules,
      // otherwise right after the logic (always when the brief asks for 808s, congas or toms); Claude's plan may already have it
      if (!A.abort && !E.mods.sc808 && routed('drums') && E.order.length < 32 && A._want808) { A.stateName = 'Adding the SC-808'; await runAll(L.sc808(p)); }
      { const g = Mix.ungrate(); if (g.length && !A.abort) await runAll(g); }
      if (Mix.on && !A.abort) { A.stateName = 'Mixing'; await Mix.pass({ why: 'balance the new patch' }); }
    } else {
      // tweak: change targets from adjectives
      const t = task;
      if (/dark|darker|warm|muffl/i.test(t)) target.bright = clamp(ears.bright - 0.25);
      if (/bright|brighter|crisp|harsh/i.test(t)) target.bright = clamp(ears.bright + 0.25);
      if (/more energy|harder|heavier|louder|intense|aggress/i.test(t)) target.energy = clamp(ears.energy + 0.25);
      if (/calm|softer|chill|quiet|less/i.test(t)) target.energy = clamp(ears.energy - 0.25);
      const fast = t.match(/faster|slower/i); if (fast) await run(nudge('clock', 'bpm', /faster/i.test(t) ? 0.06 : -0.06, fast[0]));
      if (/geiger|radiation/i.test(t)) await runAll(L.geiger(p));
      if (/chip|8.?bit/i.test(t)) await runAll([P('clock.CLK', 'ent.CLK'), P('ent.NOTE', 'chip.NOTE'), { do: 'route', mod: 'chip', level: 0.5, send: 0.3 }]);
      if (/bell|string|marimba|physical/i.test(t)) await runAll(L.bodies(p, /string/i.test(t) ? 'STRING' : /marimba/i.test(t) ? 'MARIMBA' : bodyModel()));
      { const fxw = fxWords(t); if (fxw.length) await runAll(fxw); }
      if (/lfo|modulat|movement|wobble|evolv|massive|performer|chaos|attractor|macro/i.test(t)) await runAll(L.modPack(p, { kind: /performer|wobble/i.test(t) ? 'Performer' : /chaos|attractor/i.test(t) ? 'Attractor' : null, drama: /dramatic|extreme|wild|heavy/i.test(t) ? 1 : /subtle|gentle|slight/i.test(t) ? 0 : null }));
      if (/wobble|dubstep|bass/i.test(t) && !routed('titan')) await runAll(L.titan(p, true));
      if (/acid|303/i.test(t) && !routed('acid')) await runAll(L.acid(p));
      if (/grain|granular|texture|cloud|freeze/i.test(t) && !E.mods.grains) { const v = grainSources(); if (v.length) await runAll(L.grainsOn(pick(v))); }
      if (/swarm/i.test(t) && !E.mods.swarm && freeCV().length) await runAll(L.swarmTo(freeCV().slice(0, 3)));
      if (/random|marbles|generative/i.test(t) && !E.mods.marbles && idleVoices().length) await runAll(L.marblesLayer(p, pick(idleVoices())));
      if (/envelope|maths|contour|pluck|function gen/i.test(t) && !E.mods.contour && envTargets().length) await runAll(L.contourEnv(...pick(envTargets())));
      if (/euclid|polyrhythm|workout|clock div/i.test(t) && !E.mods.work && drumsOn()) await runAll(L.workoutDrums('RS', '1/16', 5, 0.85));
      if (/sample.?(and|&|n).?hold|s&h|toolbox|utilit/i.test(t) && !E.mods.tools && freeCV().length) await runAll(L.shTo(pick(freeCV()), 'clock.BEAT'));
      if (/\bdj\b|\bcdj|\bdecks?\b|serato|turntabl|crossfad|beat.?match|my tracks?|my songs?/i.test(t)) { if (!E.mods.cdj) await runAll(L.cdjOn()); else { const mv = /crossfad|mix|blend|transition/i.test(t) ? (MOVES['dj crossfade'].ok() ? 'dj crossfade' : 'dj bring in deck') : /roll/i.test(t) ? 'dj loop roll' : /tape stop|slow (it )?down/i.test(t) ? 'dj tape stop' : /revers|backwards/i.test(t) ? 'dj reverse swell' : /lo-?fi|sample rate|bit ?crush|crunch/i.test(t) ? 'dj lofi' : /wow|flutter|warp/i.test(t) ? 'dj wow' : /drive|saturat/i.test(t) ? 'dj drive' : /echo/i.test(t) ? 'dj echo out' : /backspin|brake|spin/i.test(t) ? 'dj backspin' : /resampl|sample/i.test(t) ? 'dj resample' : 'dj bring in deck'; if (MOVES[mv]) { try { if (mv === 'dj backspin' || MOVES[mv].ok()) await runAll(MOVES[mv].make()); } catch (e) { console.error(e); } } } }
      if (/logic|boolean|\bxor\b|\band gate|\bor gate|one.?hot|compar|threshold|edge|note.?off|gate|flip|toggle|latch|count|divid|ratchet|roll|mask|timing|one.?shot|delay the/i.test(t)) { const lp = L.logicPack(p, { fn: /\bxor\b/i.test(t) ? 'XOR' : /one.?hot/i.test(t) ? 'ONEHOT' : /\band\b/i.test(t) ? 'AND' : null }); if (lp.length) await runAll(lp); else await runAll(logicShift(/sparse|less|calm/i.test(t) ? 'break' : /busy|more|big|drop|chorus/i.test(t) ? 'drop' : 'verse', 'as asked')); }
      if (!E.running) await run({ do: 'transport', run: true });
    }
    if (A.abort) return finish();

    // song structure: plan the form and the first section, then the song engine runs on the bar line
    const djA = !!E.layers[0].mods.cdj?.decks?.some(d => d.track?.user); if (djA) A.log('sys', 'the CDJ decks play your tracks on Layer A, so the song stays on Layer A');
    const aOnly = djA || $('#layermode')?.value === 'a' || /(only|just)\s+(use\s+)?layer\s*a\b|layer\s*a\s+only|no\s+layer\s*b|without\s+layer\s*b/i.test(task);
    if (aOnly && E.hasLayer(1) && E.layers[1].bus.gain.value > 0.01) { Layers.crossfade(0, 2); A.log('sys', 'Layer A only: faded Layer B out'); }
    const twoLayers = A.songForm && p.mode !== 'tweak' && !aOnly;
    if (twoLayers && !A.abort) await buildLayerB(p);
    if (A.abort) return finish();
    if (A.songForm && p.mode !== 'tweak') { A.stateName = 'Arranging the song'; await toLayer(0); if (!(await Song.begin(p, { loop: p.mode !== 'perform', layers: twoLayers }))) A.songForm = null; }
    if (A.abort) return finish();

    if (p.mode === 'perform' && A.songForm) {
      A.stateName = 'Performing the song';
      await Song.performLoop(p);
      if (!A.abort) {
        A.stateName = 'Ending the set'; A.think('Ending the set', 'The song is over. Fading out and stopping the clock.');
        Song.stop();
        if (E.hasLayer(1)) { const other = 1 - E.V; if (E.layers[other].bus.gain.value > 0.01) E.fadeLayer(other, 0, 6); }
        await run(K('mixer', 'master', 0.05, 'fade out', 6000));
        await run({ do: 'transport', run: false });
        await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
        A.log('sys', 'song finished');
      }
    } else if (p.mode === 'perform') {
      const src = plan && Array.isArray(plan.sections) && plan.sections.length ? plan.sections.map(s => [s.name || 'Section', +s.fraction || 1 / plan.sections.length, clamp(+s.energy || 0.5), s.actions || []]) : ARC.map(a => [...a, null]);
      const tot = src.reduce((a, s) => a + s[1], 0); let acc = 0;
      A.sections = src.map(([name, frac, energy, acts]) => { const o = { name, frac: frac / tot, start: acc, energy: clamp(energy * (1 - p.tr.calm * 0.35) + p.tr.aggression * 0.08), acts }; acc += o.frac; return o; });
      A.startT = performance.now(); A.endT = A.startT + p.dur * 1000; drawTimeline();
      A.log('sys', `starting a ${fmtT(p.dur)} set in ${A.sections.length} sections`);
      let curSec = null;
      while (!A.abort && performance.now() < A.endT) {
        const f = (performance.now() - A.startT) / (A.endT - A.startT);
        const s = A.sections.find(x => f >= x.start && f < x.start + x.frac) || A.sections[A.sections.length - 1];
        if (s !== curSec) {
          curSec = s; A.stateName = `Performing · ${s.name}`; target.energy = s.energy;
          A.log('sys', `— <b>${esc(s.name)}</b> (energy target ${Math.round(s.energy * 100)}%) —`);
          const key = s.name.toLowerCase().replace(/[^a-z]/g, '');
          const role808 = Object.keys(LOGIC_ROLE).find(k => key.includes(k)) || (s.energy > 0.75 ? 'drop' : s.energy < 0.4 ? 'break' : 'verse');
          const scripted = [...(s.acts && s.acts.length ? s.acts : (SECTION_MOVES[Object.keys(SECTION_MOVES).find(k => key.includes(k))] || (() => []))()), ...logicShift(role808, s.name), ...sc808Shift(role808, s.name)];
          A.think(A.stateName, `Entering ${s.name}. Aiming for ${Math.round(s.energy * 100)}% energy.`);
          await runAll(scripted);
          continue;
        }
        if (A.fixQueue.length) { await runAll(A.fixQueue.splice(0)); continue; }
        if (Mix.needs(E.L)) { await Mix.pass({ L: E.L, why: 'the balance drifted' }); continue; }
        await shapeOnce();
        const pause = (2200 + rnd() * 3500) * (1 + p.tr.calm) * (1 - p.tr.chaos * 0.4);
        await UI.sleep(pause);
      }
      if (!A.abort) {
        A.stateName = 'Ending the set'; A.think('Ending the set', 'Fading out and stopping the clock.');
        await run(K('mixer', 'master', 0.05, 'fade out', 6000));
        await run({ do: 'transport', run: false });
        await run(K('mixer', 'master', 0.8, 'reset the master for next time', 400));
        A.log('sys', 'set finished');
      }
    } else {
      A.stateName = 'Listening and tuning';
      const n = p.mode === 'tweak' ? 6 : 5;
      for (let i = 0; i < n && !A.abort; i++) { if (A.fixQueue.length) await runAll(A.fixQueue.splice(0)); if (Mix.needs(E.L)) await Mix.pass({ L: E.L, why: 'the balance drifted' }); await shapeOnce(i === 0 ? 'first listen' : null); await UI.sleep(800); }
      if (!A.abort) { A.think('Patch ready', A.songForm ? `Done. The ${p.genre} song keeps playing and I keep writing each next section while it loops. Ask for changes, or run a live set.` : `Done. The ${p.genre} patch keeps playing. Ask for changes like "make it darker" or "add the geiger counter", or run a live set.`); A.log('sys', 'patch ready'); }
    }
    finish();
  };
  function finish() {
    if (A.abort) { A.think('Stopped', 'You stopped the AI. The patch keeps playing as it is.'); A.log('sys', 'stopped by you'); }
    A.sections = A.sections && !A.abort ? A.sections : A.sections; setBusy(false);
  }
  A.stop = () => { A.abort = true; Song.stop(); };
  // ----- hooks for the self-critic (critic.js) -----
  A.fixQueue = []; A.blocked = new Set();
  A.runAll = runAll; A.variation = variation; A.setBusy = setBusy; A.shapeOnce = shapeOnce; A.fmtT = fmtT;
  A.catalog = catalog; A.target = target; A.moves = MOVES; A.activeSeqs = activeSeqs; A.routed = routed; A.voiceCut = voiceCut;
  // the next-step field (nextstep.js) builds on the same recipes, key and safety rules
  A.kit = { parseBrief, L, keyOf, safeDepth, fullFx, MODT, PROC, idleVoices, setKey: k => { songKey = k; }, finish: () => setBusy(false) };
  // run fixes now if the AI is idle, otherwise hand them to the performer between moves
  A.applyFixes = async function (list) {
    if (!list.length) return;
    if (A.busy) { A.fixQueue.push(...list); return; }
    A.abort = false; setBusy(true); A.stateName = 'Correcting course';
    try { await runAll(list); } finally { setBusy(false); }
  };
  // nudge the learned value of the moves made since the last critique
  A.creditMoves = function (r) {
    const names = A.movesSince || []; A.movesSince = [];
    for (const name of new Set(names)) { const q = A.q[name] || { v: 0, n: 0 }; q.v += 0.15 * (r - q.v); q.n++; A.q[name] = q; }
    if (names.length) { saveQ(); drawSkills(); }
    return names;
  };
  A.parseBrief = parseBrief;
  return A;
})();
