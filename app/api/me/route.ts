import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { avatarUrl } from '@/lib/profile';
import { permissionsOf } from '@/lib/permissions';
import {
  displayNameError,
  emailError,
  normalizeEmail,
  normalizeUsername,
  usernameError,
} from '@/lib/account-rules';

// GET: the signed-in account, for the header menu and the settings page.
export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  const { user } = auth;
  return NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      emailVerified: user.emailVerifiedAt !== null,
      avatarUrl: avatarUrl(user),
      role: user.role,
      hasPassword: user.passwordHash !== null,
      shareActivity: user.shareActivity,
      permissions: permissionsOf(user),
    },
  });
}

// PATCH { displayName?, username?, email?, shareActivity? }: edit your own profile.
export async function PATCH(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const data: Prisma.UserUpdateInput = {};

  if (typeof body.displayName === 'string') {
    const displayName = body.displayName.trim();
    const problem = displayNameError(displayName);
    if (problem) return jsonError(problem, 400, { field: 'displayName' });
    data.displayName = displayName;
  }

  if (typeof body.shareActivity === 'boolean') {
    data.shareActivity = body.shareActivity;
  }

  if (typeof body.username === 'string') {
    const username = normalizeUsername(body.username);
    if (username !== auth.user.username) {
      const problem = usernameError(username);
      if (problem) return jsonError(problem, 400, { field: 'username' });
      data.username = username;
    }
  }

  if (typeof body.email === 'string') {
    const email = normalizeEmail(body.email);
    if (email !== auth.user.email) {
      const problem = emailError(email);
      if (problem) return jsonError(problem, 400, { field: 'email' });
      data.email = email;
      data.emailVerifiedAt = null;
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ success: true });
  }

  try {
    await db.user.update({ where: { id: auth.user.id }, data });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = String(error.meta?.target ?? '');
      return target.includes('username')
        ? jsonError('That username is taken', 400, { field: 'username' })
        : jsonError('An account with that email already exists', 400, { field: 'email' });
    }
    console.error('Updating the profile failed:', error);
    return jsonError('Could not save your profile', 500);
  }
  return NextResponse.json({ success: true });
}
