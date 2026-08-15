"use client";

import { useEffect, useRef } from "react";
import { ProductDoc } from "@/lib/types";
import { TemplateDef, renderLabel, injectFontFace } from "@/lib/liveRenderer";
import { sanitizeProduct } from "@/lib/defaultProduct";

export default function LiveThumb({
  template,
  product,
  lengthMm,
  fontFamily,
  maxWidth = 200,
  className,
}: {
  template: TemplateDef;
  product: ProductDoc;
  lengthMm: number;
  fontFamily: string;
  maxWidth?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    injectFontFace(fontFamily).then(() => {
      if (cancelled || !ref.current) return;
      try {
        renderLabel(ref.current, template, sanitizeProduct(product), lengthMm, fontFamily, maxWidth);
      } catch {
        /* ongeldig product — lege voorvertoning */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [template, product, lengthMm, fontFamily, maxWidth]);
  return <canvas ref={ref} className={className} />;
}
