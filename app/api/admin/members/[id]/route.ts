import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { isPermissionKey } from '@/lib/permissions';
import { MemberError, setDisabled, setPermission, setRole } from '@/lib/users';

// PATCH { role?: 'OWNER' | 'MEMBER', disabled?: boolean, permissions?: { <key>: boolean } }.
// Needs "can configure users"; who may change what on whom is decided in
// lib/users.ts and lib/permissions.ts (roles are owners-only).
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermission('manageUsers');
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  try {
    if (body.role === 'OWNER' || body.role === 'MEMBER') {
      await setRole(auth.user, id, body.role);
    }
    if (typeof body.disabled === 'boolean') {
      await setDisabled(auth.user, id, body.disabled);
    }
    if (body.permissions && typeof body.permissions === 'object') {
      for (const [key, granted] of Object.entries(body.permissions as Record<string, unknown>)) {
        if (!isPermissionKey(key) || typeof granted !== 'boolean') {
          return jsonError('Unknown permission');
        }
        await setPermission(auth.user, id, key, granted);
      }
    }
  } catch (error) {
    if (error instanceof MemberError) {
      return jsonError(error.message, 400);
    }
    console.error('Updating a member failed:', error);
    return jsonError('Could not update the member', 500);
  }
  return NextResponse.json({ success: true });
}
