/* ==========================================================================
   auth.js — light code protection for the organiser and settings pages.
   Only SHA-256 hashes of the codes are stored, never the plain text.
   This stops accidents on a shared tablet. It is NOT real security:
   anyone with the browser dev tools can read or edit localStorage.
   ========================================================================== */
window.BY = window.BY || {};

BY.auth = (function () {
  var IDLE_MS = 15 * 60 * 1000;   // auto-lock after 15 min without a touch

  /** Normalise a code before hashing: trimmed and uppercased ("dnf" = "DNF"). */
  function normalise(code) { return String(code || "").trim().toUpperCase(); }

  /** SHA-256 hex digest. Uses crypto.subtle, with a small fallback for
      non-secure contexts (e.g. opening the file directly from disk). */
  function sha256(text) {
    var bytes = new TextEncoder().encode(text);
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest("SHA-256", bytes).then(toHex);
    }
    return Promise.resolve(toHex(sha256Fallback(bytes)));
  }

  function toHex(buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (b) {
      return b.toString(16).padStart(2, "0");
    }).join("");
  }

  /* Compact SHA-256 (FIPS 180-4), only used when crypto.subtle is missing. */
  function sha256Fallback(msg) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var len = msg.length;
    var padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
    padded.set(msg);
    padded[len] = 0x80;
    var view = new DataView(padded.buffer);
    view.setUint32(padded.length - 4, len * 8);
    view.setUint32(padded.length - 8, Math.floor(len / 0x20000000));
    var W = new Uint32Array(64);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var off = 0; off < padded.length; off += 64) {
      for (var i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        var s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    var out = new Uint8Array(32);
    var ov = new DataView(out.buffer);
    H.forEach(function (v, j) { ov.setUint32(j * 4, v); });
    return out.buffer;
  }

  /** Hash a code the same way it is checked. */
  function hashCode(code) { return sha256(normalise(code)); }

  /**
   * Protect a page section behind a code.
   * opts: { area, hashKey, titleKey, lockEl, contentEl, onUnlock, onLock, keepOpen }
   * keepOpen: never auto-lock while the page is open (a slide can stay up for long).
   * The unlock survives a reload (sessionStorage) until 15 min of inactivity.
   */
  function gate(opts) {
    var KEY = "backyard-unlock-" + opts.area;
    var form = opts.lockEl.querySelector("form");
    var input = opts.lockEl.querySelector("input");
    var msg = opts.lockEl.querySelector(".msg");
    var unlocked = false;

    function last() { try { return Number(sessionStorage.getItem(KEY)) || 0; } catch (e) { return 0; } }
    function touch() { try { sessionStorage.setItem(KEY, String(Date.now())); } catch (e) { /* ignore */ } }
    function clear() { try { sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

    function show(isUnlocked) {
      unlocked = isUnlocked;
      opts.lockEl.hidden = isUnlocked;
      opts.contentEl.hidden = !isUnlocked;
      if (isUnlocked) { opts.onUnlock && opts.onUnlock(); }
      else { input.value = ""; msg.textContent = ""; opts.onLock && opts.onLock(); }
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      hashCode(input.value).then(function (h) {
        if (h === BY.state.config[opts.hashKey]) {
          touch();
          BY.sound.play("unlock");
          show(true);
        } else {
          BY.sound.play("error");
          msg.textContent = BY.t("wrong_code");
          msg.className = "msg err";
          input.value = "";
          input.focus();
        }
      });
    });

    // Any touch while unlocked counts as activity.
    window.addEventListener("pointerdown", function () { if (unlocked) touch(); }, { passive: true });
    window.addEventListener("keydown", function () { if (unlocked) touch(); });

    // Check for inactivity every few seconds.
    setInterval(function () {
      if (unlocked && !opts.keepOpen && Date.now() - last() > IDLE_MS) { clear(); BY.sound.play("lock"); show(false); }
    }, 5000);

    var lockBtn = opts.contentEl.querySelector("[data-lock]");
    if (lockBtn) lockBtn.addEventListener("click", function () { clear(); BY.sound.play("lock"); show(false); });

    show(Date.now() - last() < IDLE_MS);
  }

  return { hashCode: hashCode, gate: gate, normalise: normalise };
})();
