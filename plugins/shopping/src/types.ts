export interface AisleDef {
  id: string;
  name: string;
  order: number;
  builtIn?: boolean;
}

export interface ShoppingItem {
  id: string;
  name: string;
  qty: string;
  aisleId: string;
  shop: string;
  price: number | null;
  note: string;
  checked: boolean;
  unavailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StapleItem {
  id: string;
  name: string;
  qty: string;
  aisleId: string;
  shop: string;
  price: number | null;
  note: string;
}

export interface BundleEntry {
  name: string;
  qty: string;
  aisleId: string;
  shop: string;
  price: number | null;
  note: string;
}

export interface ShoppingBundle {
  id: string;
  name: string;
  items: BundleEntry[];
}

export interface LearnedItem {
  name: string;
  aisleId: string;
  lastPrice: number | null;
  lastQty: string;
  lastShop: string;
  buyCount: number;
  updatedAt: string;
}

export interface TripItemSnapshot {
  name: string;
  qty: string;
  aisleId: string;
  shop: string;
  price: number | null;
  note: string;
}

export interface TripRecord {
  id: string;
  finishedAt: string;
  shop: string;
  itemCount: number;
  totalSpent: number | null;
  items: TripItemSnapshot[];
}

export interface ListMeta {
  budget: number | null;
  defaultShop: string;
}

export interface ListState {
  items: ShoppingItem[];
  trips: TripRecord[];
  meta: ListMeta;
}

export interface WorkspaceLibrary {
  aisles: AisleDef[];
  shops: string[];
  staples: StapleItem[];
  bundles: ShoppingBundle[];
  memory: Record<string, LearnedItem>;
}

export interface ParsedQuickAdd {
  name: string;
  qty: string;
  shop: string;
  price: number | null;
  note: string;
}

export interface BudgetStats {
  checkedCount: number;
  remainingCount: number;
  unavailableCount: number;
  totalCount: number;
  checkedTotal: number;
  remainingTotal: number;
  estimatedTotal: number;
  pricedCount: number;
  budget: number | null;
  overBudget: boolean;
  checkedPct: number;
  pendingPct: number;
}
