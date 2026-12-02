import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { cleanCommentBody } from '@/lib/targets';

// PATCH { body }: edit your own comment.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  const cleaned = cleanCommentBody(body.body);
  if ('error' in cleaned) return jsonError(cleaned.error);

  const result = await db.comment.updateMany({
    where: { id, userId: auth.user.id, deletedAt: null },
    data: { body: cleaned.body, editedAt: new Date() },
  });
  if (result.count === 0) return jsonError('No such comment of yours', 404);
  return NextResponse.json({ success: true });
}

// DELETE: remove your own comment; owners may remove anyone's.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const result = await db.comment.updateMany({
    where: { id, deletedAt: null, ...(auth.user.role === 'OWNER' ? {} : { userId: auth.user.id }) },
    data: { deletedAt: new Date() },
  });
  if (result.count === 0) return jsonError('No such comment', 404);
  return NextResponse.json({ success: true });
}
