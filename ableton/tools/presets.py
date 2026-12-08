"""PatchMind Rack factory presets.

Each preset is written as a patch: modules (with knob settings in the units the
panel shows), cables by jack name, and knob modulation routes. build.py embeds
them in the rack window's PRESETS menu and writes each one as a .pmrack file
that the LOAD button opens.

Values: lists take the choice name, 'exp' / 'lin' / 'int' knobs take the value
in the panel's unit (Hz, ms, s, st ...), 'pct' knobs take percent (0-100),
anything else takes ('raw', 0..1).
"""
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import catalog as C  # noqa: E402

TYPES = {m['id']: (i, m) for i, m in enumerate(C.MODULES)}
SLOTS = C.slot_map()
RACK_X0, GAP = 10, 4


def norm(kn, v):
    f = kn['fmt']
    if isinstance(v, tuple) and v[0] == 'raw':
        return float(v[1])
    t = f[0]
    if t in ('list', 'orate', 'morph'):
        items = [str(x) for x in f[1]]
        i = items.index(str(v)) if not isinstance(v, int) else v
        return i / max(1, len(items) - 1)
    if t == 'pct':
        return v / 100.0
    if t == 'exp':
        return math.log(v / f[1]) / math.log(f[2] / f[1])
    if t in ('lin', 'int', 'note'):
        return (v - f[1]) / (f[2] - f[1])
    raise ValueError('use raw for %s %s' % (kn['key'], t))


class Preset:
    def __init__(self, name, cat, color):
        self.name, self.cat, self.color = name, cat, color
        self.mods = []          # [id, i, row, vals]
        self.cables = {}
        self.routes = []
        self.used = {}

    def mod(self, mid, row=0, **knobs):
        ti, T = TYPES[mid]
        i = self.used.get(mid, 0)
        assert i < T['count'], 'too many ' + mid
        self.used[mid] = i + 1
        vals = [0.0] * C.NP
        for k, kn in enumerate(T['knobs']):
            vals[k] = kn['def']
        if T.get('ui') == 'steps':
            for k in range(16):
                vals[16 + k] = [0, 2, 4, 0, 7, 4, 2, 9, 0, 4, 7, 11, 9, 7, 4, 2][k] / 14
                vals[32 + k] = 0 if k % 4 == 3 else 1
                vals[48 + k] = 1 if k % 8 == 0 else 0
        h = [mid, i, row, vals]
        self.mods.append(h)
        self.set(h, **knobs)
        return h

    def set(self, h, **knobs):
        T = TYPES[h[0]][1]
        keys = {kn['key']: k for k, kn in enumerate(T['knobs'])}
        for key, v in knobs.items():
            assert key in keys, '%s has no knob %s' % (h[0], key)
            k = keys[key]
            h[3][k] = max(0.0, min(1.0, norm(T['knobs'][k], v)))

    def steps(self, h, notes=None, gates=None, accents=None):
        for k in range(16):
            if notes is not None:
                h[3][16 + k] = notes[k % len(notes)] / 14
            if gates is not None:
                h[3][32 + k] = float(gates[k % len(gates)])
            if accents is not None:
                h[3][48 + k] = float(accents[k % len(accents)])

    @staticmethod
    def slot(h):
        return SLOTS[h[0]][0] + h[1]

    @staticmethod
    def jack(h, name, kind):
        T = TYPES[h[0]][1]
        names = [j[0] for j in T[kind]]
        assert name in names, '%s has no %s %s (%s)' % (h[0], kind, name, names)
        return names.index(name)

    def cable(self, src, out, dst, inp):
        o = self.jack(src, out, 'outs')
        i = self.jack(dst, inp, 'ins')
        assert self.slot(dst) * C.NI + i not in self.cables, '%s: %s %s already patched' % (self.name, dst[0], inp)
        self.cables[self.slot(dst) * C.NI + i] = self.slot(src) * C.NO + o

    def route(self, src, out, dst, key, depth=0.3, steps=0):
        o = self.jack(src, out, 'outs')
        T = TYPES[dst[0]][1]
        k = [kn['key'] for kn in T['knobs']].index(key)
        self.routes.append((self.slot(src) * C.NO + o, self.slot(dst), k, depth, steps))

    def state(self):
        a = [2, len(self.mods)]
        xs = {0: RACK_X0, 1: RACK_X0}
        for mid, i, row, vals in self.mods:
            ti, T = TYPES[mid]
            a += [ti, i, xs[row], row]
            xs[row] += T['w'] + GAP
            a += [round(v, 4) for v in vals]
        a.append(len(self.cables))
        for k in sorted(self.cables):
            a += [k, self.cables[k]]
        a.append(85)
        a.append(len(self.routes))
        for src, slot, k, depth, steps in self.routes:
            a += [src, slot, k, int(round(depth * 1000)), steps]
        return a


PRESETS = []


def preset(name, cat, color):
    def deco(fn):
        p = Preset(name, cat, color)
        fn(p)
        PRESETS.append(p)
        return fn
    return deco


