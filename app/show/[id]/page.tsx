import Link from 'next/link';
import { notFound } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { FriendFace, friendStatusText } from '@/components/FriendStack';
import { PosterFallback } from '@/components/PosterCard';
import { ListButton, RecommendButton, StartPartyButton } from '@/components/ShowActions';
import ShowEpisodes, { type EpisodeRow } from '@/components/ShowEpisodes';
import { PlayIcon } from '@/components/icons';
import { recommendedNames } from '@/lib/activity';
import { buildCatalog, watchUrl } from '@/lib/catalog';
import { db } from '@/lib/db';
import { episodeKeyFromVideoPath } from '@/lib/episode-key';
import { imageSrcSet, imageUrl } from '@/lib/images';
import { showSocial } from '@/lib/social';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';

export default async function ShowPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, menu } = await requireViewer();
  const { id } = await params;
  const query = await searchParams;

  const { shows, byName } = await buildCatalog(user.id);
  const show = shows.find(candidate => candidate.id === id);
  const card = show ? byName.get(show.name) : undefined;
  if (!show || !card) {
    notFound();
  }

  const [progressRows, lastPlayed, social, recommended] = await Promise.all([
    db.watchProgress.findMany({ where: { userId: user.id, episodeKey: { startsWith: `${show.name}/` } } }),
    db.recentlyPlayed.findUnique({ where: { userId_showId: { userId: user.id, showId: show.id } } }),
    showSocial(user.id, show.name),
    recommendedNames(user.id),
  ]);
  const progress = new Map(progressRows.map(row => [row.episodeKey, row]));

  const allEpisodes = show.seasons.flatMap(season =>
    season.episodes.map(episode => ({ season, episode, episodeKey: episodeKeyFromVideoPath(episode.path) ?? '' }))
  );
  // What the big button plays: the episode in progress, else the first one.
  const current = allEpisodes.find(entry => entry.episodeKey === lastPlayed?.episodeKey) ?? allEpisodes[0];
  const resuming = Boolean(lastPlayed && current?.episodeKey === lastPlayed.episodeKey);

  // The season shown: ?season=N, else the one being watched, else the first.
  const wanted = Number(Array.isArray(query.season) ? query.season[0] : query.season);
  const seasonIndex =
    Number.isInteger(wanted) && wanted >= 1 && wanted <= show.seasons.length
      ? wanted - 1
      : Math.max(0, show.seasons.indexOf(current?.season));
  const season = show.seasons[seasonIndex];

  const title = (seasonName: string, episodeName: string) => `${show.name} - ${seasonName} - ${episodeName}`;
  const episodes: EpisodeRow[] = (season?.episodes ?? []).map(episode => {
    const episodeKey = episodeKeyFromVideoPath(episode.path) ?? '';
    const row = progress.get(episodeKey);
    return {
      name: episode.name,
      href: watchUrl(episode.path, title(season.name, episode.name)),
      episodeKey,
      thumbnail: episode.thumbnail ?? null,
      percent: row && row.durationS > 0 ? Math.min(100, (row.positionS / row.durationS) * 100) : null,
    };
  });

  return (
    <AppShell me={menu}>
      <div className="flex flex-col sm:flex-row gap-5 sm:gap-8">
        <div className="relative w-32 sm:w-52 shrink-0 aspect-[2/3] rounded-xl overflow-hidden bg-gray-800 ring-1 ring-gray-800">
          {card.poster ? (
            // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
            <img
              src={imageUrl(card.poster, 480)}
              srcSet={imageSrcSet(card.poster, [160, 320, 480])}
              sizes="(min-width: 640px) 208px, 128px"
              alt=""
              width={320}
              height={480}
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <PosterFallback name={show.name} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">{show.name}</h1>
          <p className="text-gray-400 mt-2 text-sm">
            {card.seasonCount} season{card.seasonCount === 1 ? '' : 's'} · {card.episodeCount} episode
            {card.episodeCount === 1 ? '' : 's'}
            {card.rating ? (
              <>
                {' · '}
                <span className="text-rec font-semibold">★ {card.rating.average.toFixed(1)}</span> ({card.rating.count})
              </>
            ) : null}
          </p>
          {card.categories.length > 0 && (
            <p className="flex flex-wrap gap-2 mt-3">
              {card.categories.map(category => (
                <Link
                  key={category}
                  href={`/browse?category=${encodeURIComponent(category)}`}
                  className="px-2.5 py-1 rounded-full bg-gray-900 ring-1 ring-gray-800 hover:bg-gray-800 text-xs text-gray-300"
                >
                  {category}
                </Link>
              ))}
            </p>
          )}

          {current && (
            <div className="flex flex-wrap gap-2.5 mt-5">
              <Link
                href={watchUrl(current.episode.path, title(current.season.name, current.episode.name))}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-lg bg-red-600 hover:bg-red-700 font-semibold text-sm transition-colors"
              >
                <PlayIcon /> {resuming ? 'Resume' : 'Play'}
              </Link>
              {menu.permissions.createParties && current.episodeKey && <StartPartyButton episodeKey={current.episodeKey} />}
              <ListButton showName={show.name} initial={card.inList} />
              <RecommendButton showName={show.name} initial={recommended.includes(show.name)} />
            </div>
          )}
          {current && (
            <p className="text-sm text-gray-400 mt-2.5">
              {resuming ? 'You were on' : 'Starts with'} {current.season.name} · {current.episode.name}
            </p>
          )}

          {card.friends.length > 0 && (
            <ul className="flex flex-wrap gap-x-5 gap-y-2 mt-5" aria-label="Friends">
              {card.friends.map(badge => (
                <li key={badge.user.id} className="flex items-center gap-2 text-sm text-gray-300">
                  <FriendFace badge={badge} size={26} />
                  {badge.user.username ? (
                    <Link href={`/u/${badge.user.username}`} prefetch={false} className="hover:text-white">
                      {friendStatusText(badge)}
                    </Link>
                  ) : (
                    friendStatusText(badge)
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {season && (
        <section className="mt-8" aria-label="Episodes">
          {show.seasons.length > 1 && (
            <nav aria-label="Seasons" className="row-scroll -mx-4 px-4 sm:mx-0 sm:px-0">
              {show.seasons.map((entry, index) => (
                <Link
                  key={entry.name}
                  href={`/show/${show.id}?season=${index + 1}`}
                  scroll={false}
                  aria-current={index === seasonIndex ? 'true' : undefined}
                  className={`px-4 h-9 inline-flex items-center rounded-full text-sm font-medium whitespace-nowrap ${
                    index === seasonIndex
                      ? 'bg-gray-100 text-gray-950'
                      : 'bg-gray-900 text-gray-300 hover:bg-gray-800 ring-1 ring-gray-800'
                  }`}
                >
                  {entry.name}
                </Link>
              ))}
            </nav>
          )}
          <ShowEpisodes
            key={season.name}
            showName={show.name}
            seasonName={season.name}
            episodes={episodes}
            canParty={menu.permissions.createParties}
            initialSocial={social}
          />
        </section>
      )}
    </AppShell>
  );
}
