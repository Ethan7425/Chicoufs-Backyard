/* ==========================================================================
   bibs.js — printable race bibs (bibs.html), behind the organiser code.
   All the same: the number and the name are left blank, to write by hand.
   Drawn in millimetres (viewBox 210 × 148.5), 9 mm in from the paper's edge
   because home printers can't print right up to it.
   ========================================================================== */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var INK = "#101010", LIME = "#d4ff3a", ORANGE = "#ff5a1f", CREAM = "#f4f1ea";

  /* Where to push the safety pins through. */
  function hole(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="2.5" fill="#fff" stroke="' + INK + '" stroke-width=".4"/>'; }

  function bib(cut) {
    return '<svg class="bib" viewBox="0 0 210 148.5" role="img" aria-label="' + BY.esc(BY.t("bibs")) + '">' +
      '<rect x="10" y="9" width="190" height="27" fill="' + INK + '"/>' +
      '<text x="105" y="25.8" font-size="9.2" text-anchor="middle" fill="' + CREAM + '">La Backyard <tspan fill="' + ORANGE +
        '">des</tspan> <tspan fill="' + LIME + '">Chicoufs</tspan></text>' +
      '<rect x="10" y="36" width="190" height="8" fill="' + ORANGE + '"/>' +
      '<text x="105" y="41.7" font-size="4.6" letter-spacing=".6" text-anchor="middle" fill="' + INK + '">' + BY.esc(BY.t("dk1_stk")) + "</text>" +
      '<rect x="10" y="110" width="190" height="29.5" fill="' + LIME + '"/>' +
      '<text x="25" y="117" font-size="4.2" fill="' + INK + '">' + BY.esc(BY.t("bib_name")) + "</text>" +
      '<text x="15" y="52" font-size="4.2" fill="' + INK + '">' + BY.esc(BY.t("bib_number")) + "</text>" +
      '<rect x="10" y="9" width="190" height="130.5" fill="none" stroke="' + INK + '" stroke-width="1"/>' +
      hole(17, 16) + hole(193, 16) + hole(17, 132.5) + hole(193, 132.5) +
      (cut ? '<path d="M0 148.2H210" stroke="' + INK + '" stroke-width=".25" stroke-dasharray="3 2"/>' : "") +
      "</svg>";
  }

  function count() { return Math.max(1, Math.min(100, Math.floor(Number($("bCount").value)) || 1)); }

  function render() {
    var n = count(), h = "";
    for (var i = 0; i < n; i++) h += bib(i % 2 === 0);  // cut line under the top bib of each sheet
    $("bibs").innerHTML = h;
    $("bSheets").textContent = BY.t("bib_sheets", { n: n, s: Math.ceil(n / 2) });
  }

  $("bCount").addEventListener("input", render);
  $("bPrint").addEventListener("click", function () {
    BY.sound.play("click");
    window.print();
  });

  BY.boot(render);
  BY.auth.gate({
    area: "org",
    hashKey: "organiserCodeHash",
    lockEl: $("lock"),
    contentEl: $("content"),
    onUnlock: render,
  });
})();
