import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeIndianRupee,
  BellRing,
  Building2,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardList,
  ClockAlert,
  Compass,
  Database,
  FileCheck2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Gem,
  GitBranch,
  HandCoins,
  HelpCircle,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Newspaper,
  PiggyBank,
  Receipt,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
  UserCog,
  Users,
  Vault,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildInitialInvoices,
  ensureCompanyIndex,
  type InvoiceRecord,
} from './data/invoicesData.ts';
import {
  getNameInitials,
  loadAppSettings,
  saveAppSettings,
  type AppSettings,
} from './utils/appSettings.ts';
import {
  createClientRecord,
  loadCustomClients,
  saveCustomClients,
  type ClientProfile,
  type CreateClientInput,
} from './utils/clientDirectory.ts';
import {
  createBgEntry,
  deleteBgEntry,
  loadBgEntries,
  saveBgEntries,
  updateBgEntry,
  type BgEntryRecord,
  type CreateBgInput,
  type UpdateBgInput,
} from './utils/bgDirectory.ts';
import {
  createPoEntry,
  deletePoEntry,
  getActivePoEntries,
  loadPoEntries,
  savePoEntries,
  updatePoEntry,
  type CreatePoEntryInput,
  type PoEntryRecord,
  type UpdatePoEntryInput,
} from './utils/poDirectory.ts';
import {
  appendInvoiceToGoogleSheet,
  checkBackendSheetStatus,
  deleteInvoiceFromGoogleSheet,
  pullFromGoogleSheet,
  pushAllToGoogleSheet,
  setActiveModuleAccessContext,
  syncBackendAccessPolicy,
  updateInvoiceInGoogleSheet,
  updateInvoiceStatusInGoogleSheet,
} from './utils/googleSheetsSync.ts';
import {
  authenticateUser,
  canAccessModule,
  canAccessTab,
  createUserAccount,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USER_ID,
  deleteUserAccount,
  getDefaultTabForUser,
  isUsingDefaultAdminPassword,
  loadAuthSession,
  loadUsersStore,
  recordUserLogin,
  saveAuthSession,
  saveUsersStore,
  updateUserAccount,
  type AuthSession,
  type CreateUserInput,
  type UpdateUserInput,
  type UserAccount,
} from './utils/userAccess.ts';
import {
  deleteUserFromGoogleSheet,
  pullUsersFromGoogleSheet,
  pushUsersToGoogleSheet,
} from './utils/userSheetSync.ts';
import {
  computeDaysSinceInvoice,
  formatFYShort,
  formatInvoiceNo,
  formatTodayBanner,
  getFinancialYears,
} from './utils/invoiceMetrics.ts';
import { AddInvoiceModal } from './components/AddInvoiceModal.tsx';
import { AppAccessView } from './components/AppAccessView.tsx';
import { BankGuaranteeView } from './components/BankGuaranteeView.tsx';
import { ClientsView } from './components/ClientsView.tsx';
import { CompaniesView } from './components/CompaniesView.tsx';
import { DashboardView, type NavTab } from './components/DashboardView.tsx';
import { DataOrbitHomeView } from './components/DataOrbitHomeView.tsx';
import { GstAppHost, type GstNavTab } from './gst-app/GstAppHost.tsx';
import { GstBackupBar } from './gst-app/components/GstBackupBar.tsx';
import { HelpSupportView } from './components/HelpSupportView.tsx';
import { IdManagementView } from './components/IdManagementView.tsx';
import { InvoiceDrawer } from './components/InvoiceDrawer.tsx';
import { InvoicesView } from './components/InvoicesView.tsx';
import { LoanDeskView, type LoanDeskTab } from './components/LoanDeskView.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { PaymentReceivedView } from './components/PaymentReceivedView.tsx';
import { PaymentsView } from './components/PaymentsView.tsx';
import { PoEntryView } from './components/PoEntryView.tsx';
import { SettingsView, type ThemeMode } from './components/SettingsView.tsx';

const GST_MONTH_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'ALL', label: 'All Months' },
  { value: 'Apr', label: 'Apr' },
  { value: 'May', label: 'May' },
  { value: 'Jun', label: 'Jun' },
  { value: 'Jul', label: 'Jul' },
  { value: 'Aug', label: 'Aug' },
  { value: 'Sep', label: 'Sep' },
  { value: 'Oct', label: 'Oct' },
  { value: 'Nov', label: 'Nov' },
  { value: 'Dec', label: 'Dec' },
  { value: 'Jan', label: 'Jan' },
  { value: 'Feb', label: 'Feb' },
  { value: 'Mar', label: 'Mar' },
];

const GST_DRILLDOWN_HASHES = new Set([
  '#/gst/gstr1-sheet',
  '#/gst/purchase',
  '#/gst/rcm',
  '#/gst/gstr2b',
  '#/gst/reconciliation',
  '#/gst/reco-matched',
  '#/gst/missing-in-books',
  '#/gst/missing-in-2b',
  '#/gst/not-match',
  '#/gst/old-itc',
  '#/gst/not-claim-itc',
]);

function isGstDrilldownHash(hash: string): boolean {
  const h = (hash || '').trim().toLowerCase();
  return h.startsWith('#sheet-') || GST_DRILLDOWN_HASHES.has(h);
}

const THEME_STORAGE_KEY = 'zpTheme_v2';
const INVOICES_STORAGE_KEY = 'rashmiSupplyInvoicesV1';
const PENDING_SHEET_SYNC_KEY = 'rashmiSupplySheetDirtyV1';

