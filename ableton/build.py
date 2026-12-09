#!/usr/bin/env python3
"""Build the PatchMind Max for Live devices (stdlib only).

    python3 ableton/build.py

writes
    ableton/dist/PatchMind Rack.amxd       instrument: the whole rack
    ableton/dist/PatchMind MIDI Send.amxd  MIDI effect: sends a track's MIDI to the rack
    ableton/dist/PatchMind Audio Send.amxd audio effect: sends a track's audio to the rack
    ableton/dist/rack.genexpr, rack_ui.js  the generated sources, for reading/diffing

Both devices are written frozen: the jsui script is embedded in the .amxd, so
each device is a single file. The container and freeze layout follow the
format notes in m4l-builder (MIT, github.com/alaarab/m4l-builder).
"""
import json
import os
import struct
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import catalog as C  # noqa: E402

DIST = os.path.join(HERE, 'dist')
APPVERSION = {"major": 8, "minor": 6, "revision": 5, "architecture": "x64", "modernui": 1}

COMB_L = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617]
ALLPASS_L = [556, 441, 341, 225]
REVERB_MAX_SCALE = 2.2   # combs keep their 44.1 kHz tuning up to 97 kHz
RACK_W, RACK_H = 1280, 940
DSP_PARTS = ['batch2.genexpr', 'batch3.genexpr', 'batch4.genexpr', 'batch5.genexpr', 'batch6.genexpr']


# ------------------------------------------------------------------ gen~ code
def call_block(m, q0, q1, a):
    out = ['for (q = %d; q < %d; q += 1) {' % (q0, q1)]
    # gen~ cannot put a peek() in an else-if condition (its temp ends up out of scope:
    # "variable peek_NNNN is not defined"), so both flags are read first
    out.append('\tisact = peek(ctl, %d + q, 0);' % C.ACT)
    out.append('\twasa = peek(wasact, q, 0);')
    out.append('\tif (isact > 0.5) {')
    out.append('\t\tchk = chk + m_%s(%s);' % (m['id'], a))
    out.append('\t\tpoke(wasact, 1, q, 0);')
    out.append('\t} else if (wasa > 0.5) {')
    out.append('\t\t// removed: silence its outputs once, then skip it')
    out.append('\t\tchk = chk + clearouts(bus, q);')
    out.append('\t\tpoke(wasact, 0, q, 0);')
    out.append('\t}')
    out.append('}')
    return out


