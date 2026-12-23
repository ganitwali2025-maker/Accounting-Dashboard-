import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ClockAlert,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { BgEntryRecord } from '../utils/bgDirectory.ts';
import type { AppSettings } from '../utils/appSettings.ts';
import {
  computeReconciliationFromNormalized,
  loadNormalizedRegistersAndAudit,
} from '../gst-app/services/recoSyncService.ts';
import { parseWorkingMonth } from '../gst-app/services/lockService.ts';
import { loadRegisterRows } from '../gst-app/services/registerService.ts';
import { readModuleFromSheets } from '../gst-app/services/sheetSync.ts';
import { mapSheetRowToAppRecord } from '../gst-app/services/registerService.ts';
import {
  buildMonthlySeries,
  filterByFY,
  formatAxisINR,
  formatDateIN,
  formatFYShort,
  formatINR,
  getCompanyName,
  getInvoiceStatus,
  getLiveDueDays,
  getOutstandingForInvoice,
} from '../utils/invoiceMetrics.ts';
import { canAccessModule, type UserAccount } from '../utils/userAccess.ts';

interface DataOrbitHomeViewProps {
  currentUser: UserAccount;
  invoices: InvoiceRecord[];
  bgEntries: BgEntryRecord[];
  settings: AppSettings;
  selectedFY: string;
  financialYears: string[];
  onFYChange: (fy: string) => void;
  onSelectInvoice: (inv: InvoiceRecord) => void;
}

const FY_MONTH_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function addDaysIso(isoDate: string, days: number): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const dt = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return '';
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function toIsoYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface CalendarItem {
  id: string;
  kind: 'payment_due' | 'overdue' | 'gst_due';
  title: string;
  subtitle: string;
  amountLabel?: string;
  invoice?: InvoiceRecord;
}

