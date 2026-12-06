const ppro = require('premierepro');
const { planSync } = require('./sync.js');
const { readNest, applyEdits, compactSelection } = require('./premiere.js');

const sync = document.getElementById('sync');
const compact = document.getElementById('compact');
const status = document.getElementById('status');
let running = false;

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
  return result.hasGaps ? '有空隙，但受轨道片段、转场或整帧限制。' : '选中片段之间没有空隙。';
});
