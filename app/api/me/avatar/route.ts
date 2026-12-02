import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/db';
import { jsonError } from '@/lib/http';
import { AVATAR_MAX_BYTES, sniffImageType } from '@/lib/profile';

// PUT (raw image bytes): set your profile picture. The browser crops and
// shrinks it first (components/AvatarPicker.tsx), so anything large is refused.
export async function PUT(request: NextRequest) {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > AVATAR_MAX_BYTES) return jsonError('That picture is too large', 413);

  const data = new Uint8Array(await request.arrayBuffer());
  if (data.length === 0 || data.length > AVATAR_MAX_BYTES) {
    return jsonError('That picture is too large', 413);
  }
  // Trust the bytes, not the Content-Type header: only real JPEG/PNG/WebP.
  const mime = sniffImageType(data);
  if (!mime) return jsonError('Use a JPEG, PNG or WebP image');

  const version = randomBytes(6).toString('hex');
  await db.$transaction([
    db.avatar.upsert({
      where: { userId: auth.user.id },
      update: { mime, data, updatedAt: new Date() },
      create: { userId: auth.user.id, mime, data },
    }),
    db.user.update({ where: { id: auth.user.id }, data: { avatar: version } }),
  ]);
  return NextResponse.json({ avatarUrl: `/api/avatar/${auth.user.id}?v=${version}` });
}

// DELETE: remove your profile picture (back to initials).
export async function DELETE() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;

  await db.$transaction([
    db.avatar.deleteMany({ where: { userId: auth.user.id } }),
    db.user.update({ where: { id: auth.user.id }, data: { avatar: null } }),
  ]);
  return NextResponse.json({ success: true });
}
