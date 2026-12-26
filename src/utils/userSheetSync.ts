import { readModuleFromSheets, syncModuleToSheets } from '../gst-app/services/sheetSync.ts';
import { normalizeUsersList, type UserAccount } from './userAccess.ts';

const USERS_SHEET_TAB = 'DataOrbit_Users';

export const USERS_SHEET_HEADERS = [
  'ID',
  'User ID',
  'Name',
  'Designation',
  'Password Hash',
  'Role',
  'Allowed Tabs',
  'Page Modes',
  'App Access',
  'Active',
  'Is Primary',
  'Created At',
  'Last Login At',
];

function userToSheetRow(u: UserAccount): { id: string; values: (string | number)[] } {
  return {
    id: u.id,
    values: [
      u.id,
      u.userId,
      u.name,
      u.designation,
      u.passwordHash,
      u.role,
      JSON.stringify(u.allowedTabs ?? []),
      JSON.stringify(u.pageModes ?? {}),
      JSON.stringify(u.appAccess ?? { paytrack: true, gstDesk: false, loanDesk: false }),
      u.active ? 'true' : 'false',
      u.isPrimary ? 'true' : 'false',
      u.createdAt || '',
      u.lastLoginAt || '',
    ],
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sheetRowToRawUser(values: unknown[]): Record<string, unknown> | null {
  if (!Array.isArray(values) || values.length < 5) return null;
  const id = String(values[0] ?? '').trim();
  const userId = String(values[1] ?? '').trim();
  const name = String(values[2] ?? '').trim();
  const designation = String(values[3] ?? '').trim();
  const passwordHash = String(values[4] ?? '').trim();
  if (!id || !userId || !passwordHash) return null;

  const role = String(values[5] ?? 'user').trim().toLowerCase() === 'admin' ? 'admin' : 'user';
  const allowedTabs = safeJsonParse<string[]>(values[6], []);
  const pageModes = safeJsonParse<Record<string, string>>(values[7], {});
  const appAccess = safeJsonParse<Record<string, boolean>>(values[8], {
    paytrack: true,
    gstDesk: role === 'admin',
    loanDesk: role === 'admin',
  });
  const active = String(values[9] ?? 'true').trim().toLowerCase() !== 'false';
  const isPrimary = String(values[10] ?? 'false').trim().toLowerCase() === 'true';
  const createdAt = String(values[11] ?? '').trim();
  const lastLoginRaw = String(values[12] ?? '').trim();

  return {
    id,
    userId,
    name,
    designation,
    passwordHash,
    role,
    allowedTabs,
    pageModes,
    appAccess,
    active,
    isPrimary,
    createdAt,
    lastLoginAt: lastLoginRaw || null,
  };
}

export async function pushUsersToGoogleSheet(users: UserAccount[]): Promise<boolean> {
  if (!Array.isArray(users) || users.length === 0) return false;
  const res = await syncModuleToSheets({
    action: 'upsert',
    sheet: USERS_SHEET_TAB,
    headers: USERS_SHEET_HEADERS,
    rows: users.map(userToSheetRow),
  });
  return res.success;
}

export async function deleteUserFromGoogleSheet(userId: string): Promise<boolean> {
  if (!userId) return false;
  const res = await syncModuleToSheets({
    action: 'delete',
    sheet: USERS_SHEET_TAB,
    headers: USERS_SHEET_HEADERS,
    ids: [userId],
  });
  return res.success;
}

export async function pullUsersFromGoogleSheet(): Promise<{
  ok: boolean;
  users: UserAccount[];
}> {
  const res = await readModuleFromSheets(USERS_SHEET_TAB);
  if (!res.success || !Array.isArray(res.rows)) {
    return { ok: false, users: [] };
  }
  if (res.rows.length === 0) {
    return { ok: true, users: [] };
  }

  const parsed: Record<string, unknown>[] = [];
  for (const row of res.rows) {
    const vals = Array.isArray(row?.values) ? row.values : Array.isArray(row) ? row : null;
    if (!vals) continue;
    const rawUser = sheetRowToRawUser(vals);
    if (rawUser) parsed.push(rawUser);
  }
  if (parsed.length === 0) {
    return { ok: true, users: [] };
  }
  return { ok: true, users: normalizeUsersList(parsed) };
}
