import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { DownloadError, DownloadServiceError, listDownloads, startDownload } from '@/lib/downloads';
import { recordAttempt, retryAfterSeconds, tooManyRequests, type RateLimitRule } from '@/lib/rate-limit';

const DOWNLOADS_PER_USER: RateLimitRule = { limit: 40, windowMs: 60 * 60 * 1000 };

function failure(error: unknown, fallback: string): NextResponse {
  if (error instanceof DownloadError || error instanceof DownloadServiceError) {
    return jsonError(error.message, error.status);
  }
  console.error(`${fallback}:`, error);
  return jsonError(fallback, 500);
}

// GET: downloads in progress and finished ones still on the list.
export async function GET() {
  const auth = await requirePermission('download');
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json({ downloads: await listDownloads() });
  } catch (error) {
    return failure(error, 'Could not list downloads');
  }
}

// POST { resultId, showName, season }: download a search result into
// "<showName>/Season <season>/".
export async function POST(request: NextRequest) {
  const auth = await requirePermission('download');
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const key = `download-start:${auth.user.id}`;
  const retryAfter = retryAfterSeconds(key, DOWNLOADS_PER_USER);
  if (retryAfter > 0) return tooManyRequests(retryAfter);
  recordAttempt(key, DOWNLOADS_PER_USER);

  try {
    return NextResponse.json(await startDownload(auth.user, body.resultId, body.showName, body.season));
  } catch (error) {
    return failure(error, 'Could not start the download');
  }
}
