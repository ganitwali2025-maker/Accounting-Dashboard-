import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createClientRecord,
  DEFAULT_VENDOR_DIRECTORY,
  mergeClientsWithSummaries,
  seedMissingVendorDirectory,
} from './clientDirectory.ts';
import type { CompanySummary } from './invoiceMetrics.ts';

describe('clientDirectory creation and summary merging', () => {
  it('seeds missing Sundry Debtors vendors without amounts and preserves existing ones', () => {
    const seeded = seedMissingVendorDirectory(
      [],
      ['RASHMI METALIKS LIMITED(DIP)'],
    );
    assert.equal(seeded.addedCount, DEFAULT_VENDOR_DIRECTORY.length);
    assert.equal(
      seeded.clients.some((c) => c.name === 'RASHMI METALIKS LIMITED(DIP)'),
      false,
    );
    assert.equal(
      seeded.clients.some((c) => c.name === 'SPINTECH TUBES PRIVATE LIMITED'),
      true,
    );

    // Pre-existing custom entry should not be duplicated or overwritten
    const preExisting = [
      {
        ...seeded.clients[0],
        name: '  orissa alloy steel pvt.ltd  ',
        phone: '9999999999',
      },
    ];
    const reseeded = seedMissingVendorDirectory(preExisting, [
      'RASHMI METALIKS LIMITED(DIP)',
    ]);
    assert.equal(reseeded.addedCount, DEFAULT_VENDOR_DIRECTORY.length - 1);
    assert.equal(reseeded.clients[0].phone, '9999999999');
  });

  it('validates client name, GSTIN, email and prevents duplicates case-insensitively', () => {
    const res = createClientRecord(
      [],
      {
        name: 'Tata Steel Downstream Ltd',
        contactPerson: 'Vikram Singh',
        phone: '9876543210',
        email: 'billing@tatasteel.example',
        gstin: '27aaact2727q1zw',
        cityState: 'Jamshedpur, JH',
      },
      ['RASHMI METALIKS LIMITED(DIP)'],
    );

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.created.name, 'Tata Steel Downstream Ltd');
    assert.equal(res.created.gstin, '27AAACT2727Q1ZW');
    assert.ok(res.created.companyIndex >= 5);

    const dup = createClientRecord(
      res.clients,
      { name: '  tata steel downstream ltd ' },
      ['RASHMI METALIKS LIMITED(DIP)'],
    );
    assert.equal(dup.ok, false);

    const badGstin = createClientRecord(
      res.clients,
      { name: 'New Steel Co', gstin: '12345' },
      ['RASHMI METALIKS LIMITED(DIP)'],
    );
    assert.equal(badGstin.ok, false);
  });

  it('merges newly created zero-invoice clients with billed company summaries', () => {
    const createdRes = createClientRecord(
      [],
      { name: 'Apex Infra Buyers Pvt Ltd' },
      ['RASHMI METALIKS LIMITED(DIP)'],
    );
    assert.equal(createdRes.ok, true);
    if (!createdRes.ok) return;

    const existingSummaries: CompanySummary[] = [
      {
        companyIndex: 0,
        companyName: 'RASHMI METALIKS LIMITED(DIP)',
        initials: 'RM',
        color: '#1a4fd6',
        bgColor: '#e6efff',
        count: 10,
        qty: 100,
        gross: 500000,
        due: 500000,
        received: 500000,
        outstanding: 0,
        paidCount: 10,
        unpaidCount: 0,
        overdueCount: 0,
        collectionPct: 100,
        latestDate: '2026-12-01',
      },
    ];

    const merged = mergeClientsWithSummaries(existingSummaries, createdRes.clients);
    assert.equal(merged.length, 2);
    const added = merged.find((m) => m.companyName === 'Apex Infra Buyers Pvt Ltd');
    assert.ok(added);
    assert.equal(added?.count, 0);
    assert.equal(added?.gross, 0);
  });
});
