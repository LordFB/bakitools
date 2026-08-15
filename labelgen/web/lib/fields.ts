import { ProductDoc, ALLERGENS, allergenNl, IssueSet } from "./types";
import { addDaysIso } from "./defaultProduct";

export interface Seg {
  text: string;
  bold: boolean;
  underline: boolean;
}

function d2(v: number): string {
  return v.toFixed(2).replace(".", ",");
}

function fmtPrice(v: number): string {
  return `€${d2(v)}`;
}

function fmtDate(iso: string): string {
  if (!iso) return "";
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function bestBefore(product: ProductDoc): string {
  const p = product.product;
  return p.produced_on ? addDaysIso(p.produced_on, p.shelf_life_days) : "";
}

export function presentAllergenList(product: ProductDoc): string[] {
  const ids = Array.from(new Set(product.ingredients.map((i) => i.allergen).filter(Boolean)));
  return ids
    .sort((a, b) => ALLERGENS.findIndex((x) => x.id === a) - ALLERGENS.findIndex((x) => x.id === b))
    .map(allergenNl);
}

export function mayContainList(product: ProductDoc): string {
  return product.allergens_may_contain.map(allergenNl).join(", ");
}

export function resolvePlain(product: ProductDoc, field: string): string | null {
  const p = product.product;
  switch (field) {
    case "product.name":
      return p.name;
    case "product.description":
      return p.description;
    case "product.category":
      return p.category;
    case "weight.net":
      return `${Math.round(p.net_weight_g)} g`;
    case "weight.net_label":
      return `Netto ${Math.round(p.net_weight_g)} g`;
    case "count.stuks":
      return `${p.count} stuks`;
    case "price.eur":
      return fmtPrice(p.price_eur);
    case "price.per_kg":
      return `${fmtPrice(p.price_per_kg_eur)} / kg`;
    case "price.per_100g":
      return `${fmtPrice(p.price_per_kg_eur / 10)} / 100 g`;
    case "price.stuk": {
      const per = p.count > 1 ? p.price_eur / p.count : p.price_eur;
      return `${fmtPrice(per)} / stuk`;
    }
    case "dates.best_before": {
      const d = fmtDate(bestBefore(product));
      return p.date_type === "TGT" ? `Te gebruiken tot: ${d}` : `Ten minste houdbaar tot: ${d}`;
    }
    case "dates.best_before_short": {
      return `${p.date_type}: ${fmtDate(bestBefore(product))}`;
    }
    case "dates.produced":
      return `Verpakt op: ${fmtDate(p.produced_on)}`;
    case "ingredients.plain":
      return "Ingrediënten: " + product.ingredients.map((i) => i.name).join(", ");
    case "operator.name":
      return product.operator.name;
    case "operator.line": {
      const o = product.operator;
      return [o.street, [o.postal_code, o.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
    }
    case "operator.full": {
      const line = resolvePlain(product, "operator.line");
      return line ? `${product.operator.name}, ${line}` : product.operator.name;
    }
    case "origin":
      return product.origin ? `Herkomst: ${product.origin}` : "";
    case "origin.plain":
      return product.origin;
    case "lot":
      return p.lot ? `Lot: ${p.lot}` : "";
    case "storage":
      return p.storage;
    case "storage.label":
      return p.storage ? `Bewaaradvies: ${p.storage}` : "";
    case "barcode.raw":
      return p.barcode;
    case "allergens.present_plain":
      return `Bevat: ${presentAllergenList(product).join(", ") || "geen van de wettelijke allergenen"}`;
    case "allergens.may_contain_plain": {
      const mc = mayContainList(product);
      return mc ? `Kan sporen bevatten van: ${mc}` : "";
    }
  }
  return null;
}

export function resolveRich(product: ProductDoc, field: string): Seg[] | null {
  switch (field) {
    case "ingredients.formatted": {
      const segs: Seg[] = [{ text: "Ingrediënten: ", bold: false, underline: false }];
      product.ingredients.forEach((ing, i) => {
        if (i > 0) segs.push({ text: ", ", bold: false, underline: false });
        const isAl = !!ing.allergen;
        segs.push({ text: ing.name, bold: isAl, underline: isAl });
      });
      return segs;
    }
    case "allergens.present": {
      const list = presentAllergenList(product);
      const segs: Seg[] = [{ text: "Bevat: ", bold: true, underline: false }];
      list.forEach((nl, i) => {
        if (i > 0) segs.push({ text: ", ", bold: true, underline: false });
        segs.push({ text: nl, bold: true, underline: true });
      });
      if (list.length === 0) segs.push({ text: "geen van de wettelijke allergenen", bold: false, underline: false });
      return segs;
    }
    case "allergens.present_short": {
      const list = presentAllergenList(product);
      const segs: Seg[] = [];
      list.forEach((nl, i) => {
        if (i > 0) segs.push({ text: ", ", bold: true, underline: false });
        segs.push({ text: nl, bold: true, underline: true });
      });
      if (list.length === 0) segs.push({ text: "geen allergenen", bold: false, underline: false });
      return segs;
    }
    case "allergens.may_contain": {
      const mc = mayContainList(product);
      if (!mc) return null;
      const segs: Seg[] = [{ text: "Kan sporen bevatten van: ", bold: false, underline: false }];
      const items = product.allergens_may_contain.map(allergenNl);
      items.forEach((nl, i) => {
        if (i > 0) segs.push({ text: ", ", bold: false, underline: false });
        segs.push({ text: nl, bold: true, underline: true });
      });
      return segs;
    }
    case "allergens.staff":
      return [{ text: "Voor allergeneninformatie: vraag ons personeel", bold: false, underline: false }];
  }
  return null;
}

export function nutritionLines(product: ProductDoc): string[] {
  const n = product.nutrition;
  if (!n || !Object.values(n).some((v) => v > 0)) return [];
  const dec = (v: number) => v.toFixed(1).replace(".", ",");
  const int = (v: number) => v.toFixed(0).replace(".", ",");
  return [
    "Voedingswaarde per 100 g",
    // Art. 32 / bijlage XV eisen zowel kJ als kcal. kJ is afgeleid (1 kcal =
    // 4,184 kJ) — dezelfde berekening als in core/src/layout.c.
    `Energie ${int(n.energy_kcal * 4.184)} kJ / ${int(n.energy_kcal)} kcal`,
    `Vet ${dec(n.fat_g)} g`,
    `waarvan verzadigd ${dec(n.satfat_g)} g`,
    `Koolhydraten ${dec(n.carbs_g)} g`,
    `waarvan suikers ${dec(n.sugars_g)} g`,
    `Eiwit ${dec(n.protein_g)} g`,
    `Zout ${dec(n.salt_g)} g`,
  ];
}

export function clientIssues(product: ProductDoc): IssueSet {
  const p = product.product;
  const o = product.operator;
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!p.name.trim()) errors.push("Productnaam ontbreekt (Verordening 1169/2011 art. 17)");
  if (product.ingredients.length === 0) errors.push("Ingrediëntenlijst ontbreekt (Verordening 1169/2011 art. 18)");
  if (p.net_weight_g <= 0) errors.push("Nettohoeveelheid ontbreekt (Verordening 1169/2011 art. 23)");
  if (!p.produced_on || p.shelf_life_days <= 0) errors.push("THT/TGT-datum ontbreekt (Verordening 1169/2011 art. 24)");
  if (!p.storage.trim()) errors.push("Bewaarvoorschriften ontbreken (Verordening 1169/2011 art. 25)");
  if (!o.name.trim()) errors.push("Naam van de levensmiddelenexploitant ontbreekt (art. 26)");
  if (!o.street.trim() && !o.city.trim()) errors.push("Adres van de levensmiddelenexploitant ontbreekt (art. 26)");
  if (!(p.price_eur > 0)) warnings.push("Prijs per stuk ontbreekt (Besluit prijsaanduiding)");
  if (!(p.price_per_kg_eur > 0)) warnings.push("Prijs per kg ontbreekt (Besluit prijsaanduiding)");
  if (!p.lot.trim()) warnings.push("Partij/lotnummer ontbreekt (Verordening 178/2002, herleidbaarheid)");
  if (!product.origin.trim()) warnings.push("Herkomstland niet vermeld (kan misleiden, art. 26 lid 2)");
  if (!product.nutrition || !Object.values(product.nutrition).some((v) => v > 0)) {
    warnings.push("Voedingswaarden ontbreken (vrijgesteld voor ambachtelijke bakkers, bijlage V)");
  }
  return { errors, warnings };
}
