import { NextRequest, NextResponse } from "next/server";
import { sanitizeFlyer } from "@/lib/defaultFlyer";
import { pdfFilename, renderFlyerPdf } from "@/lib/pdf";

/**
 * Zet een flyerdocument om in een PDF. Het document komt uit de body, niet uit
 * de opslag: de editor rendert ook wat nog niet opgeslagen is.
 */
export async function POST(req: NextRequest) {
  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ongeldige JSON" }, { status: 400 });
  }

  const flyer = sanitizeFlyer((body as Record<string, unknown>)?.flyer ?? body);

  try {
    const bytes = await renderFlyerPdf(flyer);
    const inline = new URL(req.url).searchParams.get("download") !== "1";
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${pdfFilename(flyer)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Renderen mislukt: ${msg}` }, { status: 500 });
  }
}
