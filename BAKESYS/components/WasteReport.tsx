import { fmtEur, fmtQty } from "@/lib/money";
import type { WasteRow } from "@/lib/inventory";

export default function WasteReport({ rows, days }: { rows: WasteRow[]; days: number }) {
  const totalCost = rows.reduce((s, r) => s + r.cost_cents, 0);
  const totalQty = rows.reduce((s, r) => s + r.qty, 0);

  return (
    <div className="card">
      <h2>Derving — laatste {days} dagen</h2>
      <p className="sub">Afgeschreven voorraad, gewaardeerd tegen de inkoopprijs bij inboeken.</p>
      {rows.length === 0 ? (
        <div className="empty">Niets afgeschreven in deze periode.</div>
      ) : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Product</th>
                <th>Reden</th>
                <th className="num">Aantal</th>
                <th className="num">Kosten</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.product_id}-${r.reason}`}>
                  <td className="strong">{r.product_name}</td>
                  <td className="muted">{r.reason}</td>
                  <td className="num">{fmtQty(r.qty)}</td>
                  <td className="num neg">{fmtEur(r.cost_cents)}</td>
                </tr>
              ))}
              <tr>
                <td className="strong">Totaal</td>
                <td></td>
                <td className="num strong">{fmtQty(totalQty)}</td>
                <td className="num neg">{fmtEur(totalCost)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
