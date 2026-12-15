#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const shopDir = path.join(root, 'plugins', 'shopping');
const shopSrc = path.join(shopDir, 'src');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'taro-shopping-test-'));

async function loadTsBundle() {
  const entry = path.join(tmp, 'harness.ts');
  const outfile = path.join(tmp, 'harness.mjs');
  fs.writeFileSync(
    entry,
    `
    export * from ${JSON.stringify(path.join(shopSrc, 'aisles.ts'))};
    export * from ${JSON.stringify(path.join(shopSrc, 'parser.ts'))};
    export * from ${JSON.stringify(path.join(shopSrc, 'store.ts'))};
    `,
    'utf8'
  );
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2020',
    outfile,
  });
  return import(pathToFileURL(outfile).href);
}

function createMockAdapter(initial = {}) {
  const store = { ...initial };
  let lastMeta = { searchText: '', summary: '' };
  const patches = [];
  return {
    store,
    patches,
    getMeta: () => lastMeta,
    adapter: {
      async getData() {
        return { ...store };
      },
      async setData(patch) {
        patches.push(patch);
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) delete store[k];
          else store[k] = v;
        }
        return { ok: true };
      },
      async setMeta(meta) {
        lastMeta = meta;
      },
    },
  };
}

function createMockTaro() {
  const wsStorage = new Map();
  return {
    wsStorage,
    taro: {
      storage: {
        workspace: {
          async get(k) {
            return wsStorage.has(k) ? wsStorage.get(k) : null;
          },
          async set(k, v) {
            wsStorage.set(k, v);
            return { ok: true };
          },
          async delete(k) {
            wsStorage.delete(k);
            return { ok: true };
          },
          async list() {
            return Array.from(wsStorage.keys());
          },
        },
      },
    },
  };
}

