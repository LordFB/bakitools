import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { CatalogEntry, ProductDoc } from "./types";
import { DEFAULT_TEMPLATE_ID } from "./labelFormat";

/**
 * Catalog storage, backed by the shared BAKESYS SQLite database.
 *
 * The four exported functions keep the signatures they had when this was a
 * flat catalog.json, so app/api/catalog/* is unchanged. The store underneath is
 * now products + label_specs in data/bakesys.db, shared with BAKESYS: a label
 * saved here shows up there and vice versa.
 *
 * If no database can be opened (labelgen running standalone on a fresh
 * checkout), everything falls back to the original catalog.json behaviour.
 */

let handle: Database.Database | null = null;
let dbFailed = false;

/** The bakitools root — the directory holding labelgen/ and BAKESYS/. */
function bakitoolsRoot(): string {
  if (process.env.BAKESYS_ROOT) return process.env.BAKESYS_ROOT;
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "labelgen"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // cwd is labelgen/web when Next runs, so the root is two levels up.
  return path.resolve(process.cwd(), "..", "..");
}

/** Resolved identically to BAKESYS/lib/db.ts so both processes open one file. */
function dbPath(): string {
  if (process.env.BAKESYS_DB) return process.env.BAKESYS_DB;
  return path.join(bakitoolsRoot(), "data", "bakesys.db");
}

function schemaPath(): string {
  return path.join(bakitoolsRoot(), "BAKESYS", "lib", "schema.sql");
}

function getDb(): Database.Database | null {
  if (handle) return handle;
  if (dbFailed) return null;
  try {
    const file = dbPath();
    const schema = schemaPath();
    // Only take over storage when BAKESYS is actually present; otherwise leave
    // labelgen on its standalone JSON store.
    if (!fs.existsSync(file) && !fs.existsSync(schema)) {
      dbFailed = true;
      return null;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const db = new Database(file);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    db.pragma("busy_timeout = 5000");
    if (fs.existsSync(schema)) db.exec(fs.readFileSync(schema, "utf8"));
    handle = db;
    return db;
  } catch {
    dbFailed = true;
    return null;
  }
}

// --- JSON fallback (original behaviour) ---

export function catalogDir(): string {
  if (process.env.BAKELABEL_DATA) return process.env.BAKELABEL_DATA;
  return path.join(process.cwd(), "..", "data");
}

export function catalogFile(): string {
  return path.join(catalogDir(), "catalog.json");
}

function readJsonCatalog(): CatalogEntry[] {
  try {
    const f = catalogFile();
    if (!fs.existsSync(f)) return [];
    let raw = fs.readFileSync(f, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonCatalog(list: CatalogEntry[]): void {
  fs.mkdirSync(catalogDir(), { recursive: true });
  fs.writeFileSync(catalogFile(), JSON.stringify(list, null, 2));
}

// --- SQLite mapping ---

interface JoinedRow {
  id: string;
  name: string;
  product_doc: string;
  template_id: string;
  model: string;
  length_mm: number;
  font: string;
  created_at: string;
  updated_at: string;
}

const SELECT_JOINED = `
  SELECT p.id, p.name, p.created_at, p.updated_at,
         s.product_doc, s.template_id, s.model, s.length_mm, s.font
  FROM products p
  JOIN label_specs s ON s.product_id = p.id
`;

function toEntry(r: JoinedRow): CatalogEntry {
  return {
    id: r.id,
    name: r.name,
    product: JSON.parse(r.product_doc) as ProductDoc,
    templateId: r.template_id,
    model: r.model,
    lengthMm: r.length_mm,
    font: r.font,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function readCatalog(): CatalogEntry[] {
  const db = getDb();
  if (!db) return readJsonCatalog();
  try {
    const rows = db.prepare(`${SELECT_JOINED} ORDER BY p.updated_at DESC`).all() as JoinedRow[];
    return rows.map(toEntry);
  } catch {
    return [];
  }
}

/**
 * Persist the whole list.
 *
 * The API routes call this as read-modify-write (readCatalog -> mutate ->
 * writeCatalog), so a naive "delete everything not in the list" sweep would
 * destroy rows another process inserted in between. Instead this only upserts
 * what it was given; deletions go through deleteEntry(), which the DELETE route
 * calls directly. That keeps concurrent writers from clobbering each other.
 */
export function writeCatalog(list: CatalogEntry[]): void {
  const db = getDb();
  if (!db) {
    writeJsonCatalog(list);
    return;
  }

  const upsertProduct = db.prepare(
    `INSERT INTO products (id, name, sku, active, created_at, updated_at)
     VALUES (?, ?, NULL, 1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`
  );
  const upsertSpec = db.prepare(
    `INSERT INTO label_specs (product_id, product_doc, template_id, model, length_mm, font, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_id) DO UPDATE SET
       product_doc = excluded.product_doc,
       template_id = excluded.template_id,
       model       = excluded.model,
       length_mm   = excluded.length_mm,
       font        = excluded.font,
       updated_at  = excluded.updated_at`
  );

  db.transaction(() => {
    for (const e of list) {
      if (!e?.id) continue;
      const created = e.createdAt || nowIso();
      const updated = e.updatedAt || created;
      upsertProduct.run(e.id, e.name || "Naamloos", created, updated);
      upsertSpec.run(
        e.id,
        JSON.stringify(e.product ?? {}),
        e.templateId || DEFAULT_TEMPLATE_ID,
        e.model || "QL-700",
        typeof e.lengthMm === "number" ? e.lengthMm : 42,
        e.font || "Lato",
        updated
      );
    }
  })();
}

/**
 * Remove a product and everything hanging off it (label spec, stock, prices
 * cascade). Used by the DELETE route instead of a whole-list rewrite.
 */
export function deleteEntry(id: string): boolean {
  const db = getDb();
  if (!db) {
    const list = readJsonCatalog();
    const next = list.filter((e) => e.id !== id);
    if (next.length === list.length) return false;
    writeJsonCatalog(next);
    return true;
  }
  return db.prepare("DELETE FROM products WHERE id = ?").run(id).changes > 0;
}

export function findEntry(id: string): CatalogEntry | null {
  const db = getDb();
  if (!db) return readJsonCatalog().find((e) => e.id === id) ?? null;
  try {
    const row = db.prepare(`${SELECT_JOINED} WHERE p.id = ?`).get(id) as JoinedRow | undefined;
    return row ? toEntry(row) : null;
  } catch {
    return null;
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
