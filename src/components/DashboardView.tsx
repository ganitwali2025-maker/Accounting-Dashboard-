import { useId, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  IndianRupee,
  MoreHorizontal,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { ClientProfile } from '../utils/clientDirectory.ts';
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
  getInvoiceStatus,
  getLiveDueDays,
  getOutstandingForInvoice,
  splitPoReference,
  type PeriodAggregate,
} from '../utils/invoiceMetrics.ts';
import {
  computePartyGroupSummaries,
  resolvePartyGroupForInvoice,
  type PartyGroupId,
} from '../utils/partyGroups.ts';
import { PartyGroupSlider, SegmentedPillTabs } from './SegmentedPillTabs.tsx';

export type NavTab =
  | 'dashboard'
  | 'paytrack_dashboard'
  | 'clients'
  | 'companies'
  | 'po_entry'
  | 'invoices'
  | 'bg'
  | 'bg_claim'
  | 'fd'
  | 'fd_claim'
  | 'bg_fd_expiry'
  | 'payments'
  | 'received'
  | 'payment_followup'
  | 'retention_payable'
  | 'retention_receivable'
  | 'retention_release'
  | 'gst_overview'
  | 'gst_liability'
  | 'gst_itc_2b'
  | 'gst_gstr1'
  | 'gst_workflow'
  | 'gst_itc_recon'
  | 'gst_gstr3b'
  | 'gst_reports'
  | 'gst_calendar'
  | 'gst_updates'
  | 'settings'
  | 'users'
  | 'app_access'
  | 'help_support';

interface DashboardViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  customClients?: ClientProfile[];
  ownerName?: string;
  onNavigate: (tab: NavTab) => void;
  onSelectInvoice: (invoice: InvoiceRecord) => void;
  onOpenAddModal?: () => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type OverviewStatusFilter = 'All' | 'Due' | 'Unpaid' | 'Paid';
type GroupFilter = 'ALL' | PartyGroupId;

interface GaugeSubMetric {
  label: string;
  value: string;
  dotColor: string;
  pillText: string;
  pillClass: string;
}

