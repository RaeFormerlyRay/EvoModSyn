# PatchMind Modular

A modular synthesizer that runs in the browser, with patch cables you can see, and an AI performer that designs patches and plays live sets. Everything runs on the Web Audio API with no build step and no dependencies.

## Run it

Open `index.html` through any static server, for example:

```
python3 -m http.server 8000
# then open http://localhost:8000
```

Press **Power on** (browsers only allow sound after a click), type an action such as "Design an acid bass patch" or "Play a full 15 minute acid live performance", set the performer's personality, and press **Perform**.

`python3 build.py` inlines everything into `dist/patchmind.html`, a single page that can be published as a Claude artifact. The sample library is copied next to it as `dist/samples/` and loaded on demand, so the page itself stays small.

## Ableton Live version

`ableton/` holds a native Max for Live version of the modules, without the AI performer. It has a rack instrument with patch cables, a MIDI Send device, and an Audio Send device. You play it from Live's tracks and transport. See [ableton/README.md](ableton/README.md).

## Modules

| Module | What it is |
|---|---|
| Pulse | Master clock with tempo and swing (CLK, BEAT, BAR outs) |
| Sequencer A / B | 16-step sequencers with 8 patterns (A–H) and a song mode that chains patterns with repeat counts. Per step: pitch, gate, accent, slide, probability and ratchets (1–4). Global: length, direction (fwd/rev/ping/random/drunk), clock divide, root, scale, octave, transpose, gate length, probability, random ratchets. PAT output fires at each pattern start |
| Entropy | Noise-driven sequencer: white/pink/brown/chaos noise, a lockable shift register loop, density, range, slewed random CV |
| Rhythm Composer | 808 / 909-style drum synth with 10 voices (BD SD CP CH OH LT HT RS CB CY), 808, 909, Dirt and LoFi kits, a 16-step grid and a trigger input |
| SC-808 | A TR-808 ported from Yoshinosuke Horiuchi's open-source SuperCollider SC-808: 15 voices (BD SD CP, three toms, three congas, RS, claves, maracas, CH OH CY; no cowbell), the SC-808's own tone and decay knobs, a Hi Cut, a 16-step grid with 8 patterns and a song chain, CLK/TRIG inputs |
| Voice 303 / Voice Poly | Analog-modeling mono voices with 7 models: Acid (303-style), Ladder (Moog-style), Scream (MS-20-style), Jove (Jupiter-8-style), Prophecy (Prophet-5-style poly-mod), SEM (Oberheim-style), Odyssey (ARP-style) |
| Titan | Dual wavetable bass synth for dubstep: 6 morphing tables, unison, sub, 4 filter types, tempo-synced wobble LFO to cutoff and table position, drive and compression |
| Bitbox | 8-bit sound chip voice: pulse 12.5/25/50%, 4-bit triangle, LFSR noise, arpeggios, vibrato, bit crushing, stepped volume envelopes |
| Bodies | Physical modeling: Karplus-Strong string and tube, modal bell, marimba, membrane and glass |
| Geiger | Geiger counter with real decay statistics (Poisson process), sources from background radiation to a reactor core, burst clustering, click audio, trigger and count-rate CV outs |
| Slope, Wavefold, VCF-Q | Serge-inspired rise/fall function generator, sine wavefolder and variable-Q filter |
| Mix Desk | 8 channels with pan, low / mid / high EQ, mute, solo, two groups, and sends to a tempo-synced tape delay and a plate reverb |
| Monitor | Limiter, scope, spectrum, and the analyser the AI listens through |
| Contour | Dual function generator (Maths-style): rise, fall, curve, cycle, attenuverters, SUM/INV, end-of-rise and end-of-cycle triggers |
| Swarm | Eight related LFOs from one rate, with rate and phase spread, six shapes and tempo sync |
| Workout | Eight-output clock brain: divide and multiply from 4 bars to 1/32, euclidean fills, chance, rotation |
| Grains | Granular processor: records any input, replays it as grains with position, size, density, pitch, spray, reverse, freeze and feedback |
| Marbles | Random gates (T1-T3) and voltages (X1-X3) with déjà vu looping, spread and bias, a quantized NOTE out and a CV quantizer |
| Toolbox | Four VCAs/attenuverters with CV, offset, sample and hold with slew, AND/OR/XOR logic, crossfader |
| Tape | Plays the timeline's audio clips on four tracks (T1-T4 and a mix out) |

## The case (23 December 2026)

The app looks and works like a Eurorack case: reddish worn wood, metal rails, a faceplate per module, and knobs, jacks, switches and plugs photographed from every side.

- **Panels around the case** hold what used to sit in menus. On the left are the performer's: ideas, Next step, working together, personality, hands, library, listening and the log. On the right are the rack's: the module you touched last (its presets, every setting and its modulation), the module browser, patches, scenes, keys, record and rack tools. Click a title to fold a panel, **Hide** to fold a whole side to a strip of names. The page remembers it.
- **A cable fits any knob or switch.** Drag from an output, and an input appears beside every control. Drop the cable on the control or on its input; it stays visible while something is plugged in. Pull it out like any other cable.
  - A turning knob follows a voltage by its depth (Alt + drag). A gate pushes it for as long as the gate lasts.
  - A stepped knob moves through its positions with a voltage. Each trigger moves it on by one, a held gate pushes it by the depth.
  - A switch flips while a gate (or a signal above a quarter of full level) is high. A trigger, which has no length, flips it until the next one. Mixer mutes, solos and groups and the Duet buttons take gates too.
- Carry a cable to the edge of the case and the rack scrolls that way.

Twenty-four small modules (VCO, low-pass, high-pass, VCA, envelopes, wavetables and stranger things) are there to build a sound from nothing: see [docs/WORKSHOP.md](docs/WORKSHOP.md).

The pictures are made by tools, so they can be made again: `node tools/make_faceplates.js` paints the faceplates from the table in `src/panels.js` (a new module needs a line there), `tools/make_hardware.py` renders the hardware in Blender, `tools/make_wood.py` makes the wood, and `node tools/make_heroes.js` works out which modules have room for large knobs. Turning a knob only moves its picture sheet, so nothing in 3D runs in the browser.

## Help on anything you point at (24 December 2026)

- **Help** sits at the foot of the left side. Click its title, or press `?`, to open it, and again to fold it. While it is open, pointing at anything explains it: what a module is for and how to patch it, what each of its knobs, switches, jacks and displays does, what every button, field and panel is for. A knob also shows its value, its range or positions, and the cable that moves it.
- Point at a module's title or an empty part of it for the whole module on one page. Hold Shift to keep a page while you move over to scroll it. On a touch screen, tap. The keyboard focus works too.
- The words are in `src/helpwords.js` (modules, knobs, types, the dials of Fathom and Brick) and in the tables at the top of `src/help.js` (everything around the rack). `tests/help.test.js` fails when a new knob, type, display, button or panel has no words, so add them together. Folded, Help does nothing at all.

## Keep, play and shape your music (21 December 2026)

- **Patches** (right-hand panel): save, open, autosave with restore, a patch code to share, and recording to WAV, whole mix or one file per part. Undo and redo cover everything you do, not only the AI's moves (Ctrl+Z, Ctrl+Shift+Z).
- **Keys**: play any voice from the computer keyboard or a MIDI keyboard, with chords, sustained notes, MIDI learn for knobs and recording into a sequencer's steps. The voices are polyphonic. MIDI needs a browser that allows it; a page inside Claude may not.
- **Scenes**: eight snapshots of the rack, with a morph slider between any two.
- **Add a module** is a browser with pictures, search, categories, favourites, presets of your own and what each module goes well with. **Add module** under the rack, or the `/` key, opens it at the search box, even with the side panels folded away. Search takes names, sounds, synth words (VCO, low-pass, S&H) and gear (909, Moog, Mellotron), forgives small typing mistakes, and Enter adds the marked result. The extra search words are in `src/find.js`. Everything else comes from one file, `src/catalog.js`; `node tools/make_thumbs.js` takes the pictures again.
- **Rack**: zoom, a map, folding, drag to reorder. **Edit** on a sequencer or drum machine opens a piano roll with rotate, reverse, transpose, double, copy and paste. Drag sections of the song map to reorder them, and click one to repeat, lengthen, lock or remove it.
- **Engine**: note timing, envelopes and knob modulation run on the audio thread (`src/worklets.js`), so a busy page no longer drags the beat or drops steps. The CPU meter also counts gaps in the sound where the browser reports them.

## The performer, rebuilt (21 December 2026)

`src/ai.js` is now split by job: `ailisten`, `aihands`, `aiplan`, `aicompose`, `airecipes`, `aimoves`, `aihardware`, `aisections`, `aiperform`. What it thinks with has its own files:

- **Phrases** (`src/judge.js`): it makes one change, then compares the eight bars after it with the eight before. What clearly made things worse is taken back out.
- **Taste** (`src/taste.js`): More like this, Less like this, A or B, and the directions you choose are remembered per genre and per kind of section, in your browser. Forget all clears it.
- **Motif** (`src/motif.js`): each song starts from an idea of three to five notes. The verse thins it out, the chorus states and answers it, the build breaks it up and climbs, the bridge turns it upside down.
- **Logic** is no longer patched into every song. It picks none, one or two ideas that suit the genre and that you can hear. Ask for logic in the action and it uses all six modules. Modules nothing is plugged into are cleared away, except those you added.
- **Working together** (`src/copilot.js`): Give me ideas offers two or three directions with a four-bar preview each. With Ask first on, it offers them before a big change and plays on while you decide. Press a move in the log to read why it was made and hear the music with and without it. Trade fours: you play four bars, it answers with four built from your rhythm.
- **Sound rules** (`src/rules.js`): no bells, no cowbell, nothing shrill, every source through an effect. They are checked on every design, and tested over every genre.

