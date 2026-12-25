/* ==========================================================================
   settings.js — settings page (settings.html), behind code "TMB".
   Start time and participant list can only change before the race starts.
   Loop limit, distances, language and codes can change at any time.
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var pendingReset = null;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function pad(n) { return String(n).padStart(2, "0"); }
  function dateValue(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  /* ------------------------------------------------------------------------
     Render
     ------------------------------------------------------------------------ */
  function render() {
    var c = BY.state.config;
    var started = BY.raceStarted();

    // Start time (local date + time inputs)
    var start = c.startTime ? new Date(c.startTime) : null;
    if (document.activeElement !== $("sDate")) $("sDate").value = start ? dateValue(start) : dateValue(new Date());
    if (document.activeElement !== $("sTime")) $("sTime").value = start ? BY.fmtClock(start.getTime()) : "11:00";
    $("sDate").disabled = $("sTime").disabled = $("sSaveStart").disabled = started;
    $("sStartLocked").hidden = !started;

    ["Location", "Edition", "Message"].forEach(function (k) {
      var el = $("s" + k);
      if (document.activeElement !== el) el.value = c[k.toLowerCase()] || "";
    });
    if (document.activeElement !== $("sLimit")) $("sLimit").value = c.loopLimit == null ? "" : c.loopLimit;
    if (document.activeElement !== $("sBig")) $("sBig").value = c.distances.big;
    if (document.activeElement !== $("sSmall")) $("sSmall").value = c.distances.small;

    // Volume bars
    ["Music", "Voice"].forEach(function (k) {
      var v = c[k.toLowerCase() + "Volume"];
      $("s" + k + "Vol").value = v;
      $("s" + k + "Vol").style.setProperty("--v", v + "%");
      $("s" + k + "Val").textContent = v + " %";
    });

    // Participants
    var list = BY.state.participants;
    $("sCount").textContent = String(list.length);
    $("sListLocked").hidden = !started;
    $("sAddForm").hidden = started;
    $("sList").innerHTML = list.map(function (p) {
      return '<div class="p-row" data-id="' + p.id + '">' +
        '<input class="input" type="text" maxlength="40" value="' + BY.esc(p.name) + '"' + (started ? " disabled" : "") + ">" +
        (started ? "" : '<button class="btn outline orange" type="button" data-remove>' + BY.esc(BY.t("remove")) + "</button>") +
        "</div>";
    }).join("") || '<div class="placeholder-box">' + BY.esc(BY.t("no_runners")) + "</div>";
  }

  /* ------------------------------------------------------------------------
     Race start
     ------------------------------------------------------------------------ */
  $("sSaveStart").addEventListener("click", function () {
    if (BY.raceStarted()) return;
    var d = $("sDate").value, t = $("sTime").value;
    var ms = d && t ? new Date(d + "T" + t + ":00").getTime() : NaN;
    if (isNaN(ms)) { BY.sound.play("error"); BY.flash($("sStartMsg"), "?", false); return; }
    if (ms <= Date.now()) { BY.sound.play("error"); BY.flash($("sStartMsg"), BY.t("must_be_future"), false); return; }
    BY.update(function (s) { s.config.startTime = BY.iso(ms); s.nextOverride = null; });
    BY.sound.play("saved");
    BY.flash($("sStartMsg"), BY.t("saved"), true);
    BY.clock.poke();
  });

  /* ------------------------------------------------------------------------
     Event info: place, edition, message du jour (any time)
     ------------------------------------------------------------------------ */
  $("sSaveEvent").addEventListener("click", function () {
    BY.update(function (s) {
      s.config.location = $("sLocation").value.trim();
      s.config.edition = $("sEdition").value.trim();
      s.config.message = $("sMessage").value.trim();
    });
    BY.sound.play("saved");
    BY.flash($("sEventMsg"), BY.t("saved"), true);
  });

  /* ------------------------------------------------------------------------
     Volume: saved while the bar moves, a sample plays when it's released
     ------------------------------------------------------------------------ */
  ["Music", "Voice"].forEach(function (k) {
    var bar = $("s" + k + "Vol");
    bar.addEventListener("input", function () {
      BY.update(function (s) { s.config[k.toLowerCase() + "Volume"] = Number(bar.value); });
    });
    // Both events: "change" (keyboard) doesn't fire when the level ends up the same.
    var last = 0;
    ["pointerup", "change"].forEach(function (ev) { bar.addEventListener(ev, sample); });
    function sample() {
      if (Date.now() - last < 300) return;
      last = Date.now();
      var c = BY.state.config;
      if (!c.soundOn) { BY.flash($("sVolMsg"), BY.t("mu_muted"), false); return; }
      if (k === "Music") { BY.music.preview(); return; }
      if (!c.voiceOn) { BY.flash($("sVolMsg"), BY.t("voice_is_off"), false); return; }
      BY.voice.say(BY.t("say_in", { t: BY.t("t_min_1") }), true);
    }
  });

  /* ------------------------------------------------------------------------
     Loop limit + distances
     ------------------------------------------------------------------------ */
  $("sSaveLimit").addEventListener("click", function () {
    var v = $("sLimit").value.trim();
    var n = v === "" ? null : Math.floor(Number(v));
    if (n !== null && (!isFinite(n) || n < 1)) { BY.sound.play("error"); BY.flash($("sLimitMsg"), "?", false); return; }
    BY.update(function (s) { s.config.loopLimit = n; });
    BY.applyLoopLimit();
    BY.sound.play("saved");
    BY.flash($("sLimitMsg"), BY.t("saved"), true);
  });

  $("sSaveDist").addEventListener("click", function () {
    var big = Number($("sBig").value), small = Number($("sSmall").value);
    if (!(big > 0) || !(small > 0)) { BY.sound.play("error"); BY.flash($("sDistMsg"), "?", false); return; }
    BY.update(function (s) { s.config.distances = { big: big, small: small }; });
    BY.sound.play("saved");
    BY.flash($("sDistMsg"), BY.t("saved"), true);
  });

  /* ------------------------------------------------------------------------
     Participants: add / rename (on blur or Enter) / remove
     ------------------------------------------------------------------------ */
  $("sAddForm").addEventListener("submit", function (e) {
    e.preventDefault();
    if (BY.raceStarted()) return;
    var name = $("sAddName").value.trim();
    if (!name) { BY.sound.play("error"); BY.flash($("sListMsg"), BY.t("name_empty"), false); return; }
    if (BY.nameTaken(name)) { BY.sound.play("error"); BY.flash($("sListMsg"), BY.t("name_taken"), false); return; }
    BY.update(function (s) { s.participants.push(BY.newParticipant(name)); });
    $("sAddName").value = "";
    $("sAddName").focus();
    BY.sound.play("click");
  });

  $("sList").addEventListener("change", function (e) {
    var row = e.target.closest("[data-id]");
    if (!row || BY.raceStarted()) return;
    var id = row.getAttribute("data-id");
    var name = e.target.value.trim();
    var p = BY.find(id);
    if (!name || BY.nameTaken(name, id)) {
      BY.sound.play("error");
      BY.flash($("sListMsg"), BY.t(name ? "name_taken" : "name_empty"), false);
      e.target.value = p.name;
      return;
    }
    BY.update(function () { p.name = name; });
    BY.sound.play("saved");
    BY.flash($("sListMsg"), BY.t("saved"), true);
  });

  $("sList").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && e.target.tagName === "INPUT") e.target.blur();
  });

  $("sList").addEventListener("click", function (e) {
    if (!e.target.closest("[data-remove]") || BY.raceStarted()) return;
    var id = e.target.closest("[data-id]").getAttribute("data-id");
    BY.update(function (s) { s.participants = s.participants.filter(function (p) { return p.id !== id; }); });
    BY.sound.play("click");
  });

  /* ------------------------------------------------------------------------
     Codes (stored as SHA-256 only)
     ------------------------------------------------------------------------ */
  function saveCode(inputId, key) {
    var code = BY.auth.normalise($(inputId).value);
    if (code.length < 3) { BY.sound.play("error"); BY.flash($("sCodeMsg"), BY.t("code_too_short"), false); return; }
    BY.auth.hashCode(code).then(function (h) {
      BY.update(function (s) { s.config[key] = h; });
      $(inputId).value = "";
      BY.sound.play("saved");
      BY.flash($("sCodeMsg"), BY.t("code_changed"), true);
    });
  }
  $("sSaveOrg").addEventListener("click", function () { saveCode("sOrgCode", "organiserCodeHash"); });
  $("sSaveSet").addEventListener("click", function () { saveCode("sSetCode", "settingsCodeHash"); });

  /* ------------------------------------------------------------------------
     Danger zone (two-step confirm)
     ------------------------------------------------------------------------ */
  document.querySelectorAll("[data-reset]").forEach(function (b) {
    b.addEventListener("click", function () {
      pendingReset = b.getAttribute("data-reset");
      $("sConfirm").hidden = false;
      BY.sound.play("click");
    });
  });
  $("sNo").addEventListener("click", function () { pendingReset = null; $("sConfirm").hidden = true; BY.sound.play("click"); });
  $("sYes").addEventListener("click", function () {
    if (pendingReset === "race") BY.resetRace();
    if (pendingReset === "all") BY.resetAll();
    pendingReset = null;
    $("sConfirm").hidden = true;
    BY.sound.play("abandon_confirm");
    BY.clock.poke();
    render();
  });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  BY.onChange(render);
  BY.boot(render);
  BY.music.attach();
  BY.auth.gate({
    area: "settings",
    hashKey: "settingsCodeHash",
    lockEl: $("lock"),
    contentEl: $("content"),
    onUnlock: render,
  });
})();
