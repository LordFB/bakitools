import { ProductDoc } from "./types";

export function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function defaultProduct(): ProductDoc {
  return {
    product: {
      name: "Meergranenbol",
      description: "zacht bolletje met zonnebloempitten",
      category: "brood",
      net_weight_g: 85,
      count: 1,
      price_eur: 1.5,
      price_per_kg_eur: 17.65,
      barcode: "8712345678906",
      lot: "",
      produced_on: todayIso(),
      shelf_life_days: 3,
      date_type: "THT",
      storage: "Bewaren op kamertemperatuur, niet in de koeling",
    },
    ingredients: [
      { name: "tarwemeel", allergen: "gluten" },
      { name: "roggebloem", allergen: "gluten" },
      { name: "water", allergen: "" },
      { name: "zonnebloempitten", allergen: "" },
      { name: "gist", allergen: "" },
      { name: "zout", allergen: "" },
      { name: "melk", allergen: "milk" },
    ],
    allergens_may_contain: ["nuts"],
    operator: {
      name: "Bakkerij De Goudkruimel",
      street: "Hoofdstraat 12",
      postal_code: "1234 AB",
      city: "Amsterdam",
      phone: "",
    },
    origin: "Nederland",
    nutrition: {
      energy_kcal: 265,
      fat_g: 4.2,
      satfat_g: 1.1,
      carbs_g: 48,
      sugars_g: 3.1,
      protein_g: 9.5,
      salt_g: 1.2,
    },
  };
}

function num(v: unknown, d: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : d;
}

function str(v: unknown, d: string): string {
  return typeof v === "string" ? v : d;
}

export function sanitizeProduct(raw: unknown): ProductDoc {
  const d = defaultProduct();
  if (!raw || typeof raw !== "object") return d;
  const r = raw as Record<string, unknown>;
  const p = (r.product ?? {}) as Record<string, unknown>;
  const ing = Array.isArray(r.ingredients)
    ? r.ingredients
        .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
        .map((x) => ({
          name: str(x.name, ""),
          allergen: str(x.allergen, ""),
        }))
    : [];
  const name = str(p.name, "");
  const emptyState = name.trim() === "" && ing.length === 0;
  if (emptyState) return d;
  const op = (r.operator ?? {}) as Record<string, unknown>;
  const nut = r.nutrition && typeof r.nutrition === "object" ? (r.nutrition as Record<string, unknown>) : {};
  const dateType = str(p.date_type, "THT");
  return {
    product: {
      name: str(p.name, d.product.name),
      description: str(p.description, d.product.description),
      category: str(p.category, d.product.category),
      net_weight_g: num(p.net_weight_g, d.product.net_weight_g),
      count: Math.max(1, Math.round(num(p.count, d.product.count))),
      price_eur: num(p.price_eur, d.product.price_eur),
      price_per_kg_eur: num(p.price_per_kg_eur, d.product.price_per_kg_eur),
      barcode: str(p.barcode, d.product.barcode),
      lot: str(p.lot, d.product.lot),
      produced_on: str(p.produced_on, d.product.produced_on),
      shelf_life_days: Math.max(0, Math.round(num(p.shelf_life_days, d.product.shelf_life_days))),
      date_type: dateType === "TGT" ? "TGT" : "THT",
      storage: str(p.storage, d.product.storage),
    },
    ingredients: ing.length > 0 ? ing : d.ingredients,
    allergens_may_contain: Array.isArray(r.allergens_may_contain)
      ? r.allergens_may_contain.filter((x): x is string => typeof x === "string")
      : [],
    operator: {
      name: str(op.name, d.operator.name),
      street: str(op.street, d.operator.street),
      postal_code: str(op.postal_code, d.operator.postal_code),
      city: str(op.city, d.operator.city),
      phone: str(op.phone, d.operator.phone),
    },
    origin: str(r.origin, d.origin),
    nutrition: {
      energy_kcal: num(nut.energy_kcal, d.nutrition!.energy_kcal),
      fat_g: num(nut.fat_g, d.nutrition!.fat_g),
      satfat_g: num(nut.satfat_g, d.nutrition!.satfat_g),
      carbs_g: num(nut.carbs_g, d.nutrition!.carbs_g),
      sugars_g: num(nut.sugars_g, d.nutrition!.sugars_g),
      protein_g: num(nut.protein_g, d.nutrition!.protein_g),
      salt_g: num(nut.salt_g, d.nutrition!.salt_g),
    },
  };
}
