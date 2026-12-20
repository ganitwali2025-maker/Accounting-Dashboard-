import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Pencil, RotateCcw, X } from 'lucide-react';
import { COMPANIES, ensureCompanyIndex, type InvoiceRecord } from '../data/invoicesData.ts';
import { DEFAULT_SETTINGS, type TaxRates } from '../utils/appSettings.ts';
import {
  computeDaysSinceInvoice,
  formatDateIN,
  formatExactINR,
  formatInvoiceNo,
  formatNumberIN,
  getCompanyName,
  getInvoiceStatus,
  getLiveDueDays,
  isInvoicePaymentComplete,
  splitPoReference,
} from '../utils/invoiceMetrics.ts';

interface EditInvoiceModalProps {
  invoice: InvoiceRecord | null;
  taxRates?: TaxRates;
  onClose: () => void;
  onConfirmSave: (previous: InvoiceRecord, updated: InvoiceRecord) => void;
}

type EditStatusOption = 'Due' | 'Unpaid' | 'Paid';

function getTodayLocalIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toInputNumStr(val: number | null | undefined, emptyIfNull = false): string {
  if (val === null || val === undefined || !Number.isFinite(val)) {
    return emptyIfNull ? '' : '0';
  }
  return String(val);
}

/**
 * Centered modal for auditing and correcting an existing Sale A/C invoice,
 * requiring an explicit centered confirmation step before committing changes.
 */
