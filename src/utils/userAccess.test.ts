import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ALL_PAGE_TABS,
  authenticateUser,
  buildDefaultAdminUser,
  canAccessTab,
  createUserAccount,
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USER_ID,
  deleteUserAccount,
  getAllowedTabsForUser,
  getDefaultTabForUser,
  hashPassword,
  updateUserAccount,
  verifyPassword,
} from './userAccess.ts';

describe('userAccess ID management and page permissions', () => {
  it('hashes passwords securely and verifies matching secrets', () => {
    const hash = hashPassword('Secret#99');
    assert.equal(hash.includes('Secret#99'), false);
    assert.equal(verifyPassword('Secret#99', hash), true);
    assert.equal(verifyPassword('wrong-pass', hash), false);
  });

  it('creates custom user IDs with granular page permissions and enforces uniqueness', () => {
    const initial = [buildDefaultAdminUser()];
    const res = createUserAccount(initial, {
      userId: 'rahul01',
      name: 'Rahul Sharma',
      designation: 'Billing Executive',
      password: 'pass1234',
      role: 'user',
      allowedTabs: ['invoices', 'payments'],
    });
    assert.equal(res.ok, true);
    if (!res.ok) return;

    assert.equal(res.created.userId, 'rahul01');
    assert.deepEqual(getAllowedTabsForUser(res.created), ['invoices', 'payments']);
    assert.equal(canAccessTab(res.created, 'invoices'), true);
    assert.equal(canAccessTab(res.created, 'payments'), true);
    assert.equal(canAccessTab(res.created, 'settings'), false);
    assert.equal(canAccessTab(res.created, 'users'), false);
    assert.equal(getDefaultTabForUser(res.created), 'invoices');

    const dup = createUserAccount(res.users, {
      userId: 'RAHUL01',
      name: 'Duplicate',
      designation: 'Staff',
      password: 'pass1234',
      role: 'user',
      allowedTabs: ['dashboard'],
    });
    assert.equal(dup.ok, false);
  });

  it('rejects custom users with zero pages selected', () => {
    const initial = [buildDefaultAdminUser()];
    const res = createUserAccount(initial, {
      userId: 'empty01',
      name: 'Empty Access',
      designation: 'Viewer',
      password: 'pass1234',
      role: 'user',
      allowedTabs: [],
    });
    assert.equal(res.ok, false);
  });

  it('authenticates case-insensitive User IDs, blocks disabled users, and enforces Admin protections', () => {
    const admin = buildDefaultAdminUser();
    const okLogin = authenticateUser([admin], 'admin', DEFAULT_ADMIN_PASSWORD);
    assert.equal(okLogin.ok, true);
    if (okLogin.ok) {
      assert.deepEqual(getAllowedTabsForUser(okLogin.user), [...ALL_PAGE_TABS]);
    }

    const created = createUserAccount([admin], {
      userId: 'STAFF_PAY',
      name: 'Payment Staff',
      designation: 'Collection',
      password: 'pay2026',
      role: 'user',
      allowedTabs: ['payments', 'received'],
      active: false,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    const disabledAuth = authenticateUser(created.users, 'staff_pay', 'pay2026');
    assert.equal(disabledAuth.ok, false);

    // Enable and update permissions
    const updated = updateUserAccount(
      created.users,
      created.created.id,
      { active: true, allowedTabs: ['received'] },
      admin.id,
    );
    assert.equal(updated.ok, true);
    if (!updated.ok) return;

    const staffLogin = authenticateUser(updated.users, 'staff_pay', 'pay2026');
    assert.equal(staffLogin.ok, true);
    if (staffLogin.ok) {
      assert.equal(getDefaultTabForUser(staffLogin.user), 'received');
    }

    // Cannot disable primary/last active admin or delete primary admin
    const demoteAdmin = updateUserAccount(updated.users, admin.id, { active: false }, admin.id);
    assert.equal(demoteAdmin.ok, false);

    const deletePrimary = deleteUserAccount(updated.users, admin.id, admin.id);
    assert.equal(deletePrimary.ok, false);

    const deleteStaff = deleteUserAccount(updated.users, created.created.id, admin.id);
    assert.equal(deleteStaff.ok, true);
    assert.equal(DEFAULT_ADMIN_USER_ID, 'ADMIN');
  });
});
