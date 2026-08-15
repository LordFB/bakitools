import { NextRequest, NextResponse } from "next/server";
import { runCli, parseJson, fontdir } from "@/lib/cli";
import {
  fetchFontUrls,
  fetchStaticTtfFromRepo,
  downloadFontBytes,
  weightToName,
  safeFilename,
} from "@/lib/googleFonts";
import type { FontInfo } from "@/lib/types";
import fs from "fs";
import path from "path";

export async function GET() {
  const res = await runCli(["fonts", "list", "--fontdir", fontdir()]);
  const fonts = parseJson<FontInfo[] | null>(res.stdout, []) ?? [];
  return NextResponse.json({ fonts });
}

export async function POST(req: NextRequest) {
  const body = parseJson(await req.text(), null) as { family?: string } | null;
  const family = body?.family?.trim();
  if (!family) {
    return NextResponse.json({ error: "font familie ontbreekt" }, { status: 400 });
  }

  let entries = await fetchFontUrls(family);
  if (!entries) {
    const repo = await fetchStaticTtfFromRepo(family);
    if (repo.length > 0) entries = { family, urls: repo };
  }
  if (!entries || entries.urls.length === 0) {
    return NextResponse.json(
      { error: `Font '${family}' is niet als TTF beschikbaar op Google Fonts` },
      { status: 404 },
    );
  }

  const dir = fontdir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const added: string[] = [];
  for (const f of entries.urls) {
    const bytes = await downloadFontBytes(f.url);
    if (!bytes || bytes.length < 100) continue;
    const name = `${safeFilename(family)}-${weightToName(f.weight)}.ttf`;
    const target = path.join(dir, name);
    fs.writeFileSync(target, bytes);
    added.push(name);
  }

  if (added.length === 0) {
    return NextResponse.json({ error: "geen font bestanden kunnen downloaden" }, { status: 502 });
  }

  const res = await runCli(["fonts", "list", "--fontdir", dir]);
  const fonts = parseJson<FontInfo[] | null>(res.stdout, []) ?? [];
  return NextResponse.json({ added, fonts });
}
