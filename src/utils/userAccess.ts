import type { NavTab } from '../components/DashboardView.tsx';

export type UserRole = 'admin' | 'user';
export type AppModuleId = 'paytrack' | 'gst_desk' | 'loan_desk';
export type DeskGroupName = 'Overview' | 'PayTrack' | 'GST Desk' | 'LoanDesk' | 'Settings';
export type PageAccessMode = 'view' | 'audit';

export interface AppAccessMap {
  paytrack: boolean;
  gstDesk: boolean;
  loanDesk: boolean;
}

export interface PagePermissionMeta {
  id: NavTab;
  label: string;
  desk: DeskGroupName;
  section: string;
  description: string;
  hash: string;
}

export const PAYTRACK_TABS: readonly NavTab[] = [
  'paytrack_dashboard',
  'clients',
  'companies',
  'po_entry',
  'invoices',
  'bg',
  'bg_claim',
  'fd',
  'fd_claim',
  'bg_fd_expiry',
  'payments',
  'received',
  'payment_followup',
  'retention_payable',
  'retention_receivable',
  'retention_release',
];

export const GST_DESK_TABS: readonly NavTab[] = [
  'gst_overview',
  'gst_liability',
  'gst_itc_2b',
  'gst_gstr1',
  'gst_workflow',
  'gst_itc_recon',
  'gst_gstr3b',
  'gst_reports',
  'gst_calendar',
  'gst_updates',
];

export const LOAN_DESK_TABS: readonly NavTab[] = [
  'loan_dashboard',
  'loan_all',
  'loan_company',
  'loan_bank',
  'loan_secured_auto',
  'loan_secured_term',
  'loan_secured_cc',
  'loan_unsecured_business',
  'loan_unsecured_eclgs',
  'loan_unsecured_channel',
  'loan_emi_calendar',
  'loan_interest_principal',
  'loan_ecs_mandate',
  'loan_reports',
];

export const SETTINGS_TABS: readonly NavTab[] = [
  'users',
  'app_access',
  'settings',
  'help_support',
];

