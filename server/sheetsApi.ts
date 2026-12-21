import dotenv from 'dotenv';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface BackendSheetsConfig {
  scriptUrl: string;
  token: string;
}

const MAX_BODY_BYTES = 10 * 1024 * 1024;

function isValidScriptUrl(raw: string): boolean {
  const url = raw.trim();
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
 */
export function getBackendSheetsConfig(): BackendSheetsConfig {
  const envPath = path.resolve(process.cwd(), '.env');
  let fileEnv: Record<string, string> = {};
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

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown },
): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    const trimmed = req.body.trim();
    if (!trimmed) return {};
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new Error('Invalid JSON request payload.');
    }
  }
  const chunks: Buffer[] = [];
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
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error('Invalid JSON request payload.');
  }
}

async function parseUpstreamJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      'Google Apps Script did not return valid JSON. Check Web App access ("Execute as: Me", "Who has access: Anyone").',
    );
  }
}

async function forwardPost(
  cfg: BackendSheetsConfig,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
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

function shouldFallbackToFullSync(msg: string): boolean {
  return (
    msg.includes('Unknown action') ||
    msg.includes('Matching invoice row not found') ||
    msg.includes('no data rows')
  );
}

async function forwardWithSyncFallback(
  cfg: BackendSheetsConfig,
  primaryPayload: Record<string, unknown>,
  fallbackRows: unknown,
): Promise<Record<string, unknown>> {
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

/** Connect/Express compatible middleware mounted at /api/sheets */
export function createSheetsMiddleware(
  getConfig: () => BackendSheetsConfig = getBackendSheetsConfig,
) {
  return async function sheetsMiddleware(
    req: IncomingMessage & { body?: unknown },
    res: ServerResponse,
    next?: () => void,
  ): Promise<void> {
    const rawUrl = (req.url || '/').split('?')[0].replace(/^\/api\/sheets\b/i, '');
    const route = rawUrl.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    try {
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
            error: 'GOOGLE_SCRIPT_URL is not configured in backend .env.',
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
            error: 'GOOGLE_SCRIPT_URL is not configured in backend .env.',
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
        const primaryPayload: Record<string, unknown> = {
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
