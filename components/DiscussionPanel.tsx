'use client';

import { useEffect, useRef } from 'react';
import Discussion from './Discussion';
import type { CommentViewer } from './CommentThread';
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
  viewer,
}: {
  title: string;
  subtitle?: string;
  targetKey: string;
  rating: RatingSummary | undefined;
  onRate: (score: number | null) => void;
  onCommentCount: (count: number) => void;
  onClose: () => void;
  viewer?: CommentViewer | null;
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
        className="bg-gray-950 border border-gray-800 w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl"
      >
        <div className="sticky top-0 bg-gray-950 px-5 py-4 border-b border-gray-800 flex items-start justify-between gap-4">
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

        <div className="px-5 py-5">
          <Discussion targetKey={targetKey} rating={rating} onRate={onRate} onCommentCount={onCommentCount} viewer={viewer} />
        </div>
      </div>
    </div>
  );
}
