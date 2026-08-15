import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

/**
 * Toegang tot de gedeelde BAKESYS-database.
 *
 * Paden worden op precies dezelfde manier afgeleid als in BAKESYS/lib/db.ts en
 * labelgen/web/lib/catalog.ts, zodat alle drie de processen hetzelfde bestand
 * openen. Lukt dat niet (flyergen draait los, of BAKESYS ontbreekt), dan geeft
 * getDb() null terug en valt de opslag terug op JSON — zie lib/flyers.ts.
 */

let handle: Database.Database | null = null;
let dbFailed = false;

/** De bakitools-root: de map met flyergen/, labelgen/ en BAKESYS/. */
export function bakitoolsRoot(): string {
  if (process.env.BAKESYS_ROOT) return process.env.BAKESYS_ROOT;
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "flyergen"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // cwd is flyergen/web wanneer Next draait, dus de root ligt twee niveaus hoger.
  return path.resolve(process.cwd(), "..", "..");
}

export function dbPath(): string {
  if (process.env.BAKESYS_DB) return process.env.BAKESYS_DB;
  return path.join(bakitoolsRoot(), "data", "bakesys.db");
}

function schemaPath(): string {
  return path.join(bakitoolsRoot(), "BAKESYS", "lib", "schema.sql");
}

export function getDb(): Database.Database | null {
  if (handle) return handle;
  if (dbFailed) return null;
  try {
    const file = dbPath();
    const schema = schemaPath();
    // Neem de opslag alleen over als BAKESYS er echt is; anders blijft flyergen
    // op zijn losse JSON-opslag staan.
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

export function nowIso(): string {
  return new Date().toISOString();
}
