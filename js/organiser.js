/* ==========================================================================
   organiser.js — organiser dashboard (organiser.html), behind code "TMB".
   - Race clock + change the next departure
   - All participants with history and status
   - Editor: status, loop count, next choice, history, DNF / reactivate,
     undo an elimination for lateness
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var STATUSES = ["ready", "running", "resting", "eliminated", "dnf", "finished"];
  var editId = null;

  /* ------------------------------------------------------------------------
     Clock + departures
     ------------------------------------------------------------------------ */
  function renderClock() {
    var target = BY.nextDepartureTs();
    var remaining = target == null ? null : target - Date.now();
    $("oCaption").textContent = BY.raceOver() ? BY.t("race_over")
      : target == null ? BY.t("race_not_set")
      : BY.t(BY.raceStarted() ? "next_departure" : "starts_in");
    $("oBig").textContent = BY.fmtDuration(remaining);
    $("oBig").classList.toggle("orange", remaining != null && remaining <= 60000);
    $("oAt").textContent = BY.fmtClock(target);
    $("oLoop").textContent = BY.nextDepartureNumber();
    $("oLeft").textContent = BY.activeCount() + " / " + BY.state.participants.length;
    $("oStart").textContent = BY.fmtClock(BY.ts(BY.state.config.startTime));
    var music = BY.music.explain();
    $("oMusic").textContent = music.text;
    $("oMusic").style.color = music.ok ? "" : "var(--orange)";
  }

  function renderDepartures() {
    var deps = BY.state.departures;
    $("oDeps").innerHTML = deps.length
      ? deps.map(function (d) {
          return '<span class="tag' + (d.manual ? " orange" : "") + '">#' + d.n + " · " + BY.fmtClock(BY.ts(d.at)) + "</span>";
        }).join(" ")
      : '<span class="tag ghost">' + BY.esc(BY.t("none_yet")) + "</span>";
    $("oOverride").hidden = !BY.state.nextOverride;
    var next = BY.nextDepartureTs();
    if (document.activeElement !== $("oTime")) $("oTime").value = next ? BY.fmtClock(next) : "";
  }

  /* Set the next departure manually (ms timestamp). Must be in the future. */
  function setNext(ms) {
    if (!ms || ms <= Date.now()) {
      BY.sound.play("error");
      BY.flash($("oMsg"), BY.t("must_be_future"), false);
      return;
    }
    BY.update(function (s) {
      s.nextOverride = BY.iso(ms);
      s.participants.forEach(function (p) { if (p.status === "resting") p.restUntil = s.nextOverride; });
    });
    BY.sound.play("saved");
    BY.flash($("oMsg"), BY.t("saved"), true);
    BY.clock.poke();
  }

  /* "HH:MM" → the next time it occurs (today, or tomorrow if already past). */
  function nextOccurrence(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
    if (!m) return null;
    var d = new Date();
    d.setHours(+m[1], +m[2], 0, 0);
    if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  $("oSet").addEventListener("click", function () { setNext(nextOccurrence($("oTime").value)); });

  document.querySelectorAll("[data-shift]").forEach(function (b) {
    b.addEventListener("click", function () {
      var base = BY.nextDepartureTs();
      if (base == null) { BY.sound.play("error"); return; }
      setNext(base + Number(b.getAttribute("data-shift")) * 60000);
    });
  });

  $("oMusicTest").addEventListener("click", function () { BY.music.preview(); });

  $("oReset").addEventListener("click", function () {
    BY.update(function (s) { s.nextOverride = null; });
    BY.sound.play("saved");
    BY.flash($("oMsg"), BY.t("saved"), true);
    BY.clock.poke();
  });

  /* ------------------------------------------------------------------------
     Options: no-delay arrival (tests) and arrival celebrations
     ------------------------------------------------------------------------ */
  function renderOptions() {
    document.querySelectorAll("[data-opt]").forEach(function (group) {
      var on = !!BY.state.config[group.getAttribute("data-opt")];
      group.querySelectorAll("button").forEach(function (b) {
        b.setAttribute("aria-pressed", String((b.getAttribute("data-val") === "1") === on));
      });
    });
  }
  document.querySelectorAll("[data-opt] button").forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.parentNode.getAttribute("data-opt");
      BY.update(function (s) { s.config[key] = b.getAttribute("data-val") === "1"; });
      BY.sound.play("saved");
    });
  });

  /* ------------------------------------------------------------------------
     Participant list
     ------------------------------------------------------------------------ */
  function statusTag(p) {
    var cls = { running: "orange", resting: "lime", finished: "lime", eliminated: "orange", dnf: "orange" }[p.status] || "";
    return '<span class="tag ' + cls + '">' + BY.esc(BY.t("st_" + p.status)) + "</span>";
  }

  function loopTag(type) {
    return '<span class="tag ' + (type === "small" ? "lime" : "orange") + '">' +
      BY.esc(BY.t(type === "small" ? "small_short" : "big_short")) + "</span>";
  }

  function historyChips(p) {
    if (!p.history.length) return '<span class="tag ghost">' + BY.esc(BY.t("no_history")) + "</span>";
    return p.history.map(function (h) {
      var ms = BY.loopMs(h);
      return '<span class="tag ' + (h.type === "small" ? "lime" : "orange") + '">#' + h.loopNumber + " · " +
        (ms && !h.credited ? BY.fmtDuration(ms) : BY.fmtClock(BY.ts(h.finishedAt))) + (h.credited ? " *" : "") + "</span>";
    }).join(" ");
  }

  /* Quick action button that fits the runner's status. */
  function quickAction(p) {
    if (p.status === "eliminated") return '<button class="btn lime" data-act="undo" data-id="' + p.id + '">' + BY.esc(BY.t("undo_elim")) + "</button>";
    if (p.status === "dnf" || p.status === "finished") return '<button class="btn lime" data-act="reactivate" data-id="' + p.id + '">' + BY.esc(BY.t("reactivate")) + "</button>";
    return '<button class="btn orange" data-act="dnf" data-id="' + p.id + '">' + BY.esc(BY.t("mark_dnf")) + "</button>";
  }

  function renderList() {
    var list = BY.state.participants;
    $("oCount").textContent = BY.activeCount() + " / " + list.length;
    if (!list.length) {
      $("oList").innerHTML = '<div class="placeholder-box">' + BY.esc(BY.t("no_runners")) + "</div>";
      return;
    }
    $("oList").innerHTML = list.map(function (p) {
      var extra = "";
      var last = BY.lastLoop(p);
      if ((p.status === "resting" || p.status === "finished") && last) extra = loopTag(last.type);
      if (p.status === "eliminated" && p.eliminatedAt) {
        extra += ' <span class="tag ghost">' + BY.esc(BY.t("eliminated_at", { n: p.eliminatedAt.departure })) + "</span>";
      }
      return '<div class="org-row">' +
        '<div class="stack-s"><span class="name">' + BY.esc(p.name) + "</span>" +
        '<span class="tags">' + statusTag(p) + ' <span class="tag">' + p.loopsDone + " " +
        BY.esc(BY.t(p.loopsDone === 1 ? "loop_1" : "loops")) + "</span> " + extra + "</span></div>" +
        '<div class="actions">' + quickAction(p) +
        '<button class="btn" data-act="edit" data-id="' + p.id + '">' + BY.esc(BY.t("edit")) + "</button></div>" +
        '<div class="history tags">' + historyChips(p) + "</div>" +
        "</div>";
    }).join("");
  }

  $("oList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    runAction(b.getAttribute("data-act"), b.getAttribute("data-id"), b);
  });

  /* ------------------------------------------------------------------------
     Editor sheet
     ------------------------------------------------------------------------ */
  var sheet = $("sheet");
  var backdrop = $("backdrop");

  function openEditor(id) {
    editId = id;
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.style.animation = "none"; void sheet.offsetWidth; sheet.style.animation = "";
    renderEditor();
  }

  function closeEditor() {
    editId = null;
    sheet.hidden = true;
    backdrop.hidden = true;
    sheet.innerHTML = "";
  }

  function seg(items, current, act) {
    return '<div class="seg">' + items.map(function (it) {
      return '<button class="btn ' + (it.cls || "outline") + '" data-act="' + act + '" data-val="' + it.val + '" aria-pressed="' +
        (String(current) === String(it.val)) + '">' + BY.esc(it.label) + "</button>";
    }).join("") + "</div>";
  }

  function renderEditor() {
    var p = BY.find(editId);
    if (!p) { closeEditor(); return; }
    var h = "";
    h += '<div class="sheet-head"><h2 class="runner-name">' + BY.esc(p.name) + "</h2>" +
      '<button type="button" class="btn outline" data-act="close">' + BY.esc(BY.t("close")) + "</button></div>";

    // Status
    h += '<div class="stack-s"><span class="field-label">' + BY.esc(BY.t("status")) + "</span>" +
      seg(STATUSES.map(function (s) { return { val: s, label: BY.t("st_" + s) }; }), p.status, "status") + "</div>";

    // Quick actions
    h += '<div class="seg">' + quickAction(p) + "</div>";
    if (p.status === "eliminated") h += '<p class="note">' + BY.esc(BY.t("undo_elim_note")) + "</p>";

    // Loop count
    h += '<div class="stack-s"><span class="field-label">' + BY.esc(BY.t("loops_done")) + "</span>" +
      '<div class="stepper"><button class="btn outline" data-act="loops" data-val="-1">−</button>' +
      '<span class="val">' + p.loopsDone + "</span>" +
      '<button class="btn outline" data-act="loops" data-val="1">+</button></div></div>';

    // History
    h += '<div class="stack-s"><h3 class="section-label"><span>' + BY.esc(BY.t("history")) + "</span></h3><div>";
    if (!p.history.length) h += '<p class="note">' + BY.esc(BY.t("no_history")) + "</p>";
    p.history.forEach(function (it, i) {
      h += '<div class="hist-row"><span class="n">#' + it.loopNumber + "</span>" +
        '<span class="when">' + BY.fmtClock(BY.ts(it.departedAt)) + " → " + BY.fmtClock(BY.ts(it.finishedAt)) +
        (BY.loopMs(it) && !it.credited ? " · " + BY.fmtDuration(BY.loopMs(it)) : "") + (it.credited ? " *" : "") + "</span>" +
        '<button class="btn ' + (it.type === "small" ? "lime" : "orange") + '" data-act="htype" data-val="' + i + '">' +
        BY.esc(BY.t(it.type === "small" ? "small_short" : "big_short")) + "</button>" +
        '<button class="btn outline" data-act="hdel" data-val="' + i + '">' + BY.esc(BY.t("delete")) + "</button></div>";
    });
    h += "</div>" + '<div class="seg"><span class="field-label" style="align-self:center">' + BY.esc(BY.t("add_loop")) + "</span>" +
      '<button class="btn orange" data-act="hadd" data-val="big">+ ' + BY.esc(BY.t("big_short")) + "</button>" +
      '<button class="btn lime" data-act="hadd" data-val="small">+ ' + BY.esc(BY.t("small_short")) + "</button></div></div>";

    sheet.innerHTML = h;
  }

  sheet.addEventListener("click", function (e) {
    var b = e.target.closest("[data-act]");
    if (!b) return;
    runAction(b.getAttribute("data-act"), b.getAttribute("data-id") || editId, b);
  });
  backdrop.addEventListener("click", closeEditor);

  /* Renumber history after an edit so loop numbers stay 1, 2, 3… */
  function renumber(p) { p.history.forEach(function (h, i) { h.loopNumber = i + 1; }); }

  /* Every organiser action goes through here. */
  function runAction(act, id, btn) {
    var val = btn.getAttribute("data-val");
    BY.sound.play(act === "dnf" ? "abandon_confirm" : act === "undo" || act === "reactivate" ? "saved" : "click");
    switch (act) {
      case "close": closeEditor(); return;
      case "edit": openEditor(id); return;
      case "dnf": BY.setStatus(id, "dnf"); break;
      case "reactivate": BY.reactivate(id); break;
      case "undo": BY.undoElimination(id); break;
      case "status": BY.setStatus(id, val); break;
      case "loops":
        BY.update(function () { var p = BY.find(id); p.loopsDone = Math.max(0, p.loopsDone + Number(val)); });
        break;
      case "htype":
        BY.update(function () { var h = BY.find(id).history[+val]; h.type = h.type === "small" ? "big" : "small"; });
        break;
      case "hdel":
        BY.update(function () {
          var p = BY.find(id);
          p.history.splice(+val, 1);
          renumber(p);
          p.loopsDone = Math.max(0, p.loopsDone - 1);
        });
        break;
      case "hadd":
        BY.update(function () {
          var p = BY.find(id);
          var now = new Date().toISOString();
          p.history.push({ loopNumber: p.history.length + 1, type: val, departedAt: null, finishedAt: now, credited: true });
          renumber(p);
          p.loopsDone += 1;
        });
        break;
    }
  }

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function renderAll() {
    renderClock();
    renderDepartures();
    renderOptions();
    renderList();
    if (editId) renderEditor();
  }

  BY.onChange(renderAll);
  BY.clock.on("tick", renderClock);
  BY.boot(renderAll);
  BY.music.attach(); // so a changed departure is heard straight away

  BY.auth.gate({
    area: "org",
    hashKey: "organiserCodeHash",
    lockEl: $("lock"),
    contentEl: $("content"),
    onUnlock: renderAll,
    onLock: closeEditor,
  });
})();
