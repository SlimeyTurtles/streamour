import Link from 'next/link';
import FriendStack from './FriendStack';
import { imageSrcSet, imageUrl } from '@/lib/images';
import type { ShowCard } from '@/lib/catalog';

/** A poster with no image yet: the show's name on a tinted block. */
export function PosterFallback({ name }: { name: string }) {
  return (
    <span className="absolute inset-0 flex items-center justify-center p-3 text-center text-sm font-semibold text-gray-300 bg-gray-800">
      {name}
    </span>
  );
}

/**
 * A show in a row or grid: poster (fixed 2:3 box, so nothing jumps while
 * images load), name, rating, and the friends who are on it.
 */
export default function PosterCard({
  card,
  note,
  className = 'w-[132px] sm:w-44',
  eager = false,
}: {
  card: ShowCard;
  /** A line under the name instead of the season count. */
  note?: string;
  className?: string;
  /** Load the image at once (the first cards on screen). */
  eager?: boolean;
}) {
  return (
    <Link href={`/show/${card.id}`} prefetch={false} className={`group block ${className}`}>
      <span className="relative block aspect-[2/3] rounded-lg overflow-hidden bg-gray-800 ring-1 ring-gray-800 group-hover:ring-gray-500 transition-shadow">
        {/* The name sits behind the picture, so a poster that is missing or
            fails to load still says what it is. */}
        <PosterFallback name={card.name} />
        {card.poster && (
          // eslint-disable-next-line @next/next/no-img-element -- resized by our own /api/img
          <img
            src={imageUrl(card.poster, 320)}
            srcSet={imageSrcSet(card.poster, [160, 320, 480])}
            sizes="(min-width: 640px) 176px, 132px"
            alt=""
            width={320}
            height={480}
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        {card.inList && (
          <span className="absolute top-1.5 right-1.5 bg-canvas/90 text-gray-100 text-[10px] font-semibold px-1.5 py-0.5 rounded">
            My list
          </span>
        )}
      </span>
      <span className="block mt-2 text-sm font-semibold leading-snug line-clamp-2 group-hover:text-red-300">
        {card.name}
      </span>
      <span className="flex items-center gap-2 mt-0.5 text-xs text-gray-400">
        {card.rating && <span className="text-rec font-semibold">★ {card.rating.average.toFixed(1)}</span>}
        <span className="truncate">
          {note ?? `${card.seasonCount} season${card.seasonCount === 1 ? '' : 's'}`}
        </span>
      </span>
      {card.friends.length > 0 && (
        <span className="block mt-1.5">
          <FriendStack friends={card.friends} />
        </span>
      )}
    </Link>
  );
}