export const PAGE_PERMISSIONS: readonly PagePermissionMeta[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    desk: 'Overview',
    section: 'Overview',
    description: 'DataOrbit master home showing your accessible apps',
    hash: '#/dashboard',
  },
  {
    id: 'paytrack_dashboard',
    label: 'Payment Dashboard',
    desk: 'PayTrack',
    section: 'PayTrack',
    description: 'Overview KPIs, charts, calendar & To-Do list',
    hash: '#/paytrack-dashboard',
  },
  {
    id: 'clients',
    label: 'Vendor Account',
    desk: 'PayTrack',
    section: 'Customer Management',
    description: 'Vendor account profiles, collections & directory',
    hash: '#/client',
  },
  {
    id: 'companies',
    label: 'Company Group',
    desk: 'PayTrack',
    section: 'Customer Management',
    description: 'Company group summaries & dues overview',
    hash: '#/company-group',
  },
  {
    id: 'po_entry',
    label: 'Purchase Order (PO)',
    desk: 'PayTrack',
    section: 'Order & Sales Management',
    description: 'Record PO No, Date, Party, Qty, Rate & upload PO copy',
    hash: '#/po-entry',
  },
  {
    id: 'invoices',
    label: 'Sales Account',
    desk: 'PayTrack',
    section: 'Order & Sales Management',
    description: 'Full invoice ledger, filters & automatic Google Sheet sync',
    hash: '#/sale-ac',
  },
  {
    id: 'bg',
    label: 'Bank Guarantee (BG)',
    desk: 'PayTrack',
    section: 'Bank Guarantee & FD Management',
    description: 'Track BG No, issuing bank, amount, expiry & BG copies',
    hash: '#/bank-guarantee',
  },
  {
    id: 'bg_claim',
    label: 'BG Claim Management',
    desk: 'PayTrack',
    section: 'Bank Guarantee & FD Management',
    description: 'BG claim tracking and settlement status',
    hash: '#/bg-claim',
  },
  {
    id: 'fd',
    label: 'Fixed Deposit (FD)',
    desk: 'PayTrack',
    section: 'Bank Guarantee & FD Management',
    description: 'Fixed deposit receipts, banks & maturity records',
    hash: '#/fixed-deposit',
  },
  {
    id: 'fd_claim',
    label: 'FD Claim Management',
    desk: 'PayTrack',
    section: 'Bank Guarantee & FD Management',
    description: 'FD encashment & claim tracking',
    hash: '#/fd-claim',
  },
  {
    id: 'bg_fd_expiry',
    label: 'BG / FD Expiry & Renewal',
    desk: 'PayTrack',
    section: 'Bank Guarantee & FD Management',
    description: 'Upcoming BG and FD expiry & renewal schedule',
    hash: '#/bg-fd-expiry',
  },
  {
    id: 'payments',
    label: 'Payment Receivable',
    desk: 'PayTrack',
    section: 'Payment Management',
    description: 'PO-wise & bill-wise pending sales receivable ledger',
    hash: '#/payment-receivable',
  },
  {
    id: 'received',
    label: 'Payment Received',
    desk: 'PayTrack',
    section: 'Payment Management',
    description: 'Received payments ledger & + Add Payment',
    hash: '#/payment-received',
  },
  {
    id: 'payment_followup',
    label: 'Payment Due & Follow-up',
    desk: 'PayTrack',
    section: 'Payment Management',
    description: 'Overdue payment follow-ups & reminder log',
    hash: '#/payment-followup',
  },
  {
    id: 'retention_payable',
    label: 'Retention Payable',
    desk: 'PayTrack',
    section: 'Retention Management',
    description: 'Supplier/contractor retention payable register',
    hash: '#/retention-payable',
  },
  {
    id: 'retention_receivable',
    label: 'Retention Receivable',
    desk: 'PayTrack',
    section: 'Retention Management',
    description: 'Client retention receivable tracker',
    hash: '#/retention-receivable',
  },
  {
    id: 'retention_release',
    label: 'Retention Release Due',
    desk: 'PayTrack',
    section: 'Retention Management',
    description: 'Retention release schedule and due alerts',
    hash: '#/retention-release',
  },
  {
    id: 'gst_overview',
    label: 'GST Overview',
    desk: 'GST Desk',
    section: 'GST Dashboard',
    description: 'Executive GST summary, ITC coverage & recent GSTR-1 log',
    hash: '#/gst/overview',
  },
  {
    id: 'gst_liability',
    label: 'GST Liability',
    desk: 'GST Desk',
    section: 'GST Dashboard',
    description: 'GST liability summary and payable tracking',
    hash: '#/gst/liability',
  },
  {
    id: 'gst_itc_2b',
    label: 'GST ITC vs GSTR-2B',
    desk: 'GST Desk',
    section: 'GST Dashboard',
    description: 'Input tax credit vs GSTR-2B comparison',
    hash: '#/gst/itc-vs-gstr2b',
  },
  {
    id: 'gst_gstr1',
    label: 'GSTR-1 Sales Register',
    desk: 'GST Desk',
    section: 'GST Dashboard',
    description: 'Outward supplies GSTR-1 sales register',
    hash: '#/gst/gstr-1-sales-register',
  },
  {
    id: 'gst_workflow',
    label: 'Workflow',
    desk: 'GST Desk',
    section: 'GST Working Steps',
    description: 'Monthly GST filing workflow',
    hash: '#/gst/workflow',
  },
  {
    id: 'gst_itc_recon',
    label: 'ITC Reconciliation',
    desk: 'GST Desk',
    section: 'GST Working Steps',
    description: 'Invoice-level ITC reconciliation',
    hash: '#/gst/itc-reconciliation',
  },
  {
    id: 'gst_gstr3b',
    label: 'GSTR-3B Liability',
    desk: 'GST Desk',
    section: 'GST Working Steps',
    description: 'GSTR-3B tax offset and liability',
    hash: '#/gst/gstr-3b-liability',
  },
  {
    id: 'gst_reports',
    label: 'Reports & Audit Trail',
    desk: 'GST Desk',
    section: 'GST Working Steps',
    description: 'GST audit trail and compliance reports',
    hash: '#/gst/reports-audit-trail',
  },
  {
    id: 'gst_calendar',
    label: 'GST Calendar',
    desk: 'GST Desk',
    section: 'GST Features & Tools',
    description: 'GST return due dates and reminders',
    hash: '#/gst/calendar',
  },
  {
    id: 'gst_updates',
    label: 'GST Updates',
    desk: 'GST Desk',
    section: 'GST Features & Tools',
    description: 'Latest GST notifications and circulars',
    hash: '#/gst/updates',
  },
  {
    id: 'loan_dashboard',
    label: 'Loan Dashboard',
    desk: 'LoanDesk',
    section: 'LoanDesk',
    description: 'Executive loan portfolio KPIs, exposure & company summary',
    hash: '#/loan-desk/dashboard',
  },
  {
    id: 'loan_all',
    label: 'All Loans',
    desk: 'LoanDesk',
    section: 'LoanDesk',
    description: 'Complete master register of all active & closed loans',
    hash: '#/loan-desk/all-loans',
  },
  {
    id: 'loan_company',
    label: 'Company Loans Ac',
    desk: 'LoanDesk',
    section: 'LoanDesk',
    description: 'Company-wise loan cards & individual A/C ledger sheets',
    hash: '#/loan-desk/company-wise',
  },
  {
    id: 'loan_bank',
    label: 'Bank / NBFC-wise Loans',
    desk: 'LoanDesk',
    section: 'LoanDesk',
    description: 'Bank & NBFC lender cards and facility register',
    hash: '#/loan-desk/bank-wise',
  },
  {
    id: 'loan_secured_auto',
    label: 'Auto / Vehicle Loan',
    desk: 'LoanDesk',
    section: 'Secured Loans',
    description: 'Secured vehicle & commercial auto loan register',
    hash: '#/loan-desk/secured/auto',
  },
  {
    id: 'loan_secured_term',
    label: 'Term / Equipment Loan',
    desk: 'LoanDesk',
    section: 'Secured Loans',
    description: 'Plant, machinery & equipment term loans',
    hash: '#/loan-desk/secured/term',
  },
  {
    id: 'loan_secured_cc',
    label: 'Cash Credit',
    desk: 'LoanDesk',
    section: 'Secured Loans',
    description: 'Working capital cash credit & OD limits',
    hash: '#/loan-desk/secured/cash-credit',
  },
  {
    id: 'loan_unsecured_business',
    label: 'Business Loan',
    desk: 'LoanDesk',
    section: 'Unsecured Loans',
    description: 'Unsecured business working capital loans',
    hash: '#/loan-desk/unsecured/business',
  },
  {
    id: 'loan_unsecured_eclgs',
    label: 'ECLGS 5.0',
    desk: 'LoanDesk',
    section: 'Unsecured Loans',
    description: 'Emergency Credit Line Guarantee Scheme loans',
    hash: '#/loan-desk/unsecured/eclgs',
  },
  {
    id: 'loan_unsecured_channel',
    label: 'Channel Funding / Factoring',
    desk: 'LoanDesk',
    section: 'Unsecured Loans',
    description: 'Channel finance & factoring facilities',
    hash: '#/loan-desk/unsecured/channel-funding',
  },
  {
    id: 'loan_emi_calendar',
    label: 'EMI Calendar',
    desk: 'LoanDesk',
    section: 'Loan Operations & Reports',
    description: 'Monthly EMI due dates, bank logos & principal/interest',
    hash: '#/loan-desk/emi-calendar',
  },
  {
    id: 'loan_interest_principal',
    label: 'Interest & Principal',
    desk: 'LoanDesk',
    section: 'Loan Operations & Reports',
    description: 'EMI vs interest-only split & ROI breakdown',
    hash: '#/loan-desk/interest-principal',
  },
  {
    id: 'loan_ecs_mandate',
    label: 'ECS / Mandate Status',
    desk: 'LoanDesk',
    section: 'Loan Operations & Reports',
    description: 'ECS mandate done/pending compliance status',
    hash: '#/loan-desk/ecs-mandate',
  },
  {
    id: 'loan_reports',
    label: 'Reports',
    desk: 'LoanDesk',
    section: 'Loan Operations & Reports',
    description: 'Exportable LoanDesk summary & audit reports',
    hash: '#/loan-desk/reports',
  },
  {
    id: 'users',
    label: 'ID Management',
    desk: 'Settings',
    section: 'Settings',
    description: 'Create User IDs & assign page access permissions',
    hash: '#/id-management',
  },
  {
    id: 'app_access',
    label: 'App Access',
    desk: 'Settings',
    section: 'Settings',
    description: 'Turn PayTrack, GST Desk and LoanDesk access ON/OFF per user',
    hash: '#/app-access',
  },
  {
    id: 'settings',
    label: 'System Settings',
    desk: 'Settings',
    section: 'Settings',
    description: 'Theme, branding, GST/TDS defaults & JSON backups',
    hash: '#/settings',
  },
  {
    id: 'help_support',
    label: 'Help & Support',
    desk: 'Settings',
    section: 'Settings',
    description: 'Admin support, documentation & system info',
    hash: '#/help-support',
  },
];

