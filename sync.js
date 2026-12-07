function selectNest(parent) {
  const selected = parent.tracks.flatMap(track => track.clips).filter(clip => clip.selected);
  const first = selected[0];
  if (!first?.sourceId || selected.some(clip => !clip.sourceId)) {
    throw new Error('请在时间轴上选中一段嵌套剪辑。');
  }
  const differentPlacement = selected.some(clip =>
    clip.sourceId !== first.sourceId || clip.start - clip.inPoint !== first.start - first.inPoint
  );
  if (differentPlacement || selected.filter(clip => clip.track.label.startsWith('V')).length > 1
      || selected.filter(clip => clip.track.label.startsWith('A')).length > 1) {
    throw new Error('请只选中一段嵌套剪辑及其关联音频。');
  }
  return selected;
}

function planSync(targets, children) {
  const edits = [];
  const ends = new Map();

  function resize(clip, sourceEnd) {
    const { track, speed } = clip;
    const frame = track.timeline.frame;
    const where = `${track.timeline.name} · ${track.label}`;
    if (!Number.isFinite(speed) || speed <= 0) {
      throw new Error(`${where}：无法读取有效的播放速度。`);
    }
    const sourceDuration = sourceEnd - clip.inPoint;
    // Compensate for floating-point error when a converted duration is on a frame boundary.
    const frames = speed === 1 ? sourceDuration / frame
      : BigInt(Math.floor(Number(sourceDuration) / Number(frame) / speed + 1e-8));
    const end = clip.start + frames * frame;
    if (end === clip.end) return clip.end;

    if (clip.reversed) throw new Error(`${where}：请先恢复正向播放。`);
    if (end <= clip.start) {
      throw new Error(`${where}：内层没有足够内容保留一帧。`);
    }
    if (end > clip.end && track.clips.some(other =>
      other !== clip && other.start < end && other.end > clip.end
    )) {
      throw new Error(`${where}：空间不足。`);
    }
    edits.push({ clip, end });
    return end;
  }

  function visit(sourceId) {
    if (ends.has(sourceId)) return ends.get(sourceId);

    const timeline = children.get(sourceId);
    const clips = timeline.tracks.flatMap(track => track.clips);
    let lastClipEnd = 0n;
    let updatedEnd = timeline.captionEnd;
    let changed = false;
    for (const clip of clips) {
      const end = clip.sourceId ? resize(clip, visit(clip.sourceId)) : clip.end;
      if (end !== clip.end) changed = true;
      if (end > updatedEnd) updatedEnd = end;
      if (clip.end > lastClipEnd) lastClipEnd = clip.end;
    }
    if ((!changed || timeline.end > lastClipEnd) && timeline.end > updatedEnd) {
      updatedEnd = timeline.end;
    }
    ends.set(sourceId, updatedEnd);
    return updatedEnd;
  }

  const sourceEnd = visit(targets[0].sourceId);
  for (const clip of targets) resize(clip, sourceEnd);
  return edits;
}

module.exports = { selectNest, planSync };
