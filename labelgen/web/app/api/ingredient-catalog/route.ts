import { NextRequest, NextResponse } from "next/server";
import { ALLERGENS } from "@/lib/types";
import { listIngredientCatalog, saveIngredientCatalog } from "@/lib/ingredientCatalog";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ ingredients: listIngredientCatalog() });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { name?: unknown; allergen?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const allergen = typeof body?.allergen === "string" ? body.allergen.trim() : "";
  if (!name || name.length > 160) {
    return NextResponse.json({ error: "ingrediëntnaam is verplicht en mag maximaal 160 tekens zijn" }, { status: 400 });
  }
  if (allergen && !ALLERGENS.some((entry) => entry.id === allergen)) {
    return NextResponse.json({ error: "onbekend allergeen" }, { status: 400 });
  }
  return NextResponse.json({ ingredient: saveIngredientCatalog(name, allergen) });
}
