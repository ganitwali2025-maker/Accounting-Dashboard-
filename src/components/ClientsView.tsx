import { useMemo, useState } from 'react';
import {
  Bookmark,
  Building2,
  Clock,
  IndianRupee,
  LayoutGrid,
  List,
  Search,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  computeCompanySummaries,
  filterInvoices,
  formatDateIN,
  formatFYShort,
  formatINR,
  formatNumberIN,
  type CompanySummary,
} from '../utils/invoiceMetrics.ts';

interface ClientsViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery?: string;
  financialYears: string[];
  onFYChange: (fy: string) => void;
  onOpenClientInvoices: (companyIndex: number) => void;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
}

type StatusScope = 'all' | 'overdue' | 'settled' | 'saved';
type BillingTier = 'all' | '50l' | '1cr' | '5cr';
type SortOption = 'gross' | 'collection' | 'overdue' | 'recent';

const BILLING_THRESHOLDS: Record<BillingTier, number> = {
  all: 0,
  '50l': 5_000_000,
  '1cr': 10_000_000,
  '5cr': 50_000_000,
};

function ClientCard({
  client,
  selectedFY,
  isSelected,
  isSaved,
  viewMode,
  onSelect,
  onInspectDetail,
  onToggleSave,
  onOpenLedger,
}: {
  client: CompanySummary;
  selectedFY: string;
  isSelected: boolean;
  isSaved: boolean;
  viewMode: 'grid' | 'list';
  onSelect: () => void;
  onInspectDetail: () => void;
  onToggleSave: () => void;
  onOpenLedger: () => void;
}) {
  const tags = [
    `${client.collectionPct}% Paid`,
    client.overdueCount > 0 ? `${client.overdueCount} Overdue` : 'On Track',
    formatFYShort(selectedFY),
  ];

  const cardSurface = isSelected
    ? 'bg-gradient-to-br from-[var(--navy)] to-[var(--navy-deep)] border-[var(--accent-border)] ring-1 ring-[var(--accent-border)]/45 text-white shadow-md'
    : 'bg-[var(--panel)] border-[var(--bd)] text-[var(--ink)] hover:border-[var(--accent-border)] hover:shadow-xs';

  const mutedText = isSelected ? 'text-white/80' : 'text-[var(--mut)]';
  const tagClass = isSelected
    ? 'bg-white/18 text-white border border-white/15'
    : 'bg-[var(--in)] text-[var(--ink2)] border border-[var(--bd)]';

  if (viewMode === 'list') {
    return (
      <article
        onClick={onSelect}
        className={`rounded-2xl border p-4 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardSurface}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-[14px] font-bold truncate">{client.companyName}</h2>
          </div>
          <div className={`text-[11.5px] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 ${mutedText}`}>
            <span className="font-num">{formatNumberIN(client.count)} invoices</span>
            <span>•</span>
            <span className="font-num">Gross {formatINR(client.gross)}</span>
            <span>•</span>
            <span className="font-num">Pending {formatINR(client.outstanding)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold ${tagClass}`}
            >
              {tag}
            </span>
          ))}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave();
            }}
            aria-label={isSaved ? 'Remove client bookmark' : 'Bookmark client'}
            className={`p-2 rounded-lg transition-colors cursor-pointer ${
              isSelected ? 'hover:bg-white/15 text-white' : 'hover:bg-[var(--hov)] text-[var(--mut)]'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenLedger();
            }}
            className={`px-3.5 py-2 rounded-xl text-[11.5px] font-bold transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[#f2c744] text-[#1d2140] hover:bg-[#eab82a]'
                : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
            }`}
          >
            Open Ledger
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      onClick={onSelect}
      className={`rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${cardSurface}`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-bold leading-snug line-clamp-1">
            {client.companyName}
          </h2>
          <p className={`text-[11px] truncate ${mutedText}`}>
            {formatNumberIN(client.count)} invoices · {formatNumberIN(client.qty)} qty
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          aria-label={isSaved ? 'Remove client bookmark' : 'Bookmark client'}
          className={`p-1.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
            isSelected ? 'hover:bg-white/15 text-white' : 'hover:bg-[var(--hov)] text-[var(--mut)]'
          }`}
        >
          <Bookmark
            className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* 3 Status/Metric Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        {tags.map((tag) => (
          <span
            key={tag}
            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${tagClass}`}
          >
            {tag}
          </span>
        ))}
      </div>

      {/* Key Totals */}
      <div className="space-y-1.5 text-[11.5px]">
        <div className="flex items-center gap-2">
          <IndianRupee className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} aria-hidden="true" />
          <span className="font-num font-bold">{formatINR(client.gross)}</span>
          <span className={mutedText}>· Paid {formatINR(client.received)}</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock className={`w-3.5 h-3.5 shrink-0 ${mutedText}`} aria-hidden="true" />
          <span className={mutedText}>
            Outstanding:{' '}
            <strong className={isSelected ? 'text-white font-num' : 'text-[var(--ink)] font-num'}>
              {formatINR(client.outstanding)}
            </strong>
          </span>
        </div>
        <div className={`text-[10.5px] pt-0.5 ${mutedText}`}>
          Latest {formatDateIN(client.latestDate)} ·{' '}
          <span className={isSelected ? 'text-[#f8da72] font-semibold' : 'text-[var(--accent-soft-fg)] font-semibold'}>
            {formatNumberIN(client.paidCount)} Settled
          </span>
        </div>
      </div>

      {/* Bottom 2 Action Buttons */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onInspectDetail();
          }}
          className={`py-2 px-2.5 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer ${
            isSelected
              ? 'bg-white/18 hover:bg-white/25 text-white'
              : 'bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)]'
          }`}
        >
          Detail Info
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLedger();
          }}
          className={`py-2 px-2.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
            isSelected
              ? 'bg-[#f2c744] text-[#1d2140] hover:bg-[#eab82a] shadow-xs'
              : 'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]'
          }`}
        >
          Open Ledger
        </button>
      </div>
    </article>
  );
}

