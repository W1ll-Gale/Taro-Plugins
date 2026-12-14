// Hello Taro (org.taro.hello) - official reference plugin for Taro API v1.
const taro = window.taro;

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function computeSummary() {
  const items = await taro.workspace.listItems();
  const byKind = {};
  for (const item of items) {
    byKind[item.kind] = (byKind[item.kind] || 0) + 1;
  }
  return { totalItems: items.length, byKind, updatedAt: new Date().toISOString() };
}

taro.register.onCommand('check_in', async () => {
  const summary = await computeSummary();
  const prevCount = Number((await taro.storage.user.get('checkIns')) || 0);
  await taro.storage.user.set('checkIns', prevCount + 1);
  await taro.storage.user.set('lastSummary', summary);
  await taro.ui.toast(`Check-in #${prevCount + 1}: ${summary.totalItems} item(s) in this workspace.`, 'success');
  return { checkIns: prevCount + 1, ...summary };
});

taro.register.onItemAction('log_item', async ({ itemId, itemKind }) => {
  const item = await taro.workspace.getItem(itemId);
  const title = item?.title || itemId;
  await taro.storage.user.set('lastLoggedItem', { itemId, itemKind, title, at: new Date().toISOString() });
  await taro.ui.toast(`Remembered "${title}" in Hello Taro.`, 'success');
  return { ok: true, title };
});

taro.register.onEvent('task.completed', async (payload) => {
  await taro.storage.user.set('lastCompletedTask', {
    title: payload.title || 'Task',
    listId: payload.listId,
    at: new Date().toISOString(),
  });
});

taro.register.onSchedule('heartbeat', async () => {
  const summary = await computeSummary();
  await taro.storage.user.set('lastSummary', summary);
  return summary;
});

taro.register.onSproutTool('workspace_overview', async () => {
  const summary = await computeSummary();
  const checkIns = Number((await taro.storage.user.get('checkIns')) || 0);
  const lastCompletedTask = await taro.storage.user.get('lastCompletedTask');
  const lastLoggedItem = await taro.storage.user.get('lastLoggedItem');
  return { ...summary, checkIns, lastCompletedTask, lastLoggedItem };
});

taro.register.onRender(async ({ root, context }) => {
  const wsCfg = await taro.config.getWorkspace();
  const userCfg = await taro.config.getUser();
  const greeting = String(wsCfg.greeting || 'Welcome to Hello Taro');
  const showTimestamps = userCfg.show_timestamps !== false;

  if (context.mode === 'widget') {
    async function renderWidget() {
      const latestWsCfg = await taro.config.getWorkspace();
      const latestUserCfg = await taro.config.getUser();
      const widgetGreeting = String(latestWsCfg.greeting || 'Welcome to Hello Taro');
      const widgetShowTs = latestUserCfg.show_timestamps !== false;
      const summary = (await taro.storage.user.get('lastSummary')) || (await computeSummary());
      const checkIns = Number((await taro.storage.user.get('checkIns')) || 0);
      const lastTask = await taro.storage.user.get('lastCompletedTask');

      root.innerHTML = `
        <div class="hello-widget">
          <div class="hello-row">
            <div>
              <div class="hello-title">${esc(widgetGreeting)}</div>
              <div class="taro-muted hello-sub">${summary.totalItems} workspace item(s) · ${checkIns} check-in(s)</div>
            </div>
            <button type="button" id="hello-widget-checkin" class="taro-btn taro-btn-primary">Check in</button>
          </div>
          ${lastTask ? `<div class="hello-meta">Last completed task: <strong>${esc(lastTask.title)}</strong></div>` : ''}
          ${widgetShowTs && summary.updatedAt ? `<div class="taro-muted hello-time">Updated ${new Date(summary.updatedAt).toLocaleTimeString()}</div>` : ''}
        </div>
      `;
      root.querySelector('#hello-widget-checkin')?.addEventListener('click', async () => {
        const next = await computeSummary();
        await taro.storage.user.set('checkIns', checkIns + 1);
        await taro.storage.user.set('lastSummary', next);
        await taro.ui.toast('Check-in recorded.', 'success');
      });
      taro.ui.setHeight(Math.max(140, root.scrollHeight + 12));
    }

    await renderWidget();
    taro.storage.onChange(() => { void renderWidget(); });
    taro.config.onChange(() => { void renderWidget(); });
    return;
  }

  // Custom item kind view (full-page or embedded on a Board)
  let data = await taro.item.getData();

  function renderItem() {
    const count = Number(data.count || 0);
    const note = String(data.note || '');
    const pad = context.embedded ? 'hello-wrap hello-compact' : 'hello-wrap';

    root.innerHTML = `
      <div class="${pad}">
        <div class="taro-card hello-card">
          <div class="hello-row">
            <div>
              <h2 class="hello-title">${esc(greeting)}</h2>
              <p class="taro-muted hello-sub">Encrypted custom plugin item${context.embedded ? ' (Board embed)' : ''}</p>
            </div>
            <div class="hello-counter">
              <button type="button" id="hello-dec" class="taro-btn" ${context.canEdit ? '' : 'disabled'}>-</button>
              <span id="hello-count" class="hello-count">${count}</span>
              <button type="button" id="hello-inc" class="taro-btn taro-btn-primary" ${context.canEdit ? '' : 'disabled'}>+</button>
            </div>
          </div>
          <label class="hello-field">
            <span class="hello-label">Shared scratchpad note</span>
            <textarea id="hello-note" class="taro-input hello-textarea" rows="${context.embedded ? 3 : 5}" placeholder="Write notes synced live across collaborators..." ${context.canEdit ? '' : 'disabled'}>${esc(note)}</textarea>
          </label>
        </div>
      </div>
    `;

    const persist = async (patch) => {
      data = { ...data, ...patch };
      await taro.item.setData(patch);
      const nextCount = Number(data.count || 0);
      const nextNote = String(data.note || '').trim();
      await taro.item.setSummary(`Count: ${nextCount}${nextNote ? ` · ${nextNote.slice(0, 60)}` : ''}`);
      await taro.item.setSearchText(`${greeting} ${nextNote}`.trim());
    };

    root.querySelector('#hello-inc')?.addEventListener('click', () => {
      void persist({ count: Number(data.count || 0) + 1 }).then(renderItem);
    });
    root.querySelector('#hello-dec')?.addEventListener('click', () => {
      void persist({ count: Math.max(0, Number(data.count || 0) - 1) }).then(renderItem);
    });
    const ta = root.querySelector('#hello-note');
    if (ta) {
      let timer = null;
      ta.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => { void persist({ note: ta.value }); }, 250);
      });
    }
  }

  renderItem();
  taro.item.onDataChange((next) => {
    data = next || {};
    const active = document.activeElement;
    if (!active || active.id !== 'hello-note') renderItem();
    else {
      const countEl = root.querySelector('#hello-count');
      if (countEl) countEl.textContent = String(Number(data.count || 0));
    }
  });
});
