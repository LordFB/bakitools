/**
 * Startup bootstrap: open/create the database, import any legacy
 * labelgen/data/catalog.json, and take a daily backup.
 *
 * Run from BAKESYS/ before `next start`. Kept as plain JS so it needs no build
 * step, and deliberately self-contained (it duplicates a little logic from
 * lib/db.ts and lib/migrate.ts rather than importing TypeScript).
 */
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// Paden vanaf de locatie van dit script, niet vanaf de werkmap: het draait
// zowel vanuit BAKESYS/ als vanuit de projectroot (npm workspaces).
const BAKESYS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = process.env.BAKESYS_ROOT || path.resolve(BAKESYS, "..");
const DB_PATH = process.env.BAKESYS_DB || path.join(ROOT, "data", "bakesys.db");
const SCHEMA = path.join(BAKESYS, "lib", "schema.sql");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.pragma("busy_timeout = 5000");
db.exec(fs.readFileSync(SCHEMA, "utf8"));
db.prepare("INSERT INTO meta(key,value) VALUES('schema_version','1') ON CONFLICT(key) DO NOTHING").run();
console.log(`Database: ${DB_PATH}`);

// --- migrate legacy catalog.json ---
const legacy = process.env.BAKELABEL_DATA
  ? path.join(process.env.BAKELABEL_DATA, "catalog.json")
  : path.join(ROOT, "labelgen", "data", "catalog.json");

if (fs.existsSync(legacy)) {
  let entries = [];
  try {
    let raw = fs.readFileSync(legacy, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) entries = parsed;
  } catch (err) {
    console.log(`Kon catalog.json niet lezen: ${err.message}`);
  }

  if (entries.length > 0) {
    const exists = db.prepare("SELECT 1 FROM products WHERE id = ?");
    const insProduct = db.prepare(
      "INSERT INTO products (id,name,sku,active,created_at,updated_at) VALUES (?,?,NULL,1,?,?)"
    );
    const insSpec = db.prepare(
      `INSERT INTO label_specs (product_id,product_doc,template_id,model,length_mm,font,updated_at)
       VALUES (?,?,?,?,?,?,?)`
    );

    let imported = 0;
    let skipped = 0;
    db.transaction(() => {
      for (const e of entries) {
        if (!e || typeof e.id !== "string" || !e.id || exists.get(e.id)) {
          skipped++;
          continue;
        }
        const created = e.createdAt || new Date().toISOString();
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
    })();

    console.log(`Migratie: ${imported} geimporteerd, ${skipped} overgeslagen.`);

    // Retire the source so it cannot be re-imported or drift from the database.
    try {
      const retired = `${legacy}.imported`;
      fs.renameSync(legacy, fs.existsSync(retired) ? `${legacy}.imported.${Date.now()}` : retired);
      console.log("catalog.json hernoemd naar catalog.json.imported");
    } catch (err) {
      console.log(`Let op: catalog.json kon niet hernoemd worden (${err.message}).`);
    }
  }
}

// --- daily backup ---
try {
  const dir = path.join(path.dirname(DB_PATH), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const dest = path.join(dir, `bakesys-${new Date().toISOString().slice(0, 10)}.db`);
  if (!fs.existsSync(dest)) {
    // VACUUM INTO is consistent even with WAL active.
    db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
    console.log(`Back-up: ${dest}`);
  }
  const stale = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("bakesys-") && f.endsWith(".db"))
    .sort()
    .reverse()
    .slice(14);
  for (const f of stale) {
    try {
      fs.unlinkSync(path.join(dir, f));
    } catch {
      /* best effort */
    }
  }
} catch (err) {
  console.log(`Back-up overgeslagen: ${err.message}`);
}

const n = db.prepare("SELECT COUNT(*) AS n FROM products").get().n;
console.log(`Producten in database: ${n}`);
db.close();
