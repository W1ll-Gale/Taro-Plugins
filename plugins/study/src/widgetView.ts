import type { TaroPluginSdk } from '../../../sdk/index';
import { escapeHtml } from './rich';
import { listWorkspaceStudyModules, loadUserStudyState, STUDY_ITEM_KIND } from './store';
import { computeLevelFromXp } from './srs';

export async function mountStudyWidget(root: HTMLElement, taro: TaroPluginSdk): Promise<void> {
  const render = async () => {
    const [userCfg, wsCfg] = await Promise.all([
      taro.config.getUser().catch((): Record<string, unknown> => ({})),
      taro.config.getWorkspace().catch((): Record<string, unknown> => ({})),
    ]);
    const dailyGoal = Number(userCfg.daily_xp_goal) || 50;
    const defaultModuleId = typeof wsCfg.default_module === 'string' ? wsCfg.default_module : '';

    const [{ profile }, modules] = await Promise.all([
      loadUserStudyState(taro, dailyGoal),
      listWorkspaceStudyModules(taro),
    ]);

    // Put default module first, then modules with most due items
    const sorted = [...modules].sort((a, b) => {
      if (a.itemId === defaultModuleId) return -1;
      if (b.itemId === defaultModuleId) return 1;
      return b.dueItems - a.dueItems || a.title.localeCompare(b.title);
    });

    const totalDue = sorted.reduce((acc, m) => acc + m.dueItems, 0);
    const goalPct = Math.min(100, Math.round((profile.xp_today / Math.max(1, profile.daily_xp_goal)) * 100));
    const level = computeLevelFromXp(profile.xp_total);

    root.innerHTML = `
      <div class="study-widget">
        <div class="study-widget-top">
          <div class="study-widget-stats">
            <span class="study-pill is-accent">${profile.streak_count}d streak</span>
            <span class="study-pill">${profile.xp_today}/${profile.daily_xp_goal} XP today</span>
            <span class="study-pill">${level.title}</span>
          </div>
          ${
            taro.context.canEdit
              ? `<button type="button" class="taro-btn" data-new-mod>+ New module</button>`
              : ''
          }
        </div>
        <div class="study-progress-track" title="Daily XP goal (${goalPct}%)">
          <div class="study-progress-fill" style="width:${goalPct}%"></div>
        </div>
        <div class="study-widget-summary taro-muted">
          ${
            sorted.length === 0
              ? 'No Study Modules in this workspace yet.'
              : totalDue > 0
                ? `${totalDue} item${totalDue === 1 ? '' : 's'} due across ${sorted.length} module${sorted.length === 1 ? '' : 's'}.`
                : `All caught up across ${sorted.length} module${sorted.length === 1 ? '' : 's'}.`
          }
        </div>
        ${
          sorted.length > 0
            ? `<div class="study-widget-list">
                ${sorted
                  .slice(0, 5)
                  .map(
                    (m) => `<button type="button" class="study-widget-row" data-open-mod="${escapeHtml(m.itemId)}">
                      <span class="study-color-dot" style="background:${escapeHtml(m.color)}"></span>
                      <span class="study-widget-row-main">
                        <span class="study-widget-row-title">${m.code ? `<strong>${escapeHtml(m.code)}</strong> · ` : ''}${escapeHtml(m.title)}</span>
                        <span class="study-widget-row-meta taro-muted">${m.masteryPct}% mastered · ${m.lessons} lesson${m.lessons === 1 ? '' : 's'}</span>
                        <span class="study-progress-track study-widget-row-bar"><span class="study-progress-fill" style="width:${m.masteryPct}%;background:${escapeHtml(m.color)}"></span></span>
                      </span>
                      <span class="study-badge ${m.dueItems > 0 ? 'is-warn' : 'is-good'}">
                        ${m.dueItems > 0 ? `${m.dueItems} due` : 'Done'}
                      </span>
                    </button>`
                  )
                  .join('')}
              </div>`
            : ''
        }
      </div>
    `;

    root.querySelector('[data-new-mod]')?.addEventListener('click', async () => {
      const created = await taro.workspace.createItem({ kind: STUDY_ITEM_KIND, title: 'New Study Module' });
      await taro.ui.openItem(created.id);
    });
    root.querySelectorAll<HTMLButtonElement>('[data-open-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.openMod;
        if (id) void taro.ui.openItem(id);
      });
    });

    requestAnimationFrame(() => {
      const h = Math.max(200, Math.min(540, root.scrollHeight + 16));
      taro.ui.setHeight(h);
    });
  };

  await render();
  taro.storage.onChange(() => void render());
  taro.config.onChange(() => void render());
}
