/// <reference path="../../sdk/index.d.ts" />
import { escapeHtml } from './util';

const taro = window.taro;

taro.register.onCommand('run', async () => {
  const items = await taro.workspace.listItems();
  await taro.ui.toast(`__PLUGIN_NAME__: found ${items.length} item(s).`, 'success');
  return { count: items.length };
});

taro.register.onRender(async ({ root }) => {
  let data = await taro.item.getData();

  const render = () => {
    const note = String(data.note ?? '');
    root.innerHTML = `
      <div class="starter-wrap">
        <div class="taro-card starter-card">
          <h3>__PLUGIN_NAME__</h3>
          <p class="taro-muted">TypeScript plugin bundled with esbuild into plugin.js.</p>
          <input id="note-input" class="taro-input" value="${escapeHtml(note)}" placeholder="Type something..." />
        </div>
      </div>
    `;
    const input = root.querySelector<HTMLInputElement>('#note-input');
    input?.addEventListener('input', () => {
      data = { ...data, note: input.value };
      void taro.item.setData({ note: input.value });
    });
  };

  render();
  taro.item.onDataChange((next) => {
    data = next || {};
    render();
  });
});
