/* ==========================================================================
   results.js — results page (results.html): standings, race totals, and
   everyone's medal. Open results.html#<runner id> to show one medal directly.
   No places are shown; only the last runner standing is highlighted.

   Medal GIFs take a moment to make, so they are made one by one in the
   background (the medal being looked at goes first). "Save" can then open
   the share menu straight from the tap, which iPads require.
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var gifs = {};        // runner id -> { sig, file }
  var queue = [];       // runner ids waiting for their GIF
  var working = false;
  var openId = null;
  var posterFile = null, posterUrl = null, posterTimer = null;

  /* ------------------------------------------------------------------------
     Group poster (one PNG with everyone), remade shortly after any change
     ------------------------------------------------------------------------ */
  function schedulePoster() {
    clearTimeout(posterTimer);
    posterTimer = setTimeout(function () {
      if (!BY.state.participants.length) return;
      BY.medal.poster().then(function (f) {
        posterFile = f;
        if (posterUrl) URL.revokeObjectURL(posterUrl);
        posterUrl = URL.createObjectURL(f);
        $("rPosterImg").src = posterUrl;
        $("rPosterImg").hidden = false;
        $("rPosterSave").disabled = false;
      });
    }, 300);
  }
  $("rPosterSave").addEventListener("click", function () {
    if (!posterFile) return;
    BY.sound.play("saved");
    BY.medal.save([posterFile]);
  });
  $("rPosterImg").addEventListener("click", function () { $("rPosterSave").click(); });

  /* Anything that changes the medal changes its signature → GIF remade. */
  function signature(row) {
    var c = BY.state.config;
    return JSON.stringify([row.p.name, row.stats, row.p.history, BY.allMilestones(row.p), BY.medal.isWinner(row), BY.lang, BY.state.departures[0],
      c.location, c.edition, BY.state.participants.length]);
  }
  function rowOf(id) { return BY.ranking().filter(function (r) { return r.p.id === id; })[0]; }
  function ready(id) { var row = rowOf(id), g = gifs[id]; return !!(row && g && g.sig === signature(row)); }

  /* ------------------------------------------------------------------------
     GIF queue
     ------------------------------------------------------------------------ */
  function queueAll(first) {
    var ids = BY.ranking().map(function (r) { return r.p.id; }).filter(function (id) { return !ready(id); });
    if (first && ids.indexOf(first) !== -1) ids = [first].concat(ids.filter(function (id) { return id !== first; }));
    queue = ids;
    work();
    refreshButtons();
  }

  function work() {
    if (working || !queue.length) return;
    var id = queue.shift(), row = rowOf(id);
    if (!row) { work(); return; }
    working = true;
    var sig = signature(row);
    BY.medal.gif(row).then(function (file) {
      gifs[id] = { sig: sig, file: file };
    }).catch(function (e) {
      console.warn("GIF failed", e);
    }).then(function () {
      working = false;
      refreshButtons();
      work();
    });
  }

  function refreshButtons() {
    var rows = BY.ranking();
    var done = rows.filter(function (r) { return ready(r.p.id); }).length;
    var all = $("rSaveAll");
    all.disabled = !rows.length || done < rows.length;
    all.textContent = done < rows.length ? BY.t("preparing_n", { i: done, n: rows.length }) : BY.t("save_all");
    var b = document.querySelector("#sheet [data-save]");
    if (b) {
      b.disabled = !ready(openId);
      b.textContent = BY.t(ready(openId) ? "save_image" : "preparing");
    }
  }

  /* ------------------------------------------------------------------------
     Standings
     ------------------------------------------------------------------------ */
  function render() {
    var rows = BY.ranking();
    var t = BY.raceTotals();
    var winner = BY.lastStanding();
    $("rKm").textContent = BY.fmtKm(t.km);
    $("rLoops").textContent = t.loops;
    $("rDeps").textContent = t.departures;
    $("rDur").textContent = t.durationMs ? BY.fmtDuration(t.durationMs) : "--:--";
    $("rTitle").textContent = BY.t(BY.raceOver() ? "standings_final" : "standings_live");
    $("rCount").textContent = String(rows.length);
    $("rEmpty").hidden = rows.length > 0;

    $("rList").innerHTML = rows.map(function (r) {
      var win = winner && winner.id === r.p.id;
      var st = { running: "orange", resting: "lime", finished: "lime", eliminated: "orange", dnf: "orange" }[r.p.status] || "";
      return '<button type="button" class="rank-row' + (win ? " winner" : "") + '" data-id="' + r.p.id + '">' +
        '<span class="mini-medal' + (win ? " winner" : "") + '">' + r.stats.loops + "</span>" +
        '<span class="who"><span class="name">' + BY.esc(r.p.name) + "</span>" +
        '<span class="tags">' +
        (win ? '<span class="tag lime">' + BY.esc(BY.t("winner")) + "</span>" : '<span class="tag ' + st + '">' + BY.esc(BY.t("st_" + r.p.status)) + "</span>") +
        '<span class="tag r2">' + r.stats.loops + " " + BY.esc(BY.t(r.stats.loops === 1 ? "loop_1" : "loops")) + "</span></span></span>" +
        '<span class="km">' + BY.esc(BY.fmtKm(r.stats.km)) + "<small>" + BY.esc(BY.t("distance").toUpperCase()) + "</small></span>" +
        "</button>";
    }).join("");

    if (openId) renderSheet(false);
    queueAll(openId);
    schedulePoster();
  }

  $("rList").addEventListener("click", function (e) {
    var b = e.target.closest("[data-id]");
    if (b) openSheet(b.getAttribute("data-id"));
  });

  $("rSaveAll").addEventListener("click", function () {
    var files = BY.ranking().filter(function (r) { return ready(r.p.id); }).map(function (r) { return gifs[r.p.id].file; });
    BY.sound.play("saved");
    BY.medal.save(files);
  });

  /* ------------------------------------------------------------------------
     One runner's medal
     ------------------------------------------------------------------------ */
  var sheet = $("sheet");
  var backdrop = $("backdrop");

  function openSheet(id) {
    if (!BY.find(id)) return;
    openId = id;
    BY.sound.play("arrive_big");
    sheet.hidden = false;
    backdrop.hidden = false;
    sheet.style.animation = "none"; void sheet.offsetWidth; sheet.style.animation = "";
    renderSheet(true);
    queueAll(id); // this runner's GIF first
  }

  function closeSheet() {
    openId = null;
    sheet.hidden = true;
    backdrop.hidden = true;
    sheet.innerHTML = "";
    if (location.hash) history.replaceState(null, "", location.pathname);
  }

  /* animate = play the medal drop (only when opening, not on refresh). */
  function renderSheet(animate) {
    var row = rowOf(openId);
    if (!row) { closeSheet(); return; }
    var h = '<div class="sheet-head"><span></span><button type="button" class="btn outline" data-close>' + BY.esc(BY.t("close")) + "</button></div>";
    h += BY.medal.html(row);
    h += '<button type="button" class="btn lime block" data-save disabled></button>';
    h += '<p class="note">' + BY.esc(BY.t("share_hint")) + "</p>";
    sheet.innerHTML = animate ? h : h.replace(/ play"/g, '"');
    refreshButtons();
  }

  sheet.addEventListener("click", function (e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-close")) { BY.sound.play("click"); closeSheet(); return; }
    if (b.hasAttribute("data-save") && ready(openId)) { BY.sound.play("saved"); BY.medal.save([gifs[openId].file]); }
  });
  backdrop.addEventListener("click", closeSheet);

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  BY.onChange(render);
  BY.boot(render);
  var hashId = decodeURIComponent(location.hash.slice(1));
  if (hashId && BY.find(hashId)) openId = hashId;
  render();
  if (openId) openSheet(openId);
})();
