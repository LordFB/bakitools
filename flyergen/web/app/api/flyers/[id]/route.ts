import { NextRequest, NextResponse } from "next/server";
import { nowIso } from "@/lib/db";
import { sanitizeFlyer } from "@/lib/defaultFlyer";
import { deleteFlyer, findFlyer, writeFlyer } from "@/lib/flyers";

interface Ctx {
  params: { id: string };
}

export async function GET(_req: NextRequest, { params }: Ctx) {
  const entry = findFlyer(params.id);
  if (!entry) return NextResponse.json({ error: "Flyer niet gevonden" }, { status: 404 });
  return NextResponse.json({ entry });
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const existing = findFlyer(params.id);
  if (!existing) return NextResponse.json({ error: "Flyer niet gevonden" }, { status: 404 });

  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const entry = {
    ...existing,
    name: typeof body?.name === "string" && body.name.trim() ? body.name.trim() : existing.name,
    doc: body?.doc ? sanitizeFlyer(body.doc) : existing.doc,
    updatedAt: nowIso(),
  };
  writeFlyer(entry);
  return NextResponse.json({ entry });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const removed = deleteFlyer(params.id);
  if (!removed) return NextResponse.json({ error: "Flyer niet gevonden" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
