import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ClockAlert,
  FileSpreadsheet,
  IndianRupee,
  MoreHorizontal,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  buildMonthlySeries,
  buildYearlySeries,
  computeDashboardKPIs,
  filterInvoices,
  formatAxisINR,
  formatDateIN,
  formatFYShort,
  formatINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  getGreeting,
  getInvoiceStatus,
  type PeriodAggregate,
} from '../utils/invoiceMetrics.ts';
import { DeskIllustration } from './DeskIllustration.tsx';

export type NavTab =
  | 'dashboard'
  | 'payments'
  | 'received'
  | 'invoices'
  | 'clients'
  | 'companies'
  | 'settings'
  | 'users';

interface DashboardViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  ownerName?: string;
  onNavigate: (tab: NavTab) => void;
  onSelectInvoice: (invoice: InvoiceRecord) => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type OverviewStatusFilter = 'All' | 'Due' | 'Unpaid' | 'Paid';

function buildSmoothCurve(points: Array<{ x: number; y: number }>): string {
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

const STOCK_BAR_PALETTE = [
  { from: '#c4b5fd', to: '#ede9fe', border: 'rgba(139, 92, 246, 0.35)' },
  { from: '#67e8f9', to: '#e0f2fe', border: 'rgba(6, 182, 212, 0.35)' },
  { from: '#93c5fd', to: '#dbeafe', border: 'rgba(59, 130, 246, 0.35)' },
  { from: '#fde047', to: '#fef9c3', border: 'rgba(234, 179, 8, 0.4)' },
  { from: '#fdba74', to: '#ffedd5', border: 'rgba(249, 115, 22, 0.38)' },
  { from: '#f9a8d4', to: '#fce7f3', border: 'rgba(236, 72, 153, 0.35)' },
  { from: '#6ee7b7', to: '#d1fae5', border: 'rgba(16, 185, 129, 0.38)' },
];

function RevenueChartCard({
  series,
  mode,
  onModeChange,
  totalGross,
  selectedFY,
  onOpenAnalytics,
}: {
  series: PeriodAggregate[];
  mode: 'monthly' | 'yearly';
  onModeChange: (next: 'monthly' | 'yearly') => void;
  totalGross: number;
  selectedFY: string;
  onOpenAnalytics: () => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const visible = useMemo(() => series.slice(-7), [series]);

  const hoveredIndex = useMemo(
    () => (hoveredKey ? visible.findIndex((s) => s.key === hoveredKey) : -1),
    [hoveredKey, visible],
  );
  const hovered = hoveredIndex >= 0 ? visible[hoveredIndex] : null;

  const count = Math.max(1, visible.length);
  const width = count * 100;
  const height = 160;
  const topPad = 18;
  const bottomY = height - 4;
  const plotHeight = bottomY - topPad;
  const baseBottomPct = ((height - bottomY) / height) * 100;

  const rawMax = Math.max(1, ...visible.map((s) => Math.max(s.gross, s.received)));
  const stepRaw = rawMax / 3;
  const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / mag;
  const niceNorm =
    norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 4 ? 4 : norm <= 5 ? 5 : norm <= 8 ? 8 : 10;
  const niceStep = niceNorm * mag;
  const niceMax = niceStep * 3;
  const yTicks = [niceMax, niceStep * 2, niceStep, 0];

  const getX = (i: number) => (i + 0.5) * 100;
  const getXPercent = (i: number) => ((i + 0.5) / count) * 100;
  const getY = (val: number) =>
    bottomY - Math.max(0, Math.min(1, val / niceMax)) * plotHeight;
  const getTopPercent = (val: number) => (getY(val) / height) * 100;

  const receivedPoints = visible.map((s, i) => ({ x: getX(i), y: getY(s.received) }));
  const receivedLine = buildSmoothCurve(receivedPoints);

  let arrowDeg = 0;
  if (visible.length >= 2) {
    const lastIdx = visible.length - 1;
    const dxPx = ((getXPercent(lastIdx) - getXPercent(lastIdx - 1)) / 100) * 640;
    const dyPx =
      ((getTopPercent(visible[lastIdx].received) -
        getTopPercent(visible[lastIdx - 1].received)) /
        100) *
      height;
    arrowDeg = (Math.atan2(dyPx, dxPx) * 180) / Math.PI;
  }

  const tooltipSideClass =
    hoveredIndex >= Math.ceil(visible.length / 2) ? 'left-1.5' : 'right-1.5';

  return (
    <section
      aria-label="Total revenue stock chart"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xs min-w-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[var(--ink2)]">
            <span>Total Revenue</span>
            <span className="text-[var(--mut)] font-medium text-[12px]">
              · {hovered ? hovered.fullLabel : formatFYShort(selectedFY)}
            </span>
          </div>
          <div className="mt-1 flex items-baseline gap-3 flex-wrap">
            <span className="text-[26px] sm:text-[28px] font-bold font-num tracking-tight text-[var(--ink)] leading-none">
              {formatINR(hovered ? hovered.gross : totalGross)}
            </span>
            <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--mut)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-gradient-to-b from-[#67e8f9] to-[#93c5fd] border border-cyan-400/50" />
                Gross
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 rounded-full bg-[#14b8a6]" />
                Collected Trend
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-full p-0.5 text-[10.5px] font-semibold">
            {(['monthly', 'yearly'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  onModeChange(m);
                  setHoveredKey(null);
                }}
                className={`px-2.5 py-1 rounded-full capitalize transition-colors cursor-pointer ${
                  mode === m
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenAnalytics}
            aria-label="Open full Analytics"
            className="w-8 h-8 rounded-full bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] grid place-items-center text-[var(--ink)] transition-colors cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Stock-Market Bars + Teal Trend Arrow Chart */}
      <div
        className="flex gap-3 h-[196px]"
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
          {/* Plot Surface */}
          <div className="relative flex-1 min-h-0">
            {/* Dashed Gridlines + Trend Curve */}
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {yTicks.map((tick, idx) => (
                <line
                  key={idx}
                  x1={0}
                  y1={getY(tick)}
                  x2={width}
                  y2={getY(tick)}
                  stroke="var(--ge)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </svg>

            {/* Stock Market Pastel Bars */}
            <div
              style={{
                gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
              }}
              className="absolute inset-0 grid pointer-events-none"
            >
              {visible.map((item, i) => {
                const pal = STOCK_BAR_PALETTE[i % STOCK_BAR_PALETTE.length];
                const isAct = i === hoveredIndex;
                const barHeightPct = Math.max(
                  2,
                  ((bottomY - getY(item.gross)) / height) * 100,
                );
                return (
                  <div key={item.key} className="relative h-full flex justify-center">
                    <div
                      style={{
                        bottom: `${baseBottomPct}%`,
                        height: `${barHeightPct}%`,
                        background: `linear-gradient(180deg, ${pal.from} 0%, ${pal.to} 100%)`,
                        borderColor: pal.border,
                      }}
                      className={`absolute w-7 sm:w-9 rounded-t-lg border border-b-0 transition-all ${
                        isAct
                          ? 'brightness-95 shadow-sm scale-x-105'
                          : hoveredIndex >= 0
                            ? 'opacity-75'
                            : 'opacity-95'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {/* Teal Stock Trend Line Overlaid cleanly */}
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              {receivedLine && (
                <>
                  <path
                    d={receivedLine}
                    fill="none"
                    stroke="var(--panel)"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                    vectorEffect="non-scaling-stroke"
                  />
                  <path
                    d={receivedLine}
                    fill="none"
                    stroke="#14b8a6"
                    strokeWidth="3"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
            </svg>

            {/* Trend Circular Nodes + End Arrowhead */}
            {visible.map((item, i) => {
              const isAct = i === hoveredIndex;
              const isLast = i === visible.length - 1;
              const leftPct = getXPercent(i);
              const topPct = getTopPercent(item.received);

              if (isLast && visible.length >= 2) {
                return (
                  <div
                    key={item.key}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      transform: `translate(-35%, -50%) rotate(${arrowDeg}deg)`,
                    }}
                    className="pointer-events-none absolute z-10 text-[#0d9488] dark:text-[#2dd4bf] drop-shadow-xs"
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
                  style={{
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                  }}
                  className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#14b8a6] border-2 border-[var(--panel)] transition-transform z-10 ${
                    isAct ? 'w-3.5 h-3.5 scale-110' : 'w-2 h-2'
                  }`}
                />
              );
            })}

            {/* Smart hover-only tooltip */}
            {hovered && (
              <div
                className={`pointer-events-none absolute ${tooltipSideClass} top-0.5 z-20 rounded-xl bg-[var(--panel)]/95 backdrop-blur-xs border border-[var(--bd)] shadow-md px-3 py-2 text-[10.5px] min-w-[162px]`}
              >
                <div className="font-bold text-[var(--ink)] flex items-center justify-between gap-2 mb-1">
                  <span>{hovered.fullLabel}</span>
                  <span className="font-num text-emerald-700 dark:text-emerald-300">
                    {hovered.collectionPct}%
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[var(--mut)]">
                  <span>Gross (Bar)</span>
                  <span className="font-num font-bold text-[var(--ink)]">
                    {formatINR(hovered.gross)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 text-[var(--mut)] mt-0.5">
                  <span>Collected</span>
                  <span className="font-num font-bold text-teal-600 dark:text-teal-300">
                    {formatINR(hovered.received)}
                  </span>
                </div>
              </div>
            )}

            {/* Aligned column hit zones */}
            <div
              style={{
                gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
              }}
              className="absolute inset-0 grid"
            >
              {visible.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onFocus={() => setHoveredKey(item.key)}
                  onClick={() =>
                    setHoveredKey((prev) => (prev === item.key ? null : item.key))
                  }
                  aria-label={`${item.fullLabel}: Gross ${formatINR(item.gross)}, Collected ${formatINR(item.received)}`}
                  className="h-full w-full bg-transparent cursor-pointer"
                />
              ))}
            </div>
          </div>

          {/* Aligned Period Labels */}
          <div
            style={{
              gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
            }}
            className="grid pt-1.5 h-6 items-center"
          >
            {visible.map((item, idx) => {
              const isAct = idx === hoveredIndex;
              return (
                <button
                  key={item.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onClick={() =>
                    setHoveredKey((prev) => (prev === item.key ? null : item.key))
                  }
                  className={`text-center text-[10.5px] font-semibold transition-colors cursor-pointer ${
                    isAct
                      ? 'text-[var(--ink)] font-bold'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function CollectionGaugeCard({
  collectionPct,
  totalReceived,
  onOpenAnalytics,
}: {
  collectionPct: number;
  totalReceived: number;
  onOpenAnalytics: () => void;
}) {
  const ticks = 15;
  const cx = 110;
  const cy = 104;
  const rInner = 56;
  const rOuter = 74;
  const filledTicks = Math.round((collectionPct / 100) * ticks);
  const needleAngle = Math.PI - (Math.max(0, Math.min(100, collectionPct)) / 100) * Math.PI;
  const needleTipX = cx + 44 * Math.cos(needleAngle);
  const needleTipY = cy - 44 * Math.sin(needleAngle);

  const scaleLabels = [
    { val: 0, x: 18, y: 108 },
    { val: 25, x: 28, y: 58 },
    { val: 35, x: 58, y: 28 },
    { val: 50, x: 110, y: 18 },
    { val: 65, x: 162, y: 28 },
    { val: 85, x: 192, y: 58 },
    { val: 100, x: 202, y: 108 },
  ];

  return (
    <section
      aria-label="Collection rate gauge"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-2 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold text-[var(--ink)]">
          Collection Rate
        </h2>
        <button
          type="button"
          onClick={onOpenAnalytics}
          aria-label="Inspect collection analytics"
          className="p-1 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-[26px] font-bold font-num text-[var(--ink)] leading-none">
          {Math.round(collectionPct)}%
        </span>
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          {formatINR(totalReceived)} settled
        </span>
      </div>

      <div className="mx-auto w-full max-w-[230px]">
        <svg viewBox="0 0 220 122" className="w-full h-auto" aria-hidden="true">
          {scaleLabels.map((lbl) => (
            <text
              key={lbl.val}
              x={lbl.x}
              y={lbl.y}
              textAnchor="middle"
              fontSize="8.5"
              fill="var(--mut)"
              className="font-num font-semibold"
            >
              {lbl.val}
            </text>
          ))}

          {Array.from({ length: ticks }).map((_, i) => {
            const theta = Math.PI - (i / (ticks - 1)) * Math.PI;
            const x1 = cx + rInner * Math.cos(theta);
            const y1 = cy - rInner * Math.sin(theta);
            const x2 = cx + rOuter * Math.cos(theta);
            const y2 = cy - rOuter * Math.sin(theta);
            const active = i < filledTicks;
            return (
              <line
                key={i}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={active ? 'var(--b1)' : 'var(--g1)'}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
            );
          })}

          <line
            x1={cx}
            y1={cy}
            x2={needleTipX}
            y2={needleTipY}
            stroke="var(--ink)"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r="5.5" fill="var(--ink)" />
        </svg>
      </div>
    </section>
  );
}

export function DashboardView({
  invoices,
  selectedFY,
  searchQuery,
  ownerName = 'Rashmi',
  onNavigate,
  onSelectInvoice,
}: DashboardViewProps) {
  const [revenueMode, setRevenueMode] = useState<'monthly' | 'yearly'>('monthly');
  const [overviewStatus, setOverviewStatus] = useState<OverviewStatusFilter>('All');

  const kpis = useMemo(
    () => computeDashboardKPIs(invoices, selectedFY),
    [invoices, selectedFY],
  );

  const monthlySeries = useMemo(
    () => buildMonthlySeries(invoices, selectedFY),
    [invoices, selectedFY],
  );

  const yearlySeries = useMemo(() => buildYearlySeries(invoices), [invoices]);

  const taxTotals = useMemo(() => {
    let gst = 0;
    let tds = 0;
    for (const inv of filterInvoices(invoices, { fy: selectedFY })) {
      gst += (inv.cgst ?? 0) + (inv.sgst ?? 0);
      tds += inv.tds ?? 0;
    }
    return { gst, tds };
  }, [invoices, selectedFY]);

  const latestPeriod =
    [...monthlySeries].reverse().find((m) => m.gross > 0) ??
    monthlySeries[monthlySeries.length - 1];

  const overviewRows = useMemo(() => {
    const filtered = filterInvoices(invoices, {
      fy: selectedFY,
      query: searchQuery,
      status: overviewStatus,
    });
    return filtered.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  }, [invoices, selectedFY, searchQuery, overviewStatus]);

  const greeting = getGreeting();

  const kpiCards: Array<{
    label: string;
    value: string;
    delta: string;
    positive: boolean;
    icon: typeof IndianRupee;
    iconClass: string;
    onClick: () => void;
  }> = [
    {
      label: 'Gross Billed',
      value: formatINR(kpis.totalGross),
      delta:
        kpis.grossMoM !== null
          ? `${kpis.grossMoM >= 0 ? '▲ +' : '▼ '}${kpis.grossMoM}% vs prev mo`
          : formatFYShort(selectedFY),
      positive: kpis.grossMoM === null || kpis.grossMoM >= 0,
      icon: IndianRupee,
      iconClass: 'bg-[#ffedd5] text-[#ea580c] dark:bg-orange-500/20 dark:text-orange-300',
      onClick: () => onNavigate('received'),
    },
    {
      label: 'Total Collected',
      value: formatINR(kpis.totalReceived),
      delta: `▲ ${kpis.collectionPct}% settled`,
      positive: true,
      icon: ShieldCheck,
      iconClass: 'bg-[#dbeafe] text-[#2563eb] dark:bg-blue-500/20 dark:text-blue-300',
      onClick: () => onNavigate('payments'),
    },
    {
      label: 'Invoices Raised',
      value: formatNumberIN(kpis.invoiceCount),
      delta:
        kpis.countMoM !== null
          ? `${kpis.countMoM >= 0 ? '▲ +' : '▼ '}${kpis.countMoM}% vs prev mo`
          : `${formatNumberIN(kpis.totalQty)} qty billed`,
      positive: kpis.countMoM === null || kpis.countMoM >= 0,
      icon: FileSpreadsheet,
      iconClass: 'bg-[#dcfce7] text-[#16a34a] dark:bg-emerald-500/20 dark:text-emerald-300',
      onClick: () => onNavigate('invoices'),
    },
    {
      label: 'Pending Due',
      value: formatINR(kpis.totalOutstanding),
      delta: `${kpis.dueCount} overdue · ${kpis.unpaidCount} unpaid`,
      positive: kpis.dueCount === 0,
      icon: kpis.dueCount > 0 ? ClockAlert : Wallet,
      iconClass: 'bg-[#fee2e2] text-[#dc2626] dark:bg-rose-500/20 dark:text-rose-300',
      onClick: () => onNavigate('payments'),
    },
  ];

  return (
    <div className="animate-panel-in flex flex-col gap-5 min-w-0">
      {/* Row 1: Compact Welcome Banner + Cashflow Health Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch min-w-0">
        {/* Left: Compact Executive Welcome Banner */}
        <section
          aria-label="Welcome summary"
          className="xl:col-span-7 hero-banner rounded-xl px-5 py-3.5 text-[#1d2140] flex items-center justify-between gap-4 shadow-2xs"
        >
          <div className="min-w-0">
            <h2 className="text-[19px] sm:text-[21px] font-bold tracking-tight leading-tight text-[#1d2140]">
              {greeting}, {ownerName}!
            </h2>
            <p className="text-[12.5px] text-[#2c3459] mt-1 leading-relaxed max-w-[500px]">
              Tracking{' '}
              <span className="font-bold font-num text-[#1d2140]">
                {formatNumberIN(kpis.invoiceCount)}
              </span>{' '}
              supply invoices across{' '}
              <span className="font-semibold text-[#1d2140]">{kpis.dateRangeLabel}</span>
              {kpis.dueCount > 0 ? (
                <>
                  {' '}
                  with{' '}
                  <span className="font-bold font-num text-[#8f1d2c]">
                    {kpis.dueCount} overdue
                  </span>{' '}
                  requiring follow-up.
                </>
              ) : (
                ' — all receivables settled.'
              )}
            </p>
          </div>
          <DeskIllustration className="w-24 h-16 shrink-0 hidden sm:block" />
        </section>

        {/* Right: Cashflow & Settlement Health Card */}
        <section
          aria-label="Collection health and tax snapshot"
          className="xl:col-span-5 rounded-xl px-5 py-3.5 bg-gradient-to-br from-[var(--navy)] to-[var(--navy-deep)] text-white flex flex-col justify-between gap-2.5 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-white/80">
              <span className="w-2 h-2 rounded-full bg-[#4ade80]" aria-hidden="true" />
              Cashflow Health · {formatFYShort(selectedFY)}
            </span>

            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f2c744] hover:bg-[#eab322] text-[#1d2140] text-[10.5px] font-bold transition-colors cursor-pointer"
            >
              {kpis.dueCount > 0 ? `Settle ${kpis.dueCount} Due` : 'Payments'}
              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div>
              <div className="text-[22px] sm:text-[24px] font-bold font-num tracking-tight text-white leading-none">
                {formatINR(kpis.totalReceived)}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#f2c744]">
                {kpis.collectionPct}% settled · Pending {formatINR(kpis.totalOutstanding)}
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[10.5px] font-num">
              <span className="px-2 py-1 rounded-lg bg-white/10 text-white/90">
                GST {formatINR(taxTotals.gst)}
              </span>
              <span className="px-2 py-1 rounded-lg bg-white/10 text-white/90">
                TDS {formatINR(taxTotals.tds)}
              </span>
            </div>
          </div>

          {/* Collection progress track */}
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
              <div
                style={{ width: `${Math.min(100, Math.max(3, kpis.collectionPct))}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#f2c744] to-[#4ade80] transition-all"
              />
            </div>
            {latestPeriod && (
              <div className="flex items-center justify-between text-[10px] text-white/75 font-num">
                <span>Latest: {latestPeriod.fullLabel}</span>
                <span>{formatINR(latestPeriod.gross)} billed</span>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Row 2: Full-Width 4-Column KPI Stat Strip */}
      <section
        aria-label="Key financial metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 min-w-0"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-[var(--panel)] border border-[var(--bd)] rounded-xl p-4 flex flex-col justify-between gap-2.5 shadow-2xs hover:border-[var(--accent-border)] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg grid place-items-center shrink-0 ${card.iconClass}`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-[12px] font-semibold text-[var(--ink2)] truncate">
                    {card.label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={card.onClick}
                  aria-label={`Open ${card.label} details`}
                  className="p-1 rounded-md hover:bg-[var(--hov)] text-[var(--mut)] cursor-pointer"
                >
                  <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="text-[22px] sm:text-[24px] font-bold font-num tracking-tight text-[var(--ink)] leading-tight">
                {card.value}
              </div>

              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span
                  className={`font-semibold truncate ${
                    card.positive
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {card.delta}
                </span>
                <button
                  type="button"
                  onClick={card.onClick}
                  className="inline-flex items-center gap-0.5 font-semibold text-[var(--mut)] hover:text-[var(--ink)] shrink-0 cursor-pointer"
                >
                  Details
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {/* Row 3: Wide Revenue Trend + Collection Rate Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch min-w-0">
        <div className="xl:col-span-8 grid min-w-0">
          <RevenueChartCard
            series={revenueMode === 'monthly' ? monthlySeries : yearlySeries}
            mode={revenueMode}
            onModeChange={setRevenueMode}
            totalGross={kpis.totalGross}
            selectedFY={selectedFY}
            onOpenAnalytics={() => onNavigate('received')}
          />
        </div>

        <div className="xl:col-span-4 grid min-w-0">
          <CollectionGaugeCard
            collectionPct={kpis.collectionPct}
            totalReceived={kpis.totalReceived}
            onOpenAnalytics={() => onNavigate('received')}
          />
        </div>
      </div>

      {/* Row 5: Invoice Overview Table */}
      <section
        aria-label="Invoice Overview"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-xl p-4 sm:p-5 flex flex-col min-w-0 shadow-2xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
          <div>
            <h3 className="text-[15px] font-bold tracking-tight text-[var(--ink)]">
              Invoice Overview
            </h3>
            <p className="text-[11px] text-[var(--mut)] mt-0.5">
              Recent ledger activity · Click any invoice for GST &amp; payment details
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter recent invoices by status"
              className="inline-flex bg-[var(--in)] p-0.5 rounded-lg border border-[var(--bd)] text-[11px] font-semibold"
            >
              {(['All', 'Due', 'Unpaid', 'Paid'] as OverviewStatusFilter[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setOverviewStatus(st)}
                  aria-pressed={overviewStatus === st}
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    overviewStatus === st
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] text-[11px] font-semibold px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              Open Sale A/C
              <ArrowUpRight className="w-3.5 h-3.5 text-[var(--mut)]" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto -mx-1 px-1">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-[var(--th)] text-[var(--ink2)] text-[10.5px] font-bold uppercase tracking-wider">
                <th className="py-2 px-3 rounded-l-lg">Invoice No</th>
                <th className="py-2 px-3">Company</th>
                <th className="py-2 px-3">PO Number</th>
                <th className="py-2 px-3 text-right">Qty</th>
                <th className="py-2 px-3 text-right">Gross Value</th>
                <th className="py-2 px-3">Date</th>
                <th className="py-2 px-3 rounded-r-lg text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {overviewRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-[var(--mut)] text-[12.5px]"
                  >
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
                overviewRows.map((inv) => {
                  const status = getInvoiceStatus(inv);

                  return (
                    <tr
                      key={inv.id}
                      onClick={() => onSelectInvoice(inv)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectInvoice(inv);
                        }
                      }}
                      tabIndex={0}
                      className="hover:bg-[var(--hov)] cursor-pointer transition-colors focus-visible:bg-[var(--hov)]"
                    >
                      <td className="py-2.5 px-3 font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                        {formatInvoiceNo(inv.invoiceNo)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="truncate max-w-[195px] font-medium text-[var(--ink)] block">
                          {getCompanyName(inv.companyIndex)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--ink2)] font-num text-[11px] whitespace-nowrap">
                        {inv.poNumber}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)]">
                        {formatNumberIN(inv.qty)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                        {formatINR(inv.grossValue)}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--mut)] whitespace-nowrap text-[11.5px]">
                        {formatDateIN(inv.date)}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-md text-[10.5px] font-bold ${
                            status === 'Paid'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : status === 'Due'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
