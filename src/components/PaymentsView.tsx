import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  computeDashboardKPIs,
  filterInvoices,
  formatDateIN,
  formatExactINR,
  formatFYShort,
  formatINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  getInvoiceStatus,
  getOutstandingForInvoice,
  groupPendingByPO,
  type PendingPoGroup,
} from '../utils/invoiceMetrics.ts';
import type { NavTab } from './DashboardView.tsx';
import type { FxRateMap, TaxRates } from '../utils/appSettings.ts';

interface PaymentsViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  fxRates?: FxRateMap;
  taxRates?: TaxRates;
  onSelectInvoice: (inv: InvoiceRecord) => void;
  onMarkPaid: (invoiceId: string) => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenAddModal?: () => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type LedgerFilter = 'pending' | 'po' | 'overdue' | 'paid' | 'all';

function BalanceCard({
  selectedFY,
  totalReceived,
  totalOutstanding,
  collectionPct,
  hasPending,
}: {
  selectedFY: string;
  totalReceived: number;
  totalOutstanding: number;
  collectionPct: number;
  hasPending: boolean;
}) {
  const [hidden, setHidden] = useState(false);

  return (
    <section
      aria-label="Collected balance ICICI Bank ledger card"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-3.5 shadow-xs"
    >
      {/* ICICI Bank ATM Card */}
      <div
        style={{
          background:
            'linear-gradient(135deg, #5e110d 0%, #9b2213 45%, #d65814 82%, #ef7c1b 100%)',
        }}
        className="relative overflow-hidden rounded-2xl p-4 text-white flex flex-col justify-between gap-3.5 border border-white/15 shadow-md"
      >
        {/* Subtle metallic light sweep */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 w-44 h-44 rounded-full bg-amber-300/15 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -bottom-14 w-40 h-40 rounded-full bg-black/20"
        />

        {/* Top Row: ICICI Bank Brand + NFC + FY */}
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-white text-[#9b2213] font-extrabold text-[15px] italic grid place-items-center shadow-xs">
              i
            </span>
            <div className="leading-tight">
              <div className="text-[13px] font-extrabold tracking-wide text-white">
                ICICI Bank
              </div>
              <div className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-amber-100/85">
                Business Debit · INR
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold text-white/85 font-num">
              {formatFYShort(selectedFY)}
            </span>
            {/* Contactless NFC Waves */}
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              className="w-4 h-4 text-white/85"
              aria-hidden="true"
            >
              <path d="M8.5 16.5a5 5 0 0 1 0-9" />
              <path d="M12 19a8.5 8.5 0 0 1 0-14" />
              <path d="M15.5 21a12 12 0 0 1 0-18" />
            </svg>
          </div>
        </div>

        {/* Chip + Card Balance */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          {/* Metallic Gold EMV Chip */}
          <svg
            viewBox="0 0 42 30"
            className="w-9 h-6 shrink-0 rounded-[5px] shadow-xs"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="icici-chip" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbe392" />
                <stop offset="55%" stopColor="#e3ab30" />
                <stop offset="100%" stopColor="#b87c14" />
              </linearGradient>
            </defs>
            <rect width="42" height="30" rx="5" fill="url(#icici-chip)" />
            <path
              d="M0 10h13M29 10h13M0 20h13M29 20h13M13 0v30M29 0v30M13 15h16"
              stroke="#8c5a09"
              strokeOpacity="0.65"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>

          <div className="text-[11px] font-num tracking-[0.2em] text-white/80">
            •••• &nbsp;•••• &nbsp;•••• &nbsp;ICIC
          </div>
        </div>

        {/* Collected Balance + Mask Toggle */}
        <div className="relative z-10">
          <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-amber-100/85">
            <span>Collected Balance</span>
            <button
              type="button"
              onClick={() => setHidden((prev) => !prev)}
              aria-label={hidden ? 'Show collected balance' : 'Hide collected balance'}
              className="p-0.5 rounded hover:bg-white/15 text-white/80 hover:text-white transition-colors cursor-pointer"
            >
              {hidden ? (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="mt-0.5 text-[24px] font-bold font-num tracking-tight text-white leading-tight">
            {hidden ? '₹ ••••••••' : formatINR(totalReceived)}
          </div>
          <div className="text-[10.5px] font-num text-white/80">
            {hidden ? 'Exact total masked' : formatExactINR(totalReceived)}
          </div>
        </div>

        {/* Bottom Card Strip: Holder + Network Emblem */}
        <div className="relative z-10 flex items-center justify-between gap-2 pt-1 border-t border-white/15">
          <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/90">
            COLLECTION A/C
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center" aria-hidden="true">
              <span className="w-4 h-4 rounded-full bg-[#eb001b] opacity-95" />
              <span className="w-4 h-4 rounded-full bg-[#f79e1b] -ml-1.5 opacity-95" />
            </span>
            <span className="text-[9px] font-bold uppercase tracking-wider text-white/80">
              Platinum
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Summary Strip */}
      <div className="grid grid-cols-2 gap-3 pt-0.5 px-1">
        <div>
          <div className="text-[10.5px] font-medium text-[var(--mut)]">
            Pending Due
          </div>
          <div
            className={`mt-0.5 text-[13px] font-bold font-num ${
              hasPending ? 'text-rose-600 dark:text-rose-300' : 'text-[var(--ink)]'
            }`}
          >
            {hidden ? '••••••' : formatINR(totalOutstanding)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10.5px] font-medium text-[var(--mut)]">
            Collection Rate
          </div>
          <div className="mt-0.5 text-[13px] font-bold font-num text-[var(--ink)]">
            {collectionPct}%
          </div>
        </div>
      </div>
    </section>
  );
}

function PendingQueueCard({
  pendingRows,
  onSelectInvoice,
}: {
  pendingRows: InvoiceRecord[];
  onSelectInvoice: (inv: InvoiceRecord) => void;
}) {
  const thirtyPlusRows = pendingRows.filter((inv) => inv.dueDays >= 30);

  return (
    <section
      aria-label="Pending due bill-wise 30 plus days"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col gap-3 shadow-xs"
    >
      <div>
        <h2 className="text-[14.5px] font-bold text-[var(--ink)] truncate">
          Pending Due · Bill-wise (30+ Days)
        </h2>
      </div>

      {thirtyPlusRows.length === 0 ? (
        <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-6 flex flex-col items-center justify-center text-center gap-1.5">
          <CheckCircle2 className="w-7 h-7 text-emerald-500" aria-hidden="true" />
          <div className="text-[13px] font-semibold text-[var(--ink)]">
            No 30+ day pending bills
          </div>
          <div className="text-[11.5px] text-[var(--mut)]">
            Zero pending or overdue invoices at 30+ days.
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[var(--bd)] max-h-[245px] overflow-y-auto sheet-scroll">
          {thirtyPlusRows.map((inv) => (
            <button
              key={inv.id}
              type="button"
              title={`${getCompanyName(inv.companyIndex)} · PO ${inv.poNumber}`}
              onClick={() => onSelectInvoice(inv)}
              className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
            >
              <div className="text-[12.5px] font-bold text-[var(--ink)] truncate min-w-0">
                {formatInvoiceNo(inv.invoiceNo)}
              </div>

              <div className="text-right shrink-0">
                <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
                  {formatExactINR(getOutstandingForInvoice(inv))}
                </div>
                <div
                  className={`text-[10.5px] font-semibold ${
                    inv.isDue
                      ? 'text-rose-600 dark:text-rose-300'
                      : 'text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {inv.isDue ? `${inv.dueDays}d overdue` : `${inv.dueDays}d pending`}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function PendingByPoCard({
  poGroups,
  onSelectPo,
}: {
  poGroups: PendingPoGroup[];
  onSelectPo: (group: PendingPoGroup) => void;
}) {
  const topGroups = poGroups.slice(0, 4);
  const totalPoDue = Number(
    poGroups.reduce((sum, g) => sum + g.totalDue, 0).toFixed(2),
  );
  const totalPoBills = poGroups.reduce((sum, g) => sum + g.billCount, 0);

  return (
    <section
      aria-label="Pending due PO-wise"
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col gap-3 shadow-xs"
    >
      <div>
        <h2 className="text-[14.5px] font-bold text-[var(--ink)] truncate">
          Pending Due · PO-wise
        </h2>
      </div>

      {topGroups.length === 0 ? (
        <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-6 flex flex-col items-center justify-center text-center gap-1.5">
          <CheckCircle2 className="w-7 h-7 text-emerald-500" aria-hidden="true" />
          <div className="text-[13px] font-semibold text-[var(--ink)]">
            All POs settled!
          </div>
          <div className="text-[11.5px] text-[var(--mut)]">
            Zero pending balance against purchase orders.
          </div>
        </div>
      ) : (
        <>
          <div className="divide-y divide-[var(--bd)]">
            {topGroups.map((group) => {
              return (
                <button
                  key={group.poKey}
                  type="button"
                  title={`${group.companyName} · PO Date: ${group.poDateDisplay} · Bills: ${group.invoiceNumbers.join(', ')}`}
                  onClick={() => onSelectPo(group)}
                  className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                      PO {group.poNumber}
                    </span>
                    <span className="text-[11px] font-medium font-num text-[var(--mut)] shrink-0">
                      · {group.billCount} {group.billCount === 1 ? 'bill' : 'bills'}
                    </span>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
                      {formatExactINR(group.totalDue)}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold ${
                        group.hasOverdue
                          ? 'text-rose-600 dark:text-rose-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {group.hasOverdue ? `${group.maxDueDays}d max due` : 'Unpaid'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-[var(--bd)] flex items-center justify-between gap-2 px-1.5">
            <div className="text-[12px] font-bold text-[var(--ink)]">
              Total{' '}
              <span className="font-medium font-num text-[11px] text-[var(--mut)]">
                ({poGroups.length} {poGroups.length === 1 ? 'PO' : 'POs'} · {totalPoBills}{' '}
                {totalPoBills === 1 ? 'bill' : 'bills'})
              </span>
            </div>
            <div className="text-[13.5px] font-bold font-num text-rose-600 dark:text-rose-300">
              {formatExactINR(totalPoDue)}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function PaymentsView({
  invoices,
  selectedFY,
  searchQuery,
  onSelectInvoice,
  onOpenAddModal,
}: PaymentsViewProps) {
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('pending');
  const [selectedPoKey, setSelectedPoKey] = useState<string | null>(null);
  const ledgerRef = useRef<HTMLElement>(null);

  const scoped = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY, query: searchQuery }),
    [invoices, selectedFY, searchQuery],
  );

  const kpis = useMemo(
    () => computeDashboardKPIs(scoped, 'ALL'),
    [scoped],
  );

  const pendingRows = useMemo(
    () =>
      scoped
        .filter((inv) => inv.isDue || inv.paymentReceived === null)
        .sort((a, b) => b.dueDays - a.dueDays),
    [scoped],
  );

  const poGroups = useMemo(() => groupPendingByPO(pendingRows), [pendingRows]);

  const selectedPoGroup = useMemo(
    () => poGroups.find((g) => g.poKey === selectedPoKey) ?? null,
    [poGroups, selectedPoKey],
  );

  const overdueRows = useMemo(
    () => pendingRows.filter((inv) => inv.isDue),
    [pendingRows],
  );

  const paidRows = useMemo(
    () =>
      scoped
        .filter((inv) => !inv.isDue && inv.paymentReceived !== null)
        .sort((a, b) => {
          const aDate = a.paymentReceivedDate ?? a.date;
          const bDate = b.paymentReceivedDate ?? b.date;
          return bDate.localeCompare(aDate) || b.date.localeCompare(a.date);
        }),
    [scoped],
  );

  const displayedRows = useMemo(() => {
    switch (ledgerFilter) {
      case 'pending':
        if (selectedPoGroup) {
          const ids = new Set(selectedPoGroup.invoices.map((i) => i.id));
          return pendingRows.filter((inv) => ids.has(inv.id));
        }
        return pendingRows;
      case 'po':
        return [];
      case 'overdue':
        return overdueRows;
      case 'paid':
        return paidRows;
      case 'all':
        return [...scoped].sort((a, b) => b.date.localeCompare(a.date));
    }
  }, [ledgerFilter, overdueRows, paidRows, pendingRows, scoped, selectedPoGroup]);

  function scrollToLedger(nextFilter: LedgerFilter) {
    setLedgerFilter(nextFilter);
    ledgerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleSettleTopPending() {
    if (pendingRows.length > 0) {
      onSelectInvoice(pendingRows[0]);
    } else {
      scrollToLedger('all');
    }
  }

  const filterTabs: Array<{ id: LedgerFilter; label: string; count: number }> = [
    { id: 'pending', label: 'Bill-wise Pending', count: pendingRows.length },
    { id: 'po', label: 'PO-wise Due', count: poGroups.length },
    { id: 'overdue', label: 'Overdue', count: overdueRows.length },
    { id: 'paid', label: 'Paid', count: paidRows.length },
    { id: 'all', label: 'All', count: scoped.length },
  ];

  return (
    <div className="animate-panel-in flex flex-col gap-4">
      {/* Top Hero Banner */}
      <section
        aria-label="Smart payment collection banner"
        className="relative overflow-hidden rounded-2xl px-5 sm:px-6 py-5 hero-banner text-[#1d2140] flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-24 -top-10 w-52 h-40 rounded-3xl bg-white/25 rotate-12 hidden md:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-52 -bottom-12 w-36 h-36 rounded-full bg-white/20 hidden md:block"
        />

        <div className="relative z-10 min-w-0">
          <h1 className="text-[20px] sm:text-[24px] font-bold tracking-tight leading-snug text-[#1d2140]">
            Pending payment collection
            <span className="block">makes settlement effortless.</span>
          </h1>
          <p className="mt-1.5 text-[12px] sm:text-[12.5px] font-medium text-[#2c3459]">
            Collected{' '}
            <span className="font-bold font-num text-[#1d2140]">
              {formatINR(kpis.totalReceived)}
            </span>{' '}
            ({kpis.collectionPct}%) across{' '}
            <span className="font-bold font-num text-[#1d2140]">
              {formatNumberIN(scoped.length)}
            </span>{' '}
            invoices ·{' '}
            {pendingRows.length > 0 ? (
              <>
                <span className="font-bold font-num text-[#8f1d2c]">
                  {formatINR(kpis.totalOutstanding)}
                </span>{' '}
                pending ({overdueRows.length} overdue)
              </>
            ) : (
              'all receivables settled'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={
            pendingRows.length > 0
              ? handleSettleTopPending
              : () => onOpenAddModal?.()
          }
          className="relative z-10 inline-flex items-center justify-center gap-1.5 bg-[#212849] hover:bg-[#2c3459] text-white text-[12.5px] font-bold px-5 py-2.5 rounded-full shadow-sm transition-all shrink-0 cursor-pointer"
        >
          {pendingRows.length > 0 ? 'Settle Next Bill' : 'Add Supply Invoice'}
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </section>

      {/* Top Bento Row: Balance + Bill-wise Due + PO-wise Due */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <BalanceCard
          selectedFY={selectedFY}
          totalReceived={kpis.totalReceived}
          totalOutstanding={kpis.totalOutstanding}
          collectionPct={kpis.collectionPct}
          hasPending={pendingRows.length > 0}
        />

        <PendingQueueCard
          pendingRows={pendingRows}
          onSelectInvoice={onSelectInvoice}
        />

        <PendingByPoCard
          poGroups={poGroups}
          onSelectPo={(group) => {
            setSelectedPoKey(group.poKey);
            scrollToLedger('pending');
          }}
        />
      </div>

      {/* Full Settlement Ledger Table */}
      <section
        ref={ledgerRef}
        aria-label="Settlement ledger table"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-[16px] font-bold tracking-tight text-[var(--ink)]">
              Payment Settlement Ledger
            </h2>
            <p className="text-[11.5px] text-[var(--mut)] mt-0.5">
              Click any invoice row for the centered GST &amp; payment breakdown
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {ledgerFilter === 'pending' && selectedPoGroup && (
              <button
                type="button"
                onClick={() => setSelectedPoKey(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[11px] font-bold cursor-pointer"
              >
                <span>
                  PO {selectedPoGroup.poNumber} ({selectedPoGroup.billCount} bills)
                </span>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}

            <div
              role="group"
              aria-label="Filter payment ledger"
              className="inline-flex flex-wrap bg-[var(--in)] p-0.5 rounded-xl border border-[var(--bd)] text-[11px] font-semibold"
            >
              {filterTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id !== 'pending') setSelectedPoKey(null);
                    setLedgerFilter(tab.id);
                  }}
                  aria-pressed={ledgerFilter === tab.id}
                  className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                    ledgerFilter === tab.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tab.label} ({formatNumberIN(tab.count)})
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-auto max-h-[370px] rounded-xl border border-[var(--bd)] sheet-scroll">
          {ledgerFilter === 'po' ? (
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-[var(--th)]">
                <tr className="bg-[var(--th)] border-b border-[var(--bd)] text-[var(--ink2)] text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">PO Number</th>
                  <th className="py-2.5 px-3">PO Date</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3">Pending Bills</th>
                  <th className="py-2.5 px-3 text-right">Max Aging</th>
                  <th className="py-2.5 px-3 text-right">Total PO Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {poGroups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center">
                      <div className="inline-flex flex-col items-center gap-1.5 text-[var(--mut)]">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500" aria-hidden="true" />
                        <span className="font-semibold text-[var(--ink)]">
                          No pending PO balances
                        </span>
                        <span className="text-[11.5px]">
                          All purchase order bills in {formatFYShort(selectedFY)} are settled.
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  poGroups.map((group) => (
                    <tr
                      key={group.poKey}
                      tabIndex={0}
                      onClick={() => {
                        setSelectedPoKey(group.poKey);
                        setLedgerFilter('pending');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedPoKey(group.poKey);
                          setLedgerFilter('pending');
                        }
                      }}
                      className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-num font-bold text-[var(--ink)] whitespace-nowrap">
                        PO {group.poNumber}
                      </td>
                      <td className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap">
                        {group.poDateDisplay}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-[var(--ink)] truncate max-w-[210px] block">
                          {group.companyName}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--ink2)]">
                        <span className="inline-flex items-center gap-1.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded-md bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-bold font-num text-[var(--ink)]">
                            {group.billCount} {group.billCount === 1 ? 'bill' : 'bills'}
                          </span>
                          <span className="font-num text-[11.5px]">
                            {group.invoiceNumbers.join(', ')}
                          </span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-semibold text-rose-600 dark:text-rose-300 whitespace-nowrap">
                        {group.maxDueDays}d
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-bold text-[var(--ink)] whitespace-nowrap">
                        {formatExactINR(group.totalDue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse min-w-[780px]">
              <thead className="sticky top-0 z-10 bg-[var(--th)]">
                <tr className="bg-[var(--th)] border-b border-[var(--bd)] text-[var(--ink2)] text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-2.5 px-3">Invoice No</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3">PO Number</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-right">Aging</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {displayedRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center">
                      <div className="inline-flex flex-col items-center gap-1.5 text-[var(--mut)]">
                        <CheckCircle2 className="w-7 h-7 text-emerald-500" aria-hidden="true" />
                        <span className="font-semibold text-[var(--ink)]">
                          No invoices in this view
                        </span>
                        <span className="text-[11.5px]">
                          Try switching filters or clearing the search bar ({formatFYShort(selectedFY)}).
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  displayedRows.map((inv) => {
                  const status = getInvoiceStatus(inv);
                  const amount =
                    status === 'Paid'
                      ? inv.paymentReceived ?? inv.paymentDue
                      : getOutstandingForInvoice(inv);
                  return (
                    <tr
                      key={inv.id}
                      tabIndex={0}
                      onClick={() => onSelectInvoice(inv)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectInvoice(inv);
                        }
                      }}
                      className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-3 font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                        {formatInvoiceNo(inv.invoiceNo)}
                      </td>
                      <td className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap">
                        {formatDateIN(inv.date)}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-[var(--ink)] truncate max-w-[210px] block">
                          {getCompanyName(inv.companyIndex)}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap">
                        {inv.poNumber}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num font-bold text-[var(--ink)] whitespace-nowrap">
                        {formatExactINR(amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-[var(--ink2)] font-semibold whitespace-nowrap">
                        {inv.dueDays}d
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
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
          )}
        </div>
      </section>
    </div>
  );
}
