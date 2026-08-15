import { getDb, newId, nowIso, today } from "./db";
import { daysUntil } from "./money";
import type { IngredientLot, LotOverview, LotState, StockIngredient } from "./types";

/**
 * Ingredient stock for belegde broodjes.
 *
 * A lot is one purchase: its cost_cents is the whole thing, fixed at buy time.
 * Nothing here derives a per-unit rate — half a jar thrown away cost the same
 * as a full one, and pretending otherwise would hide exactly the loss the
 * report is meant to surface.
 *
 * Lots are never deleted on use; they resolve to 'used' or 'wasted' so the
 * spend stays on the books.
 */

export function listIngredients(opts?: { includeInactive?: boolean }): StockIngredient[] {
  return getDb()
    .prepare(
      `SELECT * FROM ingredients
       ${opts?.includeInactive ? "" : "WHERE active = 1"}
       ORDER BY name COLLATE NOCASE ASC`
    )
    .all() as StockIngredient[];
}

export function getIngredient(id: string): StockIngredient | null {
  return (
    (getDb().prepare("SELECT * FROM ingredients WHERE id = ?").get(id) as StockIngredient) ?? null
  );
}

export interface IngredientInput {
  name: string;
  unitLabel?: string;
  supplierId?: string | null;
}

export function createIngredient(input: IngredientInput): StockIngredient {
  const name = input.name?.trim();
  if (!name) throw new Error("Naam is verplicht");

  const id = newId();
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO ingredients (id, name, unit_label, supplier_id, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    )
    .run(id, name, input.unitLabel?.trim() || "stuk", input.supplierId ?? null, ts, ts);
  return getIngredient(id)!;
}

export function updateIngredient(
  id: string,
  patch: { name?: string; unitLabel?: string; supplierId?: string | null; active?: boolean }
): StockIngredient | null {
  const cur = getIngredient(id);
  if (!cur) return null;
  getDb()
    .prepare(
      `UPDATE ingredients
       SET name = ?, unit_label = ?, supplier_id = ?, active = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      patch.name?.trim() || cur.name,
      patch.unitLabel?.trim() || cur.unit_label,
      patch.supplierId === undefined ? cur.supplier_id : patch.supplierId,
      patch.active === undefined ? cur.active : patch.active ? 1 : 0,
      nowIso(),
      id
    );
  return getIngredient(id);
}

/** Deleting an ingredient cascades its lots and recipe links. */
export function deleteIngredient(id: string): boolean {
  return getDb().prepare("DELETE FROM ingredients WHERE id = ?").run(id).changes > 0;
}

// --- Lots ---

export interface LotInput {
  ingredientId: string;
  costCents: number;
  qty?: number;
  receivedOn?: string;
  bestBefore: string;
  note?: string;
}

/** Record a purchase. This is the moment the money is spent. */
export function createLot(input: LotInput): IngredientLot {
  if (!Number.isInteger(input.costCents) || input.costCents < 0) {
    throw new Error("Prijs moet een positief bedrag zijn");
  }
  if (!input.bestBefore) throw new Error("THT-datum is verplicht");
  if (!getIngredient(input.ingredientId)) throw new Error("Ingrediënt niet gevonden");

  const id = newId();
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO ingredient_lots
         (id, ingredient_id, cost_cents, qty, received_on, best_before, opened_on, state, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, 'open', ?, ?, ?)`
    )
    .run(
      id,
      input.ingredientId,
      input.costCents,
      input.qty && input.qty > 0 ? input.qty : 1,
      input.receivedOn || today(),
      input.bestBefore,
      input.note?.trim() || null,
      ts,
      ts
    );
  return getLot(id)!;
}

export function getLot(id: string): IngredientLot | null {
  return (
    (getDb().prepare("SELECT * FROM ingredient_lots WHERE id = ?").get(id) as IngredientLot) ?? null
  );
}

/**
 * Mark the jar opened. Kept separate from state because an open jar is still
 * usable — this only records when its clock started.
 */
