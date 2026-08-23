import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";
import { labelGeometry, type TemplateDef, type TplElement } from "./liveRenderer";
import { templatedir } from "./cli";
import { activeCompanyLogoPath, COMPANY_LOGO_URL } from "./companyLogo";

const DPM = 300 / 25.4;

export interface PreparedTemplate {
  id: string;
  dir: string;
  cleanup: () => void;
}

export async function prepareSvgTemplate(templateId: string, lengthMm: number): Promise<PreparedTemplate> {
  const original = path.join(templatedir(), `${templateId}.json`);
  const tpl = JSON.parse(fs.readFileSync(original, "utf8")) as TemplateDef;
  const svgElements = (tpl.elements ?? []).filter((el) => el.type === "svg");
  if (!svgElements.length) return { id: templateId, dir: templatedir(), cleanup: () => {} };

  const geom = labelGeometry(tpl, lengthMm);
  const publicDir = path.resolve(templatedir(), "..", "web", "public");
  const converted: TplElement[] = [];
  for (const el of tpl.elements ?? []) {
    if (el.type !== "svg" || !el.src) {
      converted.push(el);
      continue;
    }
    const cleanSrc = el.src.split("?", 1)[0];
    if (cleanSrc !== COMPANY_LOGO_URL &&
        (!cleanSrc.startsWith("/logos/") || path.basename(cleanSrc) !== cleanSrc.slice("/logos/".length))) {
      throw new Error(`ongeldig SVG-logopad in template: ${el.src}`);
    }
    const svgPath = cleanSrc === COMPANY_LOGO_URL
      ? activeCompanyLogoPath()
      : path.join(publicDir, "logos", path.basename(cleanSrc));
    const w = Math.max(1, Math.round((el.w ?? geom.printW / DPM) * DPM));
    const h = Math.max(1, Math.round((el.h ?? geom.printH / DPM) * DPM));
    const { data, info } = await sharp(svgPath)
      .resize(w, h, { fit: "contain", background: "white" })
      .flatten({ background: "white" })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    converted.push({ ...el, type: "bitmap", src: undefined, bitmap_width: info.width, bitmap_height: info.height, data: data.toString("base64") } as TplElement);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bakelabel-template-"));
  const id = `svg-${crypto.randomUUID()}`;
  fs.writeFileSync(path.join(tmpDir, `${id}.json`), JSON.stringify({ ...tpl, id, elements: converted }));
  return { id, dir: tmpDir, cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }) };
}
