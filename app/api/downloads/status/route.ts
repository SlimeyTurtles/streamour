import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { downloadsStatus } from '@/lib/downloads';

// GET: are search and the torrent client up, which indexers are there, how
// much space is left. Needs "can download new shows".
export async function GET() {
  const auth = await requirePermission('download');
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await downloadsStatus());
}