def out_mix(p, chans, row=1, echo_time=0.5, plate=0.6, master=75):
    """MIX DESK and MONITOR at the end of row `row`. chans: [(module, out, level%, pan%, echo%, plate%)]"""
    mx = p.mod('mixdesk', row, master=master, psize=plate * 100, dtime=('raw', echo_time))
    for n, (h, out, lev, pan, ea, pb) in enumerate(chans):
        p.set(mx, **{'lev%d' % (n + 1): lev, 'pan%d' % (n + 1): pan, 'sa%d' % (n + 1): ea, 'sb%d' % (n + 1): pb})
        p.cable(h, out, mx, 'CH %d' % (n + 1))
    for n in range(len(chans), 6):
        p.set(mx, **{'lev%d' % (n + 1): 0})
    mo = p.mod('monitor', row)
    p.cable(mx, 'L', mo, 'L')
    p.cable(mx, 'R', mo, 'R')
    return mx


def stereo_out(p, h, row=1, level=80):
    """Straight to MONITOR for stereo effect chains (no mix desk)."""
    mo = p.mod('monitor', row, level=level)
    p.cable(h, 'L', mo, 'L')
    p.cable(h, 'R', mo, 'R')
    return mo


def keyboard(p, row=0, glide=1):
    return p.mod('midicv', row, glide=glide)


def mono_to_stereo_fx(p, src, out, chain, row=0):
    """Run a mono source into a chain of stereo effects; returns the last effect."""
    prev, po = src, out
    first = True
    for fx in chain:
        p.cable(prev, po, fx, 'L')
        if not first:
            p.cable(prev, 'R', fx, 'R')
        prev, po, first = fx, 'L', False
    return prev


# ================================================================ BASS
@preset('Acid Line', 'BASS', '#e8532f')
def _(p):
    pu = p.mod('pulse', 0)
    sq = p.mod('seq', 0, len=16, oct=-1, scale='MINOR', glen=55)
    p.steps(sq, notes=[0, 0, 7, 0, 3, 0, 10, 5, 0, 12, 0, 3, 7, 0, 5, 3],
            gates=[1, 1, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 0, 1, 1], accents=[1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0])
    vo = p.mod('voice', 0, model='ACID', wave=('raw', 0.0), cut=380, res=72, envamt=62, att=1, dec=260, sus=10, rel=90, drive=30, glide=40, level=70, accent=70)
    p.cable(pu, '16TH', sq, 'CLK')
    p.cable(sq, 'PITCH', vo, 'PITCH')
    p.cable(sq, 'GATE', vo, 'GATE')
    ht = p.mod('heat', 1, model='TAPE', drive=30, tone=-0.2, level=70, mix=70)
    p.cable(vo, 'OUT', ht, 'L')
    out_mix(p, [(ht, 'L', 80, 50, 25, 10)], echo_time=0.4)


@preset('Titan Wobble', 'BASS', '#ff3f7a')
def _(p):
    cv = keyboard(p, glide=20)
    ti = p.mod('titan', 0, t1='GROWL', p1=30, t2='SAW>SQR', mix2=30, uni=18, sub=60, cut=300, res=30, env=25,
               wrate='1/8', wcut=60, wpos=40, wshape='SINE', drive=45, level=65)
    p.cable(cv, 'PITCH', ti, 'PITCH')
    p.cable(cv, 'GATE', ti, 'GATE')
    p.cable(cv, 'VEL', ti, 'VEL')
    en = p.mod('ensemble', 1, mode='DIMENSION', depth=40, mix=30)
    p.cable(ti, 'OUT', en, 'L')
    stereo_out(p, en)


@preset('Sub Reese', 'BASS', '#ff3f7a')
def _(p):
    cv = keyboard(p, glide=60)
    ti = p.mod('titan', 0, t1='SUPER', p1=15, t2='SAW>SQR', p2=0, mix2=45, uni=32, sub=70, cut=520, res=20, env=10,
               wrate='1 BAR' if '1 BAR' in C.WO_RATES else 'BAR', wcut=25, wpos=20, drive=35, level=65)
    p.cable(cv, 'PITCH', ti, 'PITCH')
    p.cable(cv, 'GATE', ti, 'GATE')
    tw = p.mod('twin', 1, mode='LP', poles='24 dB', cutoff=1800, spread=0.3, motion=30, rate=0.1, mix=100)
    p.cable(ti, 'OUT', tw, 'L')
    stereo_out(p, tw)


@preset('FM Pluck Bass', 'BASS', '#5fd0e8')
def _(p):
    cv = keyboard(p)
    fa = p.mod('facet', 0, alg='STACK', r2='1', r3='0.5', r4='2', fb=10, bright=55, velfm=50, atk=1, dec=420, sus=20,
               rel=120, mdec=140, tone=2400, oct=-1, level=70)
    p.cable(cv, 'PITCH', fa, 'PITCH')
    p.cable(cv, 'GATE', fa, 'GATE')
    p.cable(cv, 'VEL', fa, 'VEL')
    pm = p.mod('pump', 1, glue=40, ott=20, pump=35, rate='1/4', gain=60)
    p.cable(fa, 'OUT', pm, 'L')
    stereo_out(p, pm)


