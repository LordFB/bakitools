"use client";

import { useEffect, useRef } from "react";
import { ProductDoc } from "@/lib/types";
import { TemplateDef, renderLabel, ensureFontFaceLoaded, labelGeometry, injectFontFace } from "@/lib/liveRenderer";

export default function LabelPreview({
  template,
  product,
  lengthMm,
  fontFamily,
}: {
  template: TemplateDef | null;
  product: ProductDoc;
  lengthMm: number;
  fontFamily: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!template) return;
    let cancelled = false;
    const draw = () => {
      if (!cancelled && canvasRef.current) {
        renderLabel(canvasRef.current, template, product, lengthMm, fontFamily);
      }
    };
    injectFontFace(fontFamily).then(() => {
      ensureFontFaceLoaded(fontFamily).then(draw);
      if (document.fonts?.ready) {
        document.fonts.ready.then(draw).catch(() => {});
      }
    });
    return () => {
      cancelled = true;
    };
  }, [template, product, lengthMm, fontFamily]);

  const geom = template ? labelGeometry(template, lengthMm) : null;

  return (
    <div className="preview-canvas">
      {template ? (
        <>
          <canvas ref={canvasRef} className="preview-live" />
          {geom && (
            <div className="preview-meta">
              <span>{Math.round((geom.printW / (300 / 25.4)) * 10) / 10} × {Math.round((geom.printH / (300 / 25.4)) * 10) / 10} mm</span>
              <span>
                {geom.printW} × {geom.printH} px @ 300 dpi
              </span>
            </div>
          )}
        </>
      ) : (
        <div className="muted">Geen sjabloon gekozen</div>
      )}
    </div>
  );
}
