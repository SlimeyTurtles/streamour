import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { showSocial } from '@/lib/social';
import { parseTargetKey } from '@/lib/targets';

// GET ?show=<Show Name>: ratings (average, count, yours, friends') and comment
// counts for a show and every season and episode in it.
export async function GET(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const info = parseTargetKey(request.nextUrl.searchParams.get('show'));
  if (!info || info.type !== 'show') return jsonError('Unknown show');
  return NextResponse.json(await showSocial(auth.user.id, info.showName));
}
