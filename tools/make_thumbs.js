// Photographs every module's panel for the module browser: node tools/make_thumbs.js [Kind ...]
// Needs Playwright and python3 with Pillow. Writes assets/thumbs/<Kind>.webp.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'thumbs-')), only = process.argv.slice(2);
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webp': 'image/webp' };
(async () => {
  const srv = http.createServer((q, r) => fs.readFile(path.join(ROOT, q.url.split('?')[0].replace(/^\/$/, '/index.html')), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', TYPE[path.extname(q.url)] || 'text/html'); r.end(d); }));
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  try {
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => typeof Catalog !== 'undefined' && Engine.cables.length > 0);
    await p.addStyleTag({ content: '#cables,.powerhint,.rmap,.toast,.modb,.modx,.modlock{display:none!important}' });
    const kinds = await p.evaluate(() => Object.keys(Mods.TYPES));
    for (const k of kinds.filter(k => !only.length || only.includes(k))) {
      const id = await p.evaluate(k => { const id = UI.createModule(k); UI.modEls[id].classList.remove('mod-new'); return id; }, k);
      const el = p.locator(`.mod[data-mod="${id}"]`); await el.scrollIntoViewIfNeeded(); await p.waitForTimeout(120); await el.screenshot({ path: path.join(TMP, k + '.png') }); await p.evaluate(id => UI.removeModule(id), id);
    }
  } finally { await b.close(); srv.close(); }
  fs.mkdirSync(path.join(ROOT, 'assets/thumbs'), { recursive: true });
  execFileSync('python3', ['-c', `import sys,glob,os
from PIL import Image
for f in glob.glob(sys.argv[1]+'/*.png'):
    i=Image.open(f).convert('RGB'); w=250; i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS); i.save(os.path.join(sys.argv[2],os.path.basename(f)[:-4]+'.webp'),quality=52,method=6)`, TMP, path.join(ROOT, 'assets/thumbs')]);
  fs.rmSync(TMP, { recursive: true });
})();
