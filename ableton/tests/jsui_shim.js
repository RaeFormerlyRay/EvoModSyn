// Runs the rack jsui in a browser by mapping Max's mgraphics API onto a 2D
// canvas, with fake Buffer / Task / outlet. Used by tests/ui.test.js to take
// screenshots and click around without Max.
(function () {
  'use strict';
  function wrap(ctx, w, h) {
    var cx = 0, cy = 0, fontFace = 'Arial', slant = 'normal', weight = 'normal', fontSize = 10;
    function font() { ctx.font = (slant === 'italic' ? 'italic ' : '') + (weight === 'bold' ? 'bold ' : '') + fontSize + 'px ' + fontFace + ', Arial, sans-serif'; }
    var g = {
      size: [w, h],
      relative_coords: 0, autofill: 0,
      init: function () {},
      redraw: function () { if (g === window.mgraphics) window.__dirty = true; },
      set_source_rgba: function (r, gg, b, a) { var c = 'rgba(' + Math.round(r * 255) + ',' + Math.round(gg * 255) + ',' + Math.round(b * 255) + ',' + (a === undefined ? 1 : a) + ')'; ctx.fillStyle = c; ctx.strokeStyle = c; },
      set_source: function (p) { ctx.fillStyle = p.g; ctx.strokeStyle = p.g; },
      pattern_create_linear: function (x1, y1, x2, y2) { var gr = ctx.createLinearGradient(x1, y1, x2, y2); return { g: gr, add_color_stop_rgba: function (o, r, gg, b, a) { gr.addColorStop(Math.max(0, Math.min(1, o)), 'rgba(' + Math.round(r * 255) + ',' + Math.round(gg * 255) + ',' + Math.round(b * 255) + ',' + a + ')'); } }; },
      pattern_create_radial: function (x0, y0, r0, x1, y1, r1) { var gr = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); return { g: gr, add_color_stop_rgba: function (o, r, gg, b, a) { gr.addColorStop(Math.max(0, Math.min(1, o)), 'rgba(' + Math.round(r * 255) + ',' + Math.round(gg * 255) + ',' + Math.round(b * 255) + ',' + a + ')'); } }; },
      new_path: function () { ctx.beginPath(); },
      move_to: function (x, y) { ctx.moveTo(x, y); cx = x; cy = y; },
      line_to: function (x, y) { ctx.lineTo(x, y); cx = x; cy = y; },
      curve_to: function (a, b, c, d, e, f) { ctx.bezierCurveTo(a, b, c, d, e, f); cx = e; cy = f; },
      close_path: function () { ctx.closePath(); },
      rectangle: function (x, y, ww, hh) { ctx.rect(x, y, ww, hh); },
      rectangle_rounded: function (x, y, ww, hh, ow, oh) { ctx.roundRect(x, y, ww, hh, Math.min(ow / 2, ww / 2, hh / 2)); },
      ellipse: function (x, y, ww, hh) { ctx.moveTo(x + ww, y + hh / 2); ctx.ellipse(x + ww / 2, y + hh / 2, ww / 2, hh / 2, 0, 0, Math.PI * 2); },
      arc: function (x, y, r, a1, a2) { ctx.arc(x, y, r, a1, a2); },
      fill: function () { ctx.fill(); ctx.beginPath(); },
      fill_preserve: function () { ctx.fill(); },
      stroke: function () { ctx.stroke(); ctx.beginPath(); },
      stroke_preserve: function () { ctx.stroke(); },
      set_line_width: function (lw) { ctx.lineWidth = lw; },
      set_line_cap: function (c) { ctx.lineCap = c; },
      set_line_join: function (j) { ctx.lineJoin = j; },
      select_font_face: function (f, s, wgt) { fontFace = f; slant = s || 'normal'; weight = wgt || 'normal'; font(); },
      set_font_size: function (s) { fontSize = s; font(); },
      text_measure: function (s) { font(); return [ctx.measureText(s).width, fontSize]; },
      show_text: function (s) { font(); ctx.fillText(s, cx, cy); },
      translate: function (x, y) { ctx.translate(x, y); },
      rotate: function (a) { ctx.rotate(a); },
      save: function () { ctx.save(); },
      restore: function () { ctx.restore(); },
      image_surface_draw: function (img) { ctx.drawImage(img.canvas, 0, 0); },
    };
    return g;
  }
  window.__makeMain = function (canvas) {
    window.mgraphics = wrap(canvas.getContext('2d'), canvas.width, canvas.height);
  };
  window.MGraphics = function (w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var g = wrap(c.getContext('2d'), w, h);
    g.__canvas = c;
    return g;
  };
  window.Image = function (mg) { this.canvas = mg.__canvas; };
  window.__buffers = {};
  window.Buffer = function (name) {
    var b = window.__buffers[name] || (window.__buffers[name] = new Float64Array(32768));
    this.poke = function (ch, frame, v) { if (typeof v === 'number') b[frame] = v; else for (var i = 0; i < v.length; i++) b[frame + i] = v[i]; };
    this.peek = function (ch, frame, n) { if (!n || n === 1) return b[frame]; return Array.prototype.slice.call(b, frame, frame + n); };
    this.framecount = function () { return b.length; };
    this.channelcount = function () { return 1; };
    this.length = function () { return b.length / (window.__bufsr[name] || 44100) * 1000; };
    this.send = function () { (window.__sent = window.__sent || []).push([name].concat(Array.prototype.slice.call(arguments))); };
  };
  window.__bufsr = {};
  window.Task = function (fn, ctx) {
    this.fn = fn; this.interval = 100;
    this.schedule = function (ms) { var self = this; clearTimeout(this.t); this.t = setTimeout(function () { self.fn.call(ctx); }, ms || 0); };
    this.repeat = function () { var self = this; clearInterval(this.r); this.r = setInterval(function () { self.fn.call(ctx); }, this.interval); };
    this.cancel = function () { clearTimeout(this.t); clearInterval(this.r); };
  };
  window.__outlets = [];
  window.outlet = function () { window.__outlets.push(Array.prototype.slice.call(arguments)); };
  window.arrayfromargs = function (a) { return Array.prototype.slice.call(a); };
  window.post = function () { console.log(Array.prototype.join.call(arguments, ' ')); };
})();
