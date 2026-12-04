'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/Avatar';
import FriendButton from '@/components/FriendButton';
import ProfileActivity, { type ProfileActivityData } from '@/components/ProfileActivity';
import ProfileHeader, { type ProfileSummary } from '@/components/ProfileHeader';
import { BrowseIcon } from '@/components/icons';
import { Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { useMe } from '@/lib/use-me';
import type { FriendLists, FriendState } from '@/lib/friends';
import type { PublicUser } from '@/lib/profile';

type Profile = ProfileSummary & ProfileActivityData;

const LINK_BUTTON = 'inline-flex items-center h-9 px-3.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold';

function Person({ person }: { person: PublicUser }) {
  const body = (
    <span className="flex items-center gap-3 min-w-0">
      <Avatar name={person.displayName} url={person.avatarUrl} size={44} />
      <span className="min-w-0">
        <span className="block text-sm font-semibold truncate">{person.displayName}</span>
        {person.username && <span className="block text-xs text-gray-400 truncate">@{person.username}</span>}
      </span>
    </span>
  );
  return person.username ? (
    <Link href={`/u/${person.username}`} prefetch={false} className="min-w-0 flex-1 hover:opacity-80">
      {body}
    </Link>
  ) : (
    <span className="min-w-0 flex-1">{body}</span>
  );
}

function PersonCard({ person, state, onChanged }: { person: PublicUser; state: FriendState; onChanged: () => void }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-3">
      <Person person={person} />
      <FriendButton userId={person.id} name={person.displayName} state={state} onChanged={onChanged} />
    </li>
  );
}

function SectionTitle({ id, children, count }: { id: string; children: React.ReactNode; count?: number }) {
  return (
    <h2 id={id} className="text-lg font-bold mb-3 flex items-center gap-2">
      {children}
      {count !== undefined && (
        <span className="text-xs font-semibold text-gray-300 bg-gray-800 rounded-full px-2 py-0.5 tabular-nums">{count}</span>
      )}
    </h2>
  );
}

const GRID = 'grid gap-3 sm:grid-cols-2';

export default function FriendsPage() {
  const { me } = useMe();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [lists, setLists] = useState<FriendLists | null>(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  const username = me?.username ?? null;
  const load = useCallback(async () => {
    try {
      const [friendLists, own] = await Promise.all([
        api<FriendLists>('/api/friends'),
        api<Profile>('/api/me/profile'),
      ]);
      setLists(friendLists);
      setProfile(own);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useLoad(load);

  // Everyone on the site (it is invite-only, so the list is short), narrowed
  // by the search box.
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const data = await api<{ users: PublicUser[] }>(`/api/users/search?q=${encodeURIComponent(query)}`);
        if (!cancelled) setPeople(data.users);
      } catch {
        // keep the previous results
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const stateOf = (person: PublicUser): FriendState => {
    if (!lists) return 'none';
    if (lists.friends.some(p => p.id === person.id)) return 'friends';
    if (lists.incoming.some(p => p.id === person.id)) return 'incoming';
    if (lists.outgoing.some(p => p.id === person.id)) return 'requested';
    return 'none';
  };
  // "Find people" lists who you are not friends with yet.
  const strangers = people.filter(person => stateOf(person) !== 'friends' && stateOf(person) !== 'incoming');

  return (
    <AppShell me={me} width="max-w-5xl">
      <div className="space-y-9">
        {error && <Notice kind="error">{error}</Notice>}

        {profile ? (
          <ProfileHeader
            profile={profile}
            actions={
              <>
                {username && (
                  <Link href={`/u/${username}`} className={LINK_BUTTON}>
                    View profile
                  </Link>
                )}
                <Link href="/settings" className={LINK_BUTTON}>
                  Edit profile
                </Link>
              </>
            }
          />
        ) : (
          <div className="h-56 rounded-2xl bg-gray-900 ring-1 ring-gray-800" aria-label="Loading" />
        )}

        {me && !username && (
          <Notice kind="info">
            You have no username yet, so friends can&apos;t search for you.{' '}
            <Link href="/settings" className="underline hover:text-white">
              Pick one in Settings
            </Link>
            .
          </Notice>
        )}

        {lists && lists.incoming.length > 0 && (
          <section aria-labelledby="friends-requests">
            <SectionTitle id="friends-requests" count={lists.incoming.length}>
              Friend requests
            </SectionTitle>
            <ul className={GRID}>
              {lists.incoming.map(person => (
                <PersonCard key={person.id} person={person} state="incoming" onChanged={load} />
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="friends-list">
          <SectionTitle id="friends-list" count={lists?.friends.length}>
            Your friends
          </SectionTitle>
          {!lists ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : lists.friends.length === 0 ? (
            <p className="text-sm text-gray-400 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
              No friends yet. Add people below: you will see what they watch, rate and recommend.
            </p>
          ) : (
            <ul className={GRID}>
              {lists.friends.map(person => (
                <PersonCard key={person.id} person={person} state="friends" onChanged={load} />
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="friends-find">
          <SectionTitle id="friends-find">Add friends</SectionTitle>
          <label htmlFor="people-search" className="sr-only">
            Search by name or username
          </label>
          <span className="relative block max-w-xl">
            <BrowseIcon
              width={18}
              height={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
            />
            <input
              id="people-search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name or username"
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-gray-900 border border-gray-700 text-sm focus:outline-none focus:border-gray-400"
            />
          </span>
          {strangers.length === 0 ? (
            <p className="text-sm text-gray-400 mt-4">
              {query ? 'Nobody matches that.' : people.length > 0 ? 'You are friends with everyone here.' : 'Nobody else has joined yet.'}
            </p>
          ) : (
            <ul className={`${GRID} mt-4`}>
              {strangers.map(person => (
                <PersonCard key={person.id} person={person} state={stateOf(person)} onChanged={load} />
              ))}
            </ul>
          )}
        </section>

        {profile && <ProfileActivity data={profile} ratingLimit={5} commentLimit={3} mine />}
      </div>
    </AppShell>
  );
}
