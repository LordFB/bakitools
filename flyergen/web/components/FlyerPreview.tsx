"use client";

import { useEffect, useRef, useState } from "react";
import type { FlyerDoc } from "@/lib/types";

/**
 * Voorvertoning van de PDF. De render draait op de server, dus elke wijziging
 * wordt kort uitgesteld (debounce) en een lopende render wordt afgebroken als er
 * alweer een nieuwe is — anders wint bij snel typen de traagste render.
 */
export default function FlyerPreview({ flyer }: { flyer: FlyerDoc }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(async () => {
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      setBusy(true);
      try {
        const res = await fetch("/api/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ flyer }),
          signal: ctl.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Serverfout ${res.status}`);
        }
        const blob = await res.blob();
        setUrl((prev) => {
          // De vorige blob-URL vrijgeven; anders lekt elke toetsaanslag geheugen.
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        setError(null);
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setError((err as Error).message);
      } finally {
        setBusy(false);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [flyer]);

  // Bij unmount: lopende render afbreken en de laatste blob-URL vrijgeven. De
  // URL komt uit een ref omdat de cleanup anders bij elke render mee zou lopen.
  const latest = useRef<string | null>(null);
  latest.current = url;
  useEffect(
    () => () => {
      abort.current?.abort();
      if (latest.current) URL.revokeObjectURL(latest.current);
    },
    []
  );

  return (
    <div className="card preview">
      <h2>
        Voorvertoning{" "}
        <span className="muted">{busy ? "· bezig…" : url ? "· bijgewerkt" : ""}</span>
      </h2>
      {error && <p className="error">{error}</p>}
      {url ? (
        <iframe src={url} title="PDF-voorvertoning" />
      ) : (
        <p className="muted">Nog geen voorvertoning.</p>
      )}
    </div>
  );
}
