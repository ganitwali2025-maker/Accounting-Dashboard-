import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { TaxRates } from '../utils/appSettings.ts';
import type { ClientProfile } from '../utils/clientDirectory.ts';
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
  type ReceivedPoGroup,
} from '../utils/invoiceMetrics.ts';
import {
  computePartyGroupSummaries,
  resolvePartyGroupForInvoice,
  type PartyGroupId,
  type PartyGroupSummary,
} from '../utils/partyGroups.ts';
import { AddPaymentModal } from './AddPaymentModal.tsx';
import type { NavTab } from './DashboardView.tsx';

interface PaymentReceivedViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery?: string;
  customClients?: ClientProfile[];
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

type GroupFilter = 'ALL' | PartyGroupId;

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

function ReceivedKpiCard({
  label,
  value,
  sub,
  badge,
  icon: Icon,
  iconTone,
}: {
  label: string;
  value: string;
  sub: string;
  badge: string;
  icon: typeof Wallet;
  iconTone: string;
}) {
  return (
    <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
      <div className="flex items-start gap-3">
        <span
          className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${iconTone}`}
        >
          <Icon className="w-4.5 h-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[11.5px] font-medium text-[var(--mut)] truncate">
            {label}
          </div>
          <div className="mt-0.5 text-[21px] font-bold font-num tracking-tight text-[var(--ink)] leading-tight">
            {value}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-[var(--mut)] truncate">{sub}</span>
        <span className="px-2 py-0.5 rounded-md font-semibold font-num shrink-0 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
          {badge}
        </span>
      </div>
    </div>
  );
}

function ReceiptsOverviewCard({
  series,
  periodMode,
  onPeriodModeChange,
  kpis,
  totalGst,
  totalTds,
  scopeLabel,
  selectedFY,
  onSelectFYAndOpenDashboard,
}: {
  series: PeriodAggregate[];
  periodMode: 'monthly' | 'yearly';
  onPeriodModeChange: (mode: 'monthly' | 'yearly') => void;
  kpis: DashboardKPIs;
  totalGst: number;
  totalTds: number;
  scopeLabel: string;
  selectedFY: string;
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
  const svgHeight = 168;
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
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_215px] gap-5">
        <div className="flex flex-col min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13px] font-semibold text-[var(--ink2)]">
                  Collection Trend ({scopeLabel})
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold font-num">
                  ↗ {kpis.collectionPct}% settled
                </span>
              </div>
              <div className="mt-1 text-[26px] sm:text-[28px] font-bold font-num tracking-tight text-[var(--ink)] leading-none">
                {formatINR(hoveredPeriod ? hoveredPeriod.received : kpis.totalReceived)}
              </div>
              <p className="text-[11px] text-[var(--mut)] mt-1">
                {hoveredPeriod ? hoveredPeriod.fullLabel : scopeLabel} · {formatFYShort(selectedFY)}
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

          <div
            className="mt-4 relative flex gap-2.5 h-[212px]"
            onMouseLeave={() => setHoveredKey(null)}
          >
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
            Receipt Health (A/C)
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

function ReceivedBillWiseCard({
  groupCode,
  rows,
  onSelectInvoice,
}: {
  groupCode: string;
  rows: InvoiceRecord[];
  onSelectInvoice?: (inv: InvoiceRecord) => void;
}) {
  return (
    <section
      aria-label={`${groupCode} payment received bill-wise`}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
    >
      <div className="px-4 py-2.5 bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
          Payment Received · Bill-wise
        </h3>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/60 dark:bg-black/20 shrink-0 font-num">
          {rows.length} {rows.length === 1 ? 'bill' : 'bills'}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        {rows.length === 0 ? (
          <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[145px]">
            <Wallet className="w-6 h-6 text-[var(--mut)]" aria-hidden="true" />
            <div className="text-[12.5px] font-semibold text-[var(--ink)]">
              No payments received yet in {groupCode}
            </div>
            <div className="text-[11px] text-[var(--mut)]">
              Use <strong className="text-[var(--ink)]">+ Add Payment</strong> to log a payment for {groupCode}.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--bd)] max-h-[245px] overflow-y-auto sheet-scroll">
            {rows.map((inv) => {
              const partyName = inv.companyName?.trim() || getCompanyName(inv.companyIndex);
              return (
                <button
                  key={inv.id}
                  type="button"
                  title={`${partyName} · PO ${inv.poNumber}`}
                  onClick={() => onSelectInvoice?.(inv)}
                  className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                      {formatInvoiceNo(inv.invoiceNo)}
                    </div>
                    <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[240px]">
                      {partyName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold font-num text-emerald-700 dark:text-emerald-300">
                      +{formatExactINR(inv.paymentReceived)}
                    </div>
                    <div className="text-[10.5px] font-num text-[var(--mut)]">
                      {formatDateIN(inv.paymentReceivedDate ?? inv.date)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function ReceivedByPoCard({
  groupCode,
  poGroups,
  totalReceived,
  totalBills,
  onSelectPo,
}: {
  groupCode: string;
  poGroups: ReceivedPoGroup[];
  totalReceived: number;
  totalBills: number;
  onSelectPo: (group: ReceivedPoGroup) => void;
}) {
  return (
    <section
      aria-label={`${groupCode} payment received PO-wise`}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
    >
      <div className="px-4 py-2.5 bg-[var(--pastel-blue-bg)] text-[var(--pastel-blue-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
          Payment Received · PO-wise
        </h3>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/60 dark:bg-black/20 shrink-0 font-num">
          {poGroups.length} {poGroups.length === 1 ? 'PO' : 'POs'}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        {poGroups.length === 0 ? (
          <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[145px]">
            <Receipt className="w-6 h-6 text-[var(--mut)]" aria-hidden="true" />
            <div className="text-[12.5px] font-semibold text-[var(--ink)]">
              No PO receipts in {groupCode}
            </div>
            <div className="text-[11px] text-[var(--mut)]">
              Cleared receipts grouped by PO number appear here automatically.
            </div>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--bd)] max-h-[210px] overflow-y-auto sheet-scroll">
              {poGroups.map((group) => (
                <button
                  key={group.poKey}
                  type="button"
                  title={`${group.companyName} · Bills: ${group.invoiceNumbers.join(', ')}`}
                  onClick={() => onSelectPo(group)}
                  className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                      PO {group.poNumber}{' '}
                      <span className="font-normal text-[11px] text-[var(--mut)]">
                        · {group.billCount} {group.billCount === 1 ? 'receipt' : 'receipts'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[240px]">
                      {group.companyName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold font-num text-emerald-700 dark:text-emerald-300">
                      +{formatExactINR(group.totalReceived)}
                    </div>
                    <div className="text-[10.5px] font-num text-[var(--mut)]">
                      {formatDateIN(group.latestReceivedDate)}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2.5 border-t border-[var(--bd)] flex items-center justify-between gap-2 text-[12px]">
              <span className="font-bold text-[var(--ink)]">
                Total{' '}
                <span className="font-normal text-[11px] text-[var(--mut)]">
                  ({poGroups.length} {poGroups.length === 1 ? 'PO' : 'POs'} · {totalBills}{' '}
                  {totalBills === 1 ? 'receipt' : 'receipts'})
                </span>
              </span>
              <span className="font-bold font-num text-emerald-700 dark:text-emerald-300">
                +{formatExactINR(totalReceived)}
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function ReceivedGroupCardBlock({
  summary,
  onSelectInvoice,
  onSelectPo,
  onOpenAddPayment,
}: {
  summary: PartyGroupSummary;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onSelectPo: (groupCode: string, poGroup: ReceivedPoGroup) => void;
  onOpenAddPayment: () => void;
}) {
  const { group, parties } = summary;
  const totalReceivedPoSum = Number(
    summary.receivedPoGroups.reduce((s, p) => s + p.totalReceived, 0).toFixed(2),
  );

  return (
    <section
      aria-label={`${group.code} payment received group`}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col gap-3.5 shadow-xs"
    >
      {/* Group Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[var(--bd)]">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--navy)] text-white text-[11px] font-bold tracking-wide">
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              {group.code}
            </span>
            <h2 className="text-[15.5px] font-bold tracking-tight text-[var(--ink)]">
              {group.title}
            </h2>
            <span className="text-[11px] font-semibold text-[var(--mut)]">
              ({parties.length} {parties.length === 1 ? 'party' : 'parties'})
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {parties.map((party) => (
              <span
                key={party}
                className="px-2 py-0.5 rounded-md bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-medium text-[var(--ink2)]"
              >
                {party}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-[var(--pastel-sage-bg)] border border-emerald-500/20 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--pastel-sage-fg)]">
              Total Received
            </div>
            <div className="text-[12.5px] font-bold font-num text-[var(--pastel-sage-fg)]">
              +{formatExactINR(summary.totalReceived)}
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-[var(--in)] border border-[var(--bd)] text-right">
            <div className="text-[10px] font-medium text-[var(--mut)] uppercase tracking-wider">
              Settled
            </div>
            <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
              {summary.collectionPct}% ({summary.receivedRows.length})
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAddPayment}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Payment</span>
          </button>
        </div>
      </div>

      {/* Twin Cards: Bill-wise & PO-wise Received */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <ReceivedBillWiseCard
          groupCode={group.code}
          rows={summary.receivedRows}
          onSelectInvoice={onSelectInvoice}
        />

        <ReceivedByPoCard
          groupCode={group.code}
          poGroups={summary.receivedPoGroups}
          totalReceived={totalReceivedPoSum}
          totalBills={summary.receivedRows.length}
          onSelectPo={(po) => onSelectPo(group.code, po)}
        />
      </div>
    </section>
  );
}

export function PaymentReceivedView({
  invoices,
  selectedFY,
  searchQuery = '',
  customClients = [],
  taxRates,
  onSelectFYAndOpenDashboard,
  onSelectInvoice,
  onNavigate,
  onRecordPayment,
  onAddInvoice,
}: PaymentReceivedViewProps) {
  const [periodMode, setPeriodMode] = useState<'monthly' | 'yearly'>('yearly');
  const [activeGroup, setActiveGroup] = useState<GroupFilter>('ALL');
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [inspectedPoModal, setInspectedPoModal] = useState<{
    groupCode: string;
    poGroup: ReceivedPoGroup;
  } | null>(null);

  useEffect(() => {
    if (!inspectedPoModal) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setInspectedPoModal(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedPoModal]);

  const scoped = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY, query: searchQuery }),
    [invoices, selectedFY, searchQuery],
  );

  const groupSummaries = useMemo(
    () => computePartyGroupSummaries(scoped, customClients),
    [scoped, customClients],
  );

  const activeScopedInvoices = useMemo(() => {
    if (activeGroup === 'ALL') return scoped;
    return scoped.filter(
      (inv) => resolvePartyGroupForInvoice(inv, customClients) === activeGroup,
    );
  }, [activeGroup, customClients, scoped]);

  const kpis = useMemo(
    () => computeDashboardKPIs(activeScopedInvoices, 'ALL'),
    [activeScopedInvoices],
  );
  const monthly = useMemo(
    () => buildMonthlySeries(activeScopedInvoices, selectedFY),
    [activeScopedInvoices, selectedFY],
  );
  const yearly = useMemo(
    () => buildYearlySeries(activeScopedInvoices),
    [activeScopedInvoices],
  );

  const activeScopeLabel = useMemo(() => {
    if (activeGroup === 'ALL') return 'All Groups';
    return (
      groupSummaries.find((g) => g.group.id === activeGroup)?.group.code ?? 'Group'
    );
  }, [activeGroup, groupSummaries]);

  const breakdownTotals = useMemo(() => {
    let basic = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let tds = 0;
    for (const inv of activeScopedInvoices) {
      basic += inv.basicValue ?? 0;
      cgst += inv.cgst ?? 0;
      sgst += inv.sgst ?? 0;
      igst += inv.igst ?? 0;
      tds += inv.tds ?? 0;
    }
    const gst = cgst + sgst + igst;
    const denom = Math.max(1, basic + gst + kpis.totalOutstanding);
    const pct = (v: number) => Math.round((v / denom) * 100);
    return {
      basic,
      cgst,
      sgst,
      igst,
      tds,
      gst,
      segments: [
        { label: 'Basic Value', pct: pct(basic), color: 'var(--chart-sage)' },
        { label: 'CGST', pct: pct(cgst), color: 'var(--chart-honey)' },
        { label: 'SGST + IGST', pct: pct(sgst + igst), color: 'var(--chart-blue)' },
        { label: 'Pending A/C', pct: pct(kpis.totalOutstanding), color: 'var(--chart-rose)' },
      ],
    };
  }, [activeScopedInvoices, kpis.totalOutstanding]);

  const visibleGroupCards = useMemo(
    () =>
      activeGroup === 'ALL'
        ? groupSummaries
        : groupSummaries.filter((g) => g.group.id === activeGroup),
    [activeGroup, groupSummaries],
  );

  return (
    <div className="animate-panel-in flex flex-col gap-4 pb-2">
      {/* Compact Group Selector Pills + Add Payment Button (no template header banner) */}
      <section
        aria-label="Filter receipts by party group and add payment"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xs"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGroup('ALL')}
            aria-pressed={activeGroup === 'ALL'}
            className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeGroup === 'ALL'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                : 'bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink2)]'
            }`}
          >
            <span>All Groups ({groupSummaries.length})</span>
          </button>

          {groupSummaries.map((g) => {
            const active = activeGroup === g.group.id;
            return (
              <button
                key={g.group.id}
                type="button"
                onClick={() => setActiveGroup(g.group.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                    : 'bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink2)]'
                }`}
              >
                <span>{g.group.code}</span>
                {g.totalReceived > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-num ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                    }`}
                  >
                    {formatINR(g.totalReceived)}
                  </span>
                ) : (
                  <span
                    className={`text-[10px] font-num ${
                      active ? 'text-white/80' : 'text-[var(--mut)]'
                    }`}
                  >
                    · {g.parties.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setAddPaymentOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Payment</span>
        </button>
      </section>

      {/* Top 4 KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <ReceivedKpiCard
          label="Total Payment Received"
          value={formatINR(kpis.totalReceived)}
          sub={formatExactINR(kpis.totalReceived)}
          badge={`${kpis.collectionPct}% settled`}
          icon={Wallet}
          iconTone="bg-[#e3f7f0] text-[#18624b] dark:bg-emerald-500/20 dark:text-emerald-300"
        />
        <ReceivedKpiCard
          label="Settled Receipts"
          value={formatNumberIN(kpis.paidCount)}
          sub={`Out of ${formatNumberIN(kpis.invoiceCount)} bills`}
          badge={`${kpis.dueCount} pending`}
          icon={CheckCircle2}
          iconTone="bg-[#eceefe] text-[#3b3f96] dark:bg-blue-500/20 dark:text-blue-300"
        />
        <ReceivedKpiCard
          label="Gross Billed Value"
          value={formatINR(kpis.totalGross)}
          sub={`Basic ${formatINR(breakdownTotals.basic)}`}
          badge={activeScopeLabel}
          icon={IndianRupee}
          iconTone="bg-[#fef3d3] text-[#7e5911] dark:bg-amber-500/20 dark:text-amber-300"
        />
        <ReceivedKpiCard
          label="Tax & TDS Accounted"
          value={formatINR(breakdownTotals.gst)}
          sub={`TDS ${formatINR(breakdownTotals.tds)}`}
          badge="GST + TDS"
          icon={Receipt}
          iconTone="bg-[#fde9ec] text-[#9b2c3f] dark:bg-rose-500/20 dark:text-rose-300"
        />
      </div>

      {/* Main Balanced Bento Dashboard (zero empty space on right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-8 flex flex-col gap-4 min-w-0">
          <ReceiptsOverviewCard
            series={periodMode === 'monthly' ? monthly : yearly}
            periodMode={periodMode}
            onPeriodModeChange={setPeriodMode}
            kpis={kpis}
            totalGst={breakdownTotals.gst}
            totalTds={breakdownTotals.tds}
            scopeLabel={activeScopeLabel}
            selectedFY={selectedFY}
            onSelectFYAndOpenDashboard={onSelectFYAndOpenDashboard}
          />

          <section
            aria-label="Receipt tax breakdown"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex-1 flex flex-col justify-between gap-3.5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-[14px] font-bold text-[var(--ink)]">
                  Receipt Mix Breakdown
                </h2>
                <p className="text-[11px] text-[var(--mut)]">
                  Basic, GST &amp; pending balance distribution ({activeScopeLabel})
                </p>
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
                <p className="text-[11px] text-[var(--mut)]">{activeScopeLabel}</p>
              </div>
              <button
                type="button"
                onClick={() => setAddPaymentOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[var(--accent-soft)] hover:bg-[var(--accent)] text-[var(--accent-soft-fg)] hover:text-[var(--accent-fg)] border border-[var(--accent-border)] text-[11px] font-bold transition-colors cursor-pointer"
              >
                + Add Payment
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

      {/* Party Group-wise Received Summary Table (matching Pending view structure) */}
      <section
        aria-label="Party group-wise payment received summary"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
      >
        <div className="px-4 py-2.5 bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
          <h2 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
            Party Group-wise Payment Received Summary
          </h2>
          <span className="text-[10.5px] font-bold font-num shrink-0">
            {groupSummaries.length} Groups
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-[var(--bd)] text-[var(--mut)] text-[10.5px] font-bold uppercase tracking-wider bg-[var(--in)]/60">
                <th className="py-2 px-3.5">Party Group</th>
                <th className="py-2 px-3 text-right">Parties</th>
                <th className="py-2 px-3 text-right">Received POs</th>
                <th className="py-2 px-3 text-right">Settled Bills</th>
                <th className="py-2 px-3 text-right">GST + TDS</th>
                <th className="py-2 px-3.5 text-right">Total Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {groupSummaries.map((g) => {
                const selected = activeGroup === g.group.id;
                return (
                  <tr
                    key={g.group.id}
                    onClick={() =>
                      setActiveGroup((prev) =>
                        prev === g.group.id ? 'ALL' : g.group.id,
                      )
                    }
                    className={`cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--ink)] font-semibold'
                        : 'hover:bg-[var(--hov)]'
                    }`}
                  >
                    <td className="py-2 px-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-[var(--in)] border border-[var(--bd)] font-bold text-[10.5px] text-[var(--ink)] min-w-[78px] text-center">
                          {g.group.code}
                        </span>
                        <span className="font-semibold text-[var(--ink)]">
                          {g.group.title}
                        </span>
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-num text-[var(--mut)]">
                      {formatNumberIN(g.parties.length)}
                    </td>
                    <td className="py-2 px-3 text-right font-num font-semibold text-[var(--ink2)]">
                      {formatNumberIN(g.receivedPoGroups.length)}
                    </td>
                    <td className="py-2 px-3 text-right font-num font-semibold text-[var(--ink2)]">
                      {formatNumberIN(g.receivedRows.length)}
                    </td>
                    <td className="py-2 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap">
                      {g.totalGst > 0 ? formatINR(g.totalGst) : '₹0'}
                    </td>
                    <td
                      className={`py-2 px-3.5 text-right font-num font-bold whitespace-nowrap ${
                        g.totalReceived > 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-[var(--mut)]'
                      }`}
                    >
                      {g.totalReceived > 0
                        ? `+${formatExactINR(g.totalReceived)}`
                        : '₹0'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[var(--bd)] bg-[var(--pastel-sage-bg)]/55 text-[12px] font-bold">
                <td className="py-2.5 px-3.5 text-[var(--ink)]" colSpan={2}>
                  TOTAL RECEIVED ACROSS ALL GROUPS
                </td>
                <td className="py-2.5 px-3 text-right font-num text-[var(--ink)]">
                  {formatNumberIN(
                    groupSummaries.reduce((s, g) => s + g.receivedPoGroups.length, 0),
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-num text-[var(--ink)]">
                  {formatNumberIN(
                    groupSummaries.reduce((s, g) => s + g.receivedRows.length, 0),
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)]">
                  {formatINR(
                    groupSummaries.reduce((s, g) => s + g.totalGst, 0),
                  )}
                </td>
                <td className="py-2.5 px-3.5 text-right font-num text-emerald-700 dark:text-emerald-300">
                  {`+${formatExactINR(
                    Number(
                      groupSummaries
                        .reduce((s, g) => s + g.totalReceived, 0)
                        .toFixed(2),
                    ),
                  )}`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* Separate Alag-Alag Group Cards for Every PDF Party Group */}
      <div className="flex flex-col gap-4">
        {visibleGroupCards.map((summary) => (
          <ReceivedGroupCardBlock
            key={summary.group.id}
            summary={summary}
            onSelectInvoice={onSelectInvoice}
            onSelectPo={(groupCode, poGroup) =>
              setInspectedPoModal({ groupCode, poGroup })
            }
            onOpenAddPayment={() => setAddPaymentOpen(true)}
          />
        ))}
      </div>

      {/* Add Payment Modal */}
      <AddPaymentModal
        open={addPaymentOpen}
        invoices={invoices}
        taxRates={taxRates}
        onClose={() => setAddPaymentOpen(false)}
        onRecordPayment={(invoiceId, amount, date) => {
          onRecordPayment?.(invoiceId, amount, date);
        }}
        onAddInvoice={(record) => {
          onAddInvoice?.(record);
        }}
      />

      {/* Centered PO Receipts Modal when clicking a PO row inside any group card */}
      {inspectedPoModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="po-received-bills-title"
            onClick={() => setInspectedPoModal(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 lg:pl-[calc(260px+1rem)] bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[540px] bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-2xl shadow-2xl overflow-hidden animate-panel-in"
            >
              <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] text-[10.5px] font-bold">
                      {inspectedPoModal.groupCode}
                    </span>
                    <span className="text-[11px] font-num text-[var(--mut)]">
                      PO Date: {inspectedPoModal.poGroup.poDateDisplay}
                    </span>
                  </div>
                  <h2
                    id="po-received-bills-title"
                    className="mt-1 text-[16px] font-bold font-num text-[var(--ink)] truncate"
                  >
                    PO {inspectedPoModal.poGroup.poNumber} ·{' '}
                    {inspectedPoModal.poGroup.billCount}{' '}
                    {inspectedPoModal.poGroup.billCount === 1 ? 'receipt' : 'receipts'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedPoModal(null)}
                  aria-label="Close PO receipts breakdown"
                  className="p-1.5 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="divide-y divide-[var(--bd)] max-h-[55vh] overflow-y-auto sheet-scroll rounded-xl border border-[var(--bd)]">
                  {inspectedPoModal.poGroup.invoices.map((inv) => (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => {
                        setInspectedPoModal(null);
                        onSelectInvoice?.(inv);
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-[var(--hov)] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                          {formatInvoiceNo(inv.invoiceNo)}
                        </div>
                        <div className="text-[11px] text-[var(--mut)] truncate">
                          {formatDateIN(inv.paymentReceivedDate ?? inv.date)} ·{' '}
                          {inv.companyName?.trim() || getCompanyName(inv.companyIndex)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[12.5px] font-bold font-num text-emerald-700 dark:text-emerald-300">
                          +{formatExactINR(inv.paymentReceived)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] text-[12px] font-bold">
                  <span>PO Total Received</span>
                  <span className="font-num">
                    +{formatExactINR(inspectedPoModal.poGroup.totalReceived)}
                  </span>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
