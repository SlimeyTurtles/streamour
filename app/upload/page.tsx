import AppShell from '@/components/AppShell';
import UploadClient from '@/components/UploadClient';
import { scanLibrary } from '@/lib/library';
import { uploadsConfigured } from '@/lib/uploads';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Upload - Streamour' };

export default async function UploadPage() {
  const { menu } = await requireViewer();
  const allowed = menu.permissions.upload;
  const configured = uploadsConfigured();
  const showNames = allowed && configured ? (await scanLibrary()).map(show => show.name) : [];

  return (
    <AppShell me={menu} width="max-w-3xl">
      <h1 className="text-2xl font-bold">Upload</h1>
      {!allowed ? (
        <p className="mt-6 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Your account can&apos;t upload shows. An owner can turn that on for you on the Users page.
        </p>
      ) : !configured ? (
        <p className="mt-6 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Uploads are not set up on this server.
        </p>
      ) : (
        <UploadClient showNames={showNames} />
      )}
    </AppShell>
  );
}
