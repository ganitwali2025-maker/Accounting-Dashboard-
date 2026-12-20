import { INITIAL_BG_ENTRIES } from '../data/bgSeedData.ts';
import { ensureCompanyIndex } from '../data/invoicesData.ts';

export type BgType =
  | 'Performance BG'
  | 'Advance Payment BG'
  | 'Bid Bond / EMD'
  | 'Financial BG';

export type BgStatus = 'Active' | 'Released' | 'Expired' | 'Invoked';

export interface BgEntryRecord {
  id: string;
  bgCode: string;
  firmName: string;
  bgNumber: string;
  issueDate: string;
  expiryDate: string;
  claimDate: string;
  companyIndex: number;
  partyName: string;
  bankName: string;
  bgType: BgType;
  poReference: string;
  amount: number;
  marginAmount: number;
  bankFdNote: string;
  bankCommission: number;
  sfms: string;
  status: BgStatus;
  notes: string;
  bgImage: string;
  bgImageName: string;
  bgImageType: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBgInput {
  bgCode?: string;
  firmName?: string;
  bgNumber: string;
  issueDate: string;
  expiryDate: string;
  claimDate?: string;
  partyName: string;
  bankName: string;
  bgType: BgType;
  poReference?: string;
  amount: number;
  marginAmount?: number;
  bankFdNote?: string;
  bankCommission?: number;
  sfms?: string;
  status?: BgStatus;
  notes?: string;
  bgImage?: string;
  bgImageName?: string;
  bgImageType?: string;
}

export interface UpdateBgInput {
  bgCode?: string;
  firmName?: string;
  bgNumber?: string;
  issueDate?: string;
  expiryDate?: string;
  claimDate?: string;
  partyName?: string;
  bankName?: string;
  bgType?: BgType;
  poReference?: string;
  amount?: number;
  marginAmount?: number;
  bankFdNote?: string;
  bankCommission?: number;
  sfms?: string;
  status?: BgStatus;
  notes?: string;
  bgImage?: string;
  bgImageName?: string;
  bgImageType?: string;
}

export const BG_FIRM_NAMES: readonly string[] = ['Purab', 'Pmmpl', 'Rkl'];

export const BG_TYPES: readonly BgType[] = [
  'Performance BG',
  'Advance Payment BG',
  'Bid Bond / EMD',
  'Financial BG',
];

export const BG_STATUSES: readonly BgStatus[] = [
  'Active',
  'Released',
  'Expired',
  'Invoked',
];

export const BG_ENTRIES_STORAGE_KEY = 'rashmiSupplyBgEntriesV1';
const BG_SEED_APPLIED_KEY = 'rashmiSupplyBgSeedV1_36';

function normalizeBgKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

function isIsoDate(raw: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
}

/** Parses trailing numeric serial from a BG code (e.g., "BG-36" -> 36). */
export function parseBgCodeIndex(bgCode: string): number {
  const m = bgCode.trim().match(/(\d+)\s*$/);
  return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
}

/** Generates the next sequential BG code (e.g., BG-37). */
export function getNextBgCode(existing: readonly BgEntryRecord[]): string {
  let maxNum = existing.length;
  for (const item of existing) {
    const m = (item.bgCode || '').trim().match(/^bg[- ]?(\d+)$/i);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `BG-${String(maxNum + 1).padStart(2, '0')}`;
}

/** Computes calendar days remaining until BG expiry relative to todayIso (negative = past expiry). */
export function getBgDaysRemaining(
  expiryDate: string,
  todayIso: string = new Date().toISOString().slice(0, 10),
): number {
  if (!isIsoDate(expiryDate) || !isIsoDate(todayIso)) return 0;
  const exp = Date.parse(`${expiryDate}T00:00:00Z`);
  const now = Date.parse(`${todayIso}T00:00:00Z`);
  return Math.round((exp - now) / (1000 * 60 * 60 * 24));
}

/** Resolves effective status (auto-flagging active BGs whose expiry date has passed as Expired). */
export function getEffectiveBgStatus(
  bg: Pick<BgEntryRecord, 'status' | 'expiryDate'>,
  todayIso: string = new Date().toISOString().slice(0, 10),
): BgStatus {
  if (bg.status === 'Released' || bg.status === 'Invoked' || bg.status === 'Expired') {
    return bg.status;
  }
  return getBgDaysRemaining(bg.expiryDate, todayIso) < 0 ? 'Expired' : 'Active';
}

export function isBgExpiringSoon(
  bg: Pick<BgEntryRecord, 'status' | 'expiryDate'>,
  todayIso: string = new Date().toISOString().slice(0, 10),
  thresholdDays = 30,
): boolean {
  if (getEffectiveBgStatus(bg, todayIso) !== 'Active') return false;
  const days = getBgDaysRemaining(bg.expiryDate, todayIso);
  return days >= 0 && days <= thresholdDays;
}

export function createBgEntry(
  existing: readonly BgEntryRecord[],
  input: CreateBgInput,
): { ok: true; entries: BgEntryRecord[]; created: BgEntryRecord } | { ok: false; error: string } {
  const bgNumber = input.bgNumber.trim().replace(/\s+/g, ' ');
  const bgCode = (input.bgCode ?? '').trim().replace(/\s+/g, ' ') || getNextBgCode(existing);
  const firmName = (input.firmName ?? '').trim().replace(/\s+/g, ' ');

  if (bgNumber.length < 2 && !(input.bgCode && bgCode.length >= 2)) {
    return { ok: false, error: 'BG No must be at least 2 characters.' };
  }

  if (bgNumber) {
    const key = normalizeBgKey(bgNumber);
    if (existing.some((b) => b.bgNumber && normalizeBgKey(b.bgNumber) === key)) {
      return { ok: false, error: `BG No "${bgNumber}" already exists.` };
    }
  }

  const issueDate = input.issueDate.trim();
  const expiryDate = input.expiryDate.trim();
  if (!isIsoDate(issueDate)) {
    return { ok: false, error: 'Please enter a valid Issue Date.' };
  }
  if (!isIsoDate(expiryDate)) {
    return { ok: false, error: 'Please enter a valid Expiry Date.' };
  }
  if (expiryDate < issueDate) {
    return { ok: false, error: 'Expiry Date cannot be earlier than Issue Date.' };
  }

  const claimDate = (input.claimDate ?? '').trim();
  if (claimDate && !isIsoDate(claimDate)) {
    return { ok: false, error: 'Please enter a valid Claim Expiry Date.' };
  }

  const partyName = input.partyName.trim().replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  if (partyName.length < 2) {
    return { ok: false, error: 'Please select or enter a Beneficiary / Party Name.' };
  }

  const bankName = input.bankName.trim().replace(/\s+/g, ' ');
  if (bankName.length < 2) {
    return { ok: false, error: 'Please enter Issuing Bank Name.' };
  }

  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'BG Amount must be greater than 0.' };
  }

