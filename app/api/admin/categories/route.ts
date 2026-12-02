import { NextRequest, NextResponse } from 'next/server';
import { requireOwner } from '@/lib/auth';
import { categoriesByShow, setCategories } from '@/lib/activity';
import { cleanCategories } from '@/lib/activity-rules';
import { jsonError, readJsonObject } from '@/lib/http';
import { scanLibrary } from '@/lib/library';
import { existingTarget } from '@/lib/social';

// GET: every show with its categories, for the owner's Categories screen.
export async function GET() {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const [shows, categories] = await Promise.all([scanLibrary(), categoriesByShow()]);
  return NextResponse.json({
    shows: shows.map(show => ({ name: show.name, categories: categories.get(show.name) ?? [] })),
    known: [...new Set([...categories.values()].flat())].sort((a, b) => a.localeCompare(b)),
  });
}

// PUT { showName, categories: string[] }: replace a show's categories.
export async function PUT(request: NextRequest) {
  const auth = await requireOwner();
  if (auth instanceof NextResponse) return auth;

  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  const target = await existingTarget(body.showName);
  if (!target || target.type !== 'show') return jsonError('No such show', 404);

  const categories = cleanCategories(body.categories);
  await setCategories(target.showName, categories);
  return NextResponse.json({ success: true, categories });
}
