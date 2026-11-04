/* ==========================================================================
   sound.js — action sounds and departure music.

   Every action has a sound generated in the browser (Web Audio API), so the app
   needs no sound files. To use your own file for an action instead, put it in
   /sounds and set its path in SOUND_FILES: a file that loads replaces the
   generated sound; a missing file falls back to it.

   Once the screen has been touched once, sounds can play at any time (needed
   for the countdown, which nobody taps for).
   ========================================================================== */
window.BY = window.BY || {};

/* Optional custom files, e.g. click: "sounds/click.mp3". null = generated sound. */
BY.SOUND_FILES = {
  click: null,           // any other button
  nav: null,             // opening settings / organiser / home
  tap_name: null,        // tapping a runner card
  arrive_big: null,      // ARRIVÉ after a full loop
  arrive_small: null,    // ARRIVÉ after a small loop
  milestone: null,       // a milestone reached (marathon, 10 loops…)
  choose_big: null,      // fixing the last loop to "full"
  choose_small: null,    // fixing the last loop to "small"
  abandon: null,         // tapping "Abandon" (asks for confirmation)
  abandon_confirm: null, // confirming a DNF
  countdown_show: null,  // countdown window pops up
  countdown_tick: null,  // countdown step while the window is hidden
  countdown_final: null, // countdown steps 10 … 1
  departure: null,       // "DÉPART" / "GO"
  unlock: null,          // right code entered
  lock: null,            // organiser / settings locked
  saved: null,           // a setting saved
  error: null,           // wrong code, refused action
};

/* Generated sounds. Each note: f = frequency (Hz), t = start (s), d = length (s),
   wave = sine | triangle | square | sawtooth, v = volume (0–1), to = slide to (Hz). */
BY.SYNTH = {
  click: [{ f: 1200, d: 0.04, wave: "square", v: 0.06 }],
  nav: [{ f: 660, d: 0.06 }, { f: 990, t: 0.06, d: 0.09 }],
  tap_name: [{ f: 520, to: 780, d: 0.09, v: 0.22 }],
  // Full loop = big fanfare, small loop = shorter one.
  arrive_big: [
    { f: 523, d: 0.11 }, { f: 659, t: 0.1, d: 0.11 }, { f: 784, t: 0.2, d: 0.11 },
    { f: 1047, t: 0.3, d: 0.45, v: 0.28 }, { f: 1319, t: 0.3, d: 0.45, v: 0.12, wave: "sine" },
  ],
  arrive_small: [{ f: 659, d: 0.1 }, { f: 784, t: 0.09, d: 0.1 }, { f: 1047, t: 0.18, d: 0.3 }],
  // Milestone: a longer triumphant run up, ending on a bright chord.
  milestone: [
    { f: 523, d: 0.09 }, { f: 659, t: 0.08, d: 0.09 }, { f: 784, t: 0.16, d: 0.09 }, { f: 1047, t: 0.24, d: 0.09 },
    { f: 784, t: 0.36, d: 0.09 }, { f: 1047, t: 0.44, d: 0.09 },
    { f: 1319, t: 0.52, d: 0.7, v: 0.25 }, { f: 1047, t: 0.52, d: 0.7, v: 0.18, wave: "sine" }, { f: 1568, t: 0.52, d: 0.7, v: 0.12, wave: "sine" },
  ],
  choose_big: [{ f: 196, to: 392, d: 0.16, wave: "square", v: 0.1 }, { f: 392, t: 0.15, d: 0.25, v: 0.25 }],
  choose_small: [{ f: 880, d: 0.07, v: 0.2 }, { f: 1175, t: 0.07, d: 0.16, v: 0.2 }],
  abandon: [{ f: 440, to: 330, d: 0.2, v: 0.2 }],
  // "Sad trombone": four falling notes, the last one wobbles down.
  abandon_confirm: [
    { f: 392, d: 0.28, wave: "sawtooth", v: 0.1 }, { f: 370, t: 0.3, d: 0.28, wave: "sawtooth", v: 0.1 },
    { f: 349, t: 0.6, d: 0.28, wave: "sawtooth", v: 0.1 }, { f: 330, to: 262, t: 0.9, d: 0.8, wave: "sawtooth", v: 0.1 },
  ],
  // Window pops up: a quick swoop up, then a bright double beep.
  countdown_show: [
    { f: 300, to: 1200, d: 0.12, wave: "sine", v: 0.25 },
    { f: 1047, t: 0.14, d: 0.14, wave: "sine", v: 0.4 }, { f: 1047, t: 0.32, d: 0.2, wave: "sine", v: 0.4 },
  ],
  countdown_tick: [{ f: 660, d: 0.18, wave: "sine", v: 0.35 }, { f: 660, t: 0.22, d: 0.18, wave: "sine", v: 0.35 }],
  countdown_final: [{ f: 880, d: 0.14, wave: "sine", v: 0.45 }],
  // Starting horn: a loud chord that rises.
  departure: [
    { f: 523, to: 587, d: 0.9, wave: "square", v: 0.09 }, { f: 659, to: 740, d: 0.9, wave: "square", v: 0.08 },
    { f: 784, to: 880, d: 0.9, wave: "sawtooth", v: 0.07 }, { f: 1047, t: 0.05, d: 0.9, wave: "sine", v: 0.25 },
  ],
  unlock: [{ f: 784, d: 0.08 }, { f: 1175, t: 0.08, d: 0.18 }],
  lock: [{ f: 1175, d: 0.08 }, { f: 784, t: 0.08, d: 0.16 }],
  saved: [{ f: 988, d: 0.06, v: 0.2 }, { f: 1319, t: 0.06, d: 0.1, v: 0.2 }],
  error: [{ f: 160, d: 0.1, wave: "square", v: 0.12 }, { f: 160, t: 0.14, d: 0.16, wave: "square", v: 0.12 }],
};

