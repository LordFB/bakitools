/**
 * Minimal inline SVG sparkline — no chart library, matching labelgen's
 * zero-runtime-dependency approach.
 *
 * Values are given oldest-first. A flat series is drawn as a centred line
 * rather than dividing by a zero range.
 */
export default function Sparkline({
  values,
  width = 90,
  height = 24,
}: {
  values: number[];
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return <span className="muted">—</span>;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  const pad = 2;
  const w = width - pad * 2;
  const h = height - pad * 2;

  const pts = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * w;
    const y = range === 0 ? pad + h / 2 : pad + h - ((v - min) / range) * h;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const last = values[values.length - 1];
  const first = values[0];
  // Rising purchase prices are bad news for a bakery, so colour them red.
  const stroke = last > first ? "var(--red)" : last < first ? "var(--green)" : "var(--ink-soft)";
  const [lx, ly] = pts[pts.length - 1].split(",");

  return (
    <svg
      className="spark"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Prijsverloop"
    >
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={lx} cy={ly} r={2} fill={stroke} />
    </svg>
  );
}
