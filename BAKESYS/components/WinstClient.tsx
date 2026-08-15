"use client";

import { useMemo, useState } from "react";
import { fmtEur, fmtPct, fmtQty, margin, unitCostCents } from "@/lib/money";
import type { ProductOverview } from "@/lib/types";

type SortKey = "name" | "cost" | "sale" | "margin" | "marginPct" | "stock";

interface Row {
  p: ProductOverview;
  cost: number | null;
  sale: number | null;
  marginCents: number | null;
  marginPct: number | null;
}

export default function WinstClient({ products }: { products: ProductOverview[] }) {
  // Thin margins are the point of this page, so lead with the worst.
  const [sort, setSort] = useState<SortKey>("marginPct");
  const [asc, setAsc] = useState(true);

  const rows: Row[] = useMemo(
    () =>
      products.map((p) => {
        const cost =
          p.cost_cents === null
            ? null
            : unitCostCents(p.cost_cents, p.cost_unit ?? "stuk", p.net_weight_g);
        const m = margin(p.sale_cents, cost);
        return { p, cost, sale: p.sale_cents, marginCents: m.cents, marginPct: m.pct };
      }),
    [products]
  );

  const sorted = useMemo(() => {
    const dir = asc ? 1 : -1;
    // Products with no cost or price can't be ranked; park them at the bottom
    // whichever way the sort runs.
    const nullLast = (v: number | null) => (v === null ? Number.POSITIVE_INFINITY * dir : v);
    return [...rows].sort((a, b) => {
      switch (sort) {
        case "name":
          return dir * a.p.name.localeCompare(b.p.name, "nl");
        case "cost":
          return dir * (nullLast(a.cost) - nullLast(b.cost));
        case "sale":
          return dir * (nullLast(a.sale) - nullLast(b.sale));
        case "margin":
          return dir * (nullLast(a.marginCents) - nullLast(b.marginCents));
        case "marginPct":
          return dir * (nullLast(a.marginPct) - nullLast(b.marginPct));
        case "stock":
          return dir * (a.p.stock_qty - b.p.stock_qty);
      }
    });
  }, [rows, sort, asc]);

  function head(key: SortKey, label: string, num = false) {
    const active = sort === key;
    return (
      <th
        className={`sortable${num ? " num" : ""}`}
        onClick={() => {
          if (active) setAsc(!asc);
          else {
            setSort(key);
            setAsc(key === "name");
          }
        }}
      >
        {label}
        {active ? (asc ? " ▲" : " ▼") : ""}
      </th>
    );
  }

  const priced = rows.filter((r) => r.marginCents !== null);
  const avgPct =
    priced.length > 0
      ? priced.reduce((s, r) => s + (r.marginPct ?? 0), 0) / priced.length
      : null;
  const stockValue = products.reduce((s, p) => s + p.stock_value_cents, 0);

  return (
    <>
      <div className="stat-grid">
        <div className="stat">
          <div className="k">Producten met marge</div>
          <div className="v">
            {priced.length}
            <span className="muted" style={{ fontSize: 14, fontWeight: 600 }}>
              {" "}
              / {products.length}
            </span>
          </div>
          <div className="foot">rest mist inkoop- of verkoopprijs</div>
        </div>
        <div className="stat">
          <div className="k">Gemiddelde marge</div>
          <div className={`v ${avgPct !== null && avgPct < 0 ? "bad" : "good"}`}>
            {fmtPct(avgPct)}
          </div>
          <div className="foot">ongewogen gemiddelde</div>
        </div>
        <div className="stat">
          <div className="k">Voorraadwaarde</div>
          <div className="v">{fmtEur(stockValue)}</div>
          <div className="foot">tegen inkoopprijs</div>
        </div>
      </div>

      <div className="card">
        <h2>Marge per product</h2>
        <p className="sub">
          Klik op een kolom om te sorteren. Standaard staat de dunste marge boven.
        </p>
        {rows.length === 0 ? (
          <div className="empty">Nog geen producten.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  {head("name", "Product")}
                  {head("cost", "Inkoop", true)}
                  {head("sale", "Verkoop", true)}
                  {head("margin", "Marge", true)}
                  {head("marginPct", "Marge %", true)}
                  {head("stock", "Voorraad", true)}
                  <th className="num">Voorraadwaarde</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map(({ p, cost, sale, marginCents, marginPct }) => (
                  <tr key={p.id}>
                    <td className="strong">{p.name}</td>
                    <td className="num nowrap">{fmtEur(cost)}</td>
                    <td className="num nowrap">{fmtEur(sale)}</td>
                    <td className="num nowrap">
                      {marginCents === null ? (
                        <span className="muted">—</span>
                      ) : (
                        <span className={marginCents >= 0 ? "pos" : "neg"}>
                          {fmtEur(marginCents)}
                        </span>
                      )}
                    </td>
                    <td className="num nowrap">
                      {marginPct === null ? (
                        <span className="muted">—</span>
                      ) : (
                        <span className={marginPct >= 0 ? "pos" : "neg"}>{fmtPct(marginPct)}</span>
                      )}
                    </td>
                    <td className="num">{fmtQty(p.stock_qty)}</td>
                    <td className="num nowrap">{fmtEur(p.stock_value_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint">
          Inkoopprijzen per kg worden omgerekend naar prijs per stuk met het nettogewicht van het
          etiket.
        </p>
      </div>
    </>
  );
}
