import { useRef, useState } from 'react';
import {
  Building2,
  Check,
  Cloud,
  Download,
  Globe,
  Palette,
  Percent,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
  UserCog,
} from 'lucide-react';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  type AppSettings,
  type FxRateMap,
} from '../utils/appSettings.ts';
import {
  formatFYShort,
  formatNumberIN,
  invoicesToCsv,
} from '../utils/invoiceMetrics.ts';
import type {
  CreateUserInput,
  UpdateUserInput,
  UserAccount,
} from '../utils/userAccess.ts';
import { IdManagementView } from './IdManagementView.tsx';

export type ThemeMode = 'violet' | 'sage' | 'ocean' | 'rosewood';

interface SettingsIdManagementProps {
  users: UserAccount[];
  currentUser: UserAccount;
  onCreateUser: (input: CreateUserInput) => { ok: true } | { ok: false; error: string };
  onUpdateUser: (
    targetId: string,
    patch: UpdateUserInput,
  ) => { ok: true } | { ok: false; error: string };
  onDeleteUser: (targetId: string) => { ok: true } | { ok: false; error: string };
  onSwitchToLogin: (prefillUserId?: string) => void;
}

interface SettingsViewProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  financialYears: string[];
  invoices: InvoiceRecord[];
  isCustomized: boolean;
  onResetInvoices: () => void;
  onImportInvoices: (records: InvoiceRecord[]) => void;
  canManageIds?: boolean;
  onOpenIdManagement?: () => void;
  idManagement?: SettingsIdManagementProps;
  sheetConfigured?: boolean;
  sheetSyncPending?: boolean;
  lastSyncedAt?: string | null;
  isSyncingSheet?: boolean;
  onPullSheet?: () => void;
  onPushSheet?: () => void;
}

const THEME_CARDS: Array<{
  id: ThemeMode;
  label: string;
  desc: string;
  swatches: [string, string, string];
}> = [
    {
      id: 'violet',
      label: 'Royal Violet',
      desc: 'Deep dark royal purple frame & crisp white ledger',
      swatches: ['#27125c', '#f4f6fa', '#f5c443'],
    },
    {
      id: 'sage',
      label: 'Sage Planner',
      desc: 'Botanical frame & warm pastel sheet',
      swatches: ['#3e5737', '#eae6dc', '#85af78'],
    },
    {
      id: 'ocean',
      label: 'Midnight Sapphire',
      desc: 'Deep sapphire frame & cool ivory ledger',
      swatches: ['#1a3b6e', '#eff3f8', '#f2c744'],
    },
    {
      id: 'rosewood',
      label: 'Plum & Champagne',
      desc: 'Rosewood plum frame & champagne sheet',
      swatches: ['#5e2c42', '#f4efee', '#f2c744'],
    },
  ];

