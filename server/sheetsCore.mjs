import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { applySecurityHeaders, verifySessionFromRequest } from './authCore.mjs';

const MAX_BODY_BYTES = 10 * 1024 * 1024;

function isValidScriptUrl(raw) {
  const url = String(raw || '').trim();
  if (!url || url.includes('YOUR_DEPLOYMENT_ID')) return false;
  return (
    url.startsWith('https://script.google.com/') ||
    url.startsWith('https://script.googleusercontent.com/')
  );
}

/**
 * Reads GOOGLE_SCRIPT_URL & GOOGLE_SCRIPT_TOKEN strictly on the backend.
 * Checks .env directly so edits to .env apply immediately without restarting dev server,
 * falling back to process.env (e.g. cloud hosting / container secrets).
 * @returns {{ scriptUrl: string; token: string }}
 */
export function getBackendSheetsConfig() {
  const envPath = path.resolve(process.cwd(), '.env');
  /** @type {Record<string, string>} */
  let fileEnv = {};
  try {
    if (fs.existsSync(envPath)) {
      fileEnv = dotenv.parse(fs.readFileSync(envPath, 'utf8'));
    }
  } catch {
    // ignore malformed .env read issues and fall back to process.env
  }

  const scriptUrl = (fileEnv.GOOGLE_SCRIPT_URL ?? process.env.GOOGLE_SCRIPT_URL ?? '').trim();
  const token = (fileEnv.GOOGLE_SCRIPT_TOKEN ?? process.env.GOOGLE_SCRIPT_TOKEN ?? '').trim();
  return { scriptUrl, token };
}

function sendJson(res, statusCode, payload) {
  applySecurityHeaders(res);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    if (!trimmed) return {};
    try {
      return JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON request payload.');
    }
  }
  /** @type {Buffer[]} */
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error('Request payload too large.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON request payload.');
  }
}

async function parseUpstreamJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script did not return valid JSON. Check Web App access ("Execute as: Me", "Who has access: Anyone").',
    );
  }
}

