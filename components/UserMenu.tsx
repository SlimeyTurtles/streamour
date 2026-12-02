'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Avatar from './Avatar';
import type { PermissionSet } from '@/lib/permissions';

/** What the menu needs to know about the signed-in person. */
export interface MenuUser {
  displayName: string;
  username: string | null;
  email?: string;
  avatarUrl: string | null;
  role: 'OWNER' | 'MEMBER';
  permissions: PermissionSet;
}

/** The avatar in the header and the menu behind it. */
export default function UserMenu({ me }: { me: MenuUser | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const signOut = async () => {
    try {
      await fetch('/api/auth/login', { method: 'DELETE' });
    } finally {
      window.location.href = '/login';
    }
  };

  if (!me) {
    return <div className="w-9 h-9 rounded-full bg-gray-800" aria-hidden="true" />;
  }

  const items: { href: string; label: string }[] = [
    ...(me.username ? [{ href: `/u/${me.username}`, label: 'Your profile' }] : []),
    { href: '/settings', label: 'Settings' },
    ...(me.permissions.download ? [{ href: '/downloads', label: 'Downloads' }] : []),
    ...(me.permissions.upload ? [{ href: '/upload', label: 'Upload' }] : []),
    ...(me.permissions.manageUsers ? [{ href: '/users', label: 'Users' }] : []),
    ...(me.role === 'OWNER' ? [{ href: '/admin', label: 'Admin' }] : []),
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(value => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full hover:ring-2 hover:ring-gray-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 transition"
      >
        <Avatar name={me.displayName} url={me.avatarUrl} />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-56 bg-gray-900 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-gray-800">
            <div className="font-semibold truncate">{me.displayName}</div>
            <div className="text-xs text-gray-400 truncate">{me.username ? `@${me.username}` : (me.email ?? '')}</div>
          </div>
          {items.map(item => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              className="block px-4 py-2 text-sm text-gray-200 hover:bg-gray-800"
              onClick={() => setOpen(false)}
            >
              {item.label}
            </Link>
          ))}
          <button
            role="menuitem"
            onClick={signOut}
            className="block w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-gray-800 border-t border-gray-800"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
