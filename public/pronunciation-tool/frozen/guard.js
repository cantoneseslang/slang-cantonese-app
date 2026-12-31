(function freezeRedContour() {
  const EXPECTED = "09aa372c5fb1df56efa13cc7887d4cd68c25d8c7c04288e7c427da9127749d4a";

  function hex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  function blockTamper(reason) {
    console.error("[FROZEN-RED] " + reason);
    const blocked = function () {
      throw new Error("FROZEN-RED-CONTOUR tampered");
    };
    try {
      Object.defineProperty(window, "collectReferencePitchPoints", {
        value: blocked,
        writable: false,
        configurable: false
      });
      Object.defineProperty(window, "drawReferencePitch", {
        value: blocked,
        writable: false,
        configurable: false
      });
    } catch (err) {
      window.collectReferencePitchPoints = blocked;
      window.drawReferencePitch = blocked;
    }
  }

  function lockFunctions() {
    try {
      Object.defineProperty(window, "collectReferencePitchPoints", {
        value: collectReferencePitchPoints,
        writable: false,
        configurable: false
      });
      Object.defineProperty(window, "drawReferencePitch", {
        value: drawReferencePitch,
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

  fetch("frozen/red-contour.js", { cache: "no-store" })
    .then((res) => {
      if (!res.ok) {
        throw new Error("missing frozen/red-contour.js");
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
