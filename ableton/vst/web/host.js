// The plugin's side of the rack window. rack_ui.js is the Max device's jsui
// script, unchanged; this file gives it what Max gave it: buffer~ objects that
// read and write the plugin's engine, outlet() messages (state, file dialogs),
// mouse events, and a redraw loop. It runs after rack_ui.js.
(function () {
  'use strict';
  var J = window.__JUCE__;
  var native = !!(J && J.backend);

  // ---- calling the plugin (JUCE native functions)
  var nextId = 1, waiting = {};
  if (native) {
    J.backend.addEventListener('__juce__complete', function (p) {
      var w = waiting[p.promiseId];
      if (w) { delete waiting[p.promiseId]; w(p.result); }
    });
  }
  function call(name) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve) {
      if (!native) { resolve(null); return; }
      var id = nextId++;
      waiting[id] = resolve;
      J.backend.emitEvent('__juce__invoke', { name: name, params: args, resultId: id });
    });
  }

  // ---- buffer~ ---pmctl / ---pmmon / ---pmf<k>
  var C = CAT;
  var ctlMirror = new Float64Array(C.CTL_SIZE);
  var monData = new Float32Array(C.MON_SIZE);
  var pokeSeq = 0;
  var fileMeta = {};   // k -> the buffer's size as the plugin reports it (n, ch, sr)
  function slice(a, frame, n) {
    if (!n || n === 1) return a[frame] || 0;
    return Array.prototype.slice.call(a, frame, frame + n);
  }
  function HostBuffer(name) {
    this.name = name;
    var fk = /^f(\d+)$/.exec(name);
    this.fileK = fk ? +fk[1] : -1;
  }
  HostBuffer.prototype.poke = function (ch, frame, v) {
    if (this.name !== 'ctl') return;
    var vals = (typeof v === 'number') ? [v] : Array.prototype.slice.call(v);
    for (var i = 0; i < vals.length; i++) ctlMirror[frame + i] = vals[i];
    pokeSeq++;
    call('pm_poke', pokeSeq, frame, vals);
  };
  HostBuffer.prototype.peek = function (ch, frame, n) {
    if (this.name === 'ctl') return slice(ctlMirror, frame, n);
    if (this.name === 'mon') return slice(monData, frame, n);
    return (!n || n === 1) ? 0 : [];   // file samples stay in the plugin; it does the analysis (below)
  };
  HostBuffer.prototype.framecount = function () { var m = fileMeta[this.fileK]; return m ? m.n : 0; };
  HostBuffer.prototype.channelcount = function () { var m = fileMeta[this.fileK]; return m ? m.ch : 1; };
  HostBuffer.prototype.length = function () { var m = fileMeta[this.fileK]; return m && m.sr ? m.n / m.sr * 1000 : 0; };
  HostBuffer.prototype.send = function (msg, arg) {
    var k = this.fileK;
    if (k < 0) return;
    if (msg === 'replace') call('pm_load', k, String(arg));
    else if (msg === 'size') {
      // keep framecount() right straight away; the plugin confirms the exact size
      var cur = fileMeta[k] || { ch: 2, sr: 48000 };
      fileMeta[k] = { n: Math.ceil(+arg * cur.sr / 1000), ch: cur.ch || 2, sr: cur.sr };
      call('pm_size', k, +arg).then(function (r) { if (r) fileMeta[k] = { n: r.n, ch: 2, sr: r.sr }; });
    }
  };
  window.Buffer = HostBuffer;

  // the plugin measured a file: hand the window its size, overview and energy envelope
  if (native) {
    J.backend.addEventListener('pm_fileready', function (inf) {
      if (!inf.ok) {
        if (fileInfo[inf.k]) fileInfo[inf.k].state = 'error';
        say((inf.error || 'Could not load') + ': ' + baseName(inf.path));
        delete files[inf.k];
        changed();
        return;
      }
      fileMeta[inf.k] = inf;
      fileready(inf.k);
    });
  }
  // files.js reads the buffer to draw its overview and find the BPM; the
  // plugin does those reads and returns the results (one request per buffer state)
  var analyses = {};
  function analysis(k) {
    var inf = fileInfo[k];
    if (!inf) return Promise.resolve(null);
    var own = fileOwner(k), key = k + ':' + inf.n + ':' + inf.sr + ':' + (inf.take ? 't' + inf.name : (files[k] || ''));
    if (!analyses[key]) analyses[key] = call('pm_analyze', k, inf.n, inf.sr, !!(own && own.m.L.cdj));
    return analyses[key];
  }
  fileOverview = function (k) {
    var inf = fileInfo[k];
    if (!inf) return;
    inf.peaks = inf.peaks || [];
    analysis(k).then(function (r) {
      if (r && fileInfo[k] === inf) { inf.peaks = r.peaks; mgraphics.redraw(); }
    });
  };
  anaBegin = function (k) {
    var inf = fileInfo[k];
    ana = { k: k, hop: 1, at: 0, end: 0, env: [], acc: 0, cnt: 0, waiting: true };
    anaTask.cancel();
    analysis(k).then(function (r) {
      if (!ana || ana.k !== k) return;
      if (!r || fileInfo[k] !== inf) { ana = null; if (typeof anaNext === 'function') anaNext(); return; }
      inf.peaks = r.peaks;
      ana.hop = r.hop;
      ana.env = r.env;
      if (r.lo && r.lo.length) ana.bands = { n: r.lo.length, lo: r.lo, mi: r.mi, hi: r.hi };
      anaFinish();
    });
  };

  // ---- outlet(): the messages Max routed to other objects
  // a = [outlet number, message...]; a list message may come as one array
  function handleOutlet(a) {
    a = a.slice(1);
    if (Array.isArray(a[0])) a = a[0];
    var sel = a[0];
    if (sel === 'state') call('pm_state', JSON.stringify(a.slice(1)));
    else if (sel === 'askfile') call('pm_ask').then(function (p) { if (p) filechosen(p); else pendingFile = -1; });
    else if (sel === 'savedialog') {
      call('pm_save', JSON.stringify({ patchmind_rack: 1, state: stateList() })).then(function (ok) { if (ok) say('Saved'); });
    } else if (sel === 'opendialog') {
      call('pm_open').then(function (s) {
        if (!s) return;
        try {
          var o = JSON.parse(s);
          if (loadList(o.state)) { say('Loaded'); changed(); }
          else say('Not a PatchMind rack file');
        } catch (e) { say('Not a PatchMind rack file'); }
      });
    }
  }
  window.outlet = function () { handleOutlet(Array.prototype.slice.call(arguments)); };

  // ---- the engine feed: monitor buffer and knob values that cables flipped
  var fetching = false;
  function poll() {
    if (fetching || !native) return;
    fetching = true;
    fetch('snap').then(function (r) { return r.arrayBuffer(); }).then(function (buf) {
      fetching = false;
      var head = new Int32Array(buf, 0, 4), seq = head[0], ms = head[1], np = head[2];
      monData.set(new Float32Array(buf, 16, Math.min(ms, monData.length)));
      // knob values: only once the plugin has every write this window sent
      if (seq >= pokeSeq) {
        var kv = new Float32Array(buf, 16 + ms * 4, np);
        for (var i = 0; i < np; i++) ctlMirror[i] = kv[i];
      }
    }).catch(function () { fetching = false; });
  }
  setInterval(poll, 33);

  // ---- drawing: scale the 1280 x 940 rack to the window
  var canvas = window.__canvas;
  var ctx = canvas.getContext('2d');
  var scale = 1;
  function layout() {
    var w = window.innerWidth, h = window.innerHeight;
    scale = Math.min(w / 1280, h / 940);
    var k = scale * (window.devicePixelRatio || 1);
    canvas.style.width = Math.round(1280 * scale) + 'px';
    canvas.style.height = Math.round(940 * scale) + 'px';
    canvas.width = Math.round(1280 * k);
    canvas.height = Math.round(940 * k);
    if (k !== window.__pmScale) {
      window.__pmScale = k;
      // rebuild the cached panels at the new pixel density
      bgKey = '';
      for (var j = 0; j < mods.length; j++) { mods[j].bg = null; mods[j].dirty = true; }
    }
    window.__dirty = true;
  }
  window.addEventListener('resize', layout);
  layout();
  function frameLoop() {
    if (window.__dirty) {
      window.__dirty = false;
      var k = window.__pmScale;
      ctx.setTransform(k, 0, 0, k, 0, 0);
      try { paint(); } catch (e) { console.error(e); }
    }
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);

  // ---- mouse: jsui's onclick / ondrag / ondblclick / onidle / onwheel
  var down = false;
  var mac = /Mac/.test(navigator.platform);
  function pos(e) { var r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; }
  var rightDown = false;
  // jsui's modifiers: cmd, shift, capslock, option, ctrl. A right-click arrives as ctrl, as in Max.
  function mods_(e) { return [mac ? (e.metaKey ? 1 : 0) : (e.ctrlKey ? 1 : 0), e.shiftKey ? 1 : 0, 0, e.altKey ? 1 : 0, (e.ctrlKey || rightDown) ? 1 : 0]; }
  function fire(fn, x, y, b, e) {
    if (typeof fn !== 'function') return;
    var m = mods_(e);
    try { fn(x, y, b, m[0], m[1], m[2], m[3], m[4]); } catch (err) { console.error(err); }
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 && e.button !== 2) return;
    canvas.setPointerCapture(e.pointerId);
    down = true;
    rightDown = e.button === 2;
    var p = pos(e);
    fire(e.detail === 2 && !rightDown ? ondblclick : onclick, p[0], p[1], 1, e);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    var p = pos(e);
    if (down) fire(ondrag, p[0], p[1], 1, e);
    else if (typeof onidle === 'function') onidle(p[0], p[1]);
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!down) return;
    down = false;
    var p = pos(e);
    fire(ondrag, p[0], p[1], 0, e);
    rightDown = false;
  });
  canvas.addEventListener('pointerleave', function () { if (!down && typeof onidleout === 'function') onidleout(); });
  canvas.addEventListener('wheel', function (e) {
    var p = pos(e);
    var dx = e.deltaX, dy = e.deltaY;
    if (e.deltaMode === 1) { dx *= 30; dy *= 30; }
    onwheel(p[0], p[1], -dx / 100, -dy / 100);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---- audio files dropped on the window: the page sees the bytes, not the path
  var dropEl = document.getElementById('drop');
  window.addEventListener('dragover', function (e) { e.preventDefault(); dropEl.style.display = 'flex'; });
  window.addEventListener('dragleave', function (e) { if (!e.relatedTarget) dropEl.style.display = 'none'; });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    dropEl.style.display = 'none';
    var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (!f) return;
    // point at the module under the drop (onidle picks the file module there)
    var p = pos(e);
    onidle(p[0], p[1]);
    uploadFile(f);
  });
  function uploadFile(f) {
    var id = Date.now() + '-' + Math.random(), chunk = 3 << 20, at = 0;
    say('Reading ' + f.name);
    function next() {
      var part = f.slice(at, at + chunk);
      var rd = new FileReader();
      rd.onload = function () {
        var b64 = String(rd.result).replace(/^data:[^,]*,/, '');
        at += chunk;
        var last = at >= f.size;
        call('pm_upload', id, f.name, b64, last).then(function (path) {
          if (!last) next();
          else if (path) filedropped(path);
        });
      };
      rd.readAsDataURL(part);
    }
    next();
  }

  // ---- standalone: a free-running transport (in a DAW, the host's transport drives the rack)
  var tp = document.getElementById('transport'), play = document.getElementById('play'), bpmIn = document.getElementById('bpm');
  var running = true;
  function sendTransport() {
    play.textContent = running ? 'STOP' : 'PLAY';
    play.className = running ? '' : 'off';
    call('pm_transport', running, +bpmIn.value || 120);
  }
  play.addEventListener('click', function () { running = !running; sendTransport(); });
  bpmIn.addEventListener('change', sendTransport);

  // ---- start: restore the plugin's rack (saved or starter patch), then bind the buffers
  call('pm_ready').then(function (r) {
    r = r || {};
    if (r.standalone) {
      tp.style.display = 'flex';
      running = r.freeRun !== false;
      bpmIn.value = r.freeBpm || 120;
      sendTransport();
    }
    var st = null;
    try { st = r.state ? JSON.parse(r.state) : null; } catch (e) { st = null; }
    if (st && st.length) restore.apply(null, st);
    var names = ['ctl', 'mon'];
    for (var k = 0; k < (C.NF || 0); k++) names.push('f' + k);
    set_buffers.apply(null, names);
    poll();
    window.__dirty = true;
  });
  // flush anything the script sent before host.js took over outlet()
  (window.__outq || []).forEach(handleOutlet);
  window.__outq = [];
})();
