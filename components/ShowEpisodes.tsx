'use client';

import { useState } from 'react';
import Link from 'next/link';
import DiscussionPanel from './DiscussionPanel';
import SocialChip from './SocialChip';
import { StartPartyButton } from './ShowActions';
import { PlayIcon } from './icons';
import { imageSrcSet, imageUrl } from '@/lib/images';
import { seasonTargetKey, showTargetKey } from '@/lib/targets';
import { useShowSocial } from '@/lib/use-show-social';
import type { ShowSocial } from '@/lib/social';

export interface EpisodeRow {
  name: string;
  href: string;
  episodeKey: string;
  thumbnail: string | null;
  /** 0-100 when the viewer is part-way through it. */
  percent: number | null;
}

/**
 * The interactive part of a show's page: ratings and comments for the show
 * and the season, and the season's episodes with their own.
 */
export default function ShowEpisodes({
  showName,
  seasonName,
  episodes,
  initialSocial,
  canParty,
}: {
  showName: string;
  seasonName: string;
  episodes: EpisodeRow[];
  initialSocial: ShowSocial;
  /** Whether the viewer may start watch parties. */
  canParty: boolean;
}) {
  const { social, rate, setCommentCount } = useShowSocial(showName, initialSocial);
  const [discussion, setDiscussion] = useState<{ targetKey: string; title: string; subtitle?: string } | null>(null);
  const showKey = showTargetKey(showName);
  const seasonKey = seasonTargetKey(showName, seasonName);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-5 text-sm">
        <span className="flex items-center gap-2">
          <span className="text-gray-400">The show</span>
          <SocialChip
            label={showName}
            rating={social.ratings[showKey]}
            commentCount={social.commentCounts[showKey] ?? 0}
            onOpen={() => setDiscussion({ targetKey: showKey, title: showName, subtitle: 'The whole show' })}
          />
        </span>
        <span className="flex items-center gap-2">
          <span className="text-gray-400">{seasonName}</span>
          <SocialChip
            label={`${showName}, ${seasonName}`}
            rating={social.ratings[seasonKey]}
            commentCount={social.commentCounts[seasonKey] ?? 0}
            onOpen={() => setDiscussion({ targetKey: seasonKey, title: seasonName, subtitle: showName })}
          />
        </span>
      </div>

      <ol className="mt-4 divide-y divide-gray-800 border-y border-gray-800">
        {episodes.map((episode, index) => (
          <li key={episode.episodeKey} className="flex items-center gap-3 sm:gap-4 py-3">
            <Link
              href={episode.href}
              prefetch={false}
              className="group relative block w-32 sm:w-44 shrink-0 aspect-video rounded-lg overflow-hidden bg-gray-800"
              aria-label={`Play ${episode.name}`}
            >
              {episode.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
                <img
                  src={imageUrl(episode.thumbnail, 320)}
                  srcSet={imageSrcSet(episode.thumbnail, [160, 320])}
                  sizes="(min-width: 640px) 176px, 128px"
                  alt=""
                  width={320}
                  height={180}
                  loading={index < 4 ? 'eager' : 'lazy'}
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="w-9 h-9 rounded-full bg-canvas/80 group-hover:bg-red-600 flex items-center justify-center transition-colors">
                  <PlayIcon width={16} height={16} className="ml-0.5" />
                </span>
              </span>
              {episode.percent !== null && (
                <span className="absolute inset-x-0 bottom-0 h-1 bg-gray-700/80">
                  <span className="block h-full bg-red-500" style={{ width: `${Math.max(3, episode.percent)}%` }} />
                </span>
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <Link href={episode.href} prefetch={false} className="block font-semibold text-sm sm:text-base leading-snug hover:text-red-300 line-clamp-2">
                {episode.name}
              </Link>
              {episode.percent !== null && <p className="text-xs text-gray-400 mt-0.5">{Math.round(episode.percent)}% watched</p>}
              <div className="flex flex-wrap items-center gap-2 mt-2">
                <SocialChip
                  label={episode.name}
                  rating={social.ratings[episode.episodeKey]}
                  commentCount={social.commentCounts[episode.episodeKey] ?? 0}
                  onOpen={() =>
                    setDiscussion({
                      targetKey: episode.episodeKey,
                      title: episode.name,
                      subtitle: `${showName} · ${seasonName}`,
                    })
                  }
                />
              </div>
            </div>
            {canParty && (
              <StartPartyButton episodeKey={episode.episodeKey} label="" size="icon" className="shrink-0" />
            )}
          </li>
        ))}
      </ol>

      {discussion && (
        <DiscussionPanel
          title={discussion.title}
          subtitle={discussion.subtitle}
          targetKey={discussion.targetKey}
          rating={social.ratings[discussion.targetKey]}
          onRate={score => rate(discussion.targetKey, score)}
          onCommentCount={count => setCommentCount(discussion.targetKey, count)}
          onClose={() => setDiscussion(null)}
        />
      )}
    </>
  );
}
