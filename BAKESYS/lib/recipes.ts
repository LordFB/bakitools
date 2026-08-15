import { getDb, newId, nowIso, today, tx } from "./db";
import { inStockIngredientIds, spendCents, wastedLots } from "./ingredients";
import type { BroodjesResult, Recipe, RecipeOverview, SandwichSale } from "./types";

/**
 * Recipes and sales for belegde broodjes.
 *
 * Sandwiches are made on request, so they are never stock: a sale is the only
 * event, and there is no batch, no shelf life and no unsold waste on this side.
 *
 * recipe_items records composition only — no quantities, no cost. Cost lives
 * entirely on the ingredient side, per purchase. The two ledgers meet only in
 * broodjesResult(), over a date range.
 */

export function getRecipe(id: string): Recipe | null {
  return (getDb().prepare("SELECT * FROM recipes WHERE id = ?").get(id) as Recipe) ?? null;
}

export interface RecipeInput {
  name: string;
  description?: string;
  saleCents: number;
  ingredientIds?: string[];
}

export function createRecipe(input: RecipeInput): Recipe {
  const name = input.name?.trim();
  if (!name) throw new Error("Naam is verplicht");
  if (!Number.isInteger(input.saleCents) || input.saleCents < 0) {
    throw new Error("Verkoopprijs moet een positief bedrag zijn");
  }

  const id = newId();
  const ts = nowIso();
  tx((db) => {
    db.prepare(
      `INSERT INTO recipes (id, name, description, sale_cents, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?)`
    ).run(id, name, input.description?.trim() || null, input.saleCents, ts, ts);
    writeItems(db, id, input.ingredientIds ?? []);
  });
  return getRecipe(id)!;
}

