const { selectNest } = require('./sync.js');
const { planCompact } = require('./compact.js');

const ticks = time => BigInt(time.ticks);

async function readRange(item) {
  const [start, end] = await Promise.all([item.getStartTime(), item.getEndTime()]);
  return { start: ticks(start), end: ticks(end) };
}

async function hasSelection(sequence) {
  const selection = await sequence.getSelection();
  return selection ? (await selection.getTrackItems()).length > 0 : false;
}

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
        const [source, range] = await Promise.all([
          sources ? item.getProjectItem() : null, readRange(item)
        ]);
        const id = source?.getId();
        const sourceId = sources?.has(id) ? id : null;
        return {
          raw: item,
          track,
          sourceId,
          ...range,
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
  if (!(await hasSelection(outer))) throw new Error('请在时间轴上选中一段嵌套剪辑。');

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

async function applyEdits(ppro, project, edits, onReady) {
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
  onReady?.();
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

async function compactSelection(ppro, project, sequence, onReady) {
  if (!(await hasSelection(sequence))) return null;

  const timeline = await readTimeline(ppro, sequence, null, true);
  const clips = timeline.tracks.flatMap(track => track.clips);
  const selected = clips.filter(clip => clip.selected);
  if (!selected.length) return null;
  const obstacles = clips.filter(clip => !clip.selected);
  const { CLIP, TRANSITION } = ppro.Constants.TrackItemType;

  for (const track of timeline.tracks) {
    const items = await track.raw.getTrackItems(TRANSITION, false);
    for (const item of items) {
      const transition = await readRange(item);
      obstacles.push(transition);
      for (const clip of track.clips) {
        if (clip.selected && transition.start <= clip.end && transition.end >= clip.start) {
          clip.hasTransition = true;
        }
      }
    }
  }
  const captionCount = await sequence.getCaptionTrackCount();
  for (let index = 0; index < captionCount; index++) {
    const track = await sequence.getCaptionTrack(index);
    for (const item of await track.getTrackItems(CLIP, false)) obstacles.push(await readRange(item));
  }
  const { moves, hasGaps } = planCompact(selected, obstacles, timeline.frame);
  if (!moves.length) return { moved: 0, hasGaps };

  onReady?.();
  let applied;
  project.lockedAccess(() => {
    applied = project.executeTransaction(compound => {
      // A move acts on one track item. Submit each selected item once, in timeline order.
      const actions = moves.map(({ clip, offset }) =>
        clip.raw.createMoveAction(ppro.TickTime.createWithTicks(offset.toString()))
      );
      for (const action of actions) {
        if (compound.addAction(action) === false) throw new Error('Premiere 拒绝了片段移动。');
      }
    }, '收拢选中片段');
  });
  if (applied === false) throw new Error('Premiere 未完成收拢。请检查时间轴。');

  const offsets = new Map(moves.map(({ clip, offset }) => [clip, offset]));
  for (const clip of clips) {
    const { start, end } = await readRange(clip.raw);
    const offset = offsets.get(clip) ?? 0n;
    if (start !== clip.start + offset || end !== clip.end + offset) {
      throw new Error('Premiere 返回的片段位置与预期不一致，请撤销本次收拢。');
    }
  }
  return { moved: moves.length, hasGaps };
}

module.exports = { readNest, applyEdits, compactSelection };