  const marginRaw = Number(input.marginAmount ?? 0);
  const marginAmount =
    Number.isFinite(marginRaw) && marginRaw >= 0 ? Number(marginRaw.toFixed(2)) : 0;

  const commRaw = Number(input.bankCommission ?? 0);
  const bankCommission =
    Number.isFinite(commRaw) && commRaw >= 0 ? Number(commRaw.toFixed(2)) : 0;

  const companyIndex = ensureCompanyIndex(partyName);
  const now = new Date().toISOString().slice(0, 10);

  const created: BgEntryRecord = {
    id: `bg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    bgCode,
    firmName,
    bgNumber,
    issueDate,
    expiryDate,
    claimDate,
    companyIndex,
    partyName,
    bankName,
    bgType: BG_TYPES.includes(input.bgType) ? input.bgType : 'Performance BG',
    poReference: (input.poReference ?? '').trim(),
    amount: Number(amount.toFixed(2)),
    marginAmount,
    bankFdNote: (input.bankFdNote ?? '').trim(),
    bankCommission,
    sfms: (input.sfms ?? '').trim(),
    status: input.status && BG_STATUSES.includes(input.status) ? input.status : 'Active',
    notes: (input.notes ?? '').trim(),
    bgImage: (input.bgImage ?? '').trim(),
    bgImageName: (input.bgImageName ?? '').trim(),
    bgImageType: (input.bgImageType ?? '').trim(),
    createdAt: now,
    updatedAt: now,
  };

  return {
    ok: true,
    entries: [created, ...existing],
    created,
  };
}

export function updateBgEntry(
  existing: readonly BgEntryRecord[],
  targetId: string,
  patch: UpdateBgInput,
): { ok: true; entries: BgEntryRecord[]; updated: BgEntryRecord } | { ok: false; error: string } {
  const current = existing.find((b) => b.id === targetId);
  if (!current) {
    return { ok: false, error: 'Bank Guarantee entry not found.' };
  }

  const bgCode =
    patch.bgCode !== undefined
      ? patch.bgCode.trim().replace(/\s+/g, ' ')
      : current.bgCode;
  const firmName =
    patch.firmName !== undefined
      ? patch.firmName.trim().replace(/\s+/g, ' ')
      : current.firmName;

  const bgNumber =
    patch.bgNumber !== undefined
      ? patch.bgNumber.trim().replace(/\s+/g, ' ')
      : current.bgNumber;
  if (bgNumber.length < 2 && bgCode.length < 2) {
    return { ok: false, error: 'BG No must be at least 2 characters.' };
  }

  if (bgNumber) {
    const key = normalizeBgKey(bgNumber);
    if (existing.some((b) => b.id !== targetId && b.bgNumber && normalizeBgKey(b.bgNumber) === key)) {
      return { ok: false, error: `BG No "${bgNumber}" already exists.` };
    }
  }

  const issueDate =
    patch.issueDate !== undefined ? patch.issueDate.trim() : current.issueDate;
  const expiryDate =
    patch.expiryDate !== undefined ? patch.expiryDate.trim() : current.expiryDate;
  if (!isIsoDate(issueDate) || !isIsoDate(expiryDate)) {
    return { ok: false, error: 'Please select valid Issue and Expiry Dates.' };
  }
  if (
    (patch.issueDate !== undefined || patch.expiryDate !== undefined) &&
    expiryDate < issueDate
  ) {
    return { ok: false, error: 'Expiry Date cannot be earlier than Issue Date.' };
  }

  const claimDate =
    patch.claimDate !== undefined ? patch.claimDate.trim() : current.claimDate;
  if (claimDate && !isIsoDate(claimDate)) {
    return { ok: false, error: 'Please enter a valid Claim Date.' };
  }

  const partyName =
    patch.partyName !== undefined
      ? patch.partyName.trim().replace(/\u00a0/g, ' ').replace(/\s+/g, ' ')
      : current.partyName;
  if (partyName.length < 2) {
    return { ok: false, error: 'Beneficiary / Party Name cannot be empty.' };
  }

  const bankName =
    patch.bankName !== undefined
      ? patch.bankName.trim().replace(/\s+/g, ' ')
      : current.bankName;
  if (bankName.length < 2) {
    return { ok: false, error: 'Issuing Bank Name cannot be empty.' };
  }

  const amount = patch.amount !== undefined ? Number(patch.amount) : current.amount;
  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    (patch.amount !== undefined && current.amount > 0 && amount <= 0)
  ) {
    return { ok: false, error: 'BG Amount must be a valid non-negative number.' };
  }

  const marginRaw =
    patch.marginAmount !== undefined ? Number(patch.marginAmount) : current.marginAmount;
  const marginAmount =
    Number.isFinite(marginRaw) && marginRaw >= 0 ? Number(marginRaw.toFixed(2)) : 0;

  const commRaw =
    patch.bankCommission !== undefined ? Number(patch.bankCommission) : current.bankCommission;
  const bankCommission =
    Number.isFinite(commRaw) && commRaw >= 0 ? Number(commRaw.toFixed(2)) : 0;

  const updated: BgEntryRecord = {
    ...current,
    bgCode,
    firmName,
    bgNumber,
    issueDate,
    expiryDate,
    claimDate,
    companyIndex: ensureCompanyIndex(partyName),
    partyName,
    bankName,
    bgType: patch.bgType && BG_TYPES.includes(patch.bgType) ? patch.bgType : current.bgType,
    poReference:
      patch.poReference !== undefined ? patch.poReference.trim() : current.poReference,
    amount: Number(amount.toFixed(2)),
    marginAmount,
    bankFdNote:
      patch.bankFdNote !== undefined ? patch.bankFdNote.trim() : current.bankFdNote,
    bankCommission,
    sfms: patch.sfms !== undefined ? patch.sfms.trim() : current.sfms,
    status: patch.status && BG_STATUSES.includes(patch.status) ? patch.status : current.status,
    notes: patch.notes !== undefined ? patch.notes.trim() : current.notes,
    bgImage: patch.bgImage !== undefined ? patch.bgImage.trim() : current.bgImage,
    bgImageName:
      patch.bgImageName !== undefined ? patch.bgImageName.trim() : current.bgImageName,
    bgImageType:
      patch.bgImageType !== undefined ? patch.bgImageType.trim() : current.bgImageType,
    updatedAt: new Date().toISOString().slice(0, 10),
  };

  return {
    ok: true,
    entries: existing.map((b) => (b.id === targetId ? updated : b)),
    updated,
  };
}

export function deleteBgEntry(
  existing: readonly BgEntryRecord[],
  targetId: string,
): BgEntryRecord[] {
  return existing.filter((b) => b.id !== targetId);
}

function normalizeLoadedBgEntries(raw: unknown): BgEntryRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: BgEntryRecord[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<BgEntryRecord>;
    const bgCode =
      typeof obj.bgCode === 'string' ? obj.bgCode.trim().replace(/\s+/g, ' ') : '';
    const bgNumber =
      typeof obj.bgNumber === 'string' ? obj.bgNumber.trim().replace(/\s+/g, ' ') : '';
    const partyName =
      typeof obj.partyName === 'string'
        ? obj.partyName.trim().replace(/\u00a0/g, ' ').replace(/\s+/g, ' ')
        : '';
    const bankName =
      typeof obj.bankName === 'string' ? obj.bankName.trim().replace(/\s+/g, ' ') : '';
    const issueDate = typeof obj.issueDate === 'string' ? obj.issueDate.trim() : '';
    const expiryDate = typeof obj.expiryDate === 'string' ? obj.expiryDate.trim() : '';
    const amount = Number(obj.amount);

    if (
      (!bgNumber && !bgCode) ||
      !partyName ||
      !bankName ||
      !isIsoDate(issueDate) ||
      !isIsoDate(expiryDate) ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      continue;
    }

    const dedupKey = normalizeBgKey(bgNumber || bgCode);
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    const companyIndex = ensureCompanyIndex(partyName);
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : `bg-${companyIndex}-${out.length}`,
      bgCode: bgCode || `BG-${String(out.length + 1).padStart(2, '0')}`,
      firmName: typeof obj.firmName === 'string' ? obj.firmName.trim() : '',
      bgNumber,
      issueDate,
      expiryDate,
      claimDate: typeof obj.claimDate === 'string' ? obj.claimDate.trim() : '',
      companyIndex,
      partyName,
      bankName,
      bgType: obj.bgType && BG_TYPES.includes(obj.bgType) ? obj.bgType : 'Performance BG',
      poReference: typeof obj.poReference === 'string' ? obj.poReference.trim() : '',
      amount: Number(amount.toFixed(2)),
      marginAmount:
        typeof obj.marginAmount === 'number' && Number.isFinite(obj.marginAmount)
          ? Math.max(0, Number(obj.marginAmount.toFixed(2)))
          : 0,
      bankFdNote: typeof obj.bankFdNote === 'string' ? obj.bankFdNote.trim() : '',
      bankCommission:
        typeof obj.bankCommission === 'number' && Number.isFinite(obj.bankCommission)
          ? Math.max(0, Number(obj.bankCommission.toFixed(2)))
          : 0,
      sfms: typeof obj.sfms === 'string' ? obj.sfms.trim() : '',
      status: obj.status && BG_STATUSES.includes(obj.status) ? obj.status : 'Active',
      notes: typeof obj.notes === 'string' ? obj.notes.trim() : '',
      bgImage: typeof obj.bgImage === 'string' ? obj.bgImage.trim() : '',
      bgImageName: typeof obj.bgImageName === 'string' ? obj.bgImageName.trim() : '',
      bgImageType: typeof obj.bgImageType === 'string' ? obj.bgImageType.trim() : '',
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt.trim()
          : issueDate,
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt.trim()
          : issueDate,
    });
  }
  return out;
}

/** Merges any missing master BG entries from INITIAL_BG_ENTRIES into existing entries. */
export function mergeSeedBgEntries(
  existing: readonly BgEntryRecord[],
  seedRows: readonly BgEntryRecord[] = INITIAL_BG_ENTRIES,
): BgEntryRecord[] {
  const existingKeys = new Set(
    existing.map((b) => normalizeBgKey(b.bgNumber || b.bgCode)),
  );
  const existingCodes = new Set(
    existing.map((b) => normalizeBgKey(b.bgCode)).filter(Boolean),
  );

  const combined = [...existing];
  for (const row of seedRows) {
    const key = normalizeBgKey(row.bgNumber || row.bgCode);
    const codeKey = normalizeBgKey(row.bgCode);
    if (existingKeys.has(key) || (codeKey && existingCodes.has(codeKey))) {
      continue;
    }
    combined.push({
      ...row,
      companyIndex: ensureCompanyIndex(row.partyName),
    });
  }
  return combined;
}

export function loadBgEntries(): BgEntryRecord[] {
  if (typeof window === 'undefined') {
    return mergeSeedBgEntries([]);
  }
  try {
    const raw = window.localStorage.getItem(BG_ENTRIES_STORAGE_KEY);
    const existing = raw ? normalizeLoadedBgEntries(JSON.parse(raw)) : [];
    if (!window.localStorage.getItem(BG_SEED_APPLIED_KEY)) {
      const merged = mergeSeedBgEntries(existing);
      saveBgEntries(merged);
      window.localStorage.setItem(BG_SEED_APPLIED_KEY, '1');
      return merged;
    }
    return existing;
  } catch {
    return mergeSeedBgEntries([]);
  }
}

export function saveBgEntries(entries: readonly BgEntryRecord[]): void {
  try {
    window.localStorage.setItem(BG_ENTRIES_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    throw new Error('Browser storage quota exceeded. Try a smaller BG copy image.');
  }
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Exports BG register rows as CSV matching all 15 columns (sheet columns + Status). */
export function bgEntriesToCsv(
  entries: readonly BgEntryRecord[],
  todayIso: string = new Date().toISOString().slice(0, 10),
): string {
  const header = [
    'BG-Number',
    'Firm Name',
    'Po Number',
    'Bg Number',
    'Party Name',
    'Bank Name',
    'Claim Date',
    'Issue Date',
    'Expiry Date',
    'Amount',
    'Bank FD',
    'Bank Commission',
    'SFMS',
    'Status',
    'Remark',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const bg of entries) {
    lines.push(
      [
        bg.bgCode,
        bg.firmName,
        bg.poReference,
        bg.bgNumber,
        bg.partyName,
        bg.bankName,
        bg.claimDate,
        bg.issueDate,
        bg.expiryDate,
        bg.amount,
        bg.bankFdNote || bg.marginAmount,
        bg.bankCommission,
        bg.sfms,
        getEffectiveBgStatus(bg, todayIso),
        bg.notes,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}
