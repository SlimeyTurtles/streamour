import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PosterCard from '@/components/PosterCard';
import { BrowseIcon } from '@/components/icons';
import { buildCatalog, type ShowCard } from '@/lib/catalog';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Browse - Streamour' };

const SORTS = {
  az: { label: 'A to Z', compare: (a: ShowCard, b: ShowCard) => a.name.localeCompare(b.name) },
  popular: { label: 'Popular', compare: (a: ShowCard, b: ShowCard) => b.viewers - a.viewers || a.name.localeCompare(b.name) },
  rated: {
    label: 'Top rated',
    compare: (a: ShowCard, b: ShowCard) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || a.name.localeCompare(b.name),
  },
  new: { label: 'Newest', compare: (a: ShowCard, b: ShowCard) => b.addedAt - a.addedAt },
} as const;
type SortKey = keyof typeof SORTS;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

const CHIP = 'px-3 h-9 inline-flex items-center rounded-full text-sm font-medium whitespace-nowrap transition-colors';
const chipClass = (active: boolean) =>
  `${CHIP} ${active ? 'bg-gray-100 text-gray-950' : 'bg-gray-900 text-gray-300 hover:bg-gray-800 ring-1 ring-gray-800'}`;

// Browse works with plain links and a plain form, so it needs no script.
export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { user, menu } = await requireViewer();
  const params = await searchParams;
  const query = first(params.q).trim().slice(0, 80);
  const category = first(params.category);
  const sort: SortKey = first(params.sort) in SORTS ? (first(params.sort) as SortKey) : 'az';

  const { cards } = await buildCatalog(user.id);
  const categories = [...new Set(cards.flatMap(card => card.categories))].sort((a, b) => a.localeCompare(b));

  const needle = query.toLowerCase();
  const results = cards
    .filter(card => !needle || card.name.toLowerCase().includes(needle))
    .filter(card => !category || card.categories.includes(category))
    .sort(SORTS[sort].compare);

  const link = (changes: { category?: string; sort?: SortKey }) => {
    const next = new URLSearchParams();
    if (query) next.set('q', query);
    const nextCategory = changes.category ?? category;
    if (nextCategory) next.set('category', nextCategory);
    const nextSort = changes.sort ?? sort;
    if (nextSort !== 'az') next.set('sort', nextSort);
    const text = next.toString();
    return text ? `/browse?${text}` : '/browse';
  };

  return (
    <AppShell me={menu}>
      <h1 className="text-2xl sm:text-3xl font-extrabold">Browse</h1>

      <form action="/browse" method="get" role="search" className="mt-4 flex gap-2 max-w-xl">
        {category && <input type="hidden" name="category" value={category} />}
        {sort !== 'az' && <input type="hidden" name="sort" value={sort} />}
        <label htmlFor="browse-q" className="sr-only">
          Search shows
        </label>
        <input
          id="browse-q"
          name="q"
          type="search"
          defaultValue={query}
          placeholder="Search shows"
          className="flex-1 min-w-0 h-11 px-4 rounded-lg bg-gray-900 border border-gray-700 focus:outline-none focus:border-red-500"
        />
        <button
          type="submit"
          className="h-11 px-4 rounded-lg bg-gray-800 hover:bg-gray-700 font-semibold text-sm inline-flex items-center gap-2"
        >
          <BrowseIcon /> Search
        </button>
      </form>

      {categories.length > 0 && (
        <nav aria-label="Categories" className="row-scroll mt-4 -mx-4 px-4 sm:mx-0 sm:px-0">
          <Link href={link({ category: '' })} className={chipClass(!category)} aria-current={!category ? 'true' : undefined}>
            All
          </Link>
          {categories.map(name => (
            <Link key={name} href={link({ category: name })} className={chipClass(category === name)} aria-current={category === name ? 'true' : undefined}>
              {name}
            </Link>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 text-sm">
        <span className="text-gray-400">
          {results.length} show{results.length === 1 ? '' : 's'}
          {query ? ` matching “${query}”` : ''}
          {category ? ` in ${category}` : ''}
        </span>
        <span className="flex items-center gap-1 ml-auto">
          <span className="text-gray-500 mr-1">Sort</span>
          {(Object.keys(SORTS) as SortKey[]).map(key => (
            <Link
              key={key}
              href={link({ sort: key })}
              className={`px-2.5 py-1 rounded-md ${sort === key ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white'}`}
              aria-current={sort === key ? 'true' : undefined}
            >
              {SORTS[key].label}
            </Link>
          ))}
        </span>
      </div>

      {results.length === 0 ? (
        <div className="mt-10 text-center text-gray-400">
          <p>No shows found.</p>
          <Link href="/browse" className="inline-block mt-3 text-red-400 hover:text-red-300 underline">
            Clear search and filters
          </Link>
        </div>
      ) : (
        <div className="mt-5 grid gap-x-3 gap-y-6 grid-cols-[repeat(auto-fill,minmax(132px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(176px,1fr))]">
          {results.map((card, index) => (
            <PosterCard key={card.id} card={card} className="w-full" eager={index < 6} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
