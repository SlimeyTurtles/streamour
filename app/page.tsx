import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PosterCard from '@/components/PosterCard';
import ShowRow from '@/components/ShowRow';
import { StartPartyButton } from '@/components/ShowActions';
import { FriendsIcon, ListIcon, PartyIcon, PlayIcon } from '@/components/icons';
import { buildHome, type ContinueItem } from '@/lib/catalog';
import { imageSrcSet, imageUrl } from '@/lib/images';
import { formatClock } from '@/lib/party-rules';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';

function ProgressBar({ percent }: { percent: number }) {
  return (
    <span className="block h-1 rounded-full bg-gray-700 overflow-hidden" aria-hidden="true">
      <span className="block h-full bg-red-500" style={{ width: `${Math.min(100, Math.max(2, percent))}%` }} />
    </span>
  );
}

function timeLeft(item: ContinueItem): string {
  if (!item.duration) return 'Resume';
  const minutes = Math.max(1, Math.round((item.duration - item.currentTime) / 60));
  return `${minutes} min left`;
}

/** The thing to do first: pick up where you stopped. */
function Hero({ item, canParty }: { item: ContinueItem; canParty: boolean }) {
  return (
    <section aria-label="Continue watching" className="rounded-2xl overflow-hidden bg-gray-900 ring-1 ring-gray-800 md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Link href={item.href} className="relative block aspect-video bg-gray-800 group" aria-label={`Resume ${item.showName}, ${item.episodeName}`}>
        {item.image && (
          // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
          <img
            src={imageUrl(item.image, 720)}
            srcSet={imageSrcSet(item.image, [320, 480, 720])}
            sizes="(min-width: 768px) 50vw, 100vw"
            alt=""
            width={720}
            height={405}
            fetchPriority="high"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="w-16 h-16 rounded-full bg-canvas/80 group-hover:bg-red-600 flex items-center justify-center transition-colors">
            <PlayIcon width={30} height={30} className="ml-1" />
          </span>
        </span>
        <span className="absolute inset-x-0 bottom-0">
          <span className="block h-1.5 bg-gray-700/80">
            <span className="block h-full bg-red-500" style={{ width: `${Math.min(100, item.percentWatched)}%` }} />
          </span>
        </span>
      </Link>
      <div className="p-5 sm:p-7 flex flex-col justify-center">
        <p className="text-xs font-bold uppercase tracking-wider text-red-400">Continue watching</p>
        <h1 className="text-2xl sm:text-3xl font-extrabold mt-2 leading-tight">{item.showName}</h1>
        <p className="text-gray-300 mt-1.5">
          {item.seasonName} · {item.episodeName}
        </p>
        <p className="text-sm text-gray-400 mt-1">
          {formatClock(item.currentTime)}
          {item.duration ? ` of ${formatClock(item.duration)}` : ''} · {timeLeft(item)}
        </p>
        <div className="flex flex-wrap gap-2.5 mt-5">
          <Link
            href={item.href}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-red-600 hover:bg-red-700 font-semibold text-sm transition-colors"
          >
            <PlayIcon /> Resume
          </Link>
          {canParty && item.episodeKey && <StartPartyButton episodeKey={item.episodeKey} />}
          <Link
            href={`/show/${item.showId}`}
            prefetch={false}
            className="inline-flex items-center h-11 px-4 rounded-lg text-sm font-semibold text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
          >
            Episodes
          </Link>
        </div>
      </div>
    </section>
  );
}

function ContinueCard({ item }: { item: ContinueItem }) {
  return (
    <Link href={item.href} prefetch={false} className="group block w-60 sm:w-72">
      <span className="relative block aspect-video rounded-lg overflow-hidden bg-gray-800 ring-1 ring-gray-800 group-hover:ring-gray-500">
        {item.image && (
          // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
          <img
            src={imageUrl(item.image, 320)}
            srcSet={imageSrcSet(item.image, [320, 480])}
            sizes="(min-width: 640px) 288px, 240px"
            alt=""
            width={320}
            height={180}
            loading="lazy"
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <span className="absolute left-2 bottom-2 w-8 h-8 rounded-full bg-canvas/80 group-hover:bg-red-600 flex items-center justify-center">
          <PlayIcon width={16} height={16} className="ml-0.5" />
        </span>
      </span>
      <span className="block mt-2">
        <ProgressBar percent={item.percentWatched} />
      </span>
      <span className="block mt-2 text-sm font-semibold truncate group-hover:text-red-300">{item.showName}</span>
      <span className="block text-xs text-gray-400 truncate">
        {item.seasonName} · {item.episodeName}
      </span>
    </Link>
  );
}

const SHORTCUTS = [
  { href: '/party', label: 'Start a watch party', hint: 'Watch in sync, with chat', icon: PartyIcon },
  { href: '/friends', label: 'Add friends', hint: 'See what they watch and rate', icon: FriendsIcon },
  { href: '/list', label: 'My list', hint: 'Shows you saved for later', icon: ListIcon },
] as const;

export default async function Home() {
  const { user, menu } = await requireViewer();
  const home = await buildHome(user.id);

  return (
    <AppShell me={menu}>
      {home.hero ? (
        <Hero item={home.hero} canParty={menu.permissions.createParties} />
      ) : (
        <section className="rounded-2xl bg-gray-900 ring-1 ring-gray-800 p-6 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {home.totalShows > 0 ? `Welcome, ${user.displayName}` : 'Nothing to watch yet'}
          </h1>
          <p className="text-gray-400 mt-2 max-w-xl">
            {home.totalShows > 0
              ? 'Pick a show below. Whatever you start will be waiting here next time, on any device.'
              : 'Shows appear here once they are in the media folder.'}
          </p>
          {home.totalShows > 0 && (
            <Link
              href="/browse"
              className="inline-flex items-center gap-2 h-11 px-5 mt-5 rounded-lg bg-red-600 hover:bg-red-700 font-semibold text-sm"
            >
              Browse shows
            </Link>
          )}
        </section>
      )}

      {/* On phones these places are in the tab bar at the bottom of the screen. */}
      <nav aria-label="Shortcuts" className="hidden md:grid gap-2.5 grid-cols-3 mt-4">
        {SHORTCUTS.map(shortcut => {
          const ShortcutIcon = shortcut.icon;
          return (
            <Link
              key={shortcut.href}
              href={shortcut.href}
              className="flex items-center gap-3 rounded-xl bg-gray-900 hover:bg-gray-800 ring-1 ring-gray-800 px-4 py-3 transition-colors"
            >
              <span className="w-9 h-9 rounded-lg bg-gray-800 text-red-400 flex items-center justify-center shrink-0">
                <ShortcutIcon />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{shortcut.label}</span>
                <span className="block text-xs text-gray-400 truncate">{shortcut.hint}</span>
              </span>
            </Link>
          );
        })}
      </nav>

      {home.parties.length > 0 && (
        <ShowRow title="Your watch parties" href="/party">
          {home.parties.map(party => (
            <Link
              key={party.id}
              href={`/party/${party.id}`}
              prefetch={false}
              className="w-64 rounded-xl bg-gray-900 hover:bg-gray-800 ring-1 ring-gray-800 p-4 transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-live">
                <span className="w-2 h-2 rounded-full bg-live" aria-hidden="true" />
                {party.online > 0 ? `${party.online} here now` : 'Open room'}
              </span>
              <span className="block mt-2 text-sm font-semibold truncate">{party.showName}</span>
              <span className="block text-xs text-gray-400 truncate">
                {party.seasonName} · {party.episodeName}
              </span>
              <span className="block text-xs text-gray-500 mt-2">
                {party.isHost ? 'You are the host' : `Hosted by ${party.hostName}`}
              </span>
            </Link>
          ))}
        </ShowRow>
      )}

      {home.continueWatching.length > 0 && (
        <ShowRow title="Keep watching">
          {home.continueWatching.map(item => (
            <ContinueCard key={item.showId} item={item} />
          ))}
        </ShowRow>
      )}

      {home.recent.length > 0 && (
        <ShowRow title="Recently watched">
          {home.recent.map(({ card, lastEpisode }) => (
            <PosterCard key={card.id} card={card} note={lastEpisode} />
          ))}
        </ShowRow>
      )}

      {home.rows.map(row => (
        <ShowRow key={row.id} title={row.title} href={row.href}>
          {row.cards.map(card => (
            <PosterCard key={card.id} card={card} />
          ))}
        </ShowRow>
      ))}
    </AppShell>
  );
}
