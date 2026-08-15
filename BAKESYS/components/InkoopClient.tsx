"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import Sparkline from "@/components/Sparkline";
import { fmtDateNl, fmtEur, fmtPct } from "@/lib/money";
import type { ProductOverview, PurchasePrice } from "@/lib/types";

export interface PriceRow {
  product: ProductOverview;
  history: PurchasePrice[];
}

export default function InkoopClient({ rows, today }: { rows: PriceRow[]; today: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [openFor, setOpenFor] = useState<string | null>(null);

  // form state for the row being edited
  const [euro, setEuro] = useState("");
  const [unit, setUnit] = useState<"stuk" | "kg">("stuk");
  const [validFrom, setValidFrom] = useState(today);
  const [note, setNote] = useState("");

  function openRow(r: PriceRow) {
    setOpenFor(r.product.id);
    const latest = r.history[r.history.length - 1];
    setEuro(latest ? (latest.price_cents / 100).toFixed(2).replace(".", ",") : "");
    setUnit(latest?.unit === "kg" ? "kg" : "stuk");
    setValidFrom(today);
    setNote("");
    setMsg(null);
  }

  async function save(e: React.FormEvent, productId: string) {
    e.preventDefault();
    // Accept both Dutch comma and dot decimals.
    const cents = Math.round(Number(euro.replace(",", ".")) * 100);
    if (!Number.isFinite(cents) || cents < 0) {
      setMsg({ text: "Vul een geldig bedrag in.", ok: false });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/prices", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, priceCents: cents, unit, validFrom, note }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ text: data.error ?? "Opslaan mislukt", ok: false });
        return;
      }
      setMsg({ text: "Nieuwe inkoopprijs vastgelegd.", ok: true });
      setOpenFor(null);
      router.refresh();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Opslaan mislukt", ok: false });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <p className="sub">
          Een prijswijziging voegt een nieuwe regel toe; de oude prijzen blijven bewaard zodat je
          het verloop ziet.
        </p>
        {rows.length === 0 ? (
          <div className="empty">Nog geen producten.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Huidige inkoop</th>
                  <th>Sinds</th>
                  <th className="num">Verloop</th>
                  <th className="num">Wijziging</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const h = r.history;
                  const latest = h[h.length - 1] ?? null;
                  const prev = h.length >= 2 ? h[h.length - 2] : null;
                  const change =
                    latest && prev && prev.price_cents > 0
                      ? ((latest.price_cents - prev.price_cents) / prev.price_cents) * 100
                      : null;
                  const isOpen = openFor === r.product.id;

                  return (
                    <Fragment key={r.product.id}>
                      <tr>
                        <td className="strong">{r.product.name}</td>
                        <td className="num nowrap">
                          {latest ? (
                            <>
                              {fmtEur(latest.price_cents)}
                              <span className="muted"> /{latest.unit}</span>
                            </>
                          ) : (
                            <span className="muted">niet ingesteld</span>
                          )}
                        </td>
                        <td className="nowrap muted">
                          {latest ? fmtDateNl(latest.valid_from) : "—"}
                        </td>
                        <td className="num">
                          <Sparkline values={h.map((p) => p.price_cents)} />
                        </td>
                        <td className="num nowrap">
                          {change === null ? (
                            <span className="muted">—</span>
                          ) : (
                            <span className={change > 0 ? "neg" : change < 0 ? "pos" : "muted"}>
                              {change > 0 ? "+" : ""}
                              {fmtPct(change)}
                            </span>
                          )}
                        </td>
                        <td className="right nowrap">
                          <button className="btn btn-ghost btn-sm" onClick={() => openRow(r)}>
                            {latest ? "Wijzigen" : "Instellen"}
                          </button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={6} style={{ background: "#fffdf7" }}>
                            <form className="inline-form" onSubmit={(e) => save(e, r.product.id)}>
                              <div className="field">
                                <label>Inkoopprijs (€)</label>
                                <input
                                  value={euro}
                                  onChange={(e) => setEuro(e.target.value)}
                                  placeholder="0,52"
                                  inputMode="decimal"
                                  autoFocus
                                />
                              </div>
                              <div className="field">
                                <label>Per</label>
                                <select
                                  value={unit}
                                  onChange={(e) => setUnit(e.target.value as "stuk" | "kg")}
                                >
                                  <option value="stuk">stuk</option>
                                  <option value="kg">kg</option>
                                </select>
                              </div>
                              <div className="field">
                                <label>Geldig vanaf</label>
                                <input
                                  type="date"
                                  value={validFrom}
                                  onChange={(e) => setValidFrom(e.target.value)}
                                />
                              </div>
                              <div className="field grow" style={{ minWidth: 160 }}>
                                <label>Notitie</label>
                                <input
                                  value={note}
                                  onChange={(e) => setNote(e.target.value)}
                                  placeholder="bijv. leverancier of actie"
                                />
                              </div>
                              <button className="btn btn-primary" disabled={busy}>
                                Vastleggen
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost"
                                onClick={() => setOpenFor(null)}
                              >
                                Annuleren
                              </button>
                            </form>

                            {h.length > 0 && (
                              <div style={{ marginTop: 12 }}>
                                <div className="sub-h">Prijshistorie</div>
                                <table className="tbl">
                                  <thead>
                                    <tr>
                                      <th>Vanaf</th>
                                      <th className="num">Prijs</th>
                                      <th>Per</th>
                                      <th>Notitie</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {[...h].reverse().map((p) => (
                                      <tr key={p.id}>
                                        <td className="nowrap">{fmtDateNl(p.valid_from)}</td>
                                        <td className="num nowrap">{fmtEur(p.price_cents)}</td>
                                        <td className="muted">{p.unit}</td>
                                        <td className="muted">{p.note || "—"}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
