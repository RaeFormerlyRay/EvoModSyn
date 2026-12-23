#!/usr/bin/env python3
"""Photograph the rack's hardware once, so the browser never has to draw it: knobs, jacks, plugs, switches, buttons, screws.

Every part is modelled and lit in Blender (pip install bpy, Python 3.11 or newer) under the same lamp, shadow included, and
saved as a transparent picture at twice the size the app shows it. Knobs are one sheet of 41 positions, 7 across: the app
turns a knob by moving to another picture.

  python3 tools/make_hardware.py            everything
  python3 tools/make_hardware.py knobs jack only those
Output: assets/hw/*.webp
"""
import sys, math, pathlib, tempfile
import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent; OUT = ROOT / 'assets' / 'hw'; OUT.mkdir(parents=True, exist_ok=True); TMP = pathlib.Path(tempfile.mkdtemp())
PXCM = 388 / 128.5 * 10 * 2      # a 3U module is 388 CSS pixels high; pictures are made at 2x
TH = math.radians(12)            # the camera looks slightly down on the panel
want = set(sys.argv[1:]); on = lambda k: not want or k in want

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; col = sc.collection
sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = .62
lin = lambda v: (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4)
def mat(n, c, rough=.5, metal=0, glow=0):
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF'); rgb = (*[lin(v / 255) for v in bytes.fromhex(c[1:])], 1)
    b.inputs['Base Color'].default_value = rgb; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if glow: b.inputs['Emission Color'].default_value = rgb; b.inputs['Emission Strength'].default_value = glow
    return m
black = mat('black', '#141414', .42); rubber = mat('rubber', '#232324', .75); alu = mat('alu', '#e6e7e8', .36, 1); nick = mat('nick', '#d8d6d0', .2, 1); hole = mat('hole', '#020202', .9)
white = mat('white', '#f4efe2', .45); red = mat('red', '#b3261b', .4); cream = mat('cream', '#d9d3c2', .35); bezel = mat('bezel', '#0b0b0c', .5); bigred = mat('bigred', '#c8230f', .18); bigon = mat('bigon', '#ff2a08', .3, 0, .55)

def add(name, v, f, m, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [len(p.vertices) <= 4 for p in me.polygons])
    o = bpy.data.objects.new(name, me); col.objects.link(o); return o
def lathe(pr, m, n=48, flute=None, cap=True):  # profile [(radius, height)] in mm, turned round the axis that points at you
    v, f = [], []
    for r, h in pr:
        for i in range(n):
            a = 2 * math.pi * i / n; q = r * (flute(a, r, h) if flute else 1); v.append((math.cos(a) * q / 10, -h / 10, math.sin(a) * q / 10))
    for j in range(len(pr) - 1):
        for i in range(n): f.append((j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n))
    if cap: f.append([(len(pr) - 1) * n + i for i in range(n)][::-1])
    return add('lathe', v, f, m, True)
def box(w, d, h, m, bev=0):
    w, d, h = w / 20, d / 10, h / 20; v = [(x, -y, z) for y in (0, d) for z in (-h, h) for x in (-w, w)]; o = add('box', v, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)], m)
    if bev:
        md = o.modifiers.new('b', 'BEVEL'); md.width = bev / 10; md.segments = 3; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def join(obs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); return obs[0]
def knob(k):
    if k == 'L':
        a = lathe([(9.8, .4), (9.8, 1.4), (9.1, 2.6), (7.6, 3.4), (7.3, 12.8), (6.9, 14.3), (5.8, 14.9), (5.4, 14.4)], black, 144, lambda a, r, h: 1 if h < 3 or h > 14.2 else 1 - .055 * max(0, math.cos(a * 12)) ** 2)
        b = box(.9, 14.95, 6.6, white); b.location = (0, 0, .36); c = box(.9, 2.9, 2.0, white); c.location = (0, 0, .86); return join([a, b, c])
    if k == 'A':
        a = lathe([(8.0, .5), (8.2, 1), (8.0, 12.2), (7.5, 13.2), (6.9, 13.4), (6.8, 13.1)], alu, 216, lambda a, r, h: 1 if h > 12.6 or h < 1 else 1 - .03 * (.5 + .5 * math.cos(a * 36))); b = box(1.0, 13.45, 5.4, black); b.location = (0, 0, .44); return join([a, b])
    if k == 'M':
        a = lathe([(6.6, .4), (6.5, 1.4), (5.7, 2.2), (5.3, 12), (4.8, 12.8), (4.2, 12.9)], black, 96, lambda a, r, h: 1 if h > 12.2 or h < 1.4 else 1 - .05 * max(0, math.cos(a * 8)) ** 3); b = box(.9, 13.05, 4.6, white); b.location = (0, 0, .27); return join([a, b])
    a = lathe([(4.6, .4), (4.5, 1.2), (4.1, 1.8), (3.8, 11), (3.4, 11.6)], rubber, 64, lambda a, r, h: 1 if h > 10.6 or h < 1.6 else 1 - .05 * (.5 + .5 * math.cos(a * 18)))
    c = lathe([(3.3, 11.4), (3.3, 12.1), (2.9, 12.4)], white if k == 'SW' else red, 48); b = box(.8, 12.6, 2.9, black if k == 'SW' else white); b.location = (0, 0, .19); return join([a, c, b])