export function updateRecipe(
  id: string,
  patch: {
    name?: string;
    description?: string | null;
    saleCents?: number;
    active?: boolean;
    ingredientIds?: string[];
  }
): Recipe | null {
  const cur = getRecipe(id);
  if (!cur) return null;

  tx((db) => {
    db.prepare(
      `UPDATE recipes
       SET name = ?, description = ?, sale_cents = ?, active = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      patch.name?.trim() || cur.name,
      patch.description === undefined ? cur.description : patch.description?.trim() || null,
      patch.saleCents === undefined ? cur.sale_cents : patch.saleCents,
      patch.active === undefined ? cur.active : patch.active ? 1 : 0,
      nowIso(),
      id
    );
    // Composition is replaced wholesale when given — simpler than diffing, and
    // the table is tiny.
    if (patch.ingredientIds) writeItems(db, id, patch.ingredientIds);
  });
  return getRecipe(id);
}

type DbHandle = Parameters<Parameters<typeof tx>[0]>[0];

function writeItems(db: DbHandle, recipeId: string, ingredientIds: string[]): void {
  db.prepare("DELETE FROM recipe_items WHERE recipe_id = ?").run(recipeId);
  const ins = db.prepare(
    "INSERT OR IGNORE INTO recipe_items (recipe_id, ingredient_id, sort_order) VALUES (?, ?, ?)"
  );
  ingredientIds.forEach((ingredientId, i) => ins.run(recipeId, ingredientId, i));
}

export function deleteRecipe(id: string): boolean {
  return getDb().prepare("DELETE FROM recipes WHERE id = ?").run(id).changes > 0;
}

/**
 * Recipes with composition, what is unavailable right now, and sales over an
 * optional window. Composition and sales are each fetched in one query rather
 * than per recipe.
 */
export function listRecipes(opts?: {
  includeInactive?: boolean;
  from?: string;
  to?: string;
}): RecipeOverview[] {
  const db = getDb();
  const recipes = db
    .prepare(
      `SELECT * FROM recipes
       ${opts?.includeInactive ? "" : "WHERE active = 1"}
       ORDER BY name COLLATE NOCASE ASC`
    )
    .all() as Recipe[];
  if (recipes.length === 0) return [];

  const items = db
    .prepare(
      `SELECT ri.recipe_id, i.id, i.name, i.unit_label
       FROM recipe_items ri
       JOIN ingredients i ON i.id = ri.ingredient_id
       ORDER BY ri.sort_order ASC, i.name COLLATE NOCASE ASC`
    )
    .all() as { recipe_id: string; id: string; name: string; unit_label: string }[];

  const byRecipe = new Map<string, { id: string; name: string; unit_label: string }[]>();
  for (const it of items) {
    const list = byRecipe.get(it.recipe_id);
    const entry = { id: it.id, name: it.name, unit_label: it.unit_label };
    if (list) list.push(entry);
    else byRecipe.set(it.recipe_id, [entry]);
  }

  const sales = new Map<string, { qty: number; cents: number }>();
  if (opts?.from && opts?.to) {
    const rows = db
      .prepare(
        `SELECT recipe_id,
                COALESCE(SUM(qty), 0) AS qty,
                CAST(COALESCE(SUM(qty * sale_cents), 0) AS INTEGER) AS cents
         FROM sandwich_sales
         WHERE date(occurred_at) BETWEEN date(?) AND date(?)
         GROUP BY recipe_id`
      )
      .all(opts.from, opts.to) as { recipe_id: string; qty: number; cents: number }[];
    for (const r of rows) sales.set(r.recipe_id, { qty: r.qty, cents: r.cents });
  }

  const inStock = inStockIngredientIds();

  return recipes.map((r) => {
    const ingredients = byRecipe.get(r.id) ?? [];
    const sold = sales.get(r.id);
    return {
      ...r,
      ingredients,
      missing: ingredients.filter((i) => !inStock.has(i.id)).map((i) => i.name),
      sold_qty: sold?.qty ?? 0,
      revenue_cents: sold?.cents ?? 0,
    };
  });
}

/** Recipes that use a given ingredient — "what breaks if this expires". */
export function recipesUsing(ingredientId: string): Recipe[] {
  return getDb()
    .prepare(
      `SELECT r.* FROM recipes r
       JOIN recipe_items ri ON ri.recipe_id = r.id
       WHERE ri.ingredient_id = ?
       ORDER BY r.name COLLATE NOCASE ASC`
    )
    .all(ingredientId) as Recipe[];
}

// --- Sales ---

export interface SaleInput {
  recipeId: string;
  qty: number;
  /** Overrides the recipe's current price; otherwise it is snapshotted. */
  saleCents?: number;
  occurredAt?: string;
  note?: string;
}

/**
 * Record a sale. The price is snapshotted onto the row for the same reason
 * stock_batches keeps unit_cost_cents: repricing a recipe must not rewrite
 * last month's revenue.
 */
export function recordSale(input: SaleInput): SandwichSale {
  if (!(input.qty > 0)) throw new Error("Aantal moet groter dan 0 zijn");
  const recipe = getRecipe(input.recipeId);
  if (!recipe) throw new Error("Broodje niet gevonden");

  const cents = input.saleCents ?? recipe.sale_cents;
  if (!Number.isInteger(cents) || cents < 0) {
    throw new Error("Verkoopprijs moet een positief bedrag zijn");
  }

  const id = newId();
  const ts = nowIso();
  getDb()
    .prepare(
      `INSERT INTO sandwich_sales (id, recipe_id, qty, sale_cents, note, occurred_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, input.recipeId, input.qty, cents, input.note?.trim() || null, input.occurredAt || ts, ts);

  return getDb().prepare("SELECT * FROM sandwich_sales WHERE id = ?").get(id) as SandwichSale;
}

export function deleteSale(id: string): boolean {
  return getDb().prepare("DELETE FROM sandwich_sales WHERE id = ?").run(id).changes > 0;
}

export interface SaleRow extends SandwichSale {
  recipe_name: string;
  total_cents: number;
}

export function listSales(fromIso: string, toIso: string): SaleRow[] {
  return getDb()
    .prepare(
      `SELECT s.*, r.name AS recipe_name,
              CAST(s.qty * s.sale_cents AS INTEGER) AS total_cents
       FROM sandwich_sales s
       JOIN recipes r ON r.id = s.recipe_id
       WHERE date(s.occurred_at) BETWEEN date(?) AND date(?)
       ORDER BY s.occurred_at DESC`
    )
    .all(fromIso, toIso) as SaleRow[];
}

/** Sandwich revenue in a window. */
export function earnedCents(fromIso: string, toIso: string): { cents: number; qty: number } {
  const row = getDb()
    .prepare(
      `SELECT CAST(COALESCE(SUM(qty * sale_cents), 0) AS INTEGER) AS cents,
              COALESCE(SUM(qty), 0) AS qty
       FROM sandwich_sales
       WHERE date(occurred_at) BETWEEN date(?) AND date(?)`
    )
    .get(fromIso, toIso) as { cents: number; qty: number };
  return row;
}

/**
 * The single success number: sandwich revenue minus ingredient spend over a
 * window.
 *
 * Spend is cash-basis, by purchase date — buying six jars on the 1st makes that
 * week look worse and the next three better. That is the honest shape of it;
 * the alternative would require attributing a jar's cost across the sandwiches
 * it happened to end up in, which is the per-gram accounting this system
 * deliberately does not do.
 *
 * wasted_cents is a diagnostic that is already counted inside spent_cents — it
 * explains a bad number rather than adding to it. Never subtract it again.
 */
export function broodjesResult(fromIso: string, toIso: string): BroodjesResult {
  const earned = earnedCents(fromIso, toIso);
  const spent = spendCents(fromIso, toIso);
  const wasted = wastedLots(fromIso, toIso);

  return {
    from: fromIso,
    to: toIso,
    earned_cents: earned.cents,
    spent_cents: spent,
    net_cents: earned.cents - spent,
    sold_qty: earned.qty,
    wasted_cents: wasted.reduce((sum, w) => sum + w.cost_cents, 0),
    wasted_lots: wasted.reduce((sum, w) => sum + w.lots, 0),
  };
}

/** Default reporting window: the last 30 days, inclusive. */
export function defaultRange(): { from: string; to: string } {
  const to = today();
  const d = new Date(`${to}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 29);
  return { from: d.toISOString().slice(0, 10), to };
}
