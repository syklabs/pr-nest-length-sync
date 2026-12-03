const { selectNest } = require('./sync.js');

const ticks = time => BigInt(time.ticks);

async function readTimeline(ppro, sequence, sources, readSelection = false) {
  const timeline = { name: sequence.name, tracks: [], captionEnd: 0n };
  timeline.frame = BigInt(await sequence.getTimebase());
  if (timeline.frame <= 0n) throw new Error('Premiere 返回了无效的序列帧率。');
  const clipType = ppro.Constants.TrackItemType.CLIP;
  for (const [prefix, count, getTrack] of [
    ['V', 'getVideoTrackCount', 'getVideoTrack'],
    ['A', 'getAudioTrackCount', 'getAudioTrack']
  ]) {
    const trackCount = await sequence[count]();
    for (let index = 0; index < trackCount; index++) {
      const label = `${prefix}${index + 1}`;
      const raw = await sequence[getTrack](index);
      const track = { label, timeline, raw, clips: [] };
      const items = await raw.getTrackItems(clipType, false);
      track.clips = await Promise.all(items.map(async item => {
        const [source, start, end] = await Promise.all([
          item.getProjectItem(), item.getStartTime(), item.getEndTime()
        ]);
        const id = source?.getId();
        const sourceId = sources.has(id) ? id : null;
        return {
          raw: item,
          track,
          sourceId,
          start: ticks(start),
          end: ticks(end),
          inPoint: sourceId ? ticks(await item.getInPoint()) : 0n,
          selected: readSelection ? await item.getIsSelected() : false
        };
      }));
      timeline.tracks.push(track);
    }
  }
  if (readSelection) return timeline;

  timeline.end = ticks(await sequence.getEndTime());
  const captionTrackCount = await sequence.getCaptionTrackCount();
  for (let index = 0; index < captionTrackCount; index++) {
    const track = await sequence.getCaptionTrack(index);
    for (const caption of await track.getTrackItems(clipType, false)) {
      const end = ticks(await caption.getEndTime());
      if (end > timeline.captionEnd) timeline.captionEnd = end;
    }
  }
  return timeline;
}

async function readNest(ppro, project, outer) {
  const records = await Promise.all((await project.getSequences()).map(async sequence => {
    const item = await sequence.getProjectItem();
    return [item.getId(), sequence];
  }));
  const sources = new Map(records);
  const targets = selectNest(await readTimeline(ppro, outer, sources, true));
  const children = new Map();

  async function visit(id) {
    if (children.has(id)) return;
    const timeline = await readTimeline(ppro, sources.get(id), sources);
    children.set(id, timeline);
    for (const track of timeline.tracks) {
      for (const clip of track.clips) {
        if (clip.sourceId) await visit(clip.sourceId);
      }
    }
  }
  const sourceId = targets[0].sourceId;
  await visit(sourceId);
  return { targets, children, name: sources.get(sourceId).name };
}

async function applyEdits(ppro, project, edits) {
  for (const { clip, end } of edits) {
    const [speed, reversed] = await Promise.all([clip.raw.getSpeed(), clip.raw.isSpeedReversed()]);
    if (speed !== 1 || reversed) {
      throw new Error(`${clip.track.timeline.name} · ${clip.track.label}：请先恢复正常播放速度。`);
    }
    const transitions = await clip.track.raw.getTrackItems(ppro.Constants.TrackItemType.TRANSITION, false);
    const left = end < clip.end ? end : clip.end;
    const right = end > clip.end ? end : clip.end;
    for (const transition of transitions) {
      const start = ticks(await transition.getStartTime());
      const finish = ticks(await transition.getEndTime());
      if (start <= right && finish >= left) {
        throw new Error(`${clip.track.timeline.name} · ${clip.track.label}：同步范围内有转场。`);
      }
    }
  }
  let applied;
  project.lockedAccess(() => {
    applied = project.executeTransaction(compound => {
      // The plan orders the trims from the innermost sequence to the selected clip.
      for (const { clip, end } of edits) {
        const editTime = ppro.TickTime.createWithTicks(end.toString());
        compound.addAction(clip.raw.createSetEndAction(editTime));
      }
    }, '同步嵌套时长');
  });
  if (applied === false) throw new Error('Premiere 未执行同步。请检查目标轨道。');

  for (const { clip, end } of edits) {
    const [start, actual, inPoint] = await Promise.all([
      clip.raw.getStartTime(), clip.raw.getEndTime(), clip.raw.getInPoint()
    ]);
    if (ticks(actual) !== end || ticks(start) !== clip.start || ticks(inPoint) !== clip.inPoint) {
      throw new Error('Premiere 未能确认本次修剪。请检查时间轴，必要时撤销。');
    }
  }
}

module.exports = { readNest, applyEdits };
