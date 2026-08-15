import { NextRequest, NextResponse } from "next/server";
import { broodjesResult, deleteSale, listSales, recordSale } from "@/lib/recipes";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  if (!from || !to) {
    return NextResponse.json({ error: "Geef from en to op" }, { status: 400 });
  }
  return NextResponse.json({
    sales: listSales(from, to),
    result: broodjesResult(from, to),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    recipeId?: string;
    qty?: number;
    saleCents?: number;
    occurredAt?: string;
    note?: string;
  } | null;

  if (!body?.recipeId || typeof body.qty !== "number") {
    return NextResponse.json({ error: "recipeId en qty zijn verplicht" }, { status: 400 });
  }
  try {
    return NextResponse.json({
      sale: recordSale({
        recipeId: body.recipeId,
        qty: body.qty,
        saleCents: body.saleCents === undefined ? undefined : Math.round(body.saleCents),
        occurredAt: body.occurredAt,
        note: body.note,
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Boeken mislukt" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  if (!deleteSale(id)) {
    return NextResponse.json({ error: "Verkoop niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
