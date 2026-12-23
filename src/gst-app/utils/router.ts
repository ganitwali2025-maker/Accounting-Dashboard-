import { ViewType } from '../types/gst';

export const ROUTE_PATH_MAP: Record<ViewType, string> = {
  overview: '#/gst/overview',
  itc: '#/gst/itc-vs-gstr2b',
  liab: '#/gst/liability',
  steps: '#/gst/workflow',
  g1: '#/gst/gstr-1-sales-register',
  'g1-sheet': '#/gst/gstr1-sheet',
  'itc-reg': '#/gst/purchase',
  rcm: '#/gst/rcm',
  g2b: '#/gst/gstr2b',
  rec: '#/gst/reconciliation',
  set: '#/gst/settings',
  'reco-matched': '#/gst/reco-matched',
  'reco-missing-books': '#/gst/missing-in-books',
  'reco-missing-2b': '#/gst/missing-in-2b',
  'reco-not-match': '#/gst/not-match',
  'old-itc': '#/gst/old-itc',
  'not-claim-itc': '#/gst/not-claim-itc',
  calendar: '#/gst/calendar',
  laws: '#/gst/updates',
  help: '#/gst/help-support'
};

export const PATH_VIEW_MAP: Record<string, ViewType> = {
  '#/gst/overview': 'overview',
  '#/gst/itc-vs-gstr2b': 'itc',
  '#/gst/liability': 'liab',
  '#/gst/workflow': 'steps',
  '#/gst/itc-reconciliation': 'steps',
  '#/gst/gstr-3b-liability': 'steps',
  '#/gst/reports-audit-trail': 'steps',
  '#/gst/gstr-1-sales-register': 'g1',
  '#/gst/gstr1-sheet': 'g1-sheet',
  '#/gst/purchase': 'itc-reg',
  '#/gst/rcm': 'rcm',
  '#/gst/gstr2b': 'g2b',
  '#/gst/reconciliation': 'rec',
  '#/gst/settings': 'set',
  '#/gst/reco-matched': 'reco-matched',
  '#/gst/missing-in-books': 'reco-missing-books',
  '#/gst/missing-in-2b': 'reco-missing-2b',
  '#/gst/not-match': 'reco-not-match',
  '#/gst/old-itc': 'old-itc',
  '#/gst/not-claim-itc': 'not-claim-itc',
  '#/gst/calendar': 'calendar',
  '#/gst/updates': 'laws',
  '#/gst/help-support': 'help'
};

export function getViewFromPath(pathOrHash: string): ViewType | null {
  if (!pathOrHash) return null;
  const raw = pathOrHash.trim().toLowerCase();
  if (raw.startsWith('#group-') || raw.startsWith('#sheet-')) return 'steps';
  return PATH_VIEW_MAP[raw] || null;
}

export function getPathForView(view: ViewType): string {
  return ROUTE_PATH_MAP[view] || '#/gst/itc-vs-gstr2b';
}

export function getQueryParams(): { fy?: string; month?: string; tab?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const params = new URLSearchParams(window.location.search);
    const fy = params.get('fy')?.trim() || undefined;
    const month = params.get('month')?.trim() || undefined;
    const tab = params.get('tab')?.trim() || undefined;
    return { fy, month, tab };
  } catch {
    return {};
  }
}

export function buildUrl(view: ViewType, _fy?: string, _month?: string, hash?: string): string {
  if (hash) {
    return hash.startsWith('#') ? hash : `#${hash}`;
  }
  if (typeof window !== 'undefined' && view === 'steps') {
    const curHash = window.location.hash.toLowerCase();
    if (curHash.startsWith('#group-') || curHash.startsWith('#sheet-') || curHash.startsWith('#/gst/')) {
      return window.location.hash;
    }
    const activeGroup = localStorage.getItem('gst_active_group');
    if (activeGroup) {
      return `#group-${activeGroup.toLowerCase()}`;
    }
  }
  return getPathForView(view);
}

/**
 * Hash-only navigation inside Orbit host so PayTrack pathname routing is never mutated.
 */
export function navigateTo(view: ViewType, fy?: string, month?: string, _replace = false, hash?: string) {
  if (typeof window === 'undefined') return;
  const targetHash = buildUrl(view, fy, month, hash);
  window.dispatchEvent(new CustomEvent('gst-embedded-view-change', { detail: { view, hash: targetHash } }));
  if (!window.location.hash.startsWith('#/gst/') && !window.location.hash.startsWith('#group-') && !window.location.hash.startsWith('#sheet-')) {
    return;
  }
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  }
}

export function updateQueryParams(_params: { fy?: string; month?: string; tab?: string }) {
  // Handled cleanly inside Orbit session state without mutating top-level query string
}