try {
  console.log('Running Shopping List plugin tests...');
  const mod = await loadTsBundle();

  // 1. Manifest zero-network & icon check
  const manifest = JSON.parse(fs.readFileSync(path.join(shopDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.id, 'org.taro.shopping');
  assert.deepEqual(manifest.permissions, ['workspace:tree', 'storage:workspace']);
  assert.equal(manifest.netDomains, undefined, 'shopping plugin must request zero net domains');
  const iconSvg = fs.readFileSync(path.join(shopDir, 'icon.svg'), 'utf8');
  assert.ok(iconSvg.includes('<svg') && iconSvg.includes('</svg>'));
  assert.ok(!/<script|<style|\bon[a-z]+\s*=/i.test(iconSvg));
  const builtBundle = fs.readFileSync(path.join(shopDir, 'plugin.js'), 'utf8');
  assert.ok(!/<form\b/i.test(builtBundle), 'sandboxed plugins omit allow-forms; never render <form> elements');
  assert.ok(!/type\s*=\s*["']submit["']/i.test(builtBundle), 'never render type="submit" buttons inside sandboxed plugins');
  console.log('  ok  manifest permissions (zero-network), passive SVG icon, and sandbox-safe non-form inputs');

  // 2. Smart quick-add parser
  const p1 = mod.parseQuickAddInput('2L semi-skimmed milk (green carton) £1.45 @Tesco', '£');
  assert.deepEqual(p1, {
    name: 'semi-skimmed milk',
    qty: '2L',
    shop: 'Tesco',
    price: 1.45,
    note: 'green carton',
  });

  const p2 = mod.parseQuickAddInput('x3 avocados @Aldi', '£');
  assert.equal(p2.name, 'avocados');
  assert.equal(p2.qty, '3');
  assert.equal(p2.shop, 'Aldi');
  assert.equal(p2.price, null);

  const p3 = mod.parseQuickAddInput('Chicken breast 500g $4.50 @"Marks & Spencer" // organic', '$');
  assert.equal(p3.name, 'Chicken breast');
  assert.equal(p3.qty, '500g');
  assert.equal(p3.shop, 'Marks & Spencer');
  assert.equal(p3.price, 4.5);
  assert.equal(p3.note, 'organic');

  const p4 = mod.parseQuickAddInput('2 packs butter 3.20€', '€');
  assert.equal(p4.name, 'butter');
  assert.equal(p4.qty, '2 packs');
  assert.equal(p4.price, 3.2);

  assert.equal(mod.escapeHtml('<script>"x"&\'y\'</script>'), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
  console.log('  ok  smart quick-add parser & HTML escaping');

  // 3. Quantity merging
  assert.equal(mod.mergeQuantities('', ''), '2');
  assert.equal(mod.mergeQuantities('2', '1'), '3');
  assert.equal(mod.mergeQuantities('500g', '250g'), '750g');
  assert.equal(mod.mergeQuantities('500g', '750g'), '1.25kg');
  assert.equal(mod.mergeQuantities('500g', '1kg'), '1.5kg');
  assert.equal(mod.mergeQuantities('500ml', '1L'), '1.5L');
  assert.equal(mod.mergeQuantities('2 packs', '500g'), '2 packs + 500g');
  console.log('  ok  quantity merging across counts, weights, and volumes');

  // 4. Offline aisle inference & learned memory override
  const aisles = mod.ensureValidAisles(null);
  assert.equal(mod.inferAisleId('Courgettes', aisles), 'produce');
  assert.equal(mod.inferAisleId('Semi-skimmed milk', aisles), 'dairy');
  assert.equal(mod.inferAisleId('Sourdough loaf', aisles), 'bakery');
  assert.equal(mod.inferAisleId('Washing up liquid', aisles), 'household');
  assert.equal(mod.inferAisleId('Paracetamol', aisles), 'health');
  assert.equal(mod.inferAisleId('Mystery widget', aisles), 'other');

  const memory = {
    'mystery widget': {
      name: 'Mystery widget',
      aisleId: 'pantry',
      lastPrice: 2.99,
      lastQty: '1',
      lastShop: 'Tesco',
      buyCount: 4,
      updatedAt: '2026-12-15T00:00:00Z',
    },
  };
  assert.equal(mod.inferAisleId('Mystery widget', aisles, memory), 'pantry');
  console.log('  ok  offline grocery aisle dictionary & learned memory precedence');

  // 5. CRDT per-item storage, duplicate merging, last-price recall, and concurrent updates
  const { taro } = createMockTaro();
  const lib = await mod.loadWorkspaceLibrary(taro);
  lib.memory = memory;
  const mock = createMockAdapter();
  let state = mod.parseListState(await mock.adapter.getData(), lib.aisles);

  const addRes = await mod.addItemsToList(
    mock.adapter,
    state,
    lib,
    [
      { name: 'Milk', qty: '1L', shop: 'Tesco', price: 1.45 },
      { name: 'Mystery widget' }, // should inherit aisle 'pantry' and lastPrice 2.99 from memory
    ],
    '£'
  );
  assert.equal(addRes.added, 2);
  assert.equal(addRes.merged, 0);
  const storedKeys = Object.keys(mock.store).filter((k) => k.startsWith('i_'));
  assert.equal(storedKeys.length, 2, 'each shopping item must be stored under its own CRDT key');

  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);
  const widgetItem = state.items.find((i) => i.name === 'Mystery widget');
  assert.equal(widgetItem.aisleId, 'pantry');
  assert.equal(widgetItem.price, 2.99);

  // Adding 500ml Milk again merges into 1.5L without creating a duplicate row
  const mergeRes = await mod.addItemsToList(
    mock.adapter,
    state,
    lib,
    [{ name: 'milk', qty: '500ml', shop: 'tesco' }],
    '£'
  );
  assert.equal(mergeRes.added, 0);
  assert.equal(mergeRes.merged, 1);
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);
  const milkItem = state.items.find((i) => i.name === 'Milk');
  assert.equal(milkItem.qty, '1.5L');
  assert.ok(mock.getMeta().searchText.includes('Milk'));
  assert.ok(mock.getMeta().summary.includes('2 to buy'));
  console.log('  ok  per-item CRDT keys, duplicate quantity merging, memory price recall, and search/summary meta');

  // 6. Updating one item only patches that item's key (safe for concurrent shoppers)
  const patchesBefore = mock.patches.length;
  await mod.updateShoppingItem(
    mock.adapter,
    state,
    milkItem.id,
    (it) => ({ ...it, checked: true }),
    '£'
  );
  const togglePatch = mock.patches[patchesBefore];
  assert.deepEqual(Object.keys(togglePatch), [mod.itemStorageKey(milkItem.id)]);

  // Mark Mystery widget as unavailable/out of stock
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);
  await mod.updateShoppingItem(
    mock.adapter,
    state,
    widgetItem.id,
    (it) => ({ ...it, unavailable: true }),
    '£'
  );
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);

  // Add an Aldi item and tick it too, then finish a Tesco-scoped trip
  await mod.addItemsToList(mock.adapter, state, lib, [{ name: 'Apples', shop: 'Aldi', price: 2.0 }], '£');
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);
  const applesItem = state.items.find((i) => i.name === 'Apples');
  await mod.updateShoppingItem(mock.adapter, state, applesItem.id, (it) => ({ ...it, checked: true }), '£');
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);

  const tripRes = await mod.finishTrip(mock.adapter, state, '£', 'Tesco');
  assert.equal(tripRes.clearedCount, 1);
  assert.equal(tripRes.trip.shop, 'Tesco');
  assert.equal(tripRes.trip.totalSpent, 1.45);
  assert.equal(tripRes.trip.items[0].name, 'Milk');

  // Verify Milk key was deleted, unavailable Mystery widget was preserved, and Aldi Apples stayed untouched
  state = mod.parseListState(await mock.adapter.getData(), lib.aisles);
  assert.equal(state.items.some((i) => i.name === 'Milk'), false);
  const stillUnavail = state.items.find((i) => i.name === 'Mystery widget');
  assert.ok(stillUnavail && stillUnavail.unavailable === true, 'unavailable items must remain on list after trip');
  assert.ok(state.items.some((i) => i.name === 'Apples' && i.checked === true));
  assert.equal(state.trips.length, 1);
  console.log('  ok  concurrent single-key toggle, shop-scoped finishTrip, and out-of-stock preservation');

  // 7. Budget maths & over-budget detection
  const stats = mod.computeBudgetStats(
    [
      { ...milkItem, checked: true, price: 30 },
      { ...widgetItem, checked: false, unavailable: false, price: 25 },
    ],
    50
  );
  assert.equal(stats.checkedTotal, 30);
  assert.equal(stats.remainingTotal, 25);
  assert.equal(stats.estimatedTotal, 55);
  assert.equal(stats.overBudget, true);
  assert.equal(stats.checkedPct, 60);
  assert.equal(stats.pendingPct, 40);
  console.log('  ok  budget totals, percentages, and over-budget detection');

  // 8. Workspace staples, shop deduplication, and autocomplete ranking
  const shopCanon1 = await mod.ensureShopKnown(taro, lib, 'Tesco');
  const shopCanon2 = await mod.ensureShopKnown(taro, lib, 'tesco');
  assert.equal(shopCanon1, 'Tesco');
  assert.equal(shopCanon2, 'Tesco');
  assert.deepEqual(lib.shops, ['Tesco']);

  const stRes = await mod.toggleStapleForItem(taro, lib, {
    name: 'Oat Milk',
    qty: '1L',
    aisleId: 'dairy',
    shop: 'Tesco',
    price: 1.9,
    note: 'barista',
  });
  assert.equal(stRes.isStaple, true);
  const suggestions = mod.getAutocompleteSuggestions('oat', lib);
  assert.equal(suggestions[0].name, 'Oat Milk');
  assert.equal(suggestions[0].source, 'staple');

  const stOff = await mod.toggleStapleForItem(taro, lib, {
    name: 'oat milk',
    qty: '1L',
    aisleId: 'dairy',
    shop: 'Tesco',
    price: 1.9,
    note: '',
  });
  assert.equal(stOff.isStaple, false);
  assert.equal(lib.staples.length, 0);
  console.log('  ok  workspace staples, shop deduplication, and autocomplete suggestions');

  console.log('All Shopping List plugin tests passed.');
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
