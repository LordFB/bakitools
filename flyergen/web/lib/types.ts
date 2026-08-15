/** Documentmodel voor een flyer. Eén FlyerDoc = één PDF. */

export type FlyerKind = "sandwichmenu" | "allergenenlijst";

/** ISO-papierformaat; het enige wat de layout van de PDF hoeft te weten. */
export type PageSize = "A4" | "A5" | "A6";

export type Orientation = "portrait" | "landscape";

/**
 * De 14 wettelijk verplichte allergenen uit bijlage II van Verordening (EU)
 * 1169/2011. De sleutels zijn identiek aan die in labelgen, zodat een product
 * uit de gedeelde catalogus zonder vertaalslag in een flyer past.
 */
export const ALLERGENS = [
  "gluten",
  "schaaldieren",
  "eieren",
  "vis",
  "pinda",
  "soja",
  "melk",
  "noten",
  "selderij",
  "mosterd",
  "sesam",
  "sulfiet",
  "lupine",
  "weekdieren",
] as const;

export type Allergen = (typeof ALLERGENS)[number];

/** Eén regel op de flyer: een broodje, een taart, een lunchgerecht. */
export interface FlyerItem {
  id: string;
  name: string;
  /** Korte omschrijving onder de naam; mag leeg zijn. */
  description: string;
  /** Prijs in eurocent, zodat er nooit met floats gerekend wordt. */
  priceCents: number | null;
  allergens: Allergen[];
  /** Product-id uit de gedeelde BAKESYS-catalogus, als de regel daaruit komt. */
  productId: string | null;
}

/** Een kop met een groep items eronder ("Broodjes koud", "Zoet"). */
export interface FlyerSection {
  id: string;
  title: string;
  items: FlyerItem[];
}

export interface FlyerDoc {
  kind: FlyerKind;
  title: string;
  subtitle: string;
  /** Voettekst, bijvoorbeeld adres en openingstijden. */
  footer: string;
  pageSize: PageSize;
  orientation: Orientation;
  /** Aantal kolommen waarin de secties gezet worden (1 of 2). */
  columns: 1 | 2;
  sections: FlyerSection[];
}

/** Opgeslagen flyer in de catalogus. */
export interface FlyerEntry {
  id: string;
  name: string;
  doc: FlyerDoc;
  createdAt: string;
  updatedAt: string;
}

/** Product zoals flyergen het uit de gedeelde catalogus leest. */
export interface CatalogProduct {
  id: string;
  name: string;
  allergens: Allergen[];
  priceCents: number | null;
}
