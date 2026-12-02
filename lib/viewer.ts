// For server-rendered pages: who is looking, or off to the sign-in page.

import { redirect } from 'next/navigation';
import type { User } from '@prisma/client';
import { getSession } from './auth';
import { avatarUrl } from './profile';
import { permissionsOf } from './permissions';
import type { MenuUser } from '@/components/UserMenu';

export async function requireViewer(): Promise<{ user: User; menu: MenuUser }> {
  const auth = await getSession();
  if (!auth) {
    redirect('/login');
  }
  const { user } = auth;
  return {
    user,
    menu: {
      displayName: user.displayName,
      username: user.username,
      email: user.email,
      avatarUrl: avatarUrl(user),
      role: user.role,
      permissions: permissionsOf(user),
    },
  };
}
