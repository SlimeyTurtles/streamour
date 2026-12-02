'use client';

import { useCallback, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import Avatar from '@/components/Avatar';
import FriendButton from '@/components/FriendButton';
import { Card, Notice } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { useMe } from '@/lib/use-me';
import type { FriendState } from '@/lib/friends';
import type { PublicUser } from '@/lib/profile';

interface Target {
  targetKey: string;
  type: 'show' | 'season' | 'episode';
  label: string;
  showId: string;
}

interface Profile {
  user: PublicUser;
  joinedAt: string;
  friendState: FriendState;
  friendCount: number;
  ratings: { target: Target; score: number }[];
  comments: { id: string; target: Target; body: string; createdAt: string }[];
}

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

  const showRatings = profile?.ratings.filter(r => r.target.type === 'show') ?? [];
  const otherRatings = profile?.ratings.filter(r => r.target.type !== 'show') ?? [];

  return (
    <PageShell title="Profile" me={me}>
      {error ? (
        <Notice kind="error">{error}</Notice>
      ) : !profile ? (
        <p className="text-gray-400">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-5">
            <Avatar name={profile.user.displayName} url={profile.user.avatarUrl} size={88} />
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-bold truncate">{profile.user.displayName}</h2>
              <p className="text-gray-400 text-sm">
                @{profile.user.username} · {profile.friendCount} friend{profile.friendCount === 1 ? '' : 's'} · joined{' '}
                {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </p>
            </div>
            {profile.friendState === 'self' ? (
              <Link href="/settings" className="text-sm text-gray-300 bg-gray-800 hover:bg-gray-700 rounded-lg px-3 py-1.5">
                Edit profile
              </Link>
            ) : (
              <FriendButton
                userId={profile.user.id}
                name={profile.user.displayName}
                state={profile.friendState}
                onChanged={load}
              />
            )}
          </div>

          <Card title="Shows rated">
            {showRatings.length === 0 ? (
              <p className="text-sm text-gray-500">No shows rated yet.</p>
            ) : (
              <ul className="divide-y divide-gray-800">
                {showRatings.map(({ target, score }) => (
                  <li key={target.targetKey} className="py-2.5 flex items-center justify-between gap-4">
                    <Link href={`/show/${target.showId}`} className="text-sm hover:text-red-400 truncate">
                      {target.label}
                    </Link>
                    <span className="text-amber-400 font-semibold shrink-0">★ {score}/10</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {otherRatings.length > 0 && (
            <Card title="Seasons and episodes rated">
              <ul className="divide-y divide-gray-800">
                {otherRatings.map(({ target, score }) => (
                  <li key={target.targetKey} className="py-2.5 flex items-center justify-between gap-4">
                    <Link href={`/show/${target.showId}`} className="text-sm hover:text-red-400 truncate">
                      {target.label}
                    </Link>
                    <span className="text-amber-400 font-semibold shrink-0">★ {score}/10</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Recent comments">
            {profile.comments.length === 0 ? (
              <p className="text-sm text-gray-500">No comments yet.</p>
            ) : (
              <ul className="space-y-4">
                {profile.comments.map(comment => (
                  <li key={comment.id}>
                    <Link href={`/show/${comment.target.showId}`} className="text-xs text-gray-400 hover:text-red-400">
                      {comment.target.label} · {new Date(comment.createdAt).toLocaleDateString()}
                    </Link>
                    <p className="text-sm text-gray-200 whitespace-pre-wrap break-words mt-0.5">{comment.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </PageShell>
  );
}
