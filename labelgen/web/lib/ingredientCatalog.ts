import crypto from "crypto";
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

export interface IngredientCatalogEntry {
  id: string;
  name: string;
  allergen: string;
}

let handle: Database.Database | null = null;

function bakitoolsRoot(): string {
  if (process.env.BAKESYS_ROOT) return process.env.BAKESYS_ROOT;
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "labelgen")) && fs.existsSync(path.join(dir, "BAKESYS"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(process.cwd(), "..", "..");
}

function getDb(): Database.Database {
  if (handle) return handle;
  const file = process.env.BAKESYS_DB || path.join(bakitoolsRoot(), "data", "bakesys.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS label_ingredients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL COLLATE NOCASE UNIQUE,
      allergen TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_label_ingredients_name
      ON label_ingredients(name COLLATE NOCASE);
  `);
  handle = db;
  return db;
}

/** Import vocabulary already present in saved labels without overwriting a
 * classification the user explicitly saved in the dictionary. */
function learnFromSavedLabels(db: Database.Database) {
  const rows = db.prepare("SELECT product_doc FROM label_specs").all() as { product_doc: string }[];
  const insert = db.prepare(`
    INSERT INTO label_ingredients (id, name, allergen, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(name) DO NOTHING
  `);
  const now = new Date().toISOString();
  db.transaction(() => {
    for (const row of rows) {
      try {
        const doc = JSON.parse(row.product_doc) as { ingredients?: { name?: unknown; allergen?: unknown }[] };
        for (const ingredient of doc.ingredients ?? []) {
          const name = typeof ingredient.name === "string" ? ingredient.name.trim() : "";
          const allergen = typeof ingredient.allergen === "string" ? ingredient.allergen.trim() : "";
          if (name) insert.run(crypto.randomUUID(), name, allergen, now, now);
        }
      } catch { /* ignore malformed historical documents */ }
    }
  })();
}

export function listIngredientCatalog(): IngredientCatalogEntry[] {
  const db = getDb();
  learnFromSavedLabels(db);
  return db.prepare(
    "SELECT id, name, allergen FROM label_ingredients ORDER BY name COLLATE NOCASE",
  ).all() as IngredientCatalogEntry[];
}

export function saveIngredientCatalog(name: string, allergen: string): IngredientCatalogEntry {
  const db = getDb();
  const cleanName = name.trim().replace(/\s+/g, " ");
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO label_ingredients (id, name, allergen, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(name) DO UPDATE SET
      allergen = excluded.allergen,
      updated_at = excluded.updated_at
  `).run(crypto.randomUUID(), cleanName, allergen, now, now);
  return db.prepare(
    "SELECT id, name, allergen FROM label_ingredients WHERE name = ? COLLATE NOCASE",
  ).get(cleanName) as IngredientCatalogEntry;
}
