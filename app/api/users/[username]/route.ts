import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError } from '@/lib/http';
import { getFriendState } from '@/lib/friends';
import { profileOf } from '@/lib/profile-data';

// GET: a member's profile: who they are, how you relate, and what they have
// rated and said lately.
export async function GET(_request: Request, { params }: { params: Promise<{ username: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { username } = await params;
  const user = await db.user.findUnique({ where: { username: username.toLowerCase() } });
  if (!user || user.disabledAt) return jsonError('No such person', 404);

  const [friendState, profile] = await Promise.all([getFriendState(auth.user.id, user.id), profileOf(user)]);
  return NextResponse.json({ ...profile, friendState });
}
