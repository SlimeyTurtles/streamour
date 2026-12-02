import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { MAX_CHUNK_BYTES } from '@/lib/upload-rules';
import { abortUpload, appendChunk, finishUpload, uploadProgress, UploadError } from '@/lib/uploads';

type Context = { params: Promise<{ id: string }> };

function failure(error: unknown, fallback: string): NextResponse {
  if (error instanceof UploadError) return jsonError(error.message, error.status, error.extra);
  console.error(`${fallback}:`, error);
  return jsonError(fallback, 500);
}

// Every method needs "can upload shows", and the upload must be your own.

// GET: how many bytes the server has, to resume after a dropped connection.
export async function GET(_request: NextRequest, { params }: Context) {
  const auth = await requirePermission('upload');
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await uploadProgress((await params).id, auth.user.id));
  } catch (error) {
    return failure(error, 'Could not check the upload');
  }
}

// PUT ?offset=N with the raw bytes as the body: the next chunk of the file.
export async function PUT(request: NextRequest, { params }: Context) {
  const auth = await requirePermission('upload');
  if (auth instanceof NextResponse) return auth;
  const offset = Number(request.nextUrl.searchParams.get('offset'));
  if (!Number.isInteger(offset) || offset < 0) return jsonError('Invalid offset');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_CHUNK_BYTES) {
    return jsonError('That chunk is too large', 413);
  }
  try {
    const chunk = new Uint8Array(await request.arrayBuffer());
    return NextResponse.json(await appendChunk((await params).id, auth.user.id, offset, chunk));
  } catch (error) {
    return failure(error, 'Could not save that part of the file');
  }
}

// POST: the file is complete; move it into the library.
export async function POST(_request: NextRequest, { params }: Context) {
  const auth = await requirePermission('upload');
  if (auth instanceof NextResponse) return auth;
  try {
    await finishUpload((await params).id, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return failure(error, 'Could not finish the upload');
  }
}

// DELETE: give up; what was received is deleted.
export async function DELETE(_request: NextRequest, { params }: Context) {
  const auth = await requirePermission('upload');
  if (auth instanceof NextResponse) return auth;
  try {
    await abortUpload((await params).id, auth.user.id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return failure(error, 'Could not cancel the upload');
  }
}