export function ClientsView({
  invoices,
  selectedFY,
  searchQuery = '',
  financialYears,
  onFYChange,
  onOpenClientInvoices,
  onSelectInvoice,
}: ClientsViewProps) {
  const [localQuery, setLocalQuery] = useState('');
  const [statusScope, setStatusScope] = useState<StatusScope>('all');
  const [billingTier, setBillingTier] = useState<BillingTier>('all');
  const [sortBy, setSortBy] = useState<SortOption>('gross');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [selectedClientIdx, setSelectedClientIdx] = useState<number | null>(null);

  const combinedQuery = (localQuery || searchQuery).trim();

  const scopedInvoices = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY }),
    [invoices, selectedFY],
  );

  const allClients = useMemo(
    () => computeCompanySummaries(scopedInvoices, 'ALL'),
    [scopedInvoices],
  );

  const filteredClients = useMemo(() => {
    const q = combinedQuery.toLowerCase();
    const minGross = BILLING_THRESHOLDS[billingTier];

    const list = allClients.filter((c) => {
      if (q && !c.companyName.toLowerCase().includes(q) && !c.initials.toLowerCase().includes(q)) {
        return false;
      }
      if (statusScope === 'overdue' && c.overdueCount === 0) return false;
      if (statusScope === 'settled' && c.overdueCount > 0) return false;
      if (statusScope === 'saved' && !savedIds.includes(c.companyIndex)) return false;
      if (c.gross < minGross) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'gross':
          return b.gross - a.gross;
        case 'collection':
          return b.collectionPct - a.collectionPct;
        case 'overdue':
          return b.overdueCount - a.overdueCount || b.outstanding - a.outstanding;
        case 'recent':
          return b.latestDate.localeCompare(a.latestDate);
      }
    });
  }, [allClients, billingTier, combinedQuery, savedIds, sortBy, statusScope]);

  const activeClient = useMemo(() => {
    if (
      selectedClientIdx !== null &&
      filteredClients.some((c) => c.companyIndex === selectedClientIdx)
    ) {
      return filteredClients.find((c) => c.companyIndex === selectedClientIdx) ?? null;
    }
    return filteredClients[0] ?? null;
  }, [filteredClients, selectedClientIdx]);

  const latestBillByCompany = useMemo(() => {
    const map = new Map<number, InvoiceRecord>();
    const sorted = [...scopedInvoices].sort((a, b) => {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return b.date.localeCompare(a.date);
    });
    for (const inv of sorted) {
      if (!map.has(inv.companyIndex)) {
        map.set(inv.companyIndex, inv);
      }
    }
    return map;
  }, [scopedInvoices]);

  const totalShownInvoices = filteredClients.reduce((sum, c) => sum + c.count, 0);

  function handleClearFilters() {
    setLocalQuery('');
    setStatusScope('all');
    setBillingTier('all');
    setSortBy('gross');
    onFYChange('ALL');
  }

  function toggleSaved(companyIndex: number) {
    setSavedIds((prev) =>
      prev.includes(companyIndex)
        ? prev.filter((id) => id !== companyIndex)
        : [...prev, companyIndex],
    );
  }

  return (
    <div className="animate-panel-in flex flex-col gap-4">
      {/* Top Filter Toolbar */}
      <section
        aria-label="Filter client accounts"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-2.5 shadow-xs flex flex-wrap items-center gap-2"
      >
        {/* Client search input */}
        <div className="relative flex-1 min-w-[170px]">
          <Search
            className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Search client name..."
            aria-label="Search client name"
            className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl pl-8 pr-3 py-2 text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)]"
          />
        </div>

        {/* FY Filter */}
        <select
          aria-label="Filter by financial year"
          value={selectedFY}
          onChange={(e) => onFYChange(e.target.value)}
          className="bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
        >
          <option value="ALL" className="bg-[var(--panel)] text-[var(--ink)]">
            All Financial Years
          </option>
          {financialYears.map((fy) => (
            <option
              key={fy}
              value={fy}
              className="bg-[var(--panel)] text-[var(--ink)]"
            >
              {formatFYShort(fy)}
            </option>
          ))}
        </select>

        {/* Status Scope */}
        <select
          aria-label="Filter by ledger status"
          value={statusScope}
          onChange={(e) => setStatusScope(e.target.value as StatusScope)}
          className="bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
        >
          <option value="all" className="bg-[var(--panel)] text-[var(--ink)]">
            All Accounts
          </option>
          <option value="overdue" className="bg-[var(--panel)] text-[var(--ink)]">
            With Overdue Bills
          </option>
          <option value="settled" className="bg-[var(--panel)] text-[var(--ink)]">
            Zero Overdue
          </option>
          <option value="saved" className="bg-[var(--panel)] text-[var(--ink)]">
            Bookmarked ({savedIds.length})
          </option>
        </select>

        {/* Billing Tier */}
        <select
          aria-label="Filter by gross billing tier"
          value={billingTier}
          onChange={(e) => setBillingTier(e.target.value as BillingTier)}
          className="bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
        >
          <option value="all" className="bg-[var(--panel)] text-[var(--ink)]">
            Any Gross Volume
          </option>
          <option value="50l" className="bg-[var(--panel)] text-[var(--ink)]">
            ₹50L+ Gross
          </option>
          <option value="1cr" className="bg-[var(--panel)] text-[var(--ink)]">
            ₹1 Cr+ Gross
          </option>
          <option value="5cr" className="bg-[var(--panel)] text-[var(--ink)]">
            ₹5 Cr+ Gross
          </option>
        </select>

        <button
          type="button"
          onClick={handleClearFilters}
          className="px-3.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
        >
          Clear All
        </button>

        <button
          type="button"
          disabled={!activeClient}
          onClick={() => {
            if (activeClient) onOpenClientInvoices(activeClient.companyIndex);
          }}
          className="px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          View Ledger
        </button>
      </section>

      {/* Full-Width Client Directory */}
      <div className="flex flex-col gap-3 min-w-0">
          {/* Result Count + Sort + View Mode Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
            <p className="text-[12.5px] font-medium text-[var(--mut)]">
              Showing Result :{' '}
              <strong className="text-[var(--accent-soft-fg)] font-num">
                {filteredClients.length}
              </strong>{' '}
              Clients ·{' '}
              <strong className="text-[var(--accent-soft-fg)] font-num">
                {formatNumberIN(totalShownInvoices)}
              </strong>{' '}
              Invoices in{' '}
              <span className="text-[var(--accent-soft-fg)] font-semibold">
                {formatFYShort(selectedFY)}
              </span>
            </p>

            <div className="flex items-center gap-2">
              <select
                aria-label="Sort clients"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-[var(--panel)] border border-[var(--bd)] rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer"
              >
                <option value="gross" className="bg-[var(--panel)] text-[var(--ink)]">
                  Highest Gross
                </option>
                <option value="collection" className="bg-[var(--panel)] text-[var(--ink)]">
                  Collection Rate
                </option>
                <option value="overdue" className="bg-[var(--panel)] text-[var(--ink)]">
                  Most Overdue
                </option>
                <option value="recent" className="bg-[var(--panel)] text-[var(--ink)]">
                  Latest Activity
                </option>
              </select>

              <div className="inline-flex bg-[var(--panel)] border border-[var(--bd)] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {filteredClients.length === 0 ? (
            <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-10 text-center flex flex-col items-center gap-2">
              <Building2 className="w-8 h-8 text-[var(--accent-soft-fg)]" aria-hidden="true" />
              <div className="text-[14px] font-bold text-[var(--ink)]">
                No matching clients found
              </div>
              <p className="text-[12px] text-[var(--mut)]">
                Try clearing your filters or selecting All Financial Years.
              </p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-1 px-4 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5'
                  : 'flex flex-col gap-3'
              }
            >
              {filteredClients.map((client) => (
                <ClientCard
                  key={client.companyIndex}
                  client={client}
                  selectedFY={selectedFY}
                  isSelected={activeClient?.companyIndex === client.companyIndex}
                  isSaved={savedIds.includes(client.companyIndex)}
                  viewMode={viewMode}
                  onSelect={() => setSelectedClientIdx(client.companyIndex)}
                  onInspectDetail={() => {
                    setSelectedClientIdx(client.companyIndex);
                    const bill = latestBillByCompany.get(client.companyIndex);
                    if (bill && onSelectInvoice) {
                      onSelectInvoice(bill);
                    } else {
                      onOpenClientInvoices(client.companyIndex);
                    }
                  }}
                  onToggleSave={() => toggleSaved(client.companyIndex)}
                  onOpenLedger={() => onOpenClientInvoices(client.companyIndex)}
                />
              ))}
            </div>
          )}
      </div>
    </div>
  );
}
