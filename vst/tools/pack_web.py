#!/usr/bin/env python3
"""pack_web.py: packs PatchMind's page for the plugin into one zip (out.zip).

The page is the browser version's own index.html, src/, assets/ and samples/, with the plugin's two scripts put in
front of everything else (vst/web/host.js, then vst/web/webaudio.js) and the AI performer left out (see vst/web/noai.js).
Usage: pack_web.py <repo root> <out.zip>
"""
import os, re, sys, zipfile

root, out = sys.argv[1], sys.argv[2]
web = os.path.join(root, 'vst', 'web')
html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
head = ('<meta charset="utf-8">\n<script>window.__pmSR=__PM_SR__;window.__pmLog=function(m){try{fetch("__log/"+encodeURIComponent(String(m).slice(0,1500))).catch(function(){})}catch(e){}};addEventListener("error",function(e){__pmLog("error: "+e.message+" @"+e.filename+":"+e.lineno)});addEventListener("unhandledrejection",function(e){__pmLog("rejection: "+(e.reason&&e.reason.stack||e.reason))});</script>\n'
        '<script src="vst/host.js"></script>\n<script src="vst/webaudio.js"></script>\n<script src="vst/noai.js"></script>\n'
        '<link rel="stylesheet" href="vst/plugin.css">\n')
html = html.replace('<head>', '<head>\n' + head, 1)

# WebKitGTK ignores the charset of the plugin's responses and reads scripts and styles as Latin-1, so their
# non-ASCII characters (·, ↺, ♪ ...) are written as escapes, which mean the same in any encoding.
def js_ascii(t):
    def esc(ch):
        o = ord(ch)
        if o < 0x10000: return '\\u%04x' % o
        o -= 0x10000
        return '\\u%04x\\u%04x' % (0xd800 + (o >> 10), 0xdc00 + (o & 0x3ff))
    return re.sub(r'[^\x00-\x7f]', lambda m: esc(m.group(0)), t)

def css_ascii(t):
    return re.sub(r'[^\x00-\x7f]', lambda m: '\\%x ' % ord(m.group(0)), t)

def add(z, p, name):
    if name.endswith(('.js', '.json', '.css')):
        t = open(p, encoding='utf-8').read()
        z.writestr(name, css_ascii(t) if name.endswith('.css') else js_ascii(t))
    else:
        z.write(p, name)

def html_ascii(t):
    parts = re.split(r'(<script\b[^>]*>.*?</script>|<style\b[^>]*>.*?</style>)', t, flags=re.S | re.I)
    return ''.join(js_ascii(x) if x[:7].lower() == '<script' else css_ascii(x) if x[:6].lower() == '<style'
                   else re.sub(r'[^\x00-\x7f]', lambda m: '&#x%x;' % ord(m.group(0)), x) for x in parts)

html = html_ascii(html)
os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('index.html', html)
    for d in ('src', 'assets', 'samples'):
        for base, _, files in os.walk(os.path.join(root, d)):
            for f in files:
                p = os.path.join(base, f)
                add(z, p, os.path.relpath(p, root).replace(os.sep, '/'))
    for f in os.listdir(web):
        if f.endswith(('.js', '.css')):
            add(z, os.path.join(web, f), 'vst/' + f)
print('packed', out, os.path.getsize(out) // 1024, 'KB')
