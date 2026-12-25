/* ==========================================================================
   slides.js — the briefing slides (slides.html), behind the organiser code.
   - Draws the course maps from js/course.js
   - Navigation: tap, swipe, keyboard / clicker, progress bar, #number in the URL
   - Full screen mode with nothing but the slide
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var stage = $("stage");
  var wipe = $("wipe");
  var slides = Array.prototype.slice.call(stage.querySelectorAll(".slide"));
  var current = -1;
  var swapTimer = null;
  var exitTimer = null;

  /* ------------------------------------------------------------------------
     Course maps: <div data-map="full"> or <div data-map="split">
     ------------------------------------------------------------------------ */
  var C = BY.COURSE;
  var DRAW_MS = 2600;   // time to draw the whole course
  var WAVE_MS = 2400;   // time for the arrows to light up from start to finish
  var CALM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  function path(points, cls, delay, ms) {
    return '<path class="' + cls + '" pathLength="1" style="--d:' + delay + ";--t:" + ms + 'ms" d="M' +
      points.map(function (p) { return p.join(" "); }).join("L") + '"/>';
  }
  function dot(p, cls, delay) {
    return '<circle class="' + cls + ' in-pop" style="--d:' + delay + '" cx="' + p[0] + '" cy="' + p[1] + '" r="30"/>';
  }

  /* The point at `metres` along a line, and how far along it is (0 to 1). */
  function along(points, metres) {
    var total = 0;
    var found = null;
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i];
      var d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!found && d && total + d >= metres) {
        var k = (metres - total) / d;
        found = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      }
      total += d;
    }
    return { at: found, part: metres / total };
  }

  /* Arrows in the running direction. They pop up as the line reaches them,
     then light up one after the other, again and again. */
  function arrows(points, list, delay, ms) {
    return list.map(function (m) {
      var spot = along(points, m);
      var a = along(points, m - 20).at, b = along(points, m + 20).at;
      var angle = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
      return '<g transform="translate(' + spot.at.map(Math.round).join(" ") + ") rotate(" + Math.round(angle) + ')">' +
        '<polygon class="arr" points="-32,-36 40,0 -32,36" style="--d:' + Math.round(delay + spot.part * ms) +
        ";--w:" + Math.round(DRAW_MS + 600 + spot.part * WAVE_MS) + '"/></g>';
    }).join("");
  }

  function drawMap(el) {
    var kind = el.getAttribute("data-map");
    var half = DRAW_MS / 2;
    var h = "";
    if (kind === "split") {
      var j1 = C.junction[0], j2 = C.junction[1];
      var outer = C.points.slice(0, j1 + 1).concat(C.points.slice(j2));
      var inner = C.points.slice(j1, j2 + 1);
      h += path(outer, "l", 200, half) + path(inner, "o", 200 + half, half);
      h += arrows(outer, C.arrows.outer, 200, half) + arrows(inner, C.arrows.inner, 200 + half, half);
      h += dot(C.points[j1], "dot-c", 200 + half);
    } else if (kind === "runners") {
      h += path(C.points, "o", 200, DRAW_MS / 2);
      h += runners();
    } else {
      h += path(C.points, "o", 200, DRAW_MS);
      h += arrows(C.points, C.arrows.full, 200, DRAW_MS);
      C.toilets.forEach(function (m) {
        var spot = along(C.points, m);
        h += '<text class="in-pop" style="--d:' + Math.round(200 + spot.part * DRAW_MS) + '" x="' +
          Math.round(spot.at[0]) + '" y="' + Math.round(spot.at[1]) + '">💩</text>';
      });
      h += dot(C.points[0], "dot-l", 100);
    }
    el.innerHTML = '<svg aria-hidden="true" viewBox="-50 -50 ' + (C.width + 100) + " " + (C.height + 100) + '">' + h + "</svg>";
  }

  /* Last slide: dots that keep running round the course. */
  function runners() {
    if (CALM) return dot(C.points[0], "dot-l", 100);
    var d = "M" + C.points.map(function (p) { return p.join(" "); }).join("L");
    return ["dot-l", "dot-c", "dot-l", "dot-c", "dot-l"].map(function (cls, i) {
      return '<g><circle class="' + cls + ' in-pop" style="--d:' + (1500 + i * 120) + '" r="34"/>' +
        '<animateMotion dur="' + (9 + i * 1.3) + 's" begin="-' + i * 1.7 + 's" repeatCount="indefinite" path="' + d + '"/></g>';
    }).join("");
  }

  /* Last slide: the word letter by letter, then a wave through it. */
  function renderThanks() {
    $("dThanks").setAttribute("aria-label", BY.t("dk13_thanks"));
    $("dThanks").innerHTML = BY.t("dk13_thanks").split("").map(function (ch, i) {
      return '<span aria-hidden="true" style="--d:' + (200 + i * 90) + ";--w:" + (1600 + i * 110) + '">' + BY.esc(ch) + "</span>";
    }).join("");
  }

  /* Last slide: flat sticker shapes bursting out once. */
  function renderBurst() {
    var h = "";
    for (var i = 0; i < 44; i++) {
      var angle = Math.PI * 2 * i / 44;
      var far = 34 + (i * 37 % 40);
      h += '<i class="c' + i % 3 + '" style="--x:' + (Math.cos(angle) * far * 1.3).toFixed(1) + "rem;--y:" +
        (Math.sin(angle) * far * .8).toFixed(1) + "rem;--r:" + (i * 97 % 720 - 360) + "deg;--d:" + (700 + i * 53 % 200) + '"></i>';
    }
    $("dBurst").innerHTML = h;
  }
  renderBurst();
  stage.querySelectorAll("[data-map]").forEach(drawMap);

  /* ------------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------------ */
  $("dDots").innerHTML = slides.map(function () { return '<button type="button"></button>'; }).join("");
  var dots = Array.prototype.slice.call($("dDots").children);

  function showSlide() {
    slides.forEach(function (s, i) { s.hidden = i !== current; });
  }

  function go(n) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    if (n === current) return;
    var first = current < 0;
    var back = n < current;
    current = n;
    history.replaceState(null, "", "#" + (n + 1));
    renderNav();
    BY.music.teaser(n === slides.length - 1);   // the song plays during the questions
    if (first) { showSlide(); return; }

    BY.sound.play("nav");
    clearTimeout(swapTimer);
    if (!wipe.animate || CALM) { showSlide(); return; }
    wipe.classList.toggle("alt", n % 2 === 0);
    wipe.getAnimations().forEach(function (a) { a.cancel(); });
    var from = back ? 120 : -120;
    wipe.animate([
      { transform: "translateX(" + from + "%) skewX(-12deg)", easing: "ease-in" },
      { transform: "translateX(0) skewX(-12deg)", easing: "ease-out" },
      { transform: "translateX(" + -from + "%) skewX(-12deg)" },
    ], { duration: 480 });
    swapTimer = setTimeout(showSlide, 240);   // the block covers the slide at half time
  }
  function next() { go(current + 1); }
  function prev() { go(current - 1); }

  function renderNav() {
    dots.forEach(function (d, i) {
      d.classList.toggle("done", i < current);
      if (i === current) d.setAttribute("aria-current", "true"); else d.removeAttribute("aria-current");
      d.setAttribute("aria-label", BY.t("dk_goto", { n: i + 1 }));
    });
    $("dCount").textContent = (current + 1) + " / " + slides.length;
    $("dPrev").disabled = current === 0;
    $("dNext").disabled = current === slides.length - 1;
    $("dPrev").setAttribute("aria-label", BY.t("dk_prev"));
    $("dNext").setAttribute("aria-label", BY.t("dk_next"));
    $("dFull").setAttribute("aria-label", BY.t("dk_full"));
    $("dExit").setAttribute("aria-label", BY.t("dk_exit"));
  }

  $("dPrev").addEventListener("click", prev);
  $("dNext").addEventListener("click", next);
  dots.forEach(function (d, i) { d.addEventListener("click", function () { go(i); }); });

  /* Tap the left third to go back, anywhere else to go on. Swipes work too. */
  var downX = null;
  stage.addEventListener("pointerdown", function (e) { downX = e.button === 0 ? e.clientX : null; });
  stage.addEventListener("pointercancel", function () { downX = null; });
  stage.addEventListener("pointerup", function (e) {
    if (downX == null) return;
    var dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) > 40) { if (dx < 0) next(); else prev(); return; }
    var box = stage.getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) prev(); else next();
  });

  /* Keyboard and presentation clickers (they send Page Up / Page Down). */
  document.addEventListener("keydown", function (e) {
    if ($("content").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === " " || e.key === "Enter") && e.target.closest("button, a")) return;
    switch (e.key) {
      case "ArrowRight": case "ArrowDown": case "PageDown": case " ": case "Enter": next(); break;
      case "ArrowLeft": case "ArrowUp": case "PageUp": case "Backspace": prev(); break;
      case "Home": go(0); break;
      case "End": go(slides.length - 1); break;
      case "f": case "F": present(!root.classList.contains("presenting")); break;
      case "Escape": present(false); break;
      default: return;
    }
    e.preventDefault();
  });

  window.addEventListener("hashchange", function () { if (current >= 0) go(fromHash()); });
  function fromHash() { return (parseInt(location.hash.slice(1), 10) || 1) - 1; }

  /* ------------------------------------------------------------------------
     Full screen. Where the browser has no full screen (iPhone), the slide
     still takes the whole page.
     ------------------------------------------------------------------------ */
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement; }

  function present(on) {
    root.classList.toggle("presenting", on);
    var fn = on ? root.requestFullscreen || root.webkitRequestFullscreen
      : fsElement() && (document.exitFullscreen || document.webkitExitFullscreen);
    if (!fn) return;
    var p = fn.call(on ? root : document);
    if (p && p.catch) p.catch(function () { /* refused: the page view is enough */ });
  }
  $("dFull").addEventListener("click", function () { $("dFull").blur(); present(true); });
  $("dExit").addEventListener("click", function () { present(false); });
  ["fullscreenchange", "webkitfullscreenchange"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (!fsElement()) root.classList.remove("presenting"); });
  });

  /* The ✕ only shows for a moment after a move or a tap. */
  function showExit() {
    root.classList.add("show-exit");
    clearTimeout(exitTimer);
    exitTimer = setTimeout(function () { root.classList.remove("show-exit"); }, 2000);
  }
  window.addEventListener("pointermove", showExit, { passive: true });
  window.addEventListener("pointerup", showExit, { passive: true });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function renderText() { renderNav(); renderThanks(); }
  BY.boot(renderText);
  BY.music.attach(function () { return null; });   // no departure music here, only the teaser
  renderThanks();

  BY.auth.gate({
    area: "org",
    hashKey: "organiserCodeHash",
    lockEl: $("lock"),
    contentEl: $("content"),
    keepOpen: true,
    onUnlock: function () { if (current < 0) go(fromHash()); },
  });
})();