def gen_code():
    src = open(os.path.join(HERE, 'dsp', 'rack.genexpr')).read()
    # module code from later batches goes in before the init function
    extra = ''.join(open(os.path.join(HERE, 'dsp', f)).read() + '\n' for f in DSP_PARTS)
    mark = '// ---------------------------------------------------------------- init'
    assert mark in src
    src = src.replace(mark, extra + mark)
    init = []
    for si, (_name, notes) in enumerate(C.SCALES):
        n = len(notes)
        for deg in range(48):
            semi = (deg // n) * 12 + notes[deg % n]
            init.append('\tpoke(sc, %d, %d, 0);' % (semi, si * 48 + deg))
        init.append('\tpoke(g, %d, %d, 0);' % (n, 160 + si))
    # ORBIT sync lengths in beats, WORKOUT pulses per beat, ENTROPY loop lengths and dividers
    for k, (_n, beats) in enumerate(C.ORBIT_SYNC):
        init.append('\tpoke(g, %r, %d, 0);' % (beats, 130 + k))
    for k, v in enumerate(C.WO_PPB):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 150 + k))
    for k, v in enumerate([2, 3, 4, 5, 6, 7, 8, 10, 12, 16]):
        init.append('\tpoke(g, %d, %d, 0);' % (v, 170 + k))
    for k, v in enumerate([1, 2, 3, 4, 8]):
        init.append('\tpoke(g, %d, %d, 0);' % (v, 180 + k))
    # TIMING masks: length at 290 + p, steps at 300 + p*16
    for p, pat in enumerate(C.MASKS):
        init.append('\tpoke(g, %d, %d, 0);' % (len(pat), 290 + p))
        for k, ch in enumerate(pat):
            init.append('\tpoke(g, %d, %d, 0);' % (1 if ch == 'x' else 0, 300 + p * 16 + k))
    # batch 3 tables
    for mi, ratios in enumerate(C.BODY_RATIOS):
        for n, r in enumerate(ratios):
            init.append('\tpoke(g, %r, %d, 0);' % (r, 500 + mi * 8 + n))
    for k, (_n, r) in enumerate(C.FM_RATIOS):
        init.append('\tpoke(g, %r, %d, 0);' % (r, 540 + k))
    for k, (_n, r) in enumerate(C.HELIX_RATIOS):
        init.append('\tpoke(g, %r, %d, 0);' % (r, 550 + k))
    for v, (_n, degs) in enumerate(C.MANTLE_VOICINGS):
        for i, dg in enumerate(degs):
            init.append('\tpoke(g, %d, %d, 0);' % (dg, 560 + v * 4 + i))
    for k, cps in enumerate(C.GEIGER_CPS):
        init.append('\tpoke(g, %r, %d, 0);' % (cps, 590 + k))
    for k, (_n, notes) in enumerate(C.REEL_CHORDS):
        init.append('\tpoke(g, %d, %d, 0);' % (len(notes), 630 + k))
        for i, nt in enumerate(notes):
            init.append('\tpoke(g, %d, %d, 0);' % (nt, 600 + k * 4 + i))
    # batch 4 tables
    for k in range(len(C.HALL_TYPES)):
        init.append('\tpoke(g, %r, %d, 0);' % (C.HALL_SCALE[k], 640 + k))
        init.append('\tpoke(g, %r, %d, 0);' % (C.HALL_DIFF[k], 650 + k))
        init.append('\tpoke(g, %r, %d, 0);' % (C.HALL_MOD[k], 660 + k))
    for tbl, at in ((C.ECHO_DIVS, 670), (C.PUMP_RATES, 760), (C.ST_SLICES, 770), (C.ST_LENS, 775)):
        for k, (_n, v) in enumerate(tbl):
            init.append('\tpoke(g, %r, %d, 0);' % (v, at + k))
    for k, v in enumerate(C.PRISM_IV):
        init.append('\tpoke(g, %d, %d, 0);' % (v, 780 + k))
    for k, (_n, notes) in enumerate(C.SYM_CHORDS):
        init.append('\tpoke(g, %d, %d, 0);' % (len(notes), 830 + k))
        for i, nt in enumerate(notes):
            init.append('\tpoke(g, %d, %d, 0);' % (nt, 800 + k * 4 + i))
    for v, fs in enumerate(C.VOWELS):
        for k, f in enumerate(fs):
            init.append('\tpoke(g, %d, %d, 0);' % (f, 840 + v * 3 + k))
    # batch 5 tables
    for k, (_n, degs) in enumerate(C.WEAVE_CHORDS):
        init.append('\tpoke(g, %d, %d, 0);' % (len(degs), 876 + k))
        for i, dg in enumerate(degs):
            init.append('\tpoke(g, %d, %d, 0);' % (dg, 850 + k * 5 + i))
    for tbl, at in ((C.GLACIER_WINS, 880), (C.GLACIER_TAKES, 885), (C.GLACIER_REGRAB, 890)):
        for k, (_n, v) in enumerate(tbl):
            init.append('\tpoke(g, %r, %d, 0);' % (v, at + k))
    # batch 6 tables
    for k, v in enumerate([0.08, 0.16, 0.5]):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 980 + k))
    for tbl, at in (([b[1] for b in C.CDJ_BEATS], 1110), ([b[1] for b in C.CDJ_LOOPB], 1120),
                    ([1116, 1188, 1277, 1356, 556, 441], 1130)):
        for k, v in enumerate(tbl):
            init.append('\tpoke(g, %r, %d, 0);' % (v, at + k))
    for k, v in enumerate([0.5, 1, 2, 4, 8, 16, 32, 0]):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 1040 + k))
    for k, v in enumerate([1, 2, 3, 4, 5, 6, 7, 8, 12, 16]):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 1050 + k))
    for k, v in enumerate([-1, -0.5, 0.5, 1, 2]):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 1060 + k))
    for k, v in enumerate([-0.6, 0.6, -0.25, 0.25, -0.85, 0.85]):
        init.append('\tpoke(g, %r, %d, 0);' % (v, 1070 + k))
    for tbl, at in (([1, 2, 4, 8], 1080), ([0.5, 1, 2], 1084), ([0, 4, 8, 16, 32], 1088), ([4, 2, 1], 1094), ([5, 8, 12], 1098)):
        for k, v in enumerate(tbl):
            init.append('\tpoke(g, %r, %d, 0);' % (v, at + k))
    lens = COMB_L + [x + 23 for x in COMB_L]
    alens = ALLPASS_L + [x + 23 for x in ALLPASS_L]
    off = 0
    for k, L in enumerate(lens):
        cap = int(L * REVERB_MAX_SCALE) + 1
        init.append('\tpoke(g, min(floor(%d * samplerate / 44100), %d), %d, 0);' % (L, cap, 20 + k))
        init.append('\tpoke(g, %d, %d, 0);' % (off, 60 + k))
        off += cap
    for k, L in enumerate(alens):
        cap = int(L * REVERB_MAX_SCALE) + 1
        init.append('\tpoke(g, min(floor(%d * samplerate / 44100), %d), %d, 0);' % (L, cap, 40 + k))
        init.append('\tpoke(g, %d, %d, 0);' % (off, 80 + k))
        off += cap
    assert off < 131072, off

    sm = C.slot_map()
    calls = []
    args = {
        'midicv': 'ctl, bus, st, mid, glob, q', 'miditrig': 'ctl, bus, st, mid, q',
        'pulse': 'ctl, bus, st, glob, q', 'macros': 'ctl, bus, st, q',
        'seq': 'ctl, bus, st, scales, glob, q', 'audioin': 'ctl, bus, st, glob, q', 'voice': 'ctl, bus, st, q',
        'bitbox': 'ctl, bus, st, q', 'drums': 'ctl, bus, st, q',
        'contour': 'ctl, bus, st, q', 'swarm': 'ctl, bus, st, glob, q',
        'toolbox': 'ctl, bus, st, q', 'fold': 'ctl, bus, st, q',
        'mixdesk': 'ctl, bus, st, dly, rv, glob, q', 'monitor': 'ctl, bus, st, glob, mon, q',
        'orbit': 'ctl, bus, st, glob, q', 'attract': 'ctl, bus, st, glob, q', 'perf': 'ctl, bus, st, glob, q',
        'follow': 'ctl, bus, st, q', 'build': 'ctl, bus, st, glob, q', 'slope': 'ctl, bus, st, q',
        'workout': 'ctl, bus, st, glob, q', 'marbles': 'ctl, bus, st, scales, glob, q',
        'entropy': 'ctl, bus, st, scales, glob, q', 'logic': 'ctl, bus, st, q', 'compare': 'ctl, bus, st, q',
        'edge': 'ctl, bus, st, q', 'flip': 'ctl, bus, st, q', 'count': 'ctl, bus, st, q',
        'timing': 'ctl, bus, st, tdl, glob, q',
        'titan': 'ctl, bus, st, glob, q', 'bodies': 'ctl, bus, st, glob, q', 'geiger': 'ctl, bus, st, glob, q',
        'vcfq': 'ctl, bus, st, q', 'lpg': 'ctl, bus, st, q', 'mantle': 'ctl, bus, st, scales, glob, q',
        'facet': 'ctl, bus, st, glob, q', 'helix': 'ctl, bus, st, glob, q', 'reel': 'ctl, bus, st, glob, q',
        'halls': 'ctl, bus, st, glob, q', 'echoes': 'ctl, bus, st, glob, q', 'ensemble': 'ctl, bus, st, q',
        'phaser': 'ctl, bus, st, q', 'heat': 'ctl, bus, st, q', 'bode': 'ctl, bus, st, q',
        'sympathy': 'ctl, bus, st, glob, q', 'vowel': 'ctl, bus, st, glob, q', 'pump': 'ctl, bus, st, glob, q',
        'stutter': 'ctl, bus, st, glob, q', 'prism': 'ctl, bus, st, glob, q', 'cassette': 'ctl, bus, st, q',
        'horizon': 'ctl, bus, st, q', 'twin': 'ctl, bus, st, q',
        'prime': 'ctl, bus, st, glob, q', 'terrain': 'ctl, bus, st, glob, q', 'tumbler': 'ctl, bus, st, scales, glob, q',
        'weave': 'ctl, bus, st, scales, glob, q', 'grains': 'ctl, bus, st, glob, q', 'glacier': 'ctl, bus, st, glob, q',
        'lattice': 'ctl, bus, st, q', 'cipher': 'ctl, bus, st, q',
        'sampler': 'ctl, bus, st, @F0@, glob, q', 'cdj': 'ctl, bus, st, @F0@, @F1@, glob, q', 'tape': 'ctl, bus, st, @F0@, glob, q',
        'spools': 'ctl, bus, st, glob, q', 'scribe': 'ctl, bus, st, scales, glob, q',
    }
    fmap, _nf = C.file_map()
    for m in C.MODULES:
        base, count = sm[m['id']]
        calls.append('// %s' % m['name'])
        # a module with files is called once per instance with its own buffers
        groups = [(base, base + count, args[m['id']])]
        if m.get('files'):
            groups = []
            for i in range(count):
                a = args[m['id']]
                for (mid, ii, f, k) in fmap:
                    if mid == m['id'] and ii == i:
                        a = a.replace('@F%d@' % f, 'f%d' % k)
                groups.append((base + i, base + i + 1, a))
        for (q0, q1, a) in groups:
            calls += call_block(m, q0, q1, a)
    rep = {'NP': C.NP, 'CAB': C.CAB, 'MAC': C.MAC, 'RUN': C.RUN, 'FIFO': C.FIFO, 'FIFOWR': C.FIFO_WR,
           'MOD': C.MOD, 'NMOD': C.NMOD, 'NS': C.NS, 'NSNO': C.NS * C.NO, 'NSNP': C.NS * C.NP, 'NS128': C.NS * C.ST,
           'DISP': C.DISP, 'NSCALES': len(C.SCALES), 'MONCUR': C.MON_CUR, 'MONHOLD': C.MON_HOLD, 'MONG': C.MON_G,
           'INIT': '\n'.join(init), 'CALLS': '\n'.join(calls), 'FILE_AT': C.FILE_AT, 'SCR': C.SCR, 'SCR_N': C.SCR_N, 'CDJC': C.CDJC, 'CDJ_DS': C.CDJ_DS,
           'FBUFS': '\n'.join('Buffer f%d;' % k for k in range(_nf))}
    for mid, (base, _n) in sm.items():
        rep['BASE_' + mid] = base
    fxm, fxtotal = C.fx_map()
    rep['FXTOTAL'] = fxtotal
    for mid, (base, size) in fxm.items():
        rep['FXB_' + mid] = base
        rep['FXS_' + mid] = size
    for k, v in rep.items():
        src = src.replace('@%s@' % k, str(v))
    import re
    assert not re.search(r'@[A-Za-z_]+@', src.split('\n', 3)[-1]), 'unfilled placeholder'
    import geninline
    return geninline.flatten(src)


