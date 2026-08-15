"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtEur, fmtPct, fmtQty, margin, unitCostCents } from "@/lib/money";
import type { ProductOverview } from "@/lib/types";

/**
 * Products: the BAKESYS-owned fields only — name, SKU, active. Weight, shelf
 * life and sale price come from the label document and are edited in Labelgen,
 * so a product created here shows "—" in those columns until an etiket exists.
 */
export default function ProductenClient({
  products,
  labelgenUrl,
}: {
  products: ProductOverview[];
  labelgenUrl: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [name, setName] = useState("");
  const [sku, setSku] = useState("");

  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSku, setEditSku] = useState("");

  async function send(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body?: unknown
  ): Promise<boolean> {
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

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const ok = await send("/api/products", "POST", { name, sku: sku || null });
    if (ok) {
      setMsg({ text: `${name} toegevoegd. Maak het etiket in Labelgen.`, ok: true });
      setName("");
      setSku("");
    }
  }

  function startEdit(p: ProductOverview) {
    setEditing(p.id);
    setEditName(p.name);
    setEditSku(p.sku ?? "");
    setMsg(null);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const ok = await send("/api/products", "PATCH", {
      id: editing,
      name: editName,
      sku: editSku || null,
    });
    if (ok) {
      setMsg({ text: "Product bijgewerkt.", ok: true });
      setEditing(null);
    }
  }

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <h2>Product toevoegen</h2>
        <p className="sub">
          Naam en SKU horen bij BAKESYS. Gewicht, houdbaarheid en verkoopprijs staan op het etiket
          — die vul je in Labelgen in.
        </p>
        <form className="inline-form" onSubmit={add}>
          <div className="field grow" style={{ minWidth: 220 }}>
            <label>Naam</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Volkoren bruin"
              required
            />
          </div>
          <div className="field">
            <label>SKU</label>
            <input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="optioneel" />
          </div>
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            Toevoegen
          </button>
        </form>
      </div>

      {editing && (
        <div className="card" style={{ borderColor: "var(--amber-strong)" }}>
          <h2>Product bewerken</h2>
          <p className="sub">Alleen naam en SKU; de etiketinhoud bewerk je in Labelgen.</p>
          <form className="inline-form" onSubmit={saveEdit}>
            <div className="field grow" style={{ minWidth: 220 }}>
              <label>Naam</label>
              <input value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div className="field">
              <label>SKU</label>
              <input
                value={editSku}
                onChange={(e) => setEditSku(e.target.value)}
                placeholder="optioneel"
              />
            </div>
            <button className="btn btn-primary" disabled={busy || !editName.trim()}>
              Opslaan
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
              Annuleren
            </button>
          </form>
        </div>
      )}

      <div className="card">
        {products.length === 0 ? (
          <div className="empty">
            Nog geen producten. Voeg er hierboven een toe, of maak een etiket in Labelgen — dat
            verschijnt hier automatisch.
          </div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Product</th>
                  <th className="num">Gewicht</th>
                  <th className="num">Inkoop</th>
                  <th className="num">Verkoop</th>
                  <th className="num">Marge</th>
                  <th className="num">Voorraad</th>
                  <th>Houdbaarheid</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  // A per-kg purchase price needs the net weight to become a
                  // comparable per-unit cost.
                  const cost =
                    p.cost_cents === null
                      ? null
                      : unitCostCents(p.cost_cents, p.cost_unit ?? "stuk", p.net_weight_g);
                  const m = margin(p.sale_cents, cost);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="strong">{p.name}</div>
                        {p.sku && <div className="catalog-meta">{p.sku}</div>}
                        {!p.has_label && (
                          <div className="catalog-meta">
                            <span className="pill pill-warn">geen etiket</span>
                          </div>
                        )}
                      </td>
                      <td className="num nowrap">
                        {p.net_weight_g ? `${fmtQty(p.net_weight_g)} g` : "—"}
                      </td>
                      <td className="num nowrap">
                        {fmtEur(cost)}
                        {p.cost_unit === "kg" && cost !== null && (
                          <div className="catalog-meta">{fmtEur(p.cost_cents)}/kg</div>
                        )}
                      </td>
                      <td className="num nowrap">{fmtEur(p.sale_cents)}</td>
                      <td className="num nowrap">
                        {m.cents === null ? (
                          <span className="muted">—</span>
                        ) : (
                          <>
                            <span className={m.cents >= 0 ? "pos" : "neg"}>{fmtEur(m.cents)}</span>
                            <div className="catalog-meta">{fmtPct(m.pct)}</div>
                          </>
                        )}
                      </td>
                      <td className="num">{fmtQty(p.stock_qty)}</td>
                      <td className="nowrap muted">
                        {p.shelf_life_days
                          ? `${p.shelf_life_days} d · ${p.date_type ?? "THT"}`
                          : "—"}
                      </td>
                      <td className="right nowrap">
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => startEdit(p)}
                        >
                          Bewerken
                        </button>{" "}
                        <a
                          className="btn btn-ghost btn-sm"
                          href={`${labelgenUrl}/?load=${p.id}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Etiket
                        </a>{" "}
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                `${p.name} verwijderen? Het etiket, de inkoopprijzen en alle partijen verdwijnen mee.`
                              )
                            ) {
                              send(`/api/products?id=${encodeURIComponent(p.id)}`, "DELETE");
                            }
                          }}
                        >
                          Verwijderen
                        </button>
                      </td>
                    </tr>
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
