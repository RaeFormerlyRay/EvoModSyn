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
NS = 128       # module slots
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
CTL_SIZE = FIFO + 1024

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


# Each module: id, name, sub, color (anodised header), count (slots), w (px),
# knobs (index = param number), ins, outs, ui (optional special widgets).
MODULES = [
    dict(id='midicv', name='MIDI-CV', sub='note to CV converter', color='#2f7fd8', count=4, w=196,
         knobs=[K('port', 'PORT', 0.0, ('list', PORTS)),
                K('glide', 'GLIDE', 0.0, ('exp', 1, 2000, 'ms')),
                K('bend', 'BEND', 2 / 12, ('int', 0, 12, 'st')),
                K('oct', 'OCTAVE', 0.5, ('int', -3, 3, 'oct')),
                K('prio', 'PRIORITY', 0.0, LST('LAST', 'LOW', 'HIGH'))],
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