export function SettingsView({
  theme,
  onThemeChange,
  settings,
  onUpdateSettings,
  financialYears,
  invoices,
  isCustomized,
  onResetInvoices,
  onImportInvoices,
  canManageIds = false,
  onOpenIdManagement,
  idManagement,
  sheetConfigured = false,
  sheetSyncPending = false,
  lastSyncedAt = null,
  isSyncingSheet = false,
  onPullSheet,
  onPushSheet,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedMsg, setSavedMsg] = useState('');
  const [backupError, setBackupError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  function showNotice(msg: string) {
    setSavedMsg(msg);
    setBackupError('');
    window.setTimeout(() => setSavedMsg(''), 2500);
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = normalizeSettings(draft);
    setDraft(cleaned);
    onUpdateSettings(cleaned);
    showNotice('Settings saved and applied across all tabs.');
  }

  function handleResetDefaults() {
    setDraft(DEFAULT_SETTINGS);
    onUpdateSettings(DEFAULT_SETTINGS);
    showNotice('Preferences restored to defaults.');
  }

  function handleFxChange(code: keyof FxRateMap, raw: string) {
    const num = Number(raw);
    setDraft((prev) => ({
      ...prev,
      fxRates: {
        ...prev.fxRates,
        [code]: Number.isFinite(num) && num > 0 ? num : 0,
      },
    }));
  }

  function handleExportCsv() {
    const csv = invoicesToCsv(invoices);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rashmi-supply-full-backup-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: draft,
      invoices,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rashmi-supply-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        settings?: unknown;
        invoices?: unknown;
      };
      if (parsed.settings) {
        const nextSettings = normalizeSettings(parsed.settings);
        setDraft(nextSettings);
        onUpdateSettings(nextSettings);
      }
      if (Array.isArray(parsed.invoices) && parsed.invoices.length > 0) {
        const first = parsed.invoices[0] as Partial<InvoiceRecord>;
        if (
          typeof first.id === 'string' &&
          typeof first.date === 'string' &&
          typeof first.grossValue === 'number'
        ) {
          onImportInvoices(parsed.invoices as InvoiceRecord[]);
          showNotice(
            `Imported ${formatNumberIN(parsed.invoices.length)} invoices and preferences.`,
          );
          return;
        }
      }
      setBackupError('Backup file is missing valid invoice records.');
    } catch {
      setBackupError('Could not read JSON backup file. Please verify the file format.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="animate-panel-in flex flex-col gap-4 w-full min-w-0">
      {/* Top Header Bar */}
      <section className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <h1 className="text-[19px] font-bold tracking-tight text-[var(--ink)]">
            Workspace Settings
          </h1>
          <p className="text-[12px] text-[var(--mut)] mt-0.5">
            Configure theme, organization profile, default GST/TDS rates, FX calculator rates, and ID permissions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedMsg && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11.5px] font-semibold">
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              {savedMsg}
            </span>
          )}
          {canManageIds && (
            <button
              type="button"
              onClick={() => {
                if (idManagement) {
                  document
                    .getElementById('settings-id-management')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                } else {
                  onOpenIdManagement?.();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] hover:opacity-90 text-[12px] font-bold transition-opacity cursor-pointer"
            >
              <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
              ID Management
            </button>
          )}
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Defaults
          </button>
          <button
            type="submit"
            form="workspace-settings-form"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            Save Settings
          </button>
        </div>
      </section>

      {canManageIds && idManagement && (
        <section id="settings-id-management" aria-label="User ID management and page access">
          <IdManagementView {...idManagement} embedded />
        </section>
      )}

      <form
        id="workspace-settings-form"
        onSubmit={handleSave}
        className="flex flex-col gap-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Theme & Workspace */}
          <section
            aria-label="Appearance and workspace"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col gap-4 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
                <Palette className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                  Appearance &amp; Startup
                </h2>
                <p className="text-[11px] text-[var(--mut)]">
                  Applies immediately across all dashboard tabs
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_CARDS.map((card) => {
                const active = theme === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onThemeChange(card.id)}
                    aria-pressed={active}
                    className={`text-left rounded-[4px] p-3 border transition-all cursor-pointer ${active
                      ? 'border-[#f2c744] bg-[var(--hov)] ring-2 ring-[#f2c744]/35'
                      : 'border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)]'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1">
                        {card.swatches.map((hex) => (
                          <span
                            key={hex}
                            style={{ backgroundColor: hex }}
                            className="w-3.5 h-3.5 rounded-full border border-black/10"
                          />
                        ))}
                      </div>
                      {active && (
                        <Check
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="text-[12px] font-bold text-[var(--ink)]">
                      {card.label}
                    </div>
                    <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
                      {card.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="settings-default-fy"
                className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1.5"
              >
                Default Startup Financial Year
              </label>
              <select
                id="settings-default-fy"
                value={draft.defaultFY}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, defaultFY: e.target.value }))
                }
                className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-medium text-[var(--ink)] cursor-pointer"
              >
                <option value="ALL" className="bg-[var(--panel)] text-[var(--ink)]">
                  All Years
                </option>
                {financialYears.map((fy) => (
                  <option
                    key={fy}
                    value={fy}
                    className="bg-[var(--panel)] text-[var(--ink)]"
                  >
                    {formatFYShort(fy)}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Company Profile */}
          <section
            aria-label="Company profile settings"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col gap-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
                <Building2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                  Dashboard Profile &amp; Branding
                </h2>
                <p className="text-[11px] text-[var(--mut)]">
                  Displayed in browser title and sidebar brand
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-org-name"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Dashboard Name
                </label>
                <input
                  id="settings-org-name"
                  type="text"
                  value={draft.organizationName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, organizationName: e.target.value }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-owner-name"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Profile Name
                </label>
                <input
                  id="settings-owner-name"
                  type="text"
                  value={draft.ownerName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, ownerName: e.target.value }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-subtitle"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Role / Subtitle
                </label>
                <input
                  id="settings-subtitle"
                  type="text"
                  value={draft.ledgerSubtitle}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, ledgerSubtitle: e.target.value }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-tagline"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  Dashboard Tagline
                </label>
                <input
                  id="settings-tagline"
                  type="text"
                  value={draft.tagline}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, tagline: e.target.value }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                />
              </div>
            </div>
          </section>

          {/* Tax Defaults */}
          <section
            aria-label="Tax calculation defaults"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col gap-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
                <Percent className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                  Tax &amp; Invoice Defaults
                </h2>
                <p className="text-[11px] text-[var(--mut)]">
                  Used automatically when adding new sale invoices and in Pending Payment calculator
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="settings-cgst"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  CGST (%)
                </label>
                <input
                  id="settings-cgst"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.cgstRate}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, cgstRate: Number(e.target.value) }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-sgst"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  SGST (%)
                </label>
                <input
                  id="settings-sgst"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.sgstRate}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, sgstRate: Number(e.target.value) }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="settings-tds"
                  className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                >
                  TDS (%)
                </label>
                <input
                  id="settings-tds"
                  type="number"
                  min="0"
                  step="0.01"
                  value={draft.tdsRate}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, tdsRate: Number(e.target.value) }))
                  }
                  className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                />
              </div>
            </div>
          </section>

          {/* FX Rates */}
          <section
            aria-label="FX indicative conversion rates"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col gap-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
                <Globe className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                  Indicative FX Rates (₹ per unit)
                </h2>
                <p className="text-[11px] text-[var(--mut)]">
                  Powers the FX converter on the Pending Payment view
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(['USD', 'GBP', 'EUR', 'AED'] as Array<keyof FxRateMap>).map((code) => (
                <div key={code}>
                  <label
                    htmlFor={`settings-fx-${code}`}
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    1 {code} (₹)
                  </label>
                  <input
                    id={`settings-fx-${code}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={draft.fxRates[code]}
                    onChange={(e) => handleFxChange(code, e.target.value)}
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                  />
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Google Sheet Connector Status & Sync */}
          <section
            aria-label="Google Sheet auto-save and sync"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col justify-between gap-3.5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-[4px] bg-[var(--in)] border border-[var(--bd)] grid place-items-center text-[var(--ink)]">
                  <Cloud className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                    Google Sheet Auto-Save (Sale A/C)
                  </h2>
                  <p className="text-[11px] text-[var(--mut)]">
                    Every new invoice, edit, delete &amp; payment syncs automatically via backend .env
                  </p>
                </div>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 ${
                  !sheetConfigured
                    ? 'bg-[var(--in)] text-[var(--mut)] border border-[var(--bd)]'
                    : sheetSyncPending
                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {!sheetConfigured
                  ? 'Not Configured'
                  : sheetSyncPending
                    ? 'Sync Pending'
                    : 'Connected'}
              </span>
            </div>

            <div className="text-[11.5px] text-[var(--mut)] space-y-1">
              <div>
                Connector script:{' '}
                <code className="px-1.5 py-0.5 rounded bg-[var(--in)] border border-[var(--bd)] text-[var(--ink)]">
                  google-apps-script/Code.gs
                </code>
              </div>
              {lastSyncedAt && (
                <div>
                  Last synced:{' '}
                  <strong className="font-num text-[var(--ink)]">
                    {new Date(lastSyncedAt).toLocaleString()}
                  </strong>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!sheetConfigured || isSyncingSheet}
                onClick={() => onPullSheet?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Pull Latest from Sheet
              </button>

              <button
                type="button"
                disabled={!sheetConfigured || isSyncingSheet}
                onClick={() => onPushSheet?.()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Push All ({formatNumberIN(invoices.length)}) to Sheet
              </button>
            </div>
          </section>

          {/* Backup, Export & Reset */}
          <section
            aria-label="Data backup and reset"
            className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] p-5 flex flex-col justify-between gap-3.5 shadow-xs"
          >
            <div>
              <h2 className="text-[14.5px] font-bold text-[var(--ink)]">
                Data Backup, Import &amp; Reset
              </h2>
              <p className="text-[11.5px] text-[var(--mut)] mt-0.5">
                Currently managing{' '}
                <strong className="font-num text-[var(--ink)]">
                  {formatNumberIN(invoices.length)}
                </strong>{' '}
                invoices ({isCustomized ? 'customized locally in browser' : 'default bundled ledger'})
              </p>
            </div>

            {backupError && (
              <div className="px-3 py-2 rounded-[4px] bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[12px] font-semibold">
                {backupError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export All CSV
              </button>

              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export JSON Backup
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Import JSON Backup
              </button>

              {isCustomized && (
                <button
                  type="button"
                  onClick={() => {
                    onResetInvoices();
                    showNotice('Invoice ledger restored to bundled dataset.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Custom Invoices
                </button>
              )}
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}
