import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { formatPrice } from "./defaultFlyer";
import { ALLERGENS, Allergen, FlyerDoc, FlyerItem } from "./types";

/**
 * Flyer -> PDF.
 *
 * Bewust met pdf-lib en de standaard PDF-fonts: geen headless browser, geen
 * native binary, dus de module bouwt en draait overal waar Node draait. De
 * layout is een simpele kolomvloei — er wordt van boven naar beneden gezet en
 * bij een volle kolom naar de volgende kolom of pagina gesprongen.
 */

const MM = 72 / 25.4;

/** Formaten in punten (1 pt = 1/72"), staand. */
const SIZES: Record<string, [number, number]> = {
  A4: [210 * MM, 297 * MM],
  A5: [148 * MM, 210 * MM],
  A6: [105 * MM, 148 * MM],
};

const MARGIN = 16 * MM;
const GUTTER = 8 * MM;

/** Kleuren gelijk aan de UI, zodat scherm en print op elkaar lijken. */
const INK = rgb(0.17, 0.13, 0.09);
const INK_SOFT = rgb(0.42, 0.35, 0.27);
const AMBER = rgb(0.66, 0.39, 0.09);
const LINE = rgb(0.89, 0.85, 0.76);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
}

/**
 * De standaard-14 fonts zijn WinAnsi; tekens daarbuiten laten pdf-lib gooien.
 * Een flyer mag nooit klappen op een geplakt teken, dus onbekende tekens worden
 * vervangen in plaats van fataal.
 */
function winAnsi(text: string): string {
  return text
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/[^\x20-\x7E -ÿ]/g, "");
}

/** Breek tekst af op woordgrenzen binnen de gegeven breedte. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = winAnsi(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let line = words[0];
  for (const w of words.slice(1)) {
    const candidate = `${line} ${w}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = w;
    }
  }
  lines.push(line);
  return lines;
}

/** Korte codes achter een regel: (G, M, N) voor gluten, melk, noten. */
function allergenCodes(list: Allergen[]): string {
  if (!list.length) return "";
  const codes = list.map((a) => ALLERGENS.indexOf(a) + 1);
  return `(${codes.join(", ")})`;
}

/**
 * De cursor loopt door kolommen en pagina's heen. Alles wat tekent vraagt eerst
 * ruimte aan via need(); die springt door als het niet meer past.
 */
class Cursor {
  private page!: PDFPage;
  private column = 0;
  private y = 0;

  constructor(
    private readonly doc: PDFDocument,
    private readonly fonts: Fonts,
    private readonly width: number,
    private readonly height: number,
    private readonly columns: number,
    private readonly footer: string
  ) {
    this.newPage();
  }

  get columnWidth(): number {
    const usable = this.width - MARGIN * 2 - GUTTER * (this.columns - 1);
    return usable / this.columns;
  }

  get x(): number {
    return MARGIN + this.column * (this.columnWidth + GUTTER);
  }

  /** Onderkant van het zetgebied; de voettekst staat daaronder. */
  private get bottom(): number {
    return MARGIN + (this.footer ? 6 * MM : 0);
  }

  private newPage(): void {
    this.page = this.doc.addPage([this.width, this.height]);
    this.column = 0;
    this.y = this.height - MARGIN;
    this.drawFooter();
  }

  private drawFooter(): void {
    if (!this.footer) return;
    const size = 7.5;
    const text = winAnsi(this.footer);
    const w = this.fonts.regular.widthOfTextAtSize(text, size);
    this.page.drawText(text, {
      x: (this.width - w) / 2,
      y: MARGIN - 4 * MM,
      size,
      font: this.fonts.regular,
      color: INK_SOFT,
    });
  }

  /** Zorg dat er `h` punten vrij zijn; anders volgende kolom of pagina. */
  need(h: number): void {
    if (this.y - h >= this.bottom) return;
    if (this.column + 1 < this.columns) {
      this.column += 1;
      this.y = this.height - MARGIN;
    } else {
      this.newPage();
    }
  }

