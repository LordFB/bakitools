import { NextResponse } from "next/server";
import { allStatus } from "@/lib/tools";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ tools: await allStatus() });
}
