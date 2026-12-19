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
  return JSON.parse(raw) as Record<string, unknown>;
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
  const data = (await res.json()) as Record<string, unknown>;
  if (!data.ok) {
    throw new Error(String(data.error || 'Apps Script rejected the sync request.'));
  }
  return data;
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
    if (msg.includes('Unknown action') && Array.isArray(fallbackRows)) {
      return forwardPost(cfg, {
        action: 'syncAll',
        rows: fallbackRows,
      });
    }
    throw err;
  }
}

/** Connect/Express compatible middleware mounted at /api/sheets */
export function createSheetsMiddleware() {
  return async function sheetsMiddleware(
    req: IncomingMessage & { body?: unknown },
    res: ServerResponse,
    next?: () => void,
  ): Promise<void> {
    const rawUrl = (req.url || '/').split('?')[0];
    const route = rawUrl.replace(/\/+$/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && route === '/status') {
        const cfg = getBackendSheetsConfig();
        sendJson(res, 200, {
          ok: true,
          configured: isValidScriptUrl(cfg.scriptUrl),
        });
        return;
      }

      if (method === 'GET' && route === '/pull') {
        const cfg = getBackendSheetsConfig();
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
        const data = (await upstream.json()) as Record<string, unknown>;
        if (!data.ok) {
          throw new Error(String(data.error || 'Apps Script returned an error.'));
        }
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/push') {
        const cfg = getBackendSheetsConfig();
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
        const cfg = getBackendSheetsConfig();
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
        const cfg = getBackendSheetsConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardPost(cfg, {
          action: 'updateStatus',
          invoiceNo: body.invoiceNo ?? '',
          date: body.date ?? '',
          paymentReceived: body.paymentReceived ?? null,
          paymentReceivedDate: body.paymentReceivedDate ?? '',
          dueOrNotDue: body.dueOrNotDue ?? '',
          dueDays: body.dueDays ?? 0,
        });
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/update-invoice') {
        const cfg = getBackendSheetsConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardWithSyncFallback(
          cfg,
          {
            action: 'updateInvoice',
            oldInvoiceNo: body.oldInvoiceNo ?? '',
            oldDate: body.oldDate ?? '',
            row: body.row ?? {},
          },
          body.fallbackRows,
        );
        sendJson(res, 200, data);
        return;
      }

      if (method === 'POST' && route === '/delete-invoice') {
        const cfg = getBackendSheetsConfig();
        if (!isValidScriptUrl(cfg.scriptUrl)) {
          sendJson(res, 200, { ok: true, skipped: true });
          return;
        }
        const body = await readJsonBody(req);
        const data = await forwardWithSyncFallback(
          cfg,
          {
            action: 'deleteInvoice',
            invoiceNo: body.invoiceNo ?? '',
            date: body.date ?? '',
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
