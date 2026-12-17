import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ClockAlert,
  Eye,
  EyeOff,
  FileText,
  Info,
  Landmark,
  LayoutDashboard,
  Leaf,
  Lock,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldAlert,
  Sparkles,
  Sun,
  UserCog,
  Users,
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
  appendInvoiceToGoogleSheet,
  checkBackendSheetStatus,
  pullFromGoogleSheet,
  updateInvoiceStatusInGoogleSheet,
} from './utils/googleSheetsSync.ts';
import {
  authenticateUser,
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
  formatFYShort,
  formatTodayBanner,
  getFinancialYears,
} from './utils/invoiceMetrics.ts';
import { AddInvoiceModal } from './components/AddInvoiceModal.tsx';
import { ClientsView } from './components/ClientsView.tsx';
import { CompaniesView } from './components/CompaniesView.tsx';
import { DashboardView, type NavTab } from './components/DashboardView.tsx';
import { IdManagementView } from './components/IdManagementView.tsx';
import { InvoiceDrawer } from './components/InvoiceDrawer.tsx';
import { InvoicesView } from './components/InvoicesView.tsx';
import { PaymentReceivedView } from './components/PaymentReceivedView.tsx';
import { PaymentsView } from './components/PaymentsView.tsx';
import { SettingsView, type ThemeMode } from './components/SettingsView.tsx';

const THEME_STORAGE_KEY = 'zpTheme';
const INVOICES_STORAGE_KEY = 'rashmiSupplyInvoicesV1';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'clients', label: 'Client', icon: Users },
    { id: 'invoices', label: 'Sale A/C', icon: FileText },
    { id: 'companies', label: 'Company Group', icon: Building2 },
    { id: 'payments', label: 'Pending Payment', icon: ClockAlert },
    { id: 'received', label: 'Payment Received', icon: Landmark },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'users', label: 'ID Management', icon: UserCog },
  ];

const TAB_HASHES: Record<NavTab, string> = {
  dashboard: '#/dashboard',
  clients: '#/client',
  invoices: '#/sale-ac',
  companies: '#/company-group',
  payments: '#/pending-payment',
  received: '#/payment-received',
  settings: '#/settings',
  users: '#/id-management',
};

function parseTabFromHash(): NavTab {
  const hash = window.location.hash.toLowerCase();
  if (hash === '#/sale-invoice') return 'invoices';
  const match = (Object.entries(TAB_HASHES) as Array<[NavTab, string]>).find(
    ([, path]) => path === hash,
  );
  return match ? match[0] : 'dashboard';
}

const THEME_CYCLE: Array<{
  id: ThemeMode;
  label: string;
  icon: typeof Sun;
  iconClass: string;
}> = [
    { id: 'light', label: 'Light Navy', icon: Sun, iconClass: 'text-[#212849]' },
    { id: 'dark', label: 'Midnight Dark', icon: Moon, iconClass: 'text-[#f2c744]' },
    { id: 'violet', label: 'Royal Violet', icon: Sparkles, iconClass: 'text-[#5539b0]' },
    { id: 'emerald', label: 'White Green', icon: Leaf, iconClass: 'text-[#24a159]' },
  ];

function loadInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'obsidian') return 'dark';
    if (
      saved === 'light' ||
      saved === 'dark' ||
      saved === 'violet' ||
      saved === 'emerald'
    ) {
      return saved;
    }
  } catch {
    // ignore storage access issues
  }
  return 'light';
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
  initials,
  role,
  name,
  navItems,
  activeTab,
  dueCountBadge,
  onSelectTab,
  onLogout,
  onCloseMobile,
}: {
  initials: string;
  role: string;
  name: string;
  navItems: typeof NAV_ITEMS;
  activeTab: NavTab;
  dueCountBadge: number;
  onSelectTab: (tab: NavTab) => void;
  onLogout: () => void;
  onCloseMobile?: () => void;
}) {
  const activeIndex = Math.max(
    0,
    navItems.findIndex((item) => item.id === activeTab),
  );

  return (
    <>
      {/* Continuous dark left icon rail */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[54px] bg-gradient-to-b from-[var(--navy)] via-[var(--navy)] to-[var(--navy-deep)] shadow-[inset_-1px_0_0_rgba(255,255,255,0.08)]"
      />

      {onCloseMobile && (
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="absolute top-3 right-3 z-20 p-1 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      <div className="relative z-10 flex flex-col h-full py-3.5">
        {/* Top Brand Row */}
        <button
          type="button"
          onClick={() => onSelectTab(navItems[0]?.id ?? 'dashboard')}
          className={`w-full px-1.5 pb-3 text-left flex items-center cursor-pointer group transition-opacity ${onCloseMobile ? 'pr-7' : ''
            }`}
        >
          <span className="w-[42px] shrink-0 grid place-items-center">
            <span className="w-9 h-9 rounded-full border-2 border-white/90 bg-white/10 grid place-items-center text-[12px] font-extrabold text-white tracking-tight shadow-2xs group-hover:scale-105 transition-transform">
              {initials}
            </span>
          </span>
          <div className="flex-1 min-w-0 pl-3.5 pr-1.5">
            <div className="font-bold text-[14.5px] tracking-tight text-[var(--ink)] leading-snug truncate">
              {name}
            </div>
            <div className="text-[11px] font-medium text-[var(--mut)] truncate">
              {role}
            </div>
          </div>
        </button>

        <div className="ml-[54px] mr-3 border-t border-[var(--bd)] mb-2.5" />

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="flex-1 pt-1 pb-1 overflow-y-auto overflow-x-hidden">
          <div className="relative flex flex-col gap-1 px-1.5">
            {/* Persistent Sliding Split Highlighter: corner bar on dark rail + rectangular highlight on name side */}
            <div
              aria-hidden="true"
              style={{ transform: `translateY(${activeIndex * 36}px)` }}
              className="pointer-events-none absolute inset-x-0 top-0 h-[32px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
            >
              {/* Left corner yellow accent indicator along dark symbol rail edge */}
              <span className="absolute left-0 top-[5px] w-[3.5px] h-[22px] rounded-r-full bg-[#f7d342] shadow-[0_0_8px_rgba(247,211,66,0.55)]" />
              {/* Slim rectangular yellow highlighter strictly in the right-side name bar */}
              <span className="absolute left-[58px] right-1.5 inset-y-0 rounded-lg bg-gradient-to-r from-[#fae063] via-[#f7d342] to-[#f1c22e] shadow-[0_3px_10px_-3px_rgba(234,179,34,0.45),inset_0_1px_0_rgba(255,255,255,0.55)]" />
            </div>

            {navItems.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative z-10 w-full h-[32px] flex items-center text-[12px] transition-colors duration-200 cursor-pointer ${active
                    ? 'text-[#141a33] font-bold'
                    : 'text-[var(--ink2)] hover:text-[var(--ink)] font-medium'
                    }`}
                >
                  <span className="w-[42px] shrink-0 grid place-items-center">
                    <Icon
                      strokeWidth={active ? 2.25 : 1.85}
                      className={`w-4 h-4 transition-all duration-200 ${active
                        ? 'text-[#f7d342] scale-105'
                        : 'text-white/80 group-hover:text-white group-hover:scale-105'
                        }`}
                      aria-hidden="true"
                    />
                  </span>
                  <span
                    className={`flex-1 min-w-0 h-full ml-2.5 pl-2.5 pr-2 rounded-lg flex items-center justify-between gap-1.5 transition-colors duration-200 ${active
                      ? ''
                      : 'group-hover:bg-[var(--hov)]'
                      }`}
                  >
                    <span className="truncate">{label}</span>
                    {id === 'payments' && dueCountBadge > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#e11d48] text-white text-[10px] font-num font-bold grid place-items-center shadow-2xs shrink-0">
                        {dueCountBadge}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Bottom Logout & Version */}
        <div className="mt-auto pt-1">
          <div className="ml-[54px] mr-3 border-t border-[var(--bd)] my-1.5" />
          <div className="px-1.5">
            <button
              type="button"
              onClick={onLogout}
              className="group w-full h-[36px] flex items-center rounded-full text-[12px] font-semibold hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <span className="w-[42px] shrink-0 grid place-items-center">
                <LogOut className="w-4 h-4 text-[#fb4d7a] group-hover:scale-105 transition-transform" aria-hidden="true" />
              </span>
              <span className="pl-3.5 text-rose-600 dark:text-rose-400">
                Logout
              </span>
            </button>
          </div>
          <div className="ml-[54px] mr-3 border-t border-[var(--bd)] my-1.5" />
          <div className="px-1.5 flex items-center py-1 text-[11px]">
            <span className="w-[42px] shrink-0 grid place-items-center">
              <Info className="w-4 h-4 text-white/70" aria-hidden="true" />
            </span>
            <span className="pl-3.5 text-[var(--mut)] font-medium">
              Version 1.0.1
            </span>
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
  const [authSession, setAuthSession] = useState<AuthSession>(initialAuth);
  const [loginUserId, setLoginUserId] = useState<string>(
    initialAuth.status === 'signed_out' ? initialAuth.prefillUserId ?? '' : '',
  );
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginShowPassword, setLoginShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [accessNotice, setAccessNotice] = useState<string>('');
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [activeTab, setActiveTab] = useState<NavTab>(() => parseTabFromHash());
  const [selectedFY, setSelectedFY] = useState<string>(initialSettings.defaultFY);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [companyFilter, setCompanyFilter] = useState<number | 'ALL'>('ALL');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [fyMenuOpen, setFyMenuOpen] = useState<boolean>(false);
  const [sheetConnected, setSheetConnected] = useState<boolean>(false);

  const mainRef = useRef<HTMLElement>(null);
  const fyMenuRef = useRef<HTMLDivElement>(null);

  const currentUser = useMemo(() => {
    if (authSession.status !== 'authenticated') return null;
    return users.find((u) => u.id === authSession.id && u.active) ?? null;
  }, [authSession, users]);

  const visibleNavItems = useMemo(() => {
    if (!currentUser) return [];
    return NAV_ITEMS.filter((item) => canAccessTab(currentUser, item.id));
  }, [currentUser]);

  const effectiveTab = useMemo<NavTab>(() => {
    if (!currentUser) return activeTab;
    return canAccessTab(currentUser, activeTab)
      ? activeTab
      : getDefaultTabForUser(currentUser);
  }, [currentUser, activeTab]);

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
    let active = true;
    checkBackendSheetStatus().then((ok) => {
      if (active) setSheetConnected(ok);
    });
    return () => {
      active = false;
    };
  }, []);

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
      mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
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

  const financialYears = useMemo(() => getFinancialYears(invoices), [invoices]);

  const selectedInvoice = useMemo(
    () => invoices.find((i) => i.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId],
  );

  // Sync theme to documentElement + localStorage
  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.title = settings.organizationName;
  }, [settings.organizationName]);

  // Close open drawers/menus on Escape or outside click
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setFyMenuOpen(false);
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
    }
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [fyMenuOpen]);

  function persistInvoices(next: InvoiceRecord[]) {
    setInvoices(next);
    setIsCustomized(true);
    try {
      window.localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }

  function persistAndSyncInvoiceUpdate(
    next: InvoiceRecord[],
    updatedRecord: InvoiceRecord | null,
  ) {
    persistInvoices(next);
    if (updatedRecord && sheetConnected) {
      updateInvoiceStatusInGoogleSheet(updatedRecord).catch(() => {
        // non-blocking background sync
      });
    }
  }

  function handleMarkPaid(invoiceId: string) {
    const todayIso = new Date().toISOString().slice(0, 10);
    let updatedRecord: InvoiceRecord | null = null;
    const next = invoices.map((inv) => {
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
    persistAndSyncInvoiceUpdate(next, updatedRecord);
  }

  function handleRecordPayment(
    invoiceId: string,
    receivedAmount: number,
    receivedDate: string,
  ) {
    let updatedRecord: InvoiceRecord | null = null;
    const next = invoices.map((inv) => {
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
        dueDays: settled ? 0 : inv.dueDays,
      };
      return updatedRecord;
    });
    persistAndSyncInvoiceUpdate(next, updatedRecord);
  }

  function handleMarkDue(invoiceId: string) {
    let updatedRecord: InvoiceRecord | null = null;
    const next = invoices.map((inv) => {
      if (inv.id !== invoiceId) return inv;
      updatedRecord = {
        ...inv,
        paymentReceived: null,
        paymentReceivedDate: null,
        isDue: true,
      };
      return updatedRecord;
    });
    persistAndSyncInvoiceUpdate(next, updatedRecord);
  }

  function handleAddInvoice(record: InvoiceRecord) {
    persistInvoices([record, ...invoices]);
    if (sheetConnected) {
      appendInvoiceToGoogleSheet(record).catch(() => {
        // non-blocking background sync
      });
    }
  }

  async function handleSyncFromGoogleSheet(): Promise<string> {
    const res = await pullFromGoogleSheet();
    if (res.records.length > 0) {
      persistInvoices(res.records);
      return `Synced ${res.records.length} rows from "${res.sheetName}"`;
    }
    return `Connected to "${res.sheetName}" (0 rows)`;
  }

  function handleResetData() {
    try {
      window.localStorage.removeItem(INVOICES_STORAGE_KEY);
    } catch {
      // ignore
    }
    setInvoices(buildInitialInvoices());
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

  const activeNavItem = useMemo(
    () =>
      visibleNavItems.find((item) => item.id === effectiveTab) ??
      NAV_ITEMS.find((item) => item.id === effectiveTab) ??
      NAV_ITEMS[0],
    [visibleNavItems, effectiveTab],
  );
  const ActiveNavIcon = activeNavItem.icon;

  const sidebarDisplayName = currentUser?.isPrimary
    ? settings.ownerName
    : currentUser?.name ?? settings.ownerName;
  const sidebarRoleLabel = currentUser?.isPrimary
    ? settings.ledgerSubtitle
    : currentUser
      ? `${currentUser.designation} · ${currentUser.userId}`
      : settings.ledgerSubtitle;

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

  function handleCycleTheme() {
    setTheme(nextThemeItem.id);
  }

  function persistUsers(nextUsers: UserAccount[]) {
    setUsers(nextUsers);
    saveUsersStore(nextUsers);
  }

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
  }

  function handleSignInSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    const result = authenticateUser(users, loginUserId, loginPassword);
    if ('error' in result) {
      setLoginError(result.error);
      return;
    }
    const updatedUsers = recordUserLogin(users, result.user.id);
    persistUsers(updatedUsers);
    const nextSession: AuthSession = {
      status: 'authenticated',
      id: result.user.id,
    };
    setAuthSession(nextSession);
    saveAuthSession(nextSession);
    setLoginPassword('');
    const landing = getDefaultTabForUser(result.user);
    setActiveTab(landing);
    window.location.hash = TAB_HASHES[landing];
  }

  const showDefaultAdminHint = useMemo(
    () => isUsingDefaultAdminPassword(users),
    [users],
  );

  if (!currentUser || authSession.status === 'signed_out') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--surf)] text-[var(--ink)] relative">
        <button
          type="button"
          onClick={handleCycleTheme}
          aria-label={`Switch theme (current: ${activeThemeItem.label})`}
          title={`Theme: ${activeThemeItem.label}`}
          className="fixed top-4 right-4 w-9 h-9 rounded-full bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] shadow-xs grid place-items-center transition-colors cursor-pointer"
        >
          <ActiveThemeIcon
            className={`w-4 h-4 ${activeThemeItem.iconClass}`}
            aria-hidden="true"
          />
        </button>

        <div className="w-full max-w-md rounded-2xl bg-[var(--panel)] border border-[var(--bd)] p-6 sm:p-7 shadow-2xl animate-panel-in">
          <div className="text-center">
            <div
              style={{
                backgroundColor: 'var(--shell-logo-bg)',
                color: 'var(--shell-logo-fg)',
              }}
              className="w-12 h-12 rounded-2xl mx-auto grid place-items-center shadow-xs"
            >
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-[18px] font-bold text-[var(--ink)]">
              {settings.organizationName}
            </h1>
            <p className="text-[11.5px] text-[var(--mut)] mt-0.5">
              {settings.tagline}
            </p>
          </div>

          <form onSubmit={handleSignInSubmit} className="mt-5 space-y-3.5">
            {loginError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[12px] font-semibold"
              >
                {loginError}
              </div>
            )}

            <div>
              <label
                htmlFor="login-user-id"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                User ID
              </label>
              <input
                id="login-user-id"
                type="text"
                value={loginUserId}
                onChange={(e) => setLoginUserId(e.target.value)}
                placeholder="Enter User ID (e.g. ADMIN)"
                autoComplete="username"
                autoFocus
                className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3.5 py-2.5 text-[13px] font-mono font-semibold text-[var(--ink)]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
              >
                Password / PIN
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={loginShowPassword ? 'text' : 'password'}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl pl-3.5 pr-10 py-2.5 text-[13px] text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => setLoginShowPassword((p) => !p)}
                  aria-label={loginShowPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  {loginShowPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[13px] font-bold transition-colors shadow-xs cursor-pointer"
            >
              Sign In to Dashboard
            </button>
          </form>

          {showDefaultAdminHint && (
            <div className="mt-4 rounded-xl bg-[var(--in)] border border-[var(--bd)] px-3.5 py-2.5 text-[11px] text-[var(--ink2)] flex flex-wrap items-center justify-between gap-2">
              <div>
                Default Admin: <code className="font-mono font-bold text-[var(--ink)]">{DEFAULT_ADMIN_USER_ID}</code> · Pass:{' '}
                <code className="font-mono font-bold text-[var(--ink)]">{DEFAULT_ADMIN_PASSWORD}</code>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLoginUserId(DEFAULT_ADMIN_USER_ID);
                  setLoginPassword(DEFAULT_ADMIN_PASSWORD);
                  setLoginError('');
                }}
                className="text-[11px] font-bold text-[var(--accent-soft-fg)] hover:underline cursor-pointer"
              >
                Fill Admin
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col lg:grid lg:grid-cols-[226px_minmax(0,1fr)] bg-[var(--surf)] text-[var(--ink)]">
      {/* Desktop Left Split-Rail Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className="hidden lg:flex flex-col relative overflow-hidden bg-[var(--panel)] border-r border-[var(--bd)] select-none min-h-0"
      >
        <SplitSidebarContent
          initials={ownerInitials}
          role={sidebarRoleLabel}
          name={sidebarDisplayName}
          navItems={visibleNavItems}
          activeTab={effectiveTab}
          dueCountBadge={dueCountBadge}
          onSelectTab={navigateToTab}
          onLogout={() => handleLogout()}
        />
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/50 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-[244px] h-full relative overflow-hidden bg-[var(--panel)] border-r border-[var(--bd)] rounded-r-2xl shadow-2xl flex flex-col select-none"
            onClick={(e) => e.stopPropagation()}
          >
            <SplitSidebarContent
              initials={ownerInitials}
              role={sidebarRoleLabel}
              name={sidebarDisplayName}
              navItems={visibleNavItems}
              activeTab={effectiveTab}
              dueCountBadge={dueCountBadge}
              onSelectTab={navigateToTab}
              onLogout={() => handleLogout()}
              onCloseMobile={() => setMobileMenuOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[var(--surf)]">
        {/* Scrollable Workspace Content */}
        <main
          ref={mainRef}
          className="flex-1 bg-[var(--surf)] px-4 py-4 sm:px-6 sm:py-5 lg:overflow-y-auto min-h-0"
        >
          {/* In-Page Heading & Controls Row (scrolls naturally with the entire page) */}
          <header className="flex flex-wrap items-center justify-between gap-3 mb-4 text-[var(--ink)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 rounded-lg bg-[var(--panel)] hover:bg-[var(--hov)] text-[var(--ink)] border border-[var(--bd)] shadow-2xs transition-colors cursor-pointer"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>

              <div className="hidden sm:grid w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] place-items-center shrink-0">
                <ActiveNavIcon className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <h1 className="text-[17px] font-bold tracking-tight text-[var(--ink)] truncate">
                {activeNavItem.label}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Date & Financial Year Pill Button */}
              <div ref={fyMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFyMenuOpen((prev) => !prev)}
                  aria-label="Select Financial Year"
                  aria-expanded={fyMenuOpen}
                  className="h-9 inline-flex items-center gap-2 rounded-full bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] text-[11.5px] font-semibold px-3.5 shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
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
                    className="absolute right-0 mt-1.5 w-44 rounded-xl bg-[var(--panel)] border border-[var(--bd)] shadow-lg p-1.5 z-40"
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
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer ${active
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

              {/* Single Tap Theme Cycle Button (Light -> Dark -> Violet -> Green) */}
              <button
                type="button"
                onClick={handleCycleTheme}
                aria-label={`Switch theme (current: ${activeThemeItem.label}, next: ${nextThemeItem.label})`}
                title={`Theme: ${activeThemeItem.label} · Click for ${nextThemeItem.label}`}
                className="w-9 h-9 rounded-full bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] shadow-2xs grid place-items-center transition-colors cursor-pointer shrink-0"
              >
                <ActiveThemeIcon
                  className={`w-4 h-4 ${activeThemeItem.iconClass}`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </header>

          {accessNotice && (
            <div
              role="alert"
              className="mb-4 px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 text-[12px] font-semibold flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{accessNotice}</span>
            </div>
          )}

          {effectiveTab === 'dashboard' && (
            <DashboardView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
              ownerName={sidebarDisplayName}
              onNavigate={navigateToTab}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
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
              isCustomized={isCustomized}
              onResetData={handleResetData}
              sheetConnected={sheetConnected}
              onSyncSheet={handleSyncFromGoogleSheet}
            />
          )}

          {effectiveTab === 'received' && (
            <PaymentReceivedView
              invoices={invoices}
              selectedFY={selectedFY}
              searchQuery={searchQuery}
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
              fxRates={settings.fxRates}
              taxRates={settings}
              onSelectInvoice={(inv) => setSelectedInvoiceId(inv.id)}
              onMarkPaid={handleMarkPaid}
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
        onClose={() => setAddModalOpen(false)}
        onAddInvoice={handleAddInvoice}
        taxRates={settings}
      />
    </div>
  );
}
