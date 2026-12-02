// What a person may do beyond watching. Pure: shared by the browser and the
// server, and tested without a database.
//
// Each permission is a column on `users`. Owners always have every permission;
// the columns only matter for members.

export type PermissionKey = 'manageUsers' | 'download' | 'upload' | 'createParties';
export type PermissionSet = Record<PermissionKey, boolean>;

export interface PermissionInfo {
  key: PermissionKey;
  /** The `users` column (Prisma field) that stores it. */
  field: 'canManageUsers' | 'canDownload' | 'canUpload' | 'canCreateParties';
  label: string;
  description: string;
  /** What a new account starts with. Keep in sync with the column default. */
  default: boolean;
}

export const PERMISSIONS: readonly PermissionInfo[] = [
  {
    key: 'createParties',
    field: 'canCreateParties',
    label: 'Can create watch parties',
    description: 'Start a room and invite people to watch together.',
    default: true,
  },
  {
    key: 'download',
    field: 'canDownload',
    label: 'Can download new shows',
    description: 'Search for shows and download them to the server.',
    default: false,
  },
  {
    key: 'upload',
    field: 'canUpload',
    label: 'Can upload shows',
    description: 'Add episode files from their own computer.',
    default: false,
  },
  {
    key: 'manageUsers',
    field: 'canManageUsers',
    label: 'Can configure users',
    description: 'Open this page: change what members may do and disable accounts.',
    default: false,
  },
];

export interface PermissionHolder {
  role: 'OWNER' | 'MEMBER';
  canManageUsers: boolean;
  canDownload: boolean;
  canUpload: boolean;
  canCreateParties: boolean;
}

export function isPermissionKey(value: unknown): value is PermissionKey {
  return PERMISSIONS.some(permission => permission.key === value);
}

export function fieldOf(key: PermissionKey): PermissionInfo['field'] {
  return PERMISSIONS.find(permission => permission.key === key)!.field;
}

export function hasPermission(user: PermissionHolder, key: PermissionKey): boolean {
  return user.role === 'OWNER' || user[fieldOf(key)];
}

/** Everything `user` may do, for the browser. */
export function permissionsOf(user: PermissionHolder): PermissionSet {
  return {
    manageUsers: hasPermission(user, 'manageUsers'),
    download: hasPermission(user, 'download'),
    upload: hasPermission(user, 'upload'),
    createParties: hasPermission(user, 'createParties'),
  };
}

/**
 * Why `actor` may not change `key` for `target`, or null if they may.
 *
 * - You need "can configure users" (owners have it).
 * - Owners have everything, so there is nothing to change on one.
 * - Nobody changes their own permissions.
 * - Only owners hand out "can configure users", so someone who has it cannot
 *   create more people like themselves.
 */
export function permissionChangeError(
  actor: PermissionHolder & { id: string },
  target: { id: string; role: 'OWNER' | 'MEMBER' },
  key: PermissionKey
): string | null {
  if (!hasPermission(actor, 'manageUsers')) {
    return "You can't configure users";
  }
  if (target.role === 'OWNER') {
    return 'Owners can already do everything';
  }
  if (actor.id === target.id) {
    return "You can't change your own permissions";
  }
  if (key === 'manageUsers' && actor.role !== 'OWNER') {
    return 'Only owners can let someone configure users';
  }
  return null;
}
