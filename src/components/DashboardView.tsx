import { useMemo, useState } from 'react';
import { ArrowUpRight, Plus } from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  buildMonthlySeries,
  buildYearlySeries,
  computeCompanySummaries,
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
  type PeriodAggregate,
} from '../utils/invoiceMetrics.ts';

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
  ownerName?: string;
  onNavigate: (tab: NavTab) => void;
  onSelectInvoice: (invoice: InvoiceRecord) => void;
  onOpenAddModal?: () => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type OverviewStatusFilter = 'All' | 'Due' | 'Unpaid' | 'Paid';

const AVATAR_TONES = [
  'bg-[var(--pastel-blue-bg)] text-[var(--pastel-blue-fg)]',
  'bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)]',
  'bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)]',
  'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]',
  'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]',
];

const BREAKDOWN_BAR_COLORS = [
  'var(--chart-rose)',
  'var(--chart-sage)',
  'var(--chart-honey)',
  'var(--chart-blue)',
];

function getCompanyInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function CashflowDonutChart({
  basic,
  pending,
  gst,
  tds,
  selectedFY,
}: {
  basic: number;
  pending: number;
  gst: number;
  tds: number;
  selectedFY: string;
}) {
  const slices = [
    { label: 'Basic Value', amount: basic, color: 'var(--chart-sage)' },
    { label: 'Pending Due', amount: pending, color: 'var(--chart-rose)' },
    { label: 'GST (18%)', amount: gst, color: 'var(--chart-honey)' },
    { label: 'TDS (0.10%)', amount: tds, color: 'var(--chart-blue)' },
  ];

  const total = Math.max(
    1,
    slices.reduce((sum, s) => sum + Math.max(0, s.amount), 0),
  );
  const radius = 50;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;
  const arcs = slices.map((s) => {
    const value = Math.max(0, s.amount);
    const pct = (value / total) * 100;
    const dashLen = (value / total) * circumference;
    const offset = -cumulative;
    cumulative += dashLen;
    return { ...s, pct, dashLen, offset };
  });

  return (
    <section
      aria-label="Cashflow overview chart"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
    >
      <div className="px-4 py-2.5 [background:var(--th-surface)] text-[var(--th-text)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider">
          Cashflow Overview
        </h2>
        <span className="text-[10.5px] font-semibold opacity-80">
          {formatFYShort(selectedFY)}
        </span>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col sm:flex-row items-center justify-center gap-5">
        <div className="relative w-[144px] h-[144px] shrink-0">
          <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="var(--g2)"
              strokeWidth="24"
            />
            {arcs.map(
              (arc) =>
                arc.dashLen > 0.5 && (
                  <circle
                    key={arc.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth="24"
                    strokeDasharray={`${arc.dashLen} ${circumference}`}
                    strokeDashoffset={arc.offset}
                  />
                ),
            )}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--mut)]">
              Mix
            </span>
            <span className="text-[12.5px] font-bold font-num text-[var(--ink)] leading-tight mt-0.5">
              100%
            </span>
          </div>
        </div>

        <ul className="w-full flex-1 space-y-2.5 text-[11.5px] min-w-0">
          {arcs.map((arc) => (
            <li key={arc.label} className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 min-w-0 text-[var(--ink2)]">
                <span
                  style={{ backgroundColor: arc.color }}
                  className="w-3 h-3 rounded-full shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{arc.label}</span>
              </span>
              <span className="font-num font-semibold text-[var(--ink)] shrink-0">
                {arc.pct.toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function BilledVsCollectedChart({
  series,
  mode,
  onModeChange,
}: {
  series: PeriodAggregate[];
  mode: 'monthly' | 'yearly';
  onModeChange: (next: 'monthly' | 'yearly') => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const visible = useMemo(() => series.slice(-5), [series]);
  const hovered = visible.find((item) => item.key === hoveredKey) ?? null;

  const rawMax = Math.max(
    1,
    ...visible.map((item) => Math.max(item.gross, item.received)),
  );
  const stepRaw = rawMax / 3;
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, stepRaw))));
  const norm = stepRaw / mag;
  const niceNorm =
    norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : 10;
  const niceStep = niceNorm * mag;
  const niceMax = Math.max(1, niceStep * 3);
  const yTicks = [niceMax, niceStep * 2, niceStep, 0];

  return (
    <section
      aria-label="Billed vs collected comparison chart"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
      onMouseLeave={() => setHoveredKey(null)}
    >
      <div className="px-4 py-2.5 [background:var(--th-surface)] text-[var(--th-text)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider">
          Billed vs Collected
        </h2>

        <div className="inline-flex items-center rounded-md bg-[var(--panel)]/80 border border-[var(--bd)] p-0.5 text-[10px] font-semibold">
          {(['monthly', 'yearly'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onModeChange(m)}
              aria-pressed={mode === m}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                mode === m
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              {m === 'monthly' ? 'Mo' : 'Yr'}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3 relative">
        <div className="flex items-center justify-center gap-4 text-[11px] font-medium text-[var(--ink2)]">
          <span className="inline-flex items-center gap-1.5">
            <span
              style={{ backgroundColor: 'var(--chart-sage)' }}
              className="w-2.5 h-2.5 rounded-[2px]"
            />
            Billed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              style={{ backgroundColor: 'var(--chart-rose)' }}
              className="w-2.5 h-2.5 rounded-[2px]"
            />
            Collected
          </span>
        </div>

        {hovered && (
          <div className="pointer-events-none absolute right-3 top-9 z-20 rounded-xl bg-[var(--panel)]/95 border border-[var(--bd)] shadow-md px-3 py-2 text-[11px] min-w-[148px]">
            <div className="font-bold text-[var(--ink)] mb-1">{hovered.fullLabel}</div>
            <div className="flex items-center justify-between gap-2 text-[var(--ink2)]">
              <span>Billed</span>
              <span className="font-num font-semibold text-[var(--ink)]">
                {formatINR(hovered.gross)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[var(--ink2)] mt-0.5">
              <span>Collected</span>
              <span className="font-num font-semibold text-[var(--ink)]">
                {formatINR(hovered.received)}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-stretch gap-2 h-[142px]">
          {/* Y-Axis Labels */}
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

          {/* Plot Grid & Paired Bars */}
          <div className="relative flex-1 flex flex-col min-w-0">
            <div className="relative flex-1 min-h-0 border-b border-[var(--bd)]">
              <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
                {yTicks.slice(0, -1).map((_, idx) => (
                  <div
                    key={idx}
                    className="w-full border-t border-dashed border-[var(--ge)]"
                  />
                ))}
              </div>

              <div
                style={{ gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))` }}
                className="relative z-10 h-full grid gap-2 px-1 items-end"
              >
                {visible.map((item) => {
                  const grossH = Math.max(4, Math.min(100, (item.gross / niceMax) * 100));
                  const recH = Math.max(4, Math.min(100, (item.received / niceMax) * 100));
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onMouseEnter={() => setHoveredKey(item.key)}
                      onFocus={() => setHoveredKey(item.key)}
                      aria-label={`${item.fullLabel}: Billed ${formatINR(item.gross)}, Collected ${formatINR(item.received)}`}
                      className="h-full flex items-end justify-center gap-1 cursor-pointer group"
                    >
                      <span
                        style={{
                          height: `${grossH}%`,
                          backgroundColor: 'var(--chart-sage)',
                        }}
                        className="w-3 sm:w-3.5 rounded-t-sm transition-opacity group-hover:opacity-85"
                      />
                      <span
                        style={{
                          height: `${recH}%`,
                          backgroundColor: 'var(--chart-rose)',
                        }}
                        className="w-3 sm:w-3.5 rounded-t-sm transition-opacity group-hover:opacity-85"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              style={{ gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))` }}
              className="h-5 grid gap-2 px-1 items-center text-center text-[10px] font-medium text-[var(--mut)]"
            >
              {visible.map((item) => (
                <span key={item.key} className="truncate">
                  {item.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CompanyBreakdownCard({
  invoices,
  selectedFY,
  collectionPct,
  onSelectCompany,
}: {
  invoices: InvoiceRecord[];
  selectedFY: string;
  collectionPct: number;
  onSelectCompany: (companyIndex: number) => void;
}) {
  const topCompanies = useMemo(
    () => computeCompanySummaries(invoices, selectedFY).slice(0, 4),
    [invoices, selectedFY],
  );
  const maxGross = Math.max(1, ...topCompanies.map((c) => c.gross));
  const clampedPct = Math.max(0, Math.min(100, collectionPct));

  return (
    <section
      aria-label="Top companies and collection progress"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
    >
      <div className="px-4 py-2.5 [background:var(--th-surface)] text-[var(--th-text)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider">
          Company Breakdown
        </h2>
        <span className="text-[10.5px] font-semibold opacity-80">Top 4</span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          {topCompanies.length === 0 ? (
            <p className="text-[11.5px] text-[var(--mut)] py-6 text-center">
              No company billing in selected period.
            </p>
          ) : (
            topCompanies.map((comp, idx) => {
              const barPct = Math.max(6, Math.round((comp.gross / maxGross) * 100));
              const barColor = BREAKDOWN_BAR_COLORS[idx % BREAKDOWN_BAR_COLORS.length];
              return (
                <button
                  key={comp.companyIndex}
                  type="button"
                  onClick={() => onSelectCompany(comp.companyIndex)}
                  className="w-full text-left group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                    <span className="truncate font-medium text-[var(--ink2)] group-hover:text-[var(--ink)]">
                      {comp.companyName}
                    </span>
                    <span className="font-num font-semibold text-[var(--ink)] shrink-0">
                      {formatINR(comp.gross)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-sm bg-[var(--in)] overflow-hidden">
                    <div
                      style={{
                        width: `${barPct}%`,
                        backgroundColor: barColor,
                      }}
                      className="h-full rounded-sm transition-all duration-300 group-hover:brightness-95"
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Overall Collection Progress */}
        <div className="pt-2.5 border-t border-[var(--bd)] flex items-center justify-between gap-3">
          <div className="shrink-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">
              Overall Progress
            </div>
            <div className="text-[17px] font-bold font-num text-[var(--ink)] leading-tight">
              {collectionPct}%
            </div>
          </div>
          <div className="flex-1 h-4 rounded-md bg-[var(--in)] border border-[var(--bd)] overflow-hidden p-0.5">
            <div
              style={{
                width: `${clampedPct}%`,
                backgroundColor: 'var(--chart-sage)',
              }}
              className="h-full rounded-sm transition-all duration-300"
            />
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
  onNavigate,
  onSelectInvoice,
  onOpenAddModal,
  onOpenCompanyInvoices,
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

  const breakdownTotals = useMemo(() => {
    let basic = 0;
    let gst = 0;
    let tds = 0;
    for (const inv of filterInvoices(invoices, { fy: selectedFY })) {
      basic += inv.basicValue ?? 0;
      gst += (inv.cgst ?? 0) + (inv.sgst ?? 0) + (inv.igst ?? 0);
      tds += inv.tds ?? 0;
    }
    return { basic, gst, tds };
  }, [invoices, selectedFY]);

  const overviewRows = useMemo(() => {
    const filtered = filterInvoices(invoices, {
      fy: selectedFY,
      query: searchQuery,
      status: overviewStatus,
    });
    return filtered.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  }, [invoices, selectedFY, searchQuery, overviewStatus]);

  const summaryBoxes: Array<{
    label: string;
    value: string;
    headerBg: string;
    headerText: string;
    onClick: () => void;
  }> = [
    {
      label: 'Gross Billed',
      value: formatINR(kpis.totalGross),
      headerBg: 'var(--pastel-sage-bg)',
      headerText: 'var(--pastel-sage-fg)',
      onClick: () => onNavigate('received'),
    },
    {
      label: 'Pending Due',
      value: formatINR(kpis.totalOutstanding),
      headerBg: 'var(--pastel-rose-bg)',
      headerText: 'var(--pastel-rose-fg)',
      onClick: () => onNavigate('payments'),
    },
    {
      label: 'Total Collected',
      value: formatINR(kpis.totalReceived),
      headerBg: 'var(--pastel-honey-bg)',
      headerText: 'var(--pastel-honey-fg)',
      onClick: () => onNavigate('payments'),
    },
    {
      label: 'Invoices Raised',
      value: formatNumberIN(kpis.invoiceCount),
      headerBg: 'var(--pastel-blue-bg)',
      headerText: 'var(--pastel-blue-fg)',
      onClick: () => onNavigate('invoices'),
    },
  ];

  return (
    <div className="animate-panel-in flex flex-col gap-5 min-w-0">
      {/* Row 1: 4 Budget-Planner Pastel Summary Cards + Add Invoice CTA */}
      <section
        aria-label="Key financial metrics"
        className="flex flex-col xl:flex-row xl:items-stretch gap-3.5 min-w-0"
      >
        <div className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0">
          {summaryBoxes.map((box) => (
            <button
              key={box.label}
              type="button"
              onClick={box.onClick}
              className="group bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden text-center shadow-xs hover:border-[var(--accent-border)] transition-all cursor-pointer flex flex-col"
            >
              <span
                style={{
                  backgroundColor: box.headerBg,
                  color: box.headerText,
                }}
                className="w-full py-1.5 px-3 text-[11px] font-bold uppercase tracking-wider border-b border-[var(--bd)]"
              >
                {box.label}
              </span>
              <span className="py-3.5 px-3 text-[21px] sm:text-[24px] font-bold font-num tracking-[-0.02em] text-[var(--ink)] whitespace-nowrap group-hover:opacity-85 transition-opacity">
                {box.value}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => (onOpenAddModal ? onOpenAddModal() : onNavigate('invoices'))}
          className="px-5 py-3 rounded-2xl bg-[var(--panel)] border border-[var(--bd)] hover:border-[var(--accent)] hover:bg-[var(--hov)] text-[var(--ink)] text-[12px] font-semibold shadow-xs transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          Add New Invoice
        </button>
      </section>

      {/* Row 2: 3 Pastel Charts (Donut + Billed vs Collected Bars + Company Breakdown) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch min-w-0">
        <div className="xl:col-span-4 grid min-w-0">
          <CashflowDonutChart
            basic={breakdownTotals.basic}
            pending={kpis.totalOutstanding}
            gst={breakdownTotals.gst}
            tds={breakdownTotals.tds}
            selectedFY={selectedFY}
          />
        </div>

        <div className="xl:col-span-4 grid min-w-0">
          <BilledVsCollectedChart
            series={revenueMode === 'monthly' ? monthlySeries : yearlySeries}
            mode={revenueMode}
            onModeChange={setRevenueMode}
          />
        </div>

        <div className="xl:col-span-4 grid min-w-0">
          <CompanyBreakdownCard
            invoices={invoices}
            selectedFY={selectedFY}
            collectionPct={kpis.collectionPct}
            onSelectCompany={(companyIndex) =>
              onOpenCompanyInvoices
                ? onOpenCompanyInvoices(companyIndex)
                : onNavigate('invoices')
            }
          />
        </div>
      </div>

      {/* Row 3: Recent Transaction Log Table */}
      <section aria-label="Recent invoice ledger" className="flex flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
          <div
            role="group"
            aria-label="Filter recent invoices by status"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--in)] p-1 border border-[var(--bd)] text-[11.5px] font-medium"
          >
            {(['All', 'Due', 'Unpaid', 'Paid'] as OverviewStatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setOverviewStatus(st)}
                aria-pressed={overviewStatus === st}
                className={`px-3 py-1 rounded-full transition-colors cursor-pointer ${
                  overviewStatus === st
                    ? 'bg-[var(--panel)] text-[var(--ink)] font-semibold shadow-2xs'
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
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            Open Sale A/C
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="rounded-2xl bg-[var(--panel)] border border-[var(--bd)] shadow-xs overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="[background:var(--th-surface)] text-[var(--th-text)] border-b border-[var(--bd)] text-[11.5px] font-bold uppercase tracking-wider">
                <th className="py-3 px-5">Company Name</th>
                <th className="py-3 px-4">Invoice No</th>
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[13px]">
              {overviewRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-[var(--mut)] text-[13px]"
                  >
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : (
                overviewRows.map((inv) => {
                  const status = getInvoiceStatus(inv);
                  const companyName = getCompanyName(inv.companyIndex);
                  const toneClass = AVATAR_TONES[Math.abs(inv.companyIndex) % AVATAR_TONES.length];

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
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            aria-hidden="true"
                            className={`w-8 h-8 rounded-full grid place-items-center text-[11px] font-bold shrink-0 ${toneClass}`}
                          >
                            {getCompanyInitials(companyName)}
                          </span>
                          <span className="truncate max-w-[230px] font-semibold text-[var(--ink)]">
                            {companyName}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-num font-medium text-[var(--ink2)] whitespace-nowrap">
                        {formatInvoiceNo(inv.invoiceNo)}
                      </td>
                      <td className="py-3 px-4 font-num text-[var(--mut)] whitespace-nowrap">
                        {inv.poNumber}
                      </td>
                      <td className="py-3 px-4 text-[var(--mut)] whitespace-nowrap">
                        {formatDateIN(inv.date)}
                      </td>
                      <td className="py-3 px-4 text-right font-num font-bold text-[var(--ink)] whitespace-nowrap">
                        {formatINR(inv.grossValue)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center justify-center min-w-[58px] px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            status === 'Paid'
                              ? 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                              : status === 'Due'
                                ? 'bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)]'
                                : 'bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)]'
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
