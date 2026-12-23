import { MonthlyStats, StepItem, BusinessSettings, RcmItem, InvoiceRecord } from '../types/gst';

export const SEED_MONTHLY_DATA: Record<string, MonthlyStats> = {};

export const SEED_STEPS: StepItem[] = [
  {
    id: 0,
    titleEn: 'GSTR-1 – Sales Output',
    titleHi: 'बिक्री विवरण',
    descEn: 'Record and verify outward supplies and output GST.',
    descHi: 'बिक्री एवं आउटपुट GST का मिलान और सत्यापन करें।',
    done: false,
    notes: []
  },
  {
    id: 1,
    titleEn: 'Input Tax Credit (ITC)',
    titleHi: 'इनपुट टैक्स क्रेडिट',
    descEn: 'Calculate eligible ITC from purchase records.',
    descHi: 'खरीद रिकॉर्ड के आधार पर पात्र ITC की गणना करें।',
    done: false,
    notes: []
  },
  {
    id: 2,
    titleEn: 'Reverse Charge Mechanism (RCM)',
    titleHi: 'रिवर्स चार्ज',
    descEn: 'Calculate RCM liability and eligible ITC.',
    descHi: 'RCM टैक्स देयता एवं पात्र ITC की गणना करें।',
    done: false,
    notes: []
  },
  {
    id: 3,
    titleEn: 'GSTR-2B – ITC Statement',
    titleHi: 'ITC विवरण',
    descEn: 'Verify eligible ITC as per GSTR-2B.',
    descHi: 'GSTR-2B के अनुसार पात्र ITC का सत्यापन करें।',
    done: false,
    notes: []
  },
  {
    id: 4,
    titleEn: 'ITC Reconciliation',
    titleHi: 'ITC मिलान',
    descEn: 'Reconcile purchase books with GSTR-2B and identify differences.',
    descHi: 'खरीद बुक एवं GSTR-2B का मिलान कर अंतर पहचानें।',
    done: false,
    notes: []
  }
];

export const SEED_RCM: RcmItem[] = [
  { head: 'Rent', amount: 0, rate: 18 },
  { head: 'Transport (GTA)', amount: 0, rate: 5 },
  { head: 'Security service', amount: 0, rate: 18 }
];

export const SEED_SETTINGS: BusinessSettings = {
  businessName: 'DataOrbit GST Workspace',
  gstin: '',
  filingFrequency: 'Monthly',
  state: 'Chhattisgarh',
  dueDateReminder: true,
  mismatchAlert: true,
  monthlySummaryEmail: false
};

// Rule #4: No real business invoices bundled in frontend build; loads live from Google Sheets / localStorage / Import.
export const SEED_INVOICES: InvoiceRecord[] = [];