/** Semicircular 18-segment rate gauge card used for Payment Received and Pending Due Rate. */
function RateGaugeCard({
  title,
  ariaLabel,
  navAriaLabel,
  pct,
  centerLabel,
  arcColor,
  leftMetric,
  rightMetric,
  onOpen,
}: {
  title: string;
  ariaLabel: string;
  navAriaLabel: string;
  pct: number;
  centerLabel: string;
  arcColor: string;
  leftMetric: GaugeSubMetric;
  rightMetric: GaugeSubMetric;
  onOpen: () => void;
}) {
  const clampedPct = Math.max(0, Math.min(100, pct));
  const segmentCount = 18;
  const filledSegments = Math.round((clampedPct / 100) * segmentCount);
  const midSegments = Math.min(segmentCount, filledSegments + 2);

  const segments = Array.from({ length: segmentCount }, (_, idx) => {
    const startDeg = -180 + (idx * 180) / segmentCount + 1.5;
    const endDeg = -180 + ((idx + 1) * 180) / segmentCount - 1.5;
    const rad1 = (startDeg * Math.PI) / 180;
    const rad2 = (endDeg * Math.PI) / 180;
    const cx = 110;
    const cy = 104;
    const rOuter = 90;
    const rInner = 64;

    const x1 = cx + rOuter * Math.cos(rad1);
    const y1 = cy + rOuter * Math.sin(rad1);
    const x2 = cx + rOuter * Math.cos(rad2);
    const y2 = cy + rOuter * Math.sin(rad2);
    const x3 = cx + rInner * Math.cos(rad2);
    const y3 = cy + rInner * Math.sin(rad2);
    const x4 = cx + rInner * Math.cos(rad1);
    const y4 = cy + rInner * Math.sin(rad1);

    const fill =
      idx < filledSegments
        ? arcColor
        : idx < midSegments && clampedPct > 0
          ? '#d6cdf7'
          : '#eef1f6';

    return {
      key: idx,
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`,
      fill,
    };
  });

  const subMetrics = [leftMetric, rightMetric];

  return (
    <section
      aria-label={ariaLabel}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 flex flex-col justify-between gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onOpen}
          aria-label={navAriaLabel}
          className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer p-1 rounded-[4px] hover:bg-[var(--hov)] transition-colors"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Segmented Semicircle Gauge */}
      <div className="relative flex flex-col items-center justify-center">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--bd)] shadow-2xs text-[10px] font-bold font-num text-[var(--ink)] mb-0.5">
          <span
            style={{ backgroundColor: arcColor }}
            className="w-1.5 h-1.5 rounded-full"
            aria-hidden="true"
          />
          {clampedPct}%
        </span>

        <div className="relative w-full max-w-[186px]">
          <svg viewBox="0 0 220 116" className="w-full h-auto overflow-visible" aria-hidden="true">
            {segments.map((seg) => (
              <path key={seg.key} d={seg.d} fill={seg.fill} />
            ))}
          </svg>

          <div className="absolute inset-x-0 bottom-1.5 flex flex-col items-center text-center pointer-events-none">
            <span className="text-[21px] font-extrabold font-num tracking-[-0.03em] text-[var(--ink)] leading-none">
              {clampedPct}%
            </span>
            <span className="text-[10.5px] font-medium text-[var(--mut)] mt-0.5">
              {centerLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom 2 Bordered Sub-Cards */}
      <div className="grid grid-cols-2 gap-2">
        {subMetrics.map((m) => (
          <div
            key={m.label}
            className="rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] px-2.5 py-2 flex flex-col gap-1"
          >
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--mut)]">
              <span
                style={{ backgroundColor: m.dotColor }}
                className="w-1.5 h-1.5 rounded-full"
                aria-hidden="true"
              />
              {m.label}
            </span>
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[13px] font-extrabold font-num text-[var(--ink)] truncate">
                {m.value}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold font-num shrink-0 ${m.pillClass}`}
              >
                {m.pillText}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function BillingChartViewCard({
  series,
  mode,
  onModeChange,
  totalGross,
  collectionPct,
  selectedFY,
}: {
  series: PeriodAggregate[];
  mode: 'monthly' | 'yearly';
  onModeChange: (next: 'monthly' | 'yearly') => void;
  totalGross: number;
  collectionPct: number;
  selectedFY: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const visible = useMemo(() => series.slice(-12), [series]);

  const defaultHighlightIndex = useMemo(() => {
    for (let i = visible.length - 1; i >= 0; i -= 1) {
      if (visible[i].gross > 0 || visible[i].received > 0) return i;
    }
    return Math.max(0, visible.length - 1);
  }, [visible]);

  const hoveredIndex = hoveredKey
    ? visible.findIndex((item) => item.key === hoveredKey)
    : -1;
  const activeIndex =
    hoveredIndex >= 0 ? hoveredIndex : defaultHighlightIndex;
  const activeItem = visible[activeIndex] ?? null;
  const hovered = hoveredIndex >= 0 ? visible[hoveredIndex] : null;

  const rawMax = Math.max(
    100_000,
    ...visible.map((item) => Math.max(item.gross, item.received)),
  );
  const stepRaw = rawMax / 4;
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, stepRaw))));
  const norm = stepRaw / mag;
  const niceNorm =
    norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : 10;
  const niceStep = niceNorm * mag;
  const niceMax = Math.max(1, niceStep * 4);
  const yTicks = [niceMax, niceStep * 3, niceStep * 2, niceStep, 0];

  const yForValue = (val: number): number => {
    const ratio = Math.max(0, Math.min(1, val / niceMax));
    return 90 - ratio * 78;
  };

  const count = Math.max(1, visible.length);
  const points = visible.map((item, idx) => {
    const prev = idx > 0 ? visible[idx - 1] : null;
    const delta = prev ? item.gross - prev.gross : 0;
    const trend: 'up' | 'down' | 'flat' =
      !prev || delta === 0 ? 'flat' : delta > 0 ? 'up' : 'down';
    const pctChange =
      prev && prev.gross > 0
        ? Number((((item.gross - prev.gross) / prev.gross) * 100).toFixed(1))
        : null;

    return {
      item,
      idx,
      xPct: ((idx + 0.5) / count) * 100,
      yGross: yForValue(item.gross),
      yReceived: yForValue(item.received),
      trend,
      pctChange,
    };
  });

  const activePoint = points[activeIndex] ?? null;

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) {
      const p = points[0];
      return `M 15 90 L 15 ${p.yGross.toFixed(2)} L 85 ${p.yGross.toFixed(2)} L 85 90 Z`;
    }
    const lineSegs = points
      .map(
        (p, i) =>
          `${i === 0 ? 'M' : 'L'} ${p.xPct.toFixed(2)} ${p.yGross.toFixed(2)}`,
      )
      .join(' ');
    const last = points[points.length - 1];
    const first = points[0];
    return `${lineSegs} L ${last.xPct.toFixed(2)} 90 L ${first.xPct.toFixed(2)} 90 Z`;
  }, [points]);

  const collectedPointsAttr = points
    .map((p) => `${p.xPct.toFixed(2)},${p.yReceived.toFixed(2)}`)
    .join(' ');

  const headerDelta = activePoint?.pctChange;

  return (
    <section
      aria-label="Stock market style billing trend chart"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-2 lg:min-h-0 overflow-hidden relative"
      onMouseLeave={() => setHoveredKey(null)}
    >
      <div className="shrink-0 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h2 className="text-[13.5px] font-bold text-[var(--ink)] tracking-[-0.01em] truncate">
              Sales &amp; Collection Trend
            </h2>
            <span className="px-1.5 py-0.5 rounded-md bg-[#ede9fe] text-[#4c1d95] text-[9.5px] font-bold shrink-0">
              {collectionPct}% Paid
            </span>
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="text-[20px] sm:text-[22px] font-extrabold font-num tracking-[-0.03em] text-[var(--ink)] leading-none">
              {formatINR(totalGross)}
            </span>
            {headerDelta !== null && headerDelta !== undefined ? (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold font-num border ${headerDelta >= 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
              >
                {headerDelta >= 0 ? '▲' : '▼'}{' '}
                {headerDelta >= 0 ? `+${headerDelta}%` : `${headerDelta}%`}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f7d154] text-[#1e183b] text-[10px] font-bold font-num">
                ▲ {collectionPct}%
              </span>
            )}
          </div>
        </div>

        <SegmentedPillTabs<'monthly' | 'yearly'>
          size="xs"
          ariaLabel="Switch chart cadence"
          value={mode}
          onChange={onModeChange}
          options={[
            { id: 'monthly', label: 'Mo' },
            { id: 'yearly', label: 'Yr' },
          ]}
        />
      </div>

      {/* Period & Colorful Stock Legend */}
      <div className="shrink-0 flex items-center justify-between gap-2 text-[10.5px] font-medium text-[var(--mut)]">
        <span className="font-semibold text-[var(--ink2)] truncate">
          {activeItem ? activeItem.fullLabel : formatFYShort(selectedFY)}
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
            <span>▲</span> Up
          </span>
          <span className="inline-flex items-center gap-1 text-rose-600 font-semibold">
            <span>▼</span> Down
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#0ea5e9]" aria-hidden="true" />
            Paid
          </span>
        </div>
      </div>

      {/* Dynamic Smart-Anchored Tooltip */}
      {hovered && activePoint && (
        <div
          className={`pointer-events-none absolute top-[74px] z-30 rounded-[4px] bg-[var(--panel)]/95 backdrop-blur-xs border border-[var(--bd)] shadow-lg px-3 py-2 text-[11px] min-w-[162px] ${activeIndex >= visible.length / 2 ? 'left-4' : 'right-4'
            }`}
        >
          <div className="font-bold text-[var(--ink)] mb-1 flex items-center justify-between gap-2">
            <span>{hovered.fullLabel}</span>
            {activePoint.pctChange !== null && (
              <span
                className={`text-[10px] font-bold font-num ${activePoint.pctChange >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
              >
                {activePoint.pctChange >= 0
                  ? `▲ +${activePoint.pctChange}%`
                  : `▼ ${activePoint.pctChange}%`}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 text-[var(--ink2)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full ${activePoint.trend === 'down' ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
              />
              Billed:
            </span>
            <span className="font-num font-bold text-[var(--ink)]">
              {formatINR(hovered.gross)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[var(--ink2)] mt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0ea5e9]" />
              Collected:
            </span>
            <span className="font-num font-bold text-[#0284c7]">
              {formatINR(hovered.received)}
            </span>
          </div>
          {hovered.outstanding > 0.5 && (
            <div className="flex items-center justify-between gap-3 text-[var(--ink2)] mt-0.5">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#f5c443]" />
                Due:
              </span>
              <span className="font-num font-bold text-[#b45309]">
                {formatINR(hovered.outstanding)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Stock Market Line Plot sized dynamically to Row 2 card height */}
      <div className="flex-1 min-h-[150px] flex items-stretch gap-1.5">
        <div className="relative w-8 mb-5 text-[9.5px] font-num text-[var(--mut)] text-right shrink-0">
          {yTicks.map((tick, idx) => (
            <span
              key={idx}
              style={{ top: `${yForValue(tick)}%` }}
              className="absolute right-0 -translate-y-1/2 leading-none"
            >
              {formatAxisINR(tick)}
            </span>
          ))}
        </div>

        <div className="relative flex-1 flex flex-col min-w-0">
          <div className="relative flex-1 min-h-0">
            {/* Horizontal dashed stock grid lines */}
            {yTicks.map((tick, idx) => (
              <div
                key={idx}
                style={{ top: `${yForValue(tick)}%` }}
                className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[var(--ge)]/80"
              />
            ))}

            {/* Stretched SVG Lines & Gradient Fill only (never stretched text/dots) */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={`${gradId}-area`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.24" />
                  <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.06" />
                </linearGradient>
              </defs>

              {areaPath && (
                <path d={areaPath} fill={`url(#${gradId}-area)`} />
              )}

              {points.length > 1 && (
                <polyline
                  points={collectedPointsAttr}
                  fill="none"
                  stroke="#0ea5e9"
                  strokeOpacity="0.7"
                  strokeWidth="1.75"
                  strokeDasharray="3 3"
                  vectorEffect="non-scaling-stroke"
                />
              )}

              {points.map((p, i) => {
                if (i === 0) return null;
                const prev = points[i - 1];
                const isUp = p.item.gross >= prev.item.gross;
                return (
                  <line
                    key={p.item.key}
                    x1={prev.xPct}
                    y1={prev.yGross}
                    x2={p.xPct}
                    y2={p.yGross}
                    stroke={isUp ? '#10b981' : '#f43f5e'}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}

              {activePoint && (
                <line
                  x1={activePoint.xPct}
                  y1={8}
                  x2={activePoint.xPct}
                  y2={92}
                  stroke="#6366f1"
                  strokeOpacity="0.55"
                  strokeWidth="1.25"
                  strokeDasharray="3 2"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>

            {/* Unstretched Circular Markers & Directional Up/Down Arrows */}
            <div className="pointer-events-none absolute inset-0">
              {points.map((p) => {
                const isActive = p.idx === activeIndex;
                const dotColor =
                  p.trend === 'up'
                    ? 'bg-emerald-500'
                    : p.trend === 'down'
                      ? 'bg-rose-500'
                      : 'bg-[#6366f1]';
                const ringColor =
                  p.trend === 'down'
                    ? 'ring-4 ring-rose-500/20'
                    : 'ring-4 ring-emerald-500/20';

                return (
                  <div
                    key={p.item.key}
                    style={{ left: `${p.xPct}%`, top: `${p.yGross}%` }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center"
                  >
                    {p.trend === 'up' && (
                      <span className="absolute -top-3 text-[8px] leading-none font-black text-emerald-600 select-none">
                        ▲
                      </span>
                    )}
                    <span
                      className={`rounded-full border-2 border-white shadow-xs transition-all ${dotColor} ${isActive ? `w-3 h-3 ${ringColor}` : 'w-2 h-2'
                        }`}
                    />
                    {p.trend === 'down' && (
                      <span className="absolute top-2.5 text-[8px] leading-none font-black text-rose-600 select-none">
                        ▼
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Interactive Invisible Hover Slices Aligned to X Columns */}
            <div
              style={{
                gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
              }}
              className="relative z-20 h-full grid"
            >
              {points.map((p) => (
                <button
                  key={p.item.key}
                  type="button"
                  onMouseEnter={() => setHoveredKey(p.item.key)}
                  onFocus={() => setHoveredKey(p.item.key)}
                  aria-label={`${p.item.fullLabel}: Billed ${formatINR(p.item.gross)}, Collected ${formatINR(p.item.received)}`}
                  className="h-full w-full cursor-crosshair focus:outline-none"
                />
              ))}
            </div>
          </div>

          <div
            style={{
              gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`,
            }}
            className="h-5 grid gap-1 items-center text-center text-[9.5px] font-medium mt-1"
          >
            {visible.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <span
                  key={item.key}
                  className={`truncate ${isActive ? 'font-bold text-[var(--accent)]' : 'text-[var(--mut)]'
                    }`}
                >
                  {item.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function DashboardView({
  invoices,
  selectedFY,
  searchQuery,
  customClients = [],
  onNavigate,
  onSelectInvoice,
}: DashboardViewProps) {
  const [revenueMode, setRevenueMode] = useState<'monthly' | 'yearly'>('monthly');
  const [activeGroup, setActiveGroup] = useState<GroupFilter>('ALL');
  const [overviewStatus, setOverviewStatus] = useState<OverviewStatusFilter>('All');

  const allFyInvoices = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY }),
    [invoices, selectedFY],
  );

  const groupSummaries = useMemo(
    () => computePartyGroupSummaries(allFyInvoices, customClients),
    [allFyInvoices, customClients],
  );

  const groupScopedInvoices = useMemo(() => {
    if (activeGroup === 'ALL') return invoices;
    return invoices.filter(
      (inv) => resolvePartyGroupForInvoice(inv, customClients) === activeGroup,
    );
  }, [activeGroup, customClients, invoices]);

  const kpis = useMemo(
    () => computeDashboardKPIs(groupScopedInvoices, selectedFY),
    [groupScopedInvoices, selectedFY],
  );

  const monthlySeries = useMemo(
    () => buildMonthlySeries(groupScopedInvoices, selectedFY),
    [groupScopedInvoices, selectedFY],
  );

  const yearlySeries = useMemo(
    () => buildYearlySeries(groupScopedInvoices),
    [groupScopedInvoices],
  );

  const fyInvoices = useMemo(
    () => filterInvoices(groupScopedInvoices, { fy: selectedFY }),
    [groupScopedInvoices, selectedFY],
  );

  const openDueBills = useMemo(
    () =>
      fyInvoices.filter(
        (inv) =>
          (inv.isDue || inv.paymentReceived === null) &&
          getOutstandingForInvoice(inv) > 0.5,
      ),
    [fyInvoices],
  );

  const dueStats = useMemo(() => {
    let totalDue = 0;
    let overdue30 = 0;
    let overdueBillCount = 0;

    for (const inv of openDueBills) {
      const amt = getOutstandingForInvoice(inv);
      totalDue += amt;
      if (getLiveDueDays(inv) >= 30) {
        overdue30 += amt;
        overdueBillCount += 1;
      }
    }

    const overduePct =
      totalDue > 0
        ? Number(Math.min(100, (overdue30 / totalDue) * 100).toFixed(1))
        : 0;

    return {
      totalDue,
      overdue30,
      overduePct,
      overdueBillCount,
      openBillCount: openDueBills.length,
    };
  }, [openDueBills]);

  const filteredGroupSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return groupSummaries;
    return groupSummaries.filter(
      (g) =>
        g.group.code.toLowerCase().includes(q) ||
        g.group.title.toLowerCase().includes(q) ||
        g.group.shortDesc.toLowerCase().includes(q) ||
        g.parties.some((p) => p.toLowerCase().includes(q)),
    );
  }, [searchQuery, groupSummaries]);

  const groupTotals = useMemo(() => {
    const parties = filteredGroupSummaries.reduce((s, g) => s + g.parties.length, 0);
    const bills = filteredGroupSummaries.reduce((s, g) => s + g.invoiceCount, 0);
    const gross = filteredGroupSummaries.reduce((s, g) => s + g.totalGross, 0);
    const received = filteredGroupSummaries.reduce((s, g) => s + g.totalReceived, 0);
    const pending30Plus = filteredGroupSummaries.reduce(
      (s, g) => s + g.totalPending30PlusDue,
      0,
    );
    const totalPct = gross > 0 ? Math.round((received / gross) * 100) : 0;
    return { parties, bills, gross, received, pending30Plus, totalPct };
  }, [filteredGroupSummaries]);

  const overviewRows = useMemo(() => {
    const filtered = filterInvoices(groupScopedInvoices, {
      fy: selectedFY,
      query: searchQuery,
      status: overviewStatus,
    });
    return filtered.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
  }, [groupScopedInvoices, selectedFY, searchQuery, overviewStatus]);

  const activeScopeLabel = useMemo(() => {
    if (activeGroup === 'ALL') return 'All Groups';
    return (
      groupSummaries.find((g) => g.group.id === activeGroup)?.group.code ?? 'Group'
    );
  }, [activeGroup, groupSummaries]);

  const showingGroups = activeGroup === 'ALL';

  const dueCount = useMemo(
    () => fyInvoices.filter((inv) => getInvoiceStatus(inv) === 'Due').length,
    [fyInvoices],
  );

  const miniCards: Array<{
    label: string;
    value: string;
    note: string;
    noteTone: string;
    icon: typeof IndianRupee;
    onClick: () => void;
  }> = [
      {
        label: 'Gross Billed',
        value: formatINR(kpis.totalGross),
        note: `${formatFYShort(selectedFY)} Total`,
        noteTone: 'text-emerald-600',
        icon: IndianRupee,
        onClick: () => onNavigate('invoices'),
      },
      {
        label: 'Total Collected',
        value: formatINR(kpis.totalReceived),
        note: `${kpis.collectionPct}% Settled`,
        noteTone: 'text-emerald-600',
        icon: CheckCircle2,
        onClick: () => onNavigate('received'),
      },
      {
        label: 'Pending Due',
        value: formatINR(kpis.totalOutstanding),
        note: dueCount > 0 ? `${dueCount} Open Bills` : 'All Settled',
        noteTone: dueCount > 0 ? 'text-rose-600' : 'text-emerald-600',
        icon: Clock,
        onClick: () => onNavigate('payments'),
      },
      {
        label: 'Invoices Raised',
        value: formatNumberIN(kpis.invoiceCount),
        note: 'Sale A/C Ledger',
        noteTone: 'text-[var(--mut)]',
        icon: CreditCard,
        onClick: () => onNavigate('invoices'),
      },
    ];

  return (
    <div className="animate-panel-in flex flex-col gap-3 lg:flex-1 lg:min-h-0 lg:overflow-hidden min-w-0">
      {/* Row 0: Slim Horizontal Party Group Pill Slider */}
      <div className="shrink-0 flex items-center justify-between gap-2.5 min-w-0">
        <PartyGroupSlider
          value={activeGroup}
          onChange={setActiveGroup}
          groupSummaries={groupSummaries}
          metricKind="due"
        />
      </div>

      {/* Row 1: 2x2 Mini KPI Cards (Left) + Total Billing Overview (Center) + Collection Rate Gauge (Right) */}
      <div className="shrink-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch min-w-0">
        {/* Left 4 cols: 2x2 Crisp White KPI Cards */}
        <section
          aria-label="Key financial metrics"
          className="xl:col-span-4 grid grid-cols-2 gap-3 min-w-0"
        >
          {miniCards.map((card) => {
            const CardIcon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={card.onClick}
                className="group bg-[var(--panel)] border border-[var(--bd)] hover:border-[var(--accent-border)] rounded-[4px] p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <span className="text-[11.5px] font-semibold text-[var(--mut)] leading-snug">
                    {card.label}
                  </span>
                  <span className="w-7 h-7 rounded-[4px] bg-[var(--surf)] border border-[var(--bd)] text-[var(--ink2)] grid place-items-center shrink-0 group-hover:text-[var(--accent)] transition-colors">
                    <CardIcon className="w-3.5 h-3.5" strokeWidth={1.85} aria-hidden="true" />
                  </span>
                </div>

                <div className="text-[19px] sm:text-[21px] font-extrabold font-num tracking-[-0.025em] text-[var(--ink)] leading-tight truncate">
                  {card.value}
                </div>

                <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-semibold min-w-0">
                  <span className={`truncate ${card.noteTone}`}>{card.note}</span>
                  <span className="inline-flex items-center gap-0.5 text-[var(--mut)] group-hover:text-[var(--ink)] shrink-0">
                    Details
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Center 4 cols: Payment Received Rate Semicircle Gauge */}
        <div className="xl:col-span-4 grid min-w-0">
          <RateGaugeCard
            title="Payment Received"
            ariaLabel="Payment received rate gauge"
            navAriaLabel="Open payment received ledger"
            pct={kpis.collectionPct}
            centerLabel={kpis.totalGross > 0 ? 'Gross Collected' : 'No Billing'}
            arcColor="#361888"
            leftMetric={{
              label: 'Billed Gross',
              value: formatINR(kpis.totalGross),
              dotColor: 'var(--accent)',
              pillText: `${kpis.collectionPct}% ↗`,
              pillClass: 'bg-[#eae5fb] text-[#2c1372]',
            }}
            rightMetric={{
              label: 'Received',
              value: formatINR(kpis.totalReceived),
              dotColor: '#10b981',
              pillText: `${kpis.paidCount} ${kpis.paidCount === 1 ? 'Bill' : 'Bills'}`,
              pillClass:
                kpis.paidCount > 0
                  ? 'bg-[#dcfce7] text-[#15803d]'
                  : 'bg-[var(--surf)] text-[var(--mut)]',
            }}
            onOpen={() => onNavigate('received')}
          />
        </div>

        {/* Right 4 cols: Pending Due Rate Semicircle Gauge */}
        <div className="xl:col-span-4 grid min-w-0">
          <RateGaugeCard
            title="Pending Due Rate"
            ariaLabel="Pending due rate gauge"
            navAriaLabel="Open pending receivables"
            pct={dueStats.overduePct}
            centerLabel={dueStats.totalDue > 0 ? '30+ Days Due' : 'All Settled'}
            arcColor="#f5c443"
            leftMetric={{
              label: 'Total Due',
              value: formatINR(dueStats.totalDue),
              dotColor: 'var(--accent)',
              pillText: `${dueStats.openBillCount} ${dueStats.openBillCount === 1 ? 'Bill' : 'Bills'}`,
              pillClass: 'bg-[#f7d154] text-[#1e183b]',
            }}
            rightMetric={{
              label: '30+ Days',
              value: formatINR(dueStats.overdue30),
              dotColor: '#f97316',
              pillText: dueStats.overdueBillCount > 0 ? 'Due' : 'Clear',
              pillClass:
                dueStats.overdueBillCount > 0
                  ? 'bg-[#ffedd5] text-[#c2410c]'
                  : 'bg-[#dcfce7] text-[#15803d]',
            }}
            onOpen={() => onNavigate('payments')}
          />
        </div>
      </div>

      {/* Row 2: Party Group / Invoice Ledger Table (Left 8 cols) + Cashflow Head Overview (Right 4 cols) */}
      <div className="lg:flex-1 lg:min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch min-w-0">
        <section
          aria-label="Party group and recent invoice ledger"
          className="xl:col-span-8 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col gap-3 lg:min-h-0 overflow-hidden min-w-0"
        >
          {/* Card Header + Group Drilldown Filter */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
              <div className="min-w-0">
                <h2 className="text-[14.5px] font-bold text-[var(--ink)] tracking-[-0.01em]">
                  {showingGroups
                    ? 'Sundry Debtors — Group Summary'
                    : `${activeScopeLabel} — Invoice Register`}
                </h2>
                {!showingGroups && (
                  <p className="text-[11px] text-[var(--mut)] mt-0.5">
                    {formatFYShort(selectedFY)}
                  </p>
                )}
              </div>

              {!showingGroups && (
                <button
                  type="button"
                  onClick={() => setActiveGroup('ALL')}
                  className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-soft-fg)] text-[11px] font-bold cursor-pointer"
                >
                  ← All Groups
                </button>
              )}
            </div>

            {!showingGroups && (
              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <select
                  value={overviewStatus}
                  onChange={(e) => setOverviewStatus(e.target.value as OverviewStatusFilter)}
                  aria-label="Filter ledger by status"
                  className="px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer outline-none"
                >
                  <option value="All">All Status</option>
                  <option value="Due">Due</option>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto sheet-scroll">
            {showingGroups ? (
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[var(--th-surface)] text-[var(--th-text)] text-[11px] font-semibold">
                    <th className="py-2 px-3.5 rounded-l-[4px]">Party Group</th>
                    <th className="py-2 px-2.5 text-right">Parties</th>
                    <th className="py-2 px-2.5 text-right">Bills</th>
                    <th className="py-2 px-2.5 text-right">Billed</th>
                    <th className="py-2 px-2.5 text-right">Collected</th>
                    <th className="py-2 px-2.5 text-right">30+ Days Due</th>
                    <th className="py-2 px-2.5 text-right">Settled %</th>
                    <th className="py-2 px-3 text-center rounded-r-[4px]">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)]/70 text-[12px]">
                  {filteredGroupSummaries.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-[var(--mut)] text-[12.5px]"
                      >
                        No party groups match the search query.
                      </td>
                    </tr>
                  ) : (
                    filteredGroupSummaries.map((g) => {
                      const statusLabel =
                        g.invoiceCount === 0
                          ? 'Idle'
                          : g.totalPending30PlusDue > 0
                            ? 'Due'
                            : g.collectionPct >= 90
                              ? 'Paid'
                              : 'Partial';
                      const statusBadge =
                        statusLabel === 'Paid'
                          ? 'bg-[#e0f2fe] text-[#0284c7]'
                          : statusLabel === 'Due'
                            ? 'bg-[#ffe4e6] text-[#be123c]'
                            : statusLabel === 'Partial'
                              ? 'bg-[#fef3c7] text-[#b45309]'
                              : 'bg-[var(--surf)] text-[var(--mut)]';

                      return (
                        <tr
                          key={g.group.id}
                          onClick={() => setActiveGroup(g.group.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveGroup(g.group.id);
                            }
                          }}
                          tabIndex={0}
                          className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3.5 whitespace-nowrap">
                            <span className="inline-flex items-center gap-2.5">
                              <span className="font-bold text-[11.5px] text-[var(--ink)] min-w-[78px]">
                                {g.group.code}
                              </span>
                              <span className="font-medium text-[var(--ink2)]">
                                {g.group.title}
                              </span>
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num text-[var(--mut)] whitespace-nowrap">
                            {formatNumberIN(g.parties.length)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[var(--ink2)] whitespace-nowrap">
                            {formatNumberIN(g.invoiceCount)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                            {formatINR(g.totalGross)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num text-[var(--ink2)] whitespace-nowrap">
                            {formatINR(g.totalReceived)}
                          </td>
                          <td
                            className={`py-2.5 px-2.5 text-right font-num font-semibold whitespace-nowrap ${g.totalPending30PlusDue > 0
                              ? 'text-rose-600'
                              : 'text-[var(--mut)]'
                              }`}
                          >
                            {formatINR(g.totalPending30PlusDue)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[var(--ink2)] whitespace-nowrap">
                            {g.invoiceCount === 0 ? '0%' : `${g.collectionPct}%`}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center min-w-[60px] px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${statusBadge}`}
                            >
                              {statusLabel}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--bd)] bg-[var(--surf)]/75 text-[11.5px] font-bold text-[var(--ink)]">
                    <td className="py-2 px-3.5">
                      TOTAL ACROSS ALL GROUPS
                    </td>
                    <td className="py-2 px-2.5 text-right font-num">
                      {formatNumberIN(groupTotals.parties)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-num">
                      {formatNumberIN(groupTotals.bills)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-num">
                      {formatINR(groupTotals.gross)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-num">
                      {formatINR(groupTotals.received)}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-right font-num ${groupTotals.pending30Plus > 0
                        ? 'text-rose-600'
                        : 'text-[var(--mut)]'
                        }`}
                    >
                      {formatINR(groupTotals.pending30Plus)}
                    </td>
                    <td className="py-2 px-2.5 text-right font-num">
                      {groupTotals.totalPct}%
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            ) : (
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[var(--th-surface)] text-[var(--th-text)] text-[11px] font-semibold">
                    <th className="py-2 px-3.5 rounded-l-[4px]">Company Name</th>
                    <th className="py-2 px-2.5">Invoice No</th>
                    <th className="py-2 px-2.5">Date</th>
                    <th className="py-2 px-2.5 text-right">Billed</th>
                    <th className="py-2 px-2.5 text-right">Collected</th>
                    <th className="py-2 px-2.5 text-right">Settled %</th>
                    <th className="py-2 px-2.5 text-center">Status</th>
                    <th className="py-2 px-3 text-right rounded-r-[4px]">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)]/70 text-[12px]">
                  {overviewRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-[var(--mut)] text-[12.5px]"
                      >
                        No invoices match the current filter.
                      </td>
                    </tr>
                  ) : (
                    overviewRows.map((inv) => {
                      const status = getInvoiceStatus(inv);
                      const companyName =
                        inv.companyName?.trim() || getCompanyName(inv.companyIndex);
                      const po = splitPoReference(inv.poNumber, inv.poDate);
                      const collected = inv.paymentReceived ?? 0;
                      const pct =
                        inv.paymentDue > 0
                          ? Math.min(100, Math.round((collected / inv.paymentDue) * 100))
                          : status === 'Paid'
                            ? 100
                            : 0;

                      return (
                        <tr
                          key={inv.id}
                          title={`PO ${po.poNumber || '—'}`}
                          onClick={() => onSelectInvoice(inv)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectInvoice(inv);
                            }
                          }}
                          tabIndex={0}
                          className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 px-3.5 font-semibold text-[var(--ink)] whitespace-nowrap">
                            <span className="truncate block max-w-[180px]">
                              {companyName}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 font-num font-semibold text-[var(--ink2)] whitespace-nowrap">
                            {formatInvoiceNo(inv.invoiceNo)}
                          </td>
                          <td className="py-2.5 px-2.5 text-[var(--mut)] whitespace-nowrap">
                            {formatDateIN(inv.date)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                            {formatINR(inv.grossValue)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num text-[var(--ink2)] whitespace-nowrap">
                            {formatINR(collected)}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[var(--ink2)] whitespace-nowrap">
                            {pct}%
                          </td>
                          <td className="py-2.5 px-2.5 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center justify-center min-w-[62px] px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${status === 'Paid'
                                ? 'bg-[#e0f2fe] text-[#0284c7]'
                                : status === 'Due'
                                  ? 'bg-[#ffe4e6] text-[#be123c]'
                                  : 'bg-[#fef3c7] text-[#b45309]'
                                }`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap text-[var(--mut)]">
                            <MoreHorizontal className="w-4 h-4 inline-block" aria-hidden="true" />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Bottom Right 4 cols: Chart View */}
        <div className="xl:col-span-4 grid min-w-0 lg:min-h-0">
          <BillingChartViewCard
            series={revenueMode === 'monthly' ? monthlySeries : yearlySeries}
            mode={revenueMode}
            onModeChange={setRevenueMode}
            totalGross={kpis.totalGross}
            collectionPct={kpis.collectionPct}
            selectedFY={selectedFY}
          />
        </div>
      </div>
    </div>
  );
}
