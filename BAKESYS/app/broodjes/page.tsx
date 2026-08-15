import BroodjesClient from "@/components/BroodjesClient";
import { listIngredients } from "@/lib/ingredients";
import { listRecipes } from "@/lib/recipes";

export const dynamic = "force-dynamic";

export default function BroodjesPage() {
  return (
    <main className="page">
      <h1>Belegde broodjes</h1>
      <p className="lede">
        Het menu. Wat erop staat en wat erop gaat — broodjes worden op bestelling gemaakt.
      </p>
      <BroodjesClient recipes={listRecipes()} ingredients={listIngredients()} />
    </main>
  );
}
