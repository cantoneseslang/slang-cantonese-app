(function freezeCantoneseToneHeights() {
  const SPEC = Object.freeze({
    male: Object.freeze({
      displayMinHz: 41.105484680175785,
      displayMaxHz: 145.39601135253906,
      linearMinHz: 41.105484680175785,
      linearMaxHz: 150.59601135253905,
      squeezeLo: 100,
      squeezeHi: 120,
      keepRatio: 0.58,
      topPad: 0.02,
      botPad: 0.04,
      mode: "linear"
    }),
    female: Object.freeze({
      displayMinHz: 101.63021459960937,
      displayMaxHz: 276.12701416015625,
      squeezeLo: 120,
      squeezeHi: 160,
      keepRatio: 0.3,
      mode: "scale"
    })
  });

  const FX_SCALE_ANCHORS = Object.freeze([
    Object.freeze({ freq: 0, pos: 0 }),
    Object.freeze({ freq: 60, pos: 0.05 }),
    Object.freeze({ freq: 70, pos: 0.2 }),
    Object.freeze({ freq: 80, pos: 0.35 }),
    Object.freeze({ freq: 90, pos: 0.5 }),
    Object.freeze({ freq: 100, pos: 0.65 }),
    Object.freeze({ freq: 120, pos: 0.8 }),
    Object.freeze({ freq: 150, pos: 0.9 }),
    Object.freeze({ freq: 170, pos: 0.95 }),
    Object.freeze({ freq: 200, pos: 1.0 }),
    Object.freeze({ freq: 250, pos: 1.1 }),
    Object.freeze({ freq: 300, pos: 1.2 }),
    Object.freeze({ freq: 400, pos: 1.3 }),
    Object.freeze({ freq: 600, pos: 1.4 }),
    Object.freeze({ freq: 1000, pos: 1.5 })
  ]);

  function frequencyToScale(freq) {
    const clamped = Math.max(0, freq);
    for (let i = 1; i < FX_SCALE_ANCHORS.length; i += 1) {
      const curr = FX_SCALE_ANCHORS[i];
      const prev = FX_SCALE_ANCHORS[i - 1];
      if (clamped <= curr.freq) {
        const span = curr.freq - prev.freq || 1;
        const ratio = (clamped - prev.freq) / span;
        return prev.pos + ratio * (curr.pos - prev.pos);
      }
    }
    return FX_SCALE_ANCHORS[FX_SCALE_ANCHORS.length - 1].pos;
  }

  function squeezeHzBand(mapY, lo, hi, keepRatio) {
    const yHi = mapY(hi);
    const yLo = mapY(lo);
    const span = yLo - yHi;
    if (!(span > 1) || !(keepRatio > 0) || keepRatio >= 1) {
      return mapY;
    }
    const kept = span * keepRatio;
    const removed = span - kept;
    const band = hi - lo;
    return (freq) => {
      if (freq >= hi) {
        return mapY(freq);
      }
      if (freq <= lo) {
        return mapY(freq) - removed;
      }
      return yHi + ((hi - freq) / band) * kept;
    };
  }

  function frozenCantoneseToneHeightRange(gender) {
    const spec = SPEC[gender];
    if (!spec) {
      return null;
    }
    return { min: spec.displayMinHz, max: spec.displayMaxHz };
  }

  function frozenCantoneseConfirmMapY(canvasHeight, gender) {
    const spec = SPEC[gender];
    if (!spec || !(canvasHeight > 0)) {
      return null;
    }
    let base;
    if (spec.mode === "linear") {
      const lo = spec.linearMinHz;
      const hi = spec.linearMaxHz;
      const span = Math.max(1e-6, hi - lo);
      const topPad = spec.topPad;
      const botPad = spec.botPad;
      base = (freq) => {
        const t = (freq - lo) / span;
        const yNorm = topPad + (1 - t) * (1 - topPad - botPad);
        return canvasHeight * Math.min(1, Math.max(0, yNorm));
      };
    } else {
      const scaleMin = frequencyToScale(spec.displayMinHz);
      const scaleMax = frequencyToScale(spec.displayMaxHz);
      const denom = Math.max(1e-6, scaleMax - scaleMin);
      base = (freq) => {
        const unit = frequencyToScale(freq);
        const normalized = (unit - scaleMin) / denom;
        const clamped = Math.min(1, Math.max(0, normalized));
        return canvasHeight * (1 - clamped);
      };
    }
    return squeezeHzBand(base, spec.squeezeLo, spec.squeezeHi, spec.keepRatio);
  }

  window.frozenCantoneseToneHeightRange = frozenCantoneseToneHeightRange;
  window.frozenCantoneseConfirmMapY = frozenCantoneseConfirmMapY;
})();
