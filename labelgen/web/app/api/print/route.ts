import { NextRequest, NextResponse } from "next/server";
import { runCli, parseJson, fontdir } from "@/lib/cli";
import type { IssueSet } from "@/lib/types";
import { templateUsesConfiguredLabel } from "@/lib/labelFormatServer";
import { prepareSvgTemplate } from "@/lib/svgTemplates";

export async function POST(req: NextRequest) {
  const body = parseJson(await req.text(), null) as {
    product?: unknown;
    templateId?: string;
    model?: string;
    lengthMm?: number;
    printer?: string;
    font?: string;
    count?: number;
    autoCut?: boolean;
  } | null;

  if (!body || !body.product || !body.templateId) {
    return NextResponse.json({ error: "product en templateId zijn verplicht" }, { status: 400 });
  }
  if (!body.printer) {
    return NextResponse.json({ error: "geen printer gekozen" }, { status: 400 });
  }
  if (!templateUsesConfiguredLabel(body.templateId)) {
    return NextResponse.json(
      { error: "alleen Brother DK-11201-labels van 29 × 90 mm worden ondersteund" },
      { status: 400 },
    );
  }
  const count = Number.isInteger(body.count) ? body.count! : 1;
  if (count < 1 || count > 100) {
    return NextResponse.json({ error: "aantal moet tussen 1 en 100 liggen" }, { status: 400 });
  }
  const lengthMm = Number.isFinite(body.lengthMm) ? body.lengthMm! : 42;
  if (lengthMm < 5 || lengthMm > 1000) {
    return NextResponse.json({ error: "labelhoogte is ongeldig" }, { status: 400 });
  }

  const prepared = await prepareSvgTemplate(body.templateId, lengthMm);
  const args = [
    "print",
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
    String(lengthMm),
    "--printer",
    body.printer,
    "--count",
    String(count),
  ];
  if (body.font) args.push("--font", body.font);
  if (body.autoCut === false) args.push("--no-cut");

  let res;
  try {
    res = await runCli(args, JSON.stringify(body.product));
  } catch (error) {
    prepared.cleanup();
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "printproces kon niet starten" },
      { status: 500 },
    );
  }
  prepared.cleanup();

  const parsed = parseJson<{
    ok?: boolean;
    bytes?: number;
    total_bytes?: number;
    count?: number;
    autocut?: boolean;
    ink_dots?: number;
    printer?: string;
    errors?: string[];
    warnings?: string[];
  } | null>(res.stdout, null);

  if (res.code === 1) {
    return NextResponse.json(
      {
        ok: false,
        issues: {
          errors: parsed?.errors ?? [],
          warnings: parsed?.warnings ?? [],
        } as IssueSet,
      },
      { status: 200 },
    );
  }
  if (res.code !== 0 || !parsed?.ok) {
    return NextResponse.json(
      { ok: false, error: res.stderr || parsed || "printen mislukt" },
      { status: 500 },
    );
  }

  return NextResponse.json(parsed);
}
