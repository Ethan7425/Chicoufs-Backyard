/* ==========================================================================
   tv.js — the TV screen (tv.html): time left, loop number, next start.
   There is no backend, so a TV can't hear from the tablet. The screen works
   everything out from the start of loop 1: one loop every hour.
   - Set up on this screen (saved in its own localStorage key), or
   - if nothing is set here and this device runs the race, it follows that race.
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "backyard-tv-v1";     // { start: ISO of loop 1, loops: number }
  var DEFAULT_LOOPS = 8;
  var SOON_MS = 5 * 60 * 1000;    // orange for the last 5 minutes
  var GO_MS = 6000;               // how long DÉPART stays up
  var root = document.documentElement;
  var own = read();
  var toolsTimer = null;

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || "null");
      return c && BY.ts(c.start) ? c : null;
    } catch (e) { return null; }
  }
  function write(c) {
    own = c;
    try {
      if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY);
    } catch (e) { /* private mode: works until the page is closed */ }
    render();
  }

  /* One known start: { at, n, loops, next }. `next` is set when an organiser
     moved the following departure on this same device. */
  function anchor() {
    if (own) return { at: BY.ts(own.start), n: 1, loops: own.loops };
    var s = BY.state;
    var loops = s.config.loopLimit || DEFAULT_LOOPS;
    var last = s.departures[s.departures.length - 1];
    if (last) return { at: BY.ts(last.at), n: last.n, loops: loops, next: BY.ts(s.nextOverride) };
    var first = BY.ts(s.nextOverride || s.config.startTime);
    return first ? { at: first, n: 1, loops: loops } : null;
  }

  /* Where the race is at `now`: { loop (0 = not started), from, to, over }. */
  function where(a, now) {
    if (now < a.at) return { loop: 0, to: a.at, over: false };
    var from = a.at, to = a.next || a.at + BY.HOUR, n = a.n;
    if (now >= to) {
      var k = Math.floor((now - to) / BY.HOUR);
      from = to + k * BY.HOUR;
      to = from + BY.HOUR;
      n += k + 1;
    }
    return { loop: n, from: from, to: to, over: n > a.loops };
  }

  /* ------------------------------------------------------------------------
     Display
     ------------------------------------------------------------------------ */
  /* Only touch the page when something really changed. */
  function put(id, html) {
    var el = $(id);
    if (el._shown !== html) { el._shown = html; el.innerHTML = html; }
  }

  function render() {
    var now = Date.now();
    var a = anchor();
    var w = a && where(a, now);
    var left = w && !w.over ? w.to - now : null;
    var go = !!w && !w.over && w.loop > 0 && now - w.from < GO_MS;
    var lastLoop = !!w && w.loop === a.loops;

    put("tNow", BY.esc(BY.fmtClock(now)));
    $("tLoop").hidden = !w || w.over;
    $("tBar").hidden = !w || w.over || !w.loop;
    $("tv").classList.toggle("go", go);
    $("tv").classList.toggle("soon", left != null && left <= SOON_MS);

    var time = left == null ? "--:--" : BY.fmtDuration(left);
    var caption = BY.t("race_not_set");
    if (w) {
      caption = w.over ? BY.t("tv_done_note") : w.loop ? BY.t("tv_left") : BY.t("starts_in");
      if (w.over) time = BY.t("tv_done");
      if (go) { time = BY.t("cd_go"); caption = BY.t("tv_loop") + " " + w.loop; }
      put("tLoop", BY.esc(BY.t("tv_loop")) + " " + Math.max(1, w.loop) + " <small>/ " + a.loops + "</small>");
      if (w.loop && !w.over) $("tFill").style.transform = "scaleX(" + Math.max(0, left / (w.to - w.from)).toFixed(4) + ")";
    }
    put("tCaption", BY.esc(caption));
    put("tTime", BY.esc(time));
    $("tTime").classList.toggle("long", !go && left != null && time.length > 5);
    $("tTime").classList.toggle("word", go || !!(w && w.over));
    $("tNext").parentNode.style.visibility = w && w.over ? "hidden" : "";
    put("tNextLabel", BY.esc(BY.t(lastLoop ? "tv_end" : "tv_next")));
    put("tNext", BY.esc(w && !w.over ? BY.fmtClock(w.to) : "--:--"));
  }

  /* ------------------------------------------------------------------------
     Set-up panel
     ------------------------------------------------------------------------ */
  function pad(n) { return String(n).padStart(2, "0"); }
  function fill() {
    var a = own ? BY.ts(own.start) : BY.ts(BY.state.config.startTime);
    var d = new Date(a || Date.now());
    $("tDate").value = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    $("tStart").value = a ? pad(d.getHours()) + ":" + pad(d.getMinutes()) : "11:00";
    $("tCount").value = own ? own.loops : BY.state.config.loopLimit || DEFAULT_LOOPS;
    $("tShift").hidden = !own;
    $("tFollow").hidden = !(own && BY.state.config.startTime);
  }
  function openSetup() { fill(); $("sheet").hidden = false; $("backdrop").hidden = false; }
  function closeSetup() { $("sheet").hidden = true; $("backdrop").hidden = true; }

  $("tSetup").addEventListener("click", openSetup);
  $("tClose").addEventListener("click", closeSetup);
  $("backdrop").addEventListener("click", closeSetup);
  $("tForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var ms = new Date($("tDate").value + "T" + $("tStart").value.slice(0, 5) + ":00").getTime();
    if (isNaN(ms)) return;
    write({ start: BY.iso(ms), loops: Number($("tCount").value) });
    closeSetup();
  });
  /* Moving the next start moves the whole hourly schedule with it. */
  document.querySelectorAll("[data-shift]").forEach(function (b) {
    b.addEventListener("click", function () {
      write({ start: BY.iso(BY.ts(own.start) + Number(b.getAttribute("data-shift")) * 60000), loops: own.loops });
      fill();
    });
  });
  $("tFollow").addEventListener("click", function () { write(null); closeSetup(); });

  /* ------------------------------------------------------------------------
     Full screen + tools that hide by themselves
     ------------------------------------------------------------------------ */
  $("tFull").addEventListener("click", function () {
    var on = document.fullscreenElement || document.webkitFullscreenElement;
    var fn = on ? document.exitFullscreen || document.webkitExitFullscreen : root.requestFullscreen || root.webkitRequestFullscreen;
    var p = fn && fn.call(on ? document : root);
    if (p && p.catch) p.catch(function () { /* not available here */ });
  });
  function showTools() {
    root.classList.add("show-tools");
    clearTimeout(toolsTimer);
    toolsTimer = setTimeout(function () { root.classList.remove("show-tools"); }, 4000);
  }
  ["pointermove", "pointerdown", "keydown"].forEach(function (ev) { window.addEventListener(ev, showTools, { passive: true }); });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  BY.boot(render);
  // The TV plays the departure music by itself, on its own schedule.
  BY.music.attach(function () {
    var a = anchor(), w = a && where(a, Date.now());
    return w && !w.over && w.loop < a.loops ? w.to : null;  // no start after the last loop
  });
  BY.onChange(render);
  $("tFull").setAttribute("aria-label", BY.t("dk_full"));
  render();
  setInterval(render, 200);
  showTools();
  if (!anchor()) openSetup();
})();
