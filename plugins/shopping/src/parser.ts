import type { BudgetStats, ParsedQuickAdd, ShoppingItem } from './types';

const UNIT_PATTERN =
  '(?:kg|g|gr|grams?|mg|l|lt|ltr|litres?|liters?|ml|cl|oz|lb|lbs|pt|pints?|gal|packs?|pkts?|packets?|bags?|boxes?|box|tins?|cans?|jars?|bottles?|btls?|cartons?|tubs?|trays?|bunches?|loaves?|loaf|slices?|rolls?|pcs?|pieces?|punnet|punnets|pots?|sachets?|bars?|dozen|doz)';

const LEADING_QTY_RE = new RegExp(
  `^(?:x\\s*(\\d+(?:\\.\\d+)?)\\s+|(\\d+(?:\\.\\d+)?)\\s*x\\s+|(\\d+(?:\\.\\d+)?|\\d+\\/\\d+)\\s*(${UNIT_PATTERN})\\b\\s*(?:of\\s+)?|(\\d+(?:\\.\\d+)?)\\s+)(.+)$`,
  'i'
);

const TRAILING_QTY_RE = new RegExp(
  `^(.+?)\\s+(?:x\\s*(\\d+(?:\\.\\d+)?)|(\\d+(?:\\.\\d+)?)\\s*x|(\\d+(?:\\.\\d+)?|\\d+\\/\\d+)\\s*(${UNIT_PATTERN}))$`,
  'i'
);

const UNIT_NORMALISE: Record<string, string> = {
  kg: 'kg',
  g: 'g',
  gr: 'g',
  gram: 'g',
  grams: 'g',
  mg: 'mg',
  l: 'L',
  lt: 'L',
  ltr: 'L',
  litre: 'L',
  litres: 'L',
  liter: 'L',
  liters: 'L',
  ml: 'ml',
  cl: 'cl',
  oz: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pt: 'pt',
  pint: 'pt',
  pints: 'pt',
  gal: 'gal',
  pkt: 'pkt',
  pkts: 'pkt',
  btl: 'bottle',
  btls: 'bottle',
  pc: 'pcs',
  pcs: 'pcs',
  doz: 'dozen',
};

