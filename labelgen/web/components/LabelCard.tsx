"use client";

import { ProductDoc, FontInfo, PrinterInfo } from "@/lib/types";
import { TemplateDef } from "@/lib/liveRenderer";
import FontPicker from "./FontPicker";
import LiveThumb from "./LiveThumb";
import { LABEL_DISPLAY_NAME, LABEL_MEDIA_SIZE } from "@/lib/labelFormat";

function Thumb({
  template,
  product,
  lengthMm,
  fontFamily,
  active,
  onClick,
}: {
  template: TemplateDef;
  product: ProductDoc;
  lengthMm: number;
  fontFamily: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`template-chip ${active ? "active" : ""}`}
      onClick={onClick}
      title={template.name}
    >
      <LiveThumb
        template={template}
        product={product}
        lengthMm={lengthMm}
        fontFamily={fontFamily}
        maxWidth={200}
        className="template-chip-canvas"
      />
    </button>
  );
}

export default function LabelCard({
  templates,
  selected,
  onSelect,
  product,
  lengthMm,
  setLengthMm,
  fontFamily,
  onFont,
  fonts,
  printer,
  printers,
  refreshingPrinters,
  onRefreshPrinters,
  onPrinter,
  printCount,
  onPrintCount,
  autoCut,
  onAutoCut,
}: {
  templates: TemplateDef[];
  selected: string;
  onSelect: (id: string) => void;
  product: ProductDoc;
  lengthMm: number;
  setLengthMm: (n: number) => void;
  fontFamily: string;
  onFont: (f: string) => void;
  fonts: FontInfo[];
  printer: string;
  printers: PrinterInfo[];
  refreshingPrinters: boolean;
  onRefreshPrinters: () => void;
  onPrinter: (p: string) => void;
  printCount: number;
  onPrintCount: (n: number) => void;
  autoCut: boolean;
  onAutoCut: (value: boolean) => void;
}) {
  const tpl = templates.find((t) => t.id === selected);
  const endless = !(tpl?.media?.size?.includes("x")) && !(tpl?.media?.height_mm && tpl.media.height_mm > 0);

  return (
    <div className="card label-card">
      <h2>Label</h2>
      <div className="label-row">
        <div className="label-field">
          <label>Labeltype</label>
          <select value={LABEL_MEDIA_SIZE} disabled aria-label="labeltype">
            <option value={LABEL_MEDIA_SIZE}>{LABEL_DISPLAY_NAME}</option>
          </select>
        </div>
      </div>
      <div className="label-row">
        <div className="label-field">
          <label>Indeling</label>
          <div className="template-chips">
            {templates.map((t) => (
              <Thumb
                key={t.id}
                template={t}
                product={product}
                lengthMm={lengthMm}
                fontFamily={fontFamily}
                active={t.id === selected}
                onClick={() => onSelect(t.id)}
              />
            ))}
          </div>
        </div>
      </div>
      <div className={`label-grid ${endless ? "" : "label-grid-2"}`}>
        <div className="label-field">
          <label>Lettertype</label>
          <select value={fontFamily} onChange={(e) => onFont(e.target.value)}>
            {fonts.length === 0 && <option value="">Geen fonts gevonden</option>}
            {Array.from(new Set(fonts.map((f) => f.family))).sort((a, b) => a.localeCompare(b)).map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </div>
        {endless && (
          <div className="label-field">
            <label>Labelhoogte (mm)</label>
            <input
              type="number"
              min={15}
              max={200}
              value={lengthMm}
              onChange={(e) => setLengthMm(Number(e.target.value) || 42)}
            />
          </div>
        )}
        <div className="label-field">
          <label>Printer</label>
          <input
            type="text"
            value={printer}
            list="printer-queues"
            placeholder="CUPS-printerwachtrij"
            aria-label="printer"
            onChange={(e) => onPrinter(e.target.value)}
          />
          <datalist id="printer-queues">
            {printers.map((p) => (
              <option key={p.name} value={p.name} />
            ))}
          </datalist>
          {printers.length === 0 && (
            <small>Geen printers automatisch gevonden; voer de CUPS-wachtrijnaam handmatig in.</small>
          )}
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onRefreshPrinters}
            disabled={refreshingPrinters}
          >
            {refreshingPrinters ? "Zoeken…" : "Printers vernieuwen"}
          </button>
        </div>
        <div className="label-field">
          <label>Aantal etiketten</label>
          <input
            type="number"
            min={1}
            max={100}
            step={1}
            value={printCount}
            onChange={(e) => onPrintCount(Math.min(100, Math.max(1, Math.round(Number(e.target.value) || 1))))}
          />
        </div>
        <div className="label-field label-check-field">
          <label>Snijden</label>
          <label className="check-label">
            <input type="checkbox" checked={autoCut} onChange={(e) => onAutoCut(e.target.checked)} />
            Automatisch afsnijden
          </label>
        </div>
      </div>
      <FontPicker fonts={fonts} selected={fontFamily} onSelect={onFont} />
    </div>
  );
}
