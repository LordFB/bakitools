import { NextRequest, NextResponse } from "next/server";
import { fontdir } from "@/lib/cli";
import fs from "fs";
import path from "path";

export async function GET(req: NextRequest) {
  const file = path.basename(req.nextUrl.searchParams.get("path") ?? "");
  if (!file || !file.toLowerCase().endsWith(".ttf")) {
    return NextResponse.json({ error: "ongeldig pad" }, { status: 400 });
  }
  const full = path.join(fontdir(), file);
  try {
    const buf = fs.readFileSync(full);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: { "Content-Type": "font/ttf", "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return NextResponse.json({ error: "font niet gevonden" }, { status: 404 });
  }
}
