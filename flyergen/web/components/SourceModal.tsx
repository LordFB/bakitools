"use client";

import { useEffect, useMemo, useState } from "react";
import type { SourceItem } from "@/lib/sources";

/**
 * Kies regels uit BAKESYS (recepten) of de gedeelde productcatalogus. De keuze
 * wordt gekopieerd naar de flyer; de bron zelf wordt nooit gewijzigd.
 */
export default function SourceModal({
  onPick,
  onClose,
}: {
  onPick: (items: SourceItem[]) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<SourceItem[]>([]);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((d) => setItems(Array.isArray(d.items) ? d.items : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => i.name.toLowerCase().includes(q));
  }, [items, query]);

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  // Bron + id samen, want een recept en een product kunnen hetzelfde id hebben.
  const keyOf = (i: SourceItem) => `${i.origin}:${i.id}`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(44,33,24,0.35)",
        display: "grid",
        placeItems: "center",
        zIndex: 40,
        padding: 20,
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: "min(560px, 100%)", maxHeight: "80vh", overflow: "auto", margin: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Uit BAKESYS overnemen</h2>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Zoeken…"
          aria-label="Zoeken"
        />

        {loading && <p className="muted">Laden…</p>}
        {!loading && !items.length && (
          <p className="muted">
            Geen recepten of producten gevonden. Voeg ze toe in BAKESYS, of typ de regels hier
            handmatig.
          </p>
        )}

        <div style={{ margin: "10px 0" }}>
          {shown.map((i) => {
            const key = keyOf(i);
            return (
              <label
                key={key}
                style={{ display: "flex", gap: 8, alignItems: "center", padding: "5px 0" }}
              >
                <input
                  type="checkbox"
                  checked={picked.has(key)}
                  onChange={() => toggle(key)}
                  style={{ width: "auto" }}
                />
                <span style={{ flex: 1 }}>{i.name}</span>
                <span className="muted">{i.origin === "recipe" ? "recept" : "product"}</span>
              </label>
            );
          })}
        </div>

        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button onClick={onClose}>Annuleren</button>
          <button
            className="primary"
            disabled={!picked.size}
            onClick={() => onPick(items.filter((i) => picked.has(keyOf(i))))}
          >
            {picked.size} toevoegen
          </button>
        </div>
      </div>
    </div>
  );
}
