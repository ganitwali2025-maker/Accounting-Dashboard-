import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CreditCard, Plus, X } from 'lucide-react';
import { COMPANIES, type InvoiceRecord } from '../data/invoicesData.ts';
import { DEFAULT_SETTINGS, type TaxRates } from '../utils/appSettings.ts';
import {
  formatDateIN,
  formatExactINR,
  formatInvoiceNo,
  getCompanyName,
  getOutstandingForInvoice,
} from '../utils/invoiceMetrics.ts';

interface AddPaymentModalProps {
  open: boolean;
  invoices: InvoiceRecord[];
  taxRates?: TaxRates;
  onClose: () => void;
  onRecordPayment: (
    invoiceId: string,
    receivedAmount: number,
    receivedDate: string,
  ) => void;
  onAddInvoice: (invoice: InvoiceRecord) => void;
}

type PaymentMode = 'settle' | 'direct';
type DirectTaxMode = 'direct' | 'cgst_sgst' | 'igst';

function getTodayLocalIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Centered dialog to record receipts against pending bills or log new direct payments. */
export function AddPaymentModal({
  open,
  invoices,
  taxRates = DEFAULT_SETTINGS,
  onClose,
  onRecordPayment,
  onAddInvoice,
}: AddPaymentModalProps) {
  const todayIso = getTodayLocalIso();

  const pendingInvoices = useMemo(
    () =>
      invoices
        .filter(
          (inv) =>
            inv.isDue ||
            inv.paymentReceived === null ||
            getOutstandingForInvoice(inv) > 0.5,
        )
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) ||
            getOutstandingForInvoice(b) - getOutstandingForInvoice(a),
        ),
    [invoices],
  );

  const [mode, setMode] = useState<PaymentMode>(
    pendingInvoices.length > 0 ? 'settle' : 'direct',
  );
  const [selectedId, setSelectedId] = useState<string>(
    pendingInvoices[0]?.id ?? '',
  );
  const [settleAmountStr, setSettleAmountStr] = useState<string>('');
  const [receivedDate, setReceivedDate] = useState<string>(todayIso);

  // New direct payment form fields
  const [directInvoiceNo, setDirectInvoiceNo] = useState<string>('');
  const [directCompanyIdx, setDirectCompanyIdx] = useState<number>(0);
  const [directPoNumber, setDirectPoNumber] = useState<string>('');
  const [directPoDate, setDirectPoDate] = useState<string>(todayIso);
  const [directQty, setDirectQty] = useState<string>('');
  const [directTaxMode, setDirectTaxMode] = useState<DirectTaxMode>('direct');
  const [directAmountStr, setDirectAmountStr] = useState<string>('');
  const [error, setError] = useState<string>('');

  // Reset modal defaults only on closed -> open transition
  const prevOpenRef = useRef(false);
  useEffect(() => {
    const opening = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (!opening) return;
    const today = getTodayLocalIso();
    const firstPending = pendingInvoices[0];
    setMode(firstPending ? 'settle' : 'direct');
    setSelectedId(firstPending?.id ?? '');
    setSettleAmountStr(
      firstPending
        ? String(Number(Math.max(0, getOutstandingForInvoice(firstPending)).toFixed(2)))
        : '',
    );
    setReceivedDate(today);
    setDirectInvoiceNo('');
    setDirectCompanyIdx(0);
    setDirectPoNumber('');
    setDirectPoDate(today);
    setDirectQty('');
    setDirectTaxMode('direct');
    setDirectAmountStr('');
    setError('');
  }, [open, pendingInvoices]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const selectedInvoice = useMemo(
    () => pendingInvoices.find((inv) => inv.id === selectedId) ?? pendingInvoices[0] ?? null,
    [pendingInvoices, selectedId],
  );

  if (!open) return null;

  const selectedRemaining = selectedInvoice
    ? Math.max(0, getOutstandingForInvoice(selectedInvoice))
    : 0;
  const settleAmountNum = Number(settleAmountStr);
  const validSettleAmount = Number.isFinite(settleAmountNum) && settleAmountNum > 0;
  const balanceAfterPayment = Math.max(
    0,
    Number((selectedRemaining - (validSettleAmount ? settleAmountNum : 0)).toFixed(2)),
  );

  const directInputNum = Number(directAmountStr);
  const validDirectInput = Number.isFinite(directInputNum) && directInputNum > 0;
  const igstRate = taxRates.cgstRate + taxRates.sgstRate;
  const directCgst =
    validDirectInput && directTaxMode === 'cgst_sgst'
      ? Number((directInputNum * (taxRates.cgstRate / 100)).toFixed(2))
      : 0;
  const directSgst =
    validDirectInput && directTaxMode === 'cgst_sgst'
      ? Number((directInputNum * (taxRates.sgstRate / 100)).toFixed(2))
      : 0;
  const directIgst =
    validDirectInput && directTaxMode === 'igst'
      ? Number((directInputNum * (igstRate / 100)).toFixed(2))
      : 0;
  const directTds =
    validDirectInput && directTaxMode !== 'direct'
      ? Number((directInputNum * (taxRates.tdsRate / 100)).toFixed(2))
      : 0;
  const directGross = validDirectInput
    ? directTaxMode === 'direct'
      ? directInputNum
      : Number((directInputNum + directCgst + directSgst + directIgst).toFixed(2))
    : 0;
  const directNetReceived = validDirectInput
    ? directTaxMode === 'direct'
      ? directInputNum
      : Number((directGross - directTds).toFixed(2))
    : 0;

  function handlePendingChange(nextId: string) {
    setSelectedId(nextId);
    const match = pendingInvoices.find((inv) => inv.id === nextId);
    if (match) {
      setSettleAmountStr(
        String(Number(Math.max(0, getOutstandingForInvoice(match)).toFixed(2))),
      );
    }
    setError('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!receivedDate) {
      setError('Please select a payment received date.');
      return;
    }

    if (mode === 'settle') {
      if (!selectedInvoice) {
        setError('No pending invoice selected.');
        return;
      }
      if (!validSettleAmount) {
        setError('Please enter a received payment amount greater than 0.');
        return;
      }
      onRecordPayment(selectedInvoice.id, settleAmountNum, receivedDate);
      onClose();
      return;
    }

    const trimmedNo = directInvoiceNo.trim();
    if (!trimmedNo) {
      setError('Please enter an invoice or receipt number.');
      return;
    }
    if (!validDirectInput) {
      setError('Please enter a valid payment amount greater than 0.');
      return;
    }
    const parsedQty = directQty.trim() === '' ? null : Number(directQty);
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError('Quantity must be a valid non-negative number.');
      return;
    }

    const newRecord: InvoiceRecord = {
      id: `pay-custom-${Date.now()}`,
      date: receivedDate,
      companyIndex: directCompanyIdx,
      companyName: getCompanyName(directCompanyIdx),
      poNumber: directPoNumber.trim() || 'Direct Receipt',
      poDate: directPoDate || null,
      qty: parsedQty,
      grossValue: directGross,
      basicValue: directInputNum,
      tds: directTds,
      cgst: directTaxMode === 'cgst_sgst' ? directCgst : 0,
      sgst: directTaxMode === 'cgst_sgst' ? directSgst : 0,
      igst: directTaxMode === 'igst' ? directIgst : null,
      invoiceNo: trimmedNo,
      paymentDue: directNetReceived,
      paymentReceived: directNetReceived,
      paymentReceivedDate: receivedDate,
      isDue: false,
      dueDays: 0,
    };

    onAddInvoice(newRecord);
    setDirectInvoiceNo('');
    setDirectPoNumber('');
    setDirectAmountStr('');
    setDirectQty('');
    setError('');
    onClose();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 lg:pl-[calc(226px+1rem)] bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-payment-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[640px] max-h-[90vh] overflow-y-auto bg-[var(--panel)] text-[var(--ink)] border border-[var(--bd)] rounded-[4px] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
              <CreditCard className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="add-payment-title" className="text-[16px] font-bold text-[var(--ink)]">
                Add Payment (A/C)
              </h2>
              <p className="text-[11px] text-[var(--mut)]">
                Settle an open invoice or record a new received payment
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close add payment modal"
            className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {/* Mode Switch */}
          <div
            role="tablist"
            aria-label="Payment entry mode"
            className="grid grid-cols-2 gap-1 p-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[11.5px] font-semibold"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'settle'}
              onClick={() => {
                setMode('settle');
                setError('');
              }}
              className={`py-2 px-3 rounded-[4px] transition-colors cursor-pointer ${
                mode === 'settle'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-xs'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              Settle Pending Bill ({pendingInvoices.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'direct'}
              onClick={() => {
                setMode('direct');
                setError('');
              }}
              className={`py-2 px-3 rounded-[4px] transition-colors cursor-pointer ${
                mode === 'direct'
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-xs'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              New Payment Entry
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-[4px] bg-rose-500/15 text-rose-700 dark:text-rose-200 text-[12px] font-medium"
            >
              {error}
            </div>
          )}

          {mode === 'settle' ? (
            pendingInvoices.length === 0 ? (
              <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-5 text-center space-y-2">
                <CheckCircle2
                  className="w-7 h-7 text-emerald-500 mx-auto"
                  aria-hidden="true"
                />
                <div className="text-[13px] font-bold text-[var(--ink)]">
                  All existing invoices are already settled
                </div>
                <p className="text-[11.5px] text-[var(--mut)]">
                  Switch to New Payment Entry to log an additional receipt.
                </p>
                <button
                  type="button"
                  onClick={() => setMode('direct')}
                  className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--accent)] text-[var(--accent-fg)] text-[11.5px] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  New Payment Entry
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="pay-pending-invoice"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Select Pending / Due Invoice
                  </label>
                  <select
                    id="pay-pending-invoice"
                    value={selectedInvoice?.id ?? ''}
                    onChange={(e) => handlePendingChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  >
                    {pendingInvoices.map((inv) => {
                      const rem = Math.max(0, getOutstandingForInvoice(inv));
                      return (
                        <option key={inv.id} value={inv.id}>
                          {formatInvoiceNo(inv.invoiceNo)} • {getCompanyName(inv.companyIndex)} • Due{' '}
                          {formatExactINR(rem)} ({formatDateIN(inv.date)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {selectedInvoice && (
                  <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11.5px]">
                    <div>
                      <div className="text-[var(--mut)]">Bill Date</div>
                      <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                        {formatDateIN(selectedInvoice.date)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--mut)]">Net Receivable</div>
                      <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                        {formatExactINR(selectedInvoice.paymentDue)}
                      </div>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <div className="text-[var(--mut)]">Pending Balance</div>
                      <div className="font-num font-bold text-rose-600 dark:text-rose-300 mt-0.5">
                        {formatExactINR(selectedRemaining)}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="pay-settle-amount"
                        className="text-[11.5px] font-semibold text-[var(--ink2)]"
                      >
                        Amount Received (₹)
                      </label>
                      {selectedInvoice && (
                        <button
                          type="button"
                          onClick={() =>
                            setSettleAmountStr(
                              String(Number(selectedRemaining.toFixed(2))),
                            )
                          }
                          className="text-[10.5px] font-bold text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          Full Balance
                        </button>
                      )}
                    </div>
                    <input
                      id="pay-settle-amount"
                      type="number"
                      min="0.01"
                      step="any"
                      required
                      value={settleAmountStr}
                      onChange={(e) => setSettleAmountStr(e.target.value)}
                      className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[13px] font-num font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pay-settle-date"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Payment Received Date
                    </label>
                    <input
                      id="pay-settle-date"
                      type="date"
                      required
                      value={receivedDate}
                      onChange={(e) => setReceivedDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] px-3.5 py-2.5 flex items-center justify-between text-[11.5px]">
                  <span className="text-[var(--mut)] font-medium">
                    Remaining Balance After Receipt
                  </span>
                  <span
                    className={`font-num font-bold ${
                      balanceAfterPayment <= 0.5
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {balanceAfterPayment <= 0.5
                      ? '₹0 (Fully Settled)'
                      : `${formatExactINR(balanceAfterPayment)} (Partial)`}
                  </span>
                </div>
              </>
            )
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pay-direct-date"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Payment Received Date
                  </label>
                  <input
                    id="pay-direct-date"
                    type="date"
                    required
                    value={receivedDate}
                    onChange={(e) => setReceivedDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pay-direct-inv-no"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Invoice / Receipt No
                  </label>
                  <input
                    id="pay-direct-inv-no"
                    type="text"
                    required
                    placeholder="PMPPL/386/26-27"
                    value={directInvoiceNo}
                    onChange={(e) => setDirectInvoiceNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="pay-direct-company"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Account / Company
                </label>
                <select
                  id="pay-direct-company"
                  value={directCompanyIdx}
                  onChange={(e) => setDirectCompanyIdx(Number(e.target.value))}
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
                    htmlFor="pay-direct-po"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    PO Number
                  </label>
                  <input
                    id="pay-direct-po"
                    type="text"
                    placeholder="Optional"
                    value={directPoNumber}
                    onChange={(e) => setDirectPoNumber(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-direct-po-date"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    PO Date
                  </label>
                  <input
                    id="pay-direct-po-date"
                    type="date"
                    value={directPoDate}
                    onChange={(e) => setDirectPoDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pay-direct-qty"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Qty
                  </label>
                  <input
                    id="pay-direct-qty"
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Optional"
                    value={directQty}
                    onChange={(e) => setDirectQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] font-num text-[var(--ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="pay-direct-amount"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    {directTaxMode === 'direct'
                      ? 'Amount Received (₹)'
                      : 'Basic Value (₹)'}
                  </label>
                  <input
                    id="pay-direct-amount"
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    placeholder="500000"
                    value={directAmountStr}
                    onChange={(e) => setDirectAmountStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[13px] font-num font-semibold text-[var(--ink)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pay-direct-tax-mode"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Tax Mode
                  </label>
                  <select
                    id="pay-direct-tax-mode"
                    value={directTaxMode}
                    onChange={(e) => setDirectTaxMode(e.target.value as DirectTaxMode)}
                    className="w-full px-3 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-[12.5px] text-[var(--ink)]"
                  >
                    <option value="direct">Direct Net Received (Exact)</option>
                    <option value="cgst_sgst">
                      CGST ({taxRates.cgstRate}%) + SGST ({taxRates.sgstRate}%) − TDS
                    </option>
                    <option value="igst">IGST ({igstRate}%) − TDS</option>
                  </select>
                </div>
              </div>

              <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11.5px]">
                <div>
                  <div className="text-[var(--mut)]">Basic</div>
                  <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                    {formatExactINR(validDirectInput ? directInputNum : 0)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--mut)]">
                    {directTaxMode === 'igst' ? 'IGST' : 'GST'}
                  </div>
                  <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                    {formatExactINR(
                      directTaxMode === 'igst' ? directIgst : directCgst + directSgst,
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--mut)]">TDS</div>
                  <div className="font-num font-semibold text-[var(--ink)] mt-0.5">
                    {formatExactINR(directTds)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--mut)]">Net Credited</div>
                  <div className="font-num font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {formatExactINR(directNetReceived)}
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
            >
              Cancel
            </button>
            {!(mode === 'settle' && pendingInvoices.length === 0) && (
              <button
                type="submit"
                className="px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold shadow-xs cursor-pointer"
              >
                Save Payment
              </button>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
