export const SUPPORTED_MODELS = [
  "QL-500", "QL-550", "QL-560", "QL-570", "QL-580N", "QL-650TD",
  "QL-700", "QL-710W", "QL-720NW", "QL-800", "QL-810W", "QL-820NWB",
  "QL-1050", "QL-1060N", "QL-1100", "QL-1110NWB", "QL-1115NWB",
  "PT-P750W", "PT-P900W",
] as const;

/** Infer the raster protocol model from a normal Windows/CUPS queue name. */
export function modelFromPrinterName(name: string): string | null {
  const normalized = name.toUpperCase().replace(/[\s_]+/g, "-");
  return [...SUPPORTED_MODELS]
    .sort((a, b) => b.length - a.length)
    .find((model) => normalized.includes(model)) ?? null;
}