# ------------------------------------------------------------------ jsui code
def ui_catalog():
    sm = C.slot_map()
    mods = []
    for m in C.MODULES:
        base, count = sm[m['id']]
        mods.append({k: m[k] for k in ('id', 'name', 'sub', 'color', 'count', 'w', 'knobs', 'ins', 'outs')}
                    | {'ui': m.get('ui', ''), 'base': base, 'files': m.get('files', 0)})
    return {'modules': mods, 'NP': C.NP, 'NI': C.NI, 'NO': C.NO, 'CAB': C.CAB, 'ACT': C.ACT,
            'MAC': C.MAC, 'NS': C.NS, 'RUN': C.RUN, 'MOD': C.MOD, 'NMOD': C.NMOD, 'FIFO': C.FIFO,
            'FIFO_WR': C.FIFO_WR, 'MON_CUR': C.MON_CUR, 'MON_HOLD': C.MON_HOLD, 'MON_G': C.MON_G,
            'DISP': C.DISP, 'NSCALES': len(C.SCALES), 'CTL_SIZE': C.CTL_SIZE, 'MON_SIZE': C.MON_SIZE,
            'scales': [s[0] for s in C.SCALES], 'PAT_AT': C.PAT_AT, 'FILE_AT': C.FILE_AT, 'SCR': C.SCR, 'SCR_N': C.SCR_N, 'CDJC': C.CDJC,
            'files': [[mid, i, f, k] for (mid, i, f, k) in C.file_map()[0]], 'NF': C.file_map()[1]}


def ui_code():
    src = '\n'.join(open(os.path.join(HERE, 'ui', f)).read() for f in ('rack_ui.js', 'displays.js', 'patterns.js', 'files.js', 'cdj.js'))
    cat = json.dumps(ui_catalog(), separators=(',', ':'))
    assert '/*@CATALOG@*/null' in src and '/*@PRESETS@*/[]' in src
    sys.path.insert(0, os.path.join(HERE, 'tools'))
    import presets
    pre = json.dumps(presets.build_presets(), separators=(',', ':'))
    return src.replace('/*@CATALOG@*/null', cat).replace('/*@PRESETS@*/[]', pre)