# the light: a warm window up and to the left, a cool fill, a dim room. The panel only catches shadows
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; H, W = 128, 256; im = np.zeros((H, W, 4), np.float32); im[..., 3] = 1; yy, xx = np.mgrid[0:H, 0:W]; el = (yy + .5) / H * 180 - 90; az = (xx + .5) / W * 360 - 180
im[..., :3] = np.array([.30, .28, .27]) * (.55 + .45 * np.clip((el + 30) / 90, 0, 1))[..., None]
def soft(a, e, wa, we, c): da = np.abs((az - a + 180) % 360 - 180); im[..., :3] += (np.clip((wa - da) / 5, 0, 1) * np.clip((we - np.abs(el - e)) / 5, 0, 1))[..., None] * np.array(c)
soft(-38, 46, 24, 16, (5.2, 4.5, 3.5)); soft(50, 22, 14, 26, (.7, .85, 1.1)); soft(0, 78, 60, 8, (1.3, 1.2, 1.05)); soft(-12, 20, 44, 17, (.62, .6, .57))
img = bpy.data.images.new('env', W, H, float_buffer=True); img.pixels = im.ravel(); nt = w.node_tree; e = nt.nodes.new('ShaderNodeTexEnvironment'); e.image = img; mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); mp.inputs['Rotation'].default_value = (0, 0, -math.pi / 2)
nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .62
sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 2.6; sun.angle = math.radians(7); sun.color = (1, .9, .76); so = bpy.data.objects.new('s', sun); col.objects.link(so); so.rotation_euler = Vector((.55, 1.3, -.8)).to_track_quat('-Z', 'Y').to_euler()
floor = box(400, .01, 400, mat('floor', '#777777', .8)); floor.location = (0, .002, 0); floor.is_shadow_catcher = True
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); col.objects.link(co); sc.camera = co; cam.clip_end = 500
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.film_transparent = True

def shoot(cx, cz, wide, tall=None):  # a picture `wide` cm across, centred on (cx, cz) of the panel
    tall = tall or wide; d = 100; co.rotation_euler = (math.radians(78), 0, 0); co.location = (cx, -d * math.cos(TH), cz + d * math.sin(TH)); cam.ortho_scale = max(wide, tall)
    sc.render.resolution_x = round(wide * PXCM); sc.render.resolution_y = round(tall * PXCM); sc.render.filepath = str(TMP / 'f.png'); bpy.ops.render.render(write_still=True); return Image.open(TMP / 'f.png').convert('RGBA').copy()
def drop(*obs):
    for o in obs: bpy.data.objects.remove(o)
def tidy(f):  # no haze, and shadows fade out before the edge of the picture instead of being cut
    a = np.array(f).astype(np.float32); h, w = a.shape[:2]; y, x = np.mgrid[0:h, 0:w]; e = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)) / (w * .13); al = a[..., 3]
    a[..., 3] = np.where(al < 250, np.clip((al - 7) * 1.028, 0, 255) * np.clip(e, 0, 1), al); return Image.fromarray(a.astype(np.uint8))
