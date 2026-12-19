import {
  COMPANIES,
  COMPANY_BG_COLORS,
  COMPANY_COLORS,
  type InvoiceRecord,
} from '../data/invoicesData.ts';

export type InvoiceStatus = 'Due' | 'Unpaid' | 'Paid';
export type SortDirection = 'asc' | 'desc';
export type InvoiceSortKey =
  | 'date'
  | 'company'
  | 'poNumber'
  | 'poDate'
  | 'qty'
  | 'grossValue'
  | 'basicValue'
  | 'tds'
  | 'cgst'
  | 'sgst'
  | 'igst'
  | 'invoiceNo'
  | 'paymentDue'
  | 'paymentReceived'
  | 'paymentDiff'
  | 'paymentReceivedDate'
  | 'status'
  | 'dueDays';

export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const COMPANY_MONOGRAMS: readonly string[] = ['RD', 'RP', 'R6', 'GH', 'RM'];

export function getInvoiceStatus(inv: InvoiceRecord): InvoiceStatus {
  if (inv.isDue) return 'Due';
  if (inv.paymentReceived === null) return 'Unpaid';
  return 'Paid';
}

/** Computes elapsed days from invoice date (YYYY-MM-DD) up to the current date. */
export function computeDaysSinceInvoice(
  dateStr: string,
  referenceDate: Date = new Date(),
): number {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return 0;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return 0;
  const invUtc = Date.UTC(y, m - 1, d);
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  return Math.max(0, Math.floor((refUtc - invUtc) / 86_400_000));
}

export function isInvoicePaymentComplete(inv: InvoiceRecord): boolean {
  if (inv.paymentReceived !== null && getOutstandingForInvoice(inv) <= 0.5) {
    return true;
  }
  return getInvoiceStatus(inv) === 'Paid' && getOutstandingForInvoice(inv) <= 0.5;
}

/** Returns 0 for completed/paid bills, or live days elapsed since invoice date for open bills. */
export function getLiveDueDays(
  inv: InvoiceRecord,
  referenceDate: Date = new Date(),
): number {
  if (isInvoicePaymentComplete(inv)) return 0;
  return computeDaysSinceInvoice(inv.date, referenceDate);
}

const MONTH_MAP: Record<string, number> = {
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

function parseShortDateToken(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2,4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = MONTH_MAP[match[2].toLowerCase()];
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (!day || !month || !year) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function splitPoReference(
  poRaw: string,
  explicitPoDate?: string | null,
): { poNumber: string; poDateIso: string | null; poDateDisplay: string } {
  const trimmed = poRaw.trim();
  const match = trimmed.match(/^(.*?)\s+\bdt\.?\s*(.+)$/i);
  const cleanNumber = (match ? match[1] : trimmed).trim() || '—';
  const rawDatePart = match ? match[2].trim() : '';
  const iso =
    (explicitPoDate && explicitPoDate.trim()) ||
    (rawDatePart ? parseShortDateToken(rawDatePart) : null);

  return {
    poNumber: cleanNumber,
    poDateIso: iso,
    poDateDisplay: iso ? formatDateIN(iso) : rawDatePart || '—',
  };
}

export function formatInvoiceNo(invoiceNo: string): string {
  const trimmed = invoiceNo.trim();
  if (!trimmed || trimmed.toLowerCase() === 'nan') {
    return 'Pending Ref';
  }
  return trimmed;
}

export function getCompanyName(companyIndex: number): string {
  return COMPANIES[companyIndex] ?? 'Unknown Company';
}

export function getCompanyInitials(companyIndex: number): string {
  if (COMPANY_MONOGRAMS[companyIndex]) {
    return COMPANY_MONOGRAMS[companyIndex];
  }
  const name = getCompanyName(companyIndex);
  const words = name.replace(/[^A-Za-z0-9 ]+/g, ' ').trim().split(/\s+/);
  return words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'RS';
}

export function getCompanyColor(companyIndex: number): string {
  return COMPANY_COLORS[companyIndex % COMPANY_COLORS.length] ?? '#1a4fd6';
}

export function getCompanyBgColor(companyIndex: number): string {
  return COMPANY_BG_COLORS[companyIndex % COMPANY_BG_COLORS.length] ?? '#e6efff';
}

export function getFinancialYear(dateStr: string): string {
  const [yStr, mStr] = dateStr.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return 'Unknown';
  }
  const startYear = month >= 4 ? year : year - 1;
  const endShort = String(startYear + 1).slice(-2);
  return `${startYear}-${endShort}`;
}

export function formatFYShort(fy: string): string {
  if (fy === 'ALL') return 'All Years';
  const [start, end] = fy.split('-');
  if (!start || !end) return fy;
  return `FY ${start.slice(-2)}-${end}`;
}

export function getFinancialYears(invoices: readonly InvoiceRecord[]): string[] {
  const set = new Set<string>();
  for (const inv of invoices) {
    set.add(getFinancialYear(inv.date));
  }
  return Array.from(set).sort((a, b) => b.localeCompare(a));
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1e7) {
    const cr = Math.round((abs / 1e7) * 100 + Number.EPSILON) / 100;
    return `${sign}₹${cr.toFixed(2)} Cr`;
  }
  if (abs >= 1e5) {
    const lakh = Math.round((abs / 1e5) * 100 + Number.EPSILON) / 100;
    return `${sign}₹${lakh.toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export function formatExactINR(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const hasFraction = Math.abs(abs - Math.round(abs)) > 0.001;
  return `${sign}₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  })}`;
}

export function formatAxisINR(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  if (amount >= 1e7) {
    const val = amount / 1e7;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}Cr`;
  }
  if (amount >= 1e5) {
    const val = amount / 1e5;
    return `${val >= 10 ? Math.round(val) : val.toFixed(1)}L`;
  }
  if (amount >= 1e3) {
    return `${Math.round(amount / 1e3)}K`;
  }
  return String(Math.round(amount));
}

