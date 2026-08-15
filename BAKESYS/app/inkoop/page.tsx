import InkoopClient, { type PriceRow } from "@/components/InkoopClient";
import { today } from "@/lib/db";
import { allHistories } from "@/lib/prices";
import { listOverview } from "@/lib/products";

export const dynamic = "force-dynamic";

export default function InkoopPage() {
  const histories = allHistories();
  const rows: PriceRow[] = listOverview().map((product) => ({
    product,
    history: histories.get(product.id) ?? [],
  }));

  return (
    <main className="page">
      <h1>Inkoop</h1>
      <p className="lede">
        Wat je aan de leverancier betaalt, en hoe die prijs zich over de tijd ontwikkelt.
      </p>
      <InkoopClient rows={rows} today={today()} />
    </main>
  );
}
