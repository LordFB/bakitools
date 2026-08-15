import WinstClient from "@/components/WinstClient";
import { listOverview } from "@/lib/products";

export const dynamic = "force-dynamic";

export default function WinstPage() {
  return (
    <main className="page">
      <h1>Winst</h1>
      <p className="lede">
        Inkoop tegenover verkoop, per product. Wat er te dun bij staat, valt hier meteen op.
      </p>
      <WinstClient products={listOverview()} />
    </main>
  );
}
