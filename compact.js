function byStart(a, b) {
  if (a.start === b.start) return 0;
  return a.start < b.start ? -1 : 1;
}

function overlaps(start, end, span) {
  const overlapStart = start > span.start ? start : span.start;
  const overlapEnd = end < span.end ? end : span.end;
  return overlapStart < overlapEnd;
}

function planCompact(selected, obstacles, frame) {
  // Close gaps between occupied ranges. Clips inside a range keep their relative timing.
  const ranges = [];
  for (const clip of selected.slice().sort(byStart)) {
    const range = ranges[ranges.length - 1];
    if (!range || clip.start > range.end) {
      ranges.push({ start: clip.start, end: clip.end, clips: [clip] });
    } else {
      range.clips.push(clip);
      if (clip.end > range.end) range.end = clip.end;
    }
  }
  const moves = [];
  const hasGaps = ranges.length > 1;
  if (!hasGaps) return { moves, hasGaps };

  const obstaclesByTrack = new Map();
  for (const obstacle of obstacles.slice().sort(byStart)) {
    const trackObstacles = obstaclesByTrack.get(obstacle.track);
    if (trackObstacles) trackObstacles.push(obstacle);
    else obstaclesByTrack.set(obstacle.track, [obstacle]);
  }
  let previousEnd = ranges[0].end;

  for (const { start, end, clips } of ranges.slice(1)) {
    let limit = previousEnd;
    for (const clip of clips) {
      const offsetInRange = clip.start - start;
      // A move stays on this clip's track, even when other selected clips move with it.
      for (const obstacle of obstaclesByTrack.get(clip.track) ?? []) {
        if (obstacle.start >= clip.end || limit >= start) break;
        if (overlaps(limit + offsetInRange, clip.end, obstacle)) {
          limit = obstacle.end - offsetInRange;
        }
      }
    }
    let offset = 0n;
    if (start > limit && !clips.some(clip => clip.hasTransition)) {
      offset = -((start - limit) / frame) * frame;
    }
    if (offset < 0n) {
      for (const clip of clips) moves.push({ clip, offset });
    }
    previousEnd = end + offset;
  }
  return { moves, hasGaps };
}

module.exports = { planCompact };
