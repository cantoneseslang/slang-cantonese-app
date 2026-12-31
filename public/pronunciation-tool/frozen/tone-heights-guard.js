(function freezeCantoneseToneHeightGuard() {
  const EXPECTED = "cebc74e85a70b9715a3d8c033da1067abc51f8d2507f2c9c3eb373abe9af5d02";

  function hex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  function blockTamper(reason) {
    console.error("[FROZEN-TONE-HEIGHTS] " + reason);
    const blocked = function () {
      throw new Error("FROZEN-TONE-HEIGHTS tampered");
    };
    try {
      Object.defineProperty(window, "frozenCantoneseConfirmMapY", {
        value: blocked,
        writable: false,
        configurable: false
      });
      Object.defineProperty(window, "frozenCantoneseToneHeightRange", {
        value: blocked,
        writable: false,
        configurable: false
      });
    } catch (err) {
      window.frozenCantoneseConfirmMapY = blocked;
      window.frozenCantoneseToneHeightRange = blocked;
    }
  }

  function lockFunctions() {
    try {
      Object.defineProperty(window, "frozenCantoneseToneHeightRange", {
        value: frozenCantoneseToneHeightRange,
        writable: false,
        configurable: false
      });
      Object.defineProperty(window, "frozenCantoneseConfirmMapY", {
        value: frozenCantoneseConfirmMapY,
        writable: false,
        configurable: false
      });
    } catch (err) {
      /* already locked */
    }
  }

  if (!window.crypto || !window.crypto.subtle) {
    lockFunctions();
    return;
  }

  fetch("frozen/tone-heights.js", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) {
        throw new Error("missing frozen/tone-heights.js");
      }
      return res.arrayBuffer();
    })
    .then((bytes) => window.crypto.subtle.digest("SHA-256", bytes))
    .then((digest) => {
      if (hex(digest) !== EXPECTED) {
        blockTamper("hash mismatch");
        return;
      }
      lockFunctions();
    })
    .catch((err) => {
      blockTamper(err && err.message ? err.message : "guard failed");
    });
})();
