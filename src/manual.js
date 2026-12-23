// manual.js: what Claude has to know to work this rack by hand. The rack as text with real units, how each sequencer and
// groovebox is programmed, the list of actions, and a check that says in words what is wrong with an action before the
// hands try it. The director (director.js) sends the text to Claude and reads the answers through the check.
'use strict';
const Manual = (() => {
  const E = Engine, U = () => AI.parts, clamp = DSP.clamp, short = v => Math.abs(v) >= 100 ? String(Math.round(v)) : String(+(+v).toFixed(3));
  // ---------- the rack as it stands ----------
  const range = p => p.steps ? `${p.key}[${p.steps.join('|')}]=${p.choice}` : `${p.key}(${short(p.min)}..${short(p.max)})=${short(p.at(p.n))}`;
  const line = id => { const m = E.mods[id], ports = o => Object.entries(o).filter(([k]) => k[0] !== '@').map(([k, d]) => `${k}:${d.jt}`).join(' '); return `- ${id} (${m.kind}) "${m.name}" IN ${ports(m.ins) || 'none'} OUT ${ports(m.outs) || 'none'} KNOBS ${m.paramOrder.map(k => range(m.params[k])).join(' ')}`; };
  const rack = () => E.order.map(line).join('\n');
  const cables = () => E.cables.map(c => `${c.from.mod}.${c.from.port} -> ${c.to.mod}.${c.to.port}`).join('; ') || 'none';
  const types = () => Object.entries(Mods.TYPES).filter(([k]) => k !== 'Tape').map(([k, t]) => `${k}: ${t.desc || Catalog.get(k)?.desc || t.label}`).join('\n');

  // ---------- how each instrument is programmed ----------
  const P = p => `${p.k}${p.steps ? `[${p.steps.join('|')}]` : `(${short(p.min)}..${short(p.max)})`}`;
  const box = (m, extra) => {
    const pages = [['TRIG', m.box.TRIG], ...m.box.cfg.pages.flatMap(p => p.all ? p.all.map((x, i) => [`${p.name} when mach=${['TONE', 'DRUM', 'SWARM'][i]}`, x]) : [[p.name, p.of]])];
    return `${m.name} (${m.kind}) has its own sequencer: patch clock.CLK to its CLK. Tracks are numbered from 0: ${m.box.cfg.names.map((n, i) => `${i} ${n}`).join(', ')}. Patterns are 0-7.
  {"do":"program","mod":"${m.id}","call":"write","args":[pattern,track,{"len":1-64,"steps":{"0":{"d":0,"v":0.8,"l":1},...}}]} replaces that track's steps in that pattern. Step keys count 16ths from 0 to len-1 and tracks may have different lengths. A step: d ${m.kind === 'Brick' ? 'semitones up or down' : 'scale degree, -14..21, 0 the root, 7 the octave in a seven-note scale'}, v velocity 0-1, l length in 16ths (0.5-32), ch chord [${Object.keys(Groovebox.CHORDS).join('|')}], c condition [${Groovebox.CONDS.join('|')}], r retrigs inside the step [${Groovebox.RETRIGS.join('|')}], mt nudge in time -0.5..0.5 of a step, p parameter locks for that step only, for example {"freq":900,"reso":0.4}, with real values of any sound parameter below.
  {"do":"program","mod":"${m.id}","call":"sound","args":[track,{"parameter":real value,...}]} shapes a track. Parameters by page:
${pages.map(([n, ps]) => `    ${n}: ${ps.map(P).join(' ')}`).join('\n')}
  {"do":"program","mod":"${m.id}","call":"mute","args":[track,true|false]}  {"do":"program","mod":"${m.id}","call":"queue","args":[pattern]} changes pattern on the bar line.
${extra}`; };
  const HOW = {
    Fathom: m => box(m, `  {"do":"program","mod":"${m.id}","call":"load","args":[track,"SOUND"]} loads a starting sound [${Object.keys(Fathom.SOUNDS).join('|')}] and resets the rest of the track; shape it with "sound" afterwards. mach picks the machine: TONE is four-operator FM (C is heard, A and B modulate it: al and bl are how much, ad and bd how fast that fades, rc ra rb the ratios, fdbk grit, mix what you hear), DRUM an FM drum (tune, swt and swd the pitch drop, fold, nlev ndec ncol the noise, tick the click), SWARM detuned saws. dst1/spd1/dep1 is the first LFO. All four tracks share root and scale, eight voices and the delay and reverb (sdel, srev per track). A track can switch drums with locks on tune, ndec and dec, so one track can play a whole kit.`),
    Brick: m => box(m, `  samp picks the sample [BD SD CP CH OH LT HT RS CY BREAK], kit another kit for one track; with samp BREAK, slic 1-16 plays one slice of the loop chosen by the brk knob, fitted to the tempo: lock slic on every step to re-order a break, with r, tune and play REV for edits.`),
    StepSeq: m => `${m.id} (StepSeq) plays its NOTE output into a voice's NOTE input and needs clock.CLK in CLK. Eight patterns A-H of 16 steps: {"do":"pattern","mod":"${m.id}","pat":"A","notes":[16 scale degrees -7..14 or null],"accents":[step indexes],"slides":[step indexes],"probs":[16 x 0-1],"ratchets":[16 x 1-4]}; {"do":"select","mod":"${m.id}","pat":"B"} changes pattern. Knobs set len, div (1/8 makes a pattern two bars long), oct, root, scale, gate, chord (stacks a chord on every step). Set follow to SONG to follow the sections' chords.`,
    Drums: m => `${m.id} (Drums) needs clock.CLK in CLK. Lanes ${m.INST.join(' ')}: {"do":"drumbank","mod":"${m.id}","pat":"A","rows":{"BD":"X...x...X...x...","SD":"....X.......X..."}} writes a whole pattern of 16 (X accent, x hit, . rest), {"do":"drums","mod":"${m.id}","inst":"CH","pat":"A","pattern":"x.x.x.x.x.x.x.x."} one lane, {"do":"mute","mod":"${m.id}","inst":"BD","on":true}, {"do":"select","mod":"${m.id}","pat":"B"}. CB is never used.`,
    Knuckle: m => `${m.id} (Knuckle): {"do":"program","mod":"${m.id}","call":"setSteps","args":[[8 x {"p":semitones -24..24,"v":velocity 0-1}]]}.`,
    Undertow: m => `${m.id} (Undertow): {"do":"program","mod":"${m.id}","call":"setSeq","args":[[[4 degrees],[4 degrees]]]}.`,
    Totentanz: m => `${m.id} (Totentanz) has its own sequencer: patch clock.CLK to its CLK. {"do":"program","mod":"${m.id}","call":"write","args":["KICK|RIFF|SCRAP|THROAT","X...x...X...x...",[16 scale degrees -7..7, RIFF only]]} writes one part's sixteen 16ths: x a normal hit, X a hard one, . silence; on RIFF x is a palm-muted chug and X an open chord that rings until the next step, on THROAT x is a bark and X a held growl. {"do":"program","mod":"${m.id}","call":"dance","args":["KICK",true|false]} brings one part in or takes it out. The danc knob is how many parts may play, in the order KICK, RIFF, SCRAP, THROAT: turn it for the sections. A cable into NOTE replaces the RIFF line.`,
    Oddling: m => `${m.id} (Oddling): {"do":"program","mod":"${m.id}","call":"setMatrix","args":["SOURCE","DEST",-1..1]} patches its modulation matrix.`,
    Stride: m => `${m.id} (Stride): {"do":"stages","mod":"${m.id}","stages":[up to 8 x {"deg":-7..14,"pul":1-8 pulses,"rat":1-4,"gate":"REST" for silence}]}.`,
    Dial: m => `${m.id} (Dial): {"do":"chords","mod":"${m.id}","prog":[up to 8 x {"deg":scale degree,"shape":"${Dial.SHAPE_NAMES.join('|')}"}]}.`,
    Scrawl: m => `${m.id} (Scrawl): {"do":"type","mod":"${m.id}","lane":0-3,"text":"x..x..x. X? e(5,16)"} (x hit, X accent, . rest, ? maybe, e(hits,steps,turn) Euclid).`,
    Palm: m => `${m.id} (Palm): {"do":"pads","mod":"${m.id}","values":[16 x 0-1 pad heights]}.`,
    Performer: m => `${m.id} (Performer): {"do":"performer","mod":"${m.id}","lane":1-4,"preset":"${Object.keys(LFO.PRESETS).join('|')}"}.`
  };
  HOW.SC808 = HOW.Drums;
  // the workshop's parts: one text on how a voice is patched, then what is special about each kind that is in the rack
  const VOICE = 'BUILDING AN INSTRUMENT FROM PARTS. An oscillator (VCO, Wavetable, Additive, Operator, StrangeOsc, Undertone) sounds all the time, so it has to go through a VCA that an Envelope opens: seq.NOTE -> vco.NOTE and seq.NOTE -> env.NOTE; vco.OUT -> lp.IN; lp.OUT -> vca.IN; env.ENV -> vca.CV and env.ENV -> lp.CUT (its env knob is how far); then "route" the VCA, never the oscillator. Set "voices" on the oscillator to 4 or more for chords: filter, VCA and envelope follow by themselves and every note keeps its own. A Resonator needs no VCA (NOTE strikes it, or send Noise into its IN). Any OUT may go into any audio or cv input: an oscillator into FM, AM, PWM or SYNC, a second envelope into FOLD or POS, a SEND through other modules and back into RETURN. The "type" knob changes the whole circuit, and its first words are enough as the position ("LADDER 70"). LFO, StepMod and SampleHold go to inputs with "patch" or onto knobs with "mod". ';
  const OWN = {
    StepMod: m => `${m.id} (StepMod): {"do":"program","mod":"${m.id}","call":"write","args":["A",[16 heights 0-1]]} draws row A, "B" row B; it runs with the song by itself, one step every "rate".`,
    FilterBank: m => `${m.id} (FilterBank): the knobs b0 (lowest) to b11 (highest) are the levels of its twelve bands.`, Feedback: m => `${m.id} (Feedback): ${m.id}.SEND through any effects and back into ${m.id}.RETURN puts them inside the loop; amt above 1 grows by itself.`,
    Vector: m => `${m.id} (Vector): four sounds into A B C D, x and y choose the mix.`, Envelope: m => `${m.id} (Envelope): a and r low for plucks, a around 0.3 s for pads; ENV rises and falls, INV is upside down, PEAK and END are short gates.`
  };
  let told = false;
  const labels = m => { const t = m.info?.(), l = Object.entries(t?.labels || {}).map(([k, v]) => `${k} is ${v}`); return l.length ? ` With type ${t.name.split(' · ')[0]}, ${l.join(', ')}.` : ''; };
  if (typeof Parts !== 'undefined') for (const k of Object.keys(Parts.KINDS)) HOW[k] = m => { const first = told ? '' : VOICE + '\n'; told = true; return first + (OWN[k]?.(m) || `${m.id} (${k}): ${Parts.KINDS[k].sub}.`) + labels(m); };
  const how = (ids = E.order) => { told = false; const seen = {}, out = []; for (const id of ids) { const m = E.mods[id]; if (!m || !HOW[m.kind]) continue; if (seen[m.kind]) { out.push(`${id} (${m.kind}) is programmed exactly like ${seen[m.kind]}.`); continue; } seen[m.kind] = id; out.push(HOW[m.kind](m)); } return out.join('\n'); };

  const ACTIONS = `{"do":"knob","mod":"id","key":"knob","val":real value inside the range shown, or a switch position by name,"why":"..."}  ("to":0-1 sets the knob's position instead)
{"do":"patch","from":"id.PORT","to":"id.PORT"}  ev outputs go only into ev inputs; audio and cv connect to each other. An input holds one cable, an output any number.
{"do":"unpatch","to":"id.PORT"}
{"do":"route","mod":"id","level":0-1,"send":0-1}  plugs a module's OUT into a free mixer channel (after any effects already on it). Every sound needs this to be heard. send is the mixer's own reverb and echo. Level 0.4-0.75 is normal.
{"do":"insert","type":"EffectType","id":"newId","into":"id","set":{"knob":0-1 or switch position}}  puts an effect after a module, before wherever it went
{"do":"mod","from":"id.CVPORT","to":"id.knob","depth":-1..1}  a modulation cable onto any knob or switch. Knobs take cv, audio or ev outputs. An ev output (gate, clock, note) flips a two-position switch while the gate is high, or once per trigger, and moves a stepped knob on by one position per trigger; {"do":"moddepth","mod":"id","key":"knob","depth":0.3}  {"do":"unmod","mod":"id","key":"knob"}
{"do":"add","type":"ModuleType","id":"newId"}  ids are lower-case letters and digits; ${E.RACK} modules at most  {"do":"remove","mod":"id"}`;

  // ---------- reading an action back ----------
  const letter = v => typeof v === 'number' ? v : /^[A-H]$/i.test(v) ? 'ABCDEFGH'.indexOf(String(v).toUpperCase()) : /^[0-7]$/.test(v) ? +v : -1;
  const normVal = (p, v) => p.steps ? p.normOf(v) : Number.isFinite(+v) ? clamp(p.curve === 'exp' ? Math.log(Math.max(p.min, +v) / p.min) / Math.log(p.max / p.min) : (+v - p.min) / (p.max - p.min)) : null;
  const near = (w, list) => list.map(String).filter(x => x.toLowerCase().includes(String(w).toLowerCase()) || String(w).toLowerCase().includes(x.toLowerCase())).slice(0, 4);
  // null when an action can be carried out (small slips are put right in place), otherwise what is wrong with it, in words
  function check(a) {
    if (!a || typeof a !== 'object' || !a.do) return 'not an action';
    const M = id => E.mods[id], no = id => `there is no module called "${id}" in the rack (${E.order.join(', ')})`;
    const jack = (s, out) => { const [id, port] = String(s).split('.'), m = M(id); if (!m) return no(id); const o = out ? m.outs : m.ins; return port && o[port] ? null : `${id} has no ${out ? 'output' : 'input'} "${port}" (it has ${Object.keys(o).filter(k => k[0] !== '@').join(', ') || 'none'})`; };
    const knob = (id, k) => { const m = M(id); if (!m) return no(id); return m.params[k] ? null : `${id} has no knob "${k}" (${near(k, m.paramOrder).join(', ') || m.paramOrder.join(', ')})`; };
    const pat = v => letter(v) >= 0 && letter(v) < 8 ? null : `pattern "${v}" does not exist (A-H)`;
    switch (a.do) {
      case 'say': return a.text ? null : 'nothing to say';
      case 'knob': { const e = knob(a.mod, a.key); if (e) return e; const p = M(a.mod).params[a.key]; let v = a.val ?? a.to; if (v == null) return `no value for ${a.mod}.${a.key}`;
        if (p.steps) { if (typeof v === 'boolean') v = v ? 'ON' : 'OFF'; if (p.normOf(v) == null) return `${a.mod}.${a.key} has no position "${v}" (${p.steps.join(', ')})`; a.to = p.steps[Math.round(p.normOf(v) * (p.steps.length - 1))]; a.to = String(a.to); }
        else { const n = a.val != null || +v > 1 || +v < 0 ? normVal(p, v) : clamp(+v); if (n == null || !Number.isFinite(n)) return `${a.mod}.${a.key} needs a number from ${short(p.min)} to ${short(p.max)}, not "${v}"`; a.to = n; } delete a.val; return null; }
      case 'patch': { const e = jack(a.from, true) || jack(a.to, false); if (e) return e; const [fm, fp] = a.from.split('.'), [tm, tp] = a.to.split('.'); return E.canConnect({ mod: fm, port: fp }, { mod: tm, port: tp }) ? null : `${a.from} does not fit ${a.to}: events and audio or cv do not mix`; }
      case 'unpatch': return jack(a.to, false);
      case 'route': { const m = M(a.mod); return !m ? no(a.mod) : m.outs[a.port || 'OUT'] ? null : `${a.mod} has no audio output "${a.port || 'OUT'}"`; }
      case 'add': return !Mods.TYPES[a.type] ? `there is no module type "${a.type}" (${near(a.type || '-', Object.keys(Mods.TYPES)).join(', ') || 'see the list'})` : a.id && !/^[a-z][a-z0-9]*$/.test(a.id) ? `"${a.id}" cannot be an id: lower-case letters and digits only` : a.id && M(a.id) ? `"${a.id}" is already in the rack` : E.order.length >= E.RACK ? `the rack is full (${E.RACK} modules)` : null;
      case 'insert': return !Mods.TYPES[a.type] ? `there is no effect "${a.type}"` : !M(a.into) ? no(a.into) : a.id && M(a.id) ? `"${a.id}" is already in the rack` : !M(a.into).outs[a.port || 'OUT'] ? `${a.into} has no output to put an effect on` : null;
      case 'remove': return !M(a.mod) ? no(a.mod) : ['clock', 'mixer', 'monitor'].includes(a.mod) ? `${a.mod} has to stay` : null;
      case 'mod': { const [id, k] = String(a.to).split('.'), e = jack(a.from, true) || knob(id, k); if (e) return e; return M(id).params[k].modable ? null : `${id}.${k} cannot be modulated`; }
      case 'moddepth': case 'unmod': return knob(a.mod, a.key) || (E.findCable(a.mod, '@' + a.key) ? null : `nothing modulates ${a.mod}.${a.key}`);
      case 'steps': case 'pattern': return !M(a.mod) ? no(a.mod) : M(a.mod).kind !== 'StepSeq' ? `${a.mod} is not a StepSeq` : !Array.isArray(a.notes) ? 'a pattern needs "notes"' : a.pat == null ? null : pat(a.pat);
      case 'copy': return !M(a.mod)?.pats ? `${a.mod} has no patterns to copy` : pat(a.from) || pat(a.to);
      case 'select': return !M(a.mod) ? no(a.mod) : M(a.mod).box ? (Object.assign(a, { do: 'program', call: 'queue', args: [letter(a.pat)] }), pat(a.pat)) : !M(a.mod).pats ? `${a.mod} has no patterns` : pat(a.pat);
      case 'song': return M(a.mod)?.setSong ? null : `${a.mod} has no song mode`;
      case 'drums': case 'drumbank': case 'mute': { const m = M(a.mod = a.mod || 'drums'); if (!m) return no(a.mod); if (a.do === 'mute' && m.box && a.track != null) { Object.assign(a, { do: 'program', call: 'mute', args: [+a.track, !!a.on] }); return check(a); } if (!m.INST) return `${a.mod} is not a drum machine with lanes`; if (a.pat != null && pat(a.pat)) return pat(a.pat);
        const bad = (a.do === 'drumbank' ? Object.keys(a.rows || {}) : [a.inst]).filter(i => !m.INST.includes(String(i).toUpperCase())); return bad.length ? `${a.mod} has no lane ${bad.join(', ')} (${m.INST.join(' ')})` : null; }
      case 'program': { const m = M(a.mod); if (!m) return no(a.mod); const x = Array.isArray(a.args) ? a.args : a.args = [];
        if (!m.box) return m.refuse ? m.refuse(a.call, x) : a.call === 'line' || typeof m[a.call] === 'function' ? null : `${a.mod} cannot be told to "${a.call}"`;
        if (a.call === 'queue') { x[0] = letter(x[0]); return pat(x[0]); }
        if (!['write', 'load', 'sound', 'mute'].includes(a.call)) return `${a.mod} cannot be told to "${a.call}" (write, load, sound, mute, queue)`;
        if (a.call === 'write') { x[0] = letter(x[0]); if (pat(x[0])) return pat(x[0]); }
        const t = x[a.call === 'write' ? 1 : 0], n = m.box.cfg.names.length; if (!(Number.isInteger(t) && t >= 0 && t < n)) return `${a.mod} has no track ${t} (0-${n - 1})`;
        const keys = m.box.byKey, set = (o, where) => { for (const [k, v] of Object.entries(o)) { const p = keys[k]; if (!p) return `${a.mod} has no sound parameter "${k}"${where}`; if (p.steps && !p.steps.map(String).includes(String(v))) return `${a.mod} ${k} has no position "${v}"${where} (${p.steps.join(', ')})`; if (!p.steps && !Number.isFinite(+v)) return `${a.mod} ${k} needs a number${where}`; } return null; };
        if (a.call === 'load') return typeof m.load !== 'function' ? `${a.mod} has no sounds to load: use "sound"` : Fathom.SOUNDS[x[1]] ? null : `there is no sound "${x[1]}" (${Object.keys(Fathom.SOUNDS).join(', ')})`;
        if (a.call === 'sound') return x[1] && typeof x[1] === 'object' ? set(x[1], '') : '"sound" needs [track, {parameters}]';
        if (a.call === 'write') { const w = x[2]; if (!w || typeof w.steps !== 'object') return '"write" needs [pattern, track, {len, steps}]'; const len = w.len || (w.len = 16); if (len > 64) return `a track is 64 steps at most, not ${len}`; for (const [i, s] of Object.entries(w.steps)) { if (!(+i >= 0 && +i < len && Number.isInteger(+i))) return `step ${i} is outside the track's ${len} steps`; if (!s || typeof s !== 'object') return `step ${i} is not a step`; if (s.ch && !Groovebox.CHORDS[s.ch]) return `step ${i}: no chord "${s.ch}"`; if (s.c && !Groovebox.CONDS.includes(s.c)) return `step ${i}: no condition "${s.c}" (${Groovebox.CONDS.join(', ')})`; if (s.r && !Groovebox.RETRIGS.includes(s.r)) s.r = Groovebox.RETRIGS.reduce((p, q) => Math.abs(q - s.r) < Math.abs(p - s.r) ? q : p); for (const k of ['d', 'v', 'l', 'mt']) if (s[k] != null && !Number.isFinite(+s[k])) return `step ${i}: ${k} must be a number`; if (s.p) { const e = set(s.p, ` at step ${i}`); if (e) return e; } } }
        return null; }
      case 'stages': return M(a.mod)?.setStages && Array.isArray(a.stages) ? null : `${a.mod} does not take stages`;
      case 'chords': return M(a.mod)?.setProg && Array.isArray(a.prog) ? null : `${a.mod} does not take chords`;
      case 'type': return M(a.mod)?.setLine ? null : `${a.mod} does not take text`;
      case 'pads': return M(a.mod)?.setPads ? null : `${a.mod} has no pads`;
      case 'performer': return M(a.mod)?.setPreset && LFO.PRESETS[a.preset] ? null : `no Performer preset "${a.preset}"`;
      case 'transport': return 'the clock is started for you when the piece begins';
      case 'build': case 'fire': case 'cdj': case 'scribe': return M(a.mod) ? null : no(a.mod);
      default: return `there is no action "${a.do}"`;
    }
  }
  return { rack, line, cables, types, how, ACTIONS, check, letter, normVal };
})();
