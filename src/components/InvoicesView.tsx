import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Filter,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { COMPANIES, type InvoiceRecord } from '../data/invoicesData.ts';
import { DEFAULT_SETTINGS, type TaxRates } from '../utils/appSettings.ts';
import { EditInvoiceModal } from './EditInvoiceModal.tsx';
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
  invoicesToCsv,
  isInvoicePaymentComplete,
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
  onUpdateInvoice: (previous: InvoiceRecord, updated: InvoiceRecord) => void;
  onDeleteInvoice: (target: InvoiceRecord) => void;
  taxRates?: TaxRates;
  isCustomized: boolean;
  onResetData: () => void;
  sheetConfigured?: boolean;
  sheetSyncPending?: boolean;
  isSyncingSheet?: boolean;
  onSyncSheet?: () => void;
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
    <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 flex flex-col justify-between gap-3 shadow-xs">
      <div className="flex items-start gap-3">
        <span
          className={`w-10 h-10 rounded-[4px] grid place-items-center shrink-0 ${iconBg}`}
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
  onUpdateInvoice,
  onDeleteInvoice,
  taxRates = DEFAULT_SETTINGS,
  isCustomized,
  onResetData,
  sheetConfigured = false,
  sheetSyncPending = false,
  isSyncingSheet = false,
  onSyncSheet,
}: InvoicesViewProps) {
  const [sortKey, setSortKey] = useState<InvoiceSortKey>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [editingInvoice, setEditingInvoice] = useState<InvoiceRecord | null>(null);
  const [confirmDeleteInvoice, setConfirmDeleteInvoice] =
    useState<InvoiceRecord | null>(null);
  const [centerConfirmNotice, setCenterConfirmNotice] = useState<{
    kind: 'updated' | 'deleted';
    title: string;
    detail: string;
  } | null>(null);

  useEffect(() => {
    if (!confirmDeleteInvoice) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setConfirmDeleteInvoice(null);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDeleteInvoice]);

  useEffect(() => {
    if (!centerConfirmNotice) return;
    const timer = window.setTimeout(() => {
      setCenterConfirmNotice(null);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [centerConfirmNotice]);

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
    <div className="animate-panel-in flex flex-col gap-3.5 min-h-0 lg:flex-1">
      {/* Top 4 Summary Cards */}
      <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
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
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 flex flex-col gap-3.5 min-w-0 shadow-xs overflow-hidden lg:flex-1 lg:min-h-[240px]"
      >
        {/* Top Toolbar: Sheet Label + Table Controls */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center px-3.5 py-1.5 rounded-[4px] text-[11.5px] font-bold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]">
            All Invoices ({formatNumberIN(statusCounts.all)})
          </div>

          {/* Right Controls (all inline on one toolbar row) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative inline-flex items-center">
              <Filter
                className={`w-3.5 h-3.5 absolute left-3 pointer-events-none ${
                  companyFilter !== 'ALL'
                    ? 'text-[var(--accent-soft-fg)]'
                    : 'text-[var(--mut)]'
                }`}
                aria-hidden="true"
              />
              <select
                id="inv-company-filter"
                aria-label="Filter by company"
                value={companyFilter === 'ALL' ? 'ALL' : String(companyFilter)}
                onChange={(e) => {
                  const v = e.target.value;
                  onCompanyFilterChange(v === 'ALL' ? 'ALL' : Number(v));
                }}
                className={`rounded-[4px] border pl-8 pr-3 py-1.5 text-[11.5px] font-semibold max-w-[195px] cursor-pointer transition-colors ${
                  companyFilter !== 'ALL'
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                    : 'border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[var(--ink)]'
                }`}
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-rose-500/25 bg-rose-500/10 text-[11.5px] font-semibold text-rose-600 dark:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Clear
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11.5px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>

            {sheetConfigured && onSyncSheet && (
              <button
                type="button"
                disabled={isSyncingSheet}
                onClick={onSyncSheet}
                title={
                  sheetSyncPending
                    ? 'Pending local changes — click to push & sync with Google Sheet'
                    : 'Pull latest rows from Google Sheet'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border text-[11.5px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                  sheetSyncPending
                    ? 'border-amber-500/35 bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-200'
                    : 'border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {isSyncingSheet
                    ? 'Syncing...'
                    : sheetSyncPending
                      ? 'Retry Sheet Sync'
                      : 'Sync Sheet'}
                </span>
              </button>
            )}

            {isCustomized && (
              <button
                type="button"
                onClick={() => onResetData()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11.5px] font-semibold text-[var(--ink2)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold transition-colors shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Invoice
            </button>
          </div>
        </div>

        {/* Sheet Table */}
        <div className="overflow-auto max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 rounded-[4px] border border-[var(--bd)] sheet-scroll">
          <table className="w-full text-left border-collapse min-w-[1980px]">
            <thead className="sticky top-0 z-10 [background:var(--th-surface)]">
              <tr className="[background:var(--th-surface)] border-b border-[var(--bd)] text-[var(--th-text)] text-[10.5px] font-bold uppercase tracking-wide">
                {SALE_SHEET_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3 px-3 whitespace-nowrap [background:var(--th-surface)] ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(col.key)}
                      className="inline-flex items-center hover:opacity-80 transition-opacity cursor-pointer"
                    >
                      <span>{col.label}</span>
                    </button>
                  </th>
                ))}
                <th className="py-3 px-3 whitespace-nowrap text-center [background:var(--th-surface)]">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {sorted.length === 0 ? (
                <tr>
                  <td
                    colSpan={SALE_SHEET_COLUMNS.length + 1}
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
                      className="group hover:bg-[var(--hov)] cursor-pointer transition-colors"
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
                                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                    status === 'Paid'
                                      ? 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                                      : status === 'Due'
                                        ? 'bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)]'
                                        : 'bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)]'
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
                          case 'dueDays': {
                            const completed = isInvoicePaymentComplete(inv);
                            const liveDays = getLiveDueDays(inv);
                            return (
                              <td
                                key={col.key}
                                className="py-2.5 px-3 text-right font-num text-[var(--ink2)] whitespace-nowrap"
                              >
                                {completed ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]">
                                    Complete
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 font-semibold">
                                    <span className="text-[#f59e0b]" aria-hidden="true">
                                      ●
                                    </span>
                                    {formatNumberIN(liveDays)} {liveDays === 1 ? 'day' : 'days'}
                                  </span>
                                )}
                              </td>
                            );
                          }
                        }
                      })}
                      <td
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="py-2 px-3 whitespace-nowrap text-center"
                      >
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingInvoice(inv);
                            }}
                            title="Edit / Audit Bill"
                            aria-label={`Edit invoice ${formatInvoiceNo(inv.invoiceNo)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--accent-soft)] hover:border-[var(--accent-border)] hover:text-[var(--accent-soft-fg)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer transition-colors"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteInvoice(inv);
                            }}
                            title="Delete Bill"
                            aria-label={`Delete invoice ${formatInvoiceNo(inv.invoiceNo)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Bill Modal (with built-in centered confirmation step) */}
      <EditInvoiceModal
        invoice={editingInvoice}
        taxRates={taxRates}
        onClose={() => setEditingInvoice(null)}
        onConfirmSave={(previous, updated) => {
          onUpdateInvoice(previous, updated);
          setCenterConfirmNotice({
            kind: 'updated',
            title: 'Bill Update Confirmed',
            detail: `${formatInvoiceNo(updated.invoiceNo)} · ${getCompanyName(updated.companyIndex)} · ${formatExactINR(updated.grossValue)}`,
          });
        }}
      />

      {/* Centered Delete Bill Confirmation Modal */}
      {confirmDeleteInvoice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-sale-bill-title"
            onClick={() => setConfirmDeleteInvoice(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 lg:pl-[calc(260px+1rem)] bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[430px] rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-2xl animate-panel-in"
            >
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-[4px] bg-rose-500/15 text-rose-600 dark:text-rose-400 grid place-items-center shrink-0">
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <h2
                    id="delete-sale-bill-title"
                    className="text-[16px] font-bold text-[var(--ink)]"
                  >
                    Confirm Delete Sale Bill?
                  </h2>
                  <p className="text-[12px] text-[var(--mut)] mt-0.5">
                    Are you sure you want to permanently remove this bill from Sales Account?
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3.5 space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold font-num text-[var(--ink)]">
                    {formatInvoiceNo(confirmDeleteInvoice.invoiceNo)}
                  </span>
                  <span className="text-[11px] font-num text-[var(--mut)]">
                    {formatDateIN(confirmDeleteInvoice.date)}
                  </span>
                </div>
                <div className="font-medium text-[var(--ink2)] truncate">
                  {getCompanyName(confirmDeleteInvoice.companyIndex)}
                </div>
                <div className="flex items-center justify-between text-[11.5px] text-[var(--mut)] pt-1 border-t border-[var(--bd)]">
                  <span>
                    PO: <strong className="font-num text-[var(--ink)]">{splitPoReference(confirmDeleteInvoice.poNumber, confirmDeleteInvoice.poDate).poNumber}</strong>
                  </span>
                  <span>
                    Gross: <strong className="font-num text-rose-600 dark:text-rose-300">{formatExactINR(confirmDeleteInvoice.grossValue)}</strong>
                  </span>
                </div>
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteInvoice(null)}
                  className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmDeleteInvoice;
                    onDeleteInvoice(target);
                    setConfirmDeleteInvoice(null);
                    setCenterConfirmNotice({
                      kind: 'deleted',
                      title: 'Bill Deleted Confirmed',
                      detail: `${formatInvoiceNo(target.invoiceNo)} · ${getCompanyName(target.companyIndex)} · ${formatExactINR(target.grossValue)} removed`,
                    });
                  }}
                  className="px-4 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-bold cursor-pointer shadow-xs"
                >
                  Confirm Delete Bill
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Centered Post-Action Confirmation Notification */}
      {centerConfirmNotice &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-[120] flex items-center justify-center p-4 lg:pl-[calc(260px+1rem)] pointer-events-none"
          >
            <div className="pointer-events-auto w-full max-w-[380px] rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] px-5 py-4 shadow-2xl flex items-start gap-3 animate-panel-in">
              <span
                className={`w-10 h-10 rounded-[4px] grid place-items-center shrink-0 ${
                  centerConfirmNotice.kind === 'deleted'
                    ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-bold text-[var(--ink)]">
                  {centerConfirmNotice.title}
                </div>
                <div className="text-[11.5px] text-[var(--mut)] mt-0.5 break-words">
                  {centerConfirmNotice.detail}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCenterConfirmNotice(null)}
                className="px-2.5 py-1 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[11px] font-bold text-[var(--ink)] cursor-pointer shrink-0"
              >
                OK
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
