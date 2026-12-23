#!/usr/bin/env python3
"""Inline src/ into one self-contained page body for publishing as a Claude artifact (dist/patchmind.html)."""
import re, pathlib
root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text()
body = html.split('<!--BODY-START-->')[1].split('<!--BODY-END-->')[0]
body = body.replace('<link rel="stylesheet" href="src/style.css">', '<style>\n' + (root / 'src/style.css').read_text() + '\n</style>')
def js(m):
    return '<script>\n' + (root / m.group(1)).read_text() + '\n</script>'
body = re.sub(r'<script src="(src/[a-z0-9]+\.js)"></script>', js, body)
# inline the worn panel textures as data URIs
import base64
# a module with several designs keeps only its first one inside the page: the others load when they are picked
import shutil
plates, first = sorted((root / 'assets/panels').glob('*.webp')), {}
for k in re.findall(r"^  '([a-z]+-[a-z0-9]+)':", (root / 'src/platelist.js').read_text(), re.M): first.setdefault(k.split('-')[0], k)
apart = [f for f in plates if '-' in f.stem and f.stem not in first.values()]
plates = [f for f in plates if f not in apart]
panels = ','.join(f"'{f.stem}':'data:image/webp;base64,{base64.b64encode(f.read_bytes()).decode()}'" for f in plates)
body = body.replace('{/*BUILD:PANELS*/}', '{' + panels + '}')
# the case and its hardware: knobs, jacks, plugs, switches, wood (tools/make_hardware.py, tools/make_wood.py)
hw = {f.stem: f"data:image/webp;base64,{base64.b64encode(f.read_bytes()).decode()}" for f in sorted((root / 'assets/hw').glob('*.webp'))}
body = body.replace('{/*BUILD:HW*/}', '{' + ','.join(f"'{k}':'{v}'" for k, v in hw.items()) + '}')
# and the module browser's pictures (tools/make_thumbs.js)
thumbs = ','.join(f"'{f.stem}':'data:image/webp;base64,{base64.b64encode(f.read_bytes()).decode()}'" for f in sorted((root / 'assets/thumbs').glob('*.webp')))
body = body.replace('{/*BUILD:THUMBS*/}', '{' + thumbs + '}')
out = root / 'dist' / 'patchmind.html'
out.parent.mkdir(exist_ok=True)
out.write_text(body.strip() + '\n')
# the sample library stays outside the page (it loads one bank at a time): copy it next to the build
shutil.rmtree(out.parent / 'samples', ignore_errors=True)
shutil.copytree(root / 'samples', out.parent / 'samples')
# and so do the other designs' faceplates
shutil.rmtree(out.parent / 'assets', ignore_errors=True)
(out.parent / 'assets/panels').mkdir(parents=True)
for f in apart:
    shutil.copy(f, out.parent / 'assets/panels')
print(out, len(body), f'{len(apart)} faceplates apart')
