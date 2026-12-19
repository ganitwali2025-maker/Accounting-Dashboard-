import type { InvoiceRecord } from '../data/invoicesData.ts';
import type { ClientProfile } from './clientDirectory.ts';
import {
  computeDashboardKPIs,
  getCompanyName,
  getLiveDueDays,
  groupPendingByPO,
  groupReceivedByPO,
  type PendingPoGroup,
  type ReceivedPoGroup,
} from './invoiceMetrics.ts';

export type PartyGroupId =
  | 'RML'
  | 'OASPL'
  | 'OMPL'
  | 'OSPPL'
  | 'RCL'
  | 'RMIPL'
  | 'OTHER_DEBTORS';

export interface PartyGroupDefinition {
  id: PartyGroupId;
  code: string;
  title: string;
  shortDesc: string;
  defaultParties: readonly string[];
}

export interface PartyGroupSummary {
  group: PartyGroupDefinition;
  parties: string[];
  scopedInvoices: InvoiceRecord[];
  invoiceCount: number;
  paidCount: number;
  dueCount: number;
  totalGross: number;
  totalBasic: number;
  totalGst: number;
  totalTds: number;
  totalReceived: number;
  totalOutstanding: number;
  collectionPct: number;
  pendingRows: InvoiceRecord[];
  pendingRows30Plus: InvoiceRecord[];
  poGroups30Plus: PendingPoGroup[];
  totalPending30PlusDue: number;
  totalPending30PlusBills: number;
  receivedRows: InvoiceRecord[];
  receivedPoGroups: ReceivedPoGroup[];
}

/**
 * Canonical Sundry Debtors Group definitions matching the user's Sundry Debtors
 * Group Summary PDF and Rashmi Group accounting records.
 */
export const PARTY_GROUPS: readonly PartyGroupDefinition[] = [
  {
    id: 'RML',
    code: 'RML',
    title: 'Rashmi Metaliks Group',
    shortDesc: 'DIP, MBF-1, RML-6 & Paradigm units',
    defaultParties: [
      'RASHMI METALIKS LIMITED(DIP)',
      'RASHMI METALIKS LIMITED (MBF - 1)',
      'Rashmi 6 Paradigm Ltd',
      'Rashmi Metaliks Limited(Dip) RML-6',
      'RASHMI METALIKS LIMITED',
      'Rashmi Green Hydrogen Steel Pvt Ltd',
    ],
  },
  {
    id: 'OASPL',
    code: 'OASPL',
    title: 'Orissa Alloy Steel Group',
    shortDesc: 'Alloy Steel, 900TPD & Pellet units',
    defaultParties: [
      'ORISSA ALLOY STEEL PVT.LTD',
      'ORISSA ALLOY STEEL PVT.LTD.(900TPD)',
      'ORISSA ALLOY STEEL PVT.LTD.(PELLET)',
    ],
  },
  {
    id: 'OMPL',
    code: 'OMPL',
    title: 'Orissa Metaliks Group',
    shortDesc: 'Unit-I, 600TPD & Unit-II',
    defaultParties: [
      'ORISSA METALIKS PRIVATE LIMITED(UNIT-I)',
      'ORISSA METALIKS PVT LTD (600TPD)',
      'ORISSA METALIKS PVT. LTD.(UNIT-II)',
    ],
  },
  {
    id: 'OSPPL',
    code: 'OSPPL',
    title: 'Orissa Steel & Power Group',
    shortDesc: 'Steel & Power and 650TPD unit',
    defaultParties: [
      'ORISSA STEEL & POWER PRIVATE LIMITED',
      'ORISSA STEEL & POWER PVT.LTD.(650TPD)',
    ],
  },
  {
    id: 'RCL',
    code: 'RCL',
    title: 'Rashmi Cement Group',
    shortDesc: 'Rashmi Cement & Unit-III',
    defaultParties: [
      'RASHMI CEMENT LIMITED',
      'RASHMI CEMENT LTD(UNIT-III)',
    ],
  },
  {
    id: 'RMIPL',
    code: 'RMIPL',
    title: 'Rashmi Metallurgical Group',
    shortDesc: 'Metallurgical 650TPD & 1200TPD units',
    defaultParties: [
      'ORISSA METALLURGICAL INDUSTRY PVT.LTD.(650TPD)',
      'Rashmi Metallurgical Industry Pvt. Ltd.',
      'Rashmi Metallurgical Industry Pvt. Ltd.(1200TPD)',
    ],
  },
  {
    id: 'OTHER_DEBTORS',
    code: 'OTHER DEBTORS',
    title: 'Other Debtors',
    shortDesc: 'Independent steel, power & trading buyers',
    defaultParties: [
      'ANKUR UDYOG LIMITED (STEEL DIVISION)',
      'ARYAVRATA STEEL PVT.LTD',
      'ATIBIR INDUSTRIES COMPANY LTD. (UNIT-II)',
      'GALLANT ISPAT LIMITED',
      'JAI BALAJI INDUSTRIES LIMITED (DIP UNIT III)',
      'JAI BALAJI INDUSTRIES LTD. (JBIL-I)',
      'JAI BALAJI INDUSTRIES LTD.(UNIT-IV)',
      'MAA TARINI STEEL LLP',
      'Mahanadi Application Services',
      'PASSARY MINERALS MADHYA PVT LTD',
      'Shreesatya Sponge & Power Private Limited',
      'SPINTECH TUBES PRIVATE LIMITED',
      'SURYA ALLOY INDUSTRIES LIMITED',
      'SWASTIK ENTERPRISES',
      'Samiran Pattnaik',
    ],
  },
];

