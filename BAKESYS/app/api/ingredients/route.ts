import { NextRequest, NextResponse } from "next/server";
import {
  createIngredient,
  deleteIngredient,
  listIngredients,
  updateIngredient,
} from "@/lib/ingredients";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  return NextResponse.json({
    ingredients: listIngredients({ includeInactive: sp.get("includeInactive") === "1" }),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    unitLabel?: string;
    supplierId?: string | null;
  } | null;

  if (!body?.name) {
    return NextResponse.json({ error: "name is verplicht" }, { status: 400 });
  }
  try {
    return NextResponse.json({
      ingredient: createIngredient({
        name: body.name,
        unitLabel: body.unitLabel,
        supplierId: body.supplierId,
      }),
    });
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
    unitLabel?: string;
    supplierId?: string | null;
    active?: boolean;
  } | null;

  if (!body?.id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  const updated = updateIngredient(body.id, body);
  if (!updated) {
    return NextResponse.json({ error: "Ingrediënt niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ingredient: updated });
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  if (!deleteIngredient(id)) {
    return NextResponse.json({ error: "Ingrediënt niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
