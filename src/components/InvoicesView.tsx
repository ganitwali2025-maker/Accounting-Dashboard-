import { useMemo, useState } from 'react';
import {
  Box,
  Clock,
  CreditCard,
  Download,
  Filter,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import { COMPANIES, type InvoiceRecord } from '../data/invoicesData.ts';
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
  getOutstandingForInvoice,
  invoicesToCsv,
  sortInvoices,
  splitPoReference,
  type InvoiceSortKey,
  type SortDirection,
} from '../utils/invoiceMetrics.ts';

interface InvoicesViewProps {
  invoices: InvoiceRecord[];
  selectedFY: string;
  searchQuery: string;
  companyFilter: number | 'ALL';
  onCompanyFilterChange: (company: number | 'ALL') => void;
  onClearSearch: () => void;
  onSelectInvoice: (inv: InvoiceRecord) => void;
  onOpenAddModal: () => void;
  isCustomized: boolean;
  onResetData: () => void;
  sheetConnected?: boolean;
  onSyncSheet?: () => Promise<string>;
}

interface ColumnDef {
  key: InvoiceSortKey;
  label: string;
  align?: 'right';
}

const SALE_SHEET_COLUMNS: ColumnDef[] = [
  { key: 'date', label: 'DATE' },
  { key: 'company', label: 'COMPANY NAME' },
  { key: 'poNumber', label: 'PO NUMBERS' },
  { key: 'poDate', label: 'PO DATE' },
  { key: 'qty', label: 'QTY', align: 'right' },
  { key: 'grossValue', label: 'GROSS VALUE', align: 'right' },
  { key: 'basicValue', label: 'BASIC VALUE', align: 'right' },
  { key: 'tds', label: 'TDS @0.10%', align: 'right' },
  { key: 'cgst', label: 'CGST', align: 'right' },
  { key: 'sgst', label: 'SGST', align: 'right' },
  { key: 'igst', label: 'IGST', align: 'right' },
  { key: 'invoiceNo', label: 'INVOICE NO' },
  { key: 'paymentDue', label: 'PAYMENT DUE', align: 'right' },
  { key: 'paymentReceived', label: 'PAYMENT RECEIVED', align: 'right' },
  { key: 'paymentDiff', label: 'PAYMENT DIFF AMT', align: 'right' },
  { key: 'paymentReceivedDate', label: 'PAYMENT RECEIVED DATE' },
  { key: 'status', label: 'DUE OR NOT DUE' },
  { key: 'dueDays', label: 'DUE DAYS', align: 'right' },
];

