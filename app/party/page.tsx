import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { PosterFallback } from '@/components/PosterCard';
import { StartPartyButton } from '@/components/ShowActions';
import { recentShows } from '@/lib/activity';
import { episodeKeysOf, scanLibrary } from '@/lib/library';
import { imageUrl } from '@/lib/images';
import { listPartiesFor } from '@/lib/party';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Watch parties - Streamour' };

export default async function PartiesPage() {
  const { user, menu } = await requireViewer();
  const [parties, shows, recent] = await Promise.all([
    listPartiesFor(user.id),
    scanLibrary(),
    recentShows(user.id, 100),
  ]);

  // Each show starts at the episode you were last on, else its first one.
  // Shows you watched most recently come first.
  const lastEpisode = new Map(recent.map(row => [row.showName, row]));
  const startable = shows
    .map(show => {
      const keys = episodeKeysOf(show);
      const last = lastEpisode.get(show.name);
      const episodeKey = last && keys.includes(last.episodeKey) ? last.episodeKey : keys[0];
      return { show, episodeKey, lastWatched: last?.lastWatchedAt.getTime() ?? 0 };
    })
    .filter(entry => entry.episodeKey)
    .sort((a, b) => b.lastWatched - a.lastWatched || a.show.name.localeCompare(b.show.name));

  return (
    <AppShell me={menu}>
      <h1 className="text-2xl sm:text-3xl font-extrabold">Watch parties</h1>
      <p className="text-gray-400 mt-1.5 max-w-2xl text-sm">
        Everyone in a room sees the same moment. Friends with an account open your link; anyone else joins as a guest
        with the room&apos;s 4-digit code.
      </p>

      {parties.length > 0 && (
        <section className="mt-6">
          <h2 className="text-lg font-bold mb-3">Your rooms</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {parties.map(party => (
              <li key={party.id}>
                <Link
                  href={`/party/${party.id}`}
                  prefetch={false}
                  className="block rounded-xl bg-gray-900 hover:bg-gray-800 ring-1 ring-gray-800 p-4 transition-colors"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-live">
                    <span className="w-2 h-2 rounded-full bg-live" aria-hidden="true" />
                    {party.online > 0 ? `${party.online} here now` : 'Open room'}
                  </span>
                  <span className="block mt-2 font-semibold truncate">{party.showName}</span>
                  <span className="block text-sm text-gray-400 truncate">
                    {party.seasonName} · {party.episodeName}
                  </span>
                  <span className="block text-xs text-gray-500 mt-2">
                    {party.isHost ? 'You are the host' : `Hosted by ${party.hostName}`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-lg font-bold mb-3">Start a room</h2>
        {!menu.permissions.createParties ? (
          <p className="text-gray-400 text-sm">
            You can join rooms other people open, but your account can&apos;t start one.
          </p>
        ) : startable.length === 0 ? (
          <p className="text-gray-400 text-sm">There is nothing in the library to watch yet.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {startable.map(({ show, episodeKey }) => {
              const [, seasonName = '', fileName = ''] = episodeKey.split('/');
              return (
                <li key={show.id} className="flex items-center gap-3 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-3">
                  <span className="relative block w-12 shrink-0 aspect-[2/3] rounded-md overflow-hidden bg-gray-800">
                    {show.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
                      <img
                        src={imageUrl(show.thumbnail, 160)}
                        alt=""
                        width={160}
                        height={240}
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    ) : (
                      <PosterFallback name="" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-sm truncate">{show.name}</span>
                    <span className="block text-xs text-gray-400 truncate">
                      {seasonName} · {fileName.replace(/\.(mkv|mp4)$/i, '')}
                    </span>
                  </span>
                  <StartPartyButton episodeKey={episodeKey} label="Start" size="sm" tone="primary" />
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-xs text-gray-500 mt-3">
          You can also start one from any episode: the screen icon next to it, or on the video while you watch.
        </p>
      </section>
    </AppShell>
  );
}
