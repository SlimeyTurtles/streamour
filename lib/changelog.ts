export interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD
  title: string;
  changes: {
    added?: string[];
    changed?: string[];
    fixed?: string[];
  };
}

// Newest first. The first entry's version is the current site version.
export const changelog: ChangelogEntry[] = [
  {
    version: '1.7.0',
    date: '2026-12-02',
    title: 'Watch parties, sub or dub',
    changes: {
      added: [
        'Watch parties: press Watch together on any episode to open a room where everyone sees the same moment. Play, pause or jump for one and it happens for all',
        'Room chat, and a list of who is in the room',
        'Guests: people without an account can join a room with its link and 4-digit room code',
        'The host can make others room admins, pick the next episode, remove people and end the party',
        'Choose the audio track (sub, dub or any other) and the subtitles of an episode, in the normal player and in watch parties. Your choice of language is remembered',
        'In a watch party the host can set the same audio and subtitles for everyone, or let each person pick their own',
      ],
    },
  },
  {
    version: '1.6.0',
    date: '2026-12-02',
    title: 'Friends, ratings and comments',
    changes: {
      added: [
        'Rate any show, season or episode out of 10 and see the average from everyone on the site',
        'Comment on shows, seasons and episodes; edit or delete your own comments',
        'Add friends by username from the new Friends page, and see what your friends rated right next to the average',
        'Profile pages show what someone has rated and said',
      ],
    },
  },
  {
    version: '1.5.0',
    date: '2026-12-02',
    title: 'Accounts by invitation',
    changes: {
      added: [
        'Everyone gets their own account: open an invite link, pick a username, email and password, and you are in',
        'Sign in with your username or email and your own password',
        'Settings page: change your display name, username, email and password, upload a profile picture, and see or sign out the devices using your account',
        'Owners get an Admin page to create and revoke invite links (optionally emailed) and to manage members',
      ],
      changed: [
        'The Logout button moved into the new account menu in the top right corner',
      ],
    },
  },
  {
    version: '1.4.0',
    date: '2026-11-18',
    title: 'Your place follows you',
    changes: {
      added: [
        'Watch progress and Continue Watching are saved to your account, so you can start on one device and pick up on another',
        'Volume and subtitle position and sync are remembered across devices too',
      ],
      changed: [
        'Each device brings its existing progress along automatically the first time it opens the site after this update',
      ],
    },
  },
  {
    version: '1.3.2',
    date: '2026-11-18',
    title: 'Sign-in protection',
    changes: {
      added: ['Too many wrong passwords in a row now pauses sign-in from that device for a few minutes'],
    },
  },
  {
    version: '1.3.1',
    date: '2026-11-18',
    title: 'Media needs a sign-in',
    changes: {
      fixed: ['Videos, subtitles and thumbnails are now only served to signed-in viewers'],
    },
  },
  {
    version: '1.3.0',
    date: '2026-11-18',
    title: 'Real sign-in sessions',
    changes: {
      changed: [
        'Signing in now creates a personal session that lasts 30 days from your last visit; you will be asked to sign in once after this update',
        'Signing out ends the session on the server, not just in the browser',
      ],
      fixed: ['An expired sign-in now takes you back to the login page instead of an empty library'],
    },
  },
  {
    version: '1.2.3',
    date: '2026-11-18',
    title: 'Streaming for new MKV episodes',
    changes: {
      fixed: [
        'MKV episodes that were never pre-encoded can now be prepared for streaming on first play',
      ],
    },
  },
  {
    version: '1.2.2',
    date: '2026-11-18',
    title: 'Security fix',
    changes: {
      fixed: ['Media requests are now restricted to the media library'],
    },
  },
  {
    version: '1.2.1',
    date: '2026-11-18',
    title: 'MP4 shows are back',
    changes: {
      fixed: [
        'Shows with .mp4 episodes were missing from the library',
        'External .vtt / .srt subtitle files are picked up again',
        'Episode thumbnails for .mp4 episodes',
      ],
    },
  },
  {
    version: '1.2.0',
    date: '2026-08-26',
    title: 'Updates page',
    changes: {
      added: [
        'Updates page showing version history and changelog',
        'Version badge in the home page header',
      ],
    },
  },
  {
    version: '1.1.0',
    date: '2026-08-04',
    title: 'Containerized deployment',
    changes: {
      added: ['Docker support for production deployment'],
      fixed: ['Production build errors', 'HLS generation timeouts'],
    },
  },
  {
    version: '1.0.0',
    date: '2026-07-20',
    title: 'HLS streaming',
    changes: {
      added: ['Pre-encoding of MKV files to HLS for smooth playback'],
      changed: [
        'Faster season page loading (subtitle checks deferred)',
        'Higher resolution episode thumbnails',
      ],
    },
  },
  {
    version: '0.3.0',
    date: '2026-06-15',
    title: 'Mobile support & continue watching',
    changes: {
      added: [
        'Continue watching cards on home and season pages',
        'Full mobile streaming support with on-the-fly remuxing',
      ],
      changed: ['Smaller chunk sizes for better mobile performance'],
    },
  },
  {
    version: '0.2.0',
    date: '2026-05-30',
    title: 'Configurable media library',
    changes: {
      added: ['MEDIA_DIR environment variable for custom media locations'],
      changed: ['Range request support for video seeking'],
    },
  },
  {
    version: '0.1.0',
    date: '2026-05-15',
    title: 'Initial release',
    changes: {
      added: [
        'Password-protected streaming with show/season/episode browsing',
        'Video player with subtitles, keyboard shortcuts, and progress tracking',
        'Automatic media library scanning',
      ],
    },
  },
];

export const currentVersion = changelog[0].version;
