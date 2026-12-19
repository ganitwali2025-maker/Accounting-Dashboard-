import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getBackendSheetsConfig } from '../../server/sheetsApi.ts';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  parseSheetRowsToInvoices,
  serializeInvoiceForSheet,
} from './googleSheetsSync.ts';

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

  it('parses Google Sheet rows including formatted numbers, dates, IGST, and custom companies', () => {
    const parsed = parseSheetRowsToInvoices([
      {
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
    ]);

    assert.equal(parsed.length, 1);
    const rec = parsed[0];
    assert.equal(rec.date, '2026-11-13');
    assert.equal(rec.companyName, 'Jindal Steel Partners Ltd');
    assert.equal(rec.poNumber, '4700009999');
    assert.equal(rec.poDate, '2025-12-24');
    assert.equal(rec.qty, 25);
    assert.equal(rec.grossValue, 1180000);
    assert.equal(rec.basicValue, 1000000);
    assert.equal(rec.igst, 180000);
    assert.equal(rec.isDue, true);
    assert.equal(rec.dueDays, 12);
  });
});
