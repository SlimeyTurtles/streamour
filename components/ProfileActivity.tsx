import Link from 'next/link';

interface Target {
  targetKey: string;
  type: 'show' | 'season' | 'episode';
  label: string;
  showId: string;
}

export interface ProfileActivityData {
  ratings: { target: Target; score: number }[];
  comments: { id: string; target: Target; body: string; createdAt: string }[];
}

const TYPE_LABEL = { show: 'Show', season: 'Season', episode: 'Episode' } as const;

/** What someone has rated and said: two columns on wide screens. */
export default function ProfileActivity({
  data,
  ratingLimit,
  commentLimit,
  mine = false,
}: {
  data: ProfileActivityData;
  ratingLimit?: number;
  commentLimit?: number;
  /** Wording for your own page. */
  mine?: boolean;
}) {
  const ratings = ratingLimit ? data.ratings.slice(0, ratingLimit) : data.ratings;
  const comments = commentLimit ? data.comments.slice(0, commentLimit) : data.comments;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="profile-ratings">
        <h2 id="profile-ratings" className="text-lg font-bold mb-3">
          {mine ? 'Your ratings' : 'Ratings'}
        </h2>
        {ratings.length === 0 ? (
          <p className="text-sm text-gray-400 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
            {mine ? 'Nothing rated yet. Rate a show from its page.' : 'Nothing rated yet.'}
          </p>
        ) : (
          <ul className="rounded-xl bg-gray-900 ring-1 ring-gray-800 divide-y divide-gray-800">
            {ratings.map(({ target, score }) => (
              <li key={target.targetKey}>
                <Link
                  href={`/show/${target.showId}`}
                  prefetch={false}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-800 first:rounded-t-xl last:rounded-b-xl"
                >
                  <span className="w-11 h-11 shrink-0 rounded-lg bg-gray-800 text-rec font-extrabold tabular-nums flex items-center justify-center">
                    {score}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate">{target.label}</span>
                    <span className="block text-xs text-gray-400">{TYPE_LABEL[target.type]} · {score}/10</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="profile-comments">
        <h2 id="profile-comments" className="text-lg font-bold mb-3">
          {mine ? 'Your comments' : 'Comments'}
        </h2>
        {comments.length === 0 ? (
          <p className="text-sm text-gray-400 rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">No comments yet.</p>
        ) : (
          <ul className="space-y-3">
            {comments.map(comment => (
              <li key={comment.id} className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-4">
                <p className="text-sm text-gray-100 whitespace-pre-wrap break-words leading-relaxed">{comment.body}</p>
                <Link
                  href={`/show/${comment.target.showId}`}
                  prefetch={false}
                  className="inline-block mt-2 text-xs text-gray-400 hover:text-red-300"
                >
                  on {comment.target.label} · {new Date(comment.createdAt).toLocaleDateString()}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
