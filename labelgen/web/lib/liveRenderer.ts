import { ProductDoc } from "./types";
import { resolvePlain, resolveRich, nutritionLines, Seg } from "./fields";

export interface TplElement {
  type?: string;
  field?: string;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  font?: string;
  size?: number;
  bold?: boolean;
  align?: string;
  valign?: string;
  shrink?: boolean;
  format?: string;
  thickness?: number;
  src?: string;
  data?: string;
  bitmap_width?: number;
  bitmap_height?: number;
}

export interface TemplateDef {
  id: string;
  name: string;
  media?: {
    size?: string;
    width_mm?: number;
    height_mm?: number;
    length_mm?: number;
  };
  model?: string;
  elements?: TplElement[];
}

const DPM = 300 / 25.4;
const MM = (v: number) => Math.round(v * DPM);
const PT = (v: number) => Math.round((v * 300) / 72);

const DEVICE: Record<string, { bytes: number }> = {
  "QL-500": { bytes: 90 },
  "QL-550": { bytes: 90 },
  "QL-560": { bytes: 90 },
  "QL-570": { bytes: 90 },
  "QL-580N": { bytes: 90 },
  "QL-650TD": { bytes: 90 },
  "QL-700": { bytes: 90 },
  "QL-710W": { bytes: 90 },
  "QL-720NW": { bytes: 90 },
  "QL-800": { bytes: 90 },
  "QL-810W": { bytes: 90 },
  "QL-820NWB": { bytes: 90 },
  "QL-1050": { bytes: 162 },
  "QL-1060N": { bytes: 162 },
  "QL-1100": { bytes: 162 },
  "QL-1110NWB": { bytes: 162 },
  "QL-1115NWB": { bytes: 162 },
  "PT-P750W": { bytes: 16 },
  "PT-P900W": { bytes: 70 },
};

const LABELS: Record<string, { w: number; h: number; dieCut: boolean; printW: number; printH: number }> = {
  "12": { w: 12, h: 0, dieCut: false, printW: 106, printH: 0 },
  "29": { w: 29, h: 0, dieCut: false, printW: 306, printH: 0 },
  "38": { w: 38, h: 0, dieCut: false, printW: 413, printH: 0 },
  "50": { w: 50, h: 0, dieCut: false, printW: 554, printH: 0 },
  "54": { w: 54, h: 0, dieCut: false, printW: 590, printH: 0 },
  "62": { w: 62, h: 0, dieCut: false, printW: 696, printH: 0 },
  "102": { w: 102, h: 0, dieCut: false, printW: 1164, printH: 0 },
  "103": { w: 104, h: 0, dieCut: false, printW: 1200, printH: 0 },
  "17x54": { w: 17, h: 54, dieCut: true, printW: 165, printH: 566 },
  "17x87": { w: 17, h: 87, dieCut: true, printW: 165, printH: 956 },
  "23x23": { w: 23, h: 23, dieCut: true, printW: 202, printH: 202 },
  "29x42": { w: 29, h: 42, dieCut: true, printW: 306, printH: 425 },
  "29x90": { w: 29, h: 90, dieCut: true, printW: 306, printH: 991 },
  "39x48": { w: 39, h: 48, dieCut: true, printW: 425, printH: 495 },
  "52x29": { w: 52, h: 29, dieCut: true, printW: 578, printH: 271 },
  "62x29": { w: 62, h: 29, dieCut: true, printW: 696, printH: 271 },
  "62x100": { w: 62, h: 100, dieCut: true, printW: 696, printH: 1109 },
  "102x51": { w: 102, h: 51, dieCut: true, printW: 1164, printH: 526 },
  "102x152": { w: 102, h: 153, dieCut: true, printW: 1164, printH: 1660 },
};