export function formatNumberIN(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString('en-IN');
}

export function formatDateIN(dateStr: string | null): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d || m < 1 || m > 12) return dateStr;
  return `${String(d).padStart(2, '0')} ${MONTH_SHORT[m - 1]} ${y}`;
}

export function formatTodayBanner(date: Date = new Date()): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayName = days[date.getDay()];
  const d = String(date.getDate()).padStart(2, '0');
  const m = MONTH_SHORT[date.getMonth()];
  const y = date.getFullYear();
  return `${dayName}, ${d} ${m} ${y}`;
}

export function getGreeting(date: Date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getOutstandingForInvoice(inv: InvoiceRecord): number {
  if (inv.paymentReceived === null) {
    return inv.paymentDue;
  }
  return inv.paymentDue - inv.paymentReceived;
}

export function filterByFY(
  invoices: readonly InvoiceRecord[],
  fy: string,
): InvoiceRecord[] {
  if (fy === 'ALL') return [...invoices];
  return invoices.filter((inv) => getFinancialYear(inv.date) === fy);
}

export interface PeriodAggregate {
  key: string;
  label: string;
  fullLabel: string;
  gross: number;
  basic: number;
  gst: number;
  tds: number;
  due: number;
  received: number;
  outstanding: number;
  count: number;
  qty: number;
  collectionPct: number;
}

function emptyPeriod(key: string, label: string, fullLabel: string): PeriodAggregate {
  return {
    key,
    label,
    fullLabel,
    gross: 0,
    basic: 0,
    gst: 0,
    tds: 0,
    due: 0,
    received: 0,
    outstanding: 0,
    count: 0,
    qty: 0,
    collectionPct: 0,
  };
}

function accumulate(target: PeriodAggregate, inv: InvoiceRecord): void {
  target.gross += inv.grossValue;
  target.basic += inv.basicValue ?? 0;
  target.gst += (inv.cgst ?? 0) + (inv.sgst ?? 0) + (inv.igst ?? 0);
  target.tds += inv.tds ?? 0;
  target.due += inv.paymentDue;
  target.received += inv.paymentReceived ?? 0;
  target.outstanding += getOutstandingForInvoice(inv);
  target.count += 1;
  target.qty += inv.qty ?? 0;
}

function finalizePeriod(p: PeriodAggregate): PeriodAggregate {
  const pct = p.due > 0 ? Math.max(0, Math.min(100, (p.received / p.due) * 100)) : 0;
  return {
    ...p,
    collectionPct: Number(pct.toFixed(1)),
  };
}

export function buildMonthlySeries(
  invoices: readonly InvoiceRecord[],
  fy: string,
): PeriodAggregate[] {
  const map = new Map<string, PeriodAggregate>();

  if (fy !== 'ALL') {
    const startYear = Number(fy.split('-')[0]);
    if (Number.isFinite(startYear)) {
      const fyMonths: Array<[number, number]> = [
        [startYear, 4],
        [startYear, 5],
        [startYear, 6],
        [startYear, 7],
        [startYear, 8],
        [startYear, 9],
        [startYear, 10],
        [startYear, 11],
        [startYear, 12],
        [startYear + 1, 1],
        [startYear + 1, 2],
        [startYear + 1, 3],
      ];
      for (const [y, m] of fyMonths) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        const label = MONTH_SHORT[m - 1];
        map.set(key, emptyPeriod(key, label, `${label} ${y}`));
      }
      for (const inv of invoices) {
        if (getFinancialYear(inv.date) !== fy) continue;
        const key = inv.date.slice(0, 7);
        const bucket = map.get(key);
        if (bucket) accumulate(bucket, inv);
      }
      return Array.from(map.values()).map(finalizePeriod);
    }
  }

  for (const inv of invoices) {
    const key = inv.date.slice(0, 7);
    if (!map.has(key)) {
      const [yStr, mStr] = key.split('-');
      const m = Number(mStr);
      const label = MONTH_SHORT[m - 1] ?? key;
      map.set(key, emptyPeriod(key, label, `${label} ${yStr}`));
    }
    accumulate(map.get(key)!, inv);
  }

  return Array.from(map.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .slice(-12)
    .map(finalizePeriod);
}

export function buildYearlySeries(
  invoices: readonly InvoiceRecord[],
): PeriodAggregate[] {
  const map = new Map<string, PeriodAggregate>();
  for (const inv of invoices) {
    const fy = getFinancialYear(inv.date);
    if (!map.has(fy)) {
      map.set(fy, emptyPeriod(fy, formatFYShort(fy), `FY ${fy}`));
    }
    accumulate(map.get(fy)!, inv);
  }
  return Array.from(map.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(finalizePeriod);
}

export interface DashboardKPIs {
  totalGross: number;
  totalDue: number;
  totalReceived: number;
  totalOutstanding: number;
  totalQty: number;
  invoiceCount: number;
  paidCount: number;
  unpaidCount: number;
  dueCount: number;
  collectionPct: number;
  grossMoM: number | null;
  countMoM: number | null;
  dateRangeLabel: string;
}

export function computeDashboardKPIs(
  invoices: readonly InvoiceRecord[],
  fy: string,
): DashboardKPIs {
  const scoped = filterByFY(invoices, fy);
  let totalGross = 0;
  let totalDue = 0;
  let totalReceived = 0;
  let totalOutstanding = 0;
  let totalQty = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  let dueCount = 0;
  let minDate = '';
  let maxDate = '';

  const byMonth = new Map<string, { gross: number; count: number }>();

  for (const inv of scoped) {
    totalGross += inv.grossValue;
    totalDue += inv.paymentDue;
    totalReceived += inv.paymentReceived ?? 0;
    totalOutstanding += getOutstandingForInvoice(inv);
    totalQty += inv.qty ?? 0;

    const st = getInvoiceStatus(inv);
    if (st === 'Paid') paidCount += 1;
    else if (st === 'Due') dueCount += 1;
    else unpaidCount += 1;

    if (!minDate || inv.date < minDate) minDate = inv.date;
    if (!maxDate || inv.date > maxDate) maxDate = inv.date;

    const mk = inv.date.slice(0, 7);
    const cur = byMonth.get(mk) ?? { gross: 0, count: 0 };
    cur.gross += inv.grossValue;
    cur.count += 1;
    byMonth.set(mk, cur);
  }

  const sortedMonths = Array.from(byMonth.entries()).sort((a, b) =>
    a[0].localeCompare(b[0]),
  );

  let grossMoM: number | null = null;
  let countMoM: number | null = null;
  if (sortedMonths.length >= 2) {
    const prev = sortedMonths[sortedMonths.length - 2][1];
    const curr = sortedMonths[sortedMonths.length - 1][1];
    if (prev.gross > 0) {
      grossMoM = Number((((curr.gross - prev.gross) / prev.gross) * 100).toFixed(1));
    }
    if (prev.count > 0) {
      countMoM = Number((((curr.count - prev.count) / prev.count) * 100).toFixed(1));
    }
  }

  const collectionPct =
    totalDue > 0
      ? Number(Math.max(0, Math.min(100, (totalReceived / totalDue) * 100)).toFixed(1))
      : 0;

  const dateRangeLabel =
    minDate && maxDate
      ? `${formatDateIN(minDate)} – ${formatDateIN(maxDate)}`
      : 'No records';

  return {
    totalGross,
    totalDue,
    totalReceived,
    totalOutstanding,
    totalQty,
    invoiceCount: scoped.length,
    paidCount,
    unpaidCount,
    dueCount,
    collectionPct,
    grossMoM,
    countMoM,
    dateRangeLabel,
  };
}

export interface CompanySummary {
  companyIndex: number;
  companyName: string;
  initials: string;
  color: string;
  bgColor: string;
  count: number;
  qty: number;
  gross: number;
  due: number;
  received: number;
  outstanding: number;
  paidCount: number;
  unpaidCount: number;
  overdueCount: number;
  collectionPct: number;
  latestDate: string;
}

export function computeCompanySummaries(
  invoices: readonly InvoiceRecord[],
  fy: string,
): CompanySummary[] {
  const scoped = filterByFY(invoices, fy);
  const map = new Map<number, CompanySummary>();

  for (const inv of scoped) {
    let entry = map.get(inv.companyIndex);
    if (!entry) {
      entry = {
        companyIndex: inv.companyIndex,
        companyName: getCompanyName(inv.companyIndex),
        initials: getCompanyInitials(inv.companyIndex),
        color: getCompanyColor(inv.companyIndex),
        bgColor: getCompanyBgColor(inv.companyIndex),
        count: 0,
        qty: 0,
        gross: 0,
        due: 0,
        received: 0,
        outstanding: 0,
        paidCount: 0,
        unpaidCount: 0,
        overdueCount: 0,
        collectionPct: 0,
        latestDate: inv.date,
      };
      map.set(inv.companyIndex, entry);
    }

    entry.count += 1;
    entry.qty += inv.qty ?? 0;
    entry.gross += inv.grossValue;
    entry.due += inv.paymentDue;
    entry.received += inv.paymentReceived ?? 0;
    entry.outstanding += getOutstandingForInvoice(inv);
    if (inv.date > entry.latestDate) entry.latestDate = inv.date;

    const st = getInvoiceStatus(inv);
    if (st === 'Paid') entry.paidCount += 1;
    else if (st === 'Due') {
      entry.overdueCount += 1;
      entry.unpaidCount += 1;
    } else {
      entry.unpaidCount += 1;
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      ...entry,
      collectionPct:
        entry.due > 0
          ? Number(
              Math.max(0, Math.min(100, (entry.received / entry.due) * 100)).toFixed(1),
            )
          : 0,
    }))
    .sort((a, b) => b.gross - a.gross);
}

export interface InvoiceFilterOptions {
  fy?: string;
  query?: string;
  status?: 'All' | 'Due' | 'Unpaid' | 'Paid' | 'Not due';
  companyIndex?: number | 'ALL';
}

export function filterInvoices(
  invoices: readonly InvoiceRecord[],
  options: InvoiceFilterOptions,
): InvoiceRecord[] {
  const { fy = 'ALL', query = '', status = 'All', companyIndex = 'ALL' } = options;
  const q = query.trim().toLowerCase();

  return invoices.filter((inv) => {
    if (fy !== 'ALL' && getFinancialYear(inv.date) !== fy) return false;
    if (companyIndex !== 'ALL' && inv.companyIndex !== companyIndex) return false;

    const st = getInvoiceStatus(inv);
    if (status === 'Due' && st !== 'Due') return false;
    if (status === 'Unpaid' && st === 'Paid') return false;
    if (status === 'Paid' && st !== 'Paid') return false;
    if (status === 'Not due' && st === 'Due') return false;

    if (q) {
      const comp = getCompanyName(inv.companyIndex).toLowerCase();
      const invNo = inv.invoiceNo.toLowerCase();
      const displayNo = formatInvoiceNo(inv.invoiceNo).toLowerCase();
      const po = inv.poNumber.toLowerCase();
      const dt = inv.date.toLowerCase();
      const fmtDt = formatDateIN(inv.date).toLowerCase();
      if (
        !comp.includes(q) &&
        !invNo.includes(q) &&
        !displayNo.includes(q) &&
        !po.includes(q) &&
        !dt.includes(q) &&
        !fmtDt.includes(q)
      ) {
        return false;
      }
    }

    return true;
  });
}

export function sortInvoices(
  invoices: readonly InvoiceRecord[],
  key: InvoiceSortKey,
  direction: SortDirection,
): InvoiceRecord[] {
  const mult = direction === 'asc' ? 1 : -1;
  return [...invoices].sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case 'date':
        cmp = a.date.localeCompare(b.date);
        break;
      case 'company':
        cmp = getCompanyName(a.companyIndex).localeCompare(getCompanyName(b.companyIndex));
        break;
      case 'poNumber':
        cmp = splitPoReference(a.poNumber, a.poDate).poNumber.localeCompare(
          splitPoReference(b.poNumber, b.poDate).poNumber,
        );
        break;
      case 'poDate':
        cmp = (splitPoReference(a.poNumber, a.poDate).poDateIso ?? '').localeCompare(
          splitPoReference(b.poNumber, b.poDate).poDateIso ?? '',
        );
        break;
      case 'qty':
        cmp = (a.qty ?? -1) - (b.qty ?? -1);
        break;
      case 'grossValue':
        cmp = a.grossValue - b.grossValue;
        break;
      case 'basicValue':
        cmp = (a.basicValue ?? 0) - (b.basicValue ?? 0);
        break;
      case 'tds':
        cmp = (a.tds ?? 0) - (b.tds ?? 0);
        break;
      case 'cgst':
        cmp = (a.cgst ?? 0) - (b.cgst ?? 0);
        break;
      case 'sgst':
        cmp = (a.sgst ?? 0) - (b.sgst ?? 0);
        break;
      case 'igst':
        cmp = (a.igst ?? 0) - (b.igst ?? 0);
        break;
      case 'invoiceNo':
        cmp = formatInvoiceNo(a.invoiceNo).localeCompare(formatInvoiceNo(b.invoiceNo));
        break;
      case 'paymentDue':
        cmp = a.paymentDue - b.paymentDue;
        break;
      case 'paymentReceived':
        cmp = (a.paymentReceived ?? -1) - (b.paymentReceived ?? -1);
        break;
      case 'paymentDiff':
        cmp = getOutstandingForInvoice(a) - getOutstandingForInvoice(b);
        break;
      case 'paymentReceivedDate':
        cmp = (a.paymentReceivedDate ?? '').localeCompare(b.paymentReceivedDate ?? '');
        break;
      case 'status':
        cmp = getInvoiceStatus(a).localeCompare(getInvoiceStatus(b));
        break;
      case 'dueDays':
        cmp = getLiveDueDays(a) - getLiveDueDays(b);
        break;
    }
    if (cmp !== 0) return cmp * mult;
    return b.date.localeCompare(a.date);
  });
}