export const ALL_PAGE_TABS: readonly NavTab[] = PAGE_PERMISSIONS.map((p) => p.id);

export const ACCESS_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  tabs: NavTab[];
}> = [
  {
    id: 'billing',
    label: 'Order & Sales A/C',
    tabs: ['dashboard', 'clients', 'companies', 'po_entry', 'invoices'],
  },
  {
    id: 'collection',
    label: 'Payment Staff',
    tabs: ['dashboard', 'clients', 'payments', 'received', 'payment_followup'],
  },
  {
    id: 'bg_fd',
    label: 'BG & FD Team',
    tabs: ['dashboard', 'bg', 'bg_claim', 'fd', 'fd_claim', 'bg_fd_expiry'],
  },
  {
    id: 'retention',
    label: 'Retention Team',
    tabs: ['dashboard', 'retention_payable', 'retention_receivable', 'retention_release'],
  },
  {
    id: 'ledger_all',
    label: 'All Operations Pages',
    tabs: [
      'dashboard',
      'clients',
      'companies',
      'po_entry',
      'invoices',
      'bg',
      'bg_claim',
      'fd',
      'fd_claim',
      'bg_fd_expiry',
      'payments',
      'received',
      'payment_followup',
      'retention_payable',
      'retention_receivable',
      'retention_release',
    ],
  },
  {
    id: 'loandesk',
    label: 'LoanDesk Team',
    tabs: ['dashboard', ...LOAN_DESK_TABS],
  },
];