def sheet(fr, across, name, q=80):
    fr = [tidy(f) for f in fr]; w, h = fr[0].size; s = Image.new('RGBA', (w * across, h * -(-len(fr) // across)))
    for i, f in enumerate(fr): s.paste(f, (i % across * w, i // across * h))
    s.save(OUT / f'{name}.webp', quality=q, method=6); print(name, w, h, len(fr), (OUT / f'{name}.webp').stat().st_size, flush=True)

# centre of the picture = the shaft, on the panel
SIZE = {'L': 3.2, 'A': 2.8, 'M': 2.3, 'SW': 1.8, 'SR': 1.8}
for k, cm in SIZE.items():
    if not (on('knobs') or on('knob' + k)): continue
    o = knob(k); fr = []
    for i in range(41): o.rotation_euler = (0, math.radians(-135 + 6.75 * i), 0); fr.append(shoot(0, 0, cm))
    drop(o); sheet(fr, 7, 'knob_' + k)
if on('jack'):
    fr = []
    for r in (0, .5):
        a = lathe([(4.1, 0), (4.1, 1.5), (3.7, 1.9), (2.9, 1.9)], nick, 72, lambda a, r, h: 1 if r < 3.8 and h > 1.6 else 1 - .03 * (.5 + .5 * math.cos(a * 24)), cap=False); b = lathe([(2.9, 1.8), (2.9, 2.6), (2.5, 2.8), (1.85, 2.8), (1.8, .1)], nick, cap=False); c = lathe([(1.82, .4), (1.0, .4)], hole, 32); j = join([a, b, c]); j.rotation_euler = (0, r, 0); fr.append(shoot(0, 0, 1.2)); drop(j)
    sheet(fr, 2, 'jack')
if on('screw'):
    fr = []
    for r in (.2, .75, 1.2):
        a = lathe([(2.6, 0), (2.6, .6), (2.1, 1.3), (1.3, 1.6)], nick, 40); b = box(2.5, 1.66, .52, hole); c = box(.52, 1.66, 2.5, hole); j = join([a, b, c]); j.rotation_euler = (0, r, 0); fr.append(shoot(0, 0, .8)); drop(j)
    sheet(fr, 3, 'screw')
if on('toggle'):  # down, on its way, up
    fr = []
    for t in (.42, 0, -.42):
        a = lathe([(3.4, 0), (3.4, 1.4), (2.6, 1.8), (2.6, 3.2), (1.4, 3.4)], nick, 6); a.data.polygons.foreach_set('use_smooth', [False] * len(a.data.polygons)); b = lathe([(1.0, 2), (1.75, 11), (1.55, 12.4), (.8, 13)], nick, 24); b.rotation_euler = (t, 0, 0); fr.append(shoot(0, 0, 1.5)); drop(a, b)
    sheet(fr, 3, 'toggle')
if on('plugs'):
    fr = []  # the cable colours of engine.js, then the two hands' cyan and amber
    for n, c in enumerate(['#c22d1c', '#e5a51c', '#1f63b8', '#2f8f52', '#dc6a1c', '#7d4bb0', '#e6dcc2', '#dd4a86', '#1fa596', '#35cfe0', '#f0a030']):
        m = mat(f'p{n}', c, .45); a = lathe([(3.5, 2.6), (3.5, 3.4), (3.6, 3.6), (3.6, 13), (3.2, 14.4), (2.6, 15.2), (2.3, 20), (1.9, 20.4)], m, 48, lambda a, r, h: 1 if h < 4 or h > 12.6 else 1 - .04 * (.5 + .5 * math.cos(a * 14))); b = lathe([(1.7, 2), (1.7, 3)], nick); fr.append(shoot(0, -.2, 1.7)); drop(a, b)
    sheet(fr, 11, 'plug')
if on('cap'):
    a = box(7.4, 7.5, 11, black, .8); b = box(7.4, 7.62, .9, white); up = shoot(0, 0, 1.9); a.rotation_euler = b.rotation_euler = (0, math.pi / 2, 0); side = shoot(0, 0, 1.9); drop(a, b); sheet([up, side], 2, 'cap')
if on('big'):  # the Perform button, resting and lit
    fr = []
    for m in (bigred, bigon):
        a = lathe([(14, 0), (14, 2.4), (13, 3.2), (12, 3.2)], alu, 72); b = lathe([(11.8, 2), (11.8, 4.6), (11, 6), (8.5, 7), (4, 7.6), (.3, 7.7)], m, 72); fr.append(shoot(0, 0, 3.6)); drop(a, b)
    sheet(fr, 2, 'big')
if on('button'):
    fr = []
    for m in (cream, bezel, bigon):
        a = box(6.4, 2.6, 6.4, m, .9); b = box(7.2, .4, 7.2, bezel, .2); fr.append(shoot(0, 0, 1.0)); drop(a, b)
    sheet(fr, 3, 'button')
