import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildInitialInvoices } from '../data/invoicesData.ts';
import {
  buildMonthlySeries,
  buildYearlySeries,
  computeCompanySummaries,
  computeDashboardKPIs,
  computeDaysSinceInvoice,
  filterInvoices,
  formatAxisINR,
  formatDateIN,
  formatExactINR,
  formatINR,
  formatInvoiceNo,
  getFinancialYear,
  getFinancialYears,
  getInvoiceStatus,
  getLiveDueDays,
  groupPendingByPO,
  invoicesToCsv,
  isInvoicePaymentComplete,
  sortInvoices,
  splitPoReference,
} from './invoiceMetrics.ts';

describe('invoiceMetrics pure logic', () => {
  const allInvoices = buildInitialInvoices();

  it('computes Indian Financial Year across March/April boundary', () => {
    assert.equal(getFinancialYear('2025-03-31'), '2024-25');
    assert.equal(getFinancialYear('2025-04-01'), '2025-26');
    assert.equal(getFinancialYear('2022-04-28'), '2022-23');
    assert.equal(getFinancialYear('2026-11-13'), '2026-27');
  });

  it('formats INR amounts across crores, lakhs, thousands, and negative credit notes', () => {
    assert.equal(formatINR(12500000), '₹1.25 Cr');
    assert.equal(formatINR(796500), '₹7.97 L');
    assert.equal(formatINR(45200), '₹45,200');
    assert.equal(formatINR(-3395), '-₹3,395');
    assert.equal(formatExactINR(987412.5), '₹9,87,412.50');
    assert.equal(formatAxisINR(25000000), '2.5Cr');
    assert.equal(formatAxisINR(600000), '6.0L');
    assert.equal(formatDateIN('2026-11-13'), '13 Nov 2026');
  });

  it('formats spreadsheet nan invoice references cleanly', () => {
    assert.equal(formatInvoiceNo('nan'), 'Pending Ref');
    assert.equal(formatInvoiceNo('  '), 'Pending Ref');
    assert.equal(formatInvoiceNo('PMPPL/380/26-27'), 'PMPPL/380/26-27');
  });

  it('extracts all 5 financial years and computes consistent totals across full dataset', () => {
    const fys = getFinancialYears(allInvoices);
    assert.deepEqual(fys, ['2026-27', '2025-26', '2024-25', '2023-24', '2022-23']);

    const kpis = computeDashboardKPIs(allInvoices, 'ALL');
    assert.ok(kpis.invoiceCount > 950, `Expected >950 invoices, got ${kpis.invoiceCount}`);
    assert.ok(kpis.totalGross > 0);
    assert.ok(kpis.dueCount > 0, 'Expected active due invoices in dataset');
    assert.ok(kpis.totalOutstanding > 0);
    assert.equal(kpis.paidCount + kpis.unpaidCount + kpis.dueCount, kpis.invoiceCount);

    const yearly = buildYearlySeries(allInvoices);
    assert.equal(yearly.length, 5);
    const yearlyGrossSum = yearly.reduce((sum, y) => sum + y.gross, 0);
    assert.ok(Math.abs(yearlyGrossSum - kpis.totalGross) < 0.01);
  });

  it('builds 12-month FY series and rolling 12 active months for ALL', () => {
    const fy25 = buildMonthlySeries(allInvoices, '2025-26');
    assert.equal(fy25.length, 12);
    assert.equal(fy25[0].key, '2025-04');
    assert.equal(fy25[11].key, '2026-03');

    const allSeries = buildMonthlySeries(allInvoices, 'ALL');
    assert.equal(allSeries.length, 12);
    assert.equal(allSeries[allSeries.length - 1].key, '2026-11');
  });

  it('classifies invoice statuses and filters by query, status, and company', () => {
    const target = filterInvoices(allInvoices, { query: 'PMPPL/380/26-27' });
    assert.equal(target.length, 1);
    assert.equal(getInvoiceStatus(target[0]), 'Due');
    assert.equal(target[0].grossValue, 1033680);

    const dueList = filterInvoices(allInvoices, { status: 'Due' });
    assert.ok(dueList.length >= 7);
    assert.ok(dueList.every((inv) => inv.isDue));

    const sortedByGross = sortInvoices(dueList, 'grossValue', 'desc');
    assert.ok(sortedByGross[0].grossValue >= sortedByGross[sortedByGross.length - 1].grossValue);
  });

  it('aggregates company summaries and exports valid escaped CSV', () => {
    const companies = computeCompanySummaries(allInvoices, 'ALL');
    assert.equal(companies.length, 5);
    assert.equal(companies[0].companyIndex, 0);
    const totalCount = companies.reduce((s, c) => s + c.count, 0);
    assert.equal(totalCount, allInvoices.length);

    const parsedPo = splitPoReference('PO/RMLHO/1545 dt.24-Dec-21');
    assert.equal(parsedPo.poNumber, 'PO/RMLHO/1545');
    assert.equal(parsedPo.poDateIso, '2021-12-24');
    assert.equal(parsedPo.poDateDisplay, '24 Dec 2021');

    const spaceDtPo = splitPoReference('4700006372 dt 3-May-24');
    assert.equal(spaceDtPo.poNumber, '4700006372');
    assert.equal(spaceDtPo.poDateIso, '2024-05-03');
    assert.equal(spaceDtPo.poDateDisplay, '03 May 2024');

    const sampleCsv = invoicesToCsv(allInvoices.slice(0, 3));
    const lines = sampleCsv.split('\n');
    assert.equal(lines.length, 4);
    assert.ok(lines[0].startsWith('DATE,COMPANY NAME,PO NUMBERS,PO DATE'));
    assert.ok(lines[0].includes(',CGST,SGST,IGST,'));
    assert.ok(lines[0].includes(',DUE OR NOT DUE,DUE DAYS'));
    assert.ok(lines[1].includes('PMPPL/39/22-23'));
  });

  it('groups pending invoices by PO number and sums due amounts across bills', () => {
    const dueInvoices = allInvoices.filter((inv) => inv.isDue || inv.paymentReceived === null);
    const poGroups = groupPendingByPO(dueInvoices);
    assert.equal(poGroups.length, 3);

    const po14774 = poGroups.find((g) => g.poNumber === '5000014774');
    assert.ok(po14774, 'Expected PO 5000014774 group');
    assert.equal(po14774.billCount, 3);
    assert.equal(po14774.totalDue, 1813891.5);
    assert.deepEqual(po14774.invoiceNumbers, [
      'PMPPL/361/26-27',
      'PMPPL/373/26-27',
      'PMPPL/380/26-27',
    ]);

    const po12886 = poGroups.find((g) => g.poNumber === '5000012886');
    assert.ok(po12886, 'Expected PO 5000012886 group');
    assert.equal(po12886.billCount, 2);
    assert.equal(po12886.totalDue, 1039878);
  });

  it('computes live due days from invoice date until today and shows Complete when paid', () => {
    const refToday = new Date(2026, 11, 19); // 19 Dec 2026
    assert.equal(computeDaysSinceInvoice('2026-12-02', refToday), 17);

    const openBill = {
      ...allInvoices[allInvoices.length - 1],
      date: '2026-12-02',
      paymentDue: 100000,
      paymentReceived: null,
      isDue: true,
      dueDays: 0,
    };
    assert.equal(isInvoicePaymentComplete(openBill), false);
    assert.equal(getLiveDueDays(openBill, refToday), 17);

    const paidBill = {
      ...openBill,
      paymentReceived: 100000,
      paymentReceivedDate: '2026-12-19',
      isDue: false,
      dueDays: 17,
    };
    assert.equal(isInvoicePaymentComplete(paidBill), true);
    assert.equal(getLiveDueDays(paidBill, refToday), 0);

    const csv = invoicesToCsv([paidBill]);
    assert.ok(csv.includes(',Paid,Complete'));
  });
});
