import { NextRequest, NextResponse } from "next/server";
import { readCatalog, writeCatalog, nowIso } from "@/lib/catalog";
import type { CatalogEntry } from "@/lib/types";
import crypto from "crypto";
import { DEFAULT_TEMPLATE_ID } from "@/lib/labelFormat";

export async function GET() {
  return NextResponse.json({ entries: readCatalog() });
}

export async function POST(req: NextRequest) {
  const body = parseJson(await req.text(), null) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) {
    return NextResponse.json({ error: "Geef een naam op" }, { status: 400 });
  }
  if (!body?.product || typeof body.product !== "object") {
    return NextResponse.json({ error: "Productgegevens ontbreken" }, { status: 400 });
  }
  const ts = nowIso();
  const entry = {
    id: crypto.randomUUID(),
    name,
    product: body.product as CatalogEntry["product"],
    templateId: typeof body.templateId === "string" ? body.templateId : DEFAULT_TEMPLATE_ID,
    model: typeof body.model === "string" ? body.model : "QL-700",
    lengthMm: typeof body.lengthMm === "number" ? body.lengthMm : 42,
    font: typeof body.font === "string" ? body.font : "Lato",
    createdAt: ts,
    updatedAt: ts,
  };
  // Upsert just the new entry; writeCatalog never touches rows it wasn't given,
  // so a concurrent save from BAKESYS cannot be clobbered here.
  writeCatalog([entry]);
  return NextResponse.json({ entry });
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
