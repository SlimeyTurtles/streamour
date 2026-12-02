import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { setRecommended } from '@/lib/activity';
import { jsonError, readJsonObject } from '@/lib/http';
import { existingTarget } from '@/lib/social';

// PUT { showName, recommended }: recommend a show to your friends (or stop).
export async function PUT(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body || typeof body.recommended !== 'boolean') return jsonError('Invalid request');

  const target = await existingTarget(body.showName);
  if (!target || target.type !== 'show') return jsonError('No such show', 404);

  await setRecommended(auth.user.id, target.showName, body.recommended);
  return NextResponse.json({ success: true, recommended: body.recommended });
}
