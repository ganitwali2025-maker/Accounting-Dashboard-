import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Eye,
  FileText,
  ImagePlus,
  Landmark,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COMPANIES } from '../data/invoicesData.ts';
import {
  BG_STATUSES,
  BG_TYPES,
  getBgDaysRemaining,
  getEffectiveBgStatus,
  isBgExpiringSoon,
  type BgEntryRecord,
  type BgStatus,
  type BgType,
  type CreateBgInput,
  type UpdateBgInput,
} from '../utils/bgDirectory.ts';
import {
  formatDateIN,
  formatExactINR,
  formatINR,
  formatNumberIN,
} from '../utils/invoiceMetrics.ts';
import { readAndPreparePoFile, type PoEntryRecord } from '../utils/poDirectory.ts';

interface BankGuaranteeViewProps {
  bgEntries: BgEntryRecord[];
  poEntries: PoEntryRecord[];
  onCreateBgEntry: (
    input: CreateBgInput,
  ) => { ok: true; created: BgEntryRecord } | { ok: false; error: string };
  onUpdateBgEntry: (
    targetId: string,
    patch: UpdateBgInput,
  ) => { ok: true; updated: BgEntryRecord } | { ok: false; error: string };
  onDeleteBgEntry: (targetId: string) => void;
}

type BgFilterScope = 'all' | 'active' | 'expiring' | 'released' | 'expired';

interface BgEditorState {
  mode: 'create' | 'edit';
  targetId?: string;
  bgNumber: string;
  issueDate: string;
  expiryDate: string;
  claimDate: string;
  partySelection: string;
  customPartyName: string;
  bankName: string;
  bgType: BgType;
  poReference: string;
  amount: string;
  marginAmount: string;
  status: BgStatus;
  notes: string;
  bgImage: string;
  bgImageName: string;
  bgImageType: string;
}

const DEFAULT_BANKS = [
  'ICICI Bank',
  'State Bank of India',
  'HDFC Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
] as const;

