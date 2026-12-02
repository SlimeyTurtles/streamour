import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { db } from '@/lib/db';
import { avatarUrl } from '@/lib/profile';
import { permissionsOf } from '@/lib/permissions';

// GET: every account, for the Users page. Needs "can configure users".
// Email addresses go to owners only.
export async function GET() {
  const auth = await requirePermission('manageUsers');
  if (auth instanceof NextResponse) return auth;
  const viewerIsOwner = auth.user.role === 'OWNER';

  const users = await db.user.findMany({ orderBy: { createdAt: 'asc' } });
  return NextResponse.json({
    members: users.map(user => ({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      email: viewerIsOwner ? user.email : null,
      avatarUrl: avatarUrl(user),
      role: user.role,
      disabled: user.disabledAt !== null,
      createdAt: user.createdAt,
      isYou: user.id === auth.user.id,
      permissions: permissionsOf(user),
    })),
  });
}