async function forwardPost(cfg, payload) {
  const res = await fetch(cfg.scriptUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      ...payload,
      token: cfg.token,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google Apps Script returned HTTP ${res.status} ${res.statusText}.`);
  }
  const data = await parseUpstreamJson(res);
  if (!data.ok) {
    throw new Error(String(data.error || 'Apps Script rejected the sync request.'));
  }
  return data;
}

function shouldFallbackToFullSync(msg) {
  return (
    msg.includes('Unknown action') ||
    msg.includes('Matching invoice row not found') ||
    msg.includes('no data rows')
  );
}

async function forwardWithSyncFallback(cfg, primaryPayload, fallbackRows) {
  try {
    return await forwardPost(cfg, primaryPayload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (shouldFallbackToFullSync(msg) && Array.isArray(fallbackRows) && fallbackRows.length > 0) {
      return forwardPost(cfg, {
        action: 'syncAll',
        rows: fallbackRows,
      });
    }
    throw err;
  }
}

/** @type {Map<string, { paytrack: boolean; gstDesk: boolean; loanDesk: boolean; role: string }>} */
const moduleAccessPolicy = new Map();

function getHeaderValue(req, name) {
  const raw = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim();
  return raw !== undefined && raw !== null ? String(raw).trim() : '';
}

function isModuleAllowedOnBackend(req, moduleKey) {
  const session = verifySessionFromRequest(req);
  if (session) {
    if (session[moduleKey] === false) return false;
    const sessionUserKey = session.userId.trim().toLowerCase();
    if (moduleAccessPolicy.has(sessionUserKey)) {
      const policy = moduleAccessPolicy.get(sessionUserKey);
      if (policy && policy[moduleKey] === false) return false;
    }
    return true;
  }

  const userId = getHeaderValue(req, 'x-dataorbit-user-id').toLowerCase();
  const headerName =
    moduleKey === 'paytrack'
      ? 'x-dataorbit-paytrack-access'
      : moduleKey === 'loanDesk'
        ? 'x-dataorbit-loandesk-access'
        : 'x-dataorbit-gst-access';
  const headerFlag = getHeaderValue(req, headerName).toLowerCase();

  if (headerFlag === 'false' || headerFlag === '0') {
    return false;
  }
  if (userId && moduleAccessPolicy.has(userId)) {
    const policy = moduleAccessPolicy.get(userId);
    if (policy && policy[moduleKey] === false) {
      return false;
    }
  }
  return true;
}

/**
 * Connect/Express/Vercel compatible middleware mounted at /api/sheets.
 * @param {() => { scriptUrl: string; token: string }} [getConfig]
 */
export function createSheetsMiddleware(getConfig = getBackendSheetsConfig) {
  return async function sheetsMiddleware(req, res, next) {
    const rawUrl = (req.url || '/').split('?')[0].replace(/^\/api\/sheets\b/i, '');
    const route = rawUrl.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'POST' && route === '/access-policy') {
        const session = verifySessionFromRequest(req);
        if (session && session.role !== 'admin') {
          sendJson(res, 403, { ok: false, error: 'Only Admin can update App Access policy.' });
          return;
        }
        const actingRole = getHeaderValue(req, 'x-dataorbit-user-role').toLowerCase();
        if (!session && actingRole && actingRole !== 'admin') {
          sendJson(res, 403, { ok: false, error: 'Only Admin can update App Access policy.' });
          return;
        }
        const body = await readJsonBody(req);
        const entries = Array.isArray(body.users) ? body.users : [];
        for (const entry of entries) {
          if (!entry || typeof entry.userId !== 'string') continue;
          const key = entry.userId.trim().toLowerCase();
          if (!key) continue;
          moduleAccessPolicy.set(key, {
            paytrack: entry.paytrack !== false,
            gstDesk: Boolean(entry.gstDesk),
            loanDesk: Boolean(entry.loanDesk),
            role: String(entry.role || 'user'),
          });
        }
        sendJson(res, 200, { ok: true, count: moduleAccessPolicy.size });
        return;
      }

      if (route.startsWith('/gst')) {
        if (!isModuleAllowedOnBackend(req, 'gstDesk')) {
          sendJson(res, 403, {
            ok: false,
            error: 'Access denied: GST Desk module is disabled for this user.',
          });
          return;
        }
        sendJson(res, 200, { ok: true, comingSoon: true });
        return;
      }

      const paytrackRoutes = new Set([
        '/pull',
        '/push',
        '/append',
        '/update-status',
        '/update-invoice',
        '/delete-invoice',
      ]);
      if (paytrackRoutes.has(route) && !isModuleAllowedOnBackend(req, 'paytrack')) {
        sendJson(res, 403, {
          ok: false,
          error: 'Access denied: PayTrack module is disabled for this user.',
        });
        return;
      }

      if (method === 'GET' && route === '/status') {
        const cfg = getConfig();
        sendJson(res, 200, {
          ok: true,
          configured: isValidScriptUrl(cfg.scriptUrl),
        });
        return;
      }

      if (method === 'GET' && route === '/pull') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 400, {
            ok: false,
            error: 'GOOGLE_SCRIPT_URL is not configured in backend environment.',
          });
          return;
        }
        const target = new URL(cfg.scriptUrl);
        target.searchParams.set('action', 'read');
        if (cfg.token) target.searchParams.set('token', cfg.token);

        const upstream = await fetch(target.toString(), { method: 'GET' });
        if (!upstream.ok) {
          throw new Error(`Google Apps Script returned HTTP ${upstream.status}.`);
        }
        const data = await parseUpstreamJson(upstream);
        if (!data.ok) {
          throw new Error(String(data.error || 'Apps Script returned an error.'));
        }
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/push') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 400, {
            ok: false,
            error: 'GOOGLE_SCRIPT_URL is not configured in backend environment.',
          });
          return;
        }
        const body = await readJsonBody(req);
        const rows = Array.isArray(body.rows) ? body.rows : [];
        const data = await forwardPost(cfg, { action: 'syncAll', rows });
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/append') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardPost(cfg, {
          action: 'appendInvoice',
          row: body.row ?? {},
        });
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/update-status') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const primaryPayload = {
          action: 'updateStatus',
          rowNumber: body.rowNumber,
          invoiceNo: body.invoiceNo ?? '',
          rawInvoiceNo: body.rawInvoiceNo ?? '',
          date: body.date ?? '',
          poNumber: body.poNumber ?? '',
          grossValue: body.grossValue,
          paymentReceived: body.paymentReceived ?? null,
          paymentReceivedDate: body.paymentReceivedDate ?? '',
          dueOrNotDue: body.dueOrNotDue ?? '',
          dueDays: body.dueDays ?? 0,
          row: body.row,
        };
        try {
          const data = await forwardPost(cfg, primaryPayload);
          sendJson(res, 200, data);
          return;
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (
            shouldFallbackToFullSync(msg) &&
            body.rawInvoiceNo &&
            body.rawInvoiceNo !== body.invoiceNo
          ) {
            try {
              const retryRaw = await forwardPost(cfg, {
                ...primaryPayload,
                invoiceNo: body.rawInvoiceNo,
              });
              sendJson(res, 200, retryRaw);
              return;
            } catch {
              // continue to full sync or append upsert fallback
            }
          }
          if (shouldFallbackToFullSync(msg)) {
            if (Array.isArray(body.fallbackRows) && body.fallbackRows.length > 0) {
              const synced = await forwardPost(cfg, {
                action: 'syncAll',
                rows: body.fallbackRows,
              });
              sendJson(res, 200, synced);
              return;
            }
            if (body.row && typeof body.row === 'object') {
              const appended = await forwardPost(cfg, {
                action: 'appendInvoice',
                row: body.row,
              });
              sendJson(res, 200, { ...appended, upserted: true });
              return;
            }
          }
          throw err;
        }
      }

      if (method === 'POST' && route === '/update-invoice') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardWithSyncFallback(
          cfg,
          {
            action: 'updateInvoice',
            rowNumber: body.rowNumber,
            oldInvoiceNo: body.oldInvoiceNo ?? '',
            oldRawInvoiceNo: body.oldRawInvoiceNo ?? '',
            oldDate: body.oldDate ?? '',
            oldPoNumber: body.oldPoNumber ?? '',
            oldGrossValue: body.oldGrossValue,
            row: body.row ?? {},
          },
          body.fallbackRows,
        );
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/delete-invoice') {
        const cfg = getConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardWithSyncFallback(
          cfg,
          {
            action: 'deleteInvoice',
            rowNumber: body.rowNumber,
            invoiceNo: body.invoiceNo ?? '',
            rawInvoiceNo: body.rawInvoiceNo ?? '',
            date: body.date ?? '',
            poNumber: body.poNumber ?? '',
            grossValue: body.grossValue,
          },
          body.fallbackRows,
        );
        sendJson(res, 200, data);
        return;
      }

      if (next) {
        next();
        return;
      }
      sendJson(res, 404, { ok: false, error: 'Sheets API route not found.' });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: err instanceof Error ? err.message : 'Google Sheets proxy request failed.',
      });
    }
  };
}
