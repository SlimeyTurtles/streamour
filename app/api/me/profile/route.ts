import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { profileOf } from '@/lib/profile-data';

// GET: your own profile as others see it (works before you have a username).
export async function GET() {
  const auth = await requireSession();
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({ ...(await profileOf(auth.user)), friendState: 'self' });
}
