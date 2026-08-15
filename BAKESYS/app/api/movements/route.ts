import { NextRequest, NextResponse } from "next/server";
import { applyMovement, listMovements, wasteReport } from "@/lib/inventory";
import type { MovementKind } from "@/lib/types";

export const dynamic = "force-dynamic";

const KINDS: MovementKind[] = ["intake", "sale", "waste", "adjustment"];

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const batchId = sp.get("batchId");
  if (batchId) return NextResponse.json({ movements: listMovements(batchId) });

  const from = sp.get("from");
  const to = sp.get("to");
  if (from && to) return NextResponse.json({ waste: wasteReport(from, to) });

  return NextResponse.json({ error: "Geef batchId, of from en to op" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    batchId?: string;
    kind?: MovementKind;
    qty?: number;
    reason?: string;
  } | null;

  if (!body?.batchId || !body.kind || typeof body.qty !== "number") {
    return NextResponse.json({ error: "batchId, kind en qty zijn verplicht" }, { status: 400 });
  }
  if (!KINDS.includes(body.kind)) {
    return NextResponse.json({ error: `kind moet een van ${KINDS.join(", ")} zijn` }, { status: 400 });
  }
  try {
    const batch = applyMovement(body.batchId, body.kind, body.qty, body.reason);
    return NextResponse.json({ batch });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Boeking mislukt" },
      { status: 400 }
    );
  }
}
