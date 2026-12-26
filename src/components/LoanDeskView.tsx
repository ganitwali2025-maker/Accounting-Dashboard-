import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Landmark,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { NavTab } from './DashboardView.tsx';
import { PoKpiCard } from './ui/PoKpiCard.tsx';
import { SalesCollectionTrendCard } from './SalesCollectionTrendCard.tsx';
import { formatINR } from '../utils/invoiceMetrics.ts';
import '../gst-app/styles/gst-scoped.css';
import '../gst-app/styles/po-kpi-card.css';
import {
  isAutoVehicleLoan,
  isCashCreditLoan,
  isChannelFactoringLoan,
  isEclgsLoan,
  isTermEquipmentLoan,
  isUnsecuredBusinessLoan,
  loadLoansStore,
  normalizeBankGroup,
  resetLoansStore,
  saveLoansStore,
  type LoanCategory,
  type LoanRecord,
} from '../data/loansData.ts';

export type LoanDeskTab = Extract<
  NavTab,
  | 'loan_dashboard'
  | 'loan_all'
  | 'loan_company'
  | 'loan_bank'
  | 'loan_secured_auto'
  | 'loan_secured_term'
  | 'loan_secured_cc'
  | 'loan_unsecured_business'
  | 'loan_unsecured_eclgs'
  | 'loan_unsecured_channel'
  | 'loan_emi_calendar'
  | 'loan_interest_principal'
  | 'loan_ecs_mandate'
  | 'loan_reports'
>;

interface LoanDeskViewProps {
  activeTab: LoanDeskTab;
  onNavigateTab: (tab: NavTab) => void;
  selectedBankProp?: string | null;
  onSelectBankProp?: (bank: string | null) => void;
  selectedCompanyProp?: string | null;
  onSelectCompanyProp?: (company: string | null) => void;
  selectedCompanyAccountIdProp?: string | null;
  onSelectCompanyAccountProp?: (acc: { id: string; label: string } | null) => void;
}

type LoanLedgerEntryType = 'Disbursement' | 'EMI Paid' | 'Prepayment' | 'Interest' | 'Charges';

interface LoanLedgerEntry {
  id: string;
  date: string;
  particulars: string;
  entryType: LoanLedgerEntryType;
  utrNo: string;
  creditAaya: number;
  debitDiya: number;
  isSystemSeeded?: boolean;
}

const LOAN_LEDGER_STORAGE_KEY = 'loan_account_ledger_v1';

function loadLoanLedgerMap(): Record<string, LoanLedgerEntry[]> {
  try {
    const raw = localStorage.getItem(LOAN_LEDGER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LoanLedgerEntry[]>) : {};
  } catch {
    return {};
  }
}

