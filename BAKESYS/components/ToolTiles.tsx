"use client";

import { useCallback, useEffect, useState } from "react";
import type { ToolStatus } from "@/lib/tools";

const LABEL: Record<ToolStatus["state"], string> = {
  running: "Draait",
  starting: "Bezig met starten…",
  stopped: "Gestopt",
};

const PILL: Record<ToolStatus["state"], string> = {
  running: "pill pill-ok",
  starting: "pill pill-warn",
  stopped: "pill",
};

export default function ToolTiles() {
  const [tools, setTools] = useState<ToolStatus[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/tools", { cache: "no-store" });
      const data = await res.json();
      setTools(data.tools ?? []);
    } catch {
      /* keep the last known state on a transient failure */
    }
  }, []);

  useEffect(() => {
    void refresh();
    // Poll while anything is mid-start so the tile flips to "Draait" on its own.
    const t = setInterval(refresh, 4000);
    return () => clearInterval(t);
  }, [refresh]);

  async function act(id: string, action: "start" | "stop") {
    setBusy(id);
    setMsg(null);
    try {
      const res = await fetch(`/api/tools/${id}?action=${action}`, { method: "POST" });
      const data = await res.json();
      setMsg({ text: data.message ?? data.error ?? "Klaar", ok: res.ok });
      await refresh();
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : "Actie mislukt", ok: false });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {msg && <div className={`flash ${msg.ok ? "flash-ok" : "flash-err"}`}>{msg.text}</div>}
      <div className="tool-grid">
        {tools.map((t) => (
          <div key={t.id} className="tool-card">
            <div className="t-head">
              <span className="t-name">{t.name}</span>
              <span className={PILL[t.state]}>{LABEL[t.state]}</span>
            </div>
            <div className="t-desc">{t.description}</div>
            {t.error && <div className="error-box">{t.error}</div>}
            <div className="tool-actions">
              {t.state === "running" ? (
                <>
                  <a className="btn btn-primary btn-sm" href={t.url} target="_blank" rel="noreferrer">
                    Openen
                  </a>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => act(t.id, "stop")}
                    disabled={busy === t.id}
                  >
                    Stoppen
                  </button>
                </>
              ) : (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => act(t.id, "start")}
                  disabled={busy === t.id || t.state === "starting"}
                >
                  {busy === t.id ? <span className="spinner" /> : null}
                  {t.state === "starting" ? "Starten…" : "Starten"}
                </button>
              )}
            </div>
            <div className="hint">{t.url}</div>
          </div>
        ))}
        {tools.length === 0 && <div className="empty">Geen tools geconfigureerd.</div>}
      </div>
    </>
  );
}