/** Business Overview: Master home dashboard with real PayTrack & GST summary cards, Sales vs Collection chart, Follow-ups, and Interactive Calendar. */
export function DataOrbitHomeView({
  currentUser,
  invoices,
  bgEntries,
  settings,
  selectedFY,
  financialYears,
  onFYChange,
  onSelectInvoice,
}: DataOrbitHomeViewProps) {
  const hasPayTrack = canAccessModule(currentUser, 'paytrack');
  const hasGstDesk = canAccessModule(currentUser, 'gst_desk');

  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>('ALL');
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toIsoYmd(today), [today]);

  const [gstTick, setGstTick] = useState(0);

  useEffect(() => {
    if (!hasGstDesk) return;
    const onSynced = () => setGstTick((t) => t + 1);
    window.addEventListener('register-synced', onSynced);
    window.addEventListener('storage', onSynced);

    const hydrateIfNeeded = async () => {
      try {
        const g1Empty = JSON.parse(window.localStorage.getItem('gstr1_register_v4') || '[]').length === 0;
        const itcEmpty = JSON.parse(window.localStorage.getItem('itc_register_v1') || '[]').length === 0;
        const rcmEmpty = JSON.parse(window.localStorage.getItem('rcm_register_v1') || '[]').length === 0;
        const g2bEmpty = JSON.parse(window.localStorage.getItem('gstr2b_register_v1') || '[]').length === 0;
        const tasks: Promise<any>[] = [];
        if (g1Empty) {
          tasks.push(
            readModuleFromSheets('GSTR-1').then((res) => {
              if (res.success && Array.isArray(res.rows)) {
                const mapped = res.rows.map((r: any) => mapSheetRowToAppRecord(r.values || r, 'GSTR-1')).filter(Boolean);
                window.localStorage.setItem('gstr1_register_v4', JSON.stringify(mapped));
              }
            }),
          );
        }
        if (itcEmpty) tasks.push(loadRegisterRows('ITC-Purchase'));
        if (rcmEmpty) tasks.push(loadRegisterRows('RCM'));
        if (g2bEmpty) tasks.push(loadRegisterRows('GSTR-2B'));
        if (tasks.length > 0) {
          await Promise.all(tasks);
          setGstTick((t) => t + 1);
        }
      } catch {}
    };
    hydrateIfNeeded();

    return () => {
      window.removeEventListener('register-synced', onSynced);
      window.removeEventListener('storage', onSynced);
    };
  }, [hasGstDesk]);

  const [calendarYear, setCalendarYear] = useState<number>(() => today.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(() => today.getMonth());
  const [selectedDateIso, setSelectedDateIso] = useState<string>(() => todayIso);

  const fyInvoices = useMemo(
    () => (hasPayTrack ? filterByFY(invoices, selectedFY) : []),
    [hasPayTrack, invoices, selectedFY],
  );

  const scopedInvoices = useMemo(() => {
    if (!hasPayTrack) return [];
    if (selectedMonth === 'ALL') return fyInvoices;
    return fyInvoices.filter((inv) => {
      if (!inv.date) return false;
      return Number(inv.date.slice(5, 7)) === selectedMonth;
    });
  }, [hasPayTrack, fyInvoices, selectedMonth]);

  const paytrackMetrics = useMemo(() => {
    if (!hasPayTrack) {
      return {
        totalSales: 0,
        paymentReceived: 0,
        outstanding: 0,
        overdue: 0,
        overdueCount: 0,
        retentionPending: 0,
        bgExpiringCount: 0,
        bgExpiringAmount: 0,
      };
    }

    let totalSales = 0;
    let paymentReceived = 0;
    let outstanding = 0;
    let overdue = 0;
    let overdueCount = 0;

    for (const inv of scopedInvoices) {
      totalSales += inv.grossValue;
      paymentReceived += inv.paymentReceived ?? 0;
      const pending = getOutstandingForInvoice(inv);
      outstanding += pending;
      if (pending > 0.5 && getInvoiceStatus(inv) === 'Due') {
        overdue += pending;
        overdueCount += 1;
      }
    }

    const nowMs = today.getTime();
    const horizonMs = nowMs + 60 * 24 * 60 * 60 * 1000;
    let bgExpiringCount = 0;
    let bgExpiringAmount = 0;
    for (const bg of bgEntries) {
      if (!bg.expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(bg.expiryDate)) continue;
      const expMs = new Date(`${bg.expiryDate}T00:00:00`).getTime();
      if (!Number.isNaN(expMs) && expMs <= horizonMs && expMs >= nowMs - 30 * 24 * 60 * 60 * 1000) {
        bgExpiringCount += 1;
        bgExpiringAmount += bg.amount || 0;
      }
    }

    return {
      totalSales,
      paymentReceived,
      outstanding,
      overdue,
      overdueCount,
      retentionPending: 0,
      bgExpiringCount,
      bgExpiringAmount,
    };
  }, [hasPayTrack, scopedInvoices, bgEntries, today]);

  const monthlySeries = useMemo(
    () => (hasPayTrack ? buildMonthlySeries(invoices, selectedFY) : []),
    [hasPayTrack, invoices, selectedFY],
  );

  const chartMaxVal = useMemo(() => {
    let max = 0;
    for (const pt of monthlySeries) {
      if (pt.gross > max) max = pt.gross;
      if (pt.received > max) max = pt.received;
    }
    return max > 0 ? max : 1;
  }, [monthlySeries]);

  const upcomingFollowups = useMemo(() => {
    if (!hasPayTrack) return [];
    return invoices
      .filter((inv) => getOutstandingForInvoice(inv) > 0.5)
      .map((inv) => ({
        inv,
        pending: getOutstandingForInvoice(inv),
        status: getInvoiceStatus(inv),
        dueDays: getLiveDueDays(inv),
        dueDateIso: addDaysIso(inv.date, 30) || inv.date,
      }))
      .sort((a, b) => b.dueDays - a.dueDays)
      .slice(0, 6);
  }, [hasPayTrack, invoices]);

  const gstSummary = useMemo(() => {
    if (!hasGstDesk) {
      return {
        g1Sales: 0,
        outputTax: 0,
        booksItc: 0,
        g2bItc: 0,
        diffItc: 0,
        netPayable: 0,
        g1Count: 0,
        itcCount: 0,
        g2bCount: 0,
        matchRate: 0,
      };
    }
    try {
      const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
      const fyStr = selectedFY === 'ALL' ? '2026-27' : selectedFY;
      const g1Raw = JSON.parse(window.localStorage.getItem('gstr1_register_v4') || '[]');
      const rcmRaw = JSON.parse(window.localStorage.getItem('rcm_register_v1') || '[]');
      const g1List = Array.isArray(g1Raw) ? g1Raw : [];
      const rcmList = Array.isArray(rcmRaw) ? rcmRaw : [];
      const { booksRecords, gstr2bRecords, auditNotes } = loadNormalizedRegistersAndAudit();

      const targetMonths =
        selectedMonth === 'ALL'
          ? MONTHS
          : MONTHS.filter((m) => {
              const wm = parseWorkingMonth(m, fyStr);
              const mm = wm.split('-')[0];
              const idx = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(mm) + 1;
              return idx === selectedMonth;
            });

      let g1Sales = 0;
      let outputTax = 0;
      let booksItc = 0;
      let g2bItc = 0;
      let netPayable = 0;
      let g1Count = 0;
      let itcCount = 0;
      let g2bCount = 0;
      let matchedCountTotal = 0;

      for (const mShort of targetMonths) {
        const wm = parseWorkingMonth(mShort, fyStr);
        const mG1 = g1List.filter((r: any) => String(r.m || '').trim().toLowerCase().startsWith(mShort.toLowerCase()));
        const mRcm = rcmList.filter((r: any) => String(r.m || '').trim().toLowerCase().startsWith(mShort.toLowerCase()));
        const scale = (v: number) => v / 100;

        for (const r of mG1) {
          const t = Number(r.t ?? r.taxable ?? 0) || 0;
          g1Sales += scale(t);
          outputTax += scale((Number(r.i ?? r.igst) || 0) + (Number(r.c ?? r.cgst) || 0) + (Number(r.s ?? r.sgst) || 0));
          g1Count += 1;
        }
        for (const r of mRcm) {
          outputTax += scale((Number(r.i ?? r.igst) || 0) + (Number(r.c ?? r.cgst) || 0) + (Number(r.s ?? r.sgst) || 0));
        }

        const mBooks = booksRecords.filter((b) => b.month === wm && b.taxable >= 0);
        const m2b = gstr2bRecords.filter((g) => g.month === wm);
        itcCount += mBooks.length;
        g2bCount += m2b.length;
        const mBooksTax = mBooks.reduce((s, b) => s + b.igst + b.cgst + b.sgst, 0);
        const m2bTax = m2b.reduce((s, g) => s + g.igst + g.cgst + g.sgst, 0);
        booksItc += mBooksTax;
        g2bItc += m2bTax;

        if (mBooks.length > 0 || m2b.length > 0) {
          const reco = computeReconciliationFromNormalized(wm, booksRecords, gstr2bRecords, auditNotes, false);
          matchedCountTotal += reco.summary.matchedCount;
        }
      }

      const matchedRatio = itcCount > 0 ? Math.min(100, Math.round((matchedCountTotal / itcCount) * 100)) : 0;
      netPayable = Math.max(0, outputTax - g2bItc);
      return {
        g1Sales,
        outputTax,
        booksItc,
        g2bItc,
        diffItc: booksItc - g2bItc,
        netPayable,
        g1Count,
        itcCount,
        g2bCount,
        matchRate: matchedRatio,
      };
    } catch {
      return {
        g1Sales: 0,
        outputTax: 0,
        booksItc: 0,
        g2bItc: 0,
        diffItc: 0,
        netPayable: 0,
        g1Count: 0,
        itcCount: 0,
        g2bCount: 0,
        matchRate: 0,
      };
    }
  }, [hasGstDesk, selectedFY, selectedMonth, gstTick]);

  const calendarEventsByDate = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();

    function pushItem(dateKey: string, item: CalendarItem) {
      if (!dateKey) return;
      const existing = map.get(dateKey);
      if (existing) {
        existing.push(item);
      } else {
        map.set(dateKey, [item]);
      }
    }

    if (hasPayTrack) {
      for (const inv of invoices) {
        const pending = getOutstandingForInvoice(inv);
        if (pending <= 0.5) continue;
        const dueIso = addDaysIso(inv.date, 30) || inv.date;
        const isOverdue = getInvoiceStatus(inv) === 'Due';
        pushItem(dueIso, {
          id: `pay-${inv.id}`,
          kind: isOverdue ? 'overdue' : 'payment_due',
          title: getCompanyName(inv.companyIndex),
          subtitle: `Invoice ${inv.invoiceNo} • ${isOverdue ? 'Overdue' : 'Payment Due'}`,
          amountLabel: formatINR(pending),
          invoice: inv,
        });
      }
    }

    if (hasGstDesk) {
      const mm = String(calendarMonth + 1).padStart(2, '0');
      const gstr1Day = String(settings.gstGstr1DueDay || 11).padStart(2, '0');
      const gstr3bDay = String(settings.gstGstr3bDueDay || 20).padStart(2, '0');

      pushItem(`${calendarYear}-${mm}-${gstr1Day}`, {
        id: `gst-1-${calendarYear}-${mm}`,
        kind: 'gst_due',
        title: 'GSTR-1 Monthly Return Due',
        subtitle: `Outward supplies filing due on ${settings.gstGstr1DueDay}th`,
      });

      pushItem(`${calendarYear}-${mm}-${gstr3bDay}`, {
        id: `gst-3b-${calendarYear}-${mm}`,
        kind: 'gst_due',
        title: 'GSTR-3B Monthly Return Due',
        subtitle: `Monthly summary return & tax payment due on ${settings.gstGstr3bDueDay}th`,
      });
    }

    return map;
  }, [hasPayTrack, hasGstDesk, invoices, calendarYear, calendarMonth, settings.gstGstr1DueDay, settings.gstGstr3bDueDay]);

  const calendarGridDays = useMemo(() => {
    const firstDayOfMonth = new Date(calendarYear, calendarMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();

    const cells: Array<{ dateIso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push({ dateIso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mm = String(calendarMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ dateIso: `${calendarYear}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [calendarYear, calendarMonth]);

  const calendarMonthLabel = useMemo(() => {
    return new Date(calendarYear, calendarMonth, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }, [calendarYear, calendarMonth]);

  const selectedDayItems = calendarEventsByDate.get(selectedDateIso) ?? [];

  function goPrevMonth() {
    if (calendarMonth === 0) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(11);
    } else {
      setCalendarMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (calendarMonth === 11) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(0);
    } else {
      setCalendarMonth((m) => m + 1);
    }
  }

  function goToday() {
    setCalendarYear(today.getFullYear());
    setCalendarMonth(today.getMonth());
    setSelectedDateIso(todayIso);
  }

  return (
    <div className="animate-panel-in space-y-4">
      {/* 1. Header: "Business Overview" with Month and Financial Year (Apr-Mar) selectors */}
      <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h2 className="text-[19px] font-extrabold text-[var(--ink)] tracking-tight">
            Business Overview
          </h2>
          <p className="text-[12px] text-[var(--mut)]">
            Live financial summary and compliance calendar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="overview-month-select"
              className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]"
            >
              Month
            </label>
            <select
              id="overview-month-select"
              value={selectedMonth}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedMonth(v === 'ALL' ? 'ALL' : Number(v));
              }}
              className="rounded-[4px] bg-[var(--surf)] border border-[var(--in-bd)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="ALL">All Months</option>
              {FY_MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="overview-fy-select"
              className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]"
            >
              FY (Apr–Mar)
            </label>
            <select
              id="overview-fy-select"
              value={selectedFY}
              onChange={(e) => onFYChange(e.target.value)}
              className="rounded-[4px] bg-[var(--surf)] border border-[var(--in-bd)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="ALL">All FY</option>
              {financialYears.map((fy) => (
                <option key={fy} value={fy}>
                  {formatFYShort(fy)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 2. PayTrack Summary Cards (Only if user has PayTrack access) */}
      {hasPayTrack && (
        <section aria-label="PayTrack summary cards" className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--mut)] px-0.5">
            PayTrack Summary
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">Total Sales</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-[var(--ink)]">
                {formatINR(paytrackMetrics.totalSales)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">
                {scopedInvoices.length} invoices
              </div>
            </div>

            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">Payment Received</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-emerald-700 dark:text-emerald-400">
                {formatINR(paytrackMetrics.paymentReceived)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">Collected</div>
            </div>

            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">Outstanding</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-[var(--accent)]">
                {formatINR(paytrackMetrics.outstanding)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">Pending receivable</div>
            </div>

            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">Overdue</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-rose-600 dark:text-rose-400">
                {formatINR(paytrackMetrics.overdue)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">
                {paytrackMetrics.overdueCount} due bills
              </div>
            </div>

            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">Retention Pending</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-[var(--ink)]">
                {formatINR(paytrackMetrics.retentionPending)}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">No retention entries</div>
            </div>

            <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs">
              <div className="text-[11px] font-bold text-[var(--mut)]">BG/FD Expiring</div>
              <div className="mt-1.5 text-[18px] font-num font-extrabold text-amber-700 dark:text-amber-400">
                {paytrackMetrics.bgExpiringCount}
              </div>
              <div className="mt-1 text-[11px] text-[var(--mut)]">
                {paytrackMetrics.bgExpiringCount > 0
                  ? `${formatINR(paytrackMetrics.bgExpiringAmount)} (60d)`
                  : 'None in 60 days'}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 3. GST Summary Cards (Only if user has GST Desk access) */}
      {hasGstDesk && (
        <section aria-label="GST summary cards" className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--mut)] px-0.5">
            GST Summary
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              {
                label: 'GSTR-1 Sales',
                value: formatINR(gstSummary.g1Sales),
                sub: `${gstSummary.g1Count} outward bills`,
              },
              {
                label: 'GST Liability',
                value: formatINR(gstSummary.outputTax),
                sub: 'Output + RCM tax',
              },
              {
                label: 'ITC as per Books',
                value: formatINR(gstSummary.booksItc),
                sub: `${gstSummary.itcCount} purchase bills`,
              },
              {
                label: 'ITC as per GSTR-2B',
                value: formatINR(gstSummary.g2bItc),
                sub: `${gstSummary.g2bCount} 2B statements`,
              },
              {
                label: 'ITC Difference',
                value: formatINR(Math.abs(gstSummary.diffItc)),
                sub: `${gstSummary.matchRate}% 2B match rate`,
              },
              {
                label: 'Net GST Payable',
                value: formatINR(gstSummary.netPayable),
                sub: 'After ITC offset',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-3.5 shadow-xs"
              >
                <div className="text-[11px] font-bold text-[var(--mut)]">{card.label}</div>
                <div className="mt-1.5 text-[18px] font-num font-extrabold text-[var(--ink)]">
                  {card.value}
                </div>
                <div className="mt-1 text-[11px] text-[var(--mut)]">{card.sub}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4 & 5. Main Content: Left (Sales vs Collection Chart + Upcoming Follow-ups) & Right (Month Calendar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-4 sm:p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--bd)]">
              <div>
                <h3 className="text-[15px] font-extrabold text-[var(--ink)]">
                  Sales vs Collection
                </h3>
                <p className="text-[11.5px] text-[var(--mut)]">
                  Monthly comparison (Apr–Mar){selectedFY !== 'ALL' ? ` · ${formatFYShort(selectedFY)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11.5px] font-semibold text-[var(--ink2)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#361888]" />
                  Sales
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[2px] bg-[#f5c443]" />
                  Collection
                </span>
              </div>
            </div>

            {!hasPayTrack ? (
              <div className="py-12 text-center text-[12.5px] text-[var(--mut)]">
                No sales or collection data available for your current module access.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <div className="min-w-[520px] grid grid-cols-12 gap-2 items-end h-[210px] pt-4 pb-1 px-1">
                  {monthlySeries.map((pt) => {
                    const salesPct = Math.round((pt.gross / chartMaxVal) * 100);
                    const collPct = Math.round((pt.received / chartMaxVal) * 100);
                    const ptMonthNum = Number(pt.key.slice(5, 7));
                    const isHighlighted = selectedMonth === ptMonthNum;
                    return (
                      <div
                        key={pt.key}
                        className={`flex flex-col items-center h-full justify-end rounded-[4px] px-0.5 py-1 transition-colors ${
                          isHighlighted ? 'bg-[var(--accent-soft)]' : ''
                        }`}
                        title={`${pt.label}: Sales ${formatINR(pt.gross)} | Collection ${formatINR(pt.received)}`}
                      >
                        <div className="flex items-end justify-center gap-1 w-full h-[160px]">
                          <div
                            className="w-2.5 sm:w-3 rounded-t-[2px] bg-[#361888] transition-all"
                            style={{ height: `${Math.max(pt.gross > 0 ? 4 : 0, salesPct)}%` }}
                          />
                          <div
                            className="w-2.5 sm:w-3 rounded-t-[2px] bg-[#f5c443] transition-all"
                            style={{ height: `${Math.max(pt.received > 0 ? 4 : 0, collPct)}%` }}
                          />
                        </div>
                        <div className="mt-2 text-[10.5px] font-bold text-[var(--mut)]">
                          {pt.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--mut)] border-t border-[var(--bd)] pt-2">
                  <span>Peak month: {formatAxisINR(chartMaxVal)}</span>
                  <span>FY Total Sales: {formatINR(monthlySeries.reduce((s, m) => s + m.gross, 0))}</span>
                </div>
              </div>
            )}
          </section>

          {/* Upcoming Payment Follow-ups List */}
          <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-4 sm:p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--bd)]">
              <div className="flex items-center gap-2">
                <ClockAlert className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="text-[15px] font-extrabold text-[var(--ink)]">
                  Upcoming Payment Follow-ups
                </h3>
              </div>
              {hasPayTrack && (
                <span className="text-[11px] font-bold text-[var(--mut)]">
                  {upcomingFollowups.length} shown
                </span>
              )}
            </div>

            {!hasPayTrack ? (
              <div className="py-8 text-center text-[12.5px] text-[var(--mut)]">
                PayTrack access is disabled for this user.
              </div>
            ) : upcomingFollowups.length === 0 ? (
              <div className="py-8 text-center text-[12.5px] text-[var(--mut)]">
                No pending payment follow-ups.
              </div>
            ) : (
              <div className="divide-y divide-[var(--bd)]">
                {upcomingFollowups.map(({ inv, pending, status, dueDays, dueDateIso }) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => onSelectInvoice(inv)}
                    className="w-full py-2.5 px-1 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[var(--surf)] transition-colors cursor-pointer rounded-[4px]"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[var(--ink)] truncate">
                        {getCompanyName(inv.companyIndex)}
                      </div>
                      <div className="text-[11.5px] text-[var(--mut)]">
                        Inv {inv.invoiceNo} · Due {formatDateIN(dueDateIso)} · {dueDays}d
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-[13px] font-num font-extrabold text-[var(--ink)]">
                        {formatINR(pending)}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          status === 'Due'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-[#ede9fe] text-[#4c1d95]'
                        }`}
                      >
                        {status === 'Due' ? 'Overdue' : 'Due'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Interactive Month Calendar */}
        <section
          aria-label="Compliance and Payment Calendar"
          className="lg:col-span-4 rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-4 sm:p-5 shadow-xs space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="text-[15px] font-extrabold text-[var(--ink)]">
                {calendarMonthLabel}
              </h3>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Previous month"
                className="p-1.5 rounded-[4px] bg-[var(--surf)] hover:bg-[var(--hov)] text-[var(--ink)] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-2.5 py-1 rounded-[4px] bg-[var(--surf)] hover:bg-[var(--hov)] text-[11.5px] font-bold text-[var(--accent)] cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Next month"
                className="p-1.5 rounded-[4px] bg-[var(--surf)] hover:bg-[var(--hov)] text-[var(--ink)] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-bold text-[var(--mut)]">
            {WEEKDAYS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarGridDays.map((cell, idx) => {
              if (!cell.dateIso || cell.dayNum === null) {
                return <div key={`empty-${idx}`} className="h-10" />;
              }
              const items = calendarEventsByDate.get(cell.dateIso) ?? [];
              const hasPaymentDue = items.some((i) => i.kind === 'payment_due');
              const hasGstDue = items.some((i) => i.kind === 'gst_due');
              const hasOverdue = items.some((i) => i.kind === 'overdue');
              const isToday = cell.dateIso === todayIso;
              const isSelected = cell.dateIso === selectedDateIso;

              return (
                <button
                  key={cell.dateIso}
                  type="button"
                  onClick={() => setSelectedDateIso(cell.dateIso!)}
                  className={`h-10 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-[12px] transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-extrabold'
                      : isToday
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] ring-1 ring-[var(--accent)] font-extrabold'
                        : 'hover:bg-[var(--surf)] text-[var(--ink)] font-semibold'
                  }`}
                >
                  <span>{cell.dayNum}</span>
                  {(hasPaymentDue || hasGstDue || hasOverdue) && (
                    <span className="flex items-center gap-0.5">
                      {hasPaymentDue && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-purple-200' : 'bg-[#7c3aed]'
                          }`}
                        />
                      )}
                      {hasGstDue && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#eab308]" />
                      )}
                      {hasOverdue && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e11d48]" />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[var(--bd)] flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[var(--mut)]">
            {hasPayTrack && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
                  Payment due
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#e11d48]" />
                  Overdue
                </span>
              </>
            )}
            {hasGstDesk && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#eab308]" />
                GST due
              </span>
            )}
          </div>

          <div className="pt-2 border-t border-[var(--bd)] space-y-2">
            <div className="text-[11.5px] font-extrabold text-[var(--ink)]">
              Items on {formatDateIN(selectedDateIso)}
            </div>

            {selectedDayItems.length === 0 ? (
              <div className="text-[12px] text-[var(--mut)] py-2">
                No scheduled items on this date.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-[220px] overflow-y-auto sheet-scroll">
                {selectedDayItems.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (item.invoice) onSelectInvoice(item.invoice);
                    }}
                    className={`rounded-[4px] bg-[var(--surf)] border border-[var(--bd)] px-3 py-2 text-left ${
                      item.invoice ? 'hover:border-[var(--accent)] cursor-pointer' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-bold text-[var(--ink)] truncate">
                        {item.title}
                      </span>
                      {item.amountLabel && (
                        <span className="text-[11.5px] font-num font-extrabold text-[var(--ink)] shrink-0">
                          {item.amountLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--mut)] mt-0.5">
                      {item.subtitle}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
