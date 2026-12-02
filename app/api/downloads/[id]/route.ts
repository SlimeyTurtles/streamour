import { NextResponse } from 'next/server';
import { requirePermission } from '@/lib/auth';
import { jsonError } from '@/lib/http';
import { DownloadError, DownloadServiceError, removeDownload } from '@/lib/downloads';

// DELETE: cancel an unfinished download (its partial files are deleted), or
// take a finished one off the list (its episodes stay in the library).
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requirePermission('download');
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  try {
    return NextResponse.json(await removeDownload(id));
  } catch (error) {
    if (error instanceof DownloadError || error instanceof DownloadServiceError) {
      return jsonError(error.message, error.status);
    }
    console.error('Removing a download failed:', error);
    return jsonError('Could not remove the download', 500);
  }
}