function saveLoanLedgerMap(map: Record<string, LoanLedgerEntry[]>): void {
  try {
    localStorage.setItem(LOAN_LEDGER_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

function buildSeededLedgerEntries(loan: LoanRecord): LoanLedgerEntry[] {
  const entries: LoanLedgerEntry[] = [];
  if (loan.sanctionedAmount > 0) {
    entries.push({
      id: `${loan.id}-seed-disb`,
      date: 'Opening',
      particulars: `Loan Sanctioned / Disbursed (${loan.product}${loan.purpose ? ` — ${loan.purpose}` : ''})`,
      entryType: 'Disbursement',
      utrNo: loan.accountNo || '—',
      creditAaya: loan.sanctionedAmount,
      debitDiya: 0,
      isSystemSeeded: true,
    });
  }
  const diff = Number((loan.sanctionedAmount - loan.outstandingAmount).toFixed(2));
  if (diff > 0.01) {
    entries.push({
      id: `${loan.id}-seed-repaid`,
      date: 'Till Dec-26',
      particulars: 'Principal Repaid / Bank EMI Settlement (Till Dec-26)',
      entryType: 'EMI Paid',
      utrNo: 'ECS / Bank',
      creditAaya: 0,
      debitDiya: diff,
      isSystemSeeded: true,
    });
  } else if (diff < -0.01) {
    entries.push({
      id: `${loan.id}-seed-int`,
      date: 'Till Dec-26',
      particulars:
        loan.sanctionedAmount > 0
          ? 'Accrued Interest / Overdrawn Limit (Till Dec-26)'
          : `Opening Outstanding Balance (${loan.product})`,
      entryType: 'Interest',
      utrNo: loan.accountNo || '—',
      creditAaya: Math.abs(diff),
      debitDiya: 0,
      isSystemSeeded: true,
    });
  }
  return entries;
}

function formatExactINR(val: number): string {
  return `₹${val.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatKpiINR(val: number): string {
  return `₹${Math.round(val).toLocaleString('en-IN')}`;
}

function StepArrowTrail() {
  return (
    <span className="step-arrow-trail" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          className="step-arrow-chevron"
          style={{ ['--chevron-i' as string]: i }}
          width="11"
          height="14"
          viewBox="0 0 12 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="3 2 9 8 3 14" />
        </svg>
      ))}
    </span>
  );
}

function formatUpcomingDueDate(emiDate: string): string | null {
  const raw = (emiDate || '').trim();
  if (!raw || raw.toUpperCase() === 'NA') return null;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const todayDay = now.getDate();

  // Extract numeric day (or end-day for ranges like "15-20")
  const nums = raw.match(/\d+/g);
  if (!nums || nums.length === 0) return raw;
  const endDay = Number(nums[nums.length - 1]);
  if (!Number.isFinite(endDay) || endDay <= 0 || endDay > 31) return raw;

  const targetDate = new Date(now.getFullYear(), now.getMonth(), 1);
  if (endDay < todayDay) {
    targetDate.setMonth(targetDate.getMonth() + 1);
  }
  const mon = MONTHS[targetDate.getMonth()];
  const yr = String(targetDate.getFullYear()).slice(-2);

  if (nums.length === 1 && /^\d+$/.test(raw)) {
    const padded = String(Number(raw)).padStart(2, '0');
    return `${padded} ${mon} ${yr}`;
  }
  return `${raw} ${mon} ${yr}`;
}

function getBankCardTheme(bankName: string): { bg: string; solid: string } {
  const b = bankName.toUpperCase();
  if (b.includes('HDFC')) {
    return { bg: 'linear-gradient(135deg, #003B73 0%, #00529B 100%)', solid: '#004C8F' };
  }
  if (b.includes('ICICI')) {
    return { bg: 'linear-gradient(135deg, #C8321A 0%, #E54E24 100%)', solid: '#D63A1E' };
  }
  if (b.includes('SBI') || b.includes('STATE BANK')) {
    return { bg: 'linear-gradient(135deg, #0073B7 0%, #0099E5 100%)', solid: '#0082C8' };
  }
  if (b.includes('TATA')) {
    return { bg: 'linear-gradient(135deg, #0052A5 0%, #0072CE 100%)', solid: '#005BB5' };
  }
  if (b.includes('AXIS')) {
    return { bg: 'linear-gradient(135deg, #861442 0%, #AE275F 100%)', solid: '#97144D' };
  }
  if (b.includes('BARODA') || b.includes('BOB')) {
    return { bg: 'linear-gradient(135deg, #EA580C 0%, #F97316 100%)', solid: '#F26522' };
  }
  if (b.includes('PNB') || b.includes('PUNJAB')) {
    return { bg: 'linear-gradient(135deg, #7E1228 0%, #A31B36 100%)', solid: '#8A152C' };
  }
  if (b.includes('BAJAJ')) {
    return { bg: 'linear-gradient(135deg, #0066B2 0%, #0088CC 100%)', solid: '#0072BC' };
  }
  if (b.includes('KOTAK')) {
    return { bg: 'linear-gradient(135deg, #C8102E 0%, #E11D48 100%)', solid: '#C8102E' };
  }
  if (b.includes('YES BANK')) {
    return { bg: 'linear-gradient(135deg, #004A8F 0%, #1463E0 100%)', solid: '#004A8F' };
  }
  if (b.includes('UNION BANK')) {
    return { bg: 'linear-gradient(135deg, #B91C1C 0%, #DC2626 100%)', solid: '#B91C1C' };
  }
  if (b.includes('GODREJ')) {
    return { bg: 'linear-gradient(135deg, #059669 0%, #10B981 100%)', solid: '#047857' };
  }
  if (b.includes('HERO')) {
    return { bg: 'linear-gradient(135deg, #991B1B 0%, #DC2626 100%)', solid: '#991B1B' };
  }
  if (b.includes('JAGANNATH')) {
    return { bg: 'linear-gradient(135deg, #EA6A15 0%, #F9872B 100%)', solid: '#EA6A15' };
  }
  if (b.includes('ECLGS') || b.includes('EMERGENCY CREDIT')) {
    return { bg: 'linear-gradient(135deg, #124191 0%, #1D5BBF 100%)', solid: '#15479E' };
  }
  if (b.includes('PMMPL')) {
    return { bg: 'linear-gradient(135deg, #0F3576 0%, #1E4D9B 100%)', solid: '#143F8A' };
  }
  if (b.includes('ADITYA') || b.includes('GRASIM')) {
    return { bg: 'linear-gradient(135deg, #C84B18 0%, #E26626 100%)', solid: '#D3541B' };
  }
  if (b.includes('L&T') || b.includes('LNT')) {
    return { bg: 'linear-gradient(135deg, #1E3A8A 0%, #2563EB 100%)', solid: '#1E3A8A' };
  }
  if (b.includes('POONA')) {
    return { bg: 'linear-gradient(135deg, #0F766E 0%, #14B8A6 100%)', solid: '#0F766E' };
  }
  if (b.includes('OXYZO')) {
    return { bg: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)', solid: '#0284C7' };
  }
  if (b.includes('SMFG')) {
    return { bg: 'linear-gradient(135deg, #15803D 0%, #22C55E 100%)', solid: '#15803D' };
  }
  if (b.includes('VANIK') || b.includes('CREDLIX')) {
    return { bg: 'linear-gradient(135deg, #4338CA 0%, #6366F1 100%)', solid: '#4338CA' };
  }
  if (b.includes('KISETSU')) {
    return { bg: 'linear-gradient(135deg, #6D28D9 0%, #8B5CF6 100%)', solid: '#6D28D9' };
  }
  return { bg: 'linear-gradient(135deg, #0B2E6F 0%, #1463E0 100%)', solid: '#0B2E6F' };
}

function BankLogoBadge({ bankName }: { bankName: string }) {
  const b = bankName.toUpperCase();
  // HDFC Bank logo (red frame + navy inner square)
  if (b.includes('HDFC')) {
    return (
      <div className="w-12 h-12 rounded-full bg-white border border-white/80 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
          <rect x="4" y="4" width="24" height="24" fill="#ED232A" rx="2" />
          <rect x="8.5" y="8.5" width="15" height="15" fill="#FFFFFF" />
          <rect x="12" y="12" width="8" height="8" fill="#004C8F" />
          <rect x="14.5" y="4" width="3" height="5" fill="#FFFFFF" />
          <rect x="14.5" y="23" width="3" height="5" fill="#FFFFFF" />
          <rect x="4" y="14.5" width="5" height="3" fill="#FFFFFF" />
          <rect x="23" y="14.5" width="5" height="3" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  // ICICI Bank logo (crimson-orange oval + white i)
  if (b.includes('ICICI')) {
    return (
      <div className="w-12 h-12 rounded-full bg-white border border-white/80 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
          <ellipse cx="16" cy="16" rx="12" ry="9.5" transform="rotate(-25 16 16)" fill="#B02A30" stroke="#F58220" strokeWidth="1.8" />
          <circle cx="19" cy="10.5" r="1.8" fill="#FFFFFF" />
          <path d="M17.5 14 L14.5 22.5 L12.5 22.5 L15.5 14 Z" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  // State Bank of India (SBI) logo (blue circle + keyhole)
  if (b.includes('SBI') || b.includes('STATE BANK')) {
    return (
      <div className="w-12 h-12 rounded-full bg-white border border-white/80 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#00A1E0" />
          <circle cx="16" cy="14" r="3.4" fill="#FFFFFF" />
          <rect x="14.7" y="16.5" width="2.6" height="11.5" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  // Tata Capital logo (blue oval + T motif)
  if (b.includes('TATA')) {
    return (
      <div className="w-12 h-12 rounded-full bg-white border border-white/80 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
          <ellipse cx="16" cy="16" rx="12.5" ry="9" fill="#0056A3" />
          <path d="M7.5 13 C12 10.5, 20 10.5, 24.5 13" stroke="#FFFFFF" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M16 12.2 L16 23" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    );
  }
  // Jay Jagannath Steel & Power logo (orange/black J)
  if (b.includes('JAGANNATH')) {
    return (
      <div className="w-12 h-12 rounded-full bg-white border border-white/80 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-8 h-8" aria-hidden="true">
          <circle cx="16" cy="16" r="12" fill="#FFF7ED" stroke="#EA580C" strokeWidth="2" />
          <text x="16" y="21" textAnchor="middle" fontSize="14" fontWeight="900" fill="#1E293B">J</text>
        </svg>
      </div>
    );
  }
  // Clean circular initials badge for all other lenders
  const words = bankName.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/);
  const initials =
    words.length >= 2
      ? `${words[0][0] ?? ''}${words[1][0] ?? ''}`.toUpperCase()
      : bankName.slice(0, 2).toUpperCase();
  return (
    <div className="w-12 h-12 rounded-full bg-white text-[#0B2E6F] font-extrabold text-[14px] flex items-center justify-center shrink-0">
      {initials}
    </div>
  );
}

function LoanRateGaugeCard({
  title,
  pct,
  centerLabel,
  arcColor,
  leftLabel,
  leftValue,
  leftDot,
  leftPill,
  leftPillClass,
  rightLabel,
  rightValue,
  rightDot,
  rightPill,
  rightPillClass,
  onOpen,
}: {
  title: string;
  pct: number;
  centerLabel: string;
  arcColor: string;
  leftLabel: string;
  leftValue: string;
  leftDot: string;
  leftPill: string;
  leftPillClass: string;
  rightLabel: string;
  rightValue: string;
  rightDot: string;
  rightPill: string;
  rightPillClass: string;
  onOpen: () => void;
}) {
  const clampedPct = Math.max(0, Math.min(100, pct));
  const segmentCount = 18;
  const filledSegments = Math.round((clampedPct / 100) * segmentCount);
  const midSegments = Math.min(segmentCount, filledSegments + 2);

  const segments = Array.from({ length: segmentCount }, (_, idx) => {
    const startDeg = -180 + (idx * 180) / segmentCount + 1.5;
    const endDeg = -180 + ((idx + 1) * 180) / segmentCount - 1.5;
    const rad1 = (startDeg * Math.PI) / 180;
    const rad2 = (endDeg * Math.PI) / 180;
    const cx = 110;
    const cy = 104;
    const rOuter = 90;
    const rInner = 64;

    const x1 = cx + rOuter * Math.cos(rad1);
    const y1 = cy + rOuter * Math.sin(rad1);
    const x2 = cx + rOuter * Math.cos(rad2);
    const y2 = cy + rOuter * Math.sin(rad2);
    const x3 = cx + rInner * Math.cos(rad2);
    const y3 = cy + rInner * Math.sin(rad2);
    const x4 = cx + rInner * Math.cos(rad1);
    const y4 = cy + rInner * Math.sin(rad1);

    const fill =
      idx < filledSegments
        ? arcColor
        : idx < midSegments && clampedPct > 0
          ? '#d6cdf7'
          : '#eef1f6';

    return {
      key: idx,
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rOuter} ${rOuter} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${rInner} ${rInner} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`,
      fill,
    };
  });

  const subMetrics = [
    { label: leftLabel, value: leftValue, dotColor: leftDot, pillText: leftPill, pillClass: leftPillClass },
    { label: rightLabel, value: rightValue, dotColor: rightDot, pillText: rightPill, pillClass: rightPillClass },
  ];

  return (
    <section className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl p-4 flex flex-col justify-between min-w-0">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-[14px] font-bold tracking-tight text-[var(--ink)]">{title}</h3>
        <button
          type="button"
          onClick={onOpen}
          className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--in)] transition-colors cursor-pointer"
          aria-label={`Open ${title}`}
        >
          <MoreHorizontal className="w-4 h-4" />
        </button>
      </div>

      <div className="flex flex-col items-center my-0.5">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--in)] border border-[var(--bd)] text-[10.5px] font-semibold font-num text-[var(--ink2)] mb-0.5">
          <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: arcColor }} />
          {clampedPct.toFixed(1)}%
        </span>

        <div className="relative w-full max-w-[205px] aspect-[220/118]">
          <svg viewBox="0 0 220 112" className="w-full h-full overflow-visible" role="img" aria-label={title}>
            {segments.map((seg) => (
              <path key={seg.key} d={seg.d} fill={seg.fill} />
            ))}
          </svg>
          <div className="absolute inset-x-0 bottom-1.5 flex flex-col items-center pointer-events-none">
            <span className="text-[24px] leading-none font-bold font-num tracking-tight text-[var(--ink)]">
              {clampedPct.toFixed(1)}%
            </span>
            <span className="text-[10.5px] font-medium text-[var(--mut)] mt-1">{centerLabel}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mt-2">
        {subMetrics.map((m) => (
          <div key={m.label} className="bg-[var(--in)] border border-[var(--bd)] rounded-xl p-2.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[var(--mut)] mb-1">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: m.dotColor }} />
              <span className="truncate">{m.label}</span>
            </div>
            <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
              <span className="text-[14px] font-bold font-num text-[var(--ink)] truncate">{m.value}</span>
              <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold font-num shrink-0 ${m.pillClass}`}>
                {m.pillText}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function exportLoansExcel(rows: Record<string, string | number>[], fileName: string, sheetName = 'Loans') {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

function mapLoansForExport(list: LoanRecord[]) {
  return list.map((l, idx) => ({
    'S.No': idx + 1,
    'Company Name': l.companyName,
    'Loan Type': l.loanType,
    Product: l.product,
    'Bank / NBFC': l.bankName,
    'Purpose of Finance': l.purpose,
    'Loan A/C No.': l.accountNo || '-',
    'Sanctioned Amount (₹)': l.sanctionedAmount,
    'Outstanding Dec-26 (₹)': l.outstandingAmount,
    'ROI (%)': l.roi,
    'Start Date': l.startDate || '-',
    'End Date': l.endDate || '-',
    'EMI (₹)': l.emi,
    'Only Interest (₹)': l.onlyInterest,
    'Principal (₹)': l.principal,
    'Interest (₹)': l.interest,
    'EMI Check': l.emiCheck || '-',
    'EMI Date': l.emiDate || '-',
    Mode: l.mode || '-',
    'ECS Status': l.ecsStatus || '-',
    'Sanction Letter Link': l.sanctionLetterLink || '',
  }));
}

function computeTotals(list: LoanRecord[]) {
  let sanctioned = 0;
  let outstanding = 0;
  let emi = 0;
  let onlyInterest = 0;
  let principal = 0;
  let interest = 0;
  let weightedRoiNum = 0;
  let weightedRoiDen = 0;

  for (const l of list) {
    sanctioned += l.sanctionedAmount;
    outstanding += l.outstandingAmount;
    emi += l.emi;
    onlyInterest += l.onlyInterest;
    principal += l.principal;
    interest += l.interest;
    const w = l.outstandingAmount > 0 ? l.outstandingAmount : l.sanctionedAmount;
    if (w > 0 && l.roi > 0) {
      weightedRoiNum += l.roi * w;
      weightedRoiDen += w;
    }
  }

  return {
    count: list.length,
    sanctioned,
    outstanding,
    emi,
    onlyInterest,
    totalMonthlyOutflow: emi + onlyInterest,
    principal,
    interest,
    totalInterestBurden: interest + onlyInterest,
    avgRoi: weightedRoiDen > 0 ? weightedRoiNum / weightedRoiDen : 0,
  };
}

function EcsBadge({ status }: { status: string }) {
  const s = status.trim().toLowerCase();
  if (s === 'done') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ecfdf5] border border-[#86efac] text-[#047857] text-[10.5px] font-bold">
        Done
      </span>
    );
  }
  if (s === 'not done') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff1f2] border border-[#fda4af] text-[#e11d48] text-[10.5px] font-bold">
        Not Done
      </span>
    );
  }
  if (s === 'self') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#fffbeb] border border-[#fcd34d] text-[#b45309] text-[10.5px] font-bold">
        SELF
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[10.5px] font-semibold">
      {status.trim() || 'NA'}
    </span>
  );
}

function LoanTable({
  loans,
  emptyText = 'No loans match your current filter.',
  onToggleEcs,
  onToggleLoanStatus,
  onDeleteLoan,
}: {
  loans: LoanRecord[];
  emptyText?: string;
  onToggleEcs?: (id: string) => void;
  onToggleLoanStatus?: (id: string) => void;
  onDeleteLoan?: (id: string) => void;
}) {
  if (loans.length === 0) {
    return (
      <div className="py-12 text-center text-[13px] text-[var(--mut)]">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="gstr1-table-wrapper">
      <table className="gstr1-table">
        <thead>
          <tr>
            <th style={{ textAlign: 'center', width: '44px' }}>#</th>
            <th style={{ minWidth: '210px', textAlign: 'center' }}>COMPANY NAME</th>
            <th style={{ textAlign: 'center' }}>LOAN TYPE</th>
            <th style={{ textAlign: 'center' }}>PRODUCT</th>
            <th style={{ minWidth: '180px', textAlign: 'center' }}>BANK / NBFC</th>
            <th style={{ minWidth: '150px', textAlign: 'center' }}>PURPOSE</th>
            <th style={{ textAlign: 'center' }}>LOAN A/C NO.</th>
            <th style={{ textAlign: 'center' }}>SANCTIONED</th>
            <th style={{ textAlign: 'center' }}>OUTSTANDING (DEC-26)</th>
            <th style={{ textAlign: 'center' }}>ROI</th>
            <th style={{ textAlign: 'center' }}>EMI</th>
            <th style={{ textAlign: 'center' }}>ONLY INT.</th>
            <th style={{ textAlign: 'center' }}>PRINCIPAL</th>
            <th style={{ textAlign: 'center' }}>INTEREST</th>
            <th style={{ textAlign: 'center' }}>EMI DAY</th>
            <th style={{ textAlign: 'center' }}>MODE</th>
            <th style={{ textAlign: 'center' }}>ECS</th>
            <th style={{ textAlign: 'center' }}>DOC</th>
            {(onToggleLoanStatus || onDeleteLoan) && (
              <th style={{ textAlign: 'center', minWidth: '130px' }}>ACTION</th>
            )}
          </tr>
        </thead>
        <tbody>
          {loans.map((l, idx) => {
            const isClosed = l.loanStatus === 'closed';
            return (
              <tr key={l.id} className={isClosed ? 'opacity-65' : ''}>
                <td style={{ textAlign: 'center' }} className="font-num text-[var(--mut)]">
                  {idx + 1}
                </td>
                <td className="font-semibold text-[var(--ink)] whitespace-nowrap">
                  {l.companyName}
                </td>
                <td style={{ textAlign: 'center' }} className="whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded text-[10.5px] font-bold ${
                      l.loanType === 'Secured Loan'
                        ? 'bg-[#ecfdf5] text-[#047857]'
                        : 'bg-[#ede9fe] text-[#5b21b6]'
                    }`}
                  >
                    {l.loanType === 'Secured Loan' ? 'Secured' : 'Unsecured'}
                  </span>
                </td>
                <td className="text-[var(--ink2)] font-medium whitespace-nowrap">
                  {l.product}
                </td>
                <td className="font-semibold text-[var(--ink)] max-w-[200px] truncate" title={l.bankName}>
                  {l.bankName}
                </td>
                <td className="text-[var(--mut)] max-w-[160px] truncate" title={l.purpose}>
                  {l.purpose || '—'}
                </td>
                <td style={{ textAlign: 'center' }} className="font-num text-[11.5px] text-[var(--ink2)] whitespace-nowrap">
                  {l.accountNo || '—'}
                </td>
                <td style={{ textAlign: 'right' }} className="font-num font-semibold text-[var(--ink)] whitespace-nowrap">
                  {l.sanctionedAmount > 0 ? l.sanctionedAmount.toLocaleString('en-IN') : '0'}
                </td>
                <td style={{ textAlign: 'right' }} className="font-num font-bold text-[#290e68] whitespace-nowrap">
                  {Math.round(l.outstandingAmount).toLocaleString('en-IN')}
                </td>
                <td style={{ textAlign: 'center' }} className="font-num whitespace-nowrap">
                  <span className={`font-bold ${l.roi >= 14 ? 'text-[#e11d48]' : 'text-[var(--ink)]'}`}>
                    {l.roi.toFixed(2)}%
                  </span>
                </td>
                <td style={{ textAlign: 'right' }} className="font-num text-[var(--ink)] whitespace-nowrap">
                  {l.emi > 0 ? Math.round(l.emi).toLocaleString('en-IN') : '0'}
                </td>
                <td style={{ textAlign: 'right' }} className="font-num text-[#b45309] whitespace-nowrap">
                  {l.onlyInterest > 0 ? Math.round(l.onlyInterest).toLocaleString('en-IN') : '0'}
                </td>
                <td style={{ textAlign: 'right' }} className="font-num text-[#047857] whitespace-nowrap">
                  {l.principal > 0 ? Math.round(l.principal).toLocaleString('en-IN') : '0'}
                </td>
                <td style={{ textAlign: 'right' }} className="font-num text-[#e11d48] whitespace-nowrap">
                  {l.interest > 0 ? Math.round(l.interest).toLocaleString('en-IN') : '0'}
                </td>
                <td style={{ textAlign: 'center' }} className="font-num font-bold text-[var(--ink2)] whitespace-nowrap">
                  {l.emiDate && l.emiDate !== 'NA' ? `${l.emiDate}` : '—'}
                </td>
                <td style={{ textAlign: 'center' }} className="uppercase text-[10.5px] font-bold text-[var(--mut)] whitespace-nowrap">
                  {l.mode || '—'}
                </td>
                <td style={{ textAlign: 'center' }} className="whitespace-nowrap">
                  {onToggleEcs ? (
                    <button
                      type="button"
                      onClick={() => onToggleEcs(l.id)}
                      title="Click to cycle ECS status (Done / Not Done / SELF)"
                      className="cursor-pointer hover:opacity-80"
                    >
                      <EcsBadge status={l.ecsStatus} />
                    </button>
                  ) : (
                    <EcsBadge status={l.ecsStatus} />
                  )}
                </td>
                <td style={{ textAlign: 'center' }} className="whitespace-nowrap">
                  {l.sanctionLetterLink && l.sanctionLetterLink.startsWith('http') ? (
                    <a
                      href={l.sanctionLetterLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ede9fe] hover:bg-[#ddd6fe] text-[#3b168f] text-[10.5px] font-bold transition-colors"
                    >
                      Link <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : (
                    <span className="text-[var(--mut)]">—</span>
                  )}
                </td>
                {(onToggleLoanStatus || onDeleteLoan) && (
                  <td style={{ textAlign: 'center' }} className="whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {onToggleLoanStatus && (
                        <button
                          type="button"
                          onClick={() => onToggleLoanStatus(l.id)}
                          title={isClosed ? 'Marked Closed / Complete (click to reopen)' : 'Mark loan as Complete / Closed'}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-bold cursor-pointer transition-colors ${
                            isClosed
                              ? 'bg-[#ecfdf5] border border-[#86efac] text-[#047857]'
                              : 'bg-[#eef2ff] border border-[#c7d2fe] text-[#3730a3] hover:bg-[#e0e7ff]'
                          }`}
                        >
                          {isClosed ? '✓ Closed' : 'Complete'}
                        </button>
                      )}
                      {onDeleteLoan && (
                        <button
                          type="button"
                          onClick={() => onDeleteLoan(l.id)}
                          title="Delete wrong entry"
                          className="p-1 rounded text-[#e11d48] hover:bg-[#fff1f2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function LoanDeskView({
  activeTab,
  onNavigateTab,
  selectedBankProp,
  onSelectBankProp,
  selectedCompanyProp,
  onSelectCompanyProp,
  selectedCompanyAccountIdProp,
  onSelectCompanyAccountProp,
}: LoanDeskViewProps) {
  const [loans, setLoans] = useState<LoanRecord[]>(() => loadLoansStore());
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | LoanCategory>('ALL');
  const [internalSelectedCompany, setInternalSelectedCompany] = useState<string | null>(null);
  const selectedCompany =
    selectedCompanyProp !== undefined ? selectedCompanyProp : internalSelectedCompany;
  const setSelectedCompany = (
    valOrFn: string | null | ((prev: string | null) => string | null),
  ) => {
    const next = typeof valOrFn === 'function' ? valOrFn(selectedCompany) : valOrFn;
    if (onSelectCompanyProp) {
      onSelectCompanyProp(next);
    } else {
      setInternalSelectedCompany(next);
    }
  };
  const [internalSelectedCompanyAccountId, setInternalSelectedCompanyAccountId] = useState<string | null>(null);
  const selectedCompanyAccountId =
    selectedCompanyAccountIdProp !== undefined
      ? selectedCompanyAccountIdProp
      : internalSelectedCompanyAccountId;
  const selectCompanyAccount = (acc: { id: string; label: string } | null) => {
    if (onSelectCompanyAccountProp) {
      onSelectCompanyAccountProp(acc);
    } else {
      setInternalSelectedCompanyAccountId(acc?.id ?? null);
    }
  };
  const [ledgerMap, setLedgerMap] = useState<Record<string, LoanLedgerEntry[]>>(() =>
    loadLoanLedgerMap(),
  );
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'ALL' | LoanLedgerEntryType>('ALL');
  const [ledgerAddOpen, setLedgerAddOpen] = useState(false);
  const [newLedgerEntry, setNewLedgerEntry] = useState<{
    date: string;
    entryType: LoanLedgerEntryType;
    particulars: string;
    utrNo: string;
    amount: string;
  }>({
    date: new Date().toISOString().slice(0, 10),
    entryType: 'EMI Paid',
    particulars: '',
    utrNo: '',
    amount: '',
  });
  const [internalSelectedBank, setInternalSelectedBank] = useState<string | null>(null);
  const selectedBank = selectedBankProp !== undefined ? selectedBankProp : internalSelectedBank;
  const setSelectedBank = (valOrFn: string | null | ((prev: string | null) => string | null)) => {
    const next = typeof valOrFn === 'function' ? valOrFn(selectedBank) : valOrFn;
    if (onSelectBankProp) {
      onSelectBankProp(next);
    } else {
      setInternalSelectedBank(next);
    }
  };
  const [ecsFilter, setEcsFilter] = useState<'ALL' | 'done' | 'not done' | 'SELF' | 'NA'>('ALL');
  const [selectedEmiDay, setSelectedEmiDay] = useState<string>('ALL');
  const [emiMonthLabel, setEmiMonthLabel] = useState<string>('Dec 26');
  const [addOpen, setAddOpen] = useState(false);
  const [dashCompanyFilter, setDashCompanyFilter] = useState<string>('ALL');
  const [dashTrendMode, setDashTrendMode] = useState<'monthly' | 'yearly'>('monthly');
  const [dashTrendKey, setDashTrendKey] = useState<string>('');

  function handleToggleLoanStatus(id: string) {
    updateLoans(
      loans.map((l) =>
        l.id === id
          ? { ...l, loanStatus: l.loanStatus === 'closed' ? 'active' : 'closed' }
          : l,
      ),
    );
  }

  function handleDeleteLoan(id: string) {
    if (!window.confirm('Delete this wrong entry from LoanDesk?')) return;
    updateLoans(loans.filter((l) => l.id !== id));
  }

  const [newLoan, setNewLoan] = useState({
    companyName: 'Passary Minerals Madhya Pvt Ltd',
    loanType: 'Secured Loan' as LoanCategory,
    product: 'BUSINESS LOAN',
    bankName: '',
    purpose: 'Business Working Capital',
    accountNo: '',
    sanctionedAmount: '',
    outstandingAmount: '',
    roi: '',
    emi: '',
    onlyInterest: '',
    emiDate: '5',
    mode: 'auto',
    ecsStatus: 'done',
    sanctionLetterLink: '',
  });

  function updateLoans(next: LoanRecord[]) {
    setLoans(next);
    saveLoansStore(next);
  }

  function handleToggleEcs(id: string) {
    const cycle = ['done', 'not done', 'SELF', 'NA'];
    const next = loans.map((l) => {
      if (l.id !== id) return l;
      const cur = l.ecsStatus.trim().toLowerCase();
      const idx = cycle.findIndex((c) => c.toLowerCase() === cur);
      const nextStatus = cycle[(idx + 1) % cycle.length];
      return { ...l, ecsStatus: nextStatus };
    });
    updateLoans(next);
  }

  function handleAddLoan(e: React.FormEvent) {
    e.preventDefault();
    if (!newLoan.bankName.trim()) return;
    const emiVal = Number(newLoan.emi) || 0;
    const onlyIntVal = Number(newLoan.onlyInterest) || 0;
    const record: LoanRecord = {
      id: `loan-${Date.now()}`,
      companyName: newLoan.companyName.trim(),
      loanType: newLoan.loanType,
      product: newLoan.product.trim().toUpperCase() || 'BUSINESS LOAN',
      bankName: newLoan.bankName.trim(),
      purpose: newLoan.purpose.trim() || 'NA',
      accountNo: newLoan.accountNo.trim() || 'NA',
      sanctionedAmount: Number(newLoan.sanctionedAmount) || 0,
      outstandingAmount: Number(newLoan.outstandingAmount) || 0,
      roi: Number(newLoan.roi) || 0,
      startDate: '',
      endDate: '',
      emi: emiVal,
      onlyInterest: onlyIntVal,
      principal: 0,
      interest: 0,
      emiCheck: emiVal > 0 ? 'OK' : '-',
      emiDate: newLoan.emiDate.trim() || 'NA',
      mode: newLoan.mode,
      ecsStatus: newLoan.ecsStatus,
      sanctionLetterLink: newLoan.sanctionLetterLink.trim(),
    };
    updateLoans([record, ...loans]);
    setAddOpen(false);
    setNewLoan((prev) => ({
      ...prev,
      bankName: '',
      accountNo: '',
      sanctionedAmount: '',
      outstandingAmount: '',
      roi: '',
      emi: '',
      onlyInterest: '',
      sanctionLetterLink: '',
    }));
  }

  const allTotals = useMemo(() => computeTotals(loans), [loans]);

  const companiesList = useMemo(() => {
    const map = new Map<string, LoanRecord[]>();
    for (const l of loans) {
      const list = map.get(l.companyName) ?? [];
      list.push(l);
      map.set(l.companyName, list);
    }
    return Array.from(map.entries())
      .map(([name, list]) => ({ name, list, totals: computeTotals(list) }))
      .sort((a, b) => b.totals.outstanding - a.totals.outstanding);
  }, [loans]);

  const banksList = useMemo(() => {
    const map = new Map<string, LoanRecord[]>();
    for (const l of loans) {
      const grp = normalizeBankGroup(l.bankName);
      const list = map.get(grp) ?? [];
      list.push(l);
      map.set(grp, list);
    }
    return Array.from(map.entries())
      .map(([name, list]) => ({ name, list, totals: computeTotals(list) }))
      .sort((a, b) => b.totals.outstanding - a.totals.outstanding);
  }, [loans]);

  const securedLoans = useMemo(() => loans.filter((l) => l.loanType === 'Secured Loan'), [loans]);
  const unsecuredLoans = useMemo(() => loans.filter((l) => l.loanType === 'Unsecured Loans'), [loans]);
  const ecsPendingLoans = useMemo(
    () => loans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'not done'),
    [loans],
  );

  // Determine tab-specific base list
  const tabBaseLoans = useMemo(() => {
    switch (activeTab) {
      case 'loan_secured_auto':
        return loans.filter(isAutoVehicleLoan);
      case 'loan_secured_term':
        return loans.filter(isTermEquipmentLoan);
      case 'loan_secured_cc':
        return loans.filter(isCashCreditLoan);
      case 'loan_unsecured_business':
        return loans.filter(isUnsecuredBusinessLoan);
      case 'loan_unsecured_eclgs':
        return loans.filter(isEclgsLoan);
      case 'loan_unsecured_channel':
        return loans.filter(isChannelFactoringLoan);
      default:
        return loans;
    }
  }, [activeTab, loans]);

  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tabBaseLoans.filter((l) => {
      if (companyFilter !== 'ALL' && l.companyName !== companyFilter) return false;
      if (typeFilter !== 'ALL' && l.loanType !== typeFilter) return false;
      if (!q) return true;
      return (
        l.companyName.toLowerCase().includes(q) ||
        l.bankName.toLowerCase().includes(q) ||
        l.product.toLowerCase().includes(q) ||
        l.purpose.toLowerCase().includes(q) ||
        l.accountNo.toLowerCase().includes(q)
      );
    });
  }, [tabBaseLoans, search, companyFilter, typeFilter]);

  // 1. DASHBOARD (Payment Dashboard Bento Layout with Loan Data)
  if (activeTab === 'loan_dashboard') {
    const dashScopedLoans =
      dashCompanyFilter === 'ALL'
        ? loans
        : loans.filter((l) => l.companyName === dashCompanyFilter);
    const dashTotals = computeTotals(dashScopedLoans);
    const allCompanyTotals = computeTotals(loans);
    const allPendingEcsCount = loans.filter(
      (l) => l.ecsStatus.trim().toLowerCase() === 'not done',
    ).length;
    const dashSecured = dashScopedLoans.filter((l) => l.loanType === 'Secured Loan');
    const dashUnsecured = dashScopedLoans.filter((l) => l.loanType === 'Unsecured Loans');
    const dashSecTotals = computeTotals(dashSecured);
    const dashUnsecTotals = computeTotals(dashUnsecured);
    const securedSharePct =
      dashTotals.outstanding > 0
        ? (dashSecTotals.outstanding / dashTotals.outstanding) * 100
        : 0;

    const dashEcsDone = dashScopedLoans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'done');
    const dashEcsPending = dashScopedLoans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'not done');
    const ecsActivePct =
      dashScopedLoans.length > 0 ? (dashEcsDone.length / dashScopedLoans.length) * 100 : 0;

    const companyTrendSeries = companiesList.map((c) => {
      const upper = c.name.toUpperCase();
      let shortName = c.name;
      if (upper.includes('REFRASYNTH')) shortName = 'Refrasynth';
      else if (upper.includes('MADHYA')) shortName = 'Madhya';
      else if (upper.includes('PURAB')) shortName = 'Purab';
      else if (upper.includes('PASSARY MINERALS PVT')) shortName = 'Passary';
      else if (upper.includes('ENGINEERS')) shortName = 'Pasmin Eng';
      else if (upper.includes('REALTY')) shortName = 'Pasmin Rlt';
      else if (upper.includes('REFRATECH')) shortName = 'Refratech';
      else {
        shortName = c.name
          .replace('Passary Minerals ', '')
          .replace(' India Pvt Ltd', '')
          .replace(' Pvt Ltd', '')
          .replace(' Application Serv.', '')
          .replace(' LLP', '')
          .slice(0, 10);
      }
      return {
        key: c.name,
        label: shortName,
        fullLabel: c.name,
        gross: c.totals.outstanding,
        received: c.totals.sanctioned,
      };
    });

    const yearlyTrendSeries = [
      {
        key: 'Secured',
        label: 'Secured',
        fullLabel: 'Secured Portfolio',
        gross: dashSecTotals.outstanding,
        received: dashSecTotals.sanctioned,
      },
      {
        key: 'Unsecured',
        label: 'Unsecured',
        fullLabel: 'Unsecured Portfolio',
        gross: dashUnsecTotals.outstanding,
        received: dashUnsecTotals.sanctioned,
      },
    ];

    const activeTrendSeries =
      dashTrendMode === 'monthly' ? companyTrendSeries : yearlyTrendSeries;

    return (
      <div className="animate-panel-in flex flex-col gap-3">
        {/* Top Company Group Slider Bar (matching Payment Dashboard) */}
        <div className="rounded-xl bg-[var(--panel)] border border-[var(--bd)] px-3 py-2 flex items-center gap-1.5 overflow-x-auto sheet-scroll">
          <button
            type="button"
            onClick={() => setDashCompanyFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-[11.5px] font-bold shrink-0 transition-colors cursor-pointer ${
              dashCompanyFilter === 'ALL'
                ? 'bg-[#290e68] text-white shadow-xs'
                : 'text-[var(--ink2)] hover:bg-[var(--surf)]'
            }`}
          >
            All Companies ({companiesList.length})
          </button>
          {companiesList.map((c) => {
            const isSel = dashCompanyFilter === c.name;
            const short = c.name
              .replace('Passary Minerals ', 'Passary ')
              .replace(' Pvt Ltd', '')
              .replace(' India Pvt Ltd', '')
              .replace(' Application Serv.', '');
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => setDashCompanyFilter(c.name)}
                className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[#290e68] text-white font-bold shadow-xs'
                    : 'text-[var(--ink2)] hover:bg-[var(--surf)]'
                }`}
              >
                <span>{short}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-num font-bold ${
                    isSel ? 'bg-[#f2c744] text-[#1d173d]' : 'bg-[#ede9fe] text-[#3b168f]'
                  }`}
                >
                  {formatINR(c.totals.outstanding)}
                </span>
              </button>
            );
          })}
        </div>

        {/* Middle Bento Row: 2x2 KPIs + 2 Semicircular Gauges */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left 2x2 KPI Grid */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-3">
            <PoKpiCard
              tone="sage"
              title="Total Sanctioned"
              value={formatINR(dashTotals.sanctioned)}
              sub="Credit Limit · Details ↗"
              onClick={() => onNavigateTab('loan_all')}
            />
            <PoKpiCard
              tone="blue"
              title="Outstanding (Dec-26)"
              value={formatINR(dashTotals.outstanding)}
              sub={`${((dashTotals.outstanding / Math.max(1, dashTotals.sanctioned)) * 100).toFixed(1)}% Utilized · Details ↗`}
              onClick={() => onNavigateTab('loan_all')}
            />
            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title="Monthly Outflow"
              value={formatINR(dashTotals.totalMonthlyOutflow)}
              sub="EMI + Only Int · Details ↗"
              onClick={() => onNavigateTab('loan_interest_principal')}
            />
            <PoKpiCard
              tone="honey"
              title="Active Facilities"
              value={String(dashTotals.count)}
              sub={`Avg ROI ${dashTotals.avgRoi.toFixed(2)}% · Details ↗`}
              onClick={() => onNavigateTab('loan_bank')}
            />
          </div>

          {/* Center Gauge: Secured vs Unsecured */}
          <div className="lg:col-span-4 flex">
            <div className="w-full">
              <LoanRateGaugeCard
                title="Secured Portfolio"
                pct={securedSharePct}
                centerLabel="Secured Share"
                arcColor="#361888"
                leftLabel="Secured"
                leftValue={formatINR(dashSecTotals.outstanding)}
                leftDot="#361888"
                leftPill={`${dashSecTotals.count} Loans`}
                leftPillClass="bg-[#ede9fe] text-[#361888]"
                rightLabel="Unsecured"
                rightValue={formatINR(dashUnsecTotals.outstanding)}
                rightDot="#10b981"
                rightPill={`${dashUnsecTotals.count} Loans`}
                rightPillClass="bg-[#ecfdf5] text-[#047857]"
                onOpen={() => onNavigateTab('loan_secured_auto')}
              />
            </div>
          </div>

          {/* Right Gauge: ECS Mandate Rate */}
          <div className="lg:col-span-4 flex">
            <div className="w-full">
              <LoanRateGaugeCard
                title="ECS Mandate Status"
                pct={ecsActivePct}
                centerLabel="Auto-Debit Active"
                arcColor="#f2c744"
                leftLabel="ECS Done"
                leftValue={`${dashEcsDone.length} Loans`}
                leftDot="#10b981"
                leftPill="Active"
                leftPillClass="bg-[#ecfdf5] text-[#047857]"
                rightLabel="Not Done"
                rightValue={`${dashEcsPending.length} Loans`}
                rightDot="#e11d48"
                rightPill={dashEcsPending.length > 0 ? 'Pending' : 'Clear'}
                rightPillClass={
                  dashEcsPending.length > 0
                    ? 'bg-[#fff1f2] text-[#e11d48]'
                    : 'bg-[#ecfdf5] text-[#047857]'
                }
                onOpen={() => onNavigateTab('loan_ecs_mandate')}
              />
            </div>
          </div>
        </div>

        {/* Bottom Row: Company Summary Table + Loan Exposure Trend */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          {/* Left: Company Summary Table (Party Group Summary Card Style) */}
          <section className="lg:col-span-7 rounded-[6px] bg-white border border-[#d4dce9] overflow-hidden flex flex-col min-w-0 shadow-xs">
            <div className="bg-[#fef3c7] border-b border-[#fde68a] px-4 py-2.5 flex items-center justify-between gap-2">
              <h3 className="text-[11.5px] font-extrabold uppercase tracking-[0.06em] text-[#78350f]">
                Passary Group — Company Loan Summary
              </h3>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[11px] font-bold text-[#92400e]">
                  {companiesList.length} Companies
                </span>
                <button
                  type="button"
                  onClick={() => onNavigateTab('loan_company')}
                  className="text-[11px] font-extrabold text-[#290e68] hover:underline cursor-pointer"
                >
                  Open Full Sheet →
                </button>
              </div>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#e2e8f0] text-[10.5px] font-bold uppercase tracking-[0.04em] text-[#64748b]">
                    <th className="py-2.5 pl-4 pr-3">Company</th>
                    <th className="py-2.5 px-2.5 text-center">Loans</th>
                    <th className="py-2.5 px-2.5 text-right">Sanctioned</th>
                    <th className="py-2.5 px-2.5 text-right">Outstanding</th>
                    <th className="py-2.5 px-2.5 text-right">Outflow/Mo</th>
                    <th className="py-2.5 px-2.5 text-right">Avg ROI</th>
                    <th className="py-2.5 pl-2.5 pr-4 text-center">ECS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2e8f0]/80 bg-white">
                  {companiesList.map((c) => {
                    const pendingEcs = c.list.filter(
                      (l) => l.ecsStatus.trim().toLowerCase() === 'not done',
                    ).length;
                    const isRowSel = dashCompanyFilter === c.name;
                    return (
                      <tr
                        key={c.name}
                        onClick={() =>
                          setDashCompanyFilter((prev) => (prev === c.name ? 'ALL' : c.name))
                        }
                        className={`cursor-pointer transition-colors ${
                          isRowSel ? 'bg-[#ede9fe]' : 'hover:bg-[#f8fafc]'
                        }`}
                      >
                        <td className="py-2.5 pl-4 pr-3 font-bold text-[#0f172a] whitespace-nowrap">
                          {c.name}
                        </td>
                        <td className="py-2.5 px-2.5 text-center font-num font-semibold text-[#334155]">
                          {c.totals.count}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-num text-[#475569] whitespace-nowrap">
                          {formatINR(c.totals.sanctioned)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-num font-bold text-[#290e68] whitespace-nowrap">
                          {formatINR(c.totals.outstanding)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[#e11d48] whitespace-nowrap">
                          {formatINR(c.totals.totalMonthlyOutflow)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right font-num font-semibold text-[#0f172a] whitespace-nowrap">
                          {c.totals.avgRoi.toFixed(2)}%
                        </td>
                        <td className="py-2.5 pl-2.5 pr-4 text-center whitespace-nowrap">
                          {pendingEcs > 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#fff1f2] text-[#e11d48] text-[10.5px] font-bold">
                              {pendingEcs} Due
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] text-[10.5px] font-bold">
                              OK
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#d4dce9] bg-[#f8fafc] text-[11.5px] font-extrabold text-[#0f172a]">
                    <td className="py-2.5 pl-4 pr-3 uppercase tracking-[0.03em]">
                      Total Across All Companies
                    </td>
                    <td className="py-2.5 px-2.5 text-center font-num">
                      {allCompanyTotals.count}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-num whitespace-nowrap">
                      {formatINR(allCompanyTotals.sanctioned)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-num text-[#290e68] whitespace-nowrap">
                      {formatINR(allCompanyTotals.outstanding)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-num text-[#e11d48] whitespace-nowrap">
                      {formatINR(allCompanyTotals.totalMonthlyOutflow)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-num whitespace-nowrap">
                      {allCompanyTotals.avgRoi.toFixed(2)}%
                    </td>
                    <td className="py-2.5 pl-2.5 pr-4 text-center whitespace-nowrap">
                      {allPendingEcsCount > 0 ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#fff1f2] text-[#e11d48] text-[10.5px] font-bold">
                          {allPendingEcsCount} Due
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-[#ecfdf5] text-[#047857] text-[10.5px] font-bold">
                          OK
                        </span>
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Right: Loan Portfolio Trend Chart */}
          <div className="lg:col-span-5 flex flex-col">
            <SalesCollectionTrendCard
              mode={dashTrendMode}
              onModeChange={setDashTrendMode}
              series={activeTrendSeries}
              selectedKey={dashTrendKey || activeTrendSeries[0]?.key || ''}
              onSelectKey={setDashTrendKey}
              hasPayTrack={true}
              hasGstDesk={false}
            />
          </div>
        </div>
      </div>
    );
  }

  // 2. COMPANY-WISE LOANS (Vendor Account Style: Company Card Boxes -> Individual Loan Card Boxes with Bank Logo & A/C No)
  if (activeTab === 'loan_company') {
    const activeCompObj = selectedCompany
      ? companiesList.find((c) => c.name === selectedCompany) ?? null
      : null;

    const activeLoanAccount =
      activeCompObj && selectedCompanyAccountId
        ? activeCompObj.list.find((l) => l.id === selectedCompanyAccountId) ?? null
        : null;

    // Level 3: Inside Selected Loan Account -> Account Ledger Sheet (Paisa Aaya vs Bank Ko Diya)
    if (activeCompObj && activeLoanAccount) {
      const baseEntries =
        ledgerMap[activeLoanAccount.id] ?? buildSeededLedgerEntries(activeLoanAccount);

      // Calculate running balance in chronological order
      let runningBal = 0;
      const entriesWithBalance = baseEntries.map((entry) => {
        runningBal = Number((runningBal + entry.creditAaya - entry.debitDiya).toFixed(2));
        return { ...entry, runningBalance: runningBal };
      });

      const totalPaisaAaya = baseEntries.reduce((s, e) => s + e.creditAaya, 0);
      const totalBankKoDiya = baseEntries.reduce((s, e) => s + e.debitDiya, 0);
      const closingBalance = Number((totalPaisaAaya - totalBankKoDiya).toFixed(2));
      const monthlyOutflow =
        activeLoanAccount.emi > 0 ? activeLoanAccount.emi : activeLoanAccount.onlyInterest;

      const qLedger = ledgerSearch.trim().toLowerCase();
      const filteredLedger = entriesWithBalance.filter((e) => {
        if (ledgerTypeFilter !== 'ALL' && e.entryType !== ledgerTypeFilter) return false;
        if (!qLedger) return true;
        return (
          e.particulars.toLowerCase().includes(qLedger) ||
          e.utrNo.toLowerCase().includes(qLedger) ||
          e.date.toLowerCase().includes(qLedger) ||
          e.entryType.toLowerCase().includes(qLedger)
        );
      });

      const handleAddLedgerEntry = (ev: React.FormEvent) => {
        ev.preventDefault();
        const amt = Number(newLedgerEntry.amount);
        if (!Number.isFinite(amt) || amt <= 0) return;
        const isCredit =
          newLedgerEntry.entryType === 'Disbursement' ||
          newLedgerEntry.entryType === 'Interest' ||
          newLedgerEntry.entryType === 'Charges';
        const nextEntry: LoanLedgerEntry = {
          id: `${activeLoanAccount.id}-${Date.now()}`,
          date: newLedgerEntry.date || new Date().toISOString().slice(0, 10),
          particulars:
            newLedgerEntry.particulars.trim() ||
            (isCredit
              ? `${newLedgerEntry.entryType} Received`
              : `${newLedgerEntry.entryType} Paid to ${activeLoanAccount.bankName}`),
          entryType: newLedgerEntry.entryType,
          utrNo: newLedgerEntry.utrNo.trim() || 'Bank / ECS',
          creditAaya: isCredit ? amt : 0,
          debitDiya: isCredit ? 0 : amt,
        };
        const updatedList = [...baseEntries, nextEntry];
        const nextMap = { ...ledgerMap, [activeLoanAccount.id]: updatedList };
        setLedgerMap(nextMap);
        saveLoanLedgerMap(nextMap);
        setNewLedgerEntry({
          date: new Date().toISOString().slice(0, 10),
          entryType: 'EMI Paid',
          particulars: '',
          utrNo: '',
          amount: '',
        });
        setLedgerAddOpen(false);
      };

      const handleDeleteLedgerEntry = (entryId: string) => {
        const updatedList = baseEntries.filter((e) => e.id !== entryId);
        const nextMap = { ...ledgerMap, [activeLoanAccount.id]: updatedList };
        setLedgerMap(nextMap);
        saveLoanLedgerMap(nextMap);
      };

      const handleResetLedger = () => {
        const nextMap = { ...ledgerMap };
        delete nextMap[activeLoanAccount.id];
        setLedgerMap(nextMap);
        saveLoanLedgerMap(nextMap);
      };

      const handleExportLedgerExcel = () => {
        const rows = entriesWithBalance.map((e, idx) => ({
          '#': idx + 1,
          Date: e.date,
          Particulars: e.particulars,
          Type: e.entryType,
          'Voucher / UTR': e.utrNo,
          'Paisa Aaya (Credit ₹)': e.creditAaya,
          'Bank Ko Diya (Debit ₹)': e.debitDiya,
          'Balance (₹)': e.runningBalance,
        }));
        exportLoansExcel(
          rows,
          `Ledger_${activeLoanAccount.bankName.replace(/\s+/g, '_')}_${activeLoanAccount.accountNo || activeLoanAccount.id}`,
        );
      };

      return (
        <div
          className="gst-section-scope animate-panel-in space-y-4"
          style={{ background: 'transparent', padding: 0 }}
        >
          {/* 4 KPI Cards for Selected Loan Account */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <PoKpiCard
              tone="sage"
              title="Paisa Aaya (Disbursed)"
              value={formatINR(totalPaisaAaya)}
              sub="Total loan / limit received"
            />
            <PoKpiCard
              tone="blue"
              title="Bank Ko Diya (Paid)"
              value={formatINR(totalBankKoDiya)}
              sub="Total repaid to bank"
            />
            <PoKpiCard
              tone="honey"
              title="Closing Balance"
              value={formatINR(closingBalance)}
              sub="Net balance payable"
            />
            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title={activeLoanAccount.emi > 0 ? 'Monthly EMI' : 'Monthly Interest'}
              value={monthlyOutflow > 0 ? formatINR(monthlyOutflow) : '—'}
              sub={`ROI ${activeLoanAccount.roi.toFixed(2)}%${(() => {
                const nextDue = formatUpcomingDueDate(activeLoanAccount.emiDate);
                return nextDue ? ` · Due ${nextDue}` : '';
              })()}`}
            />
          </div>

          {/* Account Ledger Sheet Card */}
          <div className="gstr1-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 border-b border-[var(--bd)]">
              <div className="flex items-center gap-3 min-w-0">
                <BankLogoBadge bankName={activeLoanAccount.bankName} />
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-extrabold text-[var(--ink)] truncate">
                    {activeLoanAccount.bankName} — A/C {activeLoanAccount.accountNo || 'NA'} Ledger
                  </h2>
                  <p className="text-[11.5px] font-semibold text-[var(--mut)] mt-0.5 truncate">
                    {activeCompObj.name} · {activeLoanAccount.product} ·{' '}
                    {activeLoanAccount.loanType === 'Secured Loan' ? 'Secured' : 'Unsecured'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <div className="gstr1-search-wrapper" style={{ width: '210px' }}>
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search ledger..."
                    className="gstr1-search-input"
                  />
                </div>
                <select
                  value={ledgerTypeFilter}
                  onChange={(e) =>
                    setLedgerTypeFilter(e.target.value as 'ALL' | LoanLedgerEntryType)
                  }
                  className="btn-gstr1"
                  style={{ paddingRight: '10px' }}
                >
                  <option value="ALL">All Entries</option>
                  <option value="Disbursement">Disbursement (Aaya)</option>
                  <option value="EMI Paid">EMI Paid (Diya)</option>
                  <option value="Prepayment">Prepayment (Diya)</option>
                  <option value="Interest">Interest</option>
                  <option value="Charges">Charges</option>
                </select>
                {ledgerMap[activeLoanAccount.id] && (
                  <button
                    type="button"
                    onClick={handleResetLedger}
                    className="btn-gstr1 btn-refresh"
                    title="Reset ledger to Excel opening values"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLedgerAddOpen(true)}
                  className="btn-gstr1 btn-lock"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Entry
                </button>
                <button
                  type="button"
                  onClick={handleExportLedgerExcel}
                  className="btn-gstr1 btn-import"
                >
                  <Download className="w-3.5 h-3.5" /> Export
                </button>
              </div>
            </div>

            <div className="overflow-x-auto sheet-scroll" style={{ maxHeight: '62vh' }}>
              <table className="gst-sheet-table" style={{ minWidth: '940px' }}>
                <thead>
                  <tr>
                    <th style={{ width: 52, textAlign: 'center' }}>#</th>
                    <th style={{ width: 115 }}>DATE</th>
                    <th>PARTICULARS / NARRATION</th>
                    <th style={{ width: 130, textAlign: 'center' }}>TYPE</th>
                    <th style={{ width: 150 }}>VOUCHER / UTR NO.</th>
                    <th style={{ width: 155, textAlign: 'right' }}>PAISA AAYA (₹)</th>
                    <th style={{ width: 155, textAlign: 'right' }}>BANK KO DIYA (₹)</th>
                    <th style={{ width: 155, textAlign: 'right' }}>BALANCE (₹)</th>
                    <th style={{ width: 70, textAlign: 'center' }}>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedger.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '28px' }}>
                        No ledger entries found for this account.
                      </td>
                    </tr>
                  ) : (
                    filteredLedger.map((entry, idx) => (
                      <tr key={entry.id}>
                        <td style={{ textAlign: 'center' }} className="font-num font-semibold">
                          {idx + 1}
                        </td>
                        <td className="font-num font-semibold whitespace-nowrap">{entry.date}</td>
                        <td className="font-semibold text-[#0f172a]">{entry.particulars}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold whitespace-nowrap ${
                              entry.creditAaya > 0
                                ? 'bg-[#ecfdf5] text-[#047857]'
                                : 'bg-[#fff1f2] text-[#e11d48]'
                            }`}
                          >
                            {entry.entryType}
                          </span>
                        </td>
                        <td className="font-num text-[11.5px] text-[var(--ink2)]">
                          {entry.utrNo || '—'}
                        </td>
                        <td
                          style={{ textAlign: 'right' }}
                          className="font-num font-bold text-[#047857] whitespace-nowrap"
                        >
                          {entry.creditAaya > 0 ? formatExactINR(entry.creditAaya) : '—'}
                        </td>
                        <td
                          style={{ textAlign: 'right' }}
                          className="font-num font-bold text-[#e11d48] whitespace-nowrap"
                        >
                          {entry.debitDiya > 0 ? formatExactINR(entry.debitDiya) : '—'}
                        </td>
                        <td
                          style={{ textAlign: 'right' }}
                          className="font-num font-extrabold text-[#290e68] whitespace-nowrap"
                        >
                          {formatExactINR(entry.runningBalance)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => handleDeleteLedgerEntry(entry.id)}
                            title="Delete entry"
                            className="p-1 rounded text-[#e11d48] hover:bg-[#fff1f2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Add Ledger Entry Modal */}
          {ledgerAddOpen && (
            <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-xl bg-white border border-[#d4dce9] shadow-xl overflow-hidden">
                <div className="bg-[#290e68] text-white px-5 py-3.5 flex items-center justify-between">
                  <div>
                    <h3 className="text-[14.5px] font-extrabold">Add Loan Ledger Entry</h3>
                    <p className="text-[11px] text-white/75">
                      {activeLoanAccount.bankName} · A/C {activeLoanAccount.accountNo || 'NA'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLedgerAddOpen(false)}
                    className="p-1 rounded hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleAddLedgerEntry} className="p-5 space-y-3.5 text-[12.5px]">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-[#475569] mb-1">
                        Date
                      </label>
                      <input
                        type="date"
                        required
                        value={newLedgerEntry.date}
                        onChange={(e) =>
                          setNewLedgerEntry((prev) => ({ ...prev, date: e.target.value }))
                        }
                        className="do-raw-input w-full rounded border border-[#cbd5e1] px-2.5 py-2 text-[12.5px]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#475569] mb-1">
                        Entry Type
                      </label>
                      <select
                        value={newLedgerEntry.entryType}
                        onChange={(e) =>
                          setNewLedgerEntry((prev) => ({
                            ...prev,
                            entryType: e.target.value as LoanLedgerEntryType,
                          }))
                        }
                        className="do-raw-input w-full rounded border border-[#cbd5e1] px-2.5 py-2 text-[12.5px]"
                      >
                        <option value="EMI Paid">EMI Paid (Bank Ko Diya)</option>
                        <option value="Prepayment">Prepayment (Bank Ko Diya)</option>
                        <option value="Disbursement">Disbursement (Paisa Aaya)</option>
                        <option value="Interest">Interest Charged</option>
                        <option value="Charges">Bank Charges</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#475569] mb-1">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="e.g. 24848"
                      value={newLedgerEntry.amount}
                      onChange={(e) =>
                        setNewLedgerEntry((prev) => ({ ...prev, amount: e.target.value }))
                      }
                      className="do-raw-input w-full rounded border border-[#cbd5e1] px-2.5 py-2 text-[12.5px] font-num font-bold"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#475569] mb-1">
                      Particulars / Narration
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Dec-26 Monthly EMI via ECS"
                      value={newLedgerEntry.particulars}
                      onChange={(e) =>
                        setNewLedgerEntry((prev) => ({ ...prev, particulars: e.target.value }))
                      }
                      className="do-raw-input w-full rounded border border-[#cbd5e1] px-2.5 py-2 text-[12.5px]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#475569] mb-1">
                      Voucher / UTR No.
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. HDFC-ECS-1207"
                      value={newLedgerEntry.utrNo}
                      onChange={(e) =>
                        setNewLedgerEntry((prev) => ({ ...prev, utrNo: e.target.value }))
                      }
                      className="do-raw-input w-full rounded border border-[#cbd5e1] px-2.5 py-2 text-[12.5px]"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLedgerAddOpen(false)}
                      className="do-raw-btn px-3.5 py-2 rounded border border-[#cbd5e1] text-[12px] font-bold text-[#475569] hover:bg-[#f1f5f9] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="do-raw-btn px-4 py-2 rounded bg-[#290e68] text-white text-[12px] font-bold hover:bg-[#3b168f] cursor-pointer"
                    >
                      Save Entry
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      );
    }

    // Level 2: Inside Selected Company -> Loan Card Boxes with Bank Logo + Loan A/C No.
    if (activeCompObj) {
      return (
        <div className="gst-section-scope animate-panel-in space-y-4" style={{ background: 'transparent', padding: 0 }}>
          {/* 4 KPI Cards for Selected Company */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <PoKpiCard
              tone="sage"
              title="Total Loans"
              value={String(activeCompObj.totals.count)}
              sub="Active company facilities"
            />
            <PoKpiCard
              tone="blue"
              title="Sanctioned Limit"
              value={formatINR(activeCompObj.totals.sanctioned)}
              sub="Total sanctioned credit"
            />
            <PoKpiCard
              tone="honey"
              title="Outstanding (Dec-26)"
              value={formatINR(activeCompObj.totals.outstanding)}
              sub="Current balance"
            />
            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title="Due / Month"
              value={formatINR(activeCompObj.totals.totalMonthlyOutflow)}
              sub="EMI + Only Interest"
            />
          </div>

          {/* Loan Card Boxes Grid inside Company */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeCompObj.list.map((l) => {
              const dueAmt = l.emi > 0 ? l.emi : l.onlyInterest;
              return (
                <article
                  key={l.id}
                  onClick={() =>
                    selectCompanyAccount({
                      id: l.id,
                      label: `${l.bankName} · A/C ${l.accountNo || 'NA'}`,
                    })
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      selectCompanyAccount({
                        id: l.id,
                        label: `${l.bankName} · A/C ${l.accountNo || 'NA'}`,
                      });
                    }
                  }}
                  className="step-card cursor-pointer text-left"
                  style={{ minHeight: 'auto', padding: '16px', borderRadius: '6px' }}
                >
                  {/* Bank Logo + Bank Name + Product */}
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <BankLogoBadge bankName={l.bankName} />
                      <div className="min-w-0">
                        <h3 className="text-[13.5px] font-extrabold text-[var(--ink)] leading-snug truncate" title={l.bankName}>
                          {l.bankName}
                        </h3>
                        <div className="text-[11px] font-semibold text-[var(--mut)] truncate">
                          {l.product} · ROI {l.roi.toFixed(2)}%
                        </div>
                      </div>
                    </div>
                    <EcsBadge status={l.ecsStatus} />
                  </div>

                  {/* Tags: Loan A/C No + Secured/Unsecured + Due Date */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#ede9fe] text-[#290e68] font-num text-[10.5px] font-bold">
                      A/C: {l.accountNo || 'NA'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10.5px] font-bold ${
                        l.loanType === 'Secured Loan'
                          ? 'bg-[#ecfdf5] text-[#047857]'
                          : 'bg-[#fff7ed] text-[#c2410c]'
                      }`}
                    >
                      {l.loanType === 'Secured Loan' ? 'Secured' : 'Unsecured'}
                    </span>
                    {(() => {
                      const nextDue = formatUpcomingDueDate(l.emiDate);
                      return nextDue ? (
                        <span className="px-2 py-0.5 rounded bg-[#fef3c7] border border-[#fde68a] text-[10.5px] font-num font-bold text-[#92400e]">
                          Due: {nextDue}
                        </span>
                      ) : null;
                    })()}
                  </div>

                  {/* Amounts */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--bd)] text-[11px]">
                    <div>
                      <div className="text-[var(--mut)] text-[10px]">Sanctioned</div>
                      <div className="font-num font-bold text-[var(--ink)]">
                        {l.sanctionedAmount > 0 ? formatINR(l.sanctionedAmount) : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--mut)] text-[10px]">Outstanding</div>
                      <div className="font-num font-extrabold text-[#290e68]">
                        {formatINR(l.outstandingAmount)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[var(--mut)] text-[10px]">
                        {l.emi > 0 ? 'Monthly EMI' : 'Only Int'}
                      </div>
                      <div className="font-num font-bold text-[#e11d48]">
                        {dueAmt > 0 ? formatINR(dueAmt) : '—'}
                      </div>
                    </div>
                  </div>

                  {/* Footer: Purpose + Sanction Letter Link + Open Ledger */}
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--bd)] text-[11px]">
                    <span className="text-[var(--mut)] truncate" title={l.purpose}>
                      {l.purpose || 'General Purpose'}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {l.sanctionLetterLink && l.sanctionLetterLink.startsWith('http') && (
                        <a
                          href={l.sanctionLetterLink}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 text-[#290e68] font-bold hover:underline shrink-0"
                        >
                          Sanction Doc <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-[#290e68] font-bold">
                        Ledger <StepArrowTrail />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      );
    }

    // Level 1: Company Card Boxes Grid (Vendor Account Style)
    return (
      <div className="gst-section-scope animate-panel-in space-y-4" style={{ background: 'transparent', padding: 0 }}>
        {/* Top 4 Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <PoKpiCard
            tone="sage"
            title="Total Companies"
            value={String(companiesList.length)}
            sub="Passary Group entities"
          />
          <PoKpiCard
            tone="blue"
            title="Total Loans"
            value={String(allTotals.count)}
            sub="Across all companies"
          />
          <PoKpiCard
            tone="honey"
            title="Total Sanctioned"
            value={formatINR(allTotals.sanctioned)}
            sub="Approved group limits"
          />
          <PoKpiCard
            tone="rose"
            valueTone="rose"
            title="Total Outstanding"
            value={formatINR(allTotals.outstanding)}
            sub="Balance as on Dec-26"
          />
        </div>

        {/* Company Card Boxes Grid (3 per row desktop, 1 mobile) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {companiesList.map((c) => {
            const secCount = c.list.filter((l) => l.loanType === 'Secured Loan').length;
            const unsecCount = c.list.length - secCount;
            const ecsDue = c.list.filter(
              (l) => l.ecsStatus.trim().toLowerCase() === 'not done',
            ).length;

            return (
              <article
                key={c.name}
                onClick={() => setSelectedCompany(c.name)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedCompany(c.name);
                  }
                }}
                style={{ minHeight: 'auto', padding: '16px' }}
                className="step-card rounded-[6px] border border-[var(--bd)] bg-[var(--panel)] cursor-pointer flex flex-col justify-between gap-3.5"
              >
                {/* Header */}
                <div className="min-w-0">
                  <h2 className="text-[14px] font-extrabold text-[var(--ink)] leading-snug truncate" title={c.name}>
                    {c.name}
                  </h2>
                  <p className="text-[11px] font-medium text-[var(--mut)] mt-0.5">
                    {c.totals.count} active {c.totals.count === 1 ? 'loan' : 'loans'} · Avg ROI {c.totals.avgRoi.toFixed(2)}%
                  </p>
                </div>

                {/* 3 Metric Pills (matching Vendor Account) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#ecfdf5] text-[#047857] border border-[#86efac]/50">
                    {secCount} Secured
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#ede9fe] text-[#5b21b6] border border-[#c4b5fd]/50">
                    {unsecCount} Unsecured
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                      ecsDue > 0
                        ? 'bg-[#fff1f2] text-[#e11d48] border-[#fda4af]/60'
                        : 'bg-[var(--in)] text-[var(--ink2)] border-[var(--bd)]'
                    }`}
                  >
                    {ecsDue > 0 ? `${ecsDue} ECS Due` : 'ECS OK'}
                  </span>
                </div>

                {/* Key Totals */}
                <div className="space-y-1 text-[11.5px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mut)]">Sanctioned</span>
                    <span className="font-num font-bold text-[var(--ink)]">
                      {formatINR(c.totals.sanctioned)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mut)]">Outstanding (Dec-26)</span>
                    <span className="font-num font-extrabold text-[#290e68]">
                      {formatINR(c.totals.outstanding)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--mut)]">Monthly Outflow</span>
                    <span className="font-num font-bold text-[#e11d48]">
                      {formatINR(c.totals.totalMonthlyOutflow)}/mo
                    </span>
                  </div>
                </div>

                {/* Footer with GST Workflow Chevron Trail */}
                <div className="step-card-footer step-card-footer-arrow" style={{ paddingTop: '10px', marginTop: '2px' }}>
                  <span className="step-workplace-link text-[11.5px]">Open Loans</span>
                  <StepArrowTrail />
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. BANK / NBFC-WISE LOANS
  if (activeTab === 'loan_bank') {
    const activeBankObj = selectedBank
      ? banksList.find((b) => b.name === selectedBank) ?? null
      : null;

    // Dedicated Sheet View when a Bank card is clicked (matching GST Workflow card -> sheet flow)
    if (activeBankObj) {
      return (
        <div
          className="gst-section-scope animate-panel-in space-y-4"
          style={{
            background: 'transparent',
            padding: 0,
            color: '#10204A',
            fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
          }}
        >
          {/* 4 KPI Cards for Selected Bank */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <PoKpiCard
              tone="sage"
              title="Total Loans"
              value={String(activeBankObj.totals.count)}
              sub="Active facilities with bank"
            />
            <PoKpiCard
              tone="blue"
              title="Sanctioned Limit"
              value={formatINR(activeBankObj.totals.sanctioned)}
              sub="Approved credit limit"
            />
            <PoKpiCard
              tone="honey"
              title="Outstanding (Dec-26)"
              value={formatINR(activeBankObj.totals.outstanding)}
              sub="Current balance"
            />
            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title="Due / Month"
              value={formatINR(activeBankObj.totals.totalMonthlyOutflow)}
              sub="EMI + Only Interest"
            />
          </div>

          {/* Bank Loan Details Sheet Card (exact GSTR-1 Sheet Template) */}
          <div className="card gstr1-card">
            <div className="gstr1-header">
              <div className="gstr1-title-box">
                <BankLogoBadge bankName={activeBankObj.name} />
                <div>
                  <h2 className="gstr1-title">{activeBankObj.name} — Loan Register</h2>
                </div>
              </div>

              <div className="gstr1-btn-group">
                <button
                  type="button"
                  onClick={() =>
                    exportLoansExcel(
                      mapLoansForExport(activeBankObj.list),
                      `LoanDesk_${activeBankObj.name.replace(/\s+/g, '_')}`,
                    )
                  }
                  className="btn-gstr1 btn-import"
                >
                  <Download className="w-3.5 h-3.5" /> Export
                </button>
              </div>
            </div>

            <LoanTable
              loans={activeBankObj.list}
              onToggleEcs={handleToggleEcs}
              onToggleLoanStatus={handleToggleLoanStatus}
              onDeleteLoan={handleDeleteLoan}
            />
          </div>
        </div>
      );
    }

    return (
      <div
        className="gst-section-scope animate-panel-in space-y-5"
        style={{
          background: 'transparent',
          padding: 0,
          color: '#10204A',
          fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
        }}
      >
        {/* Top 4 Summary Cards matching PoKpiCard pastel heading strip style */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <PoKpiCard
            tone="sage"
            title="Total Banks / NBFCs"
            value={String(banksList.length)}
            sub="Active lending partners"
          />
          <PoKpiCard
            tone="blue"
            title="Total Loans"
            value={String(allTotals.count)}
            sub="Across all banks & NBFCs"
          />
          <PoKpiCard
            tone="honey"
            title="Total Sanctioned"
            value={formatINR(allTotals.sanctioned)}
            sub="Approved credit limits"
          />
          <PoKpiCard
            tone="rose"
            valueTone="rose"
            title="Total Outstanding"
            value={formatINR(allTotals.outstanding)}
            sub="Balance as on Dec-26"
          />
        </div>

        {/* Bank / NBFC Cards Grid (GST Workflow step-card animation + 6-chevron trail) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {banksList.map((b) => {
            const theme = getBankCardTheme(b.name);
            const bankCode = b.name
              .replace(/[^A-Za-z]/g, '')
              .slice(0, 4)
              .toUpperCase()
              .padEnd(4, 'X');
            return (
              <div
                key={b.name}
                onClick={() => setSelectedBank(b.name)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedBank(b.name);
                  }
                }}
                style={{ minHeight: 'auto', padding: '14px' }}
                className="step-card rounded-xl bg-white cursor-pointer flex flex-col justify-between gap-3.5 select-none border border-[var(--bd)] shadow-xs"
              >
                {/* Inner Full-Color ATM Card */}
                <div
                  className="relative overflow-hidden rounded-lg p-4 text-white flex flex-col justify-between gap-3 border border-white/15"
                  style={{ background: theme.bg }}
                >
                  {/* Row 1: Logo + Bank Name + Loan Count & Contactless */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BankLogoBadge bankName={b.name} />
                      <div className="min-w-0 leading-tight">
                        <div className="text-[13.5px] font-extrabold tracking-wide text-white truncate" title={b.name}>
                          {b.name}
                        </div>
                        <div className="text-[9px] font-semibold uppercase tracking-[0.14em] text-white/80 mt-0.5">
                          AVG ROI {b.totals.avgRoi.toFixed(2)}%
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10.5px] font-bold text-white/90 font-num">
                        {b.totals.count} {b.totals.count === 1 ? 'Loan' : 'Loans'}
                      </span>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4 text-white/85" aria-hidden="true">
                        <path d="M8.5 16.5a5 5 0 0 1 0-9" />
                        <path d="M12 19a8.5 8.5 0 0 1 0-14" />
                        <path d="M15.5 21a12 12 0 0 1 0-18" />
                      </svg>
                    </div>
                  </div>

                  {/* Row 2: Gold EMV Chip + Masked Card Digits */}
                  <div className="flex items-center justify-between gap-3">
                    <svg viewBox="0 0 42 30" className="w-9 h-6 shrink-0 rounded-[5px]" aria-hidden="true">
                      <rect width="42" height="30" rx="5" fill="#EAB308" />
                      <line x1="14" y1="0" x2="14" y2="30" stroke="#92400E" strokeWidth="1" />
                      <line x1="28" y1="0" x2="28" y2="30" stroke="#92400E" strokeWidth="1" />
                      <line x1="0" y1="10" x2="14" y2="10" stroke="#92400E" strokeWidth="1" />
                      <line x1="0" y1="20" x2="14" y2="20" stroke="#92400E" strokeWidth="1" />
                      <line x1="28" y1="10" x2="42" y2="10" stroke="#92400E" strokeWidth="1" />
                      <line x1="28" y1="20" x2="42" y2="20" stroke="#92400E" strokeWidth="1" />
                    </svg>
                    <div className="text-[11px] font-num tracking-[0.2em] text-white/85">
                      •••• &nbsp;•••• &nbsp;•••• &nbsp;{bankCode}
                    </div>
                  </div>

                  {/* Row 3: Outstanding Balance */}
                  <div>
                    <div className="text-[11px] font-medium text-white/85">
                      Outstanding Balance
                    </div>
                    <div className="text-[22px] font-extrabold font-num text-white leading-tight mt-0.5">
                      {formatINR(b.totals.outstanding)}
                    </div>
                    <div className="text-[11px] font-num text-white/80 mt-0.5">
                      {formatKpiINR(b.totals.outstanding)}
                    </div>
                  </div>

                  {/* Row 4: Sanctioned + Dual Circle Badge */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15">
                    <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/90 font-num">
                      SANCTIONED: {formatINR(b.totals.sanctioned)}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center">
                        <span className="w-3.5 h-3.5 rounded-full bg-[#EB001B] inline-block" />
                        <span className="w-3.5 h-3.5 rounded-full bg-[#F79E1B] -ml-1.5 inline-block opacity-90" />
                      </span>
                      <span className="text-[9.5px] font-bold uppercase tracking-wider text-white/90">
                        LOAN A/C
                      </span>
                    </div>
                  </div>
                </div>

                {/* Outer White Footer with GST Workflow 6-Chevron Animated Trail */}
                <div className="step-card-footer step-card-footer-arrow" style={{ borderTop: 'none', paddingTop: 0, marginTop: 0 }}>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">Due / Month</div>
                    <div className="text-[13.5px] font-extrabold font-num text-[#e11d48]">
                      {formatINR(b.totals.totalMonthlyOutflow)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="step-workplace-link text-[11.5px]">Open Loans</span>
                    <StepArrowTrail />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. EMI CALENDAR (Payment Receivable Style: Company-wise Due Date EMI Schedule with Bank Logos)
  if (activeTab === 'loan_emi_calendar') {
    const parseDaySort = (raw: string): number => {
      const t = raw.trim();
      if (/^\d+$/.test(t)) return Number(t);
      if (t.includes('15-20')) return 15;
      return 99;
    };

    const availableDays = Array.from(
      new Set(
        loans
          .map((l) => l.emiDate.trim())
          .filter((d) => d !== '' && d.toUpperCase() !== 'NA'),
      ),
    ).sort((a, b) => parseDaySort(a) - parseDaySort(b));

    const activeCompFilter = selectedCompany ?? 'ALL';

    const emiScopedLoans = loans.filter((l) => {
      if (activeCompFilter !== 'ALL' && l.companyName !== activeCompFilter) return false;
      const d = l.emiDate.trim();
      if (selectedEmiDay === 'ALL') return true;
      if (selectedEmiDay === 'FLEX') return d === '' || d.toUpperCase() === 'NA';
      return d === selectedEmiDay;
    });

    const emiTotals = computeTotals(emiScopedLoans);

    const groupedByCompany = companiesList
      .filter((c) => activeCompFilter === 'ALL' || c.name === activeCompFilter)
      .map((c) => {
        const rows = c.list
          .filter((l) => {
            const d = l.emiDate.trim();
            if (selectedEmiDay === 'ALL') return true;
            if (selectedEmiDay === 'FLEX') return d === '' || d.toUpperCase() === 'NA';
            return d === selectedEmiDay;
          })
          .sort((a, b) => parseDaySort(a.emiDate) - parseDaySort(b.emiDate));
        return {
          companyName: c.name,
          rows,
          totals: computeTotals(rows),
        };
      })
      .filter((g) => g.rows.length > 0);

    return (
      <div className="animate-panel-in flex flex-col gap-3.5">
        {/* Top Company Slider Bar (matching Payment Receivable) */}
        <div className="rounded-xl bg-[var(--panel)] border border-[var(--bd)] px-3 py-2 flex items-center gap-1.5 overflow-x-auto sheet-scroll">
          <button
            type="button"
            onClick={() => setSelectedCompany('ALL')}
            className={`px-3 py-1.5 rounded-lg text-[11.5px] font-bold shrink-0 transition-colors cursor-pointer ${
              activeCompFilter === 'ALL'
                ? 'bg-[#290e68] text-white shadow-xs'
                : 'text-[var(--ink2)] hover:bg-[var(--surf)]'
            }`}
          >
            All Companies ({companiesList.length})
          </button>
          {companiesList.map((c) => {
            const isSel = activeCompFilter === c.name;
            const short = c.name
              .replace('Passary Minerals ', 'Passary ')
              .replace(' Pvt Ltd', '')
              .replace(' India Pvt Ltd', '')
              .replace(' Application Serv.', '');
            return (
              <button
                key={c.name}
                type="button"
                onClick={() => setSelectedCompany(c.name)}
                className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[#290e68] text-white font-bold shadow-xs'
                    : 'text-[var(--ink2)] hover:bg-[var(--surf)]'
                }`}
              >
                <span>{short}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-num font-bold ${
                    isSel ? 'bg-[#f2c744] text-[#1d173d]' : 'bg-[#ede9fe] text-[#3b168f]'
                  }`}
                >
                  {formatINR(c.totals.totalMonthlyOutflow)}/mo
                </span>
              </button>
            );
          })}
        </div>

        {/* Due Date Month & Day Filter Strip */}
        <div className="rounded-xl bg-[var(--panel)] border border-[var(--bd)] px-3 py-2 flex items-center gap-1.5 overflow-x-auto sheet-scroll">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)] px-1 shrink-0 flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-[#290e68]" />
            <span>Due</span>
            <select
              value={emiMonthLabel}
              onChange={(e) => setEmiMonthLabel(e.target.value)}
              aria-label="EMI calendar month"
              className="h-6 px-1.5 rounded bg-[#ede9fe] text-[#290e68] font-extrabold text-[11px] uppercase cursor-pointer focus:outline-none"
            >
              {[
                'Apr 26',
                'May 26',
                'Jun 26',
                'Jul 26',
                'Aug 26',
                'Sep 26',
                'Oct 26',
                'Nov 26',
                'Dec 26',
                'Jan 27',
                'Feb 27',
                'Mar 27',
              ].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <span>:</span>
          </span>
          <button
            type="button"
            onClick={() => setSelectedEmiDay('ALL')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold shrink-0 cursor-pointer ${
              selectedEmiDay === 'ALL'
                ? 'bg-[#290e68] text-white'
                : 'bg-[var(--surf)] text-[var(--ink2)] hover:bg-[var(--hov)]'
            }`}
          >
            All Dates
          </button>
          {availableDays.map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedEmiDay(day)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-num font-bold shrink-0 cursor-pointer ${
                selectedEmiDay === day
                  ? 'bg-[#290e68] text-white'
                  : 'bg-[var(--surf)] text-[var(--ink2)] hover:bg-[var(--hov)]'
              }`}
            >
              {day} {emiMonthLabel}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSelectedEmiDay('FLEX')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold shrink-0 cursor-pointer ${
              selectedEmiDay === 'FLEX'
                ? 'bg-[#290e68] text-white'
                : 'bg-[var(--surf)] text-[var(--ink2)] hover:bg-[var(--hov)]'
            }`}
          >
            CC / Flexible
          </button>
        </div>

        {/* Top Summary Row: Bank Card Summary + 4 PoKpiCards (matching Payment Receivable) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          <div className="lg:col-span-4 rounded-xl bg-gradient-to-br from-[#290e68] to-[#16053a] text-white p-4 flex flex-col justify-between gap-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#f2c744]">
                EMI Schedule Summary
              </div>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10.5px] font-bold">
                {emiTotals.count} Facilities
              </span>
            </div>
            <div>
              <div className="text-[10.5px] uppercase tracking-wider text-white/70 font-semibold">
                Total Monthly Outflow (EMI + Int)
              </div>
              <div className="text-[26px] font-extrabold font-num leading-tight mt-0.5">
                {formatINR(emiTotals.totalMonthlyOutflow)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/15 text-[11.5px]">
              <div>
                <div className="text-white/70 text-[10px]">Principal / Mo</div>
                <div className="font-num font-bold text-[#86efac]">{formatINR(emiTotals.principal)}</div>
              </div>
              <div className="text-right">
                <div className="text-white/70 text-[10px]">Interest + Only Int</div>
                <div className="font-num font-bold text-[#fde047]">{formatINR(emiTotals.totalInterestBurden)}</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <PoKpiCard
              tone="sage"
              title="Monthly EMI"
              value={formatINR(emiTotals.emi)}
              sub="Scheduled EMI total"
            />
            <PoKpiCard
              tone="blue"
              title="Principal"
              value={formatINR(emiTotals.principal)}
              sub="Loan balance reduction"
            />
            <PoKpiCard
              tone="honey"
              title="EMI Interest"
              value={formatINR(emiTotals.interest)}
              sub="Interest inside EMI"
            />
            <PoKpiCard
              tone="rose"
              valueTone="rose"
              title="Only Interest"
              value={formatINR(emiTotals.onlyInterest)}
              sub="CC / Channel / ECLGS"
            />
          </div>
        </div>

        {/* Company-wise Due Date EMI Sections (matching Payment Receivable PartyGroupSection) */}
        {groupedByCompany.length === 0 ? (
          <div className="rounded-xl bg-[var(--panel)] border border-[var(--bd)] py-12 text-center text-[13px] text-[var(--mut)]">
            No EMI entries match this Company and Due Date filter.
          </div>
        ) : (
          groupedByCompany.map((grp) => (
            <section
              key={grp.companyName}
              aria-label={`${grp.companyName} EMI schedule`}
              className="bg-[var(--panel)] border border-[var(--bd)] rounded-[6px] p-4 flex flex-col gap-3 shadow-xs"
            >
              {/* Company Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--bd)]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[#290e68] text-white text-[11px] font-bold">
                    {grp.rows.length} {grp.rows.length === 1 ? 'Loan' : 'Loans'}
                  </span>
                  <h3 className="text-[15px] font-extrabold text-[var(--ink)]">
                    {grp.companyName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="px-3 py-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-right">
                    <div className="text-[9.5px] font-semibold text-[var(--mut)] uppercase">Principal</div>
                    <div className="text-[12px] font-bold font-num text-[#047857]">
                      {formatExactINR(grp.totals.principal)}
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] text-right">
                    <div className="text-[9.5px] font-semibold text-[var(--mut)] uppercase">Interest</div>
                    <div className="text-[12px] font-bold font-num text-[#b45309]">
                      {formatExactINR(grp.totals.totalInterestBurden)}
                    </div>
                  </div>
                  <div className="px-3 py-1 rounded-[4px] bg-[#fff1f2] border border-rose-200 text-right">
                    <div className="text-[9.5px] font-bold text-[#e11d48] uppercase">Total Monthly Due</div>
                    <div className="text-[12.5px] font-extrabold font-num text-[#e11d48]">
                      {formatExactINR(grp.totals.totalMonthlyOutflow)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Due-Date Sorted EMI Table with Bank Logo, A/C No, Date, Amount, Principal, Interest */}
              <div className="overflow-x-auto sheet-scroll">
                <table className="w-full min-w-[920px] border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-[var(--bd)] text-[10.5px] font-bold uppercase tracking-wider text-[var(--mut)]">
                      <th className="py-2 pr-3">Bank / NBFC</th>
                      <th className="py-2 px-2">Loan A/C No.</th>
                      <th className="py-2 px-2 text-center">Due Date</th>
                      <th className="py-2 px-2 text-right">EMI / Due Amt</th>
                      <th className="py-2 px-2 text-right">Principal</th>
                      <th className="py-2 px-2 text-right">Interest</th>
                      <th className="py-2 px-2 text-center">Mode</th>
                      <th className="py-2 pl-2 text-center">ECS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bd)]">
                    {grp.rows.map((l) => {
                      const dueAmt = l.emi > 0 ? l.emi : l.onlyInterest;
                      const intAmt = l.interest > 0 ? l.interest : l.onlyInterest;
                      const hasDay = l.emiDate && l.emiDate.toUpperCase() !== 'NA';
                      return (
                        <tr key={l.id} className="hover:bg-[#f8f7fc] transition-colors">
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="scale-75 origin-left -mr-2 shrink-0">
                                <BankLogoBadge bankName={l.bankName} />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-[var(--ink)] truncate max-w-[220px]" title={l.bankName}>
                                  {l.bankName}
                                </div>
                                <div className="text-[10.5px] text-[var(--mut)]">
                                  {l.product} · ROI {l.roi.toFixed(2)}%
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 font-num font-semibold text-[var(--ink2)] whitespace-nowrap">
                            {l.accountNo || '—'}
                          </td>
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            {hasDay ? (
                              <span className="font-num text-[12px] font-semibold text-[var(--ink2)]">
                                {l.emiDate} {emiMonthLabel}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[var(--mut)] font-medium">Flexible / CC</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right font-num font-extrabold text-[#290e68] whitespace-nowrap">
                            {dueAmt > 0 ? formatExactINR(dueAmt) : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-num font-bold text-[#047857] whitespace-nowrap">
                            {l.principal > 0 ? formatExactINR(l.principal) : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-right font-num font-bold text-[#e11d48] whitespace-nowrap">
                            {intAmt > 0 ? formatExactINR(intAmt) : '—'}
                          </td>
                          <td className="py-2.5 px-2 text-center uppercase text-[10.5px] font-bold text-[var(--mut)] whitespace-nowrap">
                            {l.mode || '—'}
                          </td>
                          <td className="py-2.5 pl-2 text-center whitespace-nowrap">
                            <EcsBadge status={l.ecsStatus} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))
        )}
      </div>
    );
  }

  // 5. INTEREST & PRINCIPAL
  if (activeTab === 'loan_interest_principal') {
    const sortedByRoi = [...loans].sort((a, b) => b.roi - a.roi);
    return (
      <section className="gst-section-scope animate-panel-in" style={{ background: 'transparent', padding: 0 }}>
        <div className="po-kpi-grid po-kpi-grid-5">
          <PoKpiCard tone="sage" title="Monthly EMI" value={formatKpiINR(allTotals.emi)} sub="Principal + Interest EMI" />
          <PoKpiCard tone="blue" title="Monthly Principal" value={formatKpiINR(allTotals.principal)} sub="Monthly loan reduction" />
          <PoKpiCard tone="honey" title="EMI Interest" value={formatKpiINR(allTotals.interest)} sub="Interest inside EMI" />
          <PoKpiCard tone="rose" title="Only Interest Loans" value={formatKpiINR(allTotals.onlyInterest)} sub="CC / Channel / ECLGS" />
          <PoKpiCard tone="sage" title="Total Interest Cost" value={formatKpiINR(allTotals.totalInterestBurden)} sub={`Weighted ROI ${allTotals.avgRoi.toFixed(2)}%`} />
        </div>

        <div className="card gstr1-card">
          <div className="gstr1-header">
            <div className="gstr1-title-box">
              <div className="gstr1-icon-badge">
                <Landmark className="w-5 h-5" />
              </div>
              <div>
                <h2 className="gstr1-title">Interest &amp; Principal Register</h2>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>
                  Showing {sortedByRoi.length} loans · Sorted highest ROI first (Weighted {allTotals.avgRoi.toFixed(2)}%)
                </div>
              </div>
            </div>

            <div className="gstr1-btn-group">
              <button
                type="button"
                className="btn-gstr1 btn-import"
                onClick={() =>
                  exportLoansExcel(mapLoansForExport(sortedByRoi), 'LoanDesk_Interest_Principal', 'Interest Principal')
                }
              >
                <Download className="w-3.5 h-3.5" /> Export
              </button>
            </div>
          </div>
          <LoanTable
            loans={sortedByRoi}
            onToggleEcs={handleToggleEcs}
            onToggleLoanStatus={handleToggleLoanStatus}
            onDeleteLoan={handleDeleteLoan}
          />
        </div>
      </section>
    );
  }

  // 6. ECS / MANDATE STATUS
  if (activeTab === 'loan_ecs_mandate') {
    const ecsFiltered = loans.filter((l) => {
      const s = l.ecsStatus.trim().toLowerCase();
      if (ecsFilter === 'ALL') return true;
      if (ecsFilter === 'done') return s === 'done';
      if (ecsFilter === 'not done') return s === 'not done';
      if (ecsFilter === 'SELF') return s === 'self';
      return s === '' || s === 'na';
    });

    const doneCount = loans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'done').length;
    const notDoneCount = loans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'not done').length;
    const selfCount = loans.filter((l) => l.ecsStatus.trim().toLowerCase() === 'self').length;
    const naCount = loans.length - doneCount - notDoneCount - selfCount;

    return (
      <div className="gst-section-scope animate-panel-in space-y-4" style={{ background: 'transparent', padding: 0 }}>
        <div className="po-kpi-grid po-kpi-grid-4">
          <PoKpiCard tone="sage" valueTone="sage" title="ECS Done" value={String(doneCount)} sub="Auto-debit mandate active" />
          <PoKpiCard tone="blue" title="NA / Blank" value={String(naCount)} sub="CC / unscheduled loans" />
          <PoKpiCard tone="honey" title="Self / Manual" value={String(selfCount)} sub="Manual payment mode" />
          <PoKpiCard tone="rose" valueTone="rose" title="ECS Not Done" value={String(notDoneCount)} sub="Mandate action required" />
        </div>

        <div className="rounded-[6px] bg-[var(--panel)] border border-[var(--bd)] overflow-hidden shadow-xs">
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'ALL', label: `All (${loans.length})` },
                  { id: 'done', label: `Done (${doneCount})` },
                  { id: 'not done', label: `Not Done (${notDoneCount})` },
                  { id: 'SELF', label: `SELF (${selfCount})` },
                  { id: 'NA', label: `NA / Blank (${naCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEcsFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-[4px] text-[11.5px] font-bold cursor-pointer transition-colors ${
                    ecsFilter === tab.id
                      ? 'bg-[#290e68] text-white'
                      : 'bg-[var(--surf)] text-[var(--ink2)] hover:bg-[var(--hov)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] text-[var(--mut)] font-semibold">
              Tip: Click any ECS badge in the table to toggle status.
            </span>
          </div>
          <LoanTable loans={ecsFiltered} onToggleEcs={handleToggleEcs} />
        </div>
      </div>
    );
  }

  // 7. REPORTS
  if (activeTab === 'loan_reports') {
    const highRoiLoans = loans.filter((l) => l.roi >= 12);
    const reports = [
      {
        title: 'All Loans Master Register',
        desc: `Complete ${loans.length} loan accounts with Sanctioned, Outstanding Dec-26, EMI, ROI, ECS & Drive links.`,
        count: `${loans.length} rows`,
        onDownload: () => exportLoansExcel(mapLoansForExport(loans), 'LoanDesk_All_Loans_Master', 'All Loans'),
      },
      {
        title: 'Company-wise Loan Summary',
        desc: 'Consolidated exposure, monthly EMI, only-interest outflow, and weighted ROI across 7 group companies.',
        count: `${companiesList.length} companies`,
        onDownload: () =>
          exportLoansExcel(
            companiesList.map((c) => ({
              Company: c.name,
              'Loan Count': c.totals.count,
              'Sanctioned (₹)': c.totals.sanctioned,
              'Outstanding Dec-26 (₹)': c.totals.outstanding,
              'Monthly EMI (₹)': c.totals.emi,
              'Only Interest (₹)': c.totals.onlyInterest,
              'Total Monthly Outflow (₹)': c.totals.totalMonthlyOutflow,
              'Avg ROI (%)': Number(c.totals.avgRoi.toFixed(2)),
            })),
            'LoanDesk_Company_Summary',
            'Company Summary',
          ),
      },
      {
        title: 'Bank / NBFC Exposure Report',
        desc: 'Lender-wise sanctioned vs outstanding exposure and monthly debt service obligation.',
        count: `${banksList.length} lenders`,
        onDownload: () =>
          exportLoansExcel(
            banksList.map((b) => ({
              'Bank / NBFC': b.name,
              'Loan Count': b.totals.count,
              'Sanctioned (₹)': b.totals.sanctioned,
              'Outstanding Dec-26 (₹)': b.totals.outstanding,
              'Monthly EMI (₹)': b.totals.emi,
              'Only Interest (₹)': b.totals.onlyInterest,
              'Avg ROI (%)': Number(b.totals.avgRoi.toFixed(2)),
            })),
            'LoanDesk_Bank_Exposure',
            'Bank Exposure',
          ),
      },
      {
        title: 'High-ROI Loans (>= 12%)',
        desc: 'High-interest unsecured & channel funding facilities prioritized for prepayment or refinancing.',
        count: `${highRoiLoans.length} loans`,
        onDownload: () =>
          exportLoansExcel(
            mapLoansForExport([...highRoiLoans].sort((a, b) => b.roi - a.roi)),
            'LoanDesk_High_ROI_Loans',
            'High ROI',
          ),
      },
      {
        title: 'ECS / Mandate Action Report',
        desc: 'All loans where ECS status is Not Done so mandates can be submitted on time.',
        count: `${ecsPendingLoans.length} pending`,
        onDownload: () =>
          exportLoansExcel(mapLoansForExport(ecsPendingLoans), 'LoanDesk_ECS_Pending', 'ECS Pending'),
      },
      {
        title: 'Secured vs Unsecured Split',
        desc: 'Comparison of Secured (Auto, Term, CC) vs Unsecured (Business, ECLGS, Channel) portfolios.',
        count: '2 categories',
        onDownload: () => {
          const s = computeTotals(securedLoans);
          const u = computeTotals(unsecuredLoans);
          exportLoansExcel(
            [
              {
                Category: 'Secured Loan',
                Count: s.count,
                'Sanctioned (₹)': s.sanctioned,
                'Outstanding (₹)': s.outstanding,
                'Monthly EMI (₹)': s.emi,
                'Only Interest (₹)': s.onlyInterest,
                'Avg ROI (%)': Number(s.avgRoi.toFixed(2)),
              },
              {
                Category: 'Unsecured Loans',
                Count: u.count,
                'Sanctioned (₹)': u.sanctioned,
                'Outstanding (₹)': u.outstanding,
                'Monthly EMI (₹)': u.emi,
                'Only Interest (₹)': u.onlyInterest,
                'Avg ROI (%)': Number(u.avgRoi.toFixed(2)),
              },
            ],
            'LoanDesk_Secured_vs_Unsecured',
            'Split',
          );
        },
      },
    ];

    return (
      <div className="animate-panel-in space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {reports.map((r) => (
            <div
              key={r.title}
              className="rounded-[10px] bg-[var(--panel)] border border-[var(--bd)] p-4 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[14px] font-extrabold text-[var(--ink)]">{r.title}</h3>
                  <span className="px-2 py-0.5 rounded-full bg-[#ede9fe] text-[#3b168f] text-[10.5px] font-bold shrink-0">
                    {r.count}
                  </span>
                </div>
                <p className="text-[12px] text-[var(--mut)] leading-relaxed">{r.desc}</p>
              </div>
              <button
                type="button"
                onClick={r.onDownload}
                className="w-full py-2 rounded-[6px] bg-[#290e68] hover:bg-[#3b168f] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" /> Download .xlsx
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 8. ALL LOANS & CATEGORY REGISTERS (Secured Auto/Term/CC & Unsecured Business/ECLGS/Channel)
  const filteredTotals = computeTotals(filteredLoans);
  const titleMap: Record<string, string> = {
    loan_all: 'All Loans Register',
    loan_secured_auto: 'Secured — Auto & Commercial Vehicle Loans',
    loan_secured_term: 'Secured — Term & Equipment Loans',
    loan_secured_cc: 'Secured — Cash Credit (CC) Limits',
    loan_unsecured_business: 'Unsecured — Business Loans',
    loan_unsecured_eclgs: 'Unsecured — ECLGS 5.0 Facilities',
    loan_unsecured_channel: 'Unsecured — Channel Funding & Factoring',
  };

  return (
    <section className="gst-section-scope animate-panel-in" style={{ background: 'transparent', padding: 0 }}>
      {/* 5 KPI Cards Grid matching GST Sheet Design */}
      <div className="po-kpi-grid po-kpi-grid-5">
        <PoKpiCard tone="sage" title="Total Sanctioned" value={formatKpiINR(filteredTotals.sanctioned)} sub={`${filteredTotals.count} sanctioned loans`} />
        <PoKpiCard tone="blue" title="Outstanding (Dec-26)" value={formatKpiINR(filteredTotals.outstanding)} sub="Current balance Dec-26" />
        <PoKpiCard tone="honey" title="Monthly EMI" value={formatKpiINR(filteredTotals.emi)} sub={`Principal ${formatINR(filteredTotals.principal)}`} />
        <PoKpiCard tone="rose" title="Only Interest" value={formatKpiINR(filteredTotals.onlyInterest)} sub="CC / Channel / ECLGS" />
        <PoKpiCard tone="sage" title="Total Monthly Outflow" value={formatKpiINR(filteredTotals.totalMonthlyOutflow)} sub="EMI + Only Interest" />
      </div>

      <div className="card gstr1-card">
        <div className="gstr1-header">
          <div className="gstr1-title-box">
            <div className="gstr1-icon-badge">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="gstr1-title">{titleMap[activeTab] ?? 'Loans Register'}</h2>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500, marginTop: '2px' }}>
                Showing {filteredLoans.length} of {tabBaseLoans.length} loans
              </div>
            </div>
          </div>

          <div className="gstr1-btn-group">
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              aria-label="Filter by company"
              className="h-9 px-2.5 rounded-lg border border-[var(--bd)] bg-white text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
            >
              <option value="ALL">All Companies</option>
              {companiesList.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {activeTab === 'loan_all' && (
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | LoanCategory)}
                aria-label="Filter by loan type"
                className="h-9 px-2.5 rounded-lg border border-[var(--bd)] bg-white text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
              >
                <option value="ALL">All Types</option>
                <option value="Secured Loan">Secured Loan</option>
                <option value="Unsecured Loans">Unsecured Loans</option>
              </select>
            )}

            <button
              type="button"
              className="btn-gstr1 btn-clear"
              onClick={() => {
                setLoans(resetLoansStore());
                setSearch('');
                setCompanyFilter('ALL');
                setTypeFilter('ALL');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Data
            </button>

            <button
              type="button"
              className="btn-gstr1 btn-refresh"
              onClick={() => setAddOpen(true)}
            >
              <Plus className="w-3.5 h-3.5" />
              Add Loan
            </button>

            <button
              type="button"
              className="btn-gstr1 btn-import"
              onClick={() =>
                exportLoansExcel(
                  mapLoansForExport(filteredLoans),
                  `LoanDesk_${activeTab}`,
                )
              }
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          </div>
        </div>

        <LoanTable
          loans={filteredLoans}
          onToggleEcs={handleToggleEcs}
          onToggleLoanStatus={handleToggleLoanStatus}
          onDeleteLoan={handleDeleteLoan}
        />
      </div>

      {/* Add Loan Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-white border border-[var(--bd)] shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#290e68] text-white flex items-center justify-between">
              <h3 className="text-[15px] font-extrabold">Add New Loan Account</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 rounded hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddLoan} className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
              <label className="sm:col-span-2 space-y-1">
                <span className="font-bold text-[var(--ink2)]">Company Name</span>
                <select
                  value={newLoan.companyName}
                  onChange={(e) => setNewLoan({ ...newLoan, companyName: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                >
                  {companiesList.map((c) => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Loan Type</span>
                <select
                  value={newLoan.loanType}
                  onChange={(e) => setNewLoan({ ...newLoan, loanType: e.target.value as LoanCategory })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                >
                  <option value="Secured Loan">Secured Loan</option>
                  <option value="Unsecured Loans">Unsecured Loans</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Product</span>
                <input
                  type="text"
                  required
                  value={newLoan.product}
                  onChange={(e) => setNewLoan({ ...newLoan, product: e.target.value })}
                  placeholder="AUTO LOAN / BUSINESS LOAN"
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Bank / NBFC *</span>
                <input
                  type="text"
                  required
                  value={newLoan.bankName}
                  onChange={(e) => setNewLoan({ ...newLoan, bankName: e.target.value })}
                  placeholder="HDFC BANK"
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Loan A/C No.</span>
                <input
                  type="text"
                  value={newLoan.accountNo}
                  onChange={(e) => setNewLoan({ ...newLoan, accountNo: e.target.value })}
                  placeholder="Account number"
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Sanctioned Amount (₹)</span>
                <input
                  type="number"
                  value={newLoan.sanctionedAmount}
                  onChange={(e) => setNewLoan({ ...newLoan, sanctionedAmount: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Outstanding (₹)</span>
                <input
                  type="number"
                  value={newLoan.outstandingAmount}
                  onChange={(e) => setNewLoan({ ...newLoan, outstandingAmount: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">ROI (%)</span>
                <input
                  type="number"
                  step="0.01"
                  value={newLoan.roi}
                  onChange={(e) => setNewLoan({ ...newLoan, roi: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Monthly EMI (₹)</span>
                <input
                  type="number"
                  value={newLoan.emi}
                  onChange={(e) => setNewLoan({ ...newLoan, emi: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">Only Interest (₹)</span>
                <input
                  type="number"
                  value={newLoan.onlyInterest}
                  onChange={(e) => setNewLoan({ ...newLoan, onlyInterest: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-[var(--ink2)]">EMI Day (1–31)</span>
                <input
                  type="text"
                  value={newLoan.emiDate}
                  onChange={(e) => setNewLoan({ ...newLoan, emiDate: e.target.value })}
                  className="w-full h-9 px-2.5 rounded border border-[var(--bd)] bg-[var(--in)]"
                />
              </label>
              <div className="sm:col-span-2 pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded bg-[var(--surf)] text-[var(--ink2)] font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded bg-[#290e68] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" /> Save Loan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