export interface PendingPoGroup {
  poKey: string;
  poNumber: string;
  poDateDisplay: string;
  companyIndex: number;
  companyName: string;
  billCount: number;
  invoiceNumbers: string[];
  totalDue: number;
  maxDueDays: number;
  hasOverdue: boolean;
  invoices: InvoiceRecord[];
}

export interface ReceivedPoGroup {
  poKey: string;
  poNumber: string;
  poDateDisplay: string;
  companyIndex: number;
  companyName: string;
  billCount: number;
  invoiceNumbers: string[];
  totalReceived: number;
  latestReceivedDate: string;
  invoices: InvoiceRecord[];
}

function buildPoGroupMap(
  items: readonly InvoiceRecord[],
  onAccumulate: (
    inv: InvoiceRecord,
    base: {
      poKey: string;
      poNumber: string;
      poDateDisplay: string;
      companyIndex: number;
      companyName: string;
      invLabel: string;
    },
  ) => void,
) {
  for (const inv of items) {
    const po = splitPoReference(inv.poNumber, inv.poDate);
    const cleanPoNumber = po.poNumber === '—' ? 'Direct / No PO' : po.poNumber;
    onAccumulate(inv, {
      poKey: `${cleanPoNumber}::${inv.companyIndex}`,
      poNumber: cleanPoNumber,
      poDateDisplay: po.poDateDisplay,
      companyIndex: inv.companyIndex,
      companyName: inv.companyName?.trim() || getCompanyName(inv.companyIndex),
      invLabel: formatInvoiceNo(inv.invoiceNo),
    });
  }
}

