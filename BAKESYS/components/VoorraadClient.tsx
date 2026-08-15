"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDateNl, fmtEur, fmtQty } from "@/lib/money";
import type { BatchOverview, ProductOverview } from "@/lib/types";
import { WASTE_REASONS } from "@/lib/types";

export default function VoorraadClient({
  products,
  batches,
  today,
}: {
  products: ProductOverview[];
  batches: BatchOverview[];
  today: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // intake form
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [qty, setQty] = useState(12);
  const [lot, setLot] = useState("");
  const [producedOn, setProducedOn] = useState(today);
  const [bestBefore, setBestBefore] = useState("");

  // waste dialog
  const [wasteFor, setWasteFor] = useState<BatchOverview | null>(null);
  const [wasteQty, setWasteQty] = useState(1);
  const [wasteReason, setWasteReason] = useState<string>(WASTE_REASONS[0]);

  async function post(url: string, body: unknown): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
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

  async function addBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!productId) {
      setMsg({ text: "Kies eerst een product.", ok: false });
      return;
    }
    const ok = await post("/api/batches", {
      productId,
      qty,
      lot: lot || undefined,
      producedOn,
      bestBefore: bestBefore || undefined,
    });
    if (ok) {
      setMsg({ text: "Partij toegevoegd.", ok: true });
      setLot("");
      setBestBefore("");
    }
  }

  async function submitWaste(e: React.FormEvent) {
    e.preventDefault();
    if (!wasteFor) return;
    const ok = await post("/api/movements", {
      batchId: wasteFor.id,
      kind: "waste",
      qty: wasteQty,
      reason: wasteReason,
    });
    if (ok) {
      setMsg({
        text: `${fmtQty(wasteQty)} × ${wasteFor.product_name} afgeschreven (${wasteReason}).`,
        ok: true,
      });
      setWasteFor(null);
    }
  }

  const selected = products.find((p) => p.id === productId);

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <h2>Partij inboeken</h2>
        <p className="sub">
          De THT/TGT-datum wordt berekend uit de houdbaarheid op het etiket; je kunt hem
          overschrijven.
        </p>
        <form className="inline-form" onSubmit={addBatch}>
          <div className="field grow" style={{ minWidth: 220 }}>
            <label>Product</label>
            <select value={productId} onChange={(e) => setProductId(e.target.value)}>
              {products.length === 0 && <option value="">Geen producten</option>}
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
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
            <label>Partij/lot</label>
            <input value={lot} onChange={(e) => setLot(e.target.value)} placeholder="optioneel" />
          </div>
          <div className="field">
            <label>Geproduceerd op</label>
            <input type="date" value={producedOn} onChange={(e) => setProducedOn(e.target.value)} />
          </div>
          <div className="field">
            <label>THT/TGT</label>
            <input
              type="date"
              value={bestBefore}
              onChange={(e) => setBestBefore(e.target.value)}
              placeholder="auto"
            />
          </div>
          <button className="btn btn-primary" disabled={busy || !productId}>
            Inboeken
          </button>
        </form>
        {selected && (
          <p className="hint">
            {selected.shelf_life_days
              ? `${selected.name}: ${selected.shelf_life_days} dagen houdbaar (${selected.date_type ?? "THT"}).`
              : `${selected.name} heeft geen houdbaarheid op het etiket — vul de THT/TGT hierboven in.`}
          </p>
        )}
      </div>

      {wasteFor && (
        <div className="card" style={{ borderColor: "var(--amber-strong)" }}>
          <h2>Afschrijven — {wasteFor.product_name}</h2>
          <p className="sub">
            Partij {wasteFor.lot || "zonder lot"}, nog {fmtQty(wasteFor.qty_remaining)} op voorraad,{" "}
            {wasteFor.date_type} {fmtDateNl(wasteFor.best_before)}.
          </p>
          <form className="inline-form" onSubmit={submitWaste}>
            <div className="field">
              <label>Aantal</label>
              <input
                type="number"
                min={1}
                max={wasteFor.qty_remaining}
                step={1}
                value={wasteQty}
                onChange={(e) => setWasteQty(Number(e.target.value))}
              />
            </div>
            <div className="field">
              <label>Reden</label>
              <select value={wasteReason} onChange={(e) => setWasteReason(e.target.value)}>
                {WASTE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <button className="btn btn-primary" disabled={busy}>
              Afschrijven
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setWasteFor(null)}>
              Annuleren
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Partijen op voorraad</h2>
        <p className="sub">Gesorteerd op houdbaarheidsdatum — wat het eerst verloopt, staat boven.</p>
        {batches.length === 0 ? (
          <div className="empty">Geen voorraad. Boek hierboven een partij in.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Partij</th>
                  <th className="num">Aantal</th>
                  <th className="num">Waarde</th>
                  <th>THT/TGT</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr
                    key={b.id}
                    className={
                      b.status === "expired" ? "row-expired" : b.status === "soon" ? "row-soon" : ""
                    }
                  >
                    <td className="strong">{b.product_name}</td>
                    <td className="muted">{b.lot || "—"}</td>
                    <td className="num">
                      {fmtQty(b.qty_remaining)}
                      <div className="catalog-meta">van {fmtQty(b.qty_initial)}</div>
                    </td>
                    <td className="num nowrap">
                      {b.unit_cost_cents === null
                        ? "—"
                        : fmtEur(b.unit_cost_cents * b.qty_remaining)}
                    </td>
                    <td className="nowrap">
                      {b.date_type} {fmtDateNl(b.best_before)}
                    </td>
                    <td className="nowrap">
                      <span
                        className={`pill ${
                          b.status === "expired"
                            ? "pill-err"
                            : b.status === "soon"
                              ? "pill-warn"
                              : "pill-ok"
                        }`}
                      >
                        {b.status === "expired"
                          ? `${Math.abs(b.days_left)} d over datum`
                          : b.days_left === 0
                            ? "vandaag"
                            : `nog ${b.days_left} d`}
                      </span>
                    </td>
                    <td className="right nowrap">
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          setWasteFor(b);
                          setWasteQty(Math.min(1, b.qty_remaining));
                          setWasteReason(b.status === "expired" ? "verlopen" : WASTE_REASONS[0]);
                        }}
                      >
                        Afschrijven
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
