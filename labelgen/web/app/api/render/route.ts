import { NextRequest, NextResponse } from "next/server";
import { runCli, parseJson, fontdir } from "@/lib/cli";
import type { IssueSet, RenderInfo } from "@/lib/types";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { templateUsesConfiguredLabel } from "@/lib/labelFormatServer";
import { prepareSvgTemplate } from "@/lib/svgTemplates";

export async function POST(req: NextRequest) {
  const body = parseJson(await req.text(), null) as {
    product?: unknown;
    templateId?: string;
    model?: string;
    lengthMm?: number;
    font?: string;
  } | null;

  if (!body || !body.product || !body.templateId) {
    return NextResponse.json({ error: "product en templateId zijn verplicht" }, { status: 400 });
  }
  if (!templateUsesConfiguredLabel(body.templateId)) {
    return NextResponse.json(
      { error: "alleen Brother DK-11201-labels van 29 × 90 mm worden ondersteund" },
      { status: 400 },
    );
  }

  const tmp = path.join(os.tmpdir(), `bakelabel-${crypto.randomUUID()}.png`);
  const prepared = await prepareSvgTemplate(body.templateId, body.lengthMm ?? 42);
  const args = [
    "render",
    "-",
    "--template",
    prepared.id,
    "--templatedir",
    prepared.dir,
    "--fontdir",
    fontdir(),
    "--model",
    body.model || "QL-700",
    "--length-mm",
    String(body.lengthMm ?? 42),
  ];
  if (body.font) args.push("--font", body.font);
  args.push("--out", tmp);

  const res = await runCli(args, JSON.stringify(body.product));
  if (res.code !== 0) {
    prepared.cleanup();
    return NextResponse.json(
      { error: res.stderr || res.stdout || "render mislukt" },
      { status: 500 },
    );
  }

  const info = parseJson<RenderInfo | null>(res.stdout, null);
  let pngBase64 = "";
  try {
    const buf = fs.readFileSync(tmp);
    pngBase64 = buf.toString("base64");
  } catch {
    pngBase64 = "";
  } finally {
    prepared.cleanup();
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }

  return NextResponse.json({
    pngBase64,
    info,
    issues: info?.issues as IssueSet | undefined,
  });
}
