"use client";

import { useEffect, useRef, useState } from "react";
import { ProductDoc, CatalogEntry } from "@/lib/types";
import { TemplateDef } from "@/lib/liveRenderer";
import LiveThumb from "./LiveThumb";

function fmtWhen(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("nl-NL", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function CatalogModal({
  open,
  onClose,
  templates,
  product,
  templateId,
  model,
  lengthMm,
  font,
  loadedId,
  onOpen,
  onSetLoadedId,
}: {
  open: boolean;
  onClose: () => void;
  templates: TemplateDef[];
  product: ProductDoc;
  templateId: string;
  model: string;
  lengthMm: number;
  font: string;
  loadedId: string | null;
  onOpen: (e: CatalogEntry) => void;
  onSetLoadedId: (id: string | null) => void;
}) {
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const loadedEntry = loadedId ? entries.find((e) => e.id === loadedId) ?? null : null;

  useEffect(() => {
    if (!open) return;
    setMsg(null);
    setEditingId(null);
    refresh();
    const t = setTimeout(() => nameRef.current?.focus(), 80);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (open) setName(loadedEntry?.name ?? "");
  }, [open, loadedId, entries]);

  async function refresh() {
    try {
      const r = await fetch("/api/catalog");
      const d = await r.json();
      setEntries(d.entries ?? []);
    } catch {
      setEntries([]);
    }
  }

  async function save() {
    const n = name.trim();
    if (!n) {
      setMsg("Geef eerst een naam op.");
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const body = JSON.stringify({ name: n, product, templateId, model, lengthMm, font });
      const headers = { "Content-Type": "application/json" };
      if (loadedId) {
        const r = await fetch(`/api/catalog/${loadedId}`, { method: "PUT", headers, body });
        const d = await r.json();
        if (!r.ok) setMsg(d.error ?? "Wijzigen mislukt");
        else setMsg(`'${n}' bijgewerkt.`);
      } else {
        const r = await fetch("/api/catalog", { method: "POST", headers, body });
        const d = await r.json();
        if (!r.ok) setMsg(d.error ?? "Opslaan mislukt");
        else setMsg(`'${n}' opgeslagen.`);
      }
      await refresh();
    } catch {
      setMsg("Opslaan mislukt — is de server bereikbaar?");
    } finally {
      setBusy(false);
    }
  }

  async function rename(id: string) {
    const n = editName.trim();
    if (!n) return;
    try {
      await fetch(`/api/catalog/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: n }),
      });
      setEditingId(null);
      await refresh();
    } catch {
      setMsg("Hernoemen mislukt.");
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Dit etiket definitief verwijderen?")) return;
    try {
      await fetch(`/api/catalog/${id}`, { method: "DELETE" });
      if (loadedId === id) onSetLoadedId(null);
      await refresh();
    } catch {
      setMsg("Verwijderen mislukt.");
    }
  }

  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>Catalogus etiketten</h2>
          <button className="icon-btn" onClick={onClose} aria-label="sluiten">
            ×
          </button>
        </div>

        <div className="modal-body">
          <div className="save-pane">
            <h3>{loadedId ? `Werk '${loadedEntry?.name ?? ""}' bij` : "Bewaar huidig etiket"}</h3>
            <div className="save-row">
              <input
                ref={nameRef}
                value={name}
                placeholder="Naam van het etiket (bijv. Meergranenbol)"
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && save()}
              />
              {loadedId ? (
                <>
                  <button className="btn btn-primary" onClick={save} disabled={busy}>
                    {busy ? <span className="spinner" /> : "Wijzigen"}
                  </button>
                  <button className="btn btn-ghost" onClick={() => onSetLoadedId(null)} disabled={busy}>
                    Bewaar als nieuw
                  </button>
                </>
              ) : (
                <button className="btn btn-primary" onClick={save} disabled={busy}>
                  {busy ? <span className="spinner" /> : "Opslaan"}
                </button>
              )}
            </div>
            {msg && <p className="hint" style={{ marginTop: 8 }}>{msg}</p>}
          </div>

          <div className="catalog-list">
            {entries.length === 0 ? (
              <p className="muted">Nog geen bewaarde etiketten. Geef hierboven een naam en klik op Opslaan.</p>
            ) : (
              entries.map((e) => {
                const tpl = templates.find((t) => t.id === e.templateId) ?? templates[0] ?? null;
                return (
                  <div className={`catalog-row ${e.id === loadedId ? "loaded" : ""}`} key={e.id}>
                    {tpl ? (
                      <LiveThumb
                        template={tpl}
                        product={e.product}
                        lengthMm={e.lengthMm}
                        fontFamily={e.font}
                        maxWidth={180}
                        className="catalog-thumb"
                      />
                    ) : (
                      <div className="catalog-thumb catalog-thumb-empty" />
                    )}
                    <div className="catalog-info">
                      {editingId === e.id ? (
                        <div className="save-row" style={{ margin: 0 }}>
                          <input value={editName} onChange={(ev) => setEditName(ev.target.value)} onKeyDown={(ev) => ev.key === "Enter" && rename(e.id)} />
                          <button className="btn btn-sm btn-ghost" onClick={() => rename(e.id)}>OK</button>
                          <button className="btn btn-sm btn-ghost" onClick={() => setEditingId(null)}>Annuleren</button>
                        </div>
                      ) : (
                        <>
                          <div className="catalog-name">
                            {e.name}
                            {e.id === loadedId && <span className="badge">open</span>}
                          </div>
                          <div className="catalog-meta">
                            {tpl?.name ?? e.templateId} · {e.model} · {e.font} · {fmtWhen(e.updatedAt)}
                          </div>
                        </>
                      )}
                    </div>
                    <div className="catalog-actions">
                      <button className="btn btn-sm btn-ghost" onClick={() => onOpen(e)}>Openen</button>
                      <button
                        className="btn btn-sm btn-ghost"
                        onClick={() => {
                          setEditingId(e.id);
                          setEditName(e.name);
                        }}
                      >
                        Hernoem
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => remove(e.id)}>
                        Verwijder
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
