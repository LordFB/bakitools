import { NextRequest, NextResponse } from "next/server";
import { createLot, deleteLot, listLots, openLot, setLotState } from "@/lib/ingredients";
import { LOT_STATES } from "@/lib/types";
import type { LotState } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  return NextResponse.json({
    lots: listLots({
      includeResolved: sp.get("includeResolved") === "1",
      ingredientId: sp.get("ingredientId") ?? undefined,
    }),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    ingredientId?: string;
    costCents?: number;
    qty?: number;
    receivedOn?: string;
    bestBefore?: string;
    note?: string;
  } | null;

  if (!body?.ingredientId || typeof body.costCents !== "number" || !body.bestBefore) {
    return NextResponse.json(
      { error: "ingredientId, costCents en bestBefore zijn verplicht" },
      { status: 400 }
    );
  }
  try {
    return NextResponse.json({
      lot: createLot({
        ingredientId: body.ingredientId,
        costCents: Math.round(body.costCents),
        qty: body.qty,
        receivedOn: body.receivedOn,
        bestBefore: body.bestBefore,
        note: body.note,
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Inboeken mislukt" },
      { status: 400 }
    );
  }
}

/**
 * Two distinct actions on a lot: recording that it was opened (its clock
 * starts) and resolving it to used/wasted. Both are PATCH because both mutate
 * an existing lot.
 */
export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    action?: "open" | "state";
    openedOn?: string;
    state?: LotState;
    note?: string;
  } | null;

  if (!body?.id || !body.action) {
    return NextResponse.json({ error: "id en action zijn verplicht" }, { status: 400 });
  }

  if (body.action === "open") {
    const lot = openLot(body.id, body.openedOn);
    if (!lot) return NextResponse.json({ error: "Partij niet gevonden" }, { status: 404 });
    return NextResponse.json({ lot });
  }

  if (body.action === "state") {
    if (!body.state || !LOT_STATES.includes(body.state)) {
      return NextResponse.json(
        { error: `state moet een van ${LOT_STATES.join(", ")} zijn` },
        { status: 400 }
      );
    }
    const lot = setLotState(body.id, body.state, body.note);
    if (!lot) return NextResponse.json({ error: "Partij niet gevonden" }, { status: 404 });
    return NextResponse.json({ lot });
  }

  return NextResponse.json({ error: "Onbekende action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  if (!deleteLot(id)) {
    return NextResponse.json({ error: "Partij niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
