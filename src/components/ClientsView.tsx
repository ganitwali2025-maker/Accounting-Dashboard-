import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Building2,
  Check,
  Clock,
  IndianRupee,
  LayoutGrid,
  List,
  MapPin,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  mergeClientsWithSummaries,
  type ClientProfile,
  type CreateClientInput,
} from '../utils/clientDirectory.ts';
import {
  computeCompanySummaries,
  filterInvoices,
  formatDateIN,
  formatFYShort,
  formatINR,
  formatNumberIN,
  getCompanyName,
  type CompanySummary,
} from '../utils/invoiceMetrics.ts';
import { PartyLedgerView } from './PartyLedgerView.tsx';

interface ClientsViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery?: string;
  financialYears: string[];
  onFYChange: (fy: string) => void;
  onOpenClientInvoices: (companyIndex: number) => void;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onLedgerPartyChange?: (partyName: string | null) => void;
  customClients?: ClientProfile[];
  onCreateClient?: (
    input: CreateClientInput,
  ) => { ok: true; created: ClientProfile } | { ok: false; error: string };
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
  profile,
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
  profile?: ClientProfile;
  selectedFY: string;
  isSelected: boolean;
  isSaved: boolean;
  viewMode: 'grid' | 'list';
  onSelect: () => void;
  onInspectDetail: () => void;
  onToggleSave: () => void;
  onOpenLedger: () => void;
}) {
  const tags =
    client.count === 0
      ? ['New Client', '0 Invoices', formatFYShort(selectedFY)]
      : [
          `${client.collectionPct}% Paid`,
          client.overdueCount > 0 ? `${client.overdueCount} Overdue` : 'On Track',
          formatFYShort(selectedFY),
        ];

  const cardSurface = isSelected
    ? 'bg-[var(--panel)] border-[var(--accent)] ring-2 ring-[var(--accent)]/18 text-[var(--ink)] shadow-md'
    : 'bg-[var(--panel)] border-[var(--bd)] text-[var(--ink)] hover:border-[var(--accent-border)] hover:shadow-xs';

  const mutedText = 'text-[var(--mut)]';
  const tagClass = isSelected
    ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] border border-[var(--accent-border)]/45'
    : 'bg-[var(--in)] text-[var(--ink2)] border border-[var(--bd)]';

  if (viewMode === 'list') {
    return (
      <article
        onClick={onSelect}
        className={`rounded-[4px] border p-4 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cardSurface}`}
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
              className={`px-2.5 py-1 rounded-[4px] text-[10.5px] font-semibold ${tagClass}`}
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
            className={`p-2 rounded-[4px] transition-colors cursor-pointer ${
              isSelected ? 'hover:bg-[var(--hov)] text-[var(--accent)]' : 'hover:bg-[var(--hov)] text-[var(--mut)]'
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
            className="px-3.5 py-2 rounded-[4px] text-[11.5px] font-bold transition-colors cursor-pointer bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]"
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
      className={`rounded-[4px] border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3.5 ${cardSurface}`}
    >
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-[13.5px] font-bold leading-snug line-clamp-1">
            {client.companyName}
          </h2>
          <p className={`text-[11px] truncate ${mutedText}`}>
            {formatNumberIN(client.count)} invoices · {formatNumberIN(client.qty)} qty
            {profile?.cityState ? ` · ${profile.cityState}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          aria-label={isSaved ? 'Remove client bookmark' : 'Bookmark client'}
          className={`p-1.5 rounded-[4px] transition-colors shrink-0 cursor-pointer ${
            isSelected ? 'hover:bg-[var(--hov)] text-[var(--accent)]' : 'hover:bg-[var(--hov)] text-[var(--mut)]'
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
            <strong className="text-[var(--ink)] font-num">
              {formatINR(client.outstanding)}
            </strong>
          </span>
        </div>
        <div className={`text-[10.5px] pt-0.5 ${mutedText}`}>
          {client.count === 0 ? (
            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Added {formatDateIN(client.latestDate)}</span>
              {profile?.gstin && <span>· GSTIN {profile.gstin}</span>}
              {profile?.phone && <span>· {profile.phone}</span>}
            </span>
          ) : (
            <>
              Latest {formatDateIN(client.latestDate)} ·{' '}
              <span className="text-[var(--accent-soft-fg)] font-semibold">
                {formatNumberIN(client.paidCount)} Settled
              </span>
            </>
          )}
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
          className="py-2 px-2.5 rounded-[4px] text-[11px] font-semibold transition-colors cursor-pointer bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)]"
        >
          Detail Info
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLedger();
          }}
          className="py-2 px-2.5 rounded-[4px] text-[11px] font-bold transition-colors cursor-pointer bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)]"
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
  onLedgerPartyChange,
  customClients = [],
  onCreateClient,
}: ClientsViewProps) {
  const [localQuery, setLocalQuery] = useState('');
  const [statusScope, setStatusScope] = useState<StatusScope>('all');
  const [billingTier, setBillingTier] = useState<BillingTier>('all');
  const [sortBy, setSortBy] = useState<SortOption>('gross');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [savedIds, setSavedIds] = useState<number[]>([]);
  const [selectedClientIdx, setSelectedClientIdx] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newGstin, setNewGstin] = useState('');
  const [newCityState, setNewCityState] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [createError, setCreateError] = useState('');
  const [clientBanner, setClientBanner] = useState('');
  const [inspectProfile, setInspectProfile] = useState<ClientProfile | null>(null);
  const [ledgerCompanyIdx, setLedgerCompanyIdx] = useState<number | null>(null);

  const combinedQuery = (localQuery || searchQuery).trim();

  const scopedInvoices = useMemo(
    () => filterInvoices(invoices, { fy: selectedFY }),
    [invoices, selectedFY],
  );

  const profileByCompanyIdx = useMemo(() => {
    const map = new Map<number, ClientProfile>();
    for (const c of customClients) {
      map.set(c.companyIndex, c);
    }
    return map;
  }, [customClients]);

  useEffect(() => {
    if (!onLedgerPartyChange) return;
    if (ledgerCompanyIdx === null) {
      onLedgerPartyChange(null);
      return;
    }
    const profile = profileByCompanyIdx.get(ledgerCompanyIdx);
    const partyName = profile?.name || getCompanyName(ledgerCompanyIdx);
    onLedgerPartyChange(partyName);
    return () => {
      onLedgerPartyChange(null);
    };
  }, [ledgerCompanyIdx, profileByCompanyIdx, onLedgerPartyChange]);

  const allClients = useMemo(
    () =>
      mergeClientsWithSummaries(
        computeCompanySummaries(scopedInvoices, 'ALL'),
        customClients,
      ),
    [scopedInvoices, customClients],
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

  function openCreateClientModal() {
    setCreateError('');
    setNewName('');
    setNewContact('');
    setNewPhone('');
    setNewEmail('');
    setNewGstin('');
    setNewCityState('');
    setNewNotes('');
    setCreateOpen(true);
  }

  function handleSubmitCreateClient(e: React.FormEvent) {
    e.preventDefault();
    if (!onCreateClient) return;
    setCreateError('');
    const res = onCreateClient({
      name: newName,
      contactPerson: newContact,
      phone: newPhone,
      email: newEmail,
      gstin: newGstin,
      cityState: newCityState,
      notes: newNotes,
    });
    if ('error' in res) {
      setCreateError(res.error);
      return;
    }
    setCreateOpen(false);
    setSelectedClientIdx(res.created.companyIndex);
    setClientBanner(
      `Client "${res.created.name}" created — ready in Client, Sale A/C, and Add Payment.`,
    );
    window.setTimeout(() => setClientBanner(''), 4000);
  }

  if (ledgerCompanyIdx !== null) {
    const profile = profileByCompanyIdx.get(ledgerCompanyIdx);
    const partyName = profile?.name || getCompanyName(ledgerCompanyIdx);
    return (
      <PartyLedgerView
        companyIndex={ledgerCompanyIdx}
        companyName={partyName}
        profile={profile}
        invoices={invoices}
        selectedFY={selectedFY}
        financialYears={financialYears}
        onFYChange={onFYChange}
        onBack={() => setLedgerCompanyIdx(null)}
        onSelectInvoice={onSelectInvoice}
        onOpenSaleRegister={() => onOpenClientInvoices(ledgerCompanyIdx)}
      />
    );
  }

  return (
    <div className="animate-panel-in flex flex-col gap-4">
      {/* Top Filter Toolbar */}
      <section
        aria-label="Filter client accounts"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-2.5 shadow-xs flex flex-wrap items-center gap-2"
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
            className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] pl-8 pr-3 py-2 text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)]"
          />
        </div>

        {/* FY Filter */}
        <select
          aria-label="Filter by financial year"
          value={selectedFY}
          onChange={(e) => onFYChange(e.target.value)}
          className="bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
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
          className="bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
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
          className="bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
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
          className="px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
        >
          Clear All
        </button>

        {onCreateClient && (
          <button
            type="button"
            onClick={openCreateClientModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Create Client
          </button>
        )}

        <button
          type="button"
          disabled={!activeClient}
          onClick={() => {
            if (activeClient) setLedgerCompanyIdx(activeClient.companyIndex);
          }}
          className="px-4 py-2 rounded-[4px] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] hover:opacity-90 text-[12px] font-bold transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          View Ledger
        </button>
      </section>

      {clientBanner && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-[4px] bg-emerald-500/12 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[12px] font-semibold flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{clientBanner}</span>
        </div>
      )}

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
                className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer"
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

              <div className="inline-flex bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-0.5">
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
            <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-10 text-center flex flex-col items-center gap-2">
              <Building2 className="w-8 h-8 text-[var(--accent-soft-fg)]" aria-hidden="true" />
              <div className="text-[14px] font-bold text-[var(--ink)]">
                No matching clients found
              </div>
              <p className="text-[12px] text-[var(--mut)]">
                Try clearing your filters or selecting All Financial Years.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-4 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[var(--ink)] text-[12px] font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
                {onCreateClient && (
                  <button
                    type="button"
                    onClick={openCreateClientModal}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    Create Client
                  </button>
                )}
              </div>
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
                  profile={profileByCompanyIdx.get(client.companyIndex)}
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
                      const custom = profileByCompanyIdx.get(client.companyIndex);
                      if (custom) {
                        setInspectProfile(custom);
                      } else {
                        onOpenClientInvoices(client.companyIndex);
                      }
                    }
                  }}
                  onToggleSave={() => toggleSaved(client.companyIndex)}
                  onOpenLedger={() => setLedgerCompanyIdx(client.companyIndex)}
                />
              ))}
            </div>
          )}
      </div>

      {/* Create Client Modal */}
      {createOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-client-title"
            onClick={() => setCreateOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[90vh] overflow-y-auto sheet-scroll rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-2xl animate-panel-in"
            >
              <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="create-client-title" className="text-[16px] font-bold text-[var(--ink)]">
                      Create New Client
                    </h2>
                    <p className="text-[11px] text-[var(--mut)]">
                      Add a new buyer/company to Client directory &amp; invoice dropdowns
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  aria-label="Close create client modal"
                  className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitCreateClient} className="p-5 space-y-3.5">
                {createError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-[4px] bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[12px] font-semibold"
                  >
                    {createError}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="cli-name"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Client / Company Name *
                  </label>
                  <input
                    id="cli-name"
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. RASHMI STEEL INFRA PVT LTD"
                    autoFocus
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--ink)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="cli-gstin"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      GSTIN (Optional)
                    </label>
                    <input
                      id="cli-gstin"
                      type="text"
                      maxLength={15}
                      value={newGstin}
                      onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                      placeholder="15-char GSTIN"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-mono text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cli-city"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      City / State
                    </label>
                    <input
                      id="cli-city"
                      type="text"
                      value={newCityState}
                      onChange={(e) => setNewCityState(e.target.value)}
                      placeholder="e.g. Kolkata, WB"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cli-contact"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Contact Person
                    </label>
                    <input
                      id="cli-contact"
                      type="text"
                      value={newContact}
                      onChange={(e) => setNewContact(e.target.value)}
                      placeholder="e.g. Ramesh Agarwal"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cli-phone"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Phone / Mobile
                    </label>
                    <input
                      id="cli-phone"
                      type="text"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="e.g. 9876543210"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-num text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cli-email"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Email Address
                  </label>
                  <input
                    id="cli-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="accounts@client.com"
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="cli-notes"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Address / Notes
                  </label>
                  <textarea
                    id="cli-notes"
                    rows={2}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Payment terms, plant location, or billing note..."
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)] resize-none"
                  />
                </div>

                <div className="pt-2 border-t border-[var(--bd)] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Create Client
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Client Profile Detail Modal (for clients with 0 bills yet) */}
      {inspectProfile &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inspect-client-title"
            onClick={() => setInspectProfile(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-2xl animate-panel-in space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 id="inspect-client-title" className="text-[16px] font-bold text-[var(--ink)]">
                    {inspectProfile.name}
                  </h2>
                  <p className="text-[11px] text-[var(--mut)]">
                    Created {formatDateIN(inspectProfile.createdAt)} · Ready for Sale A/C bills
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectProfile(null)}
                  aria-label="Close client profile"
                  className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3.5 space-y-2 text-[12px]">
                <div>
                  <span className="text-[var(--mut)]">GSTIN: </span>
                  <strong className="font-mono text-[var(--ink)]">
                    {inspectProfile.gstin || 'Not provided'}
                  </strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[var(--mut)]" aria-hidden="true" />
                  <span>{inspectProfile.cityState || 'City/State not set'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[var(--mut)]" aria-hidden="true" />
                  <span>
                    {inspectProfile.contactPerson || 'No contact person'}
                    {inspectProfile.phone ? ` · ${inspectProfile.phone}` : ''}
                  </span>
                </div>
                {inspectProfile.email && (
                  <div>
                    <span className="text-[var(--mut)]">Email: </span>
                    <span>{inspectProfile.email}</span>
                  </div>
                )}
                {inspectProfile.notes && (
                  <div className="pt-1 border-t border-[var(--bd)] text-[var(--ink2)]">
                    {inspectProfile.notes}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInspectProfile(null)}
                  className="px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idx = inspectProfile.companyIndex;
                    setInspectProfile(null);
                    setLedgerCompanyIdx(idx);
                  }}
                  className="px-3.5 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer"
                >
                  Open Ledger
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
