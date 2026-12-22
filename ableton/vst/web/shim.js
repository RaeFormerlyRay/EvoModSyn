// Max's jsui drawing API (mgraphics, MGraphics, Image) on a 2D canvas, scaled
// to the plugin window and sharp on high-DPI screens. Adapted from
// ableton/tests/jsui_shim.js, which the rack's screenshot tests use.
(function () {
  'use strict';
  var RW = 1280, RH = 940;
  window.__pmScale = 1;   // device pixels per rack unit, set by host.js on resize
  function css(r, g, b, a) { return 'rgba(' + Math.round(r * 255) + ',' + Math.round(g * 255) + ',' + Math.round(b * 255) + ',' + (a === undefined ? 1 : a) + ')'; }
  function wrap(ctx, w, h) {
    var cx = 0, cy = 0, fontFace = 'Arial', slant = 'normal', weight = 'normal', fontSize = 10;
    function font() { ctx.font = (slant === 'italic' ? 'italic ' : '') + (weight === 'bold' ? 'bold ' : '') + fontSize + 'px ' + fontFace + ', Arial, Helvetica, sans-serif'; }
    function grad(gr) { return { g: gr, add_color_stop_rgba: function (o, r, g2, b, a) { gr.addColorStop(Math.max(0, Math.min(1, o)), css(r, g2, b, a)); } }; }
    var g = {
      size: [w, h],
      relative_coords: 0, autofill: 0,
      init: function () {},
      redraw: function () { if (g === window.mgraphics) window.__dirty = true; },
      set_source_rgba: function (r, gg, b, a) { var c = css(r, gg, b, a); ctx.fillStyle = c; ctx.strokeStyle = c; },
      set_source: function (p) { ctx.fillStyle = p.g; ctx.strokeStyle = p.g; },
      pattern_create_linear: function (x1, y1, x2, y2) { return grad(ctx.createLinearGradient(x1, y1, x2, y2)); },
      pattern_create_radial: function (x0, y0, r0, x1, y1, r1) { return grad(ctx.createRadialGradient(x0, y0, Math.max(0, r0), x1, y1, Math.max(0, r1))); },
      new_path: function () { ctx.beginPath(); },
      move_to: function (x, y) { ctx.moveTo(x, y); cx = x; cy = y; },
      line_to: function (x, y) { ctx.lineTo(x, y); cx = x; cy = y; },
      curve_to: function (a, b, c, d, e, f) { ctx.bezierCurveTo(a, b, c, d, e, f); cx = e; cy = f; },
      close_path: function () { ctx.closePath(); },
      rectangle: function (x, y, ww, hh) { ctx.rect(x, y, ww, hh); },
      rectangle_rounded: function (x, y, ww, hh, ow, oh) {
        var r = Math.max(0, Math.min(ow / 2, Math.abs(ww) / 2, Math.abs(hh) / 2));
        if (ctx.roundRect) ctx.roundRect(x, y, ww, hh, r); else ctx.rect(x, y, ww, hh);
      },
      ellipse: function (x, y, ww, hh) { ctx.moveTo(x + ww, y + hh / 2); ctx.ellipse(x + ww / 2, y + hh / 2, Math.abs(ww / 2), Math.abs(hh / 2), 0, 0, Math.PI * 2); },
      arc: function (x, y, r, a1, a2) { ctx.arc(x, y, Math.max(0, r), a1, a2); },
      fill: function () { ctx.fill(); ctx.beginPath(); },
      fill_preserve: function () { ctx.fill(); },
      stroke: function () { ctx.stroke(); ctx.beginPath(); },
      stroke_preserve: function () { ctx.stroke(); },
      set_line_width: function (lw) { ctx.lineWidth = lw; },
      set_line_cap: function (c) { ctx.lineCap = c; },
      set_line_join: function (j) { ctx.lineJoin = j; },
      select_font_face: function (f, s, wgt) { fontFace = f; slant = s || 'normal'; weight = wgt || 'normal'; font(); },
      set_font_size: function (s) { fontSize = s; font(); },
      text_measure: function (s) { font(); return [ctx.measureText(String(s)).width, fontSize]; },
      show_text: function (s) { font(); ctx.fillText(String(s), cx, cy); },
      translate: function (x, y) { ctx.translate(x, y); },
      rotate: function (a) { ctx.rotate(a); },
      scale: function (x, y) { ctx.scale(x, y); },
      save: function () { ctx.save(); },
      restore: function () { ctx.restore(); },
      image_surface_draw: function (img) { if (img && img.canvas) ctx.drawImage(img.canvas, 0, 0, img.w, img.h); },
      __ctx: ctx,
    };
    return g;
  }
  window.__makeMain = function (canvas) {
    window.__canvas = canvas;
    window.mgraphics = wrap(canvas.getContext('2d'), RW, RH);
  };
  // offscreen surfaces (cached panels) are drawn at the window's pixel density
  window.MGraphics = function (w, h) {
    var k = window.__pmScale, c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * k));
    c.height = Math.max(1, Math.ceil(h * k));
    var ctx = c.getContext('2d');
    ctx.scale(k, k);
    var g = wrap(ctx, w, h);
    g.__canvas = c; g.__w = w; g.__h = h;
    return g;
  };
  window.Image = function (mg) { this.canvas = mg.__canvas; this.w = mg.__w; this.h = mg.__h; };
  window.arrayfromargs = function (a) { return Array.prototype.slice.call(a); };
  window.post = function () { console.log(Array.prototype.join.call(arguments, ' ')); };
  window.Task = function (fn, ctx) {
    this.fn = fn; this.interval = 100;
    this.schedule = function (ms) { var self = this; clearTimeout(this.t); this.t = setTimeout(function () { self.fn.call(ctx); }, ms || 0); };
    this.repeat = function () { var self = this; clearInterval(this.r); this.r = setInterval(function () { self.fn.call(ctx); }, this.interval); };
    this.cancel = function () { clearTimeout(this.t); clearInterval(this.r); };
  };
  // buffer~ objects and outlet() are provided by host.js; these stand-ins keep
  // the script loading if it touches them first
  window.__outq = [];
  window.outlet = function () { window.__outq.push(Array.prototype.slice.call(arguments)); };
  window.Buffer = function () { this.poke = function () {}; this.peek = function () { return 0; }; this.framecount = function () { return 0; }; this.channelcount = function () { return 1; }; this.length = function () { return 0; }; this.send = function () {}; };
})();
