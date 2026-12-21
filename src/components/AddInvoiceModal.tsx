import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { COMPANIES, type InvoiceRecord } from '../data/invoicesData.ts';
import { computeDaysSinceInvoice, formatExactINR, formatNumberIN } from '../utils/invoiceMetrics.ts';
import {
  normalizePoKey,
  type PoBilledProgress,
  type PoEntryRecord,
} from '../utils/poDirectory.ts';

import { DEFAULT_SETTINGS, type TaxRates } from '../utils/appSettings.ts';

interface AddInvoiceModalProps {
  open: boolean;
  onClose: () => void;
  onAddInvoice: (invoice: InvoiceRecord) => void;
  taxRates?: TaxRates;
  activePos?: Array<{ po: PoEntryRecord; progress: PoBilledProgress }>;
  initialPoDraft?: { po: PoEntryRecord; remainingQty: number } | null;
}

function getTodayLocalIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function AddInvoiceModal({
  open,
  onClose,
  onAddInvoice,
  taxRates = DEFAULT_SETTINGS,
  activePos = [],
  initialPoDraft = null,
}: AddInvoiceModalProps) {
  const todayIso = getTodayLocalIso();
  const [date, setDate] = useState(todayIso);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [companyIndex, setCompanyIndex] = useState(0);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [poDate, setPoDate] = useState(todayIso);
  const [taxMode, setTaxMode] = useState<'cgst_sgst' | 'igst'>('cgst_sgst');
  const [qty, setQty] = useState('10');
  const [basicValueStr, setBasicValueStr] = useState('500000');
  const [markPaid, setMarkPaid] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const currentDay = getTodayLocalIso();
    setDate(currentDay);
    setMarkPaid(false);
    if (initialPoDraft) {
      const remQty = Math.max(0, initialPoDraft.remainingQty);
      setSelectedPoId(initialPoDraft.po.id);
      setCompanyIndex(initialPoDraft.po.companyIndex);
      setPoNumber(initialPoDraft.po.poNumber);
      setPoDate(initialPoDraft.po.poDate);
      setQty(remQty > 0 ? String(remQty) : '');
      setBasicValueStr(
        remQty > 0
          ? String(Number((remQty * initialPoDraft.po.rate).toFixed(2)))
          : '',
      );
      setError('');
    } else {
      setSelectedPoId('');
      setInvoiceNo('');
      setPoNumber('');
      setPoDate(currentDay);
      setTaxMode('cgst_sgst');
      setQty('10');
      setBasicValueStr('500000');
      setError('');
    }
  }, [open, initialPoDraft]);

  const linkedPo = useMemo(() => {
    if (selectedPoId) {
      const found = activePos.find((item) => item.po.id === selectedPoId);
      if (found) return found;
    }
    if (poNumber.trim()) {
      const key = normalizePoKey(poNumber);
      return activePos.find((item) => normalizePoKey(item.po.poNumber) === key) ?? null;
    }
    return null;
  }, [activePos, poNumber, selectedPoId]);

  function applyLinkedPo(item: { po: PoEntryRecord; progress: PoBilledProgress } | null) {
    if (!item) {
      setSelectedPoId('');
      return;
    }
    const rem = item.progress.remainingQty;
    setSelectedPoId(item.po.id);
    setCompanyIndex(item.po.companyIndex);
    setPoNumber(item.po.poNumber);
    setPoDate(item.po.poDate);
    setQty(String(rem));
    setBasicValueStr(String(Number((rem * item.po.rate).toFixed(2))));
    setError('');
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const basicNum = Number(basicValueStr);
  const validBasic = Number.isFinite(basicNum) && basicNum > 0;
  const igstRate = taxRates.cgstRate + taxRates.sgstRate;
  const cgst =
    validBasic && taxMode === 'cgst_sgst'
      ? Number((basicNum * (taxRates.cgstRate / 100)).toFixed(2))
      : 0;
  const sgst =
    validBasic && taxMode === 'cgst_sgst'
      ? Number((basicNum * (taxRates.sgstRate / 100)).toFixed(2))
      : 0;
  const igst =
    validBasic && taxMode === 'igst'
      ? Number((basicNum * (igstRate / 100)).toFixed(2))
      : 0;
  const tds = validBasic ? Number((basicNum * (taxRates.tdsRate / 100)).toFixed(2)) : 0;
  const gross = validBasic ? Number((basicNum + cgst + sgst + igst).toFixed(2)) : 0;
  const paymentDue = validBasic ? Number((gross - tds).toFixed(2)) : 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedNo = invoiceNo.trim();
    const trimmedPo = poNumber.trim();
    if (!trimmedNo) {
      setError('Please enter an invoice number (e.g., PMPPL/385/26-27).');
      return;
    }
    if (!trimmedPo) {
      setError('Please enter a PO number.');
      return;
    }
    if (!validBasic) {
      setError('Basic value must be a positive number.');
      return;
    }
    const parsedQty = qty.trim() === '' ? null : Number(qty);
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Quantity must be a valid non-negative number.');
      return;
    }

    const newRecord: InvoiceRecord = {
      id: `inv-custom-${Date.now()}`,
      date,
      companyIndex,
      companyName: COMPANIES[companyIndex] ?? '',
      poNumber: trimmedPo,
      poDate: poDate || null,
      qty: parsedQty,
      grossValue: gross,
      basicValue: basicNum,
      tds,
      cgst: taxMode === 'cgst_sgst' ? cgst : 0,
      sgst: taxMode === 'cgst_sgst' ? sgst : 0,
      igst: taxMode === 'igst' ? igst : null,
      invoiceNo: trimmedNo,
      paymentDue,
      paymentReceived: markPaid ? paymentDue : null,
      paymentReceivedDate: markPaid ? date : null,
      isDue: !markPaid,
      dueDays: markPaid ? 0 : computeDaysSinceInvoice(date),
    };

    onAddInvoice(newRecord);
    setInvoiceNo('');
    setPoNumber('');
    setSelectedPoId('');
    setError('');
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 lg:pl-[calc(264px+1rem)] bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-invoice-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[500px] bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-[4px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between">
          <div>
            <h2 id="add-invoice-title" className="text-[17px] font-bold text-[var(--ink)]">
              Add Supply Invoice
            </h2>
            <p className="text-[11.5px] text-[var(--mut)]">
              GST ({taxRates.cgstRate}% CGST + {taxRates.sgstRate}% SGST) &amp; {taxRates.tdsRate.toFixed(2)}% TDS are calculated automatically
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add invoice modal"
            className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-[4px] bg-rose-500/15 text-rose-700 dark:text-rose-200 text-[12px] font-medium"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-inv-date"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                Invoice Date
              </label>
              <input
                id="new-inv-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
              />
            </div>

            <div>
              <label
                htmlFor="new-inv-no"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                Invoice No
              </label>
              <input
                id="new-inv-no"
                type="text"
                placeholder="PMPPL/385/26-27"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
              />
            </div>
          </div>

          {activePos.length > 0 && (
            <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="new-inv-link-po"
                  className="text-[11.5px] font-semibold text-[var(--ink2)]"
                >
                  Select Open PO (Auto-Fill Balance Qty)
                </label>
                {linkedPo && (
                  <button
                    type="button"
                    onClick={() => applyLinkedPo(linkedPo)}
                    className="text-[10.5px] font-bold text-[var(--accent-soft-fg)] hover:underline cursor-pointer"
                  >
                    Use Full Balance ({formatNumberIN(linkedPo.progress.remainingQty)})
                  </button>
                )}
              </div>
              <select
                id="new-inv-link-po"
                value={linkedPo?.po.id ?? ''}
                onChange={(e) => {
                  const chosen =
                    activePos.find((item) => item.po.id === e.target.value) ?? null;
                  applyLinkedPo(chosen);
                }}
                className="w-full px-3 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] text-[var(--ink)] cursor-pointer"
              >
                <option value="">Manual PO Entry (Not linked)</option>
                {activePos.map(({ po, progress }) => (
                  <option key={po.id} value={po.id}>
                    {po.poNumber} · {po.partyName} · Bal: {formatNumberIN(progress.remainingQty)} / {formatNumberIN(po.qty)}
                  </option>
                ))}
              </select>
              {linkedPo && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mut)]">
                  <span>
                    PO Qty: <strong className="font-num text-[var(--ink)]">{formatNumberIN(linkedPo.po.qty)}</strong> ·
                    Billed: <strong className="font-num text-[var(--ink)]">{formatNumberIN(linkedPo.progress.billedQty)}</strong> ·
                    Balance: <strong className="font-num text-amber-600 dark:text-amber-400">{formatNumberIN(linkedPo.progress.remainingQty)}</strong> @ {formatExactINR(linkedPo.po.rate)}
                  </span>
                  {Number(qty) > linkedPo.progress.remainingQty && (
                    <span className="font-semibold text-amber-600 dark:text-amber-300">
                      Exceeds PO balance ({formatNumberIN(linkedPo.progress.remainingQty)})
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="new-inv-company"
              className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
            >
              Company
            </label>
            <select
              id="new-inv-company"
              value={companyIndex}
              onChange={(e) => setCompanyIndex(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] text-[var(--ink)]"
            >
              {COMPANIES.map((c, idx) => (
                <option key={c} value={idx}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="new-inv-po"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                PO Number
              </label>
              <input
                id="new-inv-po"
                type="text"
                placeholder="5000014774"
                value={poNumber}
                onChange={(e) => setPoNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
              />
            </div>
            <div>
              <label
                htmlFor="new-inv-po-date"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                PO Date
              </label>
              <input
                id="new-inv-po-date"
                type="date"
                value={poDate}
                onChange={(e) => setPoDate(e.target.value)}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
              />
            </div>
            <div>
              <label
                htmlFor="new-inv-qty"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                Qty
              </label>
              <input
                id="new-inv-qty"
                type="number"
                min="0"
                step="any"
                value={qty}
                onChange={(e) => {
                  const nextQty = e.target.value;
                  setQty(nextQty);
                  if (linkedPo) {
                    const qNum = Number(nextQty);
                    if (Number.isFinite(qNum) && qNum >= 0) {
                      setBasicValueStr(
                        String(Number((qNum * linkedPo.po.rate).toFixed(2))),
                      );
                    }
                  }
                }}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="new-inv-basic"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                Basic Value (₹)
              </label>
              <input
                id="new-inv-basic"
                type="number"
                min="1"
                step="any"
                value={basicValueStr}
                onChange={(e) => setBasicValueStr(e.target.value)}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[13px] font-num font-semibold text-[var(--ink)]"
              />
            </div>
            <div>
              <label
                htmlFor="new-inv-tax-mode"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                GST Type
              </label>
              <select
                id="new-inv-tax-mode"
                value={taxMode}
                onChange={(e) => setTaxMode(e.target.value as 'cgst_sgst' | 'igst')}
                className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] text-[var(--ink)]"
              >
                <option value="cgst_sgst">
                  CGST ({taxRates.cgstRate}%) + SGST ({taxRates.sgstRate}%)
                </option>
                <option value="igst">IGST ({igstRate}%)</option>
              </select>
            </div>
          </div>

          {/* Live tax preview */}
          <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
            <div>
              <div className="text-[var(--mut)]">
                {taxMode === 'igst' ? `IGST (${igstRate}%)` : 'CGST + SGST'}
              </div>
              <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                {formatExactINR(taxMode === 'igst' ? igst : cgst + sgst)}
              </div>
            </div>
            <div>
              <div className="text-[var(--mut)]">TDS @{taxRates.tdsRate.toFixed(2)}%</div>
              <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                {formatExactINR(tds)}
              </div>
            </div>
            <div>
              <div className="text-[var(--mut)]">Gross Value</div>
              <div className="font-num font-bold text-[var(--ink)] mt-0.5">
                {formatExactINR(gross)}
              </div>
            </div>
            <div>
              <div className="text-[var(--mut)]">Net Due</div>
              <div className="font-num font-bold text-[var(--ink)] mt-0.5">
                {formatExactINR(paymentDue)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-[12px] text-[var(--ink2)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={markPaid}
                onChange={(e) => setMarkPaid(e.target.checked)}
                className="rounded border-[var(--bd)]"
              />
              <span>Mark payment as already received</span>
            </label>

            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold font-num ${
                markPaid
                  ? 'bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)]'
                  : 'bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)]'
              }`}
            >
              {markPaid
                ? 'Due Days: Complete'
                : `Due Days: ${computeDaysSinceInvoice(date)} ${
                    computeDaysSinceInvoice(date) === 1 ? 'day' : 'days'
                  }`}
            </span>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-[4px] bg-[var(--navy)] hover:bg-[var(--navy2)] text-white text-[12px] font-semibold"
            >
              Save Invoice
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
