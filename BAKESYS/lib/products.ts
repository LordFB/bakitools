import { getDb, newId, nowIso } from "./db";
import { eurosToCents } from "./money";
import type { Product, ProductDoc, ProductOverview } from "./types";

/**
 * Product queries. The sale price and physical attributes live inside
 * label_specs.product_doc (labelgen's JSON), so they are extracted with SQLite's
 * json_extract rather than duplicated into columns — one source of truth.
 */

export interface ProductMeta {
  id: string;
  name: string;
  net_weight_g: number;
  shelf_life_days: number;
  date_type: "THT" | "TGT";
  price_eur: number;
}

/** Physical/label attributes needed when taking stock in. */
export function productMeta(id: string): ProductMeta | null {
  const row = getDb()
    .prepare(
      `SELECT p.id, p.name,
              COALESCE(json_extract(s.product_doc, '$.product.net_weight_g'), 0)    AS net_weight_g,
              COALESCE(json_extract(s.product_doc, '$.product.shelf_life_days'), 0) AS shelf_life_days,
              COALESCE(json_extract(s.product_doc, '$.product.date_type'), 'THT')   AS date_type,
              COALESCE(json_extract(s.product_doc, '$.product.price_eur'), 0)       AS price_eur
       FROM products p
       LEFT JOIN label_specs s ON s.product_id = p.id
       WHERE p.id = ?`
    )
    .get(id) as ProductMeta | undefined;
  if (!row) return null;
  return { ...row, date_type: row.date_type === "TGT" ? "TGT" : "THT" };
}

interface RawOverview {
  id: string;
  name: string;
  sku: string | null;
  active: number;
  updated_at: string;
  has_label: number;
  price_eur: number | null;
  net_weight_g: number | null;
  shelf_life_days: number | null;
  date_type: string | null;
  cost_cents: number | null;
  cost_unit: string | null;
  cost_valid_from: string | null;
  stock_qty: number;
  stock_value_cents: number;
}

/**
 * Every product with its sale price, newest purchase price and stock position.
 * The correlated subquery for the latest price is indexed by
 * idx_pp_product_date, so this stays cheap at bakery scale.
 */
export function listOverview(): ProductOverview[] {
  const rows = getDb()
    .prepare(
      `SELECT p.id, p.name, p.sku, p.active, p.updated_at,
              (s.product_id IS NOT NULL) AS has_label,
              json_extract(s.product_doc, '$.product.price_eur')        AS price_eur,
              json_extract(s.product_doc, '$.product.net_weight_g')     AS net_weight_g,
              json_extract(s.product_doc, '$.product.shelf_life_days')  AS shelf_life_days,
              json_extract(s.product_doc, '$.product.date_type')        AS date_type,
              pp.price_cents  AS cost_cents,
              pp.unit         AS cost_unit,
              pp.valid_from   AS cost_valid_from,
              COALESCE(st.qty, 0)   AS stock_qty,
              COALESCE(st.value, 0) AS stock_value_cents
       FROM products p
       LEFT JOIN label_specs s ON s.product_id = p.id
       LEFT JOIN purchase_prices pp ON pp.id = (
         SELECT id FROM purchase_prices
         WHERE product_id = p.id
         ORDER BY valid_from DESC, created_at DESC LIMIT 1
       )
       LEFT JOIN (
         SELECT product_id,
                SUM(qty_remaining) AS qty,
                CAST(SUM(qty_remaining * COALESCE(unit_cost_cents, 0)) AS INTEGER) AS value
         FROM stock_batches WHERE qty_remaining > 0
         GROUP BY product_id
       ) st ON st.product_id = p.id
       ORDER BY p.name COLLATE NOCASE ASC`
    )
    .all() as RawOverview[];

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    sku: r.sku,
    active: r.active,
    has_label: r.has_label ? 1 : 0,
    sale_cents: r.price_eur !== null && r.price_eur > 0 ? eurosToCents(r.price_eur) : null,
    cost_cents: r.cost_cents,
    cost_unit: r.cost_unit === "kg" ? "kg" : r.cost_unit === "stuk" ? "stuk" : null,
    cost_valid_from: r.cost_valid_from,
    net_weight_g: r.net_weight_g,
    shelf_life_days: r.shelf_life_days,
    date_type: r.date_type === "TGT" ? "TGT" : r.date_type === "THT" ? "THT" : null,
    stock_qty: r.stock_qty,
    stock_value_cents: r.stock_value_cents,
    updated_at: r.updated_at,
  }));
}

export function getProduct(id: string): Product | null {
  return (getDb().prepare("SELECT * FROM products WHERE id = ?").get(id) as Product) ?? null;
}

/**
 * Create a product with only the BAKESYS-owned fields. No label_specs row is
 * written: weight, shelf life and sale price live in labelgen's document and
 * are filled in there. Every query LEFT JOINs label_specs, so a product
 * without a label is a normal state — it simply shows "—" for those columns
 * until an etiket is made.
 */
export function createProduct(input: { name: string; sku?: string | null }): Product {
  const name = input.name?.trim();
  if (!name) throw new Error("Naam is verplicht");

  const id = newId();
  const ts = nowIso();
  try {
    getDb()
      .prepare(
        `INSERT INTO products (id, name, sku, active, created_at, updated_at)
         VALUES (?, ?, ?, 1, ?, ?)`
      )
      .run(id, name, input.sku?.trim() || null, ts, ts);
  } catch (err) {
    // idx_products_sku is unique over non-empty SKUs.
    if (err instanceof Error && /UNIQUE/i.test(err.message)) {
      throw new Error(`SKU "${input.sku}" is al in gebruik`);
    }
    throw err;
  }
  return getProduct(id)!;
}

/**
 * Delete a product. label_specs, prices, batches and movements cascade, so
 * this also discards its label and stock history.
 */
export function deleteProduct(id: string): boolean {
  return getDb().prepare("DELETE FROM products WHERE id = ?").run(id).changes > 0;
}

/** Update BAKESYS-owned product fields. Label content is edited in labelgen. */
export function updateProduct(
  id: string,
  patch: { name?: string; sku?: string | null; active?: boolean }
): Product | null {
  const cur = getProduct(id);
  if (!cur) return null;
  getDb()
    .prepare("UPDATE products SET name = ?, sku = ?, active = ?, updated_at = ? WHERE id = ?")
    .run(
      patch.name?.trim() || cur.name,
      patch.sku === undefined ? cur.sku : patch.sku?.trim() || null,
      patch.active === undefined ? cur.active : patch.active ? 1 : 0,
      nowIso(),
      id
    );
  return getProduct(id);
}

/**
 * Price per kg derived from the unit price and net weight — the same rule the
 * labelgen editor now applies, kept here so BAKESYS-written docs stay consistent.
 */
export function derivePricePerKg(doc: ProductDoc): number {
  const p = doc.product;
  if (!(p.price_eur > 0) || !(p.net_weight_g > 0)) return p.price_per_kg_eur;
  return Math.round((p.price_eur / (p.net_weight_g / 1000)) * 100) / 100;
}
