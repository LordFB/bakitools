import { getDb, newId, nowIso, tx } from "./db";
import type { CatalogEntry, ProductDoc } from "./types";

/**
 * The products + label_specs bridge. Labelgen's catalog.ts implements the same
 * mapping against the same tables, so a label saved in either app is visible in
 * the other immediately.
 */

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

export function listEntries(): CatalogEntry[] {
  const rows = getDb()
    .prepare(`${SELECT_JOINED} ORDER BY p.updated_at DESC`)
    .all() as JoinedRow[];
  return rows.map(toEntry);
}

export function getEntry(id: string): CatalogEntry | null {
  const row = getDb().prepare(`${SELECT_JOINED} WHERE p.id = ?`).get(id) as JoinedRow | undefined;
  return row ? toEntry(row) : null;
}

export interface UpsertInput {
  id?: string;
  name: string;
  product: ProductDoc;
  templateId?: string;
  model?: string;
  lengthMm?: number;
  font?: string;
}

/** Insert or update a product + its label spec in one transaction. */
export function upsertEntry(input: UpsertInput): CatalogEntry {
  const id = input.id ?? newId();
  const ts = nowIso();

  tx((db) => {
    db.prepare(
      `INSERT INTO products (id, name, sku, active, created_at, updated_at)
       VALUES (?, ?, NULL, 1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`
    ).run(id, input.name, ts, ts);

    db.prepare(
      `INSERT INTO label_specs (product_id, product_doc, template_id, model, length_mm, font, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(product_id) DO UPDATE SET
         product_doc = excluded.product_doc,
         template_id = excluded.template_id,
         model       = excluded.model,
         length_mm   = excluded.length_mm,
         font        = excluded.font,
         updated_at  = excluded.updated_at`
    ).run(
      id,
      JSON.stringify(input.product),
      input.templateId ?? "62-endless",
      input.model ?? "QL-700",
      input.lengthMm ?? 42,
      input.font ?? "Lato",
      ts
    );
  });

  return getEntry(id)!;
}

/** Partial update. Only the provided fields change. */
export function patchEntry(id: string, patch: Partial<UpsertInput>): CatalogEntry | null {
  const existing = getEntry(id);
  if (!existing) return null;
  return upsertEntry({
    id,
    name: patch.name ?? existing.name,
    product: patch.product ?? existing.product,
    templateId: patch.templateId ?? existing.templateId,
    model: patch.model ?? existing.model,
    lengthMm: patch.lengthMm ?? existing.lengthMm,
    font: patch.font ?? existing.font,
  });
}

/** Deletes the product; label_specs, batches, prices and movements cascade. */
export function deleteEntry(id: string): boolean {
  const info = getDb().prepare("DELETE FROM products WHERE id = ?").run(id);
  return info.changes > 0;
}
