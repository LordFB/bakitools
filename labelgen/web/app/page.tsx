"use client";

import { useCallback, useEffect, useState } from "react";
import { ProductDoc, FontInfo, PrinterInfo, IssueSet, CatalogEntry } from "@/lib/types";
import { defaultProduct, sanitizeProduct } from "@/lib/defaultProduct";
import { clientIssues } from "@/lib/fields";
import { TemplateDef } from "@/lib/liveRenderer";
import EditorTabs from "@/components/EditorTabs";
import LabelCard from "@/components/LabelCard";
import LabelPreview from "@/components/LabelPreview";
import LegalStatus from "@/components/LegalStatus";
import CatalogModal from "@/components/CatalogModal";
import { modelFromPrinterName, SUPPORTED_MODELS } from "@/lib/printers";
import { DEFAULT_TEMPLATE_ID, usesConfiguredLabel } from "@/lib/labelFormat";

const STORAGE_KEY = "bakelabel-product-v1";
const LOADED_KEY = "bakelabel-loaded-id";
const PRINT_SETTINGS_KEY = "bakelabel-print-settings-v1";

type PrintSettings = {
  printer?: string;
  model?: string;
  fontFamily?: string;
  lengthMm?: number;
  count?: number;
  autoCut?: boolean;
};

function storedPrintSettings(): PrintSettings {
  try {
    return JSON.parse(localStorage.getItem(PRINT_SETTINGS_KEY) || "{}") as PrintSettings;
  } catch {
    return {};
  }
}