/** Groups open/pending invoices by PO number + company so multi-bill POs show combined due amounts. */
export function groupPendingByPO(
  pendingInvoices: readonly InvoiceRecord[],
): PendingPoGroup[] {
  const map = new Map<string, PendingPoGroup>();

  buildPoGroupMap(pendingInvoices, (inv, base) => {
    const dueAmt = Math.max(0, getOutstandingForInvoice(inv));
    let group = map.get(base.poKey);
    if (!group) {
      group = {
        poKey: base.poKey,
        poNumber: base.poNumber,
        poDateDisplay: base.poDateDisplay,
        companyIndex: base.companyIndex,
        companyName: base.companyName,
        billCount: 0,
        invoiceNumbers: [],
        totalDue: 0,
        maxDueDays: 0,
        hasOverdue: false,
        invoices: [],
      };
      map.set(base.poKey, group);
    } else if (group.poDateDisplay === '—' && base.poDateDisplay !== '—') {
      group.poDateDisplay = base.poDateDisplay;
    }

    group.billCount += 1;
    group.invoiceNumbers.push(base.invLabel);
    group.totalDue = Number((group.totalDue + dueAmt).toFixed(2));
    group.maxDueDays = Math.max(group.maxDueDays, getLiveDueDays(inv));
    group.hasOverdue = group.hasOverdue || inv.isDue;
    group.invoices.push(inv);
  });

  return Array.from(map.values()).sort(
    (a, b) => b.totalDue - a.totalDue || b.maxDueDays - a.maxDueDays,
  );
}

