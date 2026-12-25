/* ==========================================================================
   app.js — the main tablet screen (index.html).
   - Participant cards (built once, then updated in place so taps never get lost)
   - Arrival flow: tap name → ARRIVÉ → choose next loop (or DNF, with confirm)
   - Full-screen departure countdown
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };

  var grid = $("grid");
  var cards = {};          // participant id -> card element
  var lastStatus = {};     // participant id -> status, to pulse on change

  /* ------------------------------------------------------------------------
     Participant cards
     ------------------------------------------------------------------------ */

  /* Out-of-race runners go to the end; otherwise keep alphabetical so people
     always find their name in the same place. */
  var ORDER = { ready: 0, running: 0, resting: 0, finished: 1, eliminated: 2, dnf: 2 };
  function sorted() {
    return BY.state.participants.slice().sort(function (a, b) {
      return (ORDER[a.status] - ORDER[b.status]) || a.name.localeCompare(b.name, BY.lang);
    });
  }

  function createCard(p) {
    var el = document.createElement("button");
    el.type = "button";
    el.className = "runner";
    el.dataset.id = p.id;
    el.innerHTML =
      '<span class="name"></span>' +
      '<span class="tags"><span class="tag t-status"></span> <span class="tag r2 t-extra"></span></span>' +
      '<span class="meta">' +
      '  <span class="loops"><span class="n"></span><small></small></span>' +
      '  <span class="timer"><span class="tv"></span><small></small></span>' +
      "</span>";
    el.addEventListener("click", function () { openSheet(p.id); });
    return el;
  }

  /* Update the static parts of a card (status, name, loops). */
  function paintCard(el, p) {
    var last = BY.lastLoop(p);
    el.className = "runner st-" + p.status;
    el.querySelector(".name").textContent = p.name;

    var st = el.querySelector(".t-status");
    st.textContent = BY.t("st_" + p.status);
    st.className = "tag t-status " + ({
      ready: "", running: "orange", resting: "lime", finished: "lime", eliminated: "orange", dnf: "orange",
    }[p.status] || "");

    // Second tag: the last loop they did (while resting), or when they were eliminated.
    var ex = el.querySelector(".t-extra");
    ex.hidden = false;
    ex.className = "tag r2 t-extra";
    if ((p.status === "resting" || p.status === "finished") && last) {
      var ms = BY.loopMs(last);
      ex.textContent = BY.t(last.type === "small" ? "small_short" : "big_short") + " · " +
        (ms ? BY.fmtDuration(ms) : BY.loopDist(last.type));
      ex.classList.add(last.type === "small" ? "lime" : "orange");
    } else if (p.status === "eliminated" && p.eliminatedAt) {
      ex.textContent = BY.t("eliminated_at", { n: p.eliminatedAt.departure });
      ex.classList.add("ghost");
    } else {
      ex.hidden = true;
    }

    el.querySelector(".loops .n").textContent = p.loopsDone;
    el.querySelector(".loops small").textContent = BY.t(p.loopsDone === 1 ? "loop_1" : "loops").toUpperCase();

    if (lastStatus[p.id] && lastStatus[p.id] !== p.status) pulse(el);
    lastStatus[p.id] = p.status;
  }

  /* Update the per-second part of a card (its timer). */
  function paintTimer(el, p, remaining) {
    var tv = el.querySelector(".tv");
    var lbl = el.querySelector(".timer small");
    var key = { ready: "t_until_start", running: "t_to_arrive", resting: "t_rest" }[p.status];
    if (!key || remaining == null) { tv.textContent = ""; lbl.textContent = ""; return; }
    tv.textContent = BY.fmtDuration(remaining);
    lbl.textContent = BY.t(key);
  }

  function pulse(el) {
    el.classList.remove("pulse");
    void el.offsetWidth; // restart the animation
    el.classList.add("pulse");
  }

  /* Full refresh after any state change. */
  function render() {
    var list = sorted();
    $("emptyBox").hidden = list.length > 0;

    // Remove cards for deleted participants.
    Object.keys(cards).forEach(function (id) {
      if (!BY.find(id)) { cards[id].remove(); delete cards[id]; delete lastStatus[id]; }
    });
    // Create / update / order.
    list.forEach(function (p, i) {
      var el = cards[p.id] || (cards[p.id] = createCard(p));
      paintCard(el, p);
      if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i] || null);
    });

    $("distBig").textContent = BY.loopDist("big");
    $("distSmall").textContent = BY.loopDist("small");
    renderWelcome();
    renderLive();
    renderClock();
    renderBoard();
    if (sheetId) renderSheet();
  }

  /* ------------------------------------------------------------------------
     Welcome banner: greeting by time of day, message du jour, race facts
     ------------------------------------------------------------------------ */
  function greetingKey() {
    var h = new Date().getHours();
    return h < 5 ? "greet_night" : h < 12 ? "greet_morning" : h < 18 ? "greet_afternoon" : h < 22 ? "greet_evening" : "greet_night";
  }

  function renderWelcome() {
    var c = BY.state.config;
    $("welcomeTitle").textContent = BY.t(greetingKey());
    $("welcomeText").textContent = c.message || BY.t("welcome_default");
    var facts = [
      [BY.t("fact_every_hour"), ""],
      [BY.t("fact_last"), "lime"],
      [c.loopLimit ? BY.t("fact_limit", { n: c.loopLimit }) : BY.t("fact_nolimit"), "orange"],
      [BY.t("fact_runners", { n: BY.state.participants.length }), ""],
    ];
    if (c.location) facts.push([c.location, "lime"]);
    if (c.edition) facts.push([c.edition, "orange"]);
    $("welcomeFacts").innerHTML = facts.map(function (f) {
      return '<span class="tag ' + f[1] + '">' + BY.esc(f[0]) + "</span>";
    }).join(" ");
  }

  /* ------------------------------------------------------------------------
     Live race info (refreshed every second and after any change)
     ------------------------------------------------------------------------ */
  function renderLive() {
    var deps = BY.state.departures;
    var t = BY.raceTotals();
    $("liveNow").textContent = BY.fmtClock(Date.now());
    $("liveHour").textContent = deps.length ? String(deps.length) : "—";
    $("liveStart").textContent = deps.length ? BY.fmtClock(BY.ts(deps[0].at)) : BY.fmtClock(BY.ts(BY.state.config.startTime));
    $("liveKm").textContent = BY.fmtKm(t.km);
    $("liveLoops").textContent = String(t.loops);
    // Fastest loop of the day, any runner (credited loops don't count).
    var best = null;
    BY.state.participants.forEach(function (p) {
      p.history.forEach(function (h) {
        var ms = BY.loopMs(h);
        if (ms > 0 && !h.credited && (!best || ms < best.ms)) best = { ms: ms, name: p.name };
      });
    });
    $("liveBest").textContent = best ? best.name + " · " + BY.fmtDuration(best.ms) : "—";
  }

  /* ------------------------------------------------------------------------
     Race clock box
     ------------------------------------------------------------------------ */
  function renderClock() {
    var target = BY.nextDepartureTs();
    var remaining = target == null ? null : target - Date.now();
    var big = $("clockBig");

    if (BY.raceOver()) {
      $("clockCaption").textContent = BY.t("race_over");
      big.textContent = BY.t("done").toUpperCase();
    } else if (target == null) {
      $("clockCaption").textContent = BY.t("race_not_set");
      big.textContent = "--:--";
    } else {
      $("clockCaption").textContent = BY.t(BY.raceStarted() ? "next_departure" : "starts_in");
      big.textContent = BY.fmtDuration(remaining);
    }
    big.classList.toggle("orange", remaining != null && remaining <= 60000);
    $("clockAt").textContent = BY.fmtClock(target);
    $("clockLoop").textContent = BY.nextDepartureNumber();
    $("clockLeft").textContent = BY.activeCount() + " / " + BY.state.participants.length;
    $("medalsBtn").hidden = !BY.raceOver();

    BY.state.participants.forEach(function (p) {
      if (cards[p.id]) paintTimer(cards[p.id], p, remaining);
    });

    // Once a second: wall clock, live info, greeting (changes with the hour).
    var sec = Math.floor(Date.now() / 1000);
    if (sec !== lastLiveSec) {
      lastLiveSec = sec;
      renderLive();
      $("welcomeTitle").textContent = BY.t(greetingKey());
    }
  }
  var lastLiveSec = 0;

  /* ------------------------------------------------------------------------
     Arrival sheet
     Running → "Which loop did you do?" (big / small): one tap = arrived.
     Resting → last loop, with a way to fix it if they tapped the wrong one.
     Ready   → departure time. All three offer "Abandon" (with confirmation).
     ------------------------------------------------------------------------ */
  var sheet = $("sheet");
  var backdrop = $("backdrop");
  var sheetId = null;       // participant shown
  var view = null;          // "status" | "confirm" | "done"
  var viewData = {};        // extra info for the view (e.g. too early)
  var openedStatus = null;  // status when the current view was chosen
  var idleTimer = null;
  var IDLE_CLOSE_MS = 45000;

  function openSheet(id) {
    var p = BY.find(id);
    if (!p) return;
    BY.sound.play("tap_name");
    sheetId = id;
    viewData = {};
    view = "status";
    openedStatus = p.status;
    sheet.hidden = false;
    backdrop.hidden = false;
    // Restart the slide-in each time.
    sheet.style.animation = "none"; void sheet.offsetWidth; sheet.style.animation = "";
    renderSheet();
    bumpIdle();
  }

  function closeSheet() {
    sheetId = null;
    view = null;
    sheet.hidden = true;
    backdrop.hidden = true;
    sheet.innerHTML = "";
    clearTimeout(idleTimer);
  }

  function bumpIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(closeSheet, IDLE_CLOSE_MS);
  }

  function setView(v, data) {
    view = v;
    viewData = data || {};
    openedStatus = BY.find(sheetId) ? BY.find(sheetId).status : null;
    renderSheet();
    bumpIdle();
  }

  function loopButton(type, attr, selected) {
    return '<button type="button" class="choice ' + type + (selected ? " selected" : "") + '" ' + attr + '="' + type + '">' +
      '<span class="c-name">' + BY.esc(BY.loopName(type)) + "</span>" +
      '<span class="c-dist">' + BY.esc(BY.loopDist(type)) + "</span></button>";
  }

  function dnfButton() {
    return '<button type="button" class="choice dnf" data-dnf><span class="c-name">' + BY.esc(BY.t("dnf_choice")) + "</span></button>";
  }

  function renderSheet() {
    var p = BY.find(sheetId);
    if (!p) { closeSheet(); return; }

    // The runner's status changed underneath us (e.g. a departure fired):
    // go back to the screen that fits their new status.
    if (view !== "done" && p.status !== openedStatus) {
      view = "status";
      viewData = {};
      openedStatus = p.status;
    }

    var next = BY.fmtClock(BY.nextDepartureTs());
    var h = "";
    h += '<div class="sheet-head"><h2 class="runner-name">' + BY.esc(p.name) + "</h2>" +
      '<button type="button" class="btn outline" data-close>' + BY.esc(BY.t("close")) + "</button></div>";
    h += '<div class="tags"><span class="tag">' + BY.esc(BY.t("st_" + p.status)) + "</span> " +
      '<span class="tag lime r2">' + p.loopsDone + " " + BY.esc(BY.t(p.loopsDone === 1 ? "loop_1" : "loops")) + "</span></div>";

    if (view === "status" && p.status === "running") {
      h += '<p class="note">' + BY.esc(BY.t("running_on", { n: p.currentLoop ? p.currentLoop.loopNumber : p.loopsDone + 1 })) + "</p>";
      h += '<p class="question">' + BY.esc(BY.t("arrived")) + " " + BY.esc(BY.t("which_loop")) + "</p>";
      if (viewData.tooEarly) h += '<p class="msg err">' + BY.esc(BY.t("too_early")) + "</p>";
      h += '<div class="stack-s">' + loopButton("big", "data-arrive") + loopButton("small", "data-arrive") + dnfButton() + "</div>";
    } else if (view === "status" && p.status === "resting") {
      var last = BY.lastLoop(p);
      h += '<div class="info-box"><h3>' + BY.esc(BY.t("last_loop")) + (last ? " · " + BY.esc(BY.loopName(last.type)) : "") + "</h3>" +
        "<p>" + BY.esc(BY.t("resting_note", { time: next })) + "</p></div>";
      if (last) {
        h += '<p class="question">' + BY.esc(BY.t("fix_loop")) + "</p>";
        h += '<div class="stack-s">' + loopButton("big", "data-fix", last.type === "big") +
          loopButton("small", "data-fix", last.type === "small") + dnfButton() + "</div>";
      } else {
        h += '<div class="stack-s">' + dnfButton() + "</div>";
      }
    } else if (view === "status" && p.status === "ready") {
      h += '<div class="info-box"><h3>' + BY.esc(BY.t("st_ready")) + "</h3><p>" +
        BY.esc(BY.t("ready_note", { time: next })) + "</p></div>";
      h += '<div class="stack-s">' + dnfButton() + "</div>";
    } else if (view === "status") {
      h += '<div class="placeholder-box">' + BY.esc(BY.t("out_" + p.status)) + "</div>";
      h += medalLink(p);
    } else if (view === "confirm") {
      h += '<div class="warn-box"><h3>' + BY.esc(BY.t("dnf_sure")) + "</h3><p>" + BY.esc(BY.t("dnf_permanent")) + "</p></div>";
      h += '<div class="grid-2">' +
        '<button type="button" class="btn orange block" style="min-height:96px" data-dnf-yes>' + BY.esc(BY.t("dnf_yes")) + "</button>" +
        '<button type="button" class="btn block" style="min-height:96px" data-dnf-no>' + BY.esc(BY.t("dnf_no")) + "</button></div>";
    } else if (view === "done") {
      var cls = viewData.dnf ? "warn-box" : "info-box";
      h += '<div class="' + cls + '"><h3>' + BY.esc(viewData.title) + "</h3>" +
        (viewData.body ? "<p>" + BY.esc(viewData.body) + "</p>" : "") + "</div>";
      if (!BY.isActive(p)) h += medalLink(p);
    }
    sheet.innerHTML = h;
  }

  /* Runners who are out (DNF, eliminated, finished) can open their medal. */
  function medalLink(p) {
    return '<a class="btn lime block" data-click href="results.html#' + encodeURIComponent(p.id) + '">' + BY.esc(BY.t("my_medal")) + "</a>";
  }

  /* All sheet buttons are handled here (delegation survives re-renders). */
  sheet.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || !sheetId) return;
    bumpIdle();

    if (t.hasAttribute("data-close")) { BY.sound.play("click"); closeSheet(); return; }

    // Arrived: one tap on the loop they did.
    var type = t.getAttribute("data-arrive");
    var p = BY.find(sheetId);
    var snap = BY.snapshot(sheetId);
    if (type) {
      var res = BY.arrive(sheetId, type);
      if (res.ok) {
        BY.sound.play("arrive_" + type);
        var ms = BY.loopMs(BY.lastLoop(p));
        var time = ms ? BY.fmtDuration(ms) : "";
        showUndo(BY.t("toast_arrive", { name: p.name, n: res.loopNumber }), snap);
        celebrate(p, res.loopNumber, type, ms, res.milestones);
        if (res.finished) {
          showDone(BY.t("finished_title"), BY.t("finished_note", { n: res.loopNumber }), false, 6000);
          BY.voice.say(BY.t("say_finished", { name: p.name, n: res.loopNumber }));
        } else {
          showDone(BY.t("loop_validated", { n: res.loopNumber }),
            BY.t("loop_in", { loop: BY.loopName(type), dist: BY.loopDist(type), time: time }) + " " + BY.t("see_you"), false, 3000);
          BY.voice.say(BY.t("say_arrive", { name: p.name, n: res.loopNumber, loop: BY.loopName(type).toLowerCase(),
            time: ms ? BY.voice.duration(ms) : "" }));
        }
        // Milestones are announced after the arrival itself.
        res.milestones.forEach(function (m) {
          BY.voice.say(BY.t("say_milestone", { name: p.name, what: BY.milestoneText(m) }));
        });
      } else {
        BY.sound.play("error");
        setView("status", { tooEarly: !!res.tooEarly });
      }
      return;
    }

    // Wrong loop tapped on arrival: fix it.
    var fix = t.getAttribute("data-fix");
    if (fix) {
      BY.fixLastLoop(sheetId, fix);
      BY.sound.play("choose_" + fix);
      showUndo(BY.t("toast_fix", { name: p.name }), snap);
      showDone(BY.t("loop_fixed", { loop: BY.loopName(fix) + " · " + BY.loopDist(fix) }), "", false, 2200);
      return;
    }

    if (t.hasAttribute("data-dnf")) { BY.sound.play("abandon"); setView("confirm"); return; }
    if (t.hasAttribute("data-dnf-no")) { BY.sound.play("click"); setView("status"); return; }
    if (t.hasAttribute("data-dnf-yes")) {
      BY.abandon(sheetId);
      BY.sound.play("abandon_confirm");
      showUndo(BY.t("toast_dnf", { name: p.name }), snap);
      showDone(BY.t("st_dnf"), BY.t("see_you_dnf"), true, 6000);
      BY.voice.say(BY.t("say_dnf", { name: p.name }));
    }
  });

  /* Confirmation message, then close automatically. */
  function showDone(title, body, dnf, ms) {
    setView("done", { title: title, body: body, dnf: dnf });
    clearTimeout(idleTimer);
    idleTimer = setTimeout(closeSheet, ms);
  }

  backdrop.addEventListener("click", closeSheet);

  /* ------------------------------------------------------------------------
     Arrival celebration: full screen "BOUCLE 3 !", name, loop time, confetti.
     Bigger and longer when a milestone is reached. Tap to close.
     Organisers can turn it off (organiser page → Options).
     ------------------------------------------------------------------------ */
  var CELEBRATE_MS = 2200;            // normal arrival
  var CELEBRATE_MILESTONE_MS = 4200;  // marathon, 10 loops…
  var cel = $("celebrate");
  var celTimer = null;

  function celebrate(p, loopNumber, type, ms, milestones) {
    if (!BY.state.config.celebrations) return;
    var big = milestones.length > 0;
    var loopTag = $("celLoop");
    loopTag.textContent = BY.t("celebrate_loop", { n: loopNumber }) + " · " + BY.loopName(type);
    loopTag.className = "cel-loop tag " + (type === "small" ? "lime" : "orange");
    $("celName").textContent = p.name;
    $("celTime").textContent = ms ? BY.t("celebrate_time", { time: BY.fmtDuration(ms) }) : "";
    $("celMs").innerHTML = milestones.map(function (m, i) {
      return '<span class="tag ' + (i % 2 ? "orange" : "lime") + '">' + BY.esc(BY.milestoneText(m)) + "</span>";
    }).join(" ");
    confetti(big ? 70 : 28);
    if (big) setTimeout(function () { BY.sound.play("milestone"); }, 450);
    cel.classList.remove("play"); void cel.offsetWidth; cel.classList.add("play");
    cel.hidden = false;
    clearTimeout(celTimer);
    celTimer = setTimeout(closeCelebrate, big ? CELEBRATE_MILESTONE_MS : CELEBRATE_MS);
  }

  function closeCelebrate() { cel.hidden = true; clearTimeout(celTimer); }
  cel.addEventListener("click", closeCelebrate);

  /* Confetti pieces flying out from the centre (random each time). */
  function confetti(n) {
    var colors = ["var(--lime)", "var(--orange)", "var(--offwhite)"];
    var h = "";
    for (var i = 0; i < n; i++) {
      var angle = Math.random() * Math.PI * 2, dist = 180 + Math.random() * 520;
      h += '<i class="' + (i % 5 === 0 ? "star" : "") + '" style="--c:' + colors[i % 3] +
        ";--dx:" + Math.round(Math.cos(angle) * dist) + "px;--dy:" + Math.round(Math.sin(angle) * dist * 0.75) + "px" +
        ";--rot:" + Math.round(Math.random() * 720 - 360) + "deg;--delay:" + (Math.random() * 0.25).toFixed(2) + 's"></i>';
    }
    $("confetti").innerHTML = h;
  }

  /* ------------------------------------------------------------------------
     Live leaderboard: a big TV view of the race (LIVE button).
     Departures, countdown, voice and music keep running underneath.
     ------------------------------------------------------------------------ */
  var board = $("board");
  var boardOn = false;

  function setBoard(on) {
    boardOn = on;
    board.hidden = !on;
    document.body.classList.toggle("board-on", on);
    if (on) { closeSheet(); window.scrollTo(0, 0); renderBoard(); }
    BY.sound.play("nav");
  }
  $("boardOpen").addEventListener("click", function () { setBoard(true); });
  $("boardClose").addEventListener("click", function () { setBoard(false); });

  function renderBoard() {
    if (!boardOn) return;
    var winner = BY.lastStanding();
    var st = { running: "orange", resting: "lime", finished: "lime", eliminated: "orange", dnf: "orange" };
    $("bList").innerHTML = BY.ranking().map(function (r) {
      var p = r.p, last = BY.lastLoop(p), ms = last && BY.loopMs(last);
      var win = winner && winner.id === p.id;
      return '<div class="board-row st-' + p.status + (BY.isActive(p) || p.status === "finished" ? "" : " out") + (win ? " winner" : "") + '">' +
        '<span class="mini-medal' + (win ? " winner" : "") + '">' + r.stats.loops + "</span>" +
        '<span class="who"><span class="name">' + BY.esc(p.name) + '</span><span class="tags">' +
        '<span class="tag ' + (win ? "lime" : st[p.status] || "") + '">' + BY.esc(win ? BY.t("winner") : BY.t("st_" + p.status)) + "</span>" +
        (last ? '<span class="tag r2 ' + (last.type === "small" ? "lime" : "orange") + '">' + BY.esc(BY.t("last_loop_short") + " · " +
          (ms && !last.credited ? BY.fmtDuration(ms) : BY.loopName(last.type))) + "</span>" : "") +
        "</span></span>" +
        '<span class="km">' + BY.esc(BY.fmtKm(r.stats.km)) + "<small>" + r.stats.loops + " " +
        BY.esc(BY.t(r.stats.loops === 1 ? "loop_1" : "loops")) + "</small></span></div>";
    }).join("") || '<div class="placeholder-box">' + BY.esc(BY.t("no_runners")) + "</div>";

    var events = BY.state.events.slice(0, 8);
    $("bEvents").innerHTML = events.length ? events.map(function (e) {
      return '<div class="board-event ' + e.type + '"><span class="ev-name">' + BY.esc(e.name) + "</span>" +
        '<span class="ev-what">' + BY.esc(BY.t("celebrate_loop", { n: e.loopNumber }) + " " + BY.loopName(e.type) +
          (e.ms ? " · " + BY.fmtDuration(e.ms) : "")) + "</span>" +
        (e.milestones && e.milestones.length ? '<span class="tags">' + e.milestones.map(function (m) {
          return '<span class="tag lime">' + BY.esc(BY.milestoneText(m)) + "</span>";
        }).join("") + "</span>" : "") +
        '<span class="ev-when">' + BY.fmtClock(BY.ts(e.at)) + "</span></div>";
    }).join("") : '<p class="note">' + BY.esc(BY.t("no_arrivals")) + "</p>";
    renderBoardClock();
  }

  function renderBoardClock() {
    if (!boardOn) return;
    var target = BY.nextDepartureTs();
    var remaining = target == null ? null : target - Date.now();
    $("bCaption").textContent = BY.raceOver() ? BY.t("race_over") : target == null ? BY.t("race_not_set")
      : BY.t(BY.raceStarted() ? "next_departure" : "starts_in") + " · " + BY.fmtClock(target);
    $("bBig").textContent = BY.raceOver() ? BY.t("done").toUpperCase() : BY.fmtDuration(remaining);
    $("bBig").classList.toggle("orange", remaining != null && remaining <= 60000);
    $("bInfo").textContent = BY.t("loop_number") + " " + BY.nextDepartureNumber() + " · " +
      BY.t("runners_left") + " " + BY.activeCount() + " / " + BY.state.participants.length;
  }

  /* ------------------------------------------------------------------------
     Undo bar: shown for UNDO_MS after an action. Undo puts the runner back
     exactly as before, unless a departure happened in between.
     ------------------------------------------------------------------------ */
  var UNDO_MS = 10000;
  var toast = $("toast");
  var undoSnap = null;
  var toastTimer = null;

  function showUndo(text, snap) {
    undoSnap = snap;
    $("toastText").textContent = text;
    $("toastUndo").textContent = BY.t("undo");
    $("toastUndo").disabled = false;
    toast.hidden = false;
    toast.style.animation = "none"; void toast.offsetWidth; toast.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideUndo, UNDO_MS);
  }

  function hideUndo() { toast.hidden = true; undoSnap = null; clearTimeout(toastTimer); }

  $("toastUndo").addEventListener("click", function () {
    if (!undoSnap) return;
    if (BY.restore(undoSnap)) {
      BY.sound.play("lock");
      BY.voice.cancel();
      if (sheetId === undoSnap.participant.id) closeSheet();
      $("toastText").textContent = BY.t("undone");
    } else {
      BY.sound.play("error");
      $("toastText").textContent = BY.t("undo_too_late");
    }
    undoSnap = null;
    $("toastUndo").disabled = true;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideUndo, 1800);
  });

  /* ------------------------------------------------------------------------
     Full-screen countdown
     ------------------------------------------------------------------------ */
  var cd = $("countdown");
  var cdValue = $("cdValue");
  var cdHideTimer = null;
  var dismissed = false;

  /* How long the countdown window stays up at each step, in seconds.
     The further away the departure, the quicker it goes away so runners can
     use the screen. Steps not listed (9 … 1) stay up until GO. */
  var CD_HIDE_AFTER = { 300: 4, 180: 4, 60: 5, 30: 5, 20: 5, 10: null, 0: 5 };

  function stepText(step) {
    if (step === 0) return { text: BY.t("cd_go"), cls: "go" };
    if (step >= 60) return { text: step / 60 + " " + BY.t("cd_min"), cls: "unit" };
    if (step > 10) return { text: step + " " + BY.t("cd_sec"), cls: "unit" };
    return { text: String(step), cls: "" };
  }

  function showStep(step) {
    // A tap hides the window until the next listed step.
    if (step in CD_HIDE_AFTER) dismissed = false;
    var appearing = cd.hidden && !dismissed;

    // Sound: a "pop" when the window appears, a beep for each final second, a horn for GO.
    BY.sound.play(step === 0 ? "departure" : appearing ? "countdown_show" : step <= 10 ? "countdown_final" : "countdown_tick");
    announce(step);
    if (dismissed) return;

    var s = stepText(step);
    $("cdLabel").textContent = step === 0
      ? BY.t("loop_number") + " " + BY.state.departures.length
      : BY.t("cd_departure_in");
    cdValue.textContent = s.text;
    cdValue.className = "cd-value " + s.cls;
    void cdValue.offsetWidth;
    cdValue.classList.add("pop");
    cd.hidden = false;

    clearTimeout(cdHideTimer);
    var after = CD_HIDE_AFTER[step];
    if (after) cdHideTimer = setTimeout(hideCountdown, after * 1000);
  }

  /* Spoken countdown: the time left at every VOICE_MARKS second (every 30 s
     in the last 5 minutes, then 10 s), then 5 4 3 2 1, GO and who is out. Marks are
     checked on every clock tick, from the target time, so none is missed or
     repeated; a mark more than 3 s late (tablet asleep) is skipped. */
  var VOICE_MARKS = [300, 270, 240, 210, 180, 150, 120, 90, 60, 30, 10];
  var VOICE_COUNT = 5;   // from here, every second is counted out loud
  var spoken = {}, spokenFor = null;
  function voiceTick(e) {
    if (e.target == null) return;
    if (e.target !== spokenFor) { spokenFor = e.target; spoken = {}; }
    var left = Math.ceil(e.remainingMs / 1000);
    VOICE_MARKS.forEach(function (m) {
      if (!spoken[m] && left <= m && left > m - 3) { spoken[m] = true; BY.voice.say(timeLeftText(m)); }
      else if (left <= m - 3) spoken[m] = true;
    });
    if (left >= 1 && left <= VOICE_COUNT && !spoken[left]) { spoken[left] = true; BY.voice.say(String(left), true); }
  }

  /* "Départ dans 4 minutes 30." / "Départ dans une minute." / "Départ dans 30 secondes." */
  function timeLeftText(sec) {
    var m = Math.floor(sec / 60), s = sec % 60, parts = [];
    if (m) parts.push(BY.t(m === 1 ? "t_min_1" : "t_min_n", { n: m }));
    if (s) parts.push(m ? String(s) : BY.t("t_sec_n", { n: s }));
    return BY.t("say_in", { t: parts.join(" ") });
  }

  var pendingOut = [];
  function announce(step) {
    if (step === 0) {
      BY.voice.say(BY.t("say_go"), true);
      if (pendingOut.length) {
        BY.voice.say(BY.t(pendingOut.length === 1 ? "say_elim_1" : "say_elim_n", { names: BY.voice.list(pendingOut) }));
      }
      pendingOut = [];
    }
  }

  function hideCountdown() { cd.hidden = true; clearTimeout(cdHideTimer); }

  // Tap to hide (e.g. a runner arriving at the last second needs the screen).
  cd.addEventListener("click", function () { dismissed = true; hideCountdown(); });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  // Listeners first, so the very first clock tick is not missed.
  BY.onChange(render);
  BY.clock.on("tick", renderClock);
  BY.clock.on("tick", voiceTick);
  BY.clock.on("tick", renderBoardClock);
  BY.clock.on("step", function (e) { showStep(e.step); });
  BY.clock.on("departure", function (e) {
    pendingOut = e.eliminated.map(function (id) { return BY.find(id).name; });
    hideUndo(); // a departure ends any pending undo
  });
  // Say "race over" once, when the last runner goes out.
  var wasOver = null;
  BY.onChange(function () {
    var over = BY.raceOver();
    if (wasOver === false && over) setTimeout(function () { BY.voice.say(BY.t("say_over")); }, 1500);
    wasOver = over;
  });
  BY.boot(render);
  BY.music.attach(); // departure music
  render();
})();
