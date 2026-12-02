import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { db } from '@/lib/db';
import { avatarUrl } from '@/lib/profile';

// GET: every account, for the owner's Members screen.
export async function GET() {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const users = await db.user.findMany({ orderBy: { createdAt: 'asc' } });
  return NextResponse.json({
    members: users.map(user => ({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      avatarUrl: avatarUrl(user),
      role: user.role,
      disabled: user.disabledAt !== null,
      createdAt: user.createdAt,
      isYou: user.id === auth.user.id,
    })),
  });
}
