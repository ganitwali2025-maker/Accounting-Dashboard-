export type AppTheme = 'violet' | 'sage' | 'ocean' | 'rosewood';

export const THEME_STORAGE_KEY = 'gst_app_theme_v2';

export interface ThemeOption {
  id: AppTheme;
  name: string;
  subtitle: string;
  previewBg: string;
  previewCard: string;
  previewAccent: string;
  previewText: string;
}

export const APP_THEMES: ThemeOption[] = [
  {
    id: 'violet',
    name: 'DataOrbit Dark Purple (Default)',
    subtitle: 'DataOrbit dark-purple shell, crisp light sheet & gold highlights',
    previewBg: '#E8ECF4',
    previewCard: '#27125C',
    previewAccent: '#F5C518',
    previewText: '#16053A',
  },
  {
    id: 'sage',
    name: 'Sage Planner',
    subtitle: 'Botanical frame, warm pastel sheet & sage highlights',
    previewBg: '#EAE6DC',
    previewCard: '#3E5737',
    previewAccent: '#85AF78',
    previewText: '#151410',
  },
  {
    id: 'ocean',
    name: 'Midnight Sapphire',
    subtitle: 'Deep sapphire frame, cool ivory ledger & gold highlights',
    previewBg: '#EFF3F8',
    previewCard: '#1A3B6E',
    previewAccent: '#F2C744',
    previewText: '#111D30',
  },
  {
    id: 'rosewood',
    name: 'Plum & Champagne',
    subtitle: 'Rosewood plum frame, champagne sheet & gold highlights',
    previewBg: '#F4EFEE',
    previewCard: '#5E2C42',
    previewAccent: '#F2C744',
    previewText: '#24131A',
  },
];

const VALID_THEMES = new Set<AppTheme>(['violet', 'sage', 'ocean', 'rosewood']);

export function getStoredTheme(): AppTheme {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'dark-blue') return 'ocean';
    if (raw === 'dark-purple') return 'violet';
    if (raw === 'tally') return 'sage';
    if (raw && VALID_THEMES.has(raw as AppTheme)) {
      return raw as AppTheme;
    }
  } catch {}
  return 'violet';
}

export function applyTheme(theme: AppTheme): void {
  const safeTheme: AppTheme = VALID_THEMES.has(theme) ? theme : 'violet';
  if (typeof document !== 'undefined') {
    if (safeTheme === 'violet') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', safeTheme);
    }
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, safeTheme);
  } catch {}
}

export function initTheme(): AppTheme {
  const stored = getStoredTheme();
  applyTheme(stored);
  return stored;
}
