import type { TaroPluginSdk } from '../../../sdk/index';
import { ensureValidAisles, inferAisleId, normaliseNameKey, sortAisles } from './aisles';
import { buildSearchText, buildSummary, mergeQuantities } from './parser';
import type {
  AisleDef,
  BundleEntry,
  LearnedItem,
  ListMeta,
  ListState,
  ShoppingBundle,
  ShoppingItem,
  StapleItem,
  TripItemSnapshot,
  TripRecord,
  WorkspaceLibrary,
} from './types';

export const PLUGIN_LIST_KIND = 'plugin:org.taro.shopping:list';
export const ITEM_KEY_PREFIX = 'i_';
export const MAX_LIST_ITEMS = 220;
export const MAX_TRIP_HISTORY = 40;
export const MAX_MEMORY_ENTRIES = 350;

const KEY_AISLES = 'lib_aisles';
const KEY_SHOPS = 'lib_shops';
const KEY_STAPLES = 'lib_staples';
const KEY_BUNDLES = 'lib_bundles';
const KEY_MEMORY = 'lib_memory';

export interface ListAdapter {
  getData(): Promise<Record<string, unknown>>;
  setData(patch: Record<string, unknown>): Promise<{ ok: true }>;
  setMeta(meta: { searchText: string; summary: string }): Promise<void>;
}

export function createMountedItemAdapter(taro: TaroPluginSdk): ListAdapter {
  return {
    getData: () => taro.item.getData(),
    setData: (patch) => taro.item.setData(patch),
    setMeta: async ({ searchText, summary }) => {
      await Promise.all([
        taro.item.setSearchText(searchText),
        taro.item.setSummary(summary),
      ]);
    },
  };
}

export function createWorkspaceItemAdapter(taro: TaroPluginSdk, itemId: string): ListAdapter {
  return {
    getData: () => taro.workspace.pluginItems.getData(itemId),
    setData: (patch) => taro.workspace.pluginItems.setData(itemId, patch),
    setMeta: async ({ searchText, summary }) => {
      await taro.workspace.pluginItems.setMeta(itemId, { searchText, summary });
    },
  };
}

