import { useEffect, useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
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
  buildYearlySeries,
  filterByFY,
  formatINR,
  getCompanyName,
  getInvoiceStatus,
  getOutstandingForInvoice,
} from '../utils/invoiceMetrics.ts';
import { canAccessModule, type UserAccount } from '../utils/userAccess.ts';
import { SalesCollectionTrendCard } from './SalesCollectionTrendCard.tsx';
import { PoKpiCard, type PoKpiTone, type PoKpiValueTone } from './ui/PoKpiCard.tsx';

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
      } catch { }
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
  const [chartPeriodMode, setChartPeriodMode] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedChartKey, setSelectedChartKey] = useState<string>('');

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

  const yearlySeries = useMemo(
    () => (hasPayTrack ? buildYearlySeries(invoices) : []),
    [hasPayTrack, invoices],
  );

  const activeChartSeries = chartPeriodMode === 'monthly' ? monthlySeries : yearlySeries;

  const effectiveChartKey = useMemo(() => {
    if (selectedChartKey && activeChartSeries.some((s) => s.key === selectedChartKey)) {
      return selectedChartKey;
    }
    const lastWithData = [...activeChartSeries].reverse().find((s) => s.gross > 0 || s.received > 0);
    return (lastWithData ?? activeChartSeries[activeChartSeries.length - 1])?.key ?? '';
  }, [activeChartSeries, selectedChartKey]);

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
            const idx = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(mm) + 1;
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

  const gstMonthlySeries = useMemo(() => {
    if (!hasGstDesk) return [];
    try {
      const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'];
      const fyStr = selectedFY === 'ALL' ? '2026-27' : selectedFY;
      const startYr = Number(fyStr.slice(0, 4)) || 2026;
      const g1Raw = JSON.parse(window.localStorage.getItem('gstr1_register_v4') || '[]');
      const rcmRaw = JSON.parse(window.localStorage.getItem('rcm_register_v1') || '[]');
      const g1List = Array.isArray(g1Raw) ? g1Raw : [];
      const rcmList = Array.isArray(rcmRaw) ? rcmRaw : [];
      const { gstr2bRecords } = loadNormalizedRegistersAndAudit();
      const scale = (v: number) => v / 100;

      return MONTHS.map((mShort) => {
        const wm = parseWorkingMonth(mShort, fyStr);
        const yr = ['Jan', 'Feb', 'Mar'].includes(mShort) ? startYr + 1 : startYr;
        const mG1 = g1List.filter((r: any) => String(r.m || '').trim().toLowerCase().startsWith(mShort.toLowerCase()));
        const mRcm = rcmList.filter((r: any) => String(r.m || '').trim().toLowerCase().startsWith(mShort.toLowerCase()));

        let mOutputTax = 0;
        let mG1Sales = 0;
        for (const r of mG1) {
          mG1Sales += scale(Number(r.t ?? r.taxable ?? 0) || 0);
          mOutputTax += scale((Number(r.i ?? r.igst) || 0) + (Number(r.c ?? r.cgst) || 0) + (Number(r.s ?? r.sgst) || 0));
        }
        for (const r of mRcm) {
          mOutputTax += scale((Number(r.i ?? r.igst) || 0) + (Number(r.c ?? r.cgst) || 0) + (Number(r.s ?? r.sgst) || 0));
        }

        const m2bItc = gstr2bRecords
          .filter((g) => g.month === wm)
          .reduce((s, g) => s + g.igst + g.cgst + g.sgst, 0);

        return {
          key: wm,
          label: mShort,
          fullLabel: `${mShort} ${yr}`,
          gross: mOutputTax,
          received: m2bItc,
          sales: mG1Sales,
          count: mG1.length,
        };
      });
    } catch {
      return [];
    }
  }, [hasGstDesk, selectedFY, gstTick]);

  const gstYearlySeries = useMemo(() => {
    if (!hasGstDesk || gstMonthlySeries.length === 0) return [];
    const fyStr = selectedFY === 'ALL' ? '2026-27' : selectedFY;
    const totalOut = gstMonthlySeries.reduce((s, m) => s + m.gross, 0);
    const total2b = gstMonthlySeries.reduce((s, m) => s + m.received, 0);
    const totalSales = gstMonthlySeries.reduce((s, m) => s + (m.sales || 0), 0);
    const totalCount = gstMonthlySeries.reduce((s, m) => s + m.count, 0);
    return [
      {
        key: `FY-${fyStr}`,
        label: `FY ${fyStr.slice(2)}`,
        fullLabel: `FY ${fyStr}`,
        gross: totalOut,
        received: total2b,
        sales: totalSales,
        count: totalCount,
      },
    ];
  }, [hasGstDesk, gstMonthlySeries, selectedFY]);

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
      {/* 2. PayTrack Summary Cards (Only if user has PayTrack access) */}
      {hasPayTrack && (
        <section aria-label="PayTrack summary cards" className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--mut)] px-0.5">
            PayTrack Summary
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <PoKpiCard
              tone="sage"
              title="Total Sales"
              value={formatINR(paytrackMetrics.totalSales)}
              sub={`${scopedInvoices.length} invoices`}
            />

            <PoKpiCard
              tone="blue"
              valueTone="sage"
              title="Payment Received"
              value={formatINR(paytrackMetrics.paymentReceived)}
              sub="Collected"
            />

            <PoKpiCard
              tone="honey"
              valueTone="blue"
              title="Outstanding"
              value={formatINR(paytrackMetrics.outstanding)}
              sub="Pending receivable"
            />

            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title="Overdue"
              value={formatINR(paytrackMetrics.overdue)}
              sub={`${paytrackMetrics.overdueCount} due bills`}
            />

            <PoKpiCard
              tone="sage"
              title="Retention Pending"
              value={formatINR(paytrackMetrics.retentionPending)}
              sub="No retention entries"
            />

            <PoKpiCard
              tone="honey"
              valueTone="honey"
              title="BG/FD Expiring"
              value={paytrackMetrics.bgExpiringCount}
              sub={
                paytrackMetrics.bgExpiringCount > 0
                  ? `${formatINR(paytrackMetrics.bgExpiringAmount)} (60d)`
                  : 'None in 60 days'
              }
            />
          </div>
        </section>
      )}

      {/* 3. GST Summary Cards (Only if user has GST Desk access) */}
      {hasGstDesk && (
        <section aria-label="GST summary cards" className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--mut)] px-0.5">
            GST Summary
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {(
              [
                {
                  label: 'GSTR-1 Sales',
                  value: formatINR(gstSummary.g1Sales),
                  sub: `${gstSummary.g1Count} outward bills`,
                  tone: 'sage' as PoKpiTone,
                },
                {
                  label: 'GST Liability',
                  value: formatINR(gstSummary.outputTax),
                  sub: 'Output + RCM tax',
                  tone: 'blue' as PoKpiTone,
                },
                {
                  label: 'ITC as per Books',
                  value: formatINR(gstSummary.booksItc),
                  sub: `${gstSummary.itcCount} purchase bills`,
                  tone: 'honey' as PoKpiTone,
                },
                {
                  label: 'ITC as per GSTR-2B',
                  value: formatINR(gstSummary.g2bItc),
                  sub: `${gstSummary.g2bCount} 2B statements`,
                  tone: 'sage' as PoKpiTone,
                },
                {
                  label: 'ITC Difference',
                  value: formatINR(Math.abs(gstSummary.diffItc)),
                  sub: `${gstSummary.matchRate}% 2B match rate`,
                  tone: 'rose' as PoKpiTone,
                  valueTone: (Math.abs(gstSummary.diffItc) > 0.5 ? 'rose' : 'ink') as PoKpiValueTone,
                },
                {
                  label: 'Net GST Payable',
                  value: formatINR(gstSummary.netPayable),
                  sub: 'After ITC offset',
                  tone: 'blue' as PoKpiTone,
                },
              ]
            ).map((card) => (
              <PoKpiCard
                key={card.label}
                tone={card.tone}
                valueTone={card.valueTone}
                title={card.label}
                value={card.value}
                sub={card.sub}
              />
            ))}
          </div>
        </section>
      )}

      {/* 4 & 5. Main Content: Left (Sales & Collection Trend) & Right (Month Calendar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          {!hasPayTrack && !hasGstDesk ? (
            <section className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-xs py-12 text-center text-[12.5px] text-[var(--mut)]">
              No sales or GST data available for your current module access.
            </section>
          ) : (
            <SalesCollectionTrendCard
              mode={chartPeriodMode}
              onModeChange={setChartPeriodMode}
              series={activeChartSeries}
              selectedKey={effectiveChartKey}
              onSelectKey={setSelectedChartKey}
              hasPayTrack={hasPayTrack}
              hasGstDesk={hasGstDesk}
              gstSeries={chartPeriodMode === 'monthly' ? gstMonthlySeries : gstYearlySeries}
              gstBadgeLabel={`${gstSummary.matchRate}% 2B Match`}
              gstPrimaryTotal={gstSummary.outputTax}
            />
          )}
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
                  className={`h-10 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-[12px] transition-colors cursor-pointer ${isSelected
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
                          className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-purple-200' : 'bg-[#7c3aed]'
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
        </section>
      </div>
    </div>
  );
}
