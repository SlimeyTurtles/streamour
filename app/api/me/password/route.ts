import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { passwordError } from '@/lib/account-rules';
import { hashPassword, verifyPassword } from '@/lib/password';
import { recordAttempt, retryAfterSeconds, tooManyRequests, type RateLimitRule } from '@/lib/rate-limit';

const WRONG_CURRENT_PASSWORD: RateLimitRule = { limit: 10, windowMs: 10 * 60 * 1000 };

// POST { currentPassword?, newPassword }: set or change your password. An
// account that has none yet (the owner who came in through the household
// password) sets one without a current password. Other devices are signed out.
export async function POST(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body || typeof body.newPassword !== 'string') return jsonError('Invalid request');

  const problem = passwordError(body.newPassword);
  if (problem) return jsonError(problem, 400, { field: 'newPassword' });

  if (auth.user.passwordHash) {
    const key = `password-change:${auth.user.id}`;
    const retryAfter = retryAfterSeconds(key, WRONG_CURRENT_PASSWORD);
    if (retryAfter > 0) return tooManyRequests(retryAfter);

    const current = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    if (!(await verifyPassword(current, auth.user.passwordHash))) {
      recordAttempt(key, WRONG_CURRENT_PASSWORD);
      return jsonError('Your current password is wrong', 400, { field: 'currentPassword' });
    }
  }

  const passwordHash = await hashPassword(body.newPassword);
  await db.$transaction([
    db.user.update({ where: { id: auth.user.id }, data: { passwordHash } }),
    db.session.deleteMany({ where: { userId: auth.user.id, id: { not: auth.session.id } } }),
  ]);
  return NextResponse.json({ success: true });
}