function loadPendingSheetSync(): boolean {
  try {
    return window.localStorage.getItem(PENDING_SHEET_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

function savePendingSheetSync(dirty: boolean) {
  try {
    if (dirty) {
      window.localStorage.setItem(PENDING_SHEET_SYNC_KEY, '1');
    } else {
      window.localStorage.removeItem(PENDING_SHEET_SYNC_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

type NavModuleGroup = 'paytrack' | 'gst_desk' | 'loan_desk' | 'settings';

type NavSectionId =
  | 'sec_master'
  | 'sec_orders'
  | 'sec_bg_fd'
  | 'sec_payments'
  | 'sec_retention'
  | 'sec_gst_dashboard'
  | 'sec_gst_steps'
  | 'sec_gst_tools'
  | 'sec_loan_secured'
  | 'sec_loan_unsecured'
  | 'sec_settings_general';

interface NavSubItemMeta {
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
}

interface NavSectionMeta {
  id: NavSectionId;
  moduleGroup: NavModuleGroup;
  title: string;
  icon: typeof LayoutDashboard;
  items: NavSubItemMeta[];
}

interface NavItemMeta extends NavSubItemMeta {
  sectionId?: NavSectionId;
  section?: string;
  moduleGroup?: NavModuleGroup;
}

const DASHBOARD_NAV_ITEM: NavItemMeta = {
  id: 'dashboard',
  label: 'Business Overview',
  icon: LayoutDashboard,
};

const PAYTRACK_DASHBOARD_NAV_ITEM: NavItemMeta = {
  id: 'paytrack_dashboard',
  label: 'Payment Dashboard',
  icon: LayoutDashboard,
  moduleGroup: 'paytrack',
};

const SETTINGS_DIRECT_ITEMS: NavItemMeta[] = [
  { id: 'users', label: 'ID Management', icon: UserCog, moduleGroup: 'settings' },
  { id: 'app_access', label: 'App Access', icon: KeyRound, moduleGroup: 'settings' },
  { id: 'settings', label: 'System Settings', icon: Settings, moduleGroup: 'settings' },
];

const LOANDESK_TOP_ITEMS: NavItemMeta[] = [
  { id: 'loan_dashboard', label: 'Dashboard', icon: LayoutDashboard, moduleGroup: 'loan_desk' },
  { id: 'loan_all', label: 'All Loans', icon: Landmark, moduleGroup: 'loan_desk' },
  { id: 'loan_company', label: 'Company Loans Ac', icon: Building2, moduleGroup: 'loan_desk' },
  { id: 'loan_bank', label: 'Bank / NBFC-wise Loans', icon: Vault, moduleGroup: 'loan_desk' },
];

const LOANDESK_BOTTOM_ITEMS: NavItemMeta[] = [
  { id: 'loan_emi_calendar', label: 'EMI Calendar', icon: CalendarClock, moduleGroup: 'loan_desk' },
  { id: 'loan_interest_principal', label: 'Interest & Principal', icon: Scale, moduleGroup: 'loan_desk' },
  { id: 'loan_ecs_mandate', label: 'ECS / Mandate Status', icon: FileCheck2, moduleGroup: 'loan_desk' },
  { id: 'loan_reports', label: 'Reports', icon: FileSpreadsheet, moduleGroup: 'loan_desk' },
];

const NAV_SECTIONS: NavSectionMeta[] = [
  {
    id: 'sec_master',
    moduleGroup: 'paytrack',
    title: 'Customer Management',
    icon: Database,
    items: [
      { id: 'clients', label: 'Vendor Account', icon: Users },
      { id: 'companies', label: 'Company Group', icon: Building2 },
    ],
  },
  {
    id: 'sec_orders',
    moduleGroup: 'paytrack',
    title: 'Order & Sales Management',
    icon: Receipt,
    items: [
      { id: 'po_entry', label: 'Purchase Order (PO)', icon: ClipboardList },
      { id: 'invoices', label: 'Sales Account', icon: FileText },
    ],
  },
  {
    id: 'sec_bg_fd',
    moduleGroup: 'paytrack',
    title: 'Bank Guarantee & FD Management',
    icon: Vault,
    items: [
      { id: 'bg', label: 'Bank Guarantee (BG)', icon: ShieldCheck },
      { id: 'bg_claim', label: 'BG Claim Management', icon: FileWarning },
      { id: 'fd', label: 'Fixed Deposit (FD)', icon: PiggyBank },
      { id: 'fd_claim', label: 'FD Claim Management', icon: FileCheck2 },
      { id: 'bg_fd_expiry', label: 'BG / FD Expiry & Renewal', icon: CalendarClock },
    ],
  },
  {
    id: 'sec_payments',
    moduleGroup: 'paytrack',
    title: 'Payment Management',
    icon: BadgeIndianRupee,
    items: [
      { id: 'payments', label: 'Payment Receivable', icon: ClockAlert },
      { id: 'received', label: 'Payment Received', icon: Landmark },
      { id: 'payment_followup', label: 'Payment Due & Follow-up', icon: BellRing },
    ],
  },
  {
    id: 'sec_retention',
    moduleGroup: 'paytrack',
    title: 'Retention Management',
    icon: HandCoins,
    items: [
      { id: 'retention_payable', label: 'Retention Payable', icon: Lock },
      { id: 'retention_receivable', label: 'Retention Receivable', icon: Wallet },
      { id: 'retention_release', label: 'Retention Release Due', icon: CalendarCheck2 },
    ],
  },
  {
    id: 'sec_gst_dashboard',
    moduleGroup: 'gst_desk',
    title: 'GST Dashboard',
    icon: FileSpreadsheet,
    items: [
      { id: 'gst_overview', label: 'GST Overview', icon: LayoutDashboard },
      { id: 'gst_liability', label: 'GST Liability', icon: Scale },
      { id: 'gst_itc_2b', label: 'GST ITC vs GSTR-2B', icon: FileSearch },
      { id: 'gst_gstr1', label: 'GSTR-1 Sales Register', icon: FileText },
    ],
  },
  {
    id: 'sec_gst_steps',
    moduleGroup: 'gst_desk',
    title: 'GST Working Steps',
    icon: GitBranch,
    items: [
      { id: 'gst_workflow', label: 'Workflow', icon: Layers },
      { id: 'gst_itc_recon', label: 'ITC Reconciliation', icon: FileCheck2 },
      { id: 'gst_gstr3b', label: 'GSTR-3B Liability', icon: Receipt },
      { id: 'gst_reports', label: 'Reports & Audit Trail', icon: ClipboardList },
    ],
  },
  {
    id: 'sec_gst_tools',
    moduleGroup: 'gst_desk',
    title: 'GST Features & Tools',
    icon: Sparkles,
    items: [
      { id: 'gst_calendar', label: 'GST Calendar', icon: Calendar },
      { id: 'gst_updates', label: 'GST Updates', icon: Newspaper },
    ],
  },
  {
    id: 'sec_loan_secured',
    moduleGroup: 'loan_desk',
    title: 'Secured Loans',
    icon: ShieldCheck,
    items: [
      { id: 'loan_secured_auto', label: 'Auto / Vehicle Loan', icon: Receipt },
      { id: 'loan_secured_term', label: 'Term / Equipment Loan', icon: Layers },
      { id: 'loan_secured_cc', label: 'Cash Credit', icon: Wallet },
    ],
  },
  {
    id: 'sec_loan_unsecured',
    moduleGroup: 'loan_desk',
    title: 'Unsecured Loans',
    icon: HandCoins,
    items: [
      { id: 'loan_unsecured_business', label: 'Business Loan', icon: BadgeIndianRupee },
      { id: 'loan_unsecured_eclgs', label: 'ECLGS 5.0', icon: FileCheck2 },
      { id: 'loan_unsecured_channel', label: 'Channel Funding / Factoring', icon: GitBranch },
    ],
  },
  {
    id: 'sec_settings_general',
    moduleGroup: 'settings',
    title: 'General',
    icon: SlidersHorizontal,
    items: [
      { id: 'help_support', label: 'Help & Support', icon: HelpCircle },
    ],
  },
];

const NAV_ITEMS: NavItemMeta[] = [
  DASHBOARD_NAV_ITEM,
  PAYTRACK_DASHBOARD_NAV_ITEM,
  ...LOANDESK_TOP_ITEMS,
  ...LOANDESK_BOTTOM_ITEMS,
  ...SETTINGS_DIRECT_ITEMS,
  ...NAV_SECTIONS.flatMap((section) =>
    section.items.map((item) => ({
      ...item,
      sectionId: section.id,
      section: section.title,
      moduleGroup: section.moduleGroup,
    })),
  ),
];

function getSectionIdForTab(tab: NavTab): NavSectionId | null {
  return (
    NAV_SECTIONS.find((section) =>
      section.items.some((item) => item.id === tab),
    )?.id ?? null
  );
}

const TAB_HASHES: Record<NavTab, string> = {
  dashboard: '#/dashboard',
  paytrack_dashboard: '#/paytrack-dashboard',
  clients: '#/client',
  companies: '#/company-group',
  po_entry: '#/po-entry',
  invoices: '#/sale-ac',
  bg: '#/bank-guarantee',
  bg_claim: '#/bg-claim',
  fd: '#/fixed-deposit',
  fd_claim: '#/fd-claim',
  bg_fd_expiry: '#/bg-fd-expiry',
  payments: '#/payment-receivable',
  received: '#/payment-received',
  payment_followup: '#/payment-followup',
  retention_payable: '#/retention-payable',
  retention_receivable: '#/retention-receivable',
  retention_release: '#/retention-release',
  gst_overview: '#/gst/overview',
  gst_liability: '#/gst/liability',
  gst_itc_2b: '#/gst/itc-vs-gstr2b',
  gst_gstr1: '#/gst/gstr-1-sales-register',
  gst_workflow: '#/gst/workflow',
  gst_itc_recon: '#/gst/itc-reconciliation',
  gst_gstr3b: '#/gst/gstr-3b-liability',
  gst_reports: '#/gst/reports-audit-trail',
  gst_calendar: '#/gst/calendar',
  gst_updates: '#/gst/updates',
  loan_dashboard: '#/loan/dashboard',
  loan_all: '#/loan/all',
  loan_company: '#/loan/company-wise',
  loan_bank: '#/loan/bank-nbfc',
  loan_secured_auto: '#/loan/secured/auto-vehicle',
  loan_secured_term: '#/loan/secured/term-equipment',
  loan_secured_cc: '#/loan/secured/cash-credit',
  loan_unsecured_business: '#/loan/unsecured/business',
  loan_unsecured_eclgs: '#/loan/unsecured/eclgs-5',
  loan_unsecured_channel: '#/loan/unsecured/channel-funding',
  loan_emi_calendar: '#/loan/emi-calendar',
  loan_interest_principal: '#/loan/interest-principal',
  loan_ecs_mandate: '#/loan/ecs-mandate',
  loan_reports: '#/loan/reports',
  settings: '#/settings',
  users: '#/id-management',
  app_access: '#/app-access',
  help_support: '#/help-support',
};

const BLANK_MODULE_TABS: readonly NavTab[] = [
  'bg_claim',
  'fd',
  'fd_claim',
  'bg_fd_expiry',
  'payment_followup',
  'retention_payable',
  'retention_receivable',
  'retention_release',
];

function parseTabFromHash(): NavTab {
  const hash = window.location.hash.toLowerCase();
  const pathname = window.location.pathname.toLowerCase();
  const routeKey = hash || (pathname.startsWith('/gst/') ? `#${pathname}` : '');
  if (routeKey === '#/sale-invoice') return 'invoices';
  if (routeKey === '#/pending-payment') return 'payments';
  if (
    routeKey === '#group-a' ||
    routeKey === '#/gst/gstr1-sheet' ||
    routeKey === '#/gst/purchase' ||
    routeKey === '#/gst/rcm' ||
    routeKey === '#/gst/gstr2b'
  ) {
    return 'gst_workflow';
  }
  if (
    routeKey === '#group-b' ||
    routeKey === '#group-c' ||
    routeKey === '#/gst/reconciliation' ||
    routeKey === '#/gst/reco-matched' ||
    routeKey === '#/gst/missing-in-books' ||
    routeKey === '#/gst/missing-in-2b' ||
    routeKey === '#/gst/not-match' ||
    routeKey === '#/gst/old-itc' ||
    routeKey === '#/gst/not-claim-itc' ||
    routeKey === '#sheet-debit-notes' ||
    routeKey === '#sheet-variance'
  ) {
    return 'gst_itc_recon';
  }
  if (routeKey === '#group-e' || routeKey === '#sheet-net-liability' || routeKey === '#sheet-utilisation') {
    return 'gst_gstr3b';
  }
  if (routeKey === '#group-d' || routeKey === '#group-f' || routeKey.startsWith('#sheet-')) {
    return 'gst_reports';
  }
  if (routeKey === '#/gst/settings') return 'settings';
  if (routeKey === '#/gst/help-support') return 'help_support';
  const match = (Object.entries(TAB_HASHES) as Array<[NavTab, string]>).find(
    ([, path]) => path === routeKey,
  );
  return match ? match[0] : 'dashboard';
}

const THEME_CYCLE: Array<{
  id: ThemeMode;
  label: string;
  icon: typeof Sparkles;
  iconClass: string;
}> = [
    { id: 'violet', label: 'Royal Violet', icon: Sparkles, iconClass: 'text-[#2e1573]' },
    { id: 'sage', label: 'Sage Planner', icon: FileSpreadsheet, iconClass: 'text-[#45603e]' },
    { id: 'ocean', label: 'Midnight Sapphire', icon: Compass, iconClass: 'text-[#1d4d8f]' },
    { id: 'rosewood', label: 'Plum & Champagne', icon: Gem, iconClass: 'text-[#733550]' },
  ];

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'sage' || saved === 'tally') return 'sage';
    if (saved === 'ocean') return 'ocean';
    if (saved === 'rosewood') return 'rosewood';
    if (saved === 'violet') return 'violet';
  } catch {
    // ignore storage access issues
  }
  return 'violet';
}

function loadInitialInvoices(): { records: InvoiceRecord[]; customized: boolean } {
  try {
    const raw = window.localStorage.getItem(INVOICES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as InvoiceRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const hydrated = parsed.map((rec) =>
          rec.companyName
            ? { ...rec, companyIndex: ensureCompanyIndex(rec.companyName) }
            : rec,
        );
        return { records: hydrated, customized: true };
      }
    }
  } catch {
    // fall back to bundled dataset
  }
  return { records: buildInitialInvoices(), customized: false };
}

function SplitSidebarContent({
  showDashboard,
  hasPayTrack,
  showPayTrackDashboard,
  hasGstDesk,
  hasLoanDesk,
  loanTopItems,
  loanBottomItems,
  isAdmin,
  sections,
  openSectionId,
  activeTab,
  dueCountBadge,
  canOpenSettings,
  onToggleSection,
  onSelectTab,
  onLogout,
  onCloseMobile,
}: {
  showDashboard: boolean;
  hasPayTrack: boolean;
  showPayTrackDashboard: boolean;
  hasGstDesk: boolean;
  hasLoanDesk: boolean;
  loanTopItems: NavItemMeta[];
  loanBottomItems: NavItemMeta[];
  isAdmin: boolean;
  sections: NavSectionMeta[];
  openSectionId: NavSectionId | null;
  activeTab: NavTab;
  dueCountBadge: number;
  canOpenSettings: boolean;
  onToggleSection: (sectionId: NavSectionId) => void;
  onSelectTab: (tab: NavTab) => void;
  onLogout: () => void;
  onCloseMobile?: () => void;
}) {
  const firstAccessibleTab = showDashboard
    ? 'dashboard'
    : sections[0]?.items[0]?.id ?? 'dashboard';
  const DashboardIcon = DASHBOARD_NAV_ITEM.icon;
  const PayTrackDashboardIcon = PAYTRACK_DASHBOARD_NAV_ITEM.icon;
  const hasOpenAccordion = openSectionId !== null;
  const isDashboardActive = activeTab === 'dashboard' && !hasOpenAccordion;
  const isPayTrackDashboardActive = activeTab === 'paytrack_dashboard' && !hasOpenAccordion;

  const paytrackSections = sections.filter((s) => s.moduleGroup === 'paytrack');
  const gstSections = sections.filter((s) => s.moduleGroup === 'gst_desk');
  const loanSections = sections.filter((s) => s.moduleGroup === 'loan_desk');
  const settingsSections = sections.filter((s) => s.moduleGroup === 'settings');

  function renderSectionAccordion(section: NavSectionMeta) {
    const SectionIcon = section.icon;
    const isExpanded = openSectionId === section.id;
    const hasActiveChild = section.items.some((item) => item.id === activeTab);
    const showHighlight = hasOpenAccordion ? isExpanded : hasActiveChild;
    const isOuterYellowActive = isExpanded ? !hasActiveChild : showHighlight;
    const panelId = `sidebar-group-${section.id}`;

    return (
      <div key={section.id} className="flex flex-col">
        <button
          type="button"
          onClick={() => onToggleSection(section.id)}
          aria-expanded={isExpanded}
          aria-controls={panelId}
          className={`group w-full px-3.5 py-2 rounded-[4px] flex items-center justify-between gap-2 text-left text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${isOuterYellowActive
            ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
            : showHighlight
              ? 'text-white font-bold'
              : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
            }`}
        >
          <span className="flex items-center gap-3 min-w-0 flex-1">
            <SectionIcon
              strokeWidth={showHighlight ? 2.1 : 1.75}
              className={`w-4 h-4 shrink-0 ${isOuterYellowActive
                ? 'text-[#1d173d]'
                : showHighlight
                  ? 'text-[#f2c744]'
                  : 'text-white/70 group-hover:text-white'
                }`}
              aria-hidden="true"
            />
            <span className="leading-[1.25] break-words">{section.title}</span>
          </span>
          {section.id === 'sec_payments' && !isExpanded && dueCountBadge > 0 && (
            <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#fb7185] text-white text-[9.5px] font-num font-bold grid place-items-center shrink-0">
              {dueCountBadge}
            </span>
          )}
        </button>

        <div
          id={panelId}
          role="region"
          aria-label={`${section.title} submenu`}
          aria-hidden={!isExpanded}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${isExpanded
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
            }`}
        >
          <div className="overflow-hidden">
            <div className="mx-1.5 mt-1 mb-1.5 p-1.5 rounded-[4px] bg-white shadow-sm flex flex-col gap-0.5">
              {section.items.map(({ id, label, icon: SubIcon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    tabIndex={isExpanded ? 0 : -1}
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`group w-full min-h-[30px] px-2.5 py-1.5 rounded-[4px] flex items-center justify-between gap-2 text-[12px] tracking-[-0.005em] transition-all duration-150 cursor-pointer ${active
                      ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                      : 'text-[#334155] hover:text-[#2c1372] hover:bg-[#f3f0ff] font-medium'
                      }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <SubIcon
                        strokeWidth={active ? 2.1 : 1.8}
                        className={`w-3.5 h-3.5 shrink-0 transition-colors ${active
                          ? 'text-[#1d173d]'
                          : 'text-[#64748b] group-hover:text-[#361888]'
                          }`}
                        aria-hidden="true"
                      />
                      <span className="leading-[1.25] text-left break-words">{label}</span>
                    </span>
                    {id === 'payments' && dueCountBadge > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#fb7185] text-white text-[9.5px] font-num font-bold grid place-items-center shrink-0">
                        {dueCountBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {onCloseMobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="absolute top-3.5 right-3.5 z-20 p-1.5 rounded-lg hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      <div className="relative z-10 flex flex-col h-full min-h-0 py-4 text-white">
        {/* Top Crisp Brand Header (Left-Aligned, Clean HD) */}
        <button
          type="button"
          onClick={() => onSelectTab(firstAccessibleTab)}
          aria-label="DataOrbit Home — Complete Data Solutions"
          className={`w-full px-1.5 pt-1 pb-4 flex items-center justify-start gap-2.5 text-left cursor-pointer group shrink-0 ${onCloseMobile ? 'pr-9' : ''
            }`}
        >
          <img
            src="/dataorbit-logo.png?v=5"
            alt="DataOrbit"
            className="h-[68px] w-auto -my-2 object-contain shrink-0 transition-transform group-hover:scale-[1.03] select-none"
          />

          <span className="w-[1.5px] h-9 bg-white/80 shrink-0" aria-hidden="true" />

          <div className="min-w-0 flex flex-col justify-center">
            <div className="text-[20.5px] font-extrabold tracking-[-0.03em] leading-none whitespace-nowrap">
              <span className="text-white">Data</span>
              <span className="text-[#f2c744]">Orbit</span>
            </div>
            <div className="text-[10px] font-medium text-white/85 leading-tight mt-1 whitespace-nowrap">
              Complete Data Solutions
            </div>
          </div>
        </button>

        {/* Clean Accordion Navigation Directly on Purple Sidebar */}
        <nav
          aria-label="Main navigation"
          className="flex-1 min-h-0 px-1.5 pt-1 pb-4 overflow-y-auto overflow-x-hidden sheet-scroll"
        >
          <div className="flex flex-col gap-1">
            {showDashboard && (
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                aria-current={isDashboardActive ? 'page' : undefined}
                className={`group w-full px-3.5 py-2.5 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${isDashboardActive
                  ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                  : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
                  }`}
              >
                <DashboardIcon
                  strokeWidth={isDashboardActive ? 2.15 : 1.75}
                  className={`w-4 h-4 shrink-0 ${isDashboardActive
                    ? 'text-[#1d173d]'
                    : 'text-white/70 group-hover:text-white'
                    }`}
                  aria-hidden="true"
                />
                <span className="truncate">{DASHBOARD_NAV_ITEM.label}</span>
              </button>
            )}

            {/* PayTrack Group (Only when PayTrack access is ON) */}
            {hasPayTrack && (showPayTrackDashboard || paytrackSections.length > 0) && (
              <div className="pt-2.5 flex flex-col gap-1">
                <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f2c744]/90">
                  PayTrack
                </div>
                {showPayTrackDashboard && (
                  <button
                    type="button"
                    onClick={() => onSelectTab('paytrack_dashboard')}
                    aria-current={isPayTrackDashboardActive ? 'page' : undefined}
                    className={`group w-full px-3.5 py-2 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${isPayTrackDashboardActive
                      ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                      : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
                      }`}
                  >
                    <PayTrackDashboardIcon
                      strokeWidth={isPayTrackDashboardActive ? 2.15 : 1.75}
                      className={`w-4 h-4 shrink-0 ${isPayTrackDashboardActive
                        ? 'text-[#1d173d]'
                        : 'text-white/70 group-hover:text-white'
                        }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{PAYTRACK_DASHBOARD_NAV_ITEM.label}</span>
                  </button>
                )}
                {paytrackSections.map(renderSectionAccordion)}
              </div>
            )}

            {/* GST Desk Group (Only when GST Desk access is ON) */}
            {hasGstDesk && gstSections.length > 0 && (
              <div className="pt-2.5 flex flex-col gap-1">
                <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f2c744]/90">
                  GST Desk
                </div>
                {gstSections.map(renderSectionAccordion)}
              </div>
            )}

            {/* LoanDesk Group (Only when LoanDesk access is ON and at least 1 LoanDesk page is allowed) */}
            {hasLoanDesk && (loanTopItems.length > 0 || loanSections.length > 0 || loanBottomItems.length > 0) && (
            <div className="pt-2.5 flex flex-col gap-1">
              <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f2c744]/90">
                🏦 LoanDesk
              </div>
              {loanTopItems.map(({ id, label, icon: ItemIcon }) => {
                const active = activeTab === id && !hasOpenAccordion;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`group w-full px-3.5 py-2 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${active
                      ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                      : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
                      }`}
                  >
                    <ItemIcon
                      strokeWidth={active ? 2.15 : 1.75}
                      className={`w-4 h-4 shrink-0 ${active
                        ? 'text-[#1d173d]'
                        : 'text-white/70 group-hover:text-white'
                        }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
              {loanSections.map(renderSectionAccordion)}
              {loanBottomItems.map(({ id, label, icon: ItemIcon }) => {
                const active = activeTab === id && !hasOpenAccordion;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectTab(id)}
                    aria-current={active ? 'page' : undefined}
                    className={`group w-full px-3.5 py-2 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${active
                      ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                      : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
                      }`}
                  >
                    <ItemIcon
                      strokeWidth={active ? 2.15 : 1.75}
                      className={`w-4 h-4 shrink-0 ${active
                        ? 'text-[#1d173d]'
                        : 'text-white/70 group-hover:text-white'
                        }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
            )}

            {/* Settings Group (Admin only) */}
            {isAdmin && (
              <div className="pt-2.5 flex flex-col gap-1">
                <div className="px-3.5 pb-1 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#f2c744]/90">
                  Settings
                </div>
                {SETTINGS_DIRECT_ITEMS.map(({ id, label, icon: ItemIcon }) => {
                  const active = activeTab === id && !hasOpenAccordion;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTab(id)}
                      aria-current={active ? 'page' : undefined}
                      className={`group w-full px-3.5 py-2 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] transition-all duration-150 cursor-pointer ${active
                        ? 'bg-[#f2c744] text-[#1d173d] font-bold shadow-xs'
                        : 'text-white/75 font-medium hover:text-white hover:bg-black/12'
                        }`}
                    >
                      <ItemIcon
                        strokeWidth={active ? 2.15 : 1.75}
                        className={`w-4 h-4 shrink-0 ${active
                          ? 'text-[#1d173d]'
                          : 'text-white/70 group-hover:text-white'
                          }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
                {settingsSections.map(renderSectionAccordion)}
              </div>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="group w-full mt-2 px-3.5 py-2.5 rounded-[4px] flex items-center gap-3 text-[13px] tracking-[-0.01em] text-white/75 font-medium hover:text-white hover:bg-black/12 transition-all duration-150 cursor-pointer"
            >
              <LogOut
                strokeWidth={1.75}
                className="w-4 h-4 text-white/70 group-hover:text-white shrink-0 transition-colors"
                aria-hidden="true"
              />
              <span>Sign Out</span>
            </button>
          </div>
        </nav>

        {/* Bottom App Developer Info */}
        <div className="mt-auto px-1.5 pt-2 flex flex-col items-start gap-2">
          <div className="w-full py-1 flex flex-col items-start text-left gap-1.5">
            <div className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#f2c744] leading-none">
              App Developer
            </div>
            <div className="text-[13px] font-bold text-white leading-tight truncate">
              Lokesh Rajak
            </div>
            <div className="text-[10.5px] text-white/75 leading-snug">
              Accounting &amp; ERP Ledger · v1.0.1
            </div>
            {canOpenSettings ? (
              <button
                type="button"
                onClick={() => onSelectTab('settings')}
                className="self-start mt-1 px-3 py-1 rounded-[4px] bg-[#f2c744] hover:bg-[#eab322] text-[#1d173d] text-[11px] font-bold transition-colors cursor-pointer"
              >
                Accountant
              </button>
            ) : (
              <span className="self-start mt-1 px-3 py-1 rounded-[4px] bg-[#f2c744] text-[#1d173d] text-[11px] font-bold">
                Accountant
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  const initialData = useMemo(() => loadInitialInvoices(), []);
  const initialSettings = useMemo(() => loadAppSettings(), []);
  const initialUsers = useMemo(() => loadUsersStore(), []);
  const initialAuth = useMemo(() => loadAuthSession(initialUsers), [initialUsers]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(initialData.records);
  const [isCustomized, setIsCustomized] = useState<boolean>(initialData.customized);
  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [users, setUsers] = useState<UserAccount[]>(initialUsers);
  const [customClients, setCustomClients] = useState<ClientProfile[]>(() => loadCustomClients());
  const [poEntries, setPoEntries] = useState<PoEntryRecord[]>(() => loadPoEntries());
  const [bgEntries, setBgEntries] = useState<BgEntryRecord[]>(() => loadBgEntries());
  const [authSession, setAuthSession] = useState<AuthSession>(initialAuth);
  const [tabUnlocked, setTabUnlocked] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('dataorbit_tab_unlocked_v1') === '1';
    } catch {
      return false;
    }
  });
  const [loginUserId, setLoginUserId] = useState<string>(
    initialAuth.status === 'signed_out' ? initialAuth.prefillUserId ?? '' : '',
  );
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginShowPassword, setLoginShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const loginTimerRef = useRef<number | null>(null);
  const [accessNotice, setAccessNotice] = useState<string>('');
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [activeTab, setActiveTab] = useState<NavTab>(() => parseTabFromHash());
  const [loanBankSelected, setLoanBankSelected] = useState<string | null>(null);
  const [loanCompanySelected, setLoanCompanySelected] = useState<string | null>(null);
  const [loanCompanyAccountSelected, setLoanCompanyAccountSelected] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const [selectedFY, setSelectedFY] = useState<string>(() =>
    initialSettings.defaultFY !== 'ALL' ? initialSettings.defaultFY : '2026-27',
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [companyFilter, setCompanyFilter] = useState<number | 'ALL'>('ALL');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [poSaleDraft, setPoSaleDraft] = useState<{
    po: PoEntryRecord;
    remainingQty: number;
  } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [fyMenuOpen, setFyMenuOpen] = useState<boolean>(false);
  const [gstMonthMenuOpen, setGstMonthMenuOpen] = useState<boolean>(false);
  const [gstMonth, setGstMonth] = useState<string>(() => {
    try {
      return window.localStorage.getItem('gst_active_month') || 'Oct';
    } catch {
      return 'Oct';
    }
  });
  const [currentHash, setCurrentHash] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.hash : '',
  );
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [activeLedgerParty, setActiveLedgerParty] = useState<string | null>(null);
  const [sheetToast, setSheetToast] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);

  const mainRef = useRef<HTMLElement>(null);
  const fyMenuRef = useRef<HTMLDivElement>(null);
  const gstMonthMenuRef = useRef<HTMLDivElement>(null);
  const invoicesRef = useRef<InvoiceRecord[]>(invoices);
  useEffect(() => {
    invoicesRef.current = invoices;
  }, [invoices]);

  const [openSectionId, setOpenSectionId] = useState<NavSectionId | null>(() =>
    getSectionIdForTab(parseTabFromHash()),
  );

  const currentUser = useMemo(() => {
    if (authSession.status !== 'authenticated') return null;
    return users.find((u) => u.id === authSession.id && u.active) ?? null;
  }, [authSession, users]);

  useEffect(() => {
    if (!currentUser) {
      setActiveModuleAccessContext({
        userId: '',
        role: 'user',
        paytrack: false,
        gstDesk: false,
        loanDesk: false,
      });
      return;
    }
    setActiveModuleAccessContext({
      userId: currentUser.userId,
      role: currentUser.role,
      paytrack: canAccessModule(currentUser, 'paytrack'),
      gstDesk: canAccessModule(currentUser, 'gst_desk'),
      loanDesk: canAccessModule(currentUser, 'loan_desk'),
    });
  }, [currentUser]);

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    return NAV_ITEMS.filter((item) => canAccessTab(currentUser, item.id));
  }, [currentUser]);

  const showDashboardNav = useMemo(
    () => (currentUser ? canAccessTab(currentUser, 'dashboard') : false),
    [currentUser],
  );

  const hasPayTrackAccess = useMemo(
    () => (currentUser ? canAccessModule(currentUser, 'paytrack') : false),
    [currentUser],
  );

  const showPayTrackDashboardNav = useMemo(
    () => (currentUser ? canAccessTab(currentUser, 'paytrack_dashboard') : false),
    [currentUser],
  );

  const hasGstDeskAccess = useMemo(
    () => (currentUser ? canAccessModule(currentUser, 'gst_desk') : false),
    [currentUser],
  );

  const hasLoanDeskAccess = useMemo(
    () => (currentUser ? canAccessModule(currentUser, 'loan_desk') : false),
    [currentUser],
  );

  const isAdminUser = currentUser?.role === 'admin';

  const visibleSections = useMemo<NavSectionMeta[]>(() => {
    if (!currentUser) return [];
    return NAV_SECTIONS.map((section) => ({
      ...section,
      items: section.items.filter((item) => canAccessTab(currentUser, item.id)),
    })).filter((section) => section.items.length > 0);
  }, [currentUser]);

  const visibleLoanTopItems = useMemo<NavItemMeta[]>(() => {
    if (!currentUser) return [];
    return LOANDESK_TOP_ITEMS.filter((item) => canAccessTab(currentUser, item.id));
  }, [currentUser]);

  const visibleLoanBottomItems = useMemo<NavItemMeta[]>(() => {
    if (!currentUser) return [];
    return LOANDESK_BOTTOM_ITEMS.filter((item) => canAccessTab(currentUser, item.id));
  }, [currentUser]);

  const effectiveTab = useMemo<NavTab>(() => {
    if (!currentUser) return activeTab;
    return canAccessTab(currentUser, activeTab)
      ? activeTab
      : getDefaultTabForUser(currentUser);
  }, [currentUser, activeTab]);

  // Keep only the active section expanded when route or user changes
  useEffect(() => {
    setOpenSectionId(getSectionIdForTab(effectiveTab));
  }, [effectiveTab, currentUser?.id]);

  function handleToggleSection(sectionId: NavSectionId) {
    setOpenSectionId((prev) => (prev === sectionId ? null : sectionId));
  }

  useEffect(() => {
    if (!currentUser) return;
    if (effectiveTab !== activeTab) {
      setActiveTab(effectiveTab);
    }
    const expectedHash = TAB_HASHES[effectiveTab];
    if (window.location.hash !== expectedHash && !canAccessTab(currentUser, activeTab)) {
      window.location.hash = expectedHash;
    }
  }, [currentUser, effectiveTab, activeTab]);

  useEffect(() => {
    if (!currentUser || !canAccessModule(currentUser, 'paytrack')) return;
    let active = true;
    checkBackendSheetStatus().then((ok) => {
      if (!active || !ok) return;
      if (loadPendingSheetSync()) {
        pushAllToGoogleSheet(invoicesRef.current)
          .then(() => {
            if (!active) return;
            markSheetClean();
          })
          .catch(() => {
            // keep dirty flag; will retry automatically next startup or change
          });
        return;
      }
      pullFromGoogleSheet()
        .then((res) => {
          if (!active) return;
          if (res.records.length === 0) {
            if (invoicesRef.current.length > 0) {
              pushAllToGoogleSheet(invoicesRef.current)
                .then(() => {
                  if (active) markSheetClean();
                })
                .catch(() => {});
            }
            return;
          }
          saveInvoicesCache(res.records);
          invoicesRef.current = res.records;
          setInvoices(res.records);
          setIsCustomized(true);
          markSheetClean();
        })
        .catch(() => {
          // keep local cached dataset if Sheet is temporarily unreachable
        });
    });
    return () => {
      active = false;
    };
  }, [currentUser?.id, hasPayTrackAccess]);

  useEffect(() => {
    function onHashChange() {
      const target = parseTabFromHash();
      if (currentUser && !canAccessTab(currentUser, target)) {
        const fallback = getDefaultTabForUser(currentUser);
        setActiveTab(fallback);
        window.location.hash = TAB_HASHES[fallback];
        const deniedLabel =
          NAV_ITEMS.find((item) => item.id === target)?.label ?? target;
        setAccessNotice(
          `Access restricted: "${deniedLabel}" page permission is not assigned to ${currentUser.userId}.`,
        );
        window.setTimeout(() => setAccessNotice(''), 3500);
        return;
      }
      setActiveTab(target);
      setCurrentHash(window.location.hash);
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    const onEmbeddedView = (e: Event) => {
      const h = (e as CustomEvent<{ hash?: string }>).detail?.hash;
      if (h) setCurrentHash(h);
    };
    const onGstPeriodUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ month?: string; fy?: string }>).detail || {};
      if (detail.month) setGstMonth(detail.month);
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('gst-embedded-view-change', onEmbeddedView);
    window.addEventListener('gst-store-period-updated', onGstPeriodUpdated);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('gst-embedded-view-change', onEmbeddedView);
      window.removeEventListener('gst-store-period-updated', onGstPeriodUpdated);
    };
  }, [currentUser]);

  function navigateToTab(tab: NavTab) {
    if (currentUser && !canAccessTab(currentUser, tab)) {
      const deniedLabel =
        NAV_ITEMS.find((item) => item.id === tab)?.label ?? tab;
      setAccessNotice(
        `Access restricted: "${deniedLabel}" page permission is not assigned to ${currentUser.userId}.`,
      );
      window.setTimeout(() => setAccessNotice(''), 3500);
      setMobileMenuOpen(false);
      return;
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
    const targetHash = TAB_HASHES[tab];
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const financialYears = useMemo(() => {
    const yrs = getFinancialYears(invoices);
    if (!yrs.includes('2026-27')) {
      return ['2026-27', ...yrs].sort((a, b) => b.localeCompare(a));
    }
    return yrs;
  }, [invoices]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId],
  );

  // Sync theme to documentElement + localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.title = 'DataOrbit – Complete Data Solutions';
  }, []);

  // Close open drawers/menus on Escape or outside click
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setFyMenuOpen(false);
        setGstMonthMenuOpen(false);
      }
    }
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node | null;
      if (
        fyMenuOpen &&
        fyMenuRef.current &&
        target &&
        !fyMenuRef.current.contains(target)
      ) {
        setFyMenuOpen(false);
      }
      if (
        gstMonthMenuOpen &&
        gstMonthMenuRef.current &&
        target &&
        !gstMonthMenuRef.current.contains(target)
      ) {
        setGstMonthMenuOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [fyMenuOpen, gstMonthMenuOpen]);

  function saveInvoicesCache(next: InvoiceRecord[]) {
    try {
      window.localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }

  function persistInvoices(next: InvoiceRecord[]) {
    invoicesRef.current = next;
    setInvoices(next);
    setIsCustomized(true);
    saveInvoicesCache(next);
  }

  function markSheetDirty() {
    savePendingSheetSync(true);
  }

  function markSheetClean() {
    savePendingSheetSync(false);
  }

  function attachSheetRowNumber(invoiceId: string, rowNumber?: number) {
    if (!rowNumber || rowNumber < 2) return;
    setInvoices((prev) => {
      const updated = prev.map((inv) =>
        inv.id === invoiceId ? { ...inv, sheetRowNumber: rowNumber } : inv,
      );
      invoicesRef.current = updated;
      saveInvoicesCache(updated);
      return updated;
    });
  }

  function showSheetToast(tone: 'ok' | 'err', text: string) {
    setSheetToast({ tone, text });
    window.setTimeout(() => {
      setSheetToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }

  function persistAndSyncInvoiceUpdate(
    next: InvoiceRecord[],
    updatedRecord: InvoiceRecord | null,
    successMessage = 'Payment update saved to Google Sheet.',
  ) {
    persistInvoices(next);
    if (!updatedRecord) return;
    updateInvoiceStatusInGoogleSheet(updatedRecord, next)
      .then((res) => {
        if (!res.skipped) {
          attachSheetRowNumber(updatedRecord.id, res.updatedRow);
          markSheetClean();
          showSheetToast('ok', successMessage);
        }
      })
      .catch((err) => {
        markSheetDirty();
        showSheetToast(
          'err',
          err instanceof Error ? err.message : 'Google Sheet auto-save failed.',
        );
      });
  }

  function handleMarkPaid(invoiceId: string) {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    let updatedRecord: InvoiceRecord | null = null;
    const base = invoicesRef.current;
    const next = base.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      updatedRecord = {
        ...inv,
        paymentReceived: inv.paymentDue,
        paymentReceivedDate: todayIso,
        isDue: false,
        dueDays: 0,
      };
      return updatedRecord;
    });
    persistAndSyncInvoiceUpdate(
      next,
      updatedRecord,
      updatedRecord
        ? `Payment for ${(updatedRecord as InvoiceRecord).invoiceNo} saved to Google Sheet.`
        : 'Payment update saved to Google Sheet.',
    );
  }

  function handleRecordPayment(
    invoiceId: string,
    receivedAmount: number,
    receivedDate: string,
  ) {
    if (!Number.isFinite(receivedAmount) || receivedAmount <= 0) return;
    let updatedRecord: InvoiceRecord | null = null;
    const base = invoicesRef.current;
    const next = base.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      const nextTotalReceived = Number(
        ((inv.paymentReceived ?? 0) + receivedAmount).toFixed(2),
      );
      const settled = inv.paymentDue - nextTotalReceived <= 0.5;
      updatedRecord = {
        ...inv,
        paymentReceived: nextTotalReceived,
        paymentReceivedDate: receivedDate,
        isDue: !settled,
        dueDays: settled ? 0 : computeDaysSinceInvoice(inv.date),
      };
      return updatedRecord;
    });
    persistAndSyncInvoiceUpdate(
      next,
      updatedRecord,
      updatedRecord
        ? `Payment for ${formatInvoiceNo((updatedRecord as InvoiceRecord).invoiceNo)} saved to Google Sheet.`
        : 'Payment update saved to Google Sheet.',
    );
  }

  function handleMarkDue(invoiceId: string) {
    let updatedRecord: InvoiceRecord | null = null;
    const base = invoicesRef.current;
    const next = base.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      updatedRecord = {
        ...inv,
        paymentReceived: null,
        paymentReceivedDate: null,
        isDue: true,
        dueDays: computeDaysSinceInvoice(inv.date),
      };
      return updatedRecord;
    });
    persistAndSyncInvoiceUpdate(
      next,
      updatedRecord,
      'Invoice status updated to Due in Google Sheet.',
    );
  }

  function handleAddInvoice(record: InvoiceRecord) {
    const next = [record, ...invoicesRef.current];
    persistInvoices(next);
    appendInvoiceToGoogleSheet(record)
      .then((res) => {
        if (!res.skipped) {
          attachSheetRowNumber(record.id, res.rowNumber);
          markSheetClean();
          showSheetToast(
            'ok',
            `${formatInvoiceNo(record.invoiceNo)} saved automatically to Google Sheet.`,
          );
        }
      })
      .catch((err) => {
        markSheetDirty();
        showSheetToast(
          'err',
          err instanceof Error ? err.message : 'Google Sheet auto-save failed.',
        );
      });
  }

  function handleUpdateInvoice(
    previous: InvoiceRecord,
    updated: InvoiceRecord,
  ) {
    const next = invoicesRef.current.map((inv) =>
      inv.id === updated.id ? updated : inv,
    );
    persistInvoices(next);
    updateInvoiceInGoogleSheet(previous, updated, next)
      .then((res) => {
        if (!res.skipped) {
          attachSheetRowNumber(updated.id, res.updatedRow);
          markSheetClean();
          showSheetToast(
            'ok',
            `Bill ${formatInvoiceNo(updated.invoiceNo)} updated in Google Sheet.`,
          );
        }
      })
      .catch((err) => {
        markSheetDirty();
        showSheetToast(
          'err',
          err instanceof Error ? err.message : 'Google Sheet bill update failed.',
        );
      });
  }

  function handleDeleteInvoice(target: InvoiceRecord) {
    const next = invoicesRef.current.filter((inv) => inv.id !== target.id);
    persistInvoices(next);
    if (selectedInvoiceId === target.id) {
      setSelectedInvoiceId(null);
    }
    deleteInvoiceFromGoogleSheet(target, next)
      .then((res) => {
        if (!res.skipped) {
          markSheetClean();
          showSheetToast(
            'ok',
            `Bill ${formatInvoiceNo(target.invoiceNo)} deleted from Google Sheet.`,
          );
        }
      })
      .catch((err) => {
        markSheetDirty();
        showSheetToast(
          'err',
          err instanceof Error ? err.message : 'Google Sheet bill delete failed.',
        );
      });
  }

  function handleResetData() {
    try {
      window.localStorage.removeItem(INVOICES_STORAGE_KEY);
      window.localStorage.removeItem(PENDING_SHEET_SYNC_KEY);
    } catch {
      // ignore
    }
    const fresh = buildInitialInvoices();
    invoicesRef.current = fresh;
    setInvoices(fresh);
    setIsCustomized(false);
    setSelectedInvoiceId(null);
  }

  function handleOpenCompanyInvoices(companyIndex: number) {
    setCompanyFilter(companyIndex);
    navigateToTab('invoices');
  }

  function handleSelectFYFromAnalytics(fy: string) {
    setSelectedFY(fy);
    navigateToTab('dashboard');
  }

  function handleViewInInvoices(inv: InvoiceRecord) {
    setSearchQuery(inv.invoiceNo === 'nan' ? inv.poNumber : inv.invoiceNo);
    setCompanyFilter('ALL');
    setSelectedInvoiceId(null);
    navigateToTab('invoices');
  }

  function handleUpdateSettings(next: AppSettings) {
    setSettings(next);
    saveAppSettings(next);
  }

  const dueCountBadge = useMemo(
    () => invoices.filter((i) => i.isDue).length,
    [invoices],
  );

  const activeOpenPos = useMemo(
    () => getActivePoEntries(poEntries, invoices),
    [poEntries, invoices],
  );

  const activeNavItem = useMemo(
    () =>
      visibleNavItems.find((item) => item.id === effectiveTab) ??
      NAV_ITEMS.find((item) => item.id === effectiveTab) ??
      NAV_ITEMS[0],
    [visibleNavItems, effectiveTab],
  );

  const sidebarDisplayName = currentUser?.isPrimary
    ? settings.ownerName
    : currentUser?.name ?? settings.ownerName;

  const todayLabel = useMemo(() => formatTodayBanner(), []);
  const ownerInitials = useMemo(
    () => getNameInitials(sidebarDisplayName, 'LR'),
    [sidebarDisplayName],
  );
  const themeIdx = useMemo(
    () => Math.max(0, THEME_CYCLE.findIndex((t) => t.id === theme)),
    [theme],
  );
  const activeThemeItem = THEME_CYCLE[themeIdx];
  const nextThemeItem = THEME_CYCLE[(themeIdx + 1) % THEME_CYCLE.length];
  const ActiveThemeIcon = activeThemeItem.icon;

  const isGstTab =
    effectiveTab === 'gst_overview' ||
    effectiveTab === 'gst_liability' ||
    effectiveTab === 'gst_itc_2b' ||
    effectiveTab === 'gst_gstr1' ||
    effectiveTab === 'gst_workflow' ||
    effectiveTab === 'gst_itc_recon' ||
    effectiveTab === 'gst_gstr3b' ||
    effectiveTab === 'gst_reports' ||
    effectiveTab === 'gst_calendar' ||
    effectiveTab === 'gst_updates';

  const isGstSheetDrilldown = isGstTab && isGstDrilldownHash(currentHash);

  function handleSelectGstMonth(nextMonth: string) {
    setGstMonth(nextMonth);
    setGstMonthMenuOpen(false);
    try {
      window.localStorage.setItem('gst_active_month', nextMonth);
    } catch {}
    window.dispatchEvent(new CustomEvent('gst-period-change', { detail: { month: nextMonth } }));
  }

  function handleGstHeaderBack() {
    const h = (currentHash || window.location.hash || '').toLowerCase();
    if (h.startsWith('#sheet-')) {
      let group = 'D';
      if (h === '#sheet-variance' || h === '#sheet-debit-notes') group = 'B';
      else if (h === '#sheet-net-liability' || h === '#sheet-utilisation') group = 'E';
      else if (h === '#sheet-filing-tracker' || h === '#sheet-period-lock' || h === '#sheet-audit-trail') group = 'F';
      const targetHash = `#group-${group.toLowerCase()}`;
      try {
        window.localStorage.setItem('gst_active_group', group);
      } catch {}
      window.location.hash = targetHash;
      setCurrentHash(targetHash);
      window.dispatchEvent(new CustomEvent('gst_active_group_changed', { detail: group }));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      return;
    }
    window.dispatchEvent(new CustomEvent('gst-back-to-group'));
  }

  function handleCycleTheme() {
    setTheme(nextThemeItem.id);
  }

  function handleCreateClient(
    input: CreateClientInput,
  ): { ok: true; created: ClientProfile } | { ok: false; error: string } {
    const res = createClientRecord(customClients, input);
    if ('error' in res) return { ok: false, error: res.error };
    setCustomClients(res.clients);
    saveCustomClients(res.clients);
    return { ok: true, created: res.created };
  }

  function handleCreatePoEntry(
    input: CreatePoEntryInput,
  ): { ok: true; created: PoEntryRecord } | { ok: false; error: string } {
    const res = createPoEntry(poEntries, input);
    if ('error' in res) return { ok: false, error: res.error };
    savePoEntries(res.entries);
    setPoEntries(res.entries);
    return { ok: true, created: res.created };
  }

  function handleUpdatePoEntry(
    targetId: string,
    patch: UpdatePoEntryInput,
  ): { ok: true; updated: PoEntryRecord } | { ok: false; error: string } {
    const res = updatePoEntry(poEntries, targetId, patch);
    if ('error' in res) return { ok: false, error: res.error };
    savePoEntries(res.entries);
    setPoEntries(res.entries);
    return { ok: true, updated: res.updated };
  }

  function handleDeletePoEntry(targetId: string) {
    const next = deletePoEntry(poEntries, targetId);
    savePoEntries(next);
    setPoEntries(next);
  }

  function handleCreateBgEntry(
    input: CreateBgInput,
  ): { ok: true; created: BgEntryRecord } | { ok: false; error: string } {
    const res = createBgEntry(bgEntries, input);
    if ('error' in res) return { ok: false, error: res.error };
    saveBgEntries(res.entries);
    setBgEntries(res.entries);
    return { ok: true, created: res.created };
  }

  function handleUpdateBgEntry(
    targetId: string,
    patch: UpdateBgInput,
  ): { ok: true; updated: BgEntryRecord } | { ok: false; error: string } {
    const res = updateBgEntry(bgEntries, targetId, patch);
    if ('error' in res) return { ok: false, error: res.error };
    saveBgEntries(res.entries);
    setBgEntries(res.entries);
    return { ok: true, updated: res.updated };
  }

  function handleDeleteBgEntry(targetId: string) {
    const next = deleteBgEntry(bgEntries, targetId);
    saveBgEntries(next);
    setBgEntries(next);
  }

  function persistUsers(nextUsers: UserAccount[]) {
    setUsers(nextUsers);
    saveUsersStore(nextUsers);
    void syncBackendAccessPolicy(nextUsers);
    void pushUsersToGoogleSheet(nextUsers).catch(() => {});
  }

  // Sync User IDs from Google Sheet on startup so IDs created on one Chrome/PC work on every Chrome/PC
  useEffect(() => {
    let active = true;
    pullUsersFromGoogleSheet()
      .then((res) => {
        if (!active || !res.ok) return;
        if (res.users.length > 0) {
          setUsers(res.users);
          saveUsersStore(res.users);
          void syncBackendAccessPolicy(res.users);
        } else {
          const localList = loadUsersStore();
          if (localList.length > 0) {
            void pushUsersToGoogleSheet(localList).catch(() => {});
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handleCreateUser(
    input: CreateUserInput,
  ): { ok: true } | { ok: false; error: string } {
    const res = createUserAccount(users, input);
    if ('error' in res) return { ok: false, error: res.error };
    persistUsers(res.users);
    return { ok: true };
  }

  function handleUpdateUser(
    targetId: string,
    patch: UpdateUserInput,
  ): { ok: true } | { ok: false; error: string } {
    const res = updateUserAccount(users, targetId, patch, currentUser?.id);
    if ('error' in res) return { ok: false, error: res.error };
    persistUsers(res.users);
    return { ok: true };
  }

  function handleDeleteUser(
    targetId: string,
  ): { ok: true } | { ok: false; error: string } {
    const res = deleteUserAccount(users, targetId, currentUser?.id);
    if ('error' in res) return { ok: false, error: res.error };
    persistUsers(res.users);
    void deleteUserFromGoogleSheet(targetId).catch(() => {});
    return { ok: true };
  }

  function handleLogout(prefillUserId?: string) {
    setMobileMenuOpen(false);
    setFyMenuOpen(false);
    setAccessNotice('');
    setLoginError('');
    setLoginPassword('');
    setLoginUserId(prefillUserId ?? '');
    const nextSession: AuthSession = {
      status: 'signed_out',
      prefillUserId,
    };
    setAuthSession(nextSession);
    saveAuthSession(nextSession);
    try {
      window.sessionStorage.removeItem('dataorbit_tab_unlocked_v1');
    } catch {
      // ignore storage issues
    }
    setTabUnlocked(false);
    fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
    }).catch(() => {});
  }

  function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isLoggingIn) return;
    setLoginError('');
    const result = authenticateUser(users, loginUserId, loginPassword);
    if ('error' in result) {
      setLoginError(result.error);
      return;
    }
    setIsLoggingIn(true);
    if (loginTimerRef.current) {
      window.clearTimeout(loginTimerRef.current);
    }
    loginTimerRef.current = window.setTimeout(() => {
      const updatedUsers = recordUserLogin(users, result.user.id);
      persistUsers(updatedUsers);
      const nextSession: AuthSession = {
        status: 'authenticated',
        id: result.user.id,
      };
      setAuthSession(nextSession);
      saveAuthSession(nextSession);
      try {
        window.sessionStorage.setItem('dataorbit_tab_unlocked_v1', '1');
      } catch {
        // ignore storage issues
      }
      setTabUnlocked(true);
      setLoginPassword('');
      const landing = getDefaultTabForUser(result.user);
      setActiveTab(landing);
      window.location.hash = TAB_HASHES[landing];
      setIsLoggingIn(false);

      // Issue signed HttpOnly backend session cookie for API authorization
      fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: result.user.userId,
          role: result.user.role,
          paytrack: canAccessModule(result.user, 'paytrack'),
          gstDesk: canAccessModule(result.user, 'gst_desk'),
          loanDesk: canAccessModule(result.user, 'loan_desk'),
          verified: true,
        }),
      }).catch(() => {});

      // Refresh live Google Sheet data right after login on any system (only if PayTrack is enabled)
      if (canAccessModule(result.user, 'paytrack')) {
        checkBackendSheetStatus().then((ok) => {
          if (!ok || loadPendingSheetSync()) return;
          pullFromGoogleSheet()
            .then((res) => {
              if (res.records.length === 0) {
                if (invoicesRef.current.length > 0) {
                  pushAllToGoogleSheet(invoicesRef.current)
                    .then(() => markSheetClean())
                    .catch(() => {});
                }
                return;
              }
              saveInvoicesCache(res.records);
              invoicesRef.current = res.records;
              setInvoices(res.records);
              setIsCustomized(true);
              markSheetClean();
            })
            .catch(() => {
              // keep cached dataset if Sheet is temporarily unreachable
            });
        });
      }
    }, 1200);
  }

  useEffect(() => {
    return () => {
      if (loginTimerRef.current) {
        window.clearTimeout(loginTimerRef.current);
      }
    };
  }, []);

  const showDefaultAdminHint = useMemo(
    () => isUsingDefaultAdminPassword(users),
    [users],
  );

  if (isLoggingIn) {
    return (
      <div
        className="min-h-screen w-full flex flex-col items-center justify-center p-6 text-white select-none relative overflow-hidden"
        style={{
          background:
            'linear-gradient(150deg, #140536 0%, #2a0e68 55%, #1a0645 100%)',
        }}
      >
        <style>{`
          @keyframes dataorbitSpinCW {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
          @keyframes dataorbitSpinCCW {
            0% { transform: rotate(360deg); }
            100% { transform: rotate(0deg); }
          }
          @keyframes dataorbitLoadBar {
            0% { width: 8%; }
            60% { width: 78%; }
            100% { width: 100%; }
          }
          .dataorbit-ring-cw {
            animation: dataorbitSpinCW 1.4s linear infinite;
          }
          .dataorbit-ring-ccw {
            animation: dataorbitSpinCCW 2s linear infinite;
          }
          .dataorbit-load-bar {
            animation: dataorbitLoadBar 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards;
          }
        `}</style>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-96 h-96 rounded-full bg-[#f5b82e]/15 blur-3xl"
        />
        <div className="relative flex items-center justify-center w-32 h-32">
          <div className="dataorbit-ring-cw absolute inset-0 rounded-full border-[3px] border-transparent border-t-[#f5b82e] border-r-[#f5b82e]/40" />
          <div className="dataorbit-ring-ccw absolute inset-2.5 rounded-full border-[2.5px] border-transparent border-b-[#c4b5fd] border-l-[#c4b5fd]/40" />
          <div className="w-20 h-20 rounded-2xl bg-[#1b0747] border border-white/15 shadow-2xl flex items-center justify-center p-2.5">
            <img
              src="/dataorbit-logo.png?v=5"
              alt="DataOrbit"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="mt-6 text-center relative z-10">
          <div className="text-[22px] font-extrabold tracking-tight text-white">
            DataOrbit
          </div>
          <div className="mt-1 text-[13px] font-medium text-white/75">
            Loading your workspace...
          </div>
        </div>

        <div className="mt-5 w-56 h-1.5 rounded-full bg-white/15 overflow-hidden relative z-10">
          <div className="dataorbit-load-bar h-full rounded-full bg-gradient-to-r from-[#f5b82e] to-[#fde047]" />
        </div>
      </div>
    );
  }

  if (!currentUser || authSession.status === 'signed_out' || !tabUnlocked) {
    const rememberedActiveUser =
      currentUser && authSession.status === 'authenticated'
        ? {
            userId: currentUser.userId,
            name: currentUser.name,
            designation: currentUser.designation,
          }
        : null;

    return (
      <LoginScreen
        organizationName={settings.organizationName}
        tagline={settings.tagline}
        initials={getNameInitials(settings.ownerName, 'LR')}
        userId={loginUserId}
        password={loginPassword}
        showPassword={loginShowPassword}
        error={loginError}
        showDefaultAdminHint={showDefaultAdminHint}
        rememberedActiveUser={rememberedActiveUser}
        onSwitchAccount={() => handleLogout()}
        onStartYourData={() => {
          if (!currentUser) return;
          setIsLoggingIn(true);
          if (loginTimerRef.current) {
            window.clearTimeout(loginTimerRef.current);
          }
          loginTimerRef.current = window.setTimeout(() => {
            try {
              window.sessionStorage.setItem('dataorbit_tab_unlocked_v1', '1');
            } catch {
              // ignore storage issues
            }
            setTabUnlocked(true);
            const landing = getDefaultTabForUser(currentUser);
            setActiveTab(landing);
            window.location.hash = TAB_HASHES[landing];
            setIsLoggingIn(false);

            fetch('/api/auth/login', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: currentUser.userId,
                role: currentUser.role,
                paytrack: canAccessModule(currentUser, 'paytrack'),
                gstDesk: canAccessModule(currentUser, 'gst_desk'),
                loanDesk: canAccessModule(currentUser, 'loan_desk'),
                verified: true,
              }),
            }).catch(() => {});
          }, 900);
        }}
        onUserIdChange={setLoginUserId}
        onPasswordChange={setLoginPassword}
        onToggleShowPassword={() => setLoginShowPassword((p) => !p)}
        onFillDefaultAdmin={() => {
          setLoginUserId(DEFAULT_ADMIN_USER_ID);
          setLoginPassword(DEFAULT_ADMIN_PASSWORD);
          setLoginError('');
        }}
        onSubmit={handleSignInSubmit}
      />
    );
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[246px_minmax(0,1fr)] [background:var(--outer-shell-bg)] p-2 sm:p-3 lg:p-3.5 text-white">
      {/* Desktop Left Sidebar Directly on Outer Frame */}
      <aside
        aria-label="Primary sidebar"
        className="hidden lg:flex flex-col relative overflow-hidden select-none min-h-0"
      >
        <SplitSidebarContent
          showDashboard={showDashboardNav}
          hasPayTrack={hasPayTrackAccess}
          showPayTrackDashboard={showPayTrackDashboardNav}
          hasGstDesk={hasGstDeskAccess}
          hasLoanDesk={hasLoanDeskAccess}
          loanTopItems={visibleLoanTopItems}
          loanBottomItems={visibleLoanBottomItems}
          isAdmin={isAdminUser}
          sections={visibleSections}
          openSectionId={openSectionId}
          activeTab={effectiveTab}
          dueCountBadge={dueCountBadge}
          canOpenSettings={canAccessTab(currentUser, 'settings')}
          onToggleSection={handleToggleSection}
          onSelectTab={navigateToTab}
          onLogout={() => handleLogout()}
        />
      </aside>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/45 backdrop-blur-[2px] animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[252px] max-w-[85vw] h-full relative overflow-hidden [background:var(--outer-shell-bg)] border-r border-white/15 rounded-r-2xl shadow-2xl flex flex-col select-none animate-drawer-in"
            onClick={(e) => e.stopPropagation()}
          >
            <SplitSidebarContent
              showDashboard={showDashboardNav}
              hasPayTrack={hasPayTrackAccess}
              showPayTrackDashboard={showPayTrackDashboardNav}
              hasGstDesk={hasGstDeskAccess}
              hasLoanDesk={hasLoanDeskAccess}
              loanTopItems={visibleLoanTopItems}
              loanBottomItems={visibleLoanBottomItems}
              isAdmin={isAdminUser}
              sections={visibleSections}
              openSectionId={openSectionId}
              activeTab={effectiveTab}
              dueCountBadge={dueCountBadge}
              canOpenSettings={canAccessTab(currentUser, 'settings')}
              onToggleSection={handleToggleSection}
              onSelectTab={navigateToTab}
              onLogout={() => handleLogout()}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Rectangular Inner App Window (Framed by Purple Outer Shell) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 rounded-[6px] bg-[var(--surf)] text-[var(--ink)] shadow-[0_24px_60px_-15px_rgba(16,10,50,0.45)] overflow-hidden">
        {/* Scrollable Workspace Content */}
        <main
          ref={mainRef}
          className={`flex-1 flex flex-col min-h-0 lg:overflow-y-auto sheet-scroll ${effectiveTab === 'dashboard'
            ? 'px-4 pt-3 pb-4 sm:px-6 sm:pt-4 sm:pb-6'
            : 'px-4 pt-4 pb-4 sm:px-7 sm:pt-6 sm:pb-6'
            }`}
        >
          {/* Wefha-Style Top Header Inside Inner Frame */}
          <header
            className={`shrink-0 flex flex-wrap items-center justify-between gap-3 text-[var(--ink)] ${effectiveTab === 'dashboard' ? 'mb-3' : 'mb-5'
              }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] text-[var(--ink)] border border-[var(--bd)] shadow-2xs transition-colors cursor-pointer"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>

              {(effectiveTab === 'dashboard' ||
                effectiveTab === 'paytrack_dashboard' ||
                effectiveTab === 'gst_overview' ||
                effectiveTab === 'gst_liability' ||
                effectiveTab === 'gst_itc_2b' ||
                effectiveTab === 'gst_gstr1') &&
                !isGstSheetDrilldown && (
                  <span className="hidden md:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] text-[12px] font-semibold text-[var(--ink2)] shadow-2xs shrink-0">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                    Welcome, {sidebarDisplayName.split(' ')[0]}!
                  </span>
                )}

              {(isGstSheetDrilldown ||
                (effectiveTab === 'loan_bank' && loanBankSelected !== null) ||
                (effectiveTab === 'loan_company' &&
                  (loanCompanySelected !== null || loanCompanyAccountSelected !== null))) && (
                <button
                  type="button"
                  onClick={() => {
                    if (effectiveTab === 'loan_bank' && loanBankSelected !== null) {
                      setLoanBankSelected(null);
                    } else if (effectiveTab === 'loan_company' && loanCompanyAccountSelected !== null) {
                      setLoanCompanyAccountSelected(null);
                    } else if (effectiveTab === 'loan_company' && loanCompanySelected !== null) {
                      setLoanCompanySelected(null);
                    } else {
                      handleGstHeaderBack();
                    }
                  }}
                  className="h-9 inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--navy)] hover:bg-[var(--navy2)] text-white px-3 text-[12px] font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back</span>
                </button>
              )}

              <h1 className="text-[20px] sm:text-[22px] font-extrabold tracking-[-0.02em] text-[var(--ink)] truncate">
                {effectiveTab === 'clients' && activeLedgerParty
                  ? `${activeNavItem.label} - ${activeLedgerParty}`
                  : effectiveTab === 'loan_bank' && loanBankSelected
                    ? loanBankSelected
                    : effectiveTab === 'loan_company' && loanCompanyAccountSelected
                      ? loanCompanyAccountSelected.label
                      : effectiveTab === 'loan_company' && loanCompanySelected
                        ? loanCompanySelected
                        : activeNavItem.label}
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Inline Expandable Search */}
              {searchOpen || searchQuery ? (
                <div className="h-9 flex items-center gap-1.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] px-3">
                  <Search className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" aria-hidden="true" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search invoice, company, PO..."
                    aria-label="Search invoices and parties"
                    autoFocus
                    className="w-40 sm:w-52 bg-transparent text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Close search"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    className="text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search invoices, companies or PO numbers"
                  title="Search"
                  className="w-9 h-9 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] grid place-items-center transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                </button>
              )}

              {/* GST Month Selector Button on Heading Line (for GST tabs) */}
              {isGstTab && (
                <div ref={gstMonthMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setGstMonthMenuOpen((prev) => !prev)}
                    aria-label="Select GST Month"
                    aria-expanded={gstMonthMenuOpen}
                    className="h-9 inline-flex items-center gap-2 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] text-[11.5px] font-semibold px-3 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarCheck2 className="w-3.5 h-3.5 text-[var(--accent-soft-fg)] shrink-0" aria-hidden="true" />
                    <span>{gstMonth === 'ALL' ? 'All Months' : gstMonth}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" aria-hidden="true" />
                  </button>

                  {gstMonthMenuOpen && (
                    <div
                      role="menu"
                      aria-label="GST Month filter"
                      className="absolute right-0 mt-1.5 w-40 max-h-72 overflow-y-auto rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-lg p-1.5 z-40"
                    >
                      {GST_MONTH_OPTIONS.map((opt) => {
                        const active = gstMonth.toLowerCase() === opt.value.toLowerCase();
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            onClick={() => handleSelectGstMonth(opt.value)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] text-[12px] font-semibold transition-colors cursor-pointer ${active
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                              : 'text-[var(--ink)] hover:bg-[var(--hov)]'
                              }`}
                          >
                            <span>{opt.label}</span>
                            {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Date & Financial Year Rectangular Button */}
              <div ref={fyMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFyMenuOpen((prev) => !prev)}
                  aria-label="Select Financial Year"
                  aria-expanded={fyMenuOpen}
                  className="h-9 inline-flex items-center gap-2 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] text-[11.5px] font-semibold px-3.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--accent-soft-fg)] shrink-0" aria-hidden="true" />
                  <span>
                    {todayLabel}
                    {selectedFY !== 'ALL' ? ` · ${formatFYShort(selectedFY)}` : ''}
                  </span>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-[var(--mut)] shrink-0"
                    aria-hidden="true"
                  />
                </button>

                {fyMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Financial Year filter"
                    className="absolute right-0 mt-1.5 w-44 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-lg p-1.5 z-40"
                  >
                    {['ALL', ...financialYears].map((fy) => {
                      const active = selectedFY === fy;
                      return (
                        <button
                          key={fy}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setSelectedFY(fy);
                            setFyMenuOpen(false);
                            if (fy !== 'ALL') {
                              const gstFy = fy.startsWith('FY ') ? fy : `FY ${fy.replace('-', '–')}`;
                              try { window.localStorage.setItem('gst_active_fy', gstFy); } catch {}
                              window.dispatchEvent(new CustomEvent('gst-period-change', { detail: { fy: gstFy } }));
                            }
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[4px] text-[12px] font-semibold transition-colors cursor-pointer ${active
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                            : 'text-[var(--ink)] hover:bg-[var(--hov)]'
                            }`}
                        >
                          <span>{fy === 'ALL' ? 'All Years' : formatFYShort(fy)}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compact GST Backup Icon Dropdown on Heading Line (for GST tabs) */}
              {isGstTab && (
                <GstBackupBar
                  compact
                  onImported={() => {
                    window.dispatchEvent(new CustomEvent('gst-backup-imported'));
                  }}
                  showToast={(msg) => showSheetToast('ok', msg)}
                />
              )}

              {/* Single Tap Theme Cycle Button (Royal Violet -> Sage Planner -> Midnight Sapphire -> Plum & Champagne) */}
              <button
                type="button"
                onClick={handleCycleTheme}
                aria-label={`Switch theme (current: ${activeThemeItem.label}, next: ${nextThemeItem.label})`}
                title={`Theme: ${activeThemeItem.label} · Click for ${nextThemeItem.label}`}
                className="w-9 h-9 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] shadow-2xs grid place-items-center transition-colors cursor-pointer shrink-0"
              >
                <ActiveThemeIcon
                  className={`w-4 h-4 ${activeThemeItem.iconClass}`}
                  aria-hidden="true"
                />
              </button>

              {/* Right Profile Human Icon */}
              <div
                aria-label={`Signed in as ${currentUser.userId}`}
                title={`${currentUser.userId} · ${sidebarDisplayName}`}
                className="w-9 h-9 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-2xs grid place-items-center text-[var(--navy)] shrink-0"
              >
                <User className="w-4 h-4" aria-hidden="true" />
              </div>
            </div>
          </header>

          {accessNotice && (
            <div
              role="alert"
              className="mb-4 px-4 py-2.5 rounded-[4px] bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-[12px] font-semibold flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{accessNotice}</span>
            </div>
          )}

          {sheetToast && (
            <div
              role="status"
              className={`mb-4 px-4 py-2 rounded-[4px] border text-[12px] font-semibold flex items-center gap-2 shrink-0 ${sheetToast.tone === 'err'
                ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                }`}
            >
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{sheetToast.text}</span>
            </div>
          )}

          {effectiveTab === 'dashboard' && (
            <DataOrbitHomeView
              currentUser={currentUser}
              invoices={invoices}
              bgEntries={bgEntries}
              settings={settings}
              selectedFY={selectedFY}
              financialYears={financialYears}
              onFYChange={setSelectedFY}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
            />
          )}

          {effectiveTab === 'paytrack_dashboard' && (
            <DashboardView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              customClients={customClients}
              ownerName={sidebarDisplayName}
              onNavigate={navigateToTab}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onOpenAddModal={() => setAddModalOpen(true)}
              onOpenCompanyInvoices={handleOpenCompanyInvoices}
            />
          )}

          {effectiveTab === 'invoices' && (
            <InvoicesView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              companyFilter={companyFilter}
              onCompanyFilterChange={setCompanyFilter}
              onClearSearch={() => setSearchQuery('')}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onOpenAddModal={() => setAddModalOpen(true)}
              onUpdateInvoice={handleUpdateInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              taxRates={settings}
              isCustomized={isCustomized}
              onResetData={handleResetData}
            />
          )}

          {effectiveTab === 'po_entry' && (
            <PoEntryView
              poEntries={poEntries}
              invoices={invoices}
              onCreatePoEntry={handleCreatePoEntry}
              onUpdatePoEntry={handleUpdatePoEntry}
              onDeletePoEntry={handleDeletePoEntry}
              onCreateSaleForPo={(po, remainingQty) => {
                setPoSaleDraft({ po, remainingQty });
                setAddModalOpen(true);
              }}
            />
          )}

          {effectiveTab === 'bg' && (
            <BankGuaranteeView
              bgEntries={bgEntries}
              poEntries={poEntries}
              onCreateBgEntry={handleCreateBgEntry}
              onUpdateBgEntry={handleUpdateBgEntry}
              onDeleteBgEntry={handleDeleteBgEntry}
            />
          )}

          {effectiveTab === 'received' && (
            <PaymentReceivedView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              customClients={customClients}
              taxRates={settings}
              onSelectFYAndOpenDashboard={handleSelectFYFromAnalytics}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onNavigate={navigateToTab}
              onOpenAddModal={() => setAddModalOpen(true)}
              onRecordPayment={handleRecordPayment}
              onAddInvoice={handleAddInvoice}
              onOpenCompanyInvoices={handleOpenCompanyInvoices}
            />
          )}

          {effectiveTab === 'payments' && (
            <PaymentsView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              customClients={customClients}
              fxRates={settings.fxRates}
              taxRates={settings}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onMarkPaid={handleMarkPaid}
              onRecordPayment={handleRecordPayment}
              onAddInvoice={handleAddInvoice}
              onNavigate={navigateToTab}
              onOpenAddModal={() => setAddModalOpen(true)}
              onOpenCompanyInvoices={handleOpenCompanyInvoices}
            />
          )}

          {effectiveTab === 'companies' && (
            <CompaniesView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              onOpenCompanyInvoices={handleOpenCompanyInvoices}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onMarkPaid={handleMarkPaid}
              onOpenAddModal={() => setAddModalOpen(true)}
              onNavigate={navigateToTab}
            />
          )}

          {effectiveTab === 'clients' && (
            <ClientsView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              financialYears={financialYears}
              onFYChange={setSelectedFY}
              onOpenClientInvoices={handleOpenCompanyInvoices}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onLedgerPartyChange={setActiveLedgerParty}
              customClients={customClients}
              onCreateClient={handleCreateClient}
            />
          )}

          {effectiveTab === 'settings' && (
            <SettingsView
              theme={theme}
              onThemeChange={setTheme}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              financialYears={financialYears}
              invoices={invoices}
              isCustomized={isCustomized}
              onResetInvoices={handleResetData}
              onImportInvoices={persistInvoices}
              canManageIds={canAccessTab(currentUser, 'users')}
              onOpenIdManagement={() => navigateToTab('users')}
              idManagement={
                canAccessTab(currentUser, 'users')
                  ? {
                    users,
                    currentUser,
                    onCreateUser: handleCreateUser,
                    onUpdateUser: handleUpdateUser,
                    onDeleteUser: handleDeleteUser,
                    onSwitchToLogin: (prefillId) => handleLogout(prefillId),
                  }
                  : undefined
              }
            />
          )}

          {effectiveTab === 'users' && (
            <IdManagementView
              users={users}
              currentUser={currentUser}
              onCreateUser={handleCreateUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onSwitchToLogin={(prefillId) => handleLogout(prefillId)}
            />
          )}

          {effectiveTab === 'app_access' && (
            <AppAccessView
              users={users}
              currentUser={currentUser}
              onUpdateUser={handleUpdateUser}
            />
          )}

          {effectiveTab === 'help_support' && (
            <HelpSupportView
              organizationName={settings.organizationName}
              onNavigate={navigateToTab}
            />
          )}

          {(effectiveTab === 'gst_overview' ||
            effectiveTab === 'gst_liability' ||
            effectiveTab === 'gst_itc_2b' ||
            effectiveTab === 'gst_gstr1' ||
            effectiveTab === 'gst_workflow' ||
            effectiveTab === 'gst_itc_recon' ||
            effectiveTab === 'gst_gstr3b' ||
            effectiveTab === 'gst_reports' ||
            effectiveTab === 'gst_calendar' ||
            effectiveTab === 'gst_updates') && (
              <GstAppHost
                activeTab={effectiveTab as GstNavTab}
                onNavigateTab={navigateToTab}
              />
            )}

          {effectiveTab.startsWith('loan_') && (
            <LoanDeskView
              activeTab={effectiveTab as LoanDeskTab}
              onNavigateTab={navigateToTab}
              selectedBankProp={loanBankSelected}
              onSelectBankProp={setLoanBankSelected}
              selectedCompanyProp={loanCompanySelected}
              onSelectCompanyProp={(comp) => {
                setLoanCompanySelected(comp);
                setLoanCompanyAccountSelected(null);
              }}
              selectedCompanyAccountIdProp={loanCompanyAccountSelected?.id ?? null}
              onSelectCompanyAccountProp={setLoanCompanyAccountSelected}
            />
          )}

          {BLANK_MODULE_TABS.includes(effectiveTab) && (
            <section
              aria-label={`${activeNavItem.label} workspace`}
              className="animate-panel-in flex-1 min-h-[260px] rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-xs"
            />
          )}
        </main>
      </div>

      {/* Invoice Detail Centered Modal */}
      <InvoiceDrawer
        invoice={selectedInvoice}
        onClose={() => setSelectedInvoiceId(null)}
        onMarkPaid={handleMarkPaid}
        onMarkDue={handleMarkDue}
        onViewInInvoices={handleViewInInvoices}
      />

      {/* Add Invoice Modal */}
      <AddInvoiceModal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setPoSaleDraft(null);
        }}
        onAddInvoice={handleAddInvoice}
        taxRates={settings}
        activePos={activeOpenPos}
        initialPoDraft={poSaleDraft}
      />
    </div>
  );
}
