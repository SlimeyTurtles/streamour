'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import UserMenu, { type MenuUser } from './UserMenu';
import { BrowseIcon, FriendsIcon, HomeIcon, ListIcon, PartyIcon } from './icons';
import { currentVersion } from '@/lib/changelog';

const NAV = [
  { href: '/', label: 'Home', icon: HomeIcon },
  { href: '/browse', label: 'Browse', icon: BrowseIcon },
  { href: '/list', label: 'My list', icon: ListIcon },
  { href: '/party', label: 'Parties', icon: PartyIcon },
  { href: '/friends', label: 'Friends', icon: FriendsIcon },
] as const;

function isActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The frame every signed-in page sits in: a top bar with the main places on
 * wide screens, and the same places as a thumb-reachable tab bar on phones.
 */
export default function AppShell({
  me,
  children,
  width = 'max-w-[90rem]',
}: {
  me: MenuUser | null;
  children: React.ReactNode;
  width?: string;
}) {
  const pathname = usePathname() ?? '/';
  return (
    <div className="min-h-screen bg-canvas text-gray-50 pb-20 md:pb-0">
      <header className="sticky top-0 z-40 bg-canvas border-b border-gray-800">
        <div className={`mx-auto ${width} h-14 px-4 sm:px-6 flex items-center gap-6`}>
          <Link href="/" className="text-xl font-extrabold tracking-tight text-red-500 shrink-0">
            Streamour
          </Link>
          <nav aria-label="Main" className="hidden md:flex items-center gap-1 flex-1">
            {NAV.map(item => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    active ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-900'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="flex-1 md:hidden" />
          <UserMenu me={me} />
        </div>
      </header>

      <main className={`mx-auto ${width} px-4 sm:px-6 py-5 sm:py-8`}>{children}</main>

      <footer className={`mx-auto ${width} px-4 sm:px-6 py-6 text-xs text-gray-500`}>
        <Link href="/updates" className="hover:text-gray-300">
          Streamour v{currentVersion} · What&apos;s new
        </Link>
      </footer>

      <nav
        aria-label="Main"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-canvas border-t border-gray-800 grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
      >
        {NAV.map(item => {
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
      </nav>
    </div>
  );
}
