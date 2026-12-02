'use client';

import { RatingBadge } from './RatingControl';
import type { RatingSummary } from '@/lib/social';

/** Small "★ 8.4 (3) · 💬 2" button that opens the rate-and-discuss dialog. */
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
  return (
    <button
      type="button"
      onClick={event => {
        event.stopPropagation();
        onOpen();
      }}
      aria-label={`Ratings and comments for ${label}`}
      className={`inline-flex items-center gap-2 text-xs bg-gray-800/70 hover:bg-gray-700 border border-gray-700/60 rounded-full px-2.5 py-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${className}`}
    >
      <RatingBadge average={rating?.average ?? null} count={rating?.count ?? 0} />
      {rating?.mine ? <span className="text-gray-300">You: {rating.mine}</span> : null}
      <span className="text-gray-400 inline-flex items-center gap-1">
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5m8-2a9 9 0 01-13.5 7.8L3 21l1.3-4.2A9 9 0 1121 12z" />
        </svg>
        {commentCount}
      </span>
    </button>
  );
}
