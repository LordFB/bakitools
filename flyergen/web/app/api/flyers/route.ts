import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { nowIso } from "@/lib/db";
import { sanitizeFlyer } from "@/lib/defaultFlyer";
import { readFlyers, writeFlyer } from "@/lib/flyers";

export async function GET() {
  return NextResponse.json({ entries: readFlyers() });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> | null = null;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name) return NextResponse.json({ error: "Geef een naam op" }, { status: 400 });
  if (!body?.doc || typeof body.doc !== "object") {
    return NextResponse.json({ error: "Flyergegevens ontbreken" }, { status: 400 });
  }

  const ts = nowIso();
  const entry = {
    // Een meegegeven id betekent "sla deze flyer opnieuw op"; anders een nieuwe.
    id: typeof body.id === "string" && body.id ? body.id : crypto.randomUUID(),
    name,
    doc: sanitizeFlyer(body.doc),
    createdAt: typeof body.createdAt === "string" ? body.createdAt : ts,
    updatedAt: ts,
  };
  writeFlyer(entry);
  return NextResponse.json({ entry });
}
