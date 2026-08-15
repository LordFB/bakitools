import ProductenClient from "@/components/ProductenClient";
import { listOverview } from "@/lib/products";

export const dynamic = "force-dynamic";

const LABELGEN_URL = `http://localhost:${process.env.BAKELABEL_PORT || 6601}`;

export default function ProductenPage() {
  return (
    <main className="page">
      <h1>Producten</h1>
      <p className="lede">
        Elk product is één etiket in Labelgen plus de commerciële cijfers hier. Etiketinhoud
        bewerk je in Labelgen; die wijziging is hier meteen zichtbaar.
      </p>

      <ProductenClient products={listOverview()} labelgenUrl={LABELGEN_URL} />

      <p className="hint">
        &quot;Etiket&quot; opent Labelgen met dit product geladen. Labelgen moet draaien — start het
        vanaf het overzicht.
      </p>
    </main>
  );
}
