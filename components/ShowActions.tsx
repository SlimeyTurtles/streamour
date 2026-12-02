'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckIcon, PartyIcon, PlusIcon, ThumbUpIcon } from './icons';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors disabled:opacity-60 whitespace-nowrap';
const SIZES = { md: 'h-11 px-4 text-sm', sm: 'h-9 px-3 text-sm', icon: 'h-10 w-10' };
const TONES = {
  primary: 'bg-red-600 hover:bg-red-700 text-white',
  secondary: 'bg-gray-800 hover:bg-gray-700 text-gray-50',
  on: 'bg-gray-100 hover:bg-white text-gray-950',
  overlay: 'bg-canvas/80 hover:bg-canvas text-white',
};

/** Starts a watch party on an episode and goes to its room. */
export function StartPartyButton({
  episodeKey,
  label = 'Watch together',
  size = 'md',
  tone = 'secondary',
  className = '',
}: {
  episodeKey: string;
  /** Empty for an icon-only button. */
  label?: string;
  size?: keyof typeof SIZES;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<'idle' | 'starting' | 'failed'>('idle');

  const start = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (state === 'starting') return;
    setState('starting');
    try {
      const response = await fetch('/api/party', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeKey }),
      });
      const data = await response.json();
      if (response.ok && data.id) {
        router.push(`/party/${data.id}`);
        return;
      }
    } catch {
      // fall through
    }
    setState('failed');
  };

  return (
    <button
      type="button"
      onClick={start}
      disabled={state === 'starting'}
      title="Start a watch party on this episode"
      aria-label={label ? undefined : 'Start a watch party on this episode'}
      className={`${BASE} ${SIZES[size]} ${TONES[tone]} ${className}`}
    >
      <PartyIcon />
      {label && (state === 'starting' ? 'Opening room…' : state === 'failed' ? 'Try again' : label)}
    </button>
  );
}

function ToggleButton({
  showName,
  initial,
  endpoint,
  field,
  onLabel,
  offLabel,
  onIcon,
  offIcon,
}: {
  showName: string;
  initial: boolean;
  endpoint: string;
  field: string;
  onLabel: string;
  offLabel: string;
  onIcon: React.ReactNode;
  offIcon: React.ReactNode;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    const next = !on;
    setOn(next); // show it at once; put it back if the save fails
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showName, [field]: next }),
      });
      if (!response.ok) throw new Error('failed');
      router.refresh();
    } catch {
      setOn(!next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={on}
      className={`${BASE} ${SIZES.md} ${on ? TONES.on : TONES.secondary}`}
    >
      {on ? onIcon : offIcon}
      {on ? onLabel : offLabel}
    </button>
  );
}

/** Save a show to My list, or take it off. */
export function ListButton({ showName, initial }: { showName: string; initial: boolean }) {
  return (
    <ToggleButton
      showName={showName}
      initial={initial}
      endpoint="/api/me/watchlist"
      field="saved"
      onLabel="In my list"
      offLabel="My list"
      onIcon={<CheckIcon />}
      offIcon={<PlusIcon />}
    />
  );
}

/** Recommend a show to your friends, or stop. */
export function RecommendButton({ showName, initial }: { showName: string; initial: boolean }) {
  return (
    <ToggleButton
      showName={showName}
      initial={initial}
      endpoint="/api/me/recommendations"
      field="recommended"
      onLabel="Recommended"
      offLabel="Recommend"
      onIcon={<CheckIcon />}
      offIcon={<ThumbUpIcon />}
    />
  );
}
