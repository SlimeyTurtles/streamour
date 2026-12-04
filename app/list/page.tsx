import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PosterCard from '@/components/PosterCard';
import { buildCatalog } from '@/lib/catalog';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'My list - Streamour' };

export default async function ListPage() {
  const { user, menu } = await requireViewer();
  const { cards } = await buildCatalog(user.id);
  const saved = cards.filter(card => card.inList);

  return (
    <AppShell me={menu}>
      <h1 className="text-2xl sm:text-3xl font-extrabold">My list</h1>
      <p className="text-sm text-gray-400 mt-1.5">Shows you saved for later.</p>
      {saved.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-gray-900 ring-1 ring-gray-800 p-6 max-w-xl">
          <p className="text-gray-300">Nothing saved yet.</p>
          <p className="text-sm text-gray-400 mt-1">
            Open a show and press <span className="font-semibold text-gray-200">My list</span> to keep it here for later.
          </p>
          <Link
            href="/browse"
            className="inline-flex items-center h-11 px-5 mt-5 rounded-lg bg-red-600 hover:bg-red-700 font-semibold text-sm"
          >
            Browse shows
          </Link>
        </div>
      ) : (
        <div className="mt-5 grid gap-x-3 gap-y-6 grid-cols-[repeat(auto-fill,minmax(132px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(176px,1fr))]">
          {saved.map((card, index) => (
            <PosterCard key={card.id} card={card} className="w-full" eager={index < 6} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
