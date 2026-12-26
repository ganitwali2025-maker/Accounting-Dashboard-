import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing,
  Building2,
  CalendarCheck2,
  CalendarClock,
  Check,
  ClipboardList,
  ClockAlert,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  FileWarning,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogIn,
  Pencil,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACCESS_PRESETS,
  ALL_PAGE_TABS,
  PAGE_PERMISSIONS,
  type CreateUserInput,
  type DeskGroupName,
  type PageAccessMode,
  type UpdateUserInput,
  type UserAccount,
  type UserRole,
} from '../utils/userAccess.ts';
import type { NavTab } from './DashboardView.tsx';

interface IdManagementViewProps {
  users: UserAccount[];
  currentUser: UserAccount;
  onCreateUser: (input: CreateUserInput) => { ok: true } | { ok: false; error: string };
  onUpdateUser: (
    targetId: string,
    patch: UpdateUserInput,
  ) => { ok: true } | { ok: false; error: string };
  onDeleteUser: (targetId: string) => { ok: true } | { ok: false; error: string };
  onSwitchToLogin: (prefillUserId?: string) => void;
  embedded?: boolean;
}

type DirectoryFilter = 'all' | 'active' | 'disabled' | 'admin' | 'user';

const PAGE_ICON_MAP: Record<NavTab, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  paytrack_dashboard: LayoutDashboard,
  clients: Users,
  companies: Building2,
  po_entry: ClipboardList,
  invoices: FileText,
  bg: ShieldCheck,
  bg_claim: FileWarning,
  fd: PiggyBank,
  fd_claim: FileCheck2,
  bg_fd_expiry: CalendarClock,
  payments: ClockAlert,
  received: Landmark,
  payment_followup: BellRing,
  retention_payable: Lock,
  retention_receivable: Wallet,
  retention_release: CalendarCheck2,
  gst_overview: LayoutDashboard,
  gst_liability: FileText,
  gst_itc_2b: FileText,
  gst_gstr1: FileText,
  gst_workflow: ClipboardList,
  gst_itc_recon: FileCheck2,
  gst_gstr3b: FileText,
  gst_reports: ClipboardList,
  gst_calendar: CalendarClock,
  gst_updates: BellRing,
  loan_dashboard: LayoutDashboard,
  loan_all: Landmark,
  loan_company: Building2,
  loan_bank: Landmark,
  loan_secured_auto: ShieldCheck,
  loan_secured_term: ShieldCheck,
  loan_secured_cc: Wallet,
  loan_unsecured_business: FileText,
  loan_unsecured_eclgs: FileCheck2,
  loan_unsecured_channel: ClipboardList,
  loan_emi_calendar: CalendarClock,
  loan_interest_principal: FileText,
  loan_ecs_mandate: FileCheck2,
  loan_reports: ClipboardList,
  settings: Settings,
  users: UserCog,
  app_access: KeyRound,
  help_support: Shield,
};

const PAGE_LABEL_MAP: Record<NavTab, string> = PAGE_PERMISSIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<NavTab, string>,
);

