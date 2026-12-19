# PatchMind for Ableton Live (Max for Live)

The PatchMind modules as native Max for Live devices. The AI performer is not
included: Live plays everything. All modules run inside one `gen~` engine,
so the patch cables between them are sample-accurate. You need Live Suite, or
Live Standard with the Max for Live add-on.

## The devices

| Device | Type | What it does |
|---|---|---|
| `PatchMind Rack.amxd` | Instrument | The whole modular. Put it on a MIDI track. **OPEN RACK** opens the rack window, where you add modules and patch cables. The device strip has 8 **Macro** dials, which you can automate and map in Live. |
| `PatchMind MIDI Send.amxd` | MIDI effect | Put it on any other MIDI track and pick **SEND 1–8**. That track's notes reach any MIDI-CV or MIDI DRUMS module set to the same SEND port. The notes also pass through to the track's own instrument. |
| `PatchMind Audio Send.amxd` | Audio effect | Put it on any audio or instrument track and pick **BUS 1–4**. An **AUDIO IN** module set to that bus gets the track's audio (stereo, plus an envelope and a gate). Turn **THRU** off to hear the track only through the rack. |

To install, copy the three `.amxd` files from `ableton/dist/` into your Live
User Library (for example `User Library/Presets/Instruments/Max Instrument`),
or drag them straight onto tracks. They are frozen, so each file is
self-contained.

## Playing it from Live

1. Drop **PatchMind Rack** on a MIDI track and press **OPEN RACK**. A starter
   patch loads: MIDI-CV → VOICE → MIX DESK → MONITOR, and MIDI DRUMS (SEND 1)
   → RHYTHM COMPOSER → MIX DESK.
2. Play or sequence that track: its notes go to every MIDI-CV module set to
   **THIS TRK**.
3. For drums, add a second MIDI track with **PatchMind MIDI Send** on SEND 1
   and a drum clip. Notes C1–G1 (36–43) trigger BD, SD, CLAP, CH, OH, LO TOM,
   HI TOM, RIM. MIDI DRUMS has a **BASE NOTE** knob to move this range.
4. **PULSE** follows Live's transport (bar-locked, with swing). Sequencers and
   bar-synced LFOs use it even when nothing is patched to their clock input.
5. Automate the 8 **Macro** dials in Live, and patch the **LIVE MACROS**
   module's outputs wherever you want them.

The rack is saved with your Live set. **SAVE** and **LOAD** in the rack
toolbar write and read `.json` patch files.

### Audio files

SAMPLER, CDJ DECKS and TAPE play audio files. Click the module's screen (on
CDJ DECKS, the left screen is deck A and the right one deck B; once a track is
loaded, clicking its waveform moves the playhead there, and LOAD picks another) to pick a file,
or drop a file on the rack window or on the drop area of the device: it goes
to the file module you last pointed at. The rack window measures the file and
finds its BPM and first beat, which SYNC and FIT use. The files are saved with
the Live set by their path; a TAPE recording lives only in memory.

Each MIDI-CV has a **VOICE** setting: set up to four MIDI-CV modules to VOICE
1-4 on the same port and each plays one note of a chord.

### Factory presets

**PRESETS** in the toolbar opens 34 ready-made patches: bass, leads, keys,
arps, pads, ambient, generative, rhythm and live-input processing. Picking one
replaces the current rack (save first if you want to keep it). Keyboard
patches play from MIDI on the rack's own track; LIVE IN patches process audio
sent from another track with **PatchMind Audio Send**; generative and rhythm
patches play as soon as Live's transport runs. The same patches are written to
`dist/presets/*.pmrack` by the build, and LOAD opens them. They are defined in
`tools/presets.py`; the test suite loads every one and checks it makes sound.

### Rack window controls

* Drag a knob up or down (hold Shift for fine control). Double-click it to
  reset.
* Drag from an output jack to an input jack to patch. Drag a plugged input
  away to move or remove its cable. Double-click an input to unplug it.
  Right-click (or Ctrl-click) a jack to remove the cable placed on it most
  recently. Alt-click an output to pull every cable from it.
