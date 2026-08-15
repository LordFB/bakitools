import { NextRequest, NextResponse } from "next/server";
import { findTool, startTool, stopTool } from "@/lib/tools";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const tool = findTool(params.id);
  if (!tool) {
    return NextResponse.json({ error: "Onbekende tool" }, { status: 404 });
  }
  const action = new URL(req.url).searchParams.get("action") ?? "start";
  const result = action === "stop" ? await stopTool(tool) : await startTool(tool);
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
