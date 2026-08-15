import { wastedLots } from "@/lib/ingredients";
import { fmtEur, fmtQty } from "@/lib/money";
import { broodjesResult, defaultRange, listRecipes } from "@/lib/recipes";

export const dynamic = "force-dynamic";

/**
 * Belegde broodjes, tied to one number: earned minus spent over a window.
 *
 * Spend is cash-basis, by purchase date — a week with a big delivery looks
 * worse and the following weeks look better. Derving is a diagnostic that sits
 * *inside* spend; it explains a bad number and is never subtracted again.
 */
export default function FinancieelPage() {
  const { from, to } = defaultRange();
  const result = broodjesResult(from, to);
  const wasted = wastedLots(from, to);
  const recipes = listRecipes({ from, to })
    .filter((r) => r.sold_qty > 0)
    .sort((a, b) => b.revenue_cents - a.revenue_cents);

  const positive = result.net_cents >= 0;

  return (
    <main className="page">
      <h1>Resultaat</h1>
      <p className="lede">
        Belegde broodjes over de laatste 30 dagen: wat de broodjes opbrachten, min wat de
        ingrediënten kostten.
      </p>

      <div className="card">
        <h2>Verdiend min uitgegeven</h2>
        <p className="sub">
          Inkoop telt op de dag dat er betaald is. Een grote bestelling drukt daarom één periode en
          verlicht de volgende.
        </p>
        <div className="stat-grid">
          <div className="stat">
            <div className="k">Verdiend</div>
            <div className="v good">{fmtEur(result.earned_cents)}</div>
            <div className="foot">{fmtQty(result.sold_qty)} broodje(s) verkocht</div>
          </div>
          <div className="stat">
            <div className="k">Uitgegeven</div>
            <div className="v neg">{fmtEur(result.spent_cents)}</div>
            <div className="foot">ingrediënten ingekocht</div>
          </div>
          <div className="stat">
            <div className="k">Resultaat</div>
            <div className={`v ${positive ? "good" : "bad"}`}>{fmtEur(result.net_cents)}</div>
            <div className="foot">verdiend min uitgegeven</div>
          </div>
          <div className="stat">
            <div className="k">Weggegooid</div>
            <div className={`v ${result.wasted_cents > 0 ? "bad" : "good"}`}>
              {fmtEur(result.wasted_cents)}
            </div>
            <div className="foot">{result.wasted_lots} partij(en) — zit al in uitgegeven</div>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Omzet per broodje</h2>
        <p className="sub">Wat er verkocht is in deze periode, tegen de prijs van dat moment.</p>
        {recipes.length === 0 ? (
          <div className="empty">Geen verkopen in deze periode.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Broodje</th>
                  <th className="num">Verkocht</th>
                  <th className="num">Omzet</th>
                </tr>
              </thead>
              <tbody>
                {recipes.map((r) => (
                  <tr key={r.id}>
                    <td className="strong">{r.name}</td>
                    <td className="num">{fmtQty(r.sold_qty)}</td>
                    <td className="num nowrap">{fmtEur(r.revenue_cents)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="strong">Totaal</td>
                  <td className="num strong">{fmtQty(result.sold_qty)}</td>
                  <td className="num strong nowrap">{fmtEur(result.earned_cents)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Weggegooide partijen</h2>
        <p className="sub">
          Ingrediënten die de prullenbak in gingen, geteld op de dag dat je ze afschreef.
        </p>
        {wasted.length === 0 ? (
          <div className="empty">Niets weggegooid in deze periode. 🎉</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Ingrediënt</th>
                  <th className="num">Partijen</th>
                  <th className="num">Kosten</th>
                </tr>
              </thead>
              <tbody>
                {wasted.map((w) => (
                  <tr key={w.ingredient_id}>
                    <td className="strong">{w.ingredient_name}</td>
                    <td className="num">{w.lots}</td>
                    <td className="num neg nowrap">{fmtEur(w.cost_cents)}</td>
                  </tr>
                ))}
                <tr>
                  <td className="strong">Totaal</td>
                  <td className="num strong">{result.wasted_lots}</td>
                  <td className="num neg strong nowrap">{fmtEur(result.wasted_cents)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
