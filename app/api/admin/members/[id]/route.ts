import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { MemberError, setDisabled, setRole } from '@/lib/users';

// PATCH { role?: 'OWNER' | 'MEMBER', disabled?: boolean }. Owners only; the
// rules (last owner, disabling yourself) live in lib/users.ts.
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireOwner();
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
  } catch (error) {
    if (error instanceof MemberError) {
      return jsonError(error.message, 400);
    }
    console.error('Updating a member failed:', error);
    return jsonError('Could not update the member', 500);
  }
  return NextResponse.json({ success: true });
}