* Drag a module's header to move it, and click its red × to remove it.
* **CABLES** cycles cable transparency.
* Drag empty space or the scrollbar to scroll.
* Jack rings show the signal type: red is audio, amber is CV, green is
  gate/clock/trigger. The LED next to each output shows activity, and
  cables glow with pulses running along them while signal flows.
* **Modulate any knob:** drag a cable from an output and drop it on a knob.
  The cable plugs into the knob's centre (the knob still turns), an arc
  around it shows the range and a dot shows the live value. Hold Ctrl (or
  Alt) and drag the knob to set the range (negative inverts, zero removes
  the cable); right-click the knob to remove its newest cable.
* **Gates flip switches:** drop a gate output on a two-way switch (the lit
  push buttons) and every gate flips it. On a multi-choice knob each gate
  steps to the next choice, and on a sequencer step or accent button each
  gate toggles that step.
* Every module has a screen that shows what it is doing: scopes, envelopes
  with a glowing head that follows the real timing, LFO traces, meters,
  pads and piano rolls.

## Modules

| Module | Slots | Notes |
|---|---|---|
| MIDI-CV | 4 | PORT (this track or SEND 1–8), glide, bend range, octave, last/low/high priority. Outputs PITCH (1 V/oct, 0 = C4), GATE, TRIG, VEL, MOD (CC1), BEND, AFTER, CC74 |
| MIDI DRUMS | 2 | 8 consecutive notes become 8 velocity triggers |
| PULSE | 1 | Live-locked or free clock: 32nd, 16th, 8th, beat, bar, reset, run, bar phase |
| LIVE MACROS | 1 | The 8 automatable device dials as CV |
| AUDIO IN | 2 | Live audio from BUS 1–4 (PatchMind Audio Send): L, R, MONO, ENV, GATE |
| SEQUENCER | 2 | 16 steps (pitch, gate, accent), 8 scales, root, 4 directions, gate length, transpose |
| VOICE | 4 | Analog modeling: ACID (303-style diode ladder), LADDER (Moog-style), SCREAM (MS-20-style), JOVE (Jupiter-style), PROPHECY (Prophet-style poly-mod), SEM, ODYSSEY (sync sweep) |
| BITBOX | 2 | 8-bit chip voice: pulse 12/25/50 %, 4-bit triangle, noise, arpeggio, vibrato, sweep, crush |
| RHYTHM COMPOSER | 2 | 808 / 909 / DIRT / LOFI kits: BD, SD, CLAP, hats, toms, rim (no cowbell) |
| CONTOUR | 4 | ADSR, AD or looping envelope |
| SWARM LFO | 2 | Free or bar-synced: sine, triangle, saw, square, S&H, drift, two phase-spread sines |
| TOOLBOX | 2 | Two VCAs with CV amount and offset, sum, invert, sample and hold with slew |
| WAVEFOLD | 2 | Serge-style sine folder |
| MIX DESK | 1 | 6 channels with level, pan, tempo-synced tape echo and plate sends |
| MONITOR | 1 | Master out to Live with a limiter and meters |
| ORBIT | 2 | Four morphing LFOs (11 shapes), free or synced 8 bars–1/32, cross-mod, fade-in, phase spread; O1–O4 and SUM |
| ATTRACTOR | 2 | Lorenz, Rössler, Thomas and logistic chaos: X, Y, Z and a CROSS trigger; the screen draws the attractor |
| PERFORMER | 2 | Two lanes of 16 drawn curve steps (click a step for its shape, drag for level), presets, bar-locked |
| FOLLOWER | 2 | Envelope follower: ENV, INV (ducking) and TRIG on transients |
| BUILD | 1 | Riser over 1–16 bars from the next bar, DROP trigger at the end |
| SLOPE | 4 | Serge-style rise/fall function, log/lin/exp, cycle, EOR and EOC |
| WORKOUT | 2 | Eight clock outputs: rates 4 bars–1/32, Euclid fills, probability, shift |
| MARBLES | 2 | Random gates (T1–T3) and voltages (X1–X3) with déjà vu loop, spread, bias, scale quantizer (QIN→QOUT) |
| ENTROPY | 2 | Noise shift-register sequencer: density, lock, loop, noise colour, scale |
| LOGIC | 4 | AND, OR, XOR, one-hot of A/B/C: OUT/INV triggers, GATE/NGATE levels |
| COMPARE | 2 | A against B or a threshold: GT, LT, WIN, Schmitt UP/DOWN |
| EDGE | 2 | RISE, FALL, BOTH triggers of a set width, GATE |
| FLIP | 2 | Two flip-flops: toggle, D, T, JK, SR latch |
| COUNT | 2 | Counter/divider modulo 2–16: DIV, CARRY, bits 1/2/4/8, STEP staircase |
| TIMING | 2 | Delay, stretch, one-shot, ratchet, mask (11 patterns, clocked) |
| TITAN | 2 | Dual wavetable bass (6 morphing tables, 3-voice unison, sub), LP24/BP/HP/notch, tempo-locked wobble to cutoff and table position; the screen stacks the table frames |
| BODIES | 2 | Modal physical resonator: string, marimba, membrane, glass, tube; strike position, structure, damping; EXC input to excite it with audio |
| GEIGER | 2 | Radioactive random triggers from 8 sources, bursts, click audio, count-rate CV; needle meter in CPM |
| VCF-Q | 4 | Variable-Q state-variable filter: LP, BP, HP, notch, CV on frequency and Q |
| LPG DUO | 2 | Two vactrol low-pass gates (LP, combo, VCA); with nothing in IN a trigger pings a built-in bongo tone |
| MANTLE | 2 | Four-voice drone chord in a scale and voicing, beating, drift, breathing, air; NEXT steps I–vi–IV–V; stereo L/R |
| FACET | 2 | 4-operator FM voice, 8 algorithms drawn live on the screen, op 4 feedback, separate modulator decay |
| HELIX | 2 | Complex oscillator: FM from a ratio-locked modulator, wavefolder, symmetry, a per-note timbre sequence (NEW reseeds it) |
| REEL | 2 | Tape-replay keyboard: strings, cello, flute, choir, brass, organ, chords, a tape that runs out, wow, flutter, age |
| HALLS | 2 | Algorithmic reverb: room, hall, plate, chamber, cathedral, cloud; pre-delay, damping, motion, shimmer, width |
| ECHOES | 2 | Tape, digital, ping-pong, multi-head and cloud delay, synced or free, wow, saturation, ducking, freeze |
| ENSEMBLE | 2 | Chorus, string ensemble, dimension, flanger, through-zero flanger |
| PHASE 12 | 2 | 4–12 stage stereo phaser, LFO or envelope sweep, regeneration |
| HEAT | 2 | Tube, tape, fuzz, wavefolder, rectifier, bitcrusher with sample-rate reduction |
| BODE | 2 | Frequency shifter (single, stereo up/down, ring) with spiral feedback |
| SYMPATHY | 2 | Six sympathetic strings tuned to a chord (or the PITCH input): harp, sitar, drone |
| VOWEL | 2 | Formant filter morphing A-E-I-O-U, formant shift, drive |
| PUMP | 2 | Glue compressor, 3-band squash, sidechain pump on Live's grid or a trigger |
| STUTTER | 1 | Beat repeat, reverse, tape stop, backspin on bar lines (chance) or a trigger |
| PRISM | 1 | Two pitch-shifting echo voices that cascade |
| CASSETTE | 2 | Wow, flutter, warp, hiss, dropouts, age |
| HORIZON | 1 | Chaotic four-line feedback network that self-oscillates past 100% gravity, freeze |
| TWIN | 2 | Stereo dual filter with spread, motion LFO and envelope |
| PRIME | 2 | Four-channel rhythm generator: Euclid, numeric, world timelines, breakbeat ghosts; per-channel faders, accents (A1–A4) |
| TERRAIN | 2 | Topographic drum map (kick, snare, hats) with fills, chaos and accent; or Euclid mode |
| TUMBLER | 2 | Bit-counter melodies from three dividers, scale and root; INH holds it |
| WEAVE | 2 | Two arpeggiators over one chord: six patterns, ranges, voice 2 on a slower clock, TRANSP and DEG inputs |
| GRAINS | 2 | Granular texture from IN: size, density, position, spray, pitch and its randomness, freeze, feedback |
| GLACIER | 1 | Grabs 2–8 s of IN (on GRAB, every few bars, or the first sound) and stretches it 2–40x |
| LATTICE | 1 | 4x4 matrix mixer (–1…+1 per cross point) with a short feedback loop, drive and tone |
| CIPHER | 1 | 12-band vocoder: MOD is the voice, CAR the carrier, or a built-in saw/pulse/buzz voice on PITCH/GATE |
| SAMPLER | 2 | your own audio file: KEYS (pitch from ROOT), CHOP (equal slices picked by note or SLICE CV), ONE-SHOT; start/end, loop, reverse, FIT to tempo, tone, drive |
| CDJ DECKS | 1 | the web CDJ Deck's two decks and DJ mixer: click a waveform to move the playhead, PLAY, CUE, SYNC (to Live or to the other deck), key lock, quantize, reverse, vinyl brake (Shift-click: backspin), HP cue, 8 hot cues (Shift- or right-click clears), auto loop, 1/2, X2, loop in/out, loop roll, beat jumps, nudge, REC of the rack or IN A/B onto a deck; per deck pitch (8/16/50 %), key shift, SPEED with its own smooth SPD RNG (up to x17, below centre slows, stops, then plays backwards), trim, 3-band kill EQ, filter, beat-synced FX (echo, reverb, flanger, phaser, gate, lo-fi) with beats and wet, loop size, wow, sample rate, bits, drive, fader; crossfader with curve, master, tame, cue mix; CLK/BEAT/BAR from the master deck |
| TAPE | 1 | records and overdubs its input in time with Live (1/2-32 bars) or plays a loaded file; varispeed, wow, age |
| SPOOLS | 1 | six tape loops grabbed from IN on the bar, each with its own length and speed, drifting and refreshing |
| SCRIBE | 2 | draw a gesture on its screen: it loops over 1-8 bars as X/Y CV and plays notes in a scale |

