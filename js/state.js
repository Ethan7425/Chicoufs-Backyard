/* ==========================================================================
   state.js — the single source of truth, saved in one localStorage key.
   All race rules (departures, arrivals, eliminations, loop limit) live here,
   so the three pages behave exactly the same.

   Shape of the saved object:
   {
     version: 1,
     config: {
       startTime: ISO string | null,   // first departure
       loopLimit: number | null,       // null = no limit
       distances: { small: 3.5, big: 6.7 },
       language: "fr" | "en",
       organiserCodeHash, settingsCodeHash,   // SHA-256 hex, never plain text
       soundOn: true, voiceOn: true, bigText: false,
       location, edition, message,    // event info (home page + medals)
       celebrations, testMode         // organiser options
     },
     participants: [{
       id, name,
       status: "ready" | "running" | "resting" | "eliminated" | "dnf" | "finished",
       loopsDone,
       history: [{ loopNumber, type: "big"|"small", departedAt, finishedAt, credited? }],
                                             // type = what the runner said on arrival
       restUntil: ISO | null,                // next departure, while resting
       currentLoop: { loopNumber, departedAt } | null,  // while running
       missedLoop: same | null,              // loop they were on when eliminated
       eliminatedAt: { departure, at } | null
     }],
     events: [{ at, id, name, loopNumber, type, ms, milestones }],  // latest arrivals
     departures: [{ n, at: ISO, manual: bool }],  // departures already given
     nextOverride: ISO | null                      // organiser's manual next departure
   }
   ========================================================================== */
window.BY = window.BY || {};

BY.STORAGE_KEY = "backyard-state-v1";
BY.HOUR = 60 * 60 * 1000;

/* Default code hashes. Both codes are "TMB" (organiser and settings).
   Codes are uppercased and trimmed before hashing. See README to change them. */
BY.DEFAULT_ORGANISER_HASH = "99322d4d10cf533289e37624ae1e1f6d6be127cb894dac12bb6d9b514824863d";
BY.DEFAULT_SETTINGS_HASH = "99322d4d10cf533289e37624ae1e1f6d6be127cb894dac12bb6d9b514824863d";

/* Loop type recorded when an organiser credits a missed loop (undo elimination). */
BY.CREDITED_LOOP = "big";

/* ARRIVÉ is refused this soon after a departure (protects against mis-taps). */
BY.MIN_LOOP_MS = 2 * 60 * 1000;

/* Statuses that are still "in the race". */
BY.ACTIVE = ["ready", "running", "resting"];

BY.defaultState = function () {
  return {
    version: 1,
    config: {
      startTime: null,
      loopLimit: null,
      distances: { small: 3.5, big: 6.7 },
      language: "fr",
      organiserCodeHash: BY.DEFAULT_ORGANISER_HASH,
      settingsCodeHash: BY.DEFAULT_SETTINGS_HASH,
      soundOn: true,
      voiceOn: true,      // spoken announcements
      musicVolume: 100,   // departure music, 0 to 100
      voiceVolume: 100,   // spoken announcements, 0 to 100
      bigText: false,     // A+ bigger text
      location: "",       // shown on the home page and the medals
      edition: "",        // e.g. "Édition #1"
      message: "",        // "message du jour" on the home page
      celebrations: true, // full-screen splash on each arrival (organiser option)
      testMode: false,    // organiser option: allow ARRIVÉ right after a departure
    },
    events: [],           // latest arrivals, for the live leaderboard
    participants: [],
    departures: [],
    nextOverride: null,
  };
};

/* --------------------------------------------------------------------------
   Load / save / change listeners
   -------------------------------------------------------------------------- */
var listeners = [];

/** Read the state from localStorage, filling in any missing fields. */
BY.load = function () {
  var base = BY.defaultState();
  var saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(BY.STORAGE_KEY) || "null");
  } catch (e) {
    saved = null;
  }
  if (saved && typeof saved === "object") {
    base.config = Object.assign(base.config, saved.config || {});
    base.config.distances = Object.assign({ small: 3.5, big: 6.7 }, (saved.config || {}).distances || {});
    base.participants = Array.isArray(saved.participants) ? saved.participants : [];
    base.departures = Array.isArray(saved.departures) ? saved.departures : [];
    base.nextOverride = saved.nextOverride || null;
    base.events = Array.isArray(saved.events) ? saved.events : [];
  }
  BY.state = base;
  BY.setLang(base.config.language);
  return base;
};