# ------------------------------------------------------------------ patchers
class Patch:
    def __init__(self):
        self.boxes = []
        self.lines = []
        self.n = 0

    def obj(self, text, x, y, ins, outs, outtype=None, w=None, **kw):
        self.n += 1
        bid = 'obj-%d' % self.n
        box = {"id": bid, "maxclass": "newobj", "text": text, "numinlets": ins, "numoutlets": outs,
               "outlettype": outtype if outtype is not None else [""] * outs,
               "patching_rect": [x, y, w or max(40, 7 * len(text) + 16), 22]}
        box.update(kw)
        self.boxes.append({"box": box})
        return bid

    def box(self, d):
        self.n += 1
        d = dict(d)
        d.setdefault("id", 'obj-%d' % self.n)
        self.boxes.append({"box": d})
        return d["id"]

    def msg(self, text, x, y, **kw):
        return self.box(dict(maxclass="message", text=text, numinlets=2, numoutlets=1, outlettype=[""],
                             patching_rect=[x, y, max(40, 7 * len(text) + 16), 22], **kw))

    def comment(self, text, rect, pres=None, **kw):
        d = dict(maxclass="comment", text=text, numinlets=1, numoutlets=0, patching_rect=list(rect), **kw)
        if pres:
            d.update(presentation=1, presentation_rect=list(pres))
        return self.box(d)

    def wire(self, a, ao, b, bi):
        self.lines.append({"patchline": {"source": [a, ao], "destination": [b, bi]}})


def param_attrs(longname, shortname, ptype=0, mn=None, mx=None, initial=None, enum=None, invisible=None,
                unitstyle=None):
    v = {"parameter_longname": longname, "parameter_shortname": shortname, "parameter_type": ptype}
    if mn is not None:
        v["parameter_mmin"] = mn
    if mx is not None:
        v["parameter_mmax"] = mx
    if initial is not None:
        v["parameter_initial_enable"] = 1
        v["parameter_initial"] = initial if isinstance(initial, list) else [initial]
    if enum is not None:
        v["parameter_enum"] = enum
    if invisible is not None:
        v["parameter_invisible"] = invisible
    if unitstyle is not None:
        v["parameter_unitstyle"] = unitstyle
    return {"valueof": v}


def device_patcher(boxes, lines, width, height, amxdtype, deps):
    now = int(os.environ.get('SOURCE_DATE_EPOCH', 1765065600))
    return {"patcher": {
        "fileversion": 1, "appversion": dict(APPVERSION), "classnamespace": "box",
        "rect": [100.0, 100.0, 1000.0, 700.0], "openrect": [0.0, 0.0, width, height],
        "bglocked": 0, "openinpresentation": 1, "default_fontface": 0,
        "default_fontname": "Ableton Sans Medium", "default_fontsize": 10.0,
        "gridonopen": 1, "gridsize": [8.0, 8.0], "gridsnaponopen": 1, "objectsnaponopen": 1,
        "statusbarvisible": 2, "toolbarvisible": 1, "lefttoolbarpinned": 0, "toptoolbarpinned": 0,
        "righttoolbarpinned": 0, "bottomtoolbarpinned": 0, "toolbars_unpinned_last_save": 0,
        "tallnewobj": 0, "boxanimatetime": 200, "enablehscroll": 1, "enablevscroll": 1,
        "devicewidth": width, "description": "", "digest": "", "tags": "", "style": "",
        "subpatcher_template": "", "autosave": 0,
        "boxes": boxes, "lines": lines,
        "dependency_cache": [{"name": n, "type": "TEXT", "implicit": 1} for n in deps],
        "latency": 0,
        "project": {"version": 1, "creationdate": now, "modificationdate": now,
                    "viewrect": [0.0, 0.0, 300.0, 500.0], "autoorganize": 1, "hideprojectwindow": 1,
                    "showdependencies": 1, "autolocalize": 0, "contents": {"patchers": {}},
                    "layout": {}, "searchpath": {}, "detailsvisible": 0, "amxdtype": amxdtype,
                    "readonly": 0, "devpathtype": 0, "devpath": ".", "sortmode": 0, "viewmode": 0},
        "parameters": {},
    }}


def gen_box(code, numins, numouts, rect):
    boxes = [{"box": {"id": "codebox", "maxclass": "codebox", "code": code, "fontface": 0,
                      "fontname": "<Monospaced>", "fontsize": 12.0,
                      "numinlets": numins, "numoutlets": numouts, "outlettype": [""] * numouts,
                      "patching_rect": [200.0, 40.0, 640.0, 760.0]}}]
    lines = []
    for i in range(numins):
        boxes.append({"box": {"id": "in_%d" % (i + 1), "maxclass": "newobj", "text": "in %d" % (i + 1),
                              "numinlets": 0, "numoutlets": 1, "outlettype": [""],
                              "patching_rect": [40.0, 40.0 + i * 40.0, 40.0, 22.0]}})
        lines.append({"patchline": {"source": ["in_%d" % (i + 1), 0], "destination": ["codebox", i]}})
    for o in range(numouts):
        boxes.append({"box": {"id": "out_%d" % (o + 1), "maxclass": "newobj", "text": "out %d" % (o + 1),
                              "numinlets": 1, "numoutlets": 0,
                              "patching_rect": [880.0, 60.0 + o * 40.0, 50.0, 22.0]}})
        lines.append({"patchline": {"source": ["codebox", o], "destination": ["out_%d" % (o + 1), 0]}})
    return {"id": "gen", "maxclass": "newobj", "text": "gen~", "numinlets": max(1, numins),
            "numoutlets": numouts, "outlettype": ["signal"] * numouts, "patching_rect": rect,
            "patcher": {"fileversion": 1, "appversion": dict(APPVERSION), "classnamespace": "dsp.gen",
                        "rect": [40.0, 40.0, 980.0, 860.0], "bglocked": 0, "openinpresentation": 0,
                        "default_fontsize": 12.0, "default_fontname": "Arial", "gridonopen": 1,
                        "gridsize": [15.0, 15.0], "boxes": boxes, "lines": lines}}


UI_JS = 'patchmind_rack_ui_v1.js'


