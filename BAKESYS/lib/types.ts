/**
 * Labelgen's product document, mirrored from labelgen/web/lib/types.ts.
 * BAKESYS stores this verbatim in label_specs.product_doc and only reads a few
 * fields from it (price, weight, shelf life). If labelgen's schema changes,
 * this mirror must follow.
 */
export interface Ingredient {
  name: string;
  allergen: string;
}

export interface Operator {
  name: string;
  street: string;
  postal_code: string;
  city: string;
  phone: string;
}

export interface Nutrition {
  energy_kcal: number;
  fat_g: number;
  satfat_g: number;
  carbs_g: number;
  sugars_g: number;
  protein_g: number;
  salt_g: number;
}

export interface ProductDoc {
  product: {
    name: string;
    description: string;
    category: string;
    net_weight_g: number;
    count: number;
    price_eur: number;
    price_per_kg_eur: number;
    barcode: string;
    lot: string;
    produced_on: string;
    shelf_life_days: number;
    date_type: "THT" | "TGT";
    storage: string;
  };
  ingredients: Ingredient[];
  allergens_may_contain: string[];
  operator: Operator;
  origin: string;
  nutrition: Nutrition | null;
}

/** A labelgen catalog entry, as labelgen's API still sees it. */
export interface CatalogEntry {
  id: string;
  name: string;
  product: ProductDoc;
  templateId: string;
  model: string;
  lengthMm: number;
  font: string;
  createdAt: string;
  updatedAt: string;
}

// --- BAKESYS-native rows ---

export interface Product {
  id: string;
  name: string;
  sku: string | null;
  active: number;
  created_at: string;
  updated_at: string;
}

export interface PurchasePrice {
  id: string;
  product_id: string;
  supplier_id: string | null;
  price_cents: number;
  unit: "stuk" | "kg";
  valid_from: string;
  note: string | null;
  created_at: string;
}

export interface StockBatch {
  id: string;
  product_id: string;
  lot: string | null;
  qty_initial: number;
  qty_remaining: number;
  produced_on: string | null;
  best_before: string;
  date_type: "THT" | "TGT";
  unit_cost_cents: number | null;
  created_at: string;
}

export type MovementKind = "intake" | "sale" | "waste" | "adjustment";

export interface StockMovement {
  id: string;
  batch_id: string;
  kind: MovementKind;
  qty: number;
  reason: string | null;
  occurred_at: string;
  created_at: string;
}

/** Waste reasons offered in the UI. */
export const WASTE_REASONS = ["verlopen", "beschadigd", "onverkocht", "overig"] as const;

/** A product joined with its label spec and derived commercial figures. */
export interface ProductOverview {
  id: string;
  name: string;
  sku: string | null;
  active: number;
  /** Sale price from the label spec, in cents. */
  sale_cents: number | null;
  /** Newest purchase price, in cents. */
  cost_cents: number | null;
  cost_unit: "stuk" | "kg" | null;
  cost_valid_from: string | null;
  net_weight_g: number | null;
  shelf_life_days: number | null;
  date_type: "THT" | "TGT" | null;
  /** Sum of qty_remaining across all batches. */
  stock_qty: number;
  /** Stock valued at each batch's snapshot cost, in cents. */
  stock_value_cents: number;
  has_label: number;
  updated_at: string;
}

export interface BatchOverview extends StockBatch {
  product_name: string;
  /** 'expired' | 'soon' (<= 2 days) | 'ok' */
  status: "expired" | "soon" | "ok";
  days_left: number;
}

// --- Belegde broodjes ---
// Ingredients are stock that is bought; recipes are made on request. Cost is
// per purchase, never per gram, so nothing here derives a unit rate.

/**
 * A stock ingredient. Named StockIngredient because `Ingredient` above is
 * labelgen's label-declaration type — a different thing entirely.
 */
export interface StockIngredient {
  id: string;
  name: string;
  unit_label: string;
  supplier_id: string | null;
  active: number;
  created_at: string;
  updated_at: string;
}

export type LotState = "open" | "used" | "wasted";

export interface IngredientLot {
  id: string;
  ingredient_id: string;
  /** The whole purchase, in cents. Not a rate. */
  cost_cents: number;
  qty: number;
  received_on: string;
  best_before: string;
  opened_on: string | null;
  state: LotState;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface LotOverview extends IngredientLot {
  ingredient_name: string;
  unit_label: string;
  /** Same semantics as BatchOverview: 'expired' | 'soon' (<= 2 days) | 'ok'. */
  status: "expired" | "soon" | "ok";
  days_left: number;
}

export interface Recipe {
  id: string;
  name: string;
  description: string | null;
  sale_cents: number;
  active: number;
  created_at: string;
  updated_at: string;
}

/** A recipe with its composition resolved. */
export interface RecipeOverview extends Recipe {
  ingredients: { id: string; name: string; unit_label: string }[];
  /** Ingredients with no usable lot in stock right now. */
  missing: string[];
  /** Units sold over the reporting window, when one was given. */
  sold_qty: number;
  revenue_cents: number;
}

export interface SandwichSale {
  id: string;
  recipe_id: string;
  qty: number;
  /** Snapshot of the price at time of sale. */
  sale_cents: number;
  note: string | null;
  occurred_at: string;
  created_at: string;
}

/** Earned minus spent over a date range — the single success number. */
export interface BroodjesResult {
  from: string;
  to: string;
  /** Sandwich revenue in the window. */
  earned_cents: number;
  /** Ingredient purchases in the window (cash basis, by received_on). */
  spent_cents: number;
  /** earned - spent. */
  net_cents: number;
  sold_qty: number;
  /** Cost of lots binned in the window — a diagnostic, already inside spent. */
  wasted_cents: number;
  wasted_lots: number;
}

/** Waste reasons offered in the UI, mirroring WASTE_REASONS for lots. */
export const LOT_STATES = ["open", "used", "wasted"] as const;
