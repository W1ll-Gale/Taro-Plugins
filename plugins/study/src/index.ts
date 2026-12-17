import type { TaroPluginSdk } from '../../../sdk/index';
import { mountStudyModuleView } from './moduleView';
import { mountStudyWidget } from './widgetView';
import { STUDY_ITEM_KIND } from './store';

function initStudyPlugin(taro: TaroPluginSdk) {
  taro.register.onCommand('new_study_module', async () => {
    const created = await taro.workspace.createItem({
      kind: STUDY_ITEM_KIND,
      title: 'New Study Module',
    });
    await taro.ui.openItem(created.id);
    return { itemId: created.id };
  });

  taro.register.onCommand('open_study_module', async () => {
    const wsCfg = await taro.config.getWorkspace().catch((): Record<string, unknown> => ({}));
    const configured = typeof wsCfg.default_module === 'string' ? wsCfg.default_module : '';
    const items = await taro.workspace.listItems({ kind: STUDY_ITEM_KIND });
    const target = items.find((i) => i.id === configured) || items[0];
    if (target) {
      await taro.ui.openItem(target.id);
      return { itemId: target.id };
    }
    const created = await taro.workspace.createItem({
      kind: STUDY_ITEM_KIND,
      title: 'Study Module',
    });
    await taro.ui.openItem(created.id);
    return { itemId: created.id, created: true };
  });

  taro.register.onRender(async ({ root, context }) => {
    if (context.mode === 'widget' && context.widgetId === 'study_hub') {
      await mountStudyWidget(root, taro);
      return;
    }
    if (context.mode === 'item') {
      await mountStudyModuleView(root, taro);
    }
  });
}

if (typeof window !== 'undefined' && window.taro) {
  initStudyPlugin(window.taro);
}

export { initStudyPlugin };
