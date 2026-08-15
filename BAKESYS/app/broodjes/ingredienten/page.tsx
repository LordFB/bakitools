import IngredientenClient from "@/components/IngredientenClient";
import { today } from "@/lib/db";
import { listIngredients, listLots } from "@/lib/ingredients";

export const dynamic = "force-dynamic";

export default function IngredientenPage() {
  return (
    <main className="page">
      <h1>Ingrediënten</h1>
      <p className="lede">
        Wat er is ingekocht voor de broodjes, en wanneer het over datum gaat.
      </p>
      <IngredientenClient
        ingredients={listIngredients()}
        lots={listLots()}
        today={today()}
      />
    </main>
  );
}
