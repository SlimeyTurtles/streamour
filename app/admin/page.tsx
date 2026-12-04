import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/Avatar';
import { CategoriesPanel, InvitesPanel } from '@/components/AdminClient';
import {
  ChevronRightIcon,
  CommentIcon,
  DownloadIcon,
  FriendsIcon,
  ListIcon,
  PartyIcon,
  PlayIcon,
  StarIcon,
  UploadIcon,
  UsersCogIcon,
} from '@/components/icons';
import { Notice, PageHeader, StatTile } from '@/components/ui';
import { adminOverview } from '@/lib/admin-overview';
import { downloadsConfigured } from '@/lib/downloads';
import { requireViewer } from '@/lib/viewer';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Admin - Streamour' };

function shortDate(date: Date): string {
  return date.toLocaleDateString('en', { month: 'short', day: 'numeric' });
}

export default async function AdminPage() {
  const { menu } = await requireViewer();
  if (menu.role !== 'OWNER') {
    return (
      <AppShell me={menu} width="max-w-3xl">
        <PageHeader title="Admin" />
        <Notice kind="error">Only owners can open this page.</Notice>
      </AppShell>
    );
  }
  const overview = await adminOverview();

  const tools = [
    {
      href: '/users',
      icon: UsersCogIcon,
      title: 'Users',
      text: 'Roles, what each person may do, and disabling accounts.',
      meta: `${overview.members} ${overview.members === 1 ? 'person' : 'people'}${overview.disabled ? ` · ${overview.disabled} disabled` : ''}`,
    },
    {
      href: '/downloads',
      icon: DownloadIcon,
      title: 'Downloads',
      text: 'Search for a show and download it straight to the server.',
      meta: downloadsConfigured() ? `${overview.downloads} started so far` : 'Not set up on this server',
    },
    {
      href: '/upload',
      icon: UploadIcon,
      title: 'Upload',
      text: 'Add episode files from this computer to a show.',
      meta: `${overview.shows} shows in the library`,
    },
  ];

  return (
    <AppShell me={menu} width="max-w-6xl">
      <PageHeader title="Admin" subtitle="How the site is doing, who is on it, and the tools to run it." />

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="People"
          value={overview.members}
          hint={`${overview.activeThisWeek} active this week`}
          icon={<FriendsIcon />}
          tone="good"
        />
        <StatTile
          label="Library"
          value={overview.shows}
          hint={`shows · ${overview.episodes} episodes`}
          icon={<PlayIcon />}
        />
        <StatTile
          label="Open invites"
          value={overview.openInvites}
          hint={overview.openInvites ? 'waiting to be used' : 'none waiting'}
          icon={<ListIcon />}
          tone={overview.openInvites ? 'warn' : 'plain'}
        />
        <StatTile
          label="Watch parties"
          value={overview.openParties}
          hint={overview.openParties === 1 ? 'room open' : 'rooms open'}
          icon={<PartyIcon />}
          tone={overview.openParties ? 'good' : 'plain'}
        />
        <StatTile label="Ratings" value={overview.ratings} hint="across shows and episodes" icon={<StarIcon />} />
        <StatTile label="Comments" value={overview.comments} hint="still visible" icon={<CommentIcon />} />
        <StatTile label="Downloads" value={overview.downloads} hint="started from the site" icon={<DownloadIcon />} />
        <StatTile
          label="Disabled accounts"
          value={overview.disabled}
          hint={overview.disabled ? 'cannot sign in' : 'everyone can sign in'}
          icon={<UsersCogIcon />}
          tone={overview.disabled ? 'bad' : 'plain'}
        />
      </div>

      <section aria-labelledby="admin-tools" className="mt-9">
        <h2 id="admin-tools" className="text-lg font-bold mb-3">
          Tools
        </h2>
        <ul className="grid gap-3 md:grid-cols-3">
          {tools.map(tool => {
            const ToolIcon = tool.icon;
            return (
              <li key={tool.href}>
                <Link
                  href={tool.href}
                  className="group flex h-full gap-3 rounded-xl bg-gray-900 hover:bg-gray-800 ring-1 ring-gray-800 p-4 transition-colors"
                >
                  <span className="w-10 h-10 shrink-0 rounded-lg bg-gray-800 group-hover:bg-gray-700 text-red-400 flex items-center justify-center">
                    <ToolIcon />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 font-semibold">
                      {tool.title}
                      <ChevronRightIcon width={16} height={16} className="text-gray-500" />
                    </span>
                    <span className="block text-sm text-gray-400 mt-0.5">{tool.text}</span>
                    <span className="block text-xs text-gray-500 mt-2">{tool.meta}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-9 grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] items-start">
        <InvitesPanel />

        <div className="space-y-6">
          <section className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold">Newest people</h2>
              <Link href="/users" className="text-sm text-gray-400 hover:text-white">
                All users
              </Link>
            </div>
            <ul className="divide-y divide-gray-800">
              {overview.newest.map(({ user, joinedAt, role }) => (
                <li key={user.id} className="py-2.5 flex items-center gap-3">
                  <Avatar name={user.displayName} url={user.avatarUrl} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium truncate">{user.displayName}</span>
                    <span className="block text-xs text-gray-500 truncate">
                      {user.username ? `@${user.username}` : 'no username yet'}
                      {role === 'OWNER' ? ' · owner' : ''}
                    </span>
                  </span>
                  <span className="text-xs text-gray-400 shrink-0">joined {shortDate(joinedAt)}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl bg-gray-900 ring-1 ring-gray-800 p-5">
            <h2 className="text-lg font-semibold mb-3">Latest comments</h2>
            {overview.recentComments.length === 0 ? (
              <p className="text-sm text-gray-400">Nobody has commented yet.</p>
            ) : (
              <ul className="space-y-4">
                {overview.recentComments.map(comment => (
                  <li key={comment.id} className="flex gap-3">
                    <Avatar name={comment.user.displayName} url={comment.user.avatarUrl} size={28} />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-gray-400">
                        <span className="font-semibold text-gray-200">{comment.user.displayName}</span> on{' '}
                        <Link href={`/show/${comment.showId}`} prefetch={false} className="hover:text-red-300 underline">
                          {comment.label}
                        </Link>{' '}
                        · {shortDate(comment.createdAt)}
                      </p>
                      <p className="text-sm text-gray-100 mt-0.5 line-clamp-2 break-words">{comment.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="mt-6">
        <CategoriesPanel />
      </div>
    </AppShell>
  );
}
