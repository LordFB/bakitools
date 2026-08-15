import { NextResponse } from "next/server";
import { templatedir } from "@/lib/cli";
import type { TemplateDef } from "@/lib/liveRenderer";
import fs from "fs";
import path from "path";
import { usesConfiguredLabel } from "@/lib/labelFormat";

export async function GET() {
  const dir = templatedir();
  let files: string[] = [];
  try {
    files = fs
      .readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith(".json"))
      .sort();
  } catch {
    files = [];
  }
  const templates: TemplateDef[] = [];
  for (const f of files) {
    try {
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      const t = JSON.parse(raw) as TemplateDef;
      if (t && t.id && usesConfiguredLabel(t)) templates.push(t);
    } catch {
      /* skip onbeschrijfbare template */
    }
  }
  return NextResponse.json({ templates });
}
