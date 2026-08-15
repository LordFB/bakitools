import { NextRequest, NextResponse } from "next/server";
import { createBatch, listBatches } from "@/lib/inventory";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  return NextResponse.json({
    batches: listBatches({
      includeEmpty: sp.get("includeEmpty") === "1",
      productId: sp.get("productId") ?? undefined,
    }),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    productId?: string;
    qty?: number;
    lot?: string;
    producedOn?: string;
    bestBefore?: string;
    unitCostCents?: number;
  } | null;

  if (!body?.productId || typeof body.qty !== "number") {
    return NextResponse.json({ error: "productId en qty zijn verplicht" }, { status: 400 });
  }
  try {
    return NextResponse.json({ batch: createBatch(body as Required<typeof body>) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Aanmaken mislukt" },
      { status: 400 }
    );
  }
}
