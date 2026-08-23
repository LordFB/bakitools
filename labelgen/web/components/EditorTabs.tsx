"use client";

import { useEffect, useState } from "react";
import { ProductDoc, ALLERGENS, allergenNl } from "@/lib/types";
import { addDaysIso } from "@/lib/defaultProduct";
import { Section, Field, TextInput, NumInput, Select } from "./controls";

export type TabId = "product" | "price" | "shelf" | "ingredients" | "bakery" | "nutrition";

const TABS: { id: TabId; label: string }[] = [
  { id: "product", label: "Product" },
  { id: "price", label: "Prijs & gewicht" },
  { id: "shelf", label: "Houdbaarheid" },
  { id: "ingredients", label: "Ingrediënten & allergenen" },
  { id: "bakery", label: "Bakkerij & overig" },
  { id: "nutrition", label: "Voedingswaarden" },
];

type Badge = "err" | "warn" | null;

function tabBadge(tab: TabId, product: ProductDoc): Badge {
  const p = product.product;
  switch (tab) {
    case "product":
      return p.name.trim() ? null : "err";
    case "price":
      return p.price_eur > 0 && p.price_per_kg_eur > 0 ? null : "warn";
    case "shelf":
      return p.produced_on && p.shelf_life_days > 0 && p.storage.trim()
        ? null
        : "err";
    case "ingredients":
      return product.ingredients.some((i) => i.name.trim()) ? null : "err";
    case "bakery":
      return product.operator.name.trim() &&
        (product.operator.street.trim() || product.operator.city.trim())
        ? null
        : "err";
    case "nutrition":
      return product.nutrition &&
        Object.values(product.nutrition).some((v) => v > 0)
        ? null
        : "warn";
  }
}

