import { useState } from 'react';
import {
  formatAxisINR,
  formatINR,
  type PeriodAggregate,
} from '../utils/invoiceMetrics.ts';

interface SalesAnalyticsCardProps {
  mode: 'monthly' | 'yearly';
  onModeChange: (mode: 'monthly' | 'yearly') => void;
  series: PeriodAggregate[];
  selectedKey: string;
  onSelectKey: (key: string) => void;
}

export function SalesAnalyticsCard({
  mode,
  onModeChange,
  series,
  selectedKey,
  onSelectKey,
}: SalesAnalyticsCardProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const activeItem =
    series.find((s) => s.key === selectedKey) ??
    series[series.length - 1] ??
    null;

  const hoveredItem = hoveredKey
    ? series.find((s) => s.key === hoveredKey) ?? null
    : null;

  const displayItem = hoveredItem ?? activeItem;

  const rawMax = Math.max(
    1,
    ...series.map((s) => Math.max(s.gross, s.received, 0)),
  );
  // Nice rounded upper bound for clean axis ticks
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const niceMax = Math.ceil(rawMax / (magnitude / 2)) * (magnitude / 2);
  const yTicks = [niceMax, niceMax * 0.75, niceMax * 0.5, niceMax * 0.25, 0];

  return (
    <section
      aria-label="Sales Analytics"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col min-w-0 min-h-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
            Sales Analytics
          </h3>
          {displayItem && (
            <p className="text-[11px] text-[var(--mut)] mt-0.5 flex items-center flex-wrap gap-x-2.5 gap-y-0.5">
              <span className="font-semibold text-[var(--ink2)]">
                {displayItem.fullLabel}
              </span>
              <span className="inline-flex items-center gap-1 font-num text-[var(--ink)]">
                <span className="w-2 h-2 rounded-[2px] bg-[var(--chart-sage)] inline-block" />
                Gross {formatINR(displayItem.gross)}
              </span>
              <span className="inline-flex items-center gap-1 font-num text-[var(--ink)]">
                <span className="w-2 h-2 rounded-[2px] bg-[var(--chart-rose)] inline-block" />
                Recd {formatINR(displayItem.received)}
              </span>
            </p>
          )}
        </div>

        <div
          role="group"
          aria-label="Sales analytics granularity"
          className="inline-flex bg-[var(--in)] p-0.5 rounded-lg border border-[var(--bd)] text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => onModeChange('monthly')}
            aria-pressed={mode === 'monthly'}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              mode === 'monthly'
                ? 'bg-[var(--navy)] text-white shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => onModeChange('yearly')}
            aria-pressed={mode === 'yearly'}
            className={`px-2.5 py-1 rounded-md transition-colors ${
              mode === 'yearly'
                ? 'bg-[var(--navy)] text-white shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Yearly
          </button>
        </div>
      </div>

      {/* Bar chart plot */}
      <div className="relative flex-1 min-h-[168px] flex gap-2 pt-2">
        {/* Y-axis labels */}
        <div className="flex flex-col justify-between pb-6 pr-1 text-[10px] font-num text-[var(--mut)] text-right shrink-0 select-none">
          {yTicks.map((tick, idx) => (
            <span key={idx} className="leading-none">
              {formatAxisINR(tick)}
            </span>
          ))}
        </div>

        {/* Grid + Columns */}
        <div className="relative flex-1 min-w-0 flex flex-col">
          {/* Horizontal dashed gridlines */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between"
          >
            {yTicks.map((_, idx) => (
              <div
                key={idx}
                className="w-full border-t border-dashed border-[var(--ge)]"
              />
            ))}
          </div>

          {/* Bars */}
          <div className="relative z-10 flex-1 flex items-end gap-1 sm:gap-1.5 min-h-[136px]">
            {series.map((item) => {
              const isSelected = item.key === activeItem?.key;
              const isHovered = item.key === hoveredKey;
              const grossPct =
                niceMax > 0 ? Math.max(item.gross > 0 ? 4 : 0, (item.gross / niceMax) * 100) : 0;
              const recPct =
                niceMax > 0
                  ? Math.max(item.received > 0 ? 4 : 0, (item.received / niceMax) * 100)
                  : 0;

              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectKey(item.key)}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onFocus={() => setHoveredKey(item.key)}
                  onBlur={() => setHoveredKey(null)}
                  aria-label={`${item.fullLabel}: Gross ${formatINR(item.gross)}, Received ${formatINR(item.received)}, ${item.count} invoices`}
                  aria-pressed={isSelected}
                  className={`group flex-1 min-w-0 h-full flex flex-col items-center justify-end rounded-lg px-0.5 pt-1 transition-colors ${
                    isSelected || isHovered ? 'bg-[var(--hov)]' : 'hover:bg-[var(--hov)]/70'
                  }`}
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-[3px] max-w-[30px]">
                    <span
                      style={{ height: `${Math.min(100, grossPct)}%` }}
                      className={`flex-1 rounded-t-[4px] bg-[var(--chart-sage)] transition-all duration-300 ${
                        isSelected
                          ? 'opacity-100 shadow-xs'
                          : isHovered
                            ? 'opacity-95'
                            : 'opacity-75'
                      }`}
                    />
                    <span
                      style={{ height: `${Math.min(100, recPct)}%` }}
                      className={`flex-1 rounded-t-[4px] bg-[var(--chart-rose)] transition-all duration-300 ${
                        isSelected
                          ? 'opacity-100 shadow-xs'
                          : isHovered
                            ? 'opacity-95'
                            : 'opacity-75'
                      }`}
                    />
                  </div>
                  <span
                    className={`mt-1.5 text-[10px] leading-none truncate max-w-full pb-1 ${
                      isSelected
                        ? 'font-bold text-[var(--ink)]'
                        : 'font-medium text-[var(--mut)]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
