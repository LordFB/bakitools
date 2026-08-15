import VerkoopClient from "@/components/VerkoopClient";
import { today } from "@/lib/db";
import { defaultRange, listRecipes, listSales } from "@/lib/recipes";

export const dynamic = "force-dynamic";

export default function VerkoopPage() {
  const { from, to } = defaultRange();
  return (
    <main className="page">
      <h1>Verkoop</h1>
      <p className="lede">Wat er over de toonbank ging, en wat het opbracht.</p>
      <VerkoopClient
        recipes={listRecipes({ from, to })}
        sales={listSales(from, to)}
        from={from}
        to={to}
        today={today()}
      />
    </main>
  );
}
