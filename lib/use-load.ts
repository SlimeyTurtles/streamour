'use client';

import { useEffect } from 'react';

/**
 * Runs an async loader when the component mounts and whenever the loader
 * changes (wrap it in useCallback). The call is deferred a tick so the
 * loader's state updates never land in the middle of the effect itself.
 */
export function useLoad(load: () => Promise<unknown> | void): void {
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);
}
