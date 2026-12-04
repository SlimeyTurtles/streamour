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

/** The person writing, for the picture next to the comment box. */
export interface CommentViewer {
  displayName: string;
  avatarUrl: string | null;
}

export default function CommentThread({
  targetKey,
  onCountChange,
  viewer,
}: {
  targetKey: string;
  onCountChange?: (count: number) => void;
  viewer?: CommentViewer | null;
}) {
  const [comments, setComments] = useState<CommentView[] | null>(null);
  const [draft, setDraft] = useState('');
  const [writing, setWriting] = useState(false);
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
      setWriting(false);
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

  const count = comments?.length ?? 0;

  return (
    <div>
      <h3 className="text-base font-bold mb-4">
        {comments ? `${count} comment${count === 1 ? '' : 's'}` : 'Comments'}
      </h3>

      <form onSubmit={post} className="flex gap-3">
        {viewer && <Avatar name={viewer.displayName} url={viewer.avatarUrl} size={36} />}
        <div className="min-w-0 flex-1">
          <textarea
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onFocus={() => setWriting(true)}
            maxLength={COMMENT_MAX_LENGTH}
            rows={writing || draft ? 3 : 1}
            placeholder="Add a comment…"
            aria-label="Add a comment"
            className="block w-full bg-transparent border-b border-gray-700 focus:border-gray-300 px-0.5 py-2 text-sm resize-none focus:outline-none placeholder:text-gray-500"
          />
          {(writing || draft) && (
            <div className="flex items-center justify-end gap-2 mt-2">
              <span className="text-xs text-gray-500 mr-auto">
                {draft.length > COMMENT_MAX_LENGTH - 100 ? `${COMMENT_MAX_LENGTH - draft.length} characters left` : ''}
              </span>
              <Button
                type="button"
                small
                variant="ghost"
                onClick={() => {
                  setDraft('');
                  setWriting(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" small disabled={busy || !draft.trim()}>
                Comment
              </Button>
            </div>
          )}
        </div>
      </form>

      {error && (
        <div className="mt-3">
          <Notice kind="error">{error}</Notice>
        </div>
      )}

      {!comments ? (
        <p className="text-sm text-gray-400 mt-5">Loading comments…</p>
      ) : comments.length === 0 ? (
        <p className="text-sm text-gray-500 mt-5">No comments yet. Be the first to say what you thought.</p>
      ) : (
        <ul className="space-y-5 mt-6">
          {comments.map(comment => (
            <li key={comment.id} className="flex gap-3">
              <Avatar name={comment.user.displayName} url={comment.user.avatarUrl} size={36} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  {comment.user.username ? (
                    <Link href={`/u/${comment.user.username}`} prefetch={false} className="font-semibold hover:text-red-300">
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
                      className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-gray-400"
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
                    <p className="text-sm text-gray-100 whitespace-pre-wrap break-words mt-1 leading-relaxed">{comment.body}</p>
                    {(comment.canEdit || comment.canDelete) && (
                      <div className="flex gap-4 mt-1.5 text-xs font-medium text-gray-400">
                        {comment.canEdit && (
                          <button className="hover:text-white" onClick={() => setEditing({ id: comment.id, body: comment.body })}>
                            Edit
                          </button>
                        )}
                        {comment.canDelete && (
                          <button className="hover:text-red-300" onClick={() => remove(comment)}>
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
    </div>
  );
}
