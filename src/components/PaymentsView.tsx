import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { ClientProfile } from '../utils/clientDirectory.ts';
import {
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
  type PendingPoGroup,
} from '../utils/invoiceMetrics.ts';
import {
  computePartyGroupSummaries,
  type PartyGroupId,
  type PartyGroupSummary,
} from '../utils/partyGroups.ts';
import type { NavTab } from './DashboardView.tsx';
import type { FxRateMap, TaxRates } from '../utils/appSettings.ts';

interface PaymentsViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  customClients?: ClientProfile[];
  fxRates?: FxRateMap;
  taxRates?: TaxRates;
  onSelectInvoice: (inv: InvoiceRecord) => void;
  onMarkPaid: (invoiceId: string) => void;
  onNavigate?: (tab: NavTab) => void;
  onOpenAddModal?: () => void;
  onOpenCompanyInvoices?: (companyIndex: number) => void;
}

type GroupFilter = 'ALL' | PartyGroupId;

function BalanceCard({
  scopeLabel,
  selectedFY,
  totalReceived,
  totalOutstanding,
  collectionPct,
  hasPending,
}: {
  scopeLabel: string;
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
      <div className="relative overflow-hidden rounded-2xl p-4 bank-card-surface text-white flex flex-col justify-between gap-3.5 border border-white/15 shadow-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-12 w-44 h-44 rounded-full bg-amber-300/15 blur-xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-8 -bottom-14 w-40 h-40 rounded-full bg-black/20"
        />

        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-white text-[#9b2213] font-extrabold text-[15px] italic grid place-items-center shadow-xs">
              i
            </span>
            <div className="leading-tight">
              <div className="text-[13px] font-extrabold tracking-wide text-white">
                ICICI Bank
              </div>
              <div className="text-[8.5px] font-semibold uppercase tracking-[0.14em] text-amber-100/85 truncate max-w-[140px]">
                {scopeLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold text-white/85 font-num">
              {formatFYShort(selectedFY)}
            </span>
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

        <div className="relative z-10 flex items-center justify-between gap-3">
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
  groupCode,
  rows30Plus,
  onSelectInvoice,
}: {
  groupCode: string;
  rows30Plus: InvoiceRecord[];
  onSelectInvoice: (inv: InvoiceRecord) => void;
}) {
  return (
    <section
      aria-label={`${groupCode} pending due bill-wise 30 plus days`}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
    >
      <div className="px-4 py-2.5 bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
          Pending Due · Bill-wise (30+ Days)
        </h3>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/60 dark:bg-black/20 shrink-0 font-num">
          {rows30Plus.length} {rows30Plus.length === 1 ? 'bill' : 'bills'}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        {rows30Plus.length === 0 ? (
          <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[150px]">
            <CheckCircle2 className="w-6 h-6 text-[var(--pastel-sage-fg)]" aria-hidden="true" />
            <div className="text-[12.5px] font-semibold text-[var(--ink)]">
              No 30+ day pending bills in {groupCode}
            </div>
            <div className="text-[11px] text-[var(--mut)]">
              Zero open or overdue bills aged 30+ days for this group.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[var(--bd)] max-h-[245px] overflow-y-auto sheet-scroll">
            {rows30Plus.map((inv) => {
              const partyName = inv.companyName?.trim() || getCompanyName(inv.companyIndex);
              return (
                <button
                  key={inv.id}
                  type="button"
                  title={`${partyName} · PO ${inv.poNumber}`}
                  onClick={() => onSelectInvoice(inv)}
                  className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-[var(--ink)] truncate">
                      {formatInvoiceNo(inv.invoiceNo)}
                    </div>
                    <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[230px]">
                      {partyName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
                      {formatExactINR(getOutstandingForInvoice(inv))}
                    </div>
                    <div
                      className={`text-[10.5px] font-semibold ${
                        inv.isDue
                          ? 'text-[var(--pastel-rose-fg)]'
                          : 'text-[var(--pastel-honey-fg)]'
                      }`}
                    >
                      {inv.isDue
                        ? `${getLiveDueDays(inv)}d overdue`
                        : `${getLiveDueDays(inv)}d pending`}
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

function PendingByPoCard({
  groupCode,
  poGroups,
  totalPoDue,
  totalPoBills,
  onSelectPo,
}: {
  groupCode: string;
  poGroups: PendingPoGroup[];
  totalPoDue: number;
  totalPoBills: number;
  onSelectPo: (group: PendingPoGroup) => void;
}) {
  return (
    <section
      aria-label={`${groupCode} pending due PO-wise 30 plus days`}
      className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
    >
      <div className="px-4 py-2.5 bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
        <h3 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
          Pending Due · PO-wise (30+ Days)
        </h3>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/60 dark:bg-black/20 shrink-0 font-num">
          {poGroups.length} {poGroups.length === 1 ? 'PO' : 'POs'}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        {poGroups.length === 0 ? (
          <div className="flex-1 rounded-xl bg-[var(--in)] border border-[var(--bd)] p-5 flex flex-col items-center justify-center text-center gap-1.5 min-h-[150px]">
            <CheckCircle2 className="w-6 h-6 text-[var(--pastel-sage-fg)]" aria-hidden="true" />
            <div className="text-[12.5px] font-semibold text-[var(--ink)]">
              No 30+ day pending POs in {groupCode}
            </div>
            <div className="text-[11px] text-[var(--mut)]">
              Zero pending PO balances at 30+ days for this group.
            </div>
          </div>
        ) : (
          <>
            <div className="divide-y divide-[var(--bd)] max-h-[210px] overflow-y-auto sheet-scroll">
              {poGroups.map((group) => (
                <button
                  key={group.poKey}
                  type="button"
                  title={`${group.companyName} · PO Date: ${group.poDateDisplay} · Bills: ${group.invoiceNumbers.join(', ')}`}
                  onClick={() => onSelectPo(group)}
                  className="w-full text-left hover:bg-[var(--hov)] px-1.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer first:pt-1 last:pb-1"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                      PO {group.poNumber}{' '}
                      <span className="font-normal text-[11px] text-[var(--mut)]">
                        · {group.billCount} {group.billCount === 1 ? 'bill' : 'bills'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[230px]">
                      {group.companyName}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
                      {formatExactINR(group.totalDue)}
                    </div>
                    <div className="text-[10.5px] font-semibold text-[var(--pastel-rose-fg)]">
                      {group.maxDueDays}d max due
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2.5 border-t border-[var(--bd)] flex items-center justify-between gap-2 text-[12px]">
              <span className="font-bold text-[var(--ink)]">
                Total{' '}
                <span className="font-normal text-[11px] text-[var(--mut)]">
                  ({poGroups.length} {poGroups.length === 1 ? 'PO' : 'POs'} · {totalPoBills}{' '}
                  {totalPoBills === 1 ? 'bill' : 'bills'})
                </span>
              </span>
              <span className="font-bold font-num text-[var(--pastel-rose-fg)]">
                {formatExactINR(totalPoDue)}
              </span>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function PartyGroupCardBlock({
  summary,
  onSelectInvoice,
  onSelectPo,
}: {
  summary: PartyGroupSummary;
  onSelectInvoice: (inv: InvoiceRecord) => void;
  onSelectPo: (groupCode: string, poGroup: PendingPoGroup) => void;
}) {
  const { group, parties } = summary;
  const has30Plus = summary.totalPending30PlusBills > 0;

  return (
    <section
      aria-label={`${group.code} party group receivables`}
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
          <div className="px-3 py-1.5 rounded-xl bg-[var(--in)] border border-[var(--bd)] text-right">
            <div className="text-[10px] font-medium text-[var(--mut)] uppercase tracking-wider">
              Collected
            </div>
            <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
              {formatINR(summary.totalReceived)}
            </div>
          </div>
          <div
            className={`px-3 py-1.5 rounded-xl border text-right ${
              has30Plus
                ? 'bg-[var(--pastel-rose-bg)] border-rose-500/25'
                : 'bg-[var(--pastel-sage-bg)] border-emerald-500/20'
            }`}
          >
            <div
              className={`text-[10px] font-bold uppercase tracking-wider ${
                has30Plus ? 'text-[var(--pastel-rose-fg)]' : 'text-[var(--pastel-sage-fg)]'
              }`}
            >
              30+ Days Due
            </div>
            <div
              className={`text-[12.5px] font-bold font-num ${
                has30Plus ? 'text-[var(--pastel-rose-fg)]' : 'text-[var(--pastel-sage-fg)]'
              }`}
            >
              {formatExactINR(summary.totalPending30PlusDue)}
            </div>
          </div>
        </div>
      </div>

      {/* Group-specific Bill-wise & PO-wise Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <PendingQueueCard
          groupCode={group.code}
          rows30Plus={summary.pendingRows30Plus}
          onSelectInvoice={onSelectInvoice}
        />

        <PendingByPoCard
          groupCode={group.code}
          poGroups={summary.poGroups30Plus}
          totalPoDue={summary.totalPending30PlusDue}
          totalPoBills={summary.totalPending30PlusBills}
          onSelectPo={(po) => onSelectPo(group.code, po)}
        />
      </div>
    </section>
  );
}

export function PaymentsView({
  invoices,
  selectedFY,
  searchQuery,
  customClients = [],
  onSelectInvoice,
}: PaymentsViewProps) {
  const [activeGroup, setActiveGroup] = useState<GroupFilter>('ALL');
  const [inspectedPoModal, setInspectedPoModal] = useState<{
    groupCode: string;
    poGroup: PendingPoGroup;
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

  const activeSummary = useMemo(() => {
    if (activeGroup === 'ALL') {
      const totalReceived = Number(
        groupSummaries.reduce((s, g) => s + g.totalReceived, 0).toFixed(2),
      );
      const totalOutstanding = Number(
        groupSummaries.reduce((s, g) => s + g.totalOutstanding, 0).toFixed(2),
      );
      const total30PlusDue = Number(
        groupSummaries.reduce((s, g) => s + g.totalPending30PlusDue, 0).toFixed(2),
      );
      const total30PlusBills = groupSummaries.reduce(
        (s, g) => s + g.totalPending30PlusBills,
        0,
      );
      const total30PlusPos = groupSummaries.reduce(
        (s, g) => s + g.poGroups30Plus.length,
        0,
      );
      const grossBilled = totalReceived + totalOutstanding;
      const collectionPct =
        grossBilled > 0 ? Math.round((totalReceived / grossBilled) * 100) : 0;

      return {
        label: 'ALL PARTY GROUPS',
        totalReceived,
        totalOutstanding,
        collectionPct,
        hasPending: totalOutstanding > 0,
        total30PlusDue,
        total30PlusBills,
        total30PlusPos,
      };
    }

    const found = groupSummaries.find((g) => g.group.id === activeGroup);
    return {
      label: found ? `${found.group.code} GROUP` : 'GROUP',
      totalReceived: found?.totalReceived ?? 0,
      totalOutstanding: found?.totalOutstanding ?? 0,
      collectionPct: found?.collectionPct ?? 0,
      hasPending: (found?.totalOutstanding ?? 0) > 0,
      total30PlusDue: found?.totalPending30PlusDue ?? 0,
      total30PlusBills: found?.totalPending30PlusBills ?? 0,
      total30PlusPos: found?.poGroups30Plus.length ?? 0,
    };
  }, [activeGroup, groupSummaries]);

  const visibleGroupCards = useMemo(
    () =>
      activeGroup === 'ALL'
        ? groupSummaries
        : groupSummaries.filter((g) => g.group.id === activeGroup),
    [activeGroup, groupSummaries],
  );

  return (
    <div className="animate-panel-in flex flex-col gap-4 pb-2">
      {/* Party Group Switcher Pills */}
      <section
        aria-label="Filter by party group"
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
                {g.totalPending30PlusDue > 0 ? (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-num ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)]'
                    }`}
                  >
                    {formatINR(g.totalPending30PlusDue)}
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
      </section>

      {/* Top Bento Row: ICICI Bank Card + Group-wise Summary Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <div className="xl:col-span-4 flex flex-col [&>section]:flex-1">
          <BalanceCard
            scopeLabel={activeSummary.label}
            selectedFY={selectedFY}
            totalReceived={activeSummary.totalReceived}
            totalOutstanding={activeSummary.totalOutstanding}
            collectionPct={activeSummary.collectionPct}
            hasPending={activeSummary.hasPending}
          />
        </div>

        <section
          aria-label="Sundry Debtors group summary"
          className="xl:col-span-8 bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden flex flex-col shadow-xs"
        >
          <div className="px-4 py-2.5 bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
            <h2 className="text-[11.5px] font-bold uppercase tracking-wider truncate">
              Party Group-wise Payment Due Summary (30+ Days)
            </h2>
            <span className="text-[10.5px] font-bold font-num shrink-0">
              {groupSummaries.length} Groups
            </span>
          </div>

          <div className="overflow-x-auto flex-1 flex flex-col justify-between">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-[var(--bd)] text-[var(--mut)] text-[10.5px] font-bold uppercase tracking-wider bg-[var(--in)]/60">
                  <th className="py-2 px-3.5">Party Group</th>
                  <th className="py-2 px-3 text-right">Parties</th>
                  <th className="py-2 px-3 text-right">POs (30+d)</th>
                  <th className="py-2 px-3 text-right">Bills (30+d)</th>
                  <th className="py-2 px-3.5 text-right">Payment Due (30+ Days)</th>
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
                        {formatNumberIN(g.poGroups30Plus.length)}
                      </td>
                      <td className="py-2 px-3 text-right font-num font-semibold text-[var(--ink2)]">
                        {formatNumberIN(g.totalPending30PlusBills)}
                      </td>
                      <td
                        className={`py-2 px-3.5 text-right font-num font-bold whitespace-nowrap ${
                          g.totalPending30PlusDue > 0
                            ? 'text-[var(--pastel-rose-fg)]'
                            : 'text-[var(--mut)]'
                        }`}
                      >
                        {g.totalPending30PlusDue > 0
                          ? formatExactINR(g.totalPending30PlusDue)
                          : '₹0'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[var(--bd)] bg-[var(--pastel-honey-bg)]/55 text-[12px] font-bold">
                  <td className="py-2.5 px-3.5 text-[var(--ink)]" colSpan={2}>
                    TOTAL ACROSS ALL GROUPS
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-[var(--ink)]">
                    {formatNumberIN(
                      groupSummaries.reduce((s, g) => s + g.poGroups30Plus.length, 0),
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-[var(--ink)]">
                    {formatNumberIN(
                      groupSummaries.reduce((s, g) => s + g.totalPending30PlusBills, 0),
                    )}
                  </td>
                  <td className="py-2.5 px-3.5 text-right font-num text-[var(--pastel-rose-fg)]">
                    {formatExactINR(
                      Number(
                        groupSummaries
                          .reduce((s, g) => s + g.totalPending30PlusDue, 0)
                          .toFixed(2),
                      ),
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </div>

      {/* Separate Cards Per Group */}
      <div className="flex flex-col gap-4">
        {visibleGroupCards.map((summary) => (
          <PartyGroupCardBlock
            key={summary.group.id}
            summary={summary}
            onSelectInvoice={onSelectInvoice}
            onSelectPo={(groupCode, poGroup) =>
              setInspectedPoModal({ groupCode, poGroup })
            }
          />
        ))}
      </div>

      {/* Centered PO Bills Modal when clicking a PO row inside any group card */}
      {inspectedPoModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="po-group-bills-title"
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
                    <span className="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[10.5px] font-bold">
                      {inspectedPoModal.groupCode}
                    </span>
                    <span className="text-[11px] font-num text-[var(--mut)]">
                      PO Date: {inspectedPoModal.poGroup.poDateDisplay}
                    </span>
                  </div>
                  <h2
                    id="po-group-bills-title"
                    className="mt-1 text-[16px] font-bold font-num text-[var(--ink)] truncate"
                  >
                    PO {inspectedPoModal.poGroup.poNumber} ·{' '}
                    {inspectedPoModal.poGroup.billCount}{' '}
                    {inspectedPoModal.poGroup.billCount === 1 ? 'bill' : 'bills'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedPoModal(null)}
                  aria-label="Close PO bills breakdown"
                  className="p-1.5 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 space-y-3">
                <div className="divide-y divide-[var(--bd)] max-h-[55vh] overflow-y-auto sheet-scroll rounded-xl border border-[var(--bd)]">
                  {inspectedPoModal.poGroup.invoices.map((inv) => {
                    const status = getInvoiceStatus(inv);
                    const dueDays = getLiveDueDays(inv);
                    return (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => {
                          setInspectedPoModal(null);
                          onSelectInvoice(inv);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-[var(--hov)] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold font-num text-[var(--ink)] truncate">
                            {formatInvoiceNo(inv.invoiceNo)}
                          </div>
                          <div className="text-[11px] text-[var(--mut)] truncate">
                            {formatDateIN(inv.date)} · {inv.companyName?.trim() || getCompanyName(inv.companyIndex)}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[12.5px] font-bold font-num text-[var(--ink)]">
                            {formatExactINR(getOutstandingForInvoice(inv))}
                          </div>
                          <div className="text-[10.5px] font-semibold text-[var(--pastel-rose-fg)]">
                            {dueDays}d {status === 'Due' ? 'overdue' : 'pending'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] text-[12px] font-bold">
                  <span>PO Total Due (30+ Days)</span>
                  <span className="font-num">
                    {formatExactINR(inspectedPoModal.poGroup.totalDue)}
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