export function labelGeometry(tpl: TemplateDef, lengthMm: number): { printW: number; printH: number } {
  const media = tpl.media ?? {};
  const size = media.size ?? "";
  if (size && LABELS[size]) {
    const l = LABELS[size];
    const h = l.dieCut ? l.printH : Math.round((lengthMm || media.length_mm || 30) * DPM);
    return { printW: l.printW, printH: h };
  }
  const wMm = media.width_mm || 62;
  const hMm = media.height_mm || 0;
  const printW = MM(wMm);
  const printH = hMm > 0 ? MM(hMm) : Math.round((lengthMm || media.length_mm || 30) * DPM);
  return { printW, printH };
}

function alignFactor(align: string | undefined, dflt: number): number {
  if (align === "center" || align === "middle") return 1;
  if (align === "right") return 2;
  return dflt;
}

interface Char {
  ch: string;
  bold: boolean;
  underline: boolean;
  width: number;
}

interface Line {
  start: number;
  len: number;
  width: number;
}

function flatten(text: string | Seg[]): Char[] {
  const out: Char[] = [];
  if (Array.isArray(text)) {
    for (const seg of text) {
      for (const ch of seg.text) out.push({ ch, bold: seg.bold, underline: seg.underline, width: 0 });
    }
  } else {
    for (const ch of text) out.push({ ch, bold: false, underline: false, width: 0 });
  }
  return out;
}

function isSpace(ch: string): boolean {
  return ch === " " || ch === "\t";
}

function wrapLines(chars: Char[], w: number): { lines: Line[]; overflow: boolean } {
  const lines: Line[] = [];
  let overflow = false;
  let i = 0;
  const n = chars.length;
  while (i < n) {
    if (chars[i].ch === "\n") {
      i++;
      continue;
    }
    let j = i;
    let width = 0;
    let lastSpace = -1;
    while (j < n && chars[j].ch !== "\n") {
      if (isSpace(chars[j].ch) && j > i) lastSpace = j;
      if (width + chars[j].width > w && j > i) break;
      width += chars[j].width;
      j++;
    }
    let end: number;
    let next: number;
    if (j >= n || chars[j].ch === "\n") {
      end = j;
      next = j < n && chars[j].ch === "\n" ? j + 1 : j;
    } else if (lastSpace > i) {
      end = lastSpace;
      next = lastSpace + 1;
    } else {
      end = j;
      next = j;
    }
    while (end > i && isSpace(chars[end - 1].ch)) end--;
    if (end === i) {
      next = i;
      while (next < n && isSpace(chars[next].ch)) next++;
    }
    let lw = 0;
    for (let k = i; k < end; k++) lw += chars[k].width;
    if (lw > w) overflow = true;
    lines.push({ start: i, len: end - i, width: lw });
    i = next;
  }
  return { lines, overflow };
}

function fontString(family: string, sizePx: number, bold: boolean): string {
  return `${bold ? 700 : 400} ${sizePx}px "${family}", sans-serif`;
}

function measureAll(ctx: CanvasRenderingContext2D, chars: Char[], family: string, sizePx: number) {
  for (const c of chars) {
    ctx.font = fontString(family, sizePx, c.bold);
    c.width = ctx.measureText(c.ch).width;
  }
}

function drawRichText(
  ctx: CanvasRenderingContext2D,
  text: string | Seg[],
  x: number,
  y: number,
  w: number,
  h: number,
  family: string,
  sizePx: number,
  align: number,
  valign: number,
  shrink: boolean,
): boolean {
  let chars = flatten(text);
  if (chars.length === 0) return false;
  let size = sizePx;
  let lines: Line[] = [];
  let overflow = false;
  const minSize = Math.max(4, Math.floor(sizePx * 0.4));
  while (size >= minSize) {
    measureAll(ctx, chars, family, size);
    const r = wrapLines(chars, w);
    lines = r.lines;
    overflow = r.overflow;
    const totalH = lines.length * size * 1.15;
    if (!overflow && (h <= 0 || totalH <= h)) break;
    size = Math.max(minSize, Math.floor(size * 0.85));
  }
  if (lines.length === 0) return false;
  const lineH = size * 1.15;
  const totalH = lineH * lines.length;
  let yOffset = 0;
  if (h > 0) {
    if (valign === 1) yOffset = Math.max(0, (h - totalH) / 2);
    else if (valign === 2) yOffset = Math.max(0, h - totalH);
  }
  const ascent = size * 0.78;
  ctx.fillStyle = "#000";
  for (let li = 0; li < lines.length; li++) {
    const ln = lines[li];
    let xStart = x;
    if (align === 1) xStart = x + (w - ln.width) / 2;
    else if (align === 2) xStart = x + w - ln.width;
    const baseline = y + yOffset + lineH * li + ascent;
    let pen = xStart;
    for (let k = ln.start; k < ln.start + ln.len; k++) {
      const c = chars[k];
      ctx.font = fontString(family, size, c.bold);
      ctx.fillText(c.ch, pen, baseline);
      if (c.underline) {
        const thick = Math.max(1, Math.floor(size / 12));
        ctx.fillRect(pen, baseline + 2, c.width, thick);
      }
      pen += c.width;
    }
  }
  return overflow;
}

