import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError, readJsonObject } from '@/lib/http';
import { createUpload, UploadError } from '@/lib/uploads';

// POST { showName, season, fileName, size }: open an upload of one file into
// "<showName>/Season <season>/". Needs "can upload shows".
export async function POST(request: NextRequest) {
  const auth = await requirePermission('upload');
  if (auth instanceof NextResponse) return auth;
  const body = await readJsonObject(request);
  if (!body) return jsonError('Invalid request');
  try {
    return NextResponse.json(
      await createUpload(auth.user.id, {
        showName: body.showName,
        season: body.season,
        fileName: body.fileName,
        size: body.size,
      })
    );
  } catch (error) {
    if (error instanceof UploadError) return jsonError(error.message, error.status, error.extra);
    console.error('Opening an upload failed:', error);
    return jsonError('Could not start the upload', 500);
  }
}
