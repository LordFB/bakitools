"use client";

import { emptyItem, formatPrice, parsePrice } from "@/lib/defaultFlyer";
import { ALLERGENS, Allergen, FlyerItem, FlyerSection } from "@/lib/types";
import { useState } from "react";

/** Eén sectie met zijn regels. De ouder houdt de hele flyer bij. */
export default function SectionEditor({
  section,
  onChange,
  onRemove,
}: {
  section: FlyerSection;
  onChange: (next: FlyerSection) => void;
  onRemove: () => void;
}) {
  // Welke regel zijn allergenenkiezer open heeft staan.
  const [openItem, setOpenItem] = useState<string | null>(null);

  const patchItem = (id: string, patch: Partial<FlyerItem>) =>
    onChange({ ...section, items: section.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });

  const removeItem = (id: string) =>
    onChange({ ...section, items: section.items.filter((i) => i.id !== id) });

  const toggleAllergen = (item: FlyerItem, a: Allergen) => {
    const has = item.allergens.includes(a);
    const next = has ? item.allergens.filter((x) => x !== a) : [...item.allergens, a];
    // Vaste volgorde aanhouden, gelijk aan sanitizeFlyer.
    patchItem(item.id, { allergens: ALLERGENS.filter((x) => next.includes(x)) });
  };

  return (
    <div className="section">
      <div className="section-head">
        <input
          value={section.title}
          onChange={(e) => onChange({ ...section, title: e.target.value })}
          placeholder="Naam van de groep"
          aria-label="Naam van de groep"
        />
        <button className="ghost danger" onClick={onRemove} title="Groep verwijderen">
          Verwijderen
        </button>
      </div>

      {section.items.map((item) => (
        <div key={item.id}>
          <div className="item">
            <input
              value={item.name}
              onChange={(e) => patchItem(item.id, { name: e.target.value })}
              placeholder="Naam"
              aria-label="Naam"
            />
            <input
              value={item.description}
              onChange={(e) => patchItem(item.id, { description: e.target.value })}
              placeholder="Omschrijving"
              aria-label="Omschrijving"
            />
            <input
              value={formatPrice(item.priceCents)}
              onChange={(e) => patchItem(item.id, { priceCents: parsePrice(e.target.value) })}
              placeholder="0,00"
              inputMode="decimal"
              aria-label="Prijs"
            />
            <div style={{ display: "flex", gap: 4 }}>
              <button
                className="ghost"
                onClick={() => setOpenItem(openItem === item.id ? null : item.id)}
                title="Allergenen kiezen"
              >
                Allergenen{item.allergens.length ? ` (${item.allergens.length})` : ""}
              </button>
              <button className="ghost danger" onClick={() => removeItem(item.id)} title="Regel verwijderen">
                ×
              </button>
            </div>
          </div>

          {openItem === item.id && (
            <div className="allergen-grid">
              {ALLERGENS.map((a) => (
                <button
                  key={a}
                  className={`chip${item.allergens.includes(a) ? " on" : ""}`}
                  onClick={() => toggleAllergen(item, a)}
                >
                  {a}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      <div style={{ padding: "8px 10px" }}>
        <button onClick={() => onChange({ ...section, items: [...section.items, emptyItem()] })}>
          + Regel
        </button>
      </div>
    </div>
  );
}
