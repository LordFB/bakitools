import { NextRequest, NextResponse } from "next/server";
import { writeCatalog, deleteEntry, findEntry, nowIso } from "@/lib/catalog";

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const body = parseJson(await req.text(), null) as Record<string, unknown> | null;
  // Fetch just this entry rather than the whole list: writeCatalog only upserts
  // what it is handed, so a single-entry save cannot disturb other rows.
  const entry = findEntry(params.id);
  if (!entry) {
    return NextResponse.json({ error: "Etiket niet gevonden" }, { status: 404 });
  }
  if (typeof body?.name === "string" && body.name.trim()) entry.name = body.name.trim();
  if (body?.product && typeof body.product === "object") entry.product = body.product as never;
  if (typeof body?.templateId === "string") entry.templateId = body.templateId;
  if (typeof body?.model === "string") entry.model = body.model;
  if (typeof body?.lengthMm === "number") entry.lengthMm = body.lengthMm;
  if (typeof body?.font === "string") entry.font = body.font;
  entry.updatedAt = nowIso();
  writeCatalog([entry]);
  return NextResponse.json({ entry });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  if (!deleteEntry(params.id)) {
    return NextResponse.json({ error: "Etiket niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}

function parseJson<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}
