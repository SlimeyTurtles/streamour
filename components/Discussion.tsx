'use client';

import Link from 'next/link';
import Avatar from './Avatar';
import CommentThread, { type CommentViewer } from './CommentThread';
import RatingControl from './RatingControl';
import type { RatingSummary } from '@/lib/social';

/**
 * Ratings and comments for one show, season or episode, laid out in the page
 * (not a dialog): the average, your own score, what friends gave it, then the
 * comments with the box to add one on top.
 */
export default function Discussion({
  targetKey,
  rating,
  onRate,
  onCommentCount,
  viewer,
}: {
  targetKey: string;
  rating: RatingSummary | undefined;
  onRate: (score: number | null) => void;
  onCommentCount?: (count: number) => void;
  viewer?: CommentViewer | null;
}) {
  const average = rating?.average ?? null;
  const count = rating?.count ?? 0;
  return (
    <div>
      <div className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4 flex flex-wrap items-center gap-x-6 gap-y-4">
        <div className="flex items-center gap-3">
          <span className="text-4xl font-extrabold tabular-nums leading-none">
            {average === null ? '–' : average.toFixed(1)}
          </span>
          <span className="text-xs text-gray-400 leading-snug">
            <span className="block text-rec text-sm">★ out of 10</span>
            {count === 0 ? 'No ratings yet' : `${count} rating${count === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-1">Your rating</p>
          <RatingControl value={rating?.mine ?? null} onChange={onRate} />
        </div>
        {rating && rating.friends.length > 0 && (
          <ul className="basis-full flex flex-wrap gap-2 pt-3 border-t border-gray-800" aria-label="Your friends' ratings">
            {rating.friends.map(({ user, score }) => (
              <li key={user.id}>
                <Link
                  href={user.username ? `/u/${user.username}` : '#'}
                  prefetch={false}
                  className="flex items-center gap-2 bg-gray-800 hover:bg-gray-700 rounded-full pl-1 pr-3 py-1 text-sm"
                >
                  <Avatar name={user.displayName} url={user.avatarUrl} size={24} />
                  <span className="truncate max-w-28">{user.displayName}</span>
                  <span className="text-rec font-semibold">★ {score}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6">
        <CommentThread key={targetKey} targetKey={targetKey} onCountChange={onCommentCount} viewer={viewer} />
      </div>
    </div>
  );
}