BY.sound = (function () {
  var Ctx = window.AudioContext || window.webkitAudioContext;
  var ctx = null;
  var raw = {};       // action -> ArrayBuffer (fetched, not decoded yet)
  var buffers = {};   // action -> AudioBuffer from a custom file (ready to play)
  var MASTER = 0.8;   // overall volume of generated sounds

  /* Fetch custom files, if any. A 404 or a network error keeps the generated sound. */
  function preload() {
    if (!Ctx) return;
    Object.keys(BY.SOUND_FILES).forEach(function (action) {
      var file = BY.SOUND_FILES[action];
      if (!file || !window.fetch) return;
      fetch(encodeURI(file))
        .then(function (r) { return r.ok ? r.arrayBuffer() : null; })
        .then(function (buf) { if (buf) { raw[action] = buf; decodeAll(); } })
        .catch(function () { /* missing file: generated sound */ });
    });
    // Browsers only allow audio after a user gesture: unlock on first touch.
    ["pointerdown", "touchstart", "keydown"].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true, capture: true });
    });
  }

  function unlock() {
    if (!Ctx) return;
    try {
      if (!ctx) ctx = new Ctx();
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { return; }
    decodeAll();
  }

  /* Decode fetched files once the audio context exists. */
  function decodeAll() {
    if (!ctx) return;
    Object.keys(raw).forEach(function (action) {
      var data = raw[action];
      delete raw[action];
      try {
        var done = function (b) { buffers[action] = b; };
        var p = ctx.decodeAudioData(data, done, function () { /* bad file: generated sound */ });
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* ignore */ }
    });
  }

  /* Play a generated sound: one oscillator + envelope per note. */
  function synth(notes) {
    var t0 = ctx.currentTime + 0.01;
    notes.forEach(function (n) {
      var start = t0 + (n.t || 0);
      var end = start + n.d;
      var osc = ctx.createOscillator();
      var g = ctx.createGain();
      osc.type = n.wave || "triangle";
      osc.frequency.setValueAtTime(n.f, start);
      if (n.to) osc.frequency.exponentialRampToValueAtTime(n.to, end);
      // Quick attack, smooth release: no clicks.
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime((n.v || 0.3) * MASTER, start + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(start);
      osc.stop(end + 0.02);
    });
  }

  /* Play the sound for an action. Silent if muted or not unlocked yet. */
  function play(action) {
    if (!BY.state || !BY.state.config.soundOn || !ctx) return;
    try {
      if (buffers[action]) {
        var src = ctx.createBufferSource();
        src.buffer = buffers[action];
        src.connect(ctx.destination);
        src.start(0);
      } else if (BY.SYNTH[action]) {
        synth(BY.SYNTH[action]);
      }
    } catch (e) { /* ignore */ }
  }

  function toggle() {
    BY.update(function (s) { s.config.soundOn = !s.config.soundOn; });
    return BY.state.config.soundOn;
  }

  return {
    preload: preload, play: play, toggle: toggle,
    /* Shared with BY.music: the unlocked audio context (null until first touch). */
    context: function () { return ctx; },
  };
})();

