/// <reference path="../../../sdk/index.d.ts" />
import { mountShoppingListView } from './listView';
import { PLUGIN_LIST_KIND } from './store';
import { mountShoppingWidgetView } from './widgetView';

const taro = window.taro;

// ---- Commands ----

taro.register.onCommand('new_shopping_list', async () => {
  const created = await taro.workspace.createItem({ kind: 'list', title: 'Shopping List' });
  await taro.ui.openItem(created.id);
  return created;
});

taro.register.onCommand('open_active_list', async () => {
  const wsCfg: Record<string, unknown> = await taro.config.getWorkspace().catch(() => ({} as Record<string, unknown>));
  const lists = await taro.workspace.listItems({ kind: PLUGIN_LIST_KIND }).catch(() => []);
  const defaultId = typeof wsCfg.default_list === 'string' ? wsCfg.default_list : '';
  const target = lists.find((l) => l.id === defaultId) || lists[0];
  if (target) {
    await taro.ui.openItem(target.id);
    return target;
  }
  const created = await taro.workspace.createItem({ kind: 'list', title: 'Shopping List' });
  await taro.ui.openItem(created.id);
  return created;
});

// ---- UI Surfaces ----

taro.register.onRender(async ({ root, context }) => {
  if (context.mode === 'widget') {
    await mountShoppingWidgetView(root, taro);
    return;
  }
  if (context.mode === 'item') {
    await mountShoppingListView(root, context, taro);
  }
});
