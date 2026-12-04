import Avatar from './Avatar';
import type { PublicUser } from '@/lib/profile';

export interface ProfileSummary {
  user: PublicUser;
  joinedAt: string;
  friendCount: number;
  ratingCount: number;
  commentCount: number;
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="px-4 sm:px-6 first:pl-0 text-center sm:text-left">
      <dd className="text-xl sm:text-2xl font-extrabold tabular-nums leading-tight">{value}</dd>
      <dt className="text-xs text-gray-400">{label}</dt>
    </div>
  );
}

/** The top of a profile: picture, name, numbers, and the buttons that go with it. */
export default function ProfileHeader({ profile, actions }: { profile: ProfileSummary; actions?: React.ReactNode }) {
  const { user } = profile;
  return (
    <section className="rounded-2xl bg-gray-900 ring-1 ring-gray-800 overflow-hidden">
      <div className="h-20 sm:h-24 bg-gray-800" aria-hidden="true" />
      <div className="px-5 sm:px-7 pb-5 sm:pb-6">
        <div className="flex flex-wrap items-end gap-x-5 gap-y-3 -mt-8 sm:-mt-10">
          <Avatar name={user.displayName} url={user.avatarUrl} size={96} className="ring-4 ring-gray-900" />
          <div className="min-w-0 flex-1 pb-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight truncate">{user.displayName}</h1>
            <p className="text-sm text-gray-400 truncate">
              {user.username ? `@${user.username} · ` : ''}joined{' '}
              {new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
            </p>
          </div>
          {actions && <div className="flex flex-wrap gap-2 pb-1">{actions}</div>}
        </div>
        <dl className="flex mt-5 pt-5 border-t border-gray-800 divide-x divide-gray-800">
          <Stat value={profile.friendCount} label={profile.friendCount === 1 ? 'Friend' : 'Friends'} />
          <Stat value={profile.ratingCount} label={profile.ratingCount === 1 ? 'Rating' : 'Ratings'} />
          <Stat value={profile.commentCount} label={profile.commentCount === 1 ? 'Comment' : 'Comments'} />
        </dl>
      </div>
    </section>
  );
}