/** Write the state to localStorage. Fails quietly (e.g. private mode). */
BY.save = function () {
  try {
    localStorage.setItem(BY.STORAGE_KEY, JSON.stringify(BY.state));
  } catch (e) {
    console.warn("Could not save state", e);
  }
};

/** Register a callback run after every change. */
BY.onChange = function (fn) { listeners.push(fn); };

function notify() { listeners.forEach(function (fn) { fn(BY.state); }); }

/** Run a mutation, then save and notify. Use this for every change. */
BY.update = function (mutator) {
  var result = mutator(BY.state);
  BY.save();
  notify();
  return result;
};

/* Another tab changed the data: reload it (keeps tabs in step). */
window.addEventListener("storage", function (e) {
  if (e.key === BY.STORAGE_KEY) { BY.load(); notify(); }
});

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */
BY.uid = function () { return "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };

BY.ts = function (iso) { return iso ? new Date(iso).getTime() : null; };
BY.iso = function (ms) { return new Date(ms).toISOString(); };

BY.find = function (id) {
  return BY.state.participants.find(function (p) { return p.id === id; }) || null;
};

BY.isActive = function (p) { return BY.ACTIVE.indexOf(p.status) !== -1; };

BY.raceStarted = function () { return BY.state.departures.length > 0; };

BY.activeCount = function () { return BY.state.participants.filter(BY.isActive).length; };

/** Race is over once it has started and nobody is still in. With no runners
    added at all, the clock just keeps giving a departure every hour. */
BY.raceOver = function () {
  return BY.raceStarted() && BY.state.participants.length > 0 && BY.activeCount() === 0;
};

/** Timestamp (ms) of the scheduled departure following the last one, ignoring overrides. */
BY.scheduledNextTs = function () {
  var deps = BY.state.departures;
  if (deps.length) return BY.ts(deps[deps.length - 1].at) + BY.HOUR;
  return BY.ts(BY.state.config.startTime);
};

/** Timestamp (ms) of the next departure, or null if none (not set / race over). */
BY.nextDepartureTs = function () {
  if (BY.raceOver()) return null;
  if (BY.state.nextOverride) return BY.ts(BY.state.nextOverride);
  return BY.scheduledNextTs();
};

/** Number of the next departure (1 = first). */
BY.nextDepartureNumber = function () { return BY.state.departures.length + 1; };

BY.limitReached = function (p) {
  var lim = BY.state.config.loopLimit;
  return lim != null && lim > 0 && p.loopsDone >= lim;
};

/* --------------------------------------------------------------------------
   Race rules
   -------------------------------------------------------------------------- */

/**
 * Give a departure. Called by clock.js when the clock reaches it.
 * - Runners still "running" did not come back in time: eliminated.
 * - "resting" and "ready" runners set off. They say which loop they did
 *   (big or small) when they come back.
 * Returns the list of ids that were eliminated.
 */
BY.processDeparture = function (ms) {
  return BY.update(function (s) {
    var at = BY.iso(ms);
    // Guard against processing the same departure twice (e.g. two tabs).
    if (s.departures.some(function (d) { return d.at === at; })) return [];
    var n = s.departures.length + 1;
    var eliminated = [];

    s.participants.forEach(function (p) {
      if (p.status === "running") {
        p.status = "eliminated";
        p.missedLoop = p.currentLoop;
        p.currentLoop = null;
        p.eliminatedAt = { departure: n, at: at };
        eliminated.push(p.id);
      } else if (p.status === "resting" || p.status === "ready") {
        p.status = "running";
        p.currentLoop = { loopNumber: p.loopsDone + 1, departedAt: at };
        p.restUntil = null;
      }
    });

    s.departures.push({ n: n, at: at, manual: !!s.nextOverride });
    s.nextOverride = null;
    return eliminated;
  });
};

/**
 * Runner came back and said which loop they did ("big" or "small").
 * Returns { ok, loopNumber, finished } or { ok:false, tooEarly? }.
 */
BY.arrive = function (id, type) {
  return BY.update(function () {
    var p = BY.find(id);
    if (!p || p.status !== "running" || !p.currentLoop) return { ok: false };
    var loop = p.currentLoop;
    // Nobody finishes a loop in under MIN_LOOP_MS: this is a mis-tap right after a departure.
    var minMs = BY.state.config.testMode ? 0 : BY.MIN_LOOP_MS;
    if (Date.now() - BY.ts(loop.departedAt) < minMs) return { ok: false, tooEarly: true };
    var before = BY.stats(p);
    p.loopsDone += 1;
    p.history.push({
      loopNumber: p.loopsDone,
      type: type === "small" ? "small" : "big",
      departedAt: loop.departedAt,
      finishedAt: new Date().toISOString(),
    });
    p.currentLoop = null;
    var reached = BY.newMilestones(before, BY.stats(p));
    logEvent(p, reached);
    if (BY.limitReached(p)) {
      p.status = "finished";
      p.restUntil = null;
      return { ok: true, loopNumber: p.loopsDone, finished: true, milestones: reached };
    }
    p.status = "resting";
    var next = BY.nextDepartureTs();
    p.restUntil = next ? BY.iso(next) : null;
    return { ok: true, loopNumber: p.loopsDone, finished: false, milestones: reached };
  });
};

/** The loop type of a runner's last validated loop, or null. */
BY.lastLoop = function (p) { return p.history.length ? p.history[p.history.length - 1] : null; };

/** Runner tapped the wrong loop on arrival: fix the type of their last loop. */
BY.fixLastLoop = function (id, type) {
  return BY.update(function () {
    var p = BY.find(id);
    var last = p && BY.lastLoop(p);
    if (!last) return false;
    last.type = type;
    var ev = BY.state.events.filter(function (e) { return e.id === id && e.loopNumber === last.loopNumber; })[0];
    if (ev) ev.type = type;
    return true;
  });
};

/** Runner gives up (DNF). Permanent until an organiser reactivates them. */
BY.abandon = function (id) {
  return BY.update(function () {
    var p = BY.find(id);
    if (!p || !BY.isActive(p)) return false;
    setStatus(p, "dnf");
    return true;
  });
};

/** Re-check every waiting runner against the loop limit (after it changes). */
BY.applyLoopLimit = function () {
  BY.update(function (s) {
    s.participants.forEach(function (p) {
      if ((p.status === "resting" || p.status === "ready") && BY.limitReached(p)) setStatus(p, "finished");
    });
  });
};

/**
 * Change a runner's status with sensible side effects (organiser use).
 * Not wrapped in BY.update: call it inside one.
 */
function setStatus(p, status) {
  var lastDep = BY.state.departures[BY.state.departures.length - 1];
  p.status = status;
  if (status === "running") {
    if (!p.currentLoop) {
      p.currentLoop = {
        loopNumber: p.loopsDone + 1,
        departedAt: lastDep ? lastDep.at : new Date().toISOString(),
      };
    }
  } else {
    p.currentLoop = null;
  }
  if (status === "resting") {
    var next = BY.nextDepartureTs();
    p.restUntil = next ? BY.iso(next) : null;
  } else {
    p.restUntil = null;
  }
  if (status !== "eliminated") { p.eliminatedAt = null; p.missedLoop = null; }
}
BY.setStatus = function (id, status) {
  BY.update(function () { var p = BY.find(id); if (p) setStatus(p, status); });
};

/** Bring a DNF / eliminated / finished runner back: waits for the next departure. */
BY.reactivate = function (id) {
  BY.update(function () {
    var p = BY.find(id);
    if (p) setStatus(p, BY.raceStarted() ? "resting" : "ready");
  });
};

/**
 * Undo an automatic elimination for lateness: credit the missed loop (as a
 * full loop; organisers can switch it in the history) and put the runner back
 * on the loop that just started.
 */
BY.undoElimination = function (id) {
  BY.update(function () {
    var p = BY.find(id);
    if (!p || p.status !== "eliminated") return;
    var missed = p.missedLoop;
    var elimAt = p.eliminatedAt ? p.eliminatedAt.at : new Date().toISOString();
    p.loopsDone += 1;
    p.history.push({
      loopNumber: p.loopsDone,
      type: BY.CREDITED_LOOP,
      departedAt: missed ? missed.departedAt : null,
      finishedAt: elimAt,
      credited: true,
    });
    p.eliminatedAt = null;
    p.missedLoop = null;
    if (BY.limitReached(p)) { setStatus(p, "finished"); return; }
    p.status = "running";
    p.currentLoop = { loopNumber: p.loopsDone + 1, departedAt: elimAt };
    p.restUntil = null;
  });
};

/* --------------------------------------------------------------------------
   Milestones: announced on arrival, shown on the leaderboard and the medal
   -------------------------------------------------------------------------- */
BY.MILESTONES_KM = [
  { km: 21.1, key: "ms_half" },
  { km: 42.2, key: "ms_marathon" },
  { km: 50, key: "ms_50k" },
  { km: 80.5, key: "ms_50mi" },
  { km: 100, key: "ms_100k" },
  { km: 160.9, key: "ms_100mi" },
];
BY.MILESTONES_LOOPS = [5, 10, 12, 15, 20, 24, 30, 36, 48];

/** Milestones crossed between two stats snapshots: [{ key, vars }]. */
BY.newMilestones = function (before, after) {
  var out = [];
  BY.MILESTONES_KM.forEach(function (m) { if (before.km < m.km && after.km >= m.km) out.push({ key: m.key }); });
  BY.MILESTONES_LOOPS.forEach(function (n) { if (before.loops < n && after.loops >= n) out.push({ key: n === 24 ? "ms_24h" : "ms_loops", vars: { n: n } }); });
  return out;
};

/** Every milestone a runner has reached (for the medal). */
BY.allMilestones = function (p) {
  var zero = { km: 0, loops: 0 };
  return BY.newMilestones(zero, BY.stats(p));
};

/** Milestone label in the current language. */
BY.milestoneText = function (m) { return BY.t(m.key, m.vars); };

/* Keep the last EVENTS_MAX arrivals for the live leaderboard. Call inside BY.update. */
BY.EVENTS_MAX = 30;
function logEvent(p, milestones) {
  var last = BY.lastLoop(p);
  BY.state.events.unshift({
    at: new Date().toISOString(), id: p.id, name: p.name, loopNumber: last.loopNumber,
    type: last.type, ms: BY.loopMs(last), milestones: milestones,
  });
  BY.state.events.length = Math.min(BY.state.events.length, BY.EVENTS_MAX);
}

/* --------------------------------------------------------------------------
   Undo: a copy of one runner, restored if nothing else happened since
   -------------------------------------------------------------------------- */

/** Take a copy of a runner before an action, so it can be undone. */
BY.snapshot = function (id) {
  var p = BY.find(id);
  return p ? { participant: JSON.parse(JSON.stringify(p)), departures: BY.state.departures.length, at: new Date().toISOString() } : null;
};

/** Put the copy back. Refused if a departure happened in between. */
BY.restore = function (snap) {
  if (!snap || snap.departures !== BY.state.departures.length) return false;
  return BY.update(function (s) {
    var i = s.participants.findIndex(function (p) { return p.id === snap.participant.id; });
    if (i === -1) return false;
    s.participants[i] = snap.participant;
    s.events = s.events.filter(function (e) { return !(e.id === snap.participant.id && e.at >= snap.at); });
    return true;
  });
};

/* --------------------------------------------------------------------------
   Stats (results page, medals, loop times)
   -------------------------------------------------------------------------- */

/** How long a loop took (ms), or null if unknown. */
BY.loopMs = function (h) {
  if (!h || !h.departedAt || !h.finishedAt) return null;
  return BY.ts(h.finishedAt) - BY.ts(h.departedAt);
};

/** Stats for one runner. Loops credited by an organiser don't count for times. */
BY.stats = function (p) {
  var d = BY.state.config.distances;
  var st = { loops: p.loopsDone, km: 0, big: 0, small: 0, totalMs: 0, avgMs: null, bestMs: null };
  var times = [];
  p.history.forEach(function (h) {
    if (h.type === "small") { st.small++; st.km += d.small; } else { st.big++; st.km += d.big; }
    var ms = BY.loopMs(h);
    if (ms != null && ms > 0 && !h.credited) times.push(ms);
  });
  st.km = Math.round(st.km * 10) / 10;
  if (times.length) {
    st.totalMs = times.reduce(function (a, b) { return a + b; }, 0);
    st.avgMs = st.totalMs / times.length;
    st.bestMs = Math.min.apply(null, times);
  }
  return st;
};

/**
 * Ranking: most loops, then most km, then still in the race, then whoever
 * stayed in longest. Runners with the same loops and km share a place.
 * Returns [{ p, stats, rank }].
 */
BY.ranking = function () {
  var stillIn = { running: 0, resting: 0, ready: 0, finished: 0, eliminated: 1, dnf: 1 };
  var rows = BY.state.participants.map(function (p) { return { p: p, stats: BY.stats(p) }; });
  rows.sort(function (a, b) {
    return (b.stats.loops - a.stats.loops) || (b.stats.km - a.stats.km) ||
      (stillIn[a.p.status] - stillIn[b.p.status]) || a.p.name.localeCompare(b.p.name);
  });
  rows.forEach(function (r, i) {
    var prev = rows[i - 1];
    r.rank = prev && prev.stats.loops === r.stats.loops && prev.stats.km === r.stats.km ? prev.rank : i + 1;
  });
  return rows;
};

/**
 * The last runner standing: once the race is over, the one runner with
 * strictly more loops than everyone else. null if the race isn't over or if
 * the top is a tie.
 */
BY.lastStanding = function () {
  if (!BY.raceOver()) return null;
  var rows = BY.ranking();
  if (!rows.length || rows[0].stats.loops === 0) return null;
  if (rows[1] && rows[1].stats.loops === rows[0].stats.loops) return null;
  return rows[0].p;
};

/** Totals for the whole race. */
BY.raceTotals = function () {
  var t = { km: 0, loops: 0, departures: BY.state.departures.length, durationMs: 0 };
  BY.state.participants.forEach(function (p) { var s = BY.stats(p); t.km += s.km; t.loops += s.loops; });
  t.km = Math.round(t.km * 10) / 10;
  var deps = BY.state.departures;
  if (deps.length) {
    var last = BY.ts(deps[0].at);
    BY.state.participants.forEach(function (p) {
      p.history.forEach(function (h) { if (h.finishedAt) last = Math.max(last, BY.ts(h.finishedAt)); });
    });
    t.durationMs = Math.max(last, BY.raceOver() ? last : Date.now()) - BY.ts(deps[0].at);
  }
  return t;
};

/* --------------------------------------------------------------------------
   Participants (settings, before the race only)
   -------------------------------------------------------------------------- */
BY.newParticipant = function (name) {
  return {
    id: BY.uid(), name: name, status: "ready", loopsDone: 0, history: [],
    restUntil: null, currentLoop: null, missedLoop: null, eliminatedAt: null,
  };
};

BY.nameTaken = function (name, exceptId) {
  var n = name.trim().toLowerCase();
  return BY.state.participants.some(function (p) { return p.id !== exceptId && p.name.trim().toLowerCase() === n; });
};

/** Reset the race but keep runners and settings. */
BY.resetRace = function () {
  BY.update(function (s) {
    s.departures = [];
    s.nextOverride = null;
    s.events = [];
    s.participants = s.participants.map(function (p) {
      var fresh = BY.newParticipant(p.name);
      fresh.id = p.id;
      return fresh;
    });
  });
};

/** Wipe everything back to factory defaults. */
BY.resetAll = function () {
  BY.update(function (s) {
    var fresh = BY.defaultState();
    Object.keys(s).forEach(function (k) { delete s[k]; });
    Object.assign(s, fresh);
  });
  BY.setLang(BY.state.config.language);
};

/* --------------------------------------------------------------------------
   Formatting helpers shared by all pages
   -------------------------------------------------------------------------- */

/** "HH:MM" in local time. */
BY.fmtClock = function (ms) {
  if (ms == null) return "--:--";
  var d = new Date(ms);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};

/** Duration as "M:SS" or "H:MM:SS". Negative values show as 0:00. */
BY.fmtDuration = function (ms) {
  if (ms == null) return "--:--";
  var total = Math.max(0, Math.ceil(ms / 1000));
  var h = Math.floor(total / 3600);
  var m = Math.floor((total % 3600) / 60);
  var sec = total % 60;
  var ss = String(sec).padStart(2, "0");
  return h ? h + ":" + String(m).padStart(2, "0") + ":" + ss : m + ":" + ss;
};

BY.loopName = function (type) { return BY.t(type === "small" ? "small_loop" : "big_loop"); };
BY.loopDist = function (type) {
  var d = BY.state.config.distances[type === "small" ? "small" : "big"];
  return String(d).replace(".", BY.lang === "fr" ? "," : ".") + " " + BY.t("km");
};

/** "23,4 km" (FR) / "23.4 km" (EN). */
BY.fmtKm = function (km) { return String(km).replace(".", BY.lang === "fr" ? "," : ".") + " " + BY.t("km"); };

/** Escape text for safe use in innerHTML. */
BY.esc = function (str) {
  return String(str == null ? "" : str).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
};
