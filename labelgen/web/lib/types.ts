export interface Ingredient {
  name: string;
  allergen: string;
}

export interface Operator {
  name: string;
  street: string;
  postal_code: string;
  city: string;
  phone: string;
}

export interface Nutrition {
  energy_kcal: number;
  fat_g: number;
  satfat_g: number;
  carbs_g: number;
  sugars_g: number;
  protein_g: number;
  salt_g: number;
}

export interface ProductDoc {
  product: {
    name: string;
    description: string;
    category: string;
    net_weight_g: number;
    count: number;
    price_eur: number;
    price_per_kg_eur: number;
    barcode: string;
    lot: string;
    produced_on: string;
    shelf_life_days: number;
    date_type: "THT" | "TGT";
    storage: string;
  };
  ingredients: Ingredient[];
  allergens_may_contain: string[];
  operator: Operator;
  origin: string;
  nutrition: Nutrition | null;
}

export interface IssueSet {
  errors: string[];
  warnings: string[];
}

export interface RenderInfo {
  width: number;
  height: number;
  width_mm: number;
  height_mm: number;
  model: string;
  label_size: string;
  issues: IssueSet;
  ink_dots?: number;
}

export interface TemplateInfo {
  id: string;
  name: string;
}

export interface FontInfo {
  family: string;
  weight: string;
  bold: boolean;
}

export interface PrinterInfo {
  name: string;
  default: boolean;
}

export interface CatalogEntry {
  id: string;
  name: string;
  product: ProductDoc;
  templateId: string;
  model: string;
  lengthMm: number;
  font: string;
  createdAt: string;
  updatedAt: string;
}

export const ALLERGENS: { id: string; nl: string }[] = [
  { id: "gluten", nl: "Gluten (tarwe)" },
  { id: "crustaceans", nl: "Schaaldieren" },
  { id: "eggs", nl: "Eieren" },
  { id: "fish", nl: "Vis" },
  { id: "peanuts", nl: "Pinda's" },
  { id: "soy", nl: "Soja" },
  { id: "milk", nl: "Melk" },
  { id: "nuts", nl: "Noten" },
  { id: "celery", nl: "Selderij" },
  { id: "mustard", nl: "Mosterd" },
  { id: "sesame", nl: "Sesam" },
  { id: "sulphites", nl: "Sulfiet" },
  { id: "lupin", nl: "Lupine" },
  { id: "molluscs", nl: "Weekdieren" },
];

export function allergenNl(id: string): string {
  const a = ALLERGENS.find((x) => x.id === id);
  return a ? a.nl : id;
}
