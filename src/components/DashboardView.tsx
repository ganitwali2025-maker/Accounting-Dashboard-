import { useMemo, useState } from 'react';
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
  | 'settings'
  | 'users';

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
type LedgerMode = 'groups' | 'bills';

function TotalBillingOverviewCard({
  series,
  mode,
  onModeChange,
  totalGross,
  collectionPct,
}: {
  series: PeriodAggregate[];
  mode: 'monthly' | 'yearly';
  onModeChange: (next: 'monthly' | 'yearly') => void;
  totalGross: number;
  collectionPct: number;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const visible = useMemo(() => series.slice(-12), [series]);

  const defaultHighlightKey = useMemo(() => {
    const activePeriod = [...visible]
      .reverse()
      .find((item) => item.gross > 0 || item.received > 0);
    return activePeriod?.key ?? visible[visible.length - 1]?.key ?? null;
  }, [visible]);

  const activeKey = hoveredKey ?? defaultHighlightKey;
  const hovered = hoveredKey
    ? visible.find((item) => item.key === hoveredKey) ?? null
    : null;

  const rawMax = Math.max(
    1,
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

  return (
    <section
      aria-label="Total billing overview chart"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-2 relative"
      onMouseLeave={() => setHoveredKey(null)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
            Total Billing Overview
          </h2>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="text-[22px] sm:text-[24px] font-extrabold font-num tracking-[-0.03em] text-[var(--ink)] leading-none">
              {formatINR(totalGross)}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f7d154] text-[#1e183b] text-[10.5px] font-bold font-num">
              {collectionPct}% ↗
            </span>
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

      {/* Legend */}
      <div className="flex items-center justify-end gap-4 text-[11px] font-medium text-[var(--mut)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[#cbd5e1]" aria-hidden="true" />
          Billed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
          Collected
        </span>
      </div>

      {/* Crisp Floating Tooltip */}
      {hovered && (
        <div className="pointer-events-none absolute right-5 top-20 z-20 rounded-xl bg-[var(--panel)] border border-[var(--bd)] shadow-lg px-3.5 py-2.5 text-[11px] min-w-[154px]">
          <div className="font-bold text-[var(--ink)] mb-1">{hovered.fullLabel}</div>
          <div className="flex items-center justify-between gap-3 text-[var(--ink2)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[#cbd5e1]" />
              Billed:
            </span>
            <span className="font-num font-bold text-[var(--ink)]">
              {formatINR(hovered.gross)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[var(--ink2)] mt-0.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              Collected:
            </span>
            <span className="font-num font-bold text-[var(--accent)]">
              {formatINR(hovered.received)}
            </span>
          </div>
        </div>
      )}

      {/* Capsule Bar Plot */}
      <div className="flex items-stretch gap-2 h-[116px]">
        <div className="relative w-9 mb-5 text-[10px] font-num text-[var(--mut)] text-right shrink-0">
          {yTicks.map((tick, idx) => (
            <span
              key={idx}
              style={{ top: `${((niceMax - tick) / niceMax) * 100}%` }}
              className="absolute right-0 -translate-y-1/2 leading-none"
            >
              {formatAxisINR(tick)}
            </span>
          ))}
        </div>

        <div className="relative flex-1 flex flex-col min-w-0">
          <div className="relative flex-1 min-h-0">
            <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
              {yTicks.slice(0, -1).map((_, idx) => (
                <div
                  key={idx}
                  className="w-full border-t border-[var(--ge)]/70"
                />
              ))}
            </div>

            <div
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))`,
              }}
              className="relative z-10 h-full grid gap-1.5 items-end pt-2"
            >
              {visible.map((item) => {
                const isActive = item.key === activeKey;
                const grossH =
                  item.gross > 0
                    ? Math.max(10, Math.min(100, (item.gross / niceMax) * 100))
                    : 6;
                const recH =
                  item.received > 0
                    ? Math.max(8, Math.min(100, (item.received / niceMax) * 100))
                    : 0;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onMouseEnter={() => setHoveredKey(item.key)}
                    onFocus={() => setHoveredKey(item.key)}
                    aria-label={`${item.fullLabel}: Billed ${formatINR(item.gross)}, Collected ${formatINR(item.received)}`}
                    className="h-full flex items-end justify-center cursor-pointer group focus:outline-none"
                  >
                    <div
                      style={{ height: `${grossH}%` }}
                      className="relative w-full max-w-[26px] rounded-t-lg rounded-b-sm bg-[#eaedf4] overflow-hidden flex items-end transition-all"
                    >
                      {recH > 0 && (
                        <div
                          style={{
                            height: `${Math.min(100, (recH / grossH) * 100)}%`,
                          }}
                          className={`w-full rounded-t-lg transition-all duration-200 ${isActive
                              ? 'bg-gradient-to-b from-[#421da6] to-[#230c63]'
                              : 'bg-[#cfd6e4] group-hover:bg-[#9aa5be]'
                            }`}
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
              gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))`,
            }}
            className="h-5 grid gap-1.5 items-center text-center text-[10px] font-medium mt-1"
          >
            {visible.map((item) => {
              const isActive = item.key === activeKey;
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

function CollectionRateGaugeCard({
  collectionPct,
  totalGross,
  totalOutstanding,
  onNavigate,
}: {
  collectionPct: number;
  totalGross: number;
  totalOutstanding: number;
  onNavigate: (tab: NavTab) => void;
}) {
  const clampedPct = Math.max(0, Math.min(100, collectionPct));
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
        ? '#f5c443'
        : idx < midSegments
          ? '#d6cdf7'
          : '#eef1f6';

    return {
      key: idx,
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`,
      fill,
    };
  });

  return (
    <section
      aria-label="Collection rate gauge"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-2"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Collection Rate
        </h2>
        <button
          type="button"
          onClick={() => onNavigate('payments')}
          aria-label="Open pending receivables"
          className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer p-1 rounded-lg hover:bg-[var(--hov)] transition-colors"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Segmented Semicircle Gauge */}
      <div className="relative flex flex-col items-center justify-center">
        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--bd)] shadow-2xs text-[10px] font-bold font-num text-[var(--ink)] mb-0.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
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
              Gross Collected
            </span>
          </div>
        </div>
      </div>

      {/* Bottom 2 Bordered Sub-Cards */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--panel)] px-2.5 py-2 flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--mut)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            Billed Gross
          </span>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] font-extrabold font-num text-[var(--ink)] truncate">
              {formatINR(totalGross)}
            </span>
            <span className="px-1.5 py-0.5 rounded-full bg-[#f7d154] text-[#1e183b] text-[9.5px] font-bold font-num shrink-0">
              {clampedPct}% ↗
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--bd)] bg-[var(--panel)] px-2.5 py-2 flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--mut)]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" aria-hidden="true" />
            Pending Due
          </span>
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[13px] font-extrabold font-num text-[var(--ink)] truncate">
              {formatINR(totalOutstanding)}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 ${totalOutstanding > 0
                  ? 'bg-[#ffedd5] text-[#c2410c]'
                  : 'bg-[#dcfce7] text-[#15803d]'
                }`}
            >
              {totalOutstanding > 0 ? 'Due' : 'Clear'}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

function CashflowHeadOverviewCard({
  basic,
  gst,
  outstanding,
  tds,
  onNavigate,
}: {
  basic: number;
  gst: number;
  outstanding: number;
  tds: number;
  onNavigate: (tab: NavTab) => void;
}) {
  const total = Math.max(1, basic + gst + outstanding + tds);
  const basicPct = Math.round((basic / total) * 100);
  const gstPct = Math.round((gst / total) * 100);
  const duePct = Math.max(0, 100 - basicPct - gstPct);

  const pillCount = 34;
  const nBasic = Math.round((basicPct / 100) * pillCount);
  const nGst = Math.round((gstPct / 100) * pillCount);

  const items = [
    {
      code: 'BA',
      label: 'Basic Value',
      pct: basicPct,
      amount: basic,
      barColor: '#361888',
      badgeClass: 'bg-[#eae5fb] text-[#2c1372]',
    },
    {
      code: 'GS',
      label: 'GST Tax (18%)',
      pct: gstPct,
      amount: gst,
      barColor: '#25b5f5',
      badgeClass: 'bg-[#e0f2fe] text-[#0284c7]',
    },
    {
      code: 'PD',
      label: 'Pending Due',
      pct: duePct,
      amount: outstanding,
      barColor: '#f5c443',
      badgeClass: 'bg-[#fef3c7] text-[#b45309]',
    },
  ];

  return (
    <section
      aria-label="Cashflow component overview"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 lg:min-h-0 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-bold text-[var(--ink)] tracking-[-0.01em]">
          Cashflow Head Overview
        </h2>
        <button
          type="button"
          onClick={() => onNavigate('received')}
          aria-label="Open payment received analytics"
          className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer p-1 rounded-lg hover:bg-[var(--hov)] transition-colors"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Top 3 Share Metrics */}
      <div className="grid grid-cols-3 gap-2">
        {items.map((it) => (
          <div key={it.code} className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--mut)]">
              <span
                style={{ backgroundColor: it.barColor }}
                className="w-2 h-2 rounded-[2px] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">
                {it.code === 'BA' ? 'Basic' : it.code === 'GS' ? 'GST' : 'Due'}
              </span>
            </div>
            <div className="text-[18px] font-extrabold font-num tracking-[-0.02em] text-[var(--ink)] mt-0.5">
              {it.pct}%
            </div>
          </div>
        ))}
      </div>

      {/* Segmented Discrete Capsule Strip */}
      <div
        aria-hidden="true"
        className="grid gap-1 items-center"
        style={{ gridTemplateColumns: `repeat(${pillCount}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: pillCount }, (_, idx) => {
          const color =
            idx < nBasic
              ? '#361888'
              : idx < nBasic + nGst
                ? '#25b5f5'
                : '#f5c443';
          return (
            <span
              key={idx}
              style={{ backgroundColor: color }}
              className="h-5 rounded-[4px]"
            />
          );
        })}
      </div>

      {/* Component Share Rows */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--mut)] pb-1 border-b border-[var(--bd)]/70">
          <span>Component</span>
          <div className="flex items-center gap-6">
            <span>Share</span>
            <span className="min-w-[74px] text-right">Amount</span>
          </div>
        </div>

        {items.map((it) => (
          <div key={it.code} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="inline-flex items-center gap-2 min-w-0 font-semibold text-[var(--ink)]">
                <span
                  className={`w-6 h-6 rounded-md text-[10px] font-bold grid place-items-center shrink-0 ${it.badgeClass}`}
                >
                  {it.code}
                </span>
                <span className="truncate">{it.label}</span>
              </span>

              <div className="flex items-center gap-5 shrink-0 font-num">
                <span className="font-semibold text-[var(--ink2)] min-w-[34px] text-right">
                  {it.pct}%
                </span>
                <span className="font-bold text-[var(--ink)] min-w-[78px] text-right">
                  {formatINR(it.amount)}
                </span>
              </div>
            </div>

            <div className="h-1.5 w-full rounded-full bg-[var(--surf)] overflow-hidden">
              <div
                style={{
                  width: `${Math.max(4, it.pct)}%`,
                  backgroundColor: it.barColor,
                }}
                className="h-full rounded-full transition-all duration-300"
              />
            </div>
          </div>
        ))}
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
  const [ledgerMode, setLedgerMode] = useState<LedgerMode>('groups');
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

  const breakdownTotals = useMemo(() => {
    let basic = 0;
    let gst = 0;
    let tds = 0;
    for (const inv of fyInvoices) {
      basic += inv.basicValue ?? 0;
      gst += (inv.cgst ?? 0) + (inv.sgst ?? 0) + (inv.igst ?? 0);
      tds += inv.tds ?? 0;
    }
    return { basic, gst, tds };
  }, [fyInvoices]);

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

  const effectiveLedgerMode: LedgerMode =
    activeGroup === 'ALL' ? ledgerMode : 'bills';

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
          onChange={(nextGroup) => {
            setActiveGroup(nextGroup);
            setLedgerMode(nextGroup === 'ALL' ? 'groups' : 'bills');
          }}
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
                className="group bg-[var(--panel)] border border-[var(--bd)] hover:border-[var(--accent-border)] rounded-2xl p-3.5 sm:p-4 text-left flex flex-col justify-between gap-2 transition-all cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <span className="text-[11.5px] font-semibold text-[var(--mut)] leading-snug">
                    {card.label}
                  </span>
                  <span className="w-7 h-7 rounded-xl bg-[var(--surf)] border border-[var(--bd)] text-[var(--ink2)] grid place-items-center shrink-0 group-hover:text-[var(--accent)] transition-colors">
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

        {/* Center 5 cols: Total Billing Overview Bar Chart */}
        <div className="xl:col-span-5 grid min-w-0">
          <TotalBillingOverviewCard
            series={revenueMode === 'monthly' ? monthlySeries : yearlySeries}
            mode={revenueMode}
            onModeChange={setRevenueMode}
            totalGross={kpis.totalGross}
            collectionPct={kpis.collectionPct}
          />
        </div>

        {/* Right 3 cols: Collection Rate Semicircle Gauge */}
        <div className="xl:col-span-3 grid min-w-0">
          <CollectionRateGaugeCard
            collectionPct={kpis.collectionPct}
            totalGross={kpis.totalGross}
            totalOutstanding={kpis.totalOutstanding}
            onNavigate={onNavigate}
          />
        </div>
      </div>

      {/* Row 2: Party Group / Invoice Ledger Table (Left 8 cols) + Cashflow Head Overview (Right 4 cols) */}
      <div className="lg:flex-1 lg:min-h-0 grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-stretch min-w-0">
        <section
          aria-label="Party group and recent invoice ledger"
          className="xl:col-span-8 bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 sm:p-5 flex flex-col gap-3 lg:min-h-0 overflow-hidden min-w-0"
        >
          {/* Card Header + Group/Bill Toggle + Search + Add Bill CTA */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5 flex-wrap">
              <div className="min-w-0">
                <h2 className="text-[14.5px] font-bold text-[var(--ink)] tracking-[-0.01em]">
                  {effectiveLedgerMode === 'groups'
                    ? 'Party Group Ledger'
                    : `${activeGroup === 'ALL' ? 'Recent' : activeScopeLabel} Invoice Ledger`}
                </h2>
                <p className="text-[11px] text-[var(--mut)] mt-0.5">
                  {effectiveLedgerMode === 'groups'
                    ? `${groupSummaries.length} Sundry Debtors groups · Click any group to inspect bills`
                    : `${activeScopeLabel} · ${formatFYShort(selectedFY)} invoice status`}
                </p>
              </div>

              {activeGroup !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveGroup('ALL');
                    setLedgerMode('groups');
                  }}
                  className="px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-soft-fg)] text-[11px] font-bold cursor-pointer"
                >
                  ← All Groups
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <SegmentedPillTabs<LedgerMode>
                ariaLabel="Switch ledger between Party Groups and Bills"
                value={effectiveLedgerMode}
                onChange={(next) => {
                  if (next === 'groups') {
                    setActiveGroup('ALL');
                  }
                  setLedgerMode(next);
                }}
                options={[
                  { id: 'groups', label: `Groups (${groupSummaries.length})` },
                  { id: 'bills', label: 'Bills' },
                ]}
              />

              {effectiveLedgerMode === 'bills' && (
                <select
                  value={overviewStatus}
                  onChange={(e) => setOverviewStatus(e.target.value as OverviewStatusFilter)}
                  aria-label="Filter ledger by status"
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--panel)] border border-[var(--bd)] text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer outline-none"
                >
                  <option value="All">All Status</option>
                  <option value="Due">Due</option>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Paid">Paid</option>
                </select>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto sheet-scroll">
            {effectiveLedgerMode === 'groups' ? (
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-[var(--th-surface)] text-[var(--th-text)] text-[11px] font-semibold">
                    <th className="py-2 px-3.5 rounded-l-xl">Party Group</th>
                    <th className="py-2 px-2.5 text-right">Parties</th>
                    <th className="py-2 px-2.5 text-right">Bills</th>
                    <th className="py-2 px-2.5 text-right">Billed</th>
                    <th className="py-2 px-2.5 text-right">Collected</th>
                    <th className="py-2 px-2.5 text-right">30+ Days Due</th>
                    <th className="py-2 px-2.5 text-right">Settled %</th>
                    <th className="py-2 px-3 text-center rounded-r-xl">Status</th>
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
                          onClick={() => {
                            setActiveGroup(g.group.id);
                            setLedgerMode('bills');
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveGroup(g.group.id);
                              setLedgerMode('bills');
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
                    <th className="py-2 px-3.5 rounded-l-xl">Company Name</th>
                    <th className="py-2 px-2.5">Invoice No</th>
                    <th className="py-2 px-2.5">Date</th>
                    <th className="py-2 px-2.5 text-right">Billed</th>
                    <th className="py-2 px-2.5 text-right">Collected</th>
                    <th className="py-2 px-2.5 text-right">Settled %</th>
                    <th className="py-2 px-2.5 text-center">Status</th>
                    <th className="py-2 px-3 text-right rounded-r-xl">Action</th>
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

        {/* Bottom Right 4 cols: Cashflow Head Overview */}
        <div className="xl:col-span-4 grid min-w-0 lg:min-h-0">
          <CashflowHeadOverviewCard
            basic={breakdownTotals.basic}
            gst={breakdownTotals.gst}
            outstanding={kpis.totalOutstanding}
            tds={breakdownTotals.tds}
            onNavigate={onNavigate}
          />
        </div>
      </div>
    </div>
  );
}
