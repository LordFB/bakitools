import { NextRequest, NextResponse } from "next/server";
import { createProduct, deleteProduct, listOverview, updateProduct } from "@/lib/products";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ products: listOverview() });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    sku?: string | null;
  } | null;

  if (!body?.name) {
    return NextResponse.json({ error: "name is verplicht" }, { status: 400 });
  }
  try {
    return NextResponse.json({ product: createProduct({ name: body.name, sku: body.sku }) });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Aanmaken mislukt" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    name?: string;
    sku?: string | null;
    active?: boolean;
  } | null;

  if (!body?.id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  const updated = updateProduct(body.id, body);
  if (!updated) {
    return NextResponse.json({ error: "Product niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ product: updated });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  if (!deleteProduct(id)) {
    return NextResponse.json({ error: "Product niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
