import Link from "next/link";
import ToolTiles from "@/components/ToolTiles";
import { dashboardStats, listBatches } from "@/lib/inventory";
import { fmtDateNl, fmtEur, fmtQty } from "@/lib/money";

export const dynamic = "force-dynamic";

export default function Dashboard() {
  const stats = dashboardStats();
  // Anything already expired or expiring within two days, most urgent first.
  const urgent = listBatches().filter((b) => b.status !== "ok").slice(0, 8);

  return (
    <main className="page">
      <h1>Overzicht</h1>
      <p className="lede">Voorraad, houdbaarheid en winst van de bakkerij in één oogopslag.</p>

      <div className="stat-grid">
        <div className="stat">
          <div className="k">Producten</div>
          <div className="v">{stats.products}</div>
          <div className="foot">actief in de catalogus</div>
        </div>
        <div className="stat">
          <div className="k">Voorraad</div>
          <div className="v">{fmtQty(stats.stock_qty)}</div>
          <div className="foot">stuks over alle partijen</div>
        </div>
        <div className="stat">
          <div className="k">Voorraadwaarde</div>
          <div className="v">{fmtEur(stats.stock_value_cents)}</div>
          <div className="foot">tegen inkoopprijs</div>
        </div>
        <div className="stat">
          <div className="k">Verloopt binnenkort</div>
          <div className={`v ${stats.expiring_soon > 0 ? "warn" : ""}`}>{stats.expiring_soon}</div>
          <div className="foot">partijen binnen 2 dagen</div>
        </div>
        <div className="stat">
          <div className="k">Verlopen</div>
          <div className={`v ${stats.expired > 0 ? "bad" : "good"}`}>{stats.expired}</div>
          <div className="foot">partijen met voorraad</div>
        </div>
        <div className="stat">
          <div className="k">Derving deze week</div>
          <div className={`v ${stats.waste_week_cents > 0 ? "bad" : "good"}`}>
            {fmtEur(stats.waste_week_cents)}
          </div>
          <div className="foot">afgeschreven, laatste 7 dagen</div>
        </div>
      </div>

      <div className="card">
        <h2>Tools</h2>
        <p className="sub">BAKESYS start de losse tools; ze delen dezelfde database.</p>
        <ToolTiles />
      </div>

      <div className="card">
        <h2>Aandacht nodig</h2>
        <p className="sub">Partijen die verlopen zijn of binnen twee dagen verlopen.</p>
        {urgent.length === 0 ? (
          <div className="empty">Niets dat aandacht vraagt. 🎉</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Partij</th>
                  <th className="num">Aantal</th>
                  <th>THT/TGT</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {urgent.map((b) => (
                  <tr key={b.id} className={b.status === "expired" ? "row-expired" : "row-soon"}>
                    <td className="strong">{b.product_name}</td>
                    <td className="muted">{b.lot || "—"}</td>
                    <td className="num">{fmtQty(b.qty_remaining)}</td>
                    <td className="nowrap">
                      {b.date_type} {fmtDateNl(b.best_before)}
                    </td>
                    <td>
                      <span className={`pill ${b.status === "expired" ? "pill-err" : "pill-warn"}`}>
                        {b.status === "expired"
                          ? `${Math.abs(b.days_left)} dag(en) over datum`
                          : b.days_left === 0
                            ? "vandaag"
                            : `nog ${b.days_left} dag(en)`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ marginTop: 12 }}>
          <Link className="btn btn-ghost btn-sm" href="/voorraad">
            Naar voorraad
          </Link>
        </div>
      </div>
    </main>
  );
}
