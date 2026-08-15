import { NextRequest, NextResponse } from "next/server";
import { createRecipe, deleteRecipe, listRecipes, updateRecipe } from "@/lib/recipes";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  return NextResponse.json({
    recipes: listRecipes({
      includeInactive: sp.get("includeInactive") === "1",
      from: from ?? undefined,
      to: to ?? undefined,
    }),
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    description?: string;
    saleCents?: number;
    ingredientIds?: string[];
  } | null;

  if (!body?.name || typeof body.saleCents !== "number") {
    return NextResponse.json({ error: "name en saleCents zijn verplicht" }, { status: 400 });
  }
  try {
    return NextResponse.json({
      recipe: createRecipe({
        name: body.name,
        description: body.description,
        saleCents: Math.round(body.saleCents),
        ingredientIds: body.ingredientIds,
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
    description?: string | null;
    saleCents?: number;
    active?: boolean;
    ingredientIds?: string[];
  } | null;

  if (!body?.id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  try {
    const updated = updateRecipe(body.id, {
      ...body,
      saleCents: body.saleCents === undefined ? undefined : Math.round(body.saleCents),
    });
    if (!updated) {
      return NextResponse.json({ error: "Broodje niet gevonden" }, { status: 404 });
    }
    return NextResponse.json({ recipe: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Opslaan mislukt" },
      { status: 400 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id ontbreekt" }, { status: 400 });
  }
  if (!deleteRecipe(id)) {
    return NextResponse.json({ error: "Broodje niet gevonden" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
