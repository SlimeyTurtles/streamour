import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';

// GET: the devices signed in to your account.
export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const sessions = await db.session.findMany({
    where: { userId: auth.user.id, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: 'desc' },
  });
  return NextResponse.json({
    sessions: sessions.map(session => ({
      id: session.id,
      userAgent: session.userAgent,
      ip: session.ip,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      current: session.id === auth.session.id,
    })),
  });
}

// DELETE: sign out every other device.
export async function DELETE() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  await db.session.deleteMany({ where: { userId: auth.user.id, id: { not: auth.session.id } } });
  return NextResponse.json({ success: true });
}
