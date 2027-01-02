// helpwords.js: what the Help panel (help.js) says about the modules. One block for each kind of module:
//   ## Kind | how to use it
//   > what its display shows
//   key: what that knob does            (e# stands for e1, e2, e3 …, and {n} in the text is the number)
//   =Label: the same, for a knob that is renamed by the module's type
//   key@VALUE: what the knob does while the switch named in FOLLOWS stands on VALUE
// The first block, ## *, holds the knobs that mean the same everywhere, by the name printed under the knob. A new module
// needs its own block here and a line for every knob the first block does not cover: tests/help.test.js checks that.
'use strict';
const HelpWords = (() => {
  // knobs whose meaning changes with another knob of the same module
  const FOLLOWS = { Smudge: { a1: 'a', a2: 'a', a3: 'a', b1: 'b', b2: 'b', b3: 'b' }, Satchel: { c1: 'eng', c2: 'eng', c3: 'eng', c4: 'eng', f1: 'fx', f2: 'fx' }, Oddling: { wave: 'type', timb: 'type', shap: 'type' }, Chameleon: { harm: 'engine', timbre: 'engine', morph: 'engine' }, Vellum: { timbre: 'engine', color: 'engine' }, Dusk: { wtime: 'wmode', wmod: 'wmode', lmod: 'lmode' }, Petri: { act: 'algo', rep: 'algo' } };
  const TEXT = `
## *
type: Chooses which machine this module models. The faceplate, the display and some of the knobs change with it, and so does the sound.
tempo: The speed of the whole rack in beats per minute. Every sequencer, drum machine and synced effect follows it.
swing: Delays every other step a little, which turns a stiff grid into a shuffle.
cutoff: The point where the filter starts to work. In a low-pass filter, higher lets more brightness through and lower makes the sound dark and round.
reso: Boosts the frequencies right at the cutoff. A little adds bite and squelch, a lot makes the filter whistle.
resonance: Boosts the frequencies right at the cutoff. A little adds bite and squelch, a lot makes the filter sing or whistle.
env mod: How far each note pushes the filter open before it falls back. This is what makes a note say "wow".
decay: How long the sound takes to fade after it starts. Short is tight and punchy, long rings out.
attack: How long the sound takes to reach full strength. Short hits at once, long swells in.
release: How long the sound goes on after the note or gate lets go.
sustain: The level a held note settles at after its attack and decay.
hold: Keeps things at the top for this long before they start to fall.
accent: How much louder and snappier the accented steps are than the others. This gives a line its groove.
glide: Slides the pitch from one note to the next instead of jumping. More is slower.
drive: Pushes the signal into saturation, which adds harmonics, grit and loudness.
detune: Spreads the oscillators slightly out of tune with each other, so the sound gets wider and thicker.
unison: Stacks slightly detuned copies of the same note for a big, wide sound.
level: How loud this module comes out.
volume: How loud it is.
gain: How hard the signal is driven into this stage. More is louder and dirtier.
output: The volume on the way out. Use it to make up for loudness the other knobs added or took away.
mix: The balance between the untouched sound (left) and the treated one (right).
gate: How long each step holds its note. Short is staccato, long runs the notes together.
prob: The chance that a step actually plays, so the pattern changes a little each time round.
chance: How likely each event is to happen. At 100% it always does.
ratchet: The chance that a step repeats itself quickly, like a tiny drum roll on one note.
density: How much happens: low is sparse, high is busy.
scale: Which notes are allowed, so that everything stays in key. MINOR and DORIAN are dark, MAJOR and LYDIAN bright, PENT is hard to get wrong, CHROM allows every note.
root: The home note of the key.
octave: Moves everything up or down by whole octaves.
octave #: Moves line {n} up or down by whole octaves.
transp: Shifts the line up or down by steps of the scale, so that it stays in key.
transpose: Shifts everything up or down.
harmony: SONG follows the chords of the song that is playing. The other positions keep to this module's own root and scale.
chords: ON makes the notes follow the chords of the song that is playing. OFF keeps to this module's own root and scale.
length: How long the pattern is before it starts again.
loop: How many steps go by before the pattern starts again.
direction: Which way it runs.
rate: How fast it moves.
speed: How fast it moves.
depth: How strongly the movement affects its target.
feedback: Sends the output back into the input. More makes the echoes repeat longer or the effect more intense.
time: The length of the delay or the effect.
size: How big the space or the piece of sound is.
tone: Dark to the left, bright to the right.
low cut: Takes away the deep lows below this point, so this part does not muddy the bass.
high cut: Takes away the brightness above this point.
bits: Lowers the resolution of the sound. Fewer bits are crunchier and more digital.
width: How wide the sound is spread between the left and right speaker.
spread: Pushes the parts away from each other.
pitch: Tunes the sound up or down.
tune: Tunes the sound up or down.
fine: Tunes by tiny amounts, less than a semitone. Set two oscillators a little apart and they beat against each other.
sub: Mixes in a tone an octave or more below, for weight.
noise: How much hiss is mixed in. Good for snares, breath and grit.
pump: Makes the sound dip and swell in time with the beat.
duck: Lowers this sound while something else hits, so that the other sound has room.
freeze: ON holds the sound that is in there now and lets it hang.
shimmer: Feeds an octave above back into the tail, so it glows upwards.
damping: How quickly the brightness of the tail dies. More is a softer, darker room.
pre-delay: The gap before the effect starts, which keeps the dry sound clear in front of it.
chorus: Slow copies slightly out of tune, for a wider and softer sound.
echo: How much delay is added.
room: How much of a small room you hear around the sound.
hall: How much of a big hall you hear around the sound.
reverb: How much space is added around the sound.
delay: The timing of the echoes, locked to the tempo.
chaos: How far the movement strays from the regular one.
smooth: Rounds off sudden jumps.
slew: Slows the changes down, so that steps turn into slides.
offset: Adds a fixed amount, which moves the whole signal up or down.
polarity: BI swings above and below the knob's position, UNI only pushes one way.
range: How far the notes or voltages can reach.
symmetry: Tilts the wave to one side, which changes which harmonics come out.
threshold: The level where it starts to act.
invert: ON swaps on and off.
wow: Slow drift of the pitch, like a tape machine that turns unevenly.
flutter: Fast, small shaking of the pitch, like a worn tape transport.
hiss: How much tape noise is added.
age: How worn it is: duller, more unsteady, more character.
formant: Moves the vowel up or down, like a smaller or larger mouth.
follow: SONG lets the song that is playing move this module for you. OFF leaves it to you.
voices: How many notes can sound at once.
warmth: How much soft analog colour is added.
noise mod: How strongly the noise shakes the filter, for a rougher sound.
macro #: One knob that can move many. Run M{n} to as many knobs as you like and turn them all from here.
root + scale: The key.
ghosts: How loud or how frequent the soft, in-between hits are.
strum: Spreads the notes of a chord out in time, like fingers over strings.
fade in: How long the movement takes to reach full strength.
sync: Locks the time to the tempo. FREE or OFF lets the knob set any value.
phase: Where in its cycle the movement starts.
bias: Leans the signal to one side, which adds warmer, even harmonics.
ratio: The pitch of the modulator against the note. Whole numbers sound tuned, the rest clangs.
tilt: Dark to one side, bright to the other.
voice lead: ON moves each voice of a chord to the nearest note of the next one, so changes sound smooth.
dry: How much of the untouched sound is let through.
cv amt: How far the CUT input moves the cutoff. Left of centre it moves it the other way.
key track: How far the cutoff follows the note that is played, so high notes stay as bright as low ones.
fm: How strongly the FM input shakes this module at audio speed. A little is grit, a lot is clang.
pan: Places the sound between left and right.
lfo rate: How fast the built-in LFO moves.
env→filter: How far the envelope opens the filter. Left of centre closes it instead.
filter eg: How far the envelope opens the filter. Left of centre closes it instead.
## Clock | Patch CLK into every sequencer and drum machine: it sends one pulse for each 16th note. BEAT and BAR are for slower things, such as a fill once per bar.
> The tempo, and a light that blinks on every beat.
sgrid: Which notes the Swing knob delays: 16th notes for house and hip hop, 8th notes for a jazz shuffle.
## StepSeq | Patch CLK from Pulse into CLK, and NOTE into the NOTE input of a voice. Click steps on and off and drag them up or down to write the melody.
> The sixteen steps. The bar shows the pitch, the lit step is the one playing.
len: How many of the sixteen steps are played before the line starts again. Odd lengths drift against the drums.
dir: The order of the steps: forwards, backwards, there and back, at random, or a DRUNK walk that steps one forwards or back.
div: How long each step lasts, from quarter notes to 32nds.
chord: Plays a chord on each step instead of one note. The voice needs to be able to play several notes at once.
## Entropy | Patch CLK in and NOTE out to a voice. Let it wander, and turn Lock up when you hear a phrase you like.
> The random voltages as they come in, with the notes that were played below.
lock: How often the old phrase is repeated. At 100% it loops the same notes, at 0% it never repeats itself.
color: The kind of chance. WHITE jumps anywhere, PINK moves more gently, BROWN takes small steps, CHAOS circles around patterns.
div: Plays on every step, every second step, every third and so on.
range: How far up and down the notes can reach.
## Drums | Patch CLK in and OUT to the mixer. Click a cell for a hit, again for an accent, again for nothing. Each drum also has its own output, so that you can treat it alone.
> The drum grid: one row for each drum, sixteen steps across.
kit: The set of drum sounds. 808, 909, DIRT and LOFI are made by circuits, the others are recordings.
tune: Tunes all the drums up or down together.
decay: How long all the drums ring.
trigv: Which drum a trigger in the TRIG input plays.
gap: The shortest time between two hits from TRIG, so a busy source cannot turn into a roll.
## Analog | Patch a sequencer's NOTE into NOTE and OUT into the mixer. Turn Cutoff, Reso and Env Mod together for the classic acid squelch.
model: The filter circuit: ACID (303), LADDER (Moog), SCREAM (MS-20), JOVE (Jupiter), PROPHECY (Prophet), SEM (Oberheim) or ODYSSEY (ARP).
wave: The raw tone. SAW is bright and full, SQR hollow, PULSE thin and nasal, TRI soft.
voices: How many notes can sound at once. AUTO plays chords when it gets them.
## Geiger | It needs no input. TRIG fires at each click, so patch it into drums or an envelope for rhythms that never repeat.
> A meter of how many clicks a second there are.
src: What the tube is held against. Each source clicks at its own speed, from a room's BACKGROUND to a reactor CORE.
level: How close the source is. More gives more clicks.
burst: How much the clicks bunch together.
vol: How loud the clicks themselves are. At zero it only sends triggers.
## Titan | Patch NOTE in and OUT to the mixer. Choose two tables, then let the wobble move the filter: that is the "wub".
> The wave you hear, with the wobble drawn over it.
t1: The first set of waves the oscillator can scan through.
t2: The second set of waves.
p1: Scans through table A. The tone changes, the pitch does not.
p2: Scans through table B. The tone changes, the pitch does not.
mix2: How much of the second oscillator is mixed in.
flt: The kind of filter: low-pass, band-pass, high-pass or a notch.
env: How far each note opens the filter.
wrate: How fast the wobble goes, in notes of the beat. The T positions are triplets.
wcut: How far the wobble moves the filter.
wpos: How far the wobble moves through the wavetables.
wshape: The shape of the wobble: round, pointed, falling or on and off.
## Chip | Patch NOTE in. With Arp on, one note becomes the fast broken chords of old game music.
wave: P12, P25 and P50 are pulse waves from thin to hollow, TRI is the soft bass of a game console, NOISE and METAL are for drums.
arp: Which chord each note is broken into.
arate: How long each note of the arpeggio lasts. Lower is faster.
vib: How much the pitch wobbles on held notes.
crush: How coarse the sound is. Fewer bits are rougher.
## Bodies | Patch NOTE in. Each note strikes a modelled object, so short notes ring out by themselves.
> The wave of the object as it rings.
model: What is struck: a string, a bell, a marimba bar, a drum skin, glass or a tube.
bright: How hard the mallet is. Harder is brighter.
pos: Where it is struck. The middle is hollow, the edge is thin and bright.
struct: How the overtones are spaced, from tuned to clangy.
damp: A hand on the object: more stops it sooner.
## Slope | With a trigger in TRIG it is an envelope, with Cycle on it is an LFO. Patch OUT onto any knob. EOC fires when it is over.
> The rise and the fall as they are set.
rise: How long it takes to go up.
fall: How long it takes to come down.
shape: Bends the curve from quick at the start to quick at the end.
cycle: ON starts again every time it ends, which makes it an LFO.
level: How strong it is. Left of centre turns it upside down.
## Fold | Feed it something plain, a sine or a triangle, and turn Folds. FOLD takes an envelope, so each note opens up.
> The wave after folding.
fold: How many times the wave is folded back on itself. More folds are brighter and more metallic.
## VCFQ | Patch a sound into IN and OUT onwards. CV takes an envelope or an LFO that moves the frequency.
freq: The centre of the filter.
q: How narrow and ringing the filter is. High settings sing at the frequency.
mode: LP keeps the lows, HP keeps the highs, BP keeps a band in between, NOTCH takes a band away.
## Mixer | Patch each voice into its own channel, IN 1 to 8, and OUT into Monitor. The Levels, EQ, Shape and Routing buttons show different rows of knobs for the same channels.
type: The desk this one behaves like. Each adds its own colour when it is driven.
l#: The volume of channel {n}.
s#: How much of channel {n} goes into the desk's delay and plate reverb.
p#: Places channel {n} between left and right.
h#: Turns the highs of channel {n} up or down.
e#: Turns the middle of channel {n} up or down, around the frequency set by Mid Hz{n}.
b#: Turns the lows of channel {n} up or down.
f#: Which frequency the Mid{n} knob works on.
c#: Takes away everything below this on channel {n}. Put 80 to 200 Hz on anything that is not a kick or a bass.
k#: A one-knob compressor for channel {n}: evens out loud and soft.
t#: Turns channel {n} up or down before the EQ and the compressor.
x#: How much of channel {n} goes to the AUX output, for an effect of your own that comes back into RET.
m#: ON silences channel {n}.
o#: ON lets you hear only channel {n} and any other solo channel.
g#: Sends channel {n} straight to the mix (MAIN) or through group A or B first.
ga: The volume of everything that is sent through group A.
gb: The volume of everything that is sent through group B.
dtime: The timing of the desk's tape delay.
dfb: How many times the desk's delay repeats.
dly: How loud the desk's delay comes back.
verb: How loud the desk's plate reverb comes back.
ret: How loud the RET input is, where your own effect comes back.
glue: A compressor over the whole mix. 0.2 to 0.4 holds it together. A sound in KEY makes the mix duck.
drive: How hard the desk is pushed, which brings out the colour of the chosen console.
tilt: Makes the whole mix darker or brighter.
wide: How wide the whole mix is. 0 is mono, 1 leaves it alone, 2 is extra wide.
master: The volume of the whole mix.
scene: Fades between the two mixes that you stored with this desk.
## Monitor | The end of the chain: what arrives here comes out of your speakers. Patch the mixer's OUT into IN.
> The wave and the spectrum of everything you hear, lows on the left and highs on the right.
vol: How loud the speakers are. It does not change recordings.
## Contour | Two of Slope in one box. A trigger in TRIG1 or TRIG2 starts one. A signal in IN1 or IN2 is smoothed by the rise and fall times instead.
> Both shapes, with a line where each one is now.
r#: How long side {n} takes to go up.
f#: How long side {n} takes to come down.
c#: Bends the curve of side {n} from quick at the start to quick at the end.
cy#: ON repeats side {n} for ever, which makes it an LFO.
l#: How strong side {n} is. Left of centre turns it upside down.
## Swarm | It needs no input. Drop O1 to O8 on eight different knobs for movement that belongs together but never lines up.
> The eight LFOs, one dot each.
sync: FREE uses the Rate knob, the other positions lock the speed to the song.
spread: How different the eight speeds are. At zero they all move at the same speed.
phase: How far apart in the cycle the eight start.
shape: The shape of the movement, from round SINE to random STEP.
## Workout | Patch CLK in. Each output O1 to O8 ticks at its own speed: use them for drums, envelopes, or a slower clock for another sequencer.
r#: How often output {n} ticks.
e#: Spreads this many hits evenly over 16 ticks of output {n}. OFF lets all of them through.
p#: The chance that each tick of output {n} is sent.
shift: Turns the patterns round, so that they start on another step.
## Grains | Patch a sound into IN. It is recorded all the time and played back as a cloud of tiny pieces.
> The recorded sound, with a box where each grain is being read.
pos: How far back in the recording the grains are taken from.
size: How long each grain is. Short is a buzz, long keeps the sound recognizable.
dens: How many grains a second.
pitch: Plays the grains higher or lower, in semitones.
spray: Scatters the grains around the position.
rev: The share of grains that play backwards.
freeze: ON stops recording, so that the cloud holds the last moment.
## Marbles | Patch CLK in. T1 to T3 are random triggers for drums, X1 to X3 random voltages for knobs, NOTE a random melody.
> The last random values, one colour for each output.
div: How often it throws the dice.
jitter: How uneven the timing is.
tbias: Leans the coin towards T1 or T3.
deja: How much it repeats itself. In the middle it loops, with now and then a change.
spread: How far apart the values land. Low keeps close to the middle.
xbias: Leans the values low or high.
steps: SMOOTH glides between values, STEPPED jumps, QUANT keeps to the scale.
## Toolbox | A drawer of small tools: four voltage controlled volumes, a mixer, a sample and hold, a crossfader and simple logic. Use only the jacks you need.
a#: How much of IN{n} reaches O{n}. Left of centre turns the signal upside down. A cable in CV{n} moves it.
off: Adds a fixed voltage to MIX.
slew: How slowly the HOLD output slides to each new value.
xf: Fades from XA to XB on the XOUT output.
## Halls | Patch a sound into IN and OUT into the mixer, or put it between the mixer's AUX and RET to share it.
> The spectrum of the sound, with the fading tail in front.
type: The kind of space, from a metal PLATE to a CATHEDRAL. BLOOM swells up, REVERSE runs backwards, GATED stops dead like an eighties snare.
decay: How long the tail lasts, in seconds.
mod: Slow movement in the tail, so that long ones do not sound metallic.
## Echoes | Patch a sound into IN. TIME takes a cable that bends the tape.
> The spectrum of the sound, with a bar for each echo.
mode: TAPE is warm and wobbly, DIGITAL is clean, PINGPONG jumps from side to side, MULTI has several heads, CLOUD smears into a reverb.
sync: ON locks the echoes to the tempo, OFF lets Time set any length.
fb: How long the echoes go on. Above 100% they build up by themselves, but stay within bounds.
duck: Lowers the echoes while you play and lets them come up in the gaps.
drive: Soft saturation inside the loop. Each echo gets warmer than the one before.
## Ensemble | Patch a sound into IN. It thickens and widens anything thin.
> The spectrum of the sound.
mode: CHORUS and ENSEMBLE thicken, DIMENSION widens quietly, FLANGER swooshes, TZF is the tape flanger that passes through zero, VIBRATO bends the pitch.
fb: How sharp the swoosh is. Left of centre is hollow.
## Phaser | Patch a sound into IN. It needs harmonics to work on, so saws and noise show it best.
> The spectrum of the sound, with the notches moving through it.
stages: How many holes are cut into the sound. More is deeper.
center: Where the sweep sits, low or high.
res: How narrow the holes are.
regen: Feedback, which makes the sweep sharper and more vocal.
stereo: How far apart the left and right sweeps are.
shape: A round or a straight sweep.
src: LFO sweeps by itself, ENV lets the loudness of the sound do it.
## Heat | Patch a sound into IN. DRIVE takes an envelope, so the loud part of each note gets dirtier.
> The curve the sound is pushed through, over its spectrum.
model: The kind of dirt: TUBE and TAPE are warm, FUZZ is ragged, FOLD, SINE and PARABOLA bend the wave, RECTIFY adds an octave, CRUSH is digital.
tight: Takes the lows out before the drive, so that basses do not turn to mud.
rate: Lowers the sample rate for a grainy, old-sampler sound.
## Bode | Patch a sound into IN. It moves every frequency by the same amount, so chords go out of tune in a way no pitch shifter does.
> The spectrum, with how far it is shifted.
shift: How far the frequencies are moved. Tiny amounts sound like a slow phaser.
mode: SINGLE shifts one way, STEREO up on one side and down on the other, RING multiplies the sound with a tone.
fb: Sends the shifted sound round again, so it climbs or falls in a spiral.
dtime: How long each turn of the spiral takes.
## Sympathy | Patch a sound into IN. Tuned strings behind it start to ring along with it, like the inside of a piano.
> The spectrum, and the notes the strings are tuned to.
chord: The chord the strings are tuned to.
follow: SONG retunes the strings to the chord of the song.
mode: What the strings are made of.
bright: How bright the strings are.
damp: A hand on the strings.
excite: How hard the sound sets the strings moving.
## Vowel | Patch a saw or a bass into IN and drop an LFO on Vowel: it starts to talk.
> The spectrum, with lines at the resonances that make the vowel.
vowel: Moves through A, E, I, O and U.
res: How clear the vowel is.
## Pump | Patch a bus or the whole mix through it. With Key on TRIG, a kick in TRIG makes everything duck.
> The spectrum, and how far the level is pulled down.
glue: A gentle compressor that holds the parts together.
ott: Squashes lows, middle and highs separately, for the loud, detailed sound of modern bass music.
pump: How deep the sound dips on every beat.
rate: How often it dips.
rel: How fast the level comes back after a dip.
src: CLOCK dips in time by itself, TRIG only when a trigger arrives.
## Stutter | Patch drums or the mix through it. At the end of a bar it may grab a slice and repeat it. A trigger in TRIG fires it when you want.
> The spectrum, and what the stutter is set to.
type: What happens to the slice: repeated, reversed, a tape stop, a backspin, or a mix of these.
chance: How likely a stutter is at the end of each bar.
size: How long the repeated slice is.
len: How long the whole stutter lasts, in bars.
gate: How much of each slice is heard before a gap.
decay: Makes each repeat quieter than the last.
## Prism | Patch a sound into IN. Two shifted copies join it, for octaves, fifths and rising echoes.
> The spectrum, with the two intervals.
i#: The interval of copy {n} in semitones: 12 is an octave, 7 a fifth.
lv: The balance between the two copies.
fb: Sends the shifted echoes round again, so each one climbs or falls further.
## Cassette | Patch anything through it to make it sound like an old recording.
> The spectrum, and how much is lost on the way.
warp: Slow, uneven bends of the pitch, like a tape left in the sun.
drop: How often the sound dips away for a moment, as if the tape were damaged.
## Horizon | Patch a sound into IN. Turn Gravity up until the sound can no longer leave.
> The spectrum of what is caught inside.
size: How big the space is.
gravity: How much is held inside. Past 100% it keeps going by itself.
damp: How bright the sound inside stays.
warp: Bends the pitch of the tail.
## Orbit | It needs no input. Drop O1 to O4 on four knobs. SUM is all of them together.
> The four movements drawn over time, each in its own colour.
r#: How fast LFO {n} moves. With Clock on SYNC it steps through 8 bars down to 32nds.
s#: The shape of LFO {n}, from sine and saw to random, drift, a bouncing ball, stairs and a pluck.
d#: How strong LFO {n} is. Left of centre turns it upside down.
sync: SYNC locks all four to the song.
xmod: Lets the LFOs change each other's speed.
phs: How far apart in the cycle the four start.
## Performer | It runs with the song. Draw steps in the two lanes and drop P1 or P2 on a cutoff or a volume.
len#: How long lane {n} takes to go round.
d#: How strong lane {n} is. Left of centre turns it upside down.
## Attractor | It needs no input. X, Y and Z are three voltages from one chaotic system: related, but never the same twice. CROSS sends a trigger each time it changes sides.
> The path it draws.
model: Which equation makes the movement.
chaos: From nearly regular to wild.
## Macros | Run M1 to M4 to the knobs you want to move together. A trigger in BUILD, or the Build button, raises RISE over some bars, and DROP fires at the end.
> Which knobs each macro is patched to.
bars: How long a build takes.
curve: Straight, or slow at first and steep at the end.
## Follower | Patch a sound into IN. ENV rises and falls with its loudness, INV does the opposite: put INV from the kick on a bass volume and the bass makes room.
> The loudness over time, with the threshold as a dashed line.
gain: Turns the incoming sound up before it is measured.
speed: How quickly it reacts.
thr: How loud a hit must be to send a trigger from TRIG.
## Reel | Patch NOTE in. Each key plays a stretch of recorded tape, so a held note ends when its tape does.
> The reels, and how much tape each note has left.
tape: The instrument on the tapes.
chord: Plays a chord for each note.
len: How many seconds of tape each note has.
## LPG | Patch a sound into IN1 and a trigger into TRIG1. Each hit opens the gate and the brightness together, like a finger on a bongo.
> How far each gate is open.
o#: How far gate {n} stays open by itself.
d#: How long gate {n} takes to close.
s#: How hard a trigger opens gate {n}.
m#: What gate {n} closes: only the brightness (LP), only the volume (VCA), or both (COMBO).
## Prime | Patch CLK in and ALL into the drum machine's TRIG. Turn Prime to walk through the rhythms.
> The four rhythms, one row each. Bright cells are hits, orange ones accents.
bank: The family of rhythms: evenly spread, made from numbers, claves, or breakbeats.
prime: Scrolls through the rhythms of the bank.
f#: Reshapes rhythm {n}: thinner, fuller, turned round, or on the off-beats.
i#: The drum that rhythm {n} plays on the ALL output.
## Logic | Patch two rhythms into A and B. OUT fires only when they agree the way Function says. INV fires at all the other moments.
> A, B and the result over time.
fn: AND needs both, OR needs either, XOR exactly one, ONEHOT exactly one of all that are patched.
pass: Which input the notes that pass through come from.
## Compare | Patch an LFO or an envelope into A. GT is on while A is above the line. UP and DOWN fire when it crosses.
> The signal and the line it is compared with.
thr: Where the line is, while nothing is patched into B.
win: How close to the line counts as near, for the WIN output.
hyst: How far it must come back before it can fire again, so that it does not chatter.
snap: Moves the triggers onto the 16th or 8th notes of the song.
## Edge | Patch notes or a gate into IN. RISE fires when each one starts, FALL when it ends, so that the end of a note can start something else.
> The input, and the moments it turned on and off.
width: How long the triggers last. More turns clicks into gates.
## Flip | Patch BAR into CLK1 and L1 onto a switch: it is on for one bar and off for the next.
> The inputs and the remembered states over time.
mode#: How side {n} remembers. TOGGLE changes over at every clock, D copies its D input, T changes while D is high, JK and SR use both inputs to set and reset.
## Count | Patch BAR into CLK with Modulo 4 and DIV fires once in four bars. STEP climbs like a staircase as it counts.
> How far the count has got.
n: How many events it counts before it starts again.
width: How long DIV stays on: a short trigger, half the count, or as long as the incoming gate.
## Timing | Put it between a rhythm and what it plays, to change when and how long the hits are.
> What came in and what goes out, over time.
mode: DELAY makes hits late, STRETCH makes them at least this long, ONESHOT gives them one length, RATCHET turns each into a quick roll, MASK lets them through only on some steps.
time: The delay or the length, while Sync is FREE.
sync: Uses a length from the tempo instead of the Time knob.
count: How many hits RATCHET makes of one.
mask: The steps on which MASK lets hits through. x passes, a dot does not.
retrig: ON lets a new hit start the time again before the old one is over.
## Sampler | Patch NOTE in for instruments. For the BREAK banks, patch CLK into TRIG instead and the loop plays slice by slice.
> The recording, with a mark where each note is being read.
bank: The recording or instrument that is loaded.
start: Where in the recording each note begins.
hold: GATE stops with the note, FULL plays the recording to its end.
chop: How a slice is picked: by the step of the bar, or by the note that is played.
fit: TEMPO stretches a loop to the speed of the song.
rev: ON plays it backwards.
dust: Adds the crackle and dullness of an old record.
## Comper | Patch CLK in and NOTE into a voice that can play chords, such as Crate or Reel. It plays the chords of the song in the style you choose.
> The rhythm of the style. Click a cell to change it.
style: The way the chords are played, from long PADs to reggae SKANK and house STABs.
voicing: Which notes of the chord are played and how far apart.
bass: Adds the root, or the root and fifth, below.
strum: Spreads the notes of each chord out, like fingers over strings.
human: Small differences in timing and loudness, so that it sounds played.
## Twin | Patch a sound into IN. Pull Spread up and the left and right filters move apart, so a mono sound turns wide.
> The curves of the left and right filter over the sound.
mode: LP keeps the lows, HP the highs, BP and BAND a part in between, NOTCH takes a part away.
poles: How steep the filter is.
hp: Where the high-pass half of BAND sits.
motion: Lets the two cutoffs drift in opposite directions.
env: How far loud sounds open the filters. Left of centre closes them.
## Helix | Patch NOTE in. Timbre is the heart of it: the built-in sequence changes it on every note.
> The wave, with the timbre sequence below.
ratio: The pitch of the modulator against the note. FREE uses the Free knob instead.
free: The fixed pitch of the modulator while Ratio is FREE.
mwave: The wave of the modulator.
fm: How strongly the modulator bends the tone.
timbre: How far the tone is folded, from a plain sine to rich and metallic.
seqamt: How far the timbre sequence changes each note.
seqlen: How many steps the timbre sequence has.
env: PLUCK fades by itself, GATE holds as long as the note, DRONE never stops.
## Weave | Patch CLK in, NOTE1 into one voice and NOTE2 into another. Both play the same chord at their own speed.
> The two arpeggios, one row each, with the note that is playing lit.
chord: The chord that both arpeggios break up, while Harmony is OWN.
modea: The order of the notes in line A.
modeb: The order of the notes in line B.
ratea: How fast line A runs.
rateb: How fast line B runs.
floora: The octave where line A starts.
floorb: The octave where line B starts.
rangea: How many octaves line A covers.
rangeb: How many octaves line B covers.
gatea: How long the notes of line A are.
gateb: How long the notes of line B are.
proba: The chance that each note of line A plays.
probb: The chance that each note of line B plays.
## Terrain | Patch CLK in and ALL into the drum machine's TRIG. Move around the map to change the style.
mode: MAP reads rhythms from the map, EUCLID spreads the hits evenly over each line's own length.
x: The style, from four to the floor through broken beats to half time.
y: How bare or busy the style is.
chaos: Adds ghost notes and small surprises.
fill1: How many of the kick's possible hits are played.
fill2: How many of the snare's possible hits are played.
fill3: How many of the hats' possible hits are played.
len#: How many steps line {n} has in EUCLID mode.
i#: The drum that line {n} plays on the ALL output.
## Facet | Patch NOTE in. Start from a Preset, then turn Brightness and the level of operators 2 to 4 to change the tone.
> How the four operators are connected, and the wave they make.
patch: A starting point that sets all the other knobs.
alg: How the four operators are wired. In STACK each one bends the next, in ORGAN all four are heard side by side.
r#: The pitch of operator {n} against the note.
l#: How strong operator {n} is. For an operator you hear it is loudness, for one that bends another it is brightness.
d#: How fast operator {n} fades.
fb: Lets operator 4 bend itself, from a sine to a rough buzz.
bright: Turns all the bending up or down together.
velfm: How much brighter hard notes are than soft ones.
## SC808 | Patch CLK in and OUT to the mixer. Click a cell for a hit, again for an accent. Each drum has a trigger input of its own.
> The drum grid: one row for each drum, sixteen steps across.
bdtone: The pitch of the bass drum.
bddecay: How long the bass drum booms.
sntone: The pitch of the snare.
snappy: How long the snare's rattle lasts.
toms: The pitch of the toms.
congas: The pitch of the congas.
ohdecay: How long the open hat rings.
cydecay: How long the cymbal rings.
cytone: How bright the cymbal is.
hicut: Takes the sharpest highs off everything.
trigv: Which drum a trigger in the TRIG input plays.
## Lattice | Patch up to four sounds into IN1 to IN4. Every crossing sets how much of a row reaches a column. Patch an output back into an input for feedback.
x11: How much of IN1 reaches OUT1. Left of centre turns it upside down.
x#: How much of an input reaches an output: the number before the arrow is the input, the one after it the output. Left of centre turns the signal upside down.
loop: The delay of a cable that runs from an output back into an input, which tunes the feedback.
## Spools | Patch a voice into IN and CLK into CLK. Six loops of different lengths fill up one by one and drift against each other.
> The six loops, each with its length and speed.
len#: How long loop {n} is, in beats.
rate#: How fast loop {n} plays. Minus runs backwards, 1/2 is an octave down.
lvl#: How loud loop {n} is.
refresh: How often the loops record something new.
hold: BREAKS stops new recordings while the song is in a quiet part.
degrade: How much the loops wear out each time round.
## Cipher | Patch a voice or drums into MOD and a full sound into CAR, or play its own voice from NOTE. MOD then speaks through the other sound.
> The twelve bands, and how loud each one is.
shift: Moves the voice up or down like a different throat.
q: How narrow the bands are. Sharper is clearer and more robotic.
react: How quickly the bands follow the speech.
hiss: Lets the S and T sounds through, so that words stay clear.
int: How loud the built-in voice is that is played from NOTE.
wave: The wave of the built-in voice.
hold: ON keeps the vowel that is there now.
## Glacier | Patch a sound into IN and press GRAB, or send a trigger to GRAB. The last seconds are stretched into a still cloud.
> The cloud, and what was grabbed.
stretch: How many times longer it gets.
win: How finely it is smeared. VAST has no attacks left at all.
take: How many seconds are grabbed.
auto: Grabs again by itself after this many bars. HOLD keeps the cloud until you grab.
fade: How slowly one cloud turns into the next.
drift: How much the pitch wanders.
## Tumbler | Patch CLK in and NOTE out to a voice. Turn one of the Bit knobs and the same eight notes tumble into a new order.
s#: The note of step {n}, as a step of the scale.
diva: How often the first bit flips. 1, 2, 4 on A, B, C plays the steps in order.
divb: How often the second bit flips.
divc: How often the third bit flips.
## Scribe | Draw on the pad. The movement repeats in time: drop X and Y on two knobs, or patch NOTE into a voice to hear it as a melody.
len: How long the drawing takes to repeat.
steps: Turns the smooth movement into this many steps.
rate: How often NOTE plays.
dens: How many of the notes are played.
range: How many steps of the scale the melody covers.
## Mantle | Patch OUT to the mixer: it plays by itself, for ever. NOTE is only needed when Harmony is NOTE.
> The four voices and the notes they hold.
follow: Where the chord comes from: the SONG, its OWN root and scale, a played NOTE, or HOLD to keep the chord it has. BREAKS holds only in quiet parts.
voicing: How the four voices are spread over the chord.
color: From soft triangles to bright saws.
beat: How strongly each voice beats against its twin.
drift: How far the pitches wander.
breath: How much each voice swells and fades.
rate: How fast the voices breathe.
air: Adds a soft hiss, like wind.
glide: How slowly it slides to the next chord.
## Chameleon | Patch NOTE in and choose an Engine. Harmonics, Timbre and Morph then mean something different for each.
> The wave, with the eight engines below.
engine: The way the sound is made: two saws, six saws, FM, a vowel, wavetables, chords, a folder or tuned noise.
harm@VA: How far the two saws are out of tune.
harm@SUPER: How far the six saws are out of tune.
harm@FM: The pitch of the modulator against the note.
harm@FORMANT: The size of the mouth.
harm@WAVES: How far the two waves are out of tune.
harm@CHORD: Which chord is played.
harm@FOLD: The pitch of the second wave that is folded in, from the middle up.
harm@NOISE: The pitch of the second band of noise against the first.
timbre@VA: How bright it is.
timbre@SUPER: How bright it is.
timbre@FM: How strongly the modulator bends the tone.
timbre@FORMANT: Moves through the vowels.
timbre@WAVES: Scans through the eight waves.
timbre@CHORD: How bright it is.
timbre@FOLD: How far the wave is folded.
timbre@NOISE: From open hiss to a clear, whistling pitch.
morph@VA: How much of the octave below is mixed in.
morph@SUPER: Thins the stack out a little.
morph@FM: Darkens the tone, and roughens the modulator in the upper half.
morph@FORMANT: How sharp the vowel is.
morph@WAVES: How bright it is.
morph@CHORD: From soft triangles to saws.
morph@FOLD: Mixes a triangle into the sine before the fold.
morph@NOISE: How loud the second band is.
env: PLUCK fades by itself, GATE holds as long as the note, DRONE never stops.
lpg: How much the brightness fades together with the loudness.
## Cubit | In VOICE, patch NOTE in and turn X, Y and Z to walk through the cube of waves. In SLOW, patch CLK in: the wave turns into a sequence for CV, NOTE and three drums.
mode: VOICE plays the wave as a sound, SLOW steps through it as a sequence.
x: The family of waves: ramp, triangle, pulse, stairs, sine, organ, bumps or random.
y: The shape within the family.
z: How coarse the wave is, from 32 levels down to 4.
rate: How fast SLOW walks through the wave.
range: How many steps of the scale the slow melody covers.
d1: The drum that bit 7 plays, the slowest one.
d2: The drum that bit 6 plays.
d3: The drum that bit 5 plays, the busiest one.
chance: How likely each bit is to play its drum.
## Strata | Patch a sound into IN and turn Scan: it walks through four filters, like a slow wah.
> The four filters, with the one you hear drawn bright.
route: Side by side, or one after the other.
type: What the four filters are: low-pass, band-pass, high-pass, or one of each.
freq: The middle of the four filters.
spread: How far apart the four are.
scan: Which of the four you hear.
width: How far neighbouring filters blend into each other.
motion: How many bars one sweep of Scan takes. OFF leaves it to you.
## Ricochet | Patch HIT into the drum machine's TRIG and CLK into CLK. Each drop is a hit that repeats faster and softer, like a ball.
> The bounces of the ball.
mode: When the ball is dropped: by you or the DROP input, at the end of some bars, before each new part of the song, or again and again.
every: How many bars between drops in BARS mode.
height: The time to the first bounce.
bounce: How much of each gap is left at the next. High bounces longer.
count: How many hits one drop makes.
soften: How much quieter each hit gets.
grid: Moves the hits onto 32nd or 16th notes, which makes a clean roll.
dir: FALL gets faster, RISE gets slower.
drum: The drum it plays.
step: How the melody on NOTE moves with every bounce.
## Flourish | Patch CLK in and HIT into the drum machine's TRIG2. It keeps quiet until the end of a phrase and then plays a fill.
> The fill that comes next, one row for each drum.
when: Fills on demand, every few bars, or before each new part of the song.
every: How many bars between fills in BARS mode.
style: The kind of fill. SECTION picks one that suits the part it leads into.
acc: What is hit on the first beat after the fill.
vary: Lets one part sit out a bar now and then, never the kick.
vel: How loud the fills are.
## Stride | Patch CLK in and NOTE1 into a voice. Each stage is one note that can last, repeat, tie or rest: edit it on the display.
len: How many of the eight stages are played.
order: The order in which line 1 visits the stages.
order2: The order in which line 2 visits the stages.
accr: How far a climbing stage can climb before it starts again.
div2: How slowly line 2 moves against line 1. OFF silences it.
## Treadle | Patch a sound into IN and CLK into CLK. The pattern opens a filter in time, so a held chord turns into a rhythm.
> The pattern, and the envelope of each hit.
pat: The rhythm. RANDOM is new every bar. KICK follows the kick drum upside down, so the sound ducks under it.
shift: Turns the pattern round, so that it starts on another step.
mode: What each hit opens: the filter, the volume, or both.
type: A low-pass or a band-pass filter.
base: Where the filter rests between hits.
depth: How far each hit opens it, in octaves.
floor: How loud the sound is between hits.
## Almanac | Patch A into a knob you want to change over minutes, D into another, and leave it running for the whole set.
> Four rings: the slow cycles A, B and C with a hand each, the weather in the middle, the season of A and the time to its next turn.
unit: Seconds, minutes or hours: what Length counts in.
len: How many units one cycle of A takes.
shape: How a cycle rises and falls: smooth, straight, a slow rise with a quick drop, or a quick rise with a slow fall.
phase: Where in the cycle it starts.
depth: How far all four outputs reach.
hold: ON stops time, so everything stays where it is.
## Climb | Patch CLK in and drop CV on a cutoff or a reverb, so that something slowly builds over a phrase.
> The staircase, with the step it stands on.
every: How many bars it stays on each step.
steps: How many steps the staircase has.
shape: Up and start again, up and down, or down.
reset: SECTION starts from the bottom at each new part of the song.
## Lens | Patch anything into A or B to see it. It comes out unchanged on THRU, so you can put it anywhere in a chain.
> The signal: a wave, a figure of A against B, a spectrum, or a level meter with the note name.
view: What the screen shows.
time: How much time fits on the screen.
gain: Makes the picture larger or smaller. The sound does not change.
trig: A holds the wave still by starting at the same point, FREE lets it run.
hold: ON freezes the picture.
## Tangle | Patch OUT to the mixer and turn slowly: every knob affects every other. RUNG is a stepped voltage for other modules.
> The bits that go round in the shift register.
f1: The speed of the first oscillator, from clicks to a high tone.
f2: The speed of the second oscillator, which also sets how fast the pattern moves.
r#: How far the stepped pattern bends oscillator {n}.
x#: How far the other oscillator bends oscillator {n}.
loop: From ever-changing to a pattern that repeats.
src: What goes into the filter.
mode: The kind of filter.
rf: How far the stepped pattern moves the filter.
## Kiln | Patch a sound into IN. Turn Heat up for a thick, warm growl. AUX skips the filter, which suits a sub bass.
> The curve of the filter.
slope: How steep the filter is.
heat: How hard the filter is driven, from clean to molten.
body: Puts back the lows that resonance takes away.
mode: What comes out: the lows, a band, or both.
in2: How loud the second input is.
aux: How loud the AUX input is, which goes past the filter.
## Scrawl | Type a rhythm on each line: x is a hit, X an accent, o a soft hit, ? maybe, r two quick hits, a dot a rest. e(5,16) spreads 5 hits over 16 steps, and "a word" becomes a rhythm. Patch CLK in and ALL into the drum machine's TRIG.
> The rhythm of this line, step by step.
d#: The drum that line {n} plays on the ALL output.
ghost: How loud the soft o hits are.
mute: Silences one of the four lines.
## Tableau | Patch CLK in and OUT through an effect: it plays its own little pattern. Patch NOTE in to play it from a keyboard or sequencer instead.
> The five stages as columns: height is pitch, colour is timbre; the one playing glows.
pulser: ONCE pulses only on TRIG or NOTE, CLOCK pulses every Rate, FREE runs at its own speed.
rate: How often it pulses on the clock.
free: How fast it pulses when free-running.
stages: How many stages the pattern walks through.
mutate: How often a stage is redrawn, so the pattern drifts.
ratio: The modulation oscillator's speed against the main one.
index: How hard the modulation oscillator bends the main one.
timbre: How much the wavefolder folds the sound.
depth: How much each stage's own timbre adds to Timbre.
gate: COMBO opens filter and volume together, VCA only volume, LOWPASS only the filter.
att: How quickly each note opens.
dec: How slowly each note closes.
bright: How far the gate opens (kept soft at the top).
root: The key of the pattern.
scale: The scale of the pattern.
oct: How high it plays.
level: Volume.
## Switchyard | Patch a sound into IN and the outputs to different places. Each scene is a different set of paths; change scene with the knob, a trigger, or let it follow the song.
> The grid of the scene you are looking at: inputs down, outputs across. Click a crossing to connect it, or a letter to look at that scene.
scene: Which stored routing is playing.
glide: How long a change of scene takes, from a cut to a slow morph.
follow: SONG picks the scene from the song section: verse A, break B, chorus C, others D.
## Sieve | Put it after a sound and turn Position: the filter changes shape from one frame of the table to the next. Turn on Scan to let it move by itself.
> The eight frames of the table, and where the left (L) and right (R) sides are reading. The bar at the bottom shows how loud the input is.
table: Which table of shapes: VOICE vowels, HARMONIC peaks on the harmonics of a note, WOOD hollow bodies.
pos: Where in the table the filter is, from the first frame to the last.
shift: Moves every peak up or down together.
focus: How narrow the peaks are (never narrow enough to ring like a bell).
body: Keeps some of the low end under the peaks.
scan: Sweeps Position by itself.
rate: How fast Scan sweeps.
depth: How far Scan sweeps.
twin: Puts the right side further along the table than the left, so they speak different frames.
react: Lets the input's loudness push Position along: drums start to talk.
drive: Saturates the peaks.
mix: How much filtered sound against the dry sound.
root: The note the HARMONIC table's peaks sit on (when nothing is patched into NOTE).
oct: The octave of that note.
follow: SONG gives each song section its own frame and glides there when the section changes.
level: Volume.
## Whetstone | Put it after a sound, drums especially: it rings at the pitch you set. Turn Morph between the two combs and add Grit for a rougher ring.
> The stone: comb A at the left, comb B at the right, and the glow where Morph sits, brighter the louder it rings.
ca: The first comb: PLAIN rings, STRING plucks, TUBE is hollow, CHORD rings a root, fifth and octave, GLASS smears.
cb: The second comb, the one Morph turns towards.
morph: Crossfades from comb A to comb B.
root: The note the combs ring at.
oct: The octave the combs ring in.
fb: How long the ringing lasts.
damp: How dark each pass around the loop gets (kept under 6 kHz).
grit: How the sound is roughened: WARM saturates, FOLD folds, CRUSH lowers bits and rate, BLOCKS smears it into short blocks.
gamt: How much grit.
place: BEFORE roughens what comes in, INSIDE each pass, AFTER what comes out.
leech: Moves Morph, Damp and pitch by itself: left drifts slowly, right jolts now and then.
mix: How much ringing against the dry sound.
spread: Detunes the right side for width.
frz: Stops listening and lets what is ringing sustain.
follow: BREAKS freezes the ringing through the song's breaks and bridges.
level: Volume.
## Holdfast | Put it after a sound. Flip Hold to loop the last bar it heard, then send notes to play that loop like an instrument.
> Two tap meters and, while held, the loop as a ring with its playhead.
ta: How long tap A (left) waits, on the clock grid.
tb: How long tap B (right) waits, on the clock grid.
fa: How many times tap A repeats.
fb: How many times tap B repeats.
route: PARALLEL taps side by side, SERIES B echoes A's repeats, CROSS the repeats bounce between taps, TANGLE both feed both.
mode: HARDWARE darkens and roughens each repeat; MODERN stays clean.
roll: How dark each repeat gets (kept under 7 kHz).
cut: Takes the low end off the repeats.
wow: A slow tape-like wobble in the repeat times.
mix: How much echo against the dry sound.
hold: Loops the last stretch of what the echo heard, and stops listening.
loop: How long a stretch Hold keeps.
pitch: Moves the held loop up or down in semitones.
rev: Plays the held loop backwards.
pads: How loud the notes that play the loop are.
root: The note that plays the loop at its own pitch.
level: Output level.
## Tidemark | Patch a slow signal into IN (or leave it empty), NOTE into a voice, and CLK in. The signal's zones become notes, its speed becomes pulses.
> The signal's recent path, with the marks as dashed tide lines; the zone it sits in is lit and the shaded bands are the dead band.
zones: How many zones the range is cut into. Each one plays its own note.
space: A dead band at each mark, so a wobbling signal doesn't chatter across it.
pace: How far the signal must travel for each MOVE pulse. OFF turns MOVE off.
snap: FREE fires at once; 1/16 or 1/8 waits for the next clock step.
learn: How quickly the learned range shrinks back after the signal has been wide.
wander: How fast its own line moves when nothing is patched into IN.
root: The key the notes are in.
scale: The scale the notes use.
oct: How high the notes sit.
## Bittern | Patch CLK in and OUT through a reverb. The two reeds play phrases to each other; patch NOTE in to play the first yourself.
> Two reeds as trembling lines, and the last notes each one played as dots at their pitch.
busy: How often the reeds play, and how long they rest between phrases.
answer: How the second reed answers: ECHO repeats the phrase a few notes away, HARMONY plays along, ARGUE cuts in.
bind: Fuse both reeds into one thick reed.
flutter: Flutter-tongue tremble.
swell: More breath, and notes that bloom slowly.
bite: A scoop up into each note, with a puff of breath.
emph: How bright the reeds are; it stays soft at the top.
rattle: Splits the tone into a buzzing multiphonic.
growl: A soft buzz from pushing the reed harder.
level: Volume.
root: The key the phrases are in.
scale: The scale the phrases use.
oct: How high the reeds sit.
follow: SONG follows the rack's chords; OWN stays on the root.
## Nerve | Patch CLK in and A to D into knobs' modulation inputs. Spread decides whether they move as a family or as strangers.
> Four traces of the recent values; twitches are shaded and the dashed line is the drifting centre.
rate: How often a new value is drawn, on the clock.
spread: How far each output strays from the shared value: together on the left, apart on the right.
morph: Stepped jumps on the left, slow glides on the right.
drift: How far the centre the values gather around may wander.
spasm: The chance each bar of a twitch: a short burst of fast, wide values.
burst: How many beats a twitch lasts.
depth: How far the outputs swing.
## Augur | Patch CLK in and NOTE into a keys sound. Turn Lock down to let new chords in, right up to keep the loop exactly as it is.
> The loop as a ring of chord names: the one playing glows, newly drawn ones are marked in gold, and the inner arc is the lock.
len: How many chords the loop holds.
every: How long each chord lasts, or ADV to step on a trigger.
lock: The chance that a chord stays when it comes round. Fully right the loop is frozen.
colour: How far new chords stray: plain chords of the key, richer sevenths, chords borrowed from the minor or major, then strange ones.
root: The key the chords are drawn in.
scale: The scale the chords are drawn from.
oct: How high the chords sit.
mode: LEAD makes every part that follows the song follow these chords, while no AI song is running.
gate: How long each chord is held, as a share of its length.
## Dial | Patch CLK in. While no AI song is running, every module that follows the song follows these chords. Pick a chord with Edit slot, then set its Degree and Shape.
> The clock face with the chord that is playing, and the row of chords.
len: How many of the eight chords are used.
every: How long each chord lasts. ADV waits for a trigger in the ADV input.
dir: The order of the chords.
trans: Shifts the whole progression by steps of the scale.
mode: LEAD lets the whole rack follow these chords, OWN keeps them for this module's outputs.
slot: The chord that Degree and Shape change.
deg: The step of the scale the chord is built on. I is home, V wants to go back there.
shape: The kind of chord.
## Vellum | Patch a trigger, or HITS from the drum machine, into TRIG. Choose an engine, then set how long and how sharp the snare is.
> The drum skin, moving when it is struck.
engine: How the snare is made: like a drum machine, like a real skin, from grains of noise, or with FM.
timbre@ANALOG: The balance between the body and the wires.
timbre@MODEL: Where the skin is struck.
timbre@GRAIN: How far the grains are spread out, from a hit to a brush.
timbre@FM: The pitch of the modulator against the drum.
color@ANALOG: How bright the wires are.
color@MODEL: How bright the wires are.
color@GRAIN: How bright the grains are.
color@FM: How strongly the modulator bends the tone.
random: How much each hit differs from the last.
from: Which drum it answers to when a rhythm names its drums. ANY plays them all.
## Bounce | Patch a busy part into IN1, press REC, and take the original away when the loop runs: it sounds the same and costs far less CPU.
> The recorded loop, with a line where it is playing.
bars: How many bars the next recording takes.
t#: How loud track {n} is.
r#: Whether track {n} plays forwards or backwards.
tape: Soft saturation and a gentle dulling, like tape.
## Palm | In SEQ, patch CLK in and NOTE to a voice: the clock walks over the pads and their heights are the melody. In KEYS and CV you press the pads yourself.
mode: Whether the clock plays the pads, you play them as notes, or you press them for voltages.
path: The way the clock walks over the pads.
len: How many pads it walks over.
div: How long it stays on each pad.
range: How many steps of the scale the heights cover.
song: SONG uses fewer pads in quiet parts and all of them in big ones.
## Molt | Patch a sound into IN. Patch drums into EXT and they open the filter instead, so that one part plays the other.
> Where the left and right cutoff are, and what is moving them.
sweep: How far the loudness moves the cutoff, up to the right or down to the left.
sens: How loud the sound must be to open the filter.
mode: ENV follows the loudness smoothly, GATE is fully open or shut.
sync: ON locks the LFO to the tempo.
lshape: The shape of the LFO.
ldepth: How far the LFO moves things.
ldest: What the LFO moves: the filter, the volume, or both.
stereo: INVERT turns the right side's movement upside down, so that the sound sweeps across.
## Leveler | Patch a part or the whole mix through it. Lower Threshold until the needle moves on the loud notes, then turn Output up again.
ratio: How strongly everything above the threshold is held down. Past infinity, louder gets quieter.
atk: How quickly it grabs a loud sound. Slow lets the punch through.
rel: How quickly it lets go.
warm: How much of this circuit's own distortion is added.
input: How hot the sound goes in. More pushes it further over the threshold.
hp: Lows below this do not set it off, so a kick does not pull everything down.
link: LINKED keeps the picture still, DUAL treats left and right apart, MID/SIDE the middle and the edges.
auto: ON turns the output up by itself to match.
=Peak reduction: How far the loud parts are pulled down. This is the main knob of the opto machine.
=Time in: How quickly it grabs a loud sound.
=Time constant: How quickly it lets go. On the slow settings it depends on what came before.
=FET bite: How much of the transistor's distortion is added.
=Valves: How hard the twenty valves are driven.
=Bridge: How much the diodes thicken the sound.
=Edge: How hard the corner of the compressor sounds.
=Destroy: How far it is pushed into breathing and distortion.
## ProgramEQ | Patch a part or the whole mix through it. Small moves go a long way: these curves are broad.
lf: Which lows the two Low knobs work on.
lb: Turns the lows up. Used together with Low cut it gives a bump with a dip above it.
lc: Turns the lows down.
mf: Which part of the middle the Mid knob works on.
mg: Turns the middle up or down.
mq: How broad the middle band is.
hf: Which highs the High boost works on.
hb: Turns the highs up.
hc: Turns the highs down.
shift: Moves every band up or down together, by up to two octaves.
touch: Lets the loudness of the sound push the boosts up, or pull them back to the left.
hp: Takes away the rumble below this.
drive: How hard the machine is pushed, for its own warmth.
=Low peak: Turns the low middle up.
=Low dip: Turns the middle down.
=High peak: Turns the upper middle up.
=High dip: Turns the upper middle down.
=Valve: How hard the valve behind the EQ is driven.
=Iron: How far the transformers are pushed.
=Punch: How hard the amplifiers are pushed.
=Console: How much of the console's sound is added.
=Germanium: How warm the old transistors run.
=Glow: A last touch of warmth.
## Preamp | Put it first in a chain. Turn Gain up until it colours the sound, and Output down again.
bias: Moves the working point of the stage to one side, which adds warm even harmonics.
starve: Takes the supply voltage away until the sound sputters.
iron: How much the transformer thickens the lows.
low: A gentle lift or cut of the lows.
air: A gentle lift or cut of the very top.
load: Loads the input down, which softens the highs.
hum: Adds the mains hum of old equipment.
auto: ON keeps the loudness the same while you turn Gain.
=Transformer: How much the transformer thickens the lows.
=Supply: Lowers the supply voltage until it breaks up.
=Battery: How empty the battery is.
=Heat: How hot the transistors are. They get moody.
## Transient | Patch drums through it. Attack makes them snap, Sustain brings up or dries out what follows. Works the same for loud and soft hits.
pa: Makes the start of each hit sharper to the right, softer to the left.
ps: Makes the tail longer to the right, drier to the left.
speed: How fast it reacts.
thr: How loud the sound must be to open the gate.
range: How much of the effect there is.
hold: The shortest time the gate stays open, or how long an attack counts as an attack.
lo: The gate ignores everything below this.
hi: The gate ignores everything above this.
listen: ON lets you hear what the gate is listening to, so that you can tune it.
=Floor: How quiet it gets while the gate is shut.
=Ratio: How hard quiet things are pushed down.
=Amount: How far the sharp sounds are turned down.
=Sharp from: Where the sharp sounds begin.
=Sharp to: Where the sharp sounds end.
=Below: Sounds quieter than this are lifted.
=Lift: How far the quiet parts are brought up.
## Multitrack | Patch a part or the mix through it. Record level is the main knob: more is thicker and softer on top.
drive: How hot the tape is recorded. Hot tape rounds off the peaks.
bias: Too little spits and crackles, too much is dull, the middle is right.
speed: How fast the tape runs, in inches a second. Slow is dark and thick, fast is clean.
bump: The soft lift in the bass that tape heads give.
thumb: A thumb on the edge of the reel: the sound flanges as it slows and catches up.
stop: ON stops the tape with a dive in pitch, OFF spins it up again.
slow: How long the tape takes to stop.
print: A faint echo from the layer of tape beneath.
=Bleed: How much the neighbouring tracks leak in.
=Layers: How much the turns of wire on the spool talk to each other.
## EchoRoom | Patch a sound into IN with Mix low, or put it between the mixer's AUX and RET with Mix all the way up.
decay: How long it goes on ringing.
tension: How tight the metal is, which moves its tone.
drip: How much the springs splash.
drive: How hard the reverb is hit. More is dirtier.
out: How loud the reverb itself is.
=Boing: How much the springs twang.
=Drip: How much the springs drip, the sound of surf guitar.
=Dwell: How hard the valves hit the springs.
=Damper: How close the damping plate is. Closer is shorter.
=Shimmer: How much the foil glitters.
=Room size: How big the tiled room is.
=Slap: How loud the first echo off the wall is.
=Size: How big the room is.
=Chorus: How much the tail moves, like the first digital reverbs.
## EchoMachine | Patch a sound into IN. Switch the heads on and off for rhythms, and turn Repeats past 85% to let it run away, safely.
time: How long the echo takes, while Sync is FREE. Turning it bends the pitch.
sync: Locks the echo to the tempo. The dotted ones bounce against the beat.
reps: How many echoes there are. Above 85% they feed themselves.
wow: How unevenly the motor turns, which bends the pitch of the echoes.
bass: The lows of the echoes.
treb: The highs of the echoes.
h#: Switches playback head {n} on. Each head is one echo at its own distance.
hold: ON loops what is there for ever.
spread: How far apart the heads are placed between left and right.
duck: Lowers the echoes while the dry sound plays.
out: How loud the echoes are.
=Chorus: How much the clock of the chips wobbles.
=Clock dirt: How much of the chips' clock and grit you hear.
## Rotary | Patch an organ, a guitar or a pad into IN. Change Speed at the start of a new part and listen to it wind up.
fast: SLOW or FAST. It takes time to speed up and slow down, like the real thing.
brake: ON brings it to a stop.
slow: The speed of SLOW.
quick: The speed of FAST.
accel: How heavy the parts are. Heavy takes longer to change speed.
bal: The balance between the turning horn (highs) and the drum (lows).
dist: How far away the microphones are. Close is stronger.
wide: How far apart the microphones are.
=Bulb: How bright the bulb burns.
=Depth: How deep the throb is.
=Offset: How far apart left and right are.
=Ratio: The speed of the second horn against the first.
=Ride: Which part of the fairground ride you hear most.
=Tone: From dark to bright.
## ValveAmp | Patch a bass, a guitar or a synth into IN. Gain sets the dirt, Power the weight.
bass: The lows, in the amplifier's own tone circuit.
mids: The middle. Low is scooped, high is honky.
treb: The highs.
pres: Extra bite at the very top.
master: How hard the output valves work. More is louder and rounder.
sag: How much the power gives way on loud notes, so that they bloom.
trem: How deep the volume wobbles.
rate: How fast the volume wobbles.
mic: Where the microphone stands: the centre of the speaker is bright, the edge is dark.
howl: Feedback from the speaker into the guitar. It sings at Howl note.
note: The note the feedback sings.
=Hardness: How sharply the transistors clip.
=Chorus: How strong the stereo chorus is.
=Chorus rate: How fast the chorus moves.
## Exciter | Patch a part or the mix through it. Use Solo added to hear what it does, and keep Shine modest.
amt: How much sparkle is added.
tune: The sparkle is made from everything above this.
harm: What kind of harmonics are added: soft and even to the left, hard and odd to the right.
touch: How much the sparkle follows the attacks.
low: How much weight is added below.
lowf: Where the added weight ends.
wide: Spreads the added sound over the stereo field.
solo: ON lets you hear only what is added.
=Split: Where the sound is divided into lows and highs.
=Align: How far the highs run ahead of the lows.
=Mid dip: How far the middle steps back.
=Reach: How far down the lifted highs reach.
=Silk: How silky the lift is.
=Growl: How rough the added octave is.
=Octave down: How much of the octave below is added.
## Harmonizer | Patch a sound into IN. Set Pitch 1 to 7 or 12 for a harmony, or choose Micro pitch for width. Notes in NOTE play the shift.
semi: How far the first voice is shifted, in semitones.
semi2: How far the second voice is shifted, in semitones.
fine: Pulls the two voices slightly apart in pitch.
dly: How late the first voice is.
dly2: How late the second voice is.
fb: Sends the voices round again, each time shifted further.
two: How loud the second voice is.
grain: How long the pieces are that the sound is cut into. Longer is smoother but later.
rough: How rough the joins are.
glide: How slowly the pitch moves to a new note.
out: How loud the shifted voices are.
=Random: How much the cuts wander.
=Drift: How much the pitches drift.
=Shard: How long the crystals are.
=Scatter: How far the crystals are scattered.
=Up (cents): How far the first voice is raised. One cent is a hundredth of a semitone.
=Down (cents): How far the second voice is lowered.
=Dirt: How dirty the tape is.
## MeterBridge | Put it between the mixer and Monitor to watch the level. LEVEL, BASS and TREBLE come out as voltages that can move other knobs.
trim: Turns the sound up or down on its way through.
ref: How loud the sound has to be for the needle to stand at 0.
thr: Above this level the OVER output turns on.
hold: How long OVER stays on.
mono: ON lets you hear left and right added together, to find sounds that cancel.
ride: Turns the level up and down by itself towards Ride to, like a patient engineer.
goal: The loudness Ride aims for.
speed: How fast Ride moves.
## Parametric | Patch a part or the mix through it. Drag the dots on the screen: sideways for the frequency, up and down for the gain.
spin: Slides every band up or down together. Good to modulate.
scale: How strong the whole curve is. Below zero it is upside down.
morph: Fades to the second stored curve, or to the mirror image of this one.
follow: ON moves the bands with the notes in NOTE.
thr: The level above which the Dynamic knobs start to work.
dynt: How fast the dynamic bands react.
side: Works on everything, only the middle, or only the sides of the stereo picture.
drive: How much of the chosen type's own character is added.
t#: The shape of band {n}: a bell, a shelf, a cut, a notch, a band or a swirl. OFF switches it off.
f#: Which frequency band {n} works on.
g#: How far band {n} is turned up or down.
q#: How narrow band {n} is.
d#: Lets band {n} react to loudness: it ducks to the left and lifts to the right when its own part of the sound gets loud.
## Fathom | Patch CLK in and OUT to the mixer. Pick a track (T1 to T4), click steps to place notes, and choose a page to shape its sound. EDIT and then a step gives that step its own settings.
kit: Loads a set of four sounds.
pat: Which of the eight patterns plays. It changes at the start of the bar.
l#: How loud track {n} is.
bright: Turns the brightness of all the FM sounds up or down.
cut: Closes or opens the filters of all tracks together.
decay: Makes all the notes shorter or longer.
drive: Distorts all tracks together.
rsize: How big the shared reverb is.
trans: Moves everything up or down in semitones.
## Brick | Patch CLK in and OUT to the mixer. Pick a track, click steps to place hits, and choose a page to shape the sound. EDIT and then a step gives that step its own settings.
kit: Loads a set of drum recordings.
brk: The breakbeat on track 8, cut into sixteen slices.
pat: Which of the eight patterns plays. It changes at the start of the bar.
l1: How loud the kick is.
l2: How loud the snare is.
l3: How loud the clap is.
l4: How loud the closed hat is.
l5: How loud the open hat is.
l6: How loud the tom is.
l7: How loud the rim is.
l8: How loud the breakbeat is.
cut: Closes or opens the filters of all tracks together.
comp: Squeezes all the drums together, for more punch.
rsize: How big the shared reverb is.
## Knuckle | Patch CLK in and OUT to the mixer. Set a pitch and a strength for each of the eight steps, then shape the drum with the decay knobs.
f#: The pitch of oscillator {n}.
w#: The wave of oscillator {n}: a soft triangle or a hollow square.
sync: HARD restarts oscillator 2 with every cycle of oscillator 1, for a tearing sound.
fm: How strongly oscillator 1 bends oscillator 2, from a drum to clanging metal.
e#: How far the pitch of oscillator {n} drops after each hit. Left of centre it rises.
pdec: How fast the pitch settles.
m#: How loud oscillator {n} is.
mode: LP keeps the lows, HP the highs.
fdec: How fast the filter closes.
atk: FAST clicks, SLOW swells.
adec: How long the whole hit rings.
div: How long each step lasts.
to: Which oscillators follow the pitches of the steps.
tune: IN KEY moves every step to the nearest note of the scale, FREE leaves it.
## Undertow | Patch CLK in and OUT to the mixer. Two oscillators, each with two lower tones made by dividing it. The Rhythm knobs divide the clock, which gives interlocking patterns.
o1: The pitch of the first oscillator, in steps of the scale.
o2: The pitch of the second oscillator, in steps of the scale.
s11: Divides oscillator 1 for its first lower tone. 2 is an octave down, 3 an octave and a fifth.
s12: Divides oscillator 1 for its second lower tone.
s21: Divides oscillator 2 for its first lower tone.
s22: Divides oscillator 2 for its second lower tone.
v#: How loud oscillator {n} is.
a#: How loud the first lower tone of oscillator {n} is.
b#: How loud the second lower tone of oscillator {n} is.
to#: What sequence {n} moves: the oscillator, or its lower tones.
r#: Rhythm {n} fires once in this many clock steps.
g#: Which sequence rhythm {n} moves on. Several rhythms on one sequence make a pattern.
wave: The wave of all six tones.
fatk: How slowly the filter opens.
fdec: How slowly the filter closes.
aatk: How slowly the sound comes up.
adec: How slowly the sound fades.
## Murmur | Patch OUT to the mixer, press the pads, or set Play to SONG and let it follow the chords. Mod and Feedback together take it from calm to storm.
sh#: From a soft tone to a sharp, square one, for this pair of voices.
m#: How strongly this pair of voices is bent.
s#: What bends this pair: the PAIR next to it, the LFO, the TOTAL of everything, or nothing.
e#: How quickly this pair answers a touch.
h#: Keeps this group of four voices sounding without a touch.
o#: Moves this group of four voices by octaves.
fa: The speed of the first of the two joined LFOs.
fb: The speed of the second LFO.
andor: How the two LFOs are combined into one pattern.
link: ON lets one LFO change the speed of the other.
vib: ON lets the LFO shake the pitch of all voices.
tfb: How much of the output is fed back into the voices.
dt#: The length of delay {n}.
dm#: How strongly the length of delay {n} is shaken.
dsrc: What shakes the delays: their own sound or the LFO.
dmix: How much delay you hear.
dist: How much distortion is mixed in at the end.
rev: How much space is around it.
play: HANDS leaves it to you, SONG tunes and plays it with the chords.
## Oddling | Patch NOTE in. Choose a Type, then turn Wave, Timbre and Shape: they mean something else for each one. Drag dots in the matrix to connect the envelopes and the LFO.
type: The way the sound is made, twelve in all.
wave@BASIC: From square through saw to sine.
wave@SUPER: How far the seven saws are out of tune.
wave@WAVETBL: Which table of waves is used.
wave@HARMO: Which harmonics are strongest.
wave@KARPLUS: How much the string is bowed instead of plucked.
wave@V.ANLG: How far the second oscillator is tuned away.
wave@SHAPER: The wave that goes in, from sine through triangle to saw.
wave@2-OP FM: The pitch of the modulator against the note.
wave@FORMANT: The distance between the two resonances.
wave@CHORDS: The kind of chord.
wave@SPEECH: The vowel.
wave@NOISE: How coarse the noise is.
timb@BASIC: How lopsided the wave is.
timb@SUPER: How loud the six extra saws are.
timb@WAVETBL: Scans through the table.
timb@HARMO: How narrow the group of harmonics is.
timb@KARPLUS: Where the string is played, from dark to bright.
timb@V.ANLG: How narrow the square waves are.
timb@SHAPER: How far the wave is folded.
timb@2-OP FM: How strongly the modulator bends the tone.
timb@FORMANT: How high the resonance is.
timb@CHORDS: How widely the chord is spread.
timb@SPEECH: The size of the mouth.
timb@NOISE: The balance between noise and tone.
shap@BASIC: How much of the octave below is added.
shap@SUPER: How much of the octave below is added.
shap@WAVETBL: Adds a second, detuned copy.
shap@HARMO: Lets the harmonics shimmer against each other.
shap@KARPLUS: How long the string rings.
shap@V.ANLG: Which waves the two oscillators have.
shap@SHAPER: How lopsided the fold is.
shap@2-OP FM: Lets the modulator bend itself, for grit.
shap@FORMANT: How wide the resonance is.
shap@CHORDS: The wave the chord is played with.
shap@SPEECH: How fast it moves from one sound to the next.
shap@NOISE: How wide the band of noise is.
famt: How far the envelope opens the filter. Left of centre closes it.
ftype: LPF keeps the lows, HPF the highs, BPF a band in between.
rise: How long the cycling envelope takes to go up.
fall: How long the cycling envelope takes to come down.
hold: How long the cycling envelope waits.
camt: How strong the cycling envelope is.
cmode: ENV runs once for each note, RUN never stops, LOOP repeats and starts again with each note.
lwave: The shape of the LFO.
arp: Breaks held notes up: rising, in the order they came, at random, or as a pattern.
arate: How fast the arpeggio runs.
aoct: How many octaves the arpeggio covers.
spice: How far the arpeggio strays in rhythm and accent.
dice: Which of sixteen variations Spice uses.
## Marrow | Patch NOTE in. Scan and Mutant are where the character comes from: drop an LFO or an envelope on them.
set: The list of eight waves that both oscillators scan through.
sc#: Scans oscillator {n} through the list of waves.
mt#: How oscillator {n} is bent before you hear it: FM, stacking, sync, pulse width and so on.
md#: How strongly the mutant bends oscillator {n}.
l1: How loud oscillator 1 is.
l2: How loud oscillator 2 is.
l3: How loud oscillator 3 is.
o2: The pitch of oscillator 2 against the note, in semitones.
o3: The wave of oscillator 3, the plain one.
o3o: The pitch of oscillator 3 against the note, in semitones.
ring: Multiplies oscillators 1 and 2, for clangy tones.
cut: The cutoff of the first filter, a warm low-pass.
f2: The cutoff of the second filter.
morph: Turns the second filter from low-pass through band-pass to high-pass.
rt: The filters one after the other, side by side, or only the first.
sen: How far the envelope scans through the waves.
fat: How slowly the filter opens.
fde: How fast the filter falls back.
fsu: Where the filter rests while a note is held.
r#: The speed of LFO {n}.
d#: What LFO {n} moves.
a#: How far LFO {n} moves it.
## Satchel | Patch NOTE in, or CLK in with a Toy switched on so that it plays itself. The four coloured knobs change with the Engine.
eng: The way the sound is made, eight in all.
c1@SWARM: How many saws are stacked.
c1@STRING: How long the string rings.
c1@PULSE: How narrow the pulse is.
c1@DIGIT: The octave of the added tone.
c1@PHASE: How far the wave is bent, from soft to bright.
c1@VOLT: How far the three saws are out of tune.
c1@REED: The pitch of the modulator against the note.
c1@CHIP: The wave: thin pulse, square, triangle or saw.
c2@SWARM: How far the saws are out of tune.
c2@STRING: How fast the brightness dies.
c2@PULSE: Adds a second pulse, slightly out of tune.
c2@DIGIT: How coarse the wave is.
c2@PHASE: Adds the octave above.
c2@VOLT: The upper half turns one saw into a fifth.
c2@REED: How strongly the breath bends the tone.
c2@CHIP: How few bits it has.
c3@SWARM: How far each saw wanders.
c3@STRING: How hard the string is plucked.
c3@PULSE: Lets the width of the pulse move by itself.
c3@DIGIT: Mixes in a ringing overtone.
c3@PHASE: Adds a second, detuned wave.
c3@VOLT: How hard it is driven.
c3@REED: Adds a growl.
c3@CHIP: How much vibrato there is.
c4@SWARM: How much of the octave below is added.
c4@STRING: How much of the wooden body you hear.
c4@PULSE: How much of the octave below is added.
c4@DIGIT: Softens the top.
c4@PHASE: How much of the octave below is added.
c4@VOLT: Closes the filter.
c4@REED: Softens the top.
c4@CHIP: Notes jump up from an octave below.
lfo: What the LFO does: shake the pitch, shake the volume, or wander through the coloured knobs.
lamt: How strong the LFO is.
fx: The one effect it has room for.
f1@OFF: Does nothing until an Effect is chosen.
f1@SPRING: How big the spring reverb is.
f1@DELAY: The length of the delay.
f1@GRID: The size of the metal grid the sound rings in.
f1@PUNCH: How far the filter is open.
f1@PHONE: The tone of the telephone.
f1@NITRO: Where the filter rests.
f1@COW: How fast it wobbles.
f2@OFF: Does nothing until an Effect is chosen.
f2@SPRING: How bright the spring is.
f2@DELAY: How long the echoes go on.
f2@GRID: How long the grid rings.
f2@PUNCH: How hard it hits.
f2@PHONE: How bad the line is.
f2@NITRO: How far loud notes open the filter.
f2@COW: How deep it wobbles.
mix: How much of the effect you hear.
toy: What plays the notes: balls that bounce in a turning drum, a line of sixteen steps, or an arpeggio.
trate: How fast the toy plays.
spin: How fast the drum with the balls turns.
grav: How heavy the balls are.
bars: How long the tape loop is.
tape: The speed of the tape. Minus runs backwards, half is an octave down.
tlev: How loud the tape is.
## Petri | Patch a sound into IN with Mix at the middle. The culture grows new sounds out of what you play.
algo: What it does with your sound: small loops (MOSAIC, SEQ, GLIDE), clouds (HAZE, TUNNEL, STRUM), glitches (BLOCKS, INTERRUPT, ARP) or several delays (PATTERN, WARP).
vari: Four versions of the culture, with other pitches and speeds.
act: How much goes on. More starts more pieces, more often.
rep: How often and how long things repeat.
act@HAZE: How many grains there are.
rep@HAZE: How long the grains are and how far back they reach.
act@GLIDE: How long and how often the notes slide.
rep@TUNNEL: How many times a drone goes round before it takes in something new.
act@PATTERN: How many echoes there are.
act@WARP: How many echoes there are.
time: The length of the pieces, in notes of the beat.
shape: How each piece fades: swelling out, round, or swelling in.
hold: ON keeps what is there and plays on it for ever.
cut: How bright the result is.
mdep: How far the pitch and time of the result wander.
mrate: How fast they wander.
space: How much reverb is around the result.
room: The kind of space, from BRIGHT to AMBIENT.
## Dusk | Patch a sound into IN. The Wet side works on what you play now, and Hold loop catches the last moment and plays with it.
wmode: What the wet side is: a blurred reverb, a delay, or SLIP, which plays the last moment at another speed.
wtime@REVERB: How big the space is.
wtime@DELAY: How long the delay is.
wtime@SLIP: How long the piece is that is played again.
wmod@REVERB: How bright and how unsteady the space is.
wmod@DELAY: How many echoes there are.
wmod@SLIP: The speed and direction of the replay.
won: OFF silences the wet side.
wlev: How loud the wet side is.
clk: The speed of the machine's clock. Lower makes everything longer, deeper and rougher.
lmode: What Loop modify does to the loop: change its volume, its tape speed, or stretch it.
llen: How long the loop is.
lmod@ENV: The lower half fades the loop in and out, the upper half ducks it under your playing.
lmod@TAPE: The speed and direction of the loop.
lmod@STRETCH: How far the loop is stretched. All the way up it almost stands still.
llev: How loud the loop is.
lon: LOOP keeps repeating the last moment, LISTEN waits for a new one.
src: What the wet side works on: your playing, the loop, or both.
## Smudge | Patch the drums or the whole mix into IN. Choose two effects, and press SKIP-BACK to catch the last bars on a pad.
a: The first effect.
b: The second effect, which gets what the first one made.
a#@OFF: Does nothing until an effect is chosen.
a1@FILTER+DRV: Where the filter cuts.
a2@FILTER+DRV: How much the filter rings.
a3@FILTER+DRV: How hard it is driven.
a1@ISOLATOR: The lows. All the way down removes them.
a2@ISOLATOR: The middle. All the way down removes it.
a3@ISOLATOR: The highs. All the way down removes them.
a1@VINYL SIM: How hard it is squeezed, like a loud old record.
a2@VINYL SIM: How much the record crackles.
a3@VINYL SIM: How unevenly the record turns.
a1@LO-FI: How few bits are left.
a2@LO-FI: How far the sample rate is lowered.
a3@LO-FI: How warm and dull it is.
a1@CASSETTE: How old the tape is.
a2@CASSETTE: How much it wobbles.
a3@CASSETTE: How hot it was recorded.
a1@DJ LOOPER: How long the loop is.
a2@DJ LOOPER: The speed and direction of the loop.
a3@DJ LOOPER: The upper half catches a loop, the lower half lets go.
a1@SCATTER: How often a slice is swapped for an earlier one.
a2@SCATTER: How far back the slices come from.
a3@SCATTER: The upper part cuts the slices twice as short.
a1@DOWNER: How far the pitch dives.
a2@DOWNER: How often it dives.
a3@DOWNER: How dark it gets on the way down.
a1@TAPE ECHO: How long the echo is.
a2@TAPE ECHO: How many echoes there are.
a3@TAPE ECHO: How loud the echoes are.
a1@SYNC DELAY: How long the echo is, in notes of the beat.
a2@SYNC DELAY: How many echoes there are.
a3@SYNC DELAY: How loud the echoes are.
a1@SLICER: The rhythm it cuts the sound into.
a2@SLICER: How deep the cuts are.
a3@SLICER: Half, normal or double speed.
a1@CHORUS: How deep it is.
a2@CHORUS: How fast it moves.
a3@CHORUS: How loud it is.
a1@REVERB: How big the room is.
a2@REVERB: How bright the room is.
a3@REVERB: How loud the room is.
a1@RESONATOR: Which note it rings at, counted from Root.
a2@RESONATOR: How long it rings.
a3@RESONATOR: How loud the ringing is.
a1@COMPRESSOR: How hard it squeezes.
a2@COMPRESSOR: How much of the attack is let through.
a3@COMPRESSOR: How loud it comes out.
gate: OFF passes the sound on without the effects.
bars: How many bars SKIP-BACK catches.
inl: How loud the incoming sound is.
pads: How loud the loops on the pads are.
root: The note the RESONATOR is tuned to.
## Totentanz | Patch CLK in and OUT to the mixer. Choose a Groove, then how many dancers play. Click steps on the screen to write your own.
kt: The pitch of the kick.
kd: How long the kick lasts.
rum: How much low rumble rolls under the kick.
st: The pitch of the scrap metal.
sd: How long the metal rings.
riot: Adds stray hits and more dirt.
gain: How distorted the guitar is.
palm: How much the guitar strings are damped with the hand.
chord: How many strings are hit at once.
vow: The vowel of the growling voice.
grl: How rough the voice is.
size: How big the throat is.
pa: Distortion on everything, like a club system that is far too loud.
cab: Where the speakers stop, from dull to sharp.
conc: How much of the concrete room you hear.
duck: How far everything ducks under the kick.
short: Repeats the last eighth note while the power fails.
groove: The rhythm of all four parts. OWN keeps what you clicked in.
danc: How many parts play: kick, guitar, scrap, voice, in that order.
## VCO | The start of a sound from nothing: patch a sequencer into NOTE and OUT into a filter, then a VCA. FM and SYNC take a second oscillator.
> The wave as it leaves the oscillator, with the bend that its type gives it.
wave: From sine through triangle and saw to pulse. Everything between is a blend.
pw: How wide the pulse is. The middle is hollow, the ends are thin. PWM takes an LFO that moves it.
fm: How strongly the FM input bends the pitch at audio speed, in a way that stays in tune.
xfm: How strongly the EXP input bends the pitch. An LFO here is vibrato.
age: How old the circuit is: the pitch drifts and no two notes are alike.
sync: What a cable in SYNC does: restart the wave, restart it only sometimes, or turn it round.
color: The one thing that is special about the chosen type.
=Shark: Leans the wave from a triangle towards the rounded shark tooth.
=Ring: Mixes in a ring-modulated copy.
=Cross mod: Lets a hidden second oscillator bend this one.
=Poly mod: Lets a hidden second oscillator bend this one, the way the Prophet does.
=Slew: Rounds the edges of the wave.
=Auto PWM: Lets the pulse width move by itself.
=Slope: How slanted the tops of the square are.
=Vibrato: How much vibrato there is.
=Shape: Leans the wave from one side to the other.
=Timbre: How far the sine is folded.
=Detune: How far the seven saws are out of tune.
=Fault: How broken it is: it sags, sparks and slips.
## Wavetable | Patch a sequencer into NOTE and OUT into a filter. Drop an LFO on Position: scanning through the waves is the whole point.
> The whole table of waves lying behind each other, with the one you hear drawn bright.
table: The set of waves.
pos: Scans through the waves of the table.
amt: How strongly the chosen type changes the wave. For SPECTRUM, less takes the top harmonics away.
pm: How strongly the PM input bends the wave.
rm: How strongly the RM input multiplies it, for clangy tones.
pomod: How far the POS input moves the position at audio speed.
det: How far the unison copies are out of tune.
scan: Lets each unison copy read a different position.
modp: The pitch of the built-in modulation oscillator, which comes out of MOD.
=Bend: How far the wave is bent in time.
=Formant: Moves the tone up while the pitch stays.
=Sync: How often the wave restarts inside each cycle.
=Mirror: How far the wave is folded back on itself in time.
=Steps: How coarse the steps are.
=Index: How strongly the wave bends itself.
=Pinch: How far the edges are pulled in.
=Odd↔even: Removes the even or the odd harmonics.
=Smear: How far the phases are scrambled, which softens the wave.
## Additive | Patch a sequencer into NOTE. The sound is made of 32 sines: Center and Spread choose which of them you hear.
> The thirty-two partials as bars, from the lowest on the left to the highest.
center: Which partial is the loudest.
spread: How many partials around it sound too.
tilt: Dark to the left, bright to the right.
stretch: Pulls the partials away from their tuned places, towards clang.
comb: Takes out partials at regular distances.
drift: How much the partials rise and fall by themselves.
strum: How long the partials take to come in one after another.
rate: How fast the partials drift.
=Registration: Which drawbars are pulled out.
=Leakage: How much the neighbouring tone wheels are heard.
=Vowel: Which vowel it sings.
=Mouth: How wide the mouth is.
=Stiffness: How stiff the piano wire is.
=Climb: How fast it climbs, or falls to the left.
=Focus: Where the climb is loudest.
=Scatter: How far the notes of the cloud are apart.
## Operator | Patch a sequencer into NOTE. Index is brightness: patch an envelope into INDEX and each note opens and closes.
> On the left the circle the phase runs round, bent as the type bends it. On the right the wave that comes out.
idx: How strongly the modulator bends the tone. More is brighter.
fb: Lets an operator bend itself, from smooth to noisy.
warp: The extra bend that belongs to the chosen type.
ratio3: The pitch of the third operator against the note.
idx3: How strongly the third operator bends the others.
xpm: How strongly the PM input bends it.
lock: WHOLE keeps the ratios on whole numbers, so that it stays in tune.
=Peak: How high the resonance sits.
=Window: The shape each pulse fades with.
=Vertical: How far the corner of the bend is moved up.
=Horizontal: How far the corner of the bend is moved sideways.
=Formant 1: Where the first resonance is.
=Formant 2: Where the second resonance is.
=Shape: How quickly the pulses fade.
=Formant: Where the resonance is.
=Shift: Moves the resonance away from the note.
## StrangeOsc | Patch a sequencer into NOTE and go slowly. Pitch lock decides how well it behaves, KICK gives it a push.
> The state of the system that makes the sound: the string, the planets, the cells or the attractor.
order: From tame to wild, in the way that belongs to the chosen type.
bend: The second thing you can change about the chosen type.
speed: How fast it develops.
push: How strongly the PUSH input disturbs it.
lock: How firmly it is held to the note.
=Stiffness: How stiff the string is.
=Where struck: Where the string is struck.
=Mass: How heavy the third planet is.
=Eccentric: How far the orbits are from circles.
=Heat: How hot the weather is.
=Damping: How quickly it calms down.
=Fold: How strongly the spiral folds over.
=Tightness: How tightly the spiral is wound.
=Resistor: How close the circuit is to chaos.
=Diode: The curve of the diode in the circuit.
=Formula: Which line of code makes the sound.
=Number: The number in the formula.
=Roughness: How jagged the coast is.
=Ratio: How much smaller each detail is than the last.
=Stride: How far the corners of the wave can walk.
=Corners: How many corners the wave has.
=Rule: The rule by which cells live and die.
=Seed: Where the row of cells starts.
=Appetite: How much of its past it eats.
=Two times: The distance between the two delays.
## Noise | Patch OUT into a filter or a VCA. With a cable in GATE it plays as a sound of its own. RND is a random voltage and DUST random triggers.
> Snow, as bright as the noise is at that moment.
color: Dark to the left, bright to the right.
dens: How thick the noise is.
move: How much it changes by itself.
rate: How fast it changes, and how often RND picks a new value.
decay: How long a hit lasts when GATE plays it.
=Loop: How long the register's pattern is before it repeats, which gives it a pitch.
=Hum: How much the turntable hums.
=Gusts: How strong the gusts are.
=Drop size: How big the drops are.
=Whistle: How much whistling there is between the stations.
=Clumping: How much the bursts bunch together.
=Vowel: The vowel of the breath.
## Undertone | Patch a sequencer into NOTE. Each divider plays a lower note: 2 is an octave down, 3 an octave and a fifth, 4 two octaves.
> Four wheels, one for each divider. A wheel has as many teeth as its divider and turns that much slower.
d#: How far below the note tone {n} is.
tilt: Louder low tones to the left, louder high tones to the right.
shape: The one thing that is special about the chosen type.
fm: How strongly the FM input bends the pitch.
drift: How far the tones wander.
=Edge: From soft to sharp saws.
=Narrow: How narrow the pulses are.
=Width: How wide the squares are.
=Growl: How much the tones bend each other.
=Speed: How fast they take turns.
## Resonator | Patch NOTE and it is struck by itself, or patch drums into IN and it rings along. Decay and Damp are the hand on it.
> The struck thing itself, moving as its partials do, with the mallet over the place where it hits.
struct: The one thing that is special about the chosen body.
pos: Where it is struck. The middle is hollow, the edge is bright.
damp: How fast the brightness dies.
mallet: How hard the mallet is.
noise: How much it is rubbed or blown instead of struck.
in: How strongly the IN input sets it moving.
auto: NOTE strikes it with every note, GATE only with a trigger in STRIKE.
=Buzz: How much the string buzzes against the frets.
=Stiffness: How stiff the string is, which bends the overtones.
=Tuning: Which notes the other strings are tuned to.
=Open end: How open the end of the pipe is.
=Dive: How far the pitch falls after the hit.
=Cut: How the wood is cut, which tunes its overtones.
=Thickness: How thick the sheet is.
=Glue: How well the board is glued.
=Bend: How far the overtones are bent.
=Bow: How much it is bowed.
=Breath: How much it is blown.
=Snare: How much the snare wires rattle.
=Scrape: How much it is scraped.
=Air: How much air blows over it.
## LowPass | Patch an oscillator into IN, an envelope into CUT, and OUT into a VCA. SEND and RETURN put anything you like inside the feedback loop.
drive: How hard the sound goes into the filter. More is thicker.
chr: The one thing that is special about the chosen circuit.
slope: How steep it is, from a gentle 6 dB to a sharp 24.
ret: How much of the RETURN input goes back into the filter.
=Bass: Puts back the lows that resonance takes away.
=Accent: How hard the resonance is driven, for the acid scream.
=Scream: How soon the resonance breaks up.
=Saturate: How soft and full the four stages run.
=Lean: Leans the sound to one side inside the chip.
=LP–N–HP: Turns from low-pass through a notch to high-pass.
=Softness: How rounded the peaks are.
=Starve: Takes the current away from the diodes until it gets thin and rough.
=Brute: Feeds the output back into the input, which gets violent.
=Slew: How slowly the circuit can move, which blunts the edges.
=Buzz: How much of the misused chips' noise you hear.
=Lag: How lazily the lamp reacts.
=Melt: Lets the sound itself bend the cutoff.
## HighPass | Patch a sound into IN to take the bottom out. Patch the kick into DUCK and it makes room for the kick only while it plays.
drive: How hard the sound goes into the filter.
chr: The one thing that is special about the chosen circuit.
duck: How far a sound in DUCK lifts the cutoff.
throw: How far a gate in CUTGATE throws the cutoff up.
rel: How fast the cutoff comes back after a duck.
=Scream: How soon the resonance breaks up.
=Slope: From a gentle slope to a steep one.
=Presence: A lift just above the cutoff.
=Brilliance: Adds a singing band at the cutoff.
=HP–N: Turns from high-pass towards a notch.
=Brute: Feeds the output back into the input, which gets violent.
=Coil: How far the coil is driven, for a fuller sound.
=Bass lift: How much bass the lowest position adds.
=Edge: A ridge right at the edge of the cliff.
=Root: How loud the one bass note is that is left in.
## MultiFilter | Patch a sound into IN and choose a shape with Type. REST has everything the filter took away: patch it into something else.
wid: How far apart the two edges are.
split: Moves the left and right cutoff apart, so that a plain sound becomes stereo.
mode: Which of the fifteen shapes XPANDER uses.
=Stages: How many times the phase is turned.
=Scream: How rough the loop inside is.
=Fizz: How much fizz is added on top.
=Accent: How hard the resonance is driven.
=Edge: How sharp the filter's edge is.
=Apart: How far apart the two peaks are.
=Vowel: Which vowel it says.
=Spread: How far apart the moving notches are.
=Morph: Turns from low-pass through band-pass to high-pass.
## Comb | Patch noise or a sound into IN and a sequencer into NOTE. With Feedback up it rings at the note.
> What the comb lets through, on an even scale, so that the harmonics stand in line. The marks at the bottom are the multiples of the note.
fb: How long it rings. Left of centre turns the echo upside down, which sounds hollow.
damp: How fast the brightness dies.
chr: The one thing that is special about the chosen type.
rate: How fast the built-in movement is.
depth: How far the built-in movement goes.
=Second tap: How loud a second, shorter echo is.
=Pick: How sharp the plectrum is.
=Breath: How hard the pipe is blown.
=Through zero: Lets the two reels pass each other.
=Stages: How many holes it cuts, from four to twelve.
=Up–down: Whether it rises or falls for ever.
=Size: How big the small room is.
=Scatter: How uneven the eight echoes are.
=Interval: The distance between the two notes.
## FilterBank | Patch a rich sound into IN and draw the levels of the bands on the display. ODD and EVEN hard left and right make it stereo.
b#: How loud this band is. You can also draw all the bands on the display.
shift: Moves all the bands up or down, in semitones.
spr: Squeezes the bands together or pulls them apart.
q: How narrow the bands are.
scan: Moves one bright window across the bands.
focus: How narrow that window is. At zero you hear all the bands.
tilt: More lows to the left, more highs to the right.
motion: Lets the bands breathe one after another.
rate: How fast they breathe.
## VCA | Patch a sound into IN and an envelope into CV. Without an envelope, patch a sequencer into GATE and it makes a short one itself.
> An iris that is as open as the amplifier is, how open it has been in the last seconds, and the gain in decibels.
gain: How loud it can get.
open: How far it stays open without a voltage.
curve: From even to sudden: how the voltage is turned into loudness.
am: How strongly the AM input shakes the volume at audio speed.
duck: How far a sound in DUCK turns it down.
att: How fast it opens when GATE is used.
rel: How fast it closes when GATE is used.
trem: How deep the volume wobbles by itself.
rate: How fast the volume wobbles.
chr: The one thing that is special about the chosen circuit.
=Warmth: How much the transistors colour the sound.
=Leak: How much noise leaks through.
=Knee: How early the corners get soft.
=Material: From a short, wooden knock to a long ring like a bongo.
=Sag: How much loud notes pull the level down.
=Teeth: How much it crackles when it is quiet.
=Null: How wide the silent gap around zero is.
=Slowness: How long the swell takes.
=Threshold: Where it switches from shut to open.
=Knock: How hard the knock at the front is.
=Spread: How much later the middle and the highs open than the lows.
## Shaper | Patch a plain wave into IN and an envelope into FOLD. GRIT has only what was added.
> The curve the sound is bent through, and a sine wave before and after it.
fold: How far the wave is bent.
lean: Pushes the wave to one side, for even harmonics.
chr: The one thing that is special about the chosen curve.
follow: Lets loud notes be bent more than soft ones.
bias: How far the BIAS input moves the wave through the curve.
=Symmetry: How even the two halves of the wave are.
=Stages: How many times it is folded.
=Roundness: How rounded the corners of the folds are.
=Phase: Where on the sine the wave lands.
=Depth: How deep the hills are.
=Asymmetry: How differently the top and the bottom are clipped.
=Silicon: From soft germanium to hard silicon.
=Half–full: Keeps half of the wave, or turns the whole of it upwards.
=Harmonic: Which harmonic is added, from the 2nd to the 9th.
=Rate: How high the sample rate stays. Lower is rougher.
=Jitter: How uneven the moments are at which it samples.
=Rule: How the bits are swapped.
=Starve: How empty the battery is.
=Smooth: Softens the jump where the wave wraps round.
## RingMod | Patch one sound into IN and another into WITH. Without the second one its own oscillator is used, and NOTE keeps that in tune.
> Two circles for the two sounds, and lines for the tones that come out.
amt: How much of the ring you hear.
ratio: The pitch of the built-in oscillator against the note.
hz: Moves the built-in oscillator by a fixed number of hertz, for slow beating.
wave: The wave of the built-in oscillator.
chr: The one thing that is special about the chosen type.
fb: Sends the result back in, for harsher tones.
follow: Keeps the ring quiet while nothing plays.
=Leak: How much of the original leaks through.
=Drop: How much the diodes swallow of quiet sounds.
=Iron: How far the transformers are pushed.
=Edge: From sharp squares to rounded ones.
=Softness: How soft the change from one sound to the other is.
=Offset: Which of the two wins more easily.
=Folds: How often the sum is folded.
=Up–down: Whether the frequencies are moved up or down.
=Depth: How strongly one bends the other.
=Width: How long each sound's turn is.
=Rule: How the bits are combined: and, or, exclusive or, or multiplied.
## Dimension | Patch a mono sound into IN. Keep Mono below at 100 Hz or more, so that the bass stays in the middle.
> Seen from above: your head, and where the copies of the sound stand around it.
amt: How much width is added.
depth: How far the copies move.
low: Everything below this stays in the middle.
fb: Feeds the copies back in, which makes it stronger.
mode: Four settings, like the four buttons of the original, from subtle to strong.
hiss: How old it is: noise and dullness.
=Size: How far apart the echoes or walls are.
=Cents: How far the two sides are out of tune.
=Sloppiness: How badly timed the second take is.
=Late by: How much later one side is.
=Distance: How far the sound is from your head.
## Feedback | Patch a sound into IN, SEND into any effect, and that effect back into RETURN. The limiter keeps it safe above 100%.
> The loop of tape the sound runs round, with the time of one turn and how much is left after it. The line is the limiter.
amt: How much goes round again. Past 100% it grows until the limiter holds it.
time: How long one trip round the loop takes.
lo: Takes lows away on every trip, so that they do not build up.
hi: Takes highs away on every trip, so that it gets darker.
chr: The one thing that is special about the chosen loop.
limit: How loud the loop can get.
sync: Locks the loop to the tempo.
=Cross: Sends left to right and right to left.
=Wow: How much the tape wobbles.
=Lean: Leans the sound to one side, for warmer harmonics.
=Sharpness: How narrow the note is that the room howls at.
=Down–up: How far each trip is shifted, down or up an octave.
=Smear: How blurred the frozen sound is.
=Decay: How fast it loses bits.
=Fine: Tunes the loop.
## Envelope | Patch NOTE from the sequencer into NOTE, and ENV into the CV of a VCA or the CUT of a filter. END can start the next envelope.
d: How long it takes to fall from the top to the sustain level.
s: How high it stays while the note is held.
r: How long it takes to fall after the note ends.
shape: Bends the curves, from sudden to slow.
amt: How strong it is. Left of centre turns it upside down.
vel: How much stronger loud notes are than soft ones.
track: Makes high notes shorter, or longer to the left.
loop: ON starts again every time it ends.
chr: The one thing that is special about the chosen type.
=Punch: How long it stays at the top before it falls.
=Overshoot: How far it dips under the sustain level before it settles there.
=Delay: How long it waits before it starts.
=Hold at top: How long it stays at the top.
=Middle level: The height of the extra corner on the way down.
=Loop speed: How fast the held part repeats.
=Snap: How quickly the first part falls away.
=Lateness: How much of the movement comes at the end.
=Rubber: How high the ball bounces back.
=Steps: From many fine stairs to a few big ones.
=Nerves: How much it shakes.
=Repeats: How many times it is repeated.
## LFO | Drop OUT on any knob to make it move. RATE and DEPTH take cables too, so one LFO can move another.
> The movement it makes, or the thing that moves, with the point where it is now.
rate: How fast it goes, from one cycle in 100 seconds to 60 a second.
depth: How strong it is. Left of centre turns it upside down.
fade: How long it takes to come in after each note.
sync: Locks the speed to the song. FREE uses the Rate knob.
uni: Swings both ways, or only upwards from zero.
smooth: Rounds the corners.
shape: Changes the shape, in the way that belongs to the chosen type.
chr: The second thing you can change about the chosen type.
=Wave: From sine through triangle and saw to square.
=Width: How lopsided the wave is.
=Slant: From a rising to a falling ramp.
=Sine–tri: From round to pointed.
=Fader: Fades between the two waves.
=Pair: Which two waves are faded.
=Detail: How many small ripples there are.
=Lean: Leans it low or high.
=Glide: How smoothly it moves from step to step.
=Steps: How many levels there are.
=Axis: Which side of the weather you look at.
=Storm: How wild the weather is.
=Which: The first or the second pendulum.
=Push: How hard it was pushed.
=Second beat: How strong the second beat of the heart is.
=Skips: How often it skips a beat.
=Stretch: How much it speeds up.
=Bounces: How many swings there are in a cycle.
=Second: How loud the second wave is.
=Third: How loud the third wave is.
=Hold: How long the breath is held.
=Out: How long the breath out is.
=Order: The order of the speeds.
=Edge: How sharp the wobble is.
## StepMod | Draw the steps on the display and drop OUT on a cutoff. It runs with the song by itself.
rate: How long each step lasts.
amp: How strong it is. Left of centre turns it upside down.
glide: How far each step slides into the next.
morph: Fades from row A into row B.
uni: Swings both ways, or only upwards from zero.
chr: The one thing that is special about the chosen type.
=Accent: How much stronger the first of every four steps is.
=Bend: How far the curve of each step is bent.
=Roundness: How round the line is between the steps.
=Decay: How fast each step falls away.
=B offset: How much higher or lower row B sits.
=Stagger: How far it can stray at each step.
## SampleHold | Patch CLK from Pulse into CLK for a new random voltage on every step. Drop A on a cutoff, or set a Scale and patch A into VOCT for a random tune.
> The voltages it has caught, one for each clock.
rate: How fast it runs while nothing is patched into CLK.
chance: How likely it is to catch something new. Below 100% it sometimes keeps the old value.
range: How far the voltages reach.
len: How long the remembered loop is.
uni: Swings both ways, or only upwards from zero.
chr: The one thing that is special about the chosen type.
=Drooping: How fast the held voltage leaks away.
=Restless: How directly it moves to each new value.
=Spring: How much it wobbles before it settles.
=Length: How long the delay from one output to the next is.
=Forgets: How often it changes something in the loop.
=Leaning: Whether middle or extreme values are more likely.
=Weight: Which side the coin prefers.
=Stride: How big each step of the walk can be.
=Shuffle: How often an output catches a value out of turn.
## PitchCV | Patch a sequencer into NOTE and VOCT into the VOCT of your oscillators, instead of into their NOTE. Glide and vibrato then work on all of them together.
> The notes that come in and the pitch that goes out, with the glide and the vibrato between them.
glide: How long it takes to slide from note to note.
vib: How deep the vibrato is.
vrate: How fast the vibrato is.
vdel: How long a note is held before the vibrato comes in.
bend: How many semitones the BEND input can bend.
trans: Moves every note up or down, in semitones.
drift: How far the pitch wanders by itself.
chr: The one thing that is special about the chosen type.
=Settle: How the slide ends: creeping up to the note or landing on it.
=Ease: How gently the slide starts and ends.
=Rubber: How stretchy the slide is.
=White keys: Whether it slides over all the keys or only the white ones.
=Bounce: How far it swings past the note.
=How drunk: How far off the notes are.
=From: How far above or below each note starts.
=Weight: How heavy the finger on the ribbon is.
## Vector | Patch four sounds into A, B, C and D and drag the dot between them. X and Y take LFOs.
x: Where the dot is from left to right.
y: Where the dot is from bottom to top.
orbit: How far the dot moves by itself.
rate: How fast the dot moves.
focus: How sharply the nearest sound is favoured.
chr: The one thing that is special about the chosen type.
=Path: The path the dot takes when it moves by itself.
=Overlap: How far neighbouring sounds overlap.
=Click: How soft the change is. All the way down it clicks.
=Split: The frequency where the sounds are swapped.
=Distance: How far each sound wanders.
=Patience: How much louder another sound has to be before it takes over.
=Ring: How much of the two sounds multiplied is added.
## CDJ | Drop music files on a deck, press play, and SYNC to match the tempo. OUT is the mix of both decks.
pitchA: Speeds deck A up or slows it down, within the range of Pitch rng.
pitchB: Speeds deck B up or slows it down, within the range of Pitch rng.
keyA: Moves deck A to another key, in semitones, without changing the speed.
keyB: Moves deck B to another key, in semitones, without changing the speed.
trimA: The volume of deck A before the EQ, to match the two tracks.
trimB: The volume of deck B before the EQ, to match the two tracks.
hiA: The highs of deck A. All the way down removes them.
hiB: The highs of deck B. All the way down removes them.
midA: The middle of deck A. All the way down removes it.
midB: The middle of deck B. All the way down removes it.
lowA: The lows of deck A. Swap the basses of two tracks here to mix them cleanly.
lowB: The lows of deck B. Swap the basses of two tracks here to mix them cleanly.
filtA: One filter for deck A: left takes the highs away, right the lows, the middle does nothing.
filtB: One filter for deck B: left takes the highs away, right the lows, the middle does nothing.
volA: The volume fader of deck A.
volB: The volume fader of deck B.
fxA: The effect on deck A.
fxB: The effect on deck B.
fxbA: How long the effect of deck A is, in beats.
fxbB: How long the effect of deck B is, in beats.
fxwA: How much of the effect you hear on deck A.
fxwB: How much of the effect you hear on deck B.
loopbA: How many beats the loop button of deck A catches.
loopbB: How many beats the loop button of deck B catches.
spdA: Drags the record: the middle is normal, left slows it down, stops it and then runs it backwards, right speeds it up.
spdB: Drags the record: the middle is normal, left slows it down, stops it and then runs it backwards, right speeds it up.
sprA: How far the Speed knob of deck A can go.
sprB: How far the Speed knob of deck B can go.
srateA: Lowers the sample rate of deck A for a grainy sound.
srateB: Lowers the sample rate of deck B for a grainy sound.
xf: Fades from deck A on the left to deck B on the right.
curve: How the crossfader fades: smooth, for mixing, or a hard cut for scratching.
master: The volume of both decks together.
tame: Holds loud tracks down, so that the mix does not overload.
range: How far the Pitch faders reach.
clock: What SYNC follows: the other deck or the rack. LEAD lets the rack follow the track.
recb: How many bars of the rack REC catches onto a deck.
cuemix: What the headphone output has: only the cue, or the mix as well.
## Duet | Press Connect interface and play your guitar or synth, or patch a CDJ deck into IN. The AI hears your tempo, key and chords and plays along.
> What it hears: the tempo, the key, the chord and how hard you play.
src: Where the sound comes from: your audio interface, a cable, or both.
chan: Which input of the interface is used.
gain: Turns the input up. Set it so that the meter moves well without staying at the top.
sens: How soft a stroke may be and still count.
kind: What it should expect to hear. AUTO works it out.
feel: Use HALF or DOUBLE if it hears your tempo twice as fast or half as fast.
thru: How much of your own sound is passed on to THRU.
sync: ON lets your playing set the tempo of the rack.
fkey: ON lets the AI follow the key you play in.
chords: ON lets the AI follow your chords.
groove: ON lets the AI follow your rhythm.
dyn: ON lets the AI get louder and softer with you.
space: ON lets the AI leave gaps while you play and fill in when you stop.
start: Whether the rack waits for you: for your first note, or until it is sure of your tempo.
## Tape | Plays the audio tracks of the timeline. Patch OUT into a mixer channel.
l#: How loud timeline track {n} is.
## Keys | Patch NOTE into a voice and play it from a MIDI keyboard or the letter keys of your computer.
bendr: How far the pitch wheel bends.
glide: How slowly the PITCH output slides from note to note.
## dials | The dials on the screens of Fathom and Brick, by the name of the setting
note: Transposes the whole track by steps of the scale.
oct: Moves the whole track by octaves.
len: How long the notes of this track are, against their written length.
prob: The chance that each step of this track plays.
arp: Breaks chords up into single notes: as written, upwards, downwards, or there and back.
aspd: How fast the arpeggio runs.
arng: How many octaves the arpeggio covers.
vel: How hard new steps are played.
STEP.d: The note of this step, as a step of the scale.
STEP.ch: Plays a chord on this step instead of one note.
STEP.v: How hard this step is played.
STEP.l: How many steps this note lasts.
STEP.c: When this step plays. 50% is a coin toss, 1:2 is the first of every two rounds, 1ST only the first round, PRE only if the step with a condition before it played, FILL only while FILL is held.
STEP.r: Repeats the step this many times, for rolls.
STEP.mt: Moves this step a little earlier or later than the grid.
STEP.x: CLEAR takes all the locked settings off this step.
algo: How the four FM operators are connected: who bends whom, and which ones you hear.
rc: The pitch of operator C against the note. C is one you usually hear.
ra: The pitch of operator A, which bends the others.
rb: The pitches of the two B operators.
harm: Adds harmonics to the operators themselves. Left changes one kind, right the other.
dtun: Pulls the operators slightly out of tune, for a slow shimmer.
fdbk: Lets an operator bend itself, from a clean sine to a rough saw.
mix: Fades between the two outputs of the algorithm.
aa: How slowly operator A comes in.
ad: How fast operator A falls.
ae: The level operator A falls to.
al: How strongly operator A bends the sound. This is the main brightness control.
ba: How slowly the B operators come in.
bd: How fast the B operators fall.
be: The level the B operators fall to.
bl: How strongly the B operators bend the sound.
tune: The pitch of the drum or the sample.
swt: How fast the pitch falls after the hit.
swd: How far the pitch falls after the hit. A lot makes a kick.
fold: Folds the body of the drum, which adds harmonics.
nlev: How much noise is in the drum. A lot makes a snare or a hat.
ndec: How long the noise lasts.
ncol: How dark or bright the noise is.
tick: How loud the click at the very start is.
shape: The wave of the saws in the swarm.
swrm: How loud the detuned saws are next to the main one.
sdet: How far the saws are out of tune.
swid: How far the saws are spread left and right.
ssub: How much of the octave below is added.
snoi: How much noise is added.
anim: How much the swarm moves by itself.
sync: Adds a hard, biting edge.
fa: How slowly the filter opens.
fd: How fast the filter falls back.
fs: Where the filter stays while the note is held.
fr: How fast the filter closes after the note.
freq: The cutoff of the filter.
reso: How strongly the filter rings at its cutoff.
type: The kind of filter: low-pass, band-pass, high-pass, or an EQ bump on Brick.
fenv: How far the envelope moves the filter. Left of centre moves it down.
atk: How slowly the sound comes in.
dec: How fast the sound falls.
sus: How loud the sound stays while the note is held.
rel: How long the sound rings after the note.
hold: How long the sound stays at full strength before it falls.
drv: How far the track is distorted.
base: Takes the lows out of this track, to make room for the bass.
pan: Places the track between left and right.
vol: How loud this track is.
spd#: How fast this LFO goes, in bars and notes.
fad#: How long this LFO takes to come in after each note.
dst#: What the LFO moves.
wav#: The shape of the LFO.
phs#: Where in its cycle the LFO starts.
mod#: FREE runs on, TRIG starts again with every note, HOLD keeps one value for each note, ONE runs only once.
dep#: How far the LFO moves its target.
key#: Rounds the LFO off, so that jumps turn into slides.
spd: How fast the LFO goes, in bars and notes.
fade: How long the LFO takes to come in after each note.
dst: What the LFO moves.
wav: The shape of the LFO.
phs: Where in its cycle the LFO starts.
mod: FREE runs on, TRIG starts again with every hit, HOLD keeps one value for each hit.
dep: How far the LFO moves its target.
chk: Tracks with the same number cut each other off, like an open and a closed hat.
mach: The way this track makes its sound: TONE is FM, DRUM an FM drum, SWARM a stack of saws.
scho: How much of this track goes into the chorus.
sdel: How much of this track goes into the delay.
srev: How much of this track goes into the reverb.
bitr: Takes bits away, for a crunchy sound.
srr: Lowers the sample rate, for a grainy sound.
port: Slides the pitch from note to note.
mono: POLY plays several notes at once, MONO one at a time.
play: Forwards or backwards.
samp: Which recording this track plays.
strt: Where in the recording it starts.
slen: How much of the recording is played.
slic: Which of the sixteen slices of the break is played.
kit: The set of recordings this track takes its sound from. ALL follows the Kit knob.
`;
  const KINDS = {};
  let K = null;
  for (const line of TEXT.split('\n')) {
    if (!line) continue;
    if (line.startsWith('## ')) { const [name, use = ''] = line.slice(3).split(' | '); K = KINDS[name] = { use, screen: '', k: {} }; } else if (line.startsWith('> ')) K.screen = line.slice(2);
    else { const i = line.indexOf(': '); K.k[(line[0] === '=' ? line.slice(0, i).toLowerCase() : line.slice(0, i))] = line.slice(i + 2); }
  }
  const ALL = KINDS['*'].k, hash = s => s.replace(/\d+/g, '#');
  // the words for one knob, as it is labelled and set at this moment
  function knob(kind, p, value) {
    const k = KINDS[kind]?.k || {}, label = String(p.label).toLowerCase(), key = p.key, n = (/\d+/.exec(p.label) || /\d+/.exec(key) || [''])[0], f = FOLLOWS[kind]?.[key];
    let t = null;
    if (f && value) { const v = '@' + value(f), a = /^b\d$/.test(key) && kind === 'Smudge' ? 'a' + key[1] : key; t = k[a + v] || k[hash(a) + v]; }
    t = t || k['=' + label] || k[key] || k[hash(key)] || ALL[label] || ALL[hash(label)];
    return t ? t.replace(/\{n\}/g, n) : '';
  }
  // a dial on the screen of Fathom or Brick
  const dial = (page, k) => { const d = KINDS.dials.k; return (/^STEP/.test(page) && d['STEP.' + k]) || d[k] || d[hash(k)] || ''; };
  return { KINDS, knob, dial };
})();
