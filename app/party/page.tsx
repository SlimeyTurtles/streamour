'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { Card, Notice } from '@/components/ui';
import { api, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { useMe } from '@/lib/use-me';

interface PartyRow {
  id: string;
  showName: string;
  seasonName: string;
  episodeName: string;
  hostName: string;
  isHost: boolean;
  online: number;
}

export default function PartiesPage() {
  const { me } = useMe();
  const [parties, setParties] = useState<PartyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await api<{ parties: PartyRow[] }>('/api/party');
      setParties(data.parties);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useLoad(load);

  return (
    <PageShell title="Watch parties" me={me}>
      <div className="space-y-6">
        {error && <Notice kind="error">{error}</Notice>}
        <Card title="Your rooms">
          {!parties ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : parties.length === 0 ? (
            <p className="text-sm text-gray-500">You are not in any watch party right now.</p>
          ) : (
            <ul className="divide-y divide-gray-800">
              {parties.map(party => (
                <li key={party.id}>
                  <Link href={`/party/${party.id}`} className="py-3 flex items-center justify-between gap-4 hover:opacity-80">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium truncate">
                        {party.showName} · {party.seasonName} · {party.episodeName}
                      </span>
                      <span className="block text-xs text-gray-500">
                        {party.isHost ? 'You are the host' : `Hosted by ${party.hostName}`} · {party.online} here now
                      </span>
                    </span>
                    <span className="text-sm text-red-400 shrink-0">Open →</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Start one">
          <p className="text-sm text-gray-400">
            Open any episode and press <span className="text-gray-200 font-medium">Watch together</span>, or use the{' '}
            <span className="text-gray-200 font-medium">Party</span> button on an episode in a show&apos;s page. You get a link
            to share: friends with an account just open it, and anyone else can join as a guest with the room&apos;s 4-digit code.
          </p>
          <p className="mt-4">
            <Link href="/" className="text-red-400 hover:text-red-300 underline text-sm">
              Browse shows
            </Link>
          </p>
        </Card>
      </div>
    </PageShell>
  );
}