def rack_device(gcode, ujs):
    P = Patch()
    W, H = 432, 169
    # DSP core ------------------------------------------------------------
    ph = P.obj('phasor~ 1n @lock 1', 40, 400, 2, 1, ["signal"])
    gen = P.box(gen_box(gcode, 9, 2, [40, 460, 300, 22]))
    out = P.obj('plugout~ 1 2', 40, 520, 2, 2, ["signal", "signal"])
    P.wire(ph, 0, gen, 0)
    # four stereo audio buses from PatchMind Audio Send devices
    for bi in range(4):
        for ci, side in enumerate('lr'):
            rv = P.obj('receive~ pm_aud%d%s' % (bi + 1, side), 120 + (bi * 2 + ci) * 110, 400, 1, 1, ["signal"])
            P.wire(rv, 0, gen, 1 + bi * 2 + ci)
    P.wire(gen, 0, out, 0)
    P.wire(gen, 1, out, 1)
    # shared buffers, bound to gen~ and the UI once the device is ready
    # sized by duration (ms) so they hold CTL_SIZE / MON_SIZE samples at any sample rate >= 22.05 kHz
    P.obj('buffer~ ---pmctl %d 1' % (C.CTL_SIZE * 1000 // 22050 + 20), 380, 400, 1, 2, ["float", "bang"])
    P.obj('buffer~ ---pmmon %d 1' % (C.MON_SIZE * 1000 // 22050 + 20), 380, 430, 1, 2, ["float", "bang"])
    td = P.obj('live.thisdevice', 600, 300, 1, 3, ["bang", "int", "int"])
    dl = P.obj('deferlow', 600, 330, 1, 1)
    tb = P.obj('t b b', 600, 360, 1, 2, ["bang", "bang"])
    # file buffers for SAMPLER / CDJ / TAPE (replace resizes them to the file; TAPE records into 64 s)
    fmap, nf = C.file_map()
    fbufs = []
    for (mid, i, f, k) in fmap:
        ms = 64000 if mid == 'tape' else 1000
        fb = P.obj('buffer~ ---pmf%d %d 2' % (k, ms), 380 + k * 130, 460, 1, 2, ["float", "bang"])
        fr = P.msg('fileready %d' % k, 380 + k * 130, 490)
        P.wire(fb, 1, fr, 0)
        fbufs.append((fb, fr))
    rebind = P.msg('ctl ---pmctl, mon ---pmmon' + ''.join(', f%d ---pmf%d' % (k, k) for k in range(nf)), 600, 390)
    names = P.msg('set_buffers ---pmctl ---pmmon' + ''.join(' ---pmf%d' % k for k in range(nf)), 800, 390)
    P.wire(td, 0, dl, 0)
    P.wire(dl, 0, tb, 0)
    P.wire(tb, 1, rebind, 0)
    P.wire(tb, 0, names, 0)
    P.wire(rebind, 0, gen, 0)
    # one writer into the control buffer for everything coming from Max
    pk = P.obj('peek~ ---pmctl 1 0', 380, 760, 3, 1, ["float"])
    # MIDI: this track (port 0) and PatchMind MIDI Send devices (ports 1-8)
    mi = P.obj('midiin', 40, 600, 1, 1, ["int"])
    p0 = P.obj('prepend 0', 40, 630, 1, 1)
    rs = P.obj('r pm_midi_bus', 140, 600, 0, 1)
    ex = P.obj('expr ($i1*256 + $i2 + 1) / 4096.', 40, 670, 2, 1)
    tr = P.obj('t b f b', 40, 700, 1, 3, ["bang", "float", "bang"])
    ct = P.obj('counter 0 %d' % 1023, 120, 730, 5, 4, ["int", "", "", "int"])
    ad = P.obj('+ %d' % C.FIFO, 120, 760, 2, 1, ["int"])
    pkk = P.obj('pack 0. 0', 40, 790, 2, 1)
    sw = P.msg('$2 $1', 40, 820)
    # unpack the 'port byte' pair explicitly: right element first (cold inlet)
    up = P.obj('unpack 0 0', 40, 650, 1, 2, ["int", "int"])
    P.wire(mi, 0, p0, 0)
    P.wire(p0, 0, up, 0)
    P.wire(rs, 0, up, 0)
    P.wire(up, 1, ex, 1)
    P.wire(up, 0, ex, 0)
    P.wire(ex, 0, tr, 0)
    P.wire(tr, 2, ct, 0)
    P.wire(ct, 0, ad, 0)
    P.wire(ad, 0, pkk, 1)
    P.wire(tr, 1, pkk, 0)
    P.wire(pkk, 0, sw, 0)
    P.wire(sw, 0, pk, 0)
    # then publish the write position so gen~ can catch up even if its read index drifted
    wx = P.obj('expr ($i1 + 1) / 4096.', 200, 760, 1, 1)
    wp = P.obj('pack %d 0.' % C.FIFO_WR, 200, 790, 2, 1)
    P.wire(ct, 0, wx, 0)
    P.wire(wx, 0, wp, 1)
    P.wire(tr, 0, wp, 0)
    P.wire(wp, 0, pk, 0)
    # transport running flag
    ps = P.obj('plugsync~', 600, 600, 1, 9, ["int", "int", "int", "float", "list", "float", "float", "int", "int"])
    chg = P.obj('change', 600, 630, 1, 3, ["", "int", "int"])
    pr = P.obj('prepend %d' % C.RUN, 600, 660, 1, 1)
    P.wire(ps, 0, chg, 0)
    P.wire(chg, 0, pr, 0)
    P.wire(pr, 0, pk, 0)
    lb = P.obj('loadbang', 700, 600, 1, 1, ["bang"])
    P.wire(lb, 0, ps, 0)
    noclip = P.msg('clip 0', 380, 730)
    P.wire(lb, 0, noclip, 0)
    P.wire(noclip, 0, pk, 0)
    # presentation: title, rack button, 8 macro dials, meter
    P.box(dict(maxclass="panel", numinlets=1, numoutlets=0, patching_rect=[900, 20, W, H],
               presentation=1, presentation_rect=[0, 0, W, H], bgcolor=[0.78, 0.79, 0.81, 1.0],
               bgfillcolor_type="gradient", bgfillcolor_color1=[0.86, 0.87, 0.89, 1.0],
               bgfillcolor_color2=[0.62, 0.64, 0.67, 1.0], bgfillcolor_angle=270.0,
               bgfillcolor_proportion=0.5, rounded=0, background=1))
    P.comment('PATCHMIND RACK', [900, 200, 200, 20], [10, 6, 220, 22], fontsize=16.0, fontface=3,
              textcolor=[0.12, 0.2, 0.36, 1.0])
    P.comment('native modular for Live', [900, 220, 200, 18], [12, 26, 200, 16], fontsize=9.5,
              textcolor=[0.25, 0.27, 0.3, 1.0])
    btn = P.box(dict(maxclass="live.text", text="OPEN RACK", texton="OPEN RACK", mode=0, numinlets=1,
                     numoutlets=2, outlettype=["", ""], parameter_enable=1,
                     patching_rect=[900, 250, 100, 24], presentation=1, presentation_rect=[300, 8, 120, 26],
                     varname="open_rack",
                     saved_attribute_attributes=param_attrs("Open Rack", "Open Rack", 2, 0, 1,
                                                            enum=["off", "on"], invisible=2),
                     bgoncolor=[0.18, 0.5, 0.85, 1.0], activebgoncolor=[0.18, 0.5, 0.85, 1.0]))
    for i in range(8):
        d = P.box(dict(maxclass="live.dial", numinlets=1, numoutlets=2, outlettype=["", "float"],
                       parameter_enable=1, varname="macro%d" % (i + 1),
                       patching_rect=[900 + i * 50, 300, 44, 48], presentation=1,
                       presentation_rect=[10 + i * 46, 60, 44, 48], showname=1, shownumber=1,
                       saved_attribute_attributes=param_attrs("Macro %d" % (i + 1), "Macro %d" % (i + 1), 0,
                                                              0.0, 100.0, 0.0, unitstyle=5)))
        sc = P.obj('/ 100.', 900 + i * 50, 360, 2, 1, ["float"])
        pp = P.obj('prepend %d' % (C.MAC + i), 900 + i * 50, 390, 1, 1)
        P.wire(d, 0, sc, 0)
        P.wire(sc, 0, pp, 0)
        P.wire(pp, 0, pk, 0)
    meter = P.box(dict(maxclass="live.meter~", numinlets=1, numoutlets=1, outlettype=["list"],
                       patching_rect=[380, 520, 10, 60], presentation=1, presentation_rect=[392, 60, 10, 98]))
    meter2 = P.box(dict(maxclass="live.meter~", numinlets=1, numoutlets=1, outlettype=["list"],
                        patching_rect=[400, 520, 10, 60], presentation=1, presentation_rect=[406, 60, 10, 98]))
    P.wire(gen, 0, meter, 0)
    P.wire(gen, 1, meter2, 0)
    P.comment('Drop an audio file on the left to load it into the SAMPLER, CDJ or TAPE you last pointed at. '
              'Patch in OPEN RACK; send other tracks\' MIDI with MIDI Send.',
              [900, 420, 400, 18], [206, 114, 180, 50], fontsize=8.5, textcolor=[0.2, 0.22, 0.25, 1.0],
              linecount=4)
    # the rack window: a subpatcher holding the jsui, opened by pcontrol
    sub = Patch()
    sin_ = sub.obj('inlet', 20, 20, 0, 1)
    jsui = sub.box({"id": "rackui", "maxclass": "jsui", "numinlets": 1, "numoutlets": 1, "outlettype": [""],
                    "filename": ujs, "border": 0, "patching_rect": [20, 60, RACK_W, RACK_H],
                    "presentation": 1, "presentation_rect": [0, 0, RACK_W, RACK_H]})
    sout = sub.obj('outlet', 20, 60 + RACK_H + 20, 1, 0)
    # files dropped on the rack window (a transparent drop zone over the jsui)
    dz = sub.box({"maxclass": "dropfile", "numinlets": 1, "numoutlets": 2, "outlettype": ["", ""], "ignoreclick": 1,
                  "patching_rect": [20, 60, RACK_W, RACK_H], "presentation": 1, "presentation_rect": [0, 0, RACK_W, RACK_H]})
    dzp = sub.obj('prepend filedropped', 20, 30, 1, 1)
    sub.wire(dz, 0, dzp, 0)
    sub.wire(dzp, 0, jsui, 0)
    sub.wire(sin_, 0, jsui, 0)
    sub.wire(jsui, 0, sout, 0)
    rack = P.box({"maxclass": "newobj", "text": "p PatchMind_Rack", "numinlets": 1, "numoutlets": 1,
                  "outlettype": [""], "patching_rect": [700, 460, 120, 22],
                  "patcher": {"fileversion": 1, "appversion": dict(APPVERSION), "classnamespace": "box",
                              "rect": [60.0, 80.0, 60.0 + RACK_W, 80.0 + RACK_H], "openrect": [0, 0, RACK_W, RACK_H],
                              "bglocked": 1, "openinpresentation": 1, "toolbarvisible": 0, "statusbarvisible": 0,
                              "enablehscroll": 0, "enablevscroll": 0, "title": "PatchMind Rack",
                              "boxes": sub.boxes, "lines": sub.lines}})
    pc = P.obj('pcontrol', 700, 430, 1, 1)
    op = P.msg('open', 700, 400)
    # live.text in button mode sends a bang, which fires the 'open' message
    P.wire(btn, 0, op, 0)
    P.wire(op, 0, pc, 0)
    P.wire(pc, 0, rack, 0)
    P.wire(names, 0, rack, 0)
    for (fb, fr) in fbufs:
        P.wire(fr, 0, rack, 0)
    # rack state: saved with the Live set as a hidden blob parameter
    pat = P.box({"maxclass": "newobj", "text": "pattr rackstate", "numinlets": 1, "numoutlets": 3,
                 "outlettype": ["", "", ""], "patching_rect": [700, 520, 100, 22], "parameter_enable": 1,
                 "varname": "rackstate",
                 "saved_attribute_attributes": param_attrs("Rack State", "Rack State", 3, invisible=1)})
    rt = P.obj('route state', 700, 490, 2, 2)
    pset = P.obj('prepend set', 820, 520, 1, 1)
    prs = P.obj('prepend restore', 700, 550, 1, 1)
    P.wire(rack, 0, rt, 0)
    P.wire(rt, 0, pset, 0)
    P.wire(pset, 0, pat, 0)
    P.wire(pat, 0, prs, 0)
    P.wire(prs, 0, rack, 0)
    # audio files: the window asks for one (askfile), or a file is dropped on the device
    rt3 = P.obj('route askfile', 1060, 580, 2, 2)
    P.wire(rack, 0, rt3, 0)
    odf = P.obj('opendialog sound', 1060, 610, 1, 2, ["", "bang"])
    P.wire(rt3, 0, odf, 0)
    pch = P.obj('prepend filechosen', 1060, 640, 1, 1)
    P.wire(odf, 0, pch, 0)
    P.wire(pch, 0, rack, 0)
    ldrop = P.box(dict(maxclass="live.drop", numinlets=1, numoutlets=2, outlettype=["", ""], parameter_enable=0,
                       patching_rect=[1200, 580, 120, 40], presentation=1, presentation_rect=[10, 114, 190, 48]))
    pdr = P.obj('prepend filedropped', 1200, 640, 1, 1)
    P.wire(ldrop, 0, pdr, 0)
    P.wire(pdr, 0, rack, 0)
    # file save / load
    sd = P.obj('savedialog', 820, 580, 1, 3, ["", "", "bang"])
    od = P.obj('opendialog', 940, 580, 1, 2, ["", "bang"])
    rt2 = P.obj('route savedialog opendialog', 700, 580, 3, 3)
    P.wire(rack, 0, rt2, 0)
    P.wire(rt2, 0, sd, 0)
    P.wire(rt2, 1, od, 0)
    psv = P.obj('prepend savefile', 820, 610, 1, 1)
    pld = P.obj('prepend loadfile', 940, 610, 1, 1)
    P.wire(sd, 0, psv, 0)
    P.wire(od, 0, pld, 0)
    P.wire(psv, 0, rack, 0)
    P.wire(pld, 0, rack, 0)
    return device_patcher(P.boxes, P.lines, W, H, 1768515945, [ujs])


def send_device():
    P = Patch()
    W, H = 150, 169
    mi = P.obj('midiin', 40, 40, 1, 1, ["int"])
    mo = P.obj('midiout', 40, 200, 1, 0)
    P.wire(mi, 0, mo, 0)
    menu = P.box(dict(maxclass="live.menu", numinlets=1, numoutlets=3, outlettype=["", "", "float"],
                      parameter_enable=1, varname="port", patching_rect=[200, 40, 100, 18], presentation=1,
                      presentation_rect=[10, 56, 120, 18],
                      saved_attribute_attributes=param_attrs("Send Port", "Port", 2, 0, 7, 0,
                                                             enum=["SEND %d" % i for i in range(1, 9)])))
    add = P.obj('+ 1', 200, 70, 2, 1, ["int"])
    pset = P.obj('prepend set', 200, 100, 1, 1)
    pp = P.obj('prepend 1', 40, 130, 1, 1)
    snd = P.obj('s pm_midi_bus', 40, 160, 1, 0)
    P.wire(menu, 0, add, 0)
    P.wire(add, 0, pset, 0)
    P.wire(pset, 0, pp, 0)
    P.wire(mi, 0, pp, 0)
    P.wire(pp, 0, snd, 0)
    # live.thisdevice fires once Live has restored the saved SEND choice (loadbang can fire before that)
    lb = P.obj('live.thisdevice', 300, 40, 1, 3, ["bang", "int", "int"])
    P.wire(lb, 0, menu, 0)
    P.box(dict(maxclass="panel", numinlets=1, numoutlets=0, patching_rect=[400, 20, W, H], presentation=1,
               presentation_rect=[0, 0, W, H], bgfillcolor_type="gradient",
               bgfillcolor_color1=[0.86, 0.87, 0.89, 1.0], bgfillcolor_color2=[0.62, 0.64, 0.67, 1.0],
               bgfillcolor_angle=270.0, bgfillcolor_proportion=0.5, background=1))
    P.comment('PATCHMIND', [400, 200, 140, 20], [10, 6, 130, 20], fontsize=14.0, fontface=3,
              textcolor=[0.12, 0.2, 0.36, 1.0])
    P.comment('MIDI SEND', [400, 220, 140, 18], [10, 26, 130, 16], fontsize=10.0, fontface=1,
              textcolor=[0.25, 0.27, 0.3, 1.0])
    P.comment('Pick the same SEND number on a MIDI-CV or MIDI DRUMS module in the rack. '
              'Notes still pass through to this track.', [400, 240, 140, 60], [10, 82, 130, 70],
              fontsize=9.0, textcolor=[0.2, 0.22, 0.25, 1.0], linecount=5)
    return device_patcher(P.boxes, P.lines, W, H, 1835887981, [])


def audio_send_device():
    P = Patch()
    W, H = 150, 169
    pin = P.obj('plugin~ 1 2', 40, 40, 2, 2, ["signal", "signal"])
    pout = P.obj('plugout~ 1 2', 40, 260, 2, 2, ["signal", "signal"])
    menu = P.box(dict(maxclass="live.menu", numinlets=1, numoutlets=3, outlettype=["", "", "float"],
                      parameter_enable=1, varname="bus", patching_rect=[240, 40, 100, 18], presentation=1,
                      presentation_rect=[10, 56, 120, 18],
                      saved_attribute_attributes=param_attrs("Audio Bus", "Bus", 2, 0, 3, 0,
                                                             enum=["BUS %d" % i for i in range(1, 5)])))
    thru = P.box(dict(maxclass="live.toggle", numinlets=1, numoutlets=1, outlettype=[""], parameter_enable=1,
                      varname="thru", patching_rect=[360, 40, 20, 20], presentation=1,
                      presentation_rect=[10, 84, 18, 18],
                      saved_attribute_attributes=param_attrs("Thru", "Thru", 2, 0, 1, 1, enum=["off", "on"])))
    P.comment('THRU (keep the track audible)', [390, 40, 120, 18], [32, 84, 110, 30], fontsize=9.0,
              textcolor=[0.2, 0.22, 0.25, 1.0], linecount=2)
    add = P.obj('+ 1', 240, 70, 2, 1, ["int"])
    lb = P.obj('live.thisdevice', 240, 10, 1, 3, ["bang", "int", "int"])
    P.wire(lb, 0, menu, 0)
    P.wire(lb, 0, thru, 0)
    P.wire(menu, 0, add, 0)
    for ci, side in enumerate('lr'):
        sp = P.obj('sprintf symout pm_aud%%d%s' % side, 240 + ci * 160, 100, 1, 1)
        ps = P.obj('prepend set', 240 + ci * 160, 130, 1, 1)
        snd = P.obj('send~ pm_aud1%s' % side, 40 + ci * 120, 160, 1, 0)
        P.wire(add, 0, sp, 0)
        P.wire(sp, 0, ps, 0)
        P.wire(ps, 0, snd, 0)
        P.wire(pin, ci, snd, 0)
        mul = P.obj('*~ 1.', 40 + ci * 120, 220, 2, 1, ["signal"])
        P.wire(pin, ci, mul, 0)
        P.wire(thru, 0, mul, 1)
        P.wire(mul, 0, pout, ci)
    P.box(dict(maxclass="panel", numinlets=1, numoutlets=0, patching_rect=[500, 20, W, H], presentation=1,
               presentation_rect=[0, 0, W, H], bgfillcolor_type="gradient",
               bgfillcolor_color1=[0.86, 0.87, 0.89, 1.0], bgfillcolor_color2=[0.62, 0.64, 0.67, 1.0],
               bgfillcolor_angle=270.0, bgfillcolor_proportion=0.5, background=1))
    P.comment('PATCHMIND', [500, 200, 140, 20], [10, 6, 130, 20], fontsize=14.0, fontface=3,
              textcolor=[0.12, 0.2, 0.36, 1.0])
    P.comment('AUDIO SEND', [500, 220, 140, 18], [10, 26, 130, 16], fontsize=10.0, fontface=1,
              textcolor=[0.25, 0.27, 0.3, 1.0])
    P.comment('Pick the same BUS on an AUDIO IN module in the rack.', [500, 240, 140, 40],
              [10, 118, 130, 40], fontsize=9.0, textcolor=[0.2, 0.22, 0.25, 1.0], linecount=3)
    return device_patcher(P.boxes, P.lines, W, H, 1633771873, [])


# ------------------------------------------------------------------ .amxd
def frozen_amxd(type_code, name, patcher, deps):
    """Frozen container: ampf/meta/ptch around an mx@c block holding the device
    JSON and each dependency, with a dlst/dire directory footer."""
    device_json = json.dumps(patcher, indent='\t').encode('utf-8') + b'\n\x00'
    mdat = 1577836800 + 2082844800

    def field(tag, payload):
        return tag.encode('ascii') + struct.pack('>I', 8 + len(payload)) + payload

    def ifield(tag, v):
        return field(tag, struct.pack('>I', v))

    def dire(fname, ftype, size, off, flag):
        raw = fname.encode('ascii')
        total = (len(raw) // 4 + 1) * 4
        f = (field('type', ftype.encode('ascii')) + field('fnam', raw + b'\x00' * (total - len(raw)))
             + ifield('sz32', size) + ifield('of32', off) + ifield('vers', 0) + ifield('flag', flag)
             + ifield('mdat', mdat))
        return b'dire' + struct.pack('>I', 8 + len(f)) + f

    region = bytearray(device_json)
    entries = [(name + '.amxd', 'JSON', len(device_json), 16, 0x11)]
    off = 16 + len(device_json)
    for fname, data in deps:
        entries.append((fname, 'TEXT', len(data), off, 0))
        region += data
        off += len(data)
    footer_offset = 16 + len(region)
    dires = b''.join(dire(*e) for e in entries)
    footer = b'dlst' + struct.pack('>I', 8 + len(dires)) + dires
    mxc = b'mx@c' + struct.pack('>I', 16) + struct.pack('>Q', footer_offset) + bytes(region) + footer
    head = (b'ampf' + struct.pack('<I', 4) + type_code + b'meta' + struct.pack('<I', 4)
            + struct.pack('<I', 7) + b'ptch' + struct.pack('<I', len(mxc)))
    return head + mxc


def plain_amxd(type_code, patcher):
    js = json.dumps(patcher, indent='\t').encode('utf-8') + b'\n\x00'
    return (b'ampf' + struct.pack('<I', 4) + type_code + b'meta' + struct.pack('<I', 4) + b'\x00' * 4
            + b'ptch' + struct.pack('<I', len(js)) + js)


def main():
    os.makedirs(DIST, exist_ok=True)
    gcode = gen_code()
    ujs = ui_code()
    open(os.path.join(DIST, 'rack.genexpr'), 'w').write(gcode)
    open(os.path.join(DIST, 'rack_ui.js'), 'w').write(ujs)
    rack = rack_device(gcode, UI_JS)
    data = frozen_amxd(b'iiii', 'PatchMind Rack', rack, [(UI_JS, ujs.encode('utf-8'))])
    open(os.path.join(DIST, 'PatchMind Rack.amxd'), 'wb').write(data)
    send = send_device()
    data2 = plain_amxd(b'mmmm', send)
    open(os.path.join(DIST, 'PatchMind MIDI Send.amxd'), 'wb').write(data2)
    data3 = plain_amxd(b'aaaa', audio_send_device())
    open(os.path.join(DIST, 'PatchMind Audio Send.amxd'), 'wb').write(data3)
    import presets
    npre = presets.write_files(os.path.join(DIST, 'presets'))
    print('wrote %d presets' % npre)
    print('built PatchMind Rack.amxd (%d bytes), PatchMind MIDI Send.amxd (%d bytes)' % (len(data), len(data2)))


if __name__ == '__main__':
    main()
