import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileImage,
  FileText,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COMPANIES, type InvoiceRecord } from '../data/invoicesData.ts';
import {
  formatDateIN,
  formatExactINR,
  formatINR,
  formatNumberIN,
} from '../utils/invoiceMetrics.ts';
import {
  computePoBilledProgress,
  readAndPreparePoFile,
  summarizeHistoricalPos,
  type CreatePoEntryInput,
  type HistoricalPoSummary,
  type PoEntryRecord,
  type UpdatePoEntryInput,
} from '../utils/poDirectory.ts';

interface PoEntryViewProps {
  poEntries: PoEntryRecord[];
  invoices: InvoiceRecord[];
  onCreatePoEntry: (
    input: CreatePoEntryInput,
  ) => { ok: true; created: PoEntryRecord } | { ok: false; error: string };
  onUpdatePoEntry: (
    targetId: string,
    patch: UpdatePoEntryInput,
  ) => { ok: true; updated: PoEntryRecord } | { ok: false; error: string };
  onDeletePoEntry: (targetId: string) => void;
  onCreateSaleForPo?: (po: PoEntryRecord, remainingQty: number) => void;
}

type PoTabMode = 'register' | 'history';

interface PoEditorState {
  mode: 'create' | 'edit';
  targetId?: string;
  poNumber: string;
  poDate: string;
  partySelection: string;
  customPartyName: string;
  qty: string;
  rate: string;
  notes: string;
  poImage: string;
  poImageName: string;
  poImageType: string;
}

