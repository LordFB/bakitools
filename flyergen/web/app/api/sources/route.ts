import { NextResponse } from "next/server";
import { listSources } from "@/lib/sources";

/** Recepten en producten waaruit de editor regels kan overnemen. */
export async function GET() {
  return NextResponse.json({ items: listSources() });
}
