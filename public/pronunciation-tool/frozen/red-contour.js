function collectReferencePitchPoints() {
  const collect = (useSegments) => {
    const points = [];
    const offsets = useSegments ? calculateSegmentOffsets() : [];
    const segments = useSegments && refAutoSegments && refAutoSegments.length
      ? refAutoSegments
      : [{ start: 0, end: Math.max(1, refFfx.length) * SRATE / FXRATE_CONST }];

    segments.forEach((refSeg) => {
      const segStart = refSeg.start / SRATE;
      const segEnd = refSeg.end / SRATE;
      const offsetInfo = offsets.find((item) => item.refSegment === refSeg);
      const appliedOffset = offsetInfo ? offsetInfo.offset : 0;
      for (let i = 0; i < refFfx.length; i += 1) {
        if (refFfx[i] <= 0) {
          continue;
        }
        const originalTime = i / FXRATE_CONST;
        if (originalTime < segStart || originalTime > segEnd) {
          continue;
        }
        points.push({
          time: originalTime + appliedOffset,
          freq: refFfx[i],
          originalTime
        });
      }
    });
    return points;
  };

  const segmented = collect(true);
  return segmented.length >= 2 ? segmented : collect(false);
}

function drawReferencePitch(ctx, canvas, mapY) {
  if (!refFfx || !refFfx.length) {
    return;
  }
  const filteredPoints = collectReferencePitchPoints();
  if (filteredPoints.length < 2) {
    return;
  }
  const jyutping = referenceDrawWord && referenceDrawWord.jyutping;
  const alignSource = filteredPoints.map((point) => ({
    freq: point.freq,
    relTime: point.originalTime
  }));
  const alignFreq = toneAlignMap(alignSource, jyutping);
  const refSpan = spanOfTimes(filteredPoints.map((point) => point.time));

  ctx.save();
  ctx.strokeStyle = "#ff6b6b";
  ctx.lineWidth = 2;

  filteredPoints.forEach((point) => {
    const x = timeToFrameX(point.time, refSpan, canvas.width);
    const y = mapY(alignFreq(point.freq));
    if (x >= 0 && x <= canvas.width) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  });

  const points = filteredPoints.map((point) => ({
    x: timeToFrameX(point.time, refSpan, canvas.width),
    y: mapY(alignFreq(point.freq)),
    freq: point.freq
  }));
  const lineStyle = classifyToneLine(points, jyutping);

  ctx.beginPath();
  if (lineStyle === "rising") {
    const linePts = points.map((point) => ({
      x: point.x,
      y: mapY(alignFreq(risingFreqAt(points, point)))
    }));
    ctx.moveTo(linePts[0].x, linePts[0].y);
    for (let i = 1; i < linePts.length; i += 1) {
      const prev = linePts[i - 1];
      const curr = linePts[i];
      if (i === 1) {
        ctx.lineTo(curr.x, curr.y);
      } else {
        const midX = (prev.x + curr.x) / 2;
        const midY = (prev.y + curr.y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
        ctx.lineTo(curr.x, curr.y);
      }
    }
  } else if (lineStyle === "falling") {
    const startY = mapY(alignFreq(fallingFreqAt(points, pointAxis(points[0]))));
    const endY = mapY(alignFreq(fallingFreqAt(points, pointAxis(points[points.length - 1]))));
    ctx.moveTo(points[0].x, startY);
    ctx.lineTo(points[points.length - 1].x, endY);
  } else {
    const avgFreq = coreAverageFreq(points);
    const y = avgFreq !== null ? mapY(alignFreq(avgFreq)) : points[0].y;
    ctx.moveTo(points[0].x, y);
    ctx.lineTo(points[points.length - 1].x, y);
  }
  ctx.stroke();
  ctx.restore();
}
