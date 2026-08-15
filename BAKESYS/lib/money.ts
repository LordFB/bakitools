/**
 * Money handling. Everything is integer cents internally; euros only exist at
 * the edges (labelgen's product_doc uses euro floats, and the UI renders Dutch
 * notation). Matches labelgen's fmt_nl_price output: "€1,50".
 */

export function eurosToCents(eur: number): number {
  if (!Number.isFinite(eur)) return 0;
  return Math.round(eur * 100);
}

export function centsToEuros(cents: number): number {
  return cents / 100;
}

/** "€1,50" — Dutch decimal comma, matching the printed label. */
export function fmtEur(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || !Number.isFinite(cents)) return "—";
  const neg = cents < 0;
  const v = Math.abs(cents);
  const s = `€${Math.floor(v / 100)},${String(v % 100).padStart(2, "0")}`;
  return neg ? `-${s}` : s;
}

/** "65,3%" or "—" when undefined. */
export function fmtPct(pct: number | null | undefined, decimals = 1): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return "—";
  return `${pct.toFixed(decimals).replace(".", ",")}%`;
}

/** Dutch decimal for quantities: 12,5 */
export function fmtQty(v: number, decimals = 0): string {
  if (!Number.isFinite(v)) return "—";
  const s = Number.isInteger(v) && decimals === 0 ? String(v) : v.toFixed(decimals);
  return s.replace(".", ",");
}

/**
 * Margin in cents and percent of the sale price.
 * Returns nulls when either side is unknown, so the UI can show "—" rather than
 * a misleading 100%.
 */
export function margin(
  saleCents: number | null,
  costCents: number | null
): { cents: number | null; pct: number | null } {
  if (saleCents === null || costCents === null) return { cents: null, pct: null };
  const cents = saleCents - costCents;
  const pct = saleCents > 0 ? (cents / saleCents) * 100 : null;
  return { cents, pct };
}

/**
 * Cost of one unit given a purchase price that may be quoted per kg.
 * A 'kg' price needs the product's net weight to become a per-unit cost.
 */
export function unitCostCents(
  priceCents: number,
  unit: "stuk" | "kg",
  netWeightG: number | null
): number | null {
  if (unit === "stuk") return priceCents;
  if (!netWeightG || netWeightG <= 0) return null;
  return Math.round((priceCents * netWeightG) / 1000);
}

/** Whole days from today to an ISO date. Negative means already past. */
export function daysUntil(iso: string, from?: Date): number {
  const base = from ?? new Date();
  const a = Date.UTC(base.getFullYear(), base.getMonth(), base.getDate());
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return 0;
  const b = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return Math.round((b - a) / 86400000);
}

/** Dutch display date: 2026-08-07 -> 07-08-2026, matching labelgen's fmt_date_nl. */
export function fmtDateNl(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

/** Add days to an ISO date, mirroring labelgen's add_days_iso. */
export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