export default function Page() {
  const [product, setProduct] = useState<ProductDoc>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return sanitizeProduct(raw ? JSON.parse(raw) : null);
    } catch {
      return defaultProduct();
    }
  });
  const [templates, setTemplates] = useState<TemplateDef[]>([]);
  const [templateId, setTemplateId] = useState(DEFAULT_TEMPLATE_ID);
  const [fonts, setFonts] = useState<FontInfo[]>([]);
  const [fontFamily, setFontFamily] = useState<string>(() => storedPrintSettings().fontFamily || "Lato");
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [printer, setPrinter] = useState<string>(() => storedPrintSettings().printer || "");
  const [lengthMm, setLengthMm] = useState<number>(() => storedPrintSettings().lengthMm || 42);
  const [model, setModel] = useState<string>(() => storedPrintSettings().model || "QL-700");
  const [hadStoredModel] = useState<boolean>(() => Boolean(storedPrintSettings().model));
  const [printCount, setPrintCount] = useState<number>(() => {
    const count = storedPrintSettings().count;
    return Number.isInteger(count) ? Math.min(100, Math.max(1, count!)) : 1;
  });
  const [autoCut, setAutoCut] = useState<boolean>(() => storedPrintSettings().autoCut !== false);
  const [printing, setPrinting] = useState(false);
  const [refreshingPrinters, setRefreshingPrinters] = useState(false);
  const [printMsg, setPrintMsg] = useState<string | null>(null);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LOADED_KEY);
    } catch {
      return null;
    }
  });

  const refreshPrinters = useCallback(async () => {
    setRefreshingPrinters(true);
    try {
      const response = await fetch("/api/printers", { cache: "no-store" });
      if (!response.ok) throw new Error("printers ophalen mislukt");
      const data = await response.json();
      const nextPrinters: PrinterInfo[] = data.printers ?? [];
      setPrinters(nextPrinters);
      setPrinter((current) => {
        // CUPS can briefly return no queues while it is reconnecting.  Do not
        // clear a working selection in that case: doing so disables Printen
        // until a later poll happens to succeed.
        if (nextPrinters.length === 0) return current;
        const currentPrinter = nextPrinters.find((item) => item.name === current);
        const savedName = storedPrintSettings().printer;
        const savedPrinter = nextPrinters.find((item) => item.name === savedName);
        const selected = currentPrinter ?? savedPrinter
          ?? nextPrinters.find((item) => item.default) ?? nextPrinters[0];
        if (selected && !currentPrinter && !hadStoredModel) {
          setModel(modelFromPrinterName(selected.name) || "QL-700");
        }
        return selected?.name ?? "";
      });
    } catch {
      // Keep the last known printer during a transient refresh failure.
    } finally {
      setRefreshingPrinters(false);
    }
  }, [hadStoredModel]);

  useEffect(() => {
    try {
      if (loadedId) localStorage.setItem(LOADED_KEY, loadedId);
      else localStorage.removeItem(LOADED_KEY);
    } catch {
      /* ignore */
    }
  }, [loadedId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(product));
  }, [product]);

  useEffect(() => {
    localStorage.setItem(PRINT_SETTINGS_KEY, JSON.stringify({
      printer, model, fontFamily, lengthMm, count: printCount, autoCut,
    }));
  }, [printer, model, fontFamily, lengthMm, printCount, autoCut]);

  useEffect(() => {
    fetch("/api/templates")
      .then((r) => r.json())
      .then((d) => {
        const list: TemplateDef[] = (d.templates ?? []).filter(usesConfiguredLabel);
        list.sort((a, b) => a.id.localeCompare(b.id));
        setTemplates(list);
        if (list.length) {
          const pref = list.find((t: TemplateDef) => t.id === DEFAULT_TEMPLATE_ID);
          setTemplateId(pref ? pref.id : list[0].id);
        }
      })
      .catch(() => {});
    fetch("/api/fonts")
      .then((r) => r.json())
      .then((d) => setFonts(d.fonts ?? []))
      .catch(() => {});
    void refreshPrinters();
  }, [refreshPrinters]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshPrinters();
    };
    const timer = window.setInterval(refreshWhenVisible, 5000);
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refreshPrinters]);

  useEffect(() => {
    if (!loadedId) return;
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const exists = (d.entries ?? []).some((e: CatalogEntry) => e.id === loadedId);
        if (!exists) setLoadedId(null);
      })
      .catch(() => {});
  }, []);

  const template = templates.find((t) => t.id === templateId) ?? templates[0] ?? null;

  const refreshCompanyLogo = () => {
    const revision = Date.now();
    setTemplates((current) => current.map((tpl) => ({
      ...tpl,
      elements: tpl.elements?.map((el) =>
        el.type === "svg" && el.src?.split("?", 1)[0] === "/api/company-logo"
          ? { ...el, src: `/api/company-logo?v=${revision}` }
          : el,
      ),
    })));
  };

  const onPrint = async () => {
    setPrintMsg(null);
    setPrinting(true);
    try {
      const res = await fetch("/api/print", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product, templateId, model, lengthMm, printer, font: fontFamily,
          count: printCount, autoCut,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setPrintMsg(data?.error ?? "Printen mislukt");
      } else if (data?.ok === false) {
        setPrintMsg("Het label voldoet nog niet aan de wet — los de fouten hieronder op.");
      } else {
        const copies = data?.count ?? printCount;
        setPrintMsg(`${copies} etiket${copies === 1 ? "" : "ten"} geprint op ${data?.printer || printer}.`);
      }
    } catch {
      setPrintMsg("Printen mislukt — is de printer aangesloten?");
    } finally {
      setPrinting(false);
    }
  };

  const resetProduct = () => {
    setProduct(defaultProduct());
    setLoadedId(null);
    setPrintMsg("Voorbeeldgegevens hersteld.");
    setTimeout(() => setPrintMsg(null), 4000);
  };

  const openEntry = (entry: CatalogEntry) => {
    const tpl = templates.find((t) => t.id === entry.templateId);
    setProduct(sanitizeProduct(entry.product));
    setTemplateId(tpl ? tpl.id : templates[0]?.id ?? DEFAULT_TEMPLATE_ID);
    setModel(entry.model);
    setLengthMm(entry.lengthMm);
    setFontFamily(entry.font);
    setLoadedId(entry.id);
    setCatalogOpen(false);
    setPrintMsg(`'${entry.name}' geopend.`);
    setTimeout(() => setPrintMsg(null), 3000);
  };

  // Deeplink vanuit BAKESYS: /?load=<id> opent dat etiket meteen. De parameter
  // wordt daarna uit de URL gehaald zodat een refresh niet opnieuw laadt en
  // eigen wijzigingen overschrijft.
  useEffect(() => {
    if (templates.length === 0) return;
    const id = new URLSearchParams(window.location.search).get("load");
    if (!id) return;
    window.history.replaceState({}, "", window.location.pathname);
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        const entry = (d.entries ?? []).find((e: CatalogEntry) => e.id === id);
        if (entry) openEntry(entry);
        else {
          setPrintMsg("Dat etiket bestaat niet (meer).");
          setTimeout(() => setPrintMsg(null), 4000);
        }
      })
      .catch(() => {});
    // templates moet geladen zijn voordat openEntry het sjabloon kan kiezen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates.length]);

  const issues: IssueSet = clientIssues(product);
  const errorCount = issues.errors.length;
  const warnCount = issues.warnings.length;

  return (
    <>
      <header className="header">
        <div className="logo">
          Bakelabel <span>·</span> Etikettenmaker
        </div>
        <div className="header-spacer" />
        <div className="header-status">
          {errorCount === 0 ? (
            <span className="pill pill-ok">Wettelijk in orde</span>
          ) : (
            <span className="pill pill-err">{errorCount} fout(en)</span>
          )}
          {warnCount > 0 && <span className="pill pill-warn">{warnCount} tip(s)</span>}
        </div>
        <select value={model} onChange={(e) => setModel(e.target.value)} aria-label="printermodel">
          {SUPPORTED_MODELS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <button className="btn btn-ghost" onClick={() => setCatalogOpen(true)}>
          Bewaard
        </button>
        <button className="btn btn-primary" onClick={onPrint} disabled={printing || !printer}>
          {printing ? <span className="spinner" /> : null}
          Printen
        </button>
      </header>

      <main className="layout">
        <div className="left-col">
          <LabelCard
            templates={templates}
            selected={templateId}
            onSelect={setTemplateId}
            product={product}
            lengthMm={lengthMm}
            setLengthMm={setLengthMm}
            fontFamily={fontFamily}
            onFont={setFontFamily}
            fonts={fonts}
            printer={printer}
            printers={printers}
            refreshingPrinters={refreshingPrinters}
            onRefreshPrinters={() => void refreshPrinters()}
            onPrinter={(name) => {
              setPrinter(name);
              const inferred = modelFromPrinterName(name);
              if (inferred) setModel(inferred);
            }}
            printCount={printCount}
            onPrintCount={setPrintCount}
            autoCut={autoCut}
            onAutoCut={setAutoCut}
          />
          <EditorTabs product={product} onChange={setProduct} onReset={resetProduct} onLogoUploaded={refreshCompanyLogo} />
        </div>

        <div className="preview-wrap">
          <div className="card">
            <h2>Voorvertoning</h2>
            <p className="sub">Live — rendert meteen met de ingevulde gegevens</p>
            <LabelPreview template={template} product={product} lengthMm={lengthMm} fontFamily={fontFamily} />
          </div>
          <LegalStatus issues={issues} />
          {printMsg && <div className="legal warn">{printMsg}</div>}
        </div>
      </main>

      <CatalogModal
        open={catalogOpen}
        onClose={() => setCatalogOpen(false)}
        templates={templates}
        product={product}
        templateId={templateId}
        model={model}
        lengthMm={lengthMm}
        font={fontFamily}
        loadedId={loadedId}
        onOpen={openEntry}
        onSetLoadedId={setLoadedId}
      />
    </>
  );
}
