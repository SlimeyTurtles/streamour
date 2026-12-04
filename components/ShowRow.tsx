import Link from 'next/link';
import { ChevronRightIcon } from './icons';

/** A titled, sideways-scrolling row. */
export default function ShowRow({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-9">
      <div className="flex items-baseline justify-between mb-3">
        <h2 className="text-xl font-bold">{title}</h2>
        {href && (
          <Link href={href} className="text-sm text-gray-400 hover:text-white inline-flex items-center gap-0.5">
            See all <ChevronRightIcon width={14} height={14} />
          </Link>
        )}
      </div>
      <div className="row-scroll -mx-4 px-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">{children}</div>
    </section>
  );
}