export default function EditorTabs({
  product,
  onChange,
  onReset,
  onLogoUploaded,
}: {
  product: ProductDoc;
  onChange: (p: ProductDoc) => void;
  onReset: () => void;
  onLogoUploaded: () => void;
}) {
  const [tab, setTab] = useState<TabId>("product");
  return (
    <div className="editor">
      <div className="editor-head">
        <div className="tabs" role="tablist">
          {TABS.map((t) => {
            const badge = tabBadge(t.id, product);
            return (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={`tab ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
                {badge ? <span className={`dot dot-${badge}`} /> : null}
              </button>
            );
          })}
        </div>
        <button className="btn btn-ghost btn-sm" type="button" onClick={onReset}>
          Standaard herstellen
        </button>
      </div>
      <TabPanel tab={tab} product={product} onChange={onChange} onLogoUploaded={onLogoUploaded} />
    </div>
  );
}

function TabPanel({
  tab,
  product,
  onChange,
  onLogoUploaded,
}: {
  tab: TabId;
  product: ProductDoc;
  onChange: (p: ProductDoc) => void;
  onLogoUploaded: () => void;
}) {
  switch (tab) {
    case "product":
      return <ProductTab product={product} onChange={onChange} />;
    case "price":
      return <PriceTab product={product} onChange={onChange} />;
    case "shelf":
      return <ShelfTab product={product} onChange={onChange} />;
    case "ingredients":
      return <IngredientsTab product={product} onChange={onChange} />;
    case "bakery":
      return <BakeryTab product={product} onChange={onChange} onLogoUploaded={onLogoUploaded} />;
    case "nutrition":
      return <NutritionTab product={product} onChange={onChange} />;
  }
}

function ProductTab({ product, onChange }: { product: ProductDoc; onChange: (p: ProductDoc) => void }) {
  const p = product.product;
  const set = (patch: Partial<ProductDoc["product"]>) =>
    onChange({ ...product, product: { ...p, ...patch } });
  return (
    <Section title="Product" sub="Naam en omschrijving zoals op het etiket">
      <Field label="Productnaam *">
        <TextInput value={p.name} onChange={(v) => set({ name: v })} placeholder="bijv. Meergranenbol" />
      </Field>
      <Field label="Omschrijving">
        <TextInput value={p.description} onChange={(v) => set({ description: v })} placeholder="bijv. zacht bolletje met zonnebloempitten" />
      </Field>
      <div className="grid-2">
        <Field label="Categorie">
          <Select
            value={p.category}
            onChange={(v) => set({ category: v })}
            options={[
              { value: "brood", label: "Brood" },
              { value: "broodje", label: "Broodje / bolletje" },
              { value: "gebak", label: "Gebak" },
              { value: "koek", label: "Koek & biscuit" },
              { value: "taart", label: "Taart" },
              { value: "hartig", label: "Hartig" },
              { value: "", label: "Anders…" },
            ]}
          />
        </Field>
        <Field label="Barcode (EAN-13)">
          <TextInput value={p.barcode} onChange={(v) => set({ barcode: v.replace(/\D/g, "").slice(0, 13) })} placeholder="8712345678906" />
        </Field>
      </div>
    </Section>
  );
}

function PriceTab({ product, onChange }: { product: ProductDoc; onChange: (p: ProductDoc) => void }) {
  const p = product.product;
  const set = (patch: Partial<ProductDoc["product"]>) =>
    onChange({ ...product, product: { ...p, ...patch } });
  const derived =
    p.net_weight_g > 0 && p.price_eur > 0
      ? Math.round((p.price_eur / (p.net_weight_g / 1000)) * 100) / 100
      : null;
  const autoPerKg = () => {
    if (derived !== null) set({ price_per_kg_eur: derived });
  };
  // De prijs per kg wordt met de hand ingevuld en kan daardoor stilzwijgend
  // afwijken van stukprijs / gewicht. Meer dan een cent verschil is een fout,
  // geen afronding.
  const mismatch =
    derived !== null &&
    p.price_per_kg_eur > 0 &&
    Math.abs(p.price_per_kg_eur - derived) > 0.01;
  return (
    <Section title="Gewicht & prijs">
      <div className="grid-3">
        <Field label="Netto gewicht (g) *">
          <NumInput value={p.net_weight_g} onChange={(v) => set({ net_weight_g: v })} min={0} />
        </Field>
        <Field label="Aantal">
          <NumInput value={p.count} onChange={(v) => set({ count: Math.max(1, Math.round(v)) })} step={1} min={1} />
        </Field>
        <Field label="Prijs (€) *">
          <NumInput value={p.price_eur} onChange={(v) => set({ price_eur: v })} min={0} step={0.05} />
        </Field>
      </div>
      <div className="row">
        <div className="grow">
          <Field label="Prijs per kg (€)">
            <NumInput value={p.price_per_kg_eur} onChange={(v) => set({ price_per_kg_eur: v })} min={0} step={0.01} />
          </Field>
        </div>
        <button className="btn btn-ghost" type="button" onClick={autoPerKg} style={{ marginTop: 16 }}>
          Bereken
        </button>
      </div>
      {mismatch && (
        <div className="legal warn">
          Prijs per kg ({fmtEuro(p.price_per_kg_eur)}) komt niet overeen met stukprijs en gewicht
          (dat geeft {fmtEuro(derived!)}). Klik op Bereken om het gelijk te trekken.
        </div>
      )}
      <p className="hint">Prijs per stuk en per kg zijn verplicht (Besluit prijsaanduiding).</p>
    </Section>
  );
}

/** Nederlandse notatie, zoals op het etiket: €17,65 */
function fmtEuro(v: number): string {
  return `€${v.toFixed(2).replace(".", ",")}`;
}

function ShelfTab({ product, onChange }: { product: ProductDoc; onChange: (p: ProductDoc) => void }) {
  const p = product.product;
  const set = (patch: Partial<ProductDoc["product"]>) =>
    onChange({ ...product, product: { ...p, ...patch } });
  const bestBefore = p.produced_on ? addDaysIso(p.produced_on, p.shelf_life_days) : "";
  return (
    <Section title="Houdbaarheid & bewaring">
      <div className="grid-2">
        <Field label="Gebakken / verpakt op *">
          <input type="date" value={p.produced_on} onChange={(e) => set({ produced_on: e.target.value })} />
        </Field>
        <Field label="Type datum">
          <Select
            value={p.date_type}
            onChange={(v) => set({ date_type: v as "THT" | "TGT" })}
            options={[
              { value: "THT", label: "THT — ten minste houdbaar tot" },
              { value: "TGT", label: "TGT — te gebruiken tot" },
            ]}
          />
        </Field>
      </div>
      <div className="grid-2">
        <Field label="Houdbaar (dagen) *">
          <NumInput value={p.shelf_life_days} onChange={(v) => set({ shelf_life_days: Math.max(0, Math.round(v)) })} step={1} min={0} />
        </Field>
        <Field label="Bewaaradvies *">
          <TextInput value={p.storage} onChange={(v) => set({ storage: v })} placeholder="bijv. Bewaren op kamertemperatuur" />
        </Field>
      </div>
      {bestBefore && <p className="hint">Op het etiket: {p.date_type}: {bestBefore}</p>}
    </Section>
  );
}

function IngredientsTab({ product, onChange }: { product: ProductDoc; onChange: (p: ProductDoc) => void }) {
  const [catalog, setCatalog] = useState<{ id: string; name: string; allergen: string }[]>([]);
  const [catalogMessage, setCatalogMessage] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/ingredient-catalog")
      .then((res) => res.json())
      .then((data) => setCatalog(data.ingredients ?? []))
      .catch(() => setCatalogMessage("Ingrediëntensuggesties konden niet worden geladen."));
  }, []);

  const setIngredient = (idx: number, patch: { name?: string; allergen?: string }) =>
    onChange({
      ...product,
      ingredients: product.ingredients.map((ing, i) =>
        i === idx ? { ...ing, ...patch } : ing,
      ),
    });
  const findKnown = (name: string) =>
    catalog.find((entry) => entry.name.localeCompare(name.trim(), undefined, { sensitivity: "base" }) === 0);
  const changeIngredientName = (idx: number, name: string) => {
    const known = findKnown(name);
    setIngredient(idx, known ? { name, allergen: known.allergen } : { name });
  };
  const rememberIngredient = async (name: string, allergen: string) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    try {
      const res = await fetch("/api/ingredient-catalog", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: cleanName, allergen }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ingredient) throw new Error(data?.error || "Opslaan mislukt");
      setCatalog((current) => {
        const lower = cleanName.toLocaleLowerCase();
        const next = current.filter((entry) => entry.id !== data.ingredient.id && entry.name.toLocaleLowerCase() !== lower);
        next.push(data.ingredient);
        return next.sort((a, b) => a.name.localeCompare(b.name, "nl"));
      });
      setCatalogMessage(null);
    } catch {
      setCatalogMessage(`“${cleanName}” kon niet worden onthouden.`);
    }
  };
  const toggleMayContain = (id: string) =>
    onChange({
      ...product,
      allergens_may_contain: product.allergens_may_contain.includes(id)
        ? product.allergens_may_contain.filter((x) => x !== id)
        : [...product.allergens_may_contain, id],
    });
  const presentAllergens = Array.from(
    new Set(product.ingredients.map((i) => i.allergen).filter(Boolean)),
  );
  return (
    <Section title="Ingrediënten" sub="Afnemend naar gewicht. Allergenen worden vet + onderstreept op het etiket.">
      {product.ingredients.map((ing, i) => (
        <div className="ing-row" key={i}>
          <input
            value={ing.name}
            list="ingredient-catalog"
            autoComplete="off"
            onChange={(event) => changeIngredientName(i, event.target.value)}
            onBlur={() => void rememberIngredient(ing.name, ing.allergen)}
            placeholder="ingrediënt"
          />
          <select
            value={ing.allergen}
            onChange={(e) => {
              const allergen = e.target.value;
              setIngredient(i, { allergen });
              void rememberIngredient(ing.name, allergen);
            }}
          >
            <option value="">Geen allergeen</option>
            {ALLERGENS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nl}
              </option>
            ))}
          </select>
          <button
            className="icon-btn"
            type="button"
            aria-label="verwijder"
            onClick={() =>
              onChange({
                ...product,
                ingredients: product.ingredients.filter((_, idx) => idx !== i),
              })
            }
          >
            ×
          </button>
        </div>
      ))}
      <datalist id="ingredient-catalog">
        {catalog.map((entry) => (
          <option key={entry.id} value={entry.name}>
            {entry.allergen ? allergenNl(entry.allergen) : "Geen allergeen"}
          </option>
        ))}
      </datalist>
      <button
        className="btn btn-ghost"
        type="button"
        onClick={() =>
          onChange({
            ...product,
            ingredients: [...product.ingredients, { name: "", allergen: "" }],
          })
        }
      >
        + Ingrediënt toevoegen
      </button>
      {presentAllergens.length > 0 && (
        <p className="hint">
          Op het etiket: Bevat <b>{presentAllergens.map(allergenNl).join(", ")}</b>
        </p>
      )}
      <hr className="sep" />
      <h3 className="sub-h">Sporen van allergenen (may contain)</h3>
      <div className="chips">
        {ALLERGENS.map((a) => (
          <button
            key={a.id}
            className={`chip ${product.allergens_may_contain.includes(a.id) ? "on" : ""}`}
            type="button"
            onClick={() => toggleMayContain(a.id)}
          >
            {a.nl}
          </button>
        ))}
      </div>
      <p className="hint">Alleen aankruisen bij mogelijke kruisbesmetting (“kan sporen bevatten van …”).</p>
      {catalogMessage && <div className="legal warn">{catalogMessage}</div>}
    </Section>
  );
}

function BakeryTab({ product, onChange, onLogoUploaded }: { product: ProductDoc; onChange: (p: ProductDoc) => void; onLogoUploaded: () => void }) {
  const setOp = (patch: Partial<ProductDoc["operator"]>) =>
    onChange({ ...product, operator: { ...product.operator, ...patch } });
  return (
    <Section title="Bakkerij" sub="Naam + adres van de levensmiddelenexploitant (verplicht)">
      <div className="grid-2">
        <Field label="Naam *">
          <TextInput value={product.operator.name} onChange={(v) => setOp({ name: v })} placeholder="Bakkerij De Goudkruimel" />
        </Field>
        <Field label="Straat + nr *">
          <TextInput value={product.operator.street} onChange={(v) => setOp({ street: v })} placeholder="Hoofdstraat 12" />
        </Field>
      </div>
      <div className="grid-2">
        <Field label="Postcode">
          <TextInput value={product.operator.postal_code} onChange={(v) => setOp({ postal_code: v })} placeholder="1234 AB" />
        </Field>
        <Field label="Plaats *">
          <TextInput value={product.operator.city} onChange={(v) => setOp({ city: v })} placeholder="Amsterdam" />
        </Field>
      </div>
      <div className="grid-2">
        <Field label="Telefoon (optioneel)">
          <TextInput value={product.operator.phone} onChange={(v) => setOp({ phone: v })} placeholder="+31 20 1234567" />
        </Field>
        <Field label="Herkomstland">
          <TextInput value={product.origin} onChange={(v) => onChange({ ...product, origin: v })} placeholder="Nederland" />
        </Field>
      </div>
      <Field label="Partij / lotnummer">
        <TextInput value={product.product.lot} onChange={(v) => onChange({ ...product, product: { ...product.product, lot: v } })} placeholder="2604-02" />
      </Field>
      <CompanyLogoUploader onUploaded={onLogoUploaded} />
      <p className="hint">Het lotnummer zorgt voor herleidbaarheid (Verordening 178/2002).</p>
    </Section>
  );
}

function CompanyLogoUploader({ onUploaded }: { onUploaded: () => void }) {
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [revision, setRevision] = useState(() => Date.now());

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
      setMessage("Kies een SVG-bestand.");
      return;
    }
    if (file.size > 1024 * 1024) {
      setMessage("Het SVG-logo mag maximaal 1 MB zijn.");
      return;
    }
    setUploading(true);
    try {
      const res = await fetch("/api/company-logo", {
        method: "POST",
        headers: { "Content-Type": "image/svg+xml" },
        body: await file.text(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || "Uploaden mislukt");
      const nextRevision = Date.now();
      setRevision(nextRevision);
      setMessage("Logo opgeslagen en bijgewerkt in het logo-etiket.");
      onUploaded();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Uploaden mislukt");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="logo-upload">
      <div className="logo-upload-preview">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/company-logo?v=${revision}`} alt="Huidig bedrijfslogo" />
      </div>
      <div className="logo-upload-copy">
        <strong>Bedrijfslogo</strong>
        <span>SVG, maximaal 1 MB. Wordt gebruikt in het sjabloon “Met SVG-logo”.</span>
        <label className={`btn btn-ghost btn-sm ${uploading ? "disabled" : ""}`}>
          {uploading ? "Uploaden…" : "SVG-logo kiezen"}
          <input
            type="file"
            accept=".svg,image/svg+xml"
            disabled={uploading}
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {message && <span className="logo-upload-message">{message}</span>}
      </div>
    </div>
  );
}

function NutritionTab({ product, onChange }: { product: ProductDoc; onChange: (p: ProductDoc) => void }) {
  const setNut = (patch: Partial<NonNullable<ProductDoc["nutrition"]>>) =>
    onChange({
      ...product,
      nutrition: { ...(product.nutrition ?? emptyNut()), ...patch },
    });
  return (
    <Section title="Voedingswaarden" sub="Optioneel voor ambachtelijke bakkers — per 100 g">
      <div className="grid-3">
        <Field label="Energie (kcal)"><NumInput value={product.nutrition?.energy_kcal ?? 0} onChange={(v) => setNut({ energy_kcal: v })} /></Field>
        <Field label="Vet (g)"><NumInput value={product.nutrition?.fat_g ?? 0} onChange={(v) => setNut({ fat_g: v })} /></Field>
        <Field label="Verzadigd (g)"><NumInput value={product.nutrition?.satfat_g ?? 0} onChange={(v) => setNut({ satfat_g: v })} /></Field>
        <Field label="Koolhydraten (g)"><NumInput value={product.nutrition?.carbs_g ?? 0} onChange={(v) => setNut({ carbs_g: v })} /></Field>
        <Field label="Suikers (g)"><NumInput value={product.nutrition?.sugars_g ?? 0} onChange={(v) => setNut({ sugars_g: v })} /></Field>
        <Field label="Eiwit (g)"><NumInput value={product.nutrition?.protein_g ?? 0} onChange={(v) => setNut({ protein_g: v })} /></Field>
        <Field label="Zout (g)"><NumInput value={product.nutrition?.salt_g ?? 0} onChange={(v) => setNut({ salt_g: v })} /></Field>
      </div>
    </Section>
  );
}

function emptyNut() {
  return {
    energy_kcal: 0,
    fat_g: 0,
    satfat_g: 0,
    carbs_g: 0,
    sugars_g: 0,
    protein_g: 0,
    salt_g: 0,
  };
}
