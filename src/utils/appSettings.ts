export interface FxRateMap {
  USD: number;
  GBP: number;
  EUR: number;
  AED: number;
}

export interface TaxRates {
  cgstRate: number;
  sgstRate: number;
  tdsRate: number;
}

export interface AppSettings {
  organizationName: string;
  ownerName: string;
  ledgerSubtitle: string;
  tagline: string;
  logoImage: string;
  defaultFY: string;
  cgstRate: number;
  sgstRate: number;
  tdsRate: number;
  gstGstr1DueDay: number;
  gstGstr3bDueDay: number;
  rule86bApplicable: boolean;
  rule86bCashMinPct: number;
  interestRateLatePayment: number;
  interestRateExcessItc: number;
  lateFeePerDayGstr1: number;
  lateFeePerDayGstr3b: number;
  lateFeeCapGstr1: number;
  lateFeeCapGstr3b: number;
  fxRates: FxRateMap;
}

export const SETTINGS_STORAGE_KEY = 'rashmiSupplySettingsV1';

export const DEFAULT_SETTINGS: AppSettings = {
  organizationName: 'Lokesh Rajak – Accountant',
  ownerName: 'Lokesh Rajak',
  ledgerSubtitle: 'Accountant',
  tagline: 'Manage Smartly • Track Daily • Complete on Time',
  logoImage: '',
  defaultFY: 'ALL',
  cgstRate: 9,
  sgstRate: 9,
  tdsRate: 0.1,
  gstGstr1DueDay: 11,
  gstGstr3bDueDay: 20,
  rule86bApplicable: false,
  rule86bCashMinPct: 1,
  interestRateLatePayment: 18,
  interestRateExcessItc: 24,
  lateFeePerDayGstr1: 50,
  lateFeePerDayGstr3b: 50,
  lateFeeCapGstr1: 5000,
  lateFeeCapGstr3b: 5000,
  fxRates: {
    USD: 86.5,
    GBP: 109.8,
    EUR: 93.4,
    AED: 23.55,
  },
};

function sanitizePositive(value: unknown, fallback: number): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : fallback;
}

function sanitizeDayOfMonth(value: unknown, fallback: number): number {
  const num = Math.round(Number(value));
  return Number.isFinite(num) && num >= 1 && num <= 28 ? num : fallback;
}

export function normalizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_SETTINGS;
  }
  const obj = raw as Partial<AppSettings>;
  const fx = (obj.fxRates ?? {}) as Partial<FxRateMap>;

  const rawOrg =
    typeof obj.organizationName === 'string' && obj.organizationName.trim()
      ? obj.organizationName.trim()
      : '';
  const rawOwner =
    typeof obj.ownerName === 'string' && obj.ownerName.trim()
      ? obj.ownerName.trim()
      : '';
  const rawSubtitle =
    typeof obj.ledgerSubtitle === 'string' && obj.ledgerSubtitle.trim()
      ? obj.ledgerSubtitle.trim()
      : '';
  const rawTagline =
    typeof obj.tagline === 'string' && obj.tagline.trim()
      ? obj.tagline.trim()
      : '';

  const rawLogo =
    typeof obj.logoImage === 'string' ? obj.logoImage.trim() : '';
  const validLogo =
    rawLogo.startsWith('data:image/') ||
    rawLogo.startsWith('https://') ||
    rawLogo.startsWith('http://') ||
    rawLogo.startsWith('/')
      ? rawLogo
      : '';

  return {
    organizationName:
      rawOrg && rawOrg !== 'Rashmi Supply'
        ? rawOrg
        : DEFAULT_SETTINGS.organizationName,
    ownerName:
      rawOwner && rawOwner !== 'Rashmi' ? rawOwner : DEFAULT_SETTINGS.ownerName,
    ledgerSubtitle:
      rawSubtitle && rawSubtitle !== 'Supply Ledger'
        ? rawSubtitle
        : DEFAULT_SETTINGS.ledgerSubtitle,
    tagline: rawTagline || DEFAULT_SETTINGS.tagline,
    logoImage: validLogo,
    defaultFY:
      typeof obj.defaultFY === 'string' && obj.defaultFY.trim()
        ? obj.defaultFY.trim()
        : DEFAULT_SETTINGS.defaultFY,
    cgstRate: sanitizePositive(obj.cgstRate, DEFAULT_SETTINGS.cgstRate),
    sgstRate: sanitizePositive(obj.sgstRate, DEFAULT_SETTINGS.sgstRate),
    tdsRate: sanitizePositive(obj.tdsRate, DEFAULT_SETTINGS.tdsRate),
    gstGstr1DueDay: sanitizeDayOfMonth(obj.gstGstr1DueDay, DEFAULT_SETTINGS.gstGstr1DueDay),
    gstGstr3bDueDay: sanitizeDayOfMonth(obj.gstGstr3bDueDay, DEFAULT_SETTINGS.gstGstr3bDueDay),
    rule86bApplicable: Boolean(obj.rule86bApplicable),
    rule86bCashMinPct: sanitizePositive(obj.rule86bCashMinPct, DEFAULT_SETTINGS.rule86bCashMinPct),
    interestRateLatePayment: sanitizePositive(obj.interestRateLatePayment, DEFAULT_SETTINGS.interestRateLatePayment),
    interestRateExcessItc: sanitizePositive(obj.interestRateExcessItc, DEFAULT_SETTINGS.interestRateExcessItc),
    lateFeePerDayGstr1: sanitizePositive(obj.lateFeePerDayGstr1, DEFAULT_SETTINGS.lateFeePerDayGstr1),
    lateFeePerDayGstr3b: sanitizePositive(obj.lateFeePerDayGstr3b, DEFAULT_SETTINGS.lateFeePerDayGstr3b),
    lateFeeCapGstr1: sanitizePositive(obj.lateFeeCapGstr1, DEFAULT_SETTINGS.lateFeeCapGstr1),
    lateFeeCapGstr3b: sanitizePositive(obj.lateFeeCapGstr3b, DEFAULT_SETTINGS.lateFeeCapGstr3b),
    fxRates: {
      USD: sanitizePositive(fx.USD, DEFAULT_SETTINGS.fxRates.USD) || DEFAULT_SETTINGS.fxRates.USD,
      GBP: sanitizePositive(fx.GBP, DEFAULT_SETTINGS.fxRates.GBP) || DEFAULT_SETTINGS.fxRates.GBP,
      EUR: sanitizePositive(fx.EUR, DEFAULT_SETTINGS.fxRates.EUR) || DEFAULT_SETTINGS.fxRates.EUR,
      AED: sanitizePositive(fx.AED, DEFAULT_SETTINGS.fxRates.AED) || DEFAULT_SETTINGS.fxRates.AED,
    },
  };
}

export function loadAppSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

/** Extracts up to two uppercase initials from a display name. */
export function getNameInitials(name: string, fallback = 'LR'): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

/** Reads an uploaded image file and center-crops it to a compact square Data URL for safe localStorage persistence. */
export function readAndResizeLogoFile(file: File, size = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, WebP, or SVG).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        reject(new Error('Empty image data.'));
        return;
      }
      if (file.type === 'image/svg+xml' || dataUrl.length < 40_000) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(dataUrl);
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          const minSide = Math.min(img.naturalWidth || size, img.naturalHeight || size);
          const sx = Math.max(0, ((img.naturalWidth || size) - minSide) / 2);
          const sy = Math.max(0, ((img.naturalHeight || size) - minSide) / 2);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/webp', 0.9));
        } catch {
          resolve(dataUrl);
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
