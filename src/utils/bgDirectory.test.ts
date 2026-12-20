import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bgEntriesToCsv,
  createBgEntry,
  deleteBgEntry,
  getBgDaysRemaining,
  getEffectiveBgStatus,
  getNextBgCode,
  isBgExpiringSoon,
  mergeSeedBgEntries,
  updateBgEntry,
} from './bgDirectory.ts';

describe('bgDirectory creation, expiry tracking, and lifecycle updates', () => {
  it('creates BG entries, prevents duplicate BG numbers, and validates date order', () => {
    const res = createBgEntry([], {
      bgNumber: 'ICICIBG2026001',
      issueDate: '2026-12-01',
      expiryDate: '2027-06-01',
      claimDate: '2027-07-01',
      partyName: 'RASHMI METALIKS LIMITED(DIP)',
      bankName: 'ICICI Bank',
      bgType: 'Performance BG',
      poReference: '5000014774',
      amount: 500000,
      marginAmount: 125000,
      bgImage: 'data:image/png;base64,xyz',
      bgImageName: 'bg-001.png',
      bgImageType: 'image/png',
    });

    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.created.bgNumber, 'ICICIBG2026001');
    assert.equal(res.created.amount, 500000);
    assert.equal(res.created.marginAmount, 125000);
    assert.equal(res.created.status, 'Active');

    const dup = createBgEntry(res.entries, {
      bgNumber: ' icicibg2026001 ',
      issueDate: '2026-12-01',
      expiryDate: '2027-06-01',
      partyName: 'RASHMI METALIKS LIMITED(DIP)',
      bankName: 'ICICI Bank',
      bgType: 'Performance BG',
      amount: 100000,
    });
    assert.equal(dup.ok, false);

    const badDate = createBgEntry(res.entries, {
      bgNumber: 'ICICIBG2026002',
      issueDate: '2026-12-15',
      expiryDate: '2026-12-01',
      partyName: 'RASHMI METALIKS LIMITED(DIP)',
      bankName: 'ICICI Bank',
      bgType: 'Advance Payment BG',
      amount: 200000,
    });
    assert.equal(badDate.ok, false);
  });

  it('computes days remaining, expiring soon flags, auto-expiry, and status updates', () => {
    assert.equal(getBgDaysRemaining('2026-12-28', '2026-12-18'), 10);
    assert.equal(getBgDaysRemaining('2026-12-10', '2026-12-18'), -8);

    assert.equal(
      isBgExpiringSoon({ status: 'Active', expiryDate: '2026-12-28' }, '2026-12-18'),
      true,
    );
    assert.equal(
      getEffectiveBgStatus({ status: 'Active', expiryDate: '2026-12-10' }, '2026-12-18'),
      'Expired',
    );
    assert.equal(
      getEffectiveBgStatus({ status: 'Released', expiryDate: '2026-12-10' }, '2026-12-18'),
      'Released',
    );

    const created = createBgEntry([], {
      bgNumber: 'SBIBG991',
      issueDate: '2026-11-01',
      expiryDate: '2027-01-10',
      partyName: 'Rashmi 6 Paradigm Ltd',
      bankName: 'State Bank of India',
      bgType: 'Bid Bond / EMD',
      amount: 350000,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const updated = updateBgEntry(created.entries, created.created.id, {
      status: 'Released',
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.updated.status, 'Released');

    const remaining = deleteBgEntry(updated.entries, updated.updated.id);
    assert.equal(remaining.length, 0);
  });

  it('seeds all 36 master BG entries with Released green rows, commissions, SFMS, and CSV export', () => {
    const merged = mergeSeedBgEntries([]);
    assert.equal(merged.length, 36);
    assert.equal(getNextBgCode(merged), 'BG-37');

    const releasedCodes = merged
      .filter((b) => b.status === 'Released')
      .map((b) => b.bgCode);
    assert.deepEqual(releasedCodes, [
      'BG-17',
      'BG-23',
      'BG-24',
      'BG-26',
      'BG-27',
      'BG-30',
      'BG-31',
    ]);

    const bg34 = merged.find((b) => b.bgCode === 'BG-34');
    assert.ok(bg34);
    assert.equal(bg34.marginAmount, 0);
    assert.equal(bg34.bankFdNote, '4.27813E+11');

    const bg36 = merged.find((b) => b.bgCode === 'BG-36');
    assert.ok(bg36);
    assert.equal(bg36.firmName, 'Pmmpl');
    assert.equal(bg36.expiryDate, '2027-01-10');
    assert.equal(bg36.sfms, 'YES');

    const noDupes = mergeSeedBgEntries(merged);
    assert.equal(noDupes.length, 36);

    const csv = bgEntriesToCsv(merged, '2026-12-20');
    assert.ok(csv.includes('BG-Number,Firm Name,Po Number,Bg Number'));
    assert.ok(csv.includes('0161NDLG00039326'));
  });
});
