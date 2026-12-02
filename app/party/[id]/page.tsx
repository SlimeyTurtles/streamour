'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import PartyPlayer from '@/components/PartyPlayer';
import TrackMenu from '@/components/TrackMenu';
import { Button, Field, Notice } from '@/components/ui';
import { api, ApiError, errorMessage } from '@/lib/api-client';
import { canManage, CHAT_MAX_LENGTH, GUEST_NAME_MAX, type PlaybackAction } from '@/lib/party-rules';
import { SUBTITLES_OFF, validAudio, validSubtitle } from '@/lib/tracks';
import { useEpisodeTracks } from '@/lib/use-episode-tracks';
import type { PartyMemberView, PartyMessageView, PartySnapshot } from '@/lib/party';

type RoomResponse =
  | { status: 'member'; memberId: string; snapshot: PartySnapshot; messages: PartyMessageView[] }
  | { status: 'outside' | 'removed'; signedIn: boolean; showName: string };

type Phase =
  | { name: 'loading' }
  | { name: 'guest-join'; showName: string }
  | { name: 'room'; memberId: string; snapshot: PartySnapshot; messages: PartyMessageView[] }
  | { name: 'ended' }
  | { name: 'removed' }
  | { name: 'error'; message: string };

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 to-black text-white flex items-center justify-center py-10">
      <div className="w-full max-w-md px-8">
        <div className="text-center mb-8">
          <Link href="/" className="text-4xl font-bold text-red-500">
            Streamour
          </Link>
          <p className="text-gray-400 mt-2">Watch party</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function GuestJoin({ partyId, showName, onJoined }: { partyId: string; showName: string; onJoined: () => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await api(`/api/party/${partyId}/join`, { method: 'POST', body: { name, code }, authRedirect: false });
      onJoined();
    } catch (error) {
      if (error instanceof ApiError && error.field) {
        setErrors({ [error.field]: error.message });
      } else {
        setFormError(errorMessage(error));
      }
      setBusy(false);
    }
  };

  return (
    <Frame>
      <p className="text-center text-gray-300 mb-6">
        You are invited to watch <span className="font-semibold text-white">{showName}</span> together.
      </p>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <Field
          id="guest-name"
          label="Your name"
          value={name}
          onChange={e => setName(e.target.value)}
          maxLength={GUEST_NAME_MAX}
          autoComplete="nickname"
          error={errors.name}
          hint="Shown to the others in the room."
          required
        />
        <Field
          id="room-code"
          label="Room code"
          value={code}
          onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{4}"
          error={errors.code}
          hint="The 4 digits the person who invited you gave you."
          required
        />
        {formError && <Notice kind="error">{formError}</Notice>}
        <Button type="submit" disabled={busy || code.length !== 4 || !name.trim()} className="w-full py-3">
          {busy ? 'Joining…' : 'Join as a guest'}
        </Button>
      </form>
      <p className="text-center text-sm text-gray-400 mt-6">
        Have an account?{' '}
        <Link href={`/login?next=${encodeURIComponent(`/party/${partyId}`)}`} className="text-red-400 hover:text-red-300 underline">
          Sign in
        </Link>{' '}
        and you won&apos;t need the code.
      </p>
    </Frame>
  );
}

