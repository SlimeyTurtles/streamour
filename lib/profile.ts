// The public face of an account: what other people may see of a user.

import type { User } from '@prisma/client';

export interface PublicUser {
  id: string;
  username: string | null;
  displayName: string;
  /** URL of the profile picture, or null to draw initials. */
  avatarUrl: string | null;
}

export function avatarUrl(user: Pick<User, 'id' | 'avatar'>): string | null {
  return user.avatar ? `/api/avatar/${user.id}?v=${encodeURIComponent(user.avatar)}` : null;
}

export function toPublicUser(user: Pick<User, 'id' | 'username' | 'displayName' | 'avatar'>): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: avatarUrl(user),
  };
}

/** Prisma `select` for the columns toPublicUser needs. */
export const publicUserSelect = { id: true, username: true, displayName: true, avatar: true } as const;

export const AVATAR_MAX_BYTES = 512 * 1024;

/** The image type of an upload from its first bytes, or null if not allowed. */
export function sniffImageType(data: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg';
  }
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (data.length > 8 && png.every((b, i) => data[i] === b)) {
    return 'image/png';
  }
  const ascii = (start: number, text: string) =>
    [...text].every((ch, i) => data[start + i] === ch.charCodeAt(0));
  if (data.length > 12 && ascii(0, 'RIFF') && ascii(8, 'WEBP')) {
    return 'image/webp';
  }
  return null;
}
