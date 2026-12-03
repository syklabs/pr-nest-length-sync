const ppro = require('premierepro');
const { planSync } = require('./sync.js');
const { readNest, applyEdits } = require('./premiere.js');

const button = document.getElementById('sync');
const status = document.getElementById('status');

button.addEventListener('click', async () => {
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = '正在同步…';

  try {
    const project = await ppro.Project.getActiveProject();
    const sequence = await project?.getActiveSequence();
    if (!sequence) throw new Error('请在时间轴上选中一段嵌套剪辑。');

    const { targets, children, name } = await readNest(ppro, project, sequence);
    const edits = planSync(targets, children);
    if (edits.length) {
      await applyEdits(ppro, project, edits);
      status.textContent = `已同步「${name}」。`;
    } else {
      status.textContent = `「${name}」的时长已经对齐。`;
    }
  } catch (error) {
    status.textContent = error.message || '同步失败。';
  } finally {
    button.disabled = false;
  }
});
