import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  computePoBilledProgress,
  createPoEntry,
  deletePoEntry,
  getActivePoEntries,
  summarizeHistoricalPos,
  updatePoEntry,
} from './poDirectory.ts';

describe('poDirectory order creation, image metadata, and billing progress', () => {
  it('creates PO entry with qty * rate calculation and rejects duplicate PO numbers', () => {
    const res = createPoEntry([], {
      poNumber: '5000014774',
      poDate: '2026-12-17',
      partyName: 'RASHMI METALIKS LIMITED(DIP)',
      qty: 25,
      rate: 48500,
      poImage: 'data:image/png;base64,abc123',
      poImageName: 'po-5000014774.png',
      poImageType: 'image/png',
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.created.poNumber, '5000014774');
    assert.equal(res.created.totalValue, 1212500);
    assert.equal(res.created.companyIndex, 0);
    assert.equal(res.created.poImageName, 'po-5000014774.png');

    const dup = createPoEntry(res.entries, {
      poNumber: '  5000014774 ',
      poDate: '2026-12-17',
      partyName: 'RASHMI METALIKS LIMITED(DIP)',
      qty: 10,
      rate: 1000,
    });
    assert.equal(dup.ok, false);
  });

  it('tracks active vs completed POs when remaining qty reaches 0 or marked Done manually', () => {
    const created = createPoEntry([], {
      poNumber: 'PO/TEST/9001',
      poDate: '2026-12-10',
      partyName: 'Custom Infra Works Pvt Ltd',
      qty: 30,
      rate: 10000,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const invoices: InvoiceRecord[] = [
      {
        id: 'inv-po-1',
        date: '2026-12-12',
        companyIndex: created.created.companyIndex,
        poNumber: 'PO/TEST/9001 dt.10-Dec-26',
        qty: 12,
        grossValue: 141600,
        basicValue: 120000,
        tds: 120,
        cgst: 10800,
        sgst: 10800,
        invoiceNo: 'PMPPL/901/26-27',
        paymentDue: 141480,
        paymentReceived: null,
        paymentReceivedDate: null,
        isDue: true,
        dueDays: 5,
      },
    ];

    const prog = computePoBilledProgress(created.created, invoices);
    assert.equal(prog.billedQty, 12);
    assert.equal(prog.remainingQty, 18);
    assert.equal(prog.status, 'Partial');

    // Partial PO remains in active register and stays out of Completed history until 0 or Done
    assert.equal(getActivePoEntries(created.entries, invoices).length, 1);
    assert.equal(summarizeHistoricalPos(invoices, created.entries).length, 0);

    // Marking Done manually moves the PO out of active register into History even with balance left
    const markedDone = updatePoEntry(created.entries, created.created.id, {
      completedManually: true,
    });
    assert.equal(markedDone.ok, true);
    if (!markedDone.ok) return;
    assert.equal(getActivePoEntries(markedDone.entries, invoices).length, 0);
    const doneHistory = summarizeHistoricalPos(invoices, markedDone.entries);
    assert.equal(doneHistory.length, 1);
    assert.equal(doneHistory[0].poQty, 30);
    assert.equal(doneHistory[0].billedQty, 12);
    assert.equal(doneHistory[0].remainingQty, 18);
    assert.equal(doneHistory[0].status, 'Completed');

    // Reopening restores it to active register; updating PO Qty to 12 completes it automatically at Balance 0
    const updated = updatePoEntry(markedDone.entries, created.created.id, {
      completedManually: false,
      qty: 12,
      rate: 11000,
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.updated.totalValue, 132000);

    const completedProg = computePoBilledProgress(updated.updated, invoices);
    assert.equal(completedProg.status, 'Completed');
    assert.equal(completedProg.remainingQty, 0);
    assert.equal(getActivePoEntries(updated.entries, invoices).length, 0);
    const autoHist = summarizeHistoricalPos(invoices, updated.entries);
    assert.equal(autoHist.length, 1);
    assert.equal(autoHist[0].remainingQty, 0);
    assert.equal(autoHist[0].hasSavedEntry, true);

    const remaining = deletePoEntry(updated.entries, updated.updated.id);
    assert.equal(remaining.length, 0);
  });
});
