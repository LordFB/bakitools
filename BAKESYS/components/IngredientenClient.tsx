"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDateNl, fmtEur, fmtQty } from "@/lib/money";
import type { LotOverview, StockIngredient } from "@/lib/types";

/**
 * Ingredient stock. A lot is one purchase: its cost is the whole thing, fixed
 * at buy time, so there is no per-unit price to enter or derive anywhere here.
 */
export default function IngredientenClient({
  ingredients,
  lots,
  today,
}: {
  ingredients: StockIngredient[];
  lots: LotOverview[];
  today: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // new ingredient
  const [name, setName] = useState("");
  const [unitLabel, setUnitLabel] = useState("g");

  // new lot
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id ?? "");
  const [costEur, setCostEur] = useState("");
  const [qty, setQty] = useState(1);
  const [receivedOn, setReceivedOn] = useState(today);
  const [bestBefore, setBestBefore] = useState("");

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

  async function addIngredient(e: React.FormEvent) {
    e.preventDefault();
    const ok = await send("/api/ingredients", "POST", { name, unitLabel });
    if (ok) {
      setMsg({ text: `${name} toegevoegd.`, ok: true });
      setName("");
    }
  }

  async function addLot(e: React.FormEvent) {
    e.preventDefault();
    if (!ingredientId) {
      setMsg({ text: "Kies eerst een ingrediënt.", ok: false });
      return;
    }
    // Euros are a UI concern only; cents cross the wire.
    const cents = Math.round(Number(costEur.replace(",", ".")) * 100);
    if (!Number.isFinite(cents) || cents < 0) {
      setMsg({ text: "Vul een geldige inkoopprijs in.", ok: false });
      return;
    }
    const ok = await send("/api/lots", "POST", {
      ingredientId,
      costCents: cents,
      qty,
      receivedOn,
      bestBefore,
    });
    if (ok) {
      setMsg({ text: "Inkoop geboekt.", ok: true });
      setCostEur("");
      setBestBefore("");
    }
  }

  const openLots = lots.filter((l) => l.state === "open");
  const openValue = openLots.reduce((s, l) => s + l.cost_cents, 0);

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <h2>Inkoop boeken</h2>
        <p className="sub">
          De prijs is die van de hele verpakking — een pot pesto kost wat hij kost, of je hem nu
          opmaakt of weggooit.
        </p>
        <form className="inline-form" onSubmit={addLot}>
          <div className="field grow" style={{ minWidth: 200 }}>
            <label>Ingrediënt</label>
            <select value={ingredientId} onChange={(e) => setIngredientId(e.target.value)}>
              {ingredients.length === 0 && <option value="">Geen ingrediënten</option>}
              {ingredients.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Inkoopprijs</label>
            <input
              value={costEur}
              onChange={(e) => setCostEur(e.target.value)}
              placeholder="4,20"
              inputMode="decimal"
            />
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
            <label>Ontvangen op</label>
            <input type="date" value={receivedOn} onChange={(e) => setReceivedOn(e.target.value)} />
          </div>
          <div className="field">
            <label>THT</label>
            <input
              type="date"
              value={bestBefore}
              onChange={(e) => setBestBefore(e.target.value)}
              required
            />
          </div>
          <button className="btn btn-primary" disabled={busy || !ingredientId}>
            Boeken
          </button>
        </form>
      </div>

      <div className="card">
        <h2>Op voorraad</h2>
        <p className="sub">
          {openLots.length} open partij(en), samen ingekocht voor {fmtEur(openValue)}. Wat het eerst
          verloopt, staat boven.
        </p>
        {openLots.length === 0 ? (
          <div className="empty">Geen ingrediënten op voorraad. Boek hierboven een inkoop.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Ingrediënt</th>
                  <th className="num">Aantal</th>
                  <th className="num">Inkoop</th>
                  <th>Ontvangen</th>
                  <th>Geopend</th>
                  <th>THT</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {openLots.map((l) => (
                  <tr
                    key={l.id}
                    className={
                      l.status === "expired" ? "row-expired" : l.status === "soon" ? "row-soon" : ""
                    }
                  >
                    <td className="strong">{l.ingredient_name}</td>
                    <td className="num">
                      {fmtQty(l.qty)}
                      <div className="catalog-meta">{l.unit_label}</div>
                    </td>
                    <td className="num nowrap">{fmtEur(l.cost_cents)}</td>
                    <td className="nowrap muted">{fmtDateNl(l.received_on)}</td>
                    <td className="nowrap muted">
                      {l.opened_on ? (
                        fmtDateNl(l.opened_on)
                      ) : (
                        <button
                          className="btn btn-ghost btn-sm"
                          disabled={busy}
                          onClick={() => send("/api/lots", "PATCH", { id: l.id, action: "open" })}
                        >
                          Openen
                        </button>
                      )}
                    </td>
                    <td className="nowrap">{fmtDateNl(l.best_before)}</td>
                    <td className="nowrap">
                      <span
                        className={`pill ${
                          l.status === "expired"
                            ? "pill-err"
                            : l.status === "soon"
                              ? "pill-warn"
                              : "pill-ok"
                        }`}
                      >
                        {l.status === "expired"
                          ? `${Math.abs(l.days_left)} d over datum`
                          : l.days_left === 0
                            ? "vandaag"
                            : `nog ${l.days_left} d`}
                      </span>
                    </td>
                    <td className="right nowrap">
                      <button
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() =>
                          send("/api/lots", "PATCH", { id: l.id, action: "state", state: "used" })
                        }
                      >
                        Op
                      </button>{" "}
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() =>
                          send("/api/lots", "PATCH", { id: l.id, action: "state", state: "wasted" })
                        }
                      >
                        Weggooien
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Ingrediënten</h2>
        <p className="sub">De eenheid is alleen een label bij het aantal — er wordt niet mee gerekend.</p>
        <form className="inline-form" onSubmit={addIngredient}>
          <div className="field grow" style={{ minWidth: 200 }}>
            <label>Naam</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Pesto"
              required
            />
          </div>
          <div className="field">
            <label>Eenheid</label>
            <input value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} placeholder="g" />
          </div>
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            Toevoegen
          </button>
        </form>

        {ingredients.length === 0 ? (
          <div className="empty">Nog geen ingrediënten.</div>
        ) : (
          <div className="tbl-wrap" style={{ marginTop: 12 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Naam</th>
                  <th>Eenheid</th>
                  <th className="num">Open partijen</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {ingredients.map((i) => {
                  const mine = openLots.filter((l) => l.ingredient_id === i.id);
                  return (
                    <tr key={i.id}>
                      <td className="strong">{i.name}</td>
                      <td className="muted">{i.unit_label}</td>
                      <td className="num">
                        {mine.length === 0 ? (
                          <span className="pill pill-warn">geen</span>
                        ) : (
                          mine.length
                        )}
                      </td>
                      <td className="right">
                        <button
                          className="btn btn-danger btn-sm"
                          disabled={busy}
                          onClick={() => {
                            if (
                              confirm(
                                `${i.name} verwijderen? Alle partijen en receptregels ervan verdwijnen ook.`
                              )
                            ) {
                              send(`/api/ingredients?id=${encodeURIComponent(i.id)}`, "DELETE");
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
