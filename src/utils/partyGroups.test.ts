import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { InvoiceRecord } from '../data/invoicesData.ts';
import {
  computePartyGroupSummaries,
  PARTY_GROUPS,
  resolvePartyGroupForInvoice,
  resolvePartyGroupForName,
} from './partyGroups.ts';

function makeInvoice(overrides: Partial<InvoiceRecord>): InvoiceRecord {
  return {
    id: 'inv-test',
    date: '2026-10-01',
    companyIndex: 0,
    poNumber: 'PO-100',
    qty: 10,
    grossValue: 118000,
    basicValue: 100000,
    tds: 100,
    cgst: 9000,
    sgst: 9000,
    invoiceNo: 'PMPPL/1/26-27',
    paymentDue: 117900,
    paymentReceived: null,
    paymentReceivedDate: null,
    isDue: true,
    dueDays: 79,
    ...overrides,
  };
}

describe('partyGroups PDF grouping and 30+ day receivable aggregation', () => {
  it('maps every Sundry Debtors PDF company name to its exact group', () => {
    assert.equal(resolvePartyGroupForName('ORISSA ALLOY STEEL PVT.LTD'), 'OASPL');
    assert.equal(resolvePartyGroupForName('ORISSA ALLOY STEEL PVT.LTD.(900TPD)'), 'OASPL');
    assert.equal(resolvePartyGroupForName('ORISSA ALLOY STEEL PVT.LTD.(PELLET)'), 'OASPL');

    assert.equal(resolvePartyGroupForName('ORISSA METALIKS PRIVATE LIMITED(UNIT-I)'), 'OMPL');
    assert.equal(resolvePartyGroupForName('ORISSA METALIKS PVT LTD (600TPD)'), 'OMPL');
    assert.equal(resolvePartyGroupForName('ORISSA METALIKS PVT. LTD.(UNIT-II)'), 'OMPL');

    assert.equal(resolvePartyGroupForName('ORISSA STEEL & POWER PRIVATE LIMITED'), 'OSPPL');
    assert.equal(resolvePartyGroupForName('ORISSA STEEL & POWER PVT.LTD.(650TPD)'), 'OSPPL');

    assert.equal(resolvePartyGroupForName('RASHMI CEMENT LIMITED'), 'RCL');
    assert.equal(resolvePartyGroupForName('RASHMI CEMENT LTD(UNIT-III)'), 'RCL');

    assert.equal(resolvePartyGroupForName('ORISSA METALLURGICAL INDUSTRY PVT.LTD.(650TPD)'), 'RMIPL');
    assert.equal(resolvePartyGroupForName('Rashmi Metallurgical Industry Pvt. Ltd.'), 'RMIPL');
    assert.equal(resolvePartyGroupForName('Rashmi Metallurgical Industry Pvt. Ltd.(1200TPD)'), 'RMIPL');

    assert.equal(resolvePartyGroupForName('RASHMI METALIKS LIMITED(DIP)'), 'RML');
    assert.equal(resolvePartyGroupForName('RASHMI METALIKS LIMITED (MBF - 1)'), 'RML');

    assert.equal(resolvePartyGroupForName('JAI BALAJI INDUSTRIES LTD.(UNIT-IV)'), 'OTHER_DEBTORS');
    assert.equal(resolvePartyGroupForName('SPINTECH TUBES PRIVATE LIMITED'), 'OTHER_DEBTORS');
    assert.equal(resolvePartyGroupForName('Samiran Pattnaik'), 'OTHER_DEBTORS');
  });

  it('isolates pending 30+ day bills and PO totals separately per Party Group', () => {
    const ref = new Date(2026, 11, 19); // 2026-12-19
    const invoices: InvoiceRecord[] = [
      makeInvoice({
        id: 'rml-30plus',
        companyIndex: 0,
        companyName: 'RASHMI METALIKS LIMITED(DIP)',
        poNumber: '5000014774',
        date: '2026-11-01', // 48d
        paymentDue: 200000,
      }),
      makeInvoice({
        id: 'rml-recent',
        companyIndex: 0,
        companyName: 'RASHMI METALIKS LIMITED(DIP)',
        poNumber: '5000099999',
        date: '2026-12-01', // 18d (< 30)
        paymentDue: 900000,
      }),
      makeInvoice({
        id: 'rcl-30plus',
        companyIndex: 99,
        companyName: 'RASHMI CEMENT LIMITED',
        poNumber: 'C326248223',
        date: '2026-10-15', // 65d
        paymentDue: 3436160,
      }),
      makeInvoice({
        id: 'oaspl-30plus',
        companyIndex: 98,
        companyName: 'ORISSA ALLOY STEEL PVT.LTD.(900TPD)',
        poNumber: 'A126254403',
        date: '2026-11-10', // 39d
        paymentDue: 500000,
      }),
    ];

    assert.equal(resolvePartyGroupForInvoice(invoices[2]), 'RCL');

    const summaries = computePartyGroupSummaries(invoices, [], ref);
    assert.equal(summaries.length, PARTY_GROUPS.length);

    const rml = summaries.find((s) => s.group.id === 'RML');
    const rcl = summaries.find((s) => s.group.id === 'RCL');
    const oaspl = summaries.find((s) => s.group.id === 'OASPL');
    const ompl = summaries.find((s) => s.group.id === 'OMPL');

    assert.ok(rml && rcl && oaspl && ompl);
    assert.equal(rml.pendingRows30Plus.length, 1);
    assert.equal(rml.totalPending30PlusDue, 200000);
    assert.equal(rml.poGroups30Plus[0]?.poNumber, '5000014774');

    assert.equal(rcl.pendingRows30Plus.length, 1);
    assert.equal(rcl.totalPending30PlusDue, 3436160);
    assert.equal(rcl.poGroups30Plus[0]?.poNumber, 'C326248223');

    assert.equal(oaspl.pendingRows30Plus.length, 1);
    assert.equal(oaspl.totalPending30PlusDue, 500000);

    assert.equal(ompl.pendingRows30Plus.length, 0);
    assert.equal(ompl.totalPending30PlusDue, 0);
  });

  it('separates Payment Received bill-wise and PO-wise metrics cleanly per Party Group', () => {
    const ref = new Date(2026, 11, 19);
    const invoices: InvoiceRecord[] = [
      makeInvoice({
        id: 'rml-paid-1',
        companyName: 'RASHMI METALIKS LIMITED(DIP)',
        poNumber: '5000014774',
        date: '2026-10-10',
        paymentDue: 300000,
        paymentReceived: 300000,
        paymentReceivedDate: '2026-11-26',
        isDue: false,
        dueDays: 0,
      }),
      makeInvoice({
        id: 'ompl-paid-1',
        companyIndex: 97,
        companyName: 'ORISSA METALIKS PVT LTD (600TPD)',
        poNumber: 'O126218379',
        date: '2026-10-20',
        paymentDue: 500000,
        paymentReceived: 500000,
        paymentReceivedDate: '2026-11-28',
        isDue: false,
        dueDays: 0,
      }),
    ];

    const summaries = computePartyGroupSummaries(invoices, [], ref);
    const rml = summaries.find((s) => s.group.id === 'RML');
    const ompl = summaries.find((s) => s.group.id === 'OMPL');

    assert.ok(rml && ompl);
    assert.equal(rml.receivedRows.length, 1);
    assert.equal(rml.receivedPoGroups[0]?.poNumber, '5000014774');
    assert.equal(rml.receivedPoGroups[0]?.totalReceived, 300000);

    assert.equal(ompl.receivedRows.length, 1);
    assert.equal(ompl.receivedPoGroups[0]?.poNumber, 'O126218379');
    assert.equal(ompl.receivedPoGroups[0]?.totalReceived, 500000);
  });
});
