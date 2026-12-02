import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { publicUserSelect, toPublicUser } from '@/lib/profile';

// GET ?q=: members whose username or display name contains the text (all
// members, newest last, when q is empty). For finding people to add.
export async function GET(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const q = (request.nextUrl.searchParams.get('q') ?? '').trim().replace(/^@/, '').slice(0, 40);
  const users = await db.user.findMany({
    where: {
      disabledAt: null,
      id: { not: auth.user.id },
      ...(q
        ? {
            OR: [
              { username: { contains: q.toLowerCase() } },
              { displayName: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    select: publicUserSelect,
    orderBy: { displayName: 'asc' },
    take: 30,
  });
  return NextResponse.json({ users: users.map(toPublicUser) });
}
