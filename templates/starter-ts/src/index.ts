/// <reference path="__SDK_DTS_PATH__" />
import { escapeHtml } from './util';

const taro = window.taro;

taro.register.onCommand('run', async () => {
  const items = await taro.workspace.listItems();
  await taro.ui.toast(`__PLUGIN_NAME__: found ${items.length} item(s).`, 'success');
  return { count: items.length };
});

taro.register.onRender(async ({ root, context }) => {
  if (context.mode !== 'item') {
    root.innerHTML = `
      <div class="starter-wrap">
        <div class="taro-card starter-card">
          <h3>__PLUGIN_NAME__</h3>
          <p class="taro-muted">Create an item of this kind in your workspace to use this plugin.</p>
        </div>
      </div>
    `;
    return;
  }

  const data = await taro.item.getData();
  const initialNote = String(data.note ?? '');

  root.innerHTML = `
    <div class="starter-wrap">
      <div class="taro-card starter-card">
        <h3>__PLUGIN_NAME__</h3>
        <p class="taro-muted">TypeScript plugin bundled with esbuild into plugin.js.</p>
        <input id="note-input" class="taro-input" value="${escapeHtml(initialNote)}" placeholder="Type something..."${context.canEdit ? '' : ' disabled'} />
      </div>
    </div>
  `;

  const input = root.querySelector<HTMLInputElement>('#note-input');
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  if (input && context.canEdit) {
    input.addEventListener('input', () => {
      if (saveTimer) clearTimeout(saveTimer);
      const val = input.value;
      saveTimer = setTimeout(() => {
        void taro.item.setData({ note: val }).catch((err) => {
          void taro.ui.toast(err instanceof Error ? err.message : 'Failed to save note.', 'error');
        });
      }, 250);
    });
  }

  taro.item.onDataChange((next) => {
    const updated = String((next || {}).note ?? '');
    if (input && document.activeElement !== input && input.value !== updated) {
      input.value = updated;
    }
  });
});