export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseNumberFraction(raw: string): number | null {
  const s = raw.trim();
  if (/^\d+\/\d+$/.test(s)) {
    const [a, b] = s.split('/').map(Number);
    if (b > 0) return a / b;
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function formatQtyNum(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function normaliseUnit(raw: string): string {
  const low = raw.trim().toLowerCase();
  return UNIT_NORMALISE[low] || low;
}

function formatQtyToken(numRaw: string, unitRaw?: string): string {
  const cleanNum = numRaw.trim();
  if (!unitRaw) return cleanNum;
  const unit = normaliseUnit(unitRaw);
  const compact = unit === 'kg' || unit === 'g' || unit === 'mg' || unit === 'L' || unit === 'ml' || unit === 'cl' || unit === 'oz' || unit === 'lb';
  return compact ? `${cleanNum}${unit}` : `${cleanNum} ${unit}`;
}

/**
 * Parses a natural-language quick-add string such as:
 *   "2L semi-skimmed milk (green carton) £1.45 @Tesco"
 *   "x3 avocados @Aldi"
 *   "500g chicken breast $4.50"
 *   "Sourdough loaf // sliced @Bakery"
 */
export function parseQuickAddInput(rawInput: string, currencySymbol = '£'): ParsedQuickAdd {
  let working = String(rawInput || '').trim();
  if (!working) {
    return { name: '', qty: '', shop: '', price: null, note: '' };
  }

  let note = '';
  let shop = '';
  let price: number | null = null;
  let qty = '';

  // 1. Optional note after "//"
  const slashIdx = working.indexOf('//');
  if (slashIdx > 0) {
    note = working.slice(slashIdx + 2).trim().slice(0, 140);
    working = working.slice(0, slashIdx).trim();
  }

  // 2. Optional parenthesised note "(green carton)"
  const parenMatch = /\(([^()]{1,120})\)/.exec(working);
  if (parenMatch) {
    const extracted = parenMatch[1].trim();
    note = note ? `${extracted}; ${note}` : extracted;
    working = `${working.slice(0, parenMatch.index)} ${working.slice(parenMatch.index + parenMatch[0].length)}`.trim();
  }

  // 3. Optional @shop tag: @"Marks & Spencer" or @Tesco or @M&S
  const quotedShopRe = /(?:^|\s)@"([^"]{1,36})"(?=\s|$)/;
  const qShopMatch = quotedShopRe.exec(working);
  if (qShopMatch) {
    shop = qShopMatch[1].trim();
    working = `${working.slice(0, qShopMatch.index)} ${working.slice(qShopMatch.index + qShopMatch[0].length)}`.trim();
  } else {
    const bareShopRe = /(?:^|\s)@([A-Za-z0-9][A-Za-z0-9&'.-]{0,31})(?=\s|$)/;
    const bShopMatch = bareShopRe.exec(working);
    if (bShopMatch) {
      shop = bShopMatch[1].trim();
      working = `${working.slice(0, bShopMatch.index)} ${working.slice(bShopMatch.index + bShopMatch[0].length)}`.trim();
    }
  }

  // 4. Optional price: £1.45, $4.50, €2, A$3.50, or configured currency symbol
  const symbols = Array.from(new Set(['£', '$', '€', '¥', '₹', 'A$', 'C$', 'NZ$', currencySymbol.trim()].filter(Boolean)))
    .sort((a, b) => b.length - a.length)
    .map(escapeRegExp)
    .join('|');

  const prefixPriceRe = new RegExp(`(?:^|\\s)(?:${symbols})\\s*(\\d+(?:\\.\\d{1,2})?)(?=\\s|$)`, 'i');
  const suffixPriceRe = new RegExp(`(?:^|\\s)(\\d+(?:\\.\\d{1,2})?)\\s*(?:${symbols})(?=\\s|$)`, 'i');

  const prePrice = prefixPriceRe.exec(working);
  if (prePrice) {
    const n = Number(prePrice[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 99999) {
      price = Math.round(n * 100) / 100;
      working = `${working.slice(0, prePrice.index)} ${working.slice(prePrice.index + prePrice[0].length)}`.trim();
    }
  } else {
    const sufPrice = suffixPriceRe.exec(working);
    if (sufPrice) {
      const n = Number(sufPrice[1]);
      if (Number.isFinite(n) && n >= 0 && n <= 99999) {
        price = Math.round(n * 100) / 100;
        working = `${working.slice(0, sufPrice.index)} ${working.slice(sufPrice.index + sufPrice[0].length)}`.trim();
      }
    }
  }

  working = working.replace(/\s+/g, ' ').trim();

  // 5. Optional leading or trailing quantity + unit
  const lead = LEADING_QTY_RE.exec(working);
  if (lead) {
    const countA = lead[1] || lead[2] || lead[5];
    const unitNum = lead[3];
    const unit = lead[4];
    const rest = (lead[6] || '').trim();
    if (rest) {
      qty = unitNum && unit ? formatQtyToken(unitNum, unit) : formatQtyToken(countA);
      working = rest;
    }
  } else {
    const trail = TRAILING_QTY_RE.exec(working);
    if (trail) {
      const rest = (trail[1] || '').trim();
      const countB = trail[2] || trail[3];
      const unitNum = trail[4];
      const unit = trail[5];
      if (rest) {
        qty = unitNum && unit ? formatQtyToken(unitNum, unit) : formatQtyToken(countB);
        working = rest;
      }
    }
  }

  const name = working.replace(/\s+/g, ' ').trim().slice(0, 120);
  return {
    name,
    qty: qty.slice(0, 24),
    shop: shop.slice(0, 36),
    price,
    note: note.slice(0, 140),
  };
}

interface ParsedQtyParts {
  value: number;
  unit: string;
}

function splitQty(raw: string): ParsedQtyParts | null {
  const s = String(raw || '').trim();
  if (!s) return { value: 1, unit: '' };
  const m = /^(\d+(?:\.\d+)?|\d+\/\d+)\s*([a-zA-Z]*)$/.exec(s);
  if (!m) return null;
  const val = parseNumberFraction(m[1]);
  if (val === null) return null;
  return { value: val, unit: m[2] ? normaliseUnit(m[2]) : '' };
}

/**
 * Merges two quantity strings cleanly when adding an item that is already on the list.
 * Examples:
 *   "" + "" -> "2"
 *   "2" + "1" -> "3"
 *   "500g" + "250g" -> "750g"
 *   "500g" + "1kg" -> "1.5kg"
 *   "500ml" + "1L" -> "1.5L"
 */
export function mergeQuantities(existingQty: string, addedQty: string): string {
  const a = splitQty(existingQty);
  const b = splitQty(addedQty);
  if (!a || !b) {
    const left = existingQty.trim() || '1';
    const right = addedQty.trim() || '1';
    return `${left} + ${right}`.slice(0, 24);
  }

  // Same unit (including unitless counts)
  if (a.unit === b.unit) {
    const sum = a.value + b.value;
    if (!a.unit) return formatQtyNum(sum);
    if (a.unit === 'g' && sum >= 1000) return `${formatQtyNum(sum / 1000)}kg`;
    if (a.unit === 'ml' && sum >= 1000) return `${formatQtyNum(sum / 1000)}L`;
    return formatQtyToken(formatQtyNum(sum), a.unit);
  }

  // Weight conversion g <-> kg
  if ((a.unit === 'g' && b.unit === 'kg') || (a.unit === 'kg' && b.unit === 'g')) {
    const grams = (a.unit === 'kg' ? a.value * 1000 : a.value) + (b.unit === 'kg' ? b.value * 1000 : b.value);
    return grams >= 1000 ? `${formatQtyNum(grams / 1000)}kg` : `${formatQtyNum(grams)}g`;
  }

  // Volume conversion ml <-> L
  if ((a.unit === 'ml' && b.unit === 'L') || (a.unit === 'L' && b.unit === 'ml')) {
    const ml = (a.unit === 'L' ? a.value * 1000 : a.value) + (b.unit === 'L' ? b.value * 1000 : b.value);
    return ml >= 1000 ? `${formatQtyNum(ml / 1000)}L` : `${formatQtyNum(ml)}ml`;
  }

  const left = existingQty.trim() || '1';
  const right = addedQty.trim() || '1';
  return `${left} + ${right}`.slice(0, 24);
}

export function resolveCurrencySymbol(wsConfig: Record<string, unknown>): string {
  const custom = typeof wsConfig.currency_custom === 'string' ? wsConfig.currency_custom.trim().slice(0, 6) : '';
  if (custom) return custom;
  const preset = typeof wsConfig.currency === 'string' ? wsConfig.currency : '£';
  return preset || '£';
}

export function formatMoney(amount: number, currencySymbol = '£'): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const noDecimals = currencySymbol.trim() === '¥';
  const formatted = noDecimals ? Math.round(safe).toLocaleString() : safe.toFixed(2);
  return `${currencySymbol}${formatted}`;
}

export function computeBudgetStats(items: readonly ShoppingItem[], budget: number | null): BudgetStats {
  let checkedCount = 0;
  let remainingCount = 0;
  let unavailableCount = 0;
  let checkedTotal = 0;
  let remainingTotal = 0;
  let pricedCount = 0;

  for (const item of items) {
    if (item.checked) {
      checkedCount += 1;
      if (item.price !== null) {
        checkedTotal += item.price;
        pricedCount += 1;
      }
    } else if (item.unavailable) {
      unavailableCount += 1;
      if (item.price !== null) {
        remainingTotal += item.price;
        pricedCount += 1;
      }
    } else {
      remainingCount += 1;
      if (item.price !== null) {
        remainingTotal += item.price;
        pricedCount += 1;
      }
    }
  }

  checkedTotal = Math.round(checkedTotal * 100) / 100;
  remainingTotal = Math.round(remainingTotal * 100) / 100;
  const estimatedTotal = Math.round((checkedTotal + remainingTotal) * 100) / 100;
  const validBudget = budget !== null && Number.isFinite(budget) && budget > 0 ? budget : null;
  const overBudget = validBudget !== null && estimatedTotal > validBudget;

  let checkedPct = 0;
  let pendingPct = 0;
  if (validBudget !== null) {
    checkedPct = Math.min(100, Math.round((checkedTotal / validBudget) * 100));
    pendingPct = Math.min(100 - checkedPct, Math.round((remainingTotal / validBudget) * 100));
  }

  return {
    checkedCount,
    remainingCount,
    unavailableCount,
    totalCount: items.length,
    checkedTotal,
    remainingTotal,
    estimatedTotal,
    pricedCount,
    budget: validBudget,
    overBudget,
    checkedPct,
    pendingPct,
  };
}

export function buildSearchText(items: readonly ShoppingItem[]): string {
  const parts: string[] = [];
  for (const item of items) {
    parts.push(item.name);
    if (item.shop) parts.push(item.shop);
    if (item.note) parts.push(item.note);
  }
  return parts.join(' ').slice(0, 40_000);
}

export function buildSummary(items: readonly ShoppingItem[], budget: number | null, currencySymbol = '£'): string {
  const stats = computeBudgetStats(items, budget);
  const left = stats.remainingCount + stats.unavailableCount;
  if (stats.totalCount === 0) {
    return 'Empty shopping list';
  }
  const bits: string[] = [];
  if (left === 0) {
    bits.push(`All ${stats.checkedCount} item${stats.checkedCount === 1 ? '' : 's'} in trolley`);
  } else {
    bits.push(`${left} to buy`);
    if (stats.checkedCount > 0) bits.push(`${stats.checkedCount} in trolley`);
  }
  if (stats.pricedCount > 0) {
    bits.push(formatMoney(stats.estimatedTotal, currencySymbol));
  }
  return bits.join(' · ').slice(0, 240);
}