## Timeline

The strip under the rack works like a DAW timeline.

* **Record** (● or R) captures everything you and the AI do: knob turns become automation lanes, and cables, added or removed modules, pattern edits, transport and the AI's narration become events. AI moves are cyan, yours are amber.
* **Play** (Space) restores the patch as it was when recording started and replays every move, with knobs and cables glowing as they change. Shift-drag in the ruler to set a loop.
* **Edit**: drag points and events to move them, drag points up and down to change values, double-click a lane to add a point, Alt-click or Delete to remove, drag a box to select several. The inspector in the toolbar edits the selected item's exact time and value. **＋ Action** inserts a knob move, cable, module, clock start/stop or marker at the playhead.
* **Audio clips**: drop audio files onto an audio track (or use ♫ Audio). Drag to move, drag the edges to trim, drag the white handles for fades, S splits at the playhead, Ctrl+D duplicates. Clips play through the Tape module, which you can patch anywhere.

Use **Add a module** in the right-hand panel, or **+ Add module** in an empty stretch of the case, to add as many extra sequencers, voices, mixers and utilities as you like, and the × on a panel to remove it. The Monitor has four inputs, so extra mixers can be patched in.

On a sequencer, the A–H buttons pick a pattern (it switches when the current one ends), SONG turns song mode on, and the PITCH/PROB/RATCH button picks what dragging a step edits. In the song chain, click an entry to double its repeats, Shift-click to change its pattern, Alt-click to remove it, and + to append the selected pattern.

Jack colours: silver is audio, orange is CV, green is clock/gate/note events (green connects to green, and to any knob or switch). Drag from a jack to another jack to patch, drag a plugged input away to unplug, double-click a jack to clear it. Drag knobs up and down (Shift for fine), double-click to reset.

## The AI performer

With **Claude plans** selected (the default when the page is opened inside Claude), the performer does what you type (`src/director.js`). It does not pick a genre. A request goes through five steps:

