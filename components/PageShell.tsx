'use client';

import AppShell from './AppShell';
import { PageHeader } from './ui';
import type { Me } from '@/lib/use-me';

/** A titled page inside the app frame, for the account, social and admin pages. */
export default function PageShell({
  title,
  subtitle,
  me,
  children,
  width = 'max-w-3xl',
}: {
  title: string;
  subtitle?: string;
  me: Me | null;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <AppShell me={me} width={width}>
      <PageHeader title={title} subtitle={subtitle} />
      {children}
    </AppShell>
  );
}
