import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, CheckCircle2, ClockAlert, X } from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  formatDateIN,
  formatExactINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  getFinancialYear,
  getInvoiceStatus,
  getLiveDueDays,
  getOutstandingForInvoice,
  isInvoicePaymentComplete,
  splitPoReference,
} from '../utils/invoiceMetrics.ts';

interface InvoiceDrawerProps {
  invoice: InvoiceRecord | null;
  onClose: () => void;
  onMarkPaid: (invoiceId: string) => void;
  onMarkDue: (invoiceId: string) => void;
  onViewInInvoices: (invoice: InvoiceRecord) => void;
}

export function InvoiceDrawer({
  invoice,
  onClose,
  onMarkPaid,
  onMarkDue,
  onViewInInvoices,
}: InvoiceDrawerProps) {
  useEffect(() => {
    if (!invoice) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoice, onClose]);

  if (!invoice) return null;

  const status = getInvoiceStatus(invoice);
  const outstanding = getOutstandingForInvoice(invoice);
  const po = splitPoReference(invoice.poNumber, invoice.poDate);

  const breakdownRows: Array<{
    label: string;
    value: string;
    valueClass?: string;
    rowClass?: string;
  }> = [
    {
      label: 'Quantity',
      value: formatNumberIN(invoice.qty),
      valueClass: 'font-semibold text-[var(--ink)]',
    },
    {
      label: 'Basic Value',
      value: formatExactINR(invoice.basicValue),
      valueClass: 'font-semibold text-[var(--ink)]',
    },
    {
      label: 'CGST (9%)',
      value: formatExactINR(invoice.cgst),
      valueClass: 'text-[var(--ink2)]',
    },
    {
      label: 'SGST (9%)',
      value: formatExactINR(invoice.sgst),
      valueClass: 'text-[var(--ink2)]',
    },
    {
      label: 'IGST',
      value: formatExactINR(invoice.igst ?? null),
      valueClass: 'text-[var(--ink2)]',
    },
    {
      label: 'TDS @ 0.10%',
      value: formatExactINR(invoice.tds),
      valueClass: 'text-[var(--ink2)]',
    },
    {
      label: 'Net Payment Due',
      value: formatExactINR(invoice.paymentDue),
      valueClass: 'font-semibold text-[var(--ink)]',
      rowClass: 'bg-[var(--in)]/50',
    },
    {
      label: 'Payment Received',
      value: formatExactINR(invoice.paymentReceived),
      valueClass:
        invoice.paymentReceived !== null
          ? 'font-semibold text-emerald-700 dark:text-emerald-300'
          : 'text-[var(--mut)]',
    },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 lg:pl-[calc(226px+1.5rem)] bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-invoice-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[860px] max-h-[90vh] bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-[4px] shadow-2xl flex flex-col overflow-hidden animate-panel-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--bd)] flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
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
              <span className="text-[11px] font-semibold text-[var(--mut)]">
                FY {getFinancialYear(invoice.date)}
              </span>
              <span className="text-[11px] text-[var(--mut)]" aria-hidden="true">
                •
              </span>
              <span className="text-[11.5px] text-[var(--mut)]">
                Raised on {formatDateIN(invoice.date)}
              </span>
            </div>
            <h2
              id="drawer-invoice-title"
              className="mt-1 text-[18px] sm:text-[20px] font-bold font-num tracking-tight text-[var(--ink)] truncate"
            >
              {formatInvoiceNo(invoice.invoiceNo)}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice details"
            className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body (landscape two-column layout) */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 sm:py-5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
            {/* Left summary column */}
            <div className="sm:col-span-5 flex flex-col gap-3">
              {/* Company card */}
              <div className="p-3.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[var(--ink)] leading-snug">
                    {getCompanyName(invoice.companyIndex)}
                  </div>
                  <div className="text-[11.5px] font-num text-[var(--mut)] mt-0.5 truncate">
                    PO: {po.poNumber}
                    {po.poDateDisplay !== '—' ? ` · Date: ${po.poDateDisplay}` : ''}
                  </div>
                </div>
              </div>

              {/* Primary numbers */}
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-3">
                <div className="p-3.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                    Gross Value
                  </div>
                  <div className="mt-1 text-[17px] sm:text-[18px] font-bold font-num text-[var(--ink)]">
                    {formatExactINR(invoice.grossValue)}
                  </div>
                </div>
                <div className="p-3.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                    Outstanding
                  </div>
                  <div
                    className={`mt-1 text-[17px] sm:text-[18px] font-bold font-num ${
                      outstanding > 0
                        ? 'text-rose-600 dark:text-rose-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {formatExactINR(outstanding)}
                  </div>
                </div>
              </div>

              {/* Settlement timing */}
              <div className="grid grid-cols-2 gap-3 mt-auto">
                <div className="p-3 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                    Received Date
                  </div>
                  <div className="mt-1 text-[13px] font-semibold font-num text-[var(--ink)]">
                    {formatDateIN(invoice.paymentReceivedDate)}
                  </div>
                </div>
                <div className="p-3 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                    Due Days
                  </div>
                  <div className="mt-1 text-[13px] font-semibold font-num text-[var(--ink)]">
                    {isInvoicePaymentComplete(invoice) ? (
                      <span className="text-[var(--pastel-sage-fg)] font-bold">Complete</span>
                    ) : (
                      `${getLiveDueDays(invoice)} days`
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Right detailed breakdown column */}
            <div className="sm:col-span-7 flex flex-col">
              <div className="rounded-[4px] border border-[var(--bd)] divide-y divide-[var(--bd)] text-[12.5px] flex-1 flex flex-col overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--in)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--mut)]">
                  Amount &amp; Tax Breakdown
                </div>
                <div className="divide-y divide-[var(--bd)] flex-1 flex flex-col justify-between">
                  {breakdownRows.map((row) => (
                    <div
                      key={row.label}
                      className={`flex items-center justify-between px-4 py-2.5 flex-1 ${row.rowClass ?? ''}`}
                    >
                      <span className="text-[var(--mut)]">{row.label}</span>
                      <span className={`font-num ${row.valueClass ?? ''}`}>
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--bd)] flex flex-wrap items-center justify-between gap-2 bg-[var(--in)] shrink-0">
          <button
            type="button"
            onClick={() => onViewInInvoices(invoice)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors"
          >
            View in Invoices
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {status !== 'Paid' ? (
            <button
              type="button"
              onClick={() => onMarkPaid(invoice.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Mark as Paid
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onMarkDue(invoice.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-semibold transition-colors"
            >
              <ClockAlert className="w-3.5 h-3.5" aria-hidden="true" />
              Mark as Due
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
