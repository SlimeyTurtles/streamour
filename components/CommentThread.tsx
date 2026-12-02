'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Avatar from './Avatar';
import { Button, Notice } from './ui';
import { api, errorMessage } from '@/lib/api-client';
import { useLoad } from '@/lib/use-load';
import { COMMENT_MAX_LENGTH } from '@/lib/targets';
import type { CommentView } from '@/lib/social';

function timeAgo(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 86400 * 30) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export default function CommentThread({
  targetKey,
  onCountChange,
}: {
  targetKey: string;
  onCountChange?: (count: number) => void;
}) {
  const [comments, setComments] = useState<CommentView[] | null>(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Latest callback in a ref, so a parent re-render doesn't refetch the thread.
  const onCountChangeRef = useRef(onCountChange);
  useEffect(() => {
    onCountChangeRef.current = onCountChange;
  });

  const apply = useCallback((list: CommentView[]) => {
    setComments(list);
    onCountChangeRef.current?.(list.length);
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await api<{ comments: CommentView[] }>(`/api/comments?target=${encodeURIComponent(targetKey)}`);
      apply(data.comments);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [targetKey, apply]);
  useLoad(load);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const post = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const data = await api<{ comments: CommentView[] }>('/api/comments', {
        method: 'POST',
        body: { targetKey, body: draft },
      });
      setDraft('');
      apply(data.comments);
    });
  };

  const saveEdit = () =>
    run(async () => {
      if (!editing) return;
      await api(`/api/comments/${editing.id}`, { method: 'PATCH', body: { body: editing.body } });
      setEditing(null);
      await load();
    });

  const remove = (comment: CommentView) => {
    if (!window.confirm('Delete this comment?')) return;
    run(async () => {
      await api(`/api/comments/${comment.id}`, { method: 'DELETE' });
      await load();
    });
  };

  return (
    <div>
      {error && (
        <div className="mb-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!comments ? (
        <p className="text-sm text-gray-400">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-gray-500">No comments yet. Say what you thought.</p>
      ) : (
        <ul className="space-y-4">
          {comments.map(comment => (
            <li key={comment.id} className="flex gap-3">
              <Avatar name={comment.user.displayName} url={comment.user.avatarUrl} size={32} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  {comment.user.username ? (
                    <Link href={`/u/${comment.user.username}`} className="font-semibold hover:text-red-400">
                      {comment.user.displayName}
                    </Link>
                  ) : (
                    <span className="font-semibold">{comment.user.displayName}</span>
                  )}
                  <span className="text-xs text-gray-500">
                    {timeAgo(comment.createdAt)}
                    {comment.edited ? ' · edited' : ''}
                  </span>
                </div>
                {editing?.id === comment.id ? (
                  <div className="mt-1 space-y-2">
                    <textarea
                      value={editing.body}
                      onChange={e => setEditing({ id: comment.id, body: e.target.value })}
                      maxLength={COMMENT_MAX_LENGTH}
                      rows={3}
                      aria-label="Edit your comment"
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500"
                    />
                    <div className="flex gap-2">
                      <Button small disabled={busy || !editing.body.trim()} onClick={saveEdit}>
                        Save
                      </Button>
                      <Button small variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-gray-200 whitespace-pre-wrap break-words mt-0.5">{comment.body}</p>
                    {(comment.canEdit || comment.canDelete) && (
                      <div className="flex gap-3 mt-1 text-xs text-gray-500">
                        {comment.canEdit && (
                          <button className="hover:text-gray-300" onClick={() => setEditing({ id: comment.id, body: comment.body })}>
                            Edit
                          </button>
                        )}
                        {comment.canDelete && (
                          <button className="hover:text-red-400" onClick={() => remove(comment)}>
                            Delete
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={post} className="mt-5">
        <textarea
          value={draft}
          onChange={e => setDraft(e.target.value)}
          maxLength={COMMENT_MAX_LENGTH}
          rows={3}
          placeholder="Add a comment"
          aria-label="Add a comment"
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-red-500"
        />
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-gray-500">
            {draft.length > COMMENT_MAX_LENGTH - 100 ? `${COMMENT_MAX_LENGTH - draft.length} characters left` : ''}
          </span>
          <Button type="submit" small disabled={busy || !draft.trim()}>
            Post
          </Button>
        </div>
      </form>
    </div>
  );
}
