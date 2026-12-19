import { useMemo, useState } from 'react';
import { BarChart3, CreditCard, Plus, TrendingUp } from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { TaxRates } from '../utils/appSettings.ts';
import {
  buildMonthlySeries,
  buildYearlySeries,
  computeDashboardKPIs,
  filterInvoices,
  formatAxisINR,
  formatDateIN,
  formatExactINR,
  formatFYShort,
  formatINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  type DashboardKPIs,
  type PeriodAggregate,
} from '../utils/invoiceMetrics.ts';
import { AddPaymentModal } from './AddPaymentModal.tsx';
import type { NavTab } from './DashboardView.tsx';

interface PaymentReceivedViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery?: string;
  taxRates?: TaxRates;
  onSelectFYAndOpenDashboard: (fy: string) => void;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenAddModal?: () => void;
  onRecordPayment?: (
    invoiceId: string,
    receivedAmount: number,
    receivedDate: string,
  ) => void;
  onAddInvoice?: (invoice: InvoiceRecord) => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type LedgerTab = 'receipts' | 'yearly';

function buildSmoothTrendPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  const segs: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    const dx = (p1.x - p0.x) * 0.45;
    segs.push(
      `C ${(p0.x + dx).toFixed(1)} ${p0.y.toFixed(1)}, ${(p1.x - dx).toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`,
    );
  }
  return segs.join(' ');
}