function normalizePartyName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([().-])\s*/g, '$1')
    .toUpperCase();
}

const EXACT_PARTY_TO_GROUP = new Map<string, PartyGroupId>();
for (const def of PARTY_GROUPS) {
  for (const name of def.defaultParties) {
    EXACT_PARTY_TO_GROUP.set(normalizePartyName(name), def.id);
    EXACT_PARTY_TO_GROUP.set(name.trim().replace(/\s+/g, ' ').toUpperCase(), def.id);
  }
}

function parseGroupTagFromNotes(notes: string | undefined): PartyGroupId | null {
  if (!notes) return null;
  const match = notes.match(/Group\s*:\s*([A-Za-z0-9_ -]+)/i);
  if (!match) return null;
  const token = match[1].trim().replace(/\s+/g, '_').toUpperCase();
  if (token === 'RML') return 'RML';
  if (token === 'OASPL') return 'OASPL';
  if (token === 'OMPL') return 'OMPL';
  if (token === 'OSPPL') return 'OSPPL';
  if (token === 'RCL') return 'RCL';
  if (token === 'RMIPL') return 'RMIPL';
  if (token === 'OTHER_DEBTORS' || token === 'OTHER DEBTORS'.replace(/\s+/g, '_') || token === 'SUNDRY_DEBTORS') {
    return 'OTHER_DEBTORS';
  }
  return null;
}

/** Resolves a company/party name (and optional custom client profile notes) to its PartyGroupId. */
export function resolvePartyGroupForName(
  companyName: string,
  customClients: readonly ClientProfile[] = [],
): PartyGroupId {
  const cleanUpper = companyName.trim().replace(/\s+/g, ' ').toUpperCase();
  const compactKey = normalizePartyName(companyName);

  const exact = EXACT_PARTY_TO_GROUP.get(cleanUpper) ?? EXACT_PARTY_TO_GROUP.get(compactKey);
  if (exact) return exact;

  for (const client of customClients) {
    const clientUpper = client.name.trim().replace(/\s+/g, ' ').toUpperCase();
    if (clientUpper === cleanUpper || normalizePartyName(client.name) === compactKey) {
      const tagged = parseGroupTagFromNotes(client.notes);
      if (tagged) return tagged;
    }
  }

  if (cleanUpper.includes('ORISSA ALLOY STEEL')) return 'OASPL';
  if (cleanUpper.includes('ORISSA METALIKS')) return 'OMPL';
  if (cleanUpper.includes('ORISSA STEEL')) return 'OSPPL';
  if (cleanUpper.includes('RASHMI CEMENT')) return 'RCL';
  if (cleanUpper.includes('METALLURGICAL INDUSTRY')) return 'RMIPL';
  if (
    cleanUpper.includes('RASHMI METALIKS') ||
    cleanUpper.includes('RASHMI 6 PARADIGM') ||
    cleanUpper.includes('RASHMI GREEN HYDROGEN')
  ) {
    return 'RML';
  }

  return 'OTHER_DEBTORS';
}

