import fs from "fs";
import path from "path";
import { getDb, bakitoolsRoot, nowIso } from "./db";
import { sanitizeFlyer } from "./defaultFlyer";
import type { FlyerEntry } from "./types";

/**
 * Opslag van flyers, met dezelfde opzet als labelgen/web/lib/catalog.ts: bij
 * voorkeur de gedeelde SQLite-database, en anders een JSON-bestand zodat
 * flyergen ook los van BAKESYS bruikbaar blijft.
 *
 * writeFlyer() doet alleen een upsert van wat het krijgt en veegt nooit rijen
 * weg die een ander proces intussen heeft geschreven; verwijderen loopt via
 * deleteFlyer().
 */

// --- JSON-fallback ---

function storeDir(): string {
  if (process.env.BAKEFLYER_DATA) return process.env.BAKEFLYER_DATA;
  return path.join(bakitoolsRoot(), "data");
}

function storeFile(): string {
  return path.join(storeDir(), "flyers.json");
}

function readJson(): FlyerEntry[] {
  try {
    const f = storeFile();
    if (!fs.existsSync(f)) return [];
    let raw = fs.readFileSync(f, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(toEntryFromJson) : [];
  } catch {
    return [];
  }
}

function toEntryFromJson(raw: unknown): FlyerEntry {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ts = typeof o.createdAt === "string" ? o.createdAt : nowIso();
  return {
    id: String(o.id ?? ""),
    name: typeof o.name === "string" ? o.name : "Naamloos",
    doc: sanitizeFlyer(o.doc),
    createdAt: ts,
    updatedAt: typeof o.updatedAt === "string" ? o.updatedAt : ts,
  };
}

function writeJson(list: FlyerEntry[]): void {
  fs.mkdirSync(storeDir(), { recursive: true });
  fs.writeFileSync(storeFile(), JSON.stringify(list, null, 2));
}

// --- SQLite ---

interface Row {
  id: string;
  name: string;
  doc: string;
  created_at: string;
  updated_at: string;
}

function toEntry(r: Row): FlyerEntry {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(r.doc);
  } catch {
    /* kapotte JSON valt terug op een leeg document */
  }
  return {
    id: r.id,
    name: r.name,
    doc: sanitizeFlyer(parsed),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export function readFlyers(): FlyerEntry[] {
  const db = getDb();
  if (!db) return readJson();
  try {
    const rows = db
      .prepare("SELECT id, name, doc, created_at, updated_at FROM flyers ORDER BY updated_at DESC")
      .all() as Row[];
    return rows.map(toEntry);
  } catch {
    return [];
  }
}

export function findFlyer(id: string): FlyerEntry | null {
  const db = getDb();
  if (!db) return readJson().find((e) => e.id === id) ?? null;
  try {
    const row = db
      .prepare("SELECT id, name, doc, created_at, updated_at FROM flyers WHERE id = ?")
      .get(id) as Row | undefined;
    return row ? toEntry(row) : null;
  } catch {
    return null;
  }
}

export function writeFlyer(entry: FlyerEntry): void {
  const db = getDb();
  if (!db) {
    const list = readJson().filter((e) => e.id !== entry.id);
    list.unshift(entry);
    writeJson(list);
    return;
  }
  db.prepare(
    `INSERT INTO flyers (id, name, kind, doc, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name       = excluded.name,
       kind       = excluded.kind,
       doc        = excluded.doc,
       updated_at = excluded.updated_at`
  ).run(
    entry.id,
    entry.name,
    entry.doc.kind,
    JSON.stringify(entry.doc),
    entry.createdAt,
    entry.updatedAt
  );
}

export function deleteFlyer(id: string): boolean {
  const db = getDb();
  if (!db) {
    const list = readJson();
    const next = list.filter((e) => e.id !== id);
    if (next.length === list.length) return false;
    writeJson(next);
    return true;
  }
  return db.prepare("DELETE FROM flyers WHERE id = ?").run(id).changes > 0;
}
