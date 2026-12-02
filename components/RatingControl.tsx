'use client';

import { RATING_MAX } from '@/lib/targets';

/** Ten buttons, 1 to 10; pressing your current score again clears it. */
export default function RatingControl({
  value,
  onChange,
  disabled = false,
}: {
  value: number | null;
  onChange: (score: number | null) => void;
  disabled?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label="Your rating out of 10" className="flex flex-wrap gap-1">
      {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map(score => {
        const selected = value === score;
        const filled = value !== null && score <= value;
        return (
          <button
            key={score}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(selected ? null : score)}
            title={selected ? 'Remove your rating' : `Rate ${score} out of 10`}
            className={`w-8 h-8 rounded-md text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 ${
              filled ? 'bg-amber-500 text-black hover:bg-amber-400' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
            }`}
          >
            {score}
          </button>
        );
      })}
    </div>
  );
}

/** "★ 8.4 (3)" or "Not rated", for cards and headers. */
export function RatingBadge({ average, count }: { average: number | null; count: number }) {
  if (average === null) {
    return <span className="text-gray-500">☆ Not rated</span>;
  }
  return (
    <span className="text-amber-400 font-semibold">
      ★ {average.toFixed(1)}
      <span className="text-gray-500 font-normal"> ({count})</span>
    </span>
  );
}