  text(
    value: string,
    opts: { size: number; font: PDFFont; color?: typeof INK; indent?: number }
  ): void {
    const indent = opts.indent ?? 0;
    for (const line of wrap(value, opts.font, opts.size, this.columnWidth - indent)) {
      this.need(opts.size * 1.3);
      this.y -= opts.size;
      this.page.drawText(line, {
        x: this.x + indent,
        y: this.y,
        size: opts.size,
        font: opts.font,
        color: opts.color ?? INK,
      });
      this.y -= opts.size * 0.3;
    }
  }

  /** Naam links, prijs rechts uitgelijnd op dezelfde regel. */
  itemLine(item: FlyerItem): void {
    const size = 10;
    const price = formatPrice(item.priceCents);
    const priceText = price ? `EUR ${price}` : "";
    const priceWidth = priceText ? this.fonts.bold.widthOfTextAtSize(priceText, size) + 6 : 0;
    const codes = allergenCodes(item.allergens);
    const nameText = codes ? `${item.name} ${codes}` : item.name;

    const lines = wrap(nameText, this.fonts.bold, size, this.columnWidth - priceWidth);
    if (!lines.length) return;

    this.need(size * 1.4);
    this.y -= size;
    lines.forEach((line, i) => {
      if (i > 0) {
        this.need(size * 1.4);
        this.y -= size * 1.3;
      }
      this.page.drawText(line, { x: this.x, y: this.y, size, font: this.fonts.bold, color: INK });
    });
    if (priceText) {
      this.page.drawText(priceText, {
        x: this.x + this.columnWidth - priceWidth + 6,
        y: this.y,
        size,
        font: this.fonts.bold,
        color: AMBER,
      });
    }
    this.y -= size * 0.3;
  }

  rule(): void {
    this.need(4);
    this.y -= 3;
    this.page.drawLine({
      start: { x: this.x, y: this.y },
      end: { x: this.x + this.columnWidth, y: this.y },
      thickness: 0.6,
      color: LINE,
    });
    this.y -= 4;
  }

  gap(h: number): void {
    this.y -= h;
  }
}

/** Legenda met de nummering van de 14 allergenen. */
function drawLegend(cur: Cursor, fonts: Fonts): void {
  cur.gap(6);
  cur.text("Allergenen", { size: 9, font: fonts.bold, color: INK_SOFT });
  const entries = ALLERGENS.map((a, i) => `${i + 1} ${a}`).join("  ·  ");
  cur.text(entries, { size: 7.5, font: fonts.regular, color: INK_SOFT });
}

export async function renderFlyerPdf(flyer: FlyerDoc): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
  };

  const [pw, ph] = SIZES[flyer.pageSize] ?? SIZES.A4;
  const [width, height] = flyer.orientation === "landscape" ? [ph, pw] : [pw, ph];

  doc.setTitle(winAnsi(flyer.title) || "Flyer");
  doc.setProducer("bakitools flyergen");
  doc.setCreationDate(new Date());

  const cur = new Cursor(doc, fonts, width, height, flyer.columns, flyer.footer);

  if (flyer.title) cur.text(flyer.title, { size: 20, font: fonts.bold });
  if (flyer.subtitle) cur.text(flyer.subtitle, { size: 10, font: fonts.italic, color: INK_SOFT });
  cur.rule();
  cur.gap(4);

  for (const section of flyer.sections) {
    const items = section.items.filter((i) => i.name.trim());
    if (!items.length && !section.title.trim()) continue;

    if (section.title.trim()) {
      cur.gap(6);
      // Vraag alvast ruimte voor de kop plus de eerste regel, zodat een kop
      // nooit alleen onderaan een kolom achterblijft.
      cur.need(13 * 1.3 + 10 * 1.4);
      cur.text(section.title, { size: 13, font: fonts.bold, color: AMBER });
      cur.gap(2);
    }

    for (const item of items) {
      cur.itemLine(item);
      if (item.description.trim()) {
        cur.text(item.description, { size: 8.5, font: fonts.italic, color: INK_SOFT });
      }
      cur.gap(3);
    }
  }

  const usesAllergens = flyer.sections.some((s) => s.items.some((i) => i.allergens.length));
  if (usesAllergens || flyer.kind === "allergenenlijst") drawLegend(cur, fonts);

  return doc.save();
}

/** Bestandsnaam voor de download: veilig op elk platform. */
export function pdfFilename(flyer: FlyerDoc): string {
  const base = winAnsi(flyer.title || "flyer")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "flyer"}.pdf`;
}