function ReceiptsOverviewCard({
  series,
  periodMode,
  onPeriodModeChange,
  kpis,
  totalGst,
  totalTds,
  selectedFY,
  accountLabel,
  onSelectFYAndOpenDashboard,
}: {
  series: PeriodAggregate[];
  periodMode: 'monthly' | 'yearly';
  onPeriodModeChange: (mode: 'monthly' | 'yearly') => void;
  kpis: DashboardKPIs;
  totalGst: number;
  totalTds: number;
  selectedFY: string;
  accountLabel: string;
  onSelectFYAndOpenDashboard: (fy: string) => void;
}) {
  const [chartType, setChartType] = useState<'bar' | 'line'>('bar');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const visibleSeries = useMemo(() => series.slice(-8), [series]);
  const count = Math.max(1, visibleSeries.length);

  const hoveredIdx = useMemo(
    () => (hoveredKey ? visibleSeries.findIndex((s) => s.key === hoveredKey) : -1),
    [hoveredKey, visibleSeries],
  );
  const hoveredPeriod = hoveredIdx >= 0 ? visibleSeries[hoveredIdx] : null;
  const tooltipAlignClass =
    hoveredIdx >= Math.ceil(visibleSeries.length / 2) ? 'left-2' : 'right-2';

  const rawMax = Math.max(
    1,
    ...visibleSeries.map((s) => Math.max(s.gross, s.received + s.gst)),
  );
  const stepRaw = rawMax / 3;
  const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / mag;
  const niceNorm =
    norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 4 ? 4 : norm <= 5 ? 5 : norm <= 8 ? 8 : 10;
  const niceStep = niceNorm * mag;
  const niceMax = niceStep * 3;
  const yTicks = [niceMax, niceStep * 2, niceStep, 0];

  const svgWidth = count * 100;
  const svgHeight = 164;
  const topPad = 14;
  const bottomY = svgHeight - 4;
  const plotHeight = bottomY - topPad;

  const getX = (i: number) => (i + 0.5) * 100;
  const getXPercent = (i: number) => ((i + 0.5) / count) * 100;
  const getY = (val: number) =>
    bottomY - Math.max(0, Math.min(1, val / niceMax)) * plotHeight;
  const getTopPercent = (val: number) => (getY(val) / svgHeight) * 100;

  const lineData = useMemo(() => {
    const grossPts = visibleSeries.map((s, i) => ({ x: getX(i), y: getY(s.gross) }));
    const recPts = visibleSeries.map((s, i) => ({ x: getX(i), y: getY(s.received) }));
    const recPath = buildSmoothTrendPath(recPts);
    const grossPath = buildSmoothTrendPath(grossPts);
    const recArea =
      recPts.length > 1
        ? `${recPath} L ${recPts[recPts.length - 1].x.toFixed(1)} ${bottomY} L ${recPts[0].x.toFixed(1)} ${bottomY} Z`
        : '';

    let arrowDeg = 0;
    if (visibleSeries.length >= 2) {
      const last = visibleSeries.length - 1;
      const dxPx = ((getXPercent(last) - getXPercent(last - 1)) / 100) * 560;
      const dyPx =
        ((getTopPercent(visibleSeries[last].received) -
          getTopPercent(visibleSeries[last - 1].received)) /
          100) *
        svgHeight;
      arrowDeg = (Math.atan2(dyPx, dxPx) * 180) / Math.PI;
    }

    return { grossPath, recPath, recArea, arrowDeg };
  }, [bottomY, count, niceMax, plotHeight, visibleSeries]);

  return (
    <section
      aria-label="Income overview"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 sm:p-5 shadow-xs"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_220px] gap-5">
        <div className="flex flex-col min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13px] font-semibold text-[var(--ink2)]">
                  Income Overview (A/C)
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold font-num">
                  ↗ {kpis.collectionPct}% settled
                </span>
              </div>
              <div className="mt-1 text-[26px] sm:text-[28px] font-bold font-num tracking-tight text-[var(--ink)] leading-none">
                {formatINR(hoveredPeriod ? hoveredPeriod.received : kpis.totalReceived)}
              </div>
              <p className="text-[11px] text-[var(--mut)] mt-1">
                {hoveredPeriod ? hoveredPeriod.fullLabel : accountLabel} · {formatFYShort(selectedFY)}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-1.5">
                <div className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-lg p-0.5 text-[11px] font-semibold">
                  {(['monthly', 'yearly'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        onPeriodModeChange(mode);
                        setHoveredKey(null);
                      }}
                      className={`px-2.5 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                        periodMode === mode
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                          : 'text-[var(--mut)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                <div className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    aria-label="Bar chart view"
                    aria-pressed={chartType === 'bar'}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      chartType === 'bar'
                        ? 'bg-[var(--panel)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('line')}
                    aria-label="Line chart view"
                    aria-pressed={chartType === 'line'}
                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                      chartType === 'line'
                        ? 'bg-[var(--panel)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--mut)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--ink2)]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[var(--bar-fresh-from)] inline-block" />
                  Received
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[var(--chart-honey)] inline-block" />
                  GST
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-xs bg-[var(--chart-rose)] inline-block" />
                  Pending
                </span>
              </div>
            </div>
          </div>

          {/* Chart canvas */}
          <div
            className="mt-4 relative flex gap-2.5 h-[206px]"
            onMouseLeave={() => setHoveredKey(null)}
          >
            {/* Exact-aligned Y-Axis Labels */}
            <div className="relative w-9 mb-6 text-[10.5px] font-num text-[var(--mut)] text-right shrink-0">
              {yTicks.map((tick, idx) => (
                <span
                  key={idx}
                  style={{ top: `${getTopPercent(tick)}%` }}
                  className="absolute right-0 -translate-y-1/2 leading-none"
                >
                  {formatAxisINR(tick)}
                </span>
              ))}
            </div>

            <div className="relative flex-1 flex flex-col min-w-0">
              {/* Hover-only tooltip */}
              {hoveredPeriod && (
                <div
                  className={`pointer-events-none absolute ${tooltipAlignClass} top-0.5 z-20 rounded-xl bg-[var(--panel)] border border-[var(--bd)] shadow-md px-3 py-2 text-[11px] min-w-[165px]`}
                >
                  <div className="font-bold text-[var(--ink)] mb-1 flex items-center justify-between gap-2">
                    <span>{hoveredPeriod.fullLabel}</span>
                    <span className="text-[10px] font-num text-emerald-700 dark:text-emerald-300">
                      {hoveredPeriod.collectionPct}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[var(--mut)]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--bar-fresh-from)]" />
                      Received
                    </span>
                    <span className="font-num font-semibold text-[var(--ink)]">
                      {formatINR(hoveredPeriod.received)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[var(--mut)] mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--chart-honey)]" />
                      GST
                    </span>
                    <span className="font-num font-semibold text-[var(--ink)]">
                      {formatINR(hoveredPeriod.gst)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[var(--mut)] mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--chart-rose)]" />
                      Pending
                    </span>
                    <span className="font-num font-semibold text-[var(--ink)]">
                      {formatINR(hoveredPeriod.outstanding)}
                    </span>
                  </div>
                </div>
              )}

              {chartType === 'bar' ? (
                <>
                  <div className="relative flex-1 min-h-0">
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      {yTicks.map((tick, idx) => (
                        <line
                          key={idx}
                          x1={0}
                          y1={getY(tick)}
                          x2={svgWidth}
                          y2={getY(tick)}
                          stroke="var(--ge)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}
                    </svg>

                    <div
                      style={{
                        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
                      }}
                      className="relative z-10 h-full grid gap-2 sm:gap-3 px-1"
                    >
                      {visibleSeries.map((item, idx) => {
                        const isActive = idx === hoveredIdx;
                        const recPct = Math.min(100, (item.received / niceMax) * 100);
                        const gstPct = Math.min(100 - recPct, (item.gst / niceMax) * 100);
                        const outPct = Math.min(20, (item.outstanding / niceMax) * 100);
                        const totalBarPct = Math.max(6, recPct + gstPct);

                        return (
                          <button
                            key={item.key}
                            type="button"
                            onMouseEnter={() => setHoveredKey(item.key)}
                            onFocus={() => setHoveredKey(item.key)}
                            onClick={() => {
                              setHoveredKey(item.key);
                              if (periodMode === 'yearly') {
                                onSelectFYAndOpenDashboard(item.key);
                              }
                            }}
                            aria-label={`${item.fullLabel}: Received ${formatINR(item.received)}, Gross ${formatINR(item.gross)}`}
                            className="group h-full flex flex-col items-center justify-end cursor-pointer pb-[2.4%]"
                          >
                            <div className="w-full max-w-[44px] flex-1 flex flex-col items-stretch justify-end gap-0.5">
                              <div
                                style={{ height: `${totalBarPct}%` }}
                                className={`w-full rounded-t-lg rounded-b-sm overflow-hidden flex flex-col justify-end transition-all duration-200 ${
                                  isActive
                                    ? 'brightness-95 shadow-sm scale-x-105'
                                    : hoveredIdx >= 0
                                      ? 'opacity-80'
                                      : 'opacity-95'
                                }`}
                              >
                                {gstPct > 1 && (
                                  <div
                                    style={{
                                      height: `${(gstPct / totalBarPct) * 100}%`,
                                    }}
                                    className="w-full bg-[var(--chart-honey)]"
                                  />
                                )}
                                <div className="w-full flex-1 bar-striped-lime" />
                              </div>
                              {item.outstanding > 0 && (
                                <div
                                  style={{ height: `${Math.max(6, outPct)}%` }}
                                  className="w-full rounded-sm bg-[var(--chart-rose)]"
                                />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
                    }}
                    className="grid gap-2 sm:gap-3 px-1 pt-1.5 h-6 items-center"
                  >
                    {visibleSeries.map((item, idx) => (
                      <button
                        key={item.key}
                        type="button"
                        onMouseEnter={() => setHoveredKey(item.key)}
                        onClick={() => {
                          setHoveredKey(item.key);
                          if (periodMode === 'yearly') {
                            onSelectFYAndOpenDashboard(item.key);
                          }
                        }}
                        className={`text-center text-[10.5px] font-semibold whitespace-nowrap cursor-pointer ${
                          idx === hoveredIdx
                            ? 'text-[var(--ink)] font-bold'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="relative flex-1 min-h-0">
                    <svg
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="income-rec-area" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.22" />
                          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.01" />
                        </linearGradient>
                      </defs>

                      {yTicks.map((tick, idx) => (
                        <line
                          key={idx}
                          x1={0}
                          y1={getY(tick)}
                          x2={svgWidth}
                          y2={getY(tick)}
                          stroke="var(--ge)"
                          strokeWidth="1"
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                        />
                      ))}

                      {lineData.recArea && (
                        <path d={lineData.recArea} fill="url(#income-rec-area)" />
                      )}

                      {lineData.grossPath && (
                        <path
                          d={lineData.grossPath}
                          fill="none"
                          stroke="#94a3b8"
                          strokeWidth="2"
                          strokeDasharray="4 4"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}

                      {lineData.recPath && (
                        <path
                          d={lineData.recPath}
                          fill="none"
                          stroke="#14b8a6"
                          strokeWidth="3"
                          strokeLinecap="round"
                          vectorEffect="non-scaling-stroke"
                        />
                      )}
                    </svg>

                    {visibleSeries.map((item, i) => {
                      const isLast = i === visibleSeries.length - 1;
                      const isAct = i === hoveredIdx;
                      const leftPct = getXPercent(i);
                      const topPct = getTopPercent(item.received);

                      if (isLast && visibleSeries.length >= 2) {
                        return (
                          <div
                            key={item.key}
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              transform: `translate(-35%, -50%) rotate(${lineData.arrowDeg}deg)`,
                            }}
                            className="pointer-events-none absolute z-10 text-[#0d9488] dark:text-[#2dd4bf]"
                            aria-hidden="true"
                          >
                            <svg viewBox="0 0 20 20" className="w-4.5 h-4.5 fill-current">
                              <path d="M3 3.5L18.5 10L3 16.5L6.5 10L3 3.5Z" />
                            </svg>
                          </div>
                        );
                      }

                      return (
                        <span
                          key={item.key}
                          style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                          className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14b8a6] border-2 border-[var(--panel)] transition-transform ${
                            isAct ? 'w-3.5 h-3.5 scale-110 z-10' : 'w-2 h-2'
                          }`}
                        />
                      );
                    })}

                    <div
                      style={{
                        gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
                      }}
                      className="absolute inset-0 grid"
                    >
                      {visibleSeries.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onMouseEnter={() => setHoveredKey(item.key)}
                          onFocus={() => setHoveredKey(item.key)}
                          onClick={() =>
                            setHoveredKey((prev) => (prev === item.key ? null : item.key))
                          }
                          aria-label={`${item.fullLabel}: Received ${formatINR(item.received)}`}
                          className="h-full w-full bg-transparent cursor-pointer"
                        />
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
                    }}
                    className="grid pt-1.5 h-6 items-center"
                  >
                    {visibleSeries.map((item, idx) => (
                      <button
                        key={item.key}
                        type="button"
                        onMouseEnter={() => setHoveredKey(item.key)}
                        onClick={() => setHoveredKey(item.key)}
                        className={`text-center text-[10.5px] font-semibold cursor-pointer ${
                          idx === hoveredIdx
                            ? 'text-[var(--ink)] font-bold'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right 3 Income Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2.5 lg:border-l lg:border-[var(--bd)] lg:pl-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-[var(--bd)]">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                Net Income (A/C)
              </span>
              <span className="text-[10.5px] font-bold font-num text-emerald-700 dark:text-emerald-300">
                ↗ {kpis.collectionPct}%
              </span>
            </div>
            <div className="mt-1 text-[20px] font-bold font-num text-[var(--ink)] leading-tight">
              {formatINR(kpis.totalReceived)}
            </div>
            <div className="text-[10.5px] font-medium text-emerald-700/90 dark:text-emerald-300/90 mt-0.5">
              {formatNumberIN(kpis.paidCount)} bills credited
            </div>
          </div>

          <div className="rounded-xl bg-[var(--in)] border border-[var(--bd)] px-3.5 py-2.5 flex flex-col justify-between">
            <div className="text-[11px] font-semibold text-[var(--mut)]">
              Gross Billed
            </div>
            <div className="mt-1 text-[20px] font-bold font-num text-[var(--ink)] leading-tight">
              {formatINR(kpis.totalGross)}
            </div>
            <div className="text-[10.5px] font-medium text-[var(--mut)] mt-0.5">
              {formatNumberIN(kpis.invoiceCount)} total invoices
            </div>
          </div>

          <div className="rounded-xl bg-[var(--in)] border border-[var(--bd)] px-3.5 py-2.5 flex flex-col justify-between">
            <div className="text-[11px] font-semibold text-[var(--mut)]">
              GST &amp; TDS Deducted
            </div>
            <div className="mt-1 text-[20px] font-bold font-num text-[var(--ink)] leading-tight">
              {formatINR(totalGst)}
            </div>
            <div className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
              TDS: {formatINR(totalTds)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CollectionHealthGaugeCard({
  collectionPct,
  totalReceived,
  paidCount,
  selectedFY,
}: {
  collectionPct: number;
  totalReceived: number;
  paidCount: number;
  selectedFY: string;
}) {
  const segments = 12;
  const filledCount = Math.round((collectionPct / 100) * segments);
  const cx = 110;
  const cy = 104;
  const outerR = 92;
  const innerR = 60;
  const gap = 0.05;

  const arcPaths = Array.from({ length: segments }).map((_, i) => {
    const startAngle = Math.PI - (i / segments) * Math.PI - gap / 2;
    const endAngle = Math.PI - ((i + 1) / segments) * Math.PI + gap / 2;
    const ox1 = cx + outerR * Math.cos(startAngle);
    const oy1 = cy - outerR * Math.sin(startAngle);
    const ox2 = cx + outerR * Math.cos(endAngle);
    const oy2 = cy - outerR * Math.sin(endAngle);
    const ix1 = cx + innerR * Math.cos(startAngle);
    const iy1 = cy - innerR * Math.sin(startAngle);
    const ix2 = cx + innerR * Math.cos(endAngle);
    const iy2 = cy - innerR * Math.sin(endAngle);

    const d = [
      `M ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
      `A ${outerR} ${outerR} 0 0 1 ${ox2.toFixed(2)} ${oy2.toFixed(2)}`,
      `L ${ix2.toFixed(2)} ${iy2.toFixed(2)}`,
      `A ${innerR} ${innerR} 0 0 0 ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
      'Z',
    ].join(' ');

    return { d, active: i < filledCount };
  });

  return (
    <section
      aria-label="Account receipt health gauge"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex-1 flex flex-col justify-between gap-3 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Receipt health (A/C)
          </h2>
          <p className="text-[11px] text-[var(--mut)]">Settlement efficiency</p>
        </div>
        <span className="px-2.5 py-1 rounded-lg bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink2)]">
          {formatFYShort(selectedFY)}
        </span>
      </div>

      <div>
        <div className="text-[22px] font-bold font-num text-[var(--ink)] leading-tight">
          {formatINR(totalReceived)}
        </div>
        <div className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
          ↗ {collectionPct}% credited across A/Cs
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-[220px]">
        <svg viewBox="0 0 220 115" className="w-full h-auto" aria-hidden="true">
          {arcPaths.map((seg, idx) => (
            <path
              key={idx}
              d={seg.d}
              fill={seg.active ? (idx < 7 ? 'var(--gauge-mid)' : 'var(--gauge-active)') : 'var(--g1)'}
              opacity={seg.active ? 0.8 + (idx / segments) * 0.2 : 0.65}
            />
          ))}
        </svg>
        <div className="absolute inset-x-0 bottom-2 text-center">
          <div className="text-[22px] font-bold font-num text-[var(--ink)] leading-none">
            {Math.round(collectionPct)}%
          </div>
          <div className="text-[10px] text-[var(--mut)] mt-1">
            {formatNumberIN(paidCount)} receipts posted
          </div>
        </div>
      </div>

      <p className="text-[10.5px] text-[var(--mut)] leading-relaxed">
        Reflects cleared NEFT/RTGS settlements against billed invoices.
      </p>
    </section>
  );
}

export function PaymentReceivedView({
  invoices,
  selectedFY,
  searchQuery = '',
  taxRates,
  onSelectFYAndOpenDashboard,
  onSelectInvoice,
  onNavigate,
  onOpenAddModal,
  onRecordPayment,
  onAddInvoice,
}: PaymentReceivedViewProps) {
  const [periodMode, setPeriodMode] = useState<'monthly' | 'yearly'>('yearly');
  const [ledgerTab, setLedgerTab] = useState<LedgerTab>('receipts');
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);

  const scoped = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY, query: searchQuery }),
    [invoices, selectedFY, searchQuery],
  );

  const kpis = useMemo(() => computeDashboardKPIs(scoped, 'ALL'), [scoped]);
  const monthly = useMemo(
    () => buildMonthlySeries(scoped, selectedFY),
    [scoped, selectedFY],
  );
  const yearly = useMemo(() => buildYearlySeries(scoped), [scoped]);

  const breakdownTotals = useMemo(() => {
    let basic = 0;
    let cgst = 0;
    let sgst = 0;
    let tds = 0;
    for (const inv of scoped) {
      basic += inv.basicValue ?? 0;
      cgst += inv.cgst ?? 0;
      sgst += inv.sgst ?? 0;
      tds += inv.tds ?? 0;
    }
    const gst = cgst + sgst;
    const denom = Math.max(1, basic + gst + kpis.totalOutstanding);
    const pct = (v: number) => Math.round((v / denom) * 100);
    return {
      basic,
      cgst,
      sgst,
      tds,
      gst,
      segments: [
        { label: 'Basic Value', pct: pct(basic), color: 'var(--chart-sage)' },
        { label: 'CGST (9%)', pct: pct(cgst), color: 'var(--chart-honey)' },
        { label: 'SGST (9%)', pct: pct(sgst), color: 'var(--chart-blue)' },
        { label: 'Pending A/C', pct: pct(kpis.totalOutstanding), color: 'var(--chart-rose)' },
      ],
    };
  }, [kpis.totalOutstanding, scoped]);

  const receivedLedgerRows = useMemo(
    () =>
      scoped
        .filter(
          (inv) =>
            inv.paymentReceived !== null && (!inv.isDue || inv.paymentReceived > 0),
        )
        .sort((a, b) => {
          const ad = a.paymentReceivedDate ?? a.date;
          const bd = b.paymentReceivedDate ?? b.date;
          return bd.localeCompare(ad) || b.date.localeCompare(a.date);
        }),
    [scoped],
  );

  const accountLabel = 'All Accounts';

  return (
    <div className="animate-panel-in flex flex-col gap-4 lg:flex-1 lg:min-h-0">
      {/* Main Bento Grid */}
      <div className="shrink-0 grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
          <ReceiptsOverviewCard
            series={periodMode === 'monthly' ? monthly : yearly}
            periodMode={periodMode}
            onPeriodModeChange={setPeriodMode}
            kpis={kpis}
            totalGst={breakdownTotals.gst}
            totalTds={breakdownTotals.tds}
            selectedFY={selectedFY}
            accountLabel={accountLabel}
            onSelectFYAndOpenDashboard={onSelectFYAndOpenDashboard}
          />

          <section
            aria-label="Receipt tax breakdown"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-3.5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-bold text-[var(--ink)]">
                  Receipt analysis
                </h2>
                <p className="text-[11px] text-[var(--mut)]">Tax &amp; balance mix</p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink2)]">
                {formatFYShort(selectedFY)}
              </span>
            </div>

            <div>
              <div className="text-[22px] font-bold font-num text-[var(--ink)] leading-tight">
                {formatINR(kpis.totalReceived)}
              </div>
              <div className="mt-2.5 h-5 rounded-lg overflow-hidden flex gap-1 bg-[var(--in)] p-0.5 border border-[var(--bd)]">
                {breakdownTotals.segments.map((seg) => (
                  <span
                    key={seg.label}
                    style={{
                      width: `${Math.max(4, seg.pct)}%`,
                      backgroundColor: seg.color,
                    }}
                    title={`${seg.label}: ${seg.pct}%`}
                    className="h-full rounded-sm transition-all"
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
              {breakdownTotals.segments.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--in)] border border-[var(--bd)]"
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink2)] truncate">
                    <span
                      style={{ backgroundColor: seg.color }}
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                    />
                    <span className="truncate">{seg.label}</span>
                  </span>
                  <span className="font-num font-bold text-[var(--ink)] shrink-0">
                    {seg.pct}%
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right 4 columns */}
        <div className="xl:col-span-4 flex flex-col gap-4 min-w-0">
          <section
            aria-label="Collection account summary"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col gap-3.5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                  Receipt Account (A/C)
                </h2>
                <p className="text-[11px] text-[var(--mut)]">{accountLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddModal?.()}
                className="px-3 py-1.5 rounded-lg bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[11px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
              >
                + Add bill
              </button>
            </div>

            <div className="grid grid-cols-[1.55fr_1fr] gap-2.5">
              <div className="rounded-2xl p-3.5 hero-banner text-[#1d2140] flex flex-col justify-between min-h-[132px] shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold opacity-85">
                    Collection A/C
                  </span>
                  <span className="text-[11px] font-extrabold tracking-wider">INR</span>
                </div>
                <div className="my-2 flex items-center gap-2">
                  <span className="w-7 h-5 rounded-sm bg-[#212849]/15 border border-[#212849]/20 inline-block" />
                  <span className="text-[11px] font-num font-bold">
                    {formatNumberIN(kpis.paidCount)} receipts
                  </span>
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-semibold opacity-75">
                      Net Credited
                    </div>
                    <div className="text-[14px] font-bold font-num truncate">
                      {formatINR(kpis.totalReceived)}
                    </div>
                  </div>
                  <span className="text-[10px] font-bold font-num">
                    {formatFYShort(selectedFY)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate?.('payments')}
                className="text-left rounded-2xl p-3.5 bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] flex flex-col justify-between min-h-[132px] transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold text-[var(--mut)]">
                    Pending A/C
                  </span>
                  <CreditCard className="w-3.5 h-3.5 text-[var(--mut)]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-[10px] text-[var(--mut)]">Receivable</div>
                  <div className="text-[14px] font-bold font-num text-rose-600 dark:text-rose-300 mt-0.5 truncate">
                    {formatINR(kpis.totalOutstanding)}
                  </div>
                </div>
                <div className="text-[10px] font-semibold text-[var(--ink2)]">
                  {kpis.dueCount} overdue →
                </div>
              </button>
            </div>
          </section>

          <CollectionHealthGaugeCard
            collectionPct={kpis.collectionPct}
            totalReceived={kpis.totalReceived}
            paidCount={kpis.paidCount}
            selectedFY={selectedFY}
          />
        </div>
      </div>

      {/* Bottom Ledger Section: Receipts Ledger (A/C) or FY Breakdown */}
      <section
        aria-label="Payment received ledger"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 shadow-xs overflow-hidden flex flex-col lg:flex-1 lg:min-h-[300px]"
      >
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-[15px] font-bold text-[var(--ink)]">
              {ledgerTab === 'receipts'
                ? `Payment Received Ledger (${accountLabel})`
                : 'Financial Year A/C Breakdown'}
            </h2>
            <p className="text-[11px] text-[var(--mut)] mt-0.5">
              {ledgerTab === 'receipts'
                ? 'Click any settled invoice to open full GST, TDS & receipt details'
                : 'Click any financial year row to focus the Dashboard on that year'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAddPaymentOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Payment
            </button>

            <div className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-xl p-0.5 text-[11px] font-semibold">
              {(
                [
                  {
                    id: 'receipts',
                    label: `A/C Receipts (${formatNumberIN(receivedLedgerRows.length)})`,
                  },
                  { id: 'yearly', label: 'FY Summary' },
                ] as Array<{ id: LedgerTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLedgerTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    ledgerTab === tab.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-auto max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 rounded-xl border border-[var(--bd)] sheet-scroll">
          {ledgerTab === 'receipts' ? (
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="sticky top-0 z-10 [background:var(--th-surface)]">
                <tr className="[background:var(--th-surface)] border-b border-[var(--bd)] text-[var(--th-text)] text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Received Date</th>
                  <th className="py-2.5 px-3">Invoice No</th>
                  <th className="py-2.5 px-3">Account / Company</th>
                  <th className="py-2.5 px-3">PO Number</th>
                  <th className="py-2.5 px-3 text-right">Basic</th>
                  <th className="py-2.5 px-3 text-right">TDS</th>
                  <th className="py-2.5 px-3 text-right">Net Received (A/C)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {receivedLedgerRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[var(--mut)]">
                      No received payments in the current filter.
                    </td>
                  </tr>
                ) : (
                  receivedLedgerRows.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => onSelectInvoice?.(inv)}
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectInvoice?.(inv);
                        }
                      }}
                      className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap">
                        {formatDateIN(inv.paymentReceivedDate ?? inv.date)}
                      </td>
                      <td className="py-2.5 px-3 font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                        {formatInvoiceNo(inv.invoiceNo)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-[var(--ink)] truncate max-w-[220px] block">
                          {getCompanyName(inv.companyIndex)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap">
                        {inv.poNumber}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)] whitespace-nowrap">
                        {formatExactINR(inv.basicValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap">
                        {formatExactINR(inv.tds)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                        +{formatExactINR(inv.paymentReceived)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead className="sticky top-0 z-10 [background:var(--th-surface)]">
                <tr className="[background:var(--th-surface)] border-b border-[var(--bd)] text-[var(--th-text)] text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Financial Year</th>
                  <th className="py-2.5 px-3 text-right">Invoices</th>
                  <th className="py-2.5 px-3 text-right">Qty</th>
                  <th className="py-2.5 px-3 text-right">Gross Value</th>
                  <th className="py-2.5 px-3 text-right">Basic Value</th>
                  <th className="py-2.5 px-3 text-right">GST</th>
                  <th className="py-2.5 px-3 text-right">TDS</th>
                  <th className="py-2.5 px-3 text-right">Received</th>
                  <th className="py-2.5 px-3 text-right">Collection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {[...yearly].reverse().map((y) => (
                  <tr
                    key={y.key}
                    onClick={() => onSelectFYAndOpenDashboard(y.key)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectFYAndOpenDashboard(y.key);
                      }
                    }}
                    className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-bold text-[var(--ink)]">{y.fullLabel}</td>
                    <td className="py-2.5 px-3 text-right font-num">{formatNumberIN(y.count)}</td>
                    <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)]">
                      {formatNumberIN(y.qty)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num font-semibold text-[var(--ink)]">
                      {formatINR(y.gross)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)]">
                      {formatINR(y.basic)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)]">
                      {formatINR(y.gst)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-[var(--mut)]">
                      {formatINR(y.tds)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-[var(--ink)]">
                      {formatINR(y.received)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num font-bold text-emerald-700 dark:text-emerald-300">
                      {y.collectionPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <AddPaymentModal
        open={addPaymentOpen}
        invoices={invoices}
        taxRates={taxRates}
        onClose={() => setAddPaymentOpen(false)}
        onRecordPayment={(invoiceId, amount, date) => {
          onRecordPayment?.(invoiceId, amount, date);
          setLedgerTab('receipts');
        }}
        onAddInvoice={(record) => {
          onAddInvoice?.(record);
          setLedgerTab('receipts');
        }}
      />
    </div>
  );
}
