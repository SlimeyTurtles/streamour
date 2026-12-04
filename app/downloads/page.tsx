import AppShell from '@/components/AppShell';
import DownloadsClient from '@/components/DownloadsClient';
import { PageHeader } from '@/components/ui';
import { downloadsConfigured } from '@/lib/downloads';
import { scanLibrary } from '@/lib/library';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Downloads - Streamour' };

export default async function DownloadsPage() {
  const { menu } = await requireViewer();
  const allowed = menu.permissions.download;
  const configured = downloadsConfigured();
  const showNames = allowed && configured ? (await scanLibrary()).map(show => show.name) : [];

  return (
    <AppShell me={menu} width="max-w-5xl">
      <PageHeader
        title="Downloads"
        subtitle="Search for a show and it downloads straight to the server, over the private connection, into the right season folder."
      />
      {!allowed ? (
        <p className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Your account can&apos;t download new shows. An owner can turn that on for you on the Users page.
        </p>
      ) : !configured ? (
        <p className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5 text-gray-300">
          Downloads are not set up on this server.
        </p>
      ) : (
        <DownloadsClient showNames={showNames} />
      )}
    </AppShell>
  );
}
