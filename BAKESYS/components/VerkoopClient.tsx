"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDateNl, fmtEur, fmtQty } from "@/lib/money";
import type { RecipeOverview } from "@/lib/types";
import type { SaleRow } from "@/lib/recipes";

/**
 * Sales entry. A sandwich is made on request, so a sale is the whole event —
 * there is no batch to draw down and nothing to reserve beforehand.
 */
export default function VerkoopClient({
  recipes,
  sales,
  from,
  to,
  today,
}: {
  recipes: RecipeOverview[];
  sales: SaleRow[];
  from: string;
  to: string;
  today: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [recipeId, setRecipeId] = useState(recipes[0]?.id ?? "");
  const [qty, setQty] = useState(1);
  const [occurredOn, setOccurredOn] = useState(today);

  async function send(url: string, method: "POST" | "DELETE", body?: unknown): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ text: data.error ?? "Actie mislukt", ok: false });
        return false;
      }
      router.refresh();
      return true;
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Actie mislukt", ok: false });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addSale(e: React.FormEvent) {
    e.preventDefault();
    if (!recipeId) {
      setMsg({ text: "Kies eerst een broodje.", ok: false });
      return;
    }
    // Midday, so the row lands on the chosen date regardless of timezone.
    const ok = await send("/api/sales", "POST", {
      recipeId,
      qty,
      occurredAt: `${occurredOn}T12:00:00.000Z`,
    });
    if (ok) {
      const r = recipes.find((x) => x.id === recipeId);
      setMsg({ text: `${fmtQty(qty)} × ${r?.name ?? "broodje"} geboekt.`, ok: true });
      setQty(1);
    }
  }

  const selected = recipes.find((r) => r.id === recipeId);
  const total = sales.reduce((s, r) => s + r.total_cents, 0);
  const totalQty = sales.reduce((s, r) => s + r.qty, 0);

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <h2>Verkoop boeken</h2>
        <p className="sub">
          De prijs van het broodje wordt vastgelegd bij de verkoop — later herprijzen verandert deze
          omzet niet.
        </p>
        <form className="inline-form" onSubmit={addSale}>
          <div className="field grow" style={{ minWidth: 220 }}>
            <label>Broodje</label>
            <select value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
              {recipes.length === 0 && <option value="">Geen broodjes op het menu</option>}
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {fmtEur(r.sale_cents)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Aantal</label>
            <input
              type="number"
              min={1}
              step={1}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Datum</label>
            <input type="date" value={occurredOn} onChange={(e) => setOccurredOn(e.target.value)} />
          </div>
          <button className="btn btn-primary" disabled={busy || !recipeId}>
            Boeken
          </button>
        </form>
        {selected && selected.missing.length > 0 && (
          <p className="hint">
            Let op: {selected.missing.join(", ")} {selected.missing.length === 1 ? "is" : "zijn"}{" "}
            niet op voorraad.
          </p>
        )}
      </div>

      <div className="card">
        <h2>Verkopen — {fmtDateNl(from)} t/m {fmtDateNl(to)}</h2>
        <p className="sub">
          {fmtQty(totalQty)} broodje(s) verkocht, samen {fmtEur(total)}.
        </p>
        {sales.length === 0 ? (
          <div className="empty">Geen verkopen in deze periode.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Broodje</th>
                  <th className="num">Aantal</th>
                  <th className="num">Stukprijs</th>
                  <th className="num">Totaal</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="nowrap muted">{fmtDateNl(s.occurred_at.slice(0, 10))}</td>
                    <td className="strong">{s.recipe_name}</td>
                    <td className="num">{fmtQty(s.qty)}</td>
                    <td className="num nowrap">{fmtEur(s.sale_cents)}</td>
                    <td className="num nowrap strong">{fmtEur(s.total_cents)}</td>
                    <td className="right">
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => {
                          if (confirm("Deze verkoop verwijderen?")) {
                            send(`/api/sales?id=${encodeURIComponent(s.id)}`, "DELETE");
                          }
                        }}
                      >
                        Verwijderen
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
