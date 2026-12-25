/* ==========================================================================
   voice.js — spoken announcements with the tablet's built-in voice
   (Web Speech API, works offline on iPad and Android).
   Toggle: config.voiceOn (VOIX button on the main screen). The mute button
   silences it too.
   ========================================================================== */
window.BY = window.BY || {};

BY.voice = (function () {
  var synth = window.speechSynthesis;
  var RATE = 1.0;   // speaking speed (0.5 – 2)

  /* Pick the best voice for the current language. */
  function pickVoice(lang) {
    if (!synth) return null;
    var voices = synth.getVoices() || [];
    var exact = voices.filter(function (v) { return v.lang && v.lang.toLowerCase().indexOf(lang) === 0; });
    // Prefer a local (offline) voice.
    return exact.filter(function (v) { return v.localService; })[0] || exact[0] || null;
  }

  /* iPads only speak after a touch: say nothing once on the first touch. */
  function unlock() {
    if (!synth) return;
    try { var u = new SpeechSynthesisUtterance(""); u.volume = 0; synth.speak(u); } catch (e) { /* ignore */ }
    TOUCHES.forEach(function (ev) { window.removeEventListener(ev, unlock); });
  }
  // The release of a finger, not the press: that's what browsers accept.
  var TOUCHES = ["pointerup", "touchend", "click", "keydown"];
  TOUCHES.forEach(function (ev) { window.addEventListener(ev, unlock, { passive: true }); });

  /** Say a sentence. Queued after anything already being said, unless `now`
      is true: then it cuts in (the last seconds must land on time). */
  function say(text, now) {
    if (!synth || !text || !BY.state) return;
    var c = BY.state.config;
    if (!c.voiceOn || !c.soundOn) return;
    try {
      var u = new SpeechSynthesisUtterance(text);
      var lang = BY.lang === "en" ? "en" : "fr";
      u.lang = lang === "en" ? "en-GB" : "fr-FR";
      var v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = RATE;
      u.volume = c.voiceVolume / 100; // set in the settings
      if (now && (synth.speaking || synth.pending)) synth.cancel();
      synth.speak(u);
    } catch (e) { /* ignore */ }
  }

  /** Stop talking now. */
  function cancel() { if (synth) try { synth.cancel(); } catch (e) { /* ignore */ } }

  function toggle() {
    BY.update(function (s) { s.config.voiceOn = !s.config.voiceOn; });
    if (!BY.state.config.voiceOn) cancel();
    return BY.state.config.voiceOn;
  }

  /** A duration said out loud: "42 minutes 13" / "1 heure 05". */
  function duration(ms) {
    var total = Math.ceil(ms / 1000); // same rounding as the screen
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    if (h) return BY.t("dur_h", { h: h, m: String(m).padStart(2, "0") });
    if (!m) return BY.t("t_sec_n", { n: s });
    return s ? BY.t("dur_m", { m: m, s: s }) : BY.t(m === 1 ? "t_min_1" : "t_min_n", { n: m });
  }

  /** "Ana, Bruno et Chloé" */
  function list(names) {
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " " + BY.t("say_and") + " " + names[names.length - 1];
  }

  // Voices load asynchronously in some browsers.
  if (synth && synth.addEventListener) synth.addEventListener("voiceschanged", function () {});

  return { say: say, cancel: cancel, toggle: toggle, duration: duration, list: list, supported: !!synth };
})();
