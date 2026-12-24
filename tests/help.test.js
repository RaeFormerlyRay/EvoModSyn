// The Help panel: everything on the page has words, and pointing at a thing shows them.
'use strict';
const test = require('node:test'), assert = require('node:assert'), P = require('./page.js');

test('Help has words for everything and shows them', { skip: P.skip, timeout: 280000 }, async t => {
  const { page, errors, close } = await P.open();
  try {
    await t.test('every knob of every module and type, and every display', async () => {
      const gaps = await page.evaluate(() => {
        const E = Engine, out = [];
        const check = m => {
          const w = HelpWords.KINDS[m.kind]; if (!w) return out.push(`no words for ${m.kind}`); if (!w.use) out.push(`${m.kind}: how to use it`);
          const cv = [...UI.modEls[m.id].querySelectorAll('canvas')].some(c => !c.title && !m.ui?.helpAt); if (cv && !w.screen) out.push(`${m.kind}: its display`);
          const go = n => { for (const k of m.paramOrder) if (!HelpWords.knob(m.kind, m.params[k], x => m.params[x]?.choice)) out.push(`${m.kind}${n ? ' ' + n : ''}: ${k} (${m.params[k].label})`); };
          if (m.types) m.types.forEach((x, i) => { m.params.type.setNorm(i / (m.types.length - 1)); m.onVariant?.(i, UI.modEls[m.id]); go(x.name); }); else go('');
          for (const [dir, o] of [['in', m.ins], ['out', m.outs]]) for (const [k, d] of Object.entries(o)) if (k[0] !== '@' && !d.jt) out.push(`${m.kind} ${dir} ${k}`);
        };
        for (const id of ['clock', 'mixer', 'monitor']) check(E.mods[id]);
        for (const k of Object.keys(Mods.TYPES)) { const id = UI.createModule(k); if (!id) { out.push('cannot add ' + k); continue; } check(E.mods[id]); UI.removeModule(id, true); }
        return out;
      });
      assert.deepEqual(gaps, []);
    });

    await t.test('every dial on the screens of Fathom and Brick', async () => {
      const r = await page.evaluate(async () => {
        const out = [], nap = () => new Promise(f => setTimeout(f, 120)); let n = 0; const seen = new Set();
        for (const k of ['Fathom', 'Brick']) {
          const id = UI.createModule(k), m = Engine.mods[id], el = UI.modEls[id]; el.scrollIntoView(); await nap(); await nap(); const c = [...el.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0];
          for (const b of [null, ...el.querySelectorAll('.gbb')]) {
            if (b && /FILL|CLEAR|REC/.test(b.textContent)) continue; b?.click(); await nap();
            for (let y = 4; y < c.clientHeight; y += 8) for (let x = 4; x < c.clientWidth; x += 12) { const d = m.ui.helpAt(x, y); if (d && !seen.has(k + d.page + d.p.k)) { seen.add(k + d.page + d.p.k); n++; if (!HelpWords.dial(d.page, d.p.k)) out.push(`${k} ${d.page} ${d.p.k}`); } }
          }
          UI.removeModule(id, true);
        }
        return { out, n };
      });
      assert.deepEqual(r.out, []); assert.ok(r.n > 30, `only ${r.n} dials found`);
    });

    await t.test('every button, field and panel, on and off the modules', async () => {
      const r = await page.evaluate(async () => {
        for (const n of Object.keys(Help.PANELS)) Dock.open(n); Dock.select(0, 'acid'); await new Promise(f => setTimeout(f, 500));
        const missing = [], names = [];
        for (const k of ['Drums', 'Seq', 'Acid', 'Duet', 'Scrawl', 'Bounce', 'Fathom', 'Desk'].filter(k => Mods.TYPES[k])) UI.createModule(k);
        for (const p of document.querySelectorAll('.dp')) if (!(p.dataset.panel in Help.PANELS)) missing.push('panel ' + p.dataset.panel);
        for (const e of document.querySelectorAll('button, select, input, textarea, summary, canvas, .jack, .knob')) {
          if (e.closest('.helpdock') || !e.offsetParent) continue; Help.welcome(); Help.explain(e, null);
          const what = `${e.tagName.toLowerCase()}#${e.id}.${e.className} "${e.textContent.trim().slice(0, 30)}"`;
          if (Help.state.at === 'welcome') missing.push(what); else if (Help.page.querySelectorAll('p').length < 1) missing.push('no words: ' + what); else names.push(what + ' => ' + Help.page.innerText.replace(/\s+/g, ' ').slice(0, 170));
        }
        return { missing: [...new Set(missing)], names };
      });
      if (process.env.HELP_DUMP) require('node:fs').writeFileSync(process.env.HELP_DUMP, r.names.join('\n'));
      assert.deepEqual(r.missing, []); assert.ok(r.names.length > 200);
    });

    const centre = (s, i = 0) => page.evaluate(([s, i]) => { const e = document.querySelectorAll(s)[i]; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [s, i]);
    const point = async s => { await centre(s); await page.waitForTimeout(250); const at = await centre(s); await page.mouse.move(at[0] + 1, at[1]); await page.mouse.move(at[0], at[1]); await page.waitForTimeout(300); return page.evaluate(() => Help.page.innerText); };
    const K = '.knob[data-mod="acid"][data-key="cutoff"] .dial';

    await t.test('pointing at a knob explains it, and turning it keeps the value fresh', async () => {
      await page.evaluate(() => Dock.open('help'));
      const text = await point(K); assert.match(text, /Cutoff/); assert.match(text, /filter/); assert.match(text, /Knob on Voice 303/);
      const at = await centre(K), before = await page.evaluate(() => Help.page.querySelector('.hnow b').textContent);
      await page.mouse.down(); await page.mouse.move(at[0], at[1] - 40, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(100);
      const after = await page.evaluate(() => [Help.page.querySelector('.hnow b').textContent, Engine.mods.acid.params.cutoff.display()]);
      assert.notEqual(after[0], before); assert.equal(after[0], after[1]);
    });
    await t.test('a jack names what it is connected to', async () => {
      assert.match(await page.evaluate(() => { Help.explain(document.querySelector('.jack[data-mod="acid"][data-dir="out"]'), null); return Help.page.innerText; }), /Output on Voice 303[\s\S]*Goes to/);
    });
    await t.test('Shift keeps the page, and a folded panel stays as it was', async () => {
      await point(K); await page.keyboard.down('Shift'); assert.match(await point('#undo'), /Cutoff/); await page.keyboard.up('Shift');
      assert.match(await point('#redo'), /Redo/);
      await page.evaluate(() => { document.activeElement?.blur(); }); await page.keyboard.press('?'); assert.equal(await page.evaluate(() => Dock.isOpen('help')), false);
      assert.match(await point(K), /Redo/); await page.keyboard.press('?'); assert.equal(await page.evaluate(() => Dock.isOpen('help')), true);
    });
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
