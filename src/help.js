// help.js: the Help panel at the foot of the left side. While it is open it explains whatever the pointer is on: what a
// module is and how to use it, what a knob, switch, jack or display does and how it stands now, what a button is for.
// The words about modules are in helpwords.js. The words about everything around the rack are in the table UI below.
// Folded, it costs nothing: the listeners look at one flag and stop.
'use strict';
const Help = (() => {
  const E = Engine, h = UI.h, box = Dock.body('help'), page = h('div', 'hpage'), W = HelpWords;
  const S = { at: null }; // what is being explained

  // ---------- everything that is not a module ----------
  // [selector, name, kind, words]. The first one that fits wins, looked up from the thing under the pointer outwards
  const UI_ = [
    // on a module
    ['.modfold', 'Fold', 'Button', 'Folds the module down to its name and its jacks, to save room. Press again to open it. The sound goes on.'],
    ['.modlock', 'LOCK', 'Button', 'Locks every knob on this module, so that the AI leaves the whole sound alone. To lock one knob, right-click it. You can still turn everything yourself.'],
    ['.modx', 'Remove', 'Button', 'Takes the module and its cables out of the rack. Undo brings it back.'],
    ['.modedit', 'Edit', 'Button', 'Opens a large editor for the pattern under the rack: a piano roll for notes, or a grid for drums.'],
    ['.desktab', 'Levels, EQ, Shape and Routing', 'Buttons', 'Show different knobs for the same eight channels. Levels has volume, effects send and pan. EQ has the three bands. Shape has the low cut, the compressor and the trim. Routing has the AUX send and the groups.'],
    ['.modb', 'Presets', 'Button', 'Opens the presets of this module: ready-made settings to start from, and your own, which you can save there.'],
    ['.vstep', 'Next or previous type', 'Button', 'Steps to the next or the previous machine in the type list.'],
    ['.patrow .song, .pb.song', 'SONG', 'Button', 'Song mode. Instead of repeating one pattern, it plays the chain of patterns written below, each as often as it says.'],
    ['.pb.lane', 'Lane', 'Button', 'Chooses what you change when you drag a step: its PITCH, how likely it is to play (PROB), or how often it repeats (RATCH).'],
    ['.sc.add', 'Add to the song', 'Button', 'Puts the pattern that is selected at the end of the song.'],
    ['.sc', 'Part of the song', 'Button', 'One pattern of the chain and how often it plays. Click for more repeats, Shift-click for another pattern, Alt-click to take it out.'],
    ['.steps', 'Steps', 'Editor', 'The sixteen steps of the melody. Click one to switch it on or off. Drag it up or down to change what the lane button says: pitch, chance or repeats. Alt-click makes an accent, Shift-click slides into the next note.'],
    ['.rl', 'Drum name', 'Button', 'The drum this row plays. Click it to silence the row, click again to bring it back.'],
    ['.dc', 'Step', 'Button', 'One 16th note of the pattern. Click for a hit, again for an accent, again for nothing.'],
    ['.pstep', 'Curve step', 'Editor', 'One step of the lane. Click for the next shape, Shift-click for the one before, and drag up or down for how strong it is.'],
    ['.perfsel', 'Lane presets', 'Menu', 'Fills this lane with a ready-made movement: a pump, a wobble, a rise, stairs and so on. Change the steps afterwards.'],
    ['.scrawl-in', 'Rhythm line', 'Text field', 'Type a rhythm: x is a hit, X an accent, o a soft hit, ? maybe, r two quick hits, a dot or a dash is a rest. e(5,16) spreads 5 hits over 16 steps. A word in quotes becomes a rhythm: vowels hit, capitals accent. Lines of different length drift against each other.'],
    ['.bounce-rec', 'REC', 'Button', 'Records this track from the next bar line for the number of bars set by Bars, and then loops it.'],
    ['.bounce-clr', 'Clear', 'Button', 'Empties this track.'],
    ['.msn', 'Channel name', 'Label', 'What is patched into this channel.'],
    ['.duet-btn', 'Connect interface', 'Button', 'Asks the browser for your audio input and starts listening to it. Nothing is recorded or sent anywhere.'],
    ['.duet-dev', 'Audio input', 'Menu', 'Which audio input of your computer to listen to.'],
    ['.cdjsel', 'Track list', 'Menu', 'Loads a track from your library onto this deck.'],
    ['.gbkey', 'Step key', 'Button', 'One of the sixteen steps you are looking at. Click to place or remove a note. With EDIT on, a click selects the step instead, and the dials then change only that step. A bright key has settings of its own.'],
    ['.mod[data-mod="clock"] .led', 'Light', 'Light', 'Blinks on every beat while the clock runs.'],
    ['.mod[data-mod="clock"] .lcd', 'Tempo', 'Display', 'The speed of the rack in beats per minute. Change it with the Tempo knob, or with Tap at the top.'],
    ['.mod[data-mod="clock"] .btn', 'Run', 'Button', 'Starts and stops the clock. While it stands still, sequencers and drum machines wait, but drones and echoes go on.'],
    ['.ledcell, .led', 'Light', 'Light', 'Lights up when this module receives or sends something: a note, a trigger or a signal.'],
    ['.lcd', 'Display', 'Display', 'Tells you in words or numbers how the module is set, or what it is doing.'],
    ['.pb', 'Pattern', 'Button', 'There are eight patterns, A to H, and each remembers its own steps. Click one to play it and edit it. While the clock runs, the change waits for the end of the pattern or the bar.'],
    // the row at the top of the case
    ['#run, #run2', 'Perform', 'Button', 'Sends what you typed to the AI. It chooses the modules, patches them, writes the music and plays it, and you can watch every move. Ctrl+Enter in the text field does the same.'],
    ['#stop, #stop2', 'Stop AI', 'Button', 'The AI takes its hands off. The music goes on, and everything stays the way it is.'],
    ['#task, #task2', 'Action', 'Text field', 'Say what you want to hear in your own words: instruments, artists, albums, a tempo, a length, a mood. The field at the top of the case and the one in the Action panel are the same.'],
    ['#thought', 'What the AI is doing', 'Display', 'The AI’s present state and thoughts, in two lines. Click to read all of it.'],
    ['#power, #power2', 'Power on', 'Button', 'Starts and stops the sound of the whole rack. Browsers only play sound after you have pressed something, so this comes first.'],
    ['#bpmread, #runled', 'Tempo', 'Display', 'The speed of the rack, with a light that shows whether the clock is running.'],
    ['#tapbpm', 'Tap', 'Button', 'Press it four times or more in time with something, and the rack takes that tempo.'],
    ['#loadmeter', 'CPU meter', 'Button', 'How hard the computer is working. In the red, sounds may crackle: remove a heavy module, or record it with Bounce and take the original out. Click it to see which module is the heaviest.'],
    ['#undo', 'Undo', 'Button', 'Takes back the last change to the rack, yours or the AI’s: knobs, cables, modules, patterns. Ctrl+Z does the same.'],
    ['#redo', 'Redo', 'Button', 'Brings back what you have just undone. Ctrl+Y does the same.'],
    ['#rec', 'Record', 'Button', 'Opens the Record panel, where you can record the music to a WAV file.'],
    ['.ltab', 'Layer A and Layer B', 'Buttons', 'There are two whole racks, one behind the other. Click to look at the other one. Both can play at once, and the A–B slider fades between them.'],
    ['.lmeters', 'Layer meters', 'Display', 'How loud Layer A and Layer B are.'],
    ['.xfade, #xfade', 'A–B crossfader', 'Slider', 'Fades from Layer A on the left to Layer B on the right, like a DJ mixer. A layer that is faded out all the way goes to sleep and costs no CPU.'],
    ['#splitab', 'Split A | B', 'Button', 'Shows both layers side by side, or goes back to one.'],
    ['#dupab', 'Copy A → B', 'Button', 'Copies the whole rack of Layer A into Layer B. Change the copy and fade between the two.'],
    // rack and foot
    ['.blank, #addfind', 'Add module', 'Button', 'Opens the list of all modules with a search field, on the right. The / key does the same.'],
    ['.rmap', 'Map of the rack', 'Display', 'The whole rack in small, with a frame around what you see. Drag in it to move about.'],
    ['.zlab', 'Zoom', 'Button', 'How large the rack is drawn. Click to go back to full size.'],
    ['#cpu', 'Size of the patch', 'Display', 'How many modules and cables there are.'],
    ['#lnote', 'The other layer', 'Display', 'What the layer that you do not see is doing.'],
    ['#cabview', 'Cables', 'Button', 'Makes the cables fainter, or hides them, so that you can reach what is behind them. They stay plugged in.'],
    ['#handcam', 'Hand 2', 'Display', 'A second view that follows the AI’s other hand.'],
    ['.choice', 'A choice', 'Dialog', 'The AI asks which way to go. Listen to the previews and pick one. It plays on while you think, and picks for itself if you leave it.'],
    ['.songsec', 'Part of the song', 'Button', 'One section of the song the AI is playing: its name, how long it is and how much energy it has. Click it to change it, drag it to another place.'],
    ['#songbar', 'Song map', 'Display', 'The whole song from left to right, with the part that is playing marked.'],
    ['#tutorbubble', 'Tutor', 'Dialog', 'The AI explains the step it is doing right now.'],
    // the timeline
    ['#tl-rec', 'Record actions', 'Button', 'Records everything that you and the AI do, every knob, cable and pattern, as events on the timeline. It records actions, not sound. The R key does the same.'],
    ['#tl-play', 'Play', 'Button', 'Plays the timeline back: the recorded actions happen again. The space bar does the same.'],
    ['#tl-stop', 'Stop', 'Button', 'Stops the timeline. Press again to go back to the start.'],
    ['#tl-loop', 'Loop', 'Button', 'Repeats one part of the timeline. Shift-drag in the ruler to choose which.'],
    ['#tl-snap', 'Snap', 'Button', 'Moves what you drag onto the nearest 16th note.'],
    ['#tl-follow', 'Follow', 'Button', 'Lets the view scroll along with the music.'],
    ['#tl-time', 'Position', 'Display', 'Where the timeline is: bar, beat and step, then minutes and seconds.'],
    ['#tl-addact', 'Add an action', 'Button', 'Puts a new action, such as a knob movement, where the playhead is.'],
    ['#tl-clear', 'Clear', 'Button', 'Deletes the whole recording and all the audio clips.'],
    ['#tl-fold', 'Show or hide', 'Button', 'Folds the timeline away or opens it.'],
    ['#tl-ruler', 'Ruler', 'Editor', 'The bars of the timeline. Click to jump there, Shift-drag to mark a part to loop.'],
    ['.tl-head', 'Track', 'Label', 'The name of a track: one for each module whose actions were recorded, and four for audio. Drop audio files on an audio track.'],
    ['#tl-cv', 'Tracks', 'Editor', 'The recorded actions and audio clips. Drag them to move them, and double-click an empty place to add one. Lines show how a knob moved.'],
    ['#tl', 'Timeline', 'Panel', 'Records what you and the AI do and plays it back, so that a performance can be edited like a song.'],
    ['.pianoroll', 'Pattern editor', 'Editor', 'A large view of the pattern. Drag to draw or rub out notes. The rows below hold how hard, how likely and how often each step plays. Hold Shift on a drum grid for accents. Escape closes it.'],
    // the left side
    ['#nextstep', 'Next step', 'Text field', 'Describe one change to the patch that is playing, such as “add a slow LFO to the cutoff”. Only that is changed. Enter sends it.'],
    ['#nextgo', 'Do it', 'Button', 'Lets the AI make the one change you described. Nothing is wiped.'],
    ['#morelike', 'More like this', 'Button', 'Tells the AI that this passage is good. It remembers the sounds and moves for this kind of music.'],
    ['#lesslike', 'Less like this', 'Button', 'Tells the AI that this passage is not good. It steers away from it.'],
    ['#ideas', 'Give me ideas', 'Button', 'The AI offers two or three ways to go on, each with a preview of four bars. You choose.'],
    ['#abtest', 'A or B', 'Button', 'The AI makes a second version of what is playing. Listen to both and say which is better.'],
    ['#fours', 'Trade fours', 'Button', 'You play four bars, on a MIDI or the computer keyboard, and the AI answers with four of its own.'],
    ['#likeai', 'Good move', 'Button', 'Tells the AI that its last move was good, so that it makes moves like it more often.'],
    ['#undoai', 'Undo AI move', 'Button', 'Takes the AI’s last move back. It also learns that you did not like it.'],
    ['label:has(#askfirst)', 'Ask first', 'Tick box', 'Before a big change, the AI shows you two or three directions and waits for your choice, while the music goes on.'],
    ['#taste', 'Your taste', 'Display', 'What the AI has learned so far about what you like.'],
    ['#persona, [for=persona]', 'Personality', 'Text field', 'Who the AI is while it plays. A few words on the music it loves change its choices.'],
    ['#personachips .chip', 'Ready-made personality', 'Button', 'Puts this personality into the field above.'],
    ['#brain', 'Brain', 'Menu', 'Claude reads what you typed and does it. The built-in brain needs no connection, but only knows genres.'],
    ['#form', 'Song form', 'Menu', 'Automatic writes a song with verses, choruses and breaks. Without a form, the AI keeps one groove going and slowly changes it.'],
    ['#variety', 'Variety', 'Menu', 'How far each song strays from what is usual in its genre. It also keeps away from your last few songs.'],
    ['#layermode', 'Layers', 'Menu', 'Whether the AI may only use Layer A, or both layers for fuller and more varied songs.'],
    ['label:has(#automix)', 'Auto-mix', 'Tick box', 'The AI watches the levels and keeps the parts out of each other’s way while it plays.'],
    ['#mixnow', 'Mix now', 'Button', 'Balances the mixer once, right now: levels, EQ and the places in the stereo picture.'],
    ['label:has(#twohands)', 'Two hands', 'Tick box', 'Lets the AI work in two places at once.'],
    ['label:has(#fast)', 'Quick moves', 'Tick box', 'The AI’s hands move much faster. You see less of what they do.'],
    ['#follow', 'View', 'Menu', 'What the rack does while the AI works: follow one of its hands, show both, or stay where you put it.'],
    ['label:has(#tutor)', 'Tutor Mode', 'Tick box', 'The AI slows down and explains every step in a bubble beside its hand. A good way to learn how patches are built.'],
    ['#tutorpace', 'Reading pace', 'Menu', 'How long each explanation stays up.'],
    ['#tutorskip', 'Skip to next step', 'Button', 'Hurries the hand on to its next step. The N key does the same.'],
    ['#libdrop', 'Drop MP3s here', 'Drop field', 'Drop music here, or click to choose files. The AI listens to each one, measures its tempo, key, groove and sound, and uses that when it plays. The recordings themselves are not kept.'],
    ['#libtag', 'File under', 'Text field', 'An optional genre or name for the recordings you add, so that you can ask for it later.'],
    ['#libfind', 'Search the library', 'Text field', 'Finds an artist, an album or a song among the music the AI knows.'],
    ['.libgo', 'A record in the library', 'Button', 'A record that the AI has listened to, with the tempos of its songs. Click to ask for a song like it.'],
    ['#libsave', 'Save my additions', 'Button', 'Saves what the AI learned from your recordings as a file. Drop that file into the library in another browser to load it there.'],
    ['label:has(#criton)', 'Listen back', 'Tick box', 'The AI records a short piece of the mix now and then, judges what works and what clashes, and corrects it.'],
    ['#critevery', 'How often', 'Menu', 'How long the AI waits between two rounds of listening back.'],
    ['#critnow', 'Listen now', 'Button', 'Records and judges a short piece of the mix right away.'],
    ['#critimg', 'Picture of the last clip', 'Display', 'The last piece the AI listened to: time from left to right, lows at the bottom, loud parts bright.'],
    ['#critclip', 'The last clip', 'Player', 'Plays the piece that the AI judged.'],
    // the right side
    ['.bsearch', 'Search', 'Text field', 'Finds modules by name, by sound (“reverb”, “bass”) or by the machine they are modelled on (“moog”, “tr-909”). Enter adds the one that is marked.'],
    ['.bclear', 'Clear the search', 'Button', 'Empties the search field and shows all the modules again.'],
    ['.bcat', 'Category', 'Button', 'Shows only the modules of this kind. The number says how many there are.'],
    ['.pname', 'Preset', 'Button', 'Sets the knobs of this module to a ready-made sound. Undo brings the old one back.'],
    ['.pop-patches .code', 'Patch code', 'Text field', 'The whole patch as text. Copy it to share it, or paste one here and press Open code.'],
    ['.scbig', 'Scene', 'Button', 'A snapshot of the whole rack. Click an empty one to store how everything stands now, click a full one to go back to it. Shift and a number from 1 to 8 does the same.'],
    ['.pk', 'Key', 'Button', 'Plays this note on the voice chosen above. You can also play with the letter keys of your computer.'],
    ['#resetpatch', 'Starter patch', 'Button', 'Loads the patch the app starts with: two sequencers, a drum machine, some voices and a mixer.'],
    ['#clearpatch', 'Clear cables', 'Button', 'Pulls out every cable. The modules and their settings stay.'],
    ['#freezeall', 'Freeze all', 'Button', 'Holds the moment: Grains freezes, Cipher holds its vowel, Glacier and Spools stop recording. Press again to let go.'],
    ['#resetknobs', 'Reset all', 'Button', 'Wipes the rack: stops the AI, takes out the modules you added, and clears every pattern, cable and Layer B. Undo brings it back.'],
    ['.dbtn', 'Hide', 'Button', 'Folds this whole side away to a strip of names, so that the rack has more room. Click a name to open it again.'],
    ['.chip', 'Suggestion', 'Button', 'Puts these words into the field for you. You can change them before you send them.']
  ];
  // the panels at the sides, by their data-panel name
  const PANELS = {
    ask: 'Type what you want to hear and press Perform. The AI builds the patch, writes the music and plays it.', next: 'One change to the patch that is playing. The rest stays as it is.',
    duo: 'Ways to work with the AI while it plays: say what you like, ask for ideas, compare two versions, or play along in turns.', performer: 'Who the AI is and how free it may be: its personality, its brain, the form of its songs and the layers it may use.',
    hands: 'How the AI’s hands move, what the view follows, and Tutor Mode, in which every step is explained.', library: 'The music the AI has listened to. Drop your own recordings here and it learns from them.',
    critic: 'The AI records itself, judges the result and corrects what does not work.', ears: 'What the AI measures in the sound right now: tempo, key, loudness, and how the parts share the range from low to high.',
    skills: 'Knob values that the AI has found to work, by genre. It uses them as a starting point next time.', log: 'Everything the AI has done and why, newest first.',
    module: 'All the settings of the module you touched last, as a list, with its presets and the cables that move its knobs.', add: 'All the modules, with a search field. Click one to read about it, and Add to put it in the rack.',
    patches: 'Save the whole rack under a name, open it again, or share it as text or a file. Ctrl+S saves quickly.', scenes: 'Eight snapshots of the rack that you can jump or glide between while the music plays.',
    keys: 'Play a voice yourself, from a MIDI keyboard, the letter keys of your computer or the keys on the screen, and record what you play into a sequencer.', rec: 'Records what you hear to a WAV file: the whole mix, or each mixer channel in a file of its own.',
    rack: 'Actions for the whole rack: start again, clear the cables, freeze or wipe everything.', help: ''
  };
  const JT = { audio: ['Audio', 'It carries sound.'], cv: ['Control voltage', 'It carries a voltage that moves things, not a sound.'], ev: ['Gate or notes', 'It carries timing: when something starts, and often which note.'] };
  const CAN = { audio: 'Drag from here to the IN of a filter, an effect or the mixer.', cv: 'Drag from here onto any knob to make it move, or into a CV input.', ev: 'Drag from here to a NOTE, TRIG or CLK input, or onto a switch to flip it.' };

  // ---------- pages ----------
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const dot = s => !s ? '' : /[.!?”)]$/.test(s) ? s : s + '.', cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  let live = null; // refreshes the value on the page while you turn the knob
  function show(key, title, kind, parts) {
    if (S.at === key) return false; S.at = key; live = null; page.innerHTML = ''; const hd = el('div', 'hhead'); hd.append(el('h3', '', title), el('span', 'hkind', kind)); page.append(hd);
    for (const p of parts.flat()) if (p) page.append(typeof p === 'string' ? el('p', '', p) : p); page.parentElement.scrollTop = 0; return true;
  }
  const how = t => el('p', 'hhow', t), head = t => el('h4', '', t), list = rows => { const d = el('dl', 'hlist'); for (const [a, b] of rows) d.append(el('dt', '', a), el('dd', '', b)); return d; };
  const name = m => m.title || m.name, choice = m => k => m.params[k]?.choice, kindOf = m => m.kind;
  const atEnd = (p, n) => { const o = Object.create(p); o.n = n; o.mv = 0; o.gates = null; return o.display(); };
  const unused = (m, p) => !!(m.types && Variants.at(m).off?.includes(p.key));
  const say = (m, p) => W.knob(kindOf(m), p, choice(m));
  const spots = p => { const s = p.steps.map(String); return s.length > 12 && s.every(x => /^[÷+-]?\d+$/.test(x)) ? `${s[0]} to ${s.at(-1)}` : s.join(', '); };

  const nowIs = x => { const e = el('p', 'hnow', 'Now '); e.append(el('b', '', x)); return e; };
  function knob(m, p, L) {
    const sw = p.isSwitch, type = m.types && p.key === 'type', kind = type ? 'Drop-down' : sw ? 'Switch' : p.steps ? 'Stepped knob' : 'Knob', now = el('p', 'hnow'), v = el('b'); now.append('Now ', v);
    if (!p.steps) now.append(`, from ${atEnd(p, 0)} to ${atEnd(p, 1)}`); const put = () => { v.textContent = p.display(); };
    const link = E.within(L, () => E.findCable(m.id, '@' + p.key)), src = link && E.layers[L].mods[link.from.mod];
    const fresh = show(`${L}.${m.id}.${p.key}.${p.label}.${link ? link.from.mod + link.from.port : ''}`, type ? 'Type' : p.label, `${kind} on ${name(m)}`, [
      say(m, p), unused(m, p) && el('p', 'hnote', `The type you have chosen, ${Variants.at(m).name.split(' · ')[0]}, does not use this knob.`), now,
      type ? [head('Types'), list(m.types.map(t => { const [a, b] = t.name.split(' · '); return [a, cap(dot([b, t.style2 || t.sub !== m.D?.sub && t.sub].filter(Boolean).join(', ')))]; }))] : p.steps && !sw && `Positions: ${spots(p)}.`,
      src && el('p', 'hnote', `A cable from ${name(src)} ${link.from.port} moves it. Hold Alt and drag the knob to set how far.`), p.locked && el('p', 'hnote', 'Locked: the AI will not touch it. Right-click to unlock it.'),
      how(type ? 'Pick one from the list, or step through them with the arrows. A trigger patched in here steps to the next one.' : sw ? 'Click to flip it. Drop a gate cable on it and it switches in time with the music. Right-click locks it, so that the AI leaves it alone.'
        : 'Drag up or down to turn it, with Shift for small steps. The wheel works too, and a double-click puts it back. Drop a cable on it to let another module turn it. Right-click locks it, so that the AI leaves it alone.')]);
    if (fresh) { live = put; put(); }
  }
  function jack(m, port, dir, L) {
    const j = (dir === 'in' ? m.ins : m.outs)[port]; if (!j) return; const [k, what] = JT[j.jt] || JT.audio;
    const cs = E.layers[L].cables.filter(c => { const e = dir === 'in' ? c.to : c.from; return e.mod === m.id && e.port === port; }), other = c => { const e = dir === 'in' ? c.from : c.to, o = E.layers[L].mods[e.mod]; return o ? `${name(o)} ${e.port[0] === '@' ? o.params[e.port.slice(1)]?.label : e.port}` : ''; };
    show(`${L}.${m.id}.${dir}.${port}.${cs.map(other)}`, port, `${dir === 'in' ? 'Input' : 'Output'} on ${name(m)}`, [
      cap(dot(j.desc)) || `The ${port} ${dir === 'in' ? 'input' : 'output'}.`, `${k}. ${what}`, cs.length ? el('p', 'hnote', `${dir === 'in' ? 'Fed by' : 'Goes to'} ${cs.map(other).join(', ')}.`) : 'Nothing is plugged in.',
      how((dir === 'in' ? 'Drag a cable here from an output.' : CAN[j.jt] || CAN.audio) + ' Double-click to unplug.')]);
  }
  // knobs that differ only by their number (Rate 1, Rate 2 …) share a line
  function knobRows(m) {
    const seen = new Map(); for (const k of m.paramOrder) { const p = m.params[k]; if (k === 'type' && m.types || unused(m, p)) continue; const t = say(m, p), g = t.replace(/\d+/g, '#') + String(p.label).replace(/\d+/g, '#'), r = seen.get(g); if (r) r.last = p.label; else seen.set(g, { first: p.label, last: null, t }); }
    return [...seen.values()].map(r => { const a = /\d+/.exec(r.first)?.[0], b = r.last && /\d+/.exec(r.last)?.[0]; return r.last && a && b ? [r.first.replace(a, `${a}–${b}`), r.t.replace(new RegExp(`\\b${a}\\b`), `${a} to ${b}`)] : [r.first, r.t]; });
  }
  const jacks = o => Object.entries(o).filter(([k]) => k[0] !== '@').map(([k, d]) => [k, cap(dot(d.desc)) || (JT[d.jt] || JT.audio)[1]]);
  const about = kind => { const c = Catalog.get(kind), w = W.KINDS[kind]; return [c && dot(c.desc), w?.use && [head('How to use it'), w.use]]; };
  const goes = kind => { const g = (Catalog.get(kind)?.goes || []).map(k => Mods.TYPES[k]?.label).filter(Boolean); return g.length && [head('Goes well with'), g.join(', ') + '.']; };
  function module(m, L) {
    const t = m.types && Variants.at(m), rows = knobRows(m), i = jacks(m.ins), o = jacks(m.outs);
    show(`${L}.${m.id}.${t?.name || ''}`, name(m), `Module, ${Catalog.get(m.kind)?.cat || 'always in the rack'}`, [
      ...about(m.kind).flat(), t && [head('Type now'), dot([t.name.replace(' · ', ', '), t.sub].join(': '))], rows.length && [head('Knobs and switches'), list(rows)], i.length && [head('Inputs'), list(i)], o.length && [head('Outputs'), list(o)], goes(m.kind),
      how('Point at one knob, jack or button for more. Drag the title bar to move the module, click it to see its settings in the Module panel.')].flat());
  }
  function kindPage(kind) { const t = Mods.TYPES[kind]; if (!t) return; show('kind.' + kind, t.label, `Module, ${Catalog.get(kind)?.cat || ''}`, [...about(kind).flat(), goes(kind), how('Click it to read more and to add it to the rack. Once it is there, Help explains each of its knobs.')].flat()); }
  // the screen of Fathom and Brick: each drawn dial is a knob of its own
  function screen(m, c, e, L) {
    const r = c.getBoundingClientRect(), z = r.width / c.clientWidth || 1, d = e && m.ui?.helpAt?.((e.clientX - r.left) / z, (e.clientY - r.top) / z);
    if (d) { show(`${L}.${m.id}.dial.${d.page}.${d.p.k}.${d.value}`, d.p.l, `Dial on the ${d.page} page of ${name(m)}`, [W.dial(d.page, d.p.k), nowIs(d.value), d.p.steps && d.p.steps.length > 1 && `Positions: ${spots(d.p)}.`, how('Drag it up or down. A double-click puts it back. With EDIT on and a step selected, you change it for that step only.')]); return; }
    show(`${L}.${m.id}.screen`, 'Display', `On ${name(m)}`, [cap(dot(W.KINDS[m.kind]?.screen)), cap(dot(c.title)) || (W.KINDS[m.kind]?.screen ? 'It is only for looking at.' : 'Shows what the module is doing right now.'), about(m.kind)[0]]);
  }

  // ---------- what is under the pointer ----------
  const words = x => (x.getAttribute('aria-label') || x.textContent || '').trim().replace(/\s+/g, ' ');
  function explain(t, e) {
    if (!t?.closest || box.parentElement.contains(t)) return; const mod = t.closest('.mod'), L = mod ? +mod.dataset.layer : 0, m = mod && E.layers[L].mods[mod.dataset.mod];
    if (m) {
      const j = t.closest('.jack'); if (j) return jack(m, j.dataset.port, j.dataset.dir, L);
      const k = t.closest('.knob, .modtarget, .mj'), p = k && m.params[k.dataset.key || k.dataset.port?.slice(1)]; if (p) return knob(m, p, L);
    }
    const gb = m?.ui?.helpPage && t.closest('.gbb'), pg = gb && m.ui.helpPage(gb.textContent); if (pg) return show(`${L}.${m.id}.page.${gb.textContent}`, gb.textContent, `Button on ${name(m)}`, [`Shows this page of dials on the screen:`, list(pg.map(p => [p.l, W.dial(gb.textContent, p.k)])), how('Point at a dial on the screen to see how it stands.')]);
    const row = t.closest('.mrow'); if (row?._p) { const l = E.layers.findIndex(x => x.mods[row._p.mod.id] === row._p.mod); return knob(row._p.mod, row._p, Math.max(0, l)); }
    const card = t.closest('.bcard, .bres, .bgo'); if (card?.dataset.kind) return kindPage(card.dataset.kind);
    for (let x = t; x && x !== document.body; x = x.parentElement) {
      if (x === mod) return m && module(m, L);
      if (m && x.tagName === 'CANVAS') return screen(m, x, e, L);
      const u = UI_.find(q => x.matches(q[0])); if (u) return show('ui.' + u[0] + (x.matches('.pb, .bcat') ? x.textContent : '') + (m ? L + m.id : ''), x.matches('.bcat') ? x.firstChild.textContent : x.matches('.pb') && u[0] === '.pb' ? 'Pattern ' + x.textContent : u[1], m ? `${u[2]} on ${name(m)}` : u[2], [u[3], u[0] === '.pb' && dot(x.title), x.tagName === 'SELECT' && x.selectedOptions[0] && `Now: ${x.selectedOptions[0].textContent}.`]);
      if (x.matches('.dtab, .dph')) { const n = x.matches('.dph') ? x.closest('.dp').dataset.panel : Object.keys(PANELS).find(k => Dock.has(k) && Dock.title(k) === x.dataset.full); return n && panel(n); }
      if (x.matches('button, select, input, textarea, label, summary, a, canvas, [title]')) {
        const ctl = x.matches('label') ? x.querySelector('input, select') || x : x, title = x.title || ctl.title, said = x.matches('label') ? (x.querySelector('span')?.textContent || words(x)) : words(x).slice(0, 60), sel = ctl.tagName === 'SELECT' && ctl.selectedOptions[0]?.textContent;
        const sect = x.closest('.dp')?.dataset.panel; if (x.tagName === 'CANVAS' && !title) continue; if (!said && !title) continue;
        return show('t.' + said + title + (sel || ''), said || 'Control', m ? `Button on ${name(m)}` : { SELECT: 'Menu', INPUT: 'Field', TEXTAREA: 'Text field', SUMMARY: 'Heading' }[ctl.tagName] || 'Button', [cap(dot(title)), sel && `Now: ${sel}.`, EXTRA[said], !title && !EXTRA[said] && sect && PANELS[sect]]);
      }
      if (x.matches('.dp')) return panel(x.dataset.panel);
    }
  }
  // buttons that are made while the app runs and carry only their words
  const EXTRA = {
    'Zoom out': 'Makes the rack smaller, so that more of it fits. Ctrl and the wheel do the same.', 'Zoom in': 'Makes the rack larger. Ctrl and the wheel do the same.', Presets: 'Ready-made settings for this module, and your own.', Settings: 'Every knob of the module as a list.', 'Lock from AI': 'Locks every knob on this module, so that the AI leaves it alone.', Unlock: 'Lets the AI turn the knobs of this module again.',
    Fold: 'Folds the module down to its name and jacks.', Unfold: 'Opens the module again.', Remove: 'Takes the module out of the rack.', 'Edit pattern': 'Opens a large editor for the pattern.', Unplug: 'Pulls this cable out of the knob.', 'Back to the module’s defaults': 'Puts every knob back to where it was when the module was new.', 'Preset name': 'Type a name and press Save to keep the present settings as a preset of your own.',
    Save: 'Keeps it under the name you typed.', 'Patch name': 'The name to save the patch under.', 'Copy code': 'Copies the whole patch as text, so that you can send it to somebody.', 'Open code': 'Builds the patch from the code in the field.', 'Save file': 'Saves the patch as a file on your computer.', 'Open file': 'Opens a patch file from your computer.',
    'Change scenes': 'Whether a scene comes in at once on the next bar, or glides in over some bars.', 'Computer keyboard plays notes (A to ; keys, 1 to 9 for drums, Z and X change octave)': 'Turns the letter keys into a piano.', 'Stay in the key of the song': 'Moves wrong notes to the nearest right one.', Voice: 'Which voice you play.', Chord: 'Plays a whole chord for each key you press.', 'Record steps into': 'Writes what you play into this sequencer, step by step.', Loudness: 'How hard the computer keys strike the notes.',
    'Connect MIDI': 'Asks the browser for your MIDI keyboards and controllers. Afterwards you can play them and put their knobs on any knob here.', 'Record master': 'Records the whole mix to a WAV file. Press again to stop.', 'Record each channel': 'Records every mixer channel to a file of its own, so that you can mix it in another program.', 'What it has heard': 'The list of all the records the AI has listened to.', 'Keyboard settings': 'Opens the Keys panel, with the settings for playing by hand.', Build: 'Starts a build at the next bar: the RISE output climbs, and DROP fires at the end.'
  };
  const panel = n => PANELS[n] && show('panel.' + n, Dock.title(n), 'Panel', [PANELS[n], how('Click its title to open or fold it. Folded panels cost nothing.')]);

  function welcome() {
    show('welcome', 'Point at anything', '', ['Move the pointer over a module, a knob, a switch, a jack, a display, a button or a panel, and this page says what it is, how it works and what it does.',
      'Point at the empty part of a module, or its title, for the whole of it: how to use it, and what each of its knobs and jacks does.', how('To read a long page, hold Shift on the way here and it stays. The ? key opens and folds Help.')]);
  }
  box.append(page); welcome();

  // ---------- listening ----------
  let wait = 0, last = null, hold = false; const on = () => Dock.isOpen('help');
  // a short pause, so that crossing the rack does not flicker through everything on the way
  function look(e) {
    if (!on() || e.shiftKey || hold) return; last = e; clearTimeout(wait); wait = setTimeout(() => { if (on() && last === e) explain(e.target, e); }, S.at === 'welcome' ? 30 : 110);
  }
  document.addEventListener('pointerover', e => { if (!on()) return; if (box.parentElement.contains(e.target)) { clearTimeout(wait); last = null; return; } if (!e.buttons || e.pointerType === 'touch') look(e); }, { passive: true, capture: true });
  document.addEventListener('pointermove', e => { if (!on()) return; if (live && e.buttons) requestAnimationFrame(() => live?.()); else if (!e.buttons && e.target.tagName === 'CANVAS' && e.target.closest('.mod') && E.layers[+e.target.closest('.mod').dataset.layer].mods[e.target.closest('.mod').dataset.mod]?.ui?.helpAt) look(e); }, { passive: true });
  for (const ev of ['wheel', 'keyup', 'pointerup', 'dblclick']) document.addEventListener(ev, () => { if (on() && live) requestAnimationFrame(() => live?.()); }, { passive: true, capture: true });
  for (const ev of ['keydown', 'keyup']) document.addEventListener(ev, e => { if (e.key === 'Shift') { hold = ev === 'keydown'; if (hold) clearTimeout(wait); } }, true);
  addEventListener('blur', () => { hold = false; });
  // the keyboard moves the focus instead of a pointer
  document.addEventListener('focusin', e => { if (on() && e.target.matches?.(':focus-visible') && !e.target.matches('textarea, input:not([type=range])')) explain(e.target, null); });
  document.addEventListener('keydown', e => { if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.target.closest?.('textarea, select, input:not([type=range]):not([type=checkbox]), [contenteditable]')) return; e.preventDefault(); on() ? Dock.toggle('help', false) : Dock.open('help'); });
  return { explain, welcome, state: S, page, UI: UI_, PANELS };
})();
