import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, it } from 'node:test';
import {
  createSheetsMiddleware,
  getBackendSheetsConfig,
} from '../../server/sheetsApi.ts';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  parseSheetRowsToInvoices,
  serializeInvoiceForSheet,
  sortInvoicesForSheet,
} from './googleSheetsSync.ts';

function invokeMiddleware(
  middleware: ReturnType<typeof createSheetsMiddleware>,
  method: string,
  url: string,
  body?: Record<string, unknown>,
): Promise<{ statusCode: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const req = { method, url, body } as IncomingMessage & { body?: unknown };
    let statusCode = 200;
    const res = {
      statusCode: 200,
      setHeader() {
        return this;
      },
      end(chunk?: string) {
        try {
          statusCode = this.statusCode || 200;
          resolve({
            statusCode,
            json: chunk ? (JSON.parse(chunk) as Record<string, unknown>) : {},
          });
        } catch (err) {
          reject(err);
        }
      },
    } as unknown as ServerResponse;
    middleware(req, res).catch(reject);
  });
}

describe('googleSheetsSync and backend config helpers', () => {
  it('reads backend GOOGLE_SCRIPT_URL without leaking secrets when empty', () => {
    const cfg = getBackendSheetsConfig();
    assert.equal(typeof cfg.scriptUrl, 'string');
    assert.equal(typeof cfg.token, 'string');
  });

  it('serializes InvoiceRecord to 17-column Sale A/C sheet row payload', () => {
    const sample: InvoiceRecord = {
      id: 'inv-test-1',
      date: '2026-11-13',
      companyIndex: 0,
      poNumber: '5000014774 dt.23-Mar-26',
      qty: 10,
      grossValue: 1033680,
      basicValue: 876000,
      tds: 876,
      cgst: 0,
      sgst: 0,
      igst: 157680,
      invoiceNo: 'PMPPL/380/26-27',
      paymentDue: 1032804,
      paymentReceived: null,
      paymentReceivedDate: null,
      isDue: true,
      dueDays: 31,
    };

    const row = serializeInvoiceForSheet(sample);
    assert.equal(row.date, '2026-11-13');
    assert.equal(row.companyName, 'RASHMI METALIKS LIMITED(DIP)');
    assert.equal(row.poNumber, '5000014774');
    assert.equal(row.poDate, '2026-03-23');
    assert.equal(row.igst, 157680);
    assert.equal(row.dueOrNotDue, 'Due');
    assert.equal(typeof row.dueDays, 'number');

    const paidRow = serializeInvoiceForSheet({
      ...sample,
      paymentReceived: 1032804,
      paymentReceivedDate: '2026-12-19',
      isDue: false,
      dueDays: 0,
    });
    assert.equal(paidRow.dueOrNotDue, 'Paid');
    assert.equal(paidRow.dueDays, 'Complete');
  });

  it('parses Google Sheet rows with rowNumber and sorts chronologically for Sheet sync', () => {
    const parsed = parseSheetRowsToInvoices([
      {
        rowNumber: 905,
        date: '13 Nov 2026',
        companyName: 'Jindal Steel Partners Ltd',
        poNumber: '4700009999',
        poDate: '24-Dec-25',
        qty: '25',
        grossValue: '₹11,80,000',
        basicValue: '10,00,000',
        tds: '1,000',
        cgst: '0',
        sgst: '0',
        igst: '1,80,000',
        invoiceNo: 'PMPPL/501/26-27',
        paymentDue: '11,79,000',
        paymentReceived: '',
        paymentReceivedDate: '',
        dueOrNotDue: 'Due',
        dueDays: '12',
      },
      {
        rowNumber: 2,
        date: '2022-04-28',
        companyName: 'RASHMI METALIKS LIMITED(DIP)',
        poNumber: 'PO/RMLHO/1545',
        poDate: '2021-12-24',
        qty: 15,
        grossValue: 796500,
        basicValue: 675000,
        tds: 675,
        cgst: 60750,
        sgst: 60750,
        igst: null,
        invoiceNo: 'PMPPL/39/22-23',
        paymentDue: 795825,
        paymentReceived: 795825,
        paymentReceivedDate: '',
        dueOrNotDue: 'Paid',
        dueDays: 'Complete',
      },
    ]);

    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].sheetRowNumber, 905);
    assert.equal(parsed[0].date, '2026-11-13');
    assert.equal(parsed[0].companyName, 'Jindal Steel Partners Ltd');

    const sorted = sortInvoicesForSheet(parsed);
    assert.equal(sorted[0].invoiceNo, 'PMPPL/39/22-23');
    assert.equal(sorted[1].invoiceNo, 'PMPPL/501/26-27');
  });

  it('falls back cleanly when updateStatus or updateInvoice hits missing row / old script action', async () => {
    const middleware = createSheetsMiddleware(() => ({
      scriptUrl: 'https://script.google.com/macros/s/test-deployment/exec',
      token: 'secret-token',
    }));

    const calls: Array<{ action: string }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      const payload = JSON.parse(String(init?.body ?? '{}')) as { action: string };
      calls.push({ action: payload.action });

      if (payload.action === 'updateStatus') {
        return new Response(
          JSON.stringify({ ok: false, error: 'Matching invoice row not found in Google Sheet.' }),
          { status: 200 },
        );
      }
      if (payload.action === 'updateInvoice') {
        return new Response(
          JSON.stringify({ ok: false, error: 'Unknown action: updateInvoice' }),
          { status: 200 },
        );
      }
      if (payload.action === 'appendInvoice') {
        return new Response(
          JSON.stringify({ ok: true, action: 'appendInvoice', rowNumber: 989 }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ ok: true, action: payload.action, written: 1 }),
        { status: 200 },
      );
    }) as typeof fetch;

    try {
      const statusRes = await invokeMiddleware(middleware, 'POST', '/update-status', {
        invoiceNo: 'Pending Ref',
        rawInvoiceNo: 'Pending Ref',
        date: '2026-12-21',
        paymentReceived: 1000,
        row: { invoiceNo: 'Pending Ref', date: '2026-12-21' },
      });
      assert.equal(statusRes.statusCode, 200);
      assert.equal(statusRes.json.ok, true);
      assert.equal(statusRes.json.upserted, true);

      const editRes = await invokeMiddleware(middleware, 'POST', '/update-invoice', {
        oldInvoiceNo: 'INV-1',
        oldDate: '2026-12-21',
        row: { invoiceNo: 'INV-1', date: '2026-12-21' },
        fallbackRows: [{ invoiceNo: 'INV-1', date: '2026-12-21' }],
      });
      assert.equal(editRes.statusCode, 200);
      assert.equal(editRes.json.ok, true);
      assert.equal(editRes.json.action, 'syncAll');

      assert.deepEqual(
        calls.map((c) => c.action),
        ['updateStatus', 'appendInvoice', 'updateInvoice', 'syncAll'],
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('strips /api/sheets prefix when mounted in serverless handlers like Vercel', async () => {
    const middleware = createSheetsMiddleware(() => ({
      scriptUrl: 'https://script.google.com/macros/s/test-deployment/exec',
      token: '',
    }));
    const res = await invokeMiddleware(middleware, 'GET', '/api/sheets/status');
    assert.equal(res.statusCode, 200);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.configured, true);
  });
});
