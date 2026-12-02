'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import Avatar from '@/components/Avatar';
import FriendButton from '@/components/FriendButton';
import { Card, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { useMe } from '@/lib/use-me';
import type { FriendLists, FriendState } from '@/lib/friends';
import type { PublicUser } from '@/lib/profile';

function PersonRow({ person, state, onChanged }: { person: PublicUser; state: FriendState; onChanged: () => void }) {
  const name = (
    <span className="flex items-center gap-3 min-w-0">
      <Avatar name={person.displayName} url={person.avatarUrl} />
      <span className="min-w-0">
        <span className="block text-sm font-medium truncate">{person.displayName}</span>
        {person.username && <span className="block text-xs text-gray-500 truncate">@{person.username}</span>}
      </span>
    </span>
  );
  return (
    <li className="py-3 flex items-center justify-between gap-3">
      {person.username ? (
        <Link href={`/u/${person.username}`} className="min-w-0 hover:opacity-80">
          {name}
        </Link>
      ) : (
        name
      )}
      <FriendButton userId={person.id} name={person.displayName} state={state} onChanged={onChanged} />
    </li>
  );
}

export default function FriendsPage() {
  const { me } = useMe();
  const [lists, setLists] = useState<FriendLists | null>(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLists(await api<FriendLists>('/api/friends'));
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

  return (
    <PageShell title="Friends" me={me}>
      <div className="space-y-6">
        {error && <Notice kind="error">{error}</Notice>}

        {lists && lists.incoming.length > 0 && (
          <Card title={`Friend requests (${lists.incoming.length})`}>
            <ul className="divide-y divide-gray-800">
              {lists.incoming.map(person => (
                <PersonRow key={person.id} person={person} state="incoming" onChanged={load} />
              ))}
            </ul>
          </Card>
        )}

        <Card title="Your friends">
          {!lists ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : lists.friends.length === 0 ? (
            <p className="text-sm text-gray-500">
              No friends yet. Add people below to see their ratings next to yours.
            </p>
          ) : (
            <ul className="divide-y divide-gray-800">
              {lists.friends.map(person => (
                <PersonRow key={person.id} person={person} state="friends" onChanged={load} />
              ))}
            </ul>
          )}
        </Card>

        {lists && lists.outgoing.length > 0 && (
          <Card title="Requests you sent">
            <ul className="divide-y divide-gray-800">
              {lists.outgoing.map(person => (
                <PersonRow key={person.id} person={person} state="requested" onChanged={load} />
              ))}
            </ul>
          </Card>
        )}

        <Card title="Find people">
          <label htmlFor="people-search" className="sr-only">
            Search by name or username
          </label>
          <input
            id="people-search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by name or username"
            className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg focus:outline-none focus:border-red-500"
          />
          {people.length === 0 ? (
            <p className="text-sm text-gray-500 mt-4">
              {query ? 'Nobody matches that.' : 'Nobody else has joined yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-gray-800 mt-2">
              {people.map(person => (
                <PersonRow key={person.id} person={person} state={stateOf(person)} onChanged={load} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageShell>
  );
}
