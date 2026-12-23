# The workshop: 24 small modules to build a sound from nothing

They are in Add a module under **Building blocks**. Every one has a drop-down of types. A type changes the circuit, the faceplate, the screen and what some knobs are called.

A first voice: Sequencer NOTE into VCO and Envelope, VCO OUT into LowPass IN, LowPass OUT into VCA IN, Envelope ENV into VCA CV and LowPass CUT, VCA OUT into the mixer. For chords turn Voices on the VCO up: the filter, amplifier and envelope follow, and every note has its own.

| Module | Types | What it is for |
|---|---|---|
| VCO | 12 | Moog, MS-20, Jupiter-8, Prophet-5, ARP 2600, Juno-106, TB-303, CS-80, VCS 3, Buchla, JP-8000 and a dying circuit |
| Wavetable | 12 | 24 tables, NI Massive's Spectrum, Bend and Formant modes, and more |
| Additive | 10 | 32 sine partials |
| Phase Osc (Operator) | 10 | FM, Casio CZ, VOSIM, formants |
| Strange Osc | 10 | scanned strings, chaos, GENDY, bytebeat, cells |
| Noise | 12 | colours, vinyl, wind, rain, radio, console noise |
| Undertone | 7 | one note divided into four lower ones |
| Resonator | 9 | strings, tubes, skins, wood |
| Low Pass, High Pass, Multi Filter | 13, 10, 16 | classic circuits, Massive's filters, the Xpander's modes |
| Comb, Filter Bank | 10, 8 | flangers, strings, barber pole; twelve bands to draw |
| VCA, Shaper, Ring Mod | 11, 16, 12 | amplifiers, folders and Massive's inserts, ring and frequency shift |
| Dimension, Feedback | 10, 8 | width; a safe loop with room for your own effects |
| Envelope, LFO, Steps, Sample & Hold, Pitch | 12, 12, 8, 10, 8 | everything that moves |
| Vector | 8 | mixes four sounds with one dot |

## Where NI Massive's functions are

| Massive | Here |
|---|---|
| Three wavetable oscillators, WT position, Intensity, Spectrum, Bend, Formant | Wavetable (add as many as you like) |
| Modulation oscillator: ring, phase, position, filter FM | any oscillator into Wavetable RM, PM, POS, or a filter's FM |
| Noise, Feedback | Noise, Feedback |
| Filter 1 and 2, serial or parallel | Multi Filter twice, in a row or both from one OUT; Vector mixes them |
| Daft, Scream, Acid, Double Notch, Comb and the rest | Multi Filter, Comb |
| Inserts: sine and parabolic shaper, hard clip, bit crusher, sample and hold, frequency shifter, delay | Shaper, Ring Mod, Feedback |
| Dimension expander, chorus, flanger, phaser | Dimension, Comb |
| Looping envelopes, crossfading LFOs, Stepper, Performer | Envelope LOOPER, LFO CROSSFADE, Steps STEPPER and PERFORMER |
| Unison, pan and position spread, glide, vibrato, restart | Wavetable's Unison, Width and Scan spread, Pitch, the RESET inputs |
| Macros | the Macros module |

## How it is made

`src/parts.js` runs one audio worklet per part and gives cables between parts up to eight voices, each in stereo when needed. The parts are in `partosc.js`, `partstrange.js`, `partfilter.js`, `partshape.js` and `partmod.js`; faceplates in `partplates.js`, screens in `partscreens.js`, the performer's patches in `aiparts.js`, tests in `tests/parts.test.js`.

A new type: a row in the part's `types`, a `case` in its core, a style in `partplates.js`. The tests then check that it sounds, stays in range and survives every knob at its ends.

## Sources

The code was written for this project from published work and open emulations. Names such as "after Moog" say which circuit a type is modelled on; they are approximations, not the makers' products.

- TB-303 filter: Robin Schmidt's TeeBeeFilter from Open303 (MIT)
- Formant and VOSIM oscillators: Mutable Instruments Plaits, by way of DaisySP (MIT)
- MS-20 filter structure: the Korg35 models by Will Pirkle, also in Faust's vaeffects library
- Filters without a delay in the loop: Vadim Zavalishin, *The Art of VA Filter Design*; pole mixing as described by Electric Druid
- Folders (Buchla 259, Serge, Lockhart): Esqueda, Pöntynen, Parker and Bilbao, DAFx-17 and Applied Sciences 2017
- Supersaw: Adam Szabo's study of the JP-8000
- Vector phaseshaping: Kleimola, Lazzarini, Timoney and Välimäki, DAFx-11; phase distortion from Casio's CZ patents
- Frequency shifter: Olli Niemitalo's Hilbert pair
- Strange oscillators: scanned synthesis (Verplank, Mathews, Shaw), GENDY (Xenakis), bytebeat (Viznut), Chua's circuit; waveguides after Julius Smith, modal bodies after Adrien