export interface UserAccount {
  id: string;
  userId: string;
  name: string;
  designation: string;
  passwordHash: string;
  role: UserRole;
  allowedTabs: NavTab[];
  pageModes?: Partial<Record<NavTab, PageAccessMode>>;
  appAccess: AppAccessMap;
  active: boolean;
  isPrimary?: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export type AuthSession =
  | { status: 'authenticated'; id: string }
  | { status: 'signed_out'; prefillUserId?: string };

export interface CreateUserInput {
  userId: string;
  name: string;
  designation: string;
  password: string;
  role: UserRole;
  allowedTabs: NavTab[];
  pageModes?: Partial<Record<NavTab, PageAccessMode>>;
  appAccess?: Partial<AppAccessMap>;
  active?: boolean;
}

export interface UpdateUserInput {
  userId?: string;
  name?: string;
  designation?: string;
  password?: string;
  role?: UserRole;
  allowedTabs?: NavTab[];
  pageModes?: Partial<Record<NavTab, PageAccessMode>>;
  appAccess?: Partial<AppAccessMap>;
  active?: boolean;
}

export const USERS_STORAGE_KEY = 'rashmiSupplyUsersV1';
export const AUTH_SESSION_STORAGE_KEY = 'rashmiSupplyAuthSessionV1';
export const DEFAULT_ADMIN_USER_ID = 'ADMIN';
export const DEFAULT_ADMIN_PASSWORD = 'admin123';

const HASH_PREFIX = 'h1';

/** Deterministic salted secret hash suitable for both browser and Node tests without plaintext storage. */
export function hashPassword(password: string, existingSalt?: string): string {
  const salt =
    existingSalt && /^[a-z0-9]+$/i.test(existingSalt)
      ? existingSalt
      : Math.random().toString(36).slice(2, 10) || 'pmsalt01';
  const input = `${salt}::${password}::payment-dashboard-v1`;

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let round = 0; round < 64; round += 1) {
    for (let i = 0; i < input.length; i += 1) {
      const code = input.charCodeAt(i) ^ ((round * 31 + i) & 0xff);
      h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ ((code << 3) | (code >>> 5)), 0x85ebca6b) >>> 0;
    }
    h1 = ((h1 << 7) | (h1 >>> 25)) >>> 0;
    h2 = ((h2 << 11) | (h2 >>> 21)) >>> 0;
  }

  return `${HASH_PREFIX}:${salt}:${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/** Verifies a plaintext password against a stored hash. */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !password) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== HASH_PREFIX || !parts[1]) {
    return false;
  }
  return hashPassword(password, parts[1]) === storedHash;
}

export function normalizeLoginKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export function sanitizeAllowedTabs(
  tabs: readonly unknown[],
  role: UserRole,
): NavTab[] {
  if (role === 'admin') {
    return [...ALL_PAGE_TABS];
  }
  const validSet = new Set<NavTab>();
  for (const raw of tabs) {
    if (typeof raw === 'string' && (ALL_PAGE_TABS as readonly string[]).includes(raw)) {
      validSet.add(raw as NavTab);
    }
  }
  return ALL_PAGE_TABS.filter((tab) => validSet.has(tab));
}

export function getAllowedTabsForUser(user: UserAccount): NavTab[] {
  return sanitizeAllowedTabs(user.allowedTabs, user.role);
}

export function canAccessModule(user: UserAccount, module: AppModuleId): boolean {
  if (module === 'paytrack') return Boolean(user.appAccess?.paytrack);
  if (module === 'loan_desk') return Boolean(user.appAccess?.loanDesk);
  return Boolean(user.appAccess?.gstDesk);
}

export function getPageAccessMode(user: UserAccount, tab: NavTab): PageAccessMode {
  if (user.role === 'admin') return 'audit';
  return user.pageModes?.[tab] === 'view' ? 'view' : 'audit';
}

export function canAccessTab(user: UserAccount, tab: NavTab): boolean {
  if (tab === 'dashboard') {
    return user.role === 'admin' || user.allowedTabs.includes('dashboard');
  }
  if ((SETTINGS_TABS as readonly string[]).includes(tab)) {
    return user.role === 'admin';
  }
  if ((PAYTRACK_TABS as readonly string[]).includes(tab)) {
    if (!canAccessModule(user, 'paytrack')) return false;
    if (user.role === 'admin') return true;
    return user.allowedTabs.includes(tab);
  }
  if ((GST_DESK_TABS as readonly string[]).includes(tab)) {
    if (!canAccessModule(user, 'gst_desk')) return false;
    if (user.role === 'admin') return true;
    return user.allowedTabs.includes(tab);
  }
  if ((LOAN_DESK_TABS as readonly string[]).includes(tab)) {
    if (!canAccessModule(user, 'loan_desk')) return false;
    if (user.role === 'admin') return true;
    return user.allowedTabs.includes(tab);
  }
  return false;
}

export function getDefaultTabForUser(user: UserAccount): NavTab {
  if (canAccessTab(user, 'dashboard')) return 'dashboard';
  return ALL_PAGE_TABS.find((t) => canAccessTab(user, t)) ?? 'dashboard';
}

export function buildDefaultAdminUser(
  ownerName = 'Lokesh Rajak',
  designation = 'Accountant · Admin',
): UserAccount {
  return {
    id: 'usr-primary-admin',
    userId: DEFAULT_ADMIN_USER_ID,
    name: ownerName.trim() || 'Lokesh Rajak',
    designation: designation.trim() || 'Administrator',
    passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD, 'adminroot'),
    role: 'admin',
    allowedTabs: [...ALL_PAGE_TABS],
    appAccess: { paytrack: true, gstDesk: true, loanDesk: true },
    active: true,
    isPrimary: true,
    createdAt: '2026-01-01',
    lastLoginAt: null,
  };
}

function normalizeAppAccess(
  raw: unknown,
  role: UserRole,
): AppAccessMap {
  if (raw && typeof raw === 'object') {
    const obj = raw as Partial<AppAccessMap>;
    return {
      paytrack: typeof obj.paytrack === 'boolean' ? obj.paytrack : true,
      gstDesk: typeof obj.gstDesk === 'boolean' ? obj.gstDesk : role === 'admin',
      loanDesk: typeof obj.loanDesk === 'boolean' ? obj.loanDesk : role === 'admin',
    };
  }
  // Existing users keep PayTrack access by default; Admin also gets GST Desk & LoanDesk enabled
  return {
    paytrack: true,
    gstDesk: role === 'admin',
    loanDesk: role === 'admin',
  };
}

function normalizePageModes(raw: unknown): Partial<Record<NavTab, PageAccessMode>> {
  const out: Partial<Record<NavTab, PageAccessMode>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if ((ALL_PAGE_TABS as readonly string[]).includes(k) && (v === 'view' || v === 'audit')) {
      out[k as NavTab] = v;
    }
  }
  return out;
}

function normalizeUserRecord(raw: unknown): UserAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<UserAccount>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
  const userId =
    typeof obj.userId === 'string' && obj.userId.trim() ? obj.userId.trim() : '';
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : '';
  const passwordHash =
    typeof obj.passwordHash === 'string' && obj.passwordHash.startsWith(`${HASH_PREFIX}:`)
      ? obj.passwordHash
      : '';
  if (!id || !userId || !name || !passwordHash) return null;

  const role: UserRole = obj.role === 'admin' ? 'admin' : 'user';
  const appAccess = normalizeAppAccess(obj.appAccess, role);
  const allowedTabs = sanitizeAllowedTabs(
    Array.isArray(obj.allowedTabs) ? obj.allowedTabs : [],
    role,
  );
  if (role === 'user' && allowedTabs.length === 0) {
    allowedTabs.push('dashboard');
  }
  if (appAccess.paytrack && allowedTabs.includes('dashboard') && !allowedTabs.includes('paytrack_dashboard')) {
    allowedTabs.push('paytrack_dashboard');
  }

  return {
    id,
    userId,
    name,
    designation:
      typeof obj.designation === 'string' && obj.designation.trim()
        ? obj.designation.trim()
        : role === 'admin'
          ? 'Administrator'
          : 'Staff Member',
    passwordHash,
    role,
    allowedTabs,
    pageModes: normalizePageModes(obj.pageModes),
    appAccess,
    active: typeof obj.active === 'boolean' ? obj.active : true,
    isPrimary: Boolean(obj.isPrimary),
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt.trim()
        : new Date().toISOString().slice(0, 10),
    lastLoginAt: typeof obj.lastLoginAt === 'string' ? obj.lastLoginAt : null,
  };
}

export function normalizeUsersList(rawList: unknown): UserAccount[] {
  const valid: UserAccount[] = [];
  const seenKeys = new Set<string>();
  if (Array.isArray(rawList)) {
    for (const item of rawList) {
      const normalized = normalizeUserRecord(item);
      if (!normalized) continue;
      const key = normalizeLoginKey(normalized.userId);
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      valid.push(normalized);
    }
  }

  if (valid.length === 0) {
    return [buildDefaultAdminUser()];
  }

  const hasActiveAdmin = valid.some((u) => u.role === 'admin' && u.active);
  if (!hasActiveAdmin) {
    const firstPrimary = valid.find((u) => u.isPrimary) ?? valid[0];
    firstPrimary.role = 'admin';
    firstPrimary.active = true;
    firstPrimary.allowedTabs = [...ALL_PAGE_TABS];
  }
  return valid;
}

export function loadUsersStore(): UserAccount[] {
  try {
    const raw = window.localStorage.getItem(USERS_STORAGE_KEY);
    if (!raw) {
      const initial = [buildDefaultAdminUser()];
      saveUsersStore(initial);
      return initial;
    }
    return normalizeUsersList(JSON.parse(raw));
  } catch {
    return [buildDefaultAdminUser()];
  }
}

export function saveUsersStore(users: UserAccount[]): void {
  try {
    window.localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // ignore storage quota issues
  }
}

export function loadAuthSession(users: UserAccount[]): AuthSession {
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_STORAGE_KEY);
    if (!raw) {
      return { status: 'signed_out' };
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession> & { id?: string };
    if (parsed.status === 'signed_out') {
      return {
        status: 'signed_out',
        prefillUserId:
          typeof parsed.prefillUserId === 'string' ? parsed.prefillUserId : undefined,
      };
    }
    if (parsed.status === 'authenticated' && typeof parsed.id === 'string') {
      const matched = users.find((u) => u.id === parsed.id && u.active);
      if (matched) {
        return { status: 'authenticated', id: matched.id };
      }
      return { status: 'signed_out' };
    }
  } catch {
    // ignore corrupt session storage
  }
  return { status: 'signed_out' };
}

export function saveAuthSession(session: AuthSession): void {
  try {
    window.localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota issues
  }
}

function validateUserIdString(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    return 'User ID must be at least 2 characters.';
  }
  if (/\s/.test(trimmed)) {
    return 'User ID cannot contain spaces.';
  }
  if (!/^[A-Za-z0-9._@-]+$/.test(trimmed)) {
    return 'User ID can only use letters, numbers, dot, underscore, @, or hyphen.';
  }
  return null;
}

export function authenticateUser(
  users: UserAccount[],
  userIdInput: string,
  passwordInput: string,
): { ok: true; user: UserAccount } | { ok: false; error: string } {
  const key = normalizeLoginKey(userIdInput);
  if (!key) {
    return { ok: false, error: 'Please enter your User ID.' };
  }
  if (!passwordInput) {
    return { ok: false, error: 'Please enter your Password.' };
  }

  const found = users.find((u) => normalizeLoginKey(u.userId) === key);
  if (!found || !verifyPassword(passwordInput, found.passwordHash)) {
    return { ok: false, error: 'Invalid User ID or Password.' };
  }
  if (!found.active) {
    return {
      ok: false,
      error: 'This User ID is currently disabled. Contact Admin to activate it.',
    };
  }
  if (getAllowedTabsForUser(found).length === 0) {
    return {
      ok: false,
      error: 'No page access has been assigned to this User ID yet.',
    };
  }
  return { ok: true, user: found };
}

export function createUserAccount(
  users: UserAccount[],
  input: CreateUserInput,
): { ok: true; users: UserAccount[]; created: UserAccount } | { ok: false; error: string } {
  const idError = validateUserIdString(input.userId);
  if (idError) return { ok: false, error: idError };

  const cleanUserId = input.userId.trim();
  const cleanName = input.name.trim();
  if (!cleanName) {
    return { ok: false, error: 'Please enter the user Full Name.' };
  }
  if (input.password.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }

  const dup = users.some(
    (u) => normalizeLoginKey(u.userId) === normalizeLoginKey(cleanUserId),
  );
  if (dup) {
    return { ok: false, error: `User ID "${cleanUserId}" already exists.` };
  }

  const allowedTabs = sanitizeAllowedTabs(input.allowedTabs, input.role);
  if (input.role === 'user' && allowedTabs.length === 0) {
    return {
      ok: false,
      error: 'Select at least 1 page for this user to access.',
    };
  }

  const nowIso = new Date().toISOString().slice(0, 10);
  const hasAnyPaytrack = allowedTabs.some((t) => (PAYTRACK_TABS as readonly string[]).includes(t));
  const hasAnyGst = allowedTabs.some((t) => (GST_DESK_TABS as readonly string[]).includes(t));
  const hasAnyLoan = allowedTabs.some((t) => (LOAN_DESK_TABS as readonly string[]).includes(t));
  const appAccess: AppAccessMap = {
    paytrack: input.appAccess?.paytrack ?? (input.role === 'admin' || hasAnyPaytrack),
    gstDesk: input.appAccess?.gstDesk ?? (input.role === 'admin' || hasAnyGst),
    loanDesk: input.appAccess?.loanDesk ?? (input.role === 'admin' || hasAnyLoan),
  };
  const created: UserAccount = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: cleanUserId,
    name: cleanName,
    designation:
      input.designation.trim() ||
      (input.role === 'admin' ? 'Administrator' : 'Accounts Staff'),
    passwordHash: hashPassword(input.password),
    role: input.role,
    allowedTabs,
    pageModes: normalizePageModes(input.pageModes),
    appAccess,
    active: input.active ?? true,
    createdAt: nowIso,
    lastLoginAt: null,
  };

  return { ok: true, users: [...users, created], created };
}

export function updateUserAccount(
  users: UserAccount[],
  targetId: string,
  patch: UpdateUserInput,
  actingId?: string,
): { ok: true; users: UserAccount[]; updated: UserAccount } | { ok: false; error: string } {
  const existing = users.find((u) => u.id === targetId);
  if (!existing) {
    return { ok: false, error: 'User account not found.' };
  }

  const nextUserId =
    patch.userId !== undefined ? patch.userId.trim() : existing.userId;
  const idError = validateUserIdString(nextUserId);
  if (idError) return { ok: false, error: idError };

  const duplicate = users.some(
    (u) =>
      u.id !== targetId &&
      normalizeLoginKey(u.userId) === normalizeLoginKey(nextUserId),
  );
  if (duplicate) {
    return { ok: false, error: `User ID "${nextUserId}" is already used.` };
  }

  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;
  if (!nextName) {
    return { ok: false, error: 'Full Name cannot be empty.' };
  }

  if (patch.password && patch.password.length < 4) {
    return { ok: false, error: 'New Password must be at least 4 characters.' };
  }

  const nextRole = patch.role ?? existing.role;
  const nextActive = patch.active ?? existing.active;
  const nextAllowed = sanitizeAllowedTabs(
    patch.allowedTabs ?? existing.allowedTabs,
    nextRole,
  );

  if (nextRole === 'user' && nextAllowed.length === 0) {
    return {
      ok: false,
      error: 'Select at least 1 page for this user to access.',
    };
  }

  // Prevent disabling or demoting the last active Admin
  const otherActiveAdmins = users.filter(
    (u) => u.id !== targetId && u.role === 'admin' && u.active,
  );
  if (otherActiveAdmins.length === 0 && (nextRole !== 'admin' || !nextActive)) {
    return {
      ok: false,
      error: 'At least one active Admin ID must remain active.',
    };
  }

  if (actingId === targetId && !nextAllowed.includes('users')) {
    return {
      ok: false,
      error: 'You cannot remove ID Management access from your own signed-in account.',
    };
  }

  const hasAnyPaytrackPatch =
    patch.allowedTabs !== undefined &&
    nextAllowed.some((t) => (PAYTRACK_TABS as readonly string[]).includes(t));
  const hasAnyGstPatch =
    patch.allowedTabs !== undefined &&
    nextAllowed.some((t) => (GST_DESK_TABS as readonly string[]).includes(t));
  const hasAnyLoanPatch =
    patch.allowedTabs !== undefined &&
    nextAllowed.some((t) => (LOAN_DESK_TABS as readonly string[]).includes(t));

  const nextAppAccess: AppAccessMap = {
    paytrack: patch.appAccess?.paytrack ?? (patch.allowedTabs !== undefined ? hasAnyPaytrackPatch : existing.appAccess.paytrack),
    gstDesk: patch.appAccess?.gstDesk ?? (patch.allowedTabs !== undefined ? hasAnyGstPatch : existing.appAccess.gstDesk),
    loanDesk: patch.appAccess?.loanDesk ?? (patch.allowedTabs !== undefined ? hasAnyLoanPatch : existing.appAccess.loanDesk),
  };

  // When a module is enabled for a user who had no pages from that module selected yet, grant its menu
  let finalAllowedTabs = nextAllowed;
  if (nextAppAccess.paytrack && !finalAllowedTabs.some((t) => (PAYTRACK_TABS as readonly string[]).includes(t))) {
    finalAllowedTabs = sanitizeAllowedTabs([...finalAllowedTabs, ...PAYTRACK_TABS], nextRole);
  }
  if (nextAppAccess.gstDesk && !finalAllowedTabs.some((t) => (GST_DESK_TABS as readonly string[]).includes(t))) {
    finalAllowedTabs = sanitizeAllowedTabs([...finalAllowedTabs, ...GST_DESK_TABS], nextRole);
  }
  if (nextAppAccess.loanDesk && !finalAllowedTabs.some((t) => (LOAN_DESK_TABS as readonly string[]).includes(t))) {
    finalAllowedTabs = sanitizeAllowedTabs([...finalAllowedTabs, ...LOAN_DESK_TABS], nextRole);
  }

  const updated: UserAccount = {
    ...existing,
    userId: nextUserId,
    name: nextName,
    designation:
      patch.designation !== undefined
        ? patch.designation.trim() || existing.designation
        : existing.designation,
    passwordHash:
      patch.password && patch.password.length > 0
        ? hashPassword(patch.password)
        : existing.passwordHash,
    role: nextRole,
    allowedTabs: finalAllowedTabs,
    pageModes:
      patch.pageModes !== undefined
        ? normalizePageModes(patch.pageModes)
        : normalizePageModes(existing.pageModes),
    appAccess: nextAppAccess,
    active: nextActive,
  };

  return {
    ok: true,
    users: users.map((u) => (u.id === targetId ? updated : u)),
    updated,
  };
}

export function deleteUserAccount(
  users: UserAccount[],
  targetId: string,
  actingId?: string,
): { ok: true; users: UserAccount[] } | { ok: false; error: string } {
  const existing = users.find((u) => u.id === targetId);
  if (!existing) {
    return { ok: false, error: 'User account not found.' };
  }
  if (existing.isPrimary) {
    return { ok: false, error: 'Primary Admin ID cannot be deleted.' };
  }
  if (actingId && targetId === actingId) {
    return { ok: false, error: 'Cannot delete the currently signed-in User ID.' };
  }
  const remainingActiveAdmins = users.filter(
    (u) => u.id !== targetId && u.role === 'admin' && u.active,
  );
  if (remainingActiveAdmins.length === 0) {
    return {
      ok: false,
      error: 'At least one active Admin ID is required.',
    };
  }
  return {
    ok: true,
    users: users.filter((u) => u.id !== targetId),
  };
}

export function recordUserLogin(users: UserAccount[], id: string): UserAccount[] {
  const stamp = new Date().toISOString();
  return users.map((u) => (u.id === id ? { ...u, lastLoginAt: stamp } : u));
}

export function isUsingDefaultAdminPassword(users: UserAccount[]): boolean {
  const primary = users.find((u) => u.isPrimary && u.active);
  return primary ? verifyPassword(DEFAULT_ADMIN_PASSWORD, primary.passwordHash) : false;
}
