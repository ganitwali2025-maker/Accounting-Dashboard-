import { COMPANIES, ensureCompanyIndex } from '../data/invoicesData.ts';
import {
  getCompanyBgColor,
  getCompanyColor,
  getCompanyInitials,
  type CompanySummary,
} from './invoiceMetrics.ts';

export interface ClientProfile {
  id: string;
  companyIndex: number;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  gstin: string;
  cityState: string;
  notes: string;
  createdAt: string;
}

export interface CreateClientInput {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  cityState?: string;
  notes?: string;
}

export const CLIENTS_STORAGE_KEY = 'rashmiSupplyClientsV1';

function normalizeClientKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function createClientRecord(
  existingClients: readonly ClientProfile[],
  input: CreateClientInput,
  knownCompanyNames: readonly string[] = COMPANIES,
): { ok: true; clients: ClientProfile[]; created: ClientProfile } | { ok: false; error: string } {
  const cleanName = input.name.trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2) {
    return { ok: false, error: 'Client / Company Name must be at least 2 characters.' };
  }

  const key = normalizeClientKey(cleanName);
  const existsInCompanies = knownCompanyNames.some(
    (c) => normalizeClientKey(c) === key,
  );
  const existsInCustom = existingClients.some(
    (c) => normalizeClientKey(c.name) === key,
  );

  if (existsInCompanies || existsInCustom) {
    return { ok: false, error: `Client "${cleanName}" already exists.` };
  }

  const email = (input.email ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const gstin = (input.gstin ?? '').trim().toUpperCase();
  if (gstin && gstin.length !== 15) {
    return { ok: false, error: 'GSTIN must be 15 characters (or leave blank).' };
  }

  const companyIndex = ensureCompanyIndex(cleanName);
  const nowIso = new Date().toISOString().slice(0, 10);

  const created: ClientProfile = {
    id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    companyIndex,
    name: cleanName,
    contactPerson: (input.contactPerson ?? '').trim(),
    phone: (input.phone ?? '').trim(),
    email,
    gstin,
    cityState: (input.cityState ?? '').trim(),
    notes: (input.notes ?? '').trim(),
    createdAt: nowIso,
  };

  return {
    ok: true,
    clients: [...existingClients, created],
    created,
  };
}

export function normalizeLoadedClients(raw: unknown): ClientProfile[] {
  if (!Array.isArray(raw)) return [];
  const result: ClientProfile[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<ClientProfile>;
    const name = typeof obj.name === 'string' ? obj.name.trim().replace(/\s+/g, ' ') : '';
    if (!name) continue;
    const key = normalizeClientKey(name);
    if (seen.has(key)) continue;
    seen.add(key);

    const companyIndex = ensureCompanyIndex(name);
    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `cli-${companyIndex}`,
      companyIndex,
      name,
      contactPerson: typeof obj.contactPerson === 'string' ? obj.contactPerson.trim() : '',
      phone: typeof obj.phone === 'string' ? obj.phone.trim() : '',
      email: typeof obj.email === 'string' ? obj.email.trim() : '',
      gstin: typeof obj.gstin === 'string' ? obj.gstin.trim().toUpperCase() : '',
      cityState: typeof obj.cityState === 'string' ? obj.cityState.trim() : '',
      notes: typeof obj.notes === 'string' ? obj.notes.trim() : '',
      createdAt:
        typeof obj.createdAt === 'string' && obj.createdAt.trim()
          ? obj.createdAt.trim()
          : new Date().toISOString().slice(0, 10),
    });
  }
  return result;
}

