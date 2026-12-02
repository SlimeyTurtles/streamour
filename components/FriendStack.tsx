import type { FriendBadge } from '@/lib/activity';
import type { FriendStatus } from '@/lib/activity-rules';

// One look per status, told apart by colour and by a mark, never colour alone:
//   watching now  green ring + green dot
//   recommends    amber ring + star
//   watched       grey ring, dimmed picture
const RING: Record<FriendStatus, string> = {
  watching: 'ring-live',
  recommends: 'ring-rec',
  watched: 'ring-gray-600',
};

export function friendStatusText(badge: FriendBadge): string {
  switch (badge.status) {
    case 'watching':
      return `${badge.user.displayName} is watching now`;
    case 'recommends':
      return `${badge.user.displayName} recommends it`;
    case 'watched':
      return `${badge.user.displayName} watched it`;
  }
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function FriendFace({ badge, size = 22 }: { badge: FriendBadge; size?: number }) {
  const text = friendStatusText(badge);
  return (
    <span
      title={text}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ring-2 ${RING[badge.status]} bg-gray-700 text-gray-100 font-semibold`}
      style={{ width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.4)) }}
    >
      <span aria-hidden="true">{initials(badge.user.displayName)}</span>
      {badge.user.avatarUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- a tiny picture from our own API
        <img
          src={badge.user.avatarUrl}
          alt=""
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 w-full h-full rounded-full object-cover ${badge.status === 'watched' ? 'opacity-60' : ''}`}
        />
      )}
      {badge.status === 'watching' && (
        <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-live ring-2 ring-canvas" aria-hidden="true" />
      )}
      {badge.status === 'recommends' && (
        <span className="absolute -bottom-1 -right-1 text-[9px] leading-none text-rec" aria-hidden="true">
          ★
        </span>
      )}
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** Friends' pictures under a show: who is watching it, recommends it, or has watched it. */
export default function FriendStack({ friends, max = 4 }: { friends: FriendBadge[]; max?: number }) {
  if (friends.length === 0) return null;
  const shown = friends.slice(0, max);
  const more = friends.length - shown.length;
  return (
    <span className="flex items-center gap-1.5">
      {shown.map(badge => (
        <FriendFace key={badge.user.id} badge={badge} />
      ))}
      {more > 0 && <span className="text-[11px] text-gray-400">+{more}</span>}
    </span>
  );
}