export function PoEntryView({
  poEntries,
  invoices,
  onCreatePoEntry,
  onUpdatePoEntry,
  onDeletePoEntry,
  onCreateSaleForPo,
}: PoEntryViewProps) {
  const [tabMode, setTabMode] = useState<PoTabMode>('register');
  const [query, setQuery] = useState('');
  const [partyFilter, setPartyFilter] = useState<number | 'ALL'>('ALL');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [editor, setEditor] = useState<PoEditorState | null>(null);
  const [formError, setFormError] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [previewPo, setPreviewPo] = useState<PoEntryRecord | null>(null);
  const [confirmDeletePo, setConfirmDeletePo] = useState<PoEntryRecord | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function showNotice(tone: 'ok' | 'err', text: string) {
    setBanner({ tone, text });
    window.setTimeout(() => setBanner(null), 3500);
  }

  const enrichedEntries = useMemo(
    () =>
      poEntries
        .map((po) => ({
          po,
          progress: computePoBilledProgress(po, invoices),
        }))
        .sort((a, b) => b.po.poDate.localeCompare(a.po.poDate)),
    [poEntries, invoices],
  );

  const activeEntries = useMemo(
    () => enrichedEntries.filter(({ progress }) => progress.status !== 'Completed'),
    [enrichedEntries],
  );

  const historicalPos = useMemo(
    () => summarizeHistoricalPos(invoices, poEntries),
    [invoices, poEntries],
  );

  const stats = useMemo(() => {
    let totalQty = 0;
    let totalValue = 0;
    let remainingQty = 0;
    let withImage = 0;
    let completedCount = 0;

    for (const { po, progress } of enrichedEntries) {
      totalQty += po.qty;
      totalValue += po.totalValue;
      if (progress.status !== 'Completed') {
        remainingQty += progress.remainingQty;
      } else {
        completedCount += 1;
      }
      if (po.poImage) withImage += 1;
    }

    return {
      totalEntries: activeEntries.length,
      completedCount,
      withImage,
      totalQty: Number(totalQty.toFixed(2)),
      totalValue,
      remainingQty: Number(remainingQty.toFixed(2)),
      openCount: activeEntries.length,
    };
  }, [activeEntries.length, enrichedEntries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeEntries.filter(({ po }) => {
      if (partyFilter !== 'ALL' && po.companyIndex !== partyFilter) return false;
      if (!q) return true;
      return (
        po.poNumber.toLowerCase().includes(q) ||
        po.partyName.toLowerCase().includes(q) ||
        po.notes.toLowerCase().includes(q)
      );
    });
  }, [activeEntries, partyFilter, query]);

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    return historicalPos.filter((h) => {
      if (partyFilter !== 'ALL' && h.companyIndex !== partyFilter) return false;
      if (!q) return true;
      return (
        h.poNumber.toLowerCase().includes(q) ||
        h.partyName.toLowerCase().includes(q)
      );
    });
  }, [historicalPos, partyFilter, query]);

  function openCreateModal(prefill?: HistoricalPoSummary) {
    const todayIso = new Date().toISOString().slice(0, 10);
    setFormError('');
    const matchedParty = prefill
      ? COMPANIES.find(
          (c) => c.trim().toLowerCase() === prefill.partyName.trim().toLowerCase(),
        )
      : undefined;

    setEditor({
      mode: 'create',
      poNumber: prefill?.poNumber ?? '',
      poDate: prefill?.poDate || todayIso,
      partySelection: matchedParty ?? (prefill ? '__CUSTOM__' : COMPANIES[0] ?? '__CUSTOM__'),
      customPartyName: prefill && !matchedParty ? prefill.partyName : '',
      qty: prefill && prefill.billedQty > 0 ? String(prefill.billedQty) : '',
      rate: prefill && prefill.avgRate > 0 ? String(prefill.avgRate) : '',
      notes: '',
      poImage: '',
      poImageName: '',
      poImageType: '',
    });
  }

  function openEditModal(po: PoEntryRecord) {
    setFormError('');
    const matchedParty = COMPANIES.find(
      (c) => c.trim().toLowerCase() === po.partyName.trim().toLowerCase(),
    );

    setEditor({
      mode: 'edit',
      targetId: po.id,
      poNumber: po.poNumber,
      poDate: po.poDate,
      partySelection: matchedParty ?? '__CUSTOM__',
      customPartyName: matchedParty ? '' : po.partyName,
      qty: String(po.qty),
      rate: String(po.rate),
      notes: po.notes,
      poImage: po.poImage,
      poImageName: po.poImageName,
      poImageType: po.poImageType,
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
              poImage: prepared.dataUrl,
              poImageName: prepared.fileName,
              poImageType: prepared.fileType,
            }
          : prev,
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to process PO document image.',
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
    const qtyNum = Number(editor.qty);
    const rateNum = Number(editor.rate);

    try {
      if (editor.mode === 'create') {
        const res = onCreatePoEntry({
          poNumber: editor.poNumber,
          poDate: editor.poDate,
          partyName: resolvedParty,
          qty: qtyNum,
          rate: rateNum,
          notes: editor.notes,
          poImage: editor.poImage,
          poImageName: editor.poImageName,
          poImageType: editor.poImageType,
        });
        if ('error' in res) {
          setFormError(res.error);
          return;
        }
        const savedProgress = computePoBilledProgress(res.created, invoices);
        setEditor(null);
        if (savedProgress.status === 'Completed') {
          setTabMode('history');
          showNotice('ok', `PO "${res.created.poNumber}" completed and added to PO History.`);
        } else {
          setTabMode('register');
          showNotice('ok', `PO Entry "${res.created.poNumber}" saved.`);
        }
        return;
      }

      if (!editor.targetId) return;
      const res = onUpdatePoEntry(editor.targetId, {
        poNumber: editor.poNumber,
        poDate: editor.poDate,
        partyName: resolvedParty,
        qty: qtyNum,
        rate: rateNum,
        notes: editor.notes,
        poImage: editor.poImage,
        poImageName: editor.poImageName,
        poImageType: editor.poImageType,
      });
      if ('error' in res) {
        setFormError(res.error);
        return;
      }
      setEditor(null);
      showNotice('ok', `Updated PO "${res.updated.poNumber}".`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save PO entry.');
    }
  }

  const modalLiveTotal = useMemo(() => {
    if (!editor) return 0;
    const q = Number(editor.qty);
    const r = Number(editor.rate);
    return Number.isFinite(q) && Number.isFinite(r) && q > 0 && r > 0 ? q * r : 0;
  }, [editor]);

  return (
    <div className="animate-panel-in flex flex-col gap-4 lg:flex-1 lg:min-h-0">
      {banner && (
        <div
          role="status"
          className={`px-4 py-2.5 rounded-[4px] text-[12px] font-semibold border ${
            banner.tone === 'err'
              ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-sage-bg)] text-[var(--pastel-sage-fg)] border-b border-[var(--bd)]/70">
            PO Register Count
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatNumberIN(stats.totalEntries)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              {formatNumberIN(stats.withImage)} with PO document image
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-blue-bg)] text-[var(--pastel-blue-fg)] border-b border-[var(--bd)]/70">
            Total Ordered Qty
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatNumberIN(stats.totalQty)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Across saved PO orders
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-honey-bg)] text-[var(--pastel-honey-fg)] border-b border-[var(--bd)]/70">
            Total PO Value (Basic)
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--ink)]">
              {formatINR(stats.totalValue)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              Auto-calculated Qty × Rate
            </div>
          </div>
        </div>

        <div className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] overflow-hidden shadow-xs flex flex-col">
          <div className="px-4 py-1.5 text-[10.5px] font-bold uppercase tracking-wider bg-[var(--pastel-rose-bg)] text-[var(--pastel-rose-fg)] border-b border-[var(--bd)]/70">
            Balance Qty to Bill
          </div>
          <div className="p-4 pt-3">
            <div className="text-[22px] font-semibold font-num text-[var(--pastel-rose-fg)]">
              {formatNumberIN(stats.remainingQty)}
            </div>
            <div className="text-[10.5px] text-[var(--mut)] mt-0.5">
              {stats.openCount} open / partial POs
            </div>
          </div>
        </div>
      </div>

      {/* Main Sheet Card */}
      <section className="bg-[var(--panel)] border border-[var(--bd)] rounded-[4px] shadow-xs overflow-hidden flex flex-col lg:flex-1 lg:min-h-[240px]">
        {/* Filter & Tabs Bar */}
        <div className="shrink-0 p-4 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTabMode('register')}
              className={`px-3.5 py-1.5 rounded-[4px] text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                tabMode === 'register'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-soft-fg)] font-bold'
                  : 'bg-[var(--in)] border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--hov)]'
              }`}
            >
              PO Entry Register ({formatNumberIN(activeEntries.length)})
            </button>
            <button
              type="button"
              onClick={() => setTabMode('history')}
              className={`px-3.5 py-1.5 rounded-[4px] text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                tabMode === 'history'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-soft-fg)] font-bold'
                  : 'bg-[var(--in)] border-[var(--bd)] text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--hov)]'
              }`}
            >
              Sale A/C PO History ({formatNumberIN(historicalPos.length)})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter by party"
              value={partyFilter}
              onChange={(e) =>
                setPartyFilter(
                  e.target.value === 'ALL' ? 'ALL' : Number(e.target.value),
                )
              }
              className="bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-1.5 text-[12px] font-medium text-[var(--ink)] cursor-pointer"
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

            <div className="relative flex-1 sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search PO No, Party..."
                className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] pl-8 pr-3 py-1.5 text-[12px] text-[var(--ink)] placeholder:text-[var(--mut)]"
              />
            </div>

            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold transition-colors shadow-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add PO Entry
            </button>
          </div>
        </div>

        {/* PO Register Sheet */}
        {tabMode === 'register' ? (
          filteredEntries.length === 0 ? (
            <div className="py-12 px-6 text-center flex flex-col items-center gap-2.5">
              <span className="w-11 h-11 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center">
                <FileImage className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="text-[14.5px] font-bold text-[var(--ink)]">
                {poEntries.length === 0
                  ? 'No PO Entries Created Yet'
                  : 'No matching PO Entries found'}
              </div>
              <p className="text-[12px] text-[var(--mut)] max-w-md">
                {poEntries.length === 0
                  ? 'Click "+ Add PO Entry" to enter PO No, Date, Party Name, Qty, Rate & upload a PO copy — or attach images to existing POs under Sale A/C PO History.'
                  : 'Try clearing your search or switching to All Parties.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add First PO Entry
                </button>
                {historicalPos.length > 0 && poEntries.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setTabMode('history')}
                    className="px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                  >
                    Browse Sale A/C POs ({formatNumberIN(historicalPos.length)})
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto sheet-scroll">
              <table className="w-full text-left border-collapse min-w-[1160px]">
                <thead className="sticky top-0 z-20 [background:var(--th-surface)] text-[var(--th-text)] shadow-[inset_0_-1px_0_var(--bd)]">
                  <tr className="text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap">
                    <th className="py-3 px-4 [background:var(--th-surface)] whitespace-nowrap">PO Date</th>
                    <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">PO No</th>
                    <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">Party Name</th>
                    <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">PO Qty</th>
                    <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Billed Qty</th>
                    <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Balance Qty</th>
                    <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Rate (₹)</th>
                    <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">PO Value (₹)</th>
                    <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">Status</th>
                    <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">PO Image</th>
                    <th className="py-3 px-4 text-right [background:var(--th-surface)] whitespace-nowrap">Manage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                  {filteredEntries.map(({ po, progress }) => (
                    <tr
                      key={po.id}
                      className="hover:bg-[var(--hov)] transition-colors align-middle"
                    >
                      <td className="py-3 px-4 whitespace-nowrap font-num text-[var(--ink2)]">
                        {formatDateIN(po.poDate)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-mono font-bold text-[var(--ink)]">
                          {po.poNumber}
                        </span>
                        {po.notes && (
                          <div className="text-[10.5px] text-[var(--mut)] truncate max-w-[180px]">
                            {po.notes}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[210px]">
                        <div className="font-semibold text-[var(--ink)] truncate">
                          {po.partyName}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num font-bold text-[var(--ink)]">
                        {formatNumberIN(po.qty)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num text-[var(--ink2)]">
                        {formatNumberIN(progress.billedQty)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num font-extrabold text-amber-600 dark:text-amber-400">
                        {formatNumberIN(progress.remainingQty)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num text-[var(--ink2)]">
                        {formatExactINR(po.rate)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-right font-num font-bold text-[var(--ink)]">
                        {formatExactINR(po.totalValue)}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                            progress.status === 'Partial'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-[var(--in)] border border-[var(--bd)] text-[var(--ink2)]'
                          }`}
                        >
                          {progress.status}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {po.poImage ? (
                          <button
                            type="button"
                            onClick={() => setPreviewPo(po)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] border border-[var(--accent-border)]/45 hover:opacity-90 text-[11px] font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            View PO Copy
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEditModal(po)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-dashed border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                          >
                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                            Upload
                          </button>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {onCreateSaleForPo && progress.remainingQty > 0 && (
                            <button
                              type="button"
                              onClick={() => onCreateSaleForPo(po, progress.remainingQty)}
                              title={`Create Sale Invoice for remaining balance (${formatNumberIN(progress.remainingQty)})`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11px] font-bold cursor-pointer"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              New Sale
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const res = onUpdatePoEntry(po.id, { completedManually: true });
                              if (res.ok) {
                                showNotice(
                                  'ok',
                                  `PO "${po.poNumber}" marked Done and moved to Sale A/C PO History.`,
                                );
                              }
                            }}
                            title="Mark PO Done and move to History"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[11px] font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Done
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(po)}
                            aria-label={`Edit PO ${po.poNumber}`}
                            className="p-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[var(--ink)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePo(po)}
                            aria-label={`Delete PO ${po.poNumber}`}
                            className="p-1.5 rounded-[4px] border border-rose-500/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="max-h-[65vh] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto sheet-scroll">
            <table className="w-full text-left border-collapse min-w-[1160px]">
              <thead className="sticky top-0 z-20 [background:var(--th-surface)] text-[var(--th-text)] shadow-[inset_0_-1px_0_var(--bd)]">
                <tr className="text-[10.5px] font-bold uppercase tracking-wider whitespace-nowrap">
                  <th className="py-3 px-4 [background:var(--th-surface)] whitespace-nowrap">PO Date</th>
                  <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">PO No</th>
                  <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">Party Name</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">PO Qty</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Billed Qty</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Balance Qty</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Avg Rate (₹)</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Basic Billed (₹)</th>
                  <th className="py-3 px-3 text-right [background:var(--th-surface)] whitespace-nowrap">Bills</th>
                  <th className="py-3 px-3 [background:var(--th-surface)] whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right [background:var(--th-surface)] whitespace-nowrap">Action / Copy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] text-[12px]">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="py-10 text-center text-[var(--mut)]">
                      No matching PO numbers found in History.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((h) => {
                    const matchedEntry = poEntries.find(
                      (p) =>
                        p.poNumber.trim().toLowerCase() === h.poNumber.trim().toLowerCase(),
                    );
                    const balanceQty =
                      h.remainingQty !== null
                        ? h.remainingQty
                        : h.poQty !== null
                          ? Math.max(0, Number((h.poQty - h.billedQty).toFixed(3)))
                          : null;
                    return (
                      <tr
                        key={`${h.poNumber}-${h.companyIndex}`}
                        className="hover:bg-[var(--hov)] transition-colors align-middle"
                      >
                        <td className="py-3 px-4 whitespace-nowrap font-num text-[var(--ink2)]">
                          {formatDateIN(h.poDate)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap font-mono font-bold text-[var(--ink)]">
                          {h.poNumber}
                        </td>
                        <td className="py-3 px-3 max-w-[220px] font-semibold text-[var(--ink)] truncate">
                          {h.partyName}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-num font-bold text-[var(--ink)]">
                          {h.poQty !== null ? formatNumberIN(h.poQty) : '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-num font-bold text-[var(--ink)]">
                          {formatNumberIN(h.billedQty)}
                        </td>
                        <td
                          className={`py-3 px-3 whitespace-nowrap text-right font-num font-bold ${
                            balanceQty === 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-[var(--ink2)]'
                          }`}
                        >
                          {balanceQty !== null ? formatNumberIN(balanceQty) : '—'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-num text-[var(--ink2)]">
                          {formatExactINR(h.avgRate)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-num font-bold text-[var(--ink)]">
                          {formatExactINR(h.basicValue)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-right font-num text-[var(--mut)]">
                          {formatNumberIN(h.invoiceCount)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {h.status === 'Completed' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-bold">
                              <Check className="w-3 h-3" aria-hidden="true" />
                              Completed
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--in)] border border-[var(--bd)] text-[var(--ink2)] text-[10.5px] font-semibold">
                              Billed
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {matchedEntry ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    matchedEntry.poImage
                                      ? setPreviewPo(matchedEntry)
                                      : openEditModal(matchedEntry)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer"
                                >
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  {matchedEntry.poImage ? 'View PO Copy' : 'Attach Image'}
                                </button>
                                {matchedEntry.completedManually && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = onUpdatePoEntry(matchedEntry.id, {
                                        completedManually: false,
                                      });
                                      if (res.ok) {
                                        setTabMode('register');
                                        showNotice(
                                          'ok',
                                          `Reopened PO "${matchedEntry.poNumber}" in active Register.`,
                                        );
                                      }
                                    }}
                                    title="Reopen PO in active Register"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink2)] cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                    Reopen
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openCreateModal(h)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] hover:opacity-90 text-[11px] font-bold cursor-pointer"
                              >
                                <ImagePlus className="w-3 h-3" aria-hidden="true" />
                                Save &amp; Add Copy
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
        )}
      </section>

      {/* Create / Edit PO Entry Modal */}
      {editor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="po-editor-title"
            onClick={() => setEditor(null)}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[92vh] overflow-y-auto sheet-scroll rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-2xl animate-panel-in"
            >
              <div className="sticky top-0 z-10 bg-[var(--panel)] px-5 py-4 border-b border-[var(--bd)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-[4px] bg-[var(--accent-soft)] text-[var(--accent-soft-fg)] grid place-items-center shrink-0">
                    <ClipboardList className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="po-editor-title" className="text-[16px] font-bold text-[var(--ink)]">
                      {editor.mode === 'create'
                        ? 'Add New PO Entry'
                        : `Edit PO: ${editor.poNumber}`}
                    </h2>
                    <p className="text-[11px] text-[var(--mut)]">
                      Enter PO No, Date, Party Name, Qty, Rate &amp; upload PO Copy Image
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  aria-label="Close PO modal"
                  className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="p-5 space-y-3.5">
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
                      htmlFor="po-num-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      PO No *
                    </label>
                    <input
                      id="po-num-input"
                      type="text"
                      value={editor.poNumber}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, poNumber: e.target.value } : prev,
                        )
                      }
                      placeholder="e.g. 5000014774"
                      autoFocus
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-mono font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="po-date-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      PO Date *
                    </label>
                    <input
                      id="po-date-input"
                      type="date"
                      value={editor.poDate}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, poDate: e.target.value } : prev,
                        )
                      }
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] font-num text-[var(--ink)]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="po-party-select"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Party Name *
                  </label>
                  <select
                    id="po-party-select"
                    value={editor.partySelection}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, partySelection: e.target.value } : prev,
                      )
                    }
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)] cursor-pointer"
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
                      aria-label="Custom Party Name"
                      value={editor.customPartyName}
                      onChange={(e) =>
                        setEditor((prev) =>
                          prev ? { ...prev, customPartyName: e.target.value } : prev,
                        )
                      }
                      placeholder="Type party / company name"
                      className="mt-2 w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                    />
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="po-qty-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Qty *
                    </label>
                    <input
                      id="po-qty-input"
                      type="number"
                      min="0.01"
                      step="any"
                      value={editor.qty}
                      onChange={(e) =>
                        setEditor((prev) => (prev ? { ...prev, qty: e.target.value } : prev))
                      }
                      placeholder="e.g. 25"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="po-rate-input"
                      className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                    >
                      Rate (₹ per unit) *
                    </label>
                    <input
                      id="po-rate-input"
                      type="number"
                      min="0.01"
                      step="any"
                      value={editor.rate}
                      onChange={(e) =>
                        setEditor((prev) => (prev ? { ...prev, rate: e.target.value } : prev))
                      }
                      placeholder="e.g. 58500"
                      className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[13px] font-num font-semibold text-[var(--ink)]"
                    />
                  </div>
                </div>

                {/* Live Basic Value Bar */}
                <div className="rounded-[4px] bg-[var(--accent-soft)] border border-[var(--accent-border)]/45 px-3.5 py-2.5 flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-[var(--accent-soft-fg)]">
                    Total Basic PO Value (Qty × Rate)
                  </span>
                  <strong className="text-[14px] font-extrabold font-num text-[var(--ink)]">
                    {formatExactINR(modalLiveTotal)}
                  </strong>
                </div>

                {/* PO Image / Document Upload Zone */}
                <div>
                  <div className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1.5">
                    PO Copy Image / Scan (Optional)
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {editor.poImage ? (
                    <div className="rounded-[4px] bg-[var(--in)] border border-[var(--bd)] p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {editor.poImageType === 'application/pdf' ? (
                          <span className="w-12 h-12 rounded-[4px] bg-rose-500/15 text-rose-600 grid place-items-center shrink-0">
                            <FileText className="w-6 h-6" aria-hidden="true" />
                          </span>
                        ) : (
                          <img
                            src={editor.poImage}
                            alt={editor.poImageName || 'PO Copy Preview'}
                            className="w-14 h-14 rounded-[4px] object-cover border border-[var(--bd)] shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="text-[12px] font-bold text-[var(--ink)] truncate">
                            {editor.poImageName || 'PO Document Attached'}
                          </div>
                          <div className="text-[10.5px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            Ready to save with PO Entry
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded-[4px] border border-[var(--bd)] bg-[var(--panel)] hover:bg-[var(--hov)] text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEditor((prev) =>
                              prev
                                ? { ...prev, poImage: '', poImageName: '', poImageType: '' }
                                : prev,
                            )
                          }
                          className="px-2.5 py-1.5 rounded-[4px] border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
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
                      className="w-full rounded-[4px] border-2 border-dashed border-[var(--bd)] hover:border-[var(--accent-border)] bg-[var(--in)] hover:bg-[var(--hov)] px-4 py-4 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Upload className="w-5 h-5 text-[var(--accent-soft-fg)]" aria-hidden="true" />
                      <span className="text-[12px] font-bold text-[var(--ink)]">
                        {uploadingFile
                          ? 'Preparing PO Image...'
                          : 'Click to Upload PO Image (JPG, PNG, WebP, or PDF)'}
                      </span>
                      <span className="text-[10.5px] text-[var(--mut)]">
                        Images auto-compress cleanly so your PO documents stay fast &amp; saved
                      </span>
                    </button>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="po-notes-input"
                    className="block text-[11.5px] font-semibold text-[var(--ink2)] mb-1"
                  >
                    Item / Remarks (Optional)
                  </label>
                  <input
                    id="po-notes-input"
                    type="text"
                    value={editor.notes}
                    onChange={(e) =>
                      setEditor((prev) =>
                        prev ? { ...prev, notes: e.target.value } : prev,
                      )
                    }
                    placeholder="Material grade, delivery plant, or note..."
                    className="w-full bg-[var(--in)] border border-[var(--bd)] rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--ink)]"
                  />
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
                    disabled={uploadingFile}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    {editor.mode === 'create' ? 'Save PO Entry' : 'Update PO Entry'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {/* PO Copy Document Preview Lightbox Modal */}
      {previewPo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="po-preview-title"
            onClick={() => setPreviewPo(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] shadow-2xl overflow-hidden animate-panel-in"
            >
              <div className="px-5 py-3.5 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 id="po-preview-title" className="text-[15.5px] font-bold text-[var(--ink)]">
                    PO Copy: {previewPo.poNumber}
                  </h2>
                  <p className="text-[11.5px] text-[var(--mut)] truncate">
                    {previewPo.partyName} · Date {formatDateIN(previewPo.poDate)} · Qty{' '}
                    {formatNumberIN(previewPo.qty)} @ {formatExactINR(previewPo.rate)} ={' '}
                    <strong className="text-[var(--ink)]">
                      {formatExactINR(previewPo.totalValue)}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={previewPo.poImage}
                    download={previewPo.poImageName || `PO-${previewPo.poNumber}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[11.5px] font-bold"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewPo(null)}
                    aria-label="Close PO document preview"
                    className="p-1.5 rounded-[4px] hover:bg-[var(--hov)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-auto bg-black/20 p-4 flex items-center justify-center min-h-[320px]">
                {previewPo.poImageType === 'application/pdf' ? (
                  <iframe
                    src={previewPo.poImage}
                    title={`PO ${previewPo.poNumber} PDF`}
                    className="w-full h-[65vh] rounded-[4px] bg-white"
                  />
                ) : (
                  <img
                    src={previewPo.poImage}
                    alt={`Scanned PO ${previewPo.poNumber}`}
                    className="max-w-full max-h-[70vh] rounded-[4px] shadow-lg object-contain bg-white"
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Delete PO Confirmation Modal */}
      {confirmDeletePo &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-po-title"
            onClick={() => setConfirmDeletePo(null)}
            className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[4px] bg-[var(--panel)] border border-[var(--bd)] p-5 shadow-2xl animate-panel-in"
            >
              <h2 id="delete-po-title" className="text-[15px] font-bold text-[var(--ink)]">
                Delete PO Entry &ldquo;{confirmDeletePo.poNumber}&rdquo;?
              </h2>
              <p className="text-[12px] text-[var(--mut)] mt-1">
                {confirmDeletePo.partyName} · {formatNumberIN(confirmDeletePo.qty)} qty ·{' '}
                {formatExactINR(confirmDeletePo.totalValue)} will be removed from the PO
                Register.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeletePo(null)}
                  className="px-3.5 py-2 rounded-[4px] border border-[var(--bd)] bg-[var(--in)] hover:bg-[var(--hov)] text-[12px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeletePoEntry(confirmDeletePo.id);
                    showNotice('ok', `Deleted PO Entry "${confirmDeletePo.poNumber}".`);
                    setConfirmDeletePo(null);
                  }}
                  className="px-3.5 py-2 rounded-[4px] bg-rose-600 hover:bg-rose-700 text-white text-[12px] font-bold cursor-pointer"
                >
                  Delete PO
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
