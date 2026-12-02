import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { DownloadServiceError, searchDownloads } from '@/lib/downloads';
import { recordAttempt, retryAfterSeconds, tooManyRequests, type RateLimitRule } from '@/lib/rate-limit';

const SEARCHES_PER_USER: RateLimitRule = { limit: 30, windowMs: 5 * 60 * 1000 };

// GET ?q=: search the configured indexers. Needs "can download new shows".
export async function GET(request: NextRequest) {
  const auth = await requirePermission('download');
  if (auth instanceof NextResponse) return auth;

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim();
  if (query.length < 2 || query.length > 120) {
    return jsonError('Type at least two characters');
  }
  const key = `download-search:${auth.user.id}`;
  const retryAfter = retryAfterSeconds(key, SEARCHES_PER_USER);
  if (retryAfter > 0) return tooManyRequests(retryAfter);
  recordAttempt(key, SEARCHES_PER_USER);

  try {
    return NextResponse.json({ results: await searchDownloads(query) });
  } catch (error) {
    if (error instanceof DownloadServiceError) return jsonError(error.message, error.status);
    console.error('Download search failed:', error);
    return jsonError('Search failed', 500);
  }
}