export function EditInvoiceModal({
  invoice,
  taxRates = DEFAULT_SETTINGS,
  onClose,
  onConfirmSave,
}: EditInvoiceModalProps) {
  const [date, setDate] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [companyIndex, setCompanyIndex] = useState(0);
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState('');
  const [qtyStr, setQtyStr] = useState('');
  const [taxMode, setTaxMode] = useState<'cgst_sgst' | 'igst'>('cgst_sgst');
  const [autoCalcTax, setAutoCalcTax] = useState(true);
  const [basicValueStr, setBasicValueStr] = useState('');
  const [cgstStr, setCgstStr] = useState('0');
  const [sgstStr, setSgstStr] = useState('0');
  const [igstStr, setIgstStr] = useState('0');
  const [tdsStr, setTdsStr] = useState('0');
  const [grossValueStr, setGrossValueStr] = useState('0');
  const [paymentDueStr, setPaymentDueStr] = useState('0');
  const [paymentReceivedStr, setPaymentReceivedStr] = useState('');
  const [paymentReceivedDate, setPaymentReceivedDate] = useState('');
  const [statusChoice, setStatusChoice] = useState<EditStatusOption>('Due');
  const [error, setError] = useState('');
  const [confirmDraft, setConfirmDraft] = useState<InvoiceRecord | null>(null);

  useEffect(() => {
    if (!invoice) {
      setConfirmDraft(null);
      return;
    }
    const resolvedIdx = invoice.companyName
      ? ensureCompanyIndex(invoice.companyName)
      : invoice.companyIndex;
    const po = splitPoReference(invoice.poNumber, invoice.poDate);
    const hasIgst =
      (invoice.igst ?? 0) > 0 && (invoice.cgst ?? 0) === 0 && (invoice.sgst ?? 0) === 0;

    setDate(invoice.date);
    setInvoiceNo(invoice.invoiceNo === 'nan' ? '' : invoice.invoiceNo);
    setCompanyIndex(resolvedIdx);
    setPoNumber(po.poNumber === '—' ? '' : po.poNumber);
    setPoDate(po.poDateIso ?? '');
    setQtyStr(toInputNumStr(invoice.qty, true));
    setTaxMode(hasIgst ? 'igst' : 'cgst_sgst');
    setAutoCalcTax(true);
    setBasicValueStr(toInputNumStr(invoice.basicValue, true));
    setCgstStr(toInputNumStr(invoice.cgst));
    setSgstStr(toInputNumStr(invoice.sgst));
    setIgstStr(toInputNumStr(invoice.igst));
    setTdsStr(toInputNumStr(invoice.tds));
    setGrossValueStr(toInputNumStr(invoice.grossValue));
    setPaymentDueStr(toInputNumStr(invoice.paymentDue));
    setPaymentReceivedStr(toInputNumStr(invoice.paymentReceived, true));
    setPaymentReceivedDate(invoice.paymentReceivedDate ?? '');
    setStatusChoice(getInvoiceStatus(invoice));
    setError('');
    setConfirmDraft(null);
  }, [invoice]);

  useEffect(() => {
    if (!invoice) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (confirmDraft) {
          setConfirmDraft(null);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [invoice, confirmDraft, onClose]);

  const igstRate = taxRates.cgstRate + taxRates.sgstRate;

  function applyTaxRecalc(basicValStr: string, mode: 'cgst_sgst' | 'igst') {
    const basicNum = Number(basicValStr);
    if (!Number.isFinite(basicNum) || basicNum < 0) return;
    const nextCgst =
      mode === 'cgst_sgst' ? Number((basicNum * (taxRates.cgstRate / 100)).toFixed(2)) : 0;
    const nextSgst =
      mode === 'cgst_sgst' ? Number((basicNum * (taxRates.sgstRate / 100)).toFixed(2)) : 0;
    const nextIgst =
      mode === 'igst' ? Number((basicNum * (igstRate / 100)).toFixed(2)) : 0;
    const nextTds = Number((basicNum * (taxRates.tdsRate / 100)).toFixed(2));
    const nextGross = Number((basicNum + nextCgst + nextSgst + nextIgst).toFixed(2));
    const nextDue = Number((nextGross - nextTds).toFixed(2));
    setCgstStr(String(nextCgst));
    setSgstStr(String(nextSgst));
    setIgstStr(String(nextIgst));
    setTdsStr(String(nextTds));
    setGrossValueStr(String(nextGross));
    setPaymentDueStr(String(nextDue));
  }

  const previewRecord = useMemo<InvoiceRecord | null>(() => {
    if (!invoice) return null;
    const grossNum = Number(grossValueStr) || 0;
    const dueNum = Number(paymentDueStr) || 0;
    const recTrim = paymentReceivedStr.trim();
    const recNum = recTrim === '' ? null : Number(recTrim);
    const settled = recNum !== null && Number.isFinite(recNum) && dueNum - recNum <= 0.5;
    const isDueFlag = statusChoice === 'Due' && !settled;
    const draft: InvoiceRecord = {
      ...invoice,
      date: date || invoice.date,
      companyIndex,
      companyName: getCompanyName(companyIndex),
      poNumber: poNumber.trim(),
      poDate: poDate.trim() || null,
      qty: qtyStr.trim() === '' ? null : Number(qtyStr),
      grossValue: grossNum,
      basicValue: basicValueStr.trim() === '' ? null : Number(basicValueStr),
      tds: tdsStr.trim() === '' ? null : Number(tdsStr),
      cgst: cgstStr.trim() === '' ? null : Number(cgstStr),
      sgst: sgstStr.trim() === '' ? null : Number(sgstStr),
      igst: taxMode === 'igst' || Number(igstStr) > 0 ? Number(igstStr) : null,
      invoiceNo: invoiceNo.trim() || 'Pending Ref',
      paymentDue: dueNum,
      paymentReceived: recNum !== null && Number.isFinite(recNum) ? recNum : null,
      paymentReceivedDate:
        recNum !== null && Number.isFinite(recNum) && paymentReceivedDate.trim()
          ? paymentReceivedDate.trim()
          : null,
      isDue: isDueFlag,
      dueDays: 0,
    };
    draft.dueDays = isInvoicePaymentComplete(draft) ? 0 : computeDaysSinceInvoice(draft.date);
    return draft;
  }, [
    invoice,
    date,
    companyIndex,
    poNumber,
    poDate,
    qtyStr,
    grossValueStr,
    basicValueStr,
    tdsStr,
    cgstStr,
    sgstStr,
    igstStr,
    taxMode,
    invoiceNo,
    paymentDueStr,
    paymentReceivedStr,
    paymentReceivedDate,
    statusChoice,
  ]);

  const changeSummary = useMemo(() => {
    if (!invoice || !confirmDraft) return [];
    const diffs: Array<{ label: string; before: string; after: string }> = [];
    if (invoice.date !== confirmDraft.date) {
      diffs.push({
        label: 'Invoice Date',
        before: formatDateIN(invoice.date),
        after: formatDateIN(confirmDraft.date),
      });
    }
    if (formatInvoiceNo(invoice.invoiceNo) !== formatInvoiceNo(confirmDraft.invoiceNo)) {
      diffs.push({
        label: 'Invoice No',
        before: formatInvoiceNo(invoice.invoiceNo),
        after: formatInvoiceNo(confirmDraft.invoiceNo),
      });
    }
    if (invoice.companyIndex !== confirmDraft.companyIndex) {
      diffs.push({
        label: 'Company',
        before: getCompanyName(invoice.companyIndex),
        after: getCompanyName(confirmDraft.companyIndex),
      });
    }
    const oldPo = splitPoReference(invoice.poNumber, invoice.poDate);
    const newPo = splitPoReference(confirmDraft.poNumber, confirmDraft.poDate);
    if (oldPo.poNumber !== newPo.poNumber || oldPo.poDateDisplay !== newPo.poDateDisplay) {
      diffs.push({
        label: 'PO Ref',
        before: `${oldPo.poNumber}${oldPo.poDateDisplay !== '—' ? ` (${oldPo.poDateDisplay})` : ''}`,
        after: `${newPo.poNumber}${newPo.poDateDisplay !== '—' ? ` (${newPo.poDateDisplay})` : ''}`,
      });
    }
    if ((invoice.qty ?? null) !== (confirmDraft.qty ?? null)) {
      diffs.push({
        label: 'Qty',
        before: formatNumberIN(invoice.qty),
        after: formatNumberIN(confirmDraft.qty),
      });
    }
    if ((invoice.basicValue ?? null) !== (confirmDraft.basicValue ?? null)) {
      diffs.push({
        label: 'Basic Value',
        before: formatExactINR(invoice.basicValue),
        after: formatExactINR(confirmDraft.basicValue),
      });
    }
    if (invoice.grossValue !== confirmDraft.grossValue) {
      diffs.push({
        label: 'Gross Value',
        before: formatExactINR(invoice.grossValue),
        after: formatExactINR(confirmDraft.grossValue),
      });
    }
    if (invoice.paymentDue !== confirmDraft.paymentDue) {
      diffs.push({
        label: 'Payment Due',
        before: formatExactINR(invoice.paymentDue),
        after: formatExactINR(confirmDraft.paymentDue),
      });
    }
    if ((invoice.paymentReceived ?? null) !== (confirmDraft.paymentReceived ?? null)) {
      diffs.push({
        label: 'Payment Received',
        before: formatExactINR(invoice.paymentReceived),
        after: formatExactINR(confirmDraft.paymentReceived),
      });
    }
    if ((invoice.paymentReceivedDate ?? null) !== (confirmDraft.paymentReceivedDate ?? null)) {
      diffs.push({
        label: 'Received Date',
        before: formatDateIN(invoice.paymentReceivedDate),
        after: formatDateIN(confirmDraft.paymentReceivedDate),
      });
    }
    if (getInvoiceStatus(invoice) !== getInvoiceStatus(confirmDraft)) {
      diffs.push({
        label: 'Status',
        before: getInvoiceStatus(invoice),
        after: getInvoiceStatus(confirmDraft),
      });
    }
    return diffs;
  }, [invoice, confirmDraft]);

  if (!invoice) return null;

  function parseOptionalNonNeg(raw: string, label: string): number | null | 'ERR' {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num < 0) {
      setError(`${label} must be a valid non-negative number.`);
      return 'ERR';
    }
    return num;
  }

  function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice) return;

    if (!date.trim()) {
      setError('Please select an invoice date.');
      return;
    }
    const cleanInvNo = invoiceNo.trim();
    if (!cleanInvNo) {
      setError('Please enter an invoice number.');
      return;
    }
    const cleanPo = poNumber.trim();
    if (!cleanPo) {
      setError('Please enter a PO number.');
      return;
    }

    const qtyVal = parseOptionalNonNeg(qtyStr, 'Quantity');
    if (qtyVal === 'ERR') return;
    const basicVal = parseOptionalNonNeg(basicValueStr, 'Basic value');
    if (basicVal === 'ERR') return;
    const cgstVal = parseOptionalNonNeg(cgstStr, 'CGST');
    if (cgstVal === 'ERR') return;
    const sgstVal = parseOptionalNonNeg(sgstStr, 'SGST');
    if (sgstVal === 'ERR') return;
    const igstVal = parseOptionalNonNeg(igstStr, 'IGST');
    if (igstVal === 'ERR') return;
    const tdsVal = parseOptionalNonNeg(tdsStr, 'TDS');
    if (tdsVal === 'ERR') return;
    const recVal = parseOptionalNonNeg(paymentReceivedStr, 'Payment received');
    if (recVal === 'ERR') return;

    const grossNum = Number(grossValueStr);
    if (!Number.isFinite(grossNum) || grossNum < 0) {
      setError('Gross value must be a valid non-negative number.');
      return;
    }
    const dueNum = Number(paymentDueStr);
    if (!Number.isFinite(dueNum) || dueNum < 0) {
      setError('Payment due must be a valid non-negative number.');
      return;
    }

    const settled = recVal !== null && dueNum - recVal <= 0.5;
    const isDueFlag = settled ? false : statusChoice === 'Due';
    const nextRecord: InvoiceRecord = {
      ...invoice,
      date: date.trim(),
      companyIndex,
      companyName: getCompanyName(companyIndex),
      poNumber: cleanPo,
      poDate: poDate.trim() || null,
      qty: qtyVal,
      grossValue: Number(grossNum.toFixed(2)),
      basicValue: basicVal === null ? null : Number(basicVal.toFixed(2)),
      tds: tdsVal === null ? null : Number(tdsVal.toFixed(2)),
      cgst: cgstVal === null ? 0 : Number(cgstVal.toFixed(2)),
      sgst: sgstVal === null ? 0 : Number(sgstVal.toFixed(2)),
      igst: taxMode === 'igst' || (igstVal ?? 0) > 0 ? Number((igstVal ?? 0).toFixed(2)) : null,
      invoiceNo: cleanInvNo,
      paymentDue: Number(dueNum.toFixed(2)),
      paymentReceived: recVal === null ? null : Number(recVal.toFixed(2)),
      paymentReceivedDate:
        recVal !== null ? paymentReceivedDate.trim() || getTodayLocalIso() : null,
      isDue: isDueFlag,
      dueDays: 0,
    };
    nextRecord.dueDays = isInvoicePaymentComplete(nextRecord)
      ? 0
      : computeDaysSinceInvoice(nextRecord.date);

    setError('');
    setConfirmDraft(nextRecord);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center p-4 lg:pl-[calc(260px+1rem)] bg-black/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-invoice-title"
      onClick={onClose}
    >
      {confirmDraft ? (
        <div
          className="w-full max-w-[460px] bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-[4px] shadow-2xl overflow-hidden animate-panel-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[4px] bg-amber-500/15 text-amber-600 dark:text-amber-300 grid place-items-center shrink-0">
                <CheckCircle2 className="w-4.5 h-4.5" aria-hidden="true" />
              </span>
              <div>
                <h2 id="edit-invoice-title" className="text-[16px] font-bold text-[var(--ink)]">
                  Confirm Bill Changes?
                </h2>
                <p className="text-[11.5px] text-[var(--mut)]">
                  Review updated details before saving to Sales Account
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close confirmation"
              className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="p-5 space-y-3.5">
            <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3.5 space-y-1.5 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold font-num text-[var(--ink)]">
                  {formatInvoiceNo(confirmDraft.invoiceNo)}
                </span>
                <span className="text-[11px] font-num text-[var(--mut)]">
                  {formatDateIN(confirmDraft.date)}
                </span>
              </div>
              <div className="text-[var(--ink2)] font-medium truncate">
                {getCompanyName(confirmDraft.companyIndex)}
              </div>
              <div className="flex items-center justify-between text-[11.5px] text-[var(--mut)] pt-1 border-t border-[var(--bd)]">
                <span>
                  Gross: <strong className="font-num text-[var(--ink)]">{formatExactINR(confirmDraft.grossValue)}</strong>
                </span>
                <span>
                  Due: <strong className="font-num text-[var(--ink)]">{formatExactINR(confirmDraft.paymentDue)}</strong>
                </span>
                <span>
                  Recd:{' '}
                  <strong className="font-num text-emerald-700 dark:text-emerald-300">
                    {formatExactINR(confirmDraft.paymentReceived)}
                  </strong>
                </span>
              </div>
            </div>

            {changeSummary.length > 0 ? (
              <div className="max-h-44 overflow-y-auto rounded-[4px] border border-[var(--bd)] divide-y divide-[var(--bd)] text-[11.5px]">
                {changeSummary.map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-2 flex items-center justify-between gap-3 bg-[var(--panel)]"
                  >
                    <span className="font-semibold text-[var(--ink2)] shrink-0">
                      {item.label}
                    </span>
                    <span className="font-num text-right truncate">
                      <span className="line-through text-[var(--mut)] mr-1.5">
                        {item.before}
                      </span>
                      <span className="font-bold text-[var(--accent-soft-fg)]">
                        {item.after}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-3.5 py-2.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12px] text-[var(--mut)]">
                No field values changed. Click Confirm to keep current bill details.
              </div>
            )}

            <div className="pt-1 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDraft(null)}
                className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
              >
                Back to Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmSave(invoice, confirmDraft);
                  setConfirmDraft(null);
                  onClose();
                }}
                className="px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer shadow-xs"
              >
                Confirm &amp; Save
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          className="w-full max-w-[660px] max-h-[90vh] bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-[4px] shadow-2xl flex flex-col overflow-hidden animate-panel-in"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
                <Pencil className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="edit-invoice-title"
                  className="text-[16.5px] font-bold text-[var(--ink)] truncate"
                >
                  Edit Bill: {formatInvoiceNo(invoice.invoiceNo)}
                </h2>
                <p className="text-[11.5px] text-[var(--mut)] truncate">
                  Audit &amp; update wrong date, PO, quantity, tax, amount, or payment details
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close edit bill modal"
              className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleReviewSubmit} className="p-5 space-y-3.5 overflow-y-auto">
            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-[4px] bg-rose-500/15 text-rose-700 dark:text-rose-200 text-[12px] font-medium"
              >
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="edit-inv-date"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Invoice Date
                </label>
                <input
                  id="edit-inv-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-no"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Invoice No
                </label>
                <input
                  id="edit-inv-no"
                  type="text"
                  required
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-company"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Company Name
                </label>
                <select
                  id="edit-inv-company"
                  value={companyIndex}
                  onChange={(e) => setCompanyIndex(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] text-[var(--ink)]"
                >
                  {COMPANIES.map((c, idx) => (
                    <option key={`${c}-${idx}`} value={idx}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="edit-inv-po"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  PO Number
                </label>
                <input
                  id="edit-inv-po"
                  type="text"
                  required
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-po-date"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  PO Date
                </label>
                <input
                  id="edit-inv-po-date"
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-qty"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Qty
                </label>
                <input
                  id="edit-inv-qty"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Optional"
                  value={qtyStr}
                  onChange={(e) => setQtyStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[11.5px] font-semibold text-[var(--ink2)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoCalcTax}
                    onChange={(e) => {
                      const nextAuto = e.target.checked;
                      setAutoCalcTax(nextAuto);
                      if (nextAuto && basicValueStr.trim() !== '') {
                        applyTaxRecalc(basicValueStr, taxMode);
                      }
                    }}
                    className="rounded border-[var(--bd)]"
                  />
                  <span>
                    Auto-calculate GST ({taxRates.cgstRate}+{taxRates.sgstRate}%) &amp; TDS (
                    {taxRates.tdsRate.toFixed(2)}%) when Basic Value changes
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => applyTaxRecalc(basicValueStr, taxMode)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Recalculate
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label
                    htmlFor="edit-inv-basic"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Basic Value (₹)
                  </label>
                  <input
                    id="edit-inv-basic"
                    type="number"
                    min="0"
                    step="any"
                    value={basicValueStr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBasicValueStr(val);
                      if (autoCalcTax) applyTaxRecalc(val, taxMode);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num font-semibold text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-tax-mode"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    GST Type
                  </label>
                  <select
                    id="edit-inv-tax-mode"
                    value={taxMode}
                    onChange={(e) => {
                      const nextMode = e.target.value as 'cgst_sgst' | 'igst';
                      setTaxMode(nextMode);
                      if (autoCalcTax) applyTaxRecalc(basicValueStr, nextMode);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] text-[var(--ink)]"
                  >
                    <option value="cgst_sgst">CGST + SGST</option>
                    <option value="igst">IGST ({igstRate}%)</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-cgst"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    CGST (₹)
                  </label>
                  <input
                    id="edit-inv-cgst"
                    type="number"
                    min="0"
                    step="any"
                    value={cgstStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setCgstStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-sgst"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    SGST (₹)
                  </label>
                  <input
                    id="edit-inv-sgst"
                    type="number"
                    min="0"
                    step="any"
                    value={sgstStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setSgstStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-igst"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    IGST (₹)
                  </label>
                  <input
                    id="edit-inv-igst"
                    type="number"
                    min="0"
                    step="any"
                    value={igstStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setIgstStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-tds"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    TDS (₹)
                  </label>
                  <input
                    id="edit-inv-tds"
                    type="number"
                    min="0"
                    step="any"
                    value={tdsStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setTdsStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-gross"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Gross Value (₹)
                  </label>
                  <input
                    id="edit-inv-gross"
                    type="number"
                    min="0"
                    step="any"
                    value={grossValueStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setGrossValueStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num font-bold text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-inv-due"
                    className="block text-[11px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Payment Due (₹)
                  </label>
                  <input
                    id="edit-inv-due"
                    type="number"
                    min="0"
                    step="any"
                    value={paymentDueStr}
                    onChange={(e) => {
                      setAutoCalcTax(false);
                      setPaymentDueStr(e.target.value);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-num font-bold text-[var(--ink)]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="edit-inv-received"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Payment Received (₹)
                </label>
                <input
                  id="edit-inv-received"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Leave blank if unpaid"
                  value={paymentReceivedStr}
                  onChange={(e) => {
                    const nextRec = e.target.value;
                    setPaymentReceivedStr(nextRec);
                    const dueNum = Number(paymentDueStr) || 0;
                    const recNum = Number(nextRec);
                    if (nextRec.trim() !== '' && Number.isFinite(recNum) && dueNum - recNum <= 0.5) {
                      setStatusChoice('Paid');
                      if (!paymentReceivedDate) setPaymentReceivedDate(getTodayLocalIso());
                    }
                  }}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-rec-date"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Payment Received Date
                </label>
                <input
                  id="edit-inv-rec-date"
                  type="date"
                  value={paymentReceivedDate}
                  onChange={(e) => setPaymentReceivedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-inv-status"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Bill Status
                </label>
                <select
                  id="edit-inv-status"
                  value={statusChoice}
                  onChange={(e) => {
                    const nextStatus = e.target.value as EditStatusOption;
                    setStatusChoice(nextStatus);
                    if (nextStatus === 'Paid') {
                      if (!paymentReceivedStr.trim()) setPaymentReceivedStr(paymentDueStr);
                      if (!paymentReceivedDate.trim()) setPaymentReceivedDate(getTodayLocalIso());
                    } else if (paymentReceivedStr.trim()) {
                      const dueNum = Number(paymentDueStr) || 0;
                      const recNum = Number(paymentReceivedStr) || 0;
                      if (dueNum - recNum <= 0.5) {
                        setPaymentReceivedStr('');
                        setPaymentReceivedDate('');
                      }
                    }
                  }}
                  className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] text-[var(--ink)]"
                >
                  <option value="Due">Due</option>
                  <option value="Unpaid">Not Due</option>
                  <option value="Paid">Paid</option>
                </select>
              </div>
            </div>

            {previewRecord && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[11.5px]">
                <span className="text-[var(--mut)]">
                  Payment Diff:{' '}
                  <strong className="font-num text-[var(--ink)]">
                    {formatExactINR(
                      Number(
                        (previewRecord.paymentDue - (previewRecord.paymentReceived ?? 0)).toFixed(2),
                      ),
                    )}
                  </strong>
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-semibold font-num ${
                    isInvoicePaymentComplete(previewRecord)
                      ? 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                      : 'bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)]'
                  }`}
                >
                  {isInvoicePaymentComplete(previewRecord)
                    ? 'Due Days: Complete'
                    : `Due Days: ${getLiveDueDays(previewRecord)} ${
                        getLiveDueDays(previewRecord) === 1 ? 'day' : 'days'
                      }`}
                </span>
              </div>
            )}

            <div className="pt-1 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer shadow-xs"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>,
    document.body,
  );
}
