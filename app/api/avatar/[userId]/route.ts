import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { isActiveGuest } from '@/lib/party';
import { db } from '@/lib/db';

// GET: a user's profile picture. The URL carries a version (?v=), so the
// response can be cached for a long time.
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  // Members, and watch party guests (they see people's pictures in the room).
  if (!(await getSession()) && !(await isActiveGuest())) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  }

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
