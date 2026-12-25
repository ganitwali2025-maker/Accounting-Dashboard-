export const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwkVN6p_YieRP30obpUrl-tem_M0p50WRhuDvU8v_IW3Y0VD43vNRdIKouJ_e-nGzT5dw/exec';
export const APPS_SCRIPT_SECRET = 'MY_GST_SECRET_KEY_123';

export interface SheetSyncPayload {
  action: 'upsert' | 'delete' | 'clear' | 'lock' | 'unlock' | 'read';
  sheet: string;
  headers?: string[];
  rows?: { id: string; values: (string | number)[] }[];
  ids?: string[];
}

async function fetchWithTimeout(input: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function syncModuleToSheets(
  payload: SheetSyncPayload
): Promise<{ success: boolean; count?: number; error?: string | null }> {
  const timeoutMs = payload.action === 'upsert' && (payload.rows?.length || 0) > 50 ? 25000 : 15000;

  // 1. Try local backend proxy
  try {
    const res = await fetchWithTimeout('/api/sheets/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, timeoutMs);

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        return data;
      }
    }
  } catch (_) {}

  // 2. Direct fallback to Google Apps Script Web App (vital on Vercel, uses text/plain to avoid browser CORS preflight)
  try {
    const directRes = await fetchWithTimeout(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: APPS_SCRIPT_SECRET,
        ...payload
      })
    }, timeoutMs);

    const directJson = await directRes.json();
    return {
      success: Boolean(directJson.ok),
      count: directJson.count || 0,
      error: directJson.error || null
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { success: false, error: msg };
  }
}

export async function readModuleFromSheets(
  sheet: string
): Promise<{ success: boolean; rows: any[]; count: number; error?: string | null }> {
  // 1. Try local backend proxy
  try {
    const res = await fetchWithTimeout('/api/sheets/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'read', sheet })
    }, 12000);

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.rows)) {
        return { success: true, rows: data.rows, count: data.count || data.rows.length };
      }
    }
  } catch (_) {}

  // 2. Direct fallback to Google Apps Script Web App (vital on Vercel, uses text/plain to avoid browser CORS preflight)
  try {
    const directRes = await fetchWithTimeout(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: APPS_SCRIPT_SECRET,
        action: 'read',
        sheet
      })
    }, 12000);

    const directJson = await directRes.json();
    if (directJson.ok && Array.isArray(directJson.rows)) {
      return { success: true, rows: directJson.rows, count: directJson.rows.length };
    }
    return { success: false, rows: [], count: 0, error: directJson.error || 'Failed to read sheet' };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { success: false, rows: [], count: 0, error: msg };
  }
}
