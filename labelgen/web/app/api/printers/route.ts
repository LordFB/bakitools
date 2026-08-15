import { NextResponse } from "next/server";
import { runCli, parseJson } from "@/lib/cli";
import type { PrinterInfo } from "@/lib/types";

export async function GET() {
  try {
    const res = await runCli(["printers"]);
    const printers = parseJson<PrinterInfo[] | null>(res.stdout, []) ?? [];
    return NextResponse.json({ printers });
  } catch (error) {
    return NextResponse.json(
      { printers: [], error: error instanceof Error ? error.message : "printers ophalen mislukt" },
      { status: 500 },
    );
  }
}
