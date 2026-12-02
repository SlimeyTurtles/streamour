'use client';

import Link from 'next/link';
import UserMenu from './UserMenu';
import type { Me } from '@/lib/use-me';

/** Header and page frame shared by the account, social and admin pages. */
export default function PageShell({
  title,
  me,
  children,
  width = 'max-w-3xl',
}: {
  title: string;
  me: Me | null;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <div className="min-h-screen bg-black text-white">
      <header className="px-4 sm:px-8 py-4 border-b border-gray-800 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link href="/" className="text-2xl font-bold text-red-500 hover:text-red-400 transition-colors shrink-0">
            Streamour
          </Link>
          <h1 className="text-lg font-semibold text-gray-200 truncate">{title}</h1>
        </div>
        <UserMenu me={me} />
      </header>
      <main className={`px-4 sm:px-8 py-8 mx-auto ${width}`}>{children}</main>
    </div>
  );
}