const EAN_L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const EAN_G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
const EAN_R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
const EAN_P = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

function ean13Checksum(digits: number[]): number {
  let sum = 0;
  digits.forEach((d, i) => (sum += i % 2 === 0 ? d : d * 3));
  return (10 - (sum % 10)) % 10;
}

function drawEan13(ctx: CanvasRenderingContext2D, data: string, x: number, y: number, w: number, h: number, align: number) {
  let digits = data.replace(/\D/g, "").split("").map(Number);
  if (digits.length === 12) digits.push(ean13Checksum(digits));
  if (digits.length !== 13) return;
  const mods: number[] = [];
  const push = (pat: string) => {
    for (const ch of pat) mods.push(ch === "1" ? 1 : 0);
  };
  push("101");
  const parity = EAN_P[digits[0]];
  for (let i = 0; i < 6; i++) push(parity[i] === "L" ? EAN_L[digits[i + 1]] : EAN_G[digits[i + 1]]);
  push("01010");
  for (let i = 0; i < 6; i++) push(EAN_R[digits[i + 7]]);
  push("101");
  const scale = Math.max(1, Math.floor(w / mods.length));
  const total = mods.length * scale;
  const x0 = align === 1 ? x + Math.floor((w - total) / 2) : align === 2 ? x + w - total : x;
  ctx.fillStyle = "#000";
  for (let i = 0; i < mods.length; i++) {
    if (mods[i]) ctx.fillRect(x0 + i * scale, y, scale, h);
  }
}

const CODE128 = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212",
  "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321",
  "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212",
  "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];

function drawCode128(ctx: CanvasRenderingContext2D, data: string, x: number, y: number, w: number, h: number, align: number) {
  if (!data) return;
  const mods: number[] = [];
  const pushSym = (code: number) => {
    const pat = CODE128[code];
    for (let i = 0; i < pat.length; i++) {
      const run = Number(pat[i]);
      const on = i % 2 === 0 ? 1 : 0;
      for (let r = 0; r < run; r++) mods.push(on);
    }
  };
  const allDigits = /^\d+$/.test(data) && data.length % 2 === 0;
  const vals: number[] = [];
  if (allDigits) {
    pushSym(105);
    for (let i = 0; i < data.length; i += 2) {
      const v = Number(data[i]) * 10 + Number(data[i + 1]);
      vals.push(v);
      pushSym(v);
    }
  } else {
    pushSym(104);
    for (const ch of data) {
      const v = ch.charCodeAt(0) - 32;
      if (v < 0 || v > 95) return;
      vals.push(v);
      pushSym(v);
    }
  }
  let checksum = allDigits ? 105 : 104;
  vals.forEach((v, i) => (checksum = (checksum + v * (i + 1)) % 103));
  pushSym(checksum);
  pushSym(106);
  const scale = Math.max(1, Math.floor((w - 20) / mods.length));
  const total = mods.length * scale;
  const x0 = (align === 1 ? x + Math.floor((w - total) / 2) : align === 2 ? x + w - total : x) + 10;
  ctx.fillStyle = "#000";
  for (let i = 0; i < mods.length; i++) {
    if (mods[i]) ctx.fillRect(x0 + i * scale, y, scale, h);
  }
}

