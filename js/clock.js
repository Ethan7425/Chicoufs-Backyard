/* ==========================================================================
   clock.js — the race clock.
   Runs on every page so departures fire even if the organiser page is open.

   Accuracy: remaining time is recomputed from the target timestamp on every
   tick (never by counting ticks), and the next tick is scheduled just after
   the next whole-second boundary, so the display never drifts.

   Events (subscribe with BY.clock.on(name, fn)):
     "tick"      ({ now, target, remainingMs })   every tick
     "step"      ({ step, target })               a countdown step was reached
     "departure" ({ n, at, eliminated, live })    a departure was given
   ========================================================================== */
window.BY = window.BY || {};

BY.clock = (function () {
  /* Countdown steps in seconds before departure. 0 = "DÉPART" / "GO". */
  var STEPS = [300, 180, 60, 30, 20, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];

  /* A departure that is processed more than this late (e.g. the tablet was
     asleep) is still applied, but without the GO screen and sound. */
  var LIVE_WINDOW_MS = 4000;

  var handlers = { tick: [], step: [], departure: [] };
  var armedTarget = null;   // the target the "passed" steps refer to
  var passed = {};          // step -> true once fired for armedTarget
  var timer = null;

  function emit(name, data) { handlers[name].forEach(function (fn) { fn(data); }); }

  /* Seconds left, rounded up: 300 means "between 299.001 and 300.000 s". */
  function secondsLeft(target, now) { return Math.ceil((target - now) / 1000); }

  /* (Re)arm the steps for a new target: steps already behind us are skipped. */
  function arm(target, now) {
    armedTarget = target;
    passed = {};
    if (target == null) return;
    var r = secondsLeft(target, now);
    STEPS.forEach(function (s) { if (s > r) passed[s] = true; });
  }

  function tick() {
    var now = Date.now();
    var target = BY.nextDepartureTs();

    // 1. Give every departure whose time has come (usually just one).
    var guard = 0;
    while (target != null && now >= target && guard < 48) {
      var live = now - target < LIVE_WINDOW_MS;
      var eliminated = BY.processDeparture(target);
      var n = BY.state.departures.length;
      emit("departure", { n: n, at: target, eliminated: eliminated, live: live });
      if (live) emit("step", { step: 0, target: target });
      target = BY.nextDepartureTs();
      arm(target, now);
      guard++;
    }

    // 2. Countdown steps for the upcoming departure.
    if (target !== armedTarget) arm(target, now);
    if (target != null) {
      var r = secondsLeft(target, now);
      var due = STEPS.filter(function (s) { return s > 0 && s >= r && !passed[s]; });
      if (due.length) {
        due.forEach(function (s) { passed[s] = true; });
        // Only announce the latest one (no burst after a sleep).
        emit("step", { step: Math.min.apply(null, due), target: target });
      }
    }

    emit("tick", { now: now, target: target, remainingMs: target == null ? null : target - now });

    // 3. Schedule the next tick just after the next whole second of the countdown.
    var delay = 250;
    if (target != null) {
      var toBoundary = (target - Date.now()) % 1000;
      if (toBoundary <= 0) toBoundary += 1000;
      delay = Math.min(250, toBoundary + 5);
    }
    timer = setTimeout(tick, delay);
  }

  return {
    STEPS: STEPS,
    on: function (name, fn) { handlers[name].push(fn); },
    start: function () { if (!timer) tick(); },
    /* Force an immediate tick, e.g. after the organiser changes the time. */
    poke: function () { clearTimeout(timer); timer = null; tick(); },
  };
})();
