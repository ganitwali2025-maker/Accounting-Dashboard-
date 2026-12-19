import { ensureCompanyIndex, type InvoiceRecord } from '../data/invoicesData.ts';
import { getCompanyName, splitPoReference } from './invoiceMetrics.ts';

export interface PoEntryRecord {
  id: string;
  poNumber: string;
  poDate: string;
  companyIndex: number;
  partyName: string;
  qty: number;
  rate: number;
  totalValue: number;
  notes: string;
  poImage: string;
  poImageName: string;
  poImageType: string;
  completedManually?: boolean;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePoEntryInput {
  poNumber: string;
  poDate: string;
  partyName: string;
  qty: number;
  rate: number;
  notes?: string;
  poImage?: string;
  poImageName?: string;
  poImageType?: string;
}

export interface UpdatePoEntryInput {
  poNumber?: string;
  poDate?: string;
  partyName?: string;
  qty?: number;
  rate?: number;
  notes?: string;
  poImage?: string;
  poImageName?: string;
  poImageType?: string;
  completedManually?: boolean;
  completedAt?: string | null;
}

export interface PoBilledProgress {
  billedQty: number;
  billedBasic: number;
  invoiceCount: number;
  remainingQty: number;
  status: 'Open' | 'Partial' | 'Completed';
}

export interface HistoricalPoSummary {
  poNumber: string;
  poDate: string;
  companyIndex: number;
  partyName: string;
  poQty: number | null;
  billedQty: number;
  remainingQty: number | null;
  basicValue: number;
  avgRate: number;
  invoiceCount: number;
  hasSavedEntry: boolean;
  poId?: string;
  status: 'Open' | 'Partial' | 'Completed' | 'Ledger';
  completedManually?: boolean;
}

export const PO_ENTRIES_STORAGE_KEY = 'rashmiSupplyPoEntriesV1';

export function normalizePoKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

function isValidIsoDate(raw: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

export function createPoEntry(
  existing: readonly PoEntryRecord[],
  input: CreatePoEntryInput,
): { ok: true; entries: PoEntryRecord[]; created: PoEntryRecord } | { ok: false; error: string } {
  const poNumber = input.poNumber.trim().replace(/\s+/g, ' ');
  if (poNumber.length < 2) {
    return { ok: false, error: 'PO No must be at least 2 characters.' };
  }

  const poKey = normalizePoKey(poNumber);
  if (existing.some((p) => normalizePoKey(p.poNumber) === poKey)) {
    return { ok: false, error: `PO No "${poNumber}" already exists in PO Register.` };
  }

  const poDate = input.poDate.trim();
  if (!isValidIsoDate(poDate)) {
    return { ok: false, error: 'Please select a valid PO Date.' };
  }

  const partyName = input.partyName.trim().replace(/\s+/g, ' ');
  if (partyName.length < 2) {
    return { ok: false, error: 'Please select or enter a valid Party Name.' };
  }

  const qty = Number(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Qty must be greater than 0.' };
  }

  const rate = Number(input.rate);
  if (!Number.isFinite(rate) || rate <= 0) {
    return { ok: false, error: 'Rate must be greater than 0.' };
  }

  const totalValue = Number((qty * rate).toFixed(2));
  const companyIndex = ensureCompanyIndex(partyName);
  const now = new Date().toISOString().slice(0, 10);

  const created: PoEntryRecord = {
    id: `po-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    poNumber,
    poDate,
    companyIndex,
    partyName,
    qty,
    rate,
    totalValue,
    notes: (input.notes ?? '').trim(),
    poImage: (input.poImage ?? '').trim(),
    poImageName: (input.poImageName ?? '').trim(),
    poImageType: (input.poImageType ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    entries: [created, ...existing],
    created,
  };
}

export function updatePoEntry(
  existing: readonly PoEntryRecord[],
  targetId: string,
  patch: UpdatePoEntryInput,
): { ok: true; entries: PoEntryRecord[]; updated: PoEntryRecord } | { ok: false; error: string } {
  const current = existing.find((p) => p.id === targetId);
  if (!current) {
    return { ok: false, error: 'PO Entry not found.' };
  }

  const poNumber =
    patch.poNumber !== undefined
      ? patch.poNumber.trim().replace(/\s+/g, ' ')
      : current.poNumber;
  if (poNumber.length < 2) {
    return { ok: false, error: 'PO No must be at least 2 characters.' };
  }

  const poKey = normalizePoKey(poNumber);
  if (existing.some((p) => p.id !== targetId && normalizePoKey(p.poNumber) === poKey)) {
    return { ok: false, error: `PO No "${poNumber}" is already used by another entry.` };
  }

  const poDate = patch.poDate !== undefined ? patch.poDate.trim() : current.poDate;
  if (!isValidIsoDate(poDate)) {
    return { ok: false, error: 'Please select a valid PO Date.' };
  }

  const partyName =
    patch.partyName !== undefined
      ? patch.partyName.trim().replace(/\s+/g, ' ')
      : current.partyName;
  if (partyName.length < 2) {
    return { ok: false, error: 'Party Name cannot be empty.' };
  }

  const qty = patch.qty !== undefined ? Number(patch.qty) : current.qty;
  if (!Number.isFinite(qty) || qty <= 0) {
    return { ok: false, error: 'Qty must be greater than 0.' };
  }

  const rate = patch.rate !== undefined ? Number(patch.rate) : current.rate;
  if (!Number.isFinite(rate) || rate <= 0) {
    return { ok: false, error: 'Rate must be greater than 0.' };
  }

  const totalValue = Number((qty * rate).toFixed(2));
  const companyIndex = ensureCompanyIndex(partyName);

  const completedManually =
    patch.completedManually !== undefined
      ? patch.completedManually
      : current.completedManually;

  const updated: PoEntryRecord = {
    ...current,
    poNumber,
    poDate,
    companyIndex,
    partyName,
    qty,
    rate,
    totalValue,
    notes: patch.notes !== undefined ? patch.notes.trim() : current.notes,
    poImage: patch.poImage !== undefined ? patch.poImage.trim() : current.poImage,
    poImageName:
      patch.poImageName !== undefined ? patch.poImageName.trim() : current.poImageName,
    poImageType:
      patch.poImageType !== undefined ? patch.poImageType.trim() : current.poImageType,
    completedManually: Boolean(completedManually),
    completedAt:
      patch.completedAt !== undefined
        ? patch.completedAt
        : completedManually
          ? current.completedAt ?? new Date().toISOString().slice(0, 10)
          : null,
    updatedAt: new Date().toISOString().slice(0, 10),
  };

  return {
    ok: true,
    entries: existing.map((p) => (p.id === targetId ? updated : p)),
    updated,
  };
}

export function deletePoEntry(
  existing: readonly PoEntryRecord[],
  targetId: string,
): PoEntryRecord[] {
  return existing.filter((p) => p.id !== targetId);
}

/** Matches a saved PO entry against Sale A/C invoices by PO number to compute dispatched vs pending qty. */
export function computePoBilledProgress(
  po: Pick<PoEntryRecord, 'poNumber' | 'qty' | 'completedManually'>,
  invoices: readonly InvoiceRecord[],
): PoBilledProgress {
  const key = normalizePoKey(po.poNumber);
  let billedQty = 0;
  let billedBasic = 0;
  let invoiceCount = 0;

  for (const inv of invoices) {
    const parsed = splitPoReference(inv.poNumber, inv.poDate);
    if (normalizePoKey(parsed.poNumber) !== key) continue;
    billedQty += inv.qty ?? 0;
    billedBasic += inv.basicValue ?? inv.grossValue;
    invoiceCount += 1;
  }

  const remainingQty = Math.max(0, Number((po.qty - billedQty).toFixed(3)));
  let status: PoBilledProgress['status'] = 'Open';
  if (po.completedManually || (po.qty > 0 && remainingQty <= 0.001)) {
    status = 'Completed';
  } else if (billedQty > 0) {
    status = 'Partial';
  }

  return {
    billedQty: Number(billedQty.toFixed(3)),
    billedBasic: Number(billedBasic.toFixed(2)),
    invoiceCount,
    remainingQty,
    status,
  };
}

/** Returns active (Open or Partial) POs with remaining balance qty ready to bill. */
export function getActivePoEntries(
  savedEntries: readonly PoEntryRecord[],
  invoices: readonly InvoiceRecord[],
): Array<{ po: PoEntryRecord; progress: PoBilledProgress }> {
  return savedEntries
    .map((po) => ({
      po,
      progress: computePoBilledProgress(po, invoices),
    }))
    .filter(({ progress }) => progress.status !== 'Completed')
    .sort((a, b) => b.po.poDate.localeCompare(a.po.poDate));
}

/**
 * Builds PO History containing:
 * 1) Completed saved POs (balance qty 0 or marked Done manually), and
 * 2) Historical billed POs from Sale A/C not currently open in the active PO Register.
 */
export function summarizeHistoricalPos(
  invoices: readonly InvoiceRecord[],
  savedEntries: readonly PoEntryRecord[],
): HistoricalPoSummary[] {
  const savedMap = new Map<
    string,
    { po: PoEntryRecord; progress: PoBilledProgress }
  >();
  for (const po of savedEntries) {
    savedMap.set(normalizePoKey(po.poNumber), {
      po,
      progress: computePoBilledProgress(po, invoices),
    });
  }

  const map = new Map<string, HistoricalPoSummary>();

  for (const inv of invoices) {
    const { poNumber, poDateIso } = splitPoReference(inv.poNumber, inv.poDate);
    if (!poNumber || poNumber === '—') continue;
    const key = normalizePoKey(poNumber);
    const saved = savedMap.get(key);
    // Active uncompleted POs remain in PO Entry Register until Balance reaches 0 or marked Done
    if (saved && saved.progress.status !== 'Completed') {
      continue;
    }

    const partyName = inv.companyName?.trim() || getCompanyName(inv.companyIndex);
    const basic = inv.basicValue ?? inv.grossValue;

    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        poNumber: saved?.po.poNumber ?? poNumber,
        poDate: saved?.po.poDate || poDateIso || inv.date,
        companyIndex: saved?.po.companyIndex ?? inv.companyIndex,
        partyName: saved?.po.partyName ?? partyName,
        poQty: saved ? saved.po.qty : null,
        billedQty: inv.qty ?? 0,
        remainingQty: saved ? saved.progress.remainingQty : null,
        basicValue: basic,
        avgRate: 0,
        invoiceCount: 1,
        hasSavedEntry: Boolean(saved),
        poId: saved?.po.id,
        status: saved ? 'Completed' : 'Ledger',
        completedManually: saved?.po.completedManually,
      });
    } else {
      existing.billedQty += inv.qty ?? 0;
      existing.basicValue += basic;
      existing.invoiceCount += 1;
      if (poDateIso && (!existing.poDate || poDateIso < existing.poDate)) {
        existing.poDate = poDateIso;
      }
    }
  }

  // Include completed saved POs even if they have 0 Sale A/C bills (e.g. marked Done manually)
  for (const [key, saved] of savedMap.entries()) {
    if (saved.progress.status !== 'Completed' || map.has(key)) continue;
    map.set(key, {
      poNumber: saved.po.poNumber,
      poDate: saved.po.poDate,
      companyIndex: saved.po.companyIndex,
      partyName: saved.po.partyName,
      poQty: saved.po.qty,
      billedQty: saved.progress.billedQty,
      remainingQty: saved.progress.remainingQty,
      basicValue: saved.progress.billedBasic,
      avgRate: saved.po.rate,
      invoiceCount: saved.progress.invoiceCount,
      hasSavedEntry: true,
      poId: saved.po.id,
      status: 'Completed',
      completedManually: saved.po.completedManually,
    });
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      billedQty: Number(item.billedQty.toFixed(3)),
      basicValue: Number(item.basicValue.toFixed(2)),
      avgRate:
        item.billedQty > 0
          ? Number((item.basicValue / item.billedQty).toFixed(2))
          : item.avgRate > 0
            ? item.avgRate
            : Number(item.basicValue.toFixed(2)),
    }))
    .sort((a, b) => b.poDate.localeCompare(a.poDate));
}

function normalizeLoadedPoEntries(raw: unknown): PoEntryRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: PoEntryRecord[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<PoEntryRecord>;
    const poNumber =
      typeof obj.poNumber === 'string' ? obj.poNumber.trim().replace(/\s+/g, ' ') : '';
    const partyName =
      typeof obj.partyName === 'string' ? obj.partyName.trim().replace(/\s+/g, ' ') : '';
    const poDate = typeof obj.poDate === 'string' ? obj.poDate.trim() : '';
    const qty = Number(obj.qty);
    const rate = Number(obj.rate);

    if (
      !poNumber ||
      !partyName ||
      !isValidIsoDate(poDate) ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !Number.isFinite(rate) ||
      rate <= 0
    ) {
      continue;
    }

    const key = normalizePoKey(poNumber);
    if (seen.has(key)) continue;
    seen.add(key);

    const companyIndex = ensureCompanyIndex(partyName);
    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `po-${companyIndex}-${out.length}`,
      poNumber,
      poDate,
      companyIndex,
      partyName,
      qty,
      rate,
      totalValue: Number((qty * rate).toFixed(2)),
      notes: typeof obj.notes === 'string' ? obj.notes.trim() : '',
      poImage: typeof obj.poImage === 'string' ? obj.poImage.trim() : '',
      poImageName: typeof obj.poImageName === 'string' ? obj.poImageName.trim() : '',
      poImageType: typeof obj.poImageType === 'string' ? obj.poImageType.trim() : '',
      completedManually: Boolean(obj.completedManually),
      completedAt:
        typeof obj.completedAt === 'string' && obj.completedAt.trim()
          ? obj.completedAt.trim()
          : null,
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt.trim()
          : poDate,
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt.trim()
          : poDate,
    });
  }

  return out;
}

export function loadPoEntries(): PoEntryRecord[] {
  try {
    const raw = window.localStorage.getItem(PO_ENTRIES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeLoadedPoEntries(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePoEntries(entries: readonly PoEntryRecord[]): void {
  try {
    window.localStorage.setItem(PO_ENTRIES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    throw new Error('Browser storage quota exceeded. Try a smaller PO image.');
  }
}

/** Reads & compresses PO scan/photo (or compact PDF) so PO documents persist cleanly in localStorage. */
export function readAndPreparePoFile(
  file: File,
): Promise<{ dataUrl: string; fileName: string; fileType: string }> {
  return new Promise((resolve, reject) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage = file.type.startsWith('image/');

    if (!isImage && !isPdf) {
      reject(new Error('Please select a PO Image (JPG, PNG, WebP) or PDF copy.'));
      return;
    }

    if (isPdf && file.size > 1_200_000) {
      reject(new Error('PDF file is too large (max 1.2 MB). Upload a JPG/PNG image instead.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected PO file.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Empty PO file data.'));
        return;
      }

      if (isPdf || file.type === 'image/svg+xml' || rawUrl.length < 180_000) {
        resolve({
          dataUrl: rawUrl,
          fileName: file.name,
          fileType: file.type || (isPdf ? 'application/pdf' : 'image/png'),
        });
        return;
      }

      const img = new Image();
      img.onerror = () =>
        resolve({
          dataUrl: rawUrl,
          fileName: file.name,
          fileType: file.type || 'image/jpeg',
        });
      img.onload = () => {
        try {
          const maxDim = 1400;
          const w = img.naturalWidth || maxDim;
          const h = img.naturalHeight || maxDim;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * scale));
          canvas.height = Math.max(1, Math.round(h * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ dataUrl: rawUrl, fileName: file.name, fileType: file.type });
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/webp', 0.8);
          resolve({
            dataUrl: compressed.length < rawUrl.length ? compressed : rawUrl,
            fileName: file.name,
            fileType: compressed.length < rawUrl.length ? 'image/webp' : file.type,
          });
        } catch {
          resolve({ dataUrl: rawUrl, fileName: file.name, fileType: file.type });
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}
