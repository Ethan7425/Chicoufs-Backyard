/* ==========================================================================
   sw.js — service worker for offline use.
   Precaches the app shell; caches Google Fonts and sounds the first time
   they load. Bump CACHE when you change files so the tablet picks them up.
   ========================================================================== */
var CACHE = "backyard-v23";

var SHELL = [
  "./",
  "index.html",
  "organiser.html",
  "settings.html",
  "results.html",
  "slides.html",
  "tv.html",
  "bibs.html",
  "css/style.css",
  "css/slides.css",
  "css/tv.css",
  "css/bibs.css",
  "js/i18n.js",
  "js/state.js",
  "js/sound.js",
  "js/clock.js",
  "js/voice.js",
  "js/gif.js",
  "js/medal.js",
  "js/results.js",
  "js/common.js",
  "js/auth.js",
  "js/app.js",
  "js/organiser.js",
  "js/settings.js",
  "js/course.js",
  "js/slides.js",
  "js/tv.js",
  "js/bibs.js",
  "manifest.webmanifest",
  "icon.svg",
];

/* Sound files are optional (sounds are generated in the browser by default).
   Cache the ones that exist, ignore the rest. Add any file you set in
   BY.SOUND_FILES (js/sound.js) here too, with spaces written as %20. */
var SOUNDS = [
  "sounds/Exit%20Music%20(For%20A%20Film).mp3", // departure music (BY.MUSIC in js/sound.js)
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // "reload": straight from the server, never an old copy from the browser's own cache.
      return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: "reload" }); })).then(function () {
        return Promise.all(SOUNDS.map(function (u) { return c.add(u).catch(function () {}); }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Stale-while-revalidate: answer from cache instantly, refresh in the background. */
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url = new URL(e.request.url);
  var isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !isFont) return;

  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
        // "no-cache": ask the server if the file changed instead of trusting an old copy.
        var net = (isFont ? fetch(e.request) : fetch(e.request.url, { cache: "no-cache" })).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) c.put(e.request, res.clone());
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      });
    })
  );
});
