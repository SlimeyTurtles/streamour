import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { existingTarget, setRating } from '@/lib/social';
import { isValidScore } from '@/lib/targets';

// PUT { targetKey, score }: rate a show, season or episode 1-10. A null score
// removes your rating.
export async function PUT(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  if (body.score !== null && !isValidScore(body.score)) {
    return jsonError('A rating is a whole number from 1 to 10');
  }
  const target = await existingTarget(body.targetKey);
  if (!target) return jsonError('Nothing to rate there', 404);

  await setRating(auth.user.id, target.targetKey, body.score as number | null);
  return NextResponse.json({ success: true });
}
