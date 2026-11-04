/* ==========================================================================
   medal.js — each runner's medal.
   - BY.medal.html(row): the animated on-screen medal (CSS in style.css, 16d)
   - BY.medal.gif(row): an animated GIF of the medal with the runner's stats:
     it drops in, swings, shines, then the stats appear. Saved / AirDropped /
     sent from the tablet like a photo (encoder in gif.js).
   - BY.medal.save(files): opens the share menu (iPad, Android), or downloads.
   Places are never shown. Only the last runner standing gets a special,
   shiny medal ("LAST SOUL STANDING").
   `row` is one entry of BY.ranking(): { p, stats }.
   ========================================================================== */
window.BY = window.BY || {};

BY.medal = (function () {
  /* The drawing is designed at 1080×1760 and exported at SCALE (GIF size). */
  var W = 1080, H = 1760;
  var SCALE = 0.6;             // 648×1056 GIF: sharp on phones, light to make
  var FPS = 10;                // frames per second
  var DURATION = 2.8;          // seconds of animation (normal medal)
  var DURATION_WINNER = 3.8;   // a bit longer for the sparkles
  var HOLD = 300;              // last frame stays 3 s before the GIF loops (1/100 s)
  var RIM_TEXT = "CHICOUF BACKYARD"; // engraved around the top of every medal

  var C = { bg: "#101010", lime: "#d4ff3a", orange: "#ff5a1f", off: "#f4f1ea", muted: "#bdb8ab", rule: "#333" };
  var HEAD = '"Archivo Black", "Arial Black", sans-serif';
  var BODY = '"Archivo", Arial, sans-serif';

  function isWinner(row) { var w = BY.lastStanding(); return !!w && w.id === row.p.id; }

  /* The race date (first departure, or today). */
  function raceDate() { var d = BY.state.departures[0]; return new Date(d ? d.at : Date.now()); }
  function shortDate() {
    var d = raceDate();
    return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear();
  }
  function longDate() {
    return raceDate().toLocaleDateString(BY.lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" });
  }

  /* Personal lines: "A tenu 5 heures debout", "2 grandes · 1 petite". */
  function hoursLine(row) { return BY.t(row.stats.loops === 1 ? "hours_1" : "hours_n", { n: row.stats.loops }); }
  function splitLine(row) {
    var s = row.stats;
    return BY.t(s.big === 1 ? "big_1" : "big_n", { n: s.big }) + " · " + BY.t(s.small === 1 ? "small_1" : "small_n", { n: s.small });
  }

  /* Sticker at the top: the edition if set, else the date. */
  function topSticker() { return (BY.state.config.edition || longDate()).toUpperCase(); }

  /* Footer: date · place · number of runners. */
  function footerLine() {
    var parts = [longDate()];
    if (BY.state.config.location) parts.push(BY.state.config.location);
    parts.push(BY.t("runners_started", { n: BY.state.participants.length }));
    return parts.join(" · ").toUpperCase();
  }

  /** The four stat boxes. */
  function statBoxes(row) {
    var s = row.stats;
    return [
      [BY.t("distance"), BY.fmtKm(s.km)],
      [BY.t("time_on_course"), s.totalMs ? BY.fmtDuration(s.totalMs) : "—"],
      [BY.t("avg_loop"), s.avgMs ? BY.fmtDuration(s.avgMs) : "—"],
      [BY.t("best_loop"), s.bestMs ? BY.fmtDuration(s.bestMs) : "—"],
    ];
  }

  /** One bar per loop: { n, type, ms, best }. Height = loop time out of 60 min. */
  function bars(row) {
    var best = row.stats.bestMs;
    return row.p.history.map(function (h) {
      var ms = h.credited ? null : BY.loopMs(h);
      return { n: h.loopNumber, type: h.type, ms: ms, best: ms != null && ms === best };
    });
  }
  function barHeight(ms) { return ms == null ? 1 : Math.max(0.12, Math.min(1, ms / 3600000)); }

  /* ------------------------------------------------------------------------
     On-screen medal (HTML)
     ------------------------------------------------------------------------ */
  function html(row) {
    var win = isWinner(row);
    var lbl = BY.t(row.stats.loops === 1 ? "loop_1" : "loops");
    var h = '<div class="medal-wrap' + (win ? " winner" : "") + '">';
    if (win) h += '<div class="medal-rays play"></div><div class="medal-sparkles play"><i></i><i></i><i></i><i></i><i></i><i></i></div>';
    h += '<div class="medal' + (win ? " winner" : "") + ' play">' +
      '<div class="medal-ribbon"><span></span><span></span></div>' +
      '<div class="medal-disc">' +
      // Engraved rim text (top) and date (bottom)
      '<svg class="medal-rim" viewBox="0 0 220 220" aria-hidden="true">' +
      '<path id="rimTop" d="M 30,110 A 80,80 0 0,1 190,110" fill="none"/>' +
      '<path id="rimBottom" d="M 18,110 A 92,92 0 0,0 202,110" fill="none"/>' +
      '<text><textPath href="#rimTop" startOffset="50%" text-anchor="middle">' + RIM_TEXT + "</textPath></text>" +
      '<text><textPath href="#rimBottom" startOffset="50%" text-anchor="middle">★ ' + shortDate() + " ★</textPath></text></svg>" +
      '<div class="medal-num">' + row.stats.loops + '</div><div class="medal-lbl">' + BY.esc(lbl) + "</div></div>" +
      "</div></div>";
    h += '<h2 class="medal-name">' + BY.esc(row.p.name) + "</h2>";
    h += '<p class="medal-hours">' + BY.esc(hoursLine(row)) + "</p>";
    if (win) h += '<div class="tags" style="text-align:center"><span class="tag lime winner-tag play">' + BY.esc(BY.t("winner")) + "</span></div>";
    var ms = BY.allMilestones(row.p);
    if (ms.length) h += '<div class="tags medal-ms">' + ms.map(function (m, i) {
      return '<span class="tag ' + (i % 2 ? "orange" : "") + '">' + BY.esc(BY.milestoneText(m)) + "</span>";
    }).join(" ") + "</div>";

    // "Ta course": one bar per loop
    var list = bars(row);
    h += '<div class="race-chart medal-stats play"><div class="section-label"><span>' + BY.esc(BY.t("your_race")) + "</span><span>" +
      BY.esc(splitLine(row)) + "</span></div>";
    h += list.length ? '<div class="race-bars">' + list.map(function (b) {
      return '<span class="bar ' + b.type + (b.ms == null ? " credited" : "") + (b.best ? " best" : "") + '" style="height:' +
        Math.round(barHeight(b.ms) * 100) + '%"><i>' + b.n + "</i></span>";
    }).join("") + "</div>" : '<p class="note">—</p>';
    h += "</div>";

    h += '<div class="stat-grid medal-stats play">' + statBoxes(row).map(function (b, i) {
      return '<div class="stat-cell"><span class="k">' + BY.esc(b[0]) + '</span><span class="v' + (i === 0 ? " lime" : "") + '">' + BY.esc(b[1]) + "</span></div>";
    }).join("") + "</div>";
    h += '<p class="medal-footer">' + BY.esc(footerLine()) + "</p>";
    return h;
  }

  /* ------------------------------------------------------------------------
     Drawing one frame at time t (seconds)
     ------------------------------------------------------------------------ */

  /* Wait for the web fonts so the canvas uses them (cached, so works offline). */
  function fontsReady() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('80px "Archivo Black"'),
      document.fonts.load('800 30px "Archivo"'),
      document.fonts.load('600 30px "Archivo"'),
    ]).catch(function () {});
  }

  /* Largest font size (up to `size`) that fits `text` in `maxW`. */
  function fit(ctx, text, maxW, size, family, weight) {
    var s = size;
    do { ctx.font = (weight || "") + " " + s + "px " + family; s -= 2; } while (ctx.measureText(text).width > maxW && s > 12);
  }

  /* Letter-spaced text (canvas letterSpacing isn't supported everywhere). Draws left-aligned. */
  function measureSpaced(ctx, text, sp) { return ctx.measureText(text).width + sp * (text.length - 1); }
  function fillSpaced(ctx, text, x, y, sp) {
    ctx.textAlign = "left";
    for (var i = 0; i < text.length; i++) { ctx.fillText(text[i], x, y); x += ctx.measureText(text[i]).width + sp; }
  }
  function fillSpacedCenter(ctx, text, cx, y, sp) { fillSpaced(ctx, text, cx - measureSpaced(ctx, text, sp) / 2, y, sp); }

  /* Text along a circle. top=true: over the top, reading left to right;
     top=false: under the bottom, reading left to right. */
  function arcText(ctx, text, cx, cy, radius, top, sp) {
    var total = 0, widths = [];
    for (var i = 0; i < text.length; i++) { widths[i] = ctx.measureText(text[i]).width; total += widths[i] + (i ? sp : 0); }
    var dir = top ? 1 : -1;
    var a = (top ? -Math.PI / 2 : Math.PI / 2) - dir * (total / radius) / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = top ? "alphabetic" : "top";
    for (i = 0; i < text.length; i++) {
      var half = widths[i] / 2 / radius;
      a += dir * half;
      ctx.save();
      ctx.translate(cx + radius * Math.cos(a), cy + radius * Math.sin(a));
      ctx.rotate(a + dir * Math.PI / 2);
      ctx.fillText(text[i], 0, 0);
      ctx.restore();
      a += dir * (half + sp / radius);
    }
  }

  /* A rotated sticker with black uppercase text, like the sheets. */
  function sticker(ctx, text, x, y, bg, angle, size, scale) {
    ctx.save();
    ctx.font = "800 " + size + "px " + BODY;
    var tw = measureSpaced(ctx, text, 4);
    ctx.translate(x, y);
    ctx.rotate(angle * Math.PI / 180);
    if (scale != null) ctx.scale(scale, scale);
    ctx.fillStyle = bg;
    ctx.fillRect(-tw / 2 - 26, -size * 0.95, tw + 52, size * 1.9);
    ctx.fillStyle = C.bg;
    ctx.textBaseline = "middle";
    fillSpaced(ctx, text, -tw / 2, 0, 4);
    ctx.restore();
  }

  /* Several stickers side by side, centred, alternating colours and angles. */
  function stickerRow(ctx, texts, y, size, scale) {
    ctx.font = "800 " + size + "px " + BODY;
    var pad = 52, gap = 18;
    var widths = texts.map(function (t) { return measureSpaced(ctx, t, 4) + pad; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (texts.length - 1);
    var x = W / 2 - total / 2;
    texts.forEach(function (t, i) {
      sticker(ctx, t, x + widths[i] / 2, y, [C.off, C.orange, C.lime][i % 3], [-1.2, 1, 0.6][i % 3], size, scale);
      x += widths[i] + gap;
    });
  }

  function ease(x) { return x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x); }

  /* Medal swing: [time, angle (deg), drop offset (px)], eased between keys. */
  var SWING = [[0, -14, -1000], [0.58, 9, 0], [0.85, -5, 0], [1.07, 2, 0], [1.3, 0, 0]];
  function swingAt(t) {
    for (var i = 1; i < SWING.length; i++) {
      if (t <= SWING[i][0]) {
        var a = SWING[i - 1], b = SWING[i], k = ease((t - a[0]) / (b[0] - a[0]));
        return { angle: a[1] + (b[1] - a[1]) * k, dy: a[2] + (b[2] - a[2]) * k };
      }
    }
    return { angle: 0, dy: 0 };
  }

  /* Pop-in scale for something appearing at `start`: 0 → 1.12 → 1. */
  function popAt(t, start) {
    var k = (t - start) / 0.3;
    if (k <= 0) return 0;
    if (k >= 1) return 1;
    return k < 0.6 ? ease(k / 0.6) * 1.12 : 1.12 - 0.12 * ease((k - 0.6) / 0.4);
  }

  /* A 4-point sparkle star. */
  function star(ctx, x, y, r, color) {
    if (r <= 0.5) return;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.22, y - r * 0.22); ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * 0.22, y + r * 0.22); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.22, y + r * 0.22);
    ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.22, y - r * 0.22);
    ctx.closePath(); ctx.fill();
  }

  var SPARKLES = [[-310, -130, 0], [310, -70, 0.5], [-270, 200, 1.1], [290, 240, 1.6], [-130, -310, 2.1], [160, -300, 0.8]];

  /* The medal itself (ribbon + disc + engraving + loop count), any size.
     Used by the GIF (r = 215) and the group poster (smaller medals). */
  function drawMedal(ctx, cx, cy, r, ribbonTop, row, win) {
    var k = r / 215;
    ctx.fillStyle = C.orange;
    ctx.beginPath(); ctx.moveTo(cx - 150 * k, ribbonTop); ctx.lineTo(cx - 40 * k, ribbonTop); ctx.lineTo(cx + 20 * k, cy - r + 20 * k); ctx.lineTo(cx - 90 * k, cy - r + 20 * k); ctx.fill();
    ctx.fillStyle = C.lime;
    ctx.beginPath(); ctx.moveTo(cx + 40 * k, ribbonTop); ctx.lineTo(cx + 150 * k, ribbonTop); ctx.lineTo(cx + 90 * k, cy - r + 20 * k); ctx.lineTo(cx - 20 * k, cy - r + 20 * k); ctx.fill();

    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = win ? C.lime : C.off; ctx.fill();
    ctx.lineWidth = 14 * k; ctx.strokeStyle = win ? C.orange : C.lime; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 68 * k, 0, Math.PI * 2); ctx.lineWidth = Math.max(2, 4 * k); ctx.strokeStyle = C.bg;
    ctx.setLineDash([12 * k, 9 * k]); ctx.stroke(); ctx.setLineDash([]);

    // Engraved rim: event name over the top, date under the bottom.
    ctx.fillStyle = C.bg;
    ctx.font = Math.round(30 * k) + "px " + HEAD;
    arcText(ctx, RIM_TEXT, cx, cy, r - 50 * k, true, 3 * k);
    ctx.font = "800 " + Math.round(24 * k) + "px " + BODY;
    arcText(ctx, "★ " + shortDate() + " ★", cx, cy, r - 50 * k, false, 3 * k);

    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "center";
    fit(ctx, String(row.stats.loops), r * 1.1, Math.round(150 * k), HEAD);
    ctx.fillText(String(row.stats.loops), cx, cy + 40 * k);
    ctx.font = "800 " + Math.round(26 * k) + "px " + BODY;
    fillSpacedCenter(ctx, BY.t(row.stats.loops === 1 ? "loop_1" : "loops").toUpperCase(), cx, cy + 90 * k, 4 * k);
  }

  /* Turning rays behind the last runner standing. */
  function drawRays(ctx, cx, cy, radius, angle) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (var i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? "rgba(212,255,58,.22)" : "rgba(255,90,31,.22)";
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, (i / 16) * Math.PI * 2, ((i + 0.5) / 16) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  function drawFrame(ctx, row, t, win) {
    var cx = W / 2, cy = 700, r = 215, pivotY = 345;

    // Background + dot grid
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(212,255,58,.12)";
    for (var gx = 11; gx < W; gx += 23) for (var gy = 11; gy < H; gy += 23) ctx.fillRect(gx, gy, 3, 3);

    // Winner: turning rays behind everything, growing in after the drop.
    if (win) {
      var grow = ease((t - 0.5) / 0.6);
      if (grow > 0) drawRays(ctx, cx, cy, 420 * grow, t * 0.35);
    }

    // Top sticker (edition or date) + event title
    sticker(ctx, topSticker(), cx, 80, C.lime, -2, 28);
    ctx.textBaseline = "alphabetic";
    ctx.font = "82px " + HEAD;
    var a = "LA BACKYARD ", b = "DES";
    var wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
    var x0 = cx - (wa + wb) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = C.off; ctx.fillText(a, x0, 225);
    ctx.fillStyle = C.orange; ctx.fillText(b, x0 + wa, 225);
    ctx.textAlign = "center";
    ctx.fillStyle = C.lime; ctx.fillText("CHICOUFS", cx, 305);

    // Medal (ribbon + disc), swinging from the top of the ribbon.
    var sw = swingAt(t);
    ctx.save();
    ctx.translate(cx, pivotY + sw.dy);
    ctx.rotate(sw.angle * Math.PI / 180);
    ctx.translate(-cx, -pivotY);

    drawMedal(ctx, cx, cy, r, pivotY, row, win);

    // Shine sweeping across the disc (twice for the winner).
    [[1.1, 1.9]].concat(win ? [[2.6, 3.3]] : []).forEach(function (s) {
      var k = (t - s[0]) / (s[1] - s[0]);
      if (k <= 0 || k >= 1) return;
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r - 7, 0, Math.PI * 2); ctx.clip();
      ctx.translate(cx - r * 1.6 + r * 3.2 * ease(k), cy);
      ctx.rotate(20 * Math.PI / 180);
      ctx.fillStyle = win ? "rgba(244,241,234,.6)" : "rgba(212,255,58,.55)";
      ctx.fillRect(-r * 0.22, -r * 1.5, r * 0.44, r * 3);
      ctx.restore();
    });
    ctx.restore();

    // Winner: twinkling sparkles around the medal.
    if (win && t > 0.9) {
      SPARKLES.forEach(function (sp, i) {
        var phase = (t - 0.9) * 2.6 + sp[2];
        var size = Math.max(0, Math.sin(phase * Math.PI)) * (i % 2 ? 26 : 38);
        star(ctx, cx + sp[0], cy + sp[1], size, i % 3 === 0 ? C.off : C.lime);
      });
    }

    // Name + "A tenu N heures debout" (+ winner sticker)
    var ns = popAt(t, 0.9);
    if (ns > 0) {
      ctx.save();
      ctx.translate(cx, 1010);
      ctx.scale(ns, ns);
      ctx.fillStyle = C.off;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      fit(ctx, row.p.name.toUpperCase(), W - 140, 96, HEAD);
      ctx.fillText(row.p.name.toUpperCase(), 0, 0);
      ctx.restore();
    }
    if (t >= 1.1) {
      ctx.fillStyle = C.lime;
      ctx.font = "800 30px " + BODY;
      ctx.textBaseline = "alphabetic";
      fillSpacedCenter(ctx, hoursLine(row).toUpperCase(), cx, 1062, 3);
    }
    if (win) {
      var ws = popAt(t, 1.5);
      if (ws > 0) sticker(ctx, BY.t("winner").toUpperCase(), cx, 1118, C.lime, -1.5, 30, ws);
    }
    // Milestones reached (marathon, 10 loops…) as a row of stickers.
    var msList = BY.allMilestones(row.p).map(function (m) { return BY.milestoneText(m).toUpperCase(); });
    var mss = popAt(t, 1.7);
    if (msList.length && mss > 0) stickerRow(ctx, msList, win ? 1176 : 1118, 22, mss);

    // "Ta course": one bar per loop, growing one after the other.
    var chartTop = 1220, chartH = 145, x1 = 90, x2 = W - 90;
    if (t >= 1.3) {
      ctx.fillStyle = C.rule; ctx.fillRect(x1, chartTop, x2 - x1, 2);
      ctx.textBaseline = "top";
      ctx.fillStyle = C.muted; ctx.font = "26px " + HEAD;
      fillSpaced(ctx, BY.t("your_race").toUpperCase(), x1, chartTop + 14, 1);
      ctx.textAlign = "right"; ctx.font = "600 24px " + BODY; ctx.fillStyle = C.off;
      ctx.fillText(splitLine(row), x2, chartTop + 16);
      var list = bars(row), base = chartTop + 70 + chartH;
      var gap = list.length > 20 ? 4 : 8;
      var bw = Math.min(64, (x2 - x1 - gap * (list.length - 1)) / Math.max(1, list.length));
      var bx0 = cx - (bw * list.length + gap * (list.length - 1)) / 2;
      list.forEach(function (b, i) {
        var grow = ease((t - 1.4 - i * 0.06) / 0.35);
        if (grow <= 0) return;
        var hgt = chartH * barHeight(b.ms) * grow, x = bx0 + i * (bw + gap);
        ctx.fillStyle = b.type === "small" ? C.lime : C.orange;
        if (b.ms == null) { ctx.lineWidth = 3; ctx.strokeStyle = ctx.fillStyle; ctx.strokeRect(x + 1.5, base - hgt + 1.5, bw - 3, hgt - 3); }
        else ctx.fillRect(x, base - hgt, bw, hgt);
        if (b.best && grow >= 1) star(ctx, x + bw / 2, base - hgt - 20, 16, C.off);
        if (bw >= 22) {
          ctx.fillStyle = C.muted; ctx.font = "800 " + (bw >= 40 ? 20 : 15) + "px " + BODY;
          ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(String(b.n), x + bw / 2, base + 8);
        }
      });
      if (!list.length) { ctx.fillStyle = C.muted; ctx.textAlign = "center"; ctx.font = "30px " + HEAD; ctx.fillText("—", cx, base - 60); }
    }

    // Stats: 2 × 2 boxes, appearing one after the other.
    var gx0 = 90, gy0 = 1485, cw = (W - 180 - 20) / 2, ch = 92;
    statBoxes(row).forEach(function (bx, i) {
      if (t < 1.6 + i * 0.12) return;
      var x = gx0 + (i % 2) * (cw + 20), y = gy0 + Math.floor(i / 2) * (ch + 14);
      ctx.lineWidth = 3; ctx.strokeStyle = i === 0 ? C.lime : C.off; ctx.strokeRect(x, y, cw, ch);
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = C.muted; ctx.font = "800 20px " + BODY;
      fillSpaced(ctx, bx[0].toUpperCase(), x + 22, y + 16, 2);
      ctx.fillStyle = i === 0 ? C.lime : C.off; ctx.font = "40px " + HEAD;
      ctx.textAlign = "left"; ctx.fillText(bx[1], x + 22, y + 44);
    });

    // Footer: date · place · runners at the start (static)
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = C.muted;
    fit(ctx, footerLine(), W - 120, 22, BODY, "800");
    ctx.fillText(footerLine(), cx, H - 32);
  }

  /* ------------------------------------------------------------------------
     Group poster: everyone on one picture (PNG), the last runner standing in
     the middle, race totals at the bottom. Height grows with the group.
     ------------------------------------------------------------------------ */
  function posterCanvas() {
    var rows = BY.ranking();
    var winner = BY.lastStanding();
    var champ = winner ? rows.filter(function (r) { return r.p.id === winner.id; })[0] : null;
    var others = rows.filter(function (r) { return r !== champ; });

    var cols = others.length <= 2 ? Math.max(1, others.length) : others.length <= 6 ? 3 : 4;
    var cellW = (W - 120) / cols;
    var mr = Math.min(105, cellW * 0.3);             // mini medal radius
    var cellH = mr * 1.2 + mr * 2 + 130;             // ribbon + disc + name + km
    var gridRows = Math.ceil(others.length / cols);
    var top = 420;
    var champH = champ ? 700 : 0;
    var hgt = top + champH + gridRows * cellH + 300;

    var cv = document.createElement("canvas");
    cv.width = W; cv.height = Math.round(hgt);
    var ctx = cv.getContext("2d");
    var cx = W / 2;

    // Background + dot grid
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, hgt);
    ctx.fillStyle = "rgba(212,255,58,.12)";
    for (var gx = 11; gx < W; gx += 23) for (var gy = 11; gy < hgt; gy += 23) ctx.fillRect(gx, gy, 3, 3);

    // Header: sticker, title, date · place · runners
    sticker(ctx, topSticker(), cx, 80, C.lime, -2, 28);
    ctx.textBaseline = "alphabetic";
    ctx.font = "82px " + HEAD;
    var a = "LA BACKYARD ", b = "DES";
    var wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, x0 = cx - (wa + wb) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = C.off; ctx.fillText(a, x0, 225);
    ctx.fillStyle = C.orange; ctx.fillText(b, x0 + wa, 225);
    ctx.textAlign = "center";
    ctx.fillStyle = C.lime; ctx.fillText("CHICOUFS", cx, 305);
    ctx.fillStyle = C.muted;
    fit(ctx, footerLine(), W - 120, 24, BODY, "800");
    ctx.fillText(footerLine(), cx, 365);

    // The last runner standing, big, with rays
    if (champ) {
      var r = 165, ribbonTop = top + 30, cy = ribbonTop + r * 1.65;
      drawRays(ctx, cx, cy, 330, 0.2);
      drawMedal(ctx, cx, cy, r, ribbonTop, champ, true);
      ctx.fillStyle = C.off; ctx.textAlign = "center";
      fit(ctx, champ.p.name.toUpperCase(), W - 160, 84, HEAD);
      ctx.fillText(champ.p.name.toUpperCase(), cx, cy + r + 95);
      sticker(ctx, BY.t("winner").toUpperCase(), cx, cy + r + 150, C.lime, -1.5, 28);
      ctx.fillStyle = C.lime; ctx.font = "800 26px " + BODY;
      fillSpacedCenter(ctx, (BY.fmtKm(champ.stats.km) + " · " + hoursLine(champ)).toUpperCase(), cx, cy + r + 215, 2);
    }

    // Everyone else: a grid of mini medals with name and km
    var gy0 = top + champH;
    others.forEach(function (row, i) {
      var col = i % cols, line = Math.floor(i / cols);
      var inLine = Math.min(cols, others.length - line * cols);       // centre a short last line
      var lineX = cx - (inLine * cellW) / 2;
      var mx = lineX + col * cellW + cellW / 2;
      var ribbonTop = gy0 + line * cellH + 10;
      var my = ribbonTop + mr * 1.2 + mr;
      drawMedal(ctx, mx, my, mr, ribbonTop, row, false);
      ctx.fillStyle = C.off; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
      fit(ctx, row.p.name.toUpperCase(), cellW - 24, 40, HEAD);
      ctx.fillText(row.p.name.toUpperCase(), mx, my + mr + 58);
      ctx.fillStyle = C.lime; ctx.font = "800 24px " + BODY;
      ctx.fillText(BY.fmtKm(row.stats.km), mx, my + mr + 94);
    });

    // Totals strip
    var tot = BY.raceTotals();
    var boxes = [[BY.t("total_km"), BY.fmtKm(tot.km)], [BY.t("total_loops"), String(tot.loops)],
      [BY.t("race_duration"), tot.durationMs ? BY.fmtDuration(tot.durationMs) : "—"]];
    var by = hgt - 230, bw = (W - 180 - 40) / 3;
    boxes.forEach(function (bx, i) {
      var x = 90 + i * (bw + 20);
      ctx.lineWidth = 3; ctx.strokeStyle = i === 0 ? C.lime : C.off; ctx.strokeRect(x, by, bw, 110);
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = C.muted; ctx.font = "800 18px " + BODY;
      fillSpaced(ctx, bx[0].toUpperCase(), x + 20, by + 18, 2);
      ctx.fillStyle = i === 0 ? C.lime : C.off;
      fit(ctx, bx[1], bw - 40, 40, HEAD);
      ctx.textAlign = "left"; ctx.fillText(bx[1], x + 20, by + 50);
    });
    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = C.muted; ctx.font = "800 22px " + BODY;
    ctx.fillText(BY.t("medal_footer").toUpperCase(), cx, hgt - 50);
    return cv;
  }

  /** Promise of the group poster as a PNG File. */
  function poster() {
    return fontsReady().then(function () {
      var cv = posterCanvas();
      return new Promise(function (resolve) {
        cv.toBlob(function (blob) { resolve(new File([blob], "backyard-des-chicoufs.png", { type: "image/png" })); }, "image/png");
      });
    });
  }

  /* ------------------------------------------------------------------------
     GIF
     ------------------------------------------------------------------------ */
  function slug(name) {
    return name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "runner";
  }

  /* Let the page breathe between frames (keeps taps responsive). */
  function yieldToPage() { return new Promise(function (res) { setTimeout(res, 0); }); }

  /** Promise of an animated GIF File for one runner's medal. */
  function gif(row) {
    var win = isWinner(row);
    var w = Math.round(W * SCALE), h = Math.round(H * SCALE);
    var cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    var ctx = cv.getContext("2d", { willReadFrequently: true });
    var frames = Math.round((win ? DURATION_WINNER : DURATION) * FPS);
    var enc = BY.gif.create(w, h);
    var delay = Math.round(100 / FPS);

    return fontsReady().then(function () {
      var i = 0;
      function step() {
        if (i > frames) return enc.finish("medaille-" + slug(row.p.name) + ".gif");
        ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
        drawFrame(ctx, row, i / FPS, win);
        enc.addFrame(ctx.getImageData(0, 0, w, h).data, i === frames ? HOLD : delay);
        i++;
        return yieldToPage().then(step);
      }
      return step();
    });
  }

  /* ------------------------------------------------------------------------
     Saving / sharing
     ------------------------------------------------------------------------ */

  /**
   * Save files: share menu if available (AirDrop / Photos / Messages on iPad),
   * otherwise a normal download. Must be called straight from a tap, so the
   * files are made in advance (see results.js).
   */
  function save(files) {
    if (!files.length) return Promise.resolve();
    if (navigator.canShare && navigator.share && navigator.canShare({ files: files })) {
      return navigator.share({ files: files, title: "La Backyard des Chicoufs" }).catch(function (e) {
        if (e && e.name === "AbortError") return; // closed the menu
        download(files);
      });
    }
    download(files);
    return Promise.resolve();
  }

  function download(files) {
    files.forEach(function (f, i) {
      setTimeout(function () {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(f);
        a.download = f.name;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }, i * 400);
    });
  }

  return { html: html, gif: gif, poster: poster, save: save, isWinner: isWinner };
})();