/* ==========================================================================
   Departure music: a song that starts a set time before every departure.
   The song is lined up with the departure: if the app opens late, it starts
   partway through so "DÉPART" always lands on the same moment in the song.
   ========================================================================== */
BY.MUSIC = {
  file: "sounds/Exit Music (For A Film).mp3",
  leadSeconds: 240,   // start 4:00 before each departure (so GO = 4:00 in the song)
  fadeAtSeconds: 245, // start fading at 4:05 in the song (5 s after GO)
  fadeSeconds: 3,     // fade length
};

BY.music = (function () {
  var el = null;          // <audio> element, playing from a blob URL (works offline, seekable)
  var gain = null;        // Web Audio gain node, used for the fade (iPads ignore el.volume)
  var unlocked = false;
  var playingFor = null;  // departure timestamp the song is playing for
  var fading = false;

  function load() {
    if (!window.fetch || typeof Audio === "undefined") return;
    fetch(encodeURI(BY.MUSIC.file))
      .then(function (r) { return r.ok ? r.blob() : null; })
      .then(function (blob) {
        if (!blob) return;
        el = new Audio();
        el.preload = "auto";
        el.src = URL.createObjectURL(blob);
      })
      .catch(function () { /* no music file: stay silent */ });
    ["pointerdown", "touchstart", "keydown"].forEach(function (ev) {
      window.addEventListener(ev, unlock, { passive: true });
    });
  }

  /* Browsers only let audio start by itself after a touch: on the first touch,
     play and pause the element silently so later plays are allowed. */
  function unlock() {
    if (unlocked || !el) return;
    var ctx = BY.sound.context();
    if (!ctx) return; // BY.sound creates the context on the same touch; retry next time
    try {
      if (!gain) {
        gain = ctx.createGain();
        ctx.createMediaElementSource(el).connect(gain);
        gain.connect(ctx.destination);
      }
      gain.gain.value = 0;
      var p = el.play();
      var done = function () { if (!playingFor) el.pause(); unlocked = true; };
      if (p && p.then) p.then(done).catch(function () {}); else done();
    } catch (e) { /* ignore */ }
  }

  function stop() {
    playingFor = null;
    fading = false;
    if (el) { try { el.pause(); } catch (e) { /* ignore */ } }
  }

  function startAt(target, offset) {
    var ctx = BY.sound.context();
    playingFor = target;
    fading = false;
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(1, ctx.currentTime);
      el.currentTime = Math.max(0, offset);
      var p = el.play();
      if (p && p.catch) p.catch(function () { playingFor = null; });
    } catch (e) { playingFor = null; }
  }

  function fadeOut() {
    var ctx = BY.sound.context();
    fading = true;
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + BY.MUSIC.fadeSeconds);
    } catch (e) { /* ignore */ }
    setTimeout(stop, BY.MUSIC.fadeSeconds * 1000 + 100);
  }

  /** Called on every clock tick with the time and the upcoming departure (ms). */
  function update(now, nextTarget) {
    if (!el || !gain || !unlocked) return;
    if (!BY.state.config.soundOn) { if (playingFor) stop(); return; }

    var lead = BY.MUSIC.leadSeconds * 1000;
    var afterGo = (BY.MUSIC.fadeAtSeconds - BY.MUSIC.leadSeconds) * 1000;

    if (playingFor) {
      // Departure time changed by an organiser before GO: follow the new time.
      if (now < playingFor && nextTarget !== playingFor) {
        if (nextTarget != null && nextTarget - now <= lead) startAt(nextTarget, (lead - (nextTarget - now)) / 1000);
        else stop();
        return;
      }
      if (!fading && now >= playingFor + afterGo) fadeOut();
      return;
    }

    // Start (or catch up) inside the window before the next departure.
    if (nextTarget != null && nextTarget - now <= lead && nextTarget > now) {
      startAt(nextTarget, (lead - (nextTarget - now)) / 1000);
    }
  }

  /* Current status, handy for debugging in the browser console. */
  function status() {
    return {
      loaded: !!el, unlocked: unlocked, playingFor: playingFor, fading: fading,
      time: el ? el.currentTime : null, volume: gain ? gain.gain.value : null,
    };
  }

  return { load: load, update: update, stop: stop, status: status };
})();
