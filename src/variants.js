// variants.js: one module, several designs. A module that is a family of machines (five compressors, six oscillators)
// gives a stepped knob called `type` and a list with one entry for each position:
//   m.types = [{ name, plate, title, sub, cap, paint }]
//     plate  a key of Panels.F: the painted faceplate this type wears
//     title  the name on the plate (m.name stays the family's name everywhere else), sub the line next to it
//     cap    a CSS filter for the knob caps, so one set of photographed knobs comes in several colours
//     paint  a function (m) => { img, ink, accent, panel, font }: a plate made while the app runs, instead of `plate`
// and starts its layout with { custom: 'variant' }. That draws the drop-down, which is also a cable input (a trigger steps
// to the next type) and something the AI's hand can turn. After every change m.onVariant(index, element) is called.
'use strict';
const Variants = (() => {
  const E = Engine, h = UI.h;
  const at = m => m.types[m.params.type.value] || m.types[0];
  const light = ink => { const n = parseInt(ink.slice(1), 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) / 3 < 100; };
  function wear(m, el) {
    const t = at(m), s = el.style, nm = el.querySelector('.mod-h .nm'), sub = el.querySelector('.mod-h .sub'); let ink = null;
    if (t.paint) { const p = t.paint(m); ink = p.ink; s.setProperty('--panel-img', p.img); s.setProperty('--pb', p.panel); s.setProperty('--pi', p.ink); s.setProperty('--pa', p.accent); s.setProperty('--pf', p.font); }
    else if (t.plate && Panels.F[t.plate]) { m.plate = t.plate; ink = Panels.F[t.plate][1]; Panels.dress(el, t.plate); }
    if (ink) { el.classList.add('worn'); el.classList.toggle('light', light(ink)); }
    s.setProperty('--capf', t.cap || 'none');
    const no = +(/ (\d+)$/.exec(m.name) || [])[1] > 2 ? ' #' + m.name.match(/\d+$/)[0] : ''; m.title = (t.title || m.name.replace(/ \d+$/, '')) + no; if (t.sub) m.sub = t.sub;
    if (nm) nm.textContent = m.title; if (sub) sub.textContent = m.sub; UI.fitName?.(m, el);
    m.onVariant?.(m.params.type.value, el);
  }
  // new words under a module's knobs: labels(m, { key: 'Peak reduction' })
  function labels(m, map) { for (const [k, t] of Object.entries(map)) { const p = m.params[k], el = E.within(m.layer || 0, () => UI.knobs[m.id + '.' + k]); if (p) p.label = t; const l = el?.querySelector('.lab'); if (l) l.textContent = t; } }
  UI.customs.variant = (m, el) => {
    const p = m.params.type, row = h('div', 'vrow'), box = h('label', 'vsel'), sel = h('select'), prev = h('button', 'vstep', '‹'), next = h('button', 'vstep', '›');
    m.types.forEach((t, i) => { const o = h('option'); o.value = i; o.textContent = t.name; sel.append(o); });
    sel.setAttribute('aria-label', `${m.name} type`); box.title = 'Choose the machine. A trigger patched in here steps to the next one.';
    sel.onchange = () => { p.setNorm(sel.value / Math.max(1, m.types.length - 1)); sel.blur(); };
    prev.type = next.type = 'button'; prev.setAttribute('aria-label', 'Previous type'); next.setAttribute('aria-label', 'Next type');
    const go = d => () => { const n = m.types.length; p.setNorm(((Math.round(p.n * (n - 1)) + d + n) % n) / Math.max(1, n - 1)); }; prev.onclick = go(-1); next.onclick = go(1);
    box.append(sel); UI.modTarget(box, m, 'type'); row.append(prev, box, next); el.append(row);
    let was = -1; const paint = () => { const i = p.value; if (i === was) return; was = i; sel.value = i; const mod = el.closest('.mod'); if (mod) wear(m, mod); };
    p.listeners.push(paint); requestAnimationFrame(paint); m.wear = () => { was = -1; paint(); };
  };
  return { at, wear, labels };
})();
