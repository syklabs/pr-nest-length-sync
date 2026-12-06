function byStart(a, b) {
  if (a.start === b.start) return 0;
  return a.start < b.start ? -1 : 1;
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

  const sortedObstacles = obstacles.slice().sort(byStart);
  let previousEnd = ranges[0].end;

  for (const { start, end, clips } of ranges.slice(1)) {
    const tracks = new Set(clips.map(clip => clip.track));
    let limit = previousEnd;
    for (const obstacle of sortedObstacles) {
      if (obstacle.start > start) break;
      // A title or music bed can still cover this range after it moves left.
      const coversRange = obstacle.track && !tracks.has(obstacle.track) && obstacle.end >= end;
      const boundary = coversRange ? obstacle.start : obstacle.end;
      if (boundary > limit) limit = boundary;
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
