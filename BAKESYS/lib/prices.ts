import { getDb, newId, nowIso, today } from "./db";
import type { PurchasePrice } from "./types";

/**
 * Purchase price history. Append-only: setting a price inserts a row, so the
 * full history over time is preserved and the "current" price is simply the
 * newest row.
 */

export interface SetPriceInput {
  productId: string;
  priceCents: number;
  unit?: "stuk" | "kg";
  validFrom?: string;
  supplierId?: string | null;
  note?: string;
}

export function setPrice(input: SetPriceInput): PurchasePrice {
  if (!Number.isInteger(input.priceCents) || input.priceCents < 0) {
    throw new Error("Prijs moet een positief bedrag zijn");
  }
  const id = newId();
  getDb()
    .prepare(
      `INSERT INTO purchase_prices
         (id, product_id, supplier_id, price_cents, unit, valid_from, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.productId,
      input.supplierId ?? null,
      input.priceCents,
      input.unit ?? "stuk",
      input.validFrom || today(),
      input.note?.trim() || null,
      nowIso()
    );
  return getDb().prepare("SELECT * FROM purchase_prices WHERE id = ?").get(id) as PurchasePrice;
}

/** Newest price for a product, or null if none has ever been set. */
export function latestPrice(productId: string): PurchasePrice | null {
  return (
    (getDb()
      .prepare(
        `SELECT * FROM purchase_prices WHERE product_id = ?
         ORDER BY valid_from DESC, created_at DESC LIMIT 1`
      )
      .get(productId) as PurchasePrice) ?? null
  );
}

/** Full history, newest first. */
export function priceHistory(productId: string): PurchasePrice[] {
  return getDb()
    .prepare(
      `SELECT * FROM purchase_prices WHERE product_id = ?
       ORDER BY valid_from DESC, created_at DESC`
    )
    .all(productId) as PurchasePrice[];
}

export function deletePrice(id: string): boolean {
  return getDb().prepare("DELETE FROM purchase_prices WHERE id = ?").run(id).changes > 0;
}

/**
 * Every price ever recorded, grouped by product. One query rather than N+1, so
 * the inkoop page can render each product's history and sparkline in one pass.
 * Rows come back oldest-first, which is the order the sparkline expects.
 */
export function allHistories(): Map<string, PurchasePrice[]> {
  const rows = getDb()
    .prepare("SELECT * FROM purchase_prices ORDER BY product_id, valid_from ASC, created_at ASC")
    .all() as PurchasePrice[];
  const map = new Map<string, PurchasePrice[]>();
  for (const r of rows) {
    const list = map.get(r.product_id);
    if (list) list.push(r);
    else map.set(r.product_id, [r]);
  }
  return map;
}
