'use client';

import { useState } from 'react';
import { RATING_MAX } from '@/lib/targets';

function Star({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={filled ? 'text-rec' : 'text-gray-600'}>
      <path
        d="M12 2.800l2.800 5.800 6.400.900-4.600 4.500 1.100 6.300L12 17.300l-5.700 3 1.100-6.300L2.800 9.500l6.400-.900z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Ten stars; pressing your current score again clears it. */
export default function RatingControl({
  value,
  onChange,
  disabled = false,
}: {
  value: number | null;
  onChange: (score: number | null) => void;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex items-center gap-3 flex-wrap">
      <div
        role="radiogroup"
        aria-label="Your rating out of 10"
        className="flex"
        onMouseLeave={() => setHover(null)}
      >
        {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map(score => {
          const selected = value === score;
          return (
            <button
              key={score}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${score} out of 10`}
              disabled={disabled}
              onMouseEnter={() => setHover(score)}
              onFocus={() => setHover(score)}
              onBlur={() => setHover(null)}
              onClick={() => onChange(selected ? null : score)}
              title={selected ? 'Remove your rating' : `Rate ${score} out of 10`}
              className="p-[3px] rounded disabled:opacity-50"
            >
              <Star filled={score <= shown} />
            </button>
          );
        })}
      </div>
      <span className="text-sm tabular-nums text-gray-300 min-w-[3.5rem]">
        {shown > 0 ? (
          <>
            <span className="font-bold text-white">{shown}</span>/10
          </>
        ) : (
          <span className="text-gray-500">Rate it</span>
        )}
      </span>
    </div>
  );
}

/** "★ 8.4 (3)" or "Not rated", for cards and headers. */
export function RatingBadge({ average, count }: { average: number | null; count: number }) {
  if (average === null) {
    return <span className="text-gray-500">☆ Not rated</span>;
  }
  return (
    <span className="text-rec font-semibold">
      ★ {average.toFixed(1)}
      <span className="text-gray-500 font-normal"> ({count})</span>
    </span>
  );
}
