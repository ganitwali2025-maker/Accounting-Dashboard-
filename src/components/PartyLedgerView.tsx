import { useMemo, useState } from 'react';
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

type EntryFilter = 'all' | 'debit' | 'credit';

interface LedgerRow {
  key: string;
  sortDate: string;
  sortOrder: number;
  dateLabel: string;
  glCode: string;
  description: string;
  accountTitle: string;
  debit: number;
  tds: number;
  credit: number;
  balance: number;
  invoice: InvoiceRecord;
}

function getFyStartYear(fy: string): number {
  const m = fy.match(/^(\d{4})/);
  return m ? Number(m[1]) : 0;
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

  const { openingBalance, rows, totalDebit, totalTds, totalCredit, closingBalance } = useMemo(() => {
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
    for (const inv of scopedInvoices) {
      const invRef = formatInvoiceNo(inv.invoiceNo);
      const poRef = splitPoReference(inv.poNumber, inv.poDate).poNumber;
      const qtyPart = inv.qty ? ` · ${inv.qty} Qty` : '';
      const tdsAmt = inv.tds || 0;
      const grossDebit = (inv.paymentDue || 0) + tdsAmt;

      rawEntries.push({
        key: `${inv.id}-dr`,
        sortDate: inv.date,
        sortOrder: 0,
        dateLabel: formatDateIN(inv.date),
        glCode: invRef,
        description: `Sales Invoice · PO ${poRef}${qtyPart}`,
        accountTitle: 'Accounts Receivable',
        debit: grossDebit,
        tds: tdsAmt,
        credit: 0,
        invoice: inv,
      });

      if (inv.paymentReceived && inv.paymentReceived > 0) {
        const payDate = inv.paymentReceivedDate || inv.date;
        rawEntries.push({
          key: `${inv.id}-cr`,
          sortDate: payDate,
          sortOrder: 1,
          dateLabel: formatDateIN(payDate),
          glCode: `PMT-${invRef}`,
          description: `Payment Received agst ${invRef}`,
          accountTitle: 'Bank / Cash Receipt',
          debit: 0,
          tds: 0,
          credit: inv.paymentReceived,
          invoice: inv,
        });
      }
    }

    rawEntries.sort((a, b) => {
      const cmp = a.sortDate.localeCompare(b.sortDate);
      if (cmp !== 0) return cmp;
      return a.sortOrder - b.sortOrder;
    });

    let running = initBal;
    let sumDr = 0;
    let sumTds = 0;
    let sumCr = 0;
    const computed: LedgerRow[] = rawEntries.map((item) => {
      running += item.debit - item.tds - item.credit;
      sumDr += item.debit;
      sumTds += item.tds;
      sumCr += item.credit;
      return {
        ...item,
        balance: running,
      };
    });

    return {
      openingBalance: initBal,
      rows: computed,
      totalDebit: sumDr,
      totalTds: sumTds,
      totalCredit: sumCr,
      closingBalance: running,
    };
  }, [invoices, companyIndex, selectedFY]);

  const isClosingDue = closingBalance > 0.01;

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (entryFilter === 'debit' && r.debit <= 0) return false;
      if (entryFilter === 'credit' && r.credit <= 0) return false;
      if (q) {
        const hay = `${r.dateLabel} ${r.glCode} ${r.description} ${r.accountTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, entryFilter, query]);

  function handleExportCsv() {
    const escape = (val: string | number) => {
      const s = String(val);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['DATE', 'GL CODE', 'DESCRIPTION', 'ACCOUNT TITLE', 'DEBIT', 'TDS', 'CREDIT', 'BALANCE'];
    const lines = [
      ['GENERAL LEDGER', companyName, '', '', 'OPENING BALANCE', openingBalance, 'CLOSING BALANCE', closingBalance].map(escape).join(','),
      header.map(escape).join(','),
      ...visibleRows.map((r) =>
        [
          r.dateLabel,
          r.glCode,
          r.description,
          r.accountTitle,
          r.debit ? r.debit.toFixed(2) : '',
          r.tds ? r.tds.toFixed(2) : '',
          r.credit ? r.credit.toFixed(2) : '',
          r.balance.toFixed(2),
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
    <div className="animate-panel-in flex flex-col gap-3.5 min-w-0">
      {/* Top Toolbar */}
      <section
        aria-label="Party ledger controls"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-2.5"
      >
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[12px] font-bold text-[var(--ink)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Clients
          </button>

          <div className="min-w-0">
            <h2 className="text-[14.5px] font-extrabold text-[var(--ink)] truncate">
              {companyName}
            </h2>
            <p className="text-[11px] text-[var(--mut)] truncate">
              Party General Ledger · {formatFYShort(selectedFY)}
              {profile?.gstin ? ` · GSTIN ${profile.gstin}` : ''}
              {profile?.cityState ? ` · ${profile.cityState}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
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
              className="w-40 sm:w-48 bg-[var(--in)] border border-[var(--bd)] rounded-xl pl-8 pr-2.5 py-1.5 text-[11.5px] text-[var(--ink)] placeholder:text-[var(--mut)]"
            />
          </div>

          <select
            aria-label="Select Financial Year for Ledger"
            value={selectedFY}
            onChange={(e) => onFYChange(e.target.value)}
            className="bg-[var(--in)] border border-[var(--bd)] rounded-xl px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink)] cursor-pointer"
          >
            <option value="ALL">All Years</option>
            {financialYears.map((fy) => (
              <option key={fy} value={fy}>
                {formatFYShort(fy)}
              </option>
            ))}
          </select>

          <div className="inline-flex bg-[var(--in)] border border-[var(--bd)] rounded-xl p-0.5 text-[11px] font-semibold">
            {([
              ['all', 'All'],
              ['debit', 'Bills (Dr)'],
              ['credit', 'Paid (Cr)'],
            ] as Array<[EntryFilter, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEntryFilter(id)}
                className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  entryFilter === id
                    ? 'bg-[var(--panel)] text-[var(--ink)] shadow-2xs'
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export CSV
          </button>

          {onOpenSaleRegister && (
            <button
              type="button"
              onClick={onOpenSaleRegister}
              title="Open raw invoices in Sale A/C"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[11px] font-semibold text-[var(--ink2)] cursor-pointer"
            >
              <span>Sale A/C</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Classic GENERAL LEDGER Sheet Box */}
      <section
        aria-label="General ledger sheet"
        className="bg-[var(--panel)] border-2 border-[var(--ink)]/80 rounded-xl overflow-hidden shadow-sm"
      >
        {/* Top GENERAL LEDGER Banner + CLOSING BALANCE */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] border-b-2 border-[var(--ink)]/80">
          <div className="bg-[var(--navy)] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[13.5px] font-extrabold tracking-wide uppercase">
              GENERAL LEDGER — {companyName}
            </span>
            <div className="flex items-center gap-2 text-[11px] font-semibold opacity-90">
              <span>{formatFYShort(selectedFY)}</span>
              {openingBalance !== 0 && (
                <span className="px-2 py-0.5 rounded-md bg-white/15 font-num">
                  Opening: {formatExactINR(openingBalance)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-stretch border-t md:border-t-0 md:border-l-2 border-[var(--ink)]/80">
            <div className="bg-[var(--navy)] text-white px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider flex items-center gap-2">
              <span>CLOSING BALANCE</span>
              {isClosingDue ? (
                <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9.5px] font-extrabold">
                  DUE
                </span>
              ) : (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-white text-[9.5px] font-extrabold">
                  SETTLED
                </span>
              )}
            </div>
            <div
              className={`px-5 py-2.5 text-[13.5px] font-num font-extrabold flex items-center justify-end min-w-[140px] border-l border-[var(--bd)] ${
                isClosingDue
                  ? 'bg-rose-50 text-rose-600'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {formatExactINR(closingBalance)}
            </div>
          </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left min-w-[860px]">
            <thead>
              <tr className="bg-[var(--navy)] text-white border-b-2 border-[var(--ink)]/80 text-[11px] font-extrabold uppercase tracking-wider">
                <th className="py-2.5 px-3.5 border-r border-white/20 whitespace-nowrap">DATE</th>
                <th className="py-2.5 px-3.5 border-r border-white/20 whitespace-nowrap">GL CODE</th>
                <th className="py-2.5 px-3.5 border-r border-white/20">DESCRIPTION</th>
                <th className="py-2.5 px-3.5 border-r border-white/20 whitespace-nowrap">ACCOUNT TITLE</th>
                <th className="py-2.5 px-3.5 border-r border-white/20 text-right whitespace-nowrap">DEBIT</th>
                <th className="py-2.5 px-3.5 border-r border-white/20 text-right whitespace-nowrap">TDS</th>
                <th className="py-2.5 px-3.5 border-r border-white/20 text-right whitespace-nowrap">CREDIT</th>
                <th className="py-2.5 px-3.5 text-right whitespace-nowrap">BALANCE</th>
              </tr>
            </thead>
            <tbody className="text-[12px]">
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-[var(--mut)] text-[12.5px]"
                  >
                    No ledger transactions match the selected period or filter.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => (
                  <tr
                    key={row.key}
                    onClick={() => onSelectInvoice?.(row.invoice)}
                    className="odd:bg-[var(--panel)] even:bg-[var(--in)]/75 hover:bg-[var(--hov)] border-b border-[var(--bd)] transition-colors cursor-pointer"
                  >
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] font-num whitespace-nowrap text-[var(--ink2)]">
                      {row.dateLabel}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] font-num font-semibold whitespace-nowrap text-[var(--ink)]">
                      {row.glCode}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] text-[var(--ink)]">
                      {row.description}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] whitespace-nowrap text-[var(--ink2)]">
                      {row.accountTitle}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] text-right font-num font-semibold whitespace-nowrap text-[var(--ink)]">
                      {row.debit > 0 ? formatExactINR(row.debit) : '—'}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] text-right font-num font-semibold whitespace-nowrap text-[var(--pastel-honey-fg)]">
                      {row.tds > 0 ? formatExactINR(row.tds) : '—'}
                    </td>
                    <td className="py-2 px-3.5 border-r border-[var(--bd)] text-right font-num font-semibold whitespace-nowrap text-[var(--success-fg)]">
                      {row.credit > 0 ? formatExactINR(row.credit) : '—'}
                    </td>
                    <td className="py-2 px-3.5 text-right font-num font-bold whitespace-nowrap bg-[var(--in)]/45 text-[var(--ink)]">
                      {formatExactINR(row.balance)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[var(--th-surface)] text-[var(--th-text)] border-t-2 border-[var(--ink)]/80 text-[12px] font-extrabold">
                <td colSpan={4} className="py-2.5 px-3.5 border-r border-[var(--bd)] uppercase tracking-wider">
                  Closing Ledger Summary ({visibleRows.length} entries shown)
                </td>
                <td className="py-2.5 px-3.5 border-r border-[var(--bd)] text-right font-num whitespace-nowrap">
                  {formatExactINR(totalDebit)}
                </td>
                <td className="py-2.5 px-3.5 border-r border-[var(--bd)] text-right font-num whitespace-nowrap text-[var(--pastel-honey-fg)]">
                  {formatExactINR(totalTds)}
                </td>
                <td className="py-2.5 px-3.5 border-r border-[var(--bd)] text-right font-num whitespace-nowrap text-[var(--success-fg)]">
                  {formatExactINR(totalCredit)}
                </td>
                <td className="py-2.5 px-3.5 text-right font-num font-extrabold whitespace-nowrap text-[var(--th-text)]">
                  {formatExactINR(closingBalance)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </div>
  );
}
