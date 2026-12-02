// Small helpers shared by the API routes.

import { NextRequest, NextResponse } from 'next/server';

/** The request's JSON body as an object, or null if it isn't one. */
export async function readJsonObject(request: NextRequest | Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}): NextResponse {
  return NextResponse.json({ error: message, ...extra }, { status });
}
