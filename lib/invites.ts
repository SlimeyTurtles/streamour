// Invites: the only way to get an account. An owner creates one (a link to
// hand over, or an email the site sends); the invitee opens /invite/<token>
// and picks a username, email and password.

import { createHash, randomBytes } from 'crypto';
import type { Invite, User } from '@prisma/client';
import { db } from './db';
import { hashPassword } from './password';
import {
  displayNameError,
  emailError,
  normalizeEmail,
  normalizeUsername,
  passwordError,
  usernameError,
} from './account-rules';

export const INVITE_EXPIRY_DAYS = [1, 7, 30] as const;
export const DEFAULT_INVITE_EXPIRY_DAYS = 7;
export const MAX_INVITE_USES = 20;

export type InviteStatus = 'active' | 'used' | 'expired' | 'revoked';

type InviteState = Pick<Invite, 'expiresAt' | 'maxUses' | 'useCount' | 'revokedAt'>;

/** Pure: what state an invite is in at `now`. */
export function inviteStatus(invite: InviteState, now = new Date()): InviteStatus {
  if (invite.revokedAt) return 'revoked';
  if (invite.useCount >= invite.maxUses) return 'used';
  if (invite.expiresAt.getTime() <= now.getTime()) return 'expired';
  return 'active';
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class InviteError extends Error {
  /** Which form field the problem belongs to, when there is one. */
  field?: string;
  constructor(message: string, field?: string) {
    super(message);
    this.name = 'InviteError';
    this.field = field;
  }
}

export interface CreateInviteInput {
  email?: string | null;
  expiresInDays?: number;
  maxUses?: number;
}

/** Creates an invite. The token is returned once and never stored. */
export async function createInvite(
  creator: Pick<User, 'id'>,
  input: CreateInviteInput
): Promise<{ invite: Invite; token: string }> {
  const days = INVITE_EXPIRY_DAYS.includes(input.expiresInDays as (typeof INVITE_EXPIRY_DAYS)[number])
    ? (input.expiresInDays as number)
    : DEFAULT_INVITE_EXPIRY_DAYS;

  let email: string | null = null;
  if (input.email) {
    email = normalizeEmail(input.email);
    const problem = emailError(email);
    if (problem) throw new InviteError(problem, 'email');
    if (await db.user.findUnique({ where: { email } })) {
      throw new InviteError('Someone with that email already has an account', 'email');
    }
  }

  const requested = Number.isInteger(input.maxUses) ? (input.maxUses as number) : 1;
  // An invite tied to one address is for one person.
  const maxUses = email ? 1 : Math.min(Math.max(requested, 1), MAX_INVITE_USES);

  const token = randomBytes(32).toString('base64url');
  const invite = await db.invite.create({
    data: {
      tokenHash: hashToken(token),
      createdById: creator.id,
      email,
      expiresAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      maxUses,
    },
  });
  return { invite, token };
}

export function listInvites(): Promise<(Invite & { createdBy: { displayName: string } })[]> {
  return db.invite.findMany({
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: { createdBy: { select: { displayName: true } } },
  });
}

export async function revokeInvite(id: string): Promise<boolean> {
  const result = await db.invite.updateMany({
    where: { id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return result.count > 0;
}

/** The invite a link token points at, if it can still be used. */
export async function findActiveInvite(token: string): Promise<Invite | null> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) {
    return null;
  }
  const invite = await db.invite.findUnique({ where: { tokenHash: hashToken(token) } });
  return invite && inviteStatus(invite) === 'active' ? invite : null;
}

export interface AcceptInviteInput {
  username: unknown;
  email: unknown;
  password: unknown;
  displayName?: unknown;
}

/**
 * Creates the account an invite is for and uses the invite up, atomically.
 * Throws InviteError with a message fit to show the invitee.
 */
export async function acceptInvite(token: string, input: AcceptInviteInput): Promise<User> {
  if (typeof input.username !== 'string' || typeof input.email !== 'string' || typeof input.password !== 'string') {
    throw new InviteError('Fill in every field');
  }
  const username = normalizeUsername(input.username);
  const email = normalizeEmail(input.email);
  const displayName =
    typeof input.displayName === 'string' && input.displayName.trim() ? input.displayName.trim() : input.username.trim();

  const problems: [string | null, string][] = [
    [usernameError(username), 'username'],
    [emailError(email), 'email'],
    [passwordError(input.password), 'password'],
    [displayNameError(displayName), 'displayName'],
  ];
  for (const [problem, field] of problems) {
    if (problem) throw new InviteError(problem, field);
  }

  const passwordHash = await hashPassword(input.password);
  const tokenHash = hashToken(token);

  return db.$transaction(async tx => {
    const invite = await tx.invite.findUnique({ where: { tokenHash } });
    if (!invite || inviteStatus(invite) !== 'active') {
      throw new InviteError('This invite is no longer valid. Ask for a new one.');
    }
    if (invite.email && invite.email !== email) {
      throw new InviteError('This invite is for a different email address', 'email');
    }
    if (await tx.user.findUnique({ where: { username } })) {
      throw new InviteError('That username is taken', 'username');
    }
    if (await tx.user.findUnique({ where: { email } })) {
      throw new InviteError('An account with that email already exists', 'email');
    }

    // Guarded increment: two people racing for the last use can't both win.
    const claimed = await tx.invite.updateMany({
      where: { id: invite.id, useCount: invite.useCount, revokedAt: null },
      data: { useCount: { increment: 1 } },
    });
    if (claimed.count !== 1) {
      throw new InviteError('This invite was just used. Ask for a new one.');
    }

    return tx.user.create({
      data: {
        username,
        email,
        displayName,
        passwordHash,
        role: invite.role,
        // The invite was emailed to this address, so opening it proves it.
        emailVerifiedAt: invite.email ? new Date() : null,
      },
    });
  });
}