/** Groups settled/received invoices by PO number + company for Payment Received PO-wise breakdowns. */
export function groupReceivedByPO(
  receivedInvoices: readonly InvoiceRecord[],
): ReceivedPoGroup[] {
  const map = new Map<string, ReceivedPoGroup>();

  buildPoGroupMap(receivedInvoices, (inv, base) => {
    const recAmt = Math.max(0, inv.paymentReceived ?? 0);
    const recDate = inv.paymentReceivedDate ?? inv.date;
    let group = map.get(base.poKey);
    if (!group) {
      group = {
        poKey: base.poKey,
        poNumber: base.poNumber,
        poDateDisplay: base.poDateDisplay,
        companyIndex: base.companyIndex,
        companyName: base.companyName,
        billCount: 0,
        invoiceNumbers: [],
        totalReceived: 0,
        latestReceivedDate: recDate,
        invoices: [],
      };
      map.set(base.poKey, group);
    } else {
      if (group.poDateDisplay === '—' && base.poDateDisplay !== '—') {
        group.poDateDisplay = base.poDateDisplay;
      }
      if (recDate > group.latestReceivedDate) {
        group.latestReceivedDate = recDate;
      }
    }

    group.billCount += 1;
    group.invoiceNumbers.push(base.invLabel);
    group.totalReceived = Number((group.totalReceived + recAmt).toFixed(2));
    group.invoices.push(inv);
  });

  return Array.from(map.values()).sort(
    (a, b) =>
      b.latestReceivedDate.localeCompare(a.latestReceivedDate) ||
      b.totalReceived - a.totalReceived,
  );
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function invoicesToCsv(invoices: readonly InvoiceRecord[]): string {
  const headers = [
    'DATE',
    'COMPANY NAME',
    'PO NUMBERS',
    'PO DATE',
    'QTY',
    'GROSS VALUE',
    'BASIC VALUE',
    'TDS @0.10%',
    'CGST',
    'SGST',
    'IGST',
    'INVOICE NO',
    'PAYMENT DUE',
    'PAYMENT RECEIVED',
    'PAYMENT RECEIVED DATE',
    'DUE OR NOT DUE',
    'DUE DAYS',
  ];

  const lines = [headers.join(',')];
  for (const inv of invoices) {
    const po = splitPoReference(inv.poNumber, inv.poDate);
    const row = [
      inv.date,
      getCompanyName(inv.companyIndex),
      po.poNumber,
      po.poDateIso ?? (po.poDateDisplay === '—' ? '' : po.poDateDisplay),
      inv.qty ?? '',
      inv.grossValue,
      inv.basicValue ?? '',
      inv.tds ?? '',
      inv.cgst ?? '',
      inv.sgst ?? '',
      inv.igst ?? '',
      formatInvoiceNo(inv.invoiceNo),
      inv.paymentDue,
      inv.paymentReceived ?? '',
      inv.paymentReceivedDate ?? '',
      getInvoiceStatus(inv),
      isInvoicePaymentComplete(inv) ? 'Complete' : getLiveDueDays(inv),
    ];
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}
