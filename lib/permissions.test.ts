import { describe, expect, it } from 'vitest';
import { hasPermission, permissionChangeError, permissionsOf, PERMISSIONS } from './permissions';

const base = { canManageUsers: false, canDownload: false, canUpload: false, canCreateParties: true };
const owner = { id: 'o1', role: 'OWNER' as const, ...base, canCreateParties: false };
const member = { id: 'm1', role: 'MEMBER' as const, ...base };
const manager = { id: 'm2', role: 'MEMBER' as const, ...base, canManageUsers: true };

describe('hasPermission', () => {
  it('gives owners everything, whatever their columns say', () => {
    expect(permissionsOf(owner)).toEqual({ manageUsers: true, download: true, upload: true, createParties: true });
  });

  it('gives a new member only watch parties', () => {
    expect(permissionsOf(member)).toEqual({ manageUsers: false, download: false, upload: false, createParties: true });
    for (const permission of PERMISSIONS) {
      expect(hasPermission(member, permission.key)).toBe(permission.default);
    }
  });

  it('follows the columns for members', () => {
    expect(hasPermission({ ...member, canDownload: true }, 'download')).toBe(true);
    expect(hasPermission({ ...member, canCreateParties: false }, 'createParties')).toBe(false);
  });
});

describe('permissionChangeError', () => {
  it('lets owners change anything on a member', () => {
    for (const permission of PERMISSIONS) {
      expect(permissionChangeError(owner, member, permission.key)).toBeNull();
    }
  });

  it('refuses people who cannot configure users', () => {
    expect(permissionChangeError(member, manager, 'download')).toMatch(/can't configure/);
  });

  it('lets a manager change the ordinary permissions of other members', () => {
    expect(permissionChangeError(manager, member, 'download')).toBeNull();
    expect(permissionChangeError(manager, member, 'upload')).toBeNull();
    expect(permissionChangeError(manager, member, 'createParties')).toBeNull();
  });

  it('does not let a manager make more managers, or remove one', () => {
    expect(permissionChangeError(manager, member, 'manageUsers')).toMatch(/Only owners/);
  });

  it('does not let anyone change their own permissions', () => {
    expect(permissionChangeError(manager, manager, 'download')).toMatch(/your own/);
  });

  it('leaves owners alone', () => {
    expect(permissionChangeError(manager, owner, 'download')).toMatch(/Owners/);
    expect(permissionChangeError(owner, { ...owner, id: 'o2' }, 'download')).toMatch(/Owners/);
  });
});
