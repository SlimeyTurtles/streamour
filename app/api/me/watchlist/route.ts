import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { setWatchlisted } from '@/lib/activity';
import { jsonError, readJsonObject } from '@/lib/http';
import { existingTarget } from '@/lib/social';

// PUT { showName, saved }: save a show to your list (or take it off).
export async function PUT(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body || typeof body.saved !== 'boolean') return jsonError('Invalid request');

  const target = await existingTarget(body.showName);
  if (!target || target.type !== 'show') return jsonError('No such show', 404);

  await setWatchlisted(auth.user.id, target.showName, body.saved);
  return NextResponse.json({ success: true, saved: body.saved });
}
