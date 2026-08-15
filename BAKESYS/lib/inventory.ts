import { getDb, newId, nowIso, today, tx } from "./db";
import { addDaysIso, daysUntil, unitCostCents } from "./money";
import { latestPrice } from "./prices";
import { productMeta } from "./products";
import type { BatchOverview, MovementKind, StockBatch, StockMovement } from "./types";

/**
 * All quantity mutations funnel through applyMovement so the append-only ledger
 * and stock_batches.qty_remaining can never disagree — both are written in one
 * transaction.
 */

export interface IntakeInput {
  productId: string;
  qty: number;
  lot?: string;
  producedOn?: string;
  bestBefore?: string;
  unitCostCents?: number;
}

/** Create a batch and record its opening 'intake' movement. */
export function createBatch(input: IntakeInput): StockBatch {
  if (!(input.qty > 0)) throw new Error("Aantal moet groter dan 0 zijn");

  const meta = productMeta(input.productId);
  if (!meta) throw new Error("Product niet gevonden");

  const producedOn = input.producedOn || today();

  // Fall back to the label's shelf life when no explicit date is given.
  const bestBefore =
    input.bestBefore ||
    (meta.shelf_life_days > 0 ? addDaysIso(producedOn, meta.shelf_life_days) : "");
  if (!bestBefore) {
    throw new Error("Geen THT/TGT-datum: vul er een in of zet de houdbaarheid in het etiket");
  }

  // Snapshot the cost at intake so later price changes don't rewrite history.
  let cost = input.unitCostCents ?? null;
  if (cost === null) {
    const p = latestPrice(input.productId);
    if (p) cost = unitCostCents(p.price_cents, p.unit, meta.net_weight_g);
  }

  const id = newId();
  const ts = nowIso();

  tx((db) => {
    db.prepare(
      `INSERT INTO stock_batches
         (id, product_id, lot, qty_initial, qty_remaining, produced_on, best_before, date_type, unit_cost_cents, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      input.productId,
      input.lot?.trim() || null,
      input.qty,
      input.qty,
      producedOn,
      bestBefore,
      meta.date_type,
      cost,
      ts
    );

    db.prepare(
      `INSERT INTO stock_movements (id, batch_id, kind, qty, reason, occurred_at, created_at)
       VALUES (?, ?, 'intake', ?, NULL, ?, ?)`
    ).run(newId(), id, input.qty, ts, ts);
  });

  return getBatch(id)!;
}

/**
 * Record a movement and keep qty_remaining in step.
 * qty is always given as a positive amount; 'sale' and 'waste' subtract,
 * 'intake' adds, and 'adjustment' may do either (pass a signed qty).
 */
export function applyMovement(
  batchId: string,
  kind: MovementKind,
  qty: number,
  reason?: string
): StockBatch {
  if (!Number.isFinite(qty) || qty === 0) throw new Error("Aantal moet een getal zijn");

  const delta =
    kind === "intake" ? Math.abs(qty) : kind === "adjustment" ? qty : -Math.abs(qty);

  return tx((db) => {
    const batch = db.prepare("SELECT * FROM stock_batches WHERE id = ?").get(batchId) as
      | StockBatch
      | undefined;
    if (!batch) throw new Error("Partij niet gevonden");

    const next = batch.qty_remaining + delta;
    if (next < 0) {
      throw new Error(
        `Niet genoeg voorraad: nog ${batch.qty_remaining} beschikbaar, ${Math.abs(delta)} gevraagd`
      );
    }

    const ts = nowIso();
    db.prepare(
      `INSERT INTO stock_movements (id, batch_id, kind, qty, reason, occurred_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(newId(), batchId, kind, delta, reason?.trim() || null, ts, ts);

    db.prepare("UPDATE stock_batches SET qty_remaining = ? WHERE id = ?").run(next, batchId);

    return { ...batch, qty_remaining: next };
  });
}

export function getBatch(id: string): StockBatch | null {
  return (getDb().prepare("SELECT * FROM stock_batches WHERE id = ?").get(id) as StockBatch) ?? null;
}

function decorate(b: StockBatch & { product_name: string }): BatchOverview {
  const days = daysUntil(b.best_before);
  return {
    ...b,
    days_left: days,
    status: days < 0 ? "expired" : days <= 2 ? "soon" : "ok",
  };
}

/** Batches with stock left, soonest expiry first. */
export function listBatches(opts?: { includeEmpty?: boolean; productId?: string }): BatchOverview[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (!opts?.includeEmpty) where.push("b.qty_remaining > 0");
  if (opts?.productId) {
    where.push("b.product_id = ?");
    args.push(opts.productId);
  }
  const rows = getDb()
    .prepare(
      `SELECT b.*, p.name AS product_name
       FROM stock_batches b
       JOIN products p ON p.id = b.product_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY b.best_before ASC, p.name ASC`
    )
    .all(...args) as (StockBatch & { product_name: string })[];
  return rows.map(decorate);
}

export function listMovements(batchId: string): StockMovement[] {
  return getDb()
    .prepare("SELECT * FROM stock_movements WHERE batch_id = ? ORDER BY occurred_at DESC")
    .all(batchId) as StockMovement[];
}

export interface WasteRow {
  product_id: string;
  product_name: string;
  reason: string;
  qty: number;
  cost_cents: number;
}

/** Waste grouped by product and reason over a date range (ISO dates, inclusive). */
export function wasteReport(fromIso: string, toIso: string): WasteRow[] {
  return getDb()
    .prepare(
      `SELECT p.id AS product_id,
              p.name AS product_name,
              COALESCE(m.reason, 'overig') AS reason,
              SUM(ABS(m.qty)) AS qty,
              CAST(COALESCE(SUM(ABS(m.qty) * COALESCE(b.unit_cost_cents, 0)), 0) AS INTEGER) AS cost_cents
       FROM stock_movements m
       JOIN stock_batches b ON b.id = m.batch_id
       JOIN products p      ON p.id = b.product_id
       WHERE m.kind = 'waste' AND date(m.occurred_at) BETWEEN date(?) AND date(?)
       GROUP BY p.id, reason
       ORDER BY cost_cents DESC`
    )
    .all(fromIso, toIso) as WasteRow[];
}

export interface DashboardStats {
  products: number;
  stock_qty: number;
  stock_value_cents: number;
  expiring_soon: number;
  expired: number;
  waste_week_cents: number;
}

export function dashboardStats(): DashboardStats {
  const db = getDb();
  const t = today();
  const weekAgo = addDaysIso(t, -7);
  const soonCutoff = addDaysIso(t, 2);

  const products = (db.prepare("SELECT COUNT(*) AS n FROM products WHERE active = 1").get() as { n: number }).n;

  const stock = db
    .prepare(
      `SELECT COALESCE(SUM(qty_remaining), 0) AS qty,
              CAST(COALESCE(SUM(qty_remaining * COALESCE(unit_cost_cents, 0)), 0) AS INTEGER) AS value
       FROM stock_batches WHERE qty_remaining > 0`
    )
    .get() as { qty: number; value: number };

  const soon = (
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM stock_batches
         WHERE qty_remaining > 0 AND date(best_before) >= date(?) AND date(best_before) <= date(?)`
      )
      .get(t, soonCutoff) as { n: number }
  ).n;

  const expired = (
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM stock_batches WHERE qty_remaining > 0 AND date(best_before) < date(?)"
      )
      .get(t) as { n: number }
  ).n;

  const waste = (
    db
      .prepare(
        `SELECT CAST(COALESCE(SUM(ABS(m.qty) * COALESCE(b.unit_cost_cents, 0)), 0) AS INTEGER) AS c
         FROM stock_movements m
         JOIN stock_batches b ON b.id = m.batch_id
         WHERE m.kind = 'waste' AND date(m.occurred_at) >= date(?)`
      )
      .get(weekAgo) as { c: number }
  ).c;

  return {
    products,
    stock_qty: stock.qty,
    stock_value_cents: stock.value,
    expiring_soon: soon,
    expired,
    waste_week_cents: waste,
  };
}