export function openLot(id: string, on?: string): IngredientLot | null {
  const lot = getLot(id);
  if (!lot) return null;
  if (lot.opened_on) return lot;
  getDb()
    .prepare("UPDATE ingredient_lots SET opened_on = ?, updated_at = ? WHERE id = ?")
    .run(on || today(), nowIso(), id);
  return getLot(id);
}

/** Resolve a lot: finished normally, binned, or back to open. */
export function setLotState(id: string, state: LotState, note?: string): IngredientLot | null {
  const lot = getLot(id);
  if (!lot) return null;
  getDb()
    .prepare(
      `UPDATE ingredient_lots
       SET state = ?, note = COALESCE(?, note), updated_at = ?
       WHERE id = ?`
    )
    .run(state, note?.trim() || null, nowIso(), id);
  return getLot(id);
}

export function deleteLot(id: string): boolean {
  return getDb().prepare("DELETE FROM ingredient_lots WHERE id = ?").run(id).changes > 0;
}

function decorate(row: IngredientLot & { ingredient_name: string; unit_label: string }): LotOverview {
  const days = daysUntil(row.best_before);
  return {
    ...row,
    days_left: days,
    status: days < 0 ? "expired" : days <= 2 ? "soon" : "ok",
  };
}

/**
 * Lots with their ingredient, soonest expiry first. Only 'open' lots by
 * default — resolved ones stay in the database for the spend report but are
 * not stock any more.
 */
export function listLots(opts?: {
  includeResolved?: boolean;
  ingredientId?: string;
}): LotOverview[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (!opts?.includeResolved) where.push("l.state = 'open'");
  if (opts?.ingredientId) {
    where.push("l.ingredient_id = ?");
    args.push(opts.ingredientId);
  }
  const rows = getDb()
    .prepare(
      `SELECT l.*, i.name AS ingredient_name, i.unit_label
       FROM ingredient_lots l
       JOIN ingredients i ON i.id = l.ingredient_id
       ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
       ORDER BY l.best_before ASC, i.name COLLATE NOCASE ASC`
    )
    .all(...args) as (IngredientLot & { ingredient_name: string; unit_label: string })[];
  return rows.map(decorate);
}

/** Ingredient ids with at least one open lot — what can actually be made today. */
export function inStockIngredientIds(): Set<string> {
  const rows = getDb()
    .prepare("SELECT DISTINCT ingredient_id AS id FROM ingredient_lots WHERE state = 'open'")
    .all() as { id: string }[];
  return new Set(rows.map((r) => r.id));
}

/** Total ingredient spend in a window, by purchase date (cash basis). */
export function spendCents(fromIso: string, toIso: string): number {
  return (
    getDb()
      .prepare(
        `SELECT CAST(COALESCE(SUM(cost_cents), 0) AS INTEGER) AS c
         FROM ingredient_lots
         WHERE date(received_on) BETWEEN date(?) AND date(?)`
      )
      .get(fromIso, toIso) as { c: number }
  ).c;
}

export interface WastedLotRow {
  ingredient_id: string;
  ingredient_name: string;
  lots: number;
  cost_cents: number;
}

/**
 * Lots binned in a window, grouped by ingredient. Dated by updated_at: a lot is
 * wasted when it is marked so, which is when you find it in the fridge.
 */
export function wastedLots(fromIso: string, toIso: string): WastedLotRow[] {
  return getDb()
    .prepare(
      `SELECT i.id AS ingredient_id,
              i.name AS ingredient_name,
              COUNT(*) AS lots,
              CAST(COALESCE(SUM(l.cost_cents), 0) AS INTEGER) AS cost_cents
       FROM ingredient_lots l
       JOIN ingredients i ON i.id = l.ingredient_id
       WHERE l.state = 'wasted' AND date(l.updated_at) BETWEEN date(?) AND date(?)
       GROUP BY i.id
       ORDER BY cost_cents DESC`
    )
    .all(fromIso, toIso) as WastedLotRow[];
}
