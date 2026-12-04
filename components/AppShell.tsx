'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import UserMenu, { type MenuUser } from './UserMenu';
import {
  BrowseIcon,
  CloseIcon,
  DownloadIcon,
  FriendsIcon,
  HomeIcon,
  ListIcon,
  MenuIcon,
  NewsIcon,
  PartyIcon,
  SettingsIcon,
  ShieldIcon,
  UploadIcon,
  UsersCogIcon,
} from './icons';
import { currentVersion } from '@/lib/changelog';

interface NavItem {
  href: string;
  label: string;
  icon: (props: React.SVGProps<SVGSVGElement>) => React.ReactElement;
}

interface NavGroup {
  title: string | null;
  items: NavItem[];
}

/** Every place in the site this person can go, grouped. Nothing is hidden in a menu. */
function navGroups(me: MenuUser | null): NavGroup[] {
  const manage: NavItem[] = [
    ...(me?.permissions.download ? [{ href: '/downloads', label: 'Downloads', icon: DownloadIcon }] : []),
    ...(me?.permissions.upload ? [{ href: '/upload', label: 'Upload', icon: UploadIcon }] : []),
    ...(me?.permissions.manageUsers ? [{ href: '/users', label: 'Users', icon: UsersCogIcon }] : []),
    ...(me?.role === 'OWNER' ? [{ href: '/admin', label: 'Admin', icon: ShieldIcon }] : []),
  ];
  return [
    {
      title: null,
      items: [
        { href: '/', label: 'Home', icon: HomeIcon },
        { href: '/browse', label: 'Browse', icon: BrowseIcon },
        { href: '/list', label: 'My list', icon: ListIcon },
      ],
    },
    {
      title: 'Together',
      items: [
        { href: '/party', label: 'Watch parties', icon: PartyIcon },
        { href: '/friends', label: 'Friends', icon: FriendsIcon },
      ],
    },
    ...(manage.length > 0 ? [{ title: 'Manage', items: manage }] : []),
    {
      title: 'You',
      items: [
        { href: '/settings', label: 'Settings', icon: SettingsIcon },
        { href: '/updates', label: "What's new", icon: NewsIcon },
      ],
    },
  ];
}

const TABS: NavItem[] = [
  { href: '/', label: 'Home', icon: HomeIcon },
  { href: '/browse', label: 'Browse', icon: BrowseIcon },
  { href: '/list', label: 'My list', icon: ListIcon },
  { href: '/friends', label: 'Friends', icon: FriendsIcon },
];

function isActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/friends' && pathname.startsWith('/u/')) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  const ItemIcon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-3 h-10 px-3 rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-gray-800 text-white' : 'text-gray-300 hover:text-white hover:bg-gray-900'
      }`}
    >
      <ItemIcon className={active ? 'text-red-400' : 'text-gray-400'} />
      {item.label}
    </Link>
  );
}

function NavList({ groups, pathname, onNavigate }: { groups: NavGroup[]; pathname: string; onNavigate?: () => void }) {
  return (
    <>
      {groups.map((group, index) => (
        <div key={group.title ?? 'main'} className={index > 0 ? 'mt-4 pt-4 border-t border-gray-800' : ''}>
          {group.title && (
            <p className="px-3 mb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">{group.title}</p>
          )}
          <ul className="space-y-0.5">
            {group.items.map(item => (
              <li key={item.href}>
                <NavLink item={item} active={isActive(pathname, item.href)} onClick={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/**
 * The frame every signed-in page sits in. Wide screens: a sidebar that lists
 * every place, and a header with search. Phones: the four main places in a tab
 * bar, and the rest behind "More".
 */
export default function AppShell({
  me,
  children,
  width = 'max-w-[100rem]',
}: {
  me: MenuUser | null;
  children: React.ReactNode;
  width?: string;
}) {
  const pathname = usePathname() ?? '/';
  const [moreOpen, setMoreOpen] = useState(false);
  const groups = navGroups(me);
  const inMore =
    !TABS.some(tab => isActive(pathname, tab.href)) &&
    groups.some(group => group.items.some(item => isActive(pathname, item.href)));

  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  return (
    <div className="min-h-screen bg-canvas text-gray-50 pb-20 lg:pb-0">
      <header className="sticky top-0 z-40 h-14 bg-canvas border-b border-gray-800 px-4 sm:px-6 flex items-center gap-4">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-red-500 shrink-0 lg:w-50">
          Streamour
        </Link>
        <form action="/browse" method="get" role="search" className="flex-1 flex justify-center min-w-0">
          <label htmlFor="shell-search" className="sr-only">
            Search shows
          </label>
          <span className="relative w-full max-w-xl">
            <BrowseIcon
              width={18}
              height={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none"
            />
            <input
              id="shell-search"
              name="q"
              type="search"
              placeholder="Search shows"
              className="w-full h-10 pl-10 pr-4 rounded-full bg-gray-900 border border-gray-800 text-sm placeholder:text-gray-500 focus:outline-none focus:border-gray-500"
            />
          </span>
        </form>
        <UserMenu me={me} />
      </header>

      <aside className="hidden lg:flex flex-col fixed top-14 bottom-0 left-0 w-60 border-r border-gray-800 px-3 py-4 overflow-y-auto">
        <nav aria-label="Main">
          <NavList groups={groups} pathname={pathname} />
        </nav>
        <p className="mt-auto pt-6 px-3 text-xs text-gray-500">Streamour v{currentVersion}</p>
      </aside>

      <main className="lg:pl-60">
        <div className={`mx-auto ${width} px-4 sm:px-6 lg:px-8 py-5 sm:py-7`}>{children}</div>
      </main>

      <nav
        aria-label="Main"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-canvas border-t border-gray-800 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
      >
        {TABS.map(item => {
          const active = isActive(pathname, item.href);
          const ItemIcon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] font-medium ${
                active ? 'text-red-400' : 'text-gray-400'
              }`}
            >
              <ItemIcon width={22} height={22} />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          className={`flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] font-medium ${
            inMore || moreOpen ? 'text-red-400' : 'text-gray-400'
          }`}
        >
          <MenuIcon width={22} height={22} />
          More
        </button>
      </nav>

      {moreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/70 flex items-end"
          onMouseDown={event => {
            if (event.target === event.currentTarget) setMoreOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="All places"
            className="w-full max-h-[85vh] overflow-y-auto bg-gray-950 border-t border-gray-800 rounded-t-2xl px-3 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-center justify-between px-3 mb-2">
              <p className="font-bold">Streamour</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close"
                className="w-10 h-10 -mr-2 inline-flex items-center justify-center rounded-lg text-gray-300 hover:bg-gray-800"
              >
                <CloseIcon />
              </button>
            </div>
            <nav aria-label="All places">
              <NavList groups={groups} pathname={pathname} onNavigate={() => setMoreOpen(false)} />
            </nav>
            <p className="mt-4 px-3 text-xs text-gray-500">Streamour v{currentVersion}</p>
          </div>
        </div>
      )}
    </div>
  );
}
