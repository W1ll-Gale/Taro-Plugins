// Entry point for __PLUGIN_NAME__ (__PLUGIN_ID__).
// Runs inside Taro's null-origin sandbox with window.taro available.

const taro = window.taro;

taro.register.onCommand('ping', async () => {
  const items = await taro.workspace.listItems();
  await taro.ui.toast(`Hello from __PLUGIN_NAME__! Workspace has ${items.length} item(s).`, 'success');
  return { count: items.length };
});

taro.register.onRender(async ({ root, context }) => {
  const data = context.mode === 'item' ? await taro.item.getData() : {};
  const count = Number(data.count || 0);

  root.innerHTML = `
    <div class="starter-wrap">
      <div class="taro-card">
        <h2 class="starter-title">__PLUGIN_NAME__</h2>
        <p class="taro-muted">Running in <code>${context.mode}</code> mode.</p>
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
    btn.addEventListener('click', async () => {
      current += 1;
      countEl.textContent = String(current);
      await taro.item.setData({ count: current });
      await taro.item.setSummary(`Counter: ${current}`);
    });
  }
  if (context.mode === 'item' && countEl) {
    taro.item.onDataChange((next) => {
      current = Number((next && next.count) || 0);
      countEl.textContent = String(current);
    });
  }
});