@preset('Talking Bass', 'BASS', '#ff8fb8')
def _(p):
    cv = keyboard(p, glide=30)
    ti = p.mod('titan', 0, t1='SAW>SQR', p1=60, mix2=20, uni=10, sub=50, cut=2200, res=15, env=10, wcut=0, wpos=0, drive=30, level=60)
    p.cable(cv, 'PITCH', ti, 'PITCH')
    p.cable(cv, 'GATE', ti, 'GATE')
    ob = p.mod('orbit', 0)
    vw = p.mod('vowel', 1, vowel=10, shift=0.0, res=1.8, drive=1.2, mix=100)
    p.cable(ti, 'OUT', vw, 'L')
    p.route(ob, 'O1', vw, 'vowel', depth=0.45)
    stereo_out(p, vw)


# ================================================================ KEYS AND LEADS
@preset('Warm Ladder Lead', 'LEAD', '#e8532f')
def _(p):
    cv = keyboard(p, glide=25)
    vo = p.mod('voice', 0, model='LADDER', wave=('raw', 0.15), btune=7, blev=35, sub=20, cut=1400, res=35, envamt=40,
               att=4, dec=600, sus=60, rel=300, drive=20, level=65)
    for a, b in (('PITCH', 'PITCH'), ('GATE', 'GATE'), ('VEL', 'VEL')):
        p.cable(cv, a, vo, b)
    sw = p.mod('swarm', 0, rate=0.2, depth=40)
    p.route(sw, 'DRIFT', vo, 'cut', depth=0.12)
    en = p.mod('ensemble', 1, mode='CHORUS', rate=0.4, depth=45, mix=40)
    p.cable(vo, 'OUT', en, 'L')
    ec = p.mod('echoes', 1, mode='TAPE', sync='SYNC', div='1/4.', fb=35, mix=25)
    p.cable(en, 'L', ec, 'L')
    p.cable(en, 'R', ec, 'R')
    stereo_out(p, ec)