function InvitePanel({ snapshot }: { snapshot: PartySnapshot }) {
  const [copied, setCopied] = useState<'link' | null>(null);
  const link = typeof window === 'undefined' ? '' : `${window.location.origin}/party/${snapshot.id}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied('link');
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // the field is selectable as a fallback
    }
  };
  return (
    <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-3">Invite people</h2>
      <div className="flex gap-2">
        <input
          readOnly
          value={link}
          aria-label="Room link"
          onFocus={e => e.target.select()}
          className="flex-1 min-w-0 bg-black/50 border border-gray-700 rounded-lg px-3 py-2 text-xs font-mono"
        />
        <Button variant="secondary" small onClick={copy}>
          {copied ? 'Copied' : 'Copy link'}
        </Button>
      </div>
      <div className="flex items-center gap-3 mt-3">
        <span className="text-sm text-gray-400">Room code</span>
        <span className="font-mono text-2xl font-bold tracking-[0.3em] text-white" aria-label={`Room code ${snapshot.code.split('').join(' ')}`}>
          {snapshot.code}
        </span>
      </div>
      <p className="text-xs text-gray-500 mt-2">
        People with an account only need the link. Anyone else joins as a guest with the link and this code.
      </p>
    </div>
  );
}

function PeopleList({
  snapshot,
  me,
  onChange,
}: {
  snapshot: PartySnapshot;
  me: PartyMemberView;
  onChange: (run: () => Promise<unknown>) => void;
}) {
  const manage = canManage(me.role);
  const base = `/api/party/${snapshot.id}/members`;
  return (
    <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 mb-3">
        In the room ({snapshot.members.filter(m => m.online).length} here now)
      </h2>
      <ul className="space-y-2.5">
        {snapshot.members.map(member => (
          <li key={member.id} className="flex items-center justify-between gap-2">
            <div className={`flex items-center gap-2.5 min-w-0 ${member.online ? '' : 'opacity-50'}`}>
              <Avatar name={member.name} url={member.avatarUrl} size={28} />
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">
                  {member.name}
                  {member.id === me.id && <span className="text-gray-500 font-normal"> (you)</span>}
                </div>
                <div className="text-xs text-gray-500">
                  {member.role === 'HOST' ? 'Host' : member.role === 'ADMIN' ? 'Room admin' : member.isGuest ? 'Guest' : 'Member'}
                  {member.online ? '' : ' · away'}
                </div>
              </div>
            </div>
            {manage && member.role !== 'HOST' && member.id !== me.id && (
              <div className="flex gap-1 shrink-0">
                <Button
                  variant="ghost"
                  small
                  onClick={() =>
                    onChange(() =>
                      api(`${base}/${member.id}`, {
                        method: 'PATCH',
                        body: { role: member.role === 'ADMIN' ? 'MEMBER' : 'ADMIN' },
                        authRedirect: false,
                      })
                    )
                  }
                >
                  {member.role === 'ADMIN' ? 'Remove admin' : 'Make admin'}
                </Button>
                <Button
                  variant="ghost"
                  small
                  aria-label={`Remove ${member.name} from the room`}
                  onClick={() => {
                    if (window.confirm(`Remove ${member.name} from the room? They won't be able to come back.`)) {
                      onChange(() => api(`${base}/${member.id}`, { method: 'DELETE', authRedirect: false }));
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chat({ partyId, messages, myId }: { partyId: string; messages: PartyMessageView[]; myId: string }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    const el = list.current;
    if (el && stickToBottom.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    setError(null);
    stickToBottom.current = true;
    try {
      await api(`/api/party/${partyId}/chat`, { method: 'POST', body: { body }, authRedirect: false });
    } catch (err) {
      setDraft(body);
      setError(errorMessage(err));
    }
  };

  return (
    <div className="bg-gray-900/70 border border-gray-800 rounded-xl flex flex-col h-[28rem] lg:h-auto lg:flex-1 lg:min-h-64">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-400 px-4 pt-4 pb-2">Chat</h2>
      <div
        ref={list}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        onScroll={e => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 overflow-y-auto px-4 space-y-2.5 min-h-0"
      >
        {messages.length === 0 && <p className="text-sm text-gray-500">Nobody has said anything yet.</p>}
        {messages.map(message =>
          message.memberId === null && message.name === null ? (
            <p key={message.id} className="text-xs text-gray-500 text-center">
              {message.body}
            </p>
          ) : (
            <div key={message.id} className="flex gap-2">
              <Avatar name={message.name ?? 'Guest'} url={message.avatarUrl} size={24} className="mt-0.5" />
              <p className="text-sm min-w-0 break-words">
                <span className={`font-semibold ${message.memberId === myId ? 'text-red-300' : 'text-gray-100'}`}>
                  {message.name ?? 'Someone who left'}
                </span>
                {message.isGuest && <span className="text-xs text-gray-500"> guest</span>}
                <span className="text-gray-300"> {message.body}</span>
              </p>
            </div>
          )
        )}
      </div>
      {error && <p className="text-xs text-red-400 px-4 pt-2" role="alert">{error}</p>}
      <form onSubmit={send} className="p-3 flex gap-2 border-t border-gray-800 mt-2">
        <input
          value={draft}
          onChange={e => setDraft(e.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          placeholder="Say something"
          aria-label="Chat message"
          className="flex-1 min-w-0 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500"
        />
        <Button type="submit" small disabled={!draft.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
}

interface EpisodeList {
  seasons: { name: string; episodes: { episodeKey: string; name: string }[] }[];
}

function Room({
  initial,
  onGone,
}: {
  initial: { memberId: string; snapshot: PartySnapshot; messages: PartyMessageView[] };
  onGone: (why: 'ended' | 'removed') => void;
}) {
  const { memberId } = initial;
  const [snapshot, setSnapshot] = useState(initial.snapshot);
  const [messages, setMessages] = useState(initial.messages);
  const [actionError, setActionError] = useState<string | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeList | null>(null);
  // This viewer's own choice of audio and subtitles (null = the default).
  const [myAudio, setMyAudio] = useState<number | null>(null);
  const [mySubtitle, setMySubtitle] = useState<string | null>(null);

  const partyId = snapshot.id;
  const clockOffset = useRef(initial.snapshot.serverNow - Date.now());
  const lastEventAt = useRef(Date.now());
  const lastMessageId = useRef<string | null>(initial.messages.at(-1)?.id ?? null);

  const serverNow = useCallback(() => Date.now() + clockOffset.current, []);

  const applySnapshot = useCallback((next: PartySnapshot) => {
    clockOffset.current = next.serverNow - Date.now();
    lastEventAt.current = Date.now();
    setSnapshot(next);
  }, []);

  const addMessages = useCallback((incoming: PartyMessageView[]) => {
    if (incoming.length === 0) return;
    setMessages(current => {
      const known = new Set(current.map(m => m.id));
      const fresh = incoming.filter(m => !known.has(m.id));
      if (fresh.length === 0) return current;
      lastMessageId.current = fresh[fresh.length - 1].id;
      return [...current, ...fresh].slice(-300);
    });
  }, []);

  // Live updates. The stream is the normal path; if it goes quiet (a proxy
  // that buffers, a dropped connection) the room is polled until it is back.
  useEffect(() => {
    const events = new EventSource(`/api/party/${partyId}/events`);
    events.addEventListener('state', event => applySnapshot(JSON.parse((event as MessageEvent).data)));
    events.addEventListener('chat', event => {
      lastEventAt.current = Date.now();
      addMessages([JSON.parse((event as MessageEvent).data)]);
    });
    events.addEventListener('ping', event => {
      lastEventAt.current = Date.now();
      clockOffset.current = JSON.parse((event as MessageEvent).data).serverNow - Date.now();
    });
    events.addEventListener('removed', () => onGone('removed'));
    events.addEventListener('closed', () => onGone('ended'));

    const poll = setInterval(async () => {
      if (Date.now() - lastEventAt.current < 25_000) return;
      try {
        const after = lastMessageId.current ? `&after=${encodeURIComponent(lastMessageId.current)}` : '';
        const data = await api<RoomResponse>(`/api/party/${partyId}?poll=1${after}`, { authRedirect: false });
        if (data.status !== 'member') {
          onGone('removed');
          return;
        }
        // Keep polling briskly while the stream is down.
        clockOffset.current = data.snapshot.serverNow - Date.now();
        setSnapshot(data.snapshot);
        addMessages(data.messages);
        lastEventAt.current = Date.now() - 22_000;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) onGone('ended');
      }
    }, 3000);

    return () => {
      events.close();
      clearInterval(poll);
    };
  }, [partyId, applySnapshot, addMessages, onGone]);

  const me = snapshot.members.find(member => member.id === memberId);
  const manage = me ? canManage(me.role) : false;

  // A stable object while the clock itself hasn't changed, so the player only
  // reacts to real play/pause/seek news.
  const { paused, positionS, at } = snapshot.playback;
  const playback = useMemo(() => ({ paused, positionS, at }), [paused, positionS, at]);

  const { tracks, loaded: tracksLoaded } = useEpisodeTracks(snapshot.videoPath || null);
  const { lockTracks } = snapshot.settings;
  const audio = validAudio(tracks.audio, lockTracks ? snapshot.settings.audioTrack : myAudio);
  const subtitle = validSubtitle(tracks.subtitles, lockTracks ? snapshot.settings.subtitleTrack : mySubtitle);
  const subtitleUrl =
    tracksLoaded && subtitle !== SUBTITLES_OFF ? tracks.subtitles.find(t => t.id === subtitle)?.url ?? null : null;

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  }, []);

  const patchRoom = (body: Record<string, unknown>) =>
    run(() => api(`/api/party/${partyId}`, { method: 'PATCH', body, authRedirect: false }));

  const onAction = useCallback(
    (action: PlaybackAction, position: number) => {
      run(() =>
        api(`/api/party/${partyId}/playback`, {
          method: 'POST',
          body: { action, positionS: position, episodeKey: snapshot.episodeKey },
          authRedirect: false,
        })
      );
    },
    [partyId, snapshot.episodeKey, run]
  );

  const onEnded = useCallback(() => {
    run(() =>
      api(`/api/party/${partyId}/playback`, {
        method: 'POST',
        body: { action: 'ended', episodeKey: snapshot.episodeKey },
        authRedirect: false,
      })
    );
  }, [partyId, snapshot.episodeKey, run]);

  // The episode picker's list (host and admins only), once.
  useEffect(() => {
    if (!manage || episodes) return;
    let cancelled = false;
    api<EpisodeList>(`/api/party/${partyId}/episode`, { authRedirect: false })
      .then(data => {
        if (!cancelled) setEpisodes(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [manage, episodes, partyId]);

  const leave = async () => {
    const host = me?.role === 'HOST';
    if (!window.confirm(host ? 'End the watch party for everyone?' : 'Leave the watch party?')) return;
    try {
      await api(`/api/party/${partyId}`, { method: 'DELETE', authRedirect: false });
    } finally {
      window.location.href = me?.isGuest ? `/party/${partyId}` : '/';
    }
  };

  if (!me) {
    // The snapshot no longer lists us: we were removed while disconnected.
    return null;
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <header className="px-4 sm:px-6 py-3 border-b border-gray-800 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            {me.isGuest ? (
              <span className="text-xl font-bold text-red-500 shrink-0">Streamour</span>
            ) : (
              <Link href="/" className="text-xl font-bold text-red-500 shrink-0">
                Streamour
              </Link>
            )}
            <span className="text-xs uppercase tracking-wide bg-red-600/20 text-red-300 border border-red-800/60 rounded-full px-2 py-0.5 shrink-0">
              Watch party
            </span>
          </div>
          <h1 className="text-sm sm:text-base text-gray-200 truncate mt-1">
            {snapshot.showName} · {snapshot.seasonName} · {snapshot.episodeName}
          </h1>
        </div>
        <Button variant={me.role === 'HOST' ? 'danger' : 'secondary'} small onClick={leave}>
          {me.role === 'HOST' ? 'End party' : 'Leave'}
        </Button>
      </header>

      <main className="p-4 sm:p-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] max-w-[110rem] mx-auto">
        <div className="space-y-3 min-w-0">
          <PartyPlayer
            key={snapshot.episodeKey}
            videoPath={snapshot.videoPath}
            episodeKey={snapshot.episodeKey}
            playback={playback}
            serverNow={serverNow}
            audioTrack={audio}
            subtitleUrl={subtitleUrl}
            saveToAccount={!me.isGuest}
            onAction={onAction}
            onEnded={onEnded}
          />

          <p className="text-sm text-gray-400 min-h-5" aria-live="polite">
            {snapshot.lastAction?.text ?? (paused ? 'Paused. Press play to start for everyone.' : 'Playing for everyone.')}
          </p>

          {actionError && <Notice kind="error">{actionError}</Notice>}

          <div className="bg-gray-900/70 border border-gray-800 rounded-xl p-4 space-y-3">
            <TrackMenu
              idPrefix="party"
              tracks={tracks}
              audio={audio}
              subtitle={subtitle}
              disabled={lockTracks && !manage}
              onAudio={id => (lockTracks ? patchRoom({ audioTrack: id }) : setMyAudio(id))}
              onSubtitle={id => (lockTracks ? patchRoom({ subtitleTrack: id }) : setMySubtitle(id))}
            />
            {tracksLoaded && tracks.audio.length < 2 && tracks.subtitles.length === 0 && (
              <p className="text-sm text-gray-500">This episode has one audio track and no subtitles.</p>
            )}
            {lockTracks && !manage && (
              <p className="text-xs text-gray-500">The host chose the audio and subtitles for everyone.</p>
            )}

            {manage && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-3 border-t border-gray-800">
                <label className="flex items-center gap-2 text-sm text-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={lockTracks}
                    onChange={e =>
                      patchRoom(
                        e.target.checked
                          ? { lockTracks: true, audioTrack: audio, subtitleTrack: subtitle }
                          : { lockTracks: false }
                      )
                    }
                    className="w-4 h-4 accent-red-600"
                  />
                  Same audio and subtitles for everyone
                </label>
                {episodes && (
                  <label htmlFor="party-episode" className="flex items-center gap-2 text-sm text-gray-400">
                    Episode
                    <select
                      id="party-episode"
                      value={snapshot.episodeKey}
                      onChange={e =>
                        run(() =>
                          api(`/api/party/${partyId}/episode`, {
                            method: 'POST',
                            body: { episodeKey: e.target.value },
                            authRedirect: false,
                          })
                        )
                      }
                      className="bg-gray-800 border border-gray-700 rounded-lg px-2.5 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-red-500 max-w-64"
                    >
                      {episodes.seasons.map(season => (
                        <optgroup key={season.name} label={season.name}>
                          {season.episodes.map(episode => (
                            <option key={episode.episodeKey} value={episode.episodeKey}>
                              {episode.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4 min-w-0 lg:max-h-[calc(100vh-7rem)]">
          <InvitePanel snapshot={snapshot} />
          <PeopleList snapshot={snapshot} me={me} onChange={run} />
          <Chat partyId={partyId} messages={messages} myId={memberId} />
        </aside>
      </main>
    </div>
  );
}

export default function PartyPage() {
  const { id } = useParams<{ id: string }>();
  const [phase, setPhase] = useState<Phase>({ name: 'loading' });

  const enter = useCallback(async () => {
    try {
      let data = await api<RoomResponse>(`/api/party/${id}`, { authRedirect: false });
      if (data.status === 'outside' && data.signedIn) {
        // An account only needs the link.
        await api(`/api/party/${id}/join`, { method: 'POST', body: {}, authRedirect: false });
        data = await api<RoomResponse>(`/api/party/${id}`, { authRedirect: false });
      }
      if (data.status === 'member') {
        setPhase({ name: 'room', memberId: data.memberId, snapshot: data.snapshot, messages: data.messages });
      } else if (data.status === 'removed') {
        setPhase({ name: 'removed' });
      } else {
        setPhase({ name: 'guest-join', showName: data.showName });
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setPhase({ name: 'ended' });
      } else if (error instanceof ApiError && error.status === 403) {
        setPhase({ name: 'removed' });
      } else {
        setPhase({ name: 'error', message: errorMessage(error) });
      }
    }
  }, [id]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) enter();
    });
    return () => {
      active = false;
    };
  }, [enter]);

  const onGone = useCallback(
    (why: 'ended' | 'removed') => setPhase(why === 'ended' ? { name: 'ended' } : { name: 'removed' }),
    []
  );

  switch (phase.name) {
    case 'loading':
      return (
        <Frame>
          <p className="text-center text-gray-400">Opening the room…</p>
        </Frame>
      );
    case 'guest-join':
      return <GuestJoin partyId={id} showName={phase.showName} onJoined={enter} />;
    case 'room':
      return <Room initial={phase} onGone={onGone} />;
    case 'ended':
      return (
        <Frame>
          <Notice kind="info">This watch party has ended, or the link is wrong.</Notice>
          <p className="text-center mt-6">
            <Link href="/" className="text-red-400 hover:text-red-300 underline">
              Back to Streamour
            </Link>
          </p>
        </Frame>
      );
    case 'removed':
      return (
        <Frame>
          <Notice kind="error">You were removed from this watch party.</Notice>
        </Frame>
      );
    case 'error':
      return (
        <Frame>
          <Notice kind="error">{phase.message}</Notice>
          <div className="text-center mt-6">
            <Button variant="secondary" onClick={() => { setPhase({ name: 'loading' }); enter(); }}>
              Try again
            </Button>
          </div>
        </Frame>
      );
  }
}
