'use client';

import { useState } from 'react';
import { Button } from './ui';
import { api } from '@/lib/api-client';
import type { FriendState } from '@/lib/friends';

/** The one button that moves a friendship along: add, accept, cancel, remove. */
export default function FriendButton({
  userId,
  name,
  state,
  onChanged,
}: {
  userId: string;
  name: string;
  state: FriendState;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);

  const act = async (method: 'POST' | 'DELETE', confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      if (method === 'POST') {
        await api('/api/friends', { method, body: { userId } });
      } else {
        await api(`/api/friends/${userId}`, { method });
      }
    } catch {
      // The reload below shows whatever is true now.
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  switch (state) {
    case 'self':
      return null;
    case 'none':
      return (
        <Button small disabled={busy} onClick={() => act('POST')}>
          Add friend
        </Button>
      );
    case 'requested':
      return (
        <Button small variant="secondary" disabled={busy} onClick={() => act('DELETE')}>
          Cancel request
        </Button>
      );
    case 'incoming':
      return (
        <span className="flex gap-2">
          <Button small disabled={busy} onClick={() => act('POST')}>
            Accept
          </Button>
          <Button small variant="ghost" disabled={busy} onClick={() => act('DELETE')}>
            Decline
          </Button>
        </span>
      );
    case 'friends':
      return (
        <Button small variant="secondary" disabled={busy} onClick={() => act('DELETE', `Remove ${name} from your friends?`)}>
          Friends ✓
        </Button>
      );
  }
}
