import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { removeFriend } from '@/lib/friends';

// DELETE: decline or cancel a request, or stop being friends.
export async function DELETE(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { userId } = await params;
  await removeFriend(auth.user.id, userId);
  return NextResponse.json({ success: true });
}
