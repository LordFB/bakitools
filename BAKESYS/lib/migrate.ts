import fs from "fs";
import path from "path";
import { bakitoolsRoot, getDb, nowIso, tx } from "./db";
import type { CatalogEntry } from "./types";

/**
 * One-time import of labelgen's legacy data/catalog.json into SQLite.
 *
 * Idempotent by entry id: re-running never duplicates. After a successful
 * import the source file is renamed to catalog.json.imported so it cannot be
 * re-imported later and silently diverge from the database.
 */

export interface MigrationResult {
  ran: boolean;
  imported: number;
  skipped: number;
  source: string | null;
  message: string;
}

function legacyCatalogPath(): string {
  if (process.env.BAKELABEL_DATA) {
    return path.join(process.env.BAKELABEL_DATA, "catalog.json");
  }
  return path.join(bakitoolsRoot(), "labelgen", "data", "catalog.json");
}

function readLegacy(file: string): CatalogEntry[] {
  try {
    let raw = fs.readFileSync(file, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1); // labelgen tolerated a BOM; so do we
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CatalogEntry[]) : [];
  } catch {
    return [];
  }
}

export function migrateLegacyCatalog(): MigrationResult {
  const source = legacyCatalogPath();

  if (!fs.existsSync(source)) {
    return { ran: false, imported: 0, skipped: 0, source: null, message: "Geen catalog.json gevonden — niets te migreren." };
  }

  const entries = readLegacy(source);
  if (entries.length === 0) {
    return { ran: false, imported: 0, skipped: 0, source, message: "catalog.json is leeg of onleesbaar." };
  }

  const db = getDb();
  const exists = db.prepare("SELECT 1 FROM products WHERE id = ?");
  let imported = 0;
  let skipped = 0;

  tx((d) => {
    const insProduct = d.prepare(
      `INSERT INTO products (id, name, sku, active, created_at, updated_at)
       VALUES (?, ?, NULL, 1, ?, ?)`
    );
    const insSpec = d.prepare(
      `INSERT INTO label_specs (product_id, product_doc, template_id, model, length_mm, font, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );

    for (const e of entries) {
      if (!e || typeof e.id !== "string" || !e.id) {
        skipped++;
        continue;
      }
      if (exists.get(e.id)) {
        skipped++; // already migrated on an earlier run
        continue;
      }
      const created = e.createdAt || nowIso();
      const updated = e.updatedAt || created;
      insProduct.run(e.id, e.name || "Naamloos", created, updated);
      insSpec.run(
        e.id,
        JSON.stringify(e.product ?? {}),
        e.templateId || "62-endless",
        e.model || "QL-700",
        typeof e.lengthMm === "number" ? e.lengthMm : 42,
        e.font || "Lato",
        updated
      );
      imported++;
    }
  });

  // Retire the source so it can never be re-imported or drift from the DB.
  let message = `${imported} etiket(ten) geïmporteerd, ${skipped} overgeslagen.`;
  try {
    const retired = `${source}.imported`;
    fs.renameSync(source, fs.existsSync(retired) ? `${source}.imported.${Date.now()}` : retired);
  } catch (err) {
    message += " Let op: catalog.json kon niet hernoemd worden.";
  }

  return { ran: true, imported, skipped, source, message };
}

/**
 * Copy the database to data/backups/ once per day. This is the only copy of the
 * user's business data, so a cheap file-level snapshot is worth the startup cost.
 */
export function backupDb(): string | null {
  try {
    const db = getDb();
    const file = (db as unknown as { name: string }).name;
    if (!file || !fs.existsSync(file)) return null;

    const dir = path.join(path.dirname(file), "backups");
    fs.mkdirSync(dir, { recursive: true });

    const stamp = new Date().toISOString().slice(0, 10);
    const dest = path.join(dir, `bakesys-${stamp}.db`);
    if (fs.existsSync(dest)) return dest; // already backed up today

    // VACUUM INTO produces a consistent snapshot even with WAL active.
    db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);

    // Keep the 14 most recent.
    const old = fs
      .readdirSync(dir)
      .filter((f) => f.startsWith("bakesys-") && f.endsWith(".db"))
      .sort()
      .reverse()
      .slice(14);
    for (const f of old) {
      try {
        fs.unlinkSync(path.join(dir, f));
      } catch {
        /* best effort */
      }
    }
    return dest;
  } catch {
    return null;
  }
}
