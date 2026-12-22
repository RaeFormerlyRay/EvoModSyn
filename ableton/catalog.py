"""PatchMind Rack module catalogue: the single source for the gen~ engine
(slot map, memory layout) and the rack UI (panels, knobs, jacks).

Knob values are stored normalised 0..1 in the control buffer. The `fmt` of a
knob tells the UI how to print it, and the DSP maps it the same way:
  ('list', [...])           stepped choice, index = floor(v*(n-1)+0.5)
  ('exp', lo, hi, unit)     lo * (hi/lo)**v
  ('lin', lo, hi, unit)     lo + (hi-lo)*v
  ('int', lo, hi, unit)     stepped integer lo..hi
  ('pct',)                  0..100 %
Jack kinds: 'a' audio, 'c' CV, 'g' gate/clock/trigger.
"""

NP = 64        # params per slot
NI = 8         # inputs per slot
NO = 8         # outputs per slot
ST = 128       # gen state floats per slot (120..127 are kept for the display helpers)
NS = 144       # module slots
NMOD = 64      # knob modulation routes

# control buffer layout (buffer~ ---pmctl, 1 channel)
PRM = 0                  # NS*NP knob values
CAB = PRM + NS * NP      # NS*NI cable sources (bus index + 1, 0 = none)
ACT = CAB + NS * NI      # NS active flags
MAC = ACT + NS           # 8 Live macro values
RUN = MAC + 8            # Live transport running
MOD = RUN + 8            # NMOD routes of 4: source bus + 1, target param + 1, depth, steps (0 = smooth)
FIFO_WR = MOD + NMOD * 4  # MIDI ring write position + 1 (as value/4096), written after each byte
FIFO = FIFO_WR + 8       # 1024-cell MIDI byte ring (value = port*256 + byte + 1)
SCR = FIFO + 1024        # Scribe gestures: 2 instances x (256 x, 256 y)
CDJC = SCR + 2 * 512     # CDJ DECKS: per deck 16 cells (command counter, code, arg, cue, 8 hot cues, loop in, take count, take length)
CTL_SIZE = CDJC + 32

# monitor buffer layout (buffer~ ---pmmon), written by gen~, read by the rack window
MON_CUR = 0              # NS*NO current output values (refreshed every 1024 samples)
MON_HOLD = NS * NO       # NS*NO peak |value| over the last ~2048 samples (catches short gates)
MON_G = 2 * NS * NO      # globals: 0/1 master meters, 2 limiter, 3 bars, 4 running, 5 bpm, 6 midi bytes
DISP = 4096              # per slot 128 display values: 0..63 scope trace, 64..127 module state
MON_SIZE = DISP + NS * 128

