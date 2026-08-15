import { NextRequest, NextResponse } from "next/server";
import { priceHistory, setPrice } from "@/lib/prices";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const productId = new URL(req.url).searchParams.get("productId");
  if (!productId) {
    return NextResponse.json({ error: "productId ontbreekt" }, { status: 400 });
  }
  return NextResponse.json({ prices: priceHistory(productId) });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    productId?: string;
    priceCents?: number;
    unit?: "stuk" | "kg";
    validFrom?: string;
    note?: string;
  } | null;

  if (!body?.productId || typeof body.priceCents !== "number") {
    return NextResponse.json({ error: "productId en priceCents zijn verplicht" }, { status: 400 });
  }
  try {
    const price = setPrice({
      productId: body.productId,
      priceCents: Math.round(body.priceCents),
      unit: body.unit === "kg" ? "kg" : "stuk",
      validFrom: body.validFrom,
      note: body.note,
    });
    return NextResponse.json({ price });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Opslaan mislukt" },
      { status: 400 }
    );
  }
}
