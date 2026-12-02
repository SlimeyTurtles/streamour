'use client';

import { useCallback, useRef, useState } from 'react';
import { api } from './api-client';
import { useLoad } from './use-load';
import type { RatingSummary, ShowSocial } from './social';

const EMPTY: ShowSocial = { ratings: {}, commentCounts: {} };

/** Ratings and comment counts for a show page, with the actions that change them. */
export function useShowSocial(showName: string | null, initial?: ShowSocial) {
  const [social, setSocial] = useState<ShowSocial>(initial ?? EMPTY);
  // With server-provided data there is nothing to fetch on arrival.
  const skipFirstLoad = useRef(initial !== undefined);

  const reload = useCallback(async () => {
    if (!showName) return;
    try {
      setSocial(await api<ShowSocial>(`/api/social?show=${encodeURIComponent(showName)}`));
    } catch {
      // Ratings are an extra: the page still works without them.
    }
  }, [showName]);
  const loadOnArrival = useCallback(async () => {
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return;
    }
    await reload();
  }, [reload]);
  useLoad(loadOnArrival);

  const rate = useCallback(
    async (targetKey: string, score: number | null) => {
      // Show the choice at once; the reload brings the real average.
      setSocial(current => {
        const existing: RatingSummary = current.ratings[targetKey] ?? { average: null, count: 0, mine: null, friends: [] };
        return { ...current, ratings: { ...current.ratings, [targetKey]: { ...existing, mine: score } } };
      });
      try {
        await api('/api/ratings', { method: 'PUT', body: { targetKey, score } });
      } finally {
        await reload();
      }
    },
    [reload]
  );

  const setCommentCount = useCallback((targetKey: string, count: number) => {
    setSocial(current =>
      current.commentCounts[targetKey] === count
        ? current
        : { ...current, commentCounts: { ...current.commentCounts, [targetKey]: count } }
    );
  }, []);

  return { social, rate, setCommentCount };
}