Effects take L and R (R uses L when nothing is patched) and give L and R.

## Roadmap

* **Phase 2, voices:** Titan (wavetable dubstep bass), Bodies (physical
  modeling), Geiger, Serge Slope and VCF-Q, SC-808, Prime, Entropy, Marbles,
  Workout, Contour (Maths-style).
* **Phase 3, effects and the rest:** the 13 effects, the modulation modules
  (Orbit, Performer, Attractor, Follower), logic modules, Grains, Sampler,
  Tape and the newer sequencers (Tumbler, Scribe and others).
* **Phase 4:** modulation inputs on every knob, MIDI-mappable knobs, more
  instances.

## Building and testing

```
python3 ableton/build.py              # writes ableton/dist/*.amxd
python3 ableton/tests/test_amxd.py    # container and patcher structure checks
node --test ableton/tests/rack.test.js   # runs the gen~ DSP offline
node ableton/tests/ui_preview.js /tmp/ui # renders the rack window in Chromium
node ableton/tools/render_demo.js demo.wav
```

There is no Max in CI. To test offline, `tests/gensim.js` translates the gen~
code to JavaScript, and `tests/jsui_shim.js` maps the jsui drawing API onto a
browser canvas. Neither one replaces a check in Live.

Files:

* `catalog.py` lists every module: its knobs, jacks, colours and slots.
* `dsp/rack.genexpr` holds the DSP for every module.
* `ui/rack_ui.js` is the rack window.
* `build.py` builds all three devices.

The `.amxd` container format follows the notes in
[m4l-builder](https://github.com/alaarab/m4l-builder) (MIT).