export function BankGuaranteeView({
  bgEntries,
  poEntries,
  onCreateBgEntry,
  onUpdateBgEntry,
  onDeleteBgEntry,
}: BankGuaranteeViewProps) {
  const [filterScope, setFilterScope] = useState<BgFilterScope>('all');
  const [partyFilter, setPartyFilter] = useState<number | 'ALL'>('ALL');
  const [query, setQuery] = useState('');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [editor, setEditor] = useState<BgEditorState | null>(null);
  const [formError, setFormError] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [previewBg, setPreviewBg] = useState<BgEntryRecord | null>(null);
  const [confirmDeleteBg, setConfirmDeleteBg] = useState<BgEntryRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const todayIso = new Date().toISOString().slice(0, 10);

  function showNotice(tone: 'ok' | 'err', text: string) {
    setBanner({ tone, text });
    window.setTimeout(() => setBanner(null), 3500);
  }

  const enrichedEntries = useMemo(
    () =>
      bgEntries
        .map((bg) => ({
          bg,
          effectiveStatus: getEffectiveBgStatus(bg, todayIso),
          daysRemaining: getBgDaysRemaining(bg.expiryDate, todayIso),
          expiringSoon: isBgExpiringSoon(bg, todayIso, 30),
        }))
        .sort((a, b) => a.bg.expiryDate.localeCompare(b.bg.expiryDate)),
    [bgEntries, todayIso],
  );

  const stats = useMemo(() => {
    let activeCount = 0;
    let activeAmount = 0;
    let expiringCount = 0;
    let releasedCount = 0;
    let expiredCount = 0;
    let activeMargin = 0;
    let withImage = 0;

    for (const item of enrichedEntries) {
      if (item.bg.bgImage) withImage += 1;
      if (item.effectiveStatus === 'Active') {
        activeCount += 1;
        activeAmount += item.bg.amount;
        activeMargin += item.bg.marginAmount;
        if (item.expiringSoon) expiringCount += 1;
      } else if (item.effectiveStatus === 'Released') {
        releasedCount += 1;
      } else {
        expiredCount += 1;
      }
    }

    return {
      total: enrichedEntries.length,
      activeCount,
      activeAmount,
      expiringCount,
      releasedCount,
      expiredCount,
      activeMargin,
      withImage,
    };
  }, [enrichedEntries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedEntries.filter(({ bg, effectiveStatus, expiringSoon }) => {
      if (partyFilter !== 'ALL' && bg.companyIndex !== partyFilter) return false;
      if (filterScope === 'active' && effectiveStatus !== 'Active') return false;
      if (filterScope === 'expiring' && !expiringSoon) return false;
      if (filterScope === 'released' && effectiveStatus !== 'Released') return false;
      if (
        filterScope === 'expired' &&
        effectiveStatus !== 'Expired' &&
        effectiveStatus !== 'Invoked'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        bg.bgNumber.toLowerCase().includes(q) ||
        bg.partyName.toLowerCase().includes(q) ||
        bg.bankName.toLowerCase().includes(q) ||
        bg.bgType.toLowerCase().includes(q) ||
        bg.poReference.toLowerCase().includes(q) ||
        bg.notes.toLowerCase().includes(q)
      );
    });
  }, [enrichedEntries, filterScope, partyFilter, query]);

  function openCreateModal() {
    const now = new Date();
    const issue = now.toISOString().slice(0, 10);
    const expiryDt = new Date(now);
    expiryDt.setFullYear(expiryDt.getFullYear() + 1);
    const expiry = expiryDt.toISOString().slice(0, 10);

    setFormError('');
    setEditor({
      mode: 'create',
      bgNumber: '',
      issueDate: issue,
      expiryDate: expiry,
      claimDate: '',
      partySelection: COMPANIES[0] ?? '__CUSTOM__',
      customPartyName: '',
      bankName: 'ICICI Bank',
      bgType: 'Performance BG',
      poReference: poEntries[0]?.poNumber ?? '',
      amount: '',
      marginAmount: '',
      status: 'Active',
      notes: '',
      bgImage: '',
      bgImageName: '',
      bgImageType: '',
    });
  }

  function openEditModal(bg: BgEntryRecord) {
    setFormError('');
    const matchedParty = COMPANIES.find(
      (c) => c.trim().toLowerCase() === bg.partyName.trim().toLowerCase(),
    );

    setEditor({
      mode: 'edit',
      targetId: bg.id,
      bgNumber: bg.bgNumber,
      issueDate: bg.issueDate,
      expiryDate: bg.expiryDate,
      claimDate: bg.claimDate,
      partySelection: matchedParty ?? '__CUSTOM__',
      customPartyName: matchedParty ? '' : bg.partyName,
      bankName: bg.bankName,
      bgType: bg.bgType,
      poReference: bg.poReference,
      amount: String(bg.amount),
      marginAmount: bg.marginAmount > 0 ? String(bg.marginAmount) : '',
      status: bg.status,
      notes: bg.notes,
      bgImage: bg.bgImage,
      bgImageName: bg.bgImageName,
      bgImageType: bg.bgImageType,
    });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    setFormError('');
    setUploadingFile(true);
    try {
      const prepared = await readAndPreparePoFile(file);
      setEditor((prev) =>
        prev
          ? {
              ...prev,
              bgImage: prepared.dataUrl,
              bgImageName: prepared.fileName,
              bgImageType: prepared.fileType,
            }
          : prev,
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to read BG document image.',
      );
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleSaveModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editor) return;
    setFormError('');

    const resolvedParty =
      editor.partySelection === '__CUSTOM__'
        ? editor.customPartyName
        : editor.partySelection;
    const amountNum = Number(editor.amount);
    const marginNum = editor.marginAmount.trim() ? Number(editor.marginAmount) : 0;

    try {
      if (editor.mode === 'create') {
        const res = onCreateBgEntry({
          bgNumber: editor.bgNumber,
          issueDate: editor.issueDate,
          expiryDate: editor.expiryDate,
          claimDate: editor.claimDate,
          partyName: resolvedParty,
          bankName: editor.bankName,
          bgType: editor.bgType,
          poReference: editor.poReference,
          amount: amountNum,
          marginAmount: marginNum,
          status: editor.status,
          notes: editor.notes,
          bgImage: editor.bgImage,
          bgImageName: editor.bgImageName,
          bgImageType: editor.bgImageType,
        });
        if ('error' in res) {
          setFormError(res.error);
          return;
        }
        setEditor(null);
        showNotice('ok', `Bank Guarantee "${res.created.bgNumber}" added.`);
        return;
      }

      if (!editor.targetId) return;
      const res = onUpdateBgEntry(editor.targetId, {
        bgNumber: editor.bgNumber,
        issueDate: editor.issueDate,
        expiryDate: editor.expiryDate,
        claimDate: editor.claimDate,
        partyName: resolvedParty,
        bankName: editor.bankName,
        bgType: editor.bgType,
        poReference: editor.poReference,
        amount: amountNum,
        marginAmount: marginNum,
        status: editor.status,
        notes: editor.notes,
        bgImage: editor.bgImage,
        bgImageName: editor.bgImageName,
        bgImageType: editor.bgImageType,
      });
      if ('error' in res) {
        setFormError(res.error);
        return;
      }
      setEditor(null);
      showNotice('ok', `Updated BG "${res.updated.bgNumber}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save Bank Guarantee.');
    }
  }

  function handleQuickReleaseToggle(bg: BgEntryRecord, effectiveStatus: BgStatus) {
    const nextStatus: BgStatus = effectiveStatus === 'Released' ? 'Active' : 'Released';
    const res = onUpdateBgEntry(bg.id, { status: nextStatus });
    if ('error' in res) {
      showNotice('err', res.error);
      return;
    }
    showNotice('ok', `BG "${bg.bgNumber}" marked as ${nextStatus}.`);
  }

  return (
    <div className="animate-panel-in flex flex-col gap-4 lg:flex-1 lg:min-h-0">
      {banner && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-xl text-[12px] font-semibold border ${
            banner.tone === 'err'
              ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border-b border-[var(--bd)]/70">
            Active BGs
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatNumberIN(stats.activeCount)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              {stats.expiringCount} expiring within 30 days
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-blue-bg)] text-[var(--pastel-blue-fg)] border-b border-[var(--bd)]/70">
            Total Active BG Value
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatINR(stats.activeAmount)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Live guarantee exposure
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] border-b border-[var(--bd)]/70">
            Margin / FD Held
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatINR(stats.activeMargin)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Across active guarantees
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)] border-b border-[var(--bd)]/70">
            Released / Closed
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--pastel-sage-fg)]">
              {formatNumberIN(stats.releasedCount)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              {stats.expiredCount} expired · {stats.withImage} BG copies saved
            </div>
          </div>
        </div>
      </div>

      {/* Main BG Register Sheet */}
      <section
        aria-label="Bank Guarantee Register"
        className="bg-[var(--panel)] border border-[var(--bd)] rounded-2xl shadow-xs overflow-hidden flex flex-col lg:flex-1 lg:min-h-[240px]"
      >
        <div className="shrink-0 p-4 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `All (${stats.total})` },
                { id: 'active', label: `Active (${stats.activeCount})` },
                { id: 'expiring', label: `Expiring 30d (${stats.expiringCount})` },
                { id: 'released', label: `Released (${stats.releasedCount})` },
                { id: 'expired', label: `Expired (${stats.expiredCount})` },
              ] as Array<{ id: BgFilterScope; label: string }>
            ).map((pill) => {
              const selected = filterScope === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterScope(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-soft-fg)] font-bold'
                      : 'bg-[var(--in)] border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--hov)]'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter by beneficiary party"
              value={partyFilter}
              onChange={(e) =>
                setPartyFilter(
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                )
              }
              className="bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
            >
              <option value="ALL" className="bg-[var(--panel)] text-[var(--ink)]">
                All Parties
              </option>
              {COMPANIES.map((c, idx) => (
                <option
                  key={c}
                  value={idx}
                  className="bg-[var(--panel)] text-[var(--ink)]"
                >
                  {c}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-52">
              <Search
                className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search BG No, Bank, PO..."
                className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl pl-8 pr-3 py-1.5 text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)]"
              />
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add BG
            </button>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <div className="py-12 px-6 text-center flex flex-col items-center gap-2.5">
            <span className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="text-[14.5px] font-bold text-[var(--ink)]">
              {bgEntries.length === 0
                ? 'No Bank Guarantees Recorded Yet'
                : 'No matching Bank Guarantees found'}
            </div>
            <p className="text-[12px] text-[var(--mut)] max-w-md">
              {bgEntries.length === 0
                ? 'Click "+ Add BG" to record BG No, Issuing Bank, Party Name, BG Amount, Margin FD, Expiry Date & upload scanned BG Copy.'
                : 'Try clearing your search or selecting All status tabs.'}
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add Bank Guarantee
            </button>
          </div>
        ) : (
          <div className="max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto sheet-scroll">
            <table className="w-full text-left border-collapse min-w-[1040px]">
              <thead className="sticky top-0 z-20 [background:var(--th-surface)] text-[var(--th-text)] shadow-[inset_0_-1px_0_var(--bd)]">
                <tr className="text-[10.5px] font-bold uppercase tracking-wider">
                  <th className="py-3 px-4">Issue Date</th>
                  <th className="py-3 px-3">BG No</th>
                  <th className="py-3 px-3">Party / Beneficiary</th>
                  <th className="py-3 px-3">Bank &amp; Type</th>
                  <th className="py-3 px-3">PO / Ref</th>
                  <th className="py-3 px-3 text-right">BG Amount (₹)</th>
                  <th className="py-3 px-3 text-right">Margin / FD</th>
                  <th className="py-3 px-3">Expiry &amp; Days</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3">BG Copy</th>
                  <th className="py-3 px-4 text-right">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {filteredEntries.map(
                  ({ bg, effectiveStatus, daysRemaining, expiringSoon }) => (
                    <tr
                      key={bg.id}
                      className="hover:bg-[var(--hov)] transition-colors align-middle"
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-num text-[var(--ink2)]">
                        {formatDateIN(bg.issueDate)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-[var(--ink)]">
                          {bg.bgNumber}
                        </span>
                        {bg.notes && (
                          <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[160px]">
                            {bg.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[210px]">
                        <div className="font-semibold text-[var(--ink)] truncate">
                          {bg.partyName}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-[var(--ink)] flex items-center gap-1">
                          <Landmark className="w-3 h-3 text-[var(--mut)] shrink-0" aria-hidden="true" />
                          <span>{bg.bankName}</span>
                        </div>
                        <div className="text-[10.5px] text-[var(--mut)]">{bg.bgType}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap font-mono text-[11.5px] text-[var(--ink2)]">
                        {bg.poReference || '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num font-extrabold text-[var(--ink)]">
                        {formatExactINR(bg.amount)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num text-[var(--ink2)]">
                        {bg.marginAmount > 0 ? formatExactINR(bg.marginAmount) : '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-num font-semibold text-[var(--ink)]">
                          {formatDateIN(bg.expiryDate)}
                        </div>
                        {effectiveStatus === 'Active' && (
                          <div
                            className={`text-[10.5px] font-num font-semibold ${
                              expiringSoon
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-[var(--mut)]'
                            }`}
                          >
                            {daysRemaining} days left
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleQuickReleaseToggle(bg, effectiveStatus)}
                          title="Click to toggle Released / Active status"
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition-colors cursor-pointer ${
                            effectiveStatus === 'Released'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : effectiveStatus === 'Expired' ||
                                  effectiveStatus === 'Invoked'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : expiringSoon
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-[var(--accent-soft)] text-[var(--accent-soft-fg)]'
                          }`}
                        >
                          {effectiveStatus}
                        </button>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {bg.bgImage ? (
                          <button
                            type="button"
                            onClick={() => setPreviewBg(bg)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] border border-[var(--accent-border)]/45 hover:opacity-90 text-[11px] font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View BG Copy
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(bg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            Upload
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(bg)}
                            aria-label={`Edit BG ${bg.bgNumber}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteBg(bg)}
                            aria-label={`Delete BG ${bg.bgNumber}`}
                            className="p-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit BG Modal */}
      {editor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bg-editor-title"
            onClick={() => setEditor(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[92vh] overflow-y-auto sheet-scroll rounded-2xl bg-[var(--panel)] border border-[var(--bd)] shadow-2xl animate-panel-in"
            >
              <div className="sticky top-0 z-10 bg-[var(--panel)] px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="bg-editor-title" className="text-[16px] font-bold text-[var(--ink)]">
                      {editor.mode === 'create'
                        ? 'Add Bank Guarantee (BG)'
                        : `Edit BG: ${editor.bgNumber}`}
                    </h2>
                    <p className="text-[11px] text-[var(--mut)]">
                      Record BG details, expiry tracking, margin deposit &amp; scanned BG copy
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  aria-label="Close BG modal"
                  className="p-1.5 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="p-5 space-y-3.5">
                {formError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-[12px] font-semibold"
                  >
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="bg-num-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      BG No *
                    </label>
                    <input
                      id="bg-num-input"
                      type="text"
                      value={editor.bgNumber}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, bgNumber: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. 0004BGR0012426"
                      autoFocus
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] font-mono font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bg-type-select"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      BG Type
                    </label>
                    <select
                      id="bg-type-select"
                      value={editor.bgType}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, bgType: e.target.value as BgType } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)] cursor-pointer"
                    >
                      {BG_TYPES.map((t) => (
                        <option
                          key={t}
                          value={t}
                          className="bg-[var(--panel)] text-[var(--ink)]"
                        >
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="bg-issue-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Issue Date *
                    </label>
                    <input
                      id="bg-issue-input"
                      type="date"
                      value={editor.issueDate}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, issueDate: e.target.value } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-num text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bg-expiry-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Expiry Date *
                    </label>
                    <input
                      id="bg-expiry-input"
                      type="date"
                      value={editor.expiryDate}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, expiryDate: e.target.value } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-num text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bg-claim-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Claim Date (Opt)
                    </label>
                    <input
                      id="bg-claim-input"
                      type="date"
                      value={editor.claimDate}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, claimDate: e.target.value } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12px] font-num text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="bg-party-select"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Party / Beneficiary Name *
                  </label>
                  <select
                    id="bg-party-select"
                    value={editor.partySelection}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, partySelection: e.target.value } : prev,
                      )
                    }
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)] cursor-pointer"
                  >
                    {COMPANIES.map((c) => (
                      <option
                        key={c}
                        value={c}
                        className="bg-[var(--panel)] text-[var(--ink)]"
                      >
                        {c}
                      </option>
                    ))}
                    <option
                      value="__CUSTOM__"
                      className="bg-[var(--panel)] text-[var(--ink)]"
                    >
                      + Enter Custom Party Name...
                    </option>
                  </select>

                  {editor.partySelection === '__CUSTOM__' && (
                    <input
                      type="text"
                      aria-label="Custom Beneficiary Name"
                      value={editor.customPartyName}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, customPartyName: e.target.value } : prev,
                        )
                      }
                      placeholder="Type party / beneficiary name"
                      className="mt-2 w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="bg-bank-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Issuing Bank *
                    </label>
                    <input
                      id="bg-bank-input"
                      list="bg-bank-suggestions"
                      type="text"
                      value={editor.bankName}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, bankName: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. ICICI Bank"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                    <datalist id="bg-bank-suggestions">
                      {DEFAULT_BANKS.map((bank) => (
                        <option key={bank} value={bank} />
                      ))}
                    </datalist>
                  </div>

                  <div>
                    <label
                      htmlFor="bg-po-ref-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Linked PO / Contract No (Opt)
                    </label>
                    <input
                      id="bg-po-ref-input"
                      list="bg-po-suggestions"
                      type="text"
                      value={editor.poReference}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, poReference: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. 5000014774"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] font-mono text-[var(--ink)]"
                    />
                    <datalist id="bg-po-suggestions">
                      {poEntries.map((po) => (
                        <option key={po.id} value={po.poNumber} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="bg-amount-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      BG Amount (₹) *
                    </label>
                    <input
                      id="bg-amount-input"
                      type="number"
                      min="1"
                      step="any"
                      value={editor.amount}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, amount: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. 500000"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bg-margin-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Margin / FD (₹ Opt)
                    </label>
                    <input
                      id="bg-margin-input"
                      type="number"
                      min="0"
                      step="any"
                      value={editor.marginAmount}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, marginAmount: e.target.value } : prev,
                        )
                      }
                      placeholder="0"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bg-status-select"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      BG Status
                    </label>
                    <select
                      id="bg-status-select"
                      value={editor.status}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, status: e.target.value as BgStatus } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)] cursor-pointer"
                    >
                      {BG_STATUSES.map((st) => (
                        <option
                          key={st}
                          value={st}
                          className="bg-[var(--panel)] text-[var(--ink)]"
                        >
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* BG Copy Upload */}
                <div>
                  <div className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1.5">
                    BG Copy Image / Scan (Optional)
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {editor.bgImage ? (
                    <div className="rounded-xl bg-[var(--in)] border border-[var(--bd)] p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {editor.bgImageType === 'application/pdf' ? (
                          <span className="w-12 h-12 rounded-lg bg-rose-500/15 text-rose-600 grid place-items-center shrink-0">
                            <FileText className="w-6 h-6" aria-hidden="true" />
                          </span>
                        ) : (
                          <img
                            src={editor.bgImage}
                            alt={editor.bgImageName || 'BG Copy Preview'}
                            className="w-14 h-14 rounded-lg object-cover border border-[var(--bd)] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[12px] font-bold text-[var(--ink)] truncate">
                            {editor.bgImageName || 'BG Copy Attached'}
                          </div>
                          <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            Ready to save with BG Entry
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor((prev) =>
                              prev
                                ? { ...prev, bgImage: '', bgImageName: '', bgImageType: '' }
                                : prev,
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-xl border-2 border-dashed border-[var(--bd)] hover:border-[var(--accent-border)] bg-[var(--in)] hover:bg-[var(--hov)] px-4 py-3.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-5 h-5 text-[var(--accent-soft-fg)]" aria-hidden="true" />
                      <span className="text-[12px] font-bold text-[var(--ink)]">
                        {uploadingFile
                          ? 'Preparing BG Image...'
                          : 'Click to Upload BG Copy (JPG, PNG, WebP, or PDF)'}
                      </span>
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="bg-notes-input"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Remarks (Optional)
                  </label>
                  <input
                    id="bg-notes-input"
                    type="text"
                    value={editor.notes}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, notes: e.target.value } : prev,
                      )
                    }
                    placeholder="SFMS code, FD receipt no, or note..."
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-xl px-3 py-2 text-[12.5px] text-[var(--ink)]"
                  />
                </div>

                <div className="pt-2 border-t border-[var(--bd)] flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingFile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {editor.mode === 'create' ? 'Save Bank Guarantee' : 'Update BG'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* BG Copy Preview Lightbox Modal */}
      {previewBg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bg-preview-title"
            onClick={() => setPreviewBg(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-[var(--panel)] border border-[var(--bd)] shadow-2xl overflow-hidden animate-panel-in"
            >
              <div className="px-5 py-3.5 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="bg-preview-title" className="text-[15.5px] font-bold text-[var(--ink)]">
                    BG Copy: {previewBg.bgNumber}
                  </h2>
                  <p className="text-[11.5px] text-[var(--mut)] truncate">
                    {previewBg.partyName} · {previewBg.bankName} ·{' '}
                    <strong className="text-[var(--ink)]">
                      {formatExactINR(previewBg.amount)}
                    </strong>{' '}
                    (Exp: {formatDateIN(previewBg.expiryDate)})
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={previewBg.bgImage}
                    download={previewBg.bgImageName || `BG-${previewBg.bgNumber}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewBg(null)}
                    aria-label="Close BG document preview"
                    className="p-1.5 rounded-lg hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-black/20 p-4 flex items-center justify-center min-h-[320px]">
                {previewBg.bgImageType === 'application/pdf' ? (
                  <iframe
                    src={previewBg.bgImage}
                    title={`BG ${previewBg.bgNumber} PDF`}
                    className="w-full h-[65vh] rounded-xl bg-white"
                  />
                ) : (
                  <img
                    src={previewBg.bgImage}
                    alt={`Scanned BG ${previewBg.bgNumber}`}
                    className="max-w-full max-h-[70vh] rounded-xl shadow-lg object-contain bg-white"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Delete BG Confirmation Modal */}
      {confirmDeleteBg &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-bg-title"
            onClick={() => setConfirmDeleteBg(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-2xl animate-panel-in"
            >
              <h2 id="delete-bg-title" className="text-[15px] font-bold text-[var(--ink)]">
                Delete BG &ldquo;{confirmDeleteBg.bgNumber}&rdquo;?
              </h2>
              <p className="text-[12px] text-[var(--mut)] mt-1">
                {confirmDeleteBg.partyName} · {confirmDeleteBg.bankName} ·{' '}
                {formatExactINR(confirmDeleteBg.amount)} will be removed.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteBg(null)}
                  className="px-3.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteBgEntry(confirmDeleteBg.id);
                    showNotice('ok', `Deleted BG "${confirmDeleteBg.bgNumber}".`);
                    setConfirmDeleteBg(null);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-bold cursor-pointer"
                >
                  Delete BG
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
