import { NextRequest, NextResponse } from "next/server";
import { runCli, parseJson } from "@/lib/cli";
import type { IssueSet } from "@/lib/types";

export async function POST(req: NextRequest) {
  const body = parseJson(await req.text(), null) as {
    product?: unknown;
  } | null;
  if (!body || !body.product) {
    return NextResponse.json({ error: "product is verplicht" }, { status: 400 });
  }
  const res = await runCli(["validate", "-"], JSON.stringify(body.product));
  const issues = parseJson<IssueSet | null>(res.stdout, null) ?? {
    errors: [],
    warnings: [],
  };
  return NextResponse.json({ issues, cliError: res.code !== 0 ? res.stderr : undefined });
}