export function renderLabel(
  canvas: HTMLCanvasElement,
  tpl: TemplateDef,
  product: ProductDoc,
  lengthMm: number,
  fontFamily: string,
  maxWidth = 680,
) {
  const geom = labelGeometry(tpl, lengthMm);
  const scale = Math.min(1, maxWidth / geom.printW);
  canvas.width = Math.max(1, Math.round(geom.printW * scale));
  canvas.height = Math.max(1, Math.round(geom.printH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, geom.printW, geom.printH);
  ctx.textBaseline = "alphabetic";
  for (const el of tpl.elements ?? []) {
    const type = el.type ?? "text";
    const field = el.field ?? "";
    const x = MM(el.x ?? 0);
    const y = MM(el.y ?? 0);
    const w = MM(el.w ?? 0) || geom.printW - x;
    const h = MM(el.h ?? 0) || geom.printH - y;
    if (type === "text" || type === "price") {
      const segs = field ? resolveRich(product, field) : null;
      const plain = segs && segs.length ? null : field ? resolvePlain(product, field) : null;
      const content: string | Seg[] = segs && segs.length ? segs : (plain ?? "");
      if (!content) continue;
      drawRichText(
        ctx,
        content,
        x,
        y,
        w,
        h,
        fontFamily || el.font || "sans-serif",
        PT(el.size ?? 8),
        alignFactor(el.align, 0),
        alignFactor(el.valign, 0),
        !!el.shrink,
      );
    } else if (type === "barcode") {
      const data = field ? resolvePlain(product, field) ?? "" : "";
      if (!data) continue;
      const fmt = el.format ?? "ean13";
      if (fmt === "code128" || fmt === "128") drawCode128(ctx, data, x, y, w, h, alignFactor(el.align, 1));
      else drawEan13(ctx, data, x, y, w, h, alignFactor(el.align, 1));
    } else if (type === "hline") {
      const thick = Math.max(1, MM(el.thickness ?? 0.2));
      ctx.fillStyle = "#000";
      ctx.fillRect(x, y, w, thick);
    } else if (type === "svg" && el.src) {
      drawSvg(ctx, el.src, x, y, w, h, () =>
        renderLabel(canvas, tpl, product, lengthMm, fontFamily, maxWidth),
      );
    } else if (type === "nutrition") {
      const lines = nutritionLines(product);
      if (lines.length) {
        drawRichText(ctx, lines.join("\n"), x, y, w, h, fontFamily || el.font || "sans-serif", PT(el.size ?? 6), 0, 0, !!el.shrink);
      }
    }
  }
}

const svgImages = new Map<string, HTMLImageElement>();

function drawSvg(
  ctx: CanvasRenderingContext2D,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number,
  redraw: () => void,
) {
  let img = svgImages.get(src);
  if (!img) {
    img = new Image();
    img.decoding = "async";
    img.onload = redraw;
    img.src = src;
    svgImages.set(src, img);
  }
  if (!img.complete || !img.naturalWidth) return;
  ctx.save();
  ctx.filter = "grayscale(1) contrast(3)";
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

export function ensureFontFaceLoaded(family: string): Promise<void> {
  if (!document?.fonts) return Promise.resolve();
  const specs = [`400 20px "${family}"`, `700 20px "${family}"`];
  return Promise.all(specs.map((s) => document.fonts.load(s))).then(() => undefined).catch(() => undefined);
}

const injectedFamilies = new Set<string>();

export function injectFontFace(family: string): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (injectedFamilies.has(family)) return Promise.resolve();
  injectedFamilies.add(family);
  return fetch(`/api/font-face?family=${encodeURIComponent(family)}`)
    .then((r) => r.text())
    .then((css) => {
      const style = document.createElement("style");
      style.textContent = css;
      style.dataset.fontFamily = family;
      document.head.appendChild(style);
    })
    .catch(() => {});
}
