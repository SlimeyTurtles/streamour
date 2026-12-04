'use client';

import { useCallback, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import FriendButton from '@/components/FriendButton';
import ProfileActivity, { type ProfileActivityData } from '@/components/ProfileActivity';
import ProfileHeader, { type ProfileSummary } from '@/components/ProfileHeader';
import { Notice } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { useMe } from '@/lib/use-me';
import type { FriendState } from '@/lib/friends';

type Profile = ProfileSummary & ProfileActivityData & { friendState: FriendState };

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { me } = useMe();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setProfile(await api<Profile>(`/api/users/${encodeURIComponent(username)}`));
    } catch (err) {
      setError(err instanceof ApiError && err.status === 404 ? 'There is nobody with that username.' : errorMessage(err));
    }
  }, [username]);
  useLoad(load);

  return (
    <AppShell me={me} width="max-w-5xl">
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : !profile ? (
        <div className="h-56 rounded-2xl bg-gray-900 ring-1 ring-gray-800" aria-label="Loading" />
      ) : (
        <div className="space-y-8">
          <ProfileHeader
            profile={profile}
            actions={
              profile.friendState === 'self' ? (
                <Link
                  href="/settings"
                  className="inline-flex items-center h-9 px-3.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold"
                >
                  Edit profile
                </Link>
              ) : (
                <FriendButton
                  userId={profile.user.id}
                  name={profile.user.displayName}
                  state={profile.friendState}
                  onChanged={load}
                />
              )
            }
          />
          <ProfileActivity data={profile} mine={profile.friendState === 'self'} />
        </div>
      )}
    </AppShell>
  );
}
