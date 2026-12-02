import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { createInvite, InviteError, inviteStatus, listInvites } from '@/lib/invites';
import { jsonError, readJsonObject } from '@/lib/http';
import { appUrl, MailError, sendMail } from '@/lib/mail';
import { inviteEmail } from '@/lib/mail-templates';

// GET: every invite with its status. Owners only.
export async function GET() {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const invites = await listInvites();
  return NextResponse.json({
    invites: invites.map(invite => ({
      id: invite.id,
      email: invite.email,
      createdBy: invite.createdBy.displayName,
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
      maxUses: invite.maxUses,
      useCount: invite.useCount,
      status: inviteStatus(invite),
    })),
  });
}

// POST { email?, expiresInDays?, maxUses?, sendEmail? }: create an invite.
// The link's path is in the response and nowhere else: only its hash is stored.
export async function POST(request: NextRequest) {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');

  const email = typeof body.email === 'string' && body.email.trim() ? body.email : null;
  try {
    const { invite, token } = await createInvite(auth.user, {
      email,
      expiresInDays: typeof body.expiresInDays === 'number' ? body.expiresInDays : undefined,
      maxUses: typeof body.maxUses === 'number' ? body.maxUses : undefined,
    });
    // Only the path: the page adds the address the owner is using right now
    // (behind the proxy the server doesn't reliably know it). The link in the
    // email uses APP_URL, the public address.
    const path = `/invite/${token}`;

    let emailed = false;
    let emailError: string | null = null;
    if (invite.email && body.sendEmail === true) {
      try {
        await sendMail({
          to: invite.email,
          ...inviteEmail({
            inviterName: auth.user.displayName,
            inviteUrl: appUrl(`/invite/${token}`),
            expiresAt: invite.expiresAt,
          }),
        });
        emailed = (process.env.MAIL_PROVIDER || 'log').toLowerCase() !== 'log';
        if (!emailed) {
          emailError = 'Email sending is not set up on this server, so share the link yourself.';
        }
      } catch (error) {
        console.error('Sending an invite email failed:', error instanceof MailError ? error.message : error);
        emailError = 'The email could not be sent. Share the link yourself.';
      }
    }

    return NextResponse.json({ id: invite.id, path, expiresAt: invite.expiresAt, emailed, emailError });
  } catch (error) {
    if (error instanceof InviteError) {
      return jsonError(error.message, 400, error.field ? { field: error.field } : {});
    }
    console.error('Creating an invite failed:', error);
    return jsonError('Could not create the invite', 500);
  }
}
