const ppro = require('premierepro');
const { planSync } = require('./sync.js');
const { readNest, applyEdits, compactSelection } = require('./premiere.js');

const sync = document.getElementById('sync');
const compact = document.getElementById('compact');
const status = document.getElementById('status');
const previousSequence = document.getElementById('previous-sequence');
const nextSequence = document.getElementById('next-sequence');
let running = false;
const sequenceHistory = [];
let historyProjectId;
let historyIndex = -1;
let historyUpdate = Promise.resolve();
let navigating = false;

function showStatus(message) {
  if (status.textContent !== message) status.textContent = message;
}

function bind(button, working, noSequence, failed, run) {
  button.addEventListener('click', async () => {
    if (running) return;
    running = true;
    let workingTimer;
    const startWorking = () => {
      workingTimer = setTimeout(() => showStatus(working), 250);
    };

    try {
      const project = await ppro.Project.getActiveProject();
      const sequence = await project?.getActiveSequence();
      showStatus(sequence ? await run(project, sequence, startWorking) : noSequence);
    } catch (error) {
      showStatus(error.message || failed);
    } finally {
      if (workingTimer !== undefined) clearTimeout(workingTimer);
      running = false;
    }
  });
}

bind(sync, '正在同步…', '请在时间轴上选中一段嵌套剪辑。', '同步失败。', async (project, sequence, startWorking) => {
  const { targets, children, name } = await readNest(ppro, project, sequence);
  const edits = planSync(targets, children);
  if (!edits.length) return `「${name}」的时长已经对齐。`;
  await applyEdits(ppro, project, edits, startWorking);
  return `已同步「${name}」。`;
});

const selectClips = '请先在时间轴上选中要收拢的片段。';
bind(compact, '正在收拢…', selectClips, '收拢失败。', async (project, sequence, startWorking) => {
  const result = await compactSelection(ppro, project, sequence, startWorking);
  if (result === null) return selectClips;
  if (result.moved) return `已向左收拢 ${result.moved} 个片段。`;
  return result.hasGaps ? '有空隙，但受同轨片段、转场或整帧限制。' : '选中片段之间没有空隙。';
});

function updateNavigationButtons() {
  previousSequence.disabled = navigating || historyIndex <= 0;
  nextSequence.disabled = navigating || historyIndex < 0 || historyIndex >= sequenceHistory.length - 1;
}

function rememberSequence(project, sequence) {
  const projectId = project?.guid.toString();
  const sequenceId = sequence?.guid.toString();
  if (projectId !== historyProjectId || !sequenceId) {
    sequenceHistory.length = 0;
    historyIndex = -1;
    historyProjectId = projectId;
  }
  if (sequenceId && sequenceHistory[historyIndex] !== sequenceId) {
    sequenceHistory.length = historyIndex + 1;
    sequenceHistory.push(sequenceId);
    historyIndex++;
  }
  updateNavigationButtons();
}

function updateHistory(update) {
  historyUpdate = historyUpdate.then(update).catch((error) => console.error('序列导航更新失败。', error));
}

function recordSequence(sequenceId) {
  updateHistory(async () => {
    const project = await ppro.Project.getActiveProject();
    const sequence = sequenceId
      ? await project?.getSequence(ppro.Guid.fromString(sequenceId))
      : await project?.getActiveSequence();
    if (!sequenceId || sequence) rememberSequence(project, sequence);
  });
}

function navigateSequence(direction) {
  if (navigating || running || !sequenceHistory[historyIndex + direction]) return;
  navigating = true;
  updateNavigationButtons();
  updateHistory(async () => {
    try {
      const project = await ppro.Project.getActiveProject();
      if (!project || project.guid.toString() !== historyProjectId) {
        rememberSequence(project, await project?.getActiveSequence());
        return;
      }
      const targetIndex = historyIndex + direction;
      const sequenceId = sequenceHistory[targetIndex];
      if (!sequenceId) return;
      const sequence = await project.getSequence(ppro.Guid.fromString(sequenceId));
      if (!sequence) {
        sequenceHistory.splice(targetIndex, 1);
        if (direction < 0) historyIndex--;
        showStatus('该序列已不存在。');
        return;
      }
      if (!(await project.setActiveSequence(sequence)) && !(await project.openSequence(sequence))) {
        showStatus('切换序列失败。');
        return;
      }
      historyIndex = targetIndex;
    } catch (error) {
      showStatus(error.message || '切换序列失败。');
    } finally {
      navigating = false;
      updateNavigationButtons();
    }
  });
}

previousSequence.addEventListener('click', () => navigateSequence(-1));
nextSequence.addEventListener('click', () => navigateSequence(1));
const { EventManager, Constants } = ppro;
EventManager.addGlobalEventListener(Constants.SequenceEvent.ACTIVATED, (event) => recordSequence(event?.id));
EventManager.addGlobalEventListener(Constants.SequenceEvent.CLOSED, () => recordSequence(), true);
EventManager.addGlobalEventListener(Constants.ProjectEvent.ACTIVATED, () => recordSequence(), true);
EventManager.addGlobalEventListener(Constants.ProjectEvent.CLOSED, () => recordSequence(), true);
recordSequence();
