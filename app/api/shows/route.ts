import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { scanLibrary } from '@/lib/library';

export type { Show, Season, Episode } from '@/lib/library';

export async function GET() {
  try {
    const auth = await requireSession();
    if (auth instanceof NextResponse) {
      return auth;
    }

    const shows = await scanLibrary();
    return NextResponse.json(shows);
  } catch (error) {
    console.error('Error scanning media folder:', error);
    return NextResponse.json(
      { error: 'Failed to scan media folder' },
      { status: 500 }
    );
  }
}