SCALES = [
    ('CHROM', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ('MAJOR', [0, 2, 4, 5, 7, 9, 11]),
    ('MINOR', [0, 2, 3, 5, 7, 8, 10]),
    ('DORIAN', [0, 2, 3, 5, 7, 9, 10]),
    ('PHRYG', [0, 1, 3, 5, 7, 8, 10]),
    ('PENTA', [0, 2, 4, 7, 9]),
    ('MIN PENT', [0, 3, 5, 7, 10]),
    ('HARM MIN', [0, 2, 3, 5, 7, 8, 11]),
]

NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
PORTS = ['THIS TRK'] + ['SEND %d' % i for i in range(1, 9)]


def K(key, label, default, fmt):
    return {'key': key, 'label': label, 'def': default, 'fmt': list(fmt)}


def LST(*items):
    return ('list', list(items))


# CDJ DECKS: 24 params per deck (deck B at +24), then 8 mixer params (48..55).
# Momentary actions (cue, hot cues, loops, jumps, brake, rec, seek) go through the
# command cells at CTL CDJC (see dsp/batch6.genexpr). Memory per deck: CDJ_DS floats of fxb.
CDJ_FX = ['ECHO', 'REVERB', 'FLANGER', 'PHASER', 'GATE', 'LOFI']
CDJ_BEATS = [('1/8', 0.125), ('1/4', 0.25), ('1/2', 0.5), ('3/4', 0.75), ('1', 1), ('2', 2), ('4', 4), ('8', 8)]
CDJ_LOOPB = [('1/8', 0.125), ('1/4', 0.25), ('1/2', 0.5), ('1', 1), ('2', 2), ('4', 4), ('8', 8), ('16', 16), ('32', 32)]
CDJ_RANGES = [('8%', 0.08), ('16%', 0.16), ('50%', 0.5)]
CDJ_DS = 569856


def cdj_knobs():
    out = []
    for L in 'AB':
        out += [K('play' + L, 'PLAY ' + L, 0.0, LST('STOP', 'PLAY')),
                K('sync' + L, 'SYNC ' + L, 1.0, LST('OFF', 'SYNC')),
                K('klock' + L, 'KEY LOCK ' + L, 1.0, LST('OFF', 'LOCK')),
                K('quant' + L, 'QUANTIZE ' + L, 1.0, LST('OFF', 'ON')),
                K('rev' + L, 'REVERSE ' + L, 0.0, LST('OFF', 'REV')),
                K('pfl' + L, 'HP CUE ' + L, 0.0, LST('OFF', 'HP')),
                K('pitch' + L, 'PITCH ' + L, 0.5, ('cdjpitch',)),
                K('key' + L, 'KEY ' + L, 0.5, ('int', -6, 6, 'st')),
                K('spd' + L, 'SPEED ' + L, 0.5, ('cdjspd', 9 + (24 if L == 'B' else 0))),
                K('spr' + L, 'SPD RNG ' + L, 0.6365, ('cdjspr',)),
                K('trim' + L, 'TRIM ' + L, 0.5, ('lin', -12, 12, 'dB')),
                K('hi' + L, 'HIGH ' + L, 0.5, ('cdjeq',)),
                K('mid' + L, 'MID ' + L, 0.5, ('cdjeq',)),
                K('low' + L, 'LOW ' + L, 0.5, ('cdjeq',)),
                K('filt' + L, 'FILTER ' + L, 0.5, ('cdjfilt',)),
                K('vol' + L, 'FADER ' + L, 0.8, ('pct',)),
                K('fx' + L, 'FX ' + L, 0.0, LST(*CDJ_FX)),
                K('fxb' + L, 'BEATS ' + L, 4 / 7, LST(*[b[0] for b in CDJ_BEATS])),
                K('fxw' + L, 'FX WET ' + L, 0.0, ('pct',)),
                K('loopb' + L, 'LOOP ' + L, 5 / 8, LST(*[b[0] for b in CDJ_LOOPB])),
                K('wow' + L, 'WOW ' + L, 0.0, ('pct',)),
                K('srate' + L, 'S.RATE ' + L, 1.0, ('cdjsr',)),
                K('bits' + L, 'BITS ' + L, 1.0, ('cdjbits',)),
                K('drive' + L, 'DRIVE ' + L, 0.0, ('pct',))]
    out += [K('xf', 'CROSSFADER', 0.5, ('cdjxf',)),
            K('curve', 'CURVE', 0.0, LST('SMOOTH', 'MIX', 'CUT')),
            K('master', 'MASTER', 0.75, ('pct',)),
            K('tame', 'TAME', 0.35, ('lin', 0, -9, 'dB')),
            K('range', 'PITCH RNG', 0.0, LST(*[r[0] for r in CDJ_RANGES])),
            K('clock', 'SYNC TO', 0.0, LST('LIVE', 'DECKS')),
            K('recb', 'REC BARS', 0.5, LST('1', '2', '4', '8', '16')),
            K('cuemix', 'CUE MIX', 0.0, ('pct',))]
    assert len(out) == 56
    return out


# Each module: id, name, sub, color (anodised header), count (slots), w (px),
# knobs (index = param number), ins, outs, ui (optional special widgets).
MODULES = [
    dict(id='midicv', name='MIDI-CV', sub='note to CV converter', color='#2f7fd8', count=4, w=196,
         knobs=[K('port', 'PORT', 0.0, ('list', PORTS)),
                K('glide', 'GLIDE', 0.0, ('exp', 1, 2000, 'ms')),
                K('bend', 'BEND', 2 / 12, ('int', 0, 12, 'st')),
                K('oct', 'OCTAVE', 0.5, ('int', -3, 3, 'oct')),
                K('prio', 'PRIORITY', 0.0, LST('LAST', 'LOW', 'HIGH')),
                K('poly', 'VOICE', 0.0, LST('MONO', '1', '2', '3', '4'))],
         ins=[],
         outs=[('PITCH', 'c'), ('GATE', 'g'), ('TRIG', 'g'), ('VEL', 'c'),
               ('MOD', 'c'), ('BEND', 'c'), ('AFTER', 'c'), ('CC74', 'c')]),
    dict(id='miditrig', name='MIDI DRUMS', sub='notes to 8 triggers', color='#2f7fd8', count=2, w=150,
         knobs=[K('port', 'PORT', 0.0, ('list', PORTS)),
                K('base', 'BASE NOTE', 36 / 120, ('note', 0, 120)),
                K('len', 'TRIG LEN', 0.4, ('exp', 1, 50, 'ms'))],
         ins=[],
         outs=[('T1', 'g'), ('T2', 'g'), ('T3', 'g'), ('T4', 'g'),
               ('T5', 'g'), ('T6', 'g'), ('T7', 'g'), ('T8', 'g')]),
    dict(id='pulse', name='PULSE', sub='clock locked to Live', color='#d8d4c4', count=1, w=150,
         knobs=[K('src', 'SOURCE', 0.0, LST('LIVE', 'FREE')),
                K('bpm', 'FREE BPM', 0.4, ('lin', 40, 240, 'bpm')),
                K('swing', 'SWING', 0.0, ('pct',)),
                K('run', 'FREE RUN', 0.0, LST('STOP', 'RUN'))],
         ins=[],
         outs=[('32ND', 'g'), ('16TH', 'g'), ('8TH', 'g'), ('BEAT', 'g'),
               ('BAR', 'g'), ('RESET', 'g'), ('RUN', 'g'), ('PHASE', 'c')]),
    dict(id='macros', name='LIVE MACROS', sub='8 automatable dials', color='#ff9a2e', count=1, w=150,
         knobs=[K('slew', 'SLEW', 0.2, ('exp', 1, 1000, 'ms'))],
         ins=[],
         outs=[('M1', 'c'), ('M2', 'c'), ('M3', 'c'), ('M4', 'c'),
               ('M5', 'c'), ('M6', 'c'), ('M7', 'c'), ('M8', 'c')]),
    dict(id='audioin', name='AUDIO IN', sub='audio from Live tracks', color='#5a6b80', count=2, w=150,
         knobs=[K('bus', 'BUS', 0.0, LST('BUS 1', 'BUS 2', 'BUS 3', 'BUS 4')),
                K('gain', 'GAIN', 0.5, ('lin', 0, 400, '%')),
                K('follow', 'FOLLOW', 0.4, ('exp', 5, 1000, 'ms')),
                K('thresh', 'THRESH', 0.3, ('lin', -60, 0, 'dB'))],
         ins=[],
         outs=[('L', 'a'), ('R', 'a'), ('MONO', 'a'), ('ENV', 'c'), ('GATE', 'g')]),
    dict(id='seq', name='SEQUENCER', sub='16 steps, scales, 4 directions', color='#9a6cff', count=2, w=420,
         knobs=[K('len', 'LENGTH', 1.0, ('int', 1, 16, '')),
                K('oct', 'OCTAVE', 0.5, ('int', -3, 3, 'oct')),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('glen', 'GATE LEN', 0.5, ('lin', 5, 100, '%')),
                K('dir', 'DIRECTION', 0.0, LST('FWD', 'REV', 'PING', 'RAND')),
                K('trans', 'TRANSPOSE', 0.5, ('int', -12, 12, 'st'))],
         ins=[('CLK', 'g'), ('RESET', 'g'), ('TRANSP', 'c')],
         outs=[('PITCH', 'c'), ('GATE', 'g'), ('TRIG', 'g'), ('ACCENT', 'g'), ('EOC', 'g'), ('STEP', 'c')],
         ui='steps'),
    dict(id='voice', name='VOICE', sub='analog modeling voice', color='#e8532f', count=4, w=330,
         knobs=[K('model', 'MODEL', 1 / 6, LST('ACID', 'LADDER', 'SCREAM', 'JOVE', 'PROPHECY', 'SEM', 'ODYSSEY')),
                K('wave', 'WAVE', 0.0, ('wave',)),
                K('btune', 'OSC B', 0.5, ('lin', -12, 12, 'st')),
                K('blev', 'B LEVEL', 0.3, ('pct',)),
                K('sub', 'SUB', 0.2, ('pct',)),
                K('noise', 'NOISE', 0.0, ('pct',)),
                K('cut', 'CUTOFF', 0.45, ('exp', 20, 18000, 'Hz')),
                K('res', 'RESO', 0.3, ('pct',)),
                K('envamt', 'ENV AMT', 0.5, ('pct',)),
                K('att', 'ATTACK', 0.05, ('exp', 0.5, 5000, 'ms')),
                K('dec', 'DECAY', 0.45, ('exp', 5, 5000, 'ms')),
                K('sus', 'SUSTAIN', 0.5, ('pct',)),
                K('rel', 'RELEASE', 0.4, ('exp', 5, 8000, 'ms')),
                K('drive', 'DRIVE', 0.15, ('pct',)),
                K('glide', 'GLIDE', 0.0, ('exp', 1, 1000, 'ms')),
                K('level', 'LEVEL', 0.7, ('pct',)),
                K('accent', 'ACCENT', 0.5, ('pct',)),
                K('ktrk', 'KEY TRACK', 0.5, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('VEL', 'c'), ('CUTOFF', 'c'),
              ('FM', 'a'), ('PW', 'c'), ('AMP', 'c'), ('RESO', 'c')],
         outs=[('OUT', 'a'), ('ENV', 'c'), ('OSC', 'a')]),
    dict(id='bitbox', name='BITBOX', sub='8-bit sound chip voice', color='#3fc46c', count=2, w=240,
         knobs=[K('wave', 'WAVE', 0.5, LST('PULSE 12', 'PULSE 25', 'PULSE 50', 'TRI 4BIT', 'NOISE')),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct')),
                K('arp', 'ARP', 0.0, LST('OFF', 'OCTAVE', 'MAJOR', 'MINOR')),
                K('arprate', 'ARP RATE', 0.5, ('exp', 5, 60, 'Hz')),
                K('vib', 'VIBRATO', 0.0, ('pct',)),
                K('bits', 'CRUSH', 0.0, ('pct',)),
                K('decay', 'DECAY', 0.6, ('exp', 20, 4000, 'ms')),
                K('sweep', 'SWEEP', 0.0, ('pct',)),
                K('level', 'LEVEL', 0.5, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g')],
         outs=[('OUT', 'a')]),
    dict(id='drums', name='RHYTHM COMPOSER', sub='808 / 909 style drums, no cowbell', color='#ff7a2e', count=2, w=420,
         knobs=[K('kit', 'KIT', 0.0, LST('808', '909', 'DIRT', 'LOFI')),
                K('bdtune', 'BD TUNE', 0.4, ('lin', 35, 80, 'Hz')),
                K('bddec', 'BD DECAY', 0.5, ('exp', 80, 2000, 'ms')),
                K('bdlev', 'BD LEVEL', 0.8, ('pct',)),
                K('sdtune', 'SD TUNE', 0.5, ('lin', 120, 260, 'Hz')),
                K('snappy', 'SNAPPY', 0.5, ('pct',)),
                K('sdlev', 'SD LEVEL', 0.6, ('pct',)),
                K('cpdec', 'CLAP DEC', 0.4, ('exp', 60, 800, 'ms')),
                K('cplev', 'CLAP LEV', 0.5, ('pct',)),
                K('chdec', 'CH DECAY', 0.3, ('exp', 15, 300, 'ms')),
                K('ohdec', 'OH DECAY', 0.4, ('exp', 80, 1500, 'ms')),
                K('hatlev', 'HAT LEVEL', 0.35, ('pct',)),
                K('tomtune', 'TOM TUNE', 0.4, ('lin', 60, 220, 'Hz')),
                K('tomdec', 'TOM DECAY', 0.5, ('exp', 80, 1200, 'ms')),
                K('tomlev', 'TOM LEVEL', 0.55, ('pct',)),
                K('rslev', 'RIM LEVEL', 0.3, ('pct',)),
                K('accent', 'ACCENT', 0.5, ('pct',)),
                K('drive', 'DRIVE', 0.1, ('pct',)),
                K('level', 'LEVEL', 0.8, ('pct',))],
         ins=[('BD', 'g'), ('SD', 'g'), ('CLAP', 'g'), ('CH', 'g'),
              ('OH', 'g'), ('LO TOM', 'g'), ('HI TOM', 'g'), ('RIM', 'g')],
         outs=[('MIX', 'a'), ('BD', 'a'), ('SD', 'a'), ('CLAP', 'a'),
               ('HATS', 'a'), ('TOMS', 'a'), ('RIM', 'a')]),
    dict(id='contour', name='CONTOUR', sub='ADSR / AD / looping envelope', color='#2fc2d8', count=4, w=196,
         knobs=[K('att', 'ATTACK', 0.1, ('exp', 0.5, 8000, 'ms')),
                K('dec', 'DECAY', 0.4, ('exp', 5, 8000, 'ms')),
                K('sus', 'SUSTAIN', 0.6, ('pct',)),
                K('rel', 'RELEASE', 0.4, ('exp', 5, 10000, 'ms')),
                K('mode', 'MODE', 0.0, LST('ADSR', 'AD', 'LOOP')),
                K('amt', 'AMOUNT', 1.0, ('pct',))],
         ins=[('GATE', 'g'), ('TRIG', 'g')],
         outs=[('ENV', 'c'), ('INV', 'c'), ('EOC', 'g')]),
    dict(id='swarm', name='SWARM LFO', sub='free or bar-synced modulation', color='#c24fd8', count=2, w=196,
         knobs=[K('rate', 'RATE', 0.35, ('exp', 0.02, 20, 'Hz')),
                K('sync', 'SYNC', 0.0, LST('FREE', '4 BAR', '2 BAR', '1 BAR', '1/2', '1/4', '1/8', '1/16')),
                K('spread', 'SPREAD', 0.33, ('pct',)),
                K('depth', 'DEPTH', 1.0, ('pct',)),
                K('uni', 'POLARITY', 0.0, LST('BIPOLAR', 'UNIPOLAR'))],
         ins=[('RESET', 'g'), ('RATE', 'c')],
         outs=[('SINE', 'c'), ('TRI', 'c'), ('SAW', 'c'), ('SQUARE', 'c'),
               ('S&H', 'c'), ('DRIFT', 'c'), ('SIN 120', 'c'), ('SIN 240', 'c')]),
    dict(id='toolbox', name='TOOLBOX', sub='2 VCAs, sample & hold', color='#8f9aa8', count=2, w=196,
         knobs=[K('g1', 'GAIN 1', 0.67, ('lin', 0, 150, '%')),
                K('a1', 'CV AMT 1', 1.0, ('pct',)),
                K('o1', 'OFFSET 1', 0.5, ('lin', -1, 1, '')),
                K('g2', 'GAIN 2', 0.67, ('lin', 0, 150, '%')),
                K('a2', 'CV AMT 2', 1.0, ('pct',)),
                K('o2', 'OFFSET 2', 0.5, ('lin', -1, 1, '')),
                K('slew', 'S&H SLEW', 0.0, ('exp', 0.1, 2000, 'ms'))],
         ins=[('IN 1', 'a'), ('CV 1', 'c'), ('IN 2', 'a'), ('CV 2', 'c'), ('S&H IN', 'c'), ('S&H TRG', 'g')],
         outs=[('OUT 1', 'a'), ('OUT 2', 'a'), ('SUM', 'a'), ('INV', 'a'), ('S&H', 'c')]),
    dict(id='fold', name='WAVEFOLD', sub='Serge-style sine multiplier', color='#3fb6c9', count=2, w=150,
         knobs=[K('fold', 'FOLD', 0.3, ('lin', 1, 8, 'x')),
                K('sym', 'SYMMETRY', 0.5, ('lin', -1, 1, '')),
                K('mix', 'MIX', 1.0, ('pct',)),
                K('level', 'LEVEL', 0.7, ('pct',))],
         ins=[('IN', 'a'), ('FOLD CV', 'c')],
         outs=[('OUT', 'a')]),
    dict(id='mixdesk', name='MIX DESK', sub='6 channels, tape echo, plate', color='#b9bec7', count=1, w=520,
         knobs=sum([[K('lev%d' % i, 'LEVEL', 0.7, ('pct',)),
                     K('pan%d' % i, 'PAN', 0.5, ('lin', -1, 1, '')),
                     K('sa%d' % i, 'ECHO', 0.0, ('pct',)),
                     K('sb%d' % i, 'PLATE', 0.15, ('pct',))] for i in range(1, 7)], []) + [
                K('dtime', 'ECHO TIME', 0.6, LST('1/16', '1/8', '3/16', '1/4', '3/8', '1/2')),
                K('dfb', 'FEEDBACK', 0.4, ('pct',)),
                K('dtone', 'TONE', 0.5, ('exp', 600, 12000, 'Hz')),
                K('dwow', 'WOW', 0.2, ('pct',)),
                K('psize', 'SIZE', 0.6, ('pct',)),
                K('pdamp', 'DAMP', 0.5, ('pct',)),
                K('dret', 'ECHO RET', 0.6, ('pct',)),
                K('pret', 'PLATE RET', 0.6, ('pct',)),
                K('master', 'MASTER', 0.8, ('pct',))],
         ins=[('CH 1', 'a'), ('CH 2', 'a'), ('CH 3', 'a'), ('CH 4', 'a'), ('CH 5', 'a'), ('CH 6', 'a')],
         outs=[('L', 'a'), ('R', 'a')],
         ui='mixer'),
    dict(id='monitor', name='MONITOR', sub='master out to Live', color='#52d2ff', count=1, w=150,
         knobs=[K('level', 'LEVEL', 0.8, ('pct',)),
                K('limit', 'LIMITER', 1.0, LST('OFF', 'ON'))],
         ins=[('L', 'a'), ('R', 'a'), ('L 2', 'a'), ('R 2', 'a')],
         outs=[],
         ui='meter'),
]



# ------------------------------------------------------------ batch 2: modulation, clocks, logic
ORBIT_SHAPES = ['SINE', 'TRI', 'SAW', 'RAMP', 'SQR', 'PULSE', 'S&H', 'DRIFT', 'BOUNCE', 'STAIRS', 'PLUCK']
ORBIT_SYNC = [('8 BAR', 32), ('4 BAR', 16), ('2 BAR', 8), ('1 BAR', 4), ('1/2.', 3), ('1/2', 2), ('1/4.', 1.5),
              ('1/2T', 4 / 3), ('1/4', 1), ('1/8.', 0.75), ('1/4T', 2 / 3), ('1/8', 0.5), ('1/8T', 1 / 3),
              ('1/16', 0.25), ('1/16T', 1 / 6), ('1/32', 0.125)]
PERF_SHAPES = ['HOLD', 'UP', 'DOWN', 'TRI', 'HUMP', 'EXP UP', 'EXP DN', 'DOUBLE', 'WOBBLE', 'OFF']
PERF_PRESETS = ['-', 'PUMP', 'GATE', 'RISE', 'WOB8', 'WOB16', 'WOB3', 'SWEEP', 'STAIRS', 'STUTTER', 'DUB', 'TALK']
WO_RATES = ['4BAR', '2BAR', 'BAR', '1/2', '1/4', '1/8', '1/8T', '1/16', '1/16T', '1/32']
WO_PPB = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1, 2, 3, 4, 6, 8]
WO_DEF = ['BAR', '1/4', '1/8', '1/16', '1/8T', '1/2', '2BAR', '1/16']
MASKS = ['xxxx', 'x.x.', 'x...', '.x.x', 'xx.x', 'x..x..x.', 'x.xx.x..', '.xxx', 'x.......', 'xxxxxxxxxxxx.x.x',
         'x...x...x...xxxx']


def orbit_knobs():
    defs = [[0.55, 0, 0.8], [0.4, 0.1, 0.8], [0.72, 0.6, 0.6], [0.3, 0.7, 0.7]]
    out = []
    for i in range(4):
        r, sh, d = defs[i]
        out += [K('r%d' % (i + 1), 'RATE %d' % (i + 1), r, ('orate', [n for n, _b in ORBIT_SYNC])),
                K('s%d' % (i + 1), 'SHAPE %d' % (i + 1), sh, ('morph', ORBIT_SHAPES)),
                K('d%d' % (i + 1), 'DEPTH %d' % (i + 1), (d + 1) / 2, ('lin', -1, 1, ''))]
    return out + [K('sync', 'CLOCK', 1.0, LST('FREE', 'SYNC')),
                  K('xmod', 'X-MOD', 0.0, ('pct',)),
                  K('fade', 'FADE IN', 0.0, ('lin', 0, 4, 's')),
                  K('phs', 'PHASE SPR', 0.0, ('pct',)),
                  K('pol', 'POLARITY', 0.0, LST('BI', 'UNI'))]


MODULES += [
    dict(id='orbit', name='ORBIT', sub='4 morphing LFOs, sync, cross-mod', color='#52f2ff', count=2, w=330,
         knobs=orbit_knobs(), ins=[('TRIG', 'g'), ('RATE', 'c')],
         outs=[('O1', 'c'), ('O2', 'c'), ('O3', 'c'), ('O4', 'c'), ('SUM', 'c')]),
    dict(id='attract', name='ATTRACTOR', sub='strange attractors, never-repeating', color='#a46ff0', count=2, w=240,
         knobs=[K('model', 'SYSTEM', 0.0, LST('LORENZ', 'ROSSLER', 'THOMAS', 'LOGISTIC')),
                K('speed', 'SPEED', 0.35, ('exp', 0.02, 6, 'x')),
                K('chaos', 'CHAOS', 0.5, ('pct',)),
                K('smooth', 'SMOOTH', 0.2, ('pct',)),
                K('depth', 'DEPTH', 0.8, ('pct',))],
         ins=[('RESET', 'g'), ('SPEED', 'c')],
         outs=[('X', 'c'), ('Y', 'c'), ('Z', 'c'), ('CROSS', 'g')]),
    dict(id='perf', name='PERFORMER', sub='2 lanes of 16 drawn curve steps', color='#ffb03b', count=2, w=420,
         knobs=[K('len1', 'LENGTH 1', 1 / 3, LST('1/2 BAR', '1 BAR', '2 BAR', '4 BAR')),
                K('len2', 'LENGTH 2', 1 / 3, LST('1/2 BAR', '1 BAR', '2 BAR', '4 BAR')),
                K('d1', 'DEPTH 1', 0.95, ('lin', -1, 1, '')),
                K('d2', 'DEPTH 2', 0.925, ('lin', -1, 1, '')),
                K('smooth', 'SMOOTH', 0.2, ('pct',)),
                K('pol', 'POLARITY', 0.0, LST('UNI', 'BI')),
                K('pre1', 'PRESET 1', 4 / 11, ('list', PERF_PRESETS)),
                K('pre2', 'PRESET 2', 1 / 11, ('list', PERF_PRESETS))],
         ins=[('RESET', 'g')],
         outs=[('P1', 'c'), ('P2', 'c'), ('STEP1', 'g'), ('STEP2', 'g')],
         ui='perf'),
    dict(id='follow', name='FOLLOWER', sub='envelope follower, transient trigger', color='#9ef0b7', count=2, w=196,
         knobs=[K('gain', 'GAIN', 0.35, ('exp', 0.5, 12, 'x')),
                K('speed', 'SPEED', 0.45, ('exp', 2, 40, 'Hz')),
                K('thr', 'THRESHOLD', 0.5, ('pct',))],
         ins=[('IN', 'a')],
         outs=[('ENV', 'c'), ('INV', 'c'), ('TRIG', 'g')]),
    dict(id='build', name='BUILD', sub='riser over 1-16 bars, drop trigger', color='#ff5fa2', count=1, w=150,
         knobs=[K('bars', 'BARS', 0.5, LST('1', '2', '4', '8', '16')),
                K('curve', 'CURVE', 0.6, ('pct',)),
                K('arm', 'START', 0.0, LST('WAIT', 'GO'))],
         ins=[('BUILD', 'g')],
         outs=[('RISE', 'c'), ('DROP', 'g'), ('ON', 'g')]),
    dict(id='slope', name='SLOPE', sub='rise/fall function, Serge style', color='#3fb6c9', count=4, w=196,
         knobs=[K('rise', 'RISE', 0.45, ('exp', 3, 12000, 'ms')),
                K('fall', 'FALL', 0.55, ('exp', 3, 12000, 'ms')),
                K('shape', 'SHAPE', 0.5, ('lin', -1, 1, '')),
                K('cycle', 'CYCLE', 1.0, LST('OFF', 'ON')),
                K('level', 'LEVEL', 0.95, ('lin', -1, 1, ''))],
         ins=[('TRIG', 'g'), ('TIME', 'c')],
         outs=[('OUT', 'c'), ('EOR', 'g'), ('EOC', 'g')]),
    dict(id='workout', name='WORKOUT', sub='8 clocks: divide, multiply, euclid, chance', color='#ffb03b', count=2, w=420,
         knobs=[K('r%d' % (i + 1), 'RATE %d' % (i + 1), WO_RATES.index(WO_DEF[i]) / 9, ('list', WO_RATES)) for i in range(8)]
         + [K('e%d' % (i + 1), 'EUC %d' % (i + 1), (5 / 15 if i == 7 else 0.0), ('list', ['OFF'] + [str(k) for k in range(1, 16)])) for i in range(8)]
         + [K('p%d' % (i + 1), 'PROB %d' % (i + 1), 1.0, ('pct',)) for i in range(8)]
         + [K('shift', 'SHIFT', 0.0, ('int', 0, 15, ''))],
         ins=[('CLK', 'g'), ('RST', 'g')],
         outs=[('O%d' % (i + 1), 'g') for i in range(8)]),
    dict(id='marbles', name='MARBLES', sub='random gates and voltages, deja vu', color='#4fd0d8', count=2, w=330,
         knobs=[K('div', 'RATE', 1 / 3, LST('1/16', '1/8', '1/4', '1/2')),
                K('jitter', 'JITTER', 0.1, ('pct',)),
                K('tbias', 'T BIAS', 0.5, ('pct',)),
                K('deja', 'DEJA VU', 0.5, ('pct',)),
                K('len', 'LOOP', 7 / 15, ('int', 1, 16, '')),
                K('spread', 'SPREAD', 0.5, ('pct',)),
                K('xbias', 'X BIAS', 0.5, ('pct',)),
                K('steps', 'STEPS', 0.5, LST('SMOOTH', 'STEPPED', 'QUANT')),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('root', 'ROOT', 9 / 11, ('list', NOTE_NAMES)),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct')),
                K('range', 'RANGE', 0.2, ('lin', 0.25, 4, 'oct'))],
         ins=[('CLK', 'g'), ('RST', 'g'), ('QIN', 'c')],
         outs=[('T1', 'g'), ('T2', 'g'), ('T3', 'g'), ('X1', 'c'), ('X2', 'c'), ('X3', 'c'), ('QOUT', 'c')]),
    dict(id='entropy', name='ENTROPY', sub='noise-driven shift register sequencer', color='#9c7bff', count=2, w=330,
         knobs=[K('dens', 'DENSITY', 0.6, ('pct',)),
                K('lock', 'LOCK', 0.5, ('pct',)),
                K('len', 'LOOP', 0.65, LST('2', '3', '4', '5', '6', '7', '8', '10', '12', '16')),
                K('color', 'NOISE', 1 / 3, LST('WHITE', 'PINK', 'BROWN', 'CHAOS')),
                K('range', 'RANGE', 0.3, ('lin', 0.1, 3, 'oct')),
                K('scale', 'SCALE', 5 / 7, ('list', [s[0] for s in SCALES])),
                K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct')),
                K('div', 'DIV', 0.0, LST('1', '2', '3', '4', '8')),
                K('slew', 'SLEW', 0.2, ('exp', 1, 1000, 'ms'))],
         ins=[('CLK', 'g'), ('RST', 'g')],
         outs=[('PITCH', 'c'), ('GATE', 'g'), ('TRIG', 'g'), ('CV', 'c')]),
    dict(id='logic', name='LOGIC', sub='AND, OR, XOR, one-hot gates', color='#7ee0a0', count=4, w=196,
         knobs=[K('fn', 'FUNCTION', 0.0, LST('AND', 'OR', 'XOR', 'ONEHOT'))],
         ins=[('A', 'g'), ('B', 'g'), ('C', 'g')],
         outs=[('OUT', 'g'), ('INV', 'g'), ('GATE', 'g'), ('NGATE', 'g')]),
    dict(id='compare', name='COMPARE', sub='signals to gates, window, Schmitt', color='#7ee0a0', count=2, w=196,
         knobs=[K('thr', 'THRESH', 0.5, ('lin', -1, 1, '')),
                K('win', 'WINDOW', 0.2, ('lin', 0, 0.5, '')),
                K('hyst', 'HYST', 0.1, ('lin', 0, 0.5, ''))],
         ins=[('A', 'c'), ('B', 'c')],
         outs=[('GT', 'g'), ('LT', 'g'), ('WIN', 'g'), ('UP', 'g'), ('DOWN', 'g')]),
    dict(id='edge', name='EDGE', sub='rise, fall and both-edge triggers', color='#7ee0a0', count=2, w=196,
         knobs=[K('width', 'WIDTH', 0.0, ('exp', 4, 2000, 'ms')),
                K('inv', 'INVERT', 0.0, LST('OFF', 'ON'))],
         ins=[('IN', 'g')],
         outs=[('RISE', 'g'), ('FALL', 'g'), ('BOTH', 'g'), ('GATE', 'g')]),
    dict(id='flip', name='FLIP', sub='flip-flops and latches', color='#7ee0a0', count=2, w=240,
         knobs=[K('mode1', 'MODE 1', 0.0, LST('TOGGLE', 'D', 'T', 'JK', 'SR')),
                K('mode2', 'MODE 2', 0.0, LST('TOGGLE', 'D', 'T', 'JK', 'SR'))],
         ins=[('CLK1', 'g'), ('D1', 'g'), ('K1', 'g'), ('CLK2', 'g'), ('D2', 'g'), ('K2', 'g'), ('RST', 'g')],
         outs=[('Q1', 'g'), ('NQ1', 'g'), ('Q2', 'g'), ('NQ2', 'g')]),
    dict(id='count', name='COUNT', sub='counter, divider, bits, staircase', color='#7ee0a0', count=2, w=240,
         knobs=[K('n', 'MODULO', 2 / 14, ('int', 2, 16, '')),
                K('width', 'DIV WIDTH', 0.0, LST('TRIG', 'HALF', 'FOLLOW'))],
         ins=[('CLK', 'g'), ('DIR', 'g'), ('RST', 'g')],
         outs=[('DIV', 'g'), ('CARRY', 'g'), ('B1', 'g'), ('B2', 'g'), ('B4', 'g'), ('B8', 'g'), ('STEP', 'c')]),
    dict(id='timing', name='TIMING', sub='delay, stretch, one-shot, ratchet, mask', color='#7ee0a0', count=2, w=240,
         knobs=[K('mode', 'MODE', 0.0, LST('DELAY', 'STRETCH', 'ONESHOT', 'RATCHET', 'MASK')),
                K('time', 'TIME', 0.55, ('exp', 5, 2000, 'ms')),
                K('sync', 'SYNC', 2 / 6, LST('FREE', '1/32', '1/16', '1/8', '1/4', '1/2', '1 BAR')),
                K('count', 'COUNT', 0.2, LST('2', '3', '4', '5', '6', '8')),
                K('mask', 'MASK', 0.1, ('list', MASKS)),
                K('retrig', 'RETRIG', 0.0, LST('OFF', 'ON'))],
         ins=[('IN', 'g'), ('CLK', 'g')],
         outs=[('OUT', 'g'), ('EOG', 'g')]),
]


# ---------------------------------------------------------------- batch 3: sound sources
TITAN_TABLES = ['SAW>SQR', 'GROWL', 'YOI', 'METAL', 'SYNC', 'SUPER']
BODY_MODELS = ['STRING', 'MARIMBA', 'MEMBRANE', 'GLASS', 'TUBE']
BODY_RATIOS = [[1, 2.003, 3.009, 4.02, 5.04, 6.07],
               [1, 3.93, 9.23, 16.7, 25.8, 36.4],
               [1, 1.59, 2.14, 2.30, 2.65, 2.92],
               [1, 2.32, 4.25, 6.63, 9.38, 12.5],
               [1, 3, 5, 7, 9, 11]]
GEIGER_SRC = ['BACKGROUND', 'BANANAS', 'GRANITE', 'RADON', 'U-GLASS', 'FIESTAWARE', 'TRINITITE', 'CORE']
GEIGER_CPS = [0.35, 0.8, 1.6, 3.2, 6, 12, 28, 160]
MANTLE_VOICINGS = [('OPEN', [0, 4, 7, 9]), ('TRIAD', [0, 2, 4, 7]), ('SUS', [0, 3, 4, 7]),
                   ('CLUSTER', [0, 1, 2, 4]), ('OCTAVES', [0, 7, 11, 14]), ('NINTH', [0, 4, 8, 9])]
FACET_ALGS = ['STACK', 'Y', '2 PAIRS', 'BRANCH', '3 TO 1', 'STACK+2', 'PAIR+1', 'ORGAN']
FM_RATIOS = [('0.5', 0.5), ('1', 1), ('1.5', 1.5), ('2', 2), ('3', 3), ('4', 4), ('5', 5), ('7', 7), ('9', 9), ('14', 14)]
HELIX_RATIOS = [('1/2', 0.5), ('1', 1), ('3/2', 1.5), ('2', 2), ('5/2', 2.5), ('3', 3), ('7/2', 3.5), ('4', 4)]
REEL_TAPES = ['STRINGS', 'CELLO', 'FLUTE', 'CHOIR', 'BRASS', 'ORGAN']
REEL_CHORDS = [('OFF', [0]), ('OCT', [0, 12]), ('5TH', [0, 7]), ('MAJ', [0, 4, 7]), ('MIN', [0, 3, 7]), ('SUS', [0, 5, 7])]

MODULES += [
    dict(id='titan', name='TITAN', sub='dual wavetable bass, wobble engine', color='#ff3f7a', count=2, w=520,
         knobs=[K('t1', 'TABLE A', 0.2, ('list', TITAN_TABLES)),
                K('p1', 'POS A', 0.3, ('pct',)),
                K('t2', 'TABLE B', 0.0, ('list', TITAN_TABLES)),
                K('p2', 'POS B', 0.2, ('pct',)),
                K('mix2', 'OSC B', 0.4, ('pct',)),
                K('uni', 'UNISON', 0.35, ('lin', 0, 40, 'c')),
                K('sub', 'SUB', 0.5, ('pct',)),
                K('flt', 'FILTER', 0.0, LST('LP24', 'BP', 'HP', 'NOTCH')),
                K('cut', 'CUTOFF', 0.38, ('exp', 40, 14000, 'Hz')),
                K('res', 'RESO', 0.35, ('pct',)),
                K('env', 'ENV AMT', 0.2, ('pct',)),
                K('dec', 'DECAY', 0.4, ('exp', 30, 2000, 'ms')),
                K('wrate', 'WOB RATE', 5 / 9, ('list', WO_RATES)),
                K('wcut', 'WOB>CUT', 0.55, ('pct',)),
                K('wpos', 'WOB>POS', 0.35, ('pct',)),
                K('wshape', 'WOB SHAPE', 0.0, LST('SINE', 'TRI', 'SAW', 'SQR')),
                K('drive', 'DRIVE', 0.45, ('pct',)),
                K('glide', 'GLIDE', 0.2, ('exp', 1, 400, 'ms')),
                K('level', 'LEVEL', 0.6, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('VEL', 'c'), ('WOB', 'c'), ('CUT', 'c')],
         outs=[('OUT', 'a'), ('WOB', 'c'), ('ENV', 'c')]),
    dict(id='bodies', name='BODIES', sub='modal physical resonator', color='#e8b04a', count=2, w=330,
         knobs=[K('model', 'BODY', 0.25, ('list', BODY_MODELS)),
                K('bright', 'BRIGHT', 0.6, ('pct',)),
                K('decay', 'DECAY', 0.4, ('pct',)),
                K('pos', 'STRIKE POS', 0.3, ('pct',)),
                K('struct', 'STRUCTURE', 0.2, ('pct',)),
                K('damp', 'DAMPING', 0.2, ('pct',)),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct')),
                K('level', 'LEVEL', 0.65, ('pct',))],
         ins=[('PITCH', 'c'), ('TRIG', 'g'), ('VEL', 'c'), ('DECAY', 'c'), ('EXC', 'a')],
         outs=[('OUT', 'a'), ('EXC', 'a')]),
    dict(id='geiger', name='GEIGER', sub='radioactive trigger source', color='#d6e04a', count=2, w=240,
         knobs=[K('src', 'SOURCE', 4 / 7, ('list', GEIGER_SRC)),
                K('level', 'EXPOSURE', 0.5, ('exp', 0.1, 4, 'x')),
                K('burst', 'BURST', 0.25, ('pct',)),
                K('tone', 'TONE', 0.6, ('exp', 600, 9000, 'Hz')),
                K('vol', 'CLICK', 0.6, ('pct',))],
         ins=[('RATE', 'c')],
         outs=[('AUDIO', 'a'), ('TRIG', 'g'), ('CV', 'c')]),
    dict(id='vcfq', name='VCF-Q', sub='variable-Q resonant filter', color='#3fb6c9', count=4, w=196,
         knobs=[K('freq', 'FREQ', 0.55, ('exp', 30, 14000, 'Hz')),
                K('q', 'Q', 0.55, ('exp', 0.3, 40, '')),
                K('mode', 'MODE', 1 / 3, LST('LP', 'BP', 'HP', 'NOTCH')),
                K('level', 'LEVEL', 0.8, ('pct',))],
         ins=[('IN', 'a'), ('CV', 'c'), ('Q', 'c')],
         outs=[('OUT', 'a')]),
    dict(id='lpg', name='LPG DUO', sub='dual vactrol low-pass gate', color='#9fd4a8', count=2, w=280,
         knobs=[K('d1', 'DECAY 1', 0.4, ('exp', 60, 3000, 'ms')),
                K('m1', 'MODE 1', 0.5, LST('LP', 'COMBO', 'VCA')),
                K('f1', 'PING 1', 0.45, ('exp', 40, 2000, 'Hz')),
                K('d2', 'DECAY 2', 0.3, ('exp', 60, 3000, 'ms')),
                K('m2', 'MODE 2', 0.5, LST('LP', 'COMBO', 'VCA')),
                K('f2', 'PING 2', 0.6, ('exp', 40, 2000, 'Hz')),
                K('res', 'RESO', 0.3, ('pct',)),
                K('level', 'LEVEL', 0.8, ('pct',))],
         ins=[('IN1', 'a'), ('TRIG1', 'g'), ('CV1', 'c'), ('IN2', 'a'), ('TRIG2', 'g'), ('CV2', 'c')],
         outs=[('OUT1', 'a'), ('OUT2', 'a'), ('MIX', 'a'), ('VAC1', 'c'), ('VAC2', 'c')]),
    dict(id='mantle', name='MANTLE', sub='four-voice breathing drone', color='#7a9cff', count=2, w=420,
         knobs=[K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('voicing', 'VOICING', 0.0, ('list', [v[0] for v in MANTLE_VOICINGS])),
                K('oct', 'OCTAVE', 0.5, ('int', 2, 4, '')),
                K('color', 'COLOUR', 0.3, ('pct',)),
                K('beat', 'BEATING', 0.35, ('lin', 0, 14, 'c')),
                K('drift', 'DRIFT', 0.3, ('pct',)),
                K('breath', 'BREATHE', 0.45, ('pct',)),
                K('rate', 'BREATH', 0.55, ('exp', 2.5, 100, 's')),
                K('tone', 'TONE', 0.45, ('exp', 150, 4000, 'Hz')),
                K('air', 'AIR', 0.12, ('pct',)),
                K('sub', 'SUB', 0.25, ('pct',)),
                K('glide', 'GLIDE', 0.5, ('exp', 100, 8000, 'ms')),
                K('width', 'WIDTH', 0.6, ('pct',)),
                K('level', 'LEVEL', 0.6, ('pct',))],
         ins=[('PITCH', 'c'), ('NEXT', 'g'), ('TONE', 'c')],
         outs=[('L', 'a'), ('R', 'a'), ('BREATH', 'c')]),
    dict(id='facet', name='FACET', sub='4-operator FM voice, 8 algorithms', color='#5fd0e8', count=2, w=420,
         knobs=[K('alg', 'ALGORITHM', 0.0, ('list', FACET_ALGS)),
                K('r2', 'RATIO 2', 3 / 9, ('list', [r[0] for r in FM_RATIOS])),
                K('r3', 'RATIO 3', 1 / 9, ('list', [r[0] for r in FM_RATIOS])),
                K('r4', 'RATIO 4', 4 / 9, ('list', [r[0] for r in FM_RATIOS])),
                K('fb', 'FEEDBACK', 0.2, ('pct',)),
                K('bright', 'BRIGHTNESS', 0.45, ('pct',)),
                K('velfm', 'VEL>FM', 0.4, ('pct',)),
                K('atk', 'ATTACK', 0.1, ('exp', 1, 1500, 'ms')),
                K('dec', 'DECAY', 0.5, ('exp', 10, 4000, 'ms')),
                K('sus', 'SUSTAIN', 0.5, ('pct',)),
                K('rel', 'RELEASE', 0.4, ('exp', 20, 3000, 'ms')),
                K('mdec', 'MOD DECAY', 0.45, ('exp', 10, 4000, 'ms')),
                K('tone', 'TONE', 0.6, ('exp', 300, 7000, 'Hz')),
                K('oct', 'OCTAVE', 2 / 3, ('int', -2, 1, 'oct')),
                K('level', 'LEVEL', 0.65, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('VEL', 'c'), ('BRIGHT', 'c')],
         outs=[('OUT', 'a'), ('ENV', 'c')]),
    dict(id='helix', name='HELIX', sub='complex oscillator, FM, folder, timbre sequence', color='#c86bff', count=2, w=420,
         knobs=[K('ratio', 'RATIO', 3 / 7, ('list', [r[0] for r in HELIX_RATIOS])),
                K('fine', 'FINE', 0.5, ('lin', -100, 100, 'c')),
                K('mwave', 'MOD WAVE', 0.0, LST('SINE', 'TRI', 'SAW')),
                K('fm', 'FM INDEX', 0.25, ('pct',)),
                K('timbre', 'TIMBRE', 0.25, ('pct',)),
                K('sym', 'SYMMETRY', 0.5, ('lin', -100, 100, '%')),
                K('seqamt', 'SEQ DEPTH', 0.45, ('pct',)),
                K('seqlen', 'SEQ LEN', 1 / 3, LST('4', '8', '12', '16')),
                K('tone', 'TONE', 0.55, ('exp', 300, 7000, 'Hz')),
                K('env', 'ENVELOPE', 0.0, LST('PLUCK', 'GATE', 'DRONE')),
                K('decay', 'DECAY', 0.35, ('exp', 50, 2500, 'ms')),
                K('glide', 'GLIDE', 0.0, ('exp', 1, 400, 'ms')),
                K('oct', 'OCTAVE', 2 / 3, ('int', -2, 1, 'oct')),
                K('level', 'LEVEL', 0.65, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('FM', 'a'), ('TIMBRE', 'c'), ('NEW', 'g')],
         outs=[('OUT', 'a'), ('MOD', 'a'), ('ENV', 'c')]),
    dict(id='reel', name='REEL', sub='tape-replay keyboard: strings, flutes, choir', color='#c98b4a', count=2, w=420,
         knobs=[K('tape', 'TAPE', 0.0, ('list', REEL_TAPES)),
                K('chord', 'CHORD', 0.0, ('list', [c[0] for c in REEL_CHORDS])),
                K('att', 'ATTACK', 0.4, ('exp', 0.3, 3, 'x')),
                K('rel', 'RELEASE', 0.45, ('exp', 50, 3000, 'ms')),
                K('len', 'TAPE LEN', 0.6, ('lin', 2, 12, 's')),
                K('wow', 'WOW', 0.25, ('pct',)),
                K('flut', 'FLUTTER', 0.15, ('pct',)),
                K('age', 'AGE', 0.3, ('pct',)),
                K('tone', 'TONE', 0.7, ('exp', 400, 12800, 'Hz')),
                K('oct', 'OCTAVE', 2 / 3, ('int', -2, 1, 'oct')),
                K('level', 'LEVEL', 0.65, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('WOW', 'c'), ('TONE', 'c')],
         outs=[('OUT', 'a'), ('ENV', 'c')]),
]


# ---------------------------------------------------------------- batch 4: effects
# 'mem' = samples of the shared effect memory (Data fxb) each instance owns
HALL_TYPES = ['ROOM', 'HALL', 'PLATE', 'CHAMBER', 'CATHEDRAL', 'CLOUD']
HALL_SCALE = [0.35, 1.0, 0.55, 0.7, 1.6, 1.3]
HALL_DIFF = [0.5, 0.62, 0.75, 0.6, 0.65, 0.72]
HALL_MOD = [0.3, 0.5, 0.4, 0.4, 0.6, 1.5]
ECHO_DIVS = [('1/32', 0.125), ('1/16', 0.25), ('1/16.', 0.375), ('1/8', 0.5), ('1/8.', 0.75), ('1/4', 1),
             ('1/4.', 1.5), ('1/2', 2), ('1/2.', 3), ('1 BAR', 4)]
PUMP_RATES = [('1/2', 0.5), ('1/4', 1), ('1/8', 2), ('1/16', 4)]
ST_SLICES = [('1/32', 0.125), ('1/16', 0.25), ('1/8', 0.5), ('1/4', 1)]
ST_LENS = [('1/4 BAR', 1), ('1/2 BAR', 2), ('1 BAR', 4)]
PRISM_IV = [-24, -12, -7, -5, -4, -3, 3, 4, 5, 7, 12, 19, 24]
SYM_CHORDS = [('MAJ', [0, 4, 7]), ('MIN', [0, 3, 7]), ('SUS', [0, 5, 7]), ('5TH', [0, 7]), ('MAJ7', [0, 4, 7, 11]),
              ('MIN7', [0, 3, 7, 10]), ('ADD9', [0, 4, 7, 14])]
VOWELS = [[800, 1150, 2900], [400, 1600, 2700], [350, 2300, 3000], [450, 800, 2830], [325, 700, 2530]]
FX_IO = dict(ins=[('L', 'a'), ('R', 'a')], outs=[('L', 'a'), ('R', 'a')])

MODULES += [
    dict(id='halls', name='HALLS', sub='algorithmic reverb, 6 spaces, shimmer', color='#6fa8ff', count=2, w=420, mem=90112,
         knobs=[K('type', 'SPACE', 0.2, ('list', HALL_TYPES)),
                K('decay', 'DECAY', 0.52, ('exp', 0.2, 16, 's')),
                K('size', 'SIZE', 0.5, ('pct',)),
                K('damp', 'DAMPING', 0.45, ('pct',)),
                K('pre', 'PRE-DELAY', 0.3, ('lin', 0, 250, 'ms')),
                K('tone', 'TONE', 0.62, ('exp', 800, 18000, 'Hz')),
                K('locut', 'LOW CUT', 0.35, ('exp', 20, 1000, 'Hz')),
                K('mod', 'MOTION', 0.25, ('pct',)),
                K('shim', 'SHIMMER', 0.0, ('lin', 0, 80, '%')),
                K('width', 'WIDTH', 0.47, ('lin', 0, 150, '%')),
                K('mix', 'MIX', 0.35, ('pct',))],
         **FX_IO),
    dict(id='echoes', name='ECHOES', sub='tape, digital, ping-pong, multi-head, cloud', color='#ffb347', count=2, w=420, mem=262144,
         knobs=[K('mode', 'MODE', 0.0, LST('TAPE', 'DIGITAL', 'PING-PONG', 'MULTI', 'CLOUD')),
                K('sync', 'SYNC', 1.0, LST('FREE', 'SYNC')),
                K('div', 'DIVISION', 4 / 9, ('list', [x[0] for x in ECHO_DIVS])),
                K('time', 'FREE TIME', 0.57, ('exp', 20, 2000, 'ms')),
                K('fb', 'FEEDBACK', 0.38, ('lin', 0, 110, '%')),
                K('wow', 'WOW', 0.25, ('pct',)),
                K('drive', 'SATURATE', 0.3, ('pct',)),
                K('tone', 'TONE', 0.55, ('exp', 600, 16000, 'Hz')),
                K('locut', 'LOW CUT', 0.4, ('exp', 20, 1500, 'Hz')),
                K('duck', 'DUCK', 0.2, ('pct',)),
                K('freeze', 'FREEZE', 0.0, LST('OFF', 'ON')),
                K('mix', 'MIX', 0.35, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('TIME', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='ensemble', name='ENSEMBLE', sub='chorus, strings, dimension, flanger, through-zero', color='#7fe0c8', count=2, w=330, mem=8192,
         knobs=[K('mode', 'MODE', 0.0, LST('CHORUS', 'STRINGS', 'DIMENSION', 'FLANGER', 'TZ FLANGE')),
                K('rate', 'RATE', 0.38, ('exp', 0.03, 12, 'Hz')),
                K('depth', 'DEPTH', 0.6, ('pct',)),
                K('fb', 'FEEDBACK', 0.5, ('lin', -95, 95, '%')),
                K('width', 'WIDTH', 0.8, ('pct',)),
                K('mix', 'MIX', 0.5, ('pct',))],
         **FX_IO),
    dict(id='phaser', name='PHASE 12', sub='4-12 stage stereo phaser, LFO or envelope', color='#b48cff', count=2, w=420,
         knobs=[K('stages', 'STAGES', 2 / 3, LST('4', '6', '8', '12')),
                K('rate', 'RATE', 0.35, ('exp', 0.02, 10, 'Hz')),
                K('depth', 'DEPTH', 0.7, ('pct',)),
                K('center', 'CENTER', 0.45, ('exp', 120, 4000, 'Hz')),
                K('spread', 'SPREAD', 0.35, ('pct',)),
                K('regen', 'REGEN', 0.47, ('lin', 0, 85, '%')),
                K('stereo', 'STEREO', 0.5, ('lin', 0, 180, 'deg')),
                K('shape', 'SHAPE', 0.0, LST('SINE', 'TRI')),
                K('src', 'SWEEP', 0.0, LST('LFO', 'ENV')),
                K('mix', 'MIX', 1.0, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('SWEEP', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='heat', name='HEAT', sub='tube, tape, fuzz, folder, rectifier, crusher', color='#ff6a3d', count=2, w=330,
         knobs=[K('model', 'MODEL', 0.0, LST('TUBE', 'TAPE', 'FUZZ', 'FOLD', 'RECT', 'CRUSH')),
                K('drive', 'DRIVE', 0.35, ('pct',)),
                K('bias', 'BIAS', 0.5, ('lin', -1, 1, '')),
                K('bits', 'BITS', 0.55, ('lin', 1, 12, '')),
                K('rate', 'SAMPLE RATE', 1.0, ('exp', 300, 24000, 'Hz')),
                K('tight', 'TIGHT', 0.2, ('exp', 20, 800, 'Hz')),
                K('tone', 'TONE', 0.7, ('lin', -1, 1, '')),
                K('level', 'LEVEL', 0.6, ('pct',)),
                K('mix', 'MIX', 1.0, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('DRIVE', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='bode', name='BODE', sub='frequency shifter, ring mod, spiral feedback', color='#e8e05a', count=2, w=330, mem=73728,
         knobs=[K('shift', 'SHIFT', 0.56, ('lin', -500, 500, 'Hz')),
                K('mode', 'MODE', 0.0, LST('SINGLE', 'STEREO', 'RING')),
                K('fb', 'SPIRAL', 0.32, ('lin', 0, 95, '%')),
                K('dtime', 'SPIRAL TIME', 0.55, ('exp', 10, 1500, 'ms')),
                K('tone', 'TONE', 0.6, ('exp', 500, 16000, 'Hz')),
                K('mix', 'MIX', 0.5, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('SHIFT', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='sympathy', name='SYMPATHY', sub='sympathetic strings tuned to a chord', color='#d9a6ff', count=2, w=420, mem=24576,
         knobs=[K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('chord', 'CHORD', 0.0, ('list', [x[0] for x in SYM_CHORDS])),
                K('oct', 'OCTAVE', 1 / 3, ('int', 2, 5, '')),
                K('body', 'BODY', 0.0, LST('HARP', 'SITAR', 'DRONE')),
                K('decay', 'DECAY', 0.55, ('exp', 0.2, 12, 's')),
                K('bright', 'BRIGHT', 0.45, ('pct',)),
                K('damp', 'DAMP', 0.4, ('pct',)),
                K('spread', 'SPREAD', 0.7, ('pct',)),
                K('excite', 'EXCITE', 0.25, ('lin', 0, 200, '%')),
                K('mix', 'MIX', 0.4, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('PITCH', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='vowel', name='VOWEL', sub='formant filter, A-E-I-O-U morph', color='#ff8fb8', count=2, w=330,
         knobs=[K('vowel', 'VOWEL', 0.0, ('pct',)),
                K('shift', 'FORMANT', 0.5, ('lin', -1, 1, '')),
                K('res', 'RESO', 0.45, ('exp', 0.5, 4, '')),
                K('drive', 'DRIVE', 0.35, ('exp', 0.3, 4, 'x')),
                K('mix', 'MIX', 1.0, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('VOWEL', 'c')], outs=[('L', 'a'), ('R', 'a')]),
    dict(id='pump', name='PUMP', sub='glue, 3-band squash, sidechain pump', color='#ff5fa2', count=2, w=330,
         knobs=[K('glue', 'GLUE', 0.3, ('pct',)),
                K('ott', 'SQUASH', 0.0, ('pct',)),
                K('pump', 'PUMP', 0.0, ('pct',)),
                K('rate', 'PUMP RATE', 1 / 3, ('list', [x[0] for x in PUMP_RATES])),
                K('rel', 'RELEASE', 0.5, ('exp', 40, 600, 'ms')),
                K('src', 'KEY', 0.0, LST('CLOCK', 'TRIG')),
                K('gain', 'OUTPUT', 0.55, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('TRIG', 'g')], outs=[('L', 'a'), ('R', 'a'), ('GR', 'c')]),
    dict(id='stutter', name='STUTTER', sub='beat repeat, reverse, tape stop, backspin', color='#ff4f4f', count=1, w=330, mem=393216,
         knobs=[K('type', 'TYPE', 0.0, LST('REPEAT', 'REVERSE', 'TAPE STOP', 'BACKSPIN')),
                K('chance', 'CHANCE', 0.25, ('pct',)),
                K('size', 'SLICE', 1 / 3, ('list', [x[0] for x in ST_SLICES])),
                K('len', 'LENGTH', 0.5, ('list', [x[0] for x in ST_LENS])),
                K('gate', 'GATE', 0.75, ('lin', 20, 100, '%')),
                K('decay', 'DECAY', 0.33, ('lin', 0, 60, '%'))],
         ins=[('L', 'a'), ('R', 'a'), ('TRIG', 'g')], outs=[('L', 'a'), ('R', 'a'), ('ACTIVE', 'g')]),
    dict(id='prism', name='PRISM', sub='harmonizer, cascading pitch-shift echoes', color='#8ff0ff', count=1, w=420, mem=155648,
         knobs=[K('i1', 'VOICE 1', 10 / 12, ('list', [('+' if v > 0 else '') + str(v) for v in PRISM_IV])),
                K('i2', 'VOICE 2', 9 / 12, ('list', [('+' if v > 0 else '') + str(v) for v in PRISM_IV])),
                K('detune', 'DETUNE', 0.15, ('lin', 0, 40, 'c')),
                K('lv', 'BALANCE', 0.5, ('pct',)),
                K('time', 'TIME', 0.6, ('exp', 20, 1500, 'ms')),
                K('fb', 'CASCADE', 0.39, ('lin', 0, 90, '%')),
                K('tone', 'TONE', 0.55, ('exp', 800, 16000, 'Hz')),
                K('mix', 'MIX', 0.4, ('pct',))],
         **FX_IO),
    dict(id='cassette', name='CASSETTE', sub='wow, flutter, hiss, dropouts, warped tape', color='#c9a46b', count=2, w=330, mem=8192,
         knobs=[K('age', 'AGE', 0.4, ('pct',)),
                K('wow', 'WOW', 0.35, ('pct',)),
                K('flutter', 'FLUTTER', 0.3, ('pct',)),
                K('warp', 'WARP', 0.2, ('pct',)),
                K('hiss', 'HISS', 0.15, ('pct',)),
                K('drop', 'DROPOUTS', 0.15, ('pct',)),
                K('mix', 'MIX', 1.0, ('pct',))],
         **FX_IO),
    dict(id='horizon', name='HORIZON', sub='chaotic feedback network, self-oscillating drones', color='#5a7bff', count=1, w=330, mem=131072,
         knobs=[K('size', 'SIZE', 0.5, ('exp', 20, 600, 'ms')),
                K('gravity', 'GRAVITY', 0.72, ('lin', 0, 108, '%')),
                K('damp', 'DAMP', 0.55, ('exp', 300, 14000, 'Hz')),
                K('chaos', 'CHAOS', 0.2, ('pct',)),
                K('warp', 'WARP', 0.3, ('pct',)),
                K('freeze', 'FREEZE', 0.0, LST('OFF', 'ON')),
                K('mix', 'MIX', 0.5, ('pct',))],
         **FX_IO),
    dict(id='twin', name='TWIN', sub='stereo dual filter, spread, motion, envelope', color='#4fd1a5', count=2, w=420,
         knobs=[K('mode', 'MODE', 0.0, LST('LP', 'BP', 'HP')),
                K('poles', 'SLOPE', 1.0, LST('12 dB', '24 dB')),
                K('cutoff', 'CUTOFF', 0.62, ('exp', 60, 18000, 'Hz')),
                K('hp', 'LOW CUT', 0.25, ('exp', 20, 2000, 'Hz')),
                K('res', 'RESO', 0.25, ('pct',)),
                K('spread', 'SPREAD', 0.3, ('lin', 0, 0.75, 'oct')),
                K('motion', 'MOTION', 0.2, ('pct',)),
                K('rate', 'RATE', 0.3, ('exp', 0.02, 2, 'Hz')),
                K('env', 'ENV', 0.5, ('lin', -1, 1, '')),
                K('drive', 'DRIVE', 0.3, ('exp', 0.5, 3, 'x')),
                K('mix', 'MIX', 1.0, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('CUT', 'c')], outs=[('L', 'a'), ('R', 'a')]),
]


# ---------------------------------------------------------------- batch 5: sequencers, granular, matrix, vocoder
# Prime and Terrain patterns are worked out by the rack window from the knobs
# and written to hidden params from PAT_AT on (one per step), so the screen
# shows exactly what gen~ plays.
PAT_AT = 20
PRIME_BANKS = ['EUCLID', 'NUMERIC', 'TIMELINE', 'BREAK']
PRIME_LENS = [8, 12, 16, 24, 32]
PRIME_TIMELINES = ['X..x..x...x.x...', 'X..x...x..x.x...', 'X..x..x...x..x..', 'X..x..x.X..x..x.', 'X.xx.xx.X.xx.xx.',
                   'X..x..x...x...x.', 'X...x.x...x.x...', 'X..x..x...xx....', 'X.x.x..x.x.x..x.', 'X...x..x..x.x...']
PRIME_BREAKS = ['....X..x.x..X...', '..x.X....x..X.x.', '....X.x...x.X..x', 'x...X..x..x.X...', '....X...x.x.X.x.',
                '..x.X..x...xX...', '.x..X....x..X..x', '....X.xx..x.X...']
TERRAIN_ARCH = ['FOUR', 'DRIVE', 'BROKEN', 'BREAK', 'HALF']
TUMBLER_DIVS = [1, 2, 3, 4, 5, 6, 7, 8]
WEAVE_CHORDS = [('TRIAD', [0, 2, 4]), ('7TH', [0, 2, 4, 6]), ('SUS', [0, 3, 4]), ('9TH', [0, 2, 4, 6, 8]), ('POWER', [0, 4, 7])]
WEAVE_PATS = ['UP', 'DOWN', 'UP-DOWN', 'CONVERGE', 'RANDOM', 'THUMB']
GLACIER_WINS = [('100ms', 0.1), ('250ms', 0.25), ('500ms', 0.5), ('1s', 1.0)]
GLACIER_TAKES = [('2s', 2), ('4s', 4), ('8s', 8)]
GLACIER_REGRAB = [('OFF', 0), ('4 BAR', 4), ('8 BAR', 8), ('16 BAR', 16)]

MODULES += [
    dict(id='prime', name='PRIME', sub='rhythm generator, 4 channels, accents', color='#e05d44', count=2, w=420,
         knobs=[K('bank', 'BANK', 0.0, ('list', PRIME_BANKS)),
                K('prime', 'PRIME', 0.35, ('pct',)),
                K('len', 'LENGTH', 0.5, ('list', [str(n) for n in PRIME_LENS])),
                K('f1', 'FADER 1', 0.5, ('pct',)),
                K('f2', 'FADER 2', 0.25, ('pct',)),
                K('f3', 'FADER 3', 0.4, ('pct',)),
                K('f4', 'FADER 4', 0.3, ('pct',)),
                K('prob', 'CHANCE', 1.0, ('pct',))],
         ins=[('CLK', 'g'), ('RST', 'g')],
         outs=[('T1', 'g'), ('T2', 'g'), ('T3', 'g'), ('T4', 'g'), ('A1', 'g'), ('A2', 'g'), ('A3', 'g'), ('A4', 'g')]),
    dict(id='terrain', name='TERRAIN', sub='topographic drum map: kick, snare, hats', color='#c8a24a', count=2, w=330,
         knobs=[K('mode', 'MODE', 0.0, LST('MAP', 'EUCLID')),
                K('x', 'MAP X', 0.2, ('list', TERRAIN_ARCH)),
                K('y', 'MAP Y', 0.35, ('pct',)),
                K('chaos', 'CHAOS', 0.1, ('pct',)),
                K('fk', 'KICK FILL', 0.5, ('pct',)),
                K('fs', 'SNARE FILL', 0.5, ('pct',)),
                K('fh', 'HAT FILL', 0.6, ('pct',))],
         ins=[('CLK', 'g'), ('RST', 'g')],
         outs=[('KICK', 'g'), ('SNARE', 'g'), ('HATS', 'g'), ('ACCENT', 'g')]),
    dict(id='tumbler', name='TUMBLER', sub='bit-counter melodies, 3 dividers', color='#7ec8ff', count=2, w=330,
         knobs=[K('diva', 'BIT A', 0.0, ('list', ['/%d' % v for v in TUMBLER_DIVS])),
                K('divb', 'BIT B', 2 / 7, ('list', ['/%d' % v for v in TUMBLER_DIVS])),
                K('divc', 'BIT C', 4 / 7, ('list', ['/%d' % v for v in TUMBLER_DIVS])),
                K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct')),
                K('gate', 'GATE', 0.5, ('lin', 10, 100, '%')),
                K('prob', 'CHANCE', 1.0, ('pct',))],
         ins=[('CLK', 'g'), ('RST', 'g'), ('INH', 'g')],
         outs=[('PITCH', 'c'), ('GATE', 'g'), ('TRIG', 'g'), ('HALF', 'g'), ('BITS', 'c')]),
    dict(id='weave', name='WEAVE', sub='dual arpeggiator: one chord, two patterns', color='#a0e86f', count=2, w=420,
         knobs=[K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('chord', 'CHORD', 0.0, ('list', [c[0] for c in WEAVE_CHORDS])),
                K('pat1', 'PATTERN 1', 0.0, ('list', WEAVE_PATS)),
                K('pat2', 'PATTERN 2', 2 / 5, ('list', WEAVE_PATS)),
                K('oct1', 'RANGE 1', 0.5, ('int', 1, 3, 'oct')),
                K('oct2', 'RANGE 2', 0.0, ('int', 1, 3, 'oct')),
                K('div2', 'CLOCK 2', 1 / 3, LST('1:1', '1:2', '1:3', '1:4')),
                K('glen', 'GATE LEN', 0.5, ('lin', 10, 100, '%')),
                K('drop2', 'VOICE 2', 0.5, ('int', -2, 2, 'oct'))],
         ins=[('CLK', 'g'), ('RST', 'g'), ('TRANSP', 'c'), ('DEG', 'c')],
         outs=[('PITCH1', 'c'), ('GATE1', 'g'), ('PITCH2', 'c'), ('GATE2', 'g'), ('WRAP1', 'g'), ('WRAP2', 'g')]),
    dict(id='grains', name='GRAINS', sub='granular texture, freeze, spray, feedback', color='#d9c48f', count=2, w=420, mem=131072,
         knobs=[K('size', 'SIZE', 0.45, ('exp', 10, 500, 'ms')),
                K('dens', 'DENSITY', 0.5, ('exp', 1, 60, '/s')),
                K('pos', 'POSITION', 0.2, ('pct',)),
                K('spray', 'SPRAY', 0.3, ('pct',)),
                K('pitch', 'PITCH', 0.5, ('lin', -24, 24, 'st')),
                K('prand', 'PITCH RND', 0.0, ('pct',)),
                K('freeze', 'FREEZE', 0.0, LST('OFF', 'ON')),
                K('fb', 'FEEDBACK', 0.0, ('lin', 0, 90, '%')),
                K('width', 'WIDTH', 0.6, ('pct',)),
                K('mix', 'MIX', 0.6, ('pct',))],
         ins=[('IN', 'a'), ('TRIG', 'g'), ('PITCH', 'c'), ('POS', 'c')],
         outs=[('L', 'a'), ('R', 'a')]),
    dict(id='glacier', name='GLACIER', sub='extreme time-stretch, 2-40x, spectral smear', color='#9ad8ff', count=1, w=420, mem=393216,
         knobs=[K('stretch', 'STRETCH', 0.5, ('exp', 2, 40, 'x')),
                K('win', 'SMEAR', 2 / 3, ('list', [w[0] for w in GLACIER_WINS])),
                K('take', 'TAKE', 0.5, ('list', [t[0] for t in GLACIER_TAKES])),
                K('auto', 'REGRAB', 2 / 3, ('list', [a[0] for a in GLACIER_REGRAB])),
                K('drift', 'DRIFT', 0.2, ('pct',)),
                K('tone', 'TONE', 0.6, ('exp', 400, 6000, 'Hz')),
                K('dry', 'DRY', 0.0, ('pct',)),
                K('level', 'LEVEL', 0.7, ('pct',))],
         ins=[('IN', 'a'), ('GRAB', 'g')],
         outs=[('L', 'a'), ('R', 'a')]),
    dict(id='lattice', name='LATTICE', sub='4x4 matrix mixer with feedback loop', color='#ffd166', count=1, w=420, mem=65536,
         knobs=[K('g%d%d' % (o, i), '%d>%d' % (i + 1, o + 1), 1.0 if i == o else 0.0, ('lin', -1, 1, '')) for o in range(4) for i in range(4)] +
               [K('loop', 'LOOP', 0.25, ('exp', 3, 300, 'ms')),
                K('drive', 'DRIVE', 0.3, ('exp', 0.5, 3, 'x')),
                K('tone', 'TONE', 0.8, ('exp', 500, 9000, 'Hz')),
                K('level', 'LEVEL', 0.75, ('pct',))],
         ins=[('IN1', 'a'), ('IN2', 'a'), ('IN3', 'a'), ('IN4', 'a')],
         outs=[('OUT1', 'a'), ('OUT2', 'a'), ('OUT3', 'a'), ('OUT4', 'a')]),
    dict(id='cipher', name='CIPHER', sub='12-band vocoder with a built-in voice', color='#ff7ad9', count=1, w=420,
         knobs=[K('shift', 'SHIFT', 0.5, ('exp', 0.5, 2, 'x')),
                K('q', 'SHARP', 0.55, ('exp', 2, 14, '')),
                K('react', 'REACT', 0.55, ('exp', 4, 60, 'Hz')),
                K('hiss', 'HISS', 0.25, ('pct',)),
                K('int', 'VOICE', 0.7, ('pct',)),
                K('wave', 'WAVE', 0.0, LST('SAW', 'PULSE', 'BUZZ')),
                K('oct', 'OCTAVE', 0.5, ('int', -1, 1, 'oct')),
                K('tone', 'TONE', 0.7, ('exp', 1500, 7000, 'Hz')),
                K('dry', 'DRY', 0.0, ('pct',)),
                K('hold', 'FREEZE', 0.0, LST('OFF', 'ON')),
                K('level', 'LEVEL', 0.7, ('pct',))],
         ins=[('MOD', 'a'), ('CAR', 'a'), ('PITCH', 'c'), ('GATE', 'g')],
         outs=[('OUT', 'a'), ('ENV', 'c')]),
    # ---- file and recording modules: each instance owns file buffer(s) ---pmf<k> (see file_map)
    dict(id='sampler', name='SAMPLER', sub='your own sounds: keys, chops, one-shots', color='#d8a24a', count=2, w=420, files=1,
         knobs=[K('mode', 'MODE', 0.0, LST('KEYS', 'CHOP', 'ONE-SHOT')),
                K('root', 'ROOT', 60 / 120, ('note', 0, 120)),
                K('slices', 'SLICES', 15 / 31, ('int', 1, 32, '')),
                K('start', 'START', 0.0, ('pct',)),
                K('end', 'END', 1.0, ('pct',)),
                K('pitch', 'PITCH', 0.5, ('lin', -24, 24, 'st')),
                K('att', 'ATTACK', 0.1, ('exp', 1, 2000, 'ms')),
                K('rel', 'RELEASE', 0.45, ('exp', 5, 4000, 'ms')),
                K('loop', 'LOOP', 0.0, LST('OFF', 'ON')),
                K('rev', 'REVERSE', 0.0, LST('OFF', 'ON')),
                K('fit', 'FIT', 0.0, LST('OFF', 'TEMPO')),
                K('tone', 'TONE', 0.9, ('exp', 200, 18000, 'Hz')),
                K('drive', 'DRIVE', 0.0, ('pct',)),
                K('level', 'LEVEL', 0.75, ('pct',))],
         ins=[('PITCH', 'c'), ('GATE', 'g'), ('SLICE', 'c'), ('VEL', 'c'), ('START', 'c')],
         outs=[('L', 'a'), ('R', 'a'), ('ENV', 'c'), ('EOC', 'g')]),
    dict(id='cdj', name='CDJ DECKS', sub='two decks, sync, hot cues, loops, fx, crossfader', color='#e0533d', count=1, w=1000, files=2,
         ui='cdj', mem=2 * CDJ_DS + 64,
         knobs=cdj_knobs(),
         ins=[('IN A', 'a'), ('IN B', 'a'), ('PLAY A', 'g'), ('PLAY B', 'g'), ('CUE A', 'g'), ('CUE B', 'g'), ('XFADE', 'c')],
         outs=[('L', 'a'), ('R', 'a'), ('A', 'a'), ('B', 'a'), ('CUE', 'a'), ('CLK', 'g'), ('BEAT', 'g'), ('BAR', 'g')]),
    dict(id='tape', name='TAPE', sub='record, overdub and play loops in time, or a file', color='#e8453c', count=1, w=420, files=1,
         knobs=[K('mode', 'MODE', 0.0, LST('PLAY', 'REC', 'DUB', 'STOP')),
                K('bars', 'LENGTH', 2 / 7, LST('1/2', '1', '2', '4', '8', '16', '32', 'FILE')),
                K('speed', 'SPEED', 0.75, ('lin', -2, 2, 'x')),
                K('fb', 'DUB FEEDBACK', 0.8, ('pct',)),
                K('start', 'START', 0.0, ('pct',)),
                K('wow', 'WOW', 0.15, ('pct',)),
                K('age', 'AGE', 0.1, ('pct',)),
                K('input', 'INPUT', 0.8, ('pct',)),
                K('thru', 'THROUGH', 0.0, LST('OFF', 'ON')),
                K('level', 'LEVEL', 0.8, ('pct',))],
         ins=[('L', 'a'), ('R', 'a'), ('REC', 'g'), ('PLAY', 'g'), ('SPEED', 'c'), ('RESET', 'g')],
         outs=[('L', 'a'), ('R', 'a'), ('POS', 'c'), ('LOOP', 'g')]),
    dict(id='spools', name='SPOOLS', sub='six drifting tape loops that refresh themselves', color='#b9875a', count=1, w=640, mem=6 * 393216 + 8,
         knobs=[K('len%d' % (i + 1), 'LEN %d' % (i + 1), d / 9, LST('1', '2', '3', '4', '5', '6', '7', '8', '12', '16'))
                for i, d in enumerate([3, 5, 7, 9, 6, 8])] +
               [K('rate%d' % (i + 1), 'SPEED %d' % (i + 1), d / 4, LST('-1', '-1/2', '1/2', '1', '2'))
                for i, d in enumerate([3, 2, 3, 0, 1, 2])] +
               [K('lvl%d' % (i + 1), 'LEVEL %d' % (i + 1), 0.6 if i < 4 else 0.0, ('pct',)) for i in range(6)] +
               [K('refresh', 'REFRESH', 0.15, ('pct',)),
                K('degrade', 'DEGRADE', 0.0, ('pct',)),
                K('wow', 'WOW', 0.25, ('pct',)),
                K('tone', 'TONE', 0.55, ('exp', 400, 6000, 'Hz')),
                K('dry', 'DRY', 0.0, ('pct',)),
                K('level', 'LEVEL', 0.75, ('pct',))],
         ins=[('IN', 'a'), ('CLK', 'g'), ('REC', 'g'), ('CLR', 'g')],
         outs=[('L', 'a'), ('R', 'a')]),
    dict(id='scribe', name='SCRIBE', sub='draw a gesture, it loops in time as CV and notes', color='#8fd14f', count=2, w=420, ui='pad',
         knobs=[K('len', 'LENGTH', 1 / 3, LST('1 BAR', '2 BARS', '4 BARS', '8 BARS')),
                K('speed', 'SPEED', 0.5, LST('1/2', '1', '2')),
                K('steps', 'STEPS', 0.0, LST('OFF', '4', '8', '16', '32')),
                K('smooth', 'SMOOTH', 0.3, ('pct',)),
                K('depth', 'DEPTH', 0.8, ('pct',)),
                K('rate', 'NOTE RATE', 0.5, LST('1/4', '1/8', '1/16')),
                K('dens', 'DENSITY', 0.6, ('pct',)),
                K('range', 'RANGE', 0.5, LST('5', '8', '12')),
                K('root', 'ROOT', 0.0, ('list', NOTE_NAMES)),
                K('scale', 'SCALE', 2 / 7, ('list', [s[0] for s in SCALES])),
                K('oct', 'OCTAVE', 0.5, ('int', -2, 2, 'oct'))],
         ins=[('RESET', 'g'), ('HOLD', 'g')],
         outs=[('X', 'c'), ('Y', 'c'), ('PITCH', 'c'), ('GATE', 'g'), ('VEL', 'c'), ('PHASE', 'c')]),
]


def fx_map():
    """Offsets of each effect type in the shared effect memory: id -> (base, per-instance size)."""
    out, off = {}, 0
    for m in MODULES:
        if m.get('mem'):
            out[m['id']] = (off, m['mem'])
            off += m['mem'] * m['count']
    return out, off


# file buffers: buffer~ ---pmf<k>, stereo, loaded by the rack window. Hidden params
# FILE_AT + 3*f + 0..2 of an instance hold what the window learns about its file f:
# sample rate / 100000, BPM / 300, first beat in seconds / 600
FILE_AT = 56


def file_map():
    """Global file buffer index of each (module id, instance, file): list of (id, i, f, k) and the count."""
    out, k = [], 0
    for m in MODULES:
        for i in range(m['count'] if m.get('files') else 0):
            for f in range(m['files']):
                out.append((m['id'], i, f, k))
                k += 1
    return out, k


# Scribe gestures: SCR_N points of x and y per instance, in the control buffer at SCR
SCR_N = 256


def slot_map():
    """Fixed slot ranges per module type, in DSP processing order."""
    base = 0
    out = {}
    for m in MODULES:
        out[m['id']] = (base, m['count'])
        base += m['count']
    assert base <= NS, base
    return out


def check():
    for m in MODULES:
        assert len(m['knobs']) <= 48 if m.get('ui') == 'steps' else len(m['knobs']) <= NP, m['id']
        assert len(m['ins']) <= NI and len(m['outs']) <= NO, m['id']
    slot_map()


check()
