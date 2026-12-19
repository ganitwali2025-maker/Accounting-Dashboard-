import { ensureCompanyIndex, type InvoiceRecord } from '../data/invoicesData.ts';
import {
  formatInvoiceNo,
  getCompanyName,
  getInvoiceStatus,
  getLiveDueDays,
  isInvoicePaymentComplete,
  splitPoReference,
} from './invoiceMetrics.ts';

export interface GoogleSheetRowPayload {
  date: string;
  companyName: string;
  poNumber: string;
  poDate: string;
  qty: number | null;
  grossValue: number;
  basicValue: number | null;
  tds: number | null;
  cgst: number | null;
  sgst: number | null;
  igst: number | null;
  invoiceNo: string;
  paymentDue: number;
  paymentReceived: number | null;
  paymentReceivedDate: string;
  dueOrNotDue: string;
  dueDays: number | string;
}

export interface PullSheetResult {
  sheetName: string;
  syncedAt: string;
  records: InvoiceRecord[];
}

const SHORT_MON: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function toIsoDate(raw: unknown): string {
  if (!raw) return '';
  const str = String(raw).trim();
  if (!str || str === '—' || str === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const monMatch = str.match(/^(\d{1,2})[\s-/]+([A-Za-z]{3})[\s-/]+(\d{2,4})$/);
  if (monMatch) {
    const d = Number(monMatch[1]);
    const m = SHORT_MON[monMatch[2].toLowerCase()];
    let y = Number(monMatch[3]);
    if (y < 100) y += 2000;
    if (d && m && y) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return str;
}

function toNumberOrNull(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
  if (!cleaned || cleaned === '—' || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseDueFlag(rawDue: unknown, paymentDue: number, paymentReceived: number | null): boolean {
  if (paymentReceived !== null && paymentDue - paymentReceived <= 0.5 && paymentDue >= 0) {
    return false;
  }
  const txt = String(rawDue ?? '')
    .trim()
    .toLowerCase();
  if (txt === 'due' || txt === '1' || txt === 'true' || txt === 'yes' || txt === 'overdue') {
    return true;
  }
  if (txt === 'paid' || txt === 'not due' || txt === '0' || txt === 'false' || txt === 'no') {
    return false;
  }
  return paymentReceived === null && paymentDue > 0;
}

/** Converts an app InvoiceRecord into the 17-column payload expected by the backend Sheets API. */
export function serializeInvoiceForSheet(inv: InvoiceRecord): GoogleSheetRowPayload {
  const po = splitPoReference(inv.poNumber, inv.poDate);
  const status = getInvoiceStatus(inv);
  return {
    date: inv.date,
    companyName: inv.companyName?.trim() || getCompanyName(inv.companyIndex),
    poNumber: po.poNumber === '—' ? '' : po.poNumber,
    poDate: po.poDateIso ?? (po.poDateDisplay === '—' ? '' : po.poDateDisplay),
    qty: inv.qty,
    grossValue: inv.grossValue,
    basicValue: inv.basicValue,
    tds: inv.tds,
    cgst: inv.cgst,
    sgst: inv.sgst,
    igst: inv.igst ?? null,
    invoiceNo: formatInvoiceNo(inv.invoiceNo),
    paymentDue: inv.paymentDue,
    paymentReceived: inv.paymentReceived,
    paymentReceivedDate: inv.paymentReceivedDate ?? '',
    dueOrNotDue: status === 'Due' ? 'Due' : status === 'Paid' ? 'Paid' : 'Not Due',
    dueDays: isInvoicePaymentComplete(inv) ? 'Complete' : getLiveDueDays(inv),
  };
}

/** Parses rows returned from backend `/api/sheets/pull` into normalized InvoiceRecord items. */
export function parseSheetRowsToInvoices(rows: unknown[]): InvoiceRecord[] {
  const out: InvoiceRecord[] = [];
  for (let idx = 0; idx < rows.length; idx++) {
    const raw = rows[idx];
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;

    const companyName = String(r.companyName ?? '').trim() || getCompanyName(0);
    const companyIndex = ensureCompanyIndex(companyName);
    const rawPoNumber = String(r.poNumber ?? '').trim();
    const rawPoDate = toIsoDate(r.poDate);
    const split = splitPoReference(rawPoNumber, rawPoDate || null);

    const paymentDue = toNumberOrNull(r.paymentDue) ?? 0;
    const paymentReceived = toNumberOrNull(r.paymentReceived);
    const isDue = parseDueFlag(r.dueOrNotDue, paymentDue, paymentReceived);
    const dateIso = toIsoDate(r.date) || new Date().toISOString().slice(0, 10);

    out.push({
      id: `gs-${idx + 1}-${String(r.invoiceNo ?? dateIso).replace(/\s+/g, '')}`,
      date: dateIso,
      companyIndex,
      companyName,
      poNumber: split.poNumber === '—' ? rawPoNumber : split.poNumber,
      poDate: split.poDateIso,
      qty: toNumberOrNull(r.qty),
      grossValue: toNumberOrNull(r.grossValue) ?? 0,
      basicValue: toNumberOrNull(r.basicValue),
      tds: toNumberOrNull(r.tds),
      cgst: toNumberOrNull(r.cgst),
      sgst: toNumberOrNull(r.sgst),
      igst: toNumberOrNull(r.igst),
      invoiceNo: String(r.invoiceNo ?? '').trim() || 'Pending Ref',
      paymentDue,
      paymentReceived,
      paymentReceivedDate: toIsoDate(r.paymentReceivedDate) || null,
      isDue,
      dueDays: Math.max(0, Math.round(toNumberOrNull(r.dueDays) ?? 0)),
    });
  }
  return out;
}

export async function checkBackendSheetStatus(): Promise<boolean> {
  try {
    const res = await fetch('/api/sheets/status', { method: 'GET' });
    if (!res.ok) return false;
    const data = (await res.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function pullFromGoogleSheet(): Promise<PullSheetResult> {
  const res = await fetch('/api/sheets/pull', { method: 'GET' });
  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    sheetName?: string;
    syncedAt?: string;
    rows?: unknown[];
  };
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Google Sheet sync failed (${res.status}).`);
  }
  return {
    sheetName: data.sheetName || 'Sale A/C',
    syncedAt: data.syncedAt || new Date().toISOString(),
    records: parseSheetRowsToInvoices(Array.isArray(data.rows) ? data.rows : []),
  };
}

async function postBackendSheet(
  endpoint: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || !data.ok) {
    throw new Error(String(data.error || `Backend Sheets API error (${res.status}).`));
  }
  return data;
}

export async function pushAllToGoogleSheet(
  invoices: readonly InvoiceRecord[],
): Promise<{ written: number; sheetName: string }> {
  const rows = invoices.map(serializeInvoiceForSheet);
  const res = await postBackendSheet('/api/sheets/push', { rows });
  return {
    written: Number(res.written ?? rows.length),
    sheetName: String(res.sheetName ?? 'Sale A/C'),
  };
}

export async function appendInvoiceToGoogleSheet(
  invoice: InvoiceRecord,
): Promise<{ skipped?: boolean }> {
  const res = await postBackendSheet('/api/sheets/append', {
    row: serializeInvoiceForSheet(invoice),
  });
  return { skipped: Boolean(res.skipped) };
}

export async function updateInvoiceStatusInGoogleSheet(
  invoice: InvoiceRecord,
): Promise<{ skipped?: boolean }> {
  const status = getInvoiceStatus(invoice);
  const res = await postBackendSheet('/api/sheets/update-status', {
    invoiceNo: formatInvoiceNo(invoice.invoiceNo),
    date: invoice.date,
    paymentReceived: invoice.paymentReceived,
    paymentReceivedDate: invoice.paymentReceivedDate ?? '',
    dueOrNotDue: status === 'Due' ? 'Due' : status === 'Paid' ? 'Paid' : 'Not Due',
    dueDays: isInvoicePaymentComplete(invoice) ? 'Complete' : getLiveDueDays(invoice),
  });
  return { skipped: Boolean(res.skipped) };
}

export async function updateInvoiceInGoogleSheet(
  previous: InvoiceRecord,
  updated: InvoiceRecord,
  allNextInvoices: readonly InvoiceRecord[],
): Promise<{ skipped?: boolean }> {
  const res = await postBackendSheet('/api/sheets/update-invoice', {
    oldInvoiceNo: formatInvoiceNo(previous.invoiceNo),
    oldDate: previous.date,
    row: serializeInvoiceForSheet(updated),
    fallbackRows: allNextInvoices.map(serializeInvoiceForSheet),
  });
  return { skipped: Boolean(res.skipped) };
}

export async function deleteInvoiceFromGoogleSheet(
  target: InvoiceRecord,
  allNextInvoices: readonly InvoiceRecord[],
): Promise<{ skipped?: boolean }> {
  const res = await postBackendSheet('/api/sheets/delete-invoice', {
    invoiceNo: formatInvoiceNo(target.invoiceNo),
    date: target.date,
    fallbackRows: allNextInvoices.map(serializeInvoiceForSheet),
  });
  return { skipped: Boolean(res.skipped) };
}