1. **Read.** Claude lists every separate thing you asked for, works out what the names mean ("Druqs" is Aphex Twin's *Drukqs*), searches the web for how that music is made, and picks the records in its library to work from. **What I understood** shows its reading, its guesses and its sources.
2. **Rack.** It adds the modules the plan needs and nothing else. "Use Fathom" means Fathom makes the sound.
3. **Write.** Claude writes one instrument at a time, and the hands play each line in as it arrives. The clock starts with the first one, so you hear the piece grow. Effects, mix and form come last. The status line counts the time while Claude thinks. If it breaks off, what is written keeps playing and **Carry on** takes it up from there. `src/manual.js` describes the live rack to Claude and checks each line against it.
4. **Check.** The result is tested: the modules, tempo, key, length and "only" or "without" requests, plus anything unplugged, silent or empty. What failed goes back to Claude, twice at most. What still does not hold is marked as not managed.
5. **Play.** Each section and each change lands on its bar. **Next step** changes one thing while the piece plays, and **Play it again** repeats the piece.

If Claude cannot be reached, the performer says why and does not swap in a genre recipe. **Built-in** (below) works without Claude.

### The reference library

`src/listen.js` listens to a recording and measures its tempo, swing, key, drum pattern bar by bar, how much bars change, bass line, chords, density, brightness and form. The library (`src/library.js`) starts with the albums in `tools/shelf_albums.txt`: a list of favourites, and foundational albums for every genre the app knows. `node tools/listen_library.js` measured them from 30-second previews and wrote `src/shelf.js`, which holds numbers and patterns and no audio.

Drop MP3s (or any sound file the browser can read) on **Reference library** to add to it. The file is measured in your browser and the audio is not kept. The measurements stay in that browser; **Save my additions to a file** downloads them, and dropping that file back in restores them.

The page can read about music on the web but cannot hear audio on websites. What it has heard is the library.

### The built-in performer

* **Reads the brief.** The action text sets the genre (acid, dubstep, drum and bass, techno, house, chiptune, ambient, noise, trap, experimental), the mode (design a patch, perform a set of a given length, or tweak what is playing) and the duration. The personality text sets traits such as aggression, chaos, calm, melodic and dark.
* **Patches visibly.** A glowing cursor travels to each jack and knob. Cables are carried across the rack and plugged in, knobs turn smoothly, sequencer steps and drum cells light up as they are written, and the log explains every move.
* **Listens.** Every 200 ms it measures loudness, spectral brightness, low end, rhythmic motion and an overall energy score from the master output, and compares them with its targets.
* **Learns.** It chooses among about 25 moves (filter sweeps, drive, drum mutes and fills, sequence mutations, wobble rate changes, modulation patches, layering voices in and out, delay throws and more), scores each one by how much closer it moved the sound to the target, and keeps a running value per move. Those values are saved in the browser and shown in the console, so it gets better at your rack over time.
* **Reset all.** The button in the Rack panel stops the AI, empties Layer B, removes every added module, clears every pattern and cable, and turns every knob down (bipolar knobs to centre; switches and tempo stay at defaults). Every new AI design or set also starts from a blank rack at default settings.
* **Grows the rack.** It can add new modules while it works: an extra sequencer plus a voice for each new layer, and another mixer when every channel is taken. Ask for something "complex", "layered" or a "song" to get more layers. It writes patterns A–D (main, variation, stripped-back, fill) for each sequencer and chains them into a song.
* **Composes fresh lines.** Every melody, bass and acid line is built from a randomly chosen rhythm (euclidean, additive groupings like 3+3+2, call and response, syncopated, dotted, sparse, driving 16ths) and pitch idea (a short motif developed by inversion, transposition or reversal, a wandering line with leaps, arpeggios over a random chord loop, a contour shape, a melody against a pedal note), then checked against recent lines so it doesn't repeat itself. Each design picks one key for every layer. The log names the idea it used.
* **Writes songs.** Sets and designs follow a song form: verse / chorus by default (intro, verse, build, chorus, verse, build, chorus, bridge, build, final chorus, outro), or pop with a pre-chorus, club build-and-drop, AABA, or an ambient arc, picked from the brief or the "Song" menu. `src/theory.js` holds the music theory it uses: the energy of each section, functional harmony and progressions per section, harmonic rhythm, cadences, melody writing (chord tones on strong beats, a repeated hook, higher register in the chorus), bass and arpeggio writing, and drum arrangement per section. Sequencers set to *Harmony: SONG* follow the chord progression, and the drum machine now has eight pattern banks with song mode.
* **Plans ahead while it plays.** While one section plays and the performer tweaks it, the AI writes the next section into spare pattern banks, and everything switches on the bar line. The song map shows the playing section, the one being planned and the ones ready.
* **Builds, push-pull and transitions.** Builds raise filters and reverb, double the snare roll halfway through, then pull the kick and bass out for the last bar so the chorus or drop slams back in. Phrase ends get fills, choruses get a crash, the filters breathe in and out halfway through long phrases, and the final chorus can lift the key by one or two semitones.
* **Avoids sameness and farty synths.** It counts how long each part has looped unchanged (lead 8 bars, arps 12, bass and drums 16) and develops it before it gets annoying. Sound-design guardrails and the critic steer away from buzzy low square waves, closed resonant filters, blatty envelopes and overdriven low notes.
* **Listens back and critiques itself.** Every 60 seconds (adjustable) it records 6 seconds of the master and measures level, clipping, spectral balance, roughness (sensory dissonance), the key it hears versus the keys the sequencers use, and motion. It asks what works, what doesn't and what clashes, then corrects course and credits or blames the moves it made since the last listen. With the Claude brain, Claude judges it from a spectrogram image plus the measurements and patch state; otherwise a built-in critic does. The clip, the spectrogram and the verdict appear under "Listening back".
* **Performs.** For a set it builds an energy arc (intro, build, drop, break, build, peak, outro) across the requested length, switches sequencer patterns to match each section, writes new variations, adds layers, and keeps shaping the sound until the end, then fades out.

## Two layers

The rack holds two complete, independent modular systems, **Layer A** and **Layer B**, each with its own modules, cables, chords and master bus. The tabs above the rack switch which one is on screen (the other keeps running off screen). Opening Layer B the first time, or pressing **Copy A → B**, duplicates the whole Layer A rack into it. The **A ⟷ B** crossfader blends the two masters (equal power), and the meters next to it show each layer's level.

With **Two layers** ticked, the performer finishes the Layer A design, duplicates it into Layer B, and gives Layer B a contrasting sound (other voice models, kit, octave and space). The song engine then puts the choruses (and sometimes the bridge) on Layer B and everything else on Layer A. On a layer change, the new layer's master rises over the last beat before the downbeat and the old one falls just after. During a build, the next layer creeps in underneath, drops out for the pull bar, and pushes back in on the downbeat. The view and the hands follow the layer that is playing. The timeline records layer fades and the edits on each layer (Layer B lanes are marked "(B)").

## Mixing and shrill sounds

**Auto-mix** gives every mixer channel a meter (loudness-weighted, like LUFS) and works out what the channel plays: drums, bass, lead, arp, texture or effects. It then balances the channels around the drums. The bass sits about 1.5 dB under the drums, the lead about 3 dB under them, arps about 8 dB under and textures and noises 11 to 13 dB under. A second part of the same kind sits a further 3 dB back. The bass is kept dry, and background parts get more reverb. The performer runs a mix pass after each design, a couple of bars into each new section, and whenever the balance drifts. **Mix now** runs one on demand. The critic also sends the per-channel balance to Claude.

The same meters watch for high-pitched, repeating sounds. A part that keeps most of its energy above 3 kHz for about 12 seconds gets darkened, dropped an octave, turned down 5 dB or (on the third strike) taken out. Hi-hats that sizzle over everything are pulled back. At design time a static check also stops screaming resonance and parts pitched in the top octave.

## Tape keyboard, low-pass gates and undo (daily run, 24 November 2026)

- **Reel** is a tape-replay keyboard voice in the spirit of the Mellotron and the new 20CC Spectron. It has six synthesized tapes (strings, cello, flute, choir, brass, organ) with wow, flutter, age (hiss and saturation), tone and a chord mode. Notes sustain until the tape runs out (Tape Len), and a retriggered key starts its tape again. Ambient designs often add it, and the AI can swap tapes, change the chord shape and add or remove wobble.
- **LPG Duo** is two vactrol-style low-pass gates. A TRIG pings the filter and the VCA open together, and they close with a fast-then-slow vactrol tail, so sustained voices turn into plucks and bongos. Modes are LP, COMBO and VCA. The AI can put a sequenced voice through it (it prefers the tapes) and make the plucks shorter or longer.
- **Undo AI move** puts back the knob turns and patches of the AI's last move, and the AI learns that you didn't like it.

## Effects, LFOs and knob modulation (24 November 2026)

**Effects** (`src/fx.js`, all built from Web Audio nodes, each with IN, OUT and a Mix knob):
Halls (algorithmic reverb: plate, room, hall, cathedral, spring, bloom, reverse, gated, with octave-up shimmer),
Echoes (tape, digital, ping-pong, multi-head and cloud delay with wow, ducking, freeze and runaway feedback),
Ensemble (chorus, string ensemble, dimension, flanger, through-zero flanger, vibrato), Phase 12 (4–12 stage stereo phaser, LFO or envelope sweep),
Heat (tube, tape, fuzz, wavefolder, sine and parabolic shapers, rectifier, bitcrusher and sample-rate reducer),
Bode (Hilbert frequency shifter, ring mod and barber-pole spiral feedback), Sympathy (sympathetic strings that follow the song's chords),
Vowel (A-E-I-O-U formant filter), Pump (glue compressor, 3-band OTT-style squash, tempo sidechain pump),
Stutter (beat repeat, reverse, tape stop, backspin), Prism (two-voice pitch shifter with cascading feedback),
Cassette (age, wow, flutter, warp, hiss, dropouts) and Horizon (a chaotic feedback delay network that self-oscillates).

**Modulation** (`src/lfo.js`): Orbit (four morphing LFOs with 11 shapes, sync, cross-mod and fade-in), Performer (two lanes of 16 drawn curve
steps with presets like WOB8, PUMP, TALK, DUB), Attractor (Lorenz, Rössler, Thomas and logistic chaos), Macros (four macro knobs and a build
riser with a DROP trigger) and Follower (envelope follower and transient trigger).

**Any knob can be modulated, Massive-style**: drag a cable from any CV output and drop it on a knob. A coloured ring shows the range and the
live position. Alt + drag (or Alt + wheel) on the knob sets the depth, right-click removes the cable.

The drum machine has an output per drum (BD … CY); patching one takes that drum out of the mix output.

The AI inserts effects and patches LFOs and macros onto synth, filter and effect knobs on most designs, varies the modulation every
12–30 seconds (dramatic in choruses and drops, subtle in verses), fires the macro riser in builds, rotates its instruments instead of
defaulting to the bell, and keeps repeating high drums (cowbell first) low in the mix.

## Prime rhythm generator and the Good move button (daily run, 25 November 2026)

- **Prime** is a four-channel rhythm generator. The Bank knob picks EUCLID, NUMERIC, TIMELINE or BREAK rhythms, Prime scrolls through them, and four faders reshape each channel (thin or fill, rotate, drift to a neighbouring rhythm, play the off-beats). Patch T1 to T4 and A1 to A4 anywhere, or patch ALL into the drum machine's TRIG to hear all four channels on their own drums.
- **Good move** tells the AI you liked its last move, so it does more like it. It is the opposite of Undo AI move.

## Genres, the Sampler and the Comper (25 November 2026)

- **The AI knows 38 genres.** Ask for dubstep, riddim, house, deep house, tech house, techno, trance, psytrance, drum and bass, jungle, UK garage, future bass, hardstyle, big room, synthwave, electro, breakbeat, footwork, moombahton or downtempo, or step outside EDM with hip hop, trap, drill, lo-fi, jazz, bossa nova, funk, disco, soul, pop, reggae, dub, reggaeton, afrobeats, gospel, blues, rock or cinematic. Each genre sets the tempo and swing, the drum patterns per section, the scales and chord progressions, how bass, chords and lead are written and voiced, the instruments, the song form and the drop. The research behind it is in `docs/research/genres.md`.
- **Sampler** plays a 40-bank library (`samples/`, about 5.5 MB, loaded only when used): grand and electric piano, clavi, tonewheel and chamber organ, tenor sax, harmonica, recorder, harp, guitar, marimba, zithers, fretless, upright and 808 bass, cello, ukulele, brass, choir and vocal pads; eight drum kits (acoustic, jazz, boom bap, latin, hand percussion, house, hard and trap) that the drum machine can use directly; six breakbeats chopped to the tempo; vinyl and rain textures; risers, impacts and vocal chops. Knobs for pitch, start, envelope, reverse, tone, drive and dust (lo-fi crush).
- **Comper** plays the song's chords with a rhythm (pop, stab, offbeat, reggae skank, Charleston, bossa, gospel, strum, arpeggio, pad, dembow and more) and a voicing (triads, 7ths, 9ths, shell, rootless, quartal, power, sus), with voice leading, a left hand, strum and humanize.
- The Clock can swing the 8th notes (jazz, blues, boom bap) instead of the 16ths. Two new scales: Mixolydian and Lydian.
- Every sample is CC0, CC-BY with credit, or synthesized here: see `samples/CREDITS.md`. Rebuild the library with `python3 tools/make_samples.py`.

## Twin stereo filter and tap tempo (daily run, 26 November 2026)

- **Twin** is a stereo dual filter: LP, BP, HP, BAND (a low cut into a low-pass) or NOTCH, at 12 or 24 dB. Spread pulls the left and right cutoffs apart, Motion drifts them in opposite directions, Env opens them as the input gets louder, and Drive warms the input. Resonance stops short of screaming and the cutoff stays out of the shrill top octave. The AI inserts it on leads and basses, modulates it, and adds it when you ask for a "stereo filter" or a "filter sweep".
- **Tap** next to the tempo readout: tap three or more times in time and both layers' clocks follow.

## Helix complex oscillator and knob lock (daily run, 27 November 2026)

- **Helix** is a West Coast-style complex oscillator voice. A modulator (a ratio from 1/2 to 4, or a free rate) frequency-modulates a sine carrier, and the carrier runs through a wavefolder (Timbre, Symmetry). A 16-step timbre sequence changes the fold and the FM amount on every note, so a plain melody comes out with a different colour on each step. Tone keeps the folds out of the shrill range, and the Pluck, Gate and Drone envelopes make it play like a low-pass-gated voice. Inputs: NOTE, NEW (a new timbre sequence), FM and TIMBRE. Outputs: OUT and MOD.
- The AI adds Helix as a new layer (more often in electronic styles), turns its folds up or down, changes its ratio, writes new timbre sequences, and modulates Timbre, FM and Symmetry.
- **Knob lock:** right-click a knob (or focus it and press L) to lock it. The AI, the song engine and the auto-mix leave locked knobs alone. Right-click again to unlock. A knob with a modulation cable still uses right-click to remove the cable.
## Logic modules, Phase 1 (27 November 2026)

Three modules for musical logic, in their own circuit-board green panels with amber HIGH/LOW lamps (filled + H when high, hollow + L when low):

- **Logic**: combines event streams A, B and an optional C with AND, OR, XOR or ONE-HOT. OUT fires when the function turns on and carries A's notes; INV fires when it turns off, so one module gives NAND, NOR and XNOR too (OR with only A patched is NOT). GATE and NGATE are 0/1 control signals for knobs. A gate symbol and a two-second timing strip show what it is doing.
- **Compare**: compares a signal A with B, or with the Thresh knob while B is empty. GT, LT and WIN are exact 0/1 signals computed by the audio graph itself; UP and DOWN are triggers when A crosses, with hysteresis, 40 ms late or snapped to the 16th grid.
- **Edge**: RISE when a gate or note starts, FALL when it ends, BOTH on every change; Width turns those triggers into gates.

How it works (`src/logic.js`, `src/logicmods.js`): logic modules do not react inside their input handlers. Once per scheduler pass, after every other module has ticked, a settle loop processes the logic module holding the earliest input, so fan-in is in true time order, chains add no latency (outputs keep their input's timestamp), and a feedback loop takes a fixed 1 ms gate delay. Between logic modules, gates follow the sender's real level. The signal contract: a trigger is high for 12 ms, a clock tick is a 50% square wave, inputs read high above 0.1 with ±0.05 hysteresis, reset beats data beats clock at the same instant. The full design is in the Phase 0 doc in the project.

The AI has two new moves: a logic rhythm (a sequencer or rhythm generator XOR/AND the beat, played on a drum) and a threshold trigger (an LFO, attractor, follower or contour crossing a level fires grains, a drum or a slope).

Tests: `npm test`; GitHub runs them on every pull request. `tests/brain.test.js` checks the performer's motif, taste and phrase judging, `tests/app.test.js` uses the app the way a person does, `tests/designs*.test.js` design a patch in every genre and check the sound rules, and `tests/tune.test.js` and `tests/sound.test.js` record the app and check pitch, silence, clipping and treble. `tests/logic.test.js` checks the core in Node: exhaustive truth tables, timing-diagram fixtures, out-of-order and late events, pass boundaries, feedback, long runs. `tests/browser.test.js` loads the page in headless Chromium (Playwright): Compare and Logic levels are checked sample by sample with OfflineAudioContext at 44.1, 48 and 96 kHz, every module type is built and removed, Toolbox's logic is unchanged, and a live clock → Logic → Edge chain plays in time.

### How the AI uses them

When a song uses them (asked for, or chosen as one of its ideas), the song arrangement is heard through them:

- **Logic** cuts in front of whatever played the drums' TRIG (a rhythm generator, Workout, or nothing) and combines it with a sequencer's gates, so a third rhythm plays the drums.
- **Edge** listens to the bass line, and its note-offs go into Logic's third input. The bass shapes the drum rhythm too.
- **Compare** watches a slow LFO. Each upward crossing fires something (the rhythm generator's next base rhythm, a Stutter, Grains or Slope), and its GT output is a 0/1 switch on a knob.
- Each section sets them on its downbeat:

  | Sections | Logic | Compare line |
  |---|---|---|
  | Intro, break, outro | AND (sparse) | high (hardly any crossings) |
  | Verse | ONEHOT | middle |
  | Build | XOR, then OR halfway | low |
  | Chorus, drop | OR (busy) | low |
  | Bridge | ONEHOT, Edge inverted | middle |

- Fills switch Logic's function for one bar. A build's pull bar thins it to AND.
- Live moves (logic busier, logic sparser, move compare line, edge width) vary them inside a section.
- Claude's planner is told to do the same in every section it writes.

## Weave dual arpeggiator and module lock (daily run, 28 November 2026)

- **Weave** is a dual arpeggiator, inspired by the Trilling Synth DARP. Two arps share one chord: the song's chord, or Weave's own root, scale and chord (triad, 7th, sus, add9, power, open). Each arp has its own pattern (up, down, up-down, converge, random, walk), rate (1/4 to 1/16, including 1/8 triplets), floor octave, range, gate and chance. NOTE1 and NOTE2 go to voices. GATE1 and GATE2 fire on every note, WRAP1 and WRAP2 fire when a pattern starts again, and ADV1 and ADV2 let a trigger step an arp instead of the clock. Rates stop at 1/16 and the floors stay mid-keyboard, so the arps don't turn grating.
- The AI adds Weave with one or two voices (never the chip voice), changes its patterns and chord colours, and slows it down when it gets busy. The shrill guard lowers an arp's octave if it gets too high.
- **Module lock:** the LOCK button on a module's title bar locks every knob on that module, so the AI leaves the whole sound alone.

## Logic modules, Phase 2 (28 November 2026)

Three more modules in the logic family:

- **Flip** has two channels of one-bit memory. Each channel can be a toggle, a D, T or JK flip-flop, or a set-reset latch.
  - **Q / NQ** fire when a channel turns on or off.
  - **L1 / L2** are 0/1 levels you can drop on knobs.
  - **RST** wins over a clock at the same instant.
- **Count** counts any event stream modulo N (2 to 16).
  - **B1 B2 B4 B8** fire as the count's bits turn on; **G1 to G8** are the bits as 0/1 levels.
  - **DIV** fires every N counts, and **CARRY** fires at the wrap.
  - **STEP** is a 0..1 staircase, and **DIR** high counts down.
  - **RST** puts it before step one, so a clock at the same instant lands on 0.
- **Timing** shapes gates. Its modes are DELAY, STRETCH, ONESHOT (with or without retrigger), RATCHET (Count hits across one clock period) and MASK (only the mask's steps pass, one step per CLK).
  - Time is free (1 ms to 2 s) or synced to the tempo.
  - Notes pass through, and **EOG** fires as each gate ends.

### How the AI uses them

Asked for logic, a design adds all three alongside Logic, Edge and Compare; otherwise it picks one or two ideas from these lists:

- **Timing** sits between Logic and the drums as a 16th-note step mask.
- **Count** counts bars into phrases. Its STEP climbs a knob across each phrase, and its DIV restarts the mask.
- **Flip** toggles one knob every bar and another every phrase.

Each song section sets them on its downbeat:

| Sections | Timing | Count |
|---|---|---|
| Intro, outro | mask x... | 4 or 8 bars |
| Verse | mask x.xx.x.. | 4 bars |
| Chorus, drop | mask open | 2 bars |
| Break | mask x....... | 8 bars |
| Peak | mask xxx.xx.xxx.xx.x. | 2 bars |

- The count restarts at every section, so phrases line up with the song.
- The performer never makes drum rolls with logic: Timing stays in MASK, the last bar of a section thins out, and the Drums' **Trig gap** knob (OFF, 1/16, 1/8, 1/4) makes a drum played from a trigger input rest between hits. `src/rules.js` checks it.
- Live moves (new mask, phrase length, flip mode) vary them inside a section.

Tests: `npm test`. The logic tests cover every FLIP mode's transition table, COUNT for N = 2 to 16 and over 10,000 clocks, every TIMING mode, live in-time playback, and a full AI song design.

## Terrain drum map and lock memory (daily run, 29 November 2026)

- **Terrain** is a topographic drum sequencer, written after studying the Mutable Instruments Grids manual (wishlist item 11). You don't program steps; you move around a map. Map X runs from four-on-the-floor through driving, broken and breakbeat grooves to half-time, and Map Y runs from bare to busy. Each lane (kick, snare, hats) has a Fill knob that adds notes in order of importance. Chaos adds ghost notes and rolls, and the tallest steps fire the accent outputs. EUCLID mode spreads hits evenly, with a length per lane. ALL plays each lane's chosen drum on the drum machine, which now has a second trigger input (TRIG2) so two rhythm sources can play it at once.
- The AI adds Terrain either to take over the kick, snare and hats (muting those lanes of the drum grid) or as an extra percussion layer. It then steers the groove by moving around the map, making it busier or sparser and adding rolls.
- **Lock memory:** knob locks are copied when Layer A is duplicated into Layer B.

## Facet FM voice and map drawing (daily run, 30 November 2026)

- **Facet** is a four-operator FM voice (wishlist item 18, the one classic synthesis family PatchMind lacked). Four sine operators, each with a Ratio, Level and Decay, are wired by one of eight algorithms (STACK, BRANCH, SPLIT, PAIRS, CROWN, FAN, TRIO, ORGAN). Op 4 can feed back on itself, Brightness scales every modulation index at once, and it plays six voices with oldest-note stealing. Presets: BASS, PLUCK, BRASS, ORGAN, GROWL and WOOD. Bells are designed out: ratios are whole harmonics only, and any modulator at ×3 or above has its decay and sustain cut so it cannot ring.
- The AI uses Facet as a bass, chord or lead voice in garage, techno, jungle and house designs, as a new layer, and as a wildcard. Live moves change its preset, rewire its algorithm, and make it brighter or rounder. The mix's shrill-fix softens its top end if it gets fizzy.
- **Terrain map drawing:** click or drag on Terrain's map picture to jump to that point and perform the groove by hand.

## SC-808 drum machine (28 November 2026)

- **SC-808** (`src/sc808.js`) is a port of [SC-808](https://www.patreon.com/4H) by **Yoshinosuke Horiuchi**, a free, open-source TR-808 emulation written in SuperCollider ([CDM write-up](https://cdm.link/the-best-tr-news-is-this-free-808-emulator-made-in-supercollider/)). SuperCollider cannot run in a browser, so each SynthDef (bd, sn, cpRaw + cpReverb, LT/MT/HT, LC/MC/HC, rimshot, claves, maracas, hat, openhihat, cymbal) is translated oscillator for oscillator and filter for filter into Web Audio, with the SC-808 GUI's knob ranges. The original carries no formal licence text; the author released it free for anyone to learn from and modify (Sonic Pi bundles adaptations on the same terms). Credit for the voice designs is his.
- The cowbell is left out. Claves and maracas start quiet, a Hi Cut knob softens the top, and the mix's high-drum guard caps hats, cymbal, rim, claves, maracas and high conga.
- The AI uses it: most designs add it (always when the brief mentions 808s, congas, toms, latin or electro) with a genre-picked percussion groove (tumbao, clave, shuffle, electro, Miami, falling toms, sparse) on pattern A and a busier pattern B. Every song section brings its rows in and out (sparse intros and breaks, everything in choruses and drops) and switches to pattern B for the big sections. Live moves write new grooves, retune toms and congas, play tom fills, and thin out or thicken the parts. Layer B gets its own groove, and the anti-sameness check varies it when it loops too long.
- **Per-drum triggers:** every SC-808 voice has its own trigger input (BD, SD, CP, LT, MT, HT, LC, MC, HC, RS, CL, MA, CH, OH, CY), so external sequencers, rhythm generators, Geiger or logic can play single drums. The AI uses them too, for example a low conga that follows the bass sequencer's gates.
- **Lighter on the CPU:** each voice's filter chain is plugged into the shared noise and metal oscillators only while it sounds.
- **Timing:** the scheduler now looks 0.3 s ahead (was 0.14 s), so busy moments on the page no longer make hits land late and the groove drag.
- **Mix Desk meters:** a peak meter per channel (green, amber from -12 dB, red from -3 dB, with peak hold) and a master meter along the bottom.

## Lattice matrix mixer and groove capture (daily run, 1 December 2026)

- **Lattice** is a 4×4 matrix mixer (wishlist item 13). Every input reaches every output through its own crosspoint knob, from −100% (inverted) through off to +100%, so two voices can blend, trade channels or partly cancel. Every input has a short delay, and inputs 3 and 4 use the Loop time, so an output can be patched straight back in for the classic feedback patch. Each output has a soft clipper, a DC blocker and a Tone low-pass so loops stay warm instead of screaming. Click a cell in the grid picture to switch it on or off, or drag it up and down.
- The AI patches two voices through Lattice (each keeps its own channel and effects but bleeds into the other's), sometimes with a feedback loop underneath. Live moves blend them, swap their channels and play the loop. The mixer's ears follow each matrix output back to its own-numbered input, so the auto-mix still knows which voice it is hearing.
- **Groove capture:** Terrain's new → GRID button copies the groove it is playing into the drum machine's grid, so you can edit it step by step.

## Spools tape loops and FM velocity (daily run, 2 December 2026)

- **Spools** is six tape loops. It is inspired by the norns tape-loop scripts people share on lines (llllllll.co) and by the tape-loop tradition behind Rae's ambient favourites. Everything that reaches IN is kept in a 16-second memory. Each loop takes its own length in beats from that memory and plays it at its own speed (reverse, half speed, normal, an octave up). Because the lengths differ, the loops drift against each other and the texture never quite repeats. With the clock patched, the loops fill in one by one and Refresh re-records them on the bar, so they slowly follow the music. Wow bends the tape, and Tone keeps it dark. REC ALL and CLEAR are on the panel and as trigger inputs.
- The AI adds Spools from a melody voice (often at half speed), and the Boards of Canada ambient flavour loops its melody. Live moves record fresh loops, change a loop's speed and length, bring in a fifth or sixth loop, or fade one out.
- **Facet Vel→FM:** a new knob sets how much harder notes open the FM, so soft notes stay round and accents bite.

## Cipher vocoder and loops that hold in breaks (daily run, 3 December 2026)

- **Cipher** is a 12-band vocoder (wishlist item 17). The MOD input does the talking: a vocal sample, a melody voice, even the drums. It is split into twelve bands from 120 Hz to 6.5 kHz, and each band's loudness opens the same band of the carrier. The carrier is the CAR input, the built-in voice played from NOTE (saw, pulse or buzz, up to four notes for chords), or both. Shift slides the carrier bands for a smaller or bigger mouth, Sharp sets the band width, React sets how fast the bands follow, and Hiss adds breath on S and T sounds. The top band stops at 6.5 kHz and Tone caps at 7 kHz, so the robot never turns shrill. The panel shows the twelve bands opening live.
- The AI adds Cipher when there is a talker (vocal samples first, then drums or a melody voice) and a chord or melody line to play the built-in voice. Live moves change the mouth (Shift and Sharp), swap the carrier wave, and add or take away breath.
- **Spools Hold:** with Hold set to BREAKS (the default), the tape loops stop re-recording during a song's break, bridge and outro, so the loops hang in the air while the band drops out. The panel shows HOLD while it is frozen.

## Glacier time-stretch and vocoder freeze (daily run, 4 December 2026)

- **Glacier** is an extreme time-stretcher, inspired by the Paulstretch modules that just arrived in the VCV Rack library and by the stretched washes on Tim Hecker and Selected Ambient Works II records. Everything that reaches IN is kept in an 8-second memory. GRAB (the button, a trigger, or the clock every 8, 16 or 32 bars) takes the last 1 to 8 seconds and smears them out 2 to 40 times longer. Each slice keeps its spectrum but gets random phases, so chords and melodies lose their attacks and become one still, wide cloud (left and right get different phases). The render runs in small slices between frames, so the rack never stalls, and the cloud loops with long crossfades. Smear sets the window size, Drift adds a slow pitch wobble, and Tone stops at 6 kHz so the cloud stays warm. In a song's break the cloud holds instead of regrabbing.
- The AI adds Glacier on a voice (further stretched for calm or ambient briefs). The Tim Hecker ambient flavour usually freezes its chords through it, and the Selected Ambient Works II flavour sometimes stretches the melody. Live moves refreeze the cloud, change the stretch and smear, and change its drift and warmth.
- **Cipher Freeze:** a new Freeze switch (and FRZ trigger input) holds every band at its current opening, so the vocoder voice keeps singing one vowel after the talker stops. The AI has a "vocoder freeze" move.

## Duet: the band plays along with you (4 December 2026)

- **Duet** is an audio input the AI listens to. Press **Connect interface** to hear a USB audio interface (pick the device and input 1, 2 or both), or patch anything into **IN / IN2** (a CDJ deck, a sampler, the whole mix) and set Source to PATCH. **Listen to** tunes it for a GUITAR, a SYNTH or a full TRACK (AUTO in between).
- It works out the **tempo** and beat (TEMPO read-out, CLK / BEAT / BAR outs locked to your playing, a TEMPO voltage), the **chord** you are playing, your **key** over the last ~20 seconds, and your **progression**: once a 2, 4 or 8 bar loop repeats, Duet sets each next bar's chord ahead of time so the band changes with you instead of after you. When the input comes from a CDJ deck, the deck's own tempo, beat and key are used.
- Toggles: **BPM SYNC** pulls the master clock to your tempo and nudges the beat onto yours (and moves the bar line so your first note, or the beat where your chords change, is beat 1); **KEY**, **CHORDS**, **GROOVE** (kick and bass lock to where you strike), **DYN** (the band's energy follows how hard and how busy you play), **SPACE** (the lead backs off while you play and answers your gaps); **START** holds the clock until your first note (1ST NOTE) or until your tempo locks (LOCKED).
- Outs for patching by hand: ONSET (a trigger per strum), ROOT (the chord root as a note on each strum), ENV (how loud you play), THRU (your instrument, to send through the rack's effects).
- Type **"Accompany my guitar"**, **"Play along with my synth"** or **"Play along with the track on the deck"**: the AI keeps your Duet and decks, builds a band in the brief's genre in your key, waits for your first note and follows you. New AI moves: *add listener* (a Duet inside the patch whose loudness and hits drive other modules), *follow your key*, *strum groove* and *answer the player*.
- In the published artifact the browser may block audio input; Duet says so on its panel and still works with anything patched into IN. Open the downloaded page (or index.html) to use an interface.

## Tumbler bit-counter sequencer and Freeze all (daily run, 5 December 2026)

- **Tumbler** is an eight-step melody sequencer, inspired by the Otter Mods OTTeR reviewed in Sound On Sound. Eight sliders hold scale degrees, but the step that plays is built from three bits, and each bit flips at its own clock division (Bit A, B and C, each 1 to 8). With 1, 2 and 4 it plays straight through. Any other setting tumbles the same eight notes into a new order that still repeats, so the melody keeps its notes and finds new shapes. NOTE plays the line; HALF plays it squeezed into half the range an octave down, as a calmer counter-line. It follows the song's chords, and has Rate, Octave, Gate, Chance, an inhibit (INH holds the current step) and a transpose input (TR). Drag the bars on the panel to set the notes.
- The AI adds Tumbler with a fresh contour and random dividers, plays it on a pluck or FM voice (and sometimes the counter-line on a second voice), and Layer B builds can pick it instead of the arpeggiator. Live moves change a divider, move a few notes, or hold one step for a while.
- **Freeze all:** a new top-bar button holds the moment. Grains freezes, Cipher holds its vowel, Glacier stops regrabbing and Spools stops refreshing. Press again to let go. The AI has a matching "freeze moment" move.

## Scribe gesture recorder and Spools Degrade (daily run, 6 December 2026)

- **Scribe** is a gesture recorder (wishlist item 22), modelled on what the Bela Trails and Intellijel Planar 2 manuals describe. Draw on the pad and the movement is recorded; let go and it loops, stretched to the nearest whole 1, 2, 4 or 8 bars so it stays in time. X and Y come out as two modulation signals for any knob. On the clock the same gesture also plays a melody: X picks a note of the scale (within Range) and Y sets how hard it is played, with Density spreading the notes evenly. Steps turns the line into a staircase, Smooth rounds it off, Speed plays it at half, normal or double time, and NEXT switches between five built-in gestures (circle, swell, zigzag, drift, spiral).
- The AI draws a gesture and patches X and Y onto two knobs, like a hand on the controls, and sometimes lets it play an idle voice. It sometimes picks Scribe instead of an LFO module. Live moves redraw the gesture, switch between smooth and stepped, and change its speed.
- **Spools Degrade:** a new knob keeps a little of the old take under each new one when a loop refreshes, fainter each pass, like Frippertronics. The Hold-in-breaks switch moved to a button on the tape display to make room.

## Mantle drone and CPU meter (daily run, 7 December 2026)

- **Mantle** is a four-voice drone, inspired by news of Ghost In Translation's Drone module. The four voices hold a chord (Voicing: open, triad, sus, cluster, octaves or ninth) in the key, on the song's chords, or on a note played into NOTE. Each voice blends a triangle and a saw (Colour), beats slightly against itself (Beating), wanders in pitch (Drift) and breathes in and out at its own speed (Breathe, Breath Rate), so the chord never sits still. Chord changes glide in voice by voice. Tone, a fixed high-shelf cut, Air (soft noise), Sub and Width keep it dark and wide. BREATH out carries the swell as CV, and NEXT steps through the voicings.
- The AI adds Mantle through a hall or ensemble, sometimes lets its breathing move another knob, and plays it with voicing, breathe, drift, open and darken moves. Tim Hecker, Selected Ambient Works II and Boards of Canada designs often bring it in.
- **CPU meter:** five segments in the top bar show how busy the page is. Click it to see which module is the heaviest. While the load stays high for ten seconds, the AI stops adding modules.

## Chameleon macro oscillator and Mantle pedal hold (daily run, 8 December 2026)

- **Chameleon** is a macro oscillator (wishlist item 9): one voice with eight engines. VA, SUPER (six detuned saws), FM, FORMANT (vowels), WAVES (wavetable sweep), CHORD, FOLD (wavefolder) and NOISE (tuned noise). On every engine, Harmonics, Timbre and Morph change something musical, so the same three knobs always do something useful. A built-in low-pass gate (Pluck, Gate or Drone, with Attack, Decay, LPG and Tone) plays it. Only the chosen engine runs, so it is light on the CPU. NEXT steps through the engines.
- The AI can add Chameleon with its own sequencer, pick it for new layers and genre parts, switch its engine mid-song, and move its macro knobs.
- **Mantle pedal hold:** Harmony has a new HOLD setting that keeps the drone on its chord while the song moves on. The AI can hold and release it.

## Cubit 8-bit wave cube and Mantle BREAKS (daily run, 9 December 2026)

- **Cubit**, inspired by news of ALM's Bits Happen, holds 512 single-cycle 8-bit waves in an 8×8×8 cube: X picks the family, Y bends its shape, Z lowers the resolution. In VOICE mode it is a warm 8-bit oscillator with a sub-octave and an always-on Tone low-pass. In SLOW mode the clock walks through the wave: CV out, a scale melody from its levels, and three bit-tap rhythms (bits 7, 6 and 5) that can play three drums.
- The AI adds Cubit in slow mode, lets its levels play an idle voice and its bits play the drum machine, and changes its wave, resolution and speed during a performance.
- **Mantle BREAKS:** the drone follows the song but holds its chord through breakdowns, bridges and the outro.

## Ricochet bouncing-ball fills and Strata Follow (daily run, 11 December 2026)

- **Ricochet**, inspired by SpaceKidLabs' MARBLE in the VCV Library, drops a ball that bounces faster and softer. It can drop on demand, every few bars or at the end of every song section, and then the bounce is fitted to land on the next downbeat. Grid turns it into a tight drum roll. It plays a chosen drum (never the cowbell), a falling scale melody and a CV arc of the ball's height.
- The AI uses Ricochet to roll into each new part, changes its bounce and drum, and can drop the ball as a fill on demand.
- **Strata Follow SONG** moves the filter bank's scan to a new band on every song section: low for verses, high for choruses.

## Flourish drum fills and Cubit wave drawing (daily run, 12 December 2026)

- **Flourish**, inspired by Timo Rozendal's Filler, is a drummer for the drum machine. At the end of every few bars, each song section or on FILL it holds the beat back and plays a fill (roll, toms, flam, stutter, triplet, dropout, ghosts, build), then lands a kick or open-hat accent on the downbeat, never a cymbal or cowbell. It adds soft ghost snares and lets one part rest for a bar now and then, and its CV rises through each fill.
- The AI adds Flourish with a fill style suited to the genre, changes the style and feel during a set, and can call a fill on demand.
- **Draw your own wave** on Cubit by dragging across its display.

## Stride stage sequencer and Flourish SECTION fills (daily run, 13 December 2026)

- **Stride**, from a study of Intellijel's Metropolix manual, is an eight-stage performance sequencer. Each stage has a pitch, a pulse count (how long it lasts), a gate type (a note per pulse, one held note, a legato tie or a rest), ratchets, slide, an accumulator that climbs each time round, probability and skip. Two tracks read the same stages at their own speed, order and octave, for a lead and a counter-line. Edit the stages right on the panel.
- The AI writes Stride lines, plays them on idle voices, and changes their order, pulses and ratchets during a set.
- **Flourish SECTION** picks each fill to suit the part it leads into: rolls into choruses, ghosts into verses, toms into breaks.

## Treadle pattern filter and Climb (daily run, 14 December 2026)

- **Treadle**, inspired by ORB's PCF in the VCV Library, pumps a filter (and, in GATE mode, the volume) with clock-synced rhythm patterns: four-to-the-floor, off-beats, gallops, tresillos, a trance gate, dotted eighths and more, or a fresh random pattern each bar. It turns held pads and drones into rhythm.
- **Climb** is a slow staircase: every few bars it takes one more step, so any knob it is patched to rises over a phrase and starts again.
- The AI adds Treadle with a pattern for the genre and changes it during a set, and uses Climb to build phrases.

## Lens scope and Treadle KICK (daily run, 15 December 2026)

- **Lens**, inspired by r/modular praise for the Mordax DATA, is a two-channel scope: waveforms, an XY Lissajous view, a spectrum and a meter with a tuner. Its inputs pass straight through, so it can sit anywhere in a patch. The AI uses it to show a voice and the LFO moving it.
- **Treadle KICK** reads the drum machine's kick row and ducks the sound under every kick, then swells back, like sidechain pumping.

## Tangle chaos synth and Climb Restart (daily run, 16 December 2026)

- **Tangle**, inspired by a Benjolin-style "rungler" script in the lines Library, is a chaotic two-oscillator synth: one oscillator clocks a shift register that samples the other, and the register's top bits bend the oscillators and the filter, so the sound falls into looping, half-repeating patterns. Loop moves it between pure chaos and a locked pattern. The filter stays below the shrill range. Its RUNG output is stepped CV for other modules.
- The AI adds Tangle as a murmuring or stuttering chaos voice, changes its rates, loop and filter during a set, and uses its steps as modulation.
- **Climb Restart SECTION** starts Climb's staircase again at every song section.

## Kiln warm filter and Follow SONG (daily run, 17 December 2026)

- **Kiln**, inspired by u-he's MELT, is a warm cascade filter you can put on any sound. It has a 12, 18 or 24 dB slope with saturation inside every stage. **Heat** takes it from clean to thick and growly while keeping the level steady. **Body** brings back the bass that resonance eats. You can take LP, BP or both, plus a separate BP output, and an AUX input skips the filter.
- **Follow SONG** warms Kiln up in choruses and drops and cools it in breaks.
- The AI adds Kiln as a warm filter on a voice, sweeps it and turns its Heat up or down during a set. It can also choose Kiln as the effect a sound goes through.

## Scrawl typed rhythms and timeline data (daily run, 18 December 2026)

- **Scrawl**, inspired by the text-based trigger sequencers in the VCV Library, is a rhythm sequencer you type into. It has four lanes, each a line such as `X...x...X...x...`, where `o` is a ghost note, `?` is a maybe, `r` is a ratchet, and `e(3,8)` writes a Euclidean rhythm. Lanes can be different lengths, so they drift against each other. Each lane plays a drum of the drum machine.
- The AI types grooves into Scrawl that suit the genre, then edits them one character at a time while it plays. It also adds lanes of odd lengths and moves lanes to other drums.
- The timeline now records Scrawl's lines and Stride's stages, so your edits play back.

## Dial chord clock and rhythms from words (daily run, 19 December 2026)

- **Dial**, inspired by Elektrofon's KLANG, is a chord progression drawn as a clock. Four coloured hands point at the notes of the current chord. Up to eight chords, each a scale degree and a shape (triad, 7th, sus2, sus4, add9, 6th), step every 1, 2 or 4 bars, forward, backward, ping-pong or at random. The voices move as little as they can. In LEAD mode the rest of the rack follows Dial's chords.
- The AI writes progressions into Dial that suit the genre, gives it an electric piano or organ if nothing else plays chords, and rewrites single chords as it plays.
- **Rhythm from a word**: type `"a word"` in quotes into a Scrawl lane and its vowels become the hits.

## Vellum snare voice and drum HITS (daily run, 20 December 2026)

- **Vellum**, inspired by Shakmat's Lancer's Lash, is a snare drum with four engines (analogue, a modelled drumhead with buzzing wires, a scatter of grains, and FM) played with Pitch, Decay, Timbre and Color. Random makes every hit a little different. The wires stay warm, never fizzy.
- The drum machine has a new **HITS** output: every pattern hit as a trigger that names its drum. Vellum listens for its drum there, so it can take over the snare or clap part.
- The AI picks an engine that suits the genre, mutes the drum machine's own snare, and later retunes or loosens it. Removing Vellum gives the drum back.

## Bounce four-track recorder and Dial Transpose (daily run, 21 December 2026)

- **Bounce**, inspired by Templo Devices' 4 Track, is a four-track loop recorder. REC records 1, 2, 4 or 8 bars from the next bar line, and the track then loops in time, forwards or backwards, through a little tape colour.
- When the rack is working hard, the AI **bounces** a looping part to tape and removes the original voice and its effects. The music stays the same and the CPU load drops.
- **Dial Transpose** shifts the whole chord progression up or down the scale. Everything that follows Dial's harmony moves with it, and the AI can do it as a key change.

## Palm touch pads (daily run, 22 December 2026)

- **Palm**, inspired by a request on r/modular for touch pads that hold voltages (like cre8audio Cellz), is a 4×4 grid of pads. Drag up or down on a pad to set its height, click to press it, and right-click to skip it.
- **SEQ** mode walks the pads on the clock along a path (rows, snake, spiral, diagonal or random). Each height is a note of the scale, and pressing a pad makes the walk jump there. **KEYS** mode plays each pad as a scale note. **CV** mode sends the pressed pad's height as an unquantized voltage, with slew.
- **Song** set to SONG walks fewer pads in quiet sections and all of them in big ones, and starts over at each section.
- The AI adds Palm with a drawn melody shape, presses pads to make the walk jump, reshapes a few pads, and changes the path.

## Eleven hardware-inspired modules (22 December 2026)

Fathom is built around the Elektron Digitone; the other ten follow well-loved hardware from about the last ten years. They are written from scratch from published descriptions of what each instrument does. The names, panels and code are our own, and none of these companies is involved.

| Module | After | What it does here |
| --- | --- | --- |
| **Fathom** | Elektron Digitone | Four tracks of four-operator FM, FM drums or a saw swarm, with a black-and-white parameter screen, 64-step patterns, a lock on any parameter of any step, trig conditions, retrigs, chords and an arpeggiator |
| **Brick** | Elektron Digitakt | Eight sample tracks on the same screen and sequencer, with a break cut into slices |
| **Knuckle** | Moog DFAM | Analog percussion voice with eight steps of pitch and velocity |
| **Undertow** | Moog Subharmonicon | Two oscillators with four subharmonics, played by four rhythms of different lengths |
| **Murmur** | SOMA Lyra-8 | Eight drone voices that modulate each other in pairs, a double delay and a distortion |
| **Oddling** | Arturia MicroFreak | Twelve digital oscillator types, a warm filter, a cycling envelope, a modulation matrix and an arpeggiator with Spice and Dice |
| **Marrow** | ASM Hydrasynth | Eight voices that scan wave lists and bend them with mutants, into two filters |
| **Satchel** | Teenage Engineering OP-1 | Eight synth engines, eight effects, two toys that play themselves and a four-track tape |
| **Petri** | Hologram Microcosm | Granular looper and glitch effect with eleven ways to rearrange what you play |
| **Dusk** | Chase Bliss MOOD | Reverb, delay and slip next to a micro-looper, both on one clock you can slow down |
| **Smudge** | Roland SP-404 MkII | Two performance effects in a row, and eight pads that grab the bars you have just heard |

- Fathom and Brick play a starter groove as soon as they get a clock. Pick a track, then click the sixteen keys to place steps. Press **EDIT** and pick a step to change it: its **STEP** page has the note, chord, condition and repeats, and dragging any dial on the screen locks that value to that step only.
- The performer adds them, writes their patterns, swaps sounds, reshuffles the break, grabs loops and changes pattern for choruses and breaks (`src/aihardware.js`). Its sound rules cover them too: no bells, no cowbell, and every sound goes through an effect.
- `src/hwcore.js` runs their engines in the audio thread, one small program each. An engine sleeps until its output is patched. `src/groovebox.js` is the sequencer and screen that Fathom and Brick share.

## Songs that do not follow one formula (22 December 2026)

`src/chance.js` draws each song from weighted chances, where it used to take one template per genre:

- **Form.** Each section leads to the next by chance, starting from the genre's own order. Songs can open on the chorus, skip a build, stop suddenly or hold back the drop. Jazz, blues and AABA keep their shape and vary the solos, rounds and ends.
- **Groove.** Kick, backbeat drum, hats, open hats and small percussion each move away from the genre's pattern by a set distance. Nothing outside the hats plays three 16ths in a row.
- **Band.** Voices, kits, comping and bass styles sometimes come from a neighbouring genre or a synth. A song may do without its chords or its lead.
- **Sections.** Parts rest in some sections, the kit plays each one differently, and the energy follows one of five curves.
- **Changes.** Nine ways into the next section, seven ways to build and five ways to end a build.

Forty forms and 24 grooves are drawn per song. The one that is played fits the genre and your ratings, and is unlike your last twelve songs, which are remembered in the browser. **More like this** and **Less like this** move these chances too.

**Variety** in the console sets the distance: familiar, fresh (the default) or wild. A form you pick in the menu or name in the brief is kept as it is.

## Totentanz riot machine (23 December 2026)

**Totentanz** is what would be bolted to the DJ booth at the Maelstrom club of that name in Cyberpunk 2077: industrial techno and neo-death metal in one box. It is an original instrument, written from scratch, with no sound or picture from the game.

- Four skeletons with red optics each play a part: a **KICK** with a rolling rumble, a down-tuned, palm-muted **RIFF**, **SCRAP** metal and a growling **THROAT**. Click a skeleton to send its part off the floor. Click the steps for a hit, a hard hit or none, and drag a RIFF step up or down to change its note.
- Everything runs through the club: **PA** (overdrive), **Cab** (the speakers), **Concrete** (the room) and **Duck** (the pump under the kick). Patch any sound into **IN** and it plays over the same PA.
- **Riot** adds drive and stray hits and speeds up the **body count**; **BODY** fires a trigger at every dozen. **Short** cuts the power: the last eighth note loops and sags until it comes back, and a gate can do it.
- The AI adds it to hard styles, writes its riffs, growls and scrap, and puts more or fewer dancers on the floor as the song moves. It rests the kick when the rack already has drums.

## Molt animated filter (daily run, 23 December 2026)

- **Molt**, inspired by the Mutronics Mutator (which Behringer announced a version of on 22 December), is a stereo filter that moves by itself. An envelope follower and an LFO sweep two warm four-pole low-pass channels.
- The follower listens to the sound, or to the **EXT** sidechain. **Sweep** pushes the cutoff up or down on each hit. **GATE** mode opens fully above the line and also gates the sound, so the drums can chop a pad.
- The LFO can run in sync with the tempo and go to the filter, the level or both. **Stereo INVERT** turns the right side's LFO upside down, so a mono sound sweeps across the speakers.
- The AI uses Molt three ways (a slow stereo sweep, a part that breathes with the drums, or a part chopped by them). It can also let Molt's follower move a knob on another part.

## Studio gear and a bigger mixer (23 December 2026)

Thirteen modules after the equipment of recording studios, most of it from the seventies. Each one is a family: the drop-down at the top (**Type**) swaps the circuit, the knob names, the faceplate and the display. Type is also a cable input, so a trigger steps through the designs. The sound of each design is written from scratch from published circuits, manuals and papers; the names on the panels are our own and no maker is involved.

| Module | Designs | The unusual part |
| --- | --- | --- |
| **Leveler** | Opto cell 2A, FET limiter 76, Vari-mu 670, Diode bridge 54, Glue bus G, Over-easy 160, All buttons in | **HIT** pushes the gain down like a ghost kick; the gain reduction comes out as a voltage |
| **ProgramEQ** | Valve program EQ 1A, Valve midrange EQ 5, Class A 73, American 550, E channel 4K, Olympic 69, Wide shelves B | **Slide all** moves the whole curve; **Touch** makes it follow the level |
| **Preamp** | Broadcast valve 72, Beat group valve 47, Class A 73, American 312, Tape machine valve 351, Germanium 69, Field recorder | The bias moves at audio rate; **Starve** lowers the supply voltage |
| **Transient** | Transient designer, Noise gate 201, Keyed expander, De-esser 902, Breather, Side-chain trance gate | Listens to any band of any other sound |
| **Multitrack** | Swiss two-inch 800, American valve 351, Mastering half-inch 102, Disco sixteen-track, Four-track cassette, Wire recorder 48 | A thumb on the reel, print-through, and a tape stop on a gate |
| **EchoRoom** | Steel plate 140, Studio spring, Surf tank, Gold foil 240, Tiled chamber, Electronic 250 | Change the tension of the metal while it rings, or **STRIKE** it |
| **EchoMachine** | Space tape 201, Magnetic drum, Sliding head 3, Copy cat, Oil can, Bucket brigade | Every playback head has its own switch, gate and output |
| **Rotary** | Walnut cabinet 122, Big cabinet 147, Guitar drum 16, Lamp vibe, Siren twins, Fairground | Rotors with weight: **PUSH** kicks them, a brake stops them |
| **ValveAmp** | Tweed 59, Blackface twin, Plexi hundred, Top boost thirty, Fridge bass 300, Solid state 120, Kitchen radio | **Howl** is feedback you can tune and play from **NOTE** |
| **Exciter** | Aural exciter, Time aligner 882, Vitaliser, Noise reduction trick, Air lifter, Underworld | Only what it adds can follow another sound |
| **Harmonizer** | Splicer 910, Deglitcher 949, Studio pair 1580, Crystals, Micro pitch, Tape octaver | Plays from **NOTE**, and every splice fires a trigger |
| **Parametric** | Clean digital, Proportional, Valve bands, Ringing, Swarm | Eight bands you drag on the screen. Each can react to level, all of them can follow notes, stretch, mirror and spin, and two curves morph |
| **MeterBridge** | Twin needles, Broadcast programme, Magic eye, Stereo scope, Loudness nixies, Plasma analyser | Loudness, bass and treble come out as voltages; **Ride** is a hand on the fader |

**The Mix Desk** keeps every knob it had, and adds four pages per channel: three-band EQ with a movable middle, low cut, **Squeeze** (a one-knob compressor), trim and an aux send. **AUX** goes out to an effect of your own and comes back into **RET**. On the mix itself: **Glue** (a bus compressor, which a kick in **KEY** can duck), **Colour**, **Tilt** and **Width**. The console is one of six, with its own EQ curves and saturation. **Keep A** and **Keep B** store two mixes, and **Scene** fades between them, by hand or by automation.

- The performer adds all of this, uses the aux bus as a studio would, stops the tape, winds up the rotary speaker for choruses, starves valves and throws single moments into the echo (`src/aistudio.js`). Its mix engineer now uses the low cuts, and dips the chords where the lead sits.
- `src/studio.js` holds what the modules share: valves solved from the triode equations, tape hysteresis, transformers and oversampling. The cores also run without a browser, so `tests/studio.test.js` measures their curves, pitch and loudness.
- `python3 build.py` puts the first faceplate of each module in the page. The other 72 go to `dist/assets/panels` and load when a design is picked: publish them next to the page.

## Almanac slow modulator (daily run, 24 December 2026)

- **Almanac**, inspired by Olivia Artz Modular's Patience, is modulation that takes minutes or hours. Output **A** turns once per Length × Unit (seconds, minutes or hours). **B** and **C** turn slower by the golden ratio, so the three never line up the same way twice. **D** is the weather, a smooth random drift.
- **TURN** fires at each new cycle. Patch it onto a stepped knob and that knob moves on one place every season.
- The AI adds Almanac with cycles of a few minutes on one part and the weather on another, so a set keeps changing over minutes instead of repeating every few bars.

## Augur chord oracle (daily run, 25 December 2026)

- **Augur**, inspired by Amalgamated Harmonics' Bombe, is a loop of 2 to 16 chords played every 1, 2 or 4 bars. Each time a slot comes round, **Lock** is the chance it keeps its chord; otherwise a new chord is drawn and **CHANGE** fires. Fully right the loop is frozen.
- **Colour** sets how far new chords stray: plain triads of the key, then sevenths, sus and add9, then chords borrowed from the parallel key and secondary dominants, then diminished, augmented and chromatic mediants. The four voices are voice-led; **ROOT** gives the bass note. With Harmony on LEAD it sets the rack's harmony while no AI song is running.
- The AI adds Augur with a keys sound through an Ensemble, loosens, freezes or colours it during a set, and can patch CHANGE into a stepped knob so a new chord also shifts another part.

## Nerve random voltages (daily run, 26 December 2026)

- **Nerve**, inspired by EXVOTO's Écorché, gives four related random values (A to D) on the clock, every 1/16 to 2 bars. **Spread** sets whether they move as a family or as strangers, **Morph** goes from stepped to gliding, and **Drift** lets the centre wander.
- **Spasm** is the chance each bar of a twitch: for **Burst** beats the values come fast and wide, then settle. **SPASM** fires when one starts, and a trigger into **TWITCH** starts one.
- The AI patches two to four outputs onto different knobs, settles or frays Nerve during a set, and can patch SPASM into a stepped knob so a twitch also changes another part.

## Bittern reed duet (daily run, 27 December 2026)

- **Bittern**, inspired by Konstantine's CROAK, has two reed voices that play short phrases to each other on the clock. **Answer** sets how the second responds: **ECHO** repeats the phrase a few notes away, **HARMONY** plays along, **ARGUE** cuts in. **Busy** sets how often they play.
- Woodwind colour: **Flutter** (flutter-tongue), **Swell** (breath and slow bloom), **Bite** (scoop and chiff), **Emphasis**, **Rattle** (a split multiphonic tone) and **Growl**. **Bind** fuses both voices into one thick reed. A **NOTE** in plays the first voice, and the second answers when you pause.
- The AI adds it through a reverb or ensemble, sets its colour from the mood, changes how the reeds answer during a set, and can patch PULSE into a stepped knob so each phrase moves another part.

## Tidemark gesture reader (daily run, 28 December 2026)

- **Tidemark**, inspired by Make Noise's GTE, reads rhythms and notes off any moving signal at **IN**: a slow LFO, Almanac, Nerve, a follower, even audio. It learns the range as it plays. With nothing patched, it reads a wandering line of its own.
- **Marks** cut the range into 2 to 8 zones. Entering one fires its **Z** trigger, **ODD** or **EVEN**, and a **NOTE** on that scale degree, so a slow wave becomes a melody. **Space** is a dead band against chatter. **MOVE** pulses each time the signal travels **Pace**'s distance. **Snap** puts everything on the clock.
- The AI patches a slow modulator already in the rack into it, plays a voice with its notes, and can patch MOVE into a stepped knob.

## Holdfast hold-and-play echo (daily run, 29 December 2026)

- **Holdfast**, inspired by Pulsar Modular's R93 Big Time (after the Lexicon Prime Time), is a two-tap echo: **Time A** and **Time B** on the clock grid, their own **Repeats**, and a **Route** (PARALLEL, SERIES, CROSS where the repeats bounce between taps, TANGLE). Every repeat goes through **Rolloff** and **Low Cut**; **HARDWARE** roughens and darkens each pass, **MODERN** stays clean, and **Wow** adds tape wobble.
- **Hold** (switch or trigger) freezes the last **Loop** (a beat to two bars) of what it heard. **Pitch** and **Reverse** change the loop, and while it is held, **NOTE** plays it as pitched one-shots, so a phrase the band just played becomes an instrument.
- The AI inserts it on a part, holds and lets go during a set, bends the held loop, and can have the melody's sequencer play the held loop.

## Switchyard router (daily run, 30 December 2026)

- **Switchyard**, inspired by Endling Audio's Pathing, has four inputs, four outputs and four stored routings (**Scene** A to D). Each scene is a 4×4 grid on the screen; click a crossing to connect or disconnect it. Changing scene glides over **Glide**.
- **NEXT** and **A**-**D** triggers change scene, and **Follow SONG** picks the scene from the song section (verse A, break B, chorus C, others D).
- The AI puts a part through it with a second path into an echo, reverb or phaser, so verses stay dry, breaks go wet and choruses get both, and it can step the scene every few bars.

## Tableau West Coast instrument (daily run, 31 December 2026)

- **Tableau**, inspired by the Buchla Music Easel's way of working (Behringer's Enigma went into production this month), is a small instrument that plays itself. A **Pulser** (ONCE on a trigger or note, CLOCK every Rate, or FREE) steps a 3-5 stage pattern of pitch and timbre, and **Mutate** redraws stages now and then.
- The voice is a complex oscillator (**Ratio**, **Index**) into a wavefolder (**Timbre**), through a low-pass gate (**COMBO**, **VCA** or **LOWPASS**) with a vactrol-like envelope, so notes bloom and die like struck wood. The top end is kept soft.
- The AI adds it through a room or tape echo, mutates or settles its pattern during a set, and can have it play the melody's notes instead of its own.

## Whetstone tuned combs with grit (daily run, 1 January 2027)

- **Whetstone**, inspired by Isobar Industries' Serratus, is a tuned comb resonator. **Comb A** and **Comb B** (PLAIN, STRING, TUBE, CHORD, GLASS) ring at **Root** and **Octave**, or at each note on **NOTE**, and **Morph** turns from one to the other. **Ring** sets how long they sustain, **Damp** darkens each pass (at most 6 kHz) and **Spread** detunes the right side.
- **Grit** roughens the sound (WARM, FOLD, CRUSH, BLOCKS) **BEFORE**, **INSIDE** or **AFTER** the loop. **Leech** moves Morph, Damp and pitch by itself: it drifts slowly to the left and jolts now and then to the right.
- **Freeze** (switch or trigger) lets what is ringing sustain, and **Follow BREAKS** freezes it through the song's breaks and bridges.
- The AI puts it on a part in the song's key, choosing the combs and grit from the mood, then morphs, changes the grit, freezes, or has it hold the breaks.

## Sieve stereo wavetable filter (daily run, 2 January 2027)

- **Sieve**, inspired by EAR's Model 11 Evil Twin MKII, is a filter whose whole shape is a frame in a table. **Table** VOICE (vowels), HARMONIC (peaks on the harmonics of **Root** or the notes on **NOTE**) or WOOD (hollow bodies), eight frames each; **Position** scans them and the frames blend smoothly.
- **Shift** moves every peak, **Focus** narrows them (capped, so they never ring like bells), **Body** keeps the lows. **Scan** sweeps Position at **Rate** over **Depth**, **Twin** puts the right side further along the table, **React** lets loudness push it, **KEY** moves it from a cable and **NEXT** glides to the next frame.
- **Follow SONG** gives each song section its own frame. No peak goes above 5 kHz, and the output rolls off above 7 kHz.
- The AI puts it on a part: drums get vowels pushed along by the hits, melodies get harmonics in the song's key or hollow bodies, and calm sets scan slowly. Later it steps frames, changes tables or the scan, or follows the song.
