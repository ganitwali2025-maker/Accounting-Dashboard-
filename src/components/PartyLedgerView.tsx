import { Fragment, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Search,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { ClientProfile } from '../utils/clientDirectory.ts';
import {
  formatDateIN,
  formatExactINR,
  formatFYShort,
  formatInvoiceNo,
  formatNumberIN,
  getFinancialYear,
  splitPoReference,
} from '../utils/invoiceMetrics.ts';

interface PartyLedgerViewProps {
  companyIndex: number;
  companyName: string;
  profile?: ClientProfile;
  invoices: InvoiceRecord[];
  selectedFY: string;
  financialYears: string[];
  onFYChange: (fy: string) => void;
  onBack: () => void;
  onSelectInvoice?: (inv: InvoiceRecord) => void;
  onOpenSaleRegister?: () => void;
}

type EntryFilter = 'all' | 'debit' | 'credit' | 'po_wise' | 'receipts';

interface LedgerRow {
  key: string;
  sortDate: string;
  sortOrder: number;
  dateLabel: string;
  invoiceNo: string;
  poNumber: string;
  poDateLabel: string;
  qty: number | null;
  debit: number;
  tds: number;
  credit: number;
  balance: number;
  invoice: InvoiceRecord;
}

interface PoOptionMeta {
  poNumber: string;
  billCount: number;
  firstDate: string;
}

interface PoGroupedBlock {
  poNumber: string;
  billCount: number;
  rows: LedgerRow[];
  totalQty: number;
  totalDebit: number;
  totalTds: number;
  totalCredit: number;
  balance: number;
}

function getFyStartYear(fy: string): number {
  const m = fy.match(/^(\d{4})/);
  return m ? Number(m[1]) : 0;
}

function renderLedgerBalance(balance: number) {
  if (balance <= 0.5 && balance >= -0.5) {
    return (
      <span className="inline-block px-2 py-0.5 rounded-[3px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
        Complete
      </span>
    );
  }
  if (balance > 0.5) {
    return (
      <span className="text-rose-600 dark:text-rose-400 font-bold">
        {formatExactINR(balance)}
      </span>
    );
  }
  return (
    <span className="text-emerald-700 dark:text-emerald-300 font-bold">
      {formatExactINR(balance)}
    </span>
  );
}

export function PartyLedgerView({
  companyIndex,
  companyName,
  profile,
  invoices,
  selectedFY,
  financialYears,
  onFYChange,
  onBack,
  onSelectInvoice,
  onOpenSaleRegister,
}: PartyLedgerViewProps) {
  const [query, setQuery] = useState('');
  const [entryFilter, setEntryFilter] = useState<EntryFilter>('all');
  const [selectedPO, setSelectedPO] = useState<string>('ALL');

  const {
    openingBalance,
    rows,
    poOptions,
    totalDebit,
    totalTds,
    totalCredit,
    closingBalance,
  } = useMemo(() => {
    const partyInvoices = invoices.filter((inv) => inv.companyIndex === companyIndex);

    // Compute opening balance from prior financial years if a specific FY is active
    let initBal = 0;
    const selectedStart = selectedFY !== 'ALL' ? getFyStartYear(selectedFY) : 0;

    const scopedInvoices: InvoiceRecord[] = [];
    for (const inv of partyInvoices) {
      if (selectedFY === 'ALL') {
        scopedInvoices.push(inv);
      } else {
        const invFy = getFinancialYear(inv.date);
        if (invFy === selectedFY) {
          scopedInvoices.push(inv);
        } else if (selectedStart > 0 && getFyStartYear(invFy) < selectedStart) {
          initBal += (inv.paymentDue || 0) - (inv.paymentReceived || 0);
        }
      }
    }

    const rawEntries: Array<Omit<LedgerRow, 'balance'>> = [];
    const poOptionMap = new Map<string, PoOptionMeta>();

    for (const inv of scopedInvoices) {
      const invRef = formatInvoiceNo(inv.invoiceNo);
      const poSplit = splitPoReference(inv.poNumber, inv.poDate);
      const poRef = poSplit.poNumber;
      const cleanPo = poRef === '—' ? 'Direct / No PO' : poRef;
      const tdsAmt = inv.tds || 0;
      const grossDebit = (inv.paymentDue || 0) + tdsAmt;
      const receivedAmt = inv.paymentReceived && inv.paymentReceived > 0 ? inv.paymentReceived : 0;

      const existingOpt = poOptionMap.get(cleanPo);
      if (!existingOpt) {
        poOptionMap.set(cleanPo, {
          poNumber: cleanPo,
          billCount: 1,
          firstDate: inv.date,
        });
      } else {
        existingOpt.billCount += 1;
        if (inv.date < existingOpt.firstDate) {
          existingOpt.firstDate = inv.date;
        }
      }

      rawEntries.push({
        key: inv.id,
        sortDate: inv.date,
        sortOrder: 0,
        dateLabel: formatDateIN(inv.date),
        invoiceNo: invRef,
        poNumber: cleanPo,
        poDateLabel: poSplit.poDateDisplay,
        qty: inv.qty,
        debit: grossDebit,
        tds: tdsAmt,
        credit: receivedAmt,
        invoice: inv,
      });
    }

    rawEntries.sort((a, b) => {
      const cmp = a.sortDate.localeCompare(b.sortDate);
      if (cmp !== 0) return cmp;
      return a.sortOrder - b.sortOrder;
    });

    let sumDr = 0;
    let sumTds = 0;
    let sumCr = 0;
    const computed: LedgerRow[] = rawEntries.map((item) => {
      const rowBalance = Number((item.debit - item.tds - item.credit).toFixed(2));
      sumDr += item.debit;
      sumTds += item.tds;
      sumCr += item.credit;
      return {
        ...item,
        balance: rowBalance,
      };
    });
    const running = Number((initBal + sumDr - sumTds - sumCr).toFixed(2));

    const sortedPoOptions = Array.from(poOptionMap.values()).sort((a, b) =>
      b.firstDate.localeCompare(a.firstDate) || a.poNumber.localeCompare(b.poNumber),
    );

    return {
      openingBalance: initBal,
      rows: computed,
      poOptions: sortedPoOptions,
      totalDebit: sumDr,
      totalTds: sumTds,
      totalCredit: sumCr,
      closingBalance: running,
    };
  }, [invoices, companyIndex, selectedFY]);

  const effectivePO = useMemo(() => {
    if (selectedPO === 'ALL') return 'ALL';
    return poOptions.some((p) => p.poNumber === selectedPO) ? selectedPO : 'ALL';
  }, [selectedPO, poOptions]);

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (effectivePO !== 'ALL' && r.poNumber !== effectivePO) return false;
      if (entryFilter === 'debit' && r.debit <= 0) return false;
      if ((entryFilter === 'credit' || entryFilter === 'receipts') && r.credit <= 0) {
        return false;
      }
      if (q) {
        const hay =
          `${r.dateLabel} ${r.invoiceNo} ${r.poNumber} ${r.poDateLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, effectivePO, entryFilter, query]);

  // Group rows together by PO Number when PO-wise Sale is active (keeping exact same 10 columns)
  const groupedPoBlocks = useMemo<PoGroupedBlock[]>(() => {
    const map = new Map<string, LedgerRow[]>();
    for (const r of visibleRows) {
      const list = map.get(r.poNumber);
      if (list) {
        list.push(r);
      } else {
        map.set(r.poNumber, [r]);
      }
    }

    const blocks: PoGroupedBlock[] = [];
    for (const [poNumber, poRows] of map.entries()) {
      let totalQty = 0;
      let totalDebit = 0;
      let totalTds = 0;
      let totalCredit = 0;
      const billIds = new Set<string>();

      for (const row of poRows) {
        totalQty += row.qty ?? 0;
        totalDebit += row.debit;
        totalTds += row.tds;
        totalCredit += row.credit;
        billIds.add(row.invoice.id);
      }
      const poBalance = Number((totalDebit - totalTds - totalCredit).toFixed(2));

      blocks.push({
        poNumber,
        billCount: billIds.size || poRows.length,
        rows: poRows,
        totalQty,
        totalDebit,
        totalTds,
        totalCredit,
        balance: poBalance,
      });
    }

    return blocks;
  }, [visibleRows]);

  const visibleSummary = useMemo(() => {
    return visibleRows.reduce(
      (acc, r) => ({
        qty: acc.qty + (r.qty ?? 0),
        debit: acc.debit + r.debit,
        tds: acc.tds + r.tds,
        credit: acc.credit + r.credit,
      }),
      { qty: 0, debit: 0, tds: 0, credit: 0 },
    );
  }, [visibleRows]);

  const isFilteredScope =
    entryFilter !== 'all' || effectivePO !== 'ALL' || query.trim() !== '';
  const displayClosingBalance =
    effectivePO !== 'ALL'
      ? visibleSummary.debit - visibleSummary.tds - visibleSummary.credit
      : closingBalance;
  const isClosingDue = displayClosingBalance > 0.01;

  const exportRows = useMemo(
    () =>
      entryFilter === 'po_wise'
        ? groupedPoBlocks.flatMap((b) => b.rows)
        : visibleRows,
    [entryFilter, groupedPoBlocks, visibleRows],
  );

  function handleExportCsv() {
    const escape = (val: string | number) => {
      const s = String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const header = [
      'DATE',
      'INVOICE NO',
      'PO NO',
      'PO DATE',
      'QTY',
      'DEBIT',
      'TDS',
      'CREDIT',
      'BALANCE',
    ];
    const lines = [
      [
        entryFilter === 'po_wise' ? 'PO-WISE GENERAL LEDGER' : 'GENERAL LEDGER',
        companyName,
        effectivePO === 'ALL' ? '' : `PO ${effectivePO}`,
        '',
        '',
        'OPENING BALANCE',
        openingBalance,
        'CLOSING BALANCE',
        displayClosingBalance,
      ]
        .map(escape)
        .join(','),
      header.map(escape).join(','),
      ...exportRows.map((r) =>
        [
          r.dateLabel,
          r.invoiceNo,
          r.poNumber,
          r.poDateLabel,
          r.qty !== null && r.qty !== undefined ? r.qty : '',
          r.debit ? r.debit.toFixed(2) : '',
          r.tds ? r.tds.toFixed(2) : '',
          r.credit ? r.credit.toFixed(2) : '',
          r.balance <= 0.5 && r.balance >= -0.5 ? 'Complete' : r.balance.toFixed(2),
        ]
          .map(escape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${companyName.replace(/[^a-zA-Z0-9]+/g, '_')}_Ledger_${selectedFY}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="animate-panel-in flex flex-col min-w-0 min-h-0 lg:flex-1">
      {/* Unified Sale-Sheet Style Container (Toolbar + Ledger Joined Together) */}
      <section
        aria-label="General ledger sheet"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-3.5 sm:p-4 flex flex-col gap-3 min-w-0 shadow-xs overflow-hidden lg:flex-1 lg:min-h-[240px]"
      >
        {/* Row 1: Single-Line Controls */}
        <div
          aria-label="Party ledger controls"
          className="shrink-0 flex items-center justify-between gap-2 flex-nowrap overflow-x-auto sheet-scroll pb-0.5"
        >
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back</span>
            </button>

            <div className="relative w-36 sm:w-44 shrink-0">
              <Search
                className="w-3.5 h-3.5 text-[var(--mut)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search invoice, PO..."
                aria-label="Search party ledger"
                className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] pl-7 pr-2 py-1.5 text-[11.5px] text-[var(--ink)] placeholder:text-[var(--mut)]"
              />
            </div>

            <select
              aria-label="Select Financial Year for Ledger"
              value={selectedFY}
              onChange={(e) => onFYChange(e.target.value)}
              className="bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-2 py-1.5 text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer shrink-0"
            >
              <option value="ALL">All Years</option>
              {financialYears.map((fy) => (
                <option key={fy} value={fy}>
                  {formatFYShort(fy)}
                </option>
              ))}
            </select>

            <select
              aria-label="Select PO Number for Ledger"
              value={effectivePO}
              onChange={(e) => setSelectedPO(e.target.value)}
              className={`border rounded-[4px] px-2 py-1.5 text-[11.5px] font-semibold max-w-[165px] cursor-pointer shrink-0 ${
                effectivePO !== 'ALL'
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                  : 'border-[var(--bd)] bg-[var(--in)] text-[var(--ink)]'
              }`}
            >
              <option value="ALL">All POs ({poOptions.length})</option>
              {poOptions.map((po) => (
                <option key={po.poNumber} value={po.poNumber}>
                  {po.poNumber} ({po.billCount})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="inline-flex items-center bg-[var(--in)] border border-[var(--bd)] rounded-[4px] p-0.5 text-[11px] font-semibold flex-nowrap shrink-0">
              {([
                ['all', 'All'],
                ['debit', 'Bills (Dr)'],
                ['credit', 'Paid (Cr)'],
                ['po_wise', 'PO-wise Sale'],
                ['receipts', 'Amt Receipt'],
              ] as Array<[EntryFilter, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEntryFilter(id)}
                  className={`px-2 py-1 rounded-[3px] transition-colors cursor-pointer whitespace-nowrap ${
                    entryFilter === id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-2xs'
                      : 'text-[var(--mut)] hover:text-[var(--ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>

            {onOpenSaleRegister && (
              <button
                type="button"
                onClick={onOpenSaleRegister}
                title="Open raw invoices in Sale A/C"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[11px] font-semibold text-[var(--ink2)] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Sale A/C</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Ledger Status & Closing Balance */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--bd)]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center px-3.5 py-1.5 rounded-[4px] text-[11.5px] font-bold border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]">
              {entryFilter === 'po_wise'
                ? `PO-wise Sale (${formatNumberIN(groupedPoBlocks.length)} POs · ${formatNumberIN(visibleRows.length)})`
                : entryFilter === 'receipts'
                  ? `Amt Receipt (${formatNumberIN(visibleRows.length)})`
                  : `All Ledger Entries (${formatNumberIN(visibleRows.length)})`}
            </span>

            {profile?.gstin && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[11px] font-semibold font-num text-[var(--ink2)]">
                GSTIN: {profile.gstin}
              </span>
            )}

            {effectivePO !== 'ALL' && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[11px] font-bold font-num text-[var(--ink)]">
                PO: {effectivePO}
              </span>
            )}

            {openingBalance !== 0 && effectivePO === 'ALL' && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[11px] font-semibold font-num text-[var(--ink2)]">
                Opening: {formatExactINR(openingBalance)}
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)]">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--mut)]">
              {effectivePO !== 'ALL' ? 'PO Balance' : 'Closing Balance'}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-[3px] text-[9.5px] font-extrabold ${
                isClosingDue
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isClosingDue ? 'DUE' : 'SETTLED'}
            </span>
            <span
              className={`text-[13px] font-num font-extrabold ${
                isClosingDue
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {formatExactINR(displayClosingBalance)}
            </span>
          </div>
        </div>

        {/* Unified 9-Column General Ledger Sheet Table (matches Sale A/C Sheet) */}
        <div className="overflow-auto max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 rounded-[4px] border border-[var(--bd)] sheet-scroll">
          <table className="w-full border-collapse text-left min-w-[920px]">
            <thead className="sticky top-0 z-10 [background:var(--th-surface)]">
              <tr className="[background:var(--th-surface)] border-b border-[var(--bd)] text-[var(--th-text)] text-[10.5px] font-bold uppercase tracking-wide">
                <th className="py-3 px-3 whitespace-nowrap [background:var(--th-surface)]">DATE</th>
                <th className="py-3 px-3 whitespace-nowrap [background:var(--th-surface)]">INVOICE NO</th>
                <th className="py-3 px-3 whitespace-nowrap [background:var(--th-surface)]">PO NO</th>
                <th className="py-3 px-3 whitespace-nowrap [background:var(--th-surface)]">PO DATE</th>
                <th className="py-3 px-3 text-right whitespace-nowrap [background:var(--th-surface)]">QTY</th>
                <th className="py-3 px-3 text-right whitespace-nowrap [background:var(--th-surface)]">DEBIT</th>
                <th className="py-3 px-3 text-right whitespace-nowrap [background:var(--th-surface)]">TDS</th>
                <th className="py-3 px-3 text-right whitespace-nowrap [background:var(--th-surface)]">CREDIT</th>
                <th className="py-3 px-3 text-right whitespace-nowrap [background:var(--th-surface)]">BALANCE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-12 text-center text-[var(--mut)] text-[13px]"
                  >
                    No ledger transactions match the selected period, PO, or filter.
                  </td>
                </tr>
              ) : entryFilter === 'po_wise' ? (
                groupedPoBlocks.map((block) => (
                  <Fragment key={block.poNumber}>
                    {block.rows.map((row) => (
                      <tr
                        key={row.key}
                        onClick={() => onSelectInvoice?.(row.invoice)}
                        className="group hover:bg-[var(--hov)] cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-3 font-num whitespace-nowrap text-[var(--ink2)]">
                          {row.dateLabel}
                        </td>
                        <td className="py-2.5 px-3 font-num font-bold whitespace-nowrap text-[var(--ink)]">
                          {row.invoiceNo}
                        </td>
                        <td className="py-2.5 px-3 font-num font-semibold whitespace-nowrap text-[var(--ink)]">
                          {row.poNumber}
                        </td>
                        <td className="py-2.5 px-3 font-num whitespace-nowrap text-[var(--mut)]">
                          {row.poDateLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num whitespace-nowrap text-[var(--ink2)]">
                          {row.qty !== null && row.qty !== undefined
                            ? formatNumberIN(row.qty)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-bold whitespace-nowrap text-[var(--ink)]">
                          {row.debit > 0 ? formatExactINR(row.debit) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num whitespace-nowrap text-[var(--mut)]">
                          {row.tds > 0 ? formatExactINR(row.tds) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num font-semibold whitespace-nowrap text-[var(--success-fg)]">
                          {row.credit > 0 ? formatExactINR(row.credit) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                          {renderLedgerBalance(row.balance)}
                        </td>
                      </tr>
                    ))}

                    {/* PO Group Subtotal Row */}
                    <tr className="bg-[var(--accent-soft)]/70 border-b border-[var(--bd)] text-[11.5px] font-bold">
                      <td
                        colSpan={4}
                        className="py-2 px-3 text-[var(--ink)] whitespace-nowrap"
                      >
                        PO {block.poNumber} Total ({block.billCount}{' '}
                        {block.billCount === 1 ? 'bill' : 'bills'})
                      </td>
                      <td className="py-2 px-3 text-right font-num whitespace-nowrap text-[var(--ink)]">
                        {block.totalQty > 0 ? formatNumberIN(block.totalQty) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-num whitespace-nowrap text-[var(--ink)]">
                        {formatExactINR(block.totalDebit)}
                      </td>
                      <td className="py-2 px-3 text-right font-num whitespace-nowrap text-[var(--mut)]">
                        {block.totalTds > 0 ? formatExactINR(block.totalTds) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-num whitespace-nowrap text-[var(--success-fg)]">
                        {block.totalCredit > 0 ? formatExactINR(block.totalCredit) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-num whitespace-nowrap">
                        {renderLedgerBalance(block.balance)}
                      </td>
                    </tr>
                  </Fragment>
                ))
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => onSelectInvoice?.(row.invoice)}
                    className="group hover:bg-[var(--hov)] cursor-pointer transition-colors"
                  >
                    <td className="py-2.5 px-3 font-num whitespace-nowrap text-[var(--ink2)]">
                      {row.dateLabel}
                    </td>
                    <td className="py-2.5 px-3 font-num font-bold whitespace-nowrap text-[var(--ink)]">
                      {row.invoiceNo}
                    </td>
                    <td className="py-2.5 px-3 font-num whitespace-nowrap text-[var(--ink2)]">
                      {row.poNumber}
                    </td>
                    <td className="py-2.5 px-3 font-num whitespace-nowrap text-[var(--mut)]">
                      {row.poDateLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num whitespace-nowrap text-[var(--ink2)]">
                      {row.qty !== null && row.qty !== undefined ? formatNumberIN(row.qty) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num font-bold whitespace-nowrap text-[var(--ink)]">
                      {row.debit > 0 ? formatExactINR(row.debit) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num whitespace-nowrap text-[var(--mut)]">
                      {row.tds > 0 ? formatExactINR(row.tds) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num font-semibold whitespace-nowrap text-[var(--success-fg)]">
                      {row.credit > 0 ? formatExactINR(row.credit) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                      {renderLedgerBalance(row.balance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="[background:var(--th-surface)] text-[var(--th-text)] border-t border-[var(--bd)] text-[11.5px] font-bold">
                <td colSpan={4} className="py-2.5 px-3 uppercase tracking-wide">
                  {!isFilteredScope
                    ? `Closing Ledger Summary (${visibleRows.length} entries)`
                    : entryFilter === 'po_wise'
                      ? `PO-wise Summary (${groupedPoBlocks.length} POs · ${visibleRows.length} entries)`
                      : `Filtered Summary (${visibleRows.length} entries)`}
                </td>
                <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                  {visibleSummary.qty > 0 ? formatNumberIN(visibleSummary.qty) : '—'}
                </td>
                <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                  {formatExactINR(!isFilteredScope ? totalDebit : visibleSummary.debit)}
                </td>
                <td className="py-2.5 px-3 text-right font-num whitespace-nowrap">
                  {formatExactINR(!isFilteredScope ? totalTds : visibleSummary.tds)}
                </td>
                <td className="py-2.5 px-3 text-right font-num whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                  {formatExactINR(!isFilteredScope ? totalCredit : visibleSummary.credit)}
                </td>
                <td className="py-2.5 px-3 text-right font-num font-extrabold whitespace-nowrap">
                  {renderLedgerBalance(displayClosingBalance)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
