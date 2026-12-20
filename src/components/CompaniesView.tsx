import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  MoreHorizontal,
  Package,
  Plus,
  Receipt,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  computeCompanySummaries,
  filterInvoices,
  formatDateIN,
  formatExactINR,
  formatFYShort,
  formatINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  getInvoiceStatus,
  getLiveDueDays,
  getOutstandingForInvoice,
  type CompanySummary,
} from '../utils/invoiceMetrics.ts';

import type { NavTab } from './DashboardView.tsx';
import { DashboardCalendarSection } from './DashboardCalendarSection.tsx';

interface CompaniesViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery?: string;
  onOpenCompanyInvoices: (companyIndex: number) => void;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onMarkPaid?: (invoiceId: string) => void;
  onOpenAddModal?: () => void;
  onNavigate?: (tab: NavTab) => void;
}

type BalanceMetric = 'received' | 'gross' | 'outstanding';

interface ScopeStats {
  count: number;
  paidCount: number;
  dueCount: number;
  qty: number;
  gross: number;
  basic: number;
  gst: number;
  tds: number;
  due: number;
  received: number;
  outstanding: number;
  collectionPct: number;
  paidPct: number;
}

function ActiveBalanceCard({
  activeCompany,
  stats,
  selectedFY,
  onOpenInvoices,
  onOpenAddModal,
  onResetFocus,
}: {
  activeCompany: CompanySummary | null;
  stats: ScopeStats;
  selectedFY: string;
  onOpenInvoices: () => void;
  onOpenAddModal?: () => void;
  onResetFocus: () => void;
}) {
  const [metric, setMetric] = useState<BalanceMetric>('received');
  const [hidden, setHidden] = useState(false);
  const [copied, setCopied] = useState(false);

  const metricValues: Record<BalanceMetric, { label: string; amount: number }> = {
    received: { label: 'Active Collected Balance', amount: stats.received },
    gross: { label: 'Total Gross Billed', amount: stats.gross },
    outstanding: { label: 'Outstanding Receivables', amount: stats.outstanding },
  };

  const currentMetric = metricValues[metric];
  const accountCode = activeCompany
    ? `LKR-${activeCompany.initials}-${selectedFY === 'ALL' ? 'ALL' : selectedFY}`
    : `LKR-GROUP-${selectedFY === 'ALL' ? 'ALL' : selectedFY}`;

  function handleCopyCode() {
    navigator.clipboard?.writeText(accountCode).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <section
      aria-label="Company active balance"
      className="xl:col-span-7 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col justify-between gap-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Select balance metric"
          className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-[4px] p-1 text-[11px] font-semibold"
        >
          {(
            [
              { id: 'received', label: 'Collected' },
              { id: 'gross', label: 'Gross' },
              { id: 'outstanding', label: 'Pending' },
            ] as Array<{ id: BalanceMetric; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setMetric(item.id)}
              aria-pressed={metric === item.id}
              className={`px-3 py-1 rounded-[3px] transition-colors cursor-pointer ${
                metric === item.id
                  ? 'bg-[var(--panel)] text-[var(--ink)] shadow-xs font-bold'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="text-right">
          <div className="text-[10px] font-medium text-[var(--mut)]">
            Ledger Reference
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy ledger reference"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold font-num text-[var(--ink)] hover:opacity-80 cursor-pointer"
          >
            <span>{copied ? 'Copied!' : accountCode}</span>
            <Copy className="w-3 h-3 text-[var(--mut)]" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div>
        <div className="text-[12px] font-medium text-[var(--mut)]">
          {currentMetric.label} ·{' '}
          <span className="font-semibold text-[var(--ink2)]">
            {activeCompany ? activeCompany.companyName : 'All Companies'}
          </span>
        </div>
        <div className="mt-1.5 flex items-center gap-3">
          <span className="text-[30px] sm:text-[34px] font-bold font-num tracking-tight text-[var(--ink)] leading-none">
            {hidden ? '₹ •••••••••' : formatExactINR(currentMetric.amount)}
          </span>
          <button
            type="button"
            onClick={() => setHidden((prev) => !prev)}
            aria-label={hidden ? 'Show balance' : 'Hide balance'}
            className="w-7 h-7 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] grid place-items-center text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            {hidden ? (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenInvoices}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-semibold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            Open Invoices
          </button>
          <button
            type="button"
            onClick={() => onOpenAddModal?.()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[var(--ink)] text-[12px] font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Invoice
          </button>
          <button
            type="button"
            onClick={() => (activeCompany ? onResetFocus() : onOpenInvoices())}
            aria-label={
              activeCompany
                ? 'Show all companies overview'
                : 'Open company invoices'
            }
            title={
              activeCompany
                ? 'Reset focus to all companies'
                : 'Open company invoices in ledger'
            }
            className="p-2 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenInvoices}
          aria-label="Inspect company ledger"
          className="w-11 h-11 rounded-[4px] bg-[#f2c744] hover:bg-[#eab82a] text-[#1d2140] grid place-items-center shadow-xs transition-transform hover:scale-105 cursor-pointer"
        >
          <ArrowUpRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function PriorityStatsCard({
  stats,
  onOpenInvoices,
}: {
  stats: ScopeStats;
  onOpenInvoices: () => void;
}) {
  const [hideSub, setHideSub] = useState(false);

  return (
    <section
      aria-label="Priority company summary"
      className="xl:col-span-5 hero-banner relative overflow-hidden rounded-[4px] p-5 text-[#1d2140] flex flex-col justify-between gap-4 shadow-xs"
    >
      {/* Subtle geometric star watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 w-40 h-40 rounded-full bg-white/20"
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[4px] border border-[#1d2140]/30 text-[11px] font-extrabold tracking-wide uppercase">
          PRIORITY
          <span className="w-4 h-4 rounded-[3px] bg-[#1d2140] text-[#f8da72] grid place-items-center text-[10px]">
            +
          </span>
        </span>
        <button
          type="button"
          onClick={onOpenInvoices}
          aria-label="Open company invoices"
          className="w-8 h-8 rounded-[4px] border border-[#1d2140]/25 hover:bg-black/5 grid place-items-center cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="relative z-10">
        <div className="text-[12px] font-medium text-[#1d2140]/80">
          Net Receivables
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <span className="text-[28px] sm:text-[30px] font-bold font-num tracking-tight leading-none">
            {formatExactINR(stats.due)}
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--panel)]/90 text-[#1d2140] text-[10.5px] font-bold font-num">
            {stats.collectionPct}% settled
          </span>
        </div>
      </div>

      <div className="relative z-10 grid grid-cols-2 gap-2.5">
        <div className="rounded-[4px] bg-[var(--panel)]/60 border border-black/10 p-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-[#1d2140]/80">
            <span>Supply Qty</span>
            <button
              type="button"
              onClick={() => setHideSub((prev) => !prev)}
              aria-label="Toggle sub-metric visibility"
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              {hideSub ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[14px] font-bold font-num">
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hideSub ? '••••' : formatNumberIN(stats.qty)}</span>
          </div>
        </div>

        <div className="rounded-[4px] bg-[var(--panel)]/60 border border-black/10 p-3">
          <div className="text-[11px] font-medium text-[#1d2140]/80">
            Total GST (18%)
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[14px] font-bold font-num">
            <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{hideSub ? '••••••' : formatINR(stats.gst)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function CollectionDonutCard({
  stats,
  selectedFY,
}: {
  stats: ScopeStats;
  selectedFY: string;
}) {
  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, stats.collectionPct));
  const activeLen = (pct / 100) * circumference;

  const miniStats = [
    { label: 'Basic', value: formatINR(stats.basic), icon: Wallet },
    { label: 'GST', value: formatINR(stats.gst), icon: Receipt },
    { label: 'TDS', value: formatINR(stats.tds), icon: Target },
    { label: 'Due', value: formatINR(stats.outstanding), icon: FileText },
  ];

  return (
    <section
      aria-label="Collection share donut"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Collection
          </h2>
        </div>
        <span className="px-2.5 py-1 rounded-full bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink2)]">
          {formatFYShort(selectedFY)}
        </span>
      </div>

      <div className="relative mx-auto w-[140px] h-[140px]">
        <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="65"
            cy="65"
            r={radius}
            fill="none"
            stroke="var(--g2)"
            strokeWidth="12"
          />
          {pct > 0 && (
            <circle
              cx="65"
              cy="65"
              r={radius}
              fill="none"
              stroke="var(--b1)"
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={`${activeLen} ${circumference}`}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <div className="text-[17px] font-bold font-num text-[var(--ink)] leading-tight">
            {formatINR(stats.received)}
          </div>
          <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
            {stats.collectionPct}% settled
          </div>
        </div>
      </div>

      <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] px-3 py-2 text-[11px] font-medium text-[var(--ink2)] flex items-center justify-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-[var(--b1)] shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-num text-[var(--ink)]">
            {formatNumberIN(stats.paidCount)}
          </strong>{' '}
          of{' '}
          <strong className="font-num text-[var(--ink)]">
            {formatNumberIN(stats.count)}
          </strong>{' '}
          invoices settled
        </span>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
        {miniStats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="flex items-center gap-1.5 min-w-0">
            <Icon className="w-3 h-3 text-[var(--mut)] shrink-0" aria-hidden="true" />
            <span className="text-[var(--mut)]">{label}</span>
            <span className="font-num font-bold text-[var(--ink)] truncate">
              {value}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function CompanyShareCard({
  summaries,
  selectedCompanyIdx,
  stats,
  onSelectCompany,
}: {
  summaries: CompanySummary[];
  selectedCompanyIdx: number | 'ALL';
  stats: ScopeStats;
  onSelectCompany: (idx: number | 'ALL') => void;
}) {
  const maxGross = Math.max(1, ...summaries.map((c) => c.gross));
  const groupGross = summaries.reduce((sum, c) => sum + c.gross, 0);
  const topCompanies = summaries.slice(0, 4);

  return (
    <section
      aria-label="Company revenue share"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
            <Target className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Company Share
          </h2>
        </div>

        <div className="text-right">
          <div className="text-[11px] font-bold font-num text-[var(--ink)]">
            {formatINR(groupGross)}
          </div>
          <div className="mt-1 h-1 w-14 rounded-full bg-[var(--b1)] ml-auto" />
        </div>
      </div>

      <div>
        <div className="text-[24px] font-bold font-num tracking-tight text-[var(--ink)] leading-none">
          {formatINR(stats.gross)}
        </div>
        <div className="mt-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          +{stats.paidPct}% bills paid ({formatNumberIN(stats.count)} total)
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        {topCompanies.map((company, idx) => {
          const isFocused =
            selectedCompanyIdx === 'ALL'
              ? idx === 0
              : selectedCompanyIdx === company.companyIndex;
          const sharePct = Math.max(
            8,
            Math.round((company.gross / maxGross) * 100),
          );

          return (
            <button
              key={company.companyIndex}
              type="button"
              onClick={() =>
                onSelectCompany(
                  selectedCompanyIdx === company.companyIndex
                    ? 'ALL'
                    : company.companyIndex,
                )
              }
              className="w-full text-left group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px] mb-1">
                <span
                  className={`truncate ${
                    isFocused
                      ? 'font-bold text-[var(--ink)]'
                      : 'font-medium text-[var(--mut)] group-hover:text-[var(--ink)]'
                  }`}
                >
                  {company.companyName}
                </span>
                <span className="font-num font-bold text-[var(--ink)] shrink-0">
                  {formatINR(company.gross)}
                </span>
              </div>
              <div className="relative h-2.5 rounded-full bg-[var(--in)] overflow-visible">
                <div
                  style={{ width: `${sharePct}%` }}
                  className={`h-full rounded-full transition-all ${
                    isFocused
                      ? 'bg-[var(--chart-sage)]'
                      : 'bg-[var(--g1)] group-hover:bg-[var(--chart-sage)]/60'
                  }`}
                />
                {isFocused && (
                  <span
                    style={{ left: `${Math.min(88, Math.max(14, sharePct))}%` }}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border border-[var(--accent-border)] text-[9.5px] font-bold font-num shadow-xs"
                  >
                    {Math.round(company.collectionPct)}%
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function RecentActivityCard({
  scopedInvoices,
  onSelectInvoice,
  onMarkPaid,
  onOpenInvoices,
}: {
  scopedInvoices: InvoiceRecord[];
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onMarkPaid?: (invoiceId: string) => void;
  onOpenInvoices: () => void;
}) {
  const topPending = useMemo(
    () =>
      scopedInvoices
        .filter((inv) => inv.isDue || inv.paymentReceived === null)
        .sort((a, b) => getLiveDueDays(b) - getLiveDueDays(a))[0] ?? null,
    [scopedInvoices],
  );

  const recentOthers = useMemo(
    () =>
      scopedInvoices
        .filter((inv) => inv.id !== topPending?.id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, topPending ? 3 : 4),
    [scopedInvoices, topPending],
  );

  return (
    <section
      aria-label="Recent company invoices"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-col justify-between gap-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <h2 className="text-[14px] font-bold text-[var(--ink)]">
            Transactions
          </h2>
        </div>
        <button
          type="button"
          onClick={onOpenInvoices}
          aria-label="Open all invoices"
          className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-col gap-2">
        {topPending && (
          <div
            onClick={() => onSelectInvoice?.(topPending)}
            className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--hov)] transition-colors"
          >
              <div className="min-w-0">
                <div className="text-[12px] font-bold text-[var(--ink)] truncate">
                  {formatInvoiceNo(topPending.invoiceNo)}{' '}
                  <span className="font-num">
                    {formatINR(getOutstandingForInvoice(topPending))}
                  </span>
                </div>
                <div className="text-[10.5px] font-semibold text-[var(--pastel-rose-fg)] truncate">
                  Settlement confirmation ({getLiveDueDays(topPending)}d)
                </div>
              </div>

            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => onMarkPaid?.(topPending.id)}
                aria-label={`Mark ${formatInvoiceNo(topPending.invoiceNo)} as paid`}
                className="w-7 h-7 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] grid place-items-center transition-colors cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectInvoice?.(topPending)}
                aria-label={`Inspect ${formatInvoiceNo(topPending.invoiceNo)}`}
                className="w-7 h-7 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--mut)] grid place-items-center transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {recentOthers.length === 0 && !topPending ? (
          <div className="py-8 text-center text-[12px] text-[var(--mut)]">
            No transactions in current scope.
          </div>
        ) : (
          recentOthers.map((inv) => {
            const status = getInvoiceStatus(inv);
            const isPaid = status === 'Paid';
            const displayAmt = isPaid
              ? inv.paymentReceived ?? inv.paymentDue
              : getOutstandingForInvoice(inv);
            return (
              <button
                key={inv.id}
                type="button"
                onClick={() => onSelectInvoice?.(inv)}
                className="w-full text-left px-2 py-2 rounded-[4px] hover:bg-[var(--hov)] flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-[var(--ink)] truncate">
                    {getCompanyName(inv.companyIndex)}
                  </div>
                  <div className="text-[10.5px] text-[var(--mut)] truncate">
                    {formatInvoiceNo(inv.invoiceNo)} · {formatDateIN(inv.date)}
                  </div>
                </div>

                <span
                  className={`text-[12px] font-bold font-num shrink-0 ${
                    isPaid
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {isPaid ? '+' : '-'}
                  {formatINR(displayAmt)}
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
}

export function CompaniesView({
  invoices,
  selectedFY,
  searchQuery = '',
  onOpenCompanyInvoices,
  onSelectInvoice,
  onMarkPaid,
  onOpenAddModal,
  onNavigate,
}: CompaniesViewProps) {
  const [selectedCompanyIdx, setSelectedCompanyIdx] = useState<number | 'ALL'>('ALL');

  const scopedAllCompanies = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY, query: searchQuery }),
    [invoices, selectedFY, searchQuery],
  );

  const summaries = useMemo(
    () => computeCompanySummaries(scopedAllCompanies, 'ALL'),
    [scopedAllCompanies],
  );

  const activeCompany = useMemo(() => {
    if (selectedCompanyIdx === 'ALL') return null;
    return summaries.find((c) => c.companyIndex === selectedCompanyIdx) ?? null;
  }, [selectedCompanyIdx, summaries]);

  const focusedInvoices = useMemo(() => {
    if (!activeCompany) return scopedAllCompanies;
    return scopedAllCompanies.filter(
      (inv) => inv.companyIndex === activeCompany.companyIndex,
    );
  }, [activeCompany, scopedAllCompanies]);

  const stats: ScopeStats = useMemo(() => {
    let gross = 0;
    let basic = 0;
    let gst = 0;
    let tds = 0;
    let due = 0;
    let received = 0;
    let outstanding = 0;
    let qty = 0;
    let paidCount = 0;
    let dueCount = 0;

    for (const inv of focusedInvoices) {
      gross += inv.grossValue;
      basic += inv.basicValue ?? 0;
      gst += (inv.cgst ?? 0) + (inv.sgst ?? 0);
      tds += inv.tds ?? 0;
      due += inv.paymentDue;
      received += inv.paymentReceived ?? 0;
      outstanding += getOutstandingForInvoice(inv);
      qty += inv.qty ?? 0;
      const status = getInvoiceStatus(inv);
      if (status === 'Paid') paidCount += 1;
      else if (status === 'Due') dueCount += 1;
    }

    const count = focusedInvoices.length;
    const collectionPct =
      due > 0 ? Number(Math.max(0, Math.min(100, (received / due) * 100)).toFixed(1)) : 0;
    const paidPct = count > 0 ? Math.round((paidCount / count) * 100) : 0;

    return {
      count,
      paidCount,
      dueCount,
      qty,
      gross,
      basic,
      gst,
      tds,
      due,
      received,
      outstanding,
      collectionPct,
      paidPct,
    };
  }, [focusedInvoices]);

  function handleOpenActiveInvoices() {
    if (activeCompany) {
      onOpenCompanyInvoices(activeCompany.companyIndex);
    } else if (summaries.length > 0) {
      onOpenCompanyInvoices(summaries[0].companyIndex);
    }
  }

  return (
    <div className="animate-panel-in flex flex-col gap-4">
      {/* Row 1: Active Balance (7 cols) + Priority Green Card (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <ActiveBalanceCard
          activeCompany={activeCompany}
          stats={stats}
          selectedFY={selectedFY}
          onOpenInvoices={handleOpenActiveInvoices}
          onOpenAddModal={onOpenAddModal}
          onResetFocus={() => setSelectedCompanyIdx('ALL')}
        />
        <PriorityStatsCard
          stats={stats}
          onOpenInvoices={handleOpenActiveInvoices}
        />
      </div>

      {/* Row 2: Collection Donut + Company Share + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <CollectionDonutCard stats={stats} selectedFY={selectedFY} />

        <CompanyShareCard
          summaries={summaries}
          selectedCompanyIdx={selectedCompanyIdx}
          stats={stats}
          onSelectCompany={setSelectedCompanyIdx}
        />

        <RecentActivityCard
          scopedInvoices={focusedInvoices}
          onSelectInvoice={onSelectInvoice}
          onMarkPaid={onMarkPaid}
          onOpenInvoices={handleOpenActiveInvoices}
        />
      </div>

      {/* Row 3 (Bottom): Calendar Schedule, Notification & Client Follow-ups */}
      <DashboardCalendarSection
        invoices={focusedInvoices}
        selectedFY={selectedFY}
        searchQuery={searchQuery}
        dueCount={stats.dueCount}
        totalOutstanding={stats.outstanding}
        onNavigate={(tab) => (onNavigate ? onNavigate(tab) : handleOpenActiveInvoices())}
        onSelectInvoice={(inv) => onSelectInvoice?.(inv)}
      />
    </div>
  );
}