function StatCard({
  label,
  value,
  sub,
  badge,
  badgeTone = 'mint',
  icon: Icon,
  iconBg,
}: {
  label: string;
  value: string;
  sub: string;
  badge: string;
  badgeTone?: 'mint' | 'rose';
  icon: typeof Package;
  iconBg: string;
}) {
  return (
    <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
      <div className="flex items-start gap-3">
        <span
          className={`w-10 h-10 rounded-xl grid place-items-center shrink-0 ${iconBg}`}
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
        <span
          className={`px-2 py-0.5 rounded-md font-semibold font-num shrink-0 ${
            badgeTone === 'rose'
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {badge}
        </span>
      </div>
    </div>
  );
}

export function InvoicesView({
  invoices,
  selectedFY,
  searchQuery,
  companyFilter,
  onCompanyFilterChange,
  onClearSearch,
  onSelectInvoice,
  onOpenAddModal,
  isCustomized,
  onResetData,
  sheetConnected = false,
  onSyncSheet,
}: InvoicesViewProps) {
  const [sortKey, setSortKey] = useState<InvoiceSortKey>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [sheetNotice, setSheetNotice] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  async function handleToolbarSync() {
    if (!sheetConnected || !onSyncSheet) return;
    setSyncingSheet(true);
    setSheetNotice(null);
    try {
      const msg = await onSyncSheet();
      setSheetNotice({ tone: 'ok', text: msg });
      window.setTimeout(() => setSheetNotice(null), 3500);
    } catch (err) {
      setSheetNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Google Sheet sync failed.',
      });
    } finally {
      setSyncingSheet(false);
    }
  }

  const baseScoped = useMemo(
    () =>
      filterInvoices(invoices, {
        fy: selectedFY,
        query: searchQuery,
        companyIndex: companyFilter,
      }),
    [invoices, selectedFY, searchQuery, companyFilter],
  );

  const statusCounts = useMemo(() => {
    let paid = 0;
    let due = 0;
    let unpaid = 0;
    for (const inv of baseScoped) {
      const st = getInvoiceStatus(inv);
      if (st === 'Paid') paid += 1;
      else if (st === 'Due') due += 1;
      else unpaid += 1;
    }
    return { all: baseScoped.length, paid, due, unpaid };
  }, [baseScoped]);

  const sorted = useMemo(
    () => sortInvoices(baseScoped, sortKey, sortDir),
    [baseScoped, sortKey, sortDir],
  );

  const totals = useMemo(() => {
    let gross = 0;
    let due = 0;
    let received = 0;
    let outstanding = 0;
    let qty = 0;
    let gst = 0;
    for (const inv of baseScoped) {
      gross += inv.grossValue;
      due += inv.paymentDue;
      received += inv.paymentReceived ?? 0;
      outstanding += getOutstandingForInvoice(inv);
      qty += inv.qty ?? 0;
      gst += (inv.cgst ?? 0) + (inv.sgst ?? 0) + (inv.igst ?? 0);
    }
    const collectionPct = due > 0 ? Math.round((received / due) * 100) : 0;
    return { gross, due, received, outstanding, qty, gst, collectionPct };
  }, [baseScoped]);

  function handleSort(key: InvoiceSortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'company' || key === 'invoiceNo' ? 'asc' : 'desc');
    }
  }

  function handleExportCsv() {
    const csv = invoicesToCsv(sorted);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rashmi-supply-invoices-${selectedFY.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const hasFilters = companyFilter !== 'ALL' || searchQuery.trim() !== '';

  return (
    <div className="animate-panel-in flex flex-col gap-3.5 min-h-0">
      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <StatCard
          label="Total Invoices"
          value={formatNumberIN(baseScoped.length)}
          sub={formatFYShort(selectedFY)}
          badge={`${formatNumberIN(statusCounts.paid)} paid`}
          icon={Box}
          iconBg="bg-[#ffede5] text-[#ea580c] dark:bg-orange-500/20 dark:text-orange-300"
        />
        <StatCard
          label="Gross Revenue"
          value={formatINR(totals.gross)}
          sub={`GST ${formatINR(totals.gst)}`}
          badge={`${totals.collectionPct}% settled`}
          icon={TrendingUp}
          iconBg="bg-[#e6f0ff] text-[#2563eb] dark:bg-blue-500/20 dark:text-blue-300"
        />
        <StatCard
          label="Payment Received"
          value={formatINR(totals.received)}
          sub="Total settled amount"
          badge={`${formatNumberIN(totals.qty)} qty`}
          icon={CreditCard}
          iconBg="bg-[#efe9fe] text-[#7c3aed] dark:bg-violet-500/20 dark:text-violet-300"
        />
        <StatCard
          label="Pending Receivables"
          value={formatINR(totals.outstanding)}
          sub="Open & overdue bills"
          badge={`${statusCounts.due} due`}
          badgeTone={statusCounts.due > 0 ? 'rose' : 'mint'}
          icon={Clock}
          iconBg="bg-[#fef3c7] text-[#d97706] dark:bg-amber-500/20 dark:text-amber-300"
        />
      </div>

      {/* Main Sheet Container */}
      <section
        aria-label="Invoices sheet"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col gap-3.5 min-w-0 shadow-xs"
      >
        {/* Top Toolbar: Sheet Label + Table Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center px-3.5 py-1.5 rounded-full text-[11.5px] font-bold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]">
            All Invoices ({formatNumberIN(statusCounts.all)})
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {sheetConnected && (
              <button
                type="button"
                disabled={syncingSheet}
                onClick={handleToolbarSync}
                title="Pull latest rows from connected backend Google Sheet"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingSheet ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {syncingSheet ? 'Syncing...' : 'Sync Sheet'}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11.5px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => setShowFilterBar((prev) => !prev)}
              aria-expanded={showFilterBar}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11.5px] font-semibold transition-colors cursor-pointer ${
                showFilterBar || companyFilter !== 'ALL'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                  : 'border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[var(--ink)]'
              }`}
            >
              <Filter className="w-3.5 h-3.5" aria-hidden="true" />
              Filter
            </button>

            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Invoice
            </button>
          </div>
        </div>

        {sheetNotice && (
          <div
            role="status"
            className={`px-3 py-2 rounded-xl text-[11.5px] font-semibold ${
              sheetNotice.tone === 'err'
                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {sheetNotice.text}
          </div>
        )}

        {/* Expandable Company & Action Row */}
        {(showFilterBar || hasFilters || isCustomized) && (
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--bd)]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 text-[11.5px]">
                <label htmlFor="inv-company-filter" className="text-[var(--mut)] font-medium">
                  Company
                </label>
                <select
                  id="inv-company-filter"
                  value={companyFilter === 'ALL' ? 'ALL' : String(companyFilter)}
                  onChange={(e) => {
                    const v = e.target.value;
                    onCompanyFilterChange(v === 'ALL' ? 'ALL' : Number(v));
                  }}
                  className="bg-[var(--in)] border border-[var(--bd)] rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)] max-w-[240px]"
                >
                  <option value="ALL" className="bg-[var(--panel)] text-[var(--ink)]">
                    All companies
                  </option>
                  {COMPANIES.map((c, idx) => (
                    <option
                      key={c}
                      value={idx}
                      className="bg-[var(--panel)] text-[var(--ink)]"
                    >
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    onCompanyFilterChange('ALL');
                    onClearSearch();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear filters
                </button>
              )}
            </div>

            {isCustomized && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onResetData()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11.5px] font-semibold text-[var(--ink2)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset sheet
                </button>
              </div>
            )}
          </div>
        )}

        {/* Sheet Table */}
        <div className="overflow-auto max-h-[370px] rounded-xl border border-[var(--bd)] sheet-scroll">
          <table className="w-full text-left border-collapse min-w-[1840px]">
            <thead className="sticky top-0 z-10 bg-[var(--th)]">
              <tr className="bg-[var(--th)] border-b border-[var(--bd)] text-[var(--ink2)] text-[10.5px] font-bold uppercase tracking-wide">
                {SALE_SHEET_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-3 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center hover:text-[var(--ink)] transition-colors cursor-pointer"
                    >
                      <span>{col.label}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {sorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={SALE_SHEET_COLUMNS.length}
                    className="py-12 text-center text-[var(--mut)] text-[13px]"
                  >
                    No invoices match your active filters.
                  </td>
                </tr>
              ) : (
                sorted.map((inv) => {
                  const status = getInvoiceStatus(inv);
                  const po = splitPoReference(inv.poNumber, inv.poDate);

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
                      className="hover:bg-[var(--hov)] cursor-pointer transition-colors"
                    >

                      {SALE_SHEET_COLUMNS.map((col) => {
                        switch (col.key) {
                          case 'date':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 whitespace-nowrap text-[var(--ink2)] font-num"
                              >
                                {formatDateIN(inv.date)}
                              </td>
                            );
                          case 'company':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 font-semibold text-[var(--ink)] whitespace-nowrap"
                              >
                                {getCompanyName(inv.companyIndex)}
                              </td>
                            );
                          case 'poNumber':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 font-num text-[var(--ink2)] whitespace-nowrap"
                              >
                                {po.poNumber}
                              </td>
                            );
                          case 'poDate':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 font-num text-[var(--mut)] whitespace-nowrap"
                              >
                                {po.poDateDisplay}
                              </td>
                            );
                          case 'qty':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--ink2)] whitespace-nowrap"
                              >
                                {formatNumberIN(inv.qty)}
                              </td>
                            );
                          case 'grossValue':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num font-bold text-[var(--ink)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.grossValue)}
                              </td>
                            );
                          case 'basicValue':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--ink2)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.basicValue)}
                              </td>
                            );
                          case 'tds':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.tds)}
                              </td>
                            );
                          case 'cgst':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.cgst)}
                              </td>
                            );
                          case 'sgst':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.sgst)}
                              </td>
                            );
                          case 'igst':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--mut)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.igst ?? null)}
                              </td>
                            );
                          case 'invoiceNo':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 font-num font-bold text-[var(--ink)] whitespace-nowrap"
                              >
                                {formatInvoiceNo(inv.invoiceNo)}
                              </td>
                            );
                          case 'paymentDue':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--ink)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.paymentDue)}
                              </td>
                            );
                          case 'paymentReceived':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num font-semibold text-[var(--ink2)] whitespace-nowrap"
                              >
                                {formatExactINR(inv.paymentReceived)}
                              </td>
                            );
                          case 'paymentDiff': {
                            const diff = getOutstandingForInvoice(inv);
                            const diffClass =
                              diff > 0.5
                                ? 'font-bold text-rose-600 dark:text-rose-300'
                                : Math.abs(diff) <= 0.001
                                  ? 'text-[var(--mut)]'
                                  : 'font-semibold text-emerald-700 dark:text-emerald-300';
                            return (
                              <td
                                key={col.key}
                                className={`py-2.5 px-3 text-right font-num whitespace-nowrap ${diffClass}`}
                              >
                                {Math.abs(diff) <= 0.001 ? '₹0' : formatExactINR(diff)}
                              </td>
                            );
                          }
                          case 'paymentReceivedDate':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 whitespace-nowrap text-[var(--mut)] font-num"
                              >
                                {formatDateIN(inv.paymentReceivedDate)}
                              </td>
                            );
                          case 'status':
                            return (
                              <td key={col.key} className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold ${
                                    status === 'Paid'
                                      ? 'bg-[#dcfce7] text-[#15803d] dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : status === 'Due'
                                        ? 'bg-[#fee2e2] text-[#b91c1c] dark:bg-rose-500/20 dark:text-rose-300'
                                        : 'bg-[#fef3c7] text-[#b45309] dark:bg-amber-500/20 dark:text-amber-200'
                                  }`}
                                >
                                  {status === 'Due'
                                    ? 'Due'
                                    : status === 'Paid'
                                      ? 'Paid'
                                      : 'Not Due'}
                                </span>
                              </td>
                            );
                          case 'dueDays':
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--ink2)] whitespace-nowrap"
                              >
                                <span className="inline-flex items-center gap-1">
                                  <span className="text-[#f59e0b]" aria-hidden="true">
                                    ●
                                  </span>
                                  {formatNumberIN(inv.dueDays)}d
                                </span>
                              </td>
                            );
                        }
                      })}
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
