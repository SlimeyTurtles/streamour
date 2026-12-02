import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { jsonError, readJsonObject } from '@/lib/http';
import { removeMember, setMemberRole } from '@/lib/party';
import { memberActionError } from '@/lib/party-rules';
import { partyErrorResponse, requirePartyManager } from '@/lib/party-route';

type Params = { params: Promise<{ id: string; memberId: string }> };

async function findTarget(partyId: string, memberId: string) {
  return db.partyMember.findFirst({ where: { id: memberId, partyId, removedAt: null } });
}

// PATCH { role: 'ADMIN' | 'MEMBER' }: make someone a room admin, or take it
// back. Host and admins; the rules are in lib/party-rules.ts.
export async function PATCH(request: NextRequest, { params }: Params) {
  const { id, memberId } = await params;
  const actor = await requirePartyManager(id);
  if (actor instanceof NextResponse) return actor;

  const body = await readJsonObject(request);
  if (!body || (body.role !== 'ADMIN' && body.role !== 'MEMBER')) return jsonError('Invalid request');

  const target = await findTarget(id, memberId);
  if (!target) return jsonError('They are not in this room', 404);

  const problem = memberActionError(actor.member, target, body.role === 'ADMIN' ? 'promote' : 'demote');
  if (problem) return jsonError(problem, 403);

  try {
    await setMemberRole(actor, target, body.role);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not change their role');
  }
}

// DELETE: remove someone from the room for good. Host and admins.
export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id, memberId } = await params;
  const actor = await requirePartyManager(id);
  if (actor instanceof NextResponse) return actor;

  const target = await findTarget(id, memberId);
  if (!target) return jsonError('They are not in this room', 404);

  const problem = memberActionError(actor.member, target, 'remove');
  if (problem) return jsonError(problem, 403);

  try {
    await removeMember(actor, target);
    return NextResponse.json({ success: true });
  } catch (error) {
    return partyErrorResponse(error, 'Could not remove them');
  }
}
