import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';

// GET: a user's profile picture. The URL carries a version (?v=), so the
// response can be cached for a long time.
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { userId } = await params;
  const avatar = await db.avatar.findUnique({ where: { userId } });
  if (!avatar) {
    return new NextResponse(null, { status: 404 });
  }
  return new NextResponse(new Uint8Array(avatar.data), {
    status: 200,
    headers: {
      'Content-Type': avatar.mime,
      'Content-Length': String(avatar.data.length),
      'Cache-Control': 'private, max-age=31536000, immutable',
      // Uploaded bytes are only ever an image: never let a browser guess otherwise.
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
    },
  });
}
