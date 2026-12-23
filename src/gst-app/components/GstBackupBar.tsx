import { useEffect, useRef, useState } from 'react';
import { Database, Download, Upload } from 'lucide-react';

const EXACT_GST_KEYS = [
  'gstr1_register_v4',
  'itc_register_v1',
  'rcm_register_v1',
  'gstr2b_register_v1',
  'gstr1_lock_v1',
  'gst_reco_locks_v1',
  'gst_reco_audit_v1',
  'gst_reco_audit_notes_v1',
  'gst_old_itc_pool_v2',
  'gst_settings_v1',
  'gst_steps_v1',
  'gst_active_fy',
  'gst_active_month',
  'gst_active_group',
  'gst_reversal_rule37_v1',
  'gst_reversal_rule37a_v1',
  'gst_reversal_sec17_5_v1',
  'gst_gstr9_filing_dates_v1',
];

const PREFIX_GST_KEYS = [
  'gst_reversal_rule42_43_v1_',
  'gst_opening_ledgers_v1_',
  'gst_books_tie_out_v1_',
  'gst_exposure_dates_v1_',
  'gst_return_filing_tracker_v1_',
];

function isGstStorageKey(key: string): boolean {
  return (
    EXACT_GST_KEYS.includes(key) ||
    PREFIX_GST_KEYS.some((p) => key.startsWith(p))
  );
}

interface GstBackupBarProps {
  onImported?: () => void;
  showToast?: (msg: string) => void;
  compact?: boolean;
}

/** Rule #6: Export / Import GST localStorage JSON backup cleanly without touching Orbit PayTrack data. */
export function GstBackupBar({ onImported, showToast, compact = false }: GstBackupBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [status, setStatus] = useState<string>('');

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  function handleExportBackup() {
    try {
      const entries: Record<string, string> = {};
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && isGstStorageKey(k)) {
          const val = window.localStorage.getItem(k);
          if (val !== null) entries[k] = val;
        }
      }
      const payload = {
        app: 'DataOrbit-GST-Backup',
        exportedAt: new Date().toISOString(),
        keyCount: Object.keys(entries).length,
        entries,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gst-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const msg = `Exported ${payload.keyCount} GST storage keys`;
      setStatus(msg);
      showToast?.(msg);
    } catch {
      const msg = 'Backup export failed';
      setStatus(msg);
      showToast?.(msg);
    }
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const entries: Record<string, string> =
          parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object'
            ? parsed.entries
            : parsed;

        let count = 0;
        for (const [k, v] of Object.entries(entries)) {
          if (isGstStorageKey(k) && typeof v === 'string') {
            window.localStorage.setItem(k, v);
            count += 1;
          }
        }
        window.dispatchEvent(new CustomEvent('register-synced'));
        window.dispatchEvent(new CustomEvent('old-itc-updated'));
        const msg = `Imported ${count} GST data keys cleanly`;
        setStatus(msg);
        showToast?.(msg);
        onImported?.();
      } catch {
        const msg = 'Invalid GST backup JSON file';
        setStatus(msg);
        showToast?.(msg);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  }

  if (compact) {
    return (
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="GST Backup Export / Import"
          aria-expanded={menuOpen}
          title="GST Backup (Export / Import)"
          className="w-9 h-9 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] shadow-2xs grid place-items-center transition-colors cursor-pointer"
        >
          <Database className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="GST Backup options"
            className="absolute right-0 mt-1.5 w-52 rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-lg p-1.5 z-40"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                handleExportBackup();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--hov)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>Export GST Backup</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                fileInputRef.current?.click();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] text-[12px] font-semibold text-[var(--ink)] hover:bg-[var(--hov)] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--success-fg)] shrink-0" aria-hidden="true" />
              <span>Import GST Backup</span>
            </button>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="hidden"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={handleExportBackup}
        className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] px-3 py-1.5 text-[11.5px] font-bold transition-colors cursor-pointer"
        title="Download GST localStorage data (.json) without affecting PayTrack"
      >
        <Download className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
        <span>Export GST Backup</span>
      </button>

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--panel)] hover:bg-[var(--hov)] border border-[var(--bd)] text-[var(--ink)] px-3 py-1.5 text-[11.5px] font-bold transition-colors cursor-pointer"
        title="Restore GST localStorage data (.json) from GST App"
      >
        <Upload className="w-3.5 h-3.5 text-[var(--success-fg)]" aria-hidden="true" />
        <span>Import GST Backup</span>
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
      />

      {status && (
        <span className="text-[11px] font-semibold text-[var(--mut)]">{status}</span>
      )}
    </div>
  );
}