function formatStamp(iso: string | null): string {
  if (!iso) return 'Never signed in';
  const datePart = iso.slice(0, 10);
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return datePart;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

interface EditorState {
  mode: 'create' | 'edit';
  targetId?: string;
  userId: string;
  name: string;
  designation: string;
  password: string;
  role: UserRole;
  allowedTabs: NavTab[];
  pageModes: Partial<Record<NavTab, PageAccessMode>>;
  active: boolean;
}

const DESK_ORDER: readonly DeskGroupName[] = [
  'Overview',
  'PayTrack',
  'GST Desk',
  'LoanDesk',
  'Settings',
];

export function IdManagementView({
  users,
  currentUser,
  onCreateUser,
  onUpdateUser,
  onDeleteUser,
  onSwitchToLogin,
  embedded = false,
}: IdManagementViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<DirectoryFilter>('all');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserAccount | null>(null);
  const editorScrollRef = useRef<HTMLDivElement>(null);

  function showFormError(msg: string) {
    setFormError(msg);
    editorScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showNotice(tone: 'ok' | 'err', text: string) {
    setBanner({ tone, text });
    window.setTimeout(() => setBanner(null), 3500);
  }

  const stats = useMemo(() => {
    let active = 0;
    let admins = 0;
    let custom = 0;
    for (const u of users) {
      if (u.active) active += 1;
      if (u.role === 'admin') admins += 1;
      else custom += 1;
    }
    return {
      total: users.length,
      active,
      disabled: users.length - active,
      admins,
      custom,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (filter === 'active' && !u.active) return false;
      if (filter === 'disabled' && u.active) return false;
      if (filter === 'admin' && u.role !== 'admin') return false;
      if (filter === 'user' && u.role !== 'user') return false;
      if (!q) return true;
      return (
        u.userId.toLowerCase().includes(q) ||
        u.name.toLowerCase().includes(q) ||
        u.designation.toLowerCase().includes(q) ||
        u.allowedTabs.some((t) => PAGE_LABEL_MAP[t].toLowerCase().includes(q))
      );
    });
  }, [users, query, filter]);

  function openCreateModal() {
    setFormError('');
    setShowPassword(false);
    setEditor({
      mode: 'create',
      userId: '',
      name: '',
      designation: '',
      password: '',
      role: 'user',
      allowedTabs: ['dashboard', 'invoices', 'payments'],
      pageModes: {},
      active: true,
    });
  }

  function openEditModal(u: UserAccount) {
    setFormError('');
    setShowPassword(false);
    setEditor({
      mode: 'edit',
      targetId: u.id,
      userId: u.userId,
      name: u.name,
      designation: u.designation,
      password: '',
      role: u.role,
      allowedTabs: u.role === 'admin' ? [...ALL_PAGE_TABS] : [...u.allowedTabs],
      pageModes: { ...(u.pageModes ?? {}) },
      active: u.active,
    });
  }

  function toggleEditorTab(tab: NavTab) {
    setEditor((prev) => {
      if (!prev || prev.role === 'admin') return prev;
      const exists = prev.allowedTabs.includes(tab);
      const next = exists
        ? prev.allowedTabs.filter((t) => t !== tab)
        : ALL_PAGE_TABS.filter((t) => t === tab || prev.allowedTabs.includes(t));
      return { ...prev, allowedTabs: next };
    });
  }

  function toggleDeskTabs(deskName: DeskGroupName) {
    setEditor((prev) => {
      if (!prev || prev.role === 'admin') return prev;
      const deskTabs = PAGE_PERMISSIONS.filter((p) => p.desk === deskName).map((p) => p.id);
      const allSelected = deskTabs.every((t) => prev.allowedTabs.includes(t));
      const next = allSelected
        ? prev.allowedTabs.filter((t) => !deskTabs.includes(t))
        : ALL_PAGE_TABS.filter((t) => deskTabs.includes(t) || prev.allowedTabs.includes(t));
      return { ...prev, allowedTabs: next };
    });
  }

  function togglePageMode(tab: NavTab) {
    setEditor((prev) => {
      if (!prev || prev.role === 'admin') return prev;
      const currentMode: PageAccessMode = prev.pageModes[tab] === 'view' ? 'view' : 'audit';
      const nextMode: PageAccessMode = currentMode === 'audit' ? 'view' : 'audit';
      return {
        ...prev,
        pageModes: { ...prev.pageModes, [tab]: nextMode },
      };
    });
  }

  function setAllSelectedMode(mode: PageAccessMode) {
    setEditor((prev) => {
      if (!prev || prev.role === 'admin') return prev;
      const nextModes = { ...prev.pageModes };
      for (const tab of prev.allowedTabs) {
        nextModes[tab] = mode;
      }
      return { ...prev, pageModes: nextModes };
    });
  }

  function handleSaveEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    setFormError('');

    if (editor.mode === 'create') {
      const res = onCreateUser({
        userId: editor.userId,
        name: editor.name,
        designation: editor.designation,
        password: editor.password,
        role: editor.role,
        allowedTabs: editor.allowedTabs,
        pageModes: editor.pageModes,
        active: editor.active,
      });
      if ('error' in res) {
        showFormError(res.error);
        return;
      }
      showNotice('ok', `User ID "${editor.userId.trim()}" created with page access.`);
      setEditor(null);
      return;
    }

    if (!editor.targetId) return;
    const res = onUpdateUser(editor.targetId, {
      userId: editor.userId,
      name: editor.name,
      designation: editor.designation,
      password: editor.password || undefined,
      role: editor.role,
      allowedTabs: editor.allowedTabs,
      pageModes: editor.pageModes,
      active: editor.active,
    });
    if ('error' in res) {
      showFormError(res.error);
      return;
    }
    showNotice('ok', `Updated User ID "${editor.userId.trim()}" and page permissions.`);
    setEditor(null);
  }

  function handleQuickToggleStatus(u: UserAccount) {
    const res = onUpdateUser(u.id, { active: !u.active });
    if ('error' in res) {
      showNotice('err', res.error);
      return;
    }
    showNotice(
      'ok',
      `User ID "${u.userId}" is now ${u.active ? 'Disabled' : 'Active'}.`,
    );
  }

  function handleConfirmDelete() {
    if (!confirmDeleteUser) return;
    const res = onDeleteUser(confirmDeleteUser.id);
    if ('error' in res) {
      showNotice('err', res.error);
    } else {
      showNotice('ok', `User ID "${confirmDeleteUser.userId}" deleted.`);
    }
    setConfirmDeleteUser(null);
  }

  return (
    <div
      className={
        embedded
          ? 'flex flex-col gap-4 w-full min-w-0'
          : 'animate-panel-in flex flex-col gap-4 w-full min-w-0 lg:flex-1 lg:min-h-0'
      }
    >
      {/* Header Banner */}
      <section className="shrink-0 bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-10 h-10 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
            <UserCog className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {embedded ? (
                <h2 className="text-[17px] font-bold tracking-tight text-[var(--ink)]">
                  ID Management &amp; Page Access
                </h2>
              ) : (
                <h1 className="text-[18px] font-bold tracking-tight text-[var(--ink)]">
                  ID Management &amp; Page Access
                </h1>
              )}
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold">
                <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                Active: {currentUser.userId}
              </span>
            </div>
            <p className="text-[12px] text-[var(--mut)] mt-0.5">
              Create login IDs and choose exactly which pages each user can view and use
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSwitchToLogin()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
            Switch / Login Screen
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Create User ID
          </button>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-[4px] text-[12px] font-semibold border ${banner.tone === 'err'
            ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
            : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
        >
          {banner.text}
        </div>
      )}

      {/* Summary Metric Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-blue-bg)] text-[var(--pastel-blue-fg)] border-b border-[var(--bd)]/70">
            Total User IDs
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {stats.total}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Registered accounts
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border-b border-[var(--bd)]/70">
            Active IDs
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--pastel-sage-fg)]">
              {stats.active}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              {stats.disabled} disabled
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] border-b border-[var(--bd)]/70">
            Full Admin IDs
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {stats.admins}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              All {ALL_PAGE_TABS.length} pages unlocked
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)] border-b border-[var(--bd)]/70">
            Custom Access IDs
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {stats.custom}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Page-restricted staff
            </div>
          </div>
        </div>
      </div>

      {/* Directory Sheet */}
      <section
        aria-label="User IDs and page permissions"
        className={`bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] shadow-xs overflow-hidden flex flex-col ${
          !embedded ? 'lg:flex-1 lg:min-h-[240px]' : ''
        }`}
      >
        <div className="shrink-0 p-4 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${users.length})` },
                { id: 'active', label: `Active (${stats.active})` },
                { id: 'disabled', label: `Disabled (${stats.disabled})` },
                { id: 'admin', label: `Admins (${stats.admins})` },
                { id: 'user', label: `Custom Users (${stats.custom})` },
              ] as Array<{ id: DirectoryFilter; label: string }>
            ).map((pill) => {
              const isSelected = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-[4px] text-[11px] font-semibold border transition-colors cursor-pointer ${isSelected
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-soft-fg)] font-bold'
                    : 'bg-[var(--in)] border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--hov)]'
                    }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search User ID, name, page..."
              className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] pl-8 pr-3 py-1.5 text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)]"
            />
          </div>
        </div>

        <div
          className={`${
            embedded
              ? 'max-h-[430px]'
              : 'max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0'
          } overflow-auto sheet-scroll`}
        >
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="sticky top-0 z-20 [background:var(--th-surface)] text-[var(--th-text)] shadow-[inset_0_-1px_0_var(--bd)]">
              <tr className="text-[10.5px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4">User ID</th>
                <th className="py-3 px-3">Name &amp; Role</th>
                <th className="py-3 px-3">Access Type</th>
                <th className="py-3 px-3">Allowed Pages</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-3">Last Login</th>
                <th className="py-3 px-4 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bd)] text-[12px]">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[var(--mut)]">
                    No matching User IDs found.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-[var(--hov)] transition-colors align-top"
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] font-mono font-bold text-[11.5px] text-[var(--ink)]">
                            {u.userId}
                          </span>
                          {isSelf && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[10px] font-bold">
                              You
                            </span>
                          )}
                          {u.isPrimary && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              Root
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-bold text-[var(--ink)]">{u.name}</div>
                        <div className="text-[11px] text-[var(--mut)]">{u.designation}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {u.role === 'admin' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--in)] border border-[var(--bd)] text-[var(--ink2)] text-[11px] font-semibold">
                            <Shield className="w-3 h-3" aria-hidden="true" />
                            Custom ({u.allowedTabs.length} pages)
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[320px]">
                        <div className="flex flex-wrap gap-1">
                          {u.role === 'admin' ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold">
                              All {ALL_PAGE_TABS.length} Pages (Full Dashboard)
                            </span>
                          ) : (
                            u.allowedTabs.map((tab) => {
                              const isViewOnly = u.pageModes?.[tab] === 'view';
                              return (
                                <span
                                  key={tab}
                                  className="px-2 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[10.5px] font-semibold"
                                >
                                  {PAGE_LABEL_MAP[tab]}
                                  {isViewOnly ? ' (View)' : ''}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleQuickToggleStatus(u)}
                          disabled={isSelf}
                          title={
                            isSelf
                              ? 'Currently signed in account'
                              : `Click to ${u.active ? 'disable' : 'activate'} this User ID`
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${isSelf ? 'opacity-80 cursor-default' : 'cursor-pointer'
                            } ${u.active
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 hover:bg-rose-500/25'
                            }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${u.active ? 'bg-emerald-500' : 'bg-rose-500'
                              }`}
                          />
                          {u.active ? 'Active' : 'Disabled'}
                        </button>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-[11px] text-[var(--mut)] font-num">
                        {formatStamp(u.lastLoginAt)}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            Edit / Access
                          </button>

                          {!isSelf && u.active && (
                            <button
                              type="button"
                              onClick={() => onSwitchToLogin(u.userId)}
                              title={`Sign out and login as ${u.userId}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-soft-fg)] text-[11px] font-semibold text-[var(--ink2)] transition-colors cursor-pointer"
                            >
                              <LogIn className="w-3 h-3" aria-hidden="true" />
                              Login
                            </button>
                          )}

                          {!u.isPrimary && !isSelf && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUser(u)}
                              aria-label={`Delete user ${u.userId}`}
                              className="p-1.5 rounded-[4px] border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create / Edit User ID & Page Access Modal */}
      {editor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="id-editor-title"
            onClick={() => setEditor(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              ref={editorScrollRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[92vh] overflow-y-auto sheet-scroll rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-2xl animate-panel-in"
            >
              <div className="sticky top-0 z-10 bg-[var(--panel)] px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
                    {editor.mode === 'create' ? (
                      <Plus className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <h2 id="id-editor-title" className="text-[16px] font-bold text-[var(--ink)]">
                      {editor.mode === 'create'
                        ? 'Create New User ID & Page Access'
                        : `Edit ID: ${editor.userId}`}
                    </h2>
                    <p className="text-[11px] text-[var(--mut)]">
                      Set login credentials and choose exactly which pages this ID can access
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveEditor} className="p-5 space-y-4">
                {formError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-[4px] bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[12px] font-semibold"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="uid-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      User ID (Login Username) *
                    </label>
                    <input
                      id="uid-input"
                      type="text"
                      value={editor.userId}
                      onChange={(e) =>
                        setEditor((prev) => (prev ? { ...prev, userId: e.target.value } : prev))
                      }
                      placeholder="e.g. RAHUL01 or STAFF_AC"
                      autoFocus
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-mono font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="uname-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Full Name *
                    </label>
                    <input
                      id="uname-input"
                      type="text"
                      value={editor.name}
                      onChange={(e) =>
                        setEditor((prev) => (prev ? { ...prev, name: e.target.value } : prev))
                      }
                      placeholder="e.g. Rahul Sharma"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="urole-title-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Designation / Department
                    </label>
                    <input
                      id="urole-title-input"
                      type="text"
                      value={editor.designation}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, designation: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. Billing Operator"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="upass-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      {editor.mode === 'create'
                        ? 'Password / PIN * (min 4 chars)'
                        : 'New Password / PIN (leave blank to keep)'}
                    </label>
                    <div className="relative">
                      <input
                        id="upass-input"
                        type={showPassword ? 'text' : 'password'}
                        value={editor.password}
                        onChange={(e) =>
                          setEditor((prev) =>
                            prev ? { ...prev, password: e.target.value } : prev,
                          )
                        }
                        placeholder={
                          editor.mode === 'create' ? 'Enter password' : 'Unchanged if blank'
                        }
                        className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] pl-3 pr-9 py-2 text-[12.5px] text-[var(--ink)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Role & Active Switch */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11.5px] font-semibold text-[var(--ink2)] mb-1.5">
                      Access Level
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[4px] bg-[var(--in)] border border-[var(--bd)]">
                      <button
                        type="button"
                        onClick={() =>
                          setEditor((prev) => (prev ? { ...prev, role: 'user' } : prev))
                        }
                        className={`py-1.5 px-2.5 rounded-[4px] text-[11.5px] font-semibold transition-colors cursor-pointer ${editor.role === 'user'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-2xs'
                          : 'text-[var(--mut)] hover:text-[var(--ink)]'
                          }`}
                      >
                        Custom Pages
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditor((prev) =>
                            prev
                              ? { ...prev, role: 'admin', allowedTabs: [...ALL_PAGE_TABS] }
                              : prev,
                          )
                        }
                        className={`py-1.5 px-2.5 rounded-[4px] text-[11.5px] font-semibold transition-colors cursor-pointer ${editor.role === 'admin'
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-bold shadow-2xs'
                          : 'text-[var(--mut)] hover:text-[var(--ink)]'
                          }`}
                      >
                        Full Admin
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11.5px] font-semibold text-[var(--ink2)] mb-1.5">
                      ID Status
                    </div>
                    <label className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] cursor-pointer">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink)]">
                        <UserCheck className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />
                        {editor.active ? 'Active (Login Enabled)' : 'Disabled (Blocked)'}
                      </span>
                      <input
                        type="checkbox"
                        checked={editor.active}
                        onChange={(e) =>
                          setEditor((prev) =>
                            prev ? { ...prev, active: e.target.checked } : prev,
                          )
                        }
                        className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>

                {/* Page Permissions Matrix */}
                <div className="pt-1 border-t border-[var(--bd)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <div>
                      <h3 className="text-[13px] font-bold text-[var(--ink)]">
                        Page Access Permissions ({editor.role === 'admin' ? ALL_PAGE_TABS.length : editor.allowedTabs.length}/{ALL_PAGE_TABS.length})
                      </h3>
                      <p className="text-[11px] text-[var(--mut)]">
                        {editor.role === 'admin'
                          ? 'Full Admin IDs automatically get access to every page.'
                          : 'Select exactly which pages this User ID can see and open.'}
                      </p>
                    </div>

                    {editor.role === 'user' && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAllSelectedMode('view')}
                          className="px-2.5 py-1 rounded-[4px] bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/30 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300 cursor-pointer"
                        >
                          Mode: View Only
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllSelectedMode('audit')}
                          className="px-2.5 py-1 rounded-[4px] bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-[10.5px] font-semibold text-emerald-800 dark:text-emerald-300 cursor-pointer"
                        >
                          Mode: View &amp; Audit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor((prev) =>
                              prev ? { ...prev, allowedTabs: [...ALL_PAGE_TABS] } : prev,
                            )
                          }
                          className="px-2.5 py-1 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink)] cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor((prev) =>
                              prev ? { ...prev, allowedTabs: [] } : prev,
                            )
                          }
                          className="px-2.5 py-1 rounded-[4px] bg-[var(--in)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {editor.role === 'user' && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-3">
                      <span className="text-[10.5px] font-semibold text-[var(--mut)] mr-1">
                        Quick Presets:
                      </span>
                      {ACCESS_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setEditor((prev) =>
                              prev ? { ...prev, allowedTabs: [...preset.tabs] } : prev,
                            )
                          }
                          className="px-2.5 py-1 rounded-full bg-[var(--in)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-soft-fg)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink2)] transition-colors cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-4">
                    {DESK_ORDER.map((deskName) => {
                      const deskPages = PAGE_PERMISSIONS.filter((p) => p.desk === deskName);
                      if (deskPages.length === 0) return null;
                      const deskSelectedCount =
                        editor.role === 'admin'
                          ? deskPages.length
                          : deskPages.filter((p) => editor.allowedTabs.includes(p.id)).length;
                      const allDeskSelected = deskSelectedCount === deskPages.length;

                      // Preserve exact order of Main Headings (sections) inside this Desk
                      const sectionsInDesk: string[] = [];
                      for (const p of deskPages) {
                        if (!sectionsInDesk.includes(p.section)) {
                          sectionsInDesk.push(p.section);
                        }
                      }

                      return (
                        <div
                          key={deskName}
                          className="rounded-[6px] border border-[var(--bd)] bg-[var(--panel)] overflow-hidden"
                        >
                          {/* Desk Name Header */}
                          <div className="px-3.5 py-2.5 bg-[var(--in)] border-b border-[var(--bd)] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[12px] font-extrabold uppercase tracking-wider text-[var(--ink)]">
                                {deskName}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] text-[10px] font-bold font-num">
                                {deskSelectedCount}/{deskPages.length}
                              </span>
                            </div>

                            {editor.role === 'user' && (
                              <button
                                type="button"
                                onClick={() => toggleDeskTabs(deskName)}
                                className="px-2.5 py-1 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[10.5px] font-semibold text-[var(--ink)] cursor-pointer"
                              >
                                {allDeskSelected ? 'Clear Desk' : 'Select Desk'}
                              </button>
                            )}
                          </div>

                          {/* Main Headings -> Sub Headings (Pages) */}
                          <div className="p-3 space-y-3">
                            {sectionsInDesk.map((sectionName) => {
                              const sectionPages = deskPages.filter(
                                (p) => p.section === sectionName,
                              );
                              return (
                                <div key={sectionName} className="space-y-1.5">
                                  {sectionName !== deskName && (
                                    <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--mut)] px-0.5">
                                      {sectionName}
                                    </div>
                                  )}

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {sectionPages.map((page) => {
                                      const PageIcon = PAGE_ICON_MAP[page.id];
                                      const checked =
                                        editor.role === 'admin' ||
                                        editor.allowedTabs.includes(page.id);
                                      const disabled = editor.role === 'admin';
                                      const pageMode: PageAccessMode =
                                        editor.role === 'admin'
                                          ? 'audit'
                                          : editor.pageModes[page.id] === 'view'
                                            ? 'view'
                                            : 'audit';

                                      return (
                                        <div
                                          key={page.id}
                                          role="button"
                                          tabIndex={disabled ? -1 : 0}
                                          aria-disabled={disabled}
                                          aria-pressed={checked}
                                          onClick={() => {
                                            if (!disabled) toggleEditorTab(page.id);
                                          }}
                                          onKeyDown={(ev) => {
                                            if (!disabled && (ev.key === 'Enter' || ev.key === ' ')) {
                                              ev.preventDefault();
                                              toggleEditorTab(page.id);
                                            }
                                          }}
                                          className={`text-left rounded-[4px] p-2.5 border flex items-start gap-2.5 transition-all ${
                                            disabled
                                              ? 'cursor-default opacity-85'
                                              : 'cursor-pointer'
                                          } ${
                                            checked
                                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] shadow-2xs'
                                              : 'bg-[var(--in)] border-[var(--bd)] hover:bg-[var(--hov)]'
                                          }`}
                                        >
                                          <span
                                            className={`w-7 h-7 rounded-[4px] grid place-items-center shrink-0 ${
                                              checked
                                                ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                                                : 'bg-[var(--panel)] border border-[var(--bd)] text-[var(--mut)]'
                                            }`}
                                          >
                                            <PageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                          </span>

                                          <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between gap-2">
                                              <span className="text-[12px] font-bold text-[var(--ink)] truncate">
                                                {page.label}
                                              </span>
                                              <div className="flex items-center gap-1.5 shrink-0">
                                                {checked && (
                                                  <button
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={(ev) => {
                                                      ev.stopPropagation();
                                                      if (!disabled) togglePageMode(page.id);
                                                    }}
                                                    title={
                                                      disabled
                                                        ? 'Admin has full View & Audit access'
                                                        : 'Click to switch between View Only and View & Audit'
                                                    }
                                                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-colors ${
                                                      disabled ? 'cursor-default' : 'cursor-pointer'
                                                    } ${
                                                      pageMode === 'view'
                                                        ? 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300'
                                                        : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-800 dark:text-emerald-300'
                                                    }`}
                                                  >
                                                    {pageMode === 'view' ? 'View Only' : 'View & Audit'}
                                                  </button>
                                                )}
                                                <span
                                                  className={`w-4 h-4 rounded grid place-items-center shrink-0 border ${
                                                    checked
                                                      ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                                                      : 'bg-[var(--panel)] border-[var(--bd)]'
                                                  }`}
                                                >
                                                  {checked && (
                                                    <Check className="w-3 h-3" aria-hidden="true" />
                                                  )}
                                                </span>
                                              </div>
                                            </div>
                                            <p className="text-[10.5px] text-[var(--mut)] mt-0.5 leading-snug">
                                              {page.description}
                                            </p>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-[var(--bd)] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="px-4 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold shadow-xs cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {editor.mode === 'create' ? 'Create User ID' : 'Save Access Changes'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* Delete Confirmation Modal */}
      {confirmDeleteUser &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-uid-title"
            onClick={() => setConfirmDeleteUser(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-2xl animate-panel-in"
            >
              <h2 id="delete-uid-title" className="text-[15px] font-bold text-[var(--ink)]">
                Delete User ID &ldquo;{confirmDeleteUser.userId}&rdquo;?
              </h2>
              <p className="text-[12px] text-[var(--mut)] mt-1">
                {confirmDeleteUser.name} ({confirmDeleteUser.designation}) will immediately lose
                dashboard sign-in access.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteUser(null)}
                  className="px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="px-3.5 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-bold cursor-pointer"
                >
                  Delete ID
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
