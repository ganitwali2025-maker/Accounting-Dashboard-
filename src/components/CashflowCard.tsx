import { useState } from 'react';
import { formatINR, type PeriodAggregate } from '../utils/invoiceMetrics.ts';

interface CashflowCardProps {
  series: PeriodAggregate[];
  fyLabel: string;
}

export function CashflowCard({ series, fyLabel }: CashflowCardProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const totalGross = series.reduce((sum, p) => sum + p.gross, 0);
  const maxVal = Math.max(1, ...series.map((p) => p.gross));
  const width = 220;
  const height = 104;
  const padX = 8;
  const padTop = 12;
  const padBottom = 10;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const points = series.map((item, idx) => {
    const x =
      series.length <= 1
        ? padX + plotW / 2
        : padX + (idx / (series.length - 1)) * plotW;
    const y = padTop + plotH - (Math.max(0, item.gross) / maxVal) * plotH;
    return { x, y, item };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const activePoint =
    hoverIdx !== null && points[hoverIdx]
      ? points[hoverIdx]
      : points[points.length - 1] ?? null;

  const tickIndices =
    series.length >= 4
      ? [0, Math.floor((series.length - 1) / 2), series.length - 1]
      : series.map((_, i) => i);

  return (
    <section
      aria-label="Cashflow Trend"
      className="pine-dark-card text-white rounded-2xl p-4 flex flex-col gap-3 shadow-sm"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-white/75">
            Cashflow
          </span>
          <span className="text-[10.5px] font-medium text-white/75">
            {fyLabel}
          </span>
        </div>

        <div className="mt-1 text-[21px] font-bold font-num tracking-tight text-white">
          {formatINR(hoverIdx !== null && activePoint ? activePoint.item.gross : totalGross)}
        </div>
        <div className="text-[11px] text-white/75 mt-0.5">
          {hoverIdx !== null && activePoint
            ? `${activePoint.item.fullLabel} · ${activePoint.item.count} invoices`
            : `${series.length}-month gross billing`}
        </div>
      </div>

      <div>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-[104px] overflow-visible"
          role="img"
          aria-label={`Cashflow trend totaling ${formatINR(totalGross)}`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id="cashflowGoldGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--curve-color)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--curve-color)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal dashed lines */}
          {[0.25, 0.55, 0.85].map((ratio, idx) => (
            <line
              key={idx}
              x1={padX}
              x2={width - padX}
              y1={padTop + plotH * ratio}
              y2={padTop + plotH * ratio}
              stroke="rgba(255,255,255,0.11)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
          ))}

          {areaPath && <path d={areaPath} fill="url(#cashflowGoldGrad)" />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--curve-color)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {activePoint && (
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r="4"
              fill="var(--curve-color)"
              stroke="var(--dark-card)"
              strokeWidth="2"
            />
          )}

          {/* Invisible interactive hit areas */}
          {points.map((pt, idx) => {
            const sliceW = plotW / Math.max(1, points.length);
            return (
              <rect
                key={pt.item.key}
                x={pt.x - sliceW / 2}
                y={0}
                width={sliceW}
                height={height}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>

        <div className="flex items-center justify-between text-[10px] text-white/70 font-medium mt-1">
          {tickIndices.map((idx) => (
            <span key={idx}>{series[idx]?.label ?? ''}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
