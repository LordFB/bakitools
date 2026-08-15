import crypto from "crypto";
import { ALLERGENS, Allergen, FlyerDoc, FlyerItem, FlyerSection, PageSize } from "./types";

/** Een id dat zowel in de browser als op de server te maken is. */
export function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return Math.random().toString(36).slice(2, 12);
  }
}

export function emptyItem(): FlyerItem {
  return { id: newId(), name: "", description: "", priceCents: null, allergens: [], productId: null };
}

export function emptySection(title = "Nieuwe groep"): FlyerSection {
  return { id: newId(), title, items: [emptyItem()] };
}

export function defaultFlyer(): FlyerDoc {
  return {
    kind: "sandwichmenu",
    title: "Belegde broodjes",
    subtitle: "Dagelijks vers belegd",
    footer: "Vraag ons personeel naar de allergenen in ons assortiment.",
    pageSize: "A4",
    orientation: "portrait",
    columns: 1,
    sections: [emptySection("Broodjes koud"), emptySection("Broodjes warm")],
  };
}

const PAGE_SIZES: PageSize[] = ["A4", "A5", "A6"];

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function cents(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.max(0, Math.round(v));
}

function allergens(v: unknown): Allergen[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<Allergen>();
  for (const a of v) {
    if (typeof a === "string" && (ALLERGENS as readonly string[]).includes(a)) {
      seen.add(a as Allergen);
    }
  }
  // Vaste volgorde, zodat dezelfde selectie altijd dezelfde PDF oplevert.
  return ALLERGENS.filter((a) => seen.has(a));
}

function sanitizeItem(raw: unknown): FlyerItem {
  const o = (raw ?? {}) as Record<string, unknown>;
  return {
    id: str(o.id) || newId(),
    name: str(o.name),
    description: str(o.description),
    priceCents: cents(o.priceCents),
    allergens: allergens(o.allergens),
    productId: typeof o.productId === "string" ? o.productId : null,
  };
}

function sanitizeSection(raw: unknown): FlyerSection {
  const o = (raw ?? {}) as Record<string, unknown>;
  const items = Array.isArray(o.items) ? o.items.map(sanitizeItem) : [];
  return { id: str(o.id) || newId(), title: str(o.title), items };
}

/**
 * Maak van willekeurige input een geldig FlyerDoc. Alles wat binnenkomt via
 * localStorage, de API of de database gaat hier doorheen, zodat de renderer
 * nooit op een half document hoeft te verdedigen.
 */
export function sanitizeFlyer(raw: unknown): FlyerDoc {
  if (!raw || typeof raw !== "object") return defaultFlyer();
  const o = raw as Record<string, unknown>;
  const base = defaultFlyer();
  const sections = Array.isArray(o.sections) ? o.sections.map(sanitizeSection) : base.sections;
  return {
    kind: o.kind === "allergenenlijst" ? "allergenenlijst" : "sandwichmenu",
    title: str(o.title, base.title),
    subtitle: str(o.subtitle, base.subtitle),
    footer: str(o.footer, base.footer),
    pageSize: PAGE_SIZES.includes(o.pageSize as PageSize) ? (o.pageSize as PageSize) : base.pageSize,
    orientation: o.orientation === "landscape" ? "landscape" : "portrait",
    columns: o.columns === 2 ? 2 : 1,
    sections: sections.length ? sections : base.sections,
  };
}

/** "3,50" voor 350. Lege prijs geeft een lege string. */
export function formatPrice(c: number | null): string {
  if (c === null) return "";
  return (c / 100).toFixed(2).replace(".", ",");
}

/** Leest "3,50" of "3.50" en geeft 350. */
export function parsePrice(text: string): number | null {
  const cleaned = text.replace(/[^0-9.,]/g, "").replace(",", ".");
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}
