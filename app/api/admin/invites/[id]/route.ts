import { NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { revokeInvite } from '@/lib/invites';
import { jsonError } from '@/lib/http';

// DELETE: revoke an invite so its link stops working. Owners only.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  if (!(await revokeInvite(id))) {
    return jsonError('No such active invite', 404);
  }
  return NextResponse.json({ success: true });
}
