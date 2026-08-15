import VoorraadClient from "@/components/VoorraadClient";
import WasteReport from "@/components/WasteReport";
import { today } from "@/lib/db";
import { listBatches, wasteReport } from "@/lib/inventory";
import { addDaysIso } from "@/lib/money";
import { listOverview } from "@/lib/products";

export const dynamic = "force-dynamic";

export default function VoorraadPage() {
  const t = today();
  return (
    <main className="page">
      <h1>Voorraad</h1>
      <p className="lede">Partijen met houdbaarheidsdatum, en wat je hebt moeten afschrijven.</p>

      <VoorraadClient
        products={listOverview().filter((p) => p.active === 1)}
        batches={listBatches()}
        today={t}
      />

      <WasteReport rows={wasteReport(addDaysIso(t, -30), t)} days={30} />
    </main>
  );
}
