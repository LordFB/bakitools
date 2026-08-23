import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { activeCompanyLogoPath, companyLogoPath } from "@/lib/companyLogo";

export const dynamic = "force-dynamic";
const MAX_SVG_BYTES = 1024 * 1024;

export async function GET() {
  try {
    const svg = fs.readFileSync(activeCompanyLogoPath());
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "logo niet gevonden" }, { status: 404 });
  }
}

export async function POST(req: NextRequest) {
  const length = Number(req.headers.get("content-length") || 0);
  if (length > MAX_SVG_BYTES) {
    return NextResponse.json({ error: "SVG-logo mag maximaal 1 MB zijn" }, { status: 413 });
  }
  const svg = await req.text();
  const error = validateSvg(svg);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const target = companyLogoPath();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  /* writeFileSync replaces an existing file on both Windows and Linux; rename
     cannot reliably replace an existing destination on Windows. */
  fs.writeFileSync(target, svg, { encoding: "utf8", mode: 0o600 });
  return NextResponse.json({ ok: true, url: `${req.nextUrl.origin}/api/company-logo?v=${Date.now()}` });
}

function validateSvg(svg: string): string | null {
  if (!svg.trim() || Buffer.byteLength(svg, "utf8") > MAX_SVG_BYTES)
    return "SVG-logo mag maximaal 1 MB zijn";
  if (!/^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(svg))
    return "het bestand is geen geldig SVG-logo";
  const unsafe = [
    /<\s*script\b/i,
    /<\s*foreignObject\b/i,
    /<!DOCTYPE/i,
    /<!ENTITY/i,
    /\son[a-z]+\s*=/i,
    /(?:href|src)\s*=\s*["']\s*(?!#|data:image\/)[^"']+/i,
    /url\(\s*["']?\s*(?:https?:|\/\/)/i,
  ];
  return unsafe.some((pattern) => pattern.test(svg))
    ? "SVG bevat scripts of externe bronnen en is daarom geweigerd"
    : null;
}
