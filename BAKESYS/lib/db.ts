import Database from "better-sqlite3";
import crypto from "crypto";
import fs from "fs";
import path from "path";

export type DB = Database.Database;

const SCHEMA_VERSION = "1";

let handle: DB | null = null;

/**
 * The bakitools root — the directory that holds BAKESYS/ and labelgen/.
 * Resolved from this file's location so it works no matter what cwd Next runs under.
 */
export function bakitoolsRoot(): string {
  if (process.env.BAKESYS_ROOT) return process.env.BAKESYS_ROOT;
  // Walk up from cwd looking for the directory that contains labelgen/.
  // Next may run with cwd = BAKESYS/ (dev) or a build output dir, and __dirname
  // is unreliable once the server bundle is emitted, so probe the filesystem.
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, "labelgen"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Fallback: assume cwd is BAKESYS/ and the root is one level up.
  return path.resolve(process.cwd(), "..");
}

/**
 * Path to the shared SQLite database. Both BAKESYS and labelgen resolve it the
 * same way, so BAKESYS_DB set by the launcher points both processes at one file.
 */
export function dbPath(): string {
  if (process.env.BAKESYS_DB) return process.env.BAKESYS_DB;
  return path.join(bakitoolsRoot(), "data", "bakesys.db");
}

function schemaSql(): string {
  // Next moves compiled server output, so locate the .sql via the source tree.
  const candidates = [
    path.join(bakitoolsRoot(), "BAKESYS", "lib", "schema.sql"),
    path.join(process.cwd(), "lib", "schema.sql"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return fs.readFileSync(c, "utf8");
  }
  throw new Error(`schema.sql niet gevonden (gezocht in: ${candidates.join(", ")})`);
}

export function getDb(): DB {
  if (handle) return handle;

  const file = dbPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  // WAL matters: BAKESYS and labelgen are two Node processes on one file.
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  // Wait rather than throw SQLITE_BUSY if the other process holds the write lock.
  db.pragma("busy_timeout = 5000");

  db.exec(schemaSql());
  db.prepare("INSERT INTO meta(key, value) VALUES('schema_version', ?) ON CONFLICT(key) DO NOTHING")
    .run(SCHEMA_VERSION);

  handle = db;
  return db;
}

/** Run fn inside a transaction. Keep these short — another process may be waiting. */
export function tx<T>(fn: (db: DB) => T): T {
  const db = getDb();
  return db.transaction(() => fn(db))();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function newId(): string {
  return crypto.randomUUID();
}