export function resolvePartyGroupForInvoice(
  inv: InvoiceRecord,
  customClients: readonly ClientProfile[] = [],
): PartyGroupId {
  const name = inv.companyName?.trim() || getCompanyName(inv.companyIndex);
  return resolvePartyGroupForName(name, customClients);
}

/** Aggregates invoice metrics, 30+ day bill queues, and 30+ day PO groups per Party Group. */
export function computePartyGroupSummaries(
  scopedInvoices: readonly InvoiceRecord[],
  customClients: readonly ClientProfile[] = [],
  referenceDate: Date = new Date(),
): PartyGroupSummary[] {
  const buckets = new Map<PartyGroupId, InvoiceRecord[]>();
  const partyMap = new Map<PartyGroupId, Map<string, string>>();

  for (const def of PARTY_GROUPS) {
    buckets.set(def.id, []);
    const pMap = new Map<string, string>();
    for (const party of def.defaultParties) {
      pMap.set(normalizePartyName(party), party);
    }
    partyMap.set(def.id, pMap);
  }

  for (const client of customClients) {
    const groupId = resolvePartyGroupForName(client.name, customClients);
    const pMap = partyMap.get(groupId);
    const norm = normalizePartyName(client.name);
    if (pMap && !pMap.has(norm)) {
      pMap.set(norm, client.name.trim());
    }
  }

  for (const inv of scopedInvoices) {
    const name = inv.companyName?.trim() || getCompanyName(inv.companyIndex);
    const groupId = resolvePartyGroupForInvoice(inv, customClients);
    buckets.get(groupId)?.push(inv);
    const pMap = partyMap.get(groupId);
    const norm = normalizePartyName(name);
    if (pMap && !pMap.has(norm)) {
      pMap.set(norm, name);
    }
  }

  return PARTY_GROUPS.map((def) => {
    const groupInvoices = buckets.get(def.id) ?? [];
    const kpis = computeDashboardKPIs(groupInvoices, 'ALL');
    const pendingRows = groupInvoices
      .filter((inv) => inv.isDue || inv.paymentReceived === null)
      .sort((a, b) => getLiveDueDays(b, referenceDate) - getLiveDueDays(a, referenceDate));

    const pendingRows30Plus = pendingRows.filter(
      (inv) => getLiveDueDays(inv, referenceDate) >= 30,
    );
    const poGroups30Plus = groupPendingByPO(pendingRows30Plus);
    const totalPending30PlusDue = Number(
      poGroups30Plus.reduce((sum, g) => sum + g.totalDue, 0).toFixed(2),
    );

    const receivedRows = groupInvoices
      .filter(
        (inv) =>
          inv.paymentReceived !== null && (!inv.isDue || inv.paymentReceived > 0),
      )
      .sort((a, b) => {
        const ad = a.paymentReceivedDate ?? a.date;
        const bd = b.paymentReceivedDate ?? b.date;
        return bd.localeCompare(ad) || b.date.localeCompare(a.date);
      });
    const receivedPoGroups = groupReceivedByPO(receivedRows);

    let totalBasic = 0;
    let totalGst = 0;
    let totalTds = 0;
    for (const inv of groupInvoices) {
      totalBasic += inv.basicValue ?? 0;
      totalGst += (inv.cgst ?? 0) + (inv.sgst ?? 0) + (inv.igst ?? 0);
      totalTds += inv.tds ?? 0;
    }

    return {
      group: def,
      parties: Array.from(partyMap.get(def.id)?.values() ?? def.defaultParties),
      scopedInvoices: groupInvoices,
      invoiceCount: kpis.invoiceCount,
      paidCount: kpis.paidCount,
      dueCount: kpis.dueCount,
      totalGross: kpis.totalGross,
      totalBasic: Number(totalBasic.toFixed(2)),
      totalGst: Number(totalGst.toFixed(2)),
      totalTds: Number(totalTds.toFixed(2)),
      totalReceived: kpis.totalReceived,
      totalOutstanding: kpis.totalOutstanding,
      collectionPct: kpis.collectionPct,
      pendingRows,
      pendingRows30Plus,
      poGroups30Plus,
      totalPending30PlusDue,
      totalPending30PlusBills: pendingRows30Plus.length,
      receivedRows,
      receivedPoGroups,
    };
  });
}
