'use client';

import { CommentIcon } from './icons';
import type { RatingSummary } from '@/lib/social';

/** "★ 8.4 · 💬 2" button on an episode: opens its ratings and comments. */
export default function SocialChip({
  rating,
  commentCount,
  onOpen,
  label,
  className = '',
}: {
  rating: RatingSummary | undefined;
  commentCount: number;
  onOpen: () => void;
  /** What is being rated, for screen readers. */
  label: string;
  className?: string;
}) {
  const average = rating?.average ?? null;
  return (
    <button
      type="button"
      onClick={event => {
        event.stopPropagation();
        onOpen();
      }}
      aria-label={`Ratings and comments for ${label}`}
      className={`inline-flex items-center h-8 rounded-full bg-gray-800 hover:bg-gray-700 text-xs font-medium whitespace-nowrap transition-colors divide-x divide-gray-700 ${className}`}
    >
      <span className="px-3 inline-flex items-center gap-1.5">
        {average === null ? (
          <span className="text-gray-300">☆ Rate</span>
        ) : (
          <>
            <span className="text-rec font-semibold">★ {average.toFixed(1)}</span>
            {rating?.mine ? <span className="text-gray-400">you {rating.mine}</span> : null}
          </>
        )}
      </span>
      <span className="px-3 inline-flex items-center gap-1.5 text-gray-300">
        <CommentIcon width={14} height={14} />
        {commentCount > 0 ? commentCount : 'Comment'}
      </span>
    </button>
  );
}
