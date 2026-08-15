import { NextRequest, NextResponse } from "next/server";
import { fontdir } from "@/lib/cli";
import fs from "fs";
import path from "path";

function weightNumber(weight: string): number {
  const w = weight.toLowerCase();
  if (w === "bold" || w === "bolditalic" || w === "black" || w === "heavy" || w === "extrabold") return 700;
  if (w === "semibold" || w === "medium") return 600;
  return 400;
}

function isItalic(weight: string): boolean {
  return /italic/i.test(weight);
}

export async function GET(req: NextRequest) {
  const family = (req.nextUrl.searchParams.get("family") ?? "").trim();
  if (!family) {
    return NextResponse.json({ error: "family ontbreekt" }, { status: 400 });
  }
  const dir = fontdir();
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".ttf"));
  } catch {
    files = [];
  }
  const blocks: string[] = [];
  for (const f of files) {
    const dash = f.lastIndexOf("-");
    if (dash <= 0) continue;
    const fam = f.slice(0, dash);
    if (fam.toLowerCase() !== family.toLowerCase()) continue;
    const weight = f.slice(dash + 1, f.length - 4);
    const w = weightNumber(weight);
    const style = isItalic(weight) ? "italic" : "normal";
    blocks.push(
      `@font-face{font-family:'${family.replace(/'/g, "\\'")}';font-weight:${w};font-style:${style};src:url('/api/font-ttf?path=${encodeURIComponent(f)}') format('truetype');}`,
    );
  }
  const css = blocks.length ? blocks.join("\n") : `/* geen lokale bestanden voor '${family}' */`;
  return new NextResponse(css, {
    status: 200,
    headers: { "Content-Type": "text/css", "Cache-Control": "public, max-age=3600" },
  });
}