export function makeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}_${ts}${rand}`;
}

function cleanPrice(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > 99999) return null;
  return Math.round(n * 100) / 100;
}

export function itemStorageKey(id: string): string {
  return `${ITEM_KEY_PREFIX}${id}`;
}

export function parseListState(rawData: Record<string, unknown> | null | undefined, aisles: readonly AisleDef[]): ListState {
  const data = rawData && typeof rawData === 'object' ? rawData : {};
  const validAisleIds = new Set(aisles.map((a) => a.id));
  const fallbackAisle = validAisleIds.has('other') ? 'other' : aisles[0]?.id || 'other';

  const items: ShoppingItem[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (!k.startsWith(ITEM_KEY_PREFIX) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const r = v as Record<string, unknown>;
    const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : k.slice(ITEM_KEY_PREFIX.length);
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '';
    if (!name) continue;
    const rawAisle = typeof r.aisleId === 'string' ? r.aisleId.trim() : '';
    items.push({
      id,
      name,
      qty: typeof r.qty === 'string' ? r.qty.trim().slice(0, 24) : '',
      aisleId: validAisleIds.has(rawAisle) ? rawAisle : fallbackAisle,
      shop: typeof r.shop === 'string' ? r.shop.trim().slice(0, 36) : '',
      price: cleanPrice(r.price),
      note: typeof r.note === 'string' ? r.note.trim().slice(0, 140) : '',
      checked: Boolean(r.checked),
      unavailable: Boolean(r.unavailable) && !Boolean(r.checked),
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
    });
  }

  items.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.name.localeCompare(b.name));

  const rawTrips = Array.isArray(data.trips) ? data.trips : [];
  const trips: TripRecord[] = [];
  for (const t of rawTrips) {
    if (!t || typeof t !== 'object') continue;
    const tr = t as Record<string, unknown>;
    const id = typeof tr.id === 'string' && tr.id ? tr.id : makeId('trip');
    const finishedAt = typeof tr.finishedAt === 'string' ? tr.finishedAt : new Date().toISOString();
    const tripItems: TripItemSnapshot[] = [];
    if (Array.isArray(tr.items)) {
      for (const ti of tr.items) {
        if (!ti || typeof ti !== 'object') continue;
        const r = ti as Record<string, unknown>;
        const name = typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '';
        if (!name) continue;
        tripItems.push({
          name,
          qty: typeof r.qty === 'string' ? r.qty.trim().slice(0, 24) : '',
          aisleId: typeof r.aisleId === 'string' && validAisleIds.has(r.aisleId) ? r.aisleId : fallbackAisle,
          shop: typeof r.shop === 'string' ? r.shop.trim().slice(0, 36) : '',
          price: cleanPrice(r.price),
          note: typeof r.note === 'string' ? r.note.trim().slice(0, 140) : '',
        });
      }
    }
    trips.push({
      id,
      finishedAt,
      shop: typeof tr.shop === 'string' ? tr.shop.trim().slice(0, 36) : '',
      itemCount: typeof tr.itemCount === 'number' && Number.isFinite(tr.itemCount) ? tr.itemCount : tripItems.length,
      totalSpent: cleanPrice(tr.totalSpent),
      items: tripItems,
    });
  }

  const rawMeta = data.meta && typeof data.meta === 'object' ? (data.meta as Record<string, unknown>) : {};
  const meta: ListMeta = {
    budget: cleanPrice(rawMeta.budget),
    defaultShop: typeof rawMeta.defaultShop === 'string' ? rawMeta.defaultShop.trim().slice(0, 36) : '',
  };

  return { items, trips, meta };
}

function cleanShops(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of raw) {
    if (typeof s !== 'string') continue;
    const trimmed = s.trim().slice(0, 36);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function cleanStaples(raw: unknown, aisles: readonly AisleDef[]): StapleItem[] {
  if (!Array.isArray(raw)) return [];
  const validAisles = new Set(aisles.map((a) => a.id));
  const fallback = validAisles.has('other') ? 'other' : aisles[0]?.id || 'other';
  const seen = new Set<string>();
  const out: StapleItem[] = [];
  for (const s of raw) {
    if (!s || typeof s !== 'object') continue;
    const r = s as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '';
    if (!name) continue;
    const key = normaliseNameKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const aisleId = typeof r.aisleId === 'string' && validAisles.has(r.aisleId) ? r.aisleId : fallback;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : makeId('st'),
      name,
      qty: typeof r.qty === 'string' ? r.qty.trim().slice(0, 24) : '',
      aisleId,
      shop: typeof r.shop === 'string' ? r.shop.trim().slice(0, 36) : '',
      price: cleanPrice(r.price),
      note: typeof r.note === 'string' ? r.note.trim().slice(0, 140) : '',
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  return out;
}

function cleanBundles(raw: unknown, aisles: readonly AisleDef[]): ShoppingBundle[] {
  if (!Array.isArray(raw)) return [];
  const validAisles = new Set(aisles.map((a) => a.id));
  const fallback = validAisles.has('other') ? 'other' : aisles[0]?.id || 'other';
  const out: ShoppingBundle[] = [];
  for (const b of raw) {
    if (!b || typeof b !== 'object') continue;
    const r = b as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 64) : '';
    if (!name) continue;
    const items: BundleEntry[] = [];
    if (Array.isArray(r.items)) {
      for (const it of r.items) {
        if (!it || typeof it !== 'object') continue;
        const ir = it as Record<string, unknown>;
        const iName = typeof ir.name === 'string' ? ir.name.trim().slice(0, 120) : '';
        if (!iName) continue;
        const aisleId = typeof ir.aisleId === 'string' && validAisles.has(ir.aisleId) ? ir.aisleId : fallback;
        items.push({
          name: iName,
          qty: typeof ir.qty === 'string' ? ir.qty.trim().slice(0, 24) : '',
          aisleId,
          shop: typeof ir.shop === 'string' ? ir.shop.trim().slice(0, 36) : '',
          price: cleanPrice(ir.price),
          note: typeof ir.note === 'string' ? ir.note.trim().slice(0, 140) : '',
        });
      }
    }
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : makeId('bnd'),
      name,
      items,
    });
  }
  return out;
}

function cleanMemory(raw: unknown, aisles: readonly AisleDef[]): Record<string, LearnedItem> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const validAisles = new Set(aisles.map((a) => a.id));
  const fallback = validAisles.has('other') ? 'other' : aisles[0]?.id || 'other';
  const out: Record<string, LearnedItem> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 120) : '';
    const key = normaliseNameKey(name || k);
    if (!key || !name) continue;
    out[key] = {
      name,
      aisleId: typeof r.aisleId === 'string' && validAisles.has(r.aisleId) ? r.aisleId : fallback,
      lastPrice: cleanPrice(r.lastPrice),
      lastQty: typeof r.lastQty === 'string' ? r.lastQty.trim().slice(0, 24) : '',
      lastShop: typeof r.lastShop === 'string' ? r.lastShop.trim().slice(0, 36) : '',
      buyCount: typeof r.buyCount === 'number' && Number.isFinite(r.buyCount) ? Math.max(0, Math.floor(r.buyCount)) : 1,
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : '',
    };
  }
  return out;
}

export async function loadWorkspaceLibrary(taro: TaroPluginSdk): Promise<WorkspaceLibrary> {
  const [rawAisles, rawShops, rawStaples, rawBundles, rawMemory] = await Promise.all([
    taro.storage.workspace.get(KEY_AISLES).catch(() => null),
    taro.storage.workspace.get(KEY_SHOPS).catch(() => null),
    taro.storage.workspace.get(KEY_STAPLES).catch(() => null),
    taro.storage.workspace.get(KEY_BUNDLES).catch(() => null),
    taro.storage.workspace.get(KEY_MEMORY).catch(() => null),
  ]);
  const aisles = ensureValidAisles(rawAisles);
  return {
    aisles,
    shops: cleanShops(rawShops),
    staples: cleanStaples(rawStaples, aisles),
    bundles: cleanBundles(rawBundles, aisles),
    memory: cleanMemory(rawMemory, aisles),
  };
}

export async function saveAisles(taro: TaroPluginSdk, aisles: AisleDef[]): Promise<AisleDef[]> {
  const normalised = sortAisles(aisles).map((a, idx) => ({ ...a, order: idx }));
  await taro.storage.workspace.set(KEY_AISLES, normalised);
  return normalised;
}

export async function saveShops(taro: TaroPluginSdk, shops: string[]): Promise<string[]> {
  const cleaned = cleanShops(shops);
  await taro.storage.workspace.set(KEY_SHOPS, cleaned);
  return cleaned;
}

export async function saveStaples(taro: TaroPluginSdk, staples: StapleItem[], aisles: readonly AisleDef[]): Promise<StapleItem[]> {
  const cleaned = cleanStaples(staples, aisles);
  await taro.storage.workspace.set(KEY_STAPLES, cleaned);
  return cleaned;
}

export async function saveBundles(taro: TaroPluginSdk, bundles: ShoppingBundle[], aisles: readonly AisleDef[]): Promise<ShoppingBundle[]> {
  const cleaned = cleanBundles(bundles, aisles);
  await taro.storage.workspace.set(KEY_BUNDLES, cleaned);
  return cleaned;
}

export function matchExistingShop(shopInput: string, knownShops: readonly string[]): string {
  const trimmed = shopInput.trim().slice(0, 36);
  if (!trimmed) return '';
  const hit = knownShops.find((s) => s.toLowerCase() === trimmed.toLowerCase());
  return hit || trimmed;
}

export async function ensureShopKnown(
  taro: TaroPluginSdk,
  lib: WorkspaceLibrary,
  shopName: string
): Promise<string> {
  const canonical = matchExistingShop(shopName, lib.shops);
  if (!canonical) return '';
  if (!lib.shops.some((s) => s.toLowerCase() === canonical.toLowerCase())) {
    lib.shops = await saveShops(taro, [...lib.shops, canonical]);
  }
  return canonical;
}

export async function recordLearnedItems(
  taro: TaroPluginSdk,
  lib: WorkspaceLibrary,
  entries: Array<{ name: string; aisleId: string; price?: number | null; qty?: string; shop?: string; incrementBuy?: boolean }>
): Promise<Record<string, LearnedItem>> {
  const now = new Date().toISOString();
  const next: Record<string, LearnedItem> = { ...lib.memory };
  let changed = false;

  for (const e of entries) {
    const key = normaliseNameKey(e.name);
    if (!key) continue;
    const prev = next[key];
    next[key] = {
      name: e.name.trim().slice(0, 120),
      aisleId: e.aisleId,
      lastPrice: e.price !== undefined && e.price !== null ? e.price : prev?.lastPrice ?? null,
      lastQty: e.qty && e.qty.trim() ? e.qty.trim().slice(0, 24) : prev?.lastQty ?? '',
      lastShop: e.shop && e.shop.trim() ? e.shop.trim().slice(0, 36) : prev?.lastShop ?? '',
      buyCount: (prev?.buyCount ?? 0) + (e.incrementBuy ? 1 : 0),
      updatedAt: now,
    };
    changed = true;
  }

  if (!changed) return lib.memory;

  // Keep memory safely capped under quota (evict least-recently-used low-count entries).
  const allEntries = Object.entries(next);
  if (allEntries.length > MAX_MEMORY_ENTRIES) {
    allEntries.sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt) || b[1].buyCount - a[1].buyCount);
    const trimmed: Record<string, LearnedItem> = {};
    for (const [k, v] of allEntries.slice(0, MAX_MEMORY_ENTRIES)) {
      trimmed[k] = v;
    }
    await taro.storage.workspace.set(KEY_MEMORY, trimmed);
    lib.memory = trimmed;
    return trimmed;
  }

  await taro.storage.workspace.set(KEY_MEMORY, next);
  lib.memory = next;
  return next;
}

export interface AddItemInput {
  name: string;
  qty?: string;
  aisleId?: string;
  shop?: string;
  price?: number | null;
  note?: string;
}

export async function addItemsToList(
  adapter: ListAdapter,
  state: ListState,
  lib: WorkspaceLibrary,
  inputs: AddItemInput[],
  currencySymbol: string,
  opts: { mergeDuplicates?: boolean } = {}
): Promise<{ added: number; merged: number; skippedCap: number; nextItems: ShoppingItem[] }> {
  const mergeDuplicates = opts.mergeDuplicates !== false;
  const now = new Date().toISOString();
  const working = state.items.map((it) => ({ ...it }));
  const patch: Record<string, unknown> = {};
  let added = 0;
  let merged = 0;
  let skippedCap = 0;

  for (const input of inputs) {
    const cleanName = String(input.name || '').trim().slice(0, 120);
    if (!cleanName) continue;
    const key = normaliseNameKey(cleanName);
    const mem = lib.memory[key];
    const staple = lib.staples.find((s) => normaliseNameKey(s.name) === key);

    const shop = matchExistingShop(input.shop ?? '', lib.shops);
    const aisleId = input.aisleId && lib.aisles.some((a) => a.id === input.aisleId)
      ? input.aisleId
      : inferAisleId(cleanName, lib.aisles, lib.memory, lib.staples);
    const price = input.price !== undefined && input.price !== null
      ? cleanPrice(input.price)
      : (staple?.price ?? mem?.lastPrice ?? null);
    const qty = (input.qty ?? '').trim().slice(0, 24);
    const note = (input.note ?? '').trim().slice(0, 140);

    // If an unchecked item with the same normalised name (and same shop or empty shop) is already on the list, merge quantity cleanly.
    const existing = mergeDuplicates
      ? working.find(
          (it) =>
            !it.checked &&
            normaliseNameKey(it.name) === key &&
            (!shop || !it.shop || it.shop.toLowerCase() === shop.toLowerCase())
        )
      : undefined;

    if (existing) {
      existing.qty = mergeQuantities(existing.qty, qty);
      if (shop && !existing.shop) existing.shop = shop;
      if (price !== null && existing.price === null) existing.price = price;
      if (note && !existing.note) existing.note = note;
      existing.unavailable = false;
      existing.updatedAt = now;
      patch[itemStorageKey(existing.id)] = existing;
      merged += 1;
      continue;
    }

    if (working.length >= MAX_LIST_ITEMS) {
      skippedCap += 1;
      continue;
    }

    const created: ShoppingItem = {
      id: makeId('it'),
      name: cleanName,
      qty,
      aisleId,
      shop,
      price,
      note,
      checked: false,
      unavailable: false,
      createdAt: now,
      updatedAt: now,
    };
    working.push(created);
    patch[itemStorageKey(created.id)] = created;
    added += 1;
  }

  if (added > 0 || merged > 0) {
    await adapter.setData(patch);
    await adapter.setMeta({
      searchText: buildSearchText(working),
      summary: buildSummary(working, state.meta.budget, currencySymbol),
    });
  }

  return { added, merged, skippedCap, nextItems: working };
}

export async function updateShoppingItem(
  adapter: ListAdapter,
  state: ListState,
  itemId: string,
  updater: (item: ShoppingItem) => ShoppingItem,
  currencySymbol: string
): Promise<ShoppingItem | null> {
  const idx = state.items.findIndex((it) => it.id === itemId);
  if (idx < 0) return null;
  const updated: ShoppingItem = {
    ...updater(state.items[idx]),
    id: itemId,
    updatedAt: new Date().toISOString(),
  };
  if (updated.checked) updated.unavailable = false;
  const nextItems = state.items.map((it, i) => (i === idx ? updated : it));
  await adapter.setData({ [itemStorageKey(itemId)]: updated });
  await adapter.setMeta({
    searchText: buildSearchText(nextItems),
    summary: buildSummary(nextItems, state.meta.budget, currencySymbol),
  });
  return updated;
}

export async function deleteShoppingItem(
  adapter: ListAdapter,
  state: ListState,
  itemId: string,
  currencySymbol: string
): Promise<boolean> {
  const exists = state.items.some((it) => it.id === itemId);
  if (!exists) return false;
  const nextItems = state.items.filter((it) => it.id !== itemId);
  await adapter.setData({ [itemStorageKey(itemId)]: undefined });
  await adapter.setMeta({
    searchText: buildSearchText(nextItems),
    summary: buildSummary(nextItems, state.meta.budget, currencySymbol),
  });
  return true;
}

/**
 * Finishes a shopping trip:
 * - Archives checked items (optionally filtered by active shop) into Trip History.
 * - Deletes those checked item keys from the list doc.
 * - Keeps all unchecked and unavailable items on the list so nothing is lost.
 */
export async function finishTrip(
  adapter: ListAdapter,
  state: ListState,
  currencySymbol: string,
  shopFilter = ''
): Promise<{ trip: TripRecord | null; clearedCount: number; remainingItems: ShoppingItem[] }> {
  const checkedItems = state.items.filter((it) => {
    if (!it.checked) return false;
    if (!shopFilter || shopFilter === '__all__') return true;
    if (shopFilter === '__any__') return !it.shop;
    return it.shop.toLowerCase() === shopFilter.toLowerCase();
  });

  if (checkedItems.length === 0) {
    return { trip: null, clearedCount: 0, remainingItems: state.items };
  }

  let pricedAny = false;
  let total = 0;
  const snapshots: TripItemSnapshot[] = checkedItems.map((it) => {
    if (it.price !== null) {
      pricedAny = true;
      total += it.price;
    }
    return {
      name: it.name,
      qty: it.qty,
      aisleId: it.aisleId,
      shop: it.shop,
      price: it.price,
      note: it.note,
    };
  });

  const uniqueShops = Array.from(new Set(checkedItems.map((it) => it.shop).filter(Boolean)));
  const tripShop = shopFilter && shopFilter !== '__all__' && shopFilter !== '__any__'
    ? shopFilter
    : uniqueShops.length === 1
      ? uniqueShops[0]
      : '';

  const trip: TripRecord = {
    id: makeId('trip'),
    finishedAt: new Date().toISOString(),
    shop: tripShop,
    itemCount: checkedItems.length,
    totalSpent: pricedAny ? Math.round(total * 100) / 100 : null,
    items: snapshots,
  };

  const nextTrips = [trip, ...state.trips].slice(0, MAX_TRIP_HISTORY);
  const clearedIds = new Set(checkedItems.map((it) => it.id));
  const remainingItems = state.items.filter((it) => !clearedIds.has(it.id));

  const patch: Record<string, unknown> = { trips: nextTrips };
  for (const id of clearedIds) {
    patch[itemStorageKey(id)] = undefined;
  }

  await adapter.setData(patch);
  await adapter.setMeta({
    searchText: buildSearchText(remainingItems),
    summary: buildSummary(remainingItems, state.meta.budget, currencySymbol),
  });

  return { trip, clearedCount: checkedItems.length, remainingItems };
}

export async function clearCheckedWithoutHistory(
  adapter: ListAdapter,
  state: ListState,
  currencySymbol: string
): Promise<number> {
  const checked = state.items.filter((it) => it.checked);
  if (checked.length === 0) return 0;
  const clearedIds = new Set(checked.map((it) => it.id));
  const remaining = state.items.filter((it) => !clearedIds.has(it.id));
  const patch: Record<string, unknown> = {};
  for (const id of clearedIds) {
    patch[itemStorageKey(id)] = undefined;
  }
  await adapter.setData(patch);
  await adapter.setMeta({
    searchText: buildSearchText(remaining),
    summary: buildSummary(remaining, state.meta.budget, currencySymbol),
  });
  return checked.length;
}

export async function setListBudget(
  adapter: ListAdapter,
  state: ListState,
  budget: number | null,
  currencySymbol: string
): Promise<void> {
  const nextMeta: ListMeta = {
    ...state.meta,
    budget: budget !== null && Number.isFinite(budget) && budget > 0 ? Math.round(budget * 100) / 100 : null,
  };
  await adapter.setData({ meta: nextMeta });
  await adapter.setMeta({
    searchText: buildSearchText(state.items),
    summary: buildSummary(state.items, nextMeta.budget, currencySymbol),
  });
}

export async function deleteTripRecord(
  adapter: ListAdapter,
  state: ListState,
  tripId: string
): Promise<void> {
  const nextTrips = state.trips.filter((t) => t.id !== tripId);
  await adapter.setData({ trips: nextTrips });
}

export interface SuggestionEntry {
  name: string;
  qty: string;
  aisleId: string;
  shop: string;
  price: number | null;
  note: string;
  source: 'staple' | 'memory';
  buyCount: number;
}

export function getAutocompleteSuggestions(
  query: string,
  lib: WorkspaceLibrary,
  limit = 6
): SuggestionEntry[] {
  const q = normaliseNameKey(query);
  if (!q || q.length < 1) return [];
  const seen = new Set<string>();
  const results: SuggestionEntry[] = [];

  for (const s of lib.staples) {
    const key = normaliseNameKey(s.name);
    if (!key || seen.has(key)) continue;
    if (key.includes(q)) {
      seen.add(key);
      results.push({
        name: s.name,
        qty: s.qty,
        aisleId: s.aisleId,
        shop: s.shop,
        price: s.price,
        note: s.note,
        source: 'staple',
        buyCount: lib.memory[key]?.buyCount ?? 0,
      });
    }
  }

  for (const [key, m] of Object.entries(lib.memory)) {
    if (!key || seen.has(key)) continue;
    if (key.includes(q)) {
      seen.add(key);
      results.push({
        name: m.name,
        qty: m.lastQty,
        aisleId: m.aisleId,
        shop: m.lastShop,
        price: m.lastPrice,
        note: '',
        source: 'memory',
        buyCount: m.buyCount,
      });
    }
  }

  results.sort((a, b) => {
    const aStarts = normaliseNameKey(a.name).startsWith(q) ? 1 : 0;
    const bStarts = normaliseNameKey(b.name).startsWith(q) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    if (a.source !== b.source) return a.source === 'staple' ? -1 : 1;
    if (a.buyCount !== b.buyCount) return b.buyCount - a.buyCount;
    return a.name.localeCompare(b.name);
  });

  return results.slice(0, limit);
}

export async function toggleStapleForItem(
  taro: TaroPluginSdk,
  lib: WorkspaceLibrary,
  item: Pick<ShoppingItem, 'name' | 'qty' | 'aisleId' | 'shop' | 'price' | 'note'>
): Promise<{ isStaple: boolean; staples: StapleItem[] }> {
  const key = normaliseNameKey(item.name);
  const exists = lib.staples.some((s) => normaliseNameKey(s.name) === key);
  if (exists) {
    const next = lib.staples.filter((s) => normaliseNameKey(s.name) !== key);
    lib.staples = await saveStaples(taro, next, lib.aisles);
    return { isStaple: false, staples: lib.staples };
  }
  const created: StapleItem = {
    id: makeId('st'),
    name: item.name,
    qty: item.qty,
    aisleId: item.aisleId,
    shop: item.shop,
    price: item.price,
    note: item.note,
  };
  lib.staples = await saveStaples(taro, [...lib.staples, created], lib.aisles);
  return { isStaple: true, staples: lib.staples };
}
