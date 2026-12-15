import type { TaroPluginSdk, WorkspaceItemSummary } from '../../../sdk/index';
import { inferAisleId } from './aisles';
import { icoCart, icoCheck, icoExternal, icoPlus } from './icons';
import { computeBudgetStats, escapeHtml, formatMoney, parseQuickAddInput, resolveCurrencySymbol } from './parser';
import {
  addItemsToList,
  createWorkspaceItemAdapter,
  ensureShopKnown,
  loadWorkspaceLibrary,
  parseListState,
  PLUGIN_LIST_KIND,
  recordLearnedItems,
  updateShoppingItem,
} from './store';
import type { ListState, ShoppingItem, WorkspaceLibrary } from './types';

const CLEANUP_KEY = '__slWidgetCleanup';
const WIDGET_MAX_VISIBLE = 12;

export async function mountShoppingWidgetView(root: HTMLElement, taro: TaroPluginSdk): Promise<void> {
  const rootAny = root as HTMLElement & { [CLEANUP_KEY]?: () => void };
  rootAny[CLEANUP_KEY]?.();

  const canEdit = Boolean(taro.context.canEdit);
  let unmounted = false;
  let lists: WorkspaceItemSummary[] = [];
  let selectedListId = '';
  let shopFilter = '__all__';
  let quickDraft = '';

  let wsConfig: Record<string, unknown> = await taro.config.getWorkspace().catch(() => ({} as Record<string, unknown>));
  let currency = resolveCurrencySymbol(wsConfig);
  let lib: WorkspaceLibrary = await loadWorkspaceLibrary(taro);
  let state: ListState = { items: [], trips: [], meta: { budget: null, defaultShop: '' } };

  const updateHeight = () => {
    if (unmounted) return;
    requestAnimationFrame(() => {
      if (!unmounted) {
        taro.ui.setHeight(Math.max(180, Math.min(620, root.scrollHeight + 12)));
      }
    });
  };

  const loadActiveList = async () => {
    lists = await taro.workspace.listItems({ kind: PLUGIN_LIST_KIND }).catch(() => []);
    const defaultFromCfg = typeof wsConfig.default_list === 'string' ? wsConfig.default_list : '';
    if (selectedListId && lists.some((l) => l.id === selectedListId)) {
      // keep current selection
    } else if (defaultFromCfg && lists.some((l) => l.id === defaultFromCfg)) {
      selectedListId = defaultFromCfg;
    } else {
      selectedListId = lists[0]?.id || '';
    }

    if (selectedListId) {
      const raw = await taro.workspace.pluginItems.getData(selectedListId).catch(() => ({}));
      state = parseListState(raw, lib.aisles);
    } else {
      state = { items: [], trips: [], meta: { budget: null, defaultShop: '' } };
    }
  };

  const refreshAll = async () => {
    if (unmounted) return;
    wsConfig = await taro.config.getWorkspace().catch(() => ({} as Record<string, unknown>));
    currency = resolveCurrencySymbol(wsConfig);
    lib = await loadWorkspaceLibrary(taro);
    await loadActiveList();
    render();
  };

  const render = () => {
    if (unmounted) return;
    if (!selectedListId) {
      root.innerHTML = `
        <div class="sl-widget">
          <div class="sl-empty">
            <div>${icoCart(20)}</div>
            <div>No Shopping List in this workspace yet.</div>
            ${
              canEdit
                ? `<button type="button" class="sl-btn sl-btn-sm sl-btn-primary" id="sl-widget-create">${icoPlus(14)} Create Shopping List</button>`
                : ''
            }
          </div>
        </div>
      `;
      root.querySelector<HTMLButtonElement>('#sl-widget-create')?.addEventListener('click', async () => {
        const created = await taro.workspace.createItem({ kind: 'list', title: 'Shopping List' });
        selectedListId = created.id;
        await loadActiveList();
        render();
      });
      updateHeight();
      return;
    }

    const activeMeta = lists.find((l) => l.id === selectedListId);
    const shops = Array.from(
      new Set([...lib.shops, ...state.items.map((i) => i.shop)].map((s) => s.trim()).filter(Boolean))
    );

    const visibleAll = state.items.filter((it) => {
      if (shopFilter === '__all__') return true;
      if (shopFilter === '__any__') return !it.shop;
      return it.shop.toLowerCase() === shopFilter.toLowerCase();
    });
    const stats = computeBudgetStats(visibleAll, state.meta.budget);
    const aisleOrder = new Map(lib.aisles.map((a, idx) => [a.id, idx]));
    const aisleNames = new Map(lib.aisles.map((a) => [a.id, a.name]));

    const toBuy: ShoppingItem[] = visibleAll
      .filter((i) => !i.checked)
      .sort((a, b) => {
        if (a.unavailable !== b.unavailable) return a.unavailable ? 1 : -1;
        const ao = aisleOrder.get(a.aisleId) ?? 999;
        const bo = aisleOrder.get(b.aisleId) ?? 999;
        return ao - bo || a.name.localeCompare(b.name);
      });

    const shown = toBuy.slice(0, WIDGET_MAX_VISIBLE);
    const overflow = Math.max(0, toBuy.length - shown.length);

    root.innerHTML = `
      <div class="sl-widget">
        <div class="sl-widget-head">
          <div class="sl-widget-title-wrap">
            ${
              lists.length > 1
                ? `<select id="sl-widget-list-select" class="sl-select" style="padding:4px 8px;font-size:13px;font-weight:600">
                    ${lists.map((l) => `<option value="${escapeHtml(l.id)}" ${l.id === selectedListId ? 'selected' : ''}>${escapeHtml(l.title || 'Shopping List')}</option>`).join('')}
                  </select>`
                : `<strong style="display:inline-flex;align-items:center;gap:6px;font-size:14px">${icoCart(15)} ${escapeHtml(activeMeta?.title || 'Shopping List')}</strong>`
            }
            <span class="taro-muted" style="font-size:12px">
              ${toBuy.length} to buy${stats.pricedCount > 0 ? ` · ${escapeHtml(formatMoney(stats.estimatedTotal, currency))}` : ''}
            </span>
          </div>
          <button type="button" class="sl-btn sl-btn-sm sl-btn-ghost" id="sl-widget-open">
            Open ${icoExternal(13)}
          </button>
        </div>

        ${
          canEdit
            ? `<div id="sl-widget-form" class="sl-quickadd-row">
                <input id="sl-widget-input" class="sl-input" style="padding:6px 10px" placeholder="Quick add (e.g. 2L milk @Tesco)" value="${escapeHtml(quickDraft)}" autocomplete="off" />
                <button type="button" id="sl-widget-submit" class="sl-btn sl-btn-sm sl-btn-primary">${icoPlus(14)} Add</button>
              </div>`
            : ''
        }

        ${
          shops.length > 0
            ? `<div class="sl-pills">
                <button type="button" class="sl-pill ${shopFilter === '__all__' ? 'is-active' : ''}" data-w-shop="__all__">All</button>
                ${shops
                  .map(
                    (s) =>
                      `<button type="button" class="sl-pill ${shopFilter.toLowerCase() === s.toLowerCase() ? 'is-active' : ''}" data-w-shop="${escapeHtml(s)}">${escapeHtml(s)}</button>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        ${
          shown.length === 0
            ? `<div class="sl-empty" style="padding:14px">
                ${stats.checkedCount > 0 ? `All ${stats.checkedCount} item${stats.checkedCount === 1 ? '' : 's'} ticked off.` : 'Nothing on the list right now.'}
              </div>`
            : `<div class="sl-widget-rows">
                ${shown
                  .map(
                    (it) => `
                  <div class="sl-row ${it.unavailable ? 'is-unavailable' : ''}">
                    <button type="button" class="sl-check" data-w-toggle="${escapeHtml(it.id)}" aria-label="Tick off item" ${!canEdit ? 'disabled' : ''}></button>
                    <div class="sl-row-main">
                      <div class="sl-row-line">
                        <span class="sl-row-name">${escapeHtml(it.name)}</span>
                        ${it.qty ? `<span class="sl-chip sl-chip-qty">${escapeHtml(it.qty)}</span>` : ''}
                        ${it.unavailable ? `<span class="sl-chip sl-chip-warn">Out of stock</span>` : ''}
                        <span class="sl-chip">${escapeHtml(aisleNames.get(it.aisleId) || 'Other')}</span>
                        ${it.shop && shopFilter === '__all__' ? `<span class="sl-chip">@${escapeHtml(it.shop)}</span>` : ''}
                        ${it.price !== null ? `<span class="sl-chip sl-chip-price">${escapeHtml(formatMoney(it.price, currency))}</span>` : ''}
                      </div>
                    </div>
                  </div>
                `
                  )
                  .join('')}
              </div>`
        }

        ${
          overflow > 0 || stats.checkedCount > 0
            ? `<div class="sl-widget-footer">
                <span>${overflow > 0 ? `+${overflow} more item${overflow === 1 ? '' : 's'}` : `${stats.checkedCount} in trolley`}</span>
                ${
                  stats.checkedCount > 0
                    ? `<span style="display:inline-flex;align-items:center;gap:4px">${icoCheck(13)} ${stats.checkedCount} ticked</span>`
                    : ''
                }
              </div>`
            : ''
        }
      </div>
    `;

    root.querySelector<HTMLSelectElement>('#sl-widget-list-select')?.addEventListener('change', async (ev) => {
      selectedListId = (ev.target as HTMLSelectElement).value;
      await loadActiveList();
      render();
    });

    root.querySelector<HTMLButtonElement>('#sl-widget-open')?.addEventListener('click', () => {
      if (selectedListId) void taro.ui.openItem(selectedListId);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-w-shop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        shopFilter = btn.dataset.wShop || '__all__';
        render();
      });
    });

    const wInput = root.querySelector<HTMLInputElement>('#sl-widget-input');
    const submitWidgetQuickAdd = async () => {
      if (!canEdit || !selectedListId) return;
      const parsed = parseQuickAddInput(wInput ? wInput.value : quickDraft, currency);
      if (!parsed.name) return;
      const chosenShop = parsed.shop || (shopFilter !== '__all__' && shopFilter !== '__any__' ? shopFilter : '');
      if (chosenShop) await ensureShopKnown(taro, lib, chosenShop);
      const aisleId = inferAisleId(parsed.name, lib.aisles, lib.memory, lib.staples);
      const adapter = createWorkspaceItemAdapter(taro, selectedListId);
      const res = await addItemsToList(
        adapter,
        state,
        lib,
        [{ name: parsed.name, qty: parsed.qty, aisleId, shop: chosenShop, price: parsed.price, note: parsed.note }],
        currency,
        { mergeDuplicates: true }
      );
      if (res.skippedCap > 0) {
        await taro.ui.toast('List is full (220 items). Finish a trip first.', 'error');
        return;
      }
      state = { ...state, items: res.nextItems };
      quickDraft = '';
      await recordLearnedItems(taro, lib, [
        { name: parsed.name, aisleId, price: parsed.price, qty: parsed.qty, shop: chosenShop },
      ]).catch(() => {});
      render();
      root.querySelector<HTMLInputElement>('#sl-widget-input')?.focus();
    };
    wInput?.addEventListener('input', () => {
      quickDraft = wInput.value;
    });
    wInput?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        void submitWidgetQuickAdd();
      }
    });
    root.querySelector<HTMLButtonElement>('#sl-widget-submit')?.addEventListener('click', () => {
      void submitWidgetQuickAdd();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-w-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!canEdit || !selectedListId) return;
        const itemId = btn.dataset.wToggle || '';
        const adapter = createWorkspaceItemAdapter(taro, selectedListId);
        const updated = await updateShoppingItem(
          adapter,
          state,
          itemId,
          (it) => ({ ...it, checked: !it.checked, unavailable: false }),
          currency
        );
        if (updated) {
          state = { ...state, items: state.items.map((i) => (i.id === itemId ? updated : i)) };
          render();
        }
      });
    });

    updateHeight();
  };

  const unsubStorage = taro.storage.onChange(async ({ scope }) => {
    if (unmounted || scope !== 'workspace') return;
    await refreshAll();
  });

  const unsubConfig = taro.config.onChange(async ({ scope }) => {
    if (unmounted || scope !== 'workspace') return;
    await refreshAll();
  });

  rootAny[CLEANUP_KEY] = () => {
    unmounted = true;
    unsubStorage();
    unsubConfig();
  };

  await loadActiveList();
  render();
}
