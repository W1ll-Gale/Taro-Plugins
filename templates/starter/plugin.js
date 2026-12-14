// Entry point for __PLUGIN_NAME__ (__PLUGIN_ID__).
// Runs inside Taro's null-origin sandbox with window.taro available.

const taro = window.taro;

taro.register.onCommand('ping', async () => {
  const items = await taro.workspace.listItems();
  await taro.ui.toast(`Hello from __PLUGIN_NAME__! Workspace has ${items.length} item(s).`, 'success');
  return { count: items.length };
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

taro.register.onRender(async ({ root, context }) => {
  const data = context.mode === 'item' ? await taro.item.getData() : {};
  const count = Number(data.count || 0);

  root.innerHTML = `
    <div class="starter-wrap">
      <div class="taro-card">
        <h2 class="starter-title">__PLUGIN_NAME__</h2>
        <p class="taro-muted">Running in <code>${esc(context.mode)}</code> mode.</p>
        ${context.mode === 'item' ? `
          <div class="starter-row">
            <span>Counter: <strong id="starter-count">${count}</strong></span>
            ${context.canEdit ? '<button id="starter-inc" class="taro-btn taro-btn-primary" type="button">+1</button>' : ''}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  const btn = root.querySelector('#starter-inc');
  const countEl = root.querySelector('#starter-count');
  let current = count;
  if (btn && countEl) {
    btn.addEventListener('click', () => {
      current += 1;
      countEl.textContent = String(current);
      Promise.all([
        taro.item.setData({ count: current }),
        taro.item.setSummary(`Counter: ${current}`),
      ]).catch((err) => {
        void taro.ui.toast(err instanceof Error ? err.message : 'Failed to save counter.', 'error');
      });
    });
  }
  if (context.mode === 'item' && countEl) {
    taro.item.onDataChange((next) => {
      current = Number((next && next.count) || 0);
      countEl.textContent = String(current);
    });
  }
});
