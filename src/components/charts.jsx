import { useEffect, useRef, useState } from "react";
import { compactInr, inr } from "../utils/format";

// Single-series charts. One hue (validated against the white surface), thin marks,
// hairline grid, text in text colours — identity never relies on colour alone.
const SERIES = "#257de0";
const GRID = "#e5e7eb";

// Clean axis ticks: a step of 1, 2 or 5 × 10^n, about four steps up to the data maximum.
function niceTicks(maxValue) {
  if (maxValue <= 0) return [0, 1];
  const raw = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((s) => s * magnitude >= raw) * magnitude;
  const ticks = [];
  for (let tick = 0; tick < maxValue + step; tick += step) ticks.push(tick);
  return ticks;
}

// Draw at the container's real width so text stays at its true size instead of scaling with the SVG.
function useWidth(fallback) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    if (!ref.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/** Column chart over time. rows: [{ key, label, value, detail? }] */
export function ColumnChart({ rows, height = 220, ariaLabel }) {
  const [active, setActive] = useState(null);
  const [containerRef, width] = useWidth(720);
  const margin = { top: 20, right: 8, bottom: 28, left: 56 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const ticks = niceTicks(Math.max(0, ...rows.map((row) => row.value)));
  const max = ticks[ticks.length - 1];
  const band = plotWidth / Math.max(rows.length, 1);
  const barWidth = Math.min(24, band * 0.6);
  const y = (value) => margin.top + plotHeight - (value / max) * plotHeight;
  const peak = rows.reduce((best, row, index) => (row.value > (rows[best]?.value ?? -1) ? index : best), 0);
  // Show every label when they fit, otherwise every nth.
  const labelEvery = Math.ceil(rows.length / Math.floor(plotWidth / 48));

  // Column with a 4px rounded top and a square base on the baseline.
  const columnPath = (x, top, w) => {
    const base = margin.top + plotHeight;
    const r = Math.min(4, w / 2, base - top);
    return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
  };

  const activeRow = active === null ? null : rows[active];
  return (
    <div className="relative" ref={containerRef}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block" role="img" aria-label={ariaLabel}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth="1" />
            <text x={margin.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="fill-slate-500" fontSize="11">
              {compactInr(tick)}
            </text>
          </g>
        ))}
        {rows.map((row, index) => {
          const x = margin.left + index * band + (band - barWidth) / 2;
          const top = y(row.value);
          return (
            <g key={row.key}>
              {row.value > 0 && (
                <path d={columnPath(x, top, barWidth)} fill={SERIES} opacity={active === null || active === index ? 1 : 0.45} />
              )}
              {index === peak && row.value > 0 && (
                <text x={x + barWidth / 2} y={top - 6} textAnchor="middle" fontSize="11" className="fill-slate-700 font-medium">
                  {compactInr(row.value)}
                </text>
              )}
              {index % labelEvery === 0 && (
                <text x={x + barWidth / 2} y={height - 8} textAnchor="middle" fontSize="11" className="fill-slate-500">
                  {row.label}
                </text>
              )}
              {/* Hit target: the whole band, larger than the mark. */}
              <rect
                x={margin.left + index * band}
                y={margin.top}
                width={band}
                height={plotHeight}
                fill="transparent"
                tabIndex={0}
                aria-label={`${row.label}: ${inr(row.value)}`}
                onPointerEnter={() => setActive(index)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(index)}
                onBlur={() => setActive(null)}
                className="outline-none focus-visible:stroke-slate-400"
              />
            </g>
          );
        })}
      </svg>
      {activeRow && (
        <div
          role="tooltip"
          className={`absolute pointer-events-none bg-white border border-slate-200 shadow-md rounded-lg px-3 py-2 text-xs whitespace-nowrap ${
            active >= rows.length / 2 ? "-translate-x-full" : ""
          }`}
          // Beside the column, not over it: right of it in the left half, left of it in the right half.
          style={{
            left: margin.left + active * band + band / 2 + (active >= rows.length / 2 ? -(barWidth / 2 + 8) : barWidth / 2 + 8),
            top: Math.max(0, y(activeRow.value) - 8),
          }}
        >
          <p className="text-slate-500">{activeRow.label}</p>
          <p className="flex items-center gap-1.5 mt-0.5">
            <span className="inline-block w-3 h-0.5 rounded" style={{ background: SERIES }} />
            <strong className="text-slate-900 text-sm">{inr(activeRow.value)}</strong>
          </p>
          {activeRow.detail && <p className="text-slate-500 mt-0.5">{activeRow.detail}</p>}
        </div>
      )}
    </div>
  );
}

/** Ranked horizontal bars with the value at each bar's tip. rows: [{ label, value, valueLabel?, sub? }] */
export function BarList({ rows, emptyText = "No data for this period." }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500 py-6 text-center">{emptyText}</p>;
  const max = Math.max(...rows.map((row) => row.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label} className="text-sm">
          <div className="flex justify-between gap-3 mb-1">
            <span className="truncate text-slate-700">{row.label}</span>
            <span className="text-slate-500 text-xs whitespace-nowrap">{row.sub}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-2.5">
              {row.value > 0 && (
                <div className="h-full rounded-r" style={{ width: `${(row.value / max) * 100}%`, background: SERIES, minWidth: 3 }} />
              )}
            </div>
            <span className="text-xs font-medium text-slate-800 w-20 text-right">{row.valueLabel ?? inr(row.value)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
