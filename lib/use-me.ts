'use client';

import { useCallback, useState } from 'react';
import { useLoad } from './use-load';
import { api } from './api-client';
import type { PermissionSet } from './permissions';

export interface Me {
  id: string;
  username: string | null;
  displayName: string;
  email: string;
  emailVerified: boolean;
  avatarUrl: string | null;
  role: 'OWNER' | 'MEMBER';
  hasPassword: boolean;
  shareActivity: boolean;
  permissions: PermissionSet;
}

/** The signed-in account. `me` is null until it has loaded. */
export function useMe(): { me: Me | null; reload: () => Promise<void> } {
  const [me, setMe] = useState<Me | null>(null);
  const reload = useCallback(async () => {
    try {
      const data = await api<{ user: Me }>('/api/me');
      setMe(data.user);
    } catch {
      // A 401 already redirected to /login; anything else leaves the menu empty.
    }
  }, []);
  useLoad(reload);
  return { me, reload };
}
