"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtEur } from "@/lib/money";
import type { RecipeOverview, StockIngredient } from "@/lib/types";

/**
 * The sandwich menu. A recipe records what is in a sandwich, not how much of
 * it — composition drives the ingredient declaration and the "can I make this
 * today" check, never cost.
 */
export default function BroodjesClient({
  recipes,
  ingredients,
}: {
  recipes: RecipeOverview[];
  ingredients: StockIngredient[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceEur, setPriceEur] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  function reset() {
    setEditing(null);
    setName("");
    setDescription("");
    setPriceEur("");
    setPicked([]);
  }

  function startEdit(r: RecipeOverview) {
    setEditing(r.id);
    setName(r.name);
    setDescription(r.description ?? "");
    setPriceEur((r.sale_cents / 100).toFixed(2).replace(".", ","));
    setPicked(r.ingredients.map((i) => i.id));
  }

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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cents = Math.round(Number(priceEur.replace(",", ".")) * 100);
    if (!Number.isFinite(cents) || cents < 0) {
      setMsg({ text: "Vul een geldige verkoopprijs in.", ok: false });
      return;
    }
    const payload = {
      name,
      description: description || undefined,
      saleCents: cents,
      ingredientIds: picked,
    };
    const ok = editing
      ? await send("/api/recipes", "PATCH", { id: editing, ...payload })
      : await send("/api/recipes", "POST", payload);
    if (ok) {
      setMsg({ text: editing ? "Broodje bijgewerkt." : `${name} toegevoegd.`, ok: true });
      reset();
    }
  }

  function toggle(id: string) {
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}

      <div className="card">
        <h2>{editing ? "Broodje bewerken" : "Nieuw broodje"}</h2>
        <p className="sub">Vink aan wat erop gaat. Hoeveel ervan, bepaalt de bakker aan de toonbank.</p>
        <form onSubmit={save}>
          <div className="inline-form">
            <div className="field grow" style={{ minWidth: 200 }}>
              <label>Naam</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Club"
                required
              />
            </div>
            <div className="field">
              <label>Verkoopprijs</label>
              <input
                value={priceEur}
                onChange={(e) => setPriceEur(e.target.value)}
                placeholder="6,50"
                inputMode="decimal"
              />
            </div>
            <div className="field grow" style={{ minWidth: 200 }}>
              <label>Omschrijving</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="optioneel"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: 10 }}>
            <label>Ingrediënten</label>
            {ingredients.length === 0 ? (
              <div className="empty">
                Nog geen ingrediënten — voeg ze eerst toe bij Broodjes → Ingrediënten.
              </div>
            ) : (
              <div className="chips">
                {ingredients.map((i) => (
                  <button
                    type="button"
                    key={i.id}
                    className={`chip ${picked.includes(i.id) ? "on" : ""}`}
                    onClick={() => toggle(i.id)}
                  >
                    {i.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            <button className="btn btn-primary" disabled={busy || !name.trim()}>
              {editing ? "Opslaan" : "Toevoegen"}
            </button>{" "}
            {editing && (
              <button type="button" className="btn btn-ghost" onClick={reset}>
                Annuleren
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Menu</h2>
        <p className="sub">
          Broodjes worden op bestelling gemaakt — wat hier staat, kan alleen als de ingrediënten op
          voorraad zijn.
        </p>
        {recipes.length === 0 ? (
          <div className="empty">Nog geen broodjes op het menu.</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Broodje</th>
                  <th>Ingrediënten</th>
                  <th className="num">Prijs</th>
                  <th>Beschikbaar</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {recipes.map((r) => (
                  <tr key={r.id} className={r.missing.length > 0 ? "row-soon" : ""}>
                    <td className="strong">
                      {r.name}
                      {r.description && <div className="catalog-meta">{r.description}</div>}
                    </td>
                    <td className="muted">
                      {r.ingredients.length === 0
                        ? "—"
                        : r.ingredients.map((i) => i.name).join(", ")}
                    </td>
                    <td className="num nowrap">{fmtEur(r.sale_cents)}</td>
                    <td className="nowrap">
                      {r.ingredients.length === 0 ? (
                        <span className="pill">geen ingrediënten</span>
                      ) : r.missing.length === 0 ? (
                        <span className="pill pill-ok">te maken</span>
                      ) : (
                        <span className="pill pill-err" title={r.missing.join(", ")}>
                          mist {r.missing.length}
                        </span>
                      )}
                    </td>
                    <td className="right nowrap">
                      <button
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => startEdit(r)}
                      >
                        Bewerken
                      </button>{" "}
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => {
                          if (confirm(`${r.name} van het menu halen?`)) {
                            send(`/api/recipes?id=${encodeURIComponent(r.id)}`, "DELETE");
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
