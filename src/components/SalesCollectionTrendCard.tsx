import { useEffect, useRef, useState } from 'react';
import {
  formatAxisINR,
  formatINR,
} from '../utils/invoiceMetrics.ts';

export type TrendDatasetKey = 'paytrack' | 'gst';

export interface TrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  gross: number;
  received: number;
  sales?: number;
}

interface SalesCollectionTrendCardProps {
  mode: 'monthly' | 'yearly';
  onModeChange: (mode: 'monthly' | 'yearly') => void;
  series: TrendPoint[];
  selectedKey: string;
  onSelectKey: (key: string) => void;
  // Optional GST Summary series + switcher
  hasPayTrack?: boolean;
  hasGstDesk?: boolean;
  gstSeries?: TrendPoint[];
  gstBadgeLabel?: string;
  gstPrimaryTotal?: number;
}

export function SalesCollectionTrendCard({
  mode,
  onModeChange,
  series,
  selectedKey,
  onSelectKey,
  hasPayTrack = true,
  hasGstDesk = false,
  gstSeries = [],
  gstBadgeLabel,
  gstPrimaryTotal,
}: SalesCollectionTrendCardProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [activeDataset, setActiveDataset] = useState<TrendDatasetKey>(
    hasPayTrack ? 'paytrack' : 'gst',
  );
  const plotContainerRef = useRef<HTMLDivElement | null>(null);
  const [svgWidth, setSvgWidth] = useState<number>(680);

  useEffect(() => {
    const el = plotContainerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateWidth = () => {
      const w = Math.round(el.clientWidth);
      if (w > 120) setSvgWidth(w);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const effectiveDataset: TrendDatasetKey =
    activeDataset === 'gst' && hasGstDesk
      ? 'gst'
      : hasPayTrack
        ? 'paytrack'
        : 'gst';

  const activeSeries = effectiveDataset === 'gst' ? gstSeries : series;

  const activeIdxRaw = activeSeries.findIndex((s) => s.key === selectedKey);
  const activeIdx =
    activeIdxRaw >= 0
      ? activeIdxRaw
      : Math.max(
          0,
          (() => {
            const lastNonZero = [...activeSeries]
              .reverse()
              .findIndex((s) => s.gross > 0 || s.received > 0);
            return lastNonZero >= 0
              ? activeSeries.length - 1 - lastNonZero
              : activeSeries.length - 1;
          })(),
        );

  const hoveredIdxRaw = hoveredKey
    ? activeSeries.findIndex((s) => s.key === hoveredKey)
    : -1;
  const displayIdx = hoveredIdxRaw >= 0 ? hoveredIdxRaw : activeIdx;
  const displayItem = activeSeries[displayIdx] ?? null;

  const totalGross =
    effectiveDataset === 'gst' && typeof gstPrimaryTotal === 'number'
      ? gstPrimaryTotal
      : activeSeries.reduce((sum, s) => sum + s.gross, 0);
  const totalReceived = activeSeries.reduce((sum, s) => sum + s.received, 0);
  const paidPct = totalGross > 0 ? (totalReceived / totalGross) * 100 : 0;

  // Period-over-period % change for the active/hovered point
  let deltaPct: number | null = null;
  if (displayItem && displayIdx > 0) {
    const prevGross = activeSeries[displayIdx - 1].gross;
    if (prevGross > 0) {
      deltaPct = ((displayItem.gross - prevGross) / prevGross) * 100;
    } else if (displayItem.gross > 0) {
      deltaPct = 100;
    } else {
      deltaPct = 0;
    }
  }

  // Compute nice Y-axis scale
  const rawMax = Math.max(
    1,
    ...activeSeries.map((s) => Math.max(s.gross, s.received, 0)),
  );
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const stepUnit = magnitude >= 100000 ? 2000000 : magnitude / 2;
  let niceMax = Math.ceil(rawMax / stepUnit) * stepUnit;
  if (niceMax <= rawMax * 1.05) {
    niceMax += stepUnit;
  }
  const yTicks = [niceMax, niceMax * 0.75, niceMax * 0.5, niceMax * 0.25, 0];

  // SVG plot geometry using measured container width so X labels & dots align 1:1
  const svgHeight = 200;
  const padLeft = 18;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 10;
  const plotW = Math.max(100, svgWidth - padLeft - padRight);
  const plotH = svgHeight - padTop - padBottom;
  const baselineY = padTop + plotH;

  const points = activeSeries.map((item, idx) => {
    const x =
      activeSeries.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (activeSeries.length - 1)) * plotW;
    const yGross = padTop + plotH - (Math.max(0, item.gross) / niceMax) * plotH;
    const yPaid = padTop + plotH - (Math.max(0, item.received) / niceMax) * plotH;
    const prevGross = idx > 0 ? activeSeries[idx - 1].gross : item.gross;
    const trend: 'up' | 'down' | 'flat' =
      idx === 0
        ? 'flat'
        : item.gross > prevGross
          ? 'up'
          : item.gross < prevGross
            ? 'down'
            : 'flat';
    return {
      item,
      idx,
      x,
      yGross,
      yPaid,
      trend,
    };
  });

  const areaPath =
    points.length > 0
      ? [
          `M ${points[0].x} ${baselineY}`,
          ...points.map((p) => `L ${p.x} ${p.yGross}`),
          `L ${points[points.length - 1].x} ${baselineY}`,
          'Z',
        ].join(' ')
      : '';

  const paidLinePoints = points.map((p) => `${p.x},${p.yPaid}`).join(' ');
  const activePoint = points[displayIdx] ?? null;

  const isGstMode = effectiveDataset === 'gst';
  const cardTitle = isGstMode
    ? 'GST Liability & ITC Trend'
    : 'Sales & Collection Trend';
  const pillText = isGstMode
    ? gstBadgeLabel || `${paidPct.toFixed(1)}% ITC`
    : `${paidPct.toFixed(1)}% Paid`;
  const primarySeriesLabel = isGstMode ? 'Liability' : 'Gross';
  const secondarySeriesLabel = isGstMode ? '2B ITC' : 'Paid';

  return (
    <section
      aria-label={cardTitle}
      className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-4 sm:p-5 shadow-xs flex flex-col min-w-0"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-[15px] font-extrabold tracking-tight text-[var(--ink)]">
              {cardTitle}
            </h3>
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#ede9fe] text-[#6d28d9] text-[11px] font-bold tabular-nums">
              {pillText}
            </span>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap min-h-[28px]">
            <span className="text-[24px] leading-none font-extrabold text-[var(--ink)] tabular-nums">
              {formatINR(totalGross)}
            </span>
            {deltaPct !== null && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11.5px] font-bold tabular-nums ${
                  deltaPct >= 0
                    ? 'bg-[#ecfdf5] border-[#86efac] text-[#047857]'
                    : 'bg-[#fff1f2] border-[#fda4af] text-[#e11d48]'
                }`}
              >
                <span className="text-[9px] leading-none">
                  {deltaPct >= 0 ? '▲' : '▼'}
                </span>
                {deltaPct >= 0 ? '+' : ''}
                {deltaPct.toFixed(1)}%
              </span>
            )}
          </div>

          {displayItem && (
            <div className="flex items-center gap-x-2.5 gap-y-1 flex-wrap content-start min-h-[44px] text-[12px] text-[var(--mut)] font-semibold">
              <span className="text-[var(--ink2)] font-bold truncate max-w-[200px]" title={displayItem.fullLabel}>
                {displayItem.fullLabel}
              </span>
              <span className="text-[11px] font-num">
                {primarySeriesLabel}{' '}
                <strong className="text-[var(--ink)]">
                  {formatINR(displayItem.gross)}
                </strong>
                {' · '}
                {secondarySeriesLabel}{' '}
                <strong className="text-[#0284c7]">
                  {formatINR(displayItem.received)}
                </strong>
              </span>
              {(() => {
                const diff = displayItem.gross - displayItem.received;
                if (isGstMode) {
                  if (displayItem.gross <= 0.5 && displayItem.received <= 0.5) {
                    return (
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-bold">
                        No Liability · No ITC
                      </span>
                    );
                  }
                  if (diff > 0.5) {
                    return (
                      <span className="px-2 py-0.5 rounded-full bg-[#fff1f2] border border-[#fda4af] text-[#e11d48] text-[10.5px] font-bold font-num">
                        Net Payable {formatINR(diff)}
                      </span>
                    );
                  }
                  return (
                    <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] border border-[#86efac] text-[#047857] text-[10.5px] font-bold font-num">
                      No Liability · Excess ITC {formatINR(Math.abs(diff))}
                    </span>
                  );
                }
                if (displayItem.gross <= 0.5) {
                  return (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10.5px] font-bold">
                      No Sales
                    </span>
                  );
                }
                if (diff > 0.5) {
                  return (
                    <span className="px-2 py-0.5 rounded-full bg-[#fffbeb] border border-[#fcd34d] text-[#b45309] text-[10.5px] font-bold font-num">
                      Pending {formatINR(diff)}
                    </span>
                  );
                }
                return (
                  <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] border border-[#86efac] text-[#047857] text-[10.5px] font-bold">
                    Fully Paid
                  </span>
                );
              })()}
            </div>
          )}
        </div>

        {/* Right: PayTrack/GST Switcher + Mo/Yr Toggle + Legend */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {hasPayTrack && hasGstDesk && (
              <div
                role="group"
                aria-label="Summary dataset"
                className="inline-flex bg-[#eef2f7] p-0.5 rounded-lg border border-[var(--bd)] text-[11.5px] font-semibold"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveDataset('paytrack');
                    setHoveredKey(null);
                  }}
                  aria-pressed={effectiveDataset === 'paytrack'}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    effectiveDataset === 'paytrack'
                      ? 'bg-[#290e68] text-white font-bold shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  PayTrack
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveDataset('gst');
                    setHoveredKey(null);
                  }}
                  aria-pressed={effectiveDataset === 'gst'}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    effectiveDataset === 'gst'
                      ? 'bg-[#290e68] text-white font-bold shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  GST Summary
                </button>
              </div>
            )}

            <div
              role="group"
              aria-label="Trend granularity"
              className="inline-flex bg-[#eef2f7] p-0.5 rounded-lg border border-[var(--bd)] text-[11.5px] font-semibold"
            >
              <button
                type="button"
                onClick={() => onModeChange('monthly')}
                aria-pressed={mode === 'monthly'}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                  mode === 'monthly'
                    ? 'bg-white text-[var(--ink)] font-bold shadow-xs'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Mo
              </button>
              <button
                type="button"
                onClick={() => onModeChange('yearly')}
                aria-pressed={mode === 'yearly'}
                className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                  mode === 'yearly'
                    ? 'bg-white text-[var(--ink)] font-bold shadow-xs'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Yr
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-semibold text-[var(--mut)]">
            <span className="inline-flex items-center gap-1 text-[#059669]">
              <span className="text-[9px]">▲</span> Up
            </span>
            <span className="inline-flex items-center gap-1 text-[#e11d48]">
              <span className="text-[9px]">▼</span> Down
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--mut)]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0ea5e9] inline-block" />
              {secondarySeriesLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Chart Plot */}
      {activeSeries.length === 0 ? (
        <div className="h-[220px] flex items-center justify-center text-[12px] text-[var(--mut)]">
          No trend data available for this period.
        </div>
      ) : (
        <div className="flex gap-2 items-stretch pt-1">
          {/* Y-Axis Labels */}
          <div
            className="flex flex-col justify-between text-[10.5px] font-num text-[var(--mut)] text-right pr-1 select-none shrink-0"
            style={{ paddingTop: `${padTop - 5}px`, paddingBottom: '26px' }}
          >
            {yTicks.map((tick, idx) => (
              <span key={idx} className="leading-none">
                {formatAxisINR(tick)}
              </span>
            ))}
          </div>

          {/* SVG + Floating Hover Detail + X-Axis Labels */}
          <div ref={plotContainerRef} className="relative flex-1 min-w-0 flex flex-col">
            {hoveredIdxRaw >= 0 && activePoint && displayItem && (
              <div
                className="pointer-events-none absolute top-1 z-20 rounded-lg border border-[var(--bd)] bg-white/95 backdrop-blur-xs px-3 py-2 shadow-md text-[11px] min-w-[175px]"
                style={{
                  left:
                    activePoint.x > svgWidth * 0.62
                      ? undefined
                      : `${Math.min(svgWidth - 190, Math.max(8, activePoint.x + 12))}px`,
                  right:
                    activePoint.x > svgWidth * 0.62
                      ? `${Math.max(8, svgWidth - activePoint.x + 12)}px`
                      : undefined,
                }}
              >
                <div className="font-extrabold text-[var(--ink)] mb-1 flex items-center justify-between gap-2">
                  <span>{displayItem.fullLabel}</span>
                  {isGstMode ? (
                    displayItem.gross <= 0.5 && displayItem.received <= 0.5 ? (
                      <span className="text-[10px] font-bold text-slate-500">Nil</span>
                    ) : displayItem.gross - displayItem.received > 0.5 ? (
                      <span className="text-[10px] font-bold text-[#e11d48]">Payable</span>
                    ) : (
                      <span className="text-[10px] font-bold text-[#059669]">No Liability</span>
                    )
                  ) : null}
                </div>
                <div className="space-y-0.5 font-num">
                  {isGstMode && typeof displayItem.sales === 'number' && displayItem.sales > 0 && (
                    <div className="flex justify-between gap-3 text-[var(--mut)]">
                      <span>GSTR-1 Sales</span>
                      <span className="font-bold text-[var(--ink)]">{formatINR(displayItem.sales)}</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-3 text-[var(--mut)]">
                    <span>{primarySeriesLabel}</span>
                    <span className="font-bold text-[var(--ink)]">{formatINR(displayItem.gross)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-[var(--mut)]">
                    <span>{secondarySeriesLabel}</span>
                    <span className="font-bold text-[#0284c7]">{formatINR(displayItem.received)}</span>
                  </div>
                  {isGstMode && (
                    <div className="flex justify-between gap-3 pt-1 mt-1 border-t border-[var(--bd)]">
                      <span className="text-[var(--mut)]">
                        {displayItem.gross - displayItem.received > 0.5
                          ? 'Net Payable'
                          : 'Excess ITC'}
                      </span>
                      <span
                        className={`font-extrabold ${
                          displayItem.gross - displayItem.received > 0.5
                            ? 'text-[#e11d48]'
                            : 'text-[#059669]'
                        }`}
                      >
                        {displayItem.gross <= 0.5 && displayItem.received <= 0.5
                          ? '₹0'
                          : formatINR(Math.abs(displayItem.gross - displayItem.received))}
                      </span>
                    </div>
                  )}
                  {!isGstMode && displayItem.gross > 0 && (
                    <div className="flex justify-between gap-3 pt-1 mt-1 border-t border-[var(--bd)]">
                      <span className="text-[var(--mut)]">Pending</span>
                      <span className="font-extrabold text-[#b45309]">
                        {formatINR(Math.max(0, displayItem.gross - displayItem.received))}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-[200px] overflow-visible select-none"
              role="img"
              aria-label={cardTitle}
            >
              <defs>
                <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal dashed gridlines */}
              {yTicks.map((_, idx) => {
                const gy = padTop + (idx / (yTicks.length - 1)) * plotH;
                return (
                  <line
                    key={idx}
                    x1={padLeft}
                    y1={gy}
                    x2={svgWidth - padRight}
                    y2={gy}
                    stroke="#e2e8f0"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                );
              })}

              {/* Area fill */}
              {areaPath && <path d={areaPath} fill="url(#trendAreaGrad)" />}

              {/* Secondary dotted line (Paid / 2B ITC) */}
              {points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth="2"
                  strokeDasharray="3 3"
                  points={paidLinePoints}
                />
              )}

              {/* Segment-colored primary line */}
              {points.map((pt, idx) => {
                if (idx === 0) return null;
                const prev = points[idx - 1];
                const isUp = pt.item.gross >= prev.item.gross;
                return (
                  <line
                    key={`seg-${pt.item.key}`}
                    x1={prev.x}
                    y1={prev.yGross}
                    x2={pt.x}
                    y2={pt.yGross}
                    stroke={isUp ? '#10b981' : '#f43f5e'}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Vertical dashed crosshair on active/hovered point */}
              {activePoint && (
                <line
                  x1={activePoint.x}
                  y1={0}
                  x2={activePoint.x}
                  y2={baselineY}
                  stroke="#6366f1"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                  strokeOpacity="0.7"
                />
              )}

              {/* Dots + Up/Down Triangles + Hover hitboxes */}
              {points.map((pt) => {
                const isSelected = displayIdx === pt.idx;
                const dotFill =
                  pt.trend === 'up'
                    ? '#10b981'
                    : pt.trend === 'down'
                      ? '#f43f5e'
                      : '#6366f1';

                const hitWidth =
                  points.length > 1 ? plotW / (points.length - 1) : plotW;

                return (
                  <g key={pt.item.key}>
                    {pt.trend === 'up' && (
                      <polygon
                        points={`${pt.x},${pt.yGross - 15} ${pt.x - 3.5},${pt.yGross - 9} ${pt.x + 3.5},${pt.yGross - 9}`}
                        fill="#059669"
                      />
                    )}
                    {pt.trend === 'down' && (
                      <polygon
                        points={`${pt.x},${pt.yGross + 15} ${pt.x - 3.5},${pt.yGross + 9} ${pt.x + 3.5},${pt.yGross + 9}`}
                        fill="#e11d48"
                      />
                    )}

                    {isSelected && (
                      <circle
                        cx={pt.x}
                        cy={pt.yGross}
                        r={10}
                        fill={dotFill}
                        fillOpacity="0.2"
                      />
                    )}

                    <circle
                      cx={pt.x}
                      cy={pt.yGross}
                      r={isSelected ? 5.2 : 3.5}
                      fill={dotFill}
                      stroke="#ffffff"
                      strokeWidth="2"
                    />

                    <rect
                      x={pt.x - hitWidth / 2}
                      y={0}
                      width={hitWidth}
                      height={svgHeight}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredKey(pt.item.key)}
                      onMouseLeave={() => setHoveredKey(null)}
                      onClick={() => onSelectKey(pt.item.key)}
                    />
                  </g>
                );
              })}
            </svg>

            {/* X-Axis Labels aligned 1:1 with SVG points */}
            <div className="relative h-5 mt-1 select-none">
              {points.map((pt) => {
                const isSelected = displayIdx === pt.idx;
                const leftPct = (pt.x / svgWidth) * 100;
                return (
                  <button
                    key={pt.item.key}
                    type="button"
                    onClick={() => onSelectKey(pt.item.key)}
                    onMouseEnter={() => setHoveredKey(pt.item.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    style={{ left: `${leftPct}%` }}
                    className={`absolute -translate-x-1/2 text-[11px] cursor-pointer transition-colors ${
                      isSelected
                        ? 'font-extrabold text-[#3b168f]'
                        : 'font-medium text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {pt.item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
