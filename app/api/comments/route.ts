import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { existingTarget, listComments } from '@/lib/social';
import { cleanCommentBody, parseTargetKey } from '@/lib/targets';
import { recordAttempt, retryAfterSeconds, type RateLimitRule } from '@/lib/rate-limit';

// Enough for a real conversation, too few for a flood.
const COMMENTS_PER_USER: RateLimitRule = { limit: 20, windowMs: 5 * 60 * 1000 };

// GET ?target=<key>: the comments on a show, season or episode, oldest first.
export async function GET(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const info = parseTargetKey(request.nextUrl.searchParams.get('target'));
  if (!info) return jsonError('Unknown target');
  return NextResponse.json({ comments: await listComments(auth.user, info.targetKey) });
}

// POST { targetKey, body }: add a comment.
export async function POST(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  const cleaned = cleanCommentBody(body.body);
  if ('error' in cleaned) return jsonError(cleaned.error);

  const target = await existingTarget(body.targetKey);
  if (!target) return jsonError('Nothing to comment on there', 404);

  const key = `comment:${auth.user.id}`;
  if (retryAfterSeconds(key, COMMENTS_PER_USER) > 0) {
    return jsonError('You are commenting very quickly. Give it a few minutes.', 429);
  }
  recordAttempt(key, COMMENTS_PER_USER);

  await db.comment.create({
    data: { userId: auth.user.id, targetKey: target.targetKey, body: cleaned.body },
  });
  return NextResponse.json({ comments: await listComments(auth.user, target.targetKey) });
}
