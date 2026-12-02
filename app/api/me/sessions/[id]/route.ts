import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError } from '@/lib/http';

// DELETE: sign one of your devices out.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const result = await db.session.deleteMany({ where: { id, userId: auth.user.id } });
  if (result.count === 0) return jsonError('No such session', 404);
  return NextResponse.json({ success: true });
}
