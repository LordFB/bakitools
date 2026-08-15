"use client";

import { useEffect, useState } from "react";
import { defaultFlyer, emptySection, newId, sanitizeFlyer } from "@/lib/defaultFlyer";
import type { FlyerDoc, PageSize } from "@/lib/types";
import type { SourceItem } from "@/lib/sources";
import SectionEditor from "@/components/SectionEditor";
import FlyerPreview from "@/components/FlyerPreview";
import SourceModal from "@/components/SourceModal";

const STORAGE_KEY = "bakeflyer-doc-v1";

export default function Page() {
  const [flyer, setFlyer] = useState<FlyerDoc>(defaultFlyer);
  const [name, setName] = useState("");
  const [sourceOpen, setSourceOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Herstellen na een refresh. Bewust in een effect en niet in de initiële
  // state: localStorage bestaat niet tijdens de server-render, en dat zou een
  // hydration-mismatch geven.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setFlyer(sanitizeFlyer(JSON.parse(raw)));
    } catch {
      /* onleesbare opslag negeren */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(flyer));
    } catch {
      /* vol of geblokkeerd: niet fataal */
    }
  }, [flyer]);

  const patch = (p: Partial<FlyerDoc>) => setFlyer((f) => ({ ...f, ...p }));

  const addFromSources = (items: SourceItem[]) => {
    setSourceOpen(false);
    if (!items.length) return;
    setFlyer((f) => {
      const sections = [...f.sections];
      // In de laatste sectie plakken; is er geen, dan een nieuwe maken.
      if (!sections.length) sections.push(emptySection("Overgenomen"));
      const target = sections[sections.length - 1];
      sections[sections.length - 1] = {
        ...target,
        items: [
          // Lege placeholderregels vervallen zodra er echte regels bij komen.
          ...target.items.filter((i) => i.name.trim()),
          ...items.map((s) => ({
            id: newId(),
            name: s.name,
            description: s.description,
            priceCents: s.priceCents,
            allergens: s.allergens,
            productId: s.origin === "product" ? s.id : null,
          })),
        ],
      };
      return { ...f, sections };
    });
  };

  const download = async () => {
    const res = await fetch("/api/render?download=1", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flyer }),
    });
    if (!res.ok) {
      setMessage("Downloaden mislukt.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${flyer.title || "flyer"}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const save = async () => {
    const label = name.trim() || flyer.title.trim();
    if (!label) {
      setMessage("Geef de flyer eerst een naam.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/flyers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: label, doc: flyer }),
      });
      const body = await res.json();
      setMessage(res.ok ? `Opgeslagen als "${label}".` : body.error || "Opslaan mislukt.");
    } catch (err) {
      setMessage(`Opslaan mislukt: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <header className="header">
        <div className="logo">
          Bake<span>flyer</span>
        </div>
        <div className="header-spacer" />
        <button onClick={() => setSourceOpen(true)}>Uit BAKESYS…</button>
        <button onClick={save} disabled={saving}>
          {saving ? "Opslaan…" : "Opslaan"}
        </button>
        <button className="primary" onClick={download}>
          PDF downloaden
        </button>
      </header>

      <div className="shell">
        <div>
          <div className="card">
            <h2>Flyer</h2>
            <div className="row">
              <div className="field">
                <label htmlFor="kind">Soort</label>
                <select
                  id="kind"
                  value={flyer.kind}
                  onChange={(e) => patch({ kind: e.target.value as FlyerDoc["kind"] })}
                >
                  <option value="sandwichmenu">Sandwichmenu</option>
                  <option value="allergenenlijst">Allergenenlijst</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="size">Formaat</label>
                <select
                  id="size"
                  value={flyer.pageSize}
                  onChange={(e) => patch({ pageSize: e.target.value as PageSize })}
                >
                  <option>A4</option>
                  <option>A5</option>
                  <option>A6</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="orient">Richting</label>
                <select
                  id="orient"
                  value={flyer.orientation}
                  onChange={(e) =>
                    patch({ orientation: e.target.value as FlyerDoc["orientation"] })
                  }
                >
                  <option value="portrait">Staand</option>
                  <option value="landscape">Liggend</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="cols">Kolommen</label>
                <select
                  id="cols"
                  value={flyer.columns}
                  onChange={(e) => patch({ columns: Number(e.target.value) === 2 ? 2 : 1 })}
                >
                  <option value={1}>1</option>
                  <option value={2}>2</option>
                </select>
              </div>
            </div>

            <div className="row" style={{ marginTop: 10 }}>
              <div className="field">
                <label htmlFor="title">Titel</label>
                <input
                  id="title"
                  value={flyer.title}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="subtitle">Ondertitel</label>
                <input
                  id="subtitle"
                  value={flyer.subtitle}
                  onChange={(e) => patch({ subtitle: e.target.value })}
                />
              </div>
            </div>

            <div className="field" style={{ marginTop: 10 }}>
              <label htmlFor="footer">Voettekst</label>
              <textarea
                id="footer"
                value={flyer.footer}
                onChange={(e) => patch({ footer: e.target.value })}
              />
            </div>
          </div>

          <div className="card">
            <h2>Inhoud</h2>
            {flyer.sections.map((section, idx) => (
              <SectionEditor
                key={section.id}
                section={section}
                onChange={(next) =>
                  patch({ sections: flyer.sections.map((s, i) => (i === idx ? next : s)) })
                }
                onRemove={() => patch({ sections: flyer.sections.filter((_, i) => i !== idx) })}
              />
            ))}
            <button onClick={() => patch({ sections: [...flyer.sections, emptySection()] })}>
              + Groep
            </button>
          </div>

          <div className="card">
            <h2>Opslaan in de catalogus</h2>
            <div className="row">
              <div className="field">
                <label htmlFor="savename">Naam</label>
                <input
                  id="savename"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={flyer.title || "Naam van de flyer"}
                />
              </div>
            </div>
            {message && <p className="muted" style={{ marginBottom: 0 }}>{message}</p>}
          </div>
        </div>

        <FlyerPreview flyer={flyer} />
      </div>

      {sourceOpen && <SourceModal onPick={addFromSources} onClose={() => setSourceOpen(false)} />}
    </>
  );
}
