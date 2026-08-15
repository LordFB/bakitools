"use client";

import { useState } from "react";
import { FontInfo } from "@/lib/types";
import { FONT_CATALOG } from "@/lib/fontlist";

export default function FontPicker({
  fonts,
  selected,
  onSelect,
}: {
  fonts: FontInfo[];
  selected: string;
  onSelect: (family: string) => void;
}) {
  const [fetching, setFetching] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const families = Array.from(new Set(fonts.map((f) => f.family))).sort((a, b) =>
    a.localeCompare(b),
  );

  async function fetchFont(family: string) {
    setFetching(true);
    setMsg(null);
    try {
      const res = await fetch("/api/fonts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ family }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error ?? "Download mislukt");
      } else {
        setMsg(`'${family}' toegevoegd (${(data.added ?? []).length} bestanden).`);
        window.location.reload();
      }
    } catch {
      setMsg("Download mislukt — controleer de internetverbinding");
    } finally {
      setFetching(false);
    }
  }

  return (
    <div>
      <div className="font-row">
        <select value={selected} onChange={(e) => onSelect(e.target.value)}>
          {families.length === 0 && <option value="">Geen fonts gevonden</option>}
          {families.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>
      <details>
        <summary className="muted" style={{ cursor: "pointer", fontSize: "12.5px" }}>
          Meer fonts downloaden van Google Fonts
        </summary>
        <div className="chips" style={{ marginTop: 8 }}>
          {FONT_CATALOG.map((f) => (
            <button
              key={f.family}
              className="chip"
              disabled={fetching || fonts.some((x) => x.family === f.family)}
              onClick={() => fetchFont(f.family)}
            >
              {f.family}
              <span className="muted" style={{ fontWeight: 400 }}>
                {f.category}
              </span>
            </button>
          ))}
        </div>
        {msg && <p className="hint">{msg}</p>}
      </details>
    </div>
  );
}
