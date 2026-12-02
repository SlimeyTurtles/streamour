'use client';

import AppShell from './AppShell';
import type { Me } from '@/lib/use-me';

/** A titled page inside the app frame, for the account, social and admin pages. */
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
    <AppShell me={me}>
      <div className={`mx-auto ${width}`}>
        <h1 className="text-2xl font-bold mb-6">{title}</h1>
        {children}
      </div>
    </AppShell>
  );
}
