// PatchMind Rack window: a jsui that draws the modules in 2000s VST panel style
// (brushed aluminium, anodised headers, glossy knobs, LCDs, hex-nut jacks) with
// patch cables, and writes knobs and cables into the shared control buffer
// that the gen~ engine reads. ES5 only (classic jsui engine).
// The catalogue below is filled in by ableton/build.py.

mgraphics.init();
mgraphics.relative_coords = 0;
mgraphics.autofill = 0;

inlets = 1;
outlets = 1;

var CAT = {"modules":[{"id":"midicv","name":"MIDI-CV","sub":"note to CV converter","color":"#2f7fd8","count":4,"w":196,"knobs":[{"key":"port","label":"PORT","def":0.0,"fmt":["list",["THIS TRK","SEND 1","SEND 2","SEND 3","SEND 4","SEND 5","SEND 6","SEND 7","SEND 8"]]},{"key":"glide","label":"GLIDE","def":0.0,"fmt":["exp",1,2000,"ms"]},{"key":"bend","label":"BEND","def":0.16666666666666666,"fmt":["int",0,12,"st"]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-3,3,"oct"]},{"key":"prio","label":"PRIORITY","def":0.0,"fmt":["list",["LAST","LOW","HIGH"]]},{"key":"poly","label":"VOICE","def":0.0,"fmt":["list",["MONO","1","2","3","4"]]}],"ins":[],"outs":[["PITCH","c"],["GATE","g"],["TRIG","g"],["VEL","c"],["MOD","c"],["BEND","c"],["AFTER","c"],["CC74","c"]],"ui":"","base":0,"files":0},{"id":"miditrig","name":"MIDI DRUMS","sub":"notes to 8 triggers","color":"#2f7fd8","count":2,"w":150,"knobs":[{"key":"port","label":"PORT","def":0.0,"fmt":["list",["THIS TRK","SEND 1","SEND 2","SEND 3","SEND 4","SEND 5","SEND 6","SEND 7","SEND 8"]]},{"key":"base","label":"BASE NOTE","def":0.3,"fmt":["note",0,120]},{"key":"len","label":"TRIG LEN","def":0.4,"fmt":["exp",1,50,"ms"]}],"ins":[],"outs":[["T1","g"],["T2","g"],["T3","g"],["T4","g"],["T5","g"],["T6","g"],["T7","g"],["T8","g"]],"ui":"","base":4,"files":0},{"id":"pulse","name":"PULSE","sub":"clock locked to Live","color":"#d8d4c4","count":1,"w":150,"knobs":[{"key":"src","label":"SOURCE","def":0.0,"fmt":["list",["LIVE","FREE"]]},{"key":"bpm","label":"FREE BPM","def":0.4,"fmt":["lin",40,240,"bpm"]},{"key":"swing","label":"SWING","def":0.0,"fmt":["pct"]},{"key":"run","label":"FREE RUN","def":0.0,"fmt":["list",["STOP","RUN"]]}],"ins":[],"outs":[["32ND","g"],["16TH","g"],["8TH","g"],["BEAT","g"],["BAR","g"],["RESET","g"],["RUN","g"],["PHASE","c"]],"ui":"","base":6,"files":0},{"id":"macros","name":"LIVE MACROS","sub":"8 automatable dials","color":"#ff9a2e","count":1,"w":150,"knobs":[{"key":"slew","label":"SLEW","def":0.2,"fmt":["exp",1,1000,"ms"]}],"ins":[],"outs":[["M1","c"],["M2","c"],["M3","c"],["M4","c"],["M5","c"],["M6","c"],["M7","c"],["M8","c"]],"ui":"","base":7,"files":0},{"id":"audioin","name":"AUDIO IN","sub":"audio from Live tracks","color":"#5a6b80","count":2,"w":150,"knobs":[{"key":"bus","label":"BUS","def":0.0,"fmt":["list",["BUS 1","BUS 2","BUS 3","BUS 4"]]},{"key":"gain","label":"GAIN","def":0.5,"fmt":["lin",0,400,"%"]},{"key":"follow","label":"FOLLOW","def":0.4,"fmt":["exp",5,1000,"ms"]},{"key":"thresh","label":"THRESH","def":0.3,"fmt":["lin",-60,0,"dB"]}],"ins":[],"outs":[["L","a"],["R","a"],["MONO","a"],["ENV","c"],["GATE","g"]],"ui":"","base":8,"files":0},{"id":"seq","name":"SEQUENCER","sub":"16 steps, scales, 4 directions","color":"#9a6cff","count":2,"w":420,"knobs":[{"key":"len","label":"LENGTH","def":1.0,"fmt":["int",1,16,""]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-3,3,"oct"]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"glen","label":"GATE LEN","def":0.5,"fmt":["lin",5,100,"%"]},{"key":"dir","label":"DIRECTION","def":0.0,"fmt":["list",["FWD","REV","PING","RAND"]]},{"key":"trans","label":"TRANSPOSE","def":0.5,"fmt":["int",-12,12,"st"]}],"ins":[["CLK","g"],["RESET","g"],["TRANSP","c"]],"outs":[["PITCH","c"],["GATE","g"],["TRIG","g"],["ACCENT","g"],["EOC","g"],["STEP","c"]],"ui":"steps","base":10,"files":0},{"id":"voice","name":"VOICE","sub":"analog modeling voice","color":"#e8532f","count":4,"w":330,"knobs":[{"key":"model","label":"MODEL","def":0.16666666666666666,"fmt":["list",["ACID","LADDER","SCREAM","JOVE","PROPHECY","SEM","ODYSSEY"]]},{"key":"wave","label":"WAVE","def":0.0,"fmt":["wave"]},{"key":"btune","label":"OSC B","def":0.5,"fmt":["lin",-12,12,"st"]},{"key":"blev","label":"B LEVEL","def":0.3,"fmt":["pct"]},{"key":"sub","label":"SUB","def":0.2,"fmt":["pct"]},{"key":"noise","label":"NOISE","def":0.0,"fmt":["pct"]},{"key":"cut","label":"CUTOFF","def":0.45,"fmt":["exp",20,18000,"Hz"]},{"key":"res","label":"RESO","def":0.3,"fmt":["pct"]},{"key":"envamt","label":"ENV AMT","def":0.5,"fmt":["pct"]},{"key":"att","label":"ATTACK","def":0.05,"fmt":["exp",0.5,5000,"ms"]},{"key":"dec","label":"DECAY","def":0.45,"fmt":["exp",5,5000,"ms"]},{"key":"sus","label":"SUSTAIN","def":0.5,"fmt":["pct"]},{"key":"rel","label":"RELEASE","def":0.4,"fmt":["exp",5,8000,"ms"]},{"key":"drive","label":"DRIVE","def":0.15,"fmt":["pct"]},{"key":"glide","label":"GLIDE","def":0.0,"fmt":["exp",1,1000,"ms"]},{"key":"level","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"accent","label":"ACCENT","def":0.5,"fmt":["pct"]},{"key":"ktrk","label":"KEY TRACK","def":0.5,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["VEL","c"],["CUTOFF","c"],["FM","a"],["PW","c"],["AMP","c"],["RESO","c"]],"outs":[["OUT","a"],["ENV","c"],["OSC","a"]],"ui":"","base":12,"files":0},{"id":"bitbox","name":"BITBOX","sub":"8-bit sound chip voice","color":"#3fc46c","count":2,"w":240,"knobs":[{"key":"wave","label":"WAVE","def":0.5,"fmt":["list",["PULSE 12","PULSE 25","PULSE 50","TRI 4BIT","NOISE"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]},{"key":"arp","label":"ARP","def":0.0,"fmt":["list",["OFF","OCTAVE","MAJOR","MINOR"]]},{"key":"arprate","label":"ARP RATE","def":0.5,"fmt":["exp",5,60,"Hz"]},{"key":"vib","label":"VIBRATO","def":0.0,"fmt":["pct"]},{"key":"bits","label":"CRUSH","def":0.0,"fmt":["pct"]},{"key":"decay","label":"DECAY","def":0.6,"fmt":["exp",20,4000,"ms"]},{"key":"sweep","label":"SWEEP","def":0.0,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.5,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"]],"outs":[["OUT","a"]],"ui":"","base":16,"files":0},{"id":"drums","name":"RHYTHM COMPOSER","sub":"808 / 909 style drums, no cowbell","color":"#ff7a2e","count":2,"w":420,"knobs":[{"key":"kit","label":"KIT","def":0.0,"fmt":["list",["808","909","DIRT","LOFI"]]},{"key":"bdtune","label":"BD TUNE","def":0.4,"fmt":["lin",35,80,"Hz"]},{"key":"bddec","label":"BD DECAY","def":0.5,"fmt":["exp",80,2000,"ms"]},{"key":"bdlev","label":"BD LEVEL","def":0.8,"fmt":["pct"]},{"key":"sdtune","label":"SD TUNE","def":0.5,"fmt":["lin",120,260,"Hz"]},{"key":"snappy","label":"SNAPPY","def":0.5,"fmt":["pct"]},{"key":"sdlev","label":"SD LEVEL","def":0.6,"fmt":["pct"]},{"key":"cpdec","label":"CLAP DEC","def":0.4,"fmt":["exp",60,800,"ms"]},{"key":"cplev","label":"CLAP LEV","def":0.5,"fmt":["pct"]},{"key":"chdec","label":"CH DECAY","def":0.3,"fmt":["exp",15,300,"ms"]},{"key":"ohdec","label":"OH DECAY","def":0.4,"fmt":["exp",80,1500,"ms"]},{"key":"hatlev","label":"HAT LEVEL","def":0.35,"fmt":["pct"]},{"key":"tomtune","label":"TOM TUNE","def":0.4,"fmt":["lin",60,220,"Hz"]},{"key":"tomdec","label":"TOM DECAY","def":0.5,"fmt":["exp",80,1200,"ms"]},{"key":"tomlev","label":"TOM LEVEL","def":0.55,"fmt":["pct"]},{"key":"rslev","label":"RIM LEVEL","def":0.3,"fmt":["pct"]},{"key":"accent","label":"ACCENT","def":0.5,"fmt":["pct"]},{"key":"drive","label":"DRIVE","def":0.1,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.8,"fmt":["pct"]}],"ins":[["BD","g"],["SD","g"],["CLAP","g"],["CH","g"],["OH","g"],["LO TOM","g"],["HI TOM","g"],["RIM","g"]],"outs":[["MIX","a"],["BD","a"],["SD","a"],["CLAP","a"],["HATS","a"],["TOMS","a"],["RIM","a"]],"ui":"","base":18,"files":0},{"id":"contour","name":"CONTOUR","sub":"ADSR / AD / looping envelope","color":"#2fc2d8","count":4,"w":196,"knobs":[{"key":"att","label":"ATTACK","def":0.1,"fmt":["exp",0.5,8000,"ms"]},{"key":"dec","label":"DECAY","def":0.4,"fmt":["exp",5,8000,"ms"]},{"key":"sus","label":"SUSTAIN","def":0.6,"fmt":["pct"]},{"key":"rel","label":"RELEASE","def":0.4,"fmt":["exp",5,10000,"ms"]},{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["ADSR","AD","LOOP"]]},{"key":"amt","label":"AMOUNT","def":1.0,"fmt":["pct"]}],"ins":[["GATE","g"],["TRIG","g"]],"outs":[["ENV","c"],["INV","c"],["EOC","g"]],"ui":"","base":20,"files":0},{"id":"swarm","name":"SWARM LFO","sub":"free or bar-synced modulation","color":"#c24fd8","count":2,"w":196,"knobs":[{"key":"rate","label":"RATE","def":0.35,"fmt":["exp",0.02,20,"Hz"]},{"key":"sync","label":"SYNC","def":0.0,"fmt":["list",["FREE","4 BAR","2 BAR","1 BAR","1/2","1/4","1/8","1/16"]]},{"key":"spread","label":"SPREAD","def":0.33,"fmt":["pct"]},{"key":"depth","label":"DEPTH","def":1.0,"fmt":["pct"]},{"key":"uni","label":"POLARITY","def":0.0,"fmt":["list",["BIPOLAR","UNIPOLAR"]]}],"ins":[["RESET","g"],["RATE","c"]],"outs":[["SINE","c"],["TRI","c"],["SAW","c"],["SQUARE","c"],["S&H","c"],["DRIFT","c"],["SIN 120","c"],["SIN 240","c"]],"ui":"","base":24,"files":0},{"id":"toolbox","name":"TOOLBOX","sub":"2 VCAs, sample & hold","color":"#8f9aa8","count":2,"w":196,"knobs":[{"key":"g1","label":"GAIN 1","def":0.67,"fmt":["lin",0,150,"%"]},{"key":"a1","label":"CV AMT 1","def":1.0,"fmt":["pct"]},{"key":"o1","label":"OFFSET 1","def":0.5,"fmt":["lin",-1,1,""]},{"key":"g2","label":"GAIN 2","def":0.67,"fmt":["lin",0,150,"%"]},{"key":"a2","label":"CV AMT 2","def":1.0,"fmt":["pct"]},{"key":"o2","label":"OFFSET 2","def":0.5,"fmt":["lin",-1,1,""]},{"key":"slew","label":"S&H SLEW","def":0.0,"fmt":["exp",0.1,2000,"ms"]}],"ins":[["IN 1","a"],["CV 1","c"],["IN 2","a"],["CV 2","c"],["S&H IN","c"],["S&H TRG","g"]],"outs":[["OUT 1","a"],["OUT 2","a"],["SUM","a"],["INV","a"],["S&H","c"]],"ui":"","base":26,"files":0},{"id":"fold","name":"WAVEFOLD","sub":"Serge-style sine multiplier","color":"#3fb6c9","count":2,"w":150,"knobs":[{"key":"fold","label":"FOLD","def":0.3,"fmt":["lin",1,8,"x"]},{"key":"sym","label":"SYMMETRY","def":0.5,"fmt":["lin",-1,1,""]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.7,"fmt":["pct"]}],"ins":[["IN","a"],["FOLD CV","c"]],"outs":[["OUT","a"]],"ui":"","base":28,"files":0},{"id":"mixdesk","name":"MIX DESK","sub":"6 channels, tape echo, plate","color":"#b9bec7","count":1,"w":520,"knobs":[{"key":"lev1","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan1","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa1","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb1","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"lev2","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan2","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa2","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb2","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"lev3","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan3","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa3","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb3","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"lev4","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan4","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa4","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb4","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"lev5","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan5","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa5","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb5","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"lev6","label":"LEVEL","def":0.7,"fmt":["pct"]},{"key":"pan6","label":"PAN","def":0.5,"fmt":["lin",-1,1,""]},{"key":"sa6","label":"ECHO","def":0.0,"fmt":["pct"]},{"key":"sb6","label":"PLATE","def":0.15,"fmt":["pct"]},{"key":"dtime","label":"ECHO TIME","def":0.6,"fmt":["list",["1/16","1/8","3/16","1/4","3/8","1/2"]]},{"key":"dfb","label":"FEEDBACK","def":0.4,"fmt":["pct"]},{"key":"dtone","label":"TONE","def":0.5,"fmt":["exp",600,12000,"Hz"]},{"key":"dwow","label":"WOW","def":0.2,"fmt":["pct"]},{"key":"psize","label":"SIZE","def":0.6,"fmt":["pct"]},{"key":"pdamp","label":"DAMP","def":0.5,"fmt":["pct"]},{"key":"dret","label":"ECHO RET","def":0.6,"fmt":["pct"]},{"key":"pret","label":"PLATE RET","def":0.6,"fmt":["pct"]},{"key":"master","label":"MASTER","def":0.8,"fmt":["pct"]}],"ins":[["CH 1","a"],["CH 2","a"],["CH 3","a"],["CH 4","a"],["CH 5","a"],["CH 6","a"]],"outs":[["L","a"],["R","a"]],"ui":"mixer","base":30,"files":0},{"id":"monitor","name":"MONITOR","sub":"master out to Live","color":"#52d2ff","count":1,"w":150,"knobs":[{"key":"level","label":"LEVEL","def":0.8,"fmt":["pct"]},{"key":"limit","label":"LIMITER","def":1.0,"fmt":["list",["OFF","ON"]]}],"ins":[["L","a"],["R","a"],["L 2","a"],["R 2","a"]],"outs":[],"ui":"meter","base":31,"files":0},{"id":"orbit","name":"ORBIT","sub":"4 morphing LFOs, sync, cross-mod","color":"#52f2ff","count":2,"w":330,"knobs":[{"key":"r1","label":"RATE 1","def":0.55,"fmt":["orate",["8 BAR","4 BAR","2 BAR","1 BAR","1/2.","1/2","1/4.","1/2T","1/4","1/8.","1/4T","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"s1","label":"SHAPE 1","def":0,"fmt":["morph",["SINE","TRI","SAW","RAMP","SQR","PULSE","S&H","DRIFT","BOUNCE","STAIRS","PLUCK"]]},{"key":"d1","label":"DEPTH 1","def":0.9,"fmt":["lin",-1,1,""]},{"key":"r2","label":"RATE 2","def":0.4,"fmt":["orate",["8 BAR","4 BAR","2 BAR","1 BAR","1/2.","1/2","1/4.","1/2T","1/4","1/8.","1/4T","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"s2","label":"SHAPE 2","def":0.1,"fmt":["morph",["SINE","TRI","SAW","RAMP","SQR","PULSE","S&H","DRIFT","BOUNCE","STAIRS","PLUCK"]]},{"key":"d2","label":"DEPTH 2","def":0.9,"fmt":["lin",-1,1,""]},{"key":"r3","label":"RATE 3","def":0.72,"fmt":["orate",["8 BAR","4 BAR","2 BAR","1 BAR","1/2.","1/2","1/4.","1/2T","1/4","1/8.","1/4T","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"s3","label":"SHAPE 3","def":0.6,"fmt":["morph",["SINE","TRI","SAW","RAMP","SQR","PULSE","S&H","DRIFT","BOUNCE","STAIRS","PLUCK"]]},{"key":"d3","label":"DEPTH 3","def":0.8,"fmt":["lin",-1,1,""]},{"key":"r4","label":"RATE 4","def":0.3,"fmt":["orate",["8 BAR","4 BAR","2 BAR","1 BAR","1/2.","1/2","1/4.","1/2T","1/4","1/8.","1/4T","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"s4","label":"SHAPE 4","def":0.7,"fmt":["morph",["SINE","TRI","SAW","RAMP","SQR","PULSE","S&H","DRIFT","BOUNCE","STAIRS","PLUCK"]]},{"key":"d4","label":"DEPTH 4","def":0.85,"fmt":["lin",-1,1,""]},{"key":"sync","label":"CLOCK","def":1.0,"fmt":["list",["FREE","SYNC"]]},{"key":"xmod","label":"X-MOD","def":0.0,"fmt":["pct"]},{"key":"fade","label":"FADE IN","def":0.0,"fmt":["lin",0,4,"s"]},{"key":"phs","label":"PHASE SPR","def":0.0,"fmt":["pct"]},{"key":"pol","label":"POLARITY","def":0.0,"fmt":["list",["BI","UNI"]]}],"ins":[["TRIG","g"],["RATE","c"]],"outs":[["O1","c"],["O2","c"],["O3","c"],["O4","c"],["SUM","c"]],"ui":"","base":32,"files":0},{"id":"attract","name":"ATTRACTOR","sub":"strange attractors, never-repeating","color":"#a46ff0","count":2,"w":240,"knobs":[{"key":"model","label":"SYSTEM","def":0.0,"fmt":["list",["LORENZ","ROSSLER","THOMAS","LOGISTIC"]]},{"key":"speed","label":"SPEED","def":0.35,"fmt":["exp",0.02,6,"x"]},{"key":"chaos","label":"CHAOS","def":0.5,"fmt":["pct"]},{"key":"smooth","label":"SMOOTH","def":0.2,"fmt":["pct"]},{"key":"depth","label":"DEPTH","def":0.8,"fmt":["pct"]}],"ins":[["RESET","g"],["SPEED","c"]],"outs":[["X","c"],["Y","c"],["Z","c"],["CROSS","g"]],"ui":"","base":34,"files":0},{"id":"perf","name":"PERFORMER","sub":"2 lanes of 16 drawn curve steps","color":"#ffb03b","count":2,"w":420,"knobs":[{"key":"len1","label":"LENGTH 1","def":0.3333333333333333,"fmt":["list",["1/2 BAR","1 BAR","2 BAR","4 BAR"]]},{"key":"len2","label":"LENGTH 2","def":0.3333333333333333,"fmt":["list",["1/2 BAR","1 BAR","2 BAR","4 BAR"]]},{"key":"d1","label":"DEPTH 1","def":0.95,"fmt":["lin",-1,1,""]},{"key":"d2","label":"DEPTH 2","def":0.925,"fmt":["lin",-1,1,""]},{"key":"smooth","label":"SMOOTH","def":0.2,"fmt":["pct"]},{"key":"pol","label":"POLARITY","def":0.0,"fmt":["list",["UNI","BI"]]},{"key":"pre1","label":"PRESET 1","def":0.36363636363636365,"fmt":["list",["-","PUMP","GATE","RISE","WOB8","WOB16","WOB3","SWEEP","STAIRS","STUTTER","DUB","TALK"]]},{"key":"pre2","label":"PRESET 2","def":0.09090909090909091,"fmt":["list",["-","PUMP","GATE","RISE","WOB8","WOB16","WOB3","SWEEP","STAIRS","STUTTER","DUB","TALK"]]}],"ins":[["RESET","g"]],"outs":[["P1","c"],["P2","c"],["STEP1","g"],["STEP2","g"]],"ui":"perf","base":36,"files":0},{"id":"follow","name":"FOLLOWER","sub":"envelope follower, transient trigger","color":"#9ef0b7","count":2,"w":196,"knobs":[{"key":"gain","label":"GAIN","def":0.35,"fmt":["exp",0.5,12,"x"]},{"key":"speed","label":"SPEED","def":0.45,"fmt":["exp",2,40,"Hz"]},{"key":"thr","label":"THRESHOLD","def":0.5,"fmt":["pct"]}],"ins":[["IN","a"]],"outs":[["ENV","c"],["INV","c"],["TRIG","g"]],"ui":"","base":38,"files":0},{"id":"build","name":"BUILD","sub":"riser over 1-16 bars, drop trigger","color":"#ff5fa2","count":1,"w":150,"knobs":[{"key":"bars","label":"BARS","def":0.5,"fmt":["list",["1","2","4","8","16"]]},{"key":"curve","label":"CURVE","def":0.6,"fmt":["pct"]},{"key":"arm","label":"START","def":0.0,"fmt":["list",["WAIT","GO"]]}],"ins":[["BUILD","g"]],"outs":[["RISE","c"],["DROP","g"],["ON","g"]],"ui":"","base":40,"files":0},{"id":"slope","name":"SLOPE","sub":"rise/fall function, Serge style","color":"#3fb6c9","count":4,"w":196,"knobs":[{"key":"rise","label":"RISE","def":0.45,"fmt":["exp",3,12000,"ms"]},{"key":"fall","label":"FALL","def":0.55,"fmt":["exp",3,12000,"ms"]},{"key":"shape","label":"SHAPE","def":0.5,"fmt":["lin",-1,1,""]},{"key":"cycle","label":"CYCLE","def":1.0,"fmt":["list",["OFF","ON"]]},{"key":"level","label":"LEVEL","def":0.95,"fmt":["lin",-1,1,""]}],"ins":[["TRIG","g"],["TIME","c"]],"outs":[["OUT","c"],["EOR","g"],["EOC","g"]],"ui":"","base":41,"files":0},{"id":"workout","name":"WORKOUT","sub":"8 clocks: divide, multiply, euclid, chance","color":"#ffb03b","count":2,"w":420,"knobs":[{"key":"r1","label":"RATE 1","def":0.2222222222222222,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r2","label":"RATE 2","def":0.4444444444444444,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r3","label":"RATE 3","def":0.5555555555555556,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r4","label":"RATE 4","def":0.7777777777777778,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r5","label":"RATE 5","def":0.6666666666666666,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r6","label":"RATE 6","def":0.3333333333333333,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r7","label":"RATE 7","def":0.1111111111111111,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"r8","label":"RATE 8","def":0.7777777777777778,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"e1","label":"EUC 1","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e2","label":"EUC 2","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e3","label":"EUC 3","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e4","label":"EUC 4","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e5","label":"EUC 5","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e6","label":"EUC 6","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e7","label":"EUC 7","def":0.0,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"e8","label":"EUC 8","def":0.3333333333333333,"fmt":["list",["OFF","1","2","3","4","5","6","7","8","9","10","11","12","13","14","15"]]},{"key":"p1","label":"PROB 1","def":1.0,"fmt":["pct"]},{"key":"p2","label":"PROB 2","def":1.0,"fmt":["pct"]},{"key":"p3","label":"PROB 3","def":1.0,"fmt":["pct"]},{"key":"p4","label":"PROB 4","def":1.0,"fmt":["pct"]},{"key":"p5","label":"PROB 5","def":1.0,"fmt":["pct"]},{"key":"p6","label":"PROB 6","def":1.0,"fmt":["pct"]},{"key":"p7","label":"PROB 7","def":1.0,"fmt":["pct"]},{"key":"p8","label":"PROB 8","def":1.0,"fmt":["pct"]},{"key":"shift","label":"SHIFT","def":0.0,"fmt":["int",0,15,""]}],"ins":[["CLK","g"],["RST","g"]],"outs":[["O1","g"],["O2","g"],["O3","g"],["O4","g"],["O5","g"],["O6","g"],["O7","g"],["O8","g"]],"ui":"","base":45,"files":0},{"id":"marbles","name":"MARBLES","sub":"random gates and voltages, deja vu","color":"#4fd0d8","count":2,"w":330,"knobs":[{"key":"div","label":"RATE","def":0.3333333333333333,"fmt":["list",["1/16","1/8","1/4","1/2"]]},{"key":"jitter","label":"JITTER","def":0.1,"fmt":["pct"]},{"key":"tbias","label":"T BIAS","def":0.5,"fmt":["pct"]},{"key":"deja","label":"DEJA VU","def":0.5,"fmt":["pct"]},{"key":"len","label":"LOOP","def":0.4666666666666667,"fmt":["int",1,16,""]},{"key":"spread","label":"SPREAD","def":0.5,"fmt":["pct"]},{"key":"xbias","label":"X BIAS","def":0.5,"fmt":["pct"]},{"key":"steps","label":"STEPS","def":0.5,"fmt":["list",["SMOOTH","STEPPED","QUANT"]]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"root","label":"ROOT","def":0.8181818181818182,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]},{"key":"range","label":"RANGE","def":0.2,"fmt":["lin",0.25,4,"oct"]}],"ins":[["CLK","g"],["RST","g"],["QIN","c"]],"outs":[["T1","g"],["T2","g"],["T3","g"],["X1","c"],["X2","c"],["X3","c"],["QOUT","c"]],"ui":"","base":47,"files":0},{"id":"entropy","name":"ENTROPY","sub":"noise-driven shift register sequencer","color":"#9c7bff","count":2,"w":330,"knobs":[{"key":"dens","label":"DENSITY","def":0.6,"fmt":["pct"]},{"key":"lock","label":"LOCK","def":0.5,"fmt":["pct"]},{"key":"len","label":"LOOP","def":0.65,"fmt":["list",["2","3","4","5","6","7","8","10","12","16"]]},{"key":"color","label":"NOISE","def":0.3333333333333333,"fmt":["list",["WHITE","PINK","BROWN","CHAOS"]]},{"key":"range","label":"RANGE","def":0.3,"fmt":["lin",0.1,3,"oct"]},{"key":"scale","label":"SCALE","def":0.7142857142857143,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]},{"key":"div","label":"DIV","def":0.0,"fmt":["list",["1","2","3","4","8"]]},{"key":"slew","label":"SLEW","def":0.2,"fmt":["exp",1,1000,"ms"]}],"ins":[["CLK","g"],["RST","g"]],"outs":[["PITCH","c"],["GATE","g"],["TRIG","g"],["CV","c"]],"ui":"","base":49,"files":0},{"id":"logic","name":"LOGIC","sub":"AND, OR, XOR, one-hot gates","color":"#7ee0a0","count":4,"w":196,"knobs":[{"key":"fn","label":"FUNCTION","def":0.0,"fmt":["list",["AND","OR","XOR","ONEHOT"]]}],"ins":[["A","g"],["B","g"],["C","g"]],"outs":[["OUT","g"],["INV","g"],["GATE","g"],["NGATE","g"]],"ui":"","base":51,"files":0},{"id":"compare","name":"COMPARE","sub":"signals to gates, window, Schmitt","color":"#7ee0a0","count":2,"w":196,"knobs":[{"key":"thr","label":"THRESH","def":0.5,"fmt":["lin",-1,1,""]},{"key":"win","label":"WINDOW","def":0.2,"fmt":["lin",0,0.5,""]},{"key":"hyst","label":"HYST","def":0.1,"fmt":["lin",0,0.5,""]}],"ins":[["A","c"],["B","c"]],"outs":[["GT","g"],["LT","g"],["WIN","g"],["UP","g"],["DOWN","g"]],"ui":"","base":55,"files":0},{"id":"edge","name":"EDGE","sub":"rise, fall and both-edge triggers","color":"#7ee0a0","count":2,"w":196,"knobs":[{"key":"width","label":"WIDTH","def":0.0,"fmt":["exp",4,2000,"ms"]},{"key":"inv","label":"INVERT","def":0.0,"fmt":["list",["OFF","ON"]]}],"ins":[["IN","g"]],"outs":[["RISE","g"],["FALL","g"],["BOTH","g"],["GATE","g"]],"ui":"","base":57,"files":0},{"id":"flip","name":"FLIP","sub":"flip-flops and latches","color":"#7ee0a0","count":2,"w":240,"knobs":[{"key":"mode1","label":"MODE 1","def":0.0,"fmt":["list",["TOGGLE","D","T","JK","SR"]]},{"key":"mode2","label":"MODE 2","def":0.0,"fmt":["list",["TOGGLE","D","T","JK","SR"]]}],"ins":[["CLK1","g"],["D1","g"],["K1","g"],["CLK2","g"],["D2","g"],["K2","g"],["RST","g"]],"outs":[["Q1","g"],["NQ1","g"],["Q2","g"],["NQ2","g"]],"ui":"","base":59,"files":0},{"id":"count","name":"COUNT","sub":"counter, divider, bits, staircase","color":"#7ee0a0","count":2,"w":240,"knobs":[{"key":"n","label":"MODULO","def":0.14285714285714285,"fmt":["int",2,16,""]},{"key":"width","label":"DIV WIDTH","def":0.0,"fmt":["list",["TRIG","HALF","FOLLOW"]]}],"ins":[["CLK","g"],["DIR","g"],["RST","g"]],"outs":[["DIV","g"],["CARRY","g"],["B1","g"],["B2","g"],["B4","g"],["B8","g"],["STEP","c"]],"ui":"","base":61,"files":0},{"id":"timing","name":"TIMING","sub":"delay, stretch, one-shot, ratchet, mask","color":"#7ee0a0","count":2,"w":240,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["DELAY","STRETCH","ONESHOT","RATCHET","MASK"]]},{"key":"time","label":"TIME","def":0.55,"fmt":["exp",5,2000,"ms"]},{"key":"sync","label":"SYNC","def":0.3333333333333333,"fmt":["list",["FREE","1/32","1/16","1/8","1/4","1/2","1 BAR"]]},{"key":"count","label":"COUNT","def":0.2,"fmt":["list",["2","3","4","5","6","8"]]},{"key":"mask","label":"MASK","def":0.1,"fmt":["list",["xxxx","x.x.","x...",".x.x","xx.x","x..x..x.","x.xx.x..",".xxx","x.......","xxxxxxxxxxxx.x.x","x...x...x...xxxx"]]},{"key":"retrig","label":"RETRIG","def":0.0,"fmt":["list",["OFF","ON"]]}],"ins":[["IN","g"],["CLK","g"]],"outs":[["OUT","g"],["EOG","g"]],"ui":"","base":63,"files":0},{"id":"titan","name":"TITAN","sub":"dual wavetable bass, wobble engine","color":"#ff3f7a","count":2,"w":520,"knobs":[{"key":"t1","label":"TABLE A","def":0.2,"fmt":["list",["SAW>SQR","GROWL","YOI","METAL","SYNC","SUPER"]]},{"key":"p1","label":"POS A","def":0.3,"fmt":["pct"]},{"key":"t2","label":"TABLE B","def":0.0,"fmt":["list",["SAW>SQR","GROWL","YOI","METAL","SYNC","SUPER"]]},{"key":"p2","label":"POS B","def":0.2,"fmt":["pct"]},{"key":"mix2","label":"OSC B","def":0.4,"fmt":["pct"]},{"key":"uni","label":"UNISON","def":0.35,"fmt":["lin",0,40,"c"]},{"key":"sub","label":"SUB","def":0.5,"fmt":["pct"]},{"key":"flt","label":"FILTER","def":0.0,"fmt":["list",["LP24","BP","HP","NOTCH"]]},{"key":"cut","label":"CUTOFF","def":0.38,"fmt":["exp",40,14000,"Hz"]},{"key":"res","label":"RESO","def":0.35,"fmt":["pct"]},{"key":"env","label":"ENV AMT","def":0.2,"fmt":["pct"]},{"key":"dec","label":"DECAY","def":0.4,"fmt":["exp",30,2000,"ms"]},{"key":"wrate","label":"WOB RATE","def":0.5555555555555556,"fmt":["list",["4BAR","2BAR","BAR","1/2","1/4","1/8","1/8T","1/16","1/16T","1/32"]]},{"key":"wcut","label":"WOB>CUT","def":0.55,"fmt":["pct"]},{"key":"wpos","label":"WOB>POS","def":0.35,"fmt":["pct"]},{"key":"wshape","label":"WOB SHAPE","def":0.0,"fmt":["list",["SINE","TRI","SAW","SQR"]]},{"key":"drive","label":"DRIVE","def":0.45,"fmt":["pct"]},{"key":"glide","label":"GLIDE","def":0.2,"fmt":["exp",1,400,"ms"]},{"key":"level","label":"LEVEL","def":0.6,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["VEL","c"],["WOB","c"],["CUT","c"]],"outs":[["OUT","a"],["WOB","c"],["ENV","c"]],"ui":"","base":65,"files":0},{"id":"bodies","name":"BODIES","sub":"modal physical resonator","color":"#e8b04a","count":2,"w":330,"knobs":[{"key":"model","label":"BODY","def":0.25,"fmt":["list",["STRING","MARIMBA","MEMBRANE","GLASS","TUBE"]]},{"key":"bright","label":"BRIGHT","def":0.6,"fmt":["pct"]},{"key":"decay","label":"DECAY","def":0.4,"fmt":["pct"]},{"key":"pos","label":"STRIKE POS","def":0.3,"fmt":["pct"]},{"key":"struct","label":"STRUCTURE","def":0.2,"fmt":["pct"]},{"key":"damp","label":"DAMPING","def":0.2,"fmt":["pct"]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]},{"key":"level","label":"LEVEL","def":0.65,"fmt":["pct"]}],"ins":[["PITCH","c"],["TRIG","g"],["VEL","c"],["DECAY","c"],["EXC","a"]],"outs":[["OUT","a"],["EXC","a"]],"ui":"","base":67,"files":0},{"id":"geiger","name":"GEIGER","sub":"radioactive trigger source","color":"#d6e04a","count":2,"w":240,"knobs":[{"key":"src","label":"SOURCE","def":0.5714285714285714,"fmt":["list",["BACKGROUND","BANANAS","GRANITE","RADON","U-GLASS","FIESTAWARE","TRINITITE","CORE"]]},{"key":"level","label":"EXPOSURE","def":0.5,"fmt":["exp",0.1,4,"x"]},{"key":"burst","label":"BURST","def":0.25,"fmt":["pct"]},{"key":"tone","label":"TONE","def":0.6,"fmt":["exp",600,9000,"Hz"]},{"key":"vol","label":"CLICK","def":0.6,"fmt":["pct"]}],"ins":[["RATE","c"]],"outs":[["AUDIO","a"],["TRIG","g"],["CV","c"]],"ui":"","base":69,"files":0},{"id":"vcfq","name":"VCF-Q","sub":"variable-Q resonant filter","color":"#3fb6c9","count":4,"w":196,"knobs":[{"key":"freq","label":"FREQ","def":0.55,"fmt":["exp",30,14000,"Hz"]},{"key":"q","label":"Q","def":0.55,"fmt":["exp",0.3,40,""]},{"key":"mode","label":"MODE","def":0.3333333333333333,"fmt":["list",["LP","BP","HP","NOTCH"]]},{"key":"level","label":"LEVEL","def":0.8,"fmt":["pct"]}],"ins":[["IN","a"],["CV","c"],["Q","c"]],"outs":[["OUT","a"]],"ui":"","base":71,"files":0},{"id":"lpg","name":"LPG DUO","sub":"dual vactrol low-pass gate","color":"#9fd4a8","count":2,"w":280,"knobs":[{"key":"d1","label":"DECAY 1","def":0.4,"fmt":["exp",60,3000,"ms"]},{"key":"m1","label":"MODE 1","def":0.5,"fmt":["list",["LP","COMBO","VCA"]]},{"key":"f1","label":"PING 1","def":0.45,"fmt":["exp",40,2000,"Hz"]},{"key":"d2","label":"DECAY 2","def":0.3,"fmt":["exp",60,3000,"ms"]},{"key":"m2","label":"MODE 2","def":0.5,"fmt":["list",["LP","COMBO","VCA"]]},{"key":"f2","label":"PING 2","def":0.6,"fmt":["exp",40,2000,"Hz"]},{"key":"res","label":"RESO","def":0.3,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.8,"fmt":["pct"]}],"ins":[["IN1","a"],["TRIG1","g"],["CV1","c"],["IN2","a"],["TRIG2","g"],["CV2","c"]],"outs":[["OUT1","a"],["OUT2","a"],["MIX","a"],["VAC1","c"],["VAC2","c"]],"ui":"","base":75,"files":0},{"id":"mantle","name":"MANTLE","sub":"four-voice breathing drone","color":"#7a9cff","count":2,"w":420,"knobs":[{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"voicing","label":"VOICING","def":0.0,"fmt":["list",["OPEN","TRIAD","SUS","CLUSTER","OCTAVES","NINTH"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",2,4,""]},{"key":"color","label":"COLOUR","def":0.3,"fmt":["pct"]},{"key":"beat","label":"BEATING","def":0.35,"fmt":["lin",0,14,"c"]},{"key":"drift","label":"DRIFT","def":0.3,"fmt":["pct"]},{"key":"breath","label":"BREATHE","def":0.45,"fmt":["pct"]},{"key":"rate","label":"BREATH","def":0.55,"fmt":["exp",2.5,100,"s"]},{"key":"tone","label":"TONE","def":0.45,"fmt":["exp",150,4000,"Hz"]},{"key":"air","label":"AIR","def":0.12,"fmt":["pct"]},{"key":"sub","label":"SUB","def":0.25,"fmt":["pct"]},{"key":"glide","label":"GLIDE","def":0.5,"fmt":["exp",100,8000,"ms"]},{"key":"width","label":"WIDTH","def":0.6,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.6,"fmt":["pct"]}],"ins":[["PITCH","c"],["NEXT","g"],["TONE","c"]],"outs":[["L","a"],["R","a"],["BREATH","c"]],"ui":"","base":77,"files":0},{"id":"facet","name":"FACET","sub":"4-operator FM voice, 8 algorithms","color":"#5fd0e8","count":2,"w":420,"knobs":[{"key":"alg","label":"ALGORITHM","def":0.0,"fmt":["list",["STACK","Y","2 PAIRS","BRANCH","3 TO 1","STACK+2","PAIR+1","ORGAN"]]},{"key":"r2","label":"RATIO 2","def":0.3333333333333333,"fmt":["list",["0.5","1","1.5","2","3","4","5","7","9","14"]]},{"key":"r3","label":"RATIO 3","def":0.1111111111111111,"fmt":["list",["0.5","1","1.5","2","3","4","5","7","9","14"]]},{"key":"r4","label":"RATIO 4","def":0.4444444444444444,"fmt":["list",["0.5","1","1.5","2","3","4","5","7","9","14"]]},{"key":"fb","label":"FEEDBACK","def":0.2,"fmt":["pct"]},{"key":"bright","label":"BRIGHTNESS","def":0.45,"fmt":["pct"]},{"key":"velfm","label":"VEL>FM","def":0.4,"fmt":["pct"]},{"key":"atk","label":"ATTACK","def":0.1,"fmt":["exp",1,1500,"ms"]},{"key":"dec","label":"DECAY","def":0.5,"fmt":["exp",10,4000,"ms"]},{"key":"sus","label":"SUSTAIN","def":0.5,"fmt":["pct"]},{"key":"rel","label":"RELEASE","def":0.4,"fmt":["exp",20,3000,"ms"]},{"key":"mdec","label":"MOD DECAY","def":0.45,"fmt":["exp",10,4000,"ms"]},{"key":"tone","label":"TONE","def":0.6,"fmt":["exp",300,7000,"Hz"]},{"key":"oct","label":"OCTAVE","def":0.6666666666666666,"fmt":["int",-2,1,"oct"]},{"key":"level","label":"LEVEL","def":0.65,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["VEL","c"],["BRIGHT","c"]],"outs":[["OUT","a"],["ENV","c"]],"ui":"","base":79,"files":0},{"id":"helix","name":"HELIX","sub":"complex oscillator, FM, folder, timbre sequence","color":"#c86bff","count":2,"w":420,"knobs":[{"key":"ratio","label":"RATIO","def":0.42857142857142855,"fmt":["list",["1/2","1","3/2","2","5/2","3","7/2","4"]]},{"key":"fine","label":"FINE","def":0.5,"fmt":["lin",-100,100,"c"]},{"key":"mwave","label":"MOD WAVE","def":0.0,"fmt":["list",["SINE","TRI","SAW"]]},{"key":"fm","label":"FM INDEX","def":0.25,"fmt":["pct"]},{"key":"timbre","label":"TIMBRE","def":0.25,"fmt":["pct"]},{"key":"sym","label":"SYMMETRY","def":0.5,"fmt":["lin",-100,100,"%"]},{"key":"seqamt","label":"SEQ DEPTH","def":0.45,"fmt":["pct"]},{"key":"seqlen","label":"SEQ LEN","def":0.3333333333333333,"fmt":["list",["4","8","12","16"]]},{"key":"tone","label":"TONE","def":0.55,"fmt":["exp",300,7000,"Hz"]},{"key":"env","label":"ENVELOPE","def":0.0,"fmt":["list",["PLUCK","GATE","DRONE"]]},{"key":"decay","label":"DECAY","def":0.35,"fmt":["exp",50,2500,"ms"]},{"key":"glide","label":"GLIDE","def":0.0,"fmt":["exp",1,400,"ms"]},{"key":"oct","label":"OCTAVE","def":0.6666666666666666,"fmt":["int",-2,1,"oct"]},{"key":"level","label":"LEVEL","def":0.65,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["FM","a"],["TIMBRE","c"],["NEW","g"]],"outs":[["OUT","a"],["MOD","a"],["ENV","c"]],"ui":"","base":81,"files":0},{"id":"reel","name":"REEL","sub":"tape-replay keyboard: strings, flutes, choir","color":"#c98b4a","count":2,"w":420,"knobs":[{"key":"tape","label":"TAPE","def":0.0,"fmt":["list",["STRINGS","CELLO","FLUTE","CHOIR","BRASS","ORGAN"]]},{"key":"chord","label":"CHORD","def":0.0,"fmt":["list",["OFF","OCT","5TH","MAJ","MIN","SUS"]]},{"key":"att","label":"ATTACK","def":0.4,"fmt":["exp",0.3,3,"x"]},{"key":"rel","label":"RELEASE","def":0.45,"fmt":["exp",50,3000,"ms"]},{"key":"len","label":"TAPE LEN","def":0.6,"fmt":["lin",2,12,"s"]},{"key":"wow","label":"WOW","def":0.25,"fmt":["pct"]},{"key":"flut","label":"FLUTTER","def":0.15,"fmt":["pct"]},{"key":"age","label":"AGE","def":0.3,"fmt":["pct"]},{"key":"tone","label":"TONE","def":0.7,"fmt":["exp",400,12800,"Hz"]},{"key":"oct","label":"OCTAVE","def":0.6666666666666666,"fmt":["int",-2,1,"oct"]},{"key":"level","label":"LEVEL","def":0.65,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["WOW","c"],["TONE","c"]],"outs":[["OUT","a"],["ENV","c"]],"ui":"","base":83,"files":0},{"id":"halls","name":"HALLS","sub":"algorithmic reverb, 6 spaces, shimmer","color":"#6fa8ff","count":2,"w":420,"knobs":[{"key":"type","label":"SPACE","def":0.2,"fmt":["list",["ROOM","HALL","PLATE","CHAMBER","CATHEDRAL","CLOUD"]]},{"key":"decay","label":"DECAY","def":0.52,"fmt":["exp",0.2,16,"s"]},{"key":"size","label":"SIZE","def":0.5,"fmt":["pct"]},{"key":"damp","label":"DAMPING","def":0.45,"fmt":["pct"]},{"key":"pre","label":"PRE-DELAY","def":0.3,"fmt":["lin",0,250,"ms"]},{"key":"tone","label":"TONE","def":0.62,"fmt":["exp",800,18000,"Hz"]},{"key":"locut","label":"LOW CUT","def":0.35,"fmt":["exp",20,1000,"Hz"]},{"key":"mod","label":"MOTION","def":0.25,"fmt":["pct"]},{"key":"shim","label":"SHIMMER","def":0.0,"fmt":["lin",0,80,"%"]},{"key":"width","label":"WIDTH","def":0.47,"fmt":["lin",0,150,"%"]},{"key":"mix","label":"MIX","def":0.35,"fmt":["pct"]}],"ins":[["L","a"],["R","a"]],"outs":[["L","a"],["R","a"]],"ui":"","base":85,"files":0},{"id":"echoes","name":"ECHOES","sub":"tape, digital, ping-pong, multi-head, cloud","color":"#ffb347","count":2,"w":420,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["TAPE","DIGITAL","PING-PONG","MULTI","CLOUD"]]},{"key":"sync","label":"SYNC","def":1.0,"fmt":["list",["FREE","SYNC"]]},{"key":"div","label":"DIVISION","def":0.4444444444444444,"fmt":["list",["1/32","1/16","1/16.","1/8","1/8.","1/4","1/4.","1/2","1/2.","1 BAR"]]},{"key":"time","label":"FREE TIME","def":0.57,"fmt":["exp",20,2000,"ms"]},{"key":"fb","label":"FEEDBACK","def":0.38,"fmt":["lin",0,110,"%"]},{"key":"wow","label":"WOW","def":0.25,"fmt":["pct"]},{"key":"drive","label":"SATURATE","def":0.3,"fmt":["pct"]},{"key":"tone","label":"TONE","def":0.55,"fmt":["exp",600,16000,"Hz"]},{"key":"locut","label":"LOW CUT","def":0.4,"fmt":["exp",20,1500,"Hz"]},{"key":"duck","label":"DUCK","def":0.2,"fmt":["pct"]},{"key":"freeze","label":"FREEZE","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"mix","label":"MIX","def":0.35,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["TIME","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":87,"files":0},{"id":"ensemble","name":"ENSEMBLE","sub":"chorus, strings, dimension, flanger, through-zero","color":"#7fe0c8","count":2,"w":330,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["CHORUS","STRINGS","DIMENSION","FLANGER","TZ FLANGE"]]},{"key":"rate","label":"RATE","def":0.38,"fmt":["exp",0.03,12,"Hz"]},{"key":"depth","label":"DEPTH","def":0.6,"fmt":["pct"]},{"key":"fb","label":"FEEDBACK","def":0.5,"fmt":["lin",-95,95,"%"]},{"key":"width","label":"WIDTH","def":0.8,"fmt":["pct"]},{"key":"mix","label":"MIX","def":0.5,"fmt":["pct"]}],"ins":[["L","a"],["R","a"]],"outs":[["L","a"],["R","a"]],"ui":"","base":89,"files":0},{"id":"phaser","name":"PHASE 12","sub":"4-12 stage stereo phaser, LFO or envelope","color":"#b48cff","count":2,"w":420,"knobs":[{"key":"stages","label":"STAGES","def":0.6666666666666666,"fmt":["list",["4","6","8","12"]]},{"key":"rate","label":"RATE","def":0.35,"fmt":["exp",0.02,10,"Hz"]},{"key":"depth","label":"DEPTH","def":0.7,"fmt":["pct"]},{"key":"center","label":"CENTER","def":0.45,"fmt":["exp",120,4000,"Hz"]},{"key":"spread","label":"SPREAD","def":0.35,"fmt":["pct"]},{"key":"regen","label":"REGEN","def":0.47,"fmt":["lin",0,85,"%"]},{"key":"stereo","label":"STEREO","def":0.5,"fmt":["lin",0,180,"deg"]},{"key":"shape","label":"SHAPE","def":0.0,"fmt":["list",["SINE","TRI"]]},{"key":"src","label":"SWEEP","def":0.0,"fmt":["list",["LFO","ENV"]]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["SWEEP","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":91,"files":0},{"id":"heat","name":"HEAT","sub":"tube, tape, fuzz, folder, rectifier, crusher","color":"#ff6a3d","count":2,"w":330,"knobs":[{"key":"model","label":"MODEL","def":0.0,"fmt":["list",["TUBE","TAPE","FUZZ","FOLD","RECT","CRUSH"]]},{"key":"drive","label":"DRIVE","def":0.35,"fmt":["pct"]},{"key":"bias","label":"BIAS","def":0.5,"fmt":["lin",-1,1,""]},{"key":"bits","label":"BITS","def":0.55,"fmt":["lin",1,12,""]},{"key":"rate","label":"SAMPLE RATE","def":1.0,"fmt":["exp",300,24000,"Hz"]},{"key":"tight","label":"TIGHT","def":0.2,"fmt":["exp",20,800,"Hz"]},{"key":"tone","label":"TONE","def":0.7,"fmt":["lin",-1,1,""]},{"key":"level","label":"LEVEL","def":0.6,"fmt":["pct"]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["DRIVE","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":93,"files":0},{"id":"bode","name":"BODE","sub":"frequency shifter, ring mod, spiral feedback","color":"#e8e05a","count":2,"w":330,"knobs":[{"key":"shift","label":"SHIFT","def":0.56,"fmt":["lin",-500,500,"Hz"]},{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["SINGLE","STEREO","RING"]]},{"key":"fb","label":"SPIRAL","def":0.32,"fmt":["lin",0,95,"%"]},{"key":"dtime","label":"SPIRAL TIME","def":0.55,"fmt":["exp",10,1500,"ms"]},{"key":"tone","label":"TONE","def":0.6,"fmt":["exp",500,16000,"Hz"]},{"key":"mix","label":"MIX","def":0.5,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["SHIFT","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":95,"files":0},{"id":"sympathy","name":"SYMPATHY","sub":"sympathetic strings tuned to a chord","color":"#d9a6ff","count":2,"w":420,"knobs":[{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"chord","label":"CHORD","def":0.0,"fmt":["list",["MAJ","MIN","SUS","5TH","MAJ7","MIN7","ADD9"]]},{"key":"oct","label":"OCTAVE","def":0.3333333333333333,"fmt":["int",2,5,""]},{"key":"body","label":"BODY","def":0.0,"fmt":["list",["HARP","SITAR","DRONE"]]},{"key":"decay","label":"DECAY","def":0.55,"fmt":["exp",0.2,12,"s"]},{"key":"bright","label":"BRIGHT","def":0.45,"fmt":["pct"]},{"key":"damp","label":"DAMP","def":0.4,"fmt":["pct"]},{"key":"spread","label":"SPREAD","def":0.7,"fmt":["pct"]},{"key":"excite","label":"EXCITE","def":0.25,"fmt":["lin",0,200,"%"]},{"key":"mix","label":"MIX","def":0.4,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["PITCH","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":97,"files":0},{"id":"vowel","name":"VOWEL","sub":"formant filter, A-E-I-O-U morph","color":"#ff8fb8","count":2,"w":330,"knobs":[{"key":"vowel","label":"VOWEL","def":0.0,"fmt":["pct"]},{"key":"shift","label":"FORMANT","def":0.5,"fmt":["lin",-1,1,""]},{"key":"res","label":"RESO","def":0.45,"fmt":["exp",0.5,4,""]},{"key":"drive","label":"DRIVE","def":0.35,"fmt":["exp",0.3,4,"x"]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["VOWEL","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":99,"files":0},{"id":"pump","name":"PUMP","sub":"glue, 3-band squash, sidechain pump","color":"#ff5fa2","count":2,"w":330,"knobs":[{"key":"glue","label":"GLUE","def":0.3,"fmt":["pct"]},{"key":"ott","label":"SQUASH","def":0.0,"fmt":["pct"]},{"key":"pump","label":"PUMP","def":0.0,"fmt":["pct"]},{"key":"rate","label":"PUMP RATE","def":0.3333333333333333,"fmt":["list",["1/2","1/4","1/8","1/16"]]},{"key":"rel","label":"RELEASE","def":0.5,"fmt":["exp",40,600,"ms"]},{"key":"src","label":"KEY","def":0.0,"fmt":["list",["CLOCK","TRIG"]]},{"key":"gain","label":"OUTPUT","def":0.55,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["TRIG","g"]],"outs":[["L","a"],["R","a"],["GR","c"]],"ui":"","base":101,"files":0},{"id":"stutter","name":"STUTTER","sub":"beat repeat, reverse, tape stop, backspin","color":"#ff4f4f","count":1,"w":330,"knobs":[{"key":"type","label":"TYPE","def":0.0,"fmt":["list",["REPEAT","REVERSE","TAPE STOP","BACKSPIN"]]},{"key":"chance","label":"CHANCE","def":0.25,"fmt":["pct"]},{"key":"size","label":"SLICE","def":0.3333333333333333,"fmt":["list",["1/32","1/16","1/8","1/4"]]},{"key":"len","label":"LENGTH","def":0.5,"fmt":["list",["1/4 BAR","1/2 BAR","1 BAR"]]},{"key":"gate","label":"GATE","def":0.75,"fmt":["lin",20,100,"%"]},{"key":"decay","label":"DECAY","def":0.33,"fmt":["lin",0,60,"%"]}],"ins":[["L","a"],["R","a"],["TRIG","g"]],"outs":[["L","a"],["R","a"],["ACTIVE","g"]],"ui":"","base":103,"files":0},{"id":"prism","name":"PRISM","sub":"harmonizer, cascading pitch-shift echoes","color":"#8ff0ff","count":1,"w":420,"knobs":[{"key":"i1","label":"VOICE 1","def":0.8333333333333334,"fmt":["list",["-24","-12","-7","-5","-4","-3","+3","+4","+5","+7","+12","+19","+24"]]},{"key":"i2","label":"VOICE 2","def":0.75,"fmt":["list",["-24","-12","-7","-5","-4","-3","+3","+4","+5","+7","+12","+19","+24"]]},{"key":"detune","label":"DETUNE","def":0.15,"fmt":["lin",0,40,"c"]},{"key":"lv","label":"BALANCE","def":0.5,"fmt":["pct"]},{"key":"time","label":"TIME","def":0.6,"fmt":["exp",20,1500,"ms"]},{"key":"fb","label":"CASCADE","def":0.39,"fmt":["lin",0,90,"%"]},{"key":"tone","label":"TONE","def":0.55,"fmt":["exp",800,16000,"Hz"]},{"key":"mix","label":"MIX","def":0.4,"fmt":["pct"]}],"ins":[["L","a"],["R","a"]],"outs":[["L","a"],["R","a"]],"ui":"","base":104,"files":0},{"id":"cassette","name":"CASSETTE","sub":"wow, flutter, hiss, dropouts, warped tape","color":"#c9a46b","count":2,"w":330,"knobs":[{"key":"age","label":"AGE","def":0.4,"fmt":["pct"]},{"key":"wow","label":"WOW","def":0.35,"fmt":["pct"]},{"key":"flutter","label":"FLUTTER","def":0.3,"fmt":["pct"]},{"key":"warp","label":"WARP","def":0.2,"fmt":["pct"]},{"key":"hiss","label":"HISS","def":0.15,"fmt":["pct"]},{"key":"drop","label":"DROPOUTS","def":0.15,"fmt":["pct"]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]}],"ins":[["L","a"],["R","a"]],"outs":[["L","a"],["R","a"]],"ui":"","base":105,"files":0},{"id":"horizon","name":"HORIZON","sub":"chaotic feedback network, self-oscillating drones","color":"#5a7bff","count":1,"w":330,"knobs":[{"key":"size","label":"SIZE","def":0.5,"fmt":["exp",20,600,"ms"]},{"key":"gravity","label":"GRAVITY","def":0.72,"fmt":["lin",0,108,"%"]},{"key":"damp","label":"DAMP","def":0.55,"fmt":["exp",300,14000,"Hz"]},{"key":"chaos","label":"CHAOS","def":0.2,"fmt":["pct"]},{"key":"warp","label":"WARP","def":0.3,"fmt":["pct"]},{"key":"freeze","label":"FREEZE","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"mix","label":"MIX","def":0.5,"fmt":["pct"]}],"ins":[["L","a"],["R","a"]],"outs":[["L","a"],["R","a"]],"ui":"","base":107,"files":0},{"id":"twin","name":"TWIN","sub":"stereo dual filter, spread, motion, envelope","color":"#4fd1a5","count":2,"w":420,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["LP","BP","HP"]]},{"key":"poles","label":"SLOPE","def":1.0,"fmt":["list",["12 dB","24 dB"]]},{"key":"cutoff","label":"CUTOFF","def":0.62,"fmt":["exp",60,18000,"Hz"]},{"key":"hp","label":"LOW CUT","def":0.25,"fmt":["exp",20,2000,"Hz"]},{"key":"res","label":"RESO","def":0.25,"fmt":["pct"]},{"key":"spread","label":"SPREAD","def":0.3,"fmt":["lin",0,0.75,"oct"]},{"key":"motion","label":"MOTION","def":0.2,"fmt":["pct"]},{"key":"rate","label":"RATE","def":0.3,"fmt":["exp",0.02,2,"Hz"]},{"key":"env","label":"ENV","def":0.5,"fmt":["lin",-1,1,""]},{"key":"drive","label":"DRIVE","def":0.3,"fmt":["exp",0.5,3,"x"]},{"key":"mix","label":"MIX","def":1.0,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["CUT","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":108,"files":0},{"id":"prime","name":"PRIME","sub":"rhythm generator, 4 channels, accents","color":"#e05d44","count":2,"w":420,"knobs":[{"key":"bank","label":"BANK","def":0.0,"fmt":["list",["EUCLID","NUMERIC","TIMELINE","BREAK"]]},{"key":"prime","label":"PRIME","def":0.35,"fmt":["pct"]},{"key":"len","label":"LENGTH","def":0.5,"fmt":["list",["8","12","16","24","32"]]},{"key":"f1","label":"FADER 1","def":0.5,"fmt":["pct"]},{"key":"f2","label":"FADER 2","def":0.25,"fmt":["pct"]},{"key":"f3","label":"FADER 3","def":0.4,"fmt":["pct"]},{"key":"f4","label":"FADER 4","def":0.3,"fmt":["pct"]},{"key":"prob","label":"CHANCE","def":1.0,"fmt":["pct"]}],"ins":[["CLK","g"],["RST","g"]],"outs":[["T1","g"],["T2","g"],["T3","g"],["T4","g"],["A1","g"],["A2","g"],["A3","g"],["A4","g"]],"ui":"","base":110,"files":0},{"id":"terrain","name":"TERRAIN","sub":"topographic drum map: kick, snare, hats","color":"#c8a24a","count":2,"w":330,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["MAP","EUCLID"]]},{"key":"x","label":"MAP X","def":0.2,"fmt":["list",["FOUR","DRIVE","BROKEN","BREAK","HALF"]]},{"key":"y","label":"MAP Y","def":0.35,"fmt":["pct"]},{"key":"chaos","label":"CHAOS","def":0.1,"fmt":["pct"]},{"key":"fk","label":"KICK FILL","def":0.5,"fmt":["pct"]},{"key":"fs","label":"SNARE FILL","def":0.5,"fmt":["pct"]},{"key":"fh","label":"HAT FILL","def":0.6,"fmt":["pct"]}],"ins":[["CLK","g"],["RST","g"]],"outs":[["KICK","g"],["SNARE","g"],["HATS","g"],["ACCENT","g"]],"ui":"","base":112,"files":0},{"id":"tumbler","name":"TUMBLER","sub":"bit-counter melodies, 3 dividers","color":"#7ec8ff","count":2,"w":330,"knobs":[{"key":"diva","label":"BIT A","def":0.0,"fmt":["list",["/1","/2","/3","/4","/5","/6","/7","/8"]]},{"key":"divb","label":"BIT B","def":0.2857142857142857,"fmt":["list",["/1","/2","/3","/4","/5","/6","/7","/8"]]},{"key":"divc","label":"BIT C","def":0.5714285714285714,"fmt":["list",["/1","/2","/3","/4","/5","/6","/7","/8"]]},{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]},{"key":"gate","label":"GATE","def":0.5,"fmt":["lin",10,100,"%"]},{"key":"prob","label":"CHANCE","def":1.0,"fmt":["pct"]}],"ins":[["CLK","g"],["RST","g"],["INH","g"]],"outs":[["PITCH","c"],["GATE","g"],["TRIG","g"],["HALF","g"],["BITS","c"]],"ui":"","base":114,"files":0},{"id":"weave","name":"WEAVE","sub":"dual arpeggiator: one chord, two patterns","color":"#a0e86f","count":2,"w":420,"knobs":[{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"chord","label":"CHORD","def":0.0,"fmt":["list",["TRIAD","7TH","SUS","9TH","POWER"]]},{"key":"pat1","label":"PATTERN 1","def":0.0,"fmt":["list",["UP","DOWN","UP-DOWN","CONVERGE","RANDOM","THUMB"]]},{"key":"pat2","label":"PATTERN 2","def":0.4,"fmt":["list",["UP","DOWN","UP-DOWN","CONVERGE","RANDOM","THUMB"]]},{"key":"oct1","label":"RANGE 1","def":0.5,"fmt":["int",1,3,"oct"]},{"key":"oct2","label":"RANGE 2","def":0.0,"fmt":["int",1,3,"oct"]},{"key":"div2","label":"CLOCK 2","def":0.3333333333333333,"fmt":["list",["1:1","1:2","1:3","1:4"]]},{"key":"glen","label":"GATE LEN","def":0.5,"fmt":["lin",10,100,"%"]},{"key":"drop2","label":"VOICE 2","def":0.5,"fmt":["int",-2,2,"oct"]}],"ins":[["CLK","g"],["RST","g"],["TRANSP","c"],["DEG","c"]],"outs":[["PITCH1","c"],["GATE1","g"],["PITCH2","c"],["GATE2","g"],["WRAP1","g"],["WRAP2","g"]],"ui":"","base":116,"files":0},{"id":"grains","name":"GRAINS","sub":"granular texture, freeze, spray, feedback","color":"#d9c48f","count":2,"w":420,"knobs":[{"key":"size","label":"SIZE","def":0.45,"fmt":["exp",10,500,"ms"]},{"key":"dens","label":"DENSITY","def":0.5,"fmt":["exp",1,60,"/s"]},{"key":"pos","label":"POSITION","def":0.2,"fmt":["pct"]},{"key":"spray","label":"SPRAY","def":0.3,"fmt":["pct"]},{"key":"pitch","label":"PITCH","def":0.5,"fmt":["lin",-24,24,"st"]},{"key":"prand","label":"PITCH RND","def":0.0,"fmt":["pct"]},{"key":"freeze","label":"FREEZE","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"fb","label":"FEEDBACK","def":0.0,"fmt":["lin",0,90,"%"]},{"key":"width","label":"WIDTH","def":0.6,"fmt":["pct"]},{"key":"mix","label":"MIX","def":0.6,"fmt":["pct"]}],"ins":[["IN","a"],["TRIG","g"],["PITCH","c"],["POS","c"]],"outs":[["L","a"],["R","a"]],"ui":"","base":118,"files":0},{"id":"glacier","name":"GLACIER","sub":"extreme time-stretch, 2-40x, spectral smear","color":"#9ad8ff","count":1,"w":420,"knobs":[{"key":"stretch","label":"STRETCH","def":0.5,"fmt":["exp",2,40,"x"]},{"key":"win","label":"SMEAR","def":0.6666666666666666,"fmt":["list",["100ms","250ms","500ms","1s"]]},{"key":"take","label":"TAKE","def":0.5,"fmt":["list",["2s","4s","8s"]]},{"key":"auto","label":"REGRAB","def":0.6666666666666666,"fmt":["list",["OFF","4 BAR","8 BAR","16 BAR"]]},{"key":"drift","label":"DRIFT","def":0.2,"fmt":["pct"]},{"key":"tone","label":"TONE","def":0.6,"fmt":["exp",400,6000,"Hz"]},{"key":"dry","label":"DRY","def":0.0,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.7,"fmt":["pct"]}],"ins":[["IN","a"],["GRAB","g"]],"outs":[["L","a"],["R","a"]],"ui":"","base":120,"files":0},{"id":"lattice","name":"LATTICE","sub":"4x4 matrix mixer with feedback loop","color":"#ffd166","count":1,"w":420,"knobs":[{"key":"g00","label":"1>1","def":1.0,"fmt":["lin",-1,1,""]},{"key":"g01","label":"2>1","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g02","label":"3>1","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g03","label":"4>1","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g10","label":"1>2","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g11","label":"2>2","def":1.0,"fmt":["lin",-1,1,""]},{"key":"g12","label":"3>2","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g13","label":"4>2","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g20","label":"1>3","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g21","label":"2>3","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g22","label":"3>3","def":1.0,"fmt":["lin",-1,1,""]},{"key":"g23","label":"4>3","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g30","label":"1>4","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g31","label":"2>4","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g32","label":"3>4","def":0.0,"fmt":["lin",-1,1,""]},{"key":"g33","label":"4>4","def":1.0,"fmt":["lin",-1,1,""]},{"key":"loop","label":"LOOP","def":0.25,"fmt":["exp",3,300,"ms"]},{"key":"drive","label":"DRIVE","def":0.3,"fmt":["exp",0.5,3,"x"]},{"key":"tone","label":"TONE","def":0.8,"fmt":["exp",500,9000,"Hz"]},{"key":"level","label":"LEVEL","def":0.75,"fmt":["pct"]}],"ins":[["IN1","a"],["IN2","a"],["IN3","a"],["IN4","a"]],"outs":[["OUT1","a"],["OUT2","a"],["OUT3","a"],["OUT4","a"]],"ui":"","base":121,"files":0},{"id":"cipher","name":"CIPHER","sub":"12-band vocoder with a built-in voice","color":"#ff7ad9","count":1,"w":420,"knobs":[{"key":"shift","label":"SHIFT","def":0.5,"fmt":["exp",0.5,2,"x"]},{"key":"q","label":"SHARP","def":0.55,"fmt":["exp",2,14,""]},{"key":"react","label":"REACT","def":0.55,"fmt":["exp",4,60,"Hz"]},{"key":"hiss","label":"HISS","def":0.25,"fmt":["pct"]},{"key":"int","label":"VOICE","def":0.7,"fmt":["pct"]},{"key":"wave","label":"WAVE","def":0.0,"fmt":["list",["SAW","PULSE","BUZZ"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-1,1,"oct"]},{"key":"tone","label":"TONE","def":0.7,"fmt":["exp",1500,7000,"Hz"]},{"key":"dry","label":"DRY","def":0.0,"fmt":["pct"]},{"key":"hold","label":"FREEZE","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"level","label":"LEVEL","def":0.7,"fmt":["pct"]}],"ins":[["MOD","a"],["CAR","a"],["PITCH","c"],["GATE","g"]],"outs":[["OUT","a"],["ENV","c"]],"ui":"","base":122,"files":0},{"id":"sampler","name":"SAMPLER","sub":"your own sounds: keys, chops, one-shots","color":"#d8a24a","count":2,"w":420,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["KEYS","CHOP","ONE-SHOT"]]},{"key":"root","label":"ROOT","def":0.5,"fmt":["note",0,120]},{"key":"slices","label":"SLICES","def":0.4838709677419355,"fmt":["int",1,32,""]},{"key":"start","label":"START","def":0.0,"fmt":["pct"]},{"key":"end","label":"END","def":1.0,"fmt":["pct"]},{"key":"pitch","label":"PITCH","def":0.5,"fmt":["lin",-24,24,"st"]},{"key":"att","label":"ATTACK","def":0.1,"fmt":["exp",1,2000,"ms"]},{"key":"rel","label":"RELEASE","def":0.45,"fmt":["exp",5,4000,"ms"]},{"key":"loop","label":"LOOP","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"rev","label":"REVERSE","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"fit","label":"FIT","def":0.0,"fmt":["list",["OFF","TEMPO"]]},{"key":"tone","label":"TONE","def":0.9,"fmt":["exp",200,18000,"Hz"]},{"key":"drive","label":"DRIVE","def":0.0,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.75,"fmt":["pct"]}],"ins":[["PITCH","c"],["GATE","g"],["SLICE","c"],["VEL","c"],["START","c"]],"outs":[["L","a"],["R","a"],["ENV","c"],["EOC","g"]],"ui":"","base":123,"files":1},{"id":"cdj","name":"CDJ DECKS","sub":"two decks, sync, hot cues, loops, fx, crossfader","color":"#e0533d","count":1,"w":1000,"knobs":[{"key":"playA","label":"PLAY A","def":0.0,"fmt":["list",["STOP","PLAY"]]},{"key":"syncA","label":"SYNC A","def":1.0,"fmt":["list",["OFF","SYNC"]]},{"key":"klockA","label":"KEY LOCK A","def":1.0,"fmt":["list",["OFF","LOCK"]]},{"key":"quantA","label":"QUANTIZE A","def":1.0,"fmt":["list",["OFF","ON"]]},{"key":"revA","label":"REVERSE A","def":0.0,"fmt":["list",["OFF","REV"]]},{"key":"pflA","label":"HP CUE A","def":0.0,"fmt":["list",["OFF","HP"]]},{"key":"pitchA","label":"PITCH A","def":0.5,"fmt":["cdjpitch"]},{"key":"keyA","label":"KEY A","def":0.5,"fmt":["int",-6,6,"st"]},{"key":"spdA","label":"SPEED A","def":0.5,"fmt":["cdjspd",9]},{"key":"sprA","label":"SPD RNG A","def":0.6365,"fmt":["cdjspr"]},{"key":"trimA","label":"TRIM A","def":0.5,"fmt":["lin",-12,12,"dB"]},{"key":"hiA","label":"HIGH A","def":0.5,"fmt":["cdjeq"]},{"key":"midA","label":"MID A","def":0.5,"fmt":["cdjeq"]},{"key":"lowA","label":"LOW A","def":0.5,"fmt":["cdjeq"]},{"key":"filtA","label":"FILTER A","def":0.5,"fmt":["cdjfilt"]},{"key":"volA","label":"FADER A","def":0.8,"fmt":["pct"]},{"key":"fxA","label":"FX A","def":0.0,"fmt":["list",["ECHO","REVERB","FLANGER","PHASER","GATE","LOFI"]]},{"key":"fxbA","label":"BEATS A","def":0.5714285714285714,"fmt":["list",["1/8","1/4","1/2","3/4","1","2","4","8"]]},{"key":"fxwA","label":"FX WET A","def":0.0,"fmt":["pct"]},{"key":"loopbA","label":"LOOP A","def":0.625,"fmt":["list",["1/8","1/4","1/2","1","2","4","8","16","32"]]},{"key":"wowA","label":"WOW A","def":0.0,"fmt":["pct"]},{"key":"srateA","label":"S.RATE A","def":1.0,"fmt":["cdjsr"]},{"key":"bitsA","label":"BITS A","def":1.0,"fmt":["cdjbits"]},{"key":"driveA","label":"DRIVE A","def":0.0,"fmt":["pct"]},{"key":"playB","label":"PLAY B","def":0.0,"fmt":["list",["STOP","PLAY"]]},{"key":"syncB","label":"SYNC B","def":1.0,"fmt":["list",["OFF","SYNC"]]},{"key":"klockB","label":"KEY LOCK B","def":1.0,"fmt":["list",["OFF","LOCK"]]},{"key":"quantB","label":"QUANTIZE B","def":1.0,"fmt":["list",["OFF","ON"]]},{"key":"revB","label":"REVERSE B","def":0.0,"fmt":["list",["OFF","REV"]]},{"key":"pflB","label":"HP CUE B","def":0.0,"fmt":["list",["OFF","HP"]]},{"key":"pitchB","label":"PITCH B","def":0.5,"fmt":["cdjpitch"]},{"key":"keyB","label":"KEY B","def":0.5,"fmt":["int",-6,6,"st"]},{"key":"spdB","label":"SPEED B","def":0.5,"fmt":["cdjspd",33]},{"key":"sprB","label":"SPD RNG B","def":0.6365,"fmt":["cdjspr"]},{"key":"trimB","label":"TRIM B","def":0.5,"fmt":["lin",-12,12,"dB"]},{"key":"hiB","label":"HIGH B","def":0.5,"fmt":["cdjeq"]},{"key":"midB","label":"MID B","def":0.5,"fmt":["cdjeq"]},{"key":"lowB","label":"LOW B","def":0.5,"fmt":["cdjeq"]},{"key":"filtB","label":"FILTER B","def":0.5,"fmt":["cdjfilt"]},{"key":"volB","label":"FADER B","def":0.8,"fmt":["pct"]},{"key":"fxB","label":"FX B","def":0.0,"fmt":["list",["ECHO","REVERB","FLANGER","PHASER","GATE","LOFI"]]},{"key":"fxbB","label":"BEATS B","def":0.5714285714285714,"fmt":["list",["1/8","1/4","1/2","3/4","1","2","4","8"]]},{"key":"fxwB","label":"FX WET B","def":0.0,"fmt":["pct"]},{"key":"loopbB","label":"LOOP B","def":0.625,"fmt":["list",["1/8","1/4","1/2","1","2","4","8","16","32"]]},{"key":"wowB","label":"WOW B","def":0.0,"fmt":["pct"]},{"key":"srateB","label":"S.RATE B","def":1.0,"fmt":["cdjsr"]},{"key":"bitsB","label":"BITS B","def":1.0,"fmt":["cdjbits"]},{"key":"driveB","label":"DRIVE B","def":0.0,"fmt":["pct"]},{"key":"xf","label":"CROSSFADER","def":0.5,"fmt":["cdjxf"]},{"key":"curve","label":"CURVE","def":0.0,"fmt":["list",["SMOOTH","MIX","CUT"]]},{"key":"master","label":"MASTER","def":0.75,"fmt":["pct"]},{"key":"tame","label":"TAME","def":0.35,"fmt":["lin",0,-9,"dB"]},{"key":"range","label":"PITCH RNG","def":0.0,"fmt":["list",["8%","16%","50%"]]},{"key":"clock","label":"SYNC TO","def":0.0,"fmt":["list",["LIVE","DECKS"]]},{"key":"recb","label":"REC BARS","def":0.5,"fmt":["list",["1","2","4","8","16"]]},{"key":"cuemix","label":"CUE MIX","def":0.0,"fmt":["pct"]}],"ins":[["IN A","a"],["IN B","a"],["PLAY A","g"],["PLAY B","g"],["CUE A","g"],["CUE B","g"],["XFADE","c"]],"outs":[["L","a"],["R","a"],["A","a"],["B","a"],["CUE","a"],["CLK","g"],["BEAT","g"],["BAR","g"]],"ui":"cdj","base":125,"files":2},{"id":"tape","name":"TAPE","sub":"record, overdub and play loops in time, or a file","color":"#e8453c","count":1,"w":420,"knobs":[{"key":"mode","label":"MODE","def":0.0,"fmt":["list",["PLAY","REC","DUB","STOP"]]},{"key":"bars","label":"LENGTH","def":0.2857142857142857,"fmt":["list",["1/2","1","2","4","8","16","32","FILE"]]},{"key":"speed","label":"SPEED","def":0.75,"fmt":["lin",-2,2,"x"]},{"key":"fb","label":"DUB FEEDBACK","def":0.8,"fmt":["pct"]},{"key":"start","label":"START","def":0.0,"fmt":["pct"]},{"key":"wow","label":"WOW","def":0.15,"fmt":["pct"]},{"key":"age","label":"AGE","def":0.1,"fmt":["pct"]},{"key":"input","label":"INPUT","def":0.8,"fmt":["pct"]},{"key":"thru","label":"THROUGH","def":0.0,"fmt":["list",["OFF","ON"]]},{"key":"level","label":"LEVEL","def":0.8,"fmt":["pct"]}],"ins":[["L","a"],["R","a"],["REC","g"],["PLAY","g"],["SPEED","c"],["RESET","g"]],"outs":[["L","a"],["R","a"],["POS","c"],["LOOP","g"]],"ui":"","base":126,"files":1},{"id":"spools","name":"SPOOLS","sub":"six drifting tape loops that refresh themselves","color":"#b9875a","count":1,"w":640,"knobs":[{"key":"len1","label":"LEN 1","def":0.3333333333333333,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"len2","label":"LEN 2","def":0.5555555555555556,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"len3","label":"LEN 3","def":0.7777777777777778,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"len4","label":"LEN 4","def":1.0,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"len5","label":"LEN 5","def":0.6666666666666666,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"len6","label":"LEN 6","def":0.8888888888888888,"fmt":["list",["1","2","3","4","5","6","7","8","12","16"]]},{"key":"rate1","label":"SPEED 1","def":0.75,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"rate2","label":"SPEED 2","def":0.5,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"rate3","label":"SPEED 3","def":0.75,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"rate4","label":"SPEED 4","def":0.0,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"rate5","label":"SPEED 5","def":0.25,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"rate6","label":"SPEED 6","def":0.5,"fmt":["list",["-1","-1/2","1/2","1","2"]]},{"key":"lvl1","label":"LEVEL 1","def":0.6,"fmt":["pct"]},{"key":"lvl2","label":"LEVEL 2","def":0.6,"fmt":["pct"]},{"key":"lvl3","label":"LEVEL 3","def":0.6,"fmt":["pct"]},{"key":"lvl4","label":"LEVEL 4","def":0.6,"fmt":["pct"]},{"key":"lvl5","label":"LEVEL 5","def":0.0,"fmt":["pct"]},{"key":"lvl6","label":"LEVEL 6","def":0.0,"fmt":["pct"]},{"key":"refresh","label":"REFRESH","def":0.15,"fmt":["pct"]},{"key":"degrade","label":"DEGRADE","def":0.0,"fmt":["pct"]},{"key":"wow","label":"WOW","def":0.25,"fmt":["pct"]},{"key":"tone","label":"TONE","def":0.55,"fmt":["exp",400,6000,"Hz"]},{"key":"dry","label":"DRY","def":0.0,"fmt":["pct"]},{"key":"level","label":"LEVEL","def":0.75,"fmt":["pct"]}],"ins":[["IN","a"],["CLK","g"],["REC","g"],["CLR","g"]],"outs":[["L","a"],["R","a"]],"ui":"","base":127,"files":0},{"id":"scribe","name":"SCRIBE","sub":"draw a gesture, it loops in time as CV and notes","color":"#8fd14f","count":2,"w":420,"knobs":[{"key":"len","label":"LENGTH","def":0.3333333333333333,"fmt":["list",["1 BAR","2 BARS","4 BARS","8 BARS"]]},{"key":"speed","label":"SPEED","def":0.5,"fmt":["list",["1/2","1","2"]]},{"key":"steps","label":"STEPS","def":0.0,"fmt":["list",["OFF","4","8","16","32"]]},{"key":"smooth","label":"SMOOTH","def":0.3,"fmt":["pct"]},{"key":"depth","label":"DEPTH","def":0.8,"fmt":["pct"]},{"key":"rate","label":"NOTE RATE","def":0.5,"fmt":["list",["1/4","1/8","1/16"]]},{"key":"dens","label":"DENSITY","def":0.6,"fmt":["pct"]},{"key":"range","label":"RANGE","def":0.5,"fmt":["list",["5","8","12"]]},{"key":"root","label":"ROOT","def":0.0,"fmt":["list",["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"]]},{"key":"scale","label":"SCALE","def":0.2857142857142857,"fmt":["list",["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"]]},{"key":"oct","label":"OCTAVE","def":0.5,"fmt":["int",-2,2,"oct"]}],"ins":[["RESET","g"],["HOLD","g"]],"outs":[["X","c"],["Y","c"],["PITCH","c"],["GATE","g"],["VEL","c"],["PHASE","c"]],"ui":"pad","base":128,"files":0}],"NP":64,"NI":8,"NO":8,"CAB":9216,"ACT":10368,"MAC":10512,"NS":144,"RUN":10520,"MOD":10528,"NMOD":64,"FIFO":10792,"FIFO_WR":10784,"MON_CUR":0,"MON_HOLD":1152,"MON_G":2304,"DISP":4096,"NSCALES":8,"CTL_SIZE":12872,"MON_SIZE":22528,"scales":["CHROM","MAJOR","MINOR","DORIAN","PHRYG","PENTA","MIN PENT","HARM MIN"],"PAT_AT":20,"FILE_AT":56,"SCR":11816,"SCR_N":256,"CDJC":12840,"files":[["sampler",0,0,0],["sampler",1,0,1],["cdj",0,0,2],["cdj",0,1,3],["tape",0,0,4]],"NF":5};
var PRESETS = [{"name":"Acid Line","cat":"BASS","color":"#e8532f","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5,0,164,0,1.0,0.3333,0.2857,0.0,0.5263,0.0,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.5,0.0,0.2143,0.0,0.7143,0.3571,0.0,0.8571,0.0,0.2143,0.5,0.0,0.3571,0.2143,1.0,1.0,0.0,1.0,1.0,0.0,1.0,1.0,1.0,1.0,0.0,1.0,1.0,0.0,1.0,1.0,1.0,0.0,0.0,0.0,0.0,0.0,1.0,0.0,0.0,1.0,0.0,0.0,0.0,0.0,1.0,0.0,6,0,588,0,0.0,0.0,0.5,0.3,0.2,0.0,0.4329,0.72,0.62,0.0753,0.572,0.1,0.3918,0.3,0.534,0.7,0.7,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,43,0,10,1,0.2,0.3,0.5,0.55,1.0,0.2,0.4,0.7,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,344,1,0.8,1.0,0.25,0.1,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.4,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,868,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,80,49,96,80,97,81,240,744,248,240,249,241,744,96,85,0]},{"name":"Titan Wobble","cat":"BASS","color":"#ff3f7a","state":[2,4,0,0,10,0,0.0,0.3941,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,30,0,210,0,0.2,0.3,0.0,0.2,0.3,0.45,0.6,0.0,0.344,0.3,0.25,0.4,0.5556,0.6,0.4,0.0,0.45,0.2,0.65,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,41,0,10,1,0.5,0.38,0.4,0.5,0.8,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,712,249,713,520,0,521,1,522,3,712,520,85,0]},{"name":"Sub Reese","cat":"BASS","color":"#ff3f7a","state":[2,4,0,0,10,0,0.0,0.5387,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,30,0,210,0,1.0,0.15,0.0,0.0,0.45,0.8,0.7,0.0,0.4379,0.2,0.1,0.4,0.2222,0.25,0.2,0.0,0.35,0.2,0.65,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,52,0,10,1,0.0,1.0,0.5963,0.25,0.25,0.4,0.3,0.3495,0.5,0.3,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5,248,864,249,865,520,0,521,1,864,520,85,0]},{"name":"FM Pluck Bass","cat":"BASS","color":"#5fd0e8","state":[2,4,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,36,0,210,0,0.0,0.1111,0.0,0.3333,0.1,0.55,0.5,0.0,0.6238,0.2,0.3576,0.4405,0.6602,0.3333,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,47,0,10,1,0.4,0.2,0.35,0.3333,0.5,0.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,808,249,809,632,0,633,1,634,3,808,632,85,0]},{"name":"Talking Bass","cat":"BASS","color":"#ff8fb8","state":[2,5,0,0,10,0,0.0,0.4475,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,30,0,210,0,0.0,0.6,0.0,0.2,0.2,0.25,0.5,0.0,0.6841,0.15,0.1,0.4,0.5556,0.0,0.0,0.0,0.3,0.2,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,15,0,734,0,0.55,0,0.9,0.4,0.1,0.9,0.72,0.6,0.8,0.3,0.7,0.85,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,46,0,10,1,0.1,0.5,0.616,0.5352,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5,248,792,249,793,520,0,521,1,792,520,85,1,256,99,0,450,0]},{"name":"Warm Ladder Lead","cat":"LEAD","color":"#e8532f","state":[2,6,0,0,10,0,0.0,0.4235,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,210,0,0.1667,0.15,0.7917,0.35,0.2,0.0,0.6246,0.35,0.4,0.2258,0.6931,0.6,0.555,0.2,0.0,0.65,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,10,0,544,0,0.3333,0.0,0.33,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,41,0,10,1,0.0,0.4323,0.45,0.5,0.8,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,344,1,0.0,1.0,0.6667,0.57,0.3182,0.25,0.3,0.55,0.4,0.2,0.0,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,96,0,97,1,98,3,248,696,249,697,696,712,697,713,712,96,85,1,197,12,6,120,0]},{"name":"FM Electric Piano","cat":"KEYS","color":"#5fd0e8","state":[2,5,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,36,0,210,0,0.2857,0.1111,0.1111,1.0,0.0,0.38,0.7,0.0948,0.8667,0.25,0.6214,0.6071,0.8378,0.6667,0.65,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,42,0,10,1,0.0,0.4606,0.4,0.45,0.35,0.2353,0.5,0.0,0.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.0,0.4089,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.22,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,680,249,681,632,0,633,1,634,3,680,728,681,729,728,632,85,0]},{"name":"West Coast Pluck","cat":"LEAD","color":"#c86bff","state":[2,5,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,37,0,210,0,0.4286,0.5,0.0,0.3,0.35,0.55,0.55,0.3333,0.6856,0.0,0.5617,0.0,0.6667,0.65,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.5,1.0,0.4444,0.57,0.4091,0.25,0.3,0.5371,0.4,0.2,0.0,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.4,0.5472,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,248,680,249,681,648,0,649,1,680,696,681,697,696,648,85,0]},{"name":"Brass Section","cat":"KEYS","color":"#c98b4a","state":[2,5,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,38,0,210,0,0.8,0.4,0.426,0.4376,0.8,0.15,0.1,0.2,0.7288,0.6667,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,41,0,10,1,0.25,0.38,0.35,0.5,0.8,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,344,1,0.2,0.5764,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,248,680,249,681,664,0,665,1,680,712,681,713,712,664,85,0]},{"name":"Poly Strings","cat":"KEYS","color":"#ff8a5c","state":[2,10,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,210,0,0.1667,0.15,0.7917,0.4,0.1,0.0,0.6695,0.2,0.25,0.6391,0.7518,0.75,0.7039,0.08,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0,1,544,0,0.0,0.0,0.1667,0.5,0.0,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,1,744,0,0.1667,0.15,0.7917,0.4,0.1,0.0,0.6695,0.2,0.25,0.6391,0.7518,0.75,0.7039,0.08,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0,2,1078,0,0.0,0.0,0.1667,0.5,0.0,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,2,10,1,0.1667,0.15,0.7917,0.4,0.1,0.0,0.6695,0.2,0.25,0.6391,0.7518,0.75,0.7039,0.08,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0,3,1278,0,0.0,0.0,0.1667,0.5,0.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,3,344,1,0.1667,0.15,0.7917,0.4,0.1,0.0,0.6695,0.2,0.25,0.6391,0.7518,0.75,0.7039,0.08,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,678,1,0.7,1.0,0.1,0.45,0.7,1.0,0.1,0.45,0.7,1.0,0.1,0.45,0.7,1.0,0.1,0.45,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.5,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,1202,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,18,96,0,97,1,98,3,104,8,105,9,106,11,112,16,113,17,114,19,120,24,121,25,122,27,240,96,241,104,242,112,243,120,248,240,249,241,85,0]},{"name":"Chip Arpeggio","cat":"ARP","color":"#3fc46c","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,56,0,164,0,0.8182,0.2857,0.25,0.4,0.6,0.5,0.0,0.3333,0.3889,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,0,588,0,0.25,0.25,0.0,0.5,0.0,0.0,0.35,0.0,0.45,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,36,0,10,1,0.0,0.1111,0.3333,0.1111,0.2,0.25,0.4,0.0948,0.5677,0.1,0.4021,0.452,0.5688,0.3333,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,434,1,0.55,1.0,0.3,0.15,0.75,1.0,0.1,0.2,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.375,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,958,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,10,128,928,129,929,240,128,241,632,248,240,249,241,632,930,633,931,928,49,929,52,85,0]},{"name":"Weave Duet","cat":"ARP","color":"#a0e86f","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,56,0,164,0,0.1818,0.4286,0.75,0.0,1.0,0.5,0.5,0.6667,0.5556,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,588,0,0.8333,0.0,0.5,0.3,0.2,0.0,0.6615,0.2,0.35,0.1505,0.5827,0.2,0.5,0.15,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,37,0,10,1,0.2857,0.5,0.0,0.2,0.2,0.5,0.45,0.3333,0.6023,0.0,0.6746,0.0,0.6667,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,434,1,0.7,1.0,0.25,0.25,0.7,1.0,0.35,0.3,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.5,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,958,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,9,96,928,97,929,240,96,241,648,248,240,249,241,648,930,649,931,928,49,85,0]},{"name":"Spools Drift","cat":"AMBIENT","color":"#b9875a","state":[2,5,0,0,10,0,0.0,0.4853,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,210,0,0.1667,0.25,0.5,0.3,0.2,0.0,0.6442,0.15,0.2,0.5198,0.7518,0.6,0.7638,0.15,0.0,0.6,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,64,0,10,1,0.3333,0.5556,0.7778,1.0,0.6667,0.8889,0.75,0.5,0.75,0.0,0.25,0.5,0.6,0.6,0.6,0.6,0.0,0.0,0.25,0.35,0.35,0.6912,0.45,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,654,1,1.0,0.8113,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,1078,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,96,0,97,1,98,3,248,680,249,681,680,1016,681,1017,1016,96,85,0]},{"name":"Scribe Melody","cat":"GENERATIVE","color":"#8fd14f","state":[2,4,65,0,10,0,0.3333,0.5,0.0,0.25,0.8,0.5,0.55,0.5,0.8182,0.2857,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,434,0,0.1667,0.1,0.5,0.3,0.2,0.0,0.6019,0.3,0.45,0.1945,0.615,0.3,0.5302,0.15,0.0,0.6,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.0,1.0,0.4444,0.57,0.3636,0.25,0.3,0.55,0.4,0.2,0.0,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,96,1026,97,1027,98,1028,248,696,249,697,696,96,85,1,1025,12,6,250,0]},{"name":"Mantle Dawn","cat":"AMBIENT","color":"#7a9cff","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,21,0,164,0,0.0,0.4444,0.5556,0.7778,0.6667,0.3333,0.1111,0.7778,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3333,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,35,0,588,0,0.1818,0.4286,0.0,0.5,0.25,0.4286,0.45,0.5,0.5351,0.6068,0.15,0.2,0.7346,0.8,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,50,0,10,1,0.45,0.55,0.25,0.3,0.12,0.08,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,344,1,0.2,0.7762,0.7,0.55,0.16,0.62,0.35,0.4,0.0,0.47,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,680,249,681,360,49,617,360,680,840,681,841,840,616,841,617,85,0]},{"name":"Reel Strings","cat":"PAD","color":"#c98b4a","state":[2,5,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,38,0,210,0,0.0,0.8,0.6021,0.7059,0.6,0.3,0.15,0.3,0.6984,0.6667,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,50,0,10,1,0.3,0.25,0.2,0.1,0.08,0.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,344,1,0.2,0.6836,0.6,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,248,680,249,681,664,0,665,1,680,840,681,841,840,664,85,0]},{"name":"Tape Choir","cat":"PAD","color":"#c98b4a","state":[2,4,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,38,0,210,0,0.6,0.0,0.699,0.8139,1.0,0.4,0.2,0.45,0.634,0.6667,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,10,1,0.8,0.8113,0.75,0.6,0.24,0.62,0.35,0.25,0.15,0.47,0.45,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5,248,680,249,681,664,0,665,1,680,664,85,0]},{"name":"Glacier Field","cat":"AMBIENT","color":"#9ad8ff","state":[2,6,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,38,0,210,0,0.4,0.4,0.5229,0.7762,0.6,0.35,0.15,0.25,0.6496,0.6667,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,58,0,10,1,0.6496,0.6667,0.5,0.6667,0.35,0.6616,0.45,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,51,0,434,1,0.7759,0.6481,0.5185,0.25,0.4,0.0,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,768,1,1.0,0.8687,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,1192,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,9,248,680,249,681,664,0,665,1,680,856,681,857,856,960,857,961,960,664,85,0]},{"name":"Horizon Drone","cat":"AMBIENT","color":"#5a7bff","state":[2,4,35,0,10,0,0.8182,0.2857,0.8,0.0,0.6,0.7143,0.5,0.35,0.7516,0.4692,0.25,0.35,0.5,0.6,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,44,0,434,0,0.5006,0.5,0.4211,0.8479,0.517,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,51,0,10,1,0.8951,0.9074,0.4356,0.35,0.5,0.0,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.85,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,856,249,857,760,616,761,617,856,760,857,761,85,0]},{"name":"Disintegration Loop","cat":"AMBIENT","color":"#c9a46b","state":[2,6,0,0,10,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,38,0,210,0,0.0,0.6,0.5229,0.8307,1.0,0.45,0.3,0.55,0.5814,0.6667,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,50,0,634,0,0.7,0.6,0.35,0.5,0.25,0.45,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.0,1.0,1.0,0.57,0.7273,0.5,0.45,0.3957,0.4,0.2,0.0,0.45,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.2,0.8418,0.5,0.7,0.3,0.62,0.35,0.25,0.0,0.47,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,9,248,680,249,681,664,0,665,1,680,696,681,697,696,840,697,841,840,664,85,0]},{"name":"Grain Cloud Pad","cat":"PAD","color":"#d9c48f","state":[2,5,0,0,10,0,0.0,0.5765,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,210,0,0.5,0.7,1.0,0.4,0.2,0.0,0.6442,0.15,0.2,0.7698,0.8257,0.8,0.8423,0.15,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,57,0,10,1,0.7388,0.755,0.3,0.55,0.5,0.08,0.0,0.2778,0.9,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,1.0,0.7762,0.5,0.45,0.3,0.62,0.35,0.25,0.25,0.47,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,96,0,97,1,248,680,249,681,680,944,681,945,944,96,85,0]},{"name":"Phase Drift Pad","cat":"PAD","color":"#b48cff","state":[2,5,0,0,10,0,0.0,0.4853,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,210,0,0.6667,0.5,0.0,0.45,0.1,0.0,0.691,0.2,0.25,0.8138,0.8674,0.75,0.825,0.15,0.0,0.55,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,42,0,10,1,1.0,0.1768,0.8,0.5029,0.4,0.6471,0.6667,0.0,0.0,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.2,0.7346,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,7,96,0,97,1,248,680,249,681,680,728,681,729,728,96,85,0]},{"name":"Sympathy Harp","cat":"AMBIENT","color":"#d9a6ff","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,23,0,164,0,0.45,0.7,0.65,0.3333,0.3,0.7143,0.3636,0.5,0.0,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,31,0,498,0,0.0,0.45,0.55,0.25,0.1,0.3,0.5,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,45,0,10,1,0.3636,0.3333,0.3333,0.0,0.7862,0.4,0.4,0.8,0.175,0.45,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.4,0.6532,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,680,249,681,392,50,536,392,537,394,680,776,681,777,776,536,85,0]},{"name":"Marbles Garden","cat":"GENERATIVE","color":"#ffb347","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,22,0,164,0,0.3333,0.3,0.5,0.6,0.4667,0.5,0.5,0.5,0.7143,0.8182,0.5,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,31,0,498,0,0.25,0.5,0.4,0.3,0.2,0.2,0.5,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,34,0,832,0,0.542,0.5,0.2586,0.4114,0.5,0.4358,0.45,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,10,1,0.7,1.0,0.35,0.35,0.55,1.0,0.2,0.2,0.45,1.0,0.3,0.2,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.375,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,534,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,10,240,536,241,600,242,601,248,240,249,241,376,49,536,379,537,376,601,377,604,378,85,0]},{"name":"Tumbler Melody","cat":"GENERATIVE","color":"#7ec8ff","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,55,0,164,0,0.0,0.2857,0.5714,0.0,0.7143,0.5,0.5556,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,36,0,498,0,0.1429,0.3333,0.4444,0.1111,0.15,0.3,0.4,0.1502,0.7091,0.15,0.5979,0.5372,0.6856,0.6667,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.5,1.0,0.6667,0.57,0.3636,0.25,0.3,0.55,0.4,0.2,0.0,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.2,0.618,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,680,249,681,632,912,633,913,680,696,681,697,696,632,912,50,85,0]},{"name":"Attractor Drift","cat":"GENERATIVE","color":"#b07cff","state":[2,7,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,55,0,164,0,0.1429,0.2857,0.8571,0.4545,0.4286,0.25,0.7778,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,0,498,0,0.8333,0.25,0.5,0.3,0.2,0.0,0.5596,0.4,0.3,0.25,0.6667,0.4,0.594,0.15,0.0,0.6,0.5,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,16,0,832,0,0.0,0.3,0.5,0.2,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,52,0,10,1,0.5,0.0,0.5522,0.25,0.25,0.6667,0.4,0.301,0.5,0.3,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,434,1,0.6,0.5764,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,858,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,96,912,97,913,248,680,249,681,680,864,681,865,864,96,912,50,85,2,272,12,6,250,0,273,12,7,150,0]},{"name":"Entropy Bassline","cat":"GENERATIVE","color":"#ff3f7a","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,23,0,164,0,0.55,0.85,0.65,0.3333,0.3,0.8571,0.6364,0.33,0.0,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,30,0,498,0,0.0,0.4,0.0,0.2,0.2,0.3,0.55,0.0,0.4014,0.4,0.45,0.4266,0.5556,0.1,0.1,0.0,0.4,0.2,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,15,0,1022,0,0.55,0,0.9,0.4,0.1,0.9,0.72,0.6,0.8,0.3,0.7,0.85,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,10,1,0.8,1.0,0.15,0.05,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.5,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,534,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,240,520,248,240,249,241,392,49,520,392,521,393,85,1,257,65,8,150,0]},{"name":"Prime Kit","cat":"RHYTHM","color":"#e05d44","state":[2,5,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,53,0,164,0,0.6667,0.3,0.5,0.55,0.3,0.45,0.35,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,0,588,0,0.3333,0.4,0.5,0.8,0.5,0.5,0.6,0.4,0.5,0.3,0.4,0.35,0.4,0.5,0.55,0.3,0.5,0.1,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,47,0,10,1,0.45,0.15,0.0,0.3333,0.5,0.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,9,144,880,146,883,147,882,151,881,248,808,249,809,808,144,880,49,881,52,85,0]},{"name":"Terrain Groove","cat":"RHYTHM","color":"#c8a24a","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,54,0,164,0,0.0,0.25,0.4,0.15,0.55,0.5,0.65,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,0,498,0,0.0,0.4,0.5,0.8,0.5,0.5,0.6,0.4,0.5,0.3,0.4,0.35,0.4,0.5,0.55,0.3,0.5,0.1,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,43,0,10,1,0.0,0.25,0.5,0.55,1.0,0.2,0.7,0.65,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,47,0,344,1,0.4,0.25,0.0,0.3333,0.5,0.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,678,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,10,144,896,145,897,147,898,248,808,249,809,744,144,808,744,809,745,896,49,897,52,85,0]},{"name":"Broken Beat Stutter","cat":"RHYTHM","color":"#ff4f4f","state":[2,6,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,54,0,164,0,0.0,0.75,0.55,0.25,0.5,0.55,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,0,498,0,0.6667,0.4,0.5,0.8,0.5,0.5,0.6,0.4,0.5,0.3,0.4,0.35,0.4,0.5,0.55,0.3,0.5,0.1,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,48,0,10,1,0.0,0.3,0.3333,0.0,0.75,0.3333,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,50,0,344,1,0.35,0.15,0.15,0.2,0.08,0.05,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,678,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,9,144,896,145,897,147,898,248,840,249,841,824,144,840,824,841,825,896,49,85,0]},{"name":"LPG Bongos","cat":"RHYTHM","color":"#9fd4a8","state":[2,5,2,0,10,0,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,53,0,164,0,0.0,0.4,0.25,0.6,0.4,0.5,0.3,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,34,0,588,0,0.3321,0.5,0.3699,0.2507,0.5,0.4785,0.7,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.25,1.0,0.4444,0.57,0.2727,0.25,0.3,0.55,0.4,0.2,0.0,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,696,249,697,601,880,604,881,696,602,880,49,85,0]},{"name":"Geiger Rain","cat":"RHYTHM","color":"#d6e04a","state":[2,6,32,0,10,0,0.5714,0.6736,0.35,0.527,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,22,0,254,0,0.3333,0.1,0.5,0.5,0.4667,0.5,0.5,0.5,0.7143,0.8182,0.5,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,31,0,588,0,0.5,0.35,0.3,0.4,0.2,0.2,0.25,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,44,0,10,1,0.5005,0.5,0.3158,0.6788,0.6,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,344,1,1.0,1.0,0.5556,0.57,0.5,0.25,0.3,0.55,0.4,0.2,0.0,0.35,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,696,249,697,376,553,536,379,537,553,696,760,697,761,760,536,85,0]},{"name":"Live Vocoder","cat":"LIVE IN","color":"#ff7ad9","state":[2,6,4,0,10,0,0.0,0.375,0.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0,0,164,0,0.0,0.0,0.1667,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,60,0,364,0,0.5,0.6438,0.6767,0.3,0.75,0.0,0.5,0.7132,0.0,0.0,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,41,0,10,1,0.0,0.38,0.6,0.5,0.8,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,344,1,0.4,0.5255,0.5,0.45,0.3,0.62,0.35,0.25,0.0,0.47,0.25,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,768,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,248,680,249,681,680,712,681,713,712,976,976,66,978,0,979,1,85,0]},{"name":"Live Granular Cloud","cat":"LIVE IN","color":"#d9c48f","state":[2,4,4,0,10,0,0.0,0.5,0.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,57,0,164,0,0.6352,0.8307,0.4,0.7,0.75,0.1,0.0,0.3333,1.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,39,0,10,1,1.0,0.8418,0.5,0.45,0.3,0.62,0.35,0.25,0.3125,0.47,0.45,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5,248,680,249,681,680,944,681,945,944,66,85,0]},{"name":"Live Spiral Shifter","cat":"LIVE IN","color":"#e8e05a","state":[2,4,4,0,10,0,0.0,0.5,0.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,44,0,164,0,0.504,0.5,0.6316,0.7096,0.6644,0.55,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,40,0,10,1,0.5,1.0,0.4444,0.57,0.3636,0.25,0.3,0.55,0.4,0.2,0.0,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,434,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,696,249,697,696,760,697,761,760,64,761,65,85,0]},{"name":"Live Lattice Feedback","cat":"LIVE IN","color":"#ffd166","state":[2,4,4,0,10,0,0.0,0.5,0.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,59,0,164,0,0.8,0.7,0.0,0.0,0.25,0.75,0.0,0.0,0.0,0.8,0.65,0.0,0.65,0.0,0.3,0.75,0.588,0.6492,0.7194,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,13,0,10,1,0.7,1.0,0.1,0.25,0.7,1.0,0.1,0.25,0.45,1.0,0.3,0.2,0.45,1.0,0.3,0.2,0.0,0.5,0.0,0.15,0.0,0.5,0.0,0.15,0.5,0.4,0.5,0.2,0.6,0.5,0.6,0.6,0.75,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,534,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,8,240,968,241,969,242,970,243,971,248,240,249,241,968,64,969,65,85,0]},{"name":"Live Pump and Heat","cat":"LIVE IN","color":"#ff5fa2","state":[2,4,4,0,10,0,0.0,0.5,0.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,43,0,164,0,0.2,0.35,0.5,0.55,1.0,0.2,0.55,0.65,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,47,0,10,1,0.35,0.3,0.55,0.3333,0.6295,0.0,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,14,0,344,1,0.8,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,6,248,808,249,809,744,64,745,65,808,744,809,745,85,0]}];
var NP = CAT.NP, NI = CAT.NI, NO = CAT.NO;
var TYPES = CAT.modules;
var TYPE_BY_ID = {};
for (var ti = 0; ti < TYPES.length; ti++) { TYPES[ti].index = ti; TYPE_BY_ID[TYPES[ti].id] = TYPES[ti]; }

var W = 1280, H = 940;
var TOOL_H = 34, PH = 430, ROW_PITCH = 444, ROW0 = TOOL_H + 8, SCROLL_H = 14;
var DSP_Y = 48, DSP_H = 78, KNOB_TOP = 134;   // display screen and first knob row
var RACK_X0 = 10;

var ctlBuf = null, monBuf = null;
var mon = [];
var mods = [];          // {type, i, slot, x, row, vals[64], img, dirty}
var cab = {};           // dstSlot*8+inp -> srcSlot*8+out
var routes = [];        // knob modulation: {src: bus index, slot, k, depth, steps, t}
var cabT = {};          // cable key -> when it was placed (right-click a jack removes the newest)
var stamp = 0;
var monG = [];          // engine globals (meters, bars, tempo)
var frame = 0;
var bgImg = null, bgKey = '';
var scrollX = 0;
var cableAlpha = 0.85;
var focus = null;       // {m, k}
var drag = null;        // current drag action
var menuOpen = false;
var presetOpen = false;
var restored = false;
var status = '';
var statusT = 0;

// ------------------------------------------------------------ colours
function hex(c, a) {
	var r = parseInt(c.substr(1, 2), 16) / 255, g = parseInt(c.substr(3, 2), 16) / 255, b = parseInt(c.substr(5, 2), 16) / 255;
	return [r, g, b, a === undefined ? 1 : a];
}
function shade(c, f) {
	return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f), c[3]];
}
var KIND_COL = { a: hex('#e0453a'), c: hex('#2a6dff'), g: hex('#43c95a') };

// ------------------------------------------------------------ value text
function knobChoice(kn, v) {
	var n = kn.fmt[1].length;
	return Math.floor(v * (n - 1) + 0.5);
}
function fmtNum(x) {
	var a = Math.abs(x);
	if (a >= 1000) return (x / 1000).toFixed(a >= 10000 ? 1 : 2) + 'k';
	if (a >= 100) return x.toFixed(0);
	if (a >= 10) return x.toFixed(1);
	return x.toFixed(2);
}
function fmtVal(kn, v, m) {
	var f = kn.fmt, t = f[0];
	if (t === 'orate') return (m && m.vals[12] > 0.5) ? f[1][Math.round(v * (f[1].length - 1))] : (0.01 * Math.pow(4000, v)).toFixed(2) + ' Hz';
	if (t === 'morph') { var xm = v * (f[1].length - 1), km = Math.round(xm); return Math.abs(xm - km) < 0.12 ? f[1][km] : f[1][Math.floor(xm)] + '>' + f[1][Math.min(f[1].length - 1, Math.floor(xm) + 1)]; }
	if (t === 'list') return f[1][knobChoice(kn, v)];
	if (t.substr(0, 3) === 'cdj') return fmtCdj(kn, v, m);
	if (t === 'pct') return Math.round(v * 100) + '%';
	if (t === 'exp') return fmtNum(f[1] * Math.pow(f[2] / f[1], v)) + ' ' + f[3];
	if (t === 'lin') { var x = f[1] + (f[2] - f[1]) * v; return (f[3] === 'st' && x > 0 ? '+' : '') + fmtNum(x) + (f[3] ? ' ' + f[3] : ''); }
	if (t === 'int') { var n = f[2] - f[1]; var i = f[1] + Math.floor(v * n + 0.5); return (f[1] < 0 && i > 0 ? '+' : '') + i + (f[3] ? ' ' + f[3] : ''); }
	if (t === 'note') { var nn = f[1] + Math.floor(v * (f[2] - f[1]) + 0.5); return ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][nn % 12] + (Math.floor(nn / 12) - 2); }
	if (t === 'wave') { return v < 0.02 ? 'SAW' : (v < 0.48 ? 'SAW>SQR' : (v < 0.52 ? 'SQUARE' : 'PULSE ' + Math.round((0.5 - (v - 0.5) * 0.85) * 100) + '%')); }
	return v.toFixed(2);
}
function knobSteps(kn) {
	var t = kn.fmt[0];
	if (t === 'list') return kn.fmt[1].length;
	if (t === 'int') return kn.fmt[2] - kn.fmt[1] + 1;
	if (t === 'note') return kn.fmt[2] - kn.fmt[1] + 1;
	return 0;
}

// ------------------------------------------------------------ layout
var KNOB_SIZES = [[62, 64, 16], [54, 58, 14], [48, 52, 12], [42, 48, 10]];
function layoutModule(m) {
	var T = m.type, w = T.w, L = { knobs: [], ins: [], outs: [], steps: null, meter: null };
	var perRow = Math.max(1, Math.floor((w - 16) / 38));
	var nI = T.ins.length, nO = T.outs.length, jrows, y, k, i, x0;
	var jackTop;
	if (nI + nO + (nI && nO ? 1 : 0) <= perRow) {
		jrows = (nI + nO) ? 1 : 0;
		jackTop = PH - 10 - jrows * 46;
		var tot = nI + nO + (nI && nO ? 1 : 0);
		x0 = (w - tot * 38) / 2 + 19;
		for (i = 0; i < nI; i++) L.ins.push([x0 + i * 38, jackTop + 28]);
		for (i = 0; i < nO; i++) L.outs.push([x0 + (nI + (nI ? 1 : 0) + i) * 38, jackTop + 28]);
		L.inPlate = nI ? [x0 - 19, jackTop + 2, nI * 38, 44] : null;
		L.outPlate = nO ? [x0 - 19 + (nI + (nI ? 1 : 0)) * 38, jackTop + 2, nO * 38, 44] : null;
	} else {
		var ri = Math.ceil(nI / perRow), ro = Math.ceil(nO / perRow);
		jrows = ri + ro;
		jackTop = PH - 10 - jrows * 46;
		y = jackTop;
		var cols = Math.min(perRow, Math.max(nI, 1));
		x0 = (w - cols * 38) / 2 + 19;
		for (i = 0; i < nI; i++) L.ins.push([x0 + (i % perRow) * 38, y + 28 + Math.floor(i / perRow) * 46]);
		L.inPlate = nI ? [x0 - 19, y + 2, cols * 38, ri * 46 - 2] : null;
		y += ri * 46;
		cols = Math.min(perRow, Math.max(nO, 1));
		x0 = (w - cols * 38) / 2 + 19;
		for (i = 0; i < nO; i++) L.outs.push([x0 + (i % perRow) * 38, y + 28 + Math.floor(i / perRow) * 46]);
		L.outPlate = nO ? [x0 - 19, y + 2, cols * 38, ro * 46 - 2] : null;
	}
	L.jackTop = jackTop;
	if (T.ui === 'cdj') return cdjLayout(m, L);
	var top = KNOB_TOP, avail = jackTop - 6 - top;
	var nk = T.knobs.length;
	if (T.ui === 'steps') avail -= 118;
	if (T.ui === 'perf') avail -= 118;
	if (T.ui === 'meter') avail -= 120;
	if (T.ui === 'mixer') {
		// six channel strips on the left, effects on the right
		var cw = 50, ch = 52, r = 12;
		for (k = 0; k < 24; k++) {
			var c = Math.floor(k / 4), rr = k % 4;
			L.knobs.push([14 + cw / 2 + c * cw, top + 18 + rr * ch, r]);
		}
		for (k = 24; k < nk; k++) {
			var j = k - 24;
			L.knobs.push([330 + 30 + (j % 3) * 62, top + 20 + Math.floor(j / 3) * 64, 16]);
		}
		L.strips = true;
		return L;
	}
	for (var si = 0; si < KNOB_SIZES.length; si++) {
		var S = KNOB_SIZES[si];
		var cols2 = Math.max(1, Math.min(nk, Math.floor((w - 12) / S[0])));
		var rows = Math.ceil(nk / cols2);
		if (rows * S[1] <= avail || si === KNOB_SIZES.length - 1) {
			var cw2 = (w - 12) / cols2;
			for (k = 0; k < nk; k++) {
				var rowk = Math.floor(k / cols2), colk = k % cols2;
				var inRow = Math.min(cols2, nk - rowk * cols2);
				var off = (cols2 - inRow) * cw2 / 2;
				L.knobs.push([6 + off + cw2 * (colk + 0.5), top + S[2] + 6 + rowk * S[1], S[2]]);
			}
			L.knobBottom = top + rows * S[1];
			break;
		}
	}
	if (T.ui === 'steps') L.steps = [12, L.knobBottom + 6, w - 24, 110];
	if (T.ui === 'perf') L.perf = [12, L.knobBottom + 6, w - 24, 110];
	if (T.ui === 'meter') L.meter = [w / 2 - 30, L.knobBottom + 6, 60, 112];
	return L;
}

// ------------------------------------------------------------ module records
function slotOf(T, i) { return T.base + i; }
function newModule(T, i, x, row) {
	var m = { type: T, i: i, slot: slotOf(T, i), x: x, row: row, vals: [], img: null, dirty: true, h: {}, d: null };
	for (var k = 0; k < NP; k++) m.vals.push(0);
	for (k = 0; k < T.knobs.length; k++) m.vals[k] = T.knobs[k].def;
	if (T.ui === 'perf') { applyPerfPreset(m, 0); applyPerfPreset(m, 1); }
	if (PATTERNS[T.id]) updatePattern(m, false);
	if (T.ui === 'steps') {
		for (k = 0; k < 16; k++) { m.vals[16 + k] = [0, 2, 4, 0, 7, 4, 2, 9, 0, 4, 7, 11, 9, 7, 4, 2][k] / 14; m.vals[32 + k] = (k % 4 === 3) ? 0 : 1; m.vals[48 + k] = (k % 8 === 0) ? 1 : 0; }
	}
	if (T.ui === 'pad') {
		// a starting gesture: a slow loop round the pad
		var gx = [], gy = [];
		for (k = 0; k < CAT.SCR_N; k++) { var u = k / CAT.SCR_N; gx.push(Math.round(Math.sin(2 * Math.PI * u) * 700) / 1000); gy.push(Math.round(Math.sin(4 * Math.PI * u + 1) * 500) / 1000); }
		m.g = { x: gx, y: gy };
	}
	if (T.ui === 'cdj') m.cues = cdjNewCues();
	m.L = layoutModule(m);
	return m;
}
function freeIndex(T) {
	for (var i = 0; i < T.count; i++) {
		var used = false;
		for (var j = 0; j < mods.length; j++) if (mods[j].type === T && mods[j].i === i) used = true;
		if (!used) return i;
	}
	return -1;
}
function rowEnd(row) {
	var e = RACK_X0;
	for (var j = 0; j < mods.length; j++) if (mods[j].row === row) e = Math.max(e, mods[j].x + mods[j].type.w + 4);
	return e;
}
function addModule(T, row, x) {
	var i = freeIndex(T);
	if (i < 0) { say('All ' + T.count + ' ' + T.name + ' slots are in use'); return null; }
	if (row === undefined) row = rowEnd(0) <= rowEnd(1) ? 0 : 1;
	if (x === undefined) x = rowEnd(row);
	var m = newModule(T, i, x, row);
	mods.push(m);
	packRow(row);
	writeModule(m);
	return m;
}
function removeModule(m) {
	var k;
	for (k in cab) {
		if (Math.floor(k / NI) === m.slot || Math.floor(cab[k] / NO) === m.slot) delete cab[k];
	}
	for (k = routes.length - 1; k >= 0; k--) if (routes[k].slot === m.slot || Math.floor(routes[k].src / NO) === m.slot) routes.splice(k, 1);
	writeRoutes();
	for (k = 0; k < mods.length; k++) if (mods[k] === m) { mods.splice(k, 1); break; }
	if (ctlBuf) {
		ctlBuf.poke(1, CAT.ACT + m.slot, 0);
		for (k = 0; k < NI; k++) ctlBuf.poke(1, CAT.CAB + m.slot * NI + k, 0);
	}
	writeCables();
	packRow(m.row);
	changed();
}
function packRow(row) {
	var list = [];
	for (var j = 0; j < mods.length; j++) if (mods[j].row === row) list.push(mods[j]);
	list.sort(function (a, b) { return a.x - b.x; });
	var x = RACK_X0;
	for (j = 0; j < list.length; j++) {
		if (list[j].x < x) list[j].x = x;
		x = list[j].x + list[j].type.w + 4;
	}
}
function moduleAtSlot(s) {
	for (var j = 0; j < mods.length; j++) if (mods[j].slot === s) return mods[j];
	return null;
}

// ------------------------------------------------------------ buffer writes
// PRIME / TERRAIN: rewrite the hidden step params from the knobs
function updatePattern(m, write) {
	var f = PATTERNS[m.type.id];
	if (!f) return;
	var codes = f(m.vals);
	for (var i = 0; i < codes.length; i++) {
		if (m.vals[CAT.PAT_AT + i] !== codes[i]) { m.vals[CAT.PAT_AT + i] = codes[i]; if (write) writeParam(m, CAT.PAT_AT + i); }
	}
}
function writeParam(m, k) {
	if (ctlBuf) ctlBuf.poke(1, m.slot * NP + k, m.vals[k]);
}
function writeModule(m) {
	if (!ctlBuf) return;
	var a = [];
	for (var k = 0; k < NP; k++) a.push(m.vals[k]);
	ctlBuf.poke(1, m.slot * NP, a);
	ctlBuf.poke(1, CAT.ACT + m.slot, 1);
	if (m.g) writeGesture(m);
	if (m.cues) cdjWriteCues(m);
}
function writeCables() {
	if (!ctlBuf) return;
	var a = [];
	for (var k = 0; k < CAT.NS * NI; k++) a.push(cab[k] === undefined ? 0 : cab[k] + 1);
	ctlBuf.poke(1, CAT.CAB, a);
}
function writeAll() {
	if (!ctlBuf) return;
	var z = [];
	for (var k = 0; k < CAT.NS; k++) z.push(0);
	ctlBuf.poke(1, CAT.ACT, z);
	for (k = 0; k < mods.length; k++) writeModule(mods[k]);
	writeCables();
	writeRoutes();
}

// ------------------------------------------------------------ state
var saveTask = new Task(function () { emitState(); }, this);
function changed() {
	saveTask.cancel();
	saveTask.schedule(400);
	mgraphics.redraw();
}
// a switch flipped by a cable: save later, without forcing an extra redraw
function changedQuiet() {
	saveTask.cancel();
	saveTask.schedule(1500);
}

// ------------------------------------------------------------ knob modulation
function srcKind(src) {
	var sm = moduleAtSlot(Math.floor(src / NO));
	return sm ? sm.type.outs[src % NO][1] : 'c';
}
function routesOn(slot, k) {
	var out = [];
	for (var r = 0; r < routes.length; r++) if (routes[r].slot === slot && routes[r].k === k) out.push(routes[r]);
	return out;
}
function modSum(slot, k) {
	var s = 0;
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (R.slot === slot && R.k === k && R.steps < 2) s += R.depth * monVal(Math.floor(R.src / NO), R.src % NO);
	}
	return s;
}
function addRoute(src, m, k) {
	var kn = m.type.knobs[k];
	for (var r = 0; r < routes.length; r++) if (routes[r].src === src && routes[r].slot === m.slot && routes[r].k === k) return routes[r];
	if (routes.length >= CAT.NMOD) { say('All ' + CAT.NMOD + ' knob modulations are in use'); return null; }
	var steps = 0;
	if (!kn) { if (!isStepToggle(m, k)) return null; steps = 2; }
	else if (srcKind(src) === 'g' && kn.fmt[0] === 'list') steps = kn.fmt[1].length;
	var R = { src: src, slot: m.slot, k: k, depth: steps ? 1 : 0.5, steps: steps, t: ++stamp };
	routes.push(R);
	writeRoutes();
	say(kn ? (steps ? kn.label + ': each gate ' + (steps === 2 ? 'flips it' : 'steps it') : kn.label + ': modulated. Hold Ctrl and drag the knob to set the range') : 'Step modulated');
	return R;
}
function isStepToggle(m, k) { return m.type.ui === 'steps' && k >= 32 && k < 64; }
function removeRoute(R) {
	for (var r = 0; r < routes.length; r++) if (routes[r] === R) { routes.splice(r, 1); break; }
	writeRoutes();
}
function writeRoutes() {
	if (!ctlBuf) return;
	var a = [];
	for (var r = 0; r < CAT.NMOD; r++) {
		var R = routes[r];
		if (R) a.push(R.src + 1, R.slot * NP + R.k + 1, R.depth, R.steps);
		else a.push(0, 0, 0, 0);
	}
	ctlBuf.poke(1, CAT.MOD, a);
}
// where a modulation cable plugs into a knob (or a sequencer step button)
function modPlugPos(m, k) {
	if (k < m.type.knobs.length) {
		var kp = m.L.knobs[k];
		if (!kp) return [0, 0];
		if (isToggle(m.type.knobs[k])) { var ts = toggleSize(kp); return [kp[0] + ts[0] / 2 - 3, kp[1] - ts[1] / 2 + 1]; }
		return [kp[0], kp[1]];
	}
	var S = m.L.steps, cw = S[2] / 16, st = (k - 32) % 16;
	return [S[0] + st * cw + cw / 2, S[1] + (k < 48 ? 82 : 97)];
}
function stateList() {
	var a = [3, mods.length];
	for (var j = 0; j < mods.length; j++) {
		var m = mods[j];
		a.push(m.type.index, m.i, Math.round(m.x), m.row);
		for (var k = 0; k < NP; k++) a.push(Math.round(m.vals[k] * 10000) / 10000);
	}
	var keys = [];
	for (var c in cab) keys.push(+c);
	a.push(keys.length);
	for (j = 0; j < keys.length; j++) a.push(keys[j], cab[keys[j]]);
	a.push(Math.round(cableAlpha * 100));
	a.push(routes.length);
	for (j = 0; j < routes.length; j++) a.push(routes[j].src, routes[j].slot, routes[j].k, Math.round(routes[j].depth * 1000), routes[j].steps);
	return a.concat(extraState());
}
function emitState() {
	outlet(0, ['state'].concat(stateList()));
}
function loadList(a) {
	if (!a || a.length < 2 || (a[0] !== 1 && a[0] !== 2 && a[0] !== 3)) return false;
	var p = 1, n = a[p++];
	var nm = [];
	for (var j = 0; j < n; j++) {
		var T = TYPES[a[p++]], i = a[p++], x = a[p++], row = a[p++];
		if (!T) return false;
		var m = newModule(T, i, x, row);
		for (var k = 0; k < NP; k++) m.vals[k] = a[p++];
		if (PATTERNS[T.id]) updatePattern(m, false);
		nm.push(m);
	}
	var nc = a[p++], nc2 = {};
	for (j = 0; j < nc; j++) { var d = a[p++]; nc2[d] = a[p++]; }
	if (p < a.length) cableAlpha = a[p++] / 100;
	var nr = [];
	if (a[0] >= 2 && p < a.length) {
		var cnt = a[p++];
		for (j = 0; j < cnt; j++) { nr.push({ src: a[p], slot: a[p + 1], k: a[p + 2], depth: a[p + 3] / 1000, steps: a[p + 4] }); p += 5; }
	}
	mods = nm;
	cab = nc2;
	routes = nr;
	if (a[0] >= 3 && p < a.length) loadExtra(a, p);
	else { files = {}; fileInfo = {}; }
	writeAll();
	mgraphics.redraw();
	return true;
}
function restore() {
	var a = arrayfromargs(arguments);
	if (loadList(a)) { restored = true; say('Rack restored'); }
}
function savefile(path) {
	var s = JSON.stringify({ patchmind_rack: 1, state: stateList() });
	var f = new File(path, 'write', 'TEXT');
	if (!f.isopen) { say('Could not write ' + path); return; }
	f.eof = 0;
	for (var i = 0; i < s.length; i += 4000) f.writestring(s.substr(i, 4000));
	f.close();
	say('Saved');
}
function loadfile(path) {
	var f = new File(path, 'read', 'TEXT');
	if (!f.isopen) { say('Could not open ' + path); return; }
	var s = '';
	while (f.position < f.eof) s += f.readstring(4000);
	f.close();
	try {
		var o = JSON.parse(s);
		if (loadList(o.state)) { say('Loaded'); changed(); }
	} catch (e) { say('Not a PatchMind rack file'); }
}

// ------------------------------------------------------------ starter patch
function initPatch() {
	mods = [];
	cab = {};
	routes = [];
	var cv = addModule(TYPE_BY_ID.midicv, 0, RACK_X0);
	var vo = addModule(TYPE_BY_ID.voice, 0);
	var en = addModule(TYPE_BY_ID.contour, 0);
	var lf = addModule(TYPE_BY_ID.swarm, 0);
	var tr = addModule(TYPE_BY_ID.miditrig, 1, RACK_X0);
	var dr = addModule(TYPE_BY_ID.drums, 1);
	var mx = addModule(TYPE_BY_ID.mixdesk, 1);
	var mo = addModule(TYPE_BY_ID.monitor, 1);
	addModule(TYPE_BY_ID.pulse, 0);
	tr.vals[0] = 1 / 8;        // drums listen to PatchMind MIDI Send 1
	lf.vals[3] = 0.25;
	en.vals[5] = 0.6;
	connect(cv.slot, 0, vo.slot, 0);
	connect(cv.slot, 1, vo.slot, 1);
	connect(cv.slot, 3, vo.slot, 2);
	connect(lf.slot, 0, vo.slot, 3);
	connect(vo.slot, 0, mx.slot, 0);
	for (var k = 0; k < 8; k++) connect(tr.slot, k, dr.slot, k);
	connect(dr.slot, 0, mx.slot, 1);
	connect(mx.slot, 0, mo.slot, 0);
	connect(mx.slot, 1, mo.slot, 1);
	mx.vals[4] = 0.75;
	mx.vals[2] = 0.2;
	addRoute(lf.slot * NO + 1, vo, 13).depth = 0.12;   // slow triangle onto DRIVE: shows knob modulation
	for (k = 0; k < mods.length; k++) writeModule(mods[k]);
	writeCables();
	changed();
}
function connect(srcSlot, out, dstSlot, inp) {
	cab[dstSlot * NI + inp] = srcSlot * NO + out;
}

// ------------------------------------------------------------ messages from Max
function set_buffers(a, b) {
	ctlBuf = new Buffer(a);
	monBuf = new Buffer(b);
	fileBufs = [];
	for (var fi = 2; fi < arguments.length; fi++) fileBufs.push(new Buffer(arguments[fi]));
	loadWaitingFiles();
	writeAll();
	if (!restored && mods.length === 0) {
		var t = new Task(function () { if (!restored && mods.length === 0) initPatch(); }, this);
		t.schedule(700);
	}
	writeRoutes();
	pollTask.cancel();
	pollTask.interval = 33;
	pollTask.repeat();
}
// 30 frames a second: read the engine feed for what is on screen, step the
// display histories, pick up switches that cables flipped, redraw
var pollTask = new Task(function () {
	frame++;
	if (monBuf) {
		var v = monBuf.peek(1, 0, CAT.MON_G + 16);
		mon = (typeof v === 'number') ? [v] : v;
		monG = mon.slice(CAT.MON_G, CAT.MON_G + 16);
		for (var j = 0; j < mods.length; j++) {
			var m = mods[j];
			if (!visible(m)) continue;
			var dv = monBuf.peek(1, CAT.DISP + m.slot * 128, 128);
			m.d = (typeof dv === 'number') ? [dv] : dv;
			var D = DISPLAYS[m.type.id];
			if (D) {
				if (D.poll) D.poll(m);
				if (m.type.id === 'midicv') { histPush(m, 'pitch', m.d[64] || 0, 64); histPush(m, 'gate', m.d[65] > 0.5 ? 1 : 0, 64); }
			}
		}
	}
	if (ctlBuf) {
		for (var q = 0; q < mods.length; q++) if (mods[q].L.cdj) cdjPoll(mods[q]);
		for (var r = 0; r < routes.length; r++) {
			var R = routes[r];
			if (R.steps < 2) continue;
			var mm = moduleAtSlot(R.slot);
			var cv = ctlBuf.peek(1, R.slot * NP + R.k, 1);
			if (mm && typeof cv === 'number' && cv !== mm.vals[R.k]) { mm.vals[R.k] = cv; mm.dirty = true; changedQuiet(); updatePattern(mm, true); }
		}
	}
	if (statusT > 0) statusT--;
	mgraphics.redraw();
}, this);
function visible(m) { var mx = m.x - scrollX; return !(mx > W || mx + m.type.w < 0); }
function say(s) { status = s; statusT = 60; mgraphics.redraw(); }
function bang() { mgraphics.redraw(); }

// ------------------------------------------------------------ drawing helpers
var G = mgraphics;
function rgba(g, c, a) { g.set_source_rgba(c[0], c[1], c[2], a === undefined ? c[3] : a); }
function rrect(g, x, y, w, h, r) { g.rectangle_rounded(x, y, w, h, r * 2, r * 2); }
function text(g, s, x, y, size, col, align, bold, slant) {
	g.select_font_face('Arial', slant || 'normal', bold ? 'bold' : 'normal');
	g.set_font_size(size);
	var tw = g.text_measure(s)[0];
	var xx = align === 'c' ? x - tw / 2 : (align === 'r' ? x - tw : x);
	rgba(g, col);
	g.move_to(xx, y);
	g.show_text(s);
	return tw;
}
function emboss(g, s, x, y, size, col, align, bold) {
	text(g, s, x, y + 1, size, [1, 1, 1, 0.55], align, bold);
	text(g, s, x, y, size, col, align, bold);
}
function lin(g, x1, y1, x2, y2, stops) {
	var p = g.pattern_create_linear(x1, y1, x2, y2);
	for (var i = 0; i < stops.length; i++) p.add_color_stop_rgba(stops[i][0], stops[i][1][0], stops[i][1][1], stops[i][1][2], stops[i][1][3]);
	g.set_source(p);
}
function rad(g, x0, y0, r0, x1, y1, r1, stops) {
	var p = g.pattern_create_radial(x0, y0, r0, x1, y1, r1);
	for (var i = 0; i < stops.length; i++) p.add_color_stop_rgba(stops[i][0], stops[i][1][0], stops[i][1][1], stops[i][1][2], stops[i][1][3]);
	g.set_source(p);
}
function screw(g, x, y) {
	g.ellipse(x - 5, y - 5, 10, 10);
	rad(g, x - 2, y - 2, 0.5, x, y, 6, [[0, [1, 1, 1, 1]], [0.5, [0.72, 0.74, 0.77, 1]], [1, [0.35, 0.37, 0.4, 1]]]);
	g.fill();
	g.set_line_width(1);
	g.set_source_rgba(0, 0, 0, 0.45);
	g.ellipse(x - 5, y - 5, 10, 10);
	g.stroke();
	g.set_line_width(1.6);
	g.set_source_rgba(0.15, 0.15, 0.17, 0.85);
	g.move_to(x - 3.2, y - 1.2); g.line_to(x + 3.2, y + 1.2);
	g.move_to(x - 1.2, y + 3.2); g.line_to(x + 1.2, y - 3.2);
	g.stroke();
}
// deterministic pseudo-random for the brushed texture
var seed = 1;
function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

function drawKnob(g, x, y, r, v, col, kn, solid) {
	// shadow and skirt
	if (!solid) {
		g.ellipse(x - r - 3, y - r - 1, 2 * r + 6, 2 * r + 7);
		g.set_source_rgba(0, 0, 0, 0.28);
		g.fill();
	}
	// LED ring track
	var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
	if (solid) {
		// cover the ring drawn in the cached panel
		g.set_line_width(Math.max(2, r * 0.18) + 2);
		g.set_line_cap('round');
		g.set_source_rgba(0.1, 0.1, 0.12, 1);
		g.arc(x, y, r + 3.5, a0, a1);
		g.stroke();
	}
	g.set_line_width(Math.max(2, r * 0.18));
	g.set_line_cap('round');
	g.set_source_rgba(0.1, 0.1, 0.12, 0.85);
	g.arc(x, y, r + 3.5, a0, a1);
	g.stroke();
	var bip = kn && kn.fmt[0] === 'lin' && kn.fmt[1] < 0;
	var av = a0 + (a1 - a0) * v;
	rgba(g, col);
	if (bip) {
		var am = (a0 + a1) / 2;
		if (av >= am) g.arc(x, y, r + 3.5, am, av); else g.arc(x, y, r + 3.5, av, am);
	} else {
		g.arc(x, y, r + 3.5, a0, Math.max(a0 + 0.001, av));
	}
	g.stroke();
	// metal skirt
	g.ellipse(x - r, y - r, 2 * r, 2 * r);
	lin(g, x, y - r, x, y + r, [[0, [0.92, 0.93, 0.95, 1]], [0.5, [0.55, 0.57, 0.6, 1]], [1, [0.25, 0.26, 0.28, 1]]]);
	g.fill();
	// glossy cap
	var rc = r * 0.78;
	g.ellipse(x - rc, y - rc, 2 * rc, 2 * rc);
	rad(g, x - rc * 0.35, y - rc * 0.45, rc * 0.1, x, y, rc * 1.05, [[0, [0.55, 0.57, 0.62, 1]], [0.55, [0.16, 0.17, 0.2, 1]], [1, [0.05, 0.05, 0.07, 1]]]);
	g.fill();
	// specular highlight
	g.ellipse(x - rc * 0.62, y - rc * 0.82, rc * 1.24, rc * 0.8);
	lin(g, x, y - rc, x, y - rc * 0.1, [[0, [1, 1, 1, 0.42]], [1, [1, 1, 1, 0]]]);
	g.fill();
	// pointer
	var ang = a0 + (a1 - a0) * v;
	g.set_line_width(Math.max(1.6, r * 0.13));
	g.set_source_rgba(1, 1, 1, 0.95);
	g.move_to(x + Math.cos(ang) * rc * 0.25, y + Math.sin(ang) * rc * 0.25);
	g.line_to(x + Math.cos(ang) * rc * 0.92, y + Math.sin(ang) * rc * 0.92);
	g.stroke();
	g.set_line_cap('butt');
}
function drawJack(g, x, y, kind) {
	// hex nut
	var r = 9.5;
	g.move_to(x + r, y);
	for (var i = 1; i < 6; i++) g.line_to(x + Math.cos(i * Math.PI / 3) * r, y + Math.sin(i * Math.PI / 3) * r);
	g.close_path();
	lin(g, x - r, y - r, x + r, y + r, [[0, [0.97, 0.97, 0.98, 1]], [0.5, [0.66, 0.68, 0.71, 1]], [1, [0.36, 0.37, 0.4, 1]]]);
	g.fill_preserve();
	g.set_source_rgba(0, 0, 0, 0.5);
	g.set_line_width(0.8);
	g.stroke();
	// coloured ring = signal kind
	g.ellipse(x - 6.5, y - 6.5, 13, 13);
	rgba(g, KIND_COL[kind]);
	g.fill();
	g.ellipse(x - 4.6, y - 4.6, 9.2, 9.2);
	rad(g, x, y + 1, 0.5, x, y, 5, [[0, [0, 0, 0, 1]], [1, [0.18, 0.18, 0.2, 1]]]);
	g.fill();
}
function drawLCD(g, x, y, w, h) {
	rrect(g, x - 1, y - 1, w + 2, h + 2, 4);
	g.set_source_rgba(1, 1, 1, 0.5);
	g.fill();
	rrect(g, x, y, w, h, 3);
	lin(g, x, y, x, y + h, [[0, [0.04, 0.09, 0.16, 1]], [1, [0.08, 0.2, 0.32, 1]]]);
	g.fill();
	rrect(g, x, y, w, h * 0.45, 3);
	g.set_source_rgba(1, 1, 1, 0.06);
	g.fill();
}
var LCD_TXT = [0.45, 0.88, 1, 1];

// ------------------------------------------------------------ module panel art (cached)
// static layer: metal, header, screen, labels, jacks (built once per module)
function renderBg(m) {
	var T = m.type, w = T.w, h = PH, L = m.L;
	var g = new MGraphics(w, h);
	g.relative_coords = 0;
	g.autofill = 0;
	var col = hex(T.color);
	// body: brushed aluminium
	rrect(g, 0, 0, w, h, 6);
	lin(g, 0, 0, 0, h, [[0, [0.86, 0.87, 0.89, 1]], [0.5, [0.76, 0.77, 0.8, 1]], [1, [0.64, 0.66, 0.69, 1]]]);
	g.fill();
	seed = 7 + m.slot * 131;
	g.set_line_width(1);
	for (var yy = 2; yy < h - 2; yy += 1) {
		var a = rnd() * 0.07;
		g.set_source_rgba(rnd() > 0.5 ? 1 : 0, rnd() > 0.5 ? 1 : 0.02, 1, a * 0.9);
		var xs = rnd() * w * 0.3, xe = w - rnd() * w * 0.3;
		g.move_to(xs, yy + 0.5);
		g.line_to(xe, yy + 0.5);
		g.stroke();
	}
	// bevel
	g.set_line_width(2);
	rrect(g, 1, 1, w - 2, h - 2, 6);
	g.set_source_rgba(1, 1, 1, 0.6);
	g.stroke();
	g.set_line_width(1);
	rrect(g, 0.5, 0.5, w - 1, h - 1, 6);
	g.set_source_rgba(0.1, 0.1, 0.12, 0.8);
	g.stroke();
	// anodised header with gloss
	rrect(g, 5, 5, w - 10, 38, 5);
	lin(g, 0, 5, 0, 43, [[0, shade(col, 1.25)], [0.48, shade(col, 0.95)], [0.52, shade(col, 0.78)], [1, shade(col, 0.55)]]);
	g.fill();
	rrect(g, 6, 6, w - 12, 17, 4);
	lin(g, 0, 6, 0, 23, [[0, [1, 1, 1, 0.55]], [1, [1, 1, 1, 0.08]]]);
	g.fill();
	rrect(g, 5.5, 5.5, w - 11, 37, 5);
	g.set_source_rgba(0, 0, 0, 0.5);
	g.stroke();
	var light = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 0.7;
	var tc = light ? [0.1, 0.12, 0.16, 1] : [1, 1, 1, 1];
	text(g, T.name + (T.count > 1 ? ' ' + (m.i + 1) : ''), 16, 26, 15, [0, 0, 0, light ? 0.15 : 0.45], 'l', true, 'italic');
	text(g, T.name + (T.count > 1 ? ' ' + (m.i + 1) : ''), 15, 25, 15, tc, 'l', true, 'italic');
	text(g, T.sub.toUpperCase(), 15, 38, 7.5, [tc[0], tc[1], tc[2], 0.8], 'l', false);
	screw(g, 12, h - 12);
	screw(g, w - 12, h - 12);
	// close button
	g.ellipse(w - 24, 13, 13, 13);
	rad(g, w - 19, 16, 1, w - 17.5, 19.5, 8, [[0, [1, 0.75, 0.7, 1]], [1, [0.6, 0.12, 0.1, 1]]]);
	g.fill();
	g.set_source_rgba(1, 1, 1, 0.9);
	g.set_line_width(1.5);
	g.move_to(w - 20.5, 16.5); g.line_to(w - 14.5, 22.5);
	g.move_to(w - 14.5, 16.5); g.line_to(w - 20.5, 22.5);
	g.stroke();
	// display screen: bezel, glass, dot grid
	if (L.cdj) cdjBg(g, m, col);
	else drawScreen(g, 8, DSP_Y, w - 16, DSP_H, col);
	// channel strip guides for the mixer
	if (L.strips) {
		for (var c = 0; c < 6; c++) {
			rrect(g, 14 + c * 50 + 3, KNOB_TOP, 44, 214, 4);
			g.set_source_rgba(0, 0, 0, 0.06);
			g.fill();
			emboss(g, 'CH ' + (c + 1), 14 + c * 50 + 25, KNOB_TOP + 228, 8, [0.15, 0.17, 0.2, 1], 'c', true);
		}
		rrect(g, 330, KNOB_TOP, 184, 214, 4);
		g.set_source_rgba(0, 0, 0, 0.06);
		g.fill();
		emboss(g, 'ECHO  /  PLATE  /  MASTER', 422, KNOB_TOP + 228, 8, [0.15, 0.17, 0.2, 1], 'c', true);
	}
	// jack plates
	function plate(p, dark) {
		if (!p) return;
		rrect(g, p[0], p[1], p[2], p[3], 5);
		if (dark) lin(g, 0, p[1], 0, p[1] + p[3], [[0, [0.24, 0.25, 0.28, 1]], [1, [0.14, 0.15, 0.17, 1]]]);
		else lin(g, 0, p[1], 0, p[1] + p[3], [[0, [0.66, 0.68, 0.71, 1]], [1, [0.56, 0.58, 0.61, 1]]]);
		g.fill();
		rrect(g, p[0] + 0.5, p[1] + 0.5, p[2] - 1, p[3] - 1, 5);
		g.set_source_rgba(0, 0, 0, 0.45);
		g.set_line_width(1);
		g.stroke();
	}
	plate(L.inPlate, false);
	plate(L.outPlate, true);
	for (var i = 0; i < L.ins.length; i++) {
		emboss(g, T.ins[i][0], L.ins[i][0], L.ins[i][1] - 14, 6.5, [0.1, 0.11, 0.13, 1], 'c', true);
		drawJack(g, L.ins[i][0], L.ins[i][1], T.ins[i][1]);
	}
	for (i = 0; i < L.outs.length; i++) {
		text(g, T.outs[i][0], L.outs[i][0], L.outs[i][1] - 14, 6.5, [0.95, 0.96, 1, 1], 'c', true);
		drawJack(g, L.outs[i][0], L.outs[i][1], T.outs[i][1]);
	}
	if (L.meter) {
		drawLCD(g, L.meter[0], L.meter[1], L.meter[2], L.meter[3]);
	}
	// knob labels
	for (var k = 0; k < L.knobs.length; k++) {
		var kp = L.knobs[k], kn = T.knobs[k];
		if (!kp || cdjIsBtn(kp)) continue;
		var lb = L.cdj ? kn.label.replace(/ [AB]$/, '') : kn.label;
		if (kp[3]) emboss(g, lb, kp[0], kp[1] - kp[4] / 2 - 4, 7, [0.12, 0.13, 0.16, 1], 'c', true);
		else emboss(g, lb, kp[0], kp[1] + kp[2] + 13, kp[2] >= 14 || L.cdj ? 8 : 7, [0.12, 0.13, 0.16, 1], 'c', true);
	}
	return new Image(g);
}
function isToggle(kn) { return kn.fmt[0] === 'list' && kn.fmt[1].length === 2; }
// the value window under a knob: choices on every big knob, every value on the CDJ.
// Fixed width (the widest choice), so a knob redrawn while it turns covers the old one.
function lcdWidth(g, m, kn) {
	if (kn.lw) return kn.lw;
	g.select_font_face('Arial', 'normal', 'bold');
	g.set_font_size(7);
	var w = 30;
	if (kn.fmt[0] === 'list') for (var i = 0; i < kn.fmt[1].length; i++) w = Math.max(w, g.text_measure(kn.fmt[1][i])[0] + 8);
	else w = 40;
	kn.lw = Math.min(w, 42);
	return kn.lw;
}
function knobValue(g, m, k, kp, kn) {
	if (!(kn.fmt[0] === 'list' && kp[2] >= 13) && !m.L.cdj) return;
	var ly = kp[1] + kp[2] + 13, s = fmtVal(kn, m.vals[k], m), tw = lcdWidth(g, m, kn);
	drawLCD(g, kp[0] - tw / 2, ly + 3, tw, 11);
	text(g, s, kp[0], ly + 11.5, 7, LCD_TXT, 'c', true);
}
// value layer: the static layer plus knobs, switches and steps
function renderPanel(m) {
	var T = m.type, w = T.w, h = PH, L = m.L;
	if (!m.bg) m.bg = renderBg(m);
	var g = new MGraphics(w, h);
	g.relative_coords = 0;
	g.autofill = 0;
	g.image_surface_draw(m.bg);
	var col = hex(T.color);
	// knobs and switches
	for (var k = 0; k < L.knobs.length; k++) {
		var kp = L.knobs[k], kn = T.knobs[k];
		if (!kp) continue;
		if (isToggle(kn)) { drawToggle(g, kp[0], kp[1], kp[2], m.vals[k] > 0.5, col, cdjIsBtn(kp) ? kp[5] : fmtVal(kn, m.vals[k]), kp[3], kp[4]); continue; }
		drawKnob(g, kp[0], kp[1], kp[2], m.vals[k], col, kn);
		knobValue(g, m, k, kp, kn);
	}
	// sequencer step field
	if (L.steps) {
		var S = L.steps;
		rrect(g, S[0] - 2, S[1] - 2, S[2] + 4, S[3] + 4, 5);
		g.set_source_rgba(1, 1, 1, 0.4);
		g.fill();
		drawLCD(g, S[0], S[1], S[2], S[3]);
		var cw = S[2] / 16;
		for (var st = 0; st < 16; st++) {
			var sx = S[0] + st * cw;
			var on = m.vals[32 + st] > 0.5;
			var pv = m.vals[16 + st];
			var bh = 8 + pv * 58;
			rrect(g, sx + 3, S[1] + 70 - bh, cw - 6, bh, 2);
			g.set_source_rgba(col[0], col[1], col[2], on ? 0.9 : 0.25);
			g.fill();
			// gate button
			rrect(g, sx + 3, S[1] + 76, cw - 6, 13, 3);
			if (on) lin(g, 0, S[1] + 76, 0, S[1] + 89, [[0, shade(col, 1.4)], [1, shade(col, 0.8)]]);
			else g.set_source_rgba(0.2, 0.24, 0.3, 1);
			g.fill();
			// accent
			rrect(g, sx + 3, S[1] + 93, cw - 6, 9, 3);
			if (m.vals[48 + st] > 0.5) g.set_source_rgba(1, 0.75, 0.25, 1); else g.set_source_rgba(0.2, 0.24, 0.3, 1);
			g.fill();
			if (st % 4 === 0) text(g, '' + (st + 1), sx + cw / 2, S[1] + 10, 7, [0.6, 0.8, 1, 0.8], 'c', true);
		}
	}
	if (L.perf) drawPerfField(g, m, col);
	m.img = new Image(g);
	m.dirty = false;
}

// ------------------------------------------------------------ frame
function rowY(row) { return ROW0 + row * ROW_PITCH; }
function totalWidth() { return Math.max(rowEnd(0), rowEnd(1)) + 200; }
function jackPos(slot, isOut, idx) {
	var m = moduleAtSlot(slot);
	if (!m) return null;
	var p = isOut ? m.L.outs[idx] : m.L.ins[idx];
	if (!p) return null;
	return [m.x - scrollX + p[0], rowY(m.row) + p[1]];
}
function monVal(slot, o) { var v = mon[CAT.MON_CUR + slot * NO + o]; return v === undefined ? 0 : v; }
function holdVal(slot, o) { var v = mon[CAT.MON_HOLD + slot * NO + o]; return v === undefined ? 0 : v; }

function paint() {
	var g = mgraphics;
	var sz = mgraphics.size;
	if (sz && sz[0] > 0) { W = sz[0]; H = sz[1]; }
	// rack background: dark carbon with rails (cached; redrawn when the size or rail offset changes)
	var key = W + 'x' + H + ':' + Math.floor(scrollX % 30);
	if (bgKey !== key) {
		var bg = new MGraphics(W, H);
		bg.relative_coords = 0;
		bg.autofill = 0;
		bg.rectangle(0, 0, W, H);
		lin(bg, 0, 0, 0, H, [[0, [0.13, 0.14, 0.16, 1]], [1, [0.07, 0.07, 0.08, 1]]]);
		bg.fill();
		for (var r = 0; r < 2; r++) {
			var ry = rowY(r);
			var rails = [ry - 5, ry + PH - 3];
			for (var q = 0; q < 2; q++) {
				bg.rectangle(0, rails[q], W, 8);
				lin(bg, 0, rails[q], 0, rails[q] + 8, [[0, [0.8, 0.81, 0.84, 1]], [0.5, [0.5, 0.52, 0.55, 1]], [1, [0.3, 0.31, 0.33, 1]]]);
				bg.fill();
				for (var hx = 14 - (scrollX % 30); hx < W; hx += 30) bg.ellipse(hx - 2, rails[q] + 2, 4, 4);
				bg.set_source_rgba(0.08, 0.08, 0.1, 1);
				bg.fill();
			}
		}
		bgImg = new Image(bg);
		bgKey = key;
	}
	g.image_surface_draw(bgImg);
	// modules
	var j, m;
	for (j = 0; j < mods.length; j++) {
		m = mods[j];
		var mx = m.x - scrollX, my = rowY(m.row);
		if (mx > W || mx + m.type.w < 0) continue;
		if (m.dirty || !m.img) renderPanel(m);
		g.save();
		g.translate(mx, my);
		g.image_surface_draw(m.img);
		paintDynamic(g, m);
		g.restore();
	}
	// cables
	paintCables(g);
	// cable being dragged
	if (drag && drag.kind === 'cable') {
		var a = drag.from;
		drawCable(g, a[0], a[1], drag.x, drag.y, KIND_COL[drag.jkind], 0.9, 0, drag.jkind);
	}
	paintToolbar(g);
	if (menuOpen) paintMenu(g);
	if (presetOpen) paintPresets(g);
	// scrollbar
	var tw = totalWidth();
	g.rectangle(0, H - SCROLL_H, W, SCROLL_H);
	g.set_source_rgba(0.05, 0.05, 0.06, 1);
	g.fill();
	if (tw > W) {
		var bw = Math.max(40, W * W / tw), bx = (W - bw) * scrollX / (tw - W);
		rrect(g, bx + 2, H - SCROLL_H + 2, bw - 4, SCROLL_H - 4, 5);
		lin(g, 0, H - SCROLL_H, 0, H, [[0, [0.75, 0.77, 0.8, 1]], [1, [0.4, 0.42, 0.45, 1]]]);
		g.fill();
	}
}

function paintDynamic(g, m) {
	var T = m.type, L = m.L, w = T.w, col = hex(T.color);
	// the knob being turned is drawn live over the cached panel (no panel re-render per mouse move)
	if (m.live >= 0 && L.knobs[m.live]) {
		var lk = L.knobs[m.live];
		drawKnob(g, lk[0], lk[1], lk[2], m.vals[m.live], col, T.knobs[m.live], true);
		knobValue(g, m, m.live, lk, T.knobs[m.live]);
	}
	if (L.cdj) cdjDynamic(g, m, col);
	paintDisplay(g, m);
	// output activity LEDs (peak over the last frame, so short gates show)
	for (var o = 0; o < L.outs.length; o++) {
		var v = Math.min(1, holdVal(m.slot, o));
		var p = L.outs[o];
		var kc = KIND_COL[T.outs[o][1]];
		g.ellipse(p[0] + 8, p[1] - 12, 5, 5);
		g.set_source_rgba(kc[0] * (0.25 + 0.75 * v), kc[1] * (0.25 + 0.75 * v), kc[2] * (0.25 + 0.75 * v), 1);
		g.fill();
		if (v > 0.2) {
			g.ellipse(p[0] + 5, p[1] - 15, 11, 11);
			g.set_source_rgba(kc[0], kc[1], kc[2], 0.25 * v);
			g.fill();
		}
	}
	// modulated knobs: depth arc and the live value
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (R.slot !== m.slot) continue;
		var kp = L.knobs[R.k], kn = T.knobs[R.k];
		if (!kp) continue;
		var sk = srcKind(R.src), kc2 = KIND_COL[sk];
		if (R.steps > 1) continue;
		var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, base = m.vals[R.k];
		var lo = Math.max(0, Math.min(1, base - Math.abs(R.depth))), hi = Math.max(0, Math.min(1, base + Math.abs(R.depth)));
		// dark under-stroke so the range reads on the light panels too
		var aa = a0 + (a1 - a0) * lo, ab = a0 + (a1 - a0) * Math.max(hi, lo + 0.001);
		g.set_line_width(5);
		g.set_source_rgba(0.04, 0.05, 0.1, 0.55);
		g.arc(kp[0], kp[1], kp[2] + 7.5, aa, ab);
		g.stroke();
		g.set_line_width(3);
		g.set_source_rgba(kc2[0], kc2[1], kc2[2], 0.95);
		g.arc(kp[0], kp[1], kp[2] + 7.5, aa, ab);
		g.stroke();
		var ev = Math.max(0, Math.min(1, base + modSum(m.slot, R.k)));
		var ang = a0 + (a1 - a0) * ev;
		dot(g, kp[0] + Math.cos(ang) * (kp[2] + 7.5), kp[1] + Math.sin(ang) * (kp[2] + 7.5), 1.8, kc2, 1);
	}
	if (L.steps) {
		var cur = Math.round(monVal(m.slot, 5) * 16);
		var S = L.steps, cw = S[2] / 16;
		if (monVal(m.slot, 5) > 0 || monVal(m.slot, 1) > 0) {
			rrect(g, S[0] + cur * cw + 1, S[1] + 2, cw - 2, S[3] - 4, 3);
			g.set_source_rgba(1, 1, 1, 0.13 + 0.25 * monVal(m.slot, 1));
			g.fill();
		}
	}
	if (L.perf) drawPerfHeads(g, m);
	if (L.meter) {
		var M = L.meter;
		var lv = [monG[0] || 0, monG[1] || 0];
		for (var c = 0; c < 2; c++) {
			var segs = 20;
			for (var i = 0; i < segs; i++) {
				var db = -48 + i * 2.6;
				var lit = (lv[c] > 0 && 20 * Math.log(lv[c]) / Math.LN10 >= db);
				var sc = i > 16 ? [1, 0.25, 0.2] : (i > 12 ? [1, 0.8, 0.2] : [0.3, 0.95, 0.5]);
				g.rectangle(M[0] + 10 + c * 24, M[1] + M[3] - 8 - (i + 1) * 5, 16, 3.5);
				g.set_source_rgba(sc[0], sc[1], sc[2], lit ? 1 : 0.12);
				g.fill();
			}
		}
		var gr = monG[2] || 0;
		if (gr > 0.01) text(g, 'LIMIT', M[0] + M[2] / 2, M[1] + 10, 7, [1, 0.6, 0.3, 1], 'c', true);
	}
}

// lvl (0..1): how much signal runs through the cable right now. The cable
// glows with it and bright pulses travel from the output to the input.
function drawCable(g, x1, y1, x2, y2, c, alpha, lvl, kind) {
	var dx = x2 - x1, dy = y2 - y1;
	var dist = Math.sqrt(dx * dx + dy * dy);
	var sag = 20 + dist * 0.16;
	var lim = H - SCROLL_H - 8 - Math.max(y1, y2);
	if (sag > lim) sag = Math.max(0, lim);
	g.set_line_cap('round');
	lvl = lvl ? Math.min(1, lvl) : 0;
	if (lvl > 0.02) {
		g.move_to(x1, y1);
		g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
		g.set_line_width(13);
		g.set_source_rgba(c[0], c[1], c[2], 0.22 * lvl * Math.max(alpha, 0.4));
		g.stroke();
	}
	g.move_to(x1, y1);
	g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
	g.set_line_width(7);
	g.set_source_rgba(0, 0, 0, 0.35 * alpha);
	g.stroke();
	g.move_to(x1, y1);
	g.curve_to(x1 + dx * 0.15, y1 + sag, x2 - dx * 0.15, y2 + sag, x2, y2);
	g.set_line_width(5);
	g.set_source_rgba(c[0], c[1], c[2], alpha);
	g.stroke();
	g.move_to(x1, y1 - 1.2);
	g.curve_to(x1 + dx * 0.15, y1 + sag - 1.2, x2 - dx * 0.15, y2 + sag - 1.2, x2, y2 - 1.2);
	g.set_line_width(1.4);
	g.set_source_rgba(1, 1, 1, 0.35 * alpha);
	g.stroke();
	g.set_line_cap('butt');
	if (lvl > 0.02) {
		var speed = kind === 'a' ? 0.045 : (kind === 'g' ? 0.03 : 0.015), np = Math.max(2, Math.min(6, Math.round(dist / 90)));
		for (var pI = 0; pI < np; pI++) {
			var t = ((frame * speed) + pI / np) % 1, u = 1 - t;
			var bx = u * u * u * x1 + 3 * u * u * t * (x1 + dx * 0.15) + 3 * u * t * t * (x2 - dx * 0.15) + t * t * t * x2;
			var by = u * u * u * y1 + 3 * u * u * t * (y1 + sag) + 3 * u * t * t * (y2 + sag) + t * t * t * y2;
			var pr = 2 + 3 * lvl;
			rad(g, bx, by, 0.5, bx, by, pr * 2.2, [[0, [1, 1, 1, 0.85 * lvl * Math.max(alpha, 0.5)]], [0.35, [c[0], c[1], c[2], 0.6 * lvl * Math.max(alpha, 0.5)]], [1, [c[0], c[1], c[2], 0]]]);
			g.ellipse(bx - pr * 2.2, by - pr * 2.2, pr * 4.4, pr * 4.4);
			g.fill();
		}
	}
	// plugs
	var ends = [[x1, y1], [x2, y2]];
	for (var i = 0; i < 2; i++) {
		g.ellipse(ends[i][0] - 5.5, ends[i][1] - 5.5, 11, 11);
		rad(g, ends[i][0] - 2, ends[i][1] - 2, 0.5, ends[i][0], ends[i][1], 6, [[0, shade(c, 1.6)], [1, shade(c, 0.6)]]);
		g.fill();
	}
}
function paintCables(g) {
	for (var k in cab) {
		var dst = +k, src = cab[k];
		var a = jackPos(Math.floor(src / NO), true, src % NO);
		var b = jackPos(Math.floor(dst / NI), false, dst % NI);
		if (!a || !b) continue;
		if (drag && drag.kind === 'cable' && drag.lifted === dst) continue;
		var sm = moduleAtSlot(Math.floor(src / NO));
		var kind = sm.type.outs[src % NO][1];
		drawCable(g, a[0], a[1], b[0], b[1], KIND_COL[kind], cableAlpha, cableLevel(src, kind), kind);
	}
	// modulation cables into knobs and switches
	for (var r = 0; r < routes.length; r++) {
		var R = routes[r];
		if (drag && drag.kind === 'cable' && drag.liftedRoute === R) continue;
		var a2 = jackPos(Math.floor(R.src / NO), true, R.src % NO);
		var tm = moduleAtSlot(R.slot);
		if (!a2 || !tm) continue;
		var pp = modPlugPos(tm, R.k);
		var k2 = srcKind(R.src);
		drawCable(g, a2[0], a2[1], tm.x - scrollX + pp[0], rowY(tm.row) + pp[1], KIND_COL[k2], cableAlpha, cableLevel(R.src, k2), k2);
	}
}
// cable glow: audio by its peak (dB scaled), CV by its size, gates when high
function cableLevel(src, kind) {
	var v = holdVal(Math.floor(src / NO), src % NO);
	if (kind === 'a') return v > 0.001 ? Math.max(0, Math.min(1, (20 * Math.log(v) / Math.LN10 + 48) / 48)) : 0;
	return Math.min(1, v);
}

// toolbar buttons
var BTNS = [
	{ id: 'add', label: '+ ADD MODULE', w: 112 },
	{ id: 'init', label: 'INIT PATCH', w: 84 },
	{ id: 'clear', label: 'CLEAR', w: 60 },
	{ id: 'save', label: 'SAVE', w: 52 },
	{ id: 'load', label: 'LOAD', w: 52 },
	{ id: 'presets', label: 'PRESETS', w: 76 },
	{ id: 'alpha', label: 'CABLES', w: 72 }
];
function btnRects() {
	var x = 196, out = [];
	for (var i = 0; i < BTNS.length; i++) { out.push([x, 6, BTNS[i].w, 22]); x += BTNS[i].w + 6; }
	return out;
}
function paintToolbar(g) {
	g.rectangle(0, 0, W, TOOL_H);
	lin(g, 0, 0, 0, TOOL_H, [[0, [0.32, 0.34, 0.38, 1]], [0.5, [0.18, 0.19, 0.22, 1]], [1, [0.1, 0.1, 0.12, 1]]]);
	g.fill();
	g.rectangle(0, TOOL_H - 1, W, 1);
	g.set_source_rgba(0, 0, 0, 1);
	g.fill();
	g.select_font_face('Arial', 'italic', 'bold');
	g.set_font_size(18);
	lin(g, 0, 8, 0, 26, [[0, [1, 1, 1, 1]], [0.5, [0.75, 0.8, 0.88, 1]], [1, [0.45, 0.5, 0.58, 1]]]);
	g.move_to(12, 24);
	g.show_text('PatchMind');
	g.set_font_size(10);
	g.set_source_rgba(0.4, 0.8, 1, 1);
	g.move_to(112, 24);
	g.show_text('RACK');
	var R = btnRects();
	for (var i = 0; i < BTNS.length; i++) {
		var r = R[i];
		rrect(g, r[0], r[1], r[2], r[3], 11);
		var hot = (BTNS[i].id === 'add' && menuOpen) || (BTNS[i].id === 'presets' && presetOpen);
		lin(g, 0, r[1], 0, r[1] + r[3], hot ? [[0, [0.5, 0.8, 1, 1]], [1, [0.1, 0.35, 0.7, 1]]] : [[0, [0.85, 0.87, 0.9, 1]], [0.5, [0.6, 0.62, 0.66, 1]], [0.51, [0.48, 0.5, 0.54, 1]], [1, [0.62, 0.64, 0.68, 1]]]);
		g.fill();
		rrect(g, r[0] + 0.5, r[1] + 0.5, r[2] - 1, r[3] - 1, 11);
		g.set_source_rgba(0, 0, 0, 0.6);
		g.set_line_width(1);
		g.stroke();
		var lbl = BTNS[i].label;
		if (BTNS[i].id === 'alpha') lbl = 'CABLES ' + Math.round(cableAlpha * 100) + '%';
		text(g, lbl, r[0] + r[2] / 2, r[1] + 15, 9, hot ? [1, 1, 1, 1] : [0.08, 0.09, 0.12, 1], 'c', true);
	}
	// transport LCD
	var lx = W - 380;
	drawLCD(g, lx, 6, 370, 22);
	var run = monG[4] > 0.5;
	var bars = monG[3] || 0;
	var s = (run ? '▶ LIVE  ' : '■ LIVE  ') + 'BAR ' + (Math.floor(bars) + 1) + '.' + (Math.floor((bars % 1) * 4) + 1);
	s += '   ' + (monG[5] || 120).toFixed(1) + ' BPM   MIDI ' + (monG[6] > 0 ? Math.round(monG[6]) : '-');
	if (statusT > 0) s = status;
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(11);
	rgba(g, LCD_TXT);
	g.move_to(lx + 8, 21);
	g.show_text(s.toUpperCase());
}
// menus run in columns so every entry fits the window
var MENU_ROW = 21, MENU_W = 196;
function colRects(n, x0) {
	var rows = Math.floor((H - TOOL_H - 24) / MENU_ROW), out = [];
	for (var i = 0; i < n; i++) out.push([x0 + Math.floor(i / rows) * (MENU_W + 4), TOOL_H + 2 + (i % rows) * MENU_ROW, MENU_W, MENU_ROW]);
	return out;
}
function menuBack(g, R) {
	var x1 = 0, y1 = 0;
	for (var i = 0; i < R.length; i++) { x1 = Math.max(x1, R[i][0] + R[i][2]); y1 = Math.max(y1, R[i][1] + R[i][3]); }
	rrect(g, R[0][0] - 3, R[0][1] - 3, x1 - R[0][0] + 6, y1 - R[0][1] + 6, 6);
	g.set_source_rgba(0, 0, 0, 0.6);
	g.fill();
}
function menuRects() { return colRects(TYPES.length, btnRects()[0][0]); }
function presetRects() { return colRects(PRESETS.length, btnRects()[0][0]); }
function paintPresets(g) {
	var R = presetRects();
	if (!R.length) return;
	menuBack(g, R);
	for (var i = 0; i < PRESETS.length; i++) {
		var r = R[i], P = PRESETS[i];
		g.rectangle(r[0], r[1], r[2], r[3]);
		lin(g, 0, r[1], 0, r[1] + r[3], [[0, [0.9, 0.91, 0.93, 1]], [1, [0.72, 0.74, 0.77, 1]]]);
		g.fill();
		g.rectangle(r[0], r[1], 6, r[3]);
		rgba(g, hex(P.color));
		g.fill();
		text(g, P.name, r[0] + 12, r[1] + 14, 9.5, [0.08, 0.09, 0.12, 1], 'l', true);
		text(g, P.cat, r[0] + r[2] - 6, r[1] + 14, 7.5, [0.3, 0.32, 0.36, 1], 'r', true);
	}
}
function paintMenu(g) {
	var R = menuRects();
	menuBack(g, R);
	for (var i = 0; i < TYPES.length; i++) {
		var r = R[i], T = TYPES[i];
		var used = 0;
		for (var j = 0; j < mods.length; j++) if (mods[j].type === T) used++;
		g.rectangle(r[0], r[1], r[2], r[3]);
		lin(g, 0, r[1], 0, r[1] + r[3], [[0, [0.9, 0.91, 0.93, 1]], [1, [0.72, 0.74, 0.77, 1]]]);
		g.fill();
		g.rectangle(r[0], r[1], 6, r[3]);
		rgba(g, hex(T.color));
		g.fill();
		var full = used >= T.count;
		text(g, T.name, r[0] + 14, r[1] + 14, 9.5, full ? [0.5, 0.5, 0.5, 1] : [0.08, 0.09, 0.12, 1], 'l', true);
		text(g, used + '/' + T.count, r[0] + r[2] - 8, r[1] + 14, 8.5, [0.25, 0.27, 0.3, 1], 'r', true);
	}
}

// ------------------------------------------------------------ hit testing
function hitModule(x, y) {
	for (var j = mods.length - 1; j >= 0; j--) {
		var m = mods[j], mx = m.x - scrollX, my = rowY(m.row);
		if (x >= mx && x < mx + m.type.w && y >= my && y < my + PH) return { m: m, lx: x - mx, ly: y - my };
	}
	return null;
}
function hitIn(h) {
	var L = h.m.L, i;
	if (L.cbtns) {
		for (i = 0; i < L.cbtns.length; i++) {
			var cbt = L.cbtns[i];
			if (h.lx >= cbt.x && h.lx < cbt.x + cbt.w && h.ly >= cbt.y && h.ly < cbt.y + cbt.h) return { what: 'cbtn', b: cbt };
		}
	}
	for (i = 0; i < routes.length; i++) {
		if (routes[i].slot !== h.m.slot) continue;
		// a cable on a knob plugs into its centre: the knob still turns there (right-click removes the cable)
		if (routes[i].k < h.m.type.knobs.length && !isToggle(h.m.type.knobs[routes[i].k])) continue;
		var pp = modPlugPos(h.m, routes[i].k);
		if (Math.abs(h.lx - pp[0]) < 7 && Math.abs(h.ly - pp[1]) < 7) return { what: 'plug', R: routes[i], k: routes[i].k };
	}
	for (i = 0; i < L.knobs.length; i++) {
		var k = L.knobs[i];
		if (!k) continue;
		var dx = h.lx - k[0], dy = h.ly - k[1];
		if (isToggle(h.m.type.knobs[i])) {
			var tsz = toggleSize(k);
			if (Math.abs(dx) <= tsz[0] / 2 + 2 && Math.abs(dy) <= tsz[1] / 2 + 2) return { what: 'knob', k: i, toggle: true };
			continue;
		}
		if (dx * dx + dy * dy <= (k[2] + 5) * (k[2] + 5)) return { what: 'knob', k: i };
	}
	for (i = 0; i < L.ins.length; i++) if (Math.abs(h.lx - L.ins[i][0]) < 11 && Math.abs(h.ly - L.ins[i][1]) < 11) return { what: 'in', k: i };
	for (i = 0; i < L.outs.length; i++) if (Math.abs(h.lx - L.outs[i][0]) < 11 && Math.abs(h.ly - L.outs[i][1]) < 11) return { what: 'out', k: i };
	var w = h.m.type.w;
	if (h.lx >= w - 26 && h.lx <= w - 8 && h.ly >= 11 && h.ly <= 29) return { what: 'close' };
	if (h.ly < 44) return { what: 'header' };
	if (L.perf) {
		var P = L.perf;
		if (h.lx >= P[0] && h.lx < P[0] + P[2] && h.ly >= P[1] && h.ly < P[1] + P[3]) {
			var lane = h.ly - P[1] < P[3] / 2 ? 0 : 1;
			return { what: 'pstep', k: 16 + lane * 16 + Math.min(15, Math.floor((h.lx - P[0]) / (P[2] / 16))) };
		}
	}
	if (L.steps) {
		var S = L.steps;
		if (h.lx >= S[0] && h.lx < S[0] + S[2] && h.ly >= S[1] && h.ly < S[1] + S[3]) {
			var st = Math.floor((h.lx - S[0]) / (S[2] / 16));
			var yy = h.ly - S[1];
			if (yy >= 93) return { what: 'acc', k: st };
			if (yy >= 76) return { what: 'gate', k: st };
			return { what: 'pitch', k: st, y: yy };
		}
	}
	return { what: 'panel' };
}

// ------------------------------------------------------------ mouse
function onclick(x, y, but, cmd, shift, caps, opt, ctrl) {
	var i, R;
	if (presetOpen) {
		R = presetRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) {
				if (loadList(PRESETS[i].state)) { scrollX = 0; say('Preset: ' + PRESETS[i].name); changed(); }
				break;
			}
		}
		presetOpen = false;
		mgraphics.redraw();
		return;
	}
	if (menuOpen) {
		R = menuRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) {
				var m = addModule(TYPES[i]);
				if (m) { scrollTo(m); changed(); }
				break;
			}
		}
		menuOpen = false;
		mgraphics.redraw();
		return;
	}
	if (y < TOOL_H) {
		R = btnRects();
		for (i = 0; i < R.length; i++) {
			if (x >= R[i][0] && x < R[i][0] + R[i][2] && y >= R[i][1] && y < R[i][1] + R[i][3]) toolbar(BTNS[i].id);
		}
		return;
	}
	if (y >= H - SCROLL_H) { drag = { kind: 'scroll', x0: x, s0: scrollX }; return; }
	var h = hitModule(x, y);
	if (!h) { drag = { kind: 'pan', x0: x, s0: scrollX }; return; }
	var t = hitIn(h), m2 = h.m;
	var rclick = !!ctrl;
	if (t.what === 'cbtn') {
		var hold = cdjPress(m2, t.b, shift, rclick);
		if (hold) drag = { kind: 'hold', m: m2, dk: t.b.dk, code: hold.code, arg: hold.arg };
	} else if (t.what === 'plug' && rclick) {
		removeRoute(t.R); changed(); say('Modulation cable removed');
	} else if (t.what === 'plug') {
		// lift a modulation cable off its knob
		var ps = t.R.src;
		drag = { kind: 'cable', from: jackPos(Math.floor(ps / NO), true, ps % NO), src: ps, jkind: srcKind(ps), x: x, y: y, liftedRoute: t.R };
	} else if (t.what === 'knob' && t.toggle && !opt) {
		focus = { m: m2, k: t.k };
		m2.vals[t.k] = m2.vals[t.k] > 0.5 ? 0 : 1;
		writeParam(m2, t.k); m2.dirty = true; changed();
	} else if (t.what === 'knob') {
		focus = { m: m2, k: t.k };
		var rk = routesOn(m2.slot, t.k);
		// Ctrl (or Alt / Cmd) drag on a modulated knob sets the modulation range;
		// a right-click (Ctrl-click) that does not move removes the newest cable on it
		if ((ctrl || opt || cmd) && rk.length) drag = { kind: 'depth', R: rk[rk.length - 1], y0: y, d0: rk[rk.length - 1].depth, rclick: rclick, moved: false };
		else drag = { kind: 'knob', m: m2, k: t.k, y0: y, v0: m2.vals[t.k], acc: 0 };
	} else if (t.what === 'out' && rclick) {
		removeNewest(m2.slot * NO + t.k);
	} else if (t.what === 'in' && rclick) {
		var rkey = m2.slot * NI + t.k;
		if (cab[rkey] !== undefined) { delete cab[rkey]; delete cabT[rkey]; writeCables(); changed(); say('Cable removed'); }
	} else if (t.what === 'out') {
		drag = { kind: 'cable', from: jackPos(m2.slot, true, t.k), src: m2.slot * NO + t.k, jkind: m2.type.outs[t.k][1], x: x, y: y };
		if (opt) {   // alt-click an output: pull every cable from it
			for (var c in cab) if (cab[c] === m2.slot * NO + t.k) delete cab[c];
			writeCables(); changed(); drag = null;
		}
	} else if (t.what === 'in') {
		var key = m2.slot * NI + t.k;
		if (cab[key] !== undefined) {
			// lift the existing cable off this input
			var src = cab[key];
			var sm = moduleAtSlot(Math.floor(src / NO));
			drag = { kind: 'cable', from: jackPos(Math.floor(src / NO), true, src % NO), src: src, jkind: sm.type.outs[src % NO][1], x: x, y: y, lifted: key };
		} else {
			// an empty input: drag the cable the other way, onto an output
			drag = { kind: 'cable', from: jackPos(m2.slot, false, t.k), dst: key, jkind: m2.type.ins[t.k][1], x: x, y: y };
		}
	} else if (t.what === 'panel' && m2.L.cdj && cdjScreenClick(m2, h.lx, h.ly)) {
		// handled: seek or load
	} else if (t.what === 'panel' && h.ly >= DSP_Y && h.ly < DSP_Y + DSP_H && m2.type.files) {
		askFile(fileAt(m2, h.lx));
	} else if (t.what === 'panel' && h.ly >= DSP_Y && h.ly < DSP_Y + DSP_H && m2.type.ui === 'pad') {
		drawStart(m2, h.lx, h.ly);
	} else if (t.what === 'close') {
		removeModule(m2);
	} else if (t.what === 'header') {
		drag = { kind: 'move', m: m2, x0: x, y0: y, mx0: m2.x, row0: m2.row };
	} else if (t.what === 'gate' || t.what === 'acc') {
		var idx = (t.what === 'gate' ? 32 : 48) + t.k;
		m2.vals[idx] = m2.vals[idx] > 0.5 ? 0 : 1;
		writeParam(m2, idx); m2.dirty = true; changed();
	} else if (t.what === 'pitch') {
		setStepPitch(m2, t.k, t.y);
		drag = { kind: 'steps', m: m2 };
	} else if (t.what === 'pstep') {
		drag = { kind: 'pstep', m: m2, k: t.k, y0: y, v0: perfLevel(m2.vals[t.k]), moved: false, back: shift };
	}
	mgraphics.redraw();
}
function setStepPitch(m, st, yy) {
	var v = Math.max(0, Math.min(1, (70 - yy - 8) / 58));
	v = Math.round(v * 14) / 14;
	if (m.vals[16 + st] !== v) { m.vals[16 + st] = v; writeParam(m, 16 + st); m.dirty = true; changed(); }
}
function ondrag(x, y, but, cmd, shift, caps, opt, ctrl) {
	if (!drag) return;
	var d = drag;
	if (d.kind === 'draw') {
		drawAdd(x - (d.m.x - scrollX), y - rowY(d.m.row));
		if (!but) { drawEnd(); drag = null; }
		mgraphics.redraw();
		return;
	}
	if (d.kind === 'hold') {
		if (!but) { cdjCmd(d.m, d.dk, d.code, d.arg); drag = null; mgraphics.redraw(); }
		return;
	}
	if (d.kind === 'knob') {
		var kn = d.m.type.knobs[d.k];
		var nv = d.v0 + (d.y0 - y) / (shift ? 900 : 180);
		nv = Math.max(0, Math.min(1, nv));
		var n = knobSteps(kn);
		if (n > 1) nv = Math.round(nv * (n - 1)) / (n - 1);
		// the value goes to gen~ at once; the panel picture is rebuilt only on release
		d.m.live = d.k;
		if (!but) { d.m.live = -1; d.m.dirty = true; }
		if (nv !== d.m.vals[d.k]) {
			d.m.vals[d.k] = nv; writeParam(d.m, d.k); changedQuiet();
			updatePattern(d.m, true);
			if (d.m.type.ui === 'perf' && (kn.key === 'pre1' || kn.key === 'pre2')) { applyPerfPreset(d.m, kn.key === 'pre1' ? 0 : 1, true); d.m.dirty = true; }
		}
	} else if (d.kind === 'depth') {
		if (Math.abs(y - d.y0) > 2) d.moved = true;
		if (d.R.steps < 2 && d.moved) {
			d.R.depth = Math.max(-1, Math.min(1, Math.round((d.d0 + (d.y0 - y) / (shift ? 600 : 150)) * 100) / 100));
			writeRoutes(); changedQuiet();
		}
		if (!but) {
			if (!d.moved && d.rclick) { removeRoute(d.R); changed(); say('Modulation cable removed'); }
			else if (d.moved && d.R.depth === 0) { removeRoute(d.R); changed(); say('Range at zero: modulation cable removed'); }
			else changed();
		}
	} else if (d.kind === 'cable') {
		d.x = x; d.y = y;
		if (!but) finishCable(x, y);
	} else if (d.kind === 'move') {
		var row = (y - ROW0) > ROW_PITCH - 20 ? 1 : 0;
		d.m.x = Math.max(RACK_X0, d.mx0 + (x - d.x0));
		d.m.row = row;
		if (!but) { packRow(0); packRow(1); changed(); }
	} else if (d.kind === 'scroll') {
		var tw = totalWidth();
		var bw = Math.max(40, W * W / tw);
		scrollX = Math.max(0, Math.min(tw - W, d.s0 + (x - d.x0) * (tw - W) / Math.max(1, W - bw)));
	} else if (d.kind === 'pan') {
		scrollX = Math.max(0, Math.min(Math.max(0, totalWidth() - W), d.s0 - (x - d.x0)));
	} else if (d.kind === 'pstep') {
		if (Math.abs(y - d.y0) > 3) d.moved = true;
		if (d.moved) setPerfStep(d.m, d.k, perfShape(d.m.vals[d.k]), Math.max(0, Math.min(1, d.v0 + (d.y0 - y) / 50)));
		if (!but && !d.moved) {
			var sh = perfShape(d.m.vals[d.k]), lv = perfLevel(d.m.vals[d.k]);
			setPerfStep(d.m, d.k, (sh + (d.back ? 9 : 1)) % 10, lv < 0.05 ? 1 : lv);
		}
	} else if (d.kind === 'steps') {
		var h = hitModule(x, y);
		if (h && h.m === d.m) { var t = hitIn(h); if (t.what === 'pitch') setStepPitch(d.m, t.k, t.y); }
	}
	if (!but) drag = null;
	mgraphics.redraw();
}
function finishCable(x, y) {
	var d = drag;
	if (d.lifted !== undefined) delete cab[d.lifted];
	if (d.liftedRoute) removeRoute(d.liftedRoute);
	var h = hitModule(x, y);
	if (h && d.dst !== undefined) {
		// started on an input: finish on an output
		var to = hitIn(h);
		if (to.what === 'out') { cab[d.dst] = h.m.slot * NO + to.k; cabT[d.dst] = ++stamp; }
	} else if (h) {
		var t = hitIn(h);
		if (t.what === 'knob' || t.what === 'plug') addRoute(d.src, h.m, t.k);
		else if (t.what === 'gate' || t.what === 'acc') addRoute(d.src, h.m, (t.what === 'gate' ? 32 : 48) + t.k);
		else if (t.what === 'in') {
			var ik = h.m.type.ins[t.k][1];
			if (ik === 'g' && d.jkind !== 'g' && d.jkind !== 'c') {
				say('Audio into a gate input: patched anyway');
			}
			cab[h.m.slot * NI + t.k] = d.src;
			cabT[h.m.slot * NI + t.k] = ++stamp;
		}
	}
	writeCables();
	changed();
}
// right-click an output: remove the cable (or knob modulation) placed from it most recently
function removeNewest(src) {
	var best = null, bt = -1, c;
	for (c in cab) if (cab[c] === src && (cabT[c] || 0) >= bt) { bt = cabT[c] || 0; best = { c: c }; }
	for (var r = 0; r < routes.length; r++) if (routes[r].src === src && (routes[r].t || 0) >= bt) { bt = routes[r].t || 0; best = { R: routes[r] }; }
	if (!best) return;
	if (best.R) removeRoute(best.R);
	else { delete cab[best.c]; delete cabT[best.c]; writeCables(); }
	changed();
	say('Cable removed');
}
function ondblclick(x, y, but, cmd, shift, caps, opt, ctrl) {
	var h = hitModule(x, y);
	if (!h) return;
	var t = hitIn(h);
	if (t.what === 'knob') {
		h.m.vals[t.k] = h.m.type.knobs[t.k].def;
		writeParam(h.m, t.k); h.m.dirty = true; changed();
		updatePattern(h.m, true);
	} else if (t.what === 'in') {
		delete cab[h.m.slot * NI + t.k];
		writeCables(); changed();
	} else if (t.what === 'plug') {
		removeRoute(t.R); changed();
	}
}
function onidle(x, y) {
	var h = hitModule(x, y);
	var f = null;
	if (h) {
		var t = hitIn(h);
		if (t.what === 'knob') f = { m: h.m, k: t.k };
		// a file dropped on the window goes to the file module last pointed at
		if (h.m.type.files) fileTarget = fileAt(h.m, h.lx);
	}
	if ((f && (!focus || focus.m !== f.m || focus.k !== f.k)) || (!f && focus)) { focus = f; mgraphics.redraw(); }
}
function onidleout() { if (focus) { focus = null; mgraphics.redraw(); } }
function onwheel(x, y, wx, wy) {
	scrollX = Math.max(0, Math.min(Math.max(0, totalWidth() - W), scrollX - (wx || 0) * 40 - (wy || 0) * 40));
	mgraphics.redraw();
}
function scrollTo(m) {
	if (m.x - scrollX + m.type.w > W) scrollX = Math.max(0, m.x + m.type.w - W + 20);
	if (m.x < scrollX) scrollX = Math.max(0, m.x - 20);
}
function toolbar(id) {
	if (id === 'add') { menuOpen = !menuOpen; presetOpen = false; }
	else if (id === 'presets') { presetOpen = !presetOpen; menuOpen = false; }
	else if (id === 'init') { initPatch(); say('Starter patch'); }
	else if (id === 'clear') { mods = []; cab = {}; routes = []; writeAll(); changed(); say('Rack cleared'); }
	else if (id === 'save') { outlet(0, 'savedialog'); }
	else if (id === 'load') { outlet(0, 'opendialog'); }
	else if (id === 'alpha') { cableAlpha = cableAlpha > 0.8 ? 0.45 : (cableAlpha > 0.4 ? 0.15 : 0.85); changed(); }
	mgraphics.redraw();
}
function onresize(w, h) { mgraphics.redraw(); }

// older Max js engines have no Math.tanh
if (!Math.tanh) Math.tanh = function (x) { if (x > 20) return 1; if (x < -20) return -1; var e = Math.exp(2 * x); return (e - 1) / (e + 1); };
// ------------------------------------------------------------ module displays
// Every module has a screen under its header that shows what it is doing,
// fed by gen~ through the ---pmmon buffer: m.d holds the slot's 128 display
// values (0..63 a scope trace, 64..127 module state, see dsp/rack.genexpr),
// and m.h keeps short histories that the poll task fills at 30 frames/s.
// Appended to rack_ui.js by build.py. ES5 only.

var NOTE_N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
function noteName(n) { n = Math.round(n); return NOTE_N[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 2); }
function traceCol(T) {
	var c = hex(T.color);
	return [c[0] + (1 - c[0]) * 0.35, c[1] + (1 - c[1]) * 0.35, c[2] + (1 - c[2]) * 0.35, 1];
}
function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }

// the screen itself, drawn once into the static panel layer
function drawScreen(g, x, y, w, h, col) {
	rrect(g, x - 2, y - 2, w + 4, h + 4, 5);
	lin(g, 0, y - 2, 0, y + h + 2, [[0, [0.3, 0.31, 0.34, 1]], [1, [0.92, 0.93, 0.95, 1]]]);
	g.fill();
	rrect(g, x, y, w, h, 4);
	lin(g, x, y, x, y + h, [[0, [0.02, 0.03, 0.05, 1]], [1, [0.05, 0.08, 0.12, 1]]]);
	g.fill();
	// dot grid
	g.set_source_rgba(col[0], col[1], col[2], 0.13);
	for (var gx = x + 6; gx < x + w - 3; gx += 8) {
		for (var gy = y + 20; gy < y + h - 2; gy += 8) {
			g.rectangle(gx, gy, 1, 1);
		}
	}
	g.fill();
	// title rule
	g.set_source_rgba(col[0], col[1], col[2], 0.25);
	g.rectangle(x + 4, y + 15, w - 8, 1);
	g.fill();
	// glass
	rrect(g, x + 1, y + 1, w - 2, h * 0.42, 4);
	lin(g, 0, y, 0, y + h * 0.42, [[0, [1, 1, 1, 0.09]], [1, [1, 1, 1, 0.01]]]);
	g.fill();
}

// an illuminated push switch, used for every two-way choice
function toggleSize(kp) { return kp[3] ? [kp[3], kp[4]] : [Math.max(34, kp[2] * 2 + 10), Math.max(18, kp[2] + 8)]; }
function drawToggle(g, x, y, r, on, col, label, bw, bh) {
	if (!bw) { bw = Math.max(34, r * 2 + 10); bh = Math.max(18, r + 8); }
	var bx = x - bw / 2, by = y - bh / 2;
	rrect(g, bx - 2, by - 2, bw + 4, bh + 5, 5);
	g.set_source_rgba(0, 0, 0, 0.3);
	g.fill();
	rrect(g, bx, by, bw, bh, 4);
	if (on) lin(g, 0, by, 0, by + bh, [[0, shade(col, 1.5)], [0.5, shade(col, 1.1)], [1, shade(col, 0.75)]]);
	else lin(g, 0, by, 0, by + bh, [[0, [0.42, 0.44, 0.48, 1]], [0.5, [0.24, 0.25, 0.28, 1]], [1, [0.16, 0.17, 0.19, 1]]]);
	g.fill();
	if (on) {
		rrect(g, bx - 3, by - 3, bw + 6, bh + 6, 6);
		g.set_source_rgba(col[0], col[1], col[2], 0.25);
		g.set_line_width(3);
		g.stroke();
	}
	rrect(g, bx + 1, by + 1, bw - 2, bh * 0.45, 3);
	g.set_source_rgba(1, 1, 1, on ? 0.35 : 0.12);
	g.fill();
	rrect(g, bx + 0.5, by + 0.5, bw - 1, bh - 1, 4);
	g.set_source_rgba(0, 0, 0, 0.6);
	g.set_line_width(1);
	g.stroke();
	var light = on && (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) > 0.6;
	text(g, label, x, y + 3.5, 8, on ? (light ? [0.05, 0.06, 0.08, 1] : [1, 1, 1, 1]) : [0.75, 0.78, 0.82, 1], 'c', true);
}

// ---- drawing primitives
function pathPts(g, p) {
	if (p.length < 4) return;
	g.move_to(p[0], p[1]);
	for (var i = 2; i < p.length; i += 2) g.line_to(p[i], p[i + 1]);
}
function glow(g, p, c, lw, a) {
	a = a === undefined ? 1 : a;
	g.set_line_join('round');
	g.set_line_cap('round');
	pathPts(g, p); g.set_line_width(lw * 4.5); g.set_source_rgba(c[0], c[1], c[2], 0.08 * a); g.stroke();
	pathPts(g, p); g.set_line_width(lw * 2.2); g.set_source_rgba(c[0], c[1], c[2], 0.22 * a); g.stroke();
	pathPts(g, p); g.set_line_width(lw); g.set_source_rgba(c[0], c[1], c[2], a); g.stroke();
	g.set_line_cap('butt');
}
function faint(g, p, c, lw, a) {
	pathPts(g, p); g.set_line_width(lw); g.set_source_rgba(c[0], c[1], c[2], a); g.stroke();
}
function dot(g, x, y, r, c, a) {
	a = a === undefined ? 1 : a;
	rad(g, x, y, 0.5, x, y, r * 3.2, [[0, [c[0], c[1], c[2], 0.55 * a]], [1, [c[0], c[1], c[2], 0]]]);
	g.ellipse(x - r * 3.2, y - r * 3.2, r * 6.4, r * 6.4);
	g.fill();
	g.ellipse(x - r, y - r, 2 * r, 2 * r);
	g.set_source_rgba(1, 1, 1, 0.9 * a);
	g.fill();
}
function box(g, x, y, w, h, c, a) {
	g.rectangle(x, y, w, h);
	g.set_source_rgba(c[0], c[1], c[2], a);
	g.fill();
}
function small(g, s, x, y, c, align, size) { text(g, s, x, y, size || 7, c, align || 'l', true); }
// the scope trace (display 0..63) across a rectangle
function scopePts(d, x, y, w, h, gain) {
	var p = [];
	for (var i = 0; i < 64; i++) p.push(x + w * i / 63, y + h / 2 - Math.max(-1, Math.min(1, (d[i] || 0) * gain)) * h / 2);
	return p;
}
function hist(m, key, n) {
	var a = m.h[key];
	if (!a) { a = []; for (var i = 0; i < n; i++) a.push(0); m.h[key] = a; }
	return a;
}
function histPush(m, key, v, n) {
	var a = hist(m, key, n);
	a.shift();
	a.push(v);
}
function knobv(m, key) {
	var T = m.type;
	for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].key === key) return m.vals[k];
	return 0;
}
function knobexp(m, key) {
	var T = m.type;
	for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].key === key) {
		var f = T.knobs[k].fmt;
		return f[1] * Math.pow(f[2] / f[1], m.vals[k]);
	}
	return 1;
}

// ADSR / AD shape with a glowing head that travels in real time.
// st: 0 idle, 1 attack, 2 decay (then sustain), 3 release; tms = ms in stage
function drawEnv(g, x, y, w, h, A, D, S, R, mode, st, tms, lv0, lvl, c) {
	var tA = Math.log(1 + A / 3), tD = Math.log(1 + D / 3), tR = Math.log(1 + R / 3);
	var ad = mode > 0.5;
	var tS = ad ? 0 : (tA + tD + tR) * 0.3 + 0.3;
	var tot = tA + tD + tS + (ad ? 0 : tR);
	var sx = w / Math.max(tot, 0.001);
	var pts = [], i, f;
	function Y(v) { return y + h - 2 - v * (h - 6); }
	var x0 = x, x1 = x0 + tA * sx, x2 = x1 + tD * sx, x3 = x2 + tS * sx, x4 = x3 + (ad ? 0 : tR * sx);
	pts.push(x0, Y(0), x1, Y(1));
	for (i = 1; i <= 14; i++) { f = i / 14; pts.push(x1 + (x2 - x1) * f, Y(ad ? 1 - f : S + (1 - S) * Math.exp(-4.6 * f))); }
	if (!ad) {
		pts.push(x3, Y(S));
		for (i = 1; i <= 14; i++) { f = i / 14; pts.push(x3 + (x4 - x3) * f, Y(S * Math.exp(-4.6 * f))); }
	}
	// stage markers
	g.set_source_rgba(c[0], c[1], c[2], 0.18);
	g.rectangle(x1, y + 2, 1, h - 4); g.rectangle(x2, y + 2, 1, h - 4);
	if (!ad) g.rectangle(x3, y + 2, 1, h - 4);
	g.fill();
	// fill under the curve
	pathPts(g, pts); g.line_to(pts[pts.length - 2], Y(0)); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.22]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, pts, c, 1.2, 0.45);
	if (st < 0.5) return;
	// head position from the real stage timing; height from the real level
	var hx = x0;
	if (st < 1.5) hx = x0 + (x1 - x0) * clamp01(tms / Math.max(A, 0.5));
	else if (st < 2.5) {
		f = clamp01(tms / Math.max(D, 1));
		hx = x1 + (x2 - x1) * f;
		if (f >= 1 && !ad) hx = x2 + (x3 - x2) * (0.5 + 0.5 * Math.sin(frame * 0.12)) ;
	} else hx = x3 + (x4 - x3) * clamp01(tms / Math.max(R, 1));
	var hy = Y(clamp01(lvl));
	// bright trail along the curve up to the head
	var tr = [];
	for (i = 0; i < pts.length; i += 2) { if (pts[i] <= hx) tr.push(pts[i], pts[i + 1]); }
	tr.push(hx, hy);
	glow(g, tr, c, 1.8, 1);
	g.set_source_rgba(c[0], c[1], c[2], 0.35);
	g.rectangle(hx, y + 2, 1, h - 4);
	g.fill();
	dot(g, hx, hy, 2.4, c, 1);
}

// ---------------------------------------------------------------- per module
var DISPLAYS = {};

DISPLAYS.midicv = function (g, m, x, y, w, h, c) {
	var d = m.d, i, n;
	var held = {}, nh = Math.min(16, Math.round(d[79] || 0));
	for (i = 0; i < nh; i++) held[Math.round(d[80 + i])] = 1;
	var last = Math.round(d[70] || 60);
	var base = Math.max(0, Math.min(104, Math.floor(last / 12) * 12 - 6));
	if (base % 12 !== 0) base = Math.floor(base / 12) * 12;
	// keyboard: two octaves
	var kw = Math.min(96, w * 0.42), wk = kw / 14, wi = 0;
	var whites = [0, 2, 4, 5, 7, 9, 11], blacks = [1, 3, 6, 8, 10];
	for (var o = 0; o < 2; o++) {
		for (i = 0; i < 7; i++) {
			n = base + o * 12 + whites[i];
			var on = held[n];
			rrect(g, x + wi * wk + 0.5, y, wk - 1, h, 1.5);
			g.set_source_rgba(on ? c[0] : 0.78, on ? c[1] : 0.8, on ? c[2] : 0.84, on ? 1 : 0.85);
			g.fill();
			if (on) dot(g, x + wi * wk + wk / 2, y + h - 6, 1.6, c, 1);
			wi++;
		}
	}
	for (o = 0; o < 2; o++) {
		for (i = 0; i < 5; i++) {
			n = base + o * 12 + blacks[i];
			var bx = x + (o * 7 + [1, 2, 4, 5, 6][i]) * wk - wk * 0.32;
			g.rectangle(bx, y, wk * 0.64, h * 0.58);
			g.set_source_rgba(held[n] ? c[0] : 0.06, held[n] ? c[1] : 0.07, held[n] ? c[2] : 0.09, 1);
			g.fill();
		}
	}
	// piano roll of the pitch over the last two seconds
	var rx = x + kw + 6, rw = w - kw - 22;
	var ph = hist(m, 'pitch', 64), gh = hist(m, 'gate', 64);
	var lo = 99, hi = -99;
	for (i = 0; i < ph.length; i++) if (gh[i]) { lo = Math.min(lo, ph[i]); hi = Math.max(hi, ph[i]); }
	if (lo > hi) { lo = -1; hi = 1; }
	var mid = (lo + hi) / 2, span = Math.max(hi - lo, 1) + 0.4;
	function PY(p) { return y + h / 2 - (p - mid) / span * (h - 8); }
	var seg = rw / ph.length;
	for (i = 0; i < ph.length; i++) {
		if (!gh[i]) continue;
		var a = 0.25 + 0.75 * i / ph.length;
		box(g, rx + i * seg, PY(ph[i]) - 1.5, seg + 0.6, 3, c, a);
	}
	if (d[65] > 0.5) dot(g, rx + rw, PY(d[64]), 2.2, c, 1);
	// velocity and mod wheel bars
	var bx2 = x + w - 12;
	box(g, bx2, y, 4, h, [1, 1, 1], 0.08);
	box(g, bx2, y + h * (1 - clamp01(d[66])), 4, h * clamp01(d[66]), c, 0.9);
	box(g, bx2 + 6, y, 4, h, [1, 1, 1], 0.08);
	box(g, bx2 + 6, y + h * (1 - clamp01(d[68])), 4, h * clamp01(d[68]), [1, 0.75, 0.3], 0.9);
	var bend = d[67] || 0;
	box(g, rx + rw / 2, y + h - 2, rw / 2 * bend, 2, [1, 0.75, 0.3], 0.9);
};
DISPLAYS.midicv.title = function (m) {
	var d = m.d;
	return (d[65] > 0.5 ? noteName(d[70]) + '  VEL ' + Math.round((d[66] || 0) * 127) : 'MIDI-CV ' + (m.i + 1)) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (m.vals[5] > 0.1 ? '  V' + fmtVal(m.type.knobs[5], m.vals[5]) : '');
};

DISPLAYS.miditrig = function (g, m, x, y, w, h, c) {
	var d = m.d, fl = hist(m, 'flash', 8);
	var pw = (w - 9) / 4, phh = (h - 3) / 2;
	for (var k = 0; k < 8; k++) {
		var px = x + (k % 4) * (pw + 3), py = y + Math.floor(k / 4) * (phh + 3);
		var f = fl[k];
		rrect(g, px, py, pw, phh, 3);
		g.set_source_rgba(c[0] * (0.15 + 0.85 * f), c[1] * (0.15 + 0.85 * f), c[2] * (0.15 + 0.85 * f), 1);
		g.fill();
		if (f > 0.05) {
			rrect(g, px - 2, py - 2, pw + 4, phh + 4, 4);
			g.set_source_rgba(c[0], c[1], c[2], 0.3 * f);
			g.set_line_width(2);
			g.stroke();
		}
		small(g, noteName((d[80] || 36) + k), px + pw / 2, py + phh / 2 + 3, f > 0.5 ? [0, 0, 0, 0.8] : [1, 1, 1, 0.5], 'c', 6.5);
	}
};
DISPLAYS.miditrig.poll = function (m) {
	var d = m.d, fl = hist(m, 'flash', 8), lc = hist(m, 'lastc', 8);
	for (var k = 0; k < 8; k++) {
		fl[k] *= 0.8;
		if (d[64 + k] !== lc[k]) { lc[k] = d[64 + k]; fl[k] = 0.5 + 0.5 * clamp01(d[72 + k]); }
	}
};

DISPLAYS.pulse = function (g, m, x, y, w, h, c) {
	var d = m.d, ph = d[64] || 0, run = d[66] > 0.5;
	var r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2;
	var cur = Math.floor(ph * 16);
	for (var i = 0; i < 16; i++) {
		var a = -Math.PI / 2 + i / 16 * Math.PI * 2;
		var px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
		var age = (cur - i + 16) % 16;
		var lit = run ? Math.max(0, 1 - age / 4) : 0;
		var big = i % 4 === 0 ? 2.4 : 1.5;
		g.ellipse(px - big, py - big, big * 2, big * 2);
		g.set_source_rgba(c[0], c[1], c[2], 0.2 + 0.8 * lit);
		g.fill();
		if (age === 0 && run) dot(g, px, py, 2, c, 1);
	}
	// sweeping hand
	var ha = -Math.PI / 2 + ph * Math.PI * 2;
	glow(g, [cx, cy, cx + Math.cos(ha) * (r - 5), cy + Math.sin(ha) * (r - 5)], c, 1.2, run ? 1 : 0.3);
	var tx = cx + r + 8;
	var bars = Math.floor(d[65] || 0) + 1, beat = Math.floor(ph * 4) + 1;
	text(g, bars + '.' + beat, tx, y + 18, 17, c, 'l', true);
	small(g, (d[67] || 120).toFixed(1) + ' BPM', tx, y + 30, [c[0], c[1], c[2], 0.8], 'l', 8);
	small(g, d[69] > 0.5 ? 'FREE' : 'LIVE', tx, y + h - 1, [1, 1, 1, 0.5], 'l', 7);
	box(g, tx + 32, y + h - 6, 40, 3, [1, 1, 1], 0.1);
	box(g, tx + 32, y + h - 6, 40 * clamp01((d[68] || 0) * 4), 3, c, 0.9);
};
DISPLAYS.pulse.title = function (m) { return 'PULSE  ' + (m.d[66] > 0.5 ? '▶ RUN' : '■ STOP'); };

DISPLAYS.macros = function (g, m, x, y, w, h, c) {
	var bw = (w - 14) / 8;
	for (var k = 0; k < 8; k++) {
		var v = clamp01(m.d[64 + k] || 0), bx = x + k * (bw + 2);
		box(g, bx, y, bw, h - 9, [1, 1, 1], 0.06);
		var segs = 10;
		for (var sI = 0; sI < segs; sI++) {
			var on = v * segs > sI + 0.25;
			box(g, bx + 1, y + h - 11 - (sI + 1) * ((h - 11) / segs) + 1, bw - 2, (h - 11) / segs - 1.5, c, on ? 0.95 : 0.1);
		}
		small(g, '' + (k + 1), bx + bw / 2, y + h, [1, 1, 1, 0.55], 'c', 6.5);
	}
};

DISPLAYS.audioin = function (g, m, x, y, w, h, c) {
	var d = m.d;
	faint(g, scopePts(d, x, y, w, h * 0.55, 1.2), c, 1, 0.28);
	var pk = hist(m, 'pk', 2);
	var lv = [d[64] || 0, d[65] || 0];
	for (var ch = 0; ch < 2; ch++) {
		var db = lv[ch] > 0 ? 20 * Math.log(lv[ch]) / Math.LN10 : -90;
		var f = clamp01((db + 54) / 54);
		pk[ch] = Math.max(pk[ch] * 0.985, f);
		var my = y + h * 0.58 + ch * 9, segs = 24, sw = w / segs;
		for (var i = 0; i < segs; i++) {
			var on = f * segs > i;
			var sc = i >= 21 ? [1, 0.3, 0.25] : (i >= 17 ? [1, 0.8, 0.25] : c);
			box(g, x + i * sw, my, sw - 1, 6, sc, on ? 1 : 0.1);
		}
		box(g, x + Math.min(segs - 1, Math.floor(pk[ch] * segs)) * sw, my - 1, 2, 8, [1, 1, 1], 0.9);
		small(g, ch ? 'R' : 'L', x - 1, my + 6, [1, 1, 1, 0.5], 'r', 6);
	}
	// follower and threshold
	var ey = y + h - 2;
	box(g, x, ey, w, 2, [1, 1, 1], 0.08);
	box(g, x, ey, w * clamp01(d[66]), 2, [1, 0.8, 0.3], 1);
	box(g, x + w * clamp01(d[68]), ey - 3, 1.5, 5, [1, 1, 1], 0.9);
	if (d[67] > 0.5) dot(g, x + w - 4, y + 4, 2, [0.4, 1, 0.5], 1);
};
DISPLAYS.audioin.title = function (m) { return 'AUDIO IN  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

DISPLAYS.seq = function (g, m, x, y, w, h, c) {
	var d = m.d, len = Math.max(1, Math.round(d[68] || 16)), cur = Math.round(d[64] || 0);
	var cw = w / 16, p = [];
	for (var st = 0; st < 16; st++) {
		var on = m.vals[32 + st] > 0.5, v = m.vals[16 + st];
		var py = y + h - 4 - v * (h - 10);
		if (st < len) p.push(x + st * cw + cw / 2, py);
		box(g, x + st * cw + 2, y + h - 2, cw - 4, 2, c, st < len ? (on ? 0.8 : 0.2) : 0.05);
	}
	glow(g, p, c, 1.2, 0.6);
	for (st = 0; st < len; st++) {
		if (m.vals[32 + st] > 0.5) {
			var vy = y + h - 4 - m.vals[16 + st] * (h - 10);
			g.ellipse(x + st * cw + cw / 2 - 2, vy - 2, 4, 4);
			g.set_source_rgba(c[0], c[1], c[2], 0.9);
			g.fill();
		}
	}
	var hx = x + cur * cw + cw / 2, hy = y + h - 4 - m.vals[16 + cur] * (h - 10);
	g.rectangle(x + cur * cw, y, cw, h);
	g.set_source_rgba(c[0], c[1], c[2], 0.12 + 0.2 * (d[65] || 0));
	g.fill();
	if (d[65] > 0.5) dot(g, hx, hy, 2.6, d[67] > 0.5 ? [1, 0.75, 0.3] : c, 1);
};
DISPLAYS.seq.title = function (m) {
	var d = m.d;
	return 'STEP ' + (Math.round(d[64] || 0) + 1) + '/' + Math.round(d[68] || 16) + '  ' + noteName(60 + (d[66] || 0) * 12) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]);
};

function waveShape(wv, x, y, w, h) {
	var sqmix = clamp01(wv * 2), pw = wv > 0.5 ? 0.5 - (wv - 0.5) * 0.85 : 0.5, p = [];
	for (var i = 0; i <= 96; i++) {
		var ph = (i / 96 * 2) % 1;
		var saw = 2 * ph - 1, sq = ph < pw ? 1 : -1;
		var v = saw * (1 - sqmix) + sq * sqmix;
		p.push(x + w * i / 96, y + h / 2 - v * h * 0.42);
	}
	return p;
}
DISPLAYS.voice = function (g, m, x, y, w, h, c) {
	var d = m.d;
	var w1 = w * 0.36, w2 = w * 0.27, w3 = w - w1 - w2 - 12;
	// wave: live scope behind, the chosen shape in front
	faint(g, scopePts(d, x, y, w1, h, 1.6), c, 1.4, 0.3);
	glow(g, waveShape(knobv(m, 'wave'), x, y + 4, w1, h - 8), c, 1.2, 0.9);
	// filter: response at the live cutoff
	var fx = x + w1 + 6, fc = d[66] || 1000, q = 0.55 + knobv(m, 'res') * 7, p = [];
	for (var i = 0; i <= 48; i++) {
		var f = 20 * Math.pow(1000, i / 48), r = f / fc;
		var mag = 1 / Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		var db = 20 * Math.log(mag * mag) / Math.LN10;
		p.push(fx + w2 * i / 48, y + 10 - Math.max(-40, Math.min(18, db)) / 58 * (h - 12) + 8);
	}
	glow(g, p, [1, 0.8, 0.35], 1.2, 0.9);
	var fpx = fx + w2 * Math.log(Math.max(20, Math.min(20000, fc)) / 20) / Math.log(1000);
	box(g, fpx, y, 1, h, [1, 0.8, 0.35], 0.35);
	small(g, fc >= 1000 ? (fc / 1000).toFixed(1) + 'k' : Math.round(fc) + '', fx + w2, y + h, [1, 0.8, 0.35, 0.8], 'r', 6.5);
	// envelope
	drawEnv(g, fx + w2 + 6, y, w3, h, knobexp(m, 'att'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		0, d[65] || 0, d[71] || 0, d[72] || 0, d[64] || 0, c);
};
DISPLAYS.voice.title = function (m) {
	var d = m.d;
	return 'VOICE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[69] || 0) * 12) : '');
};

DISPLAYS.bitbox = function (g, m, x, y, w, h, c) {
	var d = m.d, px = 3, cols = Math.floor((w - 24) / px), i;
	// chunky pixel scope
	for (i = 0; i < cols; i++) {
		var v = d[Math.floor(i * 64 / cols)] || 0;
		var q = Math.round(v * 2 * 7) / 7;
		var py = y + h / 2 - q * (h / 2 - 3);
		g.rectangle(x + i * px, Math.round(py / px) * px, px - 0.5, px - 0.5);
	}
	g.set_source_rgba(c[0], c[1], c[2], 1);
	g.fill();
	// volume: 16 steps
	var vx = x + w - 18, vol = Math.round((d[64] || 0) * 15);
	for (i = 0; i < 15; i++) box(g, vx, y + h - (i + 1) * (h / 15), 7, h / 15 - 1, c, i < vol ? 1 : 0.12);
	// arp position
	for (i = 0; i < 3; i++) box(g, vx + 10, y + i * 7, 5, 5, [1, 0.8, 0.3], (d[65] === i && m.vals[2] > 0.1) ? 1 : 0.15);
};
DISPLAYS.bitbox.title = function (m) { return 'BITBOX ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

var DRUM_N = ['BD', 'SD', 'CP', 'CH', 'OH', 'LT', 'HT', 'RM'];
DISPLAYS.drums = function (g, m, x, y, w, h, c) {
	var d = m.d, lh = h / 8, n = 48, lanes = hist(m, 'lanes', 8 * n);
	faint(g, scopePts(d, x + 18, y, w - 60, h, 1), c, 1, 0.18);
	var lw = (w - 64) / n;
	for (var k = 0; k < 8; k++) {
		var ly = y + k * lh;
		small(g, DRUM_N[k], x, ly + lh - 1, [1, 1, 1, 0.55], 'l', 6);
		for (var i = 0; i < n; i++) {
			var v = lanes[k * n + i];
			if (v > 0) box(g, x + 18 + i * lw, ly + 1, Math.max(lw - 0.5, 1), lh - 2, c, 0.25 + 0.75 * v * (0.3 + 0.7 * i / n));
		}
		var e = clamp01(d[64 + k] || 0);
		box(g, x + w - 42, ly + 1, 40, lh - 2, [1, 1, 1], 0.06);
		box(g, x + w - 42, ly + 1, 40 * e, lh - 2, k === 0 ? [1, 0.55, 0.3] : c, 0.95);
	}
};
DISPLAYS.drums.poll = function (m) {
	var d = m.d, n = 48, lanes = hist(m, 'lanes', 8 * n), lc = hist(m, 'lastc', 8);
	for (var k = 0; k < 8; k++) {
		for (var i = 0; i < n - 1; i++) lanes[k * n + i] = lanes[k * n + i + 1];
		var hit = d[72 + k] !== lc[k];
		lc[k] = d[72 + k];
		lanes[k * n + n - 1] = hit ? 1 : 0;
	}
};
DISPLAYS.drums.title = function (m) { return 'RHYTHM COMPOSER ' + (m.i + 1) + '  KIT ' + fmtVal(m.type.knobs[0], m.vals[0]); };

var STAGE_N = ['IDLE', 'ATTACK', 'DECAY', 'RELEASE'];
DISPLAYS.contour = function (g, m, x, y, w, h, c) {
	var d = m.d, mode = Math.round(d[68] || 0);
	drawEnv(g, x, y, w - 14, h, knobexp(m, 'att'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		mode, d[65] || 0, d[67] || 0, d[69] || 0, d[64] || 0, c);
	var lv = clamp01(d[64] || 0);
	box(g, x + w - 8, y, 6, h, [1, 1, 1], 0.07);
	box(g, x + w - 8, y + h * (1 - lv), 6, h * lv, c, 1);
};
DISPLAYS.contour.title = function (m) {
	var d = m.d, st = Math.round(d[65] || 0), mode = Math.round(d[68] || 0);
	var sn = STAGE_N[st] || '';
	if (st === 2 && mode === 0 && (d[67] || 0) > knobexp(m, 'dec')) sn = 'SUSTAIN';
	return 'CONTOUR ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[4], m.vals[4]) + '  ' + sn;
};

var SWARM_C = [[0.85, 0.45, 1, 1], [0.35, 0.85, 1, 1], [1, 0.75, 0.3, 1], [0.45, 1, 0.55, 1]];
DISPLAYS.swarm = function (g, m, x, y, w, h, c) {
	var d = m.d, r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2, i, k;
	// orbit: the three sines as bodies on a ring, the S&H as a square
	g.ellipse(cx - r, cy - r, 2 * r, 2 * r);
	g.set_source_rgba(c[0], c[1], c[2], 0.25);
	g.set_line_width(1);
	g.stroke();
	var ph = d[72] || 0, sp = knobv(m, 'spread');
	for (k = 0; k < 3; k++) {
		var a = (ph + sp * k / 3) * Math.PI * 2 - Math.PI / 2;
		dot(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, k === 0 ? 2.4 : 1.6, k === 0 ? c : SWARM_C[1], 1);
	}
	var sh = d[68] || 0;
	box(g, cx - 3 + sh * r * 0.6, cy - 3, 6, 6, SWARM_C[2], 0.9);
	// strip chart: sine, saw, s&h, drift
	var sx = x + 2 * r + 10, sw = w - 2 * r - 10, keys = ['s0', 's2', 's4', 's5'];
	for (k = 0; k < 4; k++) {
		var a2 = hist(m, keys[k], 72), p = [];
		for (i = 0; i < a2.length; i++) p.push(sx + sw * i / (a2.length - 1), cy - a2[i] * (h / 2 - 3));
		glow(g, p, k === 0 ? c : SWARM_C[k], 1, k === 0 ? 1 : 0.7);
		dot(g, sx + sw, cy - a2[a2.length - 1] * (h / 2 - 3), 1.6, k === 0 ? c : SWARM_C[k], 1);
	}
};
DISPLAYS.swarm.poll = function (m) {
	var d = m.d;
	histPush(m, 's0', d[64] || 0, 72);
	histPush(m, 's2', d[66] || 0, 72);
	histPush(m, 's4', d[68] || 0, 72);
	histPush(m, 's5', d[69] || 0, 72);
};
DISPLAYS.swarm.title = function (m) {
	var d = m.d;
	return 'SWARM ' + (m.i + 1) + '  ' + (m.vals[1] < 0.05 ? (d[73] || 0).toFixed(2) + ' HZ' : fmtVal(m.type.knobs[1], m.vals[1]));
};

DISPLAYS.toolbox = function (g, m, x, y, w, h, c) {
	var d = m.d, bw = w * 0.42;
	var rows = [[d[64], d[65], 'VCA 1', d[70]], [d[66], d[67], 'VCA 2', d[71]]];
	for (var r = 0; r < 2; r++) {
		var ry = y + r * (h / 2) + 2;
		small(g, rows[r][2], x, ry + 6, [1, 1, 1, 0.55], 'l', 6.5);
		box(g, x, ry + 9, bw, 4, [1, 1, 1], 0.08);
		box(g, x, ry + 9, bw * clamp01(Math.abs(rows[r][0] || 0)), 4, c, 0.5);
		box(g, x, ry + 15, bw, 4, [1, 1, 1], 0.08);
		box(g, x, ry + 15, bw * clamp01(Math.abs(rows[r][1] || 0)), 4, c, 1);
		small(g, Math.round((rows[r][3] || 0) * 100) + '%', x + bw, ry + 6, [c[0], c[1], c[2], 0.9], 'r', 6.5);
	}
	// sample & hold staircase
	var sx = x + bw + 10, sw = w - bw - 10, a = hist(m, 'sh', 48), p = [];
	for (var i = 0; i < a.length; i++) {
		var py = y + h / 2 - Math.max(-1, Math.min(1, a[i])) * (h / 2 - 3);
		if (i) p.push(sx + sw * i / a.length, p[p.length - 1]);
		p.push(sx + sw * i / a.length, py);
	}
	glow(g, p, [1, 0.8, 0.35], 1.2, 1);
	small(g, 'S&H', sx, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
};
DISPLAYS.toolbox.poll = function (m) { histPush(m, 'sh', m.d[68] || 0, 48); };

DISPLAYS.fold = function (g, m, x, y, w, h, c) {
	var d = m.d, gain = d[64] || 1, sym = d[65] || 0, mx = d[67] === undefined ? 1 : d[67], lvl = d[68] || 0.7;
	var tw = Math.min(h, w * 0.45), p = [];
	function tf(v) { return (v * (1 - mx) + Math.sin((v * gain + sym * 0.5) * 1.5707963) * mx) * lvl; }
	for (var i = 0; i <= 64; i++) {
		var v = i / 32 - 1;
		p.push(x + (v + 1) / 2 * tw, y + h / 2 - tf(v) * (h / 2 - 2));
	}
	box(g, x, y + h / 2, tw, 1, [1, 1, 1], 0.12);
	box(g, x + tw / 2, y, 1, h, [1, 1, 1], 0.12);
	glow(g, p, c, 1.2, 0.9);
	var xi = Math.max(-1, Math.min(1, d[66] || 0));
	dot(g, x + (xi + 1) / 2 * tw, y + h / 2 - tf(xi) * (h / 2 - 2), 2.2, [1, 0.8, 0.35], 1);
	var sx = x + tw + 8;
	glow(g, scopePts(d, sx, y, w - tw - 8, h, 1), c, 1, 0.8);
};

DISPLAYS.mixdesk = function (g, m, x, y, w, h, c) {
	var d = m.d, i, k;
	function meter(mx, v, col) {
		var db = v > 0 ? 20 * Math.log(v) / Math.LN10 : -90, f = clamp01((db + 54) / 54), segs = 14;
		for (var sI = 0; sI < segs; sI++) {
			var sc = sI >= 12 ? [1, 0.3, 0.25] : (sI >= 9 ? [1, 0.8, 0.25] : col);
			box(g, mx, y + h - 8 - (sI + 1) * ((h - 9) / segs), 10, (h - 9) / segs - 1, sc, f * segs > sI ? 1 : 0.1);
		}
	}
	for (k = 0; k < 6; k++) {
		meter(x + 14 + k * 50, d[64 + k] || 0, c);
		small(g, '' + (k + 1), x + 19 + k * 50, y + h, [1, 1, 1, 0.5], 'c', 6.5);
	}
	var ex = x + 318;
	// echo taps: spaced by the echo time, fading with feedback
	var dm = d[74] || 0.25, fb = d[75] || 0, el = clamp01((d[72] || 0) * 3);
	small(g, 'ECHO', ex, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
	for (i = 0; i < 8; i++) {
		var tx = ex + 4 + i * dm * 36;
		if (tx > ex + 110) break;
		var a = Math.pow(Math.max(fb, 0.05), i) * (0.25 + 0.75 * el);
		box(g, tx, y + h - 10 - 30 * Math.pow(Math.max(fb, 0.2), i), 3, 30 * Math.pow(Math.max(fb, 0.2), i), c, 0.15 + 0.85 * a);
	}
	// plate: a cloud whose density follows the reverb level
	var pl = clamp01((d[73] || 0) * 4), px = ex + 118;
	small(g, 'PLATE', px, y + 7, [1, 1, 1, 0.5], 'l', 6.5);
	seed = 99 + Math.floor(frame / 2);
	for (i = 0; i < 40 * pl + 3; i++) {
		var rx = px + rnd() * 40, ry = y + 12 + rnd() * (h - 20);
		box(g, rx, ry, 1.5, 1.5, [0.7, 0.9, 1], 0.3 + 0.7 * rnd() * pl);
	}
	meter(x + w - 26, d[70] || 0, c);
	meter(x + w - 13, d[71] || 0, c);
	small(g, 'L R', x + w - 15, y + h, [1, 1, 1, 0.5], 'c', 6.5);
};

DISPLAYS.monitor = function (g, m, x, y, w, h, c) {
	var d = m.d, cx = x + w / 2, cy = y + h / 2, r = h / 2 - 2, p = [];
	g.set_source_rgba(c[0], c[1], c[2], 0.2);
	g.rectangle(cx - r, cy, 2 * r, 1); g.rectangle(cx, cy - r, 1, 2 * r);
	g.fill();
	for (var i = 0; i < 32; i++) {
		var l = d[i * 2] || 0, rr = d[i * 2 + 1] || 0;
		p.push(cx + Math.max(-1, Math.min(1, (rr - l) * 0.9)) * r, cy - Math.max(-1, Math.min(1, (l + rr) * 0.6)) * r);
	}
	glow(g, p, c, 1, 0.9);
	small(g, 'L', cx - r, y + 7, [1, 1, 1, 0.4], 'l', 6);
	small(g, 'R', cx + r, y + 7, [1, 1, 1, 0.4], 'r', 6);
};

// title line and screen contents for one module
function paintDisplay(g, m) {
	var T = m.type, w = T.w, D = DISPLAYS[T.id] || {};
	var c = traceCol(T);
	var s;
	if (D.full) { D(g, m, c); return; }
	if (focus && focus.m === m) {
		var kn = T.knobs[focus.k];
		s = kn.label + '  ' + fmtVal(kn, m.vals[focus.k], m);
		var rt = routesOn(m.slot, focus.k);
		if (rt.length) s += '  MOD ' + (rt[rt.length - 1].steps > 1 ? 'STEP' : (rt[rt.length - 1].depth > 0 ? '+' : '') + Math.round(rt[rt.length - 1].depth * 100) + '%');
	} else if (D.title && m.d) s = D.title(m);
	else {
		s = T.name + (T.count > 1 ? ' ' + (m.i + 1) : '');
		for (var k = 0; k < T.knobs.length; k++) if (T.knobs[k].fmt[0] === 'list') { s += '  ' + fmtVal(T.knobs[k], m.vals[k]); break; }
	}
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(10);
	rgba(g, c);
	s = s.toUpperCase();
	while (s.length > 3 && g.text_measure(s)[0] > w - 28) s = s.substr(0, s.length - 1);
	g.move_to(14, DSP_Y + 11);
	g.show_text(s);
	if (typeof D === 'function' && m.d) {
		g.save();
		D(g, m, 14, DSP_Y + 20, w - 28, DSP_H - 24, c);
		g.restore();
	}
}

// ================================================================ batch 2
// shared: a history trace (values -1..1 or 0..1) across a rectangle
function traceLine(g, a, x, y, w, h, c, lw, alpha, uni) {
	var p = [];
	for (var i = 0; i < a.length; i++) {
		var v = Math.max(uni ? 0 : -1, Math.min(1, a[i]));
		p.push(x + w * i / (a.length - 1), uni ? y + h - v * h : y + h / 2 - v * h / 2);
	}
	glow(g, p, c, lw || 1.2, alpha === undefined ? 1 : alpha);
}
function gateLane(g, a, x, y, w, h, c) {
	var sw = w / a.length;
	for (var i = 0; i < a.length; i++) if (a[i] > 0.5) box(g, x + i * sw, y, sw + 0.4, h, c, 0.3 + 0.7 * i / a.length);
}
// lanes of hit history driven by counters in the display values
function hitLanes(m, base, n, len) {
	var lanes = hist(m, 'lanes', n * len), lc = hist(m, 'lastc', n);
	for (var k = 0; k < n; k++) {
		for (var i = 0; i < len - 1; i++) lanes[k * len + i] = lanes[k * len + i + 1];
		var hit = m.d[base + k] !== lc[k];
		lc[k] = m.d[base + k];
		lanes[k * len + len - 1] = hit ? 1 : 0;
	}
}
var ORBIT_C = [[0.32, 0.95, 1, 1], [1, 0.62, 0.3, 1], [0.7, 0.5, 1, 1], [0.5, 1, 0.55, 1]];
function hshJS(k, l) { var x = Math.sin(k * 12.9898 + l * 78.233) * 43758.5453; return x - Math.floor(x); }
function oshapeJS(i, ph, cyc, ln) {
	switch (i) {
		case 0: return Math.sin(6.2831853 * ph);
		case 1: return 1 - 4 * Math.abs(((ph + 0.25) % 1) - 0.5);
		case 2: return 1 - 2 * ph;
		case 3: return 2 * ph - 1;
		case 4: return ph < 0.5 ? 1 : -1;
		case 5: return ph < 0.22 ? 1 : -1;
		case 6: return hshJS(cyc, ln) * 2 - 1;
		case 7: { var a = hshJS(cyc, ln), b = hshJS(cyc + 1, ln); return (a + (b - a) * (1 - Math.cos(Math.PI * ph)) / 2) * 2 - 1; }
		case 8: return Math.abs(Math.cos(Math.PI * 4 * Math.pow(ph, 0.7))) * (1 - ph) * 2 - 1;
		case 9: return Math.floor(ph * 4) / 3 * 2 - 1;
		default: return Math.exp(-6 * ph) * 2 - 1;
	}
}
DISPLAYS.orbit = function (g, m, x, y, w, h, c) {
	var d = m.d, pw = (w - 6) / 2, ph = (h - 4) / 2;
	for (var i = 0; i < 4; i++) {
		var px = x + (i % 2) * (pw + 6), py = y + Math.floor(i / 2) * (ph + 4), col = ORBIT_C[i];
		var sx = Math.max(0, Math.min(1, m.vals[i * 3 + 1])) * 10, k = Math.min(9, Math.floor(sx)), f = sx - k;
		var dep = m.vals[i * 3 + 2] * 2 - 1, cyc = d[72 + i] || 0, pts = [];
		for (var j = 0; j <= 40; j++) {
			var p = j / 40, v = (oshapeJS(k, p, cyc, i) * (1 - f) + oshapeJS(k + 1, p, cyc, i) * f) * dep;
			pts.push(px + pw * p, py + ph / 2 - v * (ph / 2 - 2));
		}
		box(g, px, py + ph / 2, pw, 1, [1, 1, 1], 0.08);
		glow(g, pts, col, 1, 0.75);
		var hp = d[68 + i] || 0, hv = d[64 + i] || 0;
		if (m.vals[16] > 0.5) hv = hv * 2 - Math.abs(dep);
		dot(g, px + pw * hp, py + ph / 2 - Math.max(-1, Math.min(1, hv)) * (ph / 2 - 2), 1.8, col, 1);
		small(g, '' + (i + 1), px + 1, py + 7, [col[0], col[1], col[2], 0.7], 'l', 6.5);
	}
};
DISPLAYS.orbit.title = function (m) { return 'ORBIT ' + (m.i + 1) + '  ' + (m.vals[12] > 0.5 ? 'SYNC' : 'FREE') + '  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

DISPLAYS.attract = function (g, m, x, y, w, h, c) {
	var tr = m.h.trail || [], n = tr.length / 2, cx = x + w / 2, cy = y + h / 2, rx = w / 2 - 4, ry = h / 2 - 3;
	box(g, x, cy, w, 1, [1, 1, 1], 0.06);
	box(g, cx, y, 1, h, [1, 1, 1], 0.06);
	var chunk = 24;
	for (var s0 = 0; s0 < n - 1; s0 += chunk) {
		var p = [];
		for (var i = s0; i <= Math.min(n - 1, s0 + chunk); i++) p.push(cx + tr[i * 2] * rx, cy - tr[i * 2 + 1] * ry);
		var a = (s0 + chunk / 2) / n;
		faint(g, p, c, 2.6, 0.08 * a);
		faint(g, p, c, 1, 0.15 + 0.85 * a * a);
	}
	if (n) dot(g, cx + tr[(n - 1) * 2] * rx, cy - tr[(n - 1) * 2 + 1] * ry, 2.2, [1, 1, 1], 1);
	var d = m.d;
	box(g, x + w - 4, y + h / 2, 3, -(d[67] || 0) * (h / 2 - 2), c, 0.9);
};
DISPLAYS.attract.poll = function (m) {
	var d = m.d, cnt = d[64] || 0, last = m.h.tcount === undefined ? cnt : m.h.tcount;
	var tr = m.h.trail || (m.h.trail = []);
	var nnew = Math.min(32, cnt - last);
	if (cnt < last) nnew = 0;
	for (var j = nnew; j >= 1; j--) {
		var idx = ((cnt - j) % 32 + 32) % 32;
		tr.push(d[idx * 2] || 0, d[idx * 2 + 1] || 0);
	}
	if (tr.length > 1400) tr.splice(0, tr.length - 1400);
	m.h.tcount = cnt;
};
DISPLAYS.attract.title = function (m) { return 'ATTRACTOR ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  CHAOS ' + Math.round(m.vals[2] * 100) + '%'; };

// ---- PERFORMER: shapes and the step field
var PERF_N = ['HOLD', 'UP', 'DOWN', 'TRI', 'HUMP', 'EXP UP', 'EXP DN', 'DOUBLE', 'WOBBLE', 'OFF'];
function pfnJS(sh, x) { return [1, x, 1 - x, 1 - Math.abs(2 * x - 1), Math.sin(Math.PI * x), x * x * x, Math.pow(1 - x, 3), 1 - ((x * 2) % 1), 0.5 - 0.5 * Math.cos(4 * Math.PI * x), 0][sh] || 0; }
function perfShape(v) { return Math.min(9, Math.floor(Math.max(0, Math.min(0.99999, v)) * 10)); }
function perfLevel(v) { var c = Math.max(0, Math.min(0.99999, v)) * 10; return Math.min(1, (c - Math.floor(c)) / 0.999); }
function perfCode(sh, lv) { return (sh + Math.max(0, Math.min(1, lv)) * 0.999) / 10; }
function setPerfStep(m, k, sh, lv) {
	var v = perfCode(sh, lv);
	if (m.vals[k] === v) return;
	m.vals[k] = v; writeParam(m, k); m.dirty = true; changed();
}
var PERF_PRE = {
	PUMP: function (i) { return [i % 4 === 0 ? 5 : 0, 1]; },
	GATE: function (i) { return ['x.xxx.x.x.xxx.xx'.charAt(i) === 'x' ? 0 : 9, 1]; },
	RISE: function (i) { return [0, (i + 1) / 16]; },
	WOB8: function (i) { return [i % 2 ? 1 : 2, 1]; },
	WOB16: function (i) { return [3, 1]; },
	WOB3: function (i) { return i % 3 === 2 ? [1, 1] : [2, 0.9]; },
	SWEEP: function (i) { return [0, 0.5 - 0.5 * Math.cos(Math.PI * 2 * i / 16)]; },
	STAIRS: function (i) { return [0, Math.round(Math.random() * 6) / 6]; },
	STUTTER: function (i) { return i >= 12 ? [7, 1] : (i % 2 ? [9, 1] : [0, 1]); },
	DUB: function (i) { return [[8, 1], [8, 1], [4, 1], [9, 1], [2, 1], [2, 1], [8, 0.8], [1, 1], [3, 1], [3, 1], [4, 0.7], [9, 1], [7, 1], [7, 1], [8, 1], [1, 1]][i]; },
	TALK: function (i) { return [[4, 3, 5, 8, 2][Math.floor(Math.random() * 5)], 0.5 + Math.random() * 0.5]; }
};
function applyPerfPreset(m, lane, write) {
	var kn = m.type.knobs[6 + lane], name = fmtVal(kn, m.vals[6 + lane]), f = PERF_PRE[name];
	if (!f) return;
	for (var i = 0; i < 16; i++) {
		var st = f(i);
		m.vals[16 + lane * 16 + i] = perfCode(st[0], st[1]);
		if (write) writeParam(m, 16 + lane * 16 + i);
	}
	m.dirty = true;
}
function drawPerfField(g, m, col) {
	var P = m.L.perf, lh = P[3] / 2, cw = P[2] / 16;
	rrect(g, P[0] - 2, P[1] - 2, P[2] + 4, P[3] + 4, 5);
	g.set_source_rgba(1, 1, 1, 0.4);
	g.fill();
	drawLCD(g, P[0], P[1], P[2], P[3]);
	for (var l = 0; l < 2; l++) {
		var ly = P[1] + l * lh, c = l ? [1, 0.62, 0.3, 1] : traceCol(m.type);
		for (var i = 0; i < 16; i++) {
			var v = m.vals[16 + l * 16 + i], sh = perfShape(v), lv = perfLevel(v), cx = P[0] + i * cw, p = [];
			rrect(g, cx + 1.5, ly + 3, cw - 3, lh - 6, 2);
			g.set_source_rgba(1, 1, 1, i % 4 === 0 ? 0.07 : 0.035);
			g.fill();
			for (var j = 0; j <= 10; j++) p.push(cx + 3 + (cw - 6) * j / 10, ly + lh - 6 - lv * pfnJS(sh, j / 10) * (lh - 12));
			if (sh !== 9) glow(g, p, c, 1.1, 0.95);
			else { g.set_source_rgba(1, 1, 1, 0.2); g.rectangle(cx + cw / 2 - 1, ly + lh - 7, 2, 2); g.fill(); }
		}
		small(g, 'P' + (l + 1), P[0] + 2, ly + 9, [1, 1, 1, 0.45], 'l', 6.5);
	}
}
function drawPerfHeads(g, m) {
	var P = m.L.perf, lh = P[3] / 2, cw = P[2] / 16, d = m.d;
	if (!d) return;
	for (var l = 0; l < 2; l++) {
		var st = Math.round(d[66 + l] || 0), fr = d[68 + l] || 0, ly = P[1] + l * lh;
		var c = l ? [1, 0.62, 0.3, 1] : traceCol(m.type);
		g.rectangle(P[0] + st * cw + 1, ly + 2, cw - 2, lh - 4);
		g.set_source_rgba(c[0], c[1], c[2], 0.15);
		g.fill();
		dot(g, P[0] + st * cw + 3 + (cw - 6) * fr, ly + lh - 6 - Math.max(0, Math.min(1, d[64 + l] || 0)) * (lh - 12), 1.8, c, 1);
	}
}
DISPLAYS.perf = function (g, m, x, y, w, h, c) {
	var lh = h / 2 - 2;
	for (var l = 0; l < 2; l++) {
		var a = hist(m, 'p' + l, 90), col = l ? [1, 0.62, 0.3, 1] : c, ly = y + l * (lh + 4);
		traceLine(g, a, x, ly, w - 10, lh, col, 1.2, 1, true);
		var v = Math.max(0, Math.min(1, a[a.length - 1]));
		box(g, x + w - 6, ly + lh * (1 - v), 5, lh * v, col, 0.9);
	}
};
DISPLAYS.perf.poll = function (m) { histPush(m, 'p0', m.d[64] || 0, 90); histPush(m, 'p1', m.d[65] || 0, 90); };
DISPLAYS.perf.title = function (m) { return 'PERFORMER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[6], m.vals[6]) + ' / ' + fmtVal(m.type.knobs[7], m.vals[7]); };

DISPLAYS.follow = function (g, m, x, y, w, h, c) {
	var a = hist(m, 'env', 90), fl = m.h.flash || 0, p = [];
	for (var i = 0; i < a.length; i++) p.push(x + w * i / (a.length - 1), y + h - Math.min(1, a[i]) * h);
	pathPts(g, p); g.line_to(x + w, y + h); g.line_to(x, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.35]], [1, [c[0], c[1], c[2], 0.03]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
	var ty = y + h - (m.d[65] || 0) * h;
	box(g, x, ty, w, 1, [1, 0.8, 0.3], 0.8);
	if (fl > 0.05) { box(g, x, y, w, h, [1, 1, 1], 0.12 * fl); dot(g, x + w - 4, ty, 2.2, [1, 0.8, 0.3], fl); }
};
DISPLAYS.follow.poll = function (m) {
	histPush(m, 'env', m.d[64] || 0, 90);
	m.h.flash = (m.h.flash || 0) * 0.8;
	if (m.d[66] !== m.h.lastHit) { m.h.lastHit = m.d[66]; m.h.flash = 1; }
};

DISPLAYS.build = function (g, m, x, y, w, h, c) {
	var d = m.d, k = d[68] || 2, pr = d[64] || 0, run = d[66] > 0.5, p = [];
	for (var i = 0; i <= 40; i++) p.push(x + w * i / 40, y + h - 2 - Math.pow(i / 40, k) * (h - 4));
	glow(g, p, c, 1.1, 0.4);
	if (run) {
		var tr = [];
		for (i = 0; i <= 40 * pr; i++) tr.push(x + w * i / 40, y + h - 2 - Math.pow(i / 40, k) * (h - 4));
		glow(g, tr, c, 1.8, 1);
		dot(g, x + w * pr, y + h - 2 - Math.pow(pr, k) * (h - 4), 2.4, c, 1);
		small(g, (d[67] - pr * d[67]).toFixed(1) + ' BARS', x, y + 7, c, 'l', 7.5);
	} else if (d[65] > 0.5) small(g, 'ARMED', x, y + 7, frame % 16 < 8 ? [1, 0.8, 0.3, 1] : [1, 0.8, 0.3, 0.3], 'l', 8);
	else small(g, 'READY', x, y + 7, [1, 1, 1, 0.4], 'l', 7.5);
};

DISPLAYS.slope = function (g, m, x, y, w, h, c) {
	var d = m.d, R = Math.log(1 + (d[67] || 0.5) * 50), F = Math.log(1 + (d[68] || 0.5) * 50), sh = m.vals[2] * 2 - 1;
	var xr = x + w * R / (R + F);
	function Y(u) { var yv = u; if (sh > 0.02) yv = Math.pow(u, 1 + 3 * sh); else if (sh < -0.02) yv = 1 - Math.pow(1 - u, 1 - 3 * sh); return y + h - 2 - yv * (h - 4); }
	var p = [];
	for (var i = 0; i <= 24; i++) p.push(x + (xr - x) * i / 24, Y(i / 24));
	for (i = 1; i <= 24; i++) p.push(xr + (x + w - xr) * i / 24, Y(1 - i / 24));
	pathPts(g, p); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.25]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.1, 0.5);
	if (d[66] > 0.5 || (d[64] || 0) < 2) {
		var pp = d[64] || 0, hx = pp < 1 ? x + (xr - x) * pp : xr + (x + w - xr) * (pp - 1);
		var tr = [];
		for (i = 0; i < p.length; i += 2) if (p[i] <= hx) tr.push(p[i], p[i + 1]);
		tr.push(hx, Y(pp < 1 ? pp : 2 - pp));
		glow(g, tr, c, 1.8, 1);
		dot(g, hx, Y(pp < 1 ? pp : 2 - pp), 2.4, c, 1);
	}
};
DISPLAYS.slope.title = function (m) { return 'SLOPE ' + (m.i + 1) + '  ' + (m.vals[3] > 0.5 ? 'CYCLE' : 'ONE-SHOT') + '  ' + fmtVal(m.type.knobs[2], m.vals[2]); };

DISPLAYS.workout = function (g, m, x, y, w, h, c) {
	var n = 48, lanes = hist(m, 'lanes', 8 * n), lh = h / 8, lw = (w - 32) / n;
	for (var k = 0; k < 8; k++) {
		var ly = y + k * lh;
		small(g, fmtVal(m.type.knobs[k], m.vals[k]), x, ly + lh - 1, [1, 1, 1, 0.5], 'l', 5.5);
		for (var i = 0; i < n; i++) if (lanes[k * n + i] > 0) box(g, x + 30 + i * lw, ly + 1, Math.max(1, lw - 0.6), lh - 2, ORBIT_C[k % 4], 0.3 + 0.7 * i / n);
		if (lanes[k * n + n - 1] > 0) dot(g, x + w - 2, ly + lh / 2, 1.6, ORBIT_C[k % 4], 1);
	}
};
DISPLAYS.workout.poll = function (m) { hitLanes(m, 64, 8, 48); };

DISPLAYS.marbles = function (g, m, x, y, w, h, c) {
	var a = m.h.mb || [], n = a.length / 2;
	for (var i = 0; i < n; i++) {
		var age = (n - i) / 40, px = x + (w - 40) * (1 - age), v = a[i * 2], coin = a[i * 2 + 1];
		if (px < x) continue;
		var col = coin ? [1, 0.75, 0.3, 1] : c;
		var r = 1.2 + 1.8 * (1 - age);
		g.ellipse(px - r, y + h - 3 - v * (h - 6) - r, 2 * r, 2 * r);
		g.set_source_rgba(col[0], col[1], col[2], 0.25 + 0.75 * (1 - age));
		g.fill();
	}
	if (n) dot(g, x + w - 40, y + h - 3 - a[(n - 1) * 2] * (h - 6), 2.2, a[(n - 1) * 2 + 1] ? [1, 0.75, 0.3] : c, 1);
	// loop ring
	var len = Math.max(1, Math.round(m.d[69] || 8)), cur = Math.round(m.d[70] || 0), cx = x + w - 16, cy = y + h / 2, rr = 13;
	for (i = 0; i < len; i++) {
		var an = -Math.PI / 2 + i / len * Math.PI * 2;
		box(g, cx + Math.cos(an) * rr - 1.5, cy + Math.sin(an) * rr - 1.5, 3, 3, c, i === cur ? 1 : 0.25);
	}
	small(g, Math.round(m.vals[3] * 100) + '', cx, cy + 3, [1, 1, 1, 0.6], 'c', 7);
};
DISPLAYS.marbles.poll = function (m) {
	var a = m.h.mb || (m.h.mb = []);
	if (m.d[64] !== m.h.lastc) { m.h.lastc = m.d[64]; a.push(m.d[72] || 0, m.d[65] > 0.5 ? 1 : 0); if (a.length > 80) a.splice(0, 2); }
};

DISPLAYS.entropy = function (g, m, x, y, w, h, c) {
	var d = m.d, len = Math.round(d[80] || 8), cw = w / 16;
	for (var i = 0; i < 16; i++) {
		var v = d[64 + i] || 0, tap = i === 16 - len;
		box(g, x + i * cw + 1, y + h - 4 - v * (h - 8), cw - 2, v * (h - 8), tap ? [1, 0.75, 0.3] : c, tap ? 1 : (i > 15 - len ? 0.75 : 0.25));
	}
	var fl = m.h.flash || 0;
	if (fl > 0.05) dot(g, x + (16 - len) * cw + cw / 2, y + 4, 2.4, [1, 0.75, 0.3], fl);
	box(g, x, y + h - 2, w * (d[84] || 0), 2, [1, 1, 1], 0.5);
};
DISPLAYS.entropy.poll = function (m) {
	m.h.flash = (m.h.flash || 0) * 0.82;
	if (m.d[82] !== m.h.lastc) { m.h.lastc = m.d[82]; if (m.d[81] > 0.5) m.h.flash = 1; }
};
DISPLAYS.entropy.title = function (m) { return 'ENTROPY ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + '  LOCK ' + Math.round(m.vals[1] * 100) + '%'; };

DISPLAYS.logic = function (g, m, x, y, w, h, c) {
	var d = m.d, names = ['A', 'B', 'C', 'Q'], lh = h / 4;
	for (var k = 0; k < 4; k++) {
		var a = hist(m, 'l' + k, 60), ly = y + k * lh, col = k === 3 ? [1, 0.8, 0.3, 1] : c;
		small(g, names[k], x, ly + lh - 2, [1, 1, 1, 0.55], 'l', 6.5);
		gateLane(g, a, x + 10, ly + 1, w - 28, lh - 2, col);
		box(g, x + w - 14, ly + 1, 12, lh - 2, col, a[a.length - 1] > 0.5 ? 1 : 0.12);
	}
};
DISPLAYS.logic.poll = function (m) { for (var k = 0; k < 4; k++) histPush(m, 'l' + k, m.d[64 + k] || 0, 60); };

DISPLAYS.compare = function (g, m, x, y, w, h, c) {
	var d = m.d, a = hist(m, 'a', 90), bv = d[65] || 0, win = d[66] || 0;
	var cy = y + h / 2;
	function Y(v) { return cy - Math.max(-1, Math.min(1, v)) * (h / 2 - 2); }
	box(g, x, Y(bv + win), w, Y(bv - win) - Y(bv + win), [1, 1, 1], 0.06);
	box(g, x, Y(bv), w, 1, [1, 0.8, 0.3], 0.8);
	traceLine(g, a, x, y + 2, w - 12, h - 4, c, 1.2, 1);
	box(g, x + w - 8, y, 6, h, d[68] > 0.5 ? [0.4, 1, 0.5] : [1, 0.35, 0.3], 0.85);
};
DISPLAYS.compare.poll = function (m) { histPush(m, 'a', m.d[64] || 0, 90); };

DISPLAYS.edge = function (g, m, x, y, w, h, c) {
	var a = hist(m, 'in', 70), r = hist(m, 'r', 70), f = hist(m, 'f', 70), sw = (w - 4) / 70;
	gateLane(g, a, x, y + h * 0.3, w - 4, h * 0.4, c);
	for (var i = 0; i < 70; i++) {
		if (r[i]) { box(g, x + i * sw, y, 2, h * 0.3, [0.4, 1, 0.5], 1); }
		if (f[i]) { box(g, x + i * sw, y + h * 0.7, 2, h * 0.3, [1, 0.5, 0.35], 1); }
	}
	small(g, 'RISE', x + w, y + 7, [0.4, 1, 0.5, 0.7], 'r', 6);
	small(g, 'FALL', x + w, y + h, [1, 0.5, 0.35, 0.7], 'r', 6);
};
DISPLAYS.edge.poll = function (m) {
	histPush(m, 'in', m.d[64] || 0, 70);
	histPush(m, 'r', m.d[65] !== m.h.lr ? 1 : 0, 70); m.h.lr = m.d[65];
	histPush(m, 'f', m.d[66] !== m.h.lf ? 1 : 0, 70); m.h.lf = m.d[66];
};

DISPLAYS.flip = function (g, m, x, y, w, h, c) {
	for (var k = 0; k < 2; k++) {
		var a = hist(m, 'q' + k, 60), ly = y + k * (h / 2), on = a[a.length - 1] > 0.5, col = k ? [1, 0.8, 0.3, 1] : c;
		small(g, 'Q' + (k + 1) + ' ' + fmtVal(m.type.knobs[k], m.vals[k]), x, ly + 8, [1, 1, 1, 0.55], 'l', 6.5);
		gateLane(g, a, x, ly + 11, w - 26, h / 2 - 14, col);
		g.ellipse(x + w - 20, ly + 6, 16, 16);
		g.set_source_rgba(col[0], col[1], col[2], on ? 1 : 0.12);
		g.fill();
		if (on) dot(g, x + w - 12, ly + 14, 2.5, col, 0.8);
	}
};
DISPLAYS.flip.poll = function (m) { histPush(m, 'q0', m.d[64] || 0, 60); histPush(m, 'q1', m.d[65] || 0, 60); };

DISPLAYS.count = function (g, m, x, y, w, h, c) {
	var d = m.d, n = Math.max(2, Math.round(d[65] || 4)), cur = Math.round(d[64] || 0), cx = x + h / 2, cy = y + h / 2, r = h / 2 - 3;
	for (var i = 0; i < n; i++) {
		var a0 = -Math.PI / 2 + i / n * Math.PI * 2 + 0.06, a1 = -Math.PI / 2 + (i + 1) / n * Math.PI * 2 - 0.06;
		g.set_line_width(5);
		g.arc(cx, cy, r, a0, a1);
		g.set_source_rgba(c[0], c[1], c[2], i === cur ? 1 : (i < cur ? 0.45 : 0.12));
		g.stroke();
	}
	text(g, '' + (cur + 1), cx, cy + 6, 15, c, 'c', true);
	var bx = x + h + 8;
	for (var b = 0; b < 4; b++) {
		var on = (cur >> b) & 1;
		box(g, bx + b * 16, y + h - 14, 12, 12, [1, 0.8, 0.3], on ? 1 : 0.12);
		small(g, '' + (1 << b), bx + b * 16 + 6, y + h - 17, [1, 1, 1, 0.5], 'c', 6);
	}
	small(g, 'OF ' + n, bx, y + 10, [1, 1, 1, 0.6], 'l', 8);
};

DISPLAYS.timing = function (g, m, x, y, w, h, c) {
	var d = m.d, a = hist(m, 'in', 70), o = hist(m, 'out', 70);
	small(g, 'IN', x, y + 8, [1, 1, 1, 0.5], 'l', 6.5);
	gateLane(g, a, x + 18, y + 1, w - 18, h * 0.3, c);
	small(g, 'OUT', x, y + h * 0.36 + 8, [1, 1, 1, 0.5], 'l', 6.5);
	gateLane(g, o, x + 18, y + h * 0.36 + 1, w - 18, h * 0.3, [1, 0.8, 0.3, 1]);
	var len = Math.round(d[67] || 4), mk = Math.round(d[68] || 0), pat = m.type.knobs[4].fmt[1][mk] || 'xxxx', st = Math.round(d[66] || 0);
	var cw = Math.min(14, (w - 18) / Math.max(1, len));
	for (var i = 0; i < len; i++) box(g, x + 18 + i * cw, y + h - 9, cw - 2, 8, pat.charAt(i) === 'x' ? c : [1, 1, 1], (i === st ? 1 : 0.35) * (pat.charAt(i) === 'x' ? 1 : 0.4));
};
DISPLAYS.timing.poll = function (m) { histPush(m, 'in', m.d[64] || 0, 70); histPush(m, 'out', m.d[65] || 0, 70); };
DISPLAYS.timing.title = function (m) { return 'TIMING ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]); };

// ================================================================ batch 3
function knobi(m, key, n) { return Math.floor(knobv(m, key) * (n - 1) + 0.5); }
function fmtHz(f) { return f >= 1000 ? (f / 1000).toFixed(1) + 'k' : Math.round(f) + ''; }
// a filter magnitude response (0 LP, 1 BP, 2 HP, 3 NOTCH) across 20 Hz..20 kHz
function respPts(mode, fc, q, x, y, w, h, top) {
	var p = [];
	for (var i = 0; i <= 56; i++) {
		var f = 20 * Math.pow(1000, i / 56), r = f / fc, den = Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		var mag = [1 / den, (r / q) / den, r * r / den, Math.abs(1 - r * r) / den][mode] || 0;
		var db = 20 * Math.log(Math.max(mag, 1e-4)) / Math.LN10;
		p.push(x + w * i / 56, y + h * (top / (top + 42)) - Math.max(-42, Math.min(top, db)) / (top + 42) * h);
	}
	return p;
}
function fcX(fc, x, w) { return x + w * Math.log(Math.max(20, Math.min(20000, fc)) / 20) / Math.log(1000); }

// ---- TITAN: a wavetable stack, the live wobble and the cutoff it drives
function titanJS(t, ph, pos) {
	var T = 2 * Math.PI;
	if (t === 0) { var sw = 2 * ph - 1, sq = ph < 0.5 ? 1 : -1; return sw + (sq - sw) * pos; }
	if (t === 1) return Math.sin(T * ph + (1.2 + 5.8 * pos) * Math.sin(T * ph));
	if (t === 2) return Math.sin(T * ph * (3 + 10 * pos)) * (0.5 - 0.5 * Math.cos(T * ph)) * 1.4;
	if (t === 3) return Math.sin(Math.PI / 2 * (1.2 + 4.8 * pos) * Math.sin(T * ph));
	if (t === 4) return Math.sin(T * ph * (1 + 2.7 * pos)) * (1 - ph * 0.6);
	var pw = 0.5 - 0.38 * pos, s2 = 2 * ph - 1, pu = ph < pw ? 1 : -1;
	return s2 + (pu - s2) * pos;
}
DISPLAYS.titan = function (g, m, x, y, w, h, c) {
	var d = m.d, t1 = knobi(m, 't1', 6), pa = d[68] || knobv(m, 'p1'), i, k;
	var ww = w * 0.46, fr = 8, dx = 2.6, dy = 3.2, fw = ww - fr * dx - 4, fh = h - fr * dy - 2;
	// frames from the back (pos 1) to the front (pos 0); the live position glows
	for (k = fr - 1; k >= 0; k--) {
		var pos = k / (fr - 1), ox = x + k * dx, oy = y + (fr - 1 - k) * dy, p = [];
		for (i = 0; i <= 48; i++) p.push(ox + fw * i / 48, oy + fh / 2 - titanJS(t1, i / 48, pos) * fh * 0.42);
		faint(g, p, c, 1, 0.12 + 0.2 * (1 - Math.abs(pos - pa)));
	}
	var ox2 = x + pa * (fr - 1) * dx, oy2 = y + (1 - pa) * (fr - 1) * dy, pl = [];
	faint(g, scopePts(d, ox2, oy2, fw, fh, 1.1), c, 1.6, 0.25);
	for (i = 0; i <= 64; i++) pl.push(ox2 + fw * i / 64, oy2 + fh / 2 - titanJS(t1, i / 64, pa) * fh * 0.42);
	glow(g, pl, c, 1.3, 1);
	// wobble lane and the cutoff riding on it
	var rx = x + ww + 8, rw = w - ww - 8;
	var wb = hist(m, 'wob', 80), fcH = hist(m, 'fc', 80);
	box(g, rx, y + h * 0.5, rw, 1, [1, 1, 1], 0.07);
	traceLine(g, wb, rx, y + 2, rw, h * 0.55, c, 1.2, 1);
	var pf = [];
	for (i = 0; i < fcH.length; i++) pf.push(rx + rw * i / (fcH.length - 1), y + h - 2 - clamp01(Math.log(Math.max(fcH[i], 20) / 20) / Math.log(700)) * (h * 0.5));
	glow(g, pf, [1, 0.8, 0.35], 1.1, 0.9);
	dot(g, rx + rw, pf[pf.length - 1], 2.2, [1, 0.8, 0.35], 1);
	small(g, fmtHz(d[65] || 0), rx + rw, y + h - 1, [1, 0.8, 0.35, 0.8], 'r', 6.5);
	if (d[67] > 0.5) dot(g, rx + 4, y + 4, 2, [0.4, 1, 0.5], 1);
	box(g, x + w - 3, y + h, 3, -h * clamp01(d[71] || 0), c, 0.8);
};
DISPLAYS.titan.poll = function (m) { histPush(m, 'wob', m.d[64] || 0, 80); histPush(m, 'fc', m.d[65] || 20, 80); };
DISPLAYS.titan.title = function (m) {
	return 'TITAN ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  WOB ' + fmtVal(m.type.knobs[12], m.vals[12]) + (m.d[67] > 0.5 ? '  ' + noteName(60 + (m.d[70] || 0) * 12) : '');
};

// ---- BODIES: the struck body vibrating in its modes, and the mode spectrum
var BODY_R = [[1, 2.003, 3.009, 4.02, 5.04, 6.07], [1, 3.93, 9.23, 16.7, 25.8, 36.4], [1, 1.59, 2.14, 2.30, 2.65, 2.92],
	[1, 2.32, 4.25, 6.63, 9.38, 12.5], [1, 3, 5, 7, 9, 11]];
DISPLAYS.bodies = function (g, m, x, y, w, h, c) {
	var d = m.d, mdl = knobi(m, 'model', 5), i, n, fl = m.h.flash || 0;
	var bw = w * 0.66, cy = y + h / 2;
	var e = [];
	for (n = 0; n < 6; n++) e.push(Math.min(1.5, (d[80 + n] || 0) * 3));
	if (mdl === 2) {
		// membrane: rings breathing with each mode
		for (n = 0; n < 6; n++) {
			var rr = (h / 2 - 2) * (n + 1) / 6 * (1 + e[n] * 0.12 * Math.cos(frame * 0.9 * BODY_R[2][n]));
			g.ellipse(x + bw / 2 - rr * 1.6, cy - rr, rr * 3.2, rr * 2);
			g.set_source_rgba(c[0], c[1], c[2], 0.15 + 0.6 * Math.min(1, e[n]));
			g.set_line_width(1.2);
			g.stroke();
		}
	} else {
		var p = [];
		for (i = 0; i <= 64; i++) {
			var u = i / 64, v = 0;
			for (n = 0; n < 6; n++) v += e[n] * Math.sin((n + 1) * Math.PI * u) * Math.cos(frame * (0.45 + 0.4 * n) + n);
			p.push(x + u * bw, cy - Math.max(-1, Math.min(1, v * 0.6)) * (h / 2 - 3));
		}
		box(g, x, cy, bw, 1, [1, 1, 1], 0.08);
		glow(g, p, c, 1.4, 1);
	}
	var sx = x + bw * (knobv(m, 'pos') * 0.9 + 0.05);
	box(g, sx, y, 1, h, [1, 0.8, 0.35], 0.35 + 0.6 * fl);
	dot(g, sx, y + 3, 2 + fl * 2, [1, 0.8, 0.35], 0.6 + 0.4 * fl);
	// mode spectrum
	var rx = x + bw + 8, rw = w - bw - 8, top = BODY_R[mdl][5];
	for (n = 0; n < 6; n++) {
		var mx = rx + rw * Math.log(BODY_R[mdl][n]) / Math.log(top * 1.15);
		box(g, mx, y + h, 2.5, -(h - 4) * Math.min(1, e[n]), c, 0.9);
		box(g, mx, y + 2, 2.5, h - 2, [1, 1, 1], 0.05);
	}
};
DISPLAYS.bodies.poll = function (m) {
	m.h.flash = (m.h.flash || 0) * 0.82;
	if (m.d[65] !== m.h.hits) { if (m.h.hits !== undefined) m.h.flash = 1; m.h.hits = m.d[65]; }
};
DISPLAYS.bodies.title = function (m) { return 'BODIES ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  DECAY ' + Math.round(m.vals[2] * 100) + '%'; };

// ---- GEIGER: a needle meter in counts per minute and the click raster
DISPLAYS.geiger = function (g, m, x, y, w, h, c) {
	var d = m.d, cx = x + w * 0.32, cy = y + h + 6, R = Math.min(w * 0.3, h + 2), i;
	var a0 = Math.PI * 1.2, a1 = Math.PI * 1.8;
	g.arc(cx, cy, R, a0, a1);
	g.set_source_rgba(c[0], c[1], c[2], 0.35);
	g.set_line_width(1.2);
	g.stroke();
	for (i = 0; i <= 4; i++) {
		var a = a0 + (a1 - a0) * i / 4;
		g.move_to(cx + Math.cos(a) * (R - 5), cy + Math.sin(a) * (R - 5));
		g.line_to(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
		if (i > 0) small(g, ['', '10', '100', '1k', '10k'][i], cx + Math.cos(a) * (R + 7), cy + Math.sin(a) * (R + 7) + 2, [1, 1, 1, 0.45], 'c', 5.5);
	}
	g.set_source_rgba(c[0], c[1], c[2], 0.6);
	g.stroke();
	// red zone
	g.arc(cx, cy, R - 2, a0 + (a1 - a0) * 0.78, a1);
	g.set_source_rgba(1, 0.3, 0.25, 0.7);
	g.set_line_width(2.5);
	g.stroke();
	var nv = m.h.needle || 0, an = a0 + (a1 - a0) * nv;
	glow(g, [cx, cy, cx + Math.cos(an) * (R - 3), cy + Math.sin(an) * (R - 3)], [1, 0.95, 0.85], 1, 1);
	dot(g, cx, cy - 1, 3, c, 1);
	// tube flash and the click raster
	var rx = x + w * 0.66, rw = w - w * 0.66, fl = m.h.flash || 0;
	rrect(g, rx, y, rw, 9, 4);
	g.set_source_rgba(c[0], c[1], c[2], 0.15 + 0.85 * fl);
	g.fill();
	var ras = hist(m, 'ras', 40), lh = (h - 14) / 4;
	for (i = 0; i < ras.length; i++) {
		var k = ras[i];
		for (var j = 0; j < Math.min(k, 4); j++) box(g, rx + rw * i / ras.length, y + 13 + j * lh, Math.max(1, rw / ras.length - 0.5), lh - 1.5, c, 0.3 + 0.7 * i / ras.length);
	}
	small(g, Math.round(d[64] || 0) + ' CPM', x + w * 0.32, y + h - 1, [1, 1, 1, 0.7], 'c', 7);
};
DISPLAYS.geiger.poll = function (m) {
	var d = m.d, cnt = d[65] || 0, last = m.h.cnt === undefined ? cnt : m.h.cnt, nn = Math.max(0, cnt - last);
	m.h.cnt = cnt;
	histPush(m, 'ras', nn, 40);
	m.h.flash = nn > 0 ? 1 : (m.h.flash || 0) * 0.7;
	var tgt = clamp01(Math.log(1 + (d[64] || 0)) / Math.LN10 / 4);
	m.h.needle = (m.h.needle || 0) + (tgt - (m.h.needle || 0)) * 0.15 + (nn > 0 ? 0.01 : 0);
};
DISPLAYS.geiger.title = function (m) { return 'GEIGER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]); };

// ---- VCF-Q: the response at the live cutoff over what passes through
DISPLAYS.vcfq = function (g, m, x, y, w, h, c) {
	var d = m.d, fc = d[64] || 800, q = d[65] || 1, md = Math.round(d[66] || 0);
	faint(g, scopePts(d, x, y + h * 0.15, w, h * 0.7, 1.2), c, 1.2, 0.22);
	var p = respPts(md, fc, q, x, y, w, h, 24);
	pathPts(g, p); g.line_to(x + w, y + h); g.line_to(x, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.25]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.3, 1);
	var px = fcX(fc, x, w);
	box(g, px, y, 1, h, [1, 0.8, 0.35], 0.4);
	dot(g, px, y + 4, 2.2, [1, 0.8, 0.35], 1);
	box(g, x + w - 3, y + h, 3, -h * clamp01((d[67] || 0) * 1.5), [1, 1, 1], 0.6);
};
DISPLAYS.vcfq.title = function (m) { var d = m.d; return 'VCF-Q ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]) + '  ' + fmtHz(d[64] || 0) + 'Hz  Q ' + (d[65] || 0).toFixed(1); };

// ---- LPG DUO: two vactrol bulbs and their openness over time
DISPLAYS.lpg = function (g, m, x, y, w, h, c) {
	var d = m.d;
	for (var k = 0; k < 2; k++) {
		var ly = y + k * (h / 2), lh = h / 2 - 3, op = clamp01(d[64 + k] || 0), fl = (m.h['fl' + k] || 0);
		var bx = x + 10, by = ly + lh / 2;
		g.ellipse(bx - 10, by - 10, 20, 20);
		g.set_source_rgba(c[0], c[1], c[2], 0.06 + 0.2 * op);
		g.fill();
		g.ellipse(bx - 5, by - 5, 10, 10);
		g.set_source_rgba(1, 0.75 + 0.2 * op, 0.4 + 0.5 * op, 0.15 + 0.85 * op);
		g.fill();
		if (fl > 0.05) {
			g.ellipse(bx - 8 - fl * 4, by - 8 - fl * 4, 16 + fl * 8, 16 + fl * 8);
			g.set_source_rgba(c[0], c[1], c[2], 0.5 * fl);
			g.set_line_width(1.2);
			g.stroke();
		}
		var a = hist(m, 'op' + k, 70), p = [], tx = x + 26, tw = w - 26;
		for (var i = 0; i < a.length; i++) p.push(tx + tw * i / (a.length - 1), ly + lh - a[i] * (lh - 2));
		pathPts(g, p); g.line_to(tx + tw, ly + lh); g.line_to(tx, ly + lh); g.close_path();
		g.set_source_rgba(c[0], c[1], c[2], 0.15);
		g.fill();
		glow(g, p, c, 1.1, 1);
		small(g, fmtVal(m.type.knobs[k * 3 + 1], m.vals[k * 3 + 1]), x + w, ly + 7, [1, 1, 1, 0.5], 'r', 6);
	}
};
DISPLAYS.lpg.poll = function (m) {
	for (var k = 0; k < 2; k++) {
		histPush(m, 'op' + k, clamp01(m.d[64 + k] || 0), 70);
		var hc = m.d[66 + k];
		m.h['fl' + k] = (m.h['fl' + k] || 0) * 0.8;
		if (hc !== m.h['hc' + k]) { if (m.h['hc' + k] !== undefined) m.h['fl' + k] = 1; m.h['hc' + k] = hc; }
	}
};

// ---- MANTLE: four breathing voices, each a slow wave that beats against itself
DISPLAYS.mantle = function (g, m, x, y, w, h, c) {
	var d = m.d, br = d[72] || 0, lh = h / 4, beat = knobv(m, 'beat') * 14;
	rrect(g, x, y, w, h, 3);
	g.set_source_rgba(c[0], c[1], c[2], 0.03 + 0.05 * (br * 0.5 + 0.5) * knobv(m, 'breath'));
	g.fill();
	var cols = [c, [0.75, 0.6, 1, 1], [0.5, 0.9, 1, 1], [1, 0.8, 0.5, 1]];
	for (var i = 0; i < 4; i++) {
		var pv = d[64 + i] || 0, lv = clamp01(d[68 + i] || 0), cy = y + h - (i + 0.5) * lh, p = [];
		var cyc = 2 + ((pv % 24) + 24) % 24 / 4;
		var ph = frame * 0.03 * (1 + i * 0.25);
		for (var k = 0; k <= 80; k++) {
			var u = k / 80;
			var env = Math.cos(Math.PI * (u * beat / 14 + frame * 0.004 * beat));
			p.push(x + 22 + (w - 22) * u, cy - Math.sin(2 * Math.PI * (u * cyc + ph)) * (lh / 2 - 1) * lv * (0.55 + 0.45 * env));
		}
		glow(g, p, cols[i], 1, 0.35 + 0.65 * lv);
		small(g, noteName(60 + pv), x, cy + 3, [cols[i][0], cols[i][1], cols[i][2], 0.5 + 0.5 * lv], 'l', 6.5);
	}
};
DISPLAYS.mantle.title = function (m) {
	var d = m.d, ch = ['I', 'vi', 'IV', 'V'][Math.round(d[74] || 0)] || 'I';
	return 'MANTLE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + ch;
};

// ---- FACET: the algorithm drawn as an operator graph, and the envelope
// op positions in a 3x3 grid (col, row) and modulation edges [from, to]
var FACET_G = [
	{ p: [[1, 2], [1, 1.33], [1, 0.67], [1, 0]], e: [[4, 3], [3, 2], [2, 1]] },
	{ p: [[1, 2], [1, 1], [0.4, 0], [1.6, 0]], e: [[3, 2], [4, 2], [2, 1]] },
	{ p: [[0.4, 2], [0.4, 0.8], [1.6, 2], [1.6, 0.8]], e: [[2, 1], [4, 3]] },
	{ p: [[0.2, 2], [1, 2], [1.8, 2], [1, 0.6]], e: [[4, 1], [4, 2], [4, 3]] },
	{ p: [[1, 2], [0.2, 0.7], [1, 0.7], [1.8, 0.7]], e: [[2, 1], [3, 1], [4, 1]] },
	{ p: [[0.4, 2], [1.6, 2], [1.6, 1], [1.6, 0]], e: [[4, 3], [3, 2]] },
	{ p: [[0.2, 2], [1, 2], [1.8, 2], [1.8, 0.8]], e: [[4, 3]] },
	{ p: [[0.1, 2], [0.7, 2], [1.3, 2], [1.9, 2]], e: [] }
];
var FACET_CAR = [[1], [1], [1, 3], [1, 2, 3], [1], [1, 2], [1, 2, 3], [1, 2, 3, 4]];
DISPLAYS.facet = function (g, m, x, y, w, h, c) {
	var d = m.d, alg = Math.round(d[70] !== undefined ? d[70] : knobi(m, 'alg', 8)), G = FACET_G[alg] || FACET_G[0];
	var gw = w * 0.38, ce = clamp01(d[64] || 0), me = clamp01(d[66] || 0), i;
	faint(g, scopePts(d, x, y, w * 0.6, h, 1.1), c, 1.2, 0.18);
	function P(k) { var q = G.p[k - 1]; return [x + 8 + q[0] / 2 * (gw - 16), y + 6 + (2 - q[1]) / 2 * (h - 14)]; }
	for (i = 0; i < G.e.length; i++) {
		var a = P(G.e[i][0]), b = P(G.e[i][1]);
		glow(g, [a[0], a[1], b[0], b[1]], [1, 0.8, 0.35], 1, 0.25 + 0.75 * me);
	}
	var car = FACET_CAR[alg];
	for (var k = 1; k <= 4; k++) {
		var q = P(k), isC = car.indexOf(k) >= 0, lv = isC ? ce : me, col = isC ? c : [1, 0.8, 0.35];
		rrect(g, q[0] - 7, q[1] - 6, 14, 12, 2);
		g.set_source_rgba(col[0] * (0.2 + 0.8 * lv), col[1] * (0.2 + 0.8 * lv), col[2] * (0.2 + 0.8 * lv), 1);
		g.fill();
		small(g, '' + k, q[0], q[1] + 3, lv > 0.5 ? [0, 0, 0, 0.85] : [1, 1, 1, 0.7], 'c', 7);
		if (k === 4 && knobv(m, 'fb') > 0.05) {
			g.arc(q[0] + 9, q[1] - 6, 4, Math.PI, Math.PI * 2.6);
			g.set_source_rgba(1, 0.8, 0.35, 0.3 + 0.6 * me);
			g.set_line_width(1);
			g.stroke();
		}
	}
	for (i = 0; i < car.length; i++) { var o = P(car[i]); box(g, o[0] - 0.5, o[1] + 6, 1, y + h - o[1] - 6, c, 0.25 + 0.6 * ce); }
	drawEnv(g, x + gw + 8, y, w - gw - 8, h, knobexp(m, 'atk'), knobexp(m, 'dec'), knobv(m, 'sus'), knobexp(m, 'rel'),
		0, d[65] || 0, d[71] || 0, d[72] || 0, ce, c);
};
DISPLAYS.facet.title = function (m) {
	var d = m.d;
	return 'FACET ' + (m.i + 1) + '  ALG ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[68] || 0) * 12) : '');
};

// ---- HELIX: the folded waveform and its timbre sequence
var HELIX_RAT = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
DISPLAYS.helix = function (g, m, x, y, w, h, c) {
	var d = m.d, te = d[65] !== undefined ? d[65] : knobv(m, 'timbre'), fe = d[66] !== undefined ? d[66] : knobv(m, 'fm');
	var rat = HELIX_RAT[knobi(m, 'ratio', 8)], mw = knobi(m, 'mwave', 3), sym = knobv(m, 'sym') * 2 - 1;
	var ww = w * 0.55, p = [], i;
	faint(g, scopePts(d, x, y + 2, ww, h - 4, 1), c, 1.4, 0.25);
	for (i = 0; i <= 96; i++) {
		var ph = i / 96, mp = (ph * rat) % 1;
		var mo = mw === 0 ? Math.sin(2 * Math.PI * mp) : (mw === 1 ? 1 - 4 * Math.abs(mp - 0.5) : 1 - 2 * mp);
		var ca = Math.sin(2 * Math.PI * ph + fe * fe * 6 * mo);
		var fo = Math.sin(Math.PI / 2 * (ca * (1 + te * 5) + sym * 0.8));
		p.push(x + ww * ph, y + h / 2 - fo * (h / 2 - 3));
	}
	glow(g, p, c, 1.2, 0.9 * (0.4 + 0.6 * clamp01((d[67] || 0) * 1.5)) + 0.1);
	// sequence: timbre (bar) and FM (dot) per step
	var sl = d[68] || 8, cur = Math.round(d[64] || 0), seed = d[69] || 0, sqa = knobv(m, 'seqamt');
	var sx = x + ww + 8, sw = (w - ww - 8) / sl;
	for (i = 0; i < sl; i++) {
		var tv = clamp01(knobv(m, 'timbre') + sqa * 0.5 * (hshJS(i + seed * 17, m.slot) * 2 - 1));
		var fv = clamp01(knobv(m, 'fm') + sqa * 0.4 * (hshJS(i + seed * 17 + 40, m.slot + 3) * 2 - 1));
		var on = i === cur;
		box(g, sx + i * sw + 0.5, y + h, Math.max(1, sw - 1.5), -(h - 8) * tv, on ? [1, 1, 1] : c, on ? 0.95 : 0.45);
		dot(g, sx + i * sw + sw / 2 - 0.5, y + h - (h - 8) * fv, on ? 2 : 1.2, [1, 0.8, 0.35], on ? 1 : 0.6);
	}
};
DISPLAYS.helix.title = function (m) { return 'HELIX ' + (m.i + 1) + '  RATIO ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[9], m.vals[9]); };

// ---- REEL: two turning tape reels, the tape running out, the wow
function drawReel(g, cx, cy, r, hub, ang, c, lit) {
	g.ellipse(cx - r, cy - r, r * 2, r * 2);
	g.set_source_rgba(0.25, 0.17, 0.1, 0.9);
	g.fill();
	g.ellipse(cx - hub - 3, cy - hub - 3, hub * 2 + 6, hub * 2 + 6);
	g.set_source_rgba(c[0], c[1], c[2], 0.2 + 0.4 * lit);
	g.set_line_width(1.2);
	g.stroke();
	for (var k = 0; k < 3; k++) {
		var a = ang + k * Math.PI * 2 / 3;
		g.move_to(cx + Math.cos(a) * 2, cy + Math.sin(a) * 2);
		g.line_to(cx + Math.cos(a) * (hub + 2), cy + Math.sin(a) * (hub + 2));
	}
	g.set_source_rgba(c[0], c[1], c[2], 0.5 + 0.5 * lit);
	g.set_line_width(1.6);
	g.stroke();
	dot(g, cx, cy, 1.6, [1, 1, 1], 0.8);
}
DISPLAYS.reel = function (g, m, x, y, w, h, c) {
	var d = m.d, en = clamp01(d[64] || 0), tp = d[65] || 0, ln = d[66] || 8, fr = clamp01(tp / ln);
	if (d[67] < 0.5 && en < 0.01) fr = 0;
	var rmax = Math.min(h / 2 - 1, w * 0.13), hub = rmax * 0.32;
	var r1 = hub + (rmax - hub) * Math.sqrt(1 - fr * 0.85), r2 = hub + (rmax - hub) * Math.sqrt(0.15 + fr * 0.85);
	var c1 = x + rmax + 2, c2 = x + w * 0.5 - rmax, cy = y + h / 2 - 2, ang = m.h.ang || 0;
	// tape path under the heads
	g.move_to(c1, cy + r1); g.line_to(c1 + 6, y + h - 1); g.line_to(c2 - 6, y + h - 1); g.line_to(c2, cy + r2);
	g.set_source_rgba(0.45, 0.3, 0.18, 0.9);
	g.set_line_width(1.5);
	g.stroke();
	box(g, (c1 + c2) / 2 - 5, y + h - 4, 10, 4, c, 0.4 + 0.6 * en);
	drawReel(g, c1, cy, r1, hub, ang, c, en);
	drawReel(g, c2, cy, r2, hub, ang * r1 / r2, c, en);
	// right half: tape counter, wow trace and level
	var rx = x + w * 0.5 + 8, rw = w * 0.5 - 8;
	box(g, rx, y + 2, rw, 4, [1, 1, 1], 0.08);
	box(g, rx, y + 2, rw * fr, 4, fr > 0.85 ? [1, 0.4, 0.3] : c, 0.9);
	traceLine(g, hist(m, 'wow', 70), rx, y + 10, rw, h * 0.45, [1, 0.8, 0.35], 1, 0.9);
	var lv = hist(m, 'env', 70), p = [];
	for (var i = 0; i < lv.length; i++) p.push(rx + rw * i / (lv.length - 1), y + h - 1 - lv[i] * (h * 0.4));
	glow(g, p, c, 1.2, 1);
	small(g, tp.toFixed(1) + 's / ' + ln.toFixed(1) + 's', rx + rw, y + h * 0.55, [1, 1, 1, 0.55], 'r', 6);
};
DISPLAYS.reel.poll = function (m) {
	var d = m.d, en = d[64] || 0;
	if (en > 0.01) m.h.ang = (m.h.ang || 0) + 0.22 * (1 + (d[68] || 0) / 120);
	histPush(m, 'wow', Math.max(-1, Math.min(1, (d[68] || 0) / 30)), 70);
	histPush(m, 'env', clamp01(en), 70);
};
DISPLAYS.reel.title = function (m) {
	var d = m.d;
	return 'REEL ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[70] || 0) * 12) : '');
};

// ================================================================ batch 4 (effects)
var COL_B = [1, 0.8, 0.35, 1];
function meterV(g, x, y, h, v, c) {
	box(g, x, y, 3, h, [1, 1, 1], 0.07);
	box(g, x, y + h, 3, -h * clamp01(v), c, 0.9);
}

// ---- HALLS: the decay shape after the pre-delay, and the 8-line network
DISPLAYS.halls = function (g, m, x, y, w, h, c) {
	var d = m.d, t60 = knobexp(m, 'decay'), pre = knobv(m, 'pre') * 0.25, ww = w * 0.55, i;
	var span = Math.max(1, t60 * 0.8 + pre), px = x + ww * pre / span, p = [];
	faint(g, scopePts(d, x, y, ww, h, 1.4), c, 1, 0.18);
	p.push(x, y + h - 1, px, y + h - 1);
	for (i = 0; i <= 40; i++) {
		var tt = i / 40 * (span - pre);
		p.push(px + (x + ww - px) * i / 40, y + h - 1 - (h - 6) * Math.pow(10, -3 * tt / t60) * (i === 0 ? 1 : 0.9 + 0.1 * Math.sin(i * 1.7)));
	}
	pathPts(g, p); g.line_to(x + ww, y + h); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.3]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.1, 0.9);
	small(g, t60.toFixed(1) + 's', x + ww, y + 8, [1, 1, 1, 0.5], 'r', 6.5);
	// network: 8 nodes, all coupled, lit by their energy
	var cx = x + ww + (w - ww) / 2, cy = y + h / 2, r = Math.min((w - ww) / 2 - 8, h / 2 - 4), pts = [];
	for (i = 0; i < 8; i++) { var a = i / 8 * Math.PI * 2 + frame * 0.004; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
	g.set_line_width(0.6);
	for (i = 0; i < 8; i++) for (var j = i + 1; j < 8; j++) {
		var en = clamp01(((d[80 + i] || 0) + (d[80 + j] || 0)) * 2);
		g.move_to(pts[i][0], pts[i][1]); g.line_to(pts[j][0], pts[j][1]);
		g.set_source_rgba(c[0], c[1], c[2], 0.04 + 0.3 * en);
		g.stroke();
	}
	for (i = 0; i < 8; i++) dot(g, pts[i][0], pts[i][1], 1.5 + 2.5 * clamp01((d[80 + i] || 0) * 4), c, 0.4 + 0.6 * clamp01((d[80 + i] || 0) * 4));
	meterV(g, x + w - 3, y, h, (d[65] || 0) * 1.5, c);
};
DISPLAYS.halls.title = function (m) { return 'HALLS ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  MIX ' + Math.round(m.vals[10] * 100) + '%'; };

// ---- ECHOES: repeats as a fading row of taps along the tape
DISPLAYS.echoes = function (g, m, x, y, w, h, c) {
	var d = m.d, fb = knobv(m, 'fb') * 1.1, dl = d[64] || 0.3, frz = knobv(m, 'freeze') > 0.5, i;
	var span = Math.max(dl * 6, 0.5), md = knobi(m, 'mode', 5);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	// moving tape
	var off = (m.h.tape || 0) % 12;
	for (i = -1; i < w / 12; i++) box(g, x + i * 12 + off, y + h - 3, 6, 1, [1, 1, 1], 0.12);
	box(g, x, y + h * 0.75, w, 1, [1, 1, 1], 0.07);
	var lv = clamp01((d[66] || 0) * 2), a = 1;
	for (i = 1; i <= 12; i++) {
		a = a * (frz ? 1 : Math.min(fb, 1.05));
		var tx = x + w * (i * dl) / span;
		if (tx > x + w || a < 0.02) break;
		var hh = (h * 0.7) * Math.min(1, a);
		box(g, tx - 1.5, y + h * 0.75, 3, -hh, i % 2 && md === 2 ? COL_B : c, 0.35 + 0.5 * Math.min(1, a));
		if (md === 3) { box(g, x + w * (i * dl * 0.66) / span - 1, y + h * 0.75, 2, -hh * 0.6, c, 0.3); }
	}
	dot(g, x + 3, y + h * 0.75 - lv * h * 0.6, 2.4, [1, 1, 1], 0.5 + 0.5 * lv);
	traceLine(g, hist(m, 'wet', 60), x + w * 0.55, y + 1, w * 0.45, h * 0.3, c, 1, 0.7, true);
	if ((d[67] || 1) < 0.95) box(g, x, y, w * (1 - (d[67] || 1)), 2, COL_B, 0.8);
};
DISPLAYS.echoes.poll = function (m) {
	m.h.tape = (m.h.tape || 0) + 0.8 + Math.sin((m.d[69] || 0) * 6.283) * knobv(m, 'wow') * 0.6;
	histPush(m, 'wet', clamp01((m.d[65] || 0) * 1.5), 60);
};
DISPLAYS.echoes.title = function (m) {
	var t = knobv(m, 'sync') > 0.5 ? fmtVal(m.type.knobs[2], m.vals[2]) : fmtVal(m.type.knobs[3], m.vals[3]);
	return 'ECHOES ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + t + (m.vals[10] > 0.5 ? '  FROZEN' : '');
};

// ---- ENSEMBLE: the voices weaving around each other
DISPLAYS.ensemble = function (g, m, x, y, w, h, c) {
	var d = m.d, md = knobi(m, 'mode', 5), nv = md === 1 ? 3 : 2, dep = knobv(m, 'depth'), ph = d[64] || 0, i, k;
	faint(g, scopePts(d, x, y, w, h, 1.3), c, 1, 0.15);
	var cols = [c, COL_B, [0.7, 0.6, 1, 1]];
	for (k = 0; k < nv; k++) {
		var off = k / nv + (k ? knobv(m, 'width') * 0.5 : 0), p = [];
		for (i = 0; i <= 60; i++) {
			var u = i / 60;
			p.push(x + w * u, y + h / 2 - Math.sin(2 * Math.PI * (u * 1.5 - ph + off)) * (h / 2 - 3) * (0.25 + 0.75 * dep));
		}
		glow(g, p, cols[k], 1.1, 0.8);
		dot(g, x + w, p[p.length - 1], 2.2, cols[k], 1);
	}
	small(g, (d[65] || 0).toFixed(1) + ' ms', x + w, y + h, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.ensemble.title = function (m) { return 'ENSEMBLE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

// ---- PHASE 12: the comb of notches the stages carve, L and R
function phaserPts(fc, spr, ns, x, y, w, h) {
	var p = [];
	for (var i = 0; i <= 80; i++) {
		var f = 20 * Math.pow(1000, i / 80), ph = 0;
		for (var k = 0; k < ns; k++) ph += 2 * Math.atan(f / (k % 2 ? fc / spr : fc * spr));
		p.push(x + w * i / 80, y + 2 + (1 - Math.abs(Math.cos(ph / 2))) * (h - 4));
	}
	return p;
}
DISPLAYS.phaser = function (g, m, x, y, w, h, c) {
	var d = m.d, ns = d[66] || 8, spr = d[67] || 1.5;
	faint(g, phaserPts(d[65] || 500, spr, ns, x, y, w, h), COL_B, 1.2, 0.5);
	var p = phaserPts(d[64] || 500, spr, ns, x, y, w, h);
	pathPts(g, p); g.line_to(x + w, y); g.line_to(x, y); g.close_path();
	lin(g, 0, y, 0, y + h, [[0, [c[0], c[1], c[2], 0.22]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
	dot(g, fcX(d[64] || 500, x, w), y + 3, 2, c, 1);
	dot(g, fcX(d[65] || 500, x, w), y + 3, 2, COL_B, 1);
};
DISPLAYS.phaser.title = function (m) { return 'PHASE 12 ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' STAGES  ' + fmtVal(m.type.knobs[8], m.vals[8]); };

// ---- HEAT: the transfer curve with the signal riding it
function heatJS(mdl, u, bias) {
	if (mdl === 0) return Math.tanh(u + bias * 0.4) - Math.tanh(bias * 0.4);
	if (mdl === 1) { var v = u * 0.7 + bias * 0.2; return v / (1 + Math.abs(v)) * 1.4; }
	if (mdl === 2) return Math.max(-1, Math.min(1, u * 3 + bias * 0.5)) * 0.8;
	if (mdl === 3) return Math.sin(u * 1.5 + bias * Math.PI / 2);
	if (mdl === 4) return Math.tanh(Math.abs(u) * 2 - 0.6 * (1 - bias)) * 0.9;
	return Math.round(Math.tanh(u) * 8) / 8;
}
DISPLAYS.heat = function (g, m, x, y, w, h, c) {
	var d = m.d, mdl = knobi(m, 'model', 6), bias = knobv(m, 'bias') * 2 - 1, gn = d[66] || 1, ww = w - 14, p = [], i;
	box(g, x + ww / 2, y, 1, h, [1, 1, 1], 0.07);
	box(g, x, y + h / 2, ww, 1, [1, 1, 1], 0.07);
	faint(g, [x, y + h, x + ww, y], [1, 1, 1], 1, 0.12);
	for (i = 0; i <= 80; i++) {
		var u = (i / 40 - 1);
		p.push(x + ww * i / 80, y + h / 2 - Math.max(-1.1, Math.min(1.1, heatJS(mdl, u * gn * 0.3, bias))) * (h / 2 - 2));
	}
	glow(g, p, c, 1.3, 1);
	var lv = clamp01(d[64] || 0), ox = x + ww / 2 + lv * ww / 2;
	dot(g, ox, y + h / 2 - Math.max(-1.1, Math.min(1.1, heatJS(mdl, lv * gn * 0.3, bias))) * (h / 2 - 2), 2.6, COL_B, 1);
	meterV(g, x + w - 10, y, h, d[64] || 0, [1, 1, 1]);
	meterV(g, x + w - 4, y, h, d[65] || 0, c);
};
DISPLAYS.heat.title = function (m) { return 'HEAT ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  DRIVE ' + Math.round(m.vals[1] * 100) + '%'; };

// ---- BODE: a turning phasor and the spectrum sliding by the shift
DISPLAYS.bode = function (g, m, x, y, w, h, c) {
	var d = m.d, shf = d[64] || 0, ph = d[65] || 0, r = h / 2 - 3, cx = x + r + 2, cy = y + h / 2, i;
	g.ellipse(cx - r, cy - r, r * 2, r * 2);
	g.set_source_rgba(c[0], c[1], c[2], 0.25);
	g.set_line_width(1);
	g.stroke();
	var a = -ph * Math.PI * 2;
	glow(g, [cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r], c, 1.2, 1);
	dot(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, [1, 1, 1], 1);
	// harmonic comb at 110 Hz and its shifted copy, 0..2 kHz
	var sx = x + r * 2 + 10, sw = w - r * 2 - 10, lv = clamp01((d[66] || 0) * 2);
	for (i = 1; i <= 16; i++) {
		var f = 110 * i, hgt = (h - 6) / Math.sqrt(i) * (0.3 + 0.7 * lv);
		box(g, sx + sw * f / 2000, y + h, 1, -hgt, [1, 1, 1], 0.2);
		var f2 = f + shf;
		if (f2 > 0 && f2 < 2000) box(g, sx + sw * f2 / 2000, y + h, 2, -hgt, c, 0.9);
		if (knobi(m, 'mode', 3) === 1 && f - shf > 0 && f - shf < 2000) box(g, sx + sw * (f - shf) / 2000, y + h, 2, -hgt * 0.7, COL_B, 0.8);
	}
};
DISPLAYS.bode.title = function (m) { var v = Math.round(m.d[64] || 0); return 'BODE ' + (m.i + 1) + '  ' + (v > 0 ? '+' : '') + v + ' Hz  ' + fmtVal(m.type.knobs[1], m.vals[1]); };

// ---- SYMPATHY: six strings ringing in sympathy
DISPLAYS.sympathy = function (g, m, x, y, w, h, c) {
	var d = m.d, lh = h / 6;
	for (var k = 0; k < 6; k++) {
		var e = Math.min(1, (d[80 + k] || 0) * 6), cy = y + lh * (k + 0.5), p = [];
		var nt = d[88 + k] || 0, cyc = 1 + k * 0.5;
		for (var i = 0; i <= 60; i++) {
			var u = i / 60;
			p.push(x + 22 + (w - 22) * u, cy + Math.sin(Math.PI * u) * Math.sin(2 * Math.PI * cyc * u * 3 + frame * (0.5 + k * 0.13)) * (lh / 2 - 0.5) * e);
		}
		glow(g, p, c, 0.9, 0.25 + 0.75 * e);
		small(g, noteName(60 + nt), x, cy + 3, [c[0], c[1], c[2], 0.4 + 0.6 * e], 'l', 6);
	}
};
DISPLAYS.sympathy.title = function (m) { return 'SYMPATHY ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]); };

// ---- VOWEL: the vowel cursor and the formant response
var VOWELS_F = [[800, 1150, 2900], [400, 1600, 2700], [350, 2300, 3000], [450, 800, 2830], [325, 700, 2530]];
DISPLAYS.vowel = function (g, m, x, y, w, h, c) {
	var d = m.d, vp = d[64] !== undefined ? d[64] : knobv(m, 'vowel') * 4, shf = d[65] || 1, q = knobexp(m, 'res') * 3;
	var vi = Math.min(3, Math.floor(vp)), vf = vp - vi, i, k;
	var L = ['A', 'E', 'I', 'O', 'U'];
	for (i = 0; i < 5; i++) {
		var on = Math.max(0, 1 - Math.abs(vp - i));
		small(g, L[i], x + 6 + (w - 12) * i / 4, y + 8, [c[0], c[1], c[2], 0.3 + 0.7 * on], 'c', 8 + on * 3);
	}
	box(g, x + 6 + (w - 12) * vp / 4 - 6, y + 11, 12, 1.5, COL_B, 1);
	var p = [], fy = y + 14, fh = h - 14;
	for (i = 0; i <= 80; i++) {
		var f = 100 * Math.pow(50, i / 80), mag = 0;
		for (k = 0; k < 3; k++) {
			var ff = (VOWELS_F[vi][k] + (VOWELS_F[vi + 1][k] - VOWELS_F[vi][k]) * vf) * shf, r = f / ff;
			mag += [1, 0.6, 0.35][k] * (r / q) / Math.sqrt((1 - r * r) * (1 - r * r) + (r / q) * (r / q));
		}
		p.push(x + w * i / 80, fy + fh - Math.min(1, mag) * (fh - 2));
	}
	pathPts(g, p); g.line_to(x + w, fy + fh); g.line_to(x, fy + fh); g.close_path();
	lin(g, 0, fy, 0, fy + fh, [[0, [c[0], c[1], c[2], 0.3]], [1, [c[0], c[1], c[2], 0.02]]]);
	g.fill();
	glow(g, p, c, 1.2, 1);
};
DISPLAYS.vowel.title = function (m) { return 'VOWEL ' + (m.i + 1) + '  ' + ['A', 'E', 'I', 'O', 'U'][Math.round(m.d[64] || 0)] + '  RESO ' + fmtVal(m.type.knobs[2], m.vals[2]); };

// ---- PUMP: the pump curve with its playhead, gain reduction and band levels
DISPLAYS.pump = function (g, m, x, y, w, h, c) {
	var d = m.d, pmp = knobv(m, 'pump'), rel = knobexp(m, 'rel') / 1000, cyc = d[70] || 0.5, ww = w - 26, p = [], i;
	for (i = 0; i <= 60; i++) {
		var tt = i / 60 * cyc;
		p.push(x + ww * i / 60, y + 2 + (1 - (1 - pmp * 0.92 * Math.exp(-tt / (rel / 3)))) * (h - 4));
	}
	glow(g, p, c, 1.2, 0.5 + 0.5 * Math.min(1, pmp * 3));
	var hx = x + ww * clamp01((d[66] || 0) / cyc);
	box(g, hx, y, 1, h, COL_B, 0.6);
	dot(g, hx, y + 2 + (1 - (d[64] || 1)) * (h - 4), 2.4, COL_B, 1);
	// gain reduction from the top, band levels
	box(g, x + ww + 4, y, 4, h, [1, 1, 1], 0.07);
	box(g, x + ww + 4, y, 4, h * (1 - (d[65] || 1) * (d[64] || 1)), [1, 0.35, 0.3], 0.9);
	for (i = 0; i < 3; i++) meterV(g, x + ww + 11 + i * 5, y, h, (d[67 + i] || 0) * 3, [c, COL_B, [0.7, 0.6, 1, 1]][i]);
};
DISPLAYS.pump.title = function (m) { return 'PUMP ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + '  ' + fmtVal(m.type.knobs[5], m.vals[5]); };

// ---- STUTTER: the captured slice repeating, reversing or slowing down
DISPLAYS.stutter = function (g, m, x, y, w, h, c) {
	var d = m.d, act = d[64] > 0.5, left = d[65] || 0, sl = Math.max(0.02, d[66] || 0.25), typ = knobi(m, 'type', 4), i;
	faint(g, scopePts(d, x, y, w, h * 0.6, 1.3), c, 1, 0.25);
	var n = Math.max(1, Math.round(1 / sl)), bw = w / n, prog = act ? 1 - left : 0;
	for (i = 0; i < n; i++) {
		var on = act && i / n <= prog, a = typ === 0 ? Math.pow(1 - knobv(m, 'decay') * 0.6, i) : 1;
		if (typ === 2 || typ === 3) a = 1 - i / n;
		rrect(g, x + i * bw + 1, y + h - 12, bw - 2, 10, 2);
		g.set_source_rgba(c[0], c[1], c[2], (on ? 0.85 : 0.15) * a + 0.05);
		g.fill();
		if (typ === 1 && on) small(g, '<', x + i * bw + bw / 2, y + h - 4, [0, 0, 0, 0.8], 'c', 7);
	}
	if (act) { box(g, x + w * prog, y, 1.5, h, [1, 1, 1], 0.9); rrect(g, x, y, w, h, 3); g.set_source_rgba(c[0], c[1], c[2], 0.08 + 0.06 * Math.sin(frame)); g.fill(); }
};
DISPLAYS.stutter.title = function (m) { return 'STUTTER  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + (m.d[64] > 0.5 ? 'ON' : 'CHANCE ' + Math.round(m.vals[1] * 100) + '%'); };

// ---- PRISM: two staircases of echoes climbing by their intervals
DISPLAYS.prism = function (g, m, x, y, w, h, c) {
	var d = m.d, fb = knobv(m, 'fb') * 0.9, i, k;
	var ivs = [d[64] || 7, d[65] || 12], lv = [d[66] || 0, d[67] || 0], cols = [c, COL_B];
	box(g, x, y + h / 2, w, 1, [1, 1, 1], 0.08);
	dot(g, x + 3, y + h / 2, 2 + clamp01((d[68] || 0) * 2) * 2, [1, 1, 1], 0.8);
	for (k = 0; k < 2; k++) {
		var a = 1, pit = 0, p = [x + 3, y + h / 2];
		for (i = 1; i <= 7; i++) {
			pit += ivs[k];
			var px = x + 3 + (w - 8) * i / 7 + k * 3, py = y + h / 2 - Math.max(-1, Math.min(1, pit / 36)) * (h / 2 - 3);
			p.push(px, py);
			dot(g, px, py, 1 + 2.5 * a * (0.4 + clamp01(lv[k] * 3)), cols[k], 0.3 + 0.7 * a);
			a *= fb;
			if (a < 0.05) break;
		}
		faint(g, p, cols[k], 1, 0.5);
	}
};
DISPLAYS.prism.title = function (m) { return 'PRISM  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' / ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtVal(m.type.knobs[4], m.vals[4]); };

// ---- CASSETTE: a tape in the window, hubs turning with the wow
DISPLAYS.cassette = function (g, m, x, y, w, h, c) {
	var d = m.d, cw = Math.min(w * 0.6, h * 2.1), cx = x, dg = d[65] === undefined ? 1 : d[65];
	rrect(g, cx, y, cw, h, 4);
	g.set_source_rgba(0.85, 0.78, 0.62, 0.12);
	g.fill();
	rrect(g, cx + cw * 0.15, y + h * 0.22, cw * 0.7, h * 0.5, 3);
	g.set_source_rgba(0.05, 0.05, 0.06, 0.8);
	g.fill();
	var r = h * 0.2, ang = m.h.ang || 0;
	drawReel(g, cx + cw * 0.32, y + h * 0.47, r, r * 0.55, ang, c, dg);
	drawReel(g, cx + cw * 0.68, y + h * 0.47, r, r * 0.55, ang * 1.1, c, dg);
	box(g, cx + cw * 0.3, y + h - 6, cw * 0.4, 3, dg < 0.6 ? [1, 0.3, 0.25] : c, 0.8);
	var rx = x + cw + 8, rw = w - cw - 8;
	traceLine(g, hist(m, 'dl', 60), rx, y, rw, h * 0.6, COL_B, 1, 0.9);
	meterV(g, x + w - 3, y + h * 0.65, h * 0.35, (d[66] || 0) * 1.5, c);
	small(g, (d[64] || 0).toFixed(1) + ' ms', rx, y + h - 1, [1, 1, 1, 0.5], 'l', 6);
};
DISPLAYS.cassette.poll = function (m) {
	m.h.ang = (m.h.ang || 0) + 0.15;
	histPush(m, 'dl', Math.max(-1, Math.min(1, ((m.d[64] || 6) - 6) / 4)), 60);
};
DISPLAYS.cassette.title = function (m) { return 'CASSETTE ' + (m.i + 1) + '  AGE ' + Math.round(m.vals[0] * 100) + '%' + ((m.d[65] || 1) < 0.6 ? '  DROPOUT' : ''); };

// ---- HORIZON: the four lines and the stereo field they draw
DISPLAYS.horizon = function (g, m, x, y, w, h, c) {
	var d = m.d, tr = m.h.trail || [], n = tr.length / 2, cx = x + w * 0.62, cy = y + h / 2, rx = w * 0.36, ry = h / 2 - 2, i;
	for (i = 1; i < n; i++) {
		var a = i / n;
		faint(g, [cx + tr[i * 2 - 2] * rx, cy - tr[i * 2 - 1] * ry, cx + tr[i * 2] * rx, cy - tr[i * 2 + 1] * ry], c, 1, 0.1 + 0.8 * a * a);
	}
	var gk = d[70] || 0;
	for (i = 0; i < 4; i++) {
		var e = clamp01((d[64 + i] || 0) * 3), nx = x + 8 + (i % 2) * 22, ny = y + 8 + Math.floor(i / 2) * 22;
		dot(g, nx, ny, 2 + e * 4, gk > 1 ? [1, 0.45, 0.35] : c, 0.3 + 0.7 * e);
	}
	faint(g, [x + 8, y + 8, x + 30, y + 30], c, 1, 0.3);
	faint(g, [x + 30, y + 8, x + 8, y + 30], c, 1, 0.3);
};
DISPLAYS.horizon.poll = function (m) {
	var tr = m.h.trail || (m.h.trail = []);
	var gn = 3;
	tr.push(Math.max(-1, Math.min(1, (m.d[68] || 0) * gn)), Math.max(-1, Math.min(1, (m.d[69] || 0) * gn)));
	if (tr.length > 240) tr.splice(0, 2);
};
DISPLAYS.horizon.title = function (m) { return 'HORIZON  GRAVITY ' + Math.round(m.vals[1] * 108) + '%' + (m.vals[5] > 0.5 ? '  FROZEN' : ''); };

// ---- TWIN: the left and right filters, spread apart and moving
DISPLAYS.twin = function (g, m, x, y, w, h, c) {
	var d = m.d, md = Math.round(d[67] || 0), q = 1 / (d[66] || 1.4);
	faint(g, respPts(md, d[65] || 1000, q, x, y, w, h, 24), COL_B, 1.2, 0.8);
	var p = respPts(md, d[64] || 1000, q, x, y, w, h, 24);
	glow(g, p, c, 1.3, 1);
	dot(g, fcX(d[64] || 1000, x, w), y + 3, 2.2, c, 1);
	dot(g, fcX(d[65] || 1000, x, w), y + 3, 2.2, COL_B, 1);
	small(g, 'L', fcX(d[64] || 1000, x, w), y + h, [c[0], c[1], c[2], 0.8], 'c', 6);
	small(g, 'R', fcX(d[65] || 1000, x, w), y + h, [1, 0.8, 0.35, 0.8], 'c', 6);
};
DISPLAYS.twin.title = function (m) { return 'TWIN ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + ' ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  ' + fmtHz(m.d[64] || 0) + ' / ' + fmtHz(m.d[65] || 0); };

// ================================================================ batch 5
function flashOn(m, key, cnt) {
	m.h[key + 'f'] = (m.h[key + 'f'] || 0) * 0.75;
	if (cnt !== m.h[key]) { if (m.h[key] !== undefined) m.h[key + 'f'] = 1; m.h[key] = cnt; }
}

// ---- PRIME: four lanes of the pattern, accents bright, the playhead sweeping
DISPLAYS.prime = function (g, m, x, y, w, h, c) {
	var P = m.h.pat;
	if (!P || m.h.patKey !== m.vals.slice(0, 8).join(',')) { P = m.h.pat = primePattern(m.vals); m.h.patKey = m.vals.slice(0, 8).join(','); }
	var n = P.n, cur = Math.round(m.d[64] || 0), cw = w / n, lh = h / 4, cols = [c, COL_B, [0.7, 0.6, 1, 1], [0.5, 0.95, 0.7, 1]];
	box(g, x + cur * cw, y, cw, h, [1, 1, 1], 0.1 + 0.15 * (m.h.hitsf || 0));
	for (var l = 0; l < 4; l++) for (var i = 0; i < n; i++) {
		var v = P.lanes[l][i];
		var on = i === cur && v > 0;
		rrect(g, x + i * cw + 0.8, y + l * lh + 1, cw - 1.6, lh - 2, 1.5);
		var col = cols[l];
		g.set_source_rgba(col[0], col[1], col[2], v === 0 ? 0.07 : (v === 2 ? 0.95 : 0.45) + (on ? 0.3 : 0));
		g.fill();
	}
};
DISPLAYS.prime.poll = function (m) { flashOn(m, 'hits', m.d[66]); };
DISPLAYS.prime.title = function (m) {
	var P = m.h.pat || primePattern(m.vals);
	return 'PRIME ' + (m.i + 1) + '  ' + PRIME_BANKS[P.bank] + ' #' + (P.idx + 1) + '  ' + P.n + ' STEPS';
};

// ---- TERRAIN: the height map for each drum with the fill line cutting it
DISPLAYS.terrain = function (g, m, x, y, w, h, c) {
	var T = terrainPattern(m.vals), cur = Math.round(m.d[64] || 0), cw = w / 16, lh = h / 3, euc = m.vals[0] > 0.5;
	var cols = [c, COL_B, [0.55, 0.85, 1, 1]];
	for (var l = 0; l < 3; l++) {
		var ly = y + l * lh, fill = m.vals[4 + l], fl = m.h['l' + l + 'f'] || 0, kk = Math.round(fill * 16);
		for (var i = 0; i < 16; i++) {
			var hv = euc ? (((i * kk) % 16) < kk ? 1 : 0) : T.lanes[l][i] / 15;
			var hit = euc ? hv > 0 : (hv > 1 - fill && hv > 0.04);
			box(g, x + i * cw + 1, ly + lh - 1, cw - 2, -(lh - 3) * Math.max(hv, 0.04), cols[l], hit ? (i === cur ? 1 : 0.7) : 0.18);
		}
		if (!euc) box(g, x, ly + lh - 1 - (lh - 3) * (1 - fill), w, 1, [1, 1, 1], 0.5);
		if (fl > 0.05) box(g, x + cur * cw, ly, cw, lh, [1, 1, 1], 0.25 * fl);
	}
	box(g, x + cur * cw + cw / 2, y, 1, h, [1, 1, 1], 0.3);
};
DISPLAYS.terrain.poll = function (m) { for (var l = 0; l < 3; l++) flashOn(m, 'l' + l, m.d[65 + l]); };
DISPLAYS.terrain.title = function (m) { return 'TERRAIN ' + (m.i + 1) + '  ' + (m.vals[0] > 0.5 ? 'EUCLID' : fmtVal(m.type.knobs[1], m.vals[1]) + '  Y ' + Math.round(m.vals[2] * 100) + '%'); };

// ---- TUMBLER: the three counter bits running and the melody they spell
DISPLAYS.tumbler = function (g, m, x, y, w, h, c) {
	var d = m.d, cnt = d[64] || 0, dv = [d[68] || 1, d[69] || 3, d[70] || 5], bw = w * 0.5, cw = bw / 16, i, k;
	for (k = 0; k < 3; k++) {
		for (i = 0; i < 16; i++) {
			var cc = cnt - 15 + i, bit = cc >= 0 ? Math.floor(cc / dv[k]) % 2 : 0;
			box(g, x + i * cw + 0.5, y + k * (h / 3) + 2, cw - 1, h / 3 - 5, k === 0 ? c : (k === 1 ? COL_B : [0.7, 0.6, 1, 1]), bit ? (i === 15 ? 1 : 0.55) : 0.07);
		}
		small(g, 'ABC'.charAt(k), x - 1, y + k * (h / 3) + 9, [1, 1, 1, 0.5], 'r', 6);
	}
	var hs = hist(m, 'deg', 32), gs = hist(m, 'gt', 32), rx = x + bw + 8, rw = w - bw - 8, sw = rw / 32;
	for (i = 0; i < 32; i++) if (gs[i]) box(g, rx + i * sw, y + h - 3 - hs[i] / 7 * (h - 8), sw + 0.3, 3, c, 0.3 + 0.7 * i / 32);
	if (d[66] > 0.5) dot(g, rx + rw, y + h - 3 - (d[65] || 0) / 7 * (h - 8) + 1.5, 2.2, c, 1);
};
DISPLAYS.tumbler.poll = function (m) { histPush(m, 'deg', m.d[65] || 0, 32); histPush(m, 'gt', m.d[66] > 0.5 ? 1 : 0, 32); };
DISPLAYS.tumbler.title = function (m) { return 'TUMBLER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + ' ' + fmtVal(m.type.knobs[4], m.vals[4]) + (m.d[66] > 0.5 ? '  ' + noteName(60 + (m.d[67] || 0) * 12) : ''); };

// ---- WEAVE: two arpeggio lines climbing the chord ladder
DISPLAYS.weave = function (g, m, x, y, w, h, c) {
	var d = m.d, cols = [c, COL_B], i;
	for (var v = 0; v < 2; v++) {
		var L = Math.max(1, d[68 + v] || 3), a = hist(m, 'ix' + v, 48), gt = hist(m, 'g' + v, 48), sw = w / 48, p = [];
		for (i = 0; i < 48; i++) {
			var py = y + h - 3 - (a[i] / Math.max(1, L - 1)) * (h - 6) + v * 2;
			p.push(x + i * sw + sw / 2, py);
			if (gt[i]) dot(g, x + i * sw + sw / 2, py, 1.6, cols[v], 0.35 + 0.65 * i / 48);
		}
		faint(g, p, cols[v], 1, 0.35);
		if (d[66 + v] > 0.5) dot(g, x + w - sw / 2, p[p.length - 1], 2.8, cols[v], 1);
	}
};
DISPLAYS.weave.poll = function (m) {
	for (var v = 0; v < 2; v++) { histPush(m, 'ix' + v, m.d[64 + v] || 0, 48); histPush(m, 'g' + v, m.d[66 + v] > 0.5 ? 1 : 0, 48); }
};
DISPLAYS.weave.title = function (m) { return 'WEAVE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[2], m.vals[2]) + '  ' + fmtVal(m.type.knobs[3], m.vals[3]) + ' / ' + fmtVal(m.type.knobs[4], m.vals[4]); };

// ---- GRAINS: the recent past as a strip, grains as glowing seeds in it
DISPLAYS.grains = function (g, m, x, y, w, h, c) {
	var d = m.d, frz = m.vals[6] > 0.5, i;
	faint(g, scopePts(d, x, y + h * 0.15, w, h * 0.7, 1.2), c, 1, 0.2);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	box(g, x + w - 1, y, 1, h, [1, 1, 1], 0.4);
	for (i = 0; i < 8; i++) {
		var a = d[88 + i] || 0;
		if (a < 0.02) continue;
		var back = clamp01((d[80 + i] || 0) * 1.3), px = x + w - back * w, py = y + 4 + (d[96 + i] || 0.5) * (h - 8);
		g.ellipse(px - 6 * a, py - 6 * a, 12 * a, 12 * a);
		g.set_source_rgba(c[0], c[1], c[2], 0.18 * a);
		g.fill();
		dot(g, px, py, 1 + 2 * a, c, 0.4 + 0.6 * a);
	}
	small(g, Math.round(d[64] || 0) + ' GRAINS', x + w - 3, y + h - 1, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.grains.title = function (m) { return 'GRAINS ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + (m.vals[6] > 0.5 ? '  FROZEN' : ''); };

// ---- GLACIER: the take as a sheet of ice, the head crawling, grains melting off it
DISPLAYS.glacier = function (g, m, x, y, w, h, c) {
	var d = m.d, rec = d[64] || 0, hd = d[65] || 0, wn = d[67] || 0.1, i;
	rrect(g, x, y + h * 0.3, w, h * 0.4, 3);
	lin(g, 0, y + h * 0.3, 0, y + h * 0.7, [[0, [0.75, 0.9, 1, 0.22]], [1, [0.4, 0.6, 0.85, 0.08]]]);
	g.fill();
	for (i = 0; i < 24; i++) box(g, x + (hshJS(i, 3) * w), y + h * 0.3 + hshJS(i, 7) * h * 0.4, 1, 2 + hshJS(i, 9) * 6, [1, 1, 1], 0.15);
	if (rec > 0) { box(g, x, y + h * 0.3, w * rec, h * 0.4, [1, 0.35, 0.3], 0.35); small(g, 'GRABBING', x + 2, y + 8, [1, 0.5, 0.4, 0.9], 'l', 6.5); }
	for (i = 0; i < 4; i++) {
		var a = d[84 + i] || 0, gx = x + clamp01(d[80 + i] || 0) * w;
		g.ellipse(gx - w * wn / 2, y + h * 0.5 - 8 * a - 2, w * wn, 16 * a + 4);
		g.set_source_rgba(c[0], c[1], c[2], 0.12 + 0.3 * a);
		g.fill();
	}
	box(g, x + hd * w, y + 2, 1.5, h - 4, [1, 1, 1], 0.9);
	meterV(g, x + w - 3, y, h, (d[68] || 0) * 1.5, c);
	small(g, (d[66] || 0).toFixed(1) + 's', x + w - 6, y + h - 1, [1, 1, 1, 0.5], 'r', 6);
};
DISPLAYS.glacier.title = function (m) { return 'GLACIER  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  REGRAB ' + fmtVal(m.type.knobs[3], m.vals[3]); };

// ---- LATTICE: the 4x4 matrix, each cross point sized by its gain and lit by its signal
DISPLAYS.lattice = function (g, m, x, y, w, h, c) {
	var d = m.d, gx = x + 14, cw = (w - 24) / 4, ch = (h - 8) / 4, r = Math.min(cw, ch) * 0.46, i, o;
	for (i = 0; i < 4; i++) box(g, gx + i * cw + 4, y + h - 3, cw - 8, 2, c, 0.2 + 0.8 * clamp01((d[68 + i] || 0) * 2));
	for (o = 0; o < 4; o++) {
		box(g, x + 2, y + o * ch + 2, 3, ch - 4, COL_B, 0.2 + 0.8 * clamp01((d[64 + o] || 0) * 2));
		for (i = 0; i < 4; i++) {
			var gn = m.vals[o * 4 + i] * 2 - 1, cx = gx + i * cw + cw / 2, cy = y + o * ch + ch / 2, a = Math.abs(gn);
			var lv = clamp01((d[68 + i] || 0) * 2) * a, col = gn >= 0 ? c : [1, 0.4, 0.35, 1];
			box(g, gx + i * cw + 2, cy - 0.5, cw - 4, 1, [1, 1, 1], 0.06);
			g.ellipse(cx - r * a, cy - r * a, r * 2 * a, r * 2 * a);
			g.set_source_rgba(col[0], col[1], col[2], 0.15 + 0.75 * lv);
			g.fill();
		}
	}
};
DISPLAYS.lattice.title = function (m) { return 'LATTICE  LOOP ' + fmtVal(m.type.knobs[16], m.vals[16]); };

// ---- CIPHER: the twelve bands as a glowing spectrum
DISPLAYS.cipher = function (g, m, x, y, w, h, c) {
	var d = m.d, frz = d[64] > 0.5, bw = w / 12, pk = hist(m, 'pk', 12);
	if (frz) { rrect(g, x, y, w, h, 3); g.set_source_rgba(0.6, 0.85, 1, 0.08); g.fill(); }
	for (var k = 0; k < 12; k++) {
		var v = clamp01(Math.sqrt((d[80 + k] || 0) * 8));
		pk[k] = Math.max(pk[k] * 0.96, v);
		var segs = 12;
		for (var s2 = 0; s2 < segs; s2++) {
			var on = v * segs > s2;
			box(g, x + k * bw + 1, y + h - (s2 + 1) * (h / segs) + 1, bw - 2, h / segs - 1.5, k >= 8 ? COL_B : c, on ? 0.9 : 0.08);
		}
		box(g, x + k * bw + 1, y + h - pk[k] * h, bw - 2, 1.5, [1, 1, 1], 0.8);
	}
};
DISPLAYS.cipher.title = function (m) { return 'CIPHER  ' + fmtVal(m.type.knobs[5], m.vals[5]) + '  SHIFT ' + fmtVal(m.type.knobs[0], m.vals[0]) + (m.d[64] > 0.5 ? '  FROZEN' : ''); };

// ================================================================ batch 6: files and recording
function fileOf(m, f) { var k = fileIndex(m, f || 0); return k >= 0 ? fileInfo[k] : null; }
function noFile(g, x, y, w, h, c, msg) {
	g.set_source_rgba(c[0], c[1], c[2], 0.25 + 0.15 * Math.sin(frame * 0.08));
	g.set_line_width(1);
	g.rectangle(x + 3.5, y + 3.5, w - 7, h - 7);
	g.stroke();
	small(g, msg || 'CLICK HERE OR DROP AN AUDIO FILE', x + w / 2, y + h / 2 + 3, [c[0], c[1], c[2], 0.8], 'c', 7);
}
// waveform overview (mirrored peaks), the part before the playhead brighter
function waveStrip(g, pk, x, y, w, h, c, play, lo, hi) {
	var n = pk.length, mid = y + h / 2;
	if (!n) return;
	lo = lo || 0; hi = hi === undefined ? 1 : hi;
	var bw = w / n;
	for (var i = 0; i < n; i++) {
		var u = i / n, v = Math.min(1, pk[i] * 1.6) * (h / 2 - 1);
		var inR = u >= lo && u <= hi;
		var a = inR ? (u <= play ? 0.95 : 0.55) : 0.15;
		box(g, x + i * bw, mid - v, Math.max(1, bw - 0.2), Math.max(1, v * 2), c, a);
	}
	var px = x + w * clamp01(play);
	g.set_source_rgba(1, 1, 1, 0.9);
	g.rectangle(px, y, 1.5, h);
	g.fill();
	dot(g, px + 0.7, mid, 1.6, c, 0.9);
}
DISPLAYS.sampler = function (g, m, x, y, w, h, c) {
	var d = m.d, inf = fileOf(m);
	if (!inf || !inf.peaks.length) { noFile(g, x, y, w, h, c, inf && inf.state !== 'ready' ? 'LOADING ' + inf.name.toUpperCase() : null); return; }
	var mode = knobi(m, 'mode', 3), lo = knobv(m, 'start'), hi = Math.max(lo + 0.01, knobv(m, 'end'));
	waveStrip(g, inf.peaks, x, y, w - 12, h - 10, c, d[65] || 0, lo, hi);
	if (mode === 1) {
		var ns = Math.round(knobv(m, 'slices') * 31) + 1, cur = Math.round(d[67] || 0);
		for (var i = 0; i <= ns; i++) {
			var sx = x + (w - 12) * (lo + (hi - lo) * i / ns);
			g.set_source_rgba(1, 1, 1, i === cur || i === cur + 1 ? 0.7 : 0.18);
			g.rectangle(sx, y, 1, h - 10);
			g.fill();
		}
		var s0 = x + (w - 12) * (lo + (hi - lo) * cur / ns);
		box(g, s0, y, (w - 12) * (hi - lo) / ns, h - 10, c, 0.12 * (d[66] || 0) + 0.04);
	}
	var ev = clamp01(d[66] || 0);
	box(g, x + w - 8, y, 6, h - 10, [1, 1, 1], 0.07);
	box(g, x + w - 8, y + (h - 10) * (1 - ev), 6, (h - 10) * ev, c, 1);
	small(g, (d[68] || 0).toFixed(1) + 's  ' + Math.round(inf.sr / 100) / 10 + 'k' + (inf.ch > 1 ? ' ST' : ' MONO') + (inf.bpm ? '  ' + inf.bpm.toFixed(1) + ' BPM' : ''), x, y + h, [1, 1, 1, 0.55], 'l', 6.5);
};
DISPLAYS.sampler.title = function (m) {
	var inf = fileOf(m);
	return 'SAMPLER ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + (inf ? inf.name : 'NO FILE');
};
// CDJ DECKS draws its own three screens (ui/cdj.js)
DISPLAYS.cdj = function (g, m, c) { cdjDisplay(g, m, c); };
DISPLAYS.cdj.full = true;
DISPLAYS.tape = function (g, m, x, y, w, h, c) {
	var d = m.d, inf = fileOf(m), pos = d[65] || 0, rec = d[66] > 0.5, dub = d[67] > 0.5;
	var rmax = Math.min(h / 2 - 3, 24), hub = rmax * 0.32, cy = y + h / 2 - 3;
	var r1 = hub + (rmax - hub) * Math.sqrt(1 - pos * 0.85), r2 = hub + (rmax - hub) * Math.sqrt(0.15 + pos * 0.85);
	var c1 = x + rmax + 2, c2 = x + rmax * 3 + 12, ang = m.h.ang || 0;
	drawReel(g, c1, cy, r1, hub, ang, c, 1);
	drawReel(g, c2, cy, r2, hub, ang * r1 / r2, c, 1);
	g.ellipse(x + rmax * 2 + 3, y + h - 12, 8, 8);
	g.set_source_rgba(1, 0.2, 0.15, rec || dub ? 0.6 + 0.4 * Math.sin(frame * 0.3) : 0.12);
	g.fill();
	small(g, rec ? 'REC' : (dub ? 'DUB' : 'PLAY'), x + rmax * 2 + 15, y + h - 5, rec || dub ? [1, 0.4, 0.35, 1] : [1, 1, 1, 0.6], 'l', 7);
	var wx = x + rmax * 4 + 22, ww = w - rmax * 4 - 24;
	var pk = (m.h.live && m.h.live.length) ? m.h.live : (inf ? inf.peaks : []);
	if (pk.length) waveStrip(g, pk, wx, y + 4, ww, h - 18, rec || dub ? [1, 0.45, 0.4, 1] : c, pos);
	else small(g, 'RECORD INTO IT, OR CLICK / DROP A FILE', wx + ww / 2, y + h / 2, [c[0], c[1], c[2], 0.7], 'c', 6.5);
	small(g, (d[68] || 0).toFixed(1) + 's  ' + (inf ? inf.name.substr(0, 26).toUpperCase() : 'EMPTY TAPE'), wx, y + h, [1, 1, 1, 0.55], 'l', 6.5);
};
DISPLAYS.tape.poll = function (m) {
	var d = m.d;
	m.h.ang = (m.h.ang || 0) + 0.15;
	// while recording, redraw the tape's own waveform about twice a second
	if ((d[66] > 0.5 || d[67] > 0.5) && frame % 15 === 0) {
		var k = fileIndex(m, 0), b = fileBufs[k];
		if (b) {
			var n = b.framecount(), pk = [], bins = 200, win = 96;
			var span = Math.max(1, Math.min(n, (d[68] || 0) > 0 ? n : n));
			for (var i = 0; i < bins; i++) {
				var a = b.peek(1, Math.floor(i * span / bins), win), mx = 0;
				if (typeof a === 'number') a = [a];
				for (var j = 0; j < a.length; j++) mx = Math.max(mx, Math.abs(a[j]));
				pk.push(mx);
			}
			m.h.live = pk;
		}
	}
};
DISPLAYS.tape.title = function (m) { return 'TAPE  ' + fmtVal(m.type.knobs[0], m.vals[0]) + '  ' + fmtVal(m.type.knobs[1], m.vals[1]) + '  x' + (m.vals[2] * 4 - 2).toFixed(2); };
DISPLAYS.spools = function (g, m, x, y, w, h, c) {
	var d = m.d, rh = h / 6;
	for (var k = 0; k < 6; k++) {
		var yy = y + k * rh, on = m.vals[12 + k] > 0.01, has = (d[64 + k] || 0) > 0.01, rec = d[76 + k] > 0.5;
		box(g, x, yy + 1, w - 70, rh - 2, [1, 1, 1], 0.04);
		if (has) {
			// the take as tape: stripes that slide with the loop's playhead
			var ph = d[70 + k] || 0, n = 40;
			for (var i = 0; i < n; i++) {
				var u = (i / n + ph) % 1, v = 0.4 + 0.6 * Math.abs(Math.sin((u * 7 + k) * 3.1));
				box(g, x + (w - 70) * i / n, yy + rh / 2 - v * (rh / 2 - 2), (w - 70) / n - 1, v * (rh - 4), rec ? [1, 0.45, 0.4] : COL_B, on ? 0.75 : 0.2);
			}
			g.set_source_rgba(1, 1, 1, 0.9);
			g.rectangle(x + (w - 70) * ph, yy + 1, 1.5, rh - 2);
			g.fill();
		} else small(g, on ? 'waiting for the bar...' : 'off', x + 4, yy + rh / 2 + 3, [1, 1, 1, 0.3], 'l', 6);
		small(g, (k + 1) + '  ' + m.type.knobs[k].fmt[1][Math.round(m.vals[k] * 9)] + 'b  x' + m.type.knobs[6 + k].fmt[1][Math.round(m.vals[6 + k] * 4)], x + w - 4, yy + rh / 2 + 3, rec ? [1, 0.5, 0.45, 1] : [1, 1, 1, 0.65], 'r', 6.5);
	}
};
DISPLAYS.spools.title = function (m) { return 'SPOOLS  REFRESH ' + Math.round(m.vals[18] * 100) + '%  DEGRADE ' + Math.round(m.vals[19] * 100) + '%'; };
DISPLAYS.scribe = function (g, m, x, y, w, h, c) {
	var d = m.d, i, p = [];
	// grid
	g.set_source_rgba(c[0], c[1], c[2], 0.08);
	for (i = 1; i < 4; i++) { g.rectangle(x + w * i / 4, y, 1, h); g.rectangle(x, y + h * i / 4, w, 1); }
	g.fill();
	function P(gx, gy) { return [x + (gx + 1) / 2 * w, y + (1 - gy) / 2 * h]; }
	if (m.live && m.live.length > 1) {
		for (i = 0; i < m.live.length; i++) { var q = P(m.live[i][0], m.live[i][1]); p.push(q[0], q[1]); }
		glow(g, p, [1, 1, 1, 1], 1.4, 1);
		return;
	}
	if (m.g) {
		for (i = 0; i < m.g.x.length; i += 2) { var q2 = P(m.g.x[i], m.g.y[i]); p.push(q2[0], q2[1]); }
		faint(g, p, c, 1, 0.35);
		// a bright trail behind the playhead
		var ph = d[64] || 0, n = m.g.x.length, tr = [];
		for (i = 24; i >= 0; i--) {
			var j = Math.floor(((ph * n - i * 2) % n + n) % n), q3 = P(m.g.x[j], m.g.y[j]);
			tr.push(q3[0], q3[1]);
		}
		glow(g, tr, c, 1.6, 1);
	}
	var hd = P(d[65] || 0, d[66] || 0);
	dot(g, hd[0], hd[1], d[67] > 0.5 ? 3.4 : 2.2, d[67] > 0.5 ? [1, 1, 1, 1] : c, 1);
	small(g, 'DRAW HERE', x + w - 2, y + h - 2, [1, 1, 1, 0.3], 'r', 6);
};
DISPLAYS.scribe.title = function (m) { var d = m.d; return 'SCRIBE ' + (m.i + 1) + '  ' + fmtVal(m.type.knobs[0], m.vals[0]) + (d[67] > 0.5 ? '  ' + noteName(60 + (d[68] || 0) * 12) : ''); };

// ------------------------------------------------------------ step patterns
// PRIME and TERRAIN patterns are worked out here from the knobs and written to
// hidden params (CAT.PAT_AT + step), so gen~ plays exactly what the screen
// shows. Shared with the Node tests. ES5 only.

function imul32(a, b) {
	var ah = (a >>> 16) & 0xffff, al = a & 0xffff, bh = (b >>> 16) & 0xffff, bl = b & 0xffff;
	return ((al * bl) + (((ah * bl + al * bh) << 16) >>> 0)) | 0;
}
function primeHash(a, b) {
	var x = imul32(a * 374761393 + b * 668265263, 1274126177);
	x ^= x >>> 13;
	x = imul32(x, 1103515245);
	return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
var PRIME_BANKS = ['EUCLID', 'NUMERIC', 'TIMELINE', 'BREAK'];
var PRIME_LENS = [8, 12, 16, 24, 32];
var PRIME_TL = ['X..x..x...x.x...', 'X..x...x..x.x...', 'X..x..x...x..x..', 'X..x..x.X..x..x.', 'X.xx.xx.X.xx.xx.',
	'X..x..x...x...x.', 'X...x.x...x.x...', 'X..x..x...xx....', 'X.x.x..x.x.x..x.', 'X...x..x..x.x...'];
var PRIME_BR = ['....X..x.x..X...', '..x.X....x..X.x.', '....X.x...x.X..x', 'x...X..x..x.X...', '....X...x.x.X.x.',
	'..x.X..x...xX...', '.x..X....x..X..x', '....X.xx..x.X...'];
var PRIME_COUNT = [14, 15, 10, 8];
function primeFit(str, n) { var o = []; for (var i = 0; i < n; i++) { var ch = str.charAt(i % str.length); o.push(ch === 'X' ? 2 : (ch === 'x' ? 1 : 0)); } return o; }
function primeBase(bank, idx, n) {
	var o = [], i;
	if (bank === 0) {
		var k = 2 + idx % Math.max(1, n - 2), first = true;
		for (i = 0; i < n; i++) { var v = ((i * k) % n) < k ? 1 : 0; if (v && first) { v = 2; first = false; } o.push(v); }
		return o;
	}
	if (bank === 1) {
		var P = [3, 5, 7, 11, 13], D = [0.25, 0.4, 0.55], pr = P[idx % 5], dd = D[Math.floor(idx / 5) % 3];
		for (i = 0; i < n; i++) o.push(((i * pr) % n) < dd * n ? (i % 4 === 0 ? 2 : 1) : 0);
		return o;
	}
	if (bank === 2) return primeFit(PRIME_TL[idx % PRIME_TL.length], n);
	return primeFit(PRIME_BR[idx % PRIME_BR.length], n);
}
function primeDensity(p, f, salt) {
	var o = [];
	for (var s = 0; s < p.length; s++) {
		var v = p[s];
		if (f < 0.5) o.push(v === 2 || (v && primeHash(s, salt) < f * 2) ? v : 0);
		else o.push(v || (primeHash(s, salt + 7) < (f - 0.5) * 0.7 ? 1 : 0));
	}
	return o;
}
function primeChannel(ch, bank, idx, n, f) {
	var b = primeBase(bank, idx, n), o = [], i;
	if (ch === 0) return primeDensity(b, f, 11);
	if (ch === 1) { var r = Math.round(f * (n - 1)); for (i = 0; i < n; i++) o.push(b[((i - r) % n + n) % n]); return o; }
	if (ch === 2) return primeDensity(primeBase(bank, idx + 1 + Math.round(f * 3), n), 0.5 + f * 0.25, 23);
	for (i = 0; i < n; i++) o.push(b[i] ? 0 : (i % 2 ? 1 : 0));
	return primeDensity(o, f, 37);
}
// vals: the module's knob values. Returns 4 lanes and the step codes.
function primePattern(vals) {
	var bank = Math.round(vals[0] * 3), n = PRIME_LENS[Math.round(vals[2] * 4)];
	var idx = Math.floor(vals[1] * 0.999 * PRIME_COUNT[bank]);
	var lanes = [], codes = [], ch, i;
	for (ch = 0; ch < 4; ch++) lanes.push(primeChannel(ch, bank, idx, n, vals[3 + ch]));
	for (i = 0; i < 32; i++) {
		var c = 0;
		if (i < n) for (ch = 0; ch < 4; ch++) c += lanes[ch][i] * Math.pow(3, ch);
		codes.push(c / 81);
	}
	return { lanes: lanes, codes: codes, n: n, idx: idx, bank: bank };
}

function terrA(hits, ghost) {
	var o = [], i;
	for (i = 0; i < 16; i++) o.push(0);
	for (i = 0; i < hits.length; i++) o[hits[i][0]] = hits[i][1];
	if (ghost) for (i = 0; i < 16; i++) o[i] = Math.max(o[i], i % 2 ? ghost[0] : ghost[1]);
	return o;
}
var TERRAIN_ARCH = [
	[terrA([[0, 1], [4, 0.95], [8, 1], [12, 0.95], [14, 0.25], [7, 0.15]]), terrA([[4, 0.9], [12, 1], [15, 0.2], [10, 0.12]]), terrA([[2, 1], [6, 1], [10, 1], [14, 1]], [0.3, 0.12])],
	[terrA([[0, 1], [4, 0.9], [8, 1], [12, 0.9], [3, 0.35], [11, 0.3], [15, 0.2]]), terrA([[4, 0.7], [12, 0.85], [7, 0.25], [13, 0.2]]), terrA([[2, 0.95], [6, 0.95], [10, 0.95], [14, 0.95]], [0.55, 0.35])],
	[terrA([[0, 1], [6, 0.8], [10, 0.9], [3, 0.3], [13, 0.25]]), terrA([[4, 1], [12, 1], [9, 0.3], [15, 0.35], [7, 0.15]]), terrA([[0, 0.8], [4, 0.6], [8, 0.8], [12, 0.6]], [0.45, 0.3])],
	[terrA([[0, 1], [10, 0.95], [2, 0.35], [13, 0.3], [7, 0.2]]), terrA([[4, 1], [12, 1], [7, 0.3], [9, 0.35], [14, 0.25], [15, 0.2]]), terrA([[0, 0.9], [2, 0.7], [4, 0.9], [6, 0.7], [8, 0.9], [10, 0.7], [12, 0.9], [14, 0.7]], [0.35, 0])],
	[terrA([[0, 1], [11, 0.75], [3, 0.3], [14, 0.25]]), terrA([[8, 1], [15, 0.2], [6, 0.15]]), terrA([[0, 0.8], [4, 0.7], [8, 0.8], [12, 0.7]], [0.25, 0.4])]
];
function terrainPattern(vals) {
	var a = TERRAIN_ARCH[Math.round(vals[1] * 4)], y = vals[2], lanes = [[], [], []], codes = [], i, l;
	for (i = 0; i < 16; i++) {
		var c = 0;
		for (l = 0; l < 3; l++) {
			var h = a[l][i], tx = Math.sin((i + 1) * (l + 3) * 12.9898) * 43758.5453;
			tx = ((tx % 1) + 1) % 1;
			if (h < 0.5) h = h + y * 0.42 * tx * tx;
			h = Math.max(0, Math.min(1, h));
			var q = Math.round(h * 15);
			lanes[l].push(q);
			c += q * Math.pow(16, l);
		}
		codes.push(c / 4096);
	}
	return { lanes: lanes, codes: codes };
}
var PATTERNS = {
	prime: function (vals) { return primePattern(vals).codes; },
	terrain: function (vals) { return terrainPattern(vals).codes; }
};
if (typeof module !== 'undefined') module.exports = { PATTERNS: PATTERNS, primePattern: primePattern, terrainPattern: terrainPattern };

// ------------------------------------------------------------ files and gestures
// SAMPLER, CDJ DECKS and TAPE play buffer~ ---pmf<k> (CAT.files lists which
// instance owns which k). Click a module's screen (a CDJ half for that deck)
// to pick a file, or drop a file on the rack window or on the device: it goes
// to the file module you last pointed at. Once buffer~ has read it, the window
// writes the file's sample rate, and after a short analysis its BPM and first
// beat, into hidden params at CAT.FILE_AT, and draws its waveform.
// SCRIBE: drag on its screen to draw a gesture; it is resampled to CAT.SCR_N
// points of x and y in the control buffer.
var fileBufs = [];        // Buffer objects, index k
var files = {};           // k -> path
var fileInfo = {};        // k -> {name, n, sr, ch, peaks[], bpm, beat, state}
var pendingFile = -1, fileTarget = -1;

function fileIndex(m, f) {
	for (var j = 0; j < CAT.files.length; j++) {
		var e = CAT.files[j];
		if (e[0] === m.type.id && e[1] === m.i && e[2] === f) return e[3];
	}
	return -1;
}
function fileOwner(k) {
	for (var j = 0; j < CAT.files.length; j++) {
		var e = CAT.files[j];
		if (e[3] === k) {
			for (var q = 0; q < mods.length; q++) if (mods[q].type.id === e[0] && mods[q].i === e[1]) return { m: mods[q], f: e[2] };
		}
	}
	return null;
}
function baseName(p) {
	p = String(p);
	var i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'), p.lastIndexOf(':'));
	return i >= 0 ? p.substr(i + 1) : p;
}
function loadWaitingFiles() {
	for (var k in files) if (fileInfo[k] && fileInfo[k].state === 'waiting') loadFile(+k, files[k]);
}
// which file of module m a click at local x picks (CDJ: left half deck A, right half deck B)
function fileAt(m, lx) {
	if (!m.type.files) return -1;
	if (m.type.files > 1) return fileIndex(m, lx < m.type.w / 2 ? 0 : 1);
	return fileIndex(m, 0);
}
function askFile(k) {
	if (k < 0) return;
	pendingFile = k;
	fileTarget = k;
	outlet(0, 'askfile');
}
function filechosen(path) {
	if (pendingFile >= 0 && path) loadFile(pendingFile, path);
	pendingFile = -1;
}
function filedropped(path) {
	var k = fileTarget;
	if (k < 0 || !fileOwner(k)) {
		k = -1;
		for (var q = 0; q < mods.length && k < 0; q++) if (mods[q].type.files) k = fileIndex(mods[q], 0);
	}
	if (k < 0) { say('Add a SAMPLER, CDJ or TAPE to drop files on'); return; }
	loadFile(k, path);
}
function loadFile(k, path) {
	files[k] = String(path);
	fileInfo[k] = { name: baseName(path), n: 0, sr: 0, ch: 0, peaks: [], bpm: 0, beat: 0, state: 'waiting' };
	// a set restores the rack before the buffers are bound: set_buffers loads it then
	if (!fileBufs[k]) return;
	fileInfo[k].state = 'loading';
	fileBufs[k].send('replace', String(path));
	say('Loading ' + baseName(path));
	changed();
}
function fileParam(k, j, v) {
	var o = fileOwner(k);
	if (!o) return;
	var idx = CAT.FILE_AT + o.f * 3 + j;
	o.m.vals[idx] = v;
	writeParam(o.m, idx);
}
// buffer~ k finished reading: measure it, draw the overview, start the analysis
function fileready(k) {
	var b = fileBufs[k];
	if (!b) return;
	// only a file this window asked for (a resize for a CDJ recording is not a new file)
	if (!fileInfo[k] || (fileInfo[k].state !== 'loading' && fileInfo[k].state !== 'waiting')) return;
	var n = b.framecount(), ms = b.length(), ch = b.channelcount();
	var inf = fileInfo[k] || { name: files[k] ? baseName(files[k]) : 'TAKE' };
	inf.n = n; inf.ch = ch; inf.sr = ms > 0 ? n / (ms / 1000) : 44100;
	inf.peaks = []; inf.bpm = 0; inf.beat = 0; inf.state = 'analysing';
	fileInfo[k] = inf;
	fileParam(k, 0, inf.sr / 100000);
	var own = fileOwner(k);
	if (own && own.m.L.cdj) cdjFileLoaded(own.m, own.f, k);
	fileOverview(k);
	if (n < inf.sr * 2) { inf.state = 'ready'; fileParam(k, 1, 0); changed(); return; }
	anaStart(k);
	changed();
}
// 400 bins of peak level, from short reads (cheap even for long tracks)
function fileOverview(k) {
	var b = fileBufs[k], inf = fileInfo[k], n = inf.n, bins = 400, win = 192;
	var pk = [];
	for (var i = 0; i < bins; i++) {
		var at = Math.floor(i * n / bins), cnt = Math.min(win, n - at), mx = 0;
		if (cnt > 0) {
			var a = b.peek(1, at, cnt);
			if (typeof a === 'number') a = [a];
			for (var j = 0; j < a.length; j++) { var v = Math.abs(a[j]); if (v > mx) mx = v; }
		}
		pk.push(mx);
	}
	inf.peaks = pk;
}
// BPM and beatgrid: energy envelope (one value a hop), onsets, autocorrelation
// over 70-180 BPM, then the beat phase with the strongest onsets. Runs in steps
// on a Task so the window stays responsive; the first 3 minutes are enough.
var ana = null, anaQueue = [];
var anaTask = new Task(function () { anaStep(); }, this);
// one file at a time: later ones wait in the queue
function anaStart(k) {
	if (ana && ana.k !== k) { if (anaQueue.indexOf(k) < 0) anaQueue.push(k); return; }
	anaBegin(k);
}
function anaBegin(k) {
	var inf = fileInfo[k];
	var hop = Math.max(64, Math.round(inf.sr / 100));
	ana = { k: k, hop: hop, at: 0, end: Math.min(inf.n, Math.round(inf.sr * 180)), env: [], acc: 0, cnt: 0 };
	// CDJ decks also get a three-band waveform of the whole track (about 40 bins a second)
	var own = fileOwner(k);
	if (own && own.m.L.cdj) {
		var nb = Math.max(200, Math.min(8000, Math.round(inf.n / inf.sr * 40)));
		ana.bands = { n: nb, lo: [], mi: [], hi: [], per: inf.n / nb, i: 0, l1: 0, l2: 0, a: 0, b: 0, c: 0, cnt: 0,
			k1: 1 - Math.exp(-2 * Math.PI * 200 / inf.sr), k2: 1 - Math.exp(-2 * Math.PI * 2500 / inf.sr) };
		ana.bpmEnd = ana.end;
		ana.end = inf.n;
	}
	anaTask.cancel();
	anaTask.interval = 15;
	anaTask.repeat();
}
function anaStep() {
	if (!ana) { anaTask.cancel(); return; }
	var b = fileBufs[ana.k];
	if (!b) { ana = null; anaTask.cancel(); return; }
	var B = ana.bands, be = ana.bpmEnd || ana.end;
	for (var c = 0; c < 4 && ana.at < ana.end; c++) {
		var cnt = Math.min(16384, ana.end - ana.at);
		var a = b.peek(1, ana.at, cnt);
		if (typeof a === 'number') a = [a];
		var lim = Math.max(0, Math.min(a.length, be - ana.at));
		for (var j = 0; j < lim; j++) {
			ana.acc += a[j] * a[j];
			if (++ana.cnt >= ana.hop) { ana.env.push(Math.sqrt(ana.acc / ana.cnt)); ana.acc = 0; ana.cnt = 0; }
		}
		if (B) {
			var l1 = B.l1, l2 = B.l2, k1 = B.k1, k2 = B.k2, pa = B.a, pb = B.b, pc = B.c, bc = B.cnt, per = B.per;
			for (j = 0; j < a.length; j++) {
				var x = a[j];
				l1 += (x - l1) * k1;
				l2 += (x - l2) * k2;
				var lo = l1 < 0 ? -l1 : l1, md = l2 - l1, hi = x - l2;
				if (md < 0) md = -md;
				if (hi < 0) hi = -hi;
				if (lo > pa) pa = lo;
				if (md > pb) pb = md;
				if (hi > pc) pc = hi;
				if (++bc >= per) { B.lo.push(pa); B.mi.push(pb); B.hi.push(pc); pa = 0; pb = 0; pc = 0; bc -= per; }
			}
			B.l1 = l1; B.l2 = l2; B.a = pa; B.b = pb; B.c = pc; B.cnt = bc;
		}
		ana.at += cnt;
	}
	if (ana.at >= ana.end) {
		anaTask.cancel();
		anaFinish();
	}
}
function anaFinish() {
	var k = ana.k, inf = fileInfo[k], env = ana.env, fps = inf.sr / ana.hop, i, L;
	if (ana.bands) {
		var B = ana.bands, mx = 1e-6;
		for (i = 0; i < B.lo.length; i++) mx = Math.max(mx, B.lo[i], B.mi[i], B.hi[i]);
		for (i = 0; i < B.lo.length; i++) { B.lo[i] = Math.min(1, B.lo[i] / mx); B.mi[i] = Math.min(1, B.mi[i] / (mx * 0.7)); B.hi[i] = Math.min(1, B.hi[i] / (mx * 0.7)); }
		B.n = B.lo.length;
		inf.bands = { n: B.n, lo: B.lo, mi: B.mi, hi: B.hi };
	}
	if (inf.take) {
		// a recorded take keeps the rack's tempo and starts on the beat
		inf.state = 'ready';
		ana = null;
		anaNext();
		changed();
		return;
	}
	var on = [];
	for (i = 0; i < env.length; i++) on.push(i ? Math.max(0, env[i] - env[i - 1]) : 0);
	var lo = Math.floor(fps * 60 / 180), hi = Math.ceil(fps * 60 / 70), best = 0, bestL = 0, sc = [];
	for (L = lo; L <= hi; L++) {
		var s = 0;
		for (i = 0; i + 2 * L < on.length; i++) s += on[i] * (on[i + L] + 0.5 * on[i + 2 * L]);
		sc[L] = s;
		if (s > best) { best = s; bestL = L; }
	}
	var bpm = 0, beat = 0;
	if (bestL > lo && bestL < hi) {
		// parabolic refinement of the peak lag
		var y0 = sc[bestL - 1], y1 = sc[bestL], y2 = sc[bestL + 1], den = y0 - 2 * y1 + y2;
		var lag = bestL + (den !== 0 ? 0.5 * (y0 - y2) / den : 0);
		bpm = 60 * fps / lag;
		while (bpm < 78) bpm *= 2;
		while (bpm > 175) bpm /= 2;
		bpm = Math.round(bpm * 10) / 10;
		var per = 60 * fps / bpm, bp = 0, bs = -1;
		for (var p = 0; p < per; p++) {
			var t = 0;
			for (var x = p; x < on.length; x += per) t += on[Math.floor(x)];
			if (t > bs) { bs = t; bp = p; }
		}
		beat = bp / fps;
	}
	inf.bpm = bpm; inf.beat = beat; inf.state = 'ready';
	fileParam(k, 1, bpm / 300);
	fileParam(k, 2, beat / 600);
	ana = null;
	say(inf.name + (bpm ? '  ' + bpm.toFixed(1) + ' BPM' : ''));
	var own = fileOwner(k);
	if (own && own.m.L.cdj) cdjDefaultCues(own.m, own.f, inf);
	changed();
	anaNext();
}
function anaNext() {
	while (anaQueue.length) {
		var nk = anaQueue.shift();
		if (fileInfo[nk] && fileInfo[nk].state === 'analysing') { anaBegin(nk); break; }
	}
}

// ---- SCRIBE gestures
function gestureBase(m) { return CAT.SCR + m.i * 2 * CAT.SCR_N; }
function writeGesture(m) {
	if (!ctlBuf || !m.g) return;
	ctlBuf.poke(1, gestureBase(m), m.g.x);
	ctlBuf.poke(1, gestureBase(m) + CAT.SCR_N, m.g.y);
}
function padRect(m) { return [14, DSP_Y + 18, m.type.w - 28, DSP_H - 22]; }
function drawStart(m, lx, ly) {
	drag = { kind: 'draw', m: m, pts: [] };
	drawAdd(lx, ly);
}
function drawAdd(lx, ly) {
	var r = padRect(drag.m);
	var gx = Math.max(-1, Math.min(1, (lx - r[0]) / r[2] * 2 - 1));
	var gy = Math.max(-1, Math.min(1, 1 - (ly - r[1]) / r[3] * 2));
	drag.pts.push([gx, gy]);
	drag.m.live = drag.pts;
}
// resample the drawn points to SCR_N evenly spaced along the drawing
function drawEnd() {
	var m = drag.m, p = drag.pts, N = CAT.SCR_N, gx = [], gy = [];
	m.live = null;
	if (p.length < 3) return;
	for (var i = 0; i < N; i++) {
		var f = i / N * (p.length - 1), a = Math.floor(f), b = Math.min(p.length - 1, a + 1), fr = f - a;
		gx.push(Math.round((p[a][0] * (1 - fr) + p[b][0] * fr) * 1000) / 1000);
		gy.push(Math.round((p[a][1] * (1 - fr) + p[b][1] * fr) * 1000) / 1000);
	}
	m.g = { x: gx, y: gy };
	writeGesture(m);
	say('Gesture recorded: it loops in time');
	changed();
}

// ---- saved with the rack (state v3): files, then gestures
function extraState() {
	var a = [], k, n = 0;
	for (k in files) n++;
	a.push(n);
	for (k in files) a.push(+k, files[k]);
	var gs = [];
	for (var q = 0; q < mods.length; q++) if (mods[q].g) gs.push(mods[q]);
	a.push(gs.length);
	for (q = 0; q < gs.length; q++) {
		a.push(gs[q].slot);
		for (var i = 0; i < CAT.SCR_N; i++) a.push(gs[q].g.x[i]);
		for (i = 0; i < CAT.SCR_N; i++) a.push(gs[q].g.y[i]);
	}
	return a.concat(cdjExtra());
}
function loadExtra(a, p) {
	var nf = a[p++], loads = [];
	for (var j = 0; j < nf; j++) { loads.push([a[p], a[p + 1]]); p += 2; }
	var ng = a[p++] || 0;
	for (j = 0; j < ng; j++) {
		var m = moduleAtSlot(a[p++]), gx = a.slice(p, p + CAT.SCR_N), gy = a.slice(p + CAT.SCR_N, p + 2 * CAT.SCR_N);
		p += 2 * CAT.SCR_N;
		if (m) { m.g = { x: gx, y: gy }; writeGesture(m); }
	}
	p = cdjLoadExtra(a, p);
	files = {};
	fileInfo = {};
	for (j = 0; j < loads.length; j++) if (loads[j][1]) { loadFile(loads[j][0], loads[j][1]); fileInfo[loads[j][0]].keep = true; }
	// a CDJ take is not kept with the set: its deck starts empty
	for (var q2 = 0; q2 < mods.length; q2++) {
		var cm = mods[q2];
		if (!cm.L.cdj) continue;
		for (var dk = 0; dk < 2; dk++) {
			if (files[fileIndex(cm, dk)]) continue;
			for (var z = 0; z < 3; z++) cm.vals[CAT.FILE_AT + dk * 3 + z] = 0;
			cm.vals[62 + dk] = 0;
		}
	}
	return p;
}

// ------------------------------------------------------------ CDJ DECKS
// The two-deck DJ module, laid out like the web CDJ Deck: a screen per deck
// (zoomed waveform round the playhead over the whole-track overview; click
// either to move the playhead there), a row of transport switches, eight hot
// cues, a loop / jump / nudge row and two rows of knobs per deck, with the
// mixer in the middle. Switches are params (a gate cable can flip them);
// momentary actions go to gen~ through command cells at CAT.CDJC (16 per
// deck: counter, code, argument, cue, 8 hot cues, loop in, takes).
// Appended to rack_ui.js by build.py. ES5 only.

var CDJ_CUECOL = ['#e8453c', '#ef7d2e', '#f2b632', '#45c46a', '#2fd0c0', '#3e8ef0', '#a46ff0', '#ff5fa2'];
var CDJ_SCR = [[8, DSP_Y, 404, DSP_H], [420, DSP_Y, 160, DSP_H], [588, DSP_Y, 404, DSP_H]];
var CDJ = { CUE: 1, SEEK: 2, HOT: 3, DELHOT: 4, LOOP: 5, IN: 6, OUT: 7, HALF: 8, DOUBLE: 9, ROLL: 10, UNROLL: 11,
	JUMP: 12, BRAKE: 13, SPIN: 14, REC: 15, NUDGE: 16, LOOPOFF: 17, RESET: 18 };

function cdjLayout(m, L) {
	var dk, i, x0, bw, b;
	L.knobs = [];
	L.cbtns = [];
	for (dk = 0; dk < 2; dk++) {
		x0 = dk ? 594 : 14;
		var kb = dk * 24;
		// row 1: LOAD, PLAY, CUE, SYNC, KEY, Q
		bw = (392 - 5 * 6) / 6;
		var row1 = ['load', 0, 'cue', 1, 2, 3], lab1 = ['LOAD', 'PLAY', 'CUE', 'SYNC', 'KEY', 'Q'];
		for (i = 0; i < 6; i++) {
			var bx = x0 + i * (bw + 6);
			if (typeof row1[i] === 'number') L.knobs[kb + row1[i]] = [bx + bw / 2, 144, 9, bw, 18, lab1[i]];
			else L.cbtns.push({ x: bx, y: 135, w: bw, h: 18, label: lab1[i], dk: dk, act: row1[i] });
		}
		// row 2: hot cues 1-8, REV, BRK, HP
		bw = (392 - 10 * 4) / 11;
		for (i = 0; i < 11; i++) {
			var x2 = x0 + i * (bw + 4);
			if (i < 8) L.cbtns.push({ x: x2, y: 159, w: bw, h: 18, label: '' + (i + 1), dk: dk, act: 'hot', n: i });
			else if (i === 8) L.knobs[kb + 4] = [x2 + bw / 2, 168, 9, bw, 18, 'REV'];
			else if (i === 9) L.cbtns.push({ x: x2, y: 159, w: bw, h: 18, label: 'BRK', dk: dk, act: 'brake' });
			else L.knobs[kb + 5] = [x2 + bw / 2, 168, 9, bw, 18, 'HP'];
		}
		// row 3: loop, jump, nudge, rec
		var row3 = [['LOOP', 'loop'], ['1/2', 'half'], ['X2', 'double'], ['IN', 'in'], ['OUT', 'out'], ['ROLL', 'roll'],
			['<<', 'back'], ['>>', 'fwd'], ['-', 'slow'], ['+', 'fast'], ['REC', 'rec']];
		for (i = 0; i < 11; i++) L.cbtns.push({ x: x0 + i * (bw + 4), y: 183, w: bw, h: 18, label: row3[i][0], dk: dk, act: row3[i][1] });
		// knobs: two rows of nine
		var r1 = [6, 7, 8, 9, 10, 11, 12, 13, 14], r2 = [15, 16, 17, 18, 19, 20, 21, 22, 23], sp = 392 / 9;
		for (i = 0; i < 9; i++) {
			L.knobs[kb + r1[i]] = [x0 + sp * (i + 0.5), 232, 14];
			L.knobs[kb + r2[i]] = [x0 + sp * (i + 0.5), 302, 14];
		}
	}
	// mixer column
	L.knobs[48] = [500, 146, 16];
	L.knobs[50] = [452, 206, 13];
	L.knobs[51] = [500, 206, 13];
	L.knobs[49] = [548, 206, 13];
	L.knobs[53] = [452, 266, 9, 44, 18];
	L.knobs[52] = [500, 266, 13];
	L.knobs[54] = [548, 266, 13];
	L.knobs[55] = [500, 326, 13];
	L.cdj = true;
	return L;
}
// value text of the CDJ's own knob kinds
function fmtCdj(kn, v, m) {
	var t = kn.fmt[0];
	if (t === 'cdjpitch') {
		var rg = [0.08, 0.16, 0.5][m ? knobChoice(m.type.knobs[52], m.vals[52]) : 0];
		var p = (v * 2 - 1) * rg * 100;
		return (p >= 0 ? '+' : '') + p.toFixed(1) + '%';
	}
	if (t === 'cdjspd') {
		var r = m ? 0.05 * Math.pow(320, m.vals[kn.fmt[1]]) : 2, x = v * 2 - 1;
		var sp = x >= 0 ? Math.pow(1 + r, x) : 1 + x * Math.min(r, 4);
		return Math.abs(sp) < 0.005 ? 'STOP' : (sp < 0 ? 'REV ' : '') + 'x' + Math.abs(sp).toFixed(2);
	}
	if (t === 'cdjspr') { var rr = 0.05 * Math.pow(320, v); return 'max x' + (1 + rr).toFixed(rr < 9 ? 1 : 0); }
	if (t === 'cdjeq') {
		var db = v < 0.5 ? (v < 0.02 ? -40 : -26 * Math.pow(1 - v * 2, 1.4)) : (v - 0.5) * 12;
		return db <= -39 ? 'KILL' : (db > 0 ? '+' : '') + db.toFixed(1) + 'dB';
	}
	if (t === 'cdjfilt') return Math.abs(v - 0.5) < 0.02 ? 'OFF' : (v < 0.5 ? 'LP ' : 'HP ') + Math.round(Math.abs(v - 0.5) * 200) + '%';
	if (t === 'cdjsr') { var hz = 48000 / Math.pow(2, (1 - v) * 6.5); return v > 0.995 ? 'OFF' : (hz >= 1000 ? (hz / 1000).toFixed(1) + 'k' : Math.round(hz) + ''); }
	if (t === 'cdjbits') { var b = 2 + 14 * v; return b > 15.95 ? 'OFF' : b.toFixed(1); }
	if (t === 'cdjxf') return v < 0.03 ? 'A' : (v > 0.97 ? 'B' : '' + Math.round(v * 100));
	return v.toFixed(2);
}
function cdjIsBtn(kp) { return kp && kp[3] && kp[5]; }

// ---- static panel parts: the three screens, deck letters, button bodies
function cdjBg(g, m, col) {
	for (var i = 0; i < 3; i++) drawScreen(g, CDJ_SCR[i][0], CDJ_SCR[i][1], CDJ_SCR[i][2], CDJ_SCR[i][3], col);
	for (var dk = 0; dk < 2; dk++) {
		var x0 = dk ? 594 : 14;
		rrect(g, x0 - 4, 130, 400, 230, 5);
		g.set_source_rgba(0, 0, 0, 0.05);
		g.fill();
	}
	rrect(g, 422, 130, 156, 230, 5);
	g.set_source_rgba(0, 0, 0, 0.08);
	g.fill();
	var L = m.L;
	for (var b = 0; b < L.cbtns.length; b++) cdjBtn(g, L.cbtns[b], col, false);
}
function cdjBtn(g, b, col, lit, litCol) {
	var c = litCol || col;
	rrect(g, b.x - 1, b.y - 1, b.w + 2, b.h + 3, 4);
	g.set_source_rgba(0, 0, 0, 0.3);
	g.fill();
	rrect(g, b.x, b.y, b.w, b.h, 3);
	if (lit) lin(g, 0, b.y, 0, b.y + b.h, [[0, shade(c, 1.5)], [0.5, shade(c, 1.1)], [1, shade(c, 0.75)]]);
	else lin(g, 0, b.y, 0, b.y + b.h, [[0, [0.42, 0.44, 0.48, 1]], [0.5, [0.24, 0.25, 0.28, 1]], [1, [0.16, 0.17, 0.19, 1]]]);
	g.fill();
	rrect(g, b.x + 1, b.y + 1, b.w - 2, b.h * 0.45, 2);
	g.set_source_rgba(1, 1, 1, lit ? 0.35 : 0.1);
	g.fill();
	if (b.act === 'hot' && !lit) {
		var hc = hex(CDJ_CUECOL[b.n]);
		g.rectangle(b.x + 3, b.y + b.h - 4, b.w - 6, 2);
		g.set_source_rgba(hc[0], hc[1], hc[2], 0.7);
		g.fill();
	}
	var light = lit && (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) > 0.6;
	text(g, b.label, b.x + b.w / 2, b.y + b.h / 2 + 3, 7.5, lit ? (light ? [0.05, 0.06, 0.08, 1] : [1, 1, 1, 1]) : [0.75, 0.78, 0.82, 1], 'c', true);
}

// ---- engine state the window keeps: cue points and hot cues (fractions of the track, -1 = none)
function cdjNewCues() {
	var a = [];
	for (var i = 0; i < 32; i++) a.push((i % 16) >= 3 && (i % 16) <= 12 ? -1 : 0);
	return a;
}
function cdjWriteCues(m) {
	if (!ctlBuf || !m.cues) return;
	for (var dk = 0; dk < 2; dk++) ctlBuf.poke(1, CAT.CDJC + dk * 16 + 3, m.cues.slice(dk * 16 + 3, dk * 16 + 13));
}
function cdjCmd(m, dk, code, arg) {
	if (!ctlBuf) return;
	var cb = CAT.CDJC + dk * 16;
	if (!m.cmdc) m.cmdc = [0, 0];
	var cur = ctlBuf.peek(1, cb, 1);
	m.cmdc[dk] = (Math.round((typeof cur === 'number' ? cur : 0) * 4096) + 1) % 4096;
	ctlBuf.poke(1, cb + 1, [code / 64, arg || 0]);
	ctlBuf.poke(1, cb, m.cmdc[dk] / 4096);
}
// what gen~ changed: switches (play stops at the end, CUE, brake), the loop size, cues, takes
var CDJ_BACK = [0, 19, 24, 43, 56, 57, 58, 59, 60, 61, 62, 63];
function cdjPoll(m) {
	if (!ctlBuf) return;
	var v = ctlBuf.peek(1, m.slot * NP, NP);
	if (typeof v !== 'number') {
		for (var i = 0; i < CDJ_BACK.length; i++) {
			var k = CDJ_BACK[i];
			if (Math.abs(v[k] - m.vals[k]) > 1e-6) { m.vals[k] = v[k]; if (k < 56) m.dirty = true; changedQuiet(); }
		}
	}
	var c = ctlBuf.peek(1, CAT.CDJC, 32);
	if (typeof c === 'number') return;
	if (!m.cues) m.cues = cdjNewCues();
	for (var dk = 0; dk < 2; dk++) {
		for (var j = 3; j < 13; j++) if (c[dk * 16 + j] !== m.cues[dk * 16 + j]) { m.cues[dk * 16 + j] = c[dk * 16 + j]; changedQuiet(); }
		var tk = c[dk * 16 + 13];
		if (m.takes === undefined) m.takes = [c[13], c[29]];
		if (tk !== m.takes[dk]) { m.takes[dk] = tk; cdjTakeDone(m, dk); }
	}
}
function cdjTrackLen(m, dk) {
	var k = fileIndex(m, dk), inf = fileInfo[k];
	return inf ? inf.n / Math.max(1, inf.sr) : 0;
}

// ---- buttons
function cdjPress(m, b, shift, rclick) {
	var dk = b.dk, a = b.act, k = fileIndex(m, dk);
	if (a === 'load') { askFile(k); return null; }
	if (a === 'cue') { cdjCmd(m, dk, CDJ.CUE); return null; }
	if (a === 'hot') {
		if (shift || rclick) { cdjCmd(m, dk, CDJ.DELHOT, b.n / 64); say('Hot cue ' + (b.n + 1) + ' cleared'); }
		else cdjCmd(m, dk, CDJ.HOT, b.n / 64);
		return null;
	}
	if (a === 'brake') { cdjCmd(m, dk, shift ? CDJ.SPIN : CDJ.BRAKE); return null; }
	if (a === 'loop') { cdjCmd(m, dk, CDJ.LOOP); return null; }
	if (a === 'half') { cdjCmd(m, dk, CDJ.HALF); return null; }
	if (a === 'double') { cdjCmd(m, dk, CDJ.DOUBLE); return null; }
	if (a === 'in') { cdjCmd(m, dk, CDJ.IN); return null; }
	if (a === 'out') { cdjCmd(m, dk, CDJ.OUT); return null; }
	if (a === 'back' || a === 'fwd') { cdjCmd(m, dk, CDJ.JUMP, a === 'fwd' ? 1 : 0); return null; }
	if (a === 'roll') { cdjCmd(m, dk, CDJ.ROLL); return { code: CDJ.UNROLL, arg: 0 }; }
	if (a === 'slow' || a === 'fast') { cdjCmd(m, dk, CDJ.NUDGE, (a === 'slow' ? 1 : 2) / 64); return { code: CDJ.NUDGE, arg: 0 }; }
	if (a === 'rec') { cdjRec(m, dk); return null; }
	return null;
}
function cdjRec(m, dk) {
	var o = 64 + dk * 16;
	if (m.d && m.d[o + 11] > 0.5) { cdjCmd(m, dk, CDJ.REC); say('Recording stopped'); return; }
	var k = fileIndex(m, dk), fb = fileBufs[k];
	var bars = [1, 2, 4, 8, 16][knobChoice(m.type.knobs[54], m.vals[54])];
	var bpm = monG[5] > 20 ? monG[5] : 120, ms = bars * 4 * 60000 / bpm;
	if (fb) {
		var n = fb.framecount(), len = fb.length(), bsr = len > 0 ? n / (len / 1000) : 48000;
		if (n < ms / 1000 * bsr * 1.1 + bsr * 0.2) fb.send('size', Math.ceil(ms * 1.1 + 500));
	}
	delete files[k];
	fileInfo[k] = { name: 'REC', n: 0, sr: 0, ch: 2, peaks: [], bpm: 0, beat: 0, state: 'rec' };
	cdjCmd(m, dk, CDJ.REC);
	say('REC ' + bars + (bars > 1 ? ' bars' : ' bar') + ' onto deck ' + 'AB'[dk] + ': IN ' + 'AB'[dk] + ', or the rack when nothing is patched');
}
var cdjTakeN = 0;
function cdjTakeDone(m, dk) {
	var k = fileIndex(m, dk), fb = fileBufs[k];
	if (!fb) return;
	var len = Math.round(m.vals[62 + dk] * 16777216), srv = m.vals[CAT.FILE_AT + dk * 3] * 100000;
	var inf = { name: 'TAKE ' + (++cdjTakeN) + '  ' + Math.round(m.vals[CAT.FILE_AT + dk * 3 + 1] * 300) + ' BPM', n: len || fb.framecount(), sr: srv || 48000, ch: 2,
		peaks: [], bpm: m.vals[CAT.FILE_AT + dk * 3 + 1] * 300, beat: 0, state: 'analysing', take: true };
	fileInfo[k] = inf;
	fileOverview(k);
	anaStart(k);
	say('Deck ' + 'AB'[dk] + ': take recorded, looping');
	mgraphics.redraw();
}
// a new file on deck dk: clear its cues (unless the set restored them) and send the deck back to the start
function cdjFileLoaded(m, dk, k) {
	var inf = fileInfo[k];
	m.vals[62 + dk] = 0;
	writeParam(m, 62 + dk);
	if (!m.cues) m.cues = cdjNewCues();
	if (!inf.keep) {
		for (var j = 3; j < 13; j++) m.cues[dk * 16 + j] = -1;
		cdjWriteCues(m);
	}
	cdjCmd(m, dk, CDJ.RESET);
}
// after the analysis: phrase starts (bars 1, 17, 33, 65) as the first hot cues, like the web deck
function cdjDefaultCues(m, dk, inf) {
	if (!m.cues || inf.keep || inf.take || !inf.bpm) return;
	for (var j = 4; j < 12; j++) if (m.cues[dk * 16 + j] > -0.5) return;
	var bar = 4 * 60 / inf.bpm, dur = inf.n / inf.sr, at = [0, 16, 32, 64];
	for (var i = 0; i < 4; i++) {
		var p = inf.beat + at[i] * bar;
		if (p < dur - bar) m.cues[dk * 16 + 4 + i] = p / dur;
	}
	cdjWriteCues(m);
}

// ---- clicks on the screens: seek (zoom strip: relative, overview: absolute), or load
function cdjScreenAt(lx, ly) {
	for (var dk = 0; dk < 2; dk++) {
		var S = CDJ_SCR[dk * 2];
		if (lx >= S[0] && lx < S[0] + S[2] && ly >= S[1] && ly < S[1] + S[3]) return dk;
	}
	return -1;
}
function cdjScreenClick(m, lx, ly) {
	var dk = cdjScreenAt(lx, ly);
	if (dk < 0) return false;
	var k = fileIndex(m, dk), inf = fileInfo[k], S = CDJ_SCR[dk * 2];
	if (!inf || !inf.n || inf.state === 'rec' || !m.d || !(m.d[64 + dk * 16 + 5] > 0)) { askFile(k); return true; }
	var R = cdjRects(S), f;
	if (ly >= R.ov[1] - 2) f = (lx - R.ov[0]) / R.ov[2];
	else {
		var z = cdjZoom(m, dk, inf);
		f = (z.t + (lx - (R.zm[0] + R.zm[2] / 2)) * z.spp) / (inf.n / inf.sr);
	}
	cdjCmd(m, dk, CDJ.SEEK, Math.max(0, Math.min(0.9999, f)));
	return true;
}
function cdjRects(S) {
	return { zm: [S[0] + 4, S[1] + 15, S[2] - 8, 36], ov: [S[0] + 4, S[1] + 55, S[2] - 8, 18] };
}
// zoom window: 8 beats of the track (4 s without a tempo), centred on the playhead
function cdjZoom(m, dk, inf) {
	var d = m.d || [], pos = d[64 + dk * 16] || 0, dur = inf.n / Math.max(1, inf.sr);
	var win = inf.bpm > 20 ? 8 * 60 / inf.bpm : 4;
	return { t: pos * dur, win: win, spp: win / (CDJ_SCR[0][2] - 8), dur: dur };
}

// ---- the display: two deck screens and the mixer screen
function cdjDisplay(g, m, c) {
	cdjDeckScreen(g, m, 0, c);
	cdjDeckScreen(g, m, 1, COL_B);
	cdjMixScreen(g, m, c);
}
function cdjFmtT(s) { s = Math.max(0, s); var mm = Math.floor(s / 60), x = s - mm * 60; return mm + ':' + (x < 10 ? '0' : '') + x.toFixed(1); }
function cdjDeckScreen(g, m, dk, c) {
	var S = CDJ_SCR[dk * 2], d = m.d || [], o = 64 + dk * 16, k = fileIndex(m, dk), inf = fileInfo[k];
	var x = S[0] + 4, y = S[1], w = S[2] - 8;
	box(g, x, y + 3, 11, 10, c, 0.9);
	small(g, 'AB'[dk], x + 5.5, y + 11, [0.05, 0.05, 0.08, 1], 'c', 8);
	var rs = d[o + 11] || 0;
	if (rs > 0.5) {
		var pr = clamp01(d[o + 12] || 0);
		small(g, rs < 1.5 ? 'REC: WAITING FOR THE BAR' : 'RECORDING ' + Math.round(pr * 100) + '%', x + 16, y + 11, [1, 0.45, 0.4, 1], 'l', 7.5);
		box(g, x, y + 30, w, 14, [1, 1, 1], 0.06);
		box(g, x, y + 30, w * pr, 14, [1, 0.3, 0.25], 0.5 + 0.3 * Math.sin(frame * 0.3));
		return;
	}
	if (!inf || !inf.n || !(d[o + 5] > 0)) {
		noFile(g, x, y + 15, w, S[3] - 18, c, inf && (inf.state === 'loading' || inf.state === 'waiting') ? 'LOADING ' + inf.name.toUpperCase() : 'DECK ' + 'AB'[dk] + ':  CLICK TO LOAD, DROP A FILE, OR REC');
		return;
	}
	var rate = d[o + 2] || 0, bnow = d[o + 3] || 0, play = d[o + 1] > 0.5, dur = inf.n / Math.max(1, inf.sr);
	var pos = d[o] || 0, t = pos * dur;
	// header: name, tempo, pitch, time
	var pct = (Math.abs(rate) - 1) * 100;
	small(g, inf.name.toUpperCase().substr(0, 26), x + 16, y + 11, [1, 1, 1, 0.8], 'l', 7);
	small(g, (bnow > 0 ? bnow.toFixed(1) : '---.-') + ' BPM', x + w - 148, y + 11, [c[0], c[1], c[2], 1], 'l', 7.5);
	small(g, play ? (rate < 0 ? 'REV ' : '') + (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%' : 'PAUSE', x + w - 92, y + 11, play ? [1, 1, 1, 0.75] : [1, 0.5, 0.4, 1], 'l', 7);
	small(g, cdjFmtT(t) + ' -' + cdjFmtT(dur - t), x + w, y + 11, [1, 1, 1, 0.6], 'r', 7);
	var R = cdjRects(S), z = cdjZoom(m, dk, inf), Z = R.zm, cx = Z[0] + Z[2] / 2, mid = Z[1] + Z[3] / 2;
	// zoomed waveform: three bands (red lows, green mids, blue highs) or the plain peaks
	var B = inf.bands, step = 2, px, tt, i, v;
	var binDur = B ? dur / B.n : dur / Math.max(1, inf.peaks.length);
	for (px = 0; px < Z[2]; px += step) {
		tt = z.t + (px - Z[2] / 2) * z.spp;
		if (tt < 0 || tt >= dur) continue;
		i = Math.floor(tt / binDur);
		var past = tt <= z.t;
		if (B) {
			var lo = B.lo[i] || 0, mi = B.mi[i] || 0, hi = B.hi[i] || 0;
			box(g, Z[0] + px, mid - lo * Z[3] / 2, step - 0.4, lo * Z[3], [0.95, 0.25, 0.2], past ? 0.55 : 0.9);
			box(g, Z[0] + px, mid - mi * Z[3] / 2.4, step - 0.4, mi * Z[3] / 1.2, [0.35, 0.95, 0.4], past ? 0.45 : 0.75);
			box(g, Z[0] + px, mid - hi * Z[3] / 3, step - 0.4, hi * Z[3] / 1.5, [0.35, 0.6, 1], past ? 0.45 : 0.75);
		} else {
			v = Math.min(1, (inf.peaks[i] || 0) * 1.6);
			box(g, Z[0] + px, mid - v * Z[3] / 2, step - 0.4, v * Z[3], c, past ? 0.5 : 0.85);
		}
	}
	// beat grid: a tick per beat, bars brighter
	if (inf.bpm > 20) {
		var bl = 60 / inf.bpm, b0 = Math.ceil((z.t - z.win / 2 - inf.beat) / bl);
		for (var bb = b0; inf.beat + bb * bl <= z.t + z.win / 2; bb++) {
			var bx = cx + (inf.beat + bb * bl - z.t) / z.spp;
			if (bx < Z[0] || bx > Z[0] + Z[2]) continue;
			var bar = ((bb % 4) + 4) % 4 === 0;
			box(g, bx, Z[1], 1, bar ? 5 : 3, [1, 1, 1], bar ? 0.8 : 0.4);
			box(g, bx, Z[1] + Z[3] - (bar ? 5 : 3), 1, bar ? 5 : 3, [1, 1, 1], bar ? 0.8 : 0.4);
		}
	}
	var lon = d[o + 6] > 0.5, ls = d[o + 7] || 0, le = d[o + 8] || 0;
	if (lon) {
		var lx0 = cx + (ls * dur - z.t) / z.spp, lx1 = cx + (le * dur - z.t) / z.spp;
		lx0 = Math.max(Z[0], lx0); lx1 = Math.min(Z[0] + Z[2], lx1);
		if (lx1 > lx0) box(g, lx0, Z[1], lx1 - lx0, Z[3], d[o + 9] > 0.5 ? [0.4, 0.8, 1] : [1, 0.8, 0.3], 0.16);
	}
	var cues = m.cues || [];
	for (i = 0; i < 8; i++) {
		var hc = cues[dk * 16 + 4 + i];
		if (hc === undefined || hc < -0.5) continue;
		var hx = cx + (hc * dur - z.t) / z.spp, col = hex(CDJ_CUECOL[i]);
		if (hx >= Z[0] && hx <= Z[0] + Z[2]) { box(g, hx, Z[1], 1.5, Z[3], col, 0.9); box(g, hx, Z[1], 8, 7, col, 1); small(g, '' + (i + 1), hx + 4, Z[1] + 6, [0, 0, 0, 1], 'c', 6); }
	}
	box(g, cx - 0.75, Z[1] - 1, 1.5, Z[3] + 2, [1, 1, 1], 0.95);
	// overview: the whole track, the played part brighter, hot cues, loop, playhead
	var V = R.ov, pk = inf.peaks, n = pk.length, bw = V[2] / Math.max(1, n), vm = V[1] + V[3] / 2;
	for (i = 0; i < n; i++) {
		v = Math.min(1, pk[i] * 1.6) * (V[3] / 2 - 1);
		box(g, V[0] + i * bw, vm - v, Math.max(1, bw - 0.2), Math.max(1, v * 2), c, i / n <= pos ? 0.85 : 0.4);
	}
	if (lon) box(g, V[0] + V[2] * ls, V[1], Math.max(1.5, V[2] * (le - ls)), V[3], [1, 0.8, 0.3], 0.3);
	for (i = 0; i < 8; i++) {
		var h2 = cues[dk * 16 + 4 + i];
		if (h2 !== undefined && h2 > -0.5) box(g, V[0] + V[2] * h2, V[1], 1.5, V[3], hex(CDJ_CUECOL[i]), 0.95);
	}
	var cue = cues[dk * 16 + 3];
	if (cue === undefined || cue < -0.5) cue = inf.beat / dur;
	g.move_to(V[0] + V[2] * cue - 3, V[1] - 1); g.line_to(V[0] + V[2] * cue + 3, V[1] - 1); g.line_to(V[0] + V[2] * cue, V[1] + 4); g.close_path();
	g.set_source_rgba(1, 0.6, 0.2, 1); g.fill();
	box(g, V[0] + V[2] * pos - 0.75, V[1] - 2, 1.5, V[3] + 4, [1, 1, 1], 1);
	// status: SYNC / MASTER, beat lights
	var st = d[o + 15] || 0, mst = Math.round(d[100] === undefined ? -1 : d[100]);
	var tag = mst === dk ? 'MASTER' : (st >= 4 ? 'SYNC' : (m.vals[dk * 24 + 1] > 0.5 ? 'SYNC?' : ''));
	if (tag) small(g, tag, x + w, Z[1] + 8, tag === 'MASTER' ? [1, 0.75, 0.3, 1] : [0.4, 1, 0.6, 1], 'r', 6.5);
	var bph = d[o + 4] || 0, cur = ((Math.floor(bph) % 4) + 4) % 4;
	for (i = 0; i < 4; i++) box(g, x + i * 7, Z[1] + 2, 5, 3, i === 0 ? [1, 0.45, 0.3] : c, play && inf.bpm && i === cur ? 1 : 0.15);
}
function cdjMixScreen(g, m, c) {
	var S = CDJ_SCR[1], d = m.d || [], x = S[0] + 6, y = S[1], w = S[2] - 12;
	var s = 'MIXER';
	if (focus && focus.m === m) s = fmtFocus(m, focus.k);
	g.select_font_face('Courier New', 'normal', 'bold');
	g.set_font_size(8.5);
	rgba(g, c);
	s = s.toUpperCase();
	while (s.length > 3 && g.text_measure(s)[0] > w) s = s.substr(0, s.length - 1);
	g.move_to(x, y + 11);
	g.show_text(s);
	// crossfader track and cap
	var xf = d[96] === undefined ? m.vals[48] : d[96];
	box(g, x + 4, y + 26, w - 8, 3, [1, 1, 1], 0.15);
	box(g, x + 4 + (w - 8) * xf - 4, y + 21, 8, 13, [0.95, 0.35, 0.25], 1);
	small(g, 'A', x, y + 31, [1, 1, 1, 0.6], 'l', 7);
	small(g, 'B', x + w, y + 31, [1, 1, 1, 0.6], 'r', 7);
	// master meters
	var lv = [d[97] || 0, d[98] || 0];
	for (var ch = 0; ch < 2; ch++) {
		for (var i = 0; i < 24; i++) {
			var db = -42 + i * 2;
			var lit = lv[ch] > 0 && 20 * Math.log(lv[ch]) / Math.LN10 >= db;
			box(g, x + 4 + i * ((w - 8) / 24), y + 42 + ch * 7, (w - 8) / 24 - 1, 5, i > 20 ? [1, 0.3, 0.2] : (i > 16 ? [1, 0.8, 0.25] : [0.35, 0.95, 0.5]), lit ? 1 : 0.12);
		}
	}
	var lim = d[99] || 0;
	small(g, (m.vals[53] > 0.5 ? 'SYNC: DECKS' : 'SYNC: LIVE'), x, y + S[3] - 6, [1, 1, 1, 0.55], 'l', 6.5);
	if (lim > 0.02) small(g, 'LIMIT', x + w, y + S[3] - 6, [1, 0.6, 0.3, 1], 'r', 6.5);
}
function fmtFocus(m, k) {
	var kn = m.type.knobs[k];
	var s = kn.label + '  ' + fmtVal(kn, m.vals[k], m);
	var rt = routesOn(m.slot, k);
	if (rt.length) s += '  MOD ' + (rt[rt.length - 1].steps > 1 ? 'STEP' : (rt[rt.length - 1].depth > 0 ? '+' : '') + Math.round(rt[rt.length - 1].depth * 100) + '%');
	return s;
}
// lit buttons: loop, roll, rec, set hot cues, CUE while paused
function cdjDynamic(g, m, col) {
	var L = m.L, d = m.d || [], cues = m.cues || [];
	for (var i = 0; i < L.cbtns.length; i++) {
		var b = L.cbtns[i], o = 64 + b.dk * 16, lit = false, lc = null;
		if (b.act === 'hot') { var h = cues[b.dk * 16 + 4 + b.n]; if (h !== undefined && h > -0.5) { lit = true; lc = hex(CDJ_CUECOL[b.n]); } }
		else if (b.act === 'loop') lit = d[o + 6] > 0.5 && !(d[o + 9] > 0.5);
		else if (b.act === 'roll') lit = d[o + 9] > 0.5;
		else if (b.act === 'rec') { lit = d[o + 11] > 0.5 && (frame % 16) < 10; lc = [1, 0.25, 0.2, 1]; }
		else if (b.act === 'brake') lit = (d[o + 15] % 4) > 0.5;
		else if (b.act === 'cue') { lit = !(d[o + 1] > 0.5) && d[o + 5] > 0 && (frame % 30) < 15; lc = [1, 0.6, 0.2, 1]; }
		else if (b.act === 'in') { var li = cues[b.dk * 16 + 12]; lit = li !== undefined && li > -0.5 && !(d[o + 6] > 0.5); lc = [1, 0.8, 0.3, 1]; }
		if (lit) cdjBtn(g, b, col, true, lc);
	}
}
// saved with the rack: cue, hot cues and loop in of each deck
function cdjExtra() {
	var a = [], list = [];
	for (var q = 0; q < mods.length; q++) if (mods[q].type.ui === 'cdj' && mods[q].cues) list.push(mods[q]);
	a.push(list.length);
	for (q = 0; q < list.length; q++) {
		a.push(list[q].slot);
		for (var dk = 0; dk < 2; dk++) for (var j = 3; j < 13; j++) a.push(Math.round(list[q].cues[dk * 16 + j] * 1e6) / 1e6);
	}
	return a;
}
function cdjLoadExtra(a, p) {
	if (p >= a.length) return p;
	var n = a[p++];
	for (var q = 0; q < n; q++) {
		var m = moduleAtSlot(a[p++]);
		var c = cdjNewCues();
		for (var dk = 0; dk < 2; dk++) for (var j = 3; j < 13; j++) c[dk * 16 + j] = a[p++];
		if (m) { m.cues = c; m.cuesRestored = true; }
	}
	return p;
}
