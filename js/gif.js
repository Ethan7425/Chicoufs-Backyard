/* ==========================================================================
   gif.js — a tiny animated GIF encoder (no library, works offline).
   Built for the medal: the image only uses the brand colours, so a fixed
   palette made of ramps between them looks clean (anti-aliased edges included).

   Usage:
     var gif = BY.gif.create(width, height);
     gif.addFrame(ctx.getImageData(0, 0, w, h).data, delayCentiseconds);
     var file = gif.finish("name.gif");   // File, type image/gif

   Unchanged pixels between frames are written as transparent, so frames after
   the first are small and the file stays light.
   ========================================================================== */
window.BY = window.BY || {};

BY.gif = (function () {
  var TRANSPARENT = 255; // palette index kept for "same as previous frame"

  /* Palette: ramps between the brand colours (216 colours). */
  var PALETTE = (function () {
    var bg = [16, 16, 16], lime = [212, 255, 58], orange = [255, 90, 31], off = [244, 241, 234];
    var ramps = [[bg, lime, 48], [bg, orange, 48], [bg, off, 48], [lime, off, 24], [orange, off, 24], [lime, orange, 24]];
    var out = [];
    ramps.forEach(function (r) {
      for (var i = 0; i < r[2]; i++) {
        var t = i / (r[2] - 1);
        out.push([0, 1, 2].map(function (c) { return Math.round(r[0][c] + (r[1][c] - r[0][c]) * t); }));
      }
    });
    while (out.length < 256) out.push([0, 0, 0]);
    return out;
  })();

  /* Nearest palette colour, cached on 6 bits per channel. */
  var cache = new Int16Array(1 << 18).fill(-1);
  function nearest(r, g, b) {
    var key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    var hit = cache[key];
    if (hit !== -1) return hit;
    var best = 0, bestD = Infinity;
    for (var i = 0; i < 216; i++) {
      var p = PALETTE[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b;
      var d = dr * dr * 3 + dg * dg * 4 + db * db * 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    cache[key] = best;
    return best;
  }

  /* Growable byte buffer. */
  function Bytes() { this.buf = new Uint8Array(1 << 20); this.len = 0; }
  Bytes.prototype.byte = function (b) {
    if (this.len === this.buf.length) { var n = new Uint8Array(this.buf.length * 2); n.set(this.buf); this.buf = n; }
    this.buf[this.len++] = b;
  };
  Bytes.prototype.bytes = function (arr) { for (var i = 0; i < arr.length; i++) this.byte(arr[i]); };
  Bytes.prototype.word = function (w) { this.byte(w & 255); this.byte((w >> 8) & 255); };
  Bytes.prototype.str = function (s) { for (var i = 0; i < s.length; i++) this.byte(s.charCodeAt(i)); };

  /* LZW compression of palette indices (GIF variant, 8-bit min code size). */
  var dict = new Int16Array(4096 * 256);
  var stamp = new Int32Array(4096 * 256);
  var gen = 0;
  function lzw(out, pixels) {
    var MIN = 8, CLEAR = 256, EOI = 257;
    var codeSize = MIN + 1, next = EOI + 1;
    var block = new Uint8Array(255), blen = 0;
    var acc = 0, nbits = 0;
    function emit(code) {
      acc |= code << nbits;
      nbits += codeSize;
      while (nbits >= 8) {
        block[blen++] = acc & 255;
        if (blen === 255) { out.byte(255); out.bytes(block); blen = 0; }
        acc >>>= 8;
        nbits -= 8;
      }
    }
    out.byte(MIN);
    gen++;
    emit(CLEAR);
    var prefix = pixels[0];
    for (var i = 1; i < pixels.length; i++) {
      var k = pixels[i];
      var key = prefix * 256 + k;
      if (stamp[key] === gen) { prefix = dict[key]; continue; }
      emit(prefix);
      if (next < 4096) {
        stamp[key] = gen; dict[key] = next++;
        if (next > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        emit(CLEAR); gen++; codeSize = MIN + 1; next = EOI + 1;
      }
      prefix = k;
    }
    emit(prefix);
    emit(EOI);
    if (nbits > 0) { block[blen++] = acc & 255; if (blen === 255) { out.byte(255); out.bytes(block); blen = 0; } }
    if (blen) { out.byte(blen); out.bytes(block.subarray(0, blen)); }
    out.byte(0);
  }

  function create(w, h) {
    var out = new Bytes();
    var prev = null;

    // Header + logical screen with a 256-colour global palette.
    out.str("GIF89a");
    out.word(w); out.word(h);
    out.byte(0xf7); out.byte(0); out.byte(0);
    PALETTE.forEach(function (c) { out.byte(c[0]); out.byte(c[1]); out.byte(c[2]); });
    // Loop forever.
    out.byte(0x21); out.byte(0xff); out.byte(11); out.str("NETSCAPE2.0"); out.byte(3); out.byte(1); out.word(0); out.byte(0);

    return {
      /** Add a frame from RGBA data. delay in 1/100 s. */
      addFrame: function (rgba, delay) {
        var n = w * h, idx = new Uint8Array(n);
        for (var i = 0, j = 0; i < n; i++, j += 4) idx[i] = nearest(rgba[j], rgba[j + 1], rgba[j + 2]);
        var px = idx;
        if (prev) {
          px = new Uint8Array(n);
          for (i = 0; i < n; i++) px[i] = idx[i] === prev[i] ? TRANSPARENT : idx[i];
        }
        // Graphic control: keep the previous frame, transparent index for unchanged pixels.
        out.byte(0x21); out.byte(0xf9); out.byte(4);
        out.byte(prev ? 0x05 : 0x04); out.word(delay); out.byte(TRANSPARENT); out.byte(0);
        // Image descriptor (full frame, global palette).
        out.byte(0x2c); out.word(0); out.word(0); out.word(w); out.word(h); out.byte(0);
        lzw(out, px);
        prev = idx;
      },
      /** Close the file and return it. */
      finish: function (name) {
        out.byte(0x3b);
        return new File([out.buf.slice(0, out.len)], name, { type: "image/gif" });
      },
    };
  }

  return { create: create };
})();
