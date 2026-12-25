/* ==========================================================================
   common.js — boot code shared by every page:
   loads the state, wires the header toggles (FR/EN, mute, voice, A+), keeps
   the screen awake, starts the race clock and sounds, and registers the
   service worker for offline use.
   ========================================================================== */
window.BY = window.BY || {};

/* Inline SVG icons for the mute toggle (flat, no external files). */
BY.ICONS = {
  soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 9l6 6M22 9l-6 6"/></svg>',
};

/**
 * Boot a page. onLangChange is called after the language changes so the page
 * can re-render its dynamic parts.
 */
BY.boot = function (onLangChange) {
  BY.load();
  BY.applyI18n();

  // FR / EN toggle: any element with [data-lang-toggle] containing buttons [data-lang].
  document.querySelectorAll("[data-lang-toggle] [data-lang]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var lang = btn.getAttribute("data-lang");
      BY.update(function (s) { s.config.language = lang; });
      BY.setLang(lang);
      BY.sound.play("click");
      syncChrome();
      if (onLangChange) onLangChange();
    });
  });

  // Mute toggle: [data-mute]
  document.querySelectorAll("[data-mute]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      BY.sound.toggle();
      BY.sound.play("click");
      syncChrome();
    });
  });

  // Voice announcements toggle: [data-voice]
  document.querySelectorAll("[data-voice]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (BY.voice) BY.voice.toggle();
      BY.sound.play("click");
      syncChrome();
    });
  });

  // Bigger text toggle: [data-bigtext]
  document.querySelectorAll("[data-bigtext]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      BY.update(function (s) { s.config.bigText = !s.config.bigText; });
      BY.sound.play("click");
      syncChrome();
    });
  });

  // Links marked [data-click] play the "nav" sound, then navigate a moment
  // later so the page change doesn't cut the sound off.
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-click]");
    if (!el) return;
    if (el.tagName === "A" && el.href && BY.state.config.soundOn) {
      e.preventDefault();
      BY.sound.play("nav");
      setTimeout(function () { location.href = el.href; }, 160);
    } else {
      BY.sound.play("click");
    }
  });

  BY.onChange(syncChrome);
  syncChrome();
  BY.sound.preload();
  BY.clock.start();
  keepAwake();
  lockScrollWithSheet();
  registerServiceWorker();
};

/* While a slide-in panel (#sheet) is open, only the panel scrolls: the page
   behind it stays still. */
function lockScrollWithSheet() {
  var sheet = document.getElementById("sheet");
  if (!sheet || !window.MutationObserver) return;
  var sync = function () { document.documentElement.classList.toggle("no-scroll", !sheet.hidden); };
  new MutationObserver(sync).observe(sheet, { attributes: true, attributeFilter: ["hidden"] });
  sync();
}

/* Keep the screen on while the app is open (Screen Wake Lock API).
   The browser drops the lock when the page is hidden, so ask again when it
   comes back, and on any touch in case the first request was refused. */
function keepAwake() {
  if (!("wakeLock" in navigator)) return;
  var lock = null;
  function request() {
    if (lock || document.visibilityState !== "visible") return;
    navigator.wakeLock.request("screen").then(function (l) {
      lock = l;
      BY.wakeLockActive = true;
      l.addEventListener("release", function () { lock = null; BY.wakeLockActive = false; });
    }).catch(function () { /* not allowed (e.g. battery saver): ignore */ });
  }
  request();
  document.addEventListener("visibilitychange", request);
  window.addEventListener("pointerdown", request, { passive: true });
}

/* Reflect language and sound state on the header controls. */
function syncChrome() {
  document.querySelectorAll("[data-lang-toggle] [data-lang]").forEach(function (btn) {
    btn.setAttribute("aria-pressed", String(btn.getAttribute("data-lang") === BY.lang));
  });
  var c = BY.state.config;
  document.documentElement.classList.toggle("big-text", !!c.bigText);
  document.querySelectorAll("[data-bigtext]").forEach(function (btn) {
    btn.setAttribute("aria-pressed", String(!!c.bigText));
    btn.setAttribute("aria-label", BY.t("big_text"));
    btn.classList.toggle("on", !!c.bigText);
  });
  document.querySelectorAll("[data-voice]").forEach(function (btn) {
    btn.textContent = BY.t("voice");
    btn.classList.toggle("off", !c.voiceOn);
    btn.setAttribute("aria-pressed", String(!!c.voiceOn));
    btn.setAttribute("aria-label", BY.t(c.voiceOn ? "voice_on" : "voice_off"));
    btn.hidden = !BY.voice || !BY.voice.supported;
  });
  var on = c.soundOn;
  document.querySelectorAll("[data-mute]").forEach(function (btn) {
    btn.innerHTML = on ? BY.ICONS.soundOn : BY.ICONS.soundOff;
    btn.classList.toggle("off", !on);
    btn.setAttribute("aria-label", BY.t(on ? "sound_on" : "sound_off"));
    btn.setAttribute("aria-pressed", String(!on));
  });
}

/* Offline support. Only works over http(s), e.g. GitHub Pages or localhost. */
function registerServiceWorker() {
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    // On your own computer: always the files on disk, never a saved copy.
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.unregister(); }).catch(function () {});
      return;
    }
    // A new version just took over: show it now, unless someone is using the page.
    if (navigator.serviceWorker.controller) {
      var used = false;
      ["pointerdown", "keydown"].forEach(function (ev) { window.addEventListener(ev, function () { used = true; }, { passive: true }); });
      navigator.serviceWorker.addEventListener("controllerchange", function () { if (!used) location.reload(); });
    }
    navigator.serviceWorker.register("sw.js").catch(function () { /* offline cache unavailable */ });
  }
}

/** Show a short status message in a .msg element, then clear it. */
BY.flash = function (el, text, ok) {
  if (!el) return;
  el.textContent = text;
  el.className = "msg " + (ok ? "ok" : "err");
  clearTimeout(el._t);
  el._t = setTimeout(function () { el.textContent = ""; }, 2600);
};