@preset('FM Electric Piano', 'KEYS', '#5fd0e8')
def _(p):
    cv = keyboard(p)
    fa = p.mod('facet', 0, alg='2 PAIRS', r2='1', r3='1', r4='14', fb=0, bright=38, velfm=70, atk=2, dec=1800, sus=25,
               rel=450, mdec=380, tone=4200, oct=0, level=65)
    for a, b in (('PITCH', 'PITCH'), ('GATE', 'GATE'), ('VEL', 'VEL')):
        p.cable(cv, a, fa, b)
    ph = p.mod('phaser', 1, stages='4', rate=0.35, depth=40, regen=20, mix=60)
    p.cable(fa, 'OUT', ph, 'L')
    ha = p.mod('halls', 1, type='ROOM', decay=1.2, mix=22)
    p.cable(ph, 'L', ha, 'L')
    p.cable(ph, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('West Coast Pluck', 'LEAD', '#c86bff')
def _(p):
    cv = keyboard(p)
    hx = p.mod('helix', 0, ratio='2', fm=30, timbre=35, sym=10, seqamt=55, seqlen='8', tone=2600, env='PLUCK', decay=450, level=65)
    p.cable(cv, 'PITCH', hx, 'PITCH')
    p.cable(cv, 'GATE', hx, 'GATE')
    ec = p.mod('echoes', 1, mode='PING-PONG', sync='SYNC', div='1/8.', fb=45, tone=3500, mix=30)
    p.cable(hx, 'OUT', ec, 'L')
    ha = p.mod('halls', 1, type='PLATE', decay=2.2, mix=20)
    p.cable(ec, 'L', ha, 'L')
    p.cable(ec, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Brass Section', 'KEYS', '#c98b4a')
def _(p):
    cv = keyboard(p)
    re = p.mod('reel', 0, tape='BRASS', chord='5TH', att=0.8, rel=300, len=10, wow=15, flut=10, age=20, tone=5000, oct=0, level=60)
    p.cable(cv, 'PITCH', re, 'PITCH')
    p.cable(cv, 'GATE', re, 'GATE')
    en = p.mod('ensemble', 1, mode='STRINGS', depth=35, mix=35)
    p.cable(re, 'OUT', en, 'L')
    ha = p.mod('halls', 1, type='HALL', decay=2.5, mix=25)
    p.cable(en, 'L', ha, 'L')
    p.cable(en, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Poly Strings', 'KEYS', '#ff8a5c')
def _(p):
    """Four MIDI-CV voices share each chord: VOICE 1-4 into four analog voices."""
    vos = []
    for n in range(4):
        cv = p.mod('midicv', 0, poly=str(n + 1))
        vo = p.mod('voice', 0 if n < 2 else 1, model='LADDER', wave=('raw', 0.15), btune=7, blev=40, sub=10, cut=1900, res=20,
                   envamt=25, att=180, dec=900, sus=75, rel=900, drive=8, level=55)
        for a, b in (('PITCH', 'PITCH'), ('GATE', 'GATE'), ('VEL', 'VEL')):
            p.cable(cv, a, vo, b)
        vos.append(vo)
    mx = out_mix(p, [(v, 'OUT', 70, (20, 80, 35, 65)[n], 10, 45) for n, v in enumerate(vos)])


@preset('Chip Arpeggio', 'ARP', '#3fc46c')
def _(p):
    pu = p.mod('pulse', 0)
    wv = p.mod('weave', 0, root='A', scale='MINOR', chord='7TH', pat1='UP-DOWN', pat2='CONVERGE', oct1=2, oct2=1, div2='1:2', glen=45, drop2=-1)
    p.cable(pu, '16TH', wv, 'CLK')
    p.cable(pu, 'BAR', wv, 'RST')
    bb = p.mod('bitbox', 0, wave='PULSE 25', oct=-1, decay=('raw', 0.35), level=('raw', 0.45))
    p.cable(wv, 'PITCH1', bb, 'PITCH')
    p.cable(wv, 'GATE1', bb, 'GATE')
    fa = p.mod('facet', 1, alg='STACK', r2='1', r3='2', r4='1', bright=25, atk=2, dec=300, sus=10, rel=150, mdec=150, tone=1800, oct=-1, level=55)
    p.cable(wv, 'PITCH2', fa, 'PITCH')
    p.cable(wv, 'GATE2', fa, 'GATE')
    out_mix(p, [(bb, 'OUT', 55, 35, 30, 15), (fa, 'OUT', 75, 65, 10, 20)], echo_time=0.375)


@preset('Weave Duet', 'ARP', '#a0e86f')
def _(p):
    pu = p.mod('pulse', 0)
    wv = p.mod('weave', 0, root='D', scale='DORIAN', chord='9TH', pat1='UP', pat2='THUMB', oct1=2, oct2=2, div2='1:3', glen=60, drop2=0)
    p.cable(pu, '16TH', wv, 'CLK')
    v1 = p.mod('voice', 0, model='SEM', wave=('raw', 0.0), cut=1800, res=20, envamt=35, att=2, dec=280, sus=20, rel=200, level=55)
    p.cable(wv, 'PITCH1', v1, 'PITCH')
    p.cable(wv, 'GATE1', v1, 'GATE')
    hx = p.mod('helix', 1, ratio='3/2', fm=20, timbre=20, env='PLUCK', decay=700, tone=2000, level=55)
    p.cable(wv, 'PITCH2', hx, 'PITCH')
    p.cable(wv, 'GATE2', hx, 'GATE')
    out_mix(p, [(v1, 'OUT', 70, 30, 25, 25), (hx, 'OUT', 70, 70, 35, 30)], echo_time=0.5)


@preset('Spools Drift', 'AMBIENT', '#b9875a')
def _(p):
    """Play a few notes: Spools grabs them into six loops that drift apart and refresh on the bar."""
    cv = keyboard(p, glide=40)
    vo = p.mod('voice', 0, model='LADDER', wave=('raw', 0.25), cut=1600, res=15, envamt=20, att=60, dec=900, sus=60,
               rel=1400, level=60)
    for a, b in (('PITCH', 'PITCH'), ('GATE', 'GATE'), ('VEL', 'VEL')):
        p.cable(cv, a, vo, b)
    sp = p.mod('spools', 1, refresh=25, degrade=35, wow=35, tone=2600, dry=45, level=70)
    p.cable(vo, 'OUT', sp, 'IN')
    ha = p.mod('halls', 1, type='CLOUD', decay=7, mix=35)
    p.cable(sp, 'L', ha, 'L')
    p.cable(sp, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Scribe Melody', 'GENERATIVE', '#8fd14f')
def _(p):
    """A drawn gesture plays a melody and sweeps the filter: draw a new one on Scribe's screen."""
    sc = p.mod('scribe', 0, len='2 BARS', rate='1/8', dens=55, range='8', scale='MINOR', root='A', oct=0, smooth=25)
    vo = p.mod('voice', 0, model='LADDER', wave=('raw', 0.1), cut=1200, res=30, envamt=45, att=3, dec=350, sus=30,
               rel=250, level=60)
    p.cable(sc, 'PITCH', vo, 'PITCH')
    p.cable(sc, 'GATE', vo, 'GATE')
    p.cable(sc, 'VEL', vo, 'VEL')
    p.route(sc, 'Y', vo, 'cut', depth=0.25)
    ec = p.mod('echoes', 1, mode='TAPE', sync='SYNC', div='1/8.', fb=40, mix=30)
    p.cable(vo, 'OUT', ec, 'L')
    stereo_out(p, ec)


# ================================================================ PADS AND AMBIENT
@preset('Mantle Dawn', 'AMBIENT', '#7a9cff')
def _(p):
    pu = p.mod('pulse', 0)
    wo = p.mod('workout', 0)
    p.set(wo, r1='4BAR')
    p.cable(pu, '16TH', wo, 'CLK')
    ma = p.mod('mantle', 0, root='D', scale='DORIAN', voicing='OPEN', oct=3, color=25, beat=6, drift=45, breath=50, rate=18,
               tone=1100, air=15, sub=20, glide=2500, width=80, level=60)
    p.cable(wo, 'O1', ma, 'NEXT')
    ca = p.mod('cassette', 1, age=45, wow=55, flutter=25, warp=30, hiss=12, drop=8, mix=100)
    p.cable(ma, 'L', ca, 'L')
    p.cable(ma, 'R', ca, 'R')
    ha = p.mod('halls', 1, type='HALL', decay=6, size=70, damp=55, pre=40, mod=40, mix=40)
    p.cable(ca, 'L', ha, 'L')
    p.cable(ca, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Reel Strings', 'PAD', '#c98b4a')
def _(p):
    cv = keyboard(p)
    re = p.mod('reel', 0, tape='STRINGS', chord='MIN', att=1.2, rel=900, len=8, wow=30, flut=15, age=30, tone=4500, oct=0, level=60)
    p.cable(cv, 'PITCH', re, 'PITCH')
    p.cable(cv, 'GATE', re, 'GATE')
    ca = p.mod('cassette', 1, age=30, wow=25, flutter=20, warp=10, hiss=8, drop=0, mix=100)
    p.cable(re, 'OUT', ca, 'L')
    ha = p.mod('halls', 1, type='HALL', decay=4, size=60, mix=35)
    p.cable(ca, 'L', ha, 'L')
    p.cable(ca, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Tape Choir', 'PAD', '#c98b4a')
def _(p):
    cv = keyboard(p)
    re = p.mod('reel', 0, tape='CHOIR', chord='OFF', att=1.5, rel=1400, len=12, wow=40, flut=20, age=45, tone=3600, oct=0, level=60)
    p.cable(cv, 'PITCH', re, 'PITCH')
    p.cable(cv, 'GATE', re, 'GATE')
    ha = p.mod('halls', 1, type='CATHEDRAL', decay=7, size=75, damp=60, pre=60, shim=12, mix=45)
    p.cable(re, 'OUT', ha, 'L')
    stereo_out(p, ha)


@preset('Glacier Field', 'AMBIENT', '#9ad8ff')
def _(p):
    cv = keyboard(p)
    re = p.mod('reel', 0, tape='FLUTE', chord='5TH', att=1, rel=1200, wow=35, age=25, tone=3800, level=70)
    p.cable(cv, 'PITCH', re, 'PITCH')
    p.cable(cv, 'GATE', re, 'GATE')
    gl = p.mod('glacier', 1, stretch=14, win='500ms', take='4s', auto='8 BAR', drift=35, tone=2400, dry=45, level=80)
    p.cable(re, 'OUT', gl, 'IN')
    ho = p.mod('horizon', 1, size=280, gravity=70, damp=2200, chaos=25, warp=40, mix=35)
    p.cable(gl, 'L', ho, 'L')
    p.cable(gl, 'R', ho, 'R')
    ha = p.mod('halls', 1, type='CLOUD', decay=9, mix=40)
    p.cable(ho, 'L', ha, 'L')
    p.cable(ho, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Horizon Drone', 'AMBIENT', '#5a7bff')
def _(p):
    ma = p.mod('mantle', 0, root='A', scale='MINOR', voicing='OCTAVES', oct=2, color=60, beat=10, drift=50, breath=35,
               rate=40, tone=700, air=25, sub=35, level=55)
    bo = p.mod('bode', 0, shift=0.6, mode='STEREO', fb=40, dtime=700, tone=3000, mix=35)
    p.cable(ma, 'L', bo, 'L')
    p.cable(ma, 'R', bo, 'R')
    ho = p.mod('horizon', 1, size=420, gravity=98, damp=1600, chaos=35, warp=50, mix=55)
    p.cable(bo, 'L', ho, 'L')
    p.cable(bo, 'R', ho, 'R')
    stereo_out(p, ho, level=85)


@preset('Disintegration Loop', 'AMBIENT', '#c9a46b')
def _(p):
    cv = keyboard(p)
    re = p.mod('reel', 0, tape='STRINGS', chord='MAJ', att=1, rel=1500, len=12, wow=45, flut=30, age=55, tone=3000, level=60)
    p.cable(cv, 'PITCH', re, 'PITCH')
    p.cable(cv, 'GATE', re, 'GATE')
    ca = p.mod('cassette', 0, age=70, wow=60, flutter=35, warp=50, hiss=25, drop=45, mix=100)
    p.cable(re, 'OUT', ca, 'L')
    ec = p.mod('echoes', 1, mode='TAPE', sync='SYNC', div='1 BAR', fb=80, wow=50, drive=45, tone=2200, mix=45)
    p.cable(ca, 'L', ec, 'L')
    p.cable(ca, 'R', ec, 'R')
    ha = p.mod('halls', 1, type='HALL', decay=8, damp=70, mix=40)
    p.cable(ec, 'L', ha, 'L')
    p.cable(ec, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Grain Cloud Pad', 'PAD', '#d9c48f')
def _(p):
    cv = keyboard(p, glide=80)
    vo = p.mod('voice', 0, model='JOVE', wave=('raw', 0.7), btune=12, blev=40, cut=1600, res=15, envamt=20, att=600,
               dec=1500, sus=80, rel=2500, level=55)
    p.cable(cv, 'PITCH', vo, 'PITCH')
    p.cable(cv, 'GATE', vo, 'GATE')
    gr = p.mod('grains', 1, size=180, dens=22, pos=30, spray=55, pitch=0, prand=8, fb=25, width=90, mix=70)
    p.cable(vo, 'OUT', gr, 'IN')
    ha = p.mod('halls', 1, type='CLOUD', decay=6, shim=20, mix=40)
    p.cable(gr, 'L', ha, 'L')
    p.cable(gr, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Phase Drift Pad', 'PAD', '#b48cff')
def _(p):
    cv = keyboard(p, glide=40)
    vo = p.mod('voice', 0, model='PROPHECY', wave=('raw', 0.5), btune=-12, blev=45, sub=10, cut=2200, res=20, envamt=25,
               att=900, dec=2000, sus=75, rel=2200, level=55)
    p.cable(cv, 'PITCH', vo, 'PITCH')
    p.cable(cv, 'GATE', vo, 'GATE')
    ph = p.mod('phaser', 1, stages='12', rate=0.06, depth=80, center=700, spread=40, regen=55, stereo=120, mix=100)
    p.cable(vo, 'OUT', ph, 'L')
    ha = p.mod('halls', 1, type='HALL', decay=5, mix=35)
    p.cable(ph, 'L', ha, 'L')
    p.cable(ph, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Sympathy Harp', 'AMBIENT', '#d9a6ff')
def _(p):
    pu = p.mod('pulse', 0)
    en = p.mod('entropy', 0)
    p.set(en, scale='PENTA', root='E', dens=45, lock=70)
    p.cable(pu, '8TH', en, 'CLK')
    bo = p.mod('bodies', 0, model='STRING', bright=45, decay=55, pos=25, struct=10, damp=30, oct=0, level=55)
    p.cable(en, 'PITCH', bo, 'PITCH')
    p.cable(en, 'TRIG', bo, 'TRIG')
    sy = p.mod('sympathy', 1, root='E', chord='SUS', oct=3, body='HARP', decay=5, bright=40, spread=80, excite=35, mix=45)
    p.cable(bo, 'OUT', sy, 'L')
    ha = p.mod('halls', 1, type='PLATE', decay=3.5, mix=30)
    p.cable(sy, 'L', ha, 'L')
    p.cable(sy, 'R', ha, 'R')
    stereo_out(p, ha)


# ================================================================ GENERATIVE
@preset('Marbles Garden', 'GENERATIVE', '#ffb347')
def _(p):
    pu = p.mod('pulse', 0)
    mb = p.mod('marbles', 0)
    p.set(mb, scale='PENTA', jitter=30, deja=60)
    p.cable(pu, '16TH', mb, 'CLK')
    bo = p.mod('bodies', 0, model='MARIMBA', bright=50, decay=40, pos=30, oct=0, level=55)
    p.cable(mb, 'X1', bo, 'PITCH')
    p.cable(mb, 'T1', bo, 'TRIG')
    lp = p.mod('lpg', 0, d1=500, m1='COMBO', f1=110, d2=300, m2='COMBO', f2=220, res=45, level=60)
    p.cable(mb, 'T2', lp, 'TRIG1')
    p.cable(mb, 'T3', lp, 'TRIG2')
    out_mix(p, [(bo, 'OUT', 70, 40, 35, 35), (lp, 'OUT1', 55, 25, 20, 20), (lp, 'OUT2', 45, 75, 30, 20)], echo_time=0.375)


@preset('Tumbler Melody', 'GENERATIVE', '#7ec8ff')
def _(p):
    pu = p.mod('pulse', 0)
    tu = p.mod('tumbler', 0, diva='/1', divb='/3', divc='/5', root='C', scale='PENTA', oct=0, gate=60)
    p.cable(pu, '8TH', tu, 'CLK')
    fa = p.mod('facet', 0, alg='Y', r2='2', r3='3', r4='1', fb=15, bright=30, atk=3, dec=700, sus=15, rel=400, mdec=250, tone=2600, level=60)
    p.cable(tu, 'PITCH', fa, 'PITCH')
    p.cable(tu, 'GATE', fa, 'GATE')
    ec = p.mod('echoes', 1, mode='PING-PONG', sync='SYNC', div='1/4.', fb=40, mix=30)
    p.cable(fa, 'OUT', ec, 'L')
    ha = p.mod('halls', 1, type='HALL', decay=3, mix=25)
    p.cable(ec, 'L', ha, 'L')
    p.cable(ec, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Attractor Drift', 'GENERATIVE', '#b07cff')
def _(p):
    pu = p.mod('pulse', 0)
    tu = p.mod('tumbler', 0, diva='/2', divb='/3', divc='/7', root='F', scale='DORIAN', oct=-1, gate=80)
    p.cable(pu, '8TH', tu, 'CLK')
    vo = p.mod('voice', 0, model='SEM', wave=('raw', 0.25), cut=900, res=40, envamt=30, att=5, dec=500, sus=40, rel=400, level=60)
    p.cable(tu, 'PITCH', vo, 'PITCH')
    p.cable(tu, 'GATE', vo, 'GATE')
    at = p.mod('attract', 0, speed=('raw', 0.3), chaos=('raw', 0.5))
    p.route(at, 'X', vo, 'cut', depth=0.25)
    p.route(at, 'Y', vo, 'res', depth=0.15)
    tw = p.mod('twin', 1, mode='BP', poles='12 dB', cutoff=1400, spread=0.5, motion=40, rate=0.08, mix=60)
    p.cable(vo, 'OUT', tw, 'L')
    ha = p.mod('halls', 1, type='CHAMBER', decay=2.5, mix=30)
    p.cable(tw, 'L', ha, 'L')
    p.cable(tw, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Entropy Bassline', 'GENERATIVE', '#ff3f7a')
def _(p):
    pu = p.mod('pulse', 0)
    en = p.mod('entropy', 0)
    p.set(en, scale='MIN PENT', root='G', dens=55, lock=85, oct=-2 if False else ('raw', 0.33))
    p.cable(pu, '16TH', en, 'CLK')
    ti = p.mod('titan', 0, t1='SAW>SQR', p1=40, mix2=20, uni=12, sub=55, cut=420, res=40, env=45, dec=180, wcut=10, wpos=10, drive=40, level=60)
    p.cable(en, 'PITCH', ti, 'PITCH')
    p.cable(en, 'GATE', ti, 'GATE')
    ob = p.mod('orbit', 0)
    p.route(ob, 'O2', ti, 'cut', depth=0.15)
    out_mix(p, [(ti, 'OUT', 80, 50, 15, 5)])


# ================================================================ RHYTHM
@preset('Prime Kit', 'RHYTHM', '#e05d44')
def _(p):
    pu = p.mod('pulse', 0)
    pr = p.mod('prime', 0, bank='TIMELINE', prime=30, len='16', f1=55, f2=30, f3=45, f4=35)
    p.cable(pu, '16TH', pr, 'CLK')
    p.cable(pu, 'BAR', pr, 'RST')
    dr = p.mod('drums', 0, kit='909')
    p.cable(pr, 'T1', dr, 'BD')
    p.cable(pr, 'T2', dr, 'RIM')
    p.cable(pr, 'T3', dr, 'CH')
    p.cable(pr, 'T4', dr, 'CLAP')
    pm = p.mod('pump', 1, glue=45, ott=15, pump=0, gain=60)
    p.cable(dr, 'MIX', pm, 'L')
    stereo_out(p, pm)


@preset('Terrain Groove', 'RHYTHM', '#c8a24a')
def _(p):
    pu = p.mod('pulse', 0)
    te = p.mod('terrain', 0, x='DRIVE', y=40, chaos=15, fk=55, fs=50, fh=65)
    p.cable(pu, '16TH', te, 'CLK')
    p.cable(pu, 'BAR', te, 'RST')
    dr = p.mod('drums', 0, kit='808')
    p.cable(te, 'KICK', dr, 'BD')
    p.cable(te, 'SNARE', dr, 'SD')
    p.cable(te, 'HATS', dr, 'CH')
    ht = p.mod('heat', 1, model='TUBE', drive=25, mix=60, level=65)
    p.cable(dr, 'MIX', ht, 'L')
    pm = p.mod('pump', 1, glue=40, ott=25, gain=60)
    p.cable(ht, 'L', pm, 'L')
    p.cable(ht, 'R', pm, 'R')
    stereo_out(p, pm)


@preset('Broken Beat Stutter', 'RHYTHM', '#ff4f4f')
def _(p):
    pu = p.mod('pulse', 0)
    te = p.mod('terrain', 0, x='BREAK', y=55, chaos=25, fk=50, fs=55, fh=55)
    p.cable(pu, '16TH', te, 'CLK')
    dr = p.mod('drums', 0, kit='DIRT')
    p.cable(te, 'KICK', dr, 'BD')
    p.cable(te, 'SNARE', dr, 'SD')
    p.cable(te, 'HATS', dr, 'CH')
    st = p.mod('stutter', 1, type='REPEAT', chance=30, size='1/16', len='1/4 BAR', gate=80, decay=20)
    p.cable(dr, 'MIX', st, 'L')
    ca = p.mod('cassette', 1, age=35, wow=15, flutter=15, hiss=8, drop=5, mix=100)
    p.cable(st, 'L', ca, 'L')
    p.cable(st, 'R', ca, 'R')
    stereo_out(p, ca)


@preset('LPG Bongos', 'RHYTHM', '#9fd4a8')
def _(p):
    pu = p.mod('pulse', 0)
    pr = p.mod('prime', 0, bank='EUCLID', prime=40, len='12', f1=60, f2=40, f3=50, f4=30)
    p.cable(pu, '16TH', pr, 'CLK')
    lp = p.mod('lpg', 0, d1=220, m1='COMBO', f1=170, d2=160, m2='COMBO', f2=260, res=70, level=70)
    p.cable(pr, 'T1', lp, 'TRIG1')
    p.cable(pr, 'T2', lp, 'TRIG2')
    ec = p.mod('echoes', 1, mode='DIGITAL', sync='SYNC', div='1/8.', fb=30, mix=20)
    p.cable(lp, 'MIX', ec, 'L')
    stereo_out(p, ec)


@preset('Geiger Rain', 'RHYTHM', '#d6e04a')
def _(p):
    ge = p.mod('geiger', 0, src='U-GLASS', level=1.2, burst=35, tone=2500, vol=30)
    mb = p.mod('marbles', 0)
    p.set(mb, scale='PENTA')
    p.cable(ge, 'TRIG', mb, 'CLK')
    bo = p.mod('bodies', 0, model='MEMBRANE', bright=35, decay=30, pos=40, oct=-1, level=55)
    p.cable(mb, 'X1', bo, 'PITCH')
    p.cable(ge, 'TRIG', bo, 'TRIG')
    bd = p.mod('bode', 1, shift=0.53, mode='STEREO', fb=30, dtime=300, mix=40)
    p.cable(bo, 'OUT', bd, 'L')
    ec = p.mod('echoes', 1, mode='CLOUD', sync='SYNC', div='1/4', fb=55, mix=35)
    p.cable(bd, 'L', ec, 'L')
    p.cable(bd, 'R', ec, 'R')
    stereo_out(p, ec)


# ================================================================ LIVE AUDIO (from PatchMind Audio Send, bus 1)
@preset('Live Vocoder', 'LIVE IN', '#ff7ad9')
def _(p):
    ai = p.mod('audioin', 0, bus='BUS 1', gain=150)
    cv = keyboard(p)
    ci = p.mod('cipher', 0, shift=1, q=7, react=25, hiss=30, int=75, wave='SAW', oct=0, tone=4500, level=70)
    p.cable(ai, 'MONO', ci, 'MOD')
    p.cable(cv, 'PITCH', ci, 'PITCH')
    p.cable(cv, 'GATE', ci, 'GATE')
    en = p.mod('ensemble', 1, mode='CHORUS', mix=30)
    p.cable(ci, 'OUT', en, 'L')
    ha = p.mod('halls', 1, type='PLATE', decay=2, mix=25)
    p.cable(en, 'L', ha, 'L')
    p.cable(en, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Live Granular Cloud', 'LIVE IN', '#d9c48f')
def _(p):
    ai = p.mod('audioin', 0, bus='BUS 1')
    gr = p.mod('grains', 0, size=120, dens=30, pos=40, spray=70, pitch=12, prand=10, fb=30, width=100, mix=60)
    p.cable(ai, 'MONO', gr, 'IN')
    ha = p.mod('halls', 1, type='CLOUD', decay=8, shim=25, mix=45)
    p.cable(gr, 'L', ha, 'L')
    p.cable(gr, 'R', ha, 'R')
    stereo_out(p, ha)


@preset('Live Spiral Shifter', 'LIVE IN', '#e8e05a')
def _(p):
    ai = p.mod('audioin', 0, bus='BUS 1')
    bo = p.mod('bode', 0, shift=4, mode='STEREO', fb=60, dtime=350, tone=5000, mix=55)
    p.cable(ai, 'L', bo, 'L')
    p.cable(ai, 'R', bo, 'R')
    ec = p.mod('echoes', 1, mode='PING-PONG', sync='SYNC', div='1/8.', fb=40, mix=30)
    p.cable(bo, 'L', ec, 'L')
    p.cable(bo, 'R', ec, 'R')
    stereo_out(p, ec)


@preset('Live Lattice Feedback', 'LIVE IN', '#ffd166')
def _(p):
    ai = p.mod('audioin', 0, bus='BUS 1')
    la = p.mod('lattice', 0, loop=45, drive=1.6, tone=4000, level=60)
    p.set(la, g00=0.6, g01=0.4, g10=-0.5, g11=0.5, g21=0.6, g22=0.3, g32=-0.4, g33=0.5, g30=0.3)
    p.cable(ai, 'L', la, 'IN1')
    p.cable(ai, 'R', la, 'IN2')
    ha = p.mod('halls', 1, type='CHAMBER', decay=2.5, mix=30)
    out_mix(p, [(la, 'OUT1', 70, 20, 10, 25), (la, 'OUT2', 70, 80, 10, 25), (la, 'OUT3', 45, 35, 30, 20), (la, 'OUT4', 45, 65, 30, 20)])
    p.mods.remove(ha)


@preset('Live Pump and Heat', 'LIVE IN', '#ff5fa2')
def _(p):
    ai = p.mod('audioin', 0, bus='BUS 1')
    ht = p.mod('heat', 0, model='TAPE', drive=35, tone=0.1, mix=80, level=65)
    p.cable(ai, 'L', ht, 'L')
    p.cable(ai, 'R', ht, 'R')
    pm = p.mod('pump', 1, glue=35, ott=30, pump=55, rate='1/4', rel=220, gain=60)
    p.cable(ht, 'L', pm, 'L')
    p.cable(ht, 'R', pm, 'R')
    stereo_out(p, pm)


def build_presets():
    out = []
    for p in PRESETS:
        out.append({'name': p.name, 'cat': p.cat, 'color': p.color, 'state': p.state()})
    return out


def write_files(folder):
    os.makedirs(folder, exist_ok=True)
    for f in os.listdir(folder):
        if f.endswith('.pmrack'):
            os.remove(os.path.join(folder, f))
    for p in build_presets():
        fn = '%s - %s.pmrack' % (p['cat'].title(), p['name'])
        with open(os.path.join(folder, fn), 'w') as f:
            json.dump({'patchmind_rack': 1, 'name': p['name'], 'state': p['state']}, f)
    return len(PRESETS)


if __name__ == '__main__':
    print(write_files(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(HERE), 'dist', 'presets')))
