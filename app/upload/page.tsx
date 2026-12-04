import AppShell from '@/components/AppShell';
import { PageHeader } from '@/components/ui';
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
      <PageHeader title="Upload" subtitle="Add episode files from this computer to a show. They appear in the library when the upload finishes." />
      {!allowed ? (
        <p className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Your account can&apos;t upload shows. An owner can turn that on for you on the Users page.
        </p>
      ) : !configured ? (
        <p className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Uploads are not set up on this server.
        </p>
      ) : (
        <UploadClient showNames={showNames} />
      )}
    </AppShell>
  );
}
