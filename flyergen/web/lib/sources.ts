import { getDb } from "./db";
import { newId } from "./defaultFlyer";
import { ALLERGENS, Allergen, FlyerItem } from "./types";

/**
 * Bronnen waaruit een flyer gevuld kan worden. Flyergen schrijft hier nooit:
 * recepten en producten zijn van BAKESYS respectievelijk labelgen, en een flyer
 * is er slechts een weergave van.
 */

export interface SourceItem {
  id: string;
  name: string;
  description: string;
  priceCents: number | null;
  allergens: Allergen[];
  origin: "recipe" | "product";
}

/**
 * Belegde broodjes uit BAKESYS. De ingrediëntnamen vormen de omschrijving;
 * allergenen worden er niet uit afgeleid — recipe_items kent die niet, en raden
 * is bij een wettelijke vermelding erger dan leeg laten.
 */
function recipeItems(): SourceItem[] {
  const db = getDb();
  if (!db) return [];
  try {
    const rows = db
      .prepare(
        `SELECT r.id, r.name, r.description, r.sale_cents,
                GROUP_CONCAT(i.name, ', ') AS ingredients
         FROM recipes r
         LEFT JOIN recipe_items ri ON ri.recipe_id = r.id
         LEFT JOIN ingredients   i ON i.id = ri.ingredient_id
         WHERE r.active = 1
         GROUP BY r.id
         ORDER BY r.name`
      )
      .all() as Array<{
      id: string;
      name: string;
      description: string | null;
      sale_cents: number;
      ingredients: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description || r.ingredients || "",
      priceCents: typeof r.sale_cents === "number" ? r.sale_cents : null,
      allergens: [],
      origin: "recipe" as const,
    }));
  } catch {
    return [];
  }
}

/** Producten uit de gedeelde catalogus, met de allergenen uit hun labelgen-doc. */
function productItems(): SourceItem[] {
  const db = getDb();
  if (!db) return [];
  try {
    const rows = db
      .prepare(
        `SELECT p.id, p.name, s.product_doc
         FROM products p
         LEFT JOIN label_specs s ON s.product_id = p.id
         WHERE p.active = 1
         ORDER BY p.name`
      )
      .all() as Array<{ id: string; name: string; product_doc: string | null }>;
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: "",
      priceCents: null,
      allergens: allergensFromDoc(r.product_doc),
      origin: "product" as const,
    }));
  } catch {
    return [];
  }
}

/**
 * Haal allergenen uit een labelgen-productdocument. Het doc is voor ons opaak,
 * dus alleen een expliciete allergenenlijst wordt gelezen; ontbreekt die, dan
 * blijft de selectie leeg en vult de gebruiker hem zelf aan.
 */
function allergensFromDoc(doc: string | null): Allergen[] {
  if (!doc) return [];
  try {
    const parsed = JSON.parse(doc) as Record<string, unknown>;
    const raw = parsed.allergens;
    if (!Array.isArray(raw)) return [];
    const set = new Set(raw.filter((a): a is string => typeof a === "string").map((a) => a.toLowerCase()));
    return ALLERGENS.filter((a) => set.has(a));
  } catch {
    return [];
  }
}

export function listSources(): SourceItem[] {
  return [...recipeItems(), ...productItems()];
}

/** Zet een bronregel om in een flyerregel; de flyer krijgt zijn eigen id. */
export function toFlyerItem(src: SourceItem): FlyerItem {
  return {
    id: newId(),
    name: src.name,
    description: src.description,
    priceCents: src.priceCents,
    allergens: src.allergens,
    productId: src.origin === "product" ? src.id : null,
  };
}
