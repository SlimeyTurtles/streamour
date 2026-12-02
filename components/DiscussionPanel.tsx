'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import Avatar from './Avatar';
import CommentThread from './CommentThread';
import RatingControl, { RatingBadge } from './RatingControl';
import type { RatingSummary } from '@/lib/social';

/**
 * The rate-and-discuss dialog for one show, season or episode: the average,
 * your own score, what friends gave it, and the comment thread.
 */
export default function DiscussionPanel({
  title,
  subtitle,
  targetKey,
  rating,
  onRate,
  onCommentCount,
  onClose,
}: {
  title: string;
  subtitle?: string;
  targetKey: string;
  rating: RatingSummary | undefined;
  onRate: (score: number | null) => void;
  onCommentCount: (count: number) => void;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  // The parent passes a new function each render; keep the latest in a ref so
  // the effect below runs once, not on every keystroke in the comment box.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center sm:p-4"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Ratings and comments for ${title}`}
        className="bg-gray-950 border border-gray-800 w-full sm:max-w-xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-2xl"
      >
        <div className="sticky top-0 bg-gray-950/95 backdrop-blur px-5 py-4 border-b border-gray-800 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold truncate">{title}</h2>
            {subtitle && <p className="text-sm text-gray-400 truncate">{subtitle}</p>}
          </div>
          <button
            ref={closeButton}
            onClick={onClose}
            aria-label="Close"
            className="text-gray-400 hover:text-white text-2xl leading-none px-2 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
          >
            ×
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          <section>
            <div className="flex items-baseline justify-between mb-3">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400">Rating</h3>
              <div className="text-lg">
                <RatingBadge average={rating?.average ?? null} count={rating?.count ?? 0} />
              </div>
            </div>
            <RatingControl value={rating?.mine ?? null} onChange={onRate} />
            <p className="text-xs text-gray-500 mt-2">
              {rating?.mine ? `You gave it ${rating.mine}/10. Press ${rating.mine} again to remove it.` : 'Pick a score from 1 to 10.'}
            </p>
            {rating && rating.friends.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Your friends' ratings">
                {rating.friends.map(({ user, score }) => (
                  <li key={user.id}>
                    <Link
                      href={user.username ? `/u/${user.username}` : '#'}
                      className="flex items-center gap-2 bg-gray-900 border border-gray-800 hover:border-gray-600 rounded-full pl-1 pr-3 py-1 text-sm"
                    >
                      <Avatar name={user.displayName} url={user.avatarUrl} size={24} />
                      <span className="truncate max-w-28">{user.displayName}</span>
                      <span className="text-amber-400 font-semibold">{score}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-3">Comments</h3>
            <CommentThread key={targetKey} targetKey={targetKey} onCountChange={onCommentCount} />
          </section>
        </div>
      </div>
    </div>
  );
}