export const DEFAULT_VENDOR_DIRECTORY: ReadonlyArray<{
  name: string;
  group: string;
}> = [
  { name: 'ORISSA ALLOY STEEL PVT.LTD', group: 'OASPL' },
  { name: 'ORISSA ALLOY STEEL PVT.LTD.(900TPD)', group: 'OASPL' },
  { name: 'ORISSA ALLOY STEEL PVT.LTD.(PELLET)', group: 'OASPL' },
  { name: 'ORISSA METALIKS PRIVATE LIMITED(UNIT-I)', group: 'OMPL' },
  { name: 'ORISSA METALIKS PVT LTD (600TPD)', group: 'OMPL' },
  { name: 'ORISSA METALIKS PVT. LTD.(UNIT-II)', group: 'OMPL' },
  { name: 'ORISSA STEEL & POWER PRIVATE LIMITED', group: 'OSPPL' },
  { name: 'ORISSA STEEL & POWER PVT.LTD.(650TPD)', group: 'OSPPL' },
  { name: 'ANKUR UDYOG LIMITED (STEEL DIVISION)', group: 'OTHER DEBTORS' },
  { name: 'ARYAVRATA STEEL PVT.LTD', group: 'OTHER DEBTORS' },
  { name: 'ATIBIR INDUSTRIES COMPANY LTD. (UNIT-II)', group: 'OTHER DEBTORS' },
  { name: 'GALLANT ISPAT LIMITED', group: 'OTHER DEBTORS' },
  { name: 'JAI BALAJI INDUSTRIES LIMITED (DIP UNIT III)', group: 'OTHER DEBTORS' },
  { name: 'JAI BALAJI INDUSTRIES LTD. (JBIL-I)', group: 'OTHER DEBTORS' },
  { name: 'JAI BALAJI INDUSTRIES LTD.(UNIT-IV)', group: 'OTHER DEBTORS' },
  { name: 'MAA TARINI STEEL LLP', group: 'OTHER DEBTORS' },
  { name: 'Mahanadi Application Services', group: 'OTHER DEBTORS' },
  { name: 'PASSARY MINERALS MADHYA PVT LTD', group: 'OTHER DEBTORS' },
  { name: 'Shreesatya Sponge & Power Private Limited', group: 'OTHER DEBTORS' },
  { name: 'SPINTECH TUBES PRIVATE LIMITED', group: 'OTHER DEBTORS' },
  { name: 'SURYA ALLOY INDUSTRIES LIMITED', group: 'OTHER DEBTORS' },
  { name: 'SWASTIK ENTERPRISES', group: 'OTHER DEBTORS' },
  { name: 'RASHMI CEMENT LIMITED', group: 'RCL' },
  { name: 'RASHMI CEMENT LTD(UNIT-III)', group: 'RCL' },
  { name: 'ORISSA METALLURGICAL INDUSTRY PVT.LTD.(650TPD)', group: 'RMIPL' },
  { name: 'Rashmi Metallurgical Industry Pvt. Ltd.', group: 'RMIPL' },
  { name: 'Rashmi Metallurgical Industry Pvt. Ltd.(1200TPD)', group: 'RMIPL' },
  { name: 'RASHMI METALIKS LIMITED (MBF - 1)', group: 'RML' },
  { name: 'Samiran Pattnaik', group: 'Sundry Debtors' },
];

/**
 * Adds only missing Vendor & Customer entries (preserving all existing parties and
 * excluding opening debit/credit amounts).
 */
export function seedMissingVendorDirectory(
  existingClients: readonly ClientProfile[],
  knownCompanyNames: readonly string[] = COMPANIES,
): { clients: ClientProfile[]; addedCount: number } {
  const existingKeys = new Set<string>([
    ...knownCompanyNames.map((c) => normalizeClientKey(c)),
    ...existingClients.map((c) => normalizeClientKey(c.name)),
  ]);

  const result = [...existingClients];
  let addedCount = 0;

  for (const seed of DEFAULT_VENDOR_DIRECTORY) {
    const key = normalizeClientKey(seed.name);
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);

    const companyIndex = ensureCompanyIndex(seed.name);
    result.push({
      id: `cli-seed-${companyIndex}`,
      companyIndex,
      name: seed.name,
      contactPerson: '',
      phone: '',
      email: '',
      gstin: '',
      cityState: '',
      notes: `Sundry Debtors · Group: ${seed.group}`,
      createdAt: '2026-12-18',
    });
    addedCount += 1;
  }

  return { clients: result, addedCount };
}

export function loadCustomClients(): ClientProfile[] {
  try {
    const raw = window.localStorage.getItem(CLIENTS_STORAGE_KEY);
    const loaded = raw ? normalizeLoadedClients(JSON.parse(raw)) : [];
    const { clients, addedCount } = seedMissingVendorDirectory(loaded);
    if (addedCount > 0 || !raw) {
      saveCustomClients(clients);
    }
    return clients;
  } catch {
    return seedMissingVendorDirectory([]).clients;
  }
}

export function saveCustomClients(clients: readonly ClientProfile[]): void {
  try {
    window.localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(clients));
  } catch {
    // ignore storage quota errors
  }
}

/** Ensures newly created clients with 0 invoices still appear in Clients directory alongside billed clients. */
export function mergeClientsWithSummaries(
  summaries: readonly CompanySummary[],
  customClients: readonly ClientProfile[],
): CompanySummary[] {
  const byIndex = new Map<number, CompanySummary>();
  for (const s of summaries) {
    byIndex.set(s.companyIndex, s);
  }

  const merged = [...summaries];
  for (const c of customClients) {
    const idx = c.companyIndex >= 0 ? c.companyIndex : ensureCompanyIndex(c.name);
    if (byIndex.has(idx)) continue;
    const summary: CompanySummary = {
      companyIndex: idx,
      companyName: c.name,
      initials: getCompanyInitials(idx),
      color: getCompanyColor(idx),
      bgColor: getCompanyBgColor(idx),
      count: 0,
      qty: 0,
      gross: 0,
      due: 0,
      received: 0,
      outstanding: 0,
      paidCount: 0,
      unpaidCount: 0,
      overdueCount: 0,
      collectionPct: 0,
      latestDate: c.createdAt,
    };
    byIndex.set(idx, summary);
    merged.push(summary);
  }

  return merged;
}
