# Streamour

A personal media streaming service built with Next.js. Netflix-like experience for self-hosted media.

## Where things live

- **Work tracking:** GitHub project board https://github.com/users/SlimeyTurtles/projects/11 — every change starts as an issue there. Reference the issue number in commits and PRs (`Closes #12`).
- **Shared Claude permissions:** `.claude/settings.json` (committed) pre-approves the routine gh/npm/docker commands used here. Personal extras go in `.claude/settings.local.json` (not committed).
- **Docs for humans and agents:** the repo wiki https://github.com/SlimeyTurtles/streamour/wiki (getting started, workflow, deploys, media layout, architecture). This file is the short version; the wiki is the long version. Keep them consistent.

## Tech Stack

- **Framework**: Next.js 16.1.1 (App Router)
- **React**: 19.2.3
- **Styling**: Tailwind CSS 4
- **Language**: TypeScript 5
- **Database**: Postgres 16 (second container in the compose project) via Prisma 6

## Project Structure

```
streamour/
├── app/
│   ├── api/
│   │   ├── auth/login/route.ts   # POST: login, DELETE: logout
│   │   ├── auth/invite/[token]/  # Public: check an invite link, accept it (creates the account)
│   │   ├── admin/                # Owner-only: invites, members
│   │   ├── avatar/[userId]/      # Profile pictures (stored in the database)
│   │   ├── friends/, users/      # Friend requests; member search and profiles
│   │   ├── social/, ratings/, comments/  # Ratings out of 10 and comments on shows, seasons, episodes
│   │   ├── health/route.ts       # GET: public liveness + DB check (deploy smoke tests)
│   │   ├── me/                   # Signed-in user: profile, password, avatar, sessions, watch state (progress, recently-played, settings)
│   │   ├── media/[...path]/route.ts  # Serves media files with range requests
│   │   ├── img/[...path]/route.ts    # Posters and thumbnails resized to a fixed width (?w=), cached
│   │   ├── hls/[...path]/route.ts    # HLS for MKV: master.m3u8, playlist + segments, a<N>/ audio renditions, progress
│   │   ├── tracks/[...path]/route.ts # Audio tracks and subtitles an episode offers
│   │   ├── party/                # Watch parties: create/list, and per room: state, join, events (SSE), playback, chat, episode, members
│   │   ├── shows/route.ts        # GET: scans media folder, returns show list
│   │   └── test-video/route.ts   # Test endpoint
│   ├── login/page.tsx            # Sign in (username or email + password; household password while it lasts)
│   ├── invite/[token]/page.tsx   # Create an account from an invite link
│   ├── settings/page.tsx         # Profile, picture, password, signed-in devices
│   ├── admin/page.tsx            # Owners: dashboard (numbers from lib/admin-overview.ts), invites, categories
│   ├── users/page.tsx            # People with "can configure users": roles, permissions, disabling
│   ├── friends/page.tsx          # Your profile and numbers, then requests, friends, add friends
│   ├── u/[username]/page.tsx     # A member's profile: ratings and comments
│   ├── party/page.tsx            # Your open watch parties
│   ├── party/[id]/page.tsx       # A watch party room (also the guest join screen; public route)
│   ├── show/[id]/page.tsx        # Show: actions, friends on it, season tabs, episodes (server-rendered)
│   ├── browse/page.tsx           # Search, categories, sorting (server-rendered; works without script)
│   ├── list/page.tsx             # My list
│   ├── upload/page.tsx           # Upload episode files from the browser (needs the `upload` permission)
│   ├── downloads/page.tsx        # Search and download shows (needs the `download` permission)
│   ├── watch/page.tsx            # Video player with progress tracking
│   ├── layout.tsx, globals.css   # Root layout; design tokens
│   ├── loading.tsx               # Skeleton shown while a page's data loads
│   └── page.tsx                  # Home: continue watching, recently watched, rows (server-rendered)
├── components/                   # AppShell (nav frame), Discussion (inline ratings + comments), ProfileHeader, PosterCard, ShowRow, ShowActions, icons, ui.tsx (Card, PageHeader, StatTile, form pieces), ...
├── lib/
│   ├── changelog.ts              # Drives /updates
│   ├── account-rules.ts          # Username/email/password rules (pure, shared by browser and server)
│   ├── password.ts               # scrypt hashPassword()/verifyPassword()
│   ├── invites.ts                # Create, list, revoke and accept invites
│   ├── profile.ts                # toPublicUser(): the only shape of a user other people may see
│   ├── targets.ts                # Target key = media path of a show, season or episode (what ratings/comments attach to)
│   ├── friends.ts                # Friend requests and friend lists
│   ├── social.ts                 # Ratings and comments: summaries for a show, comment lists
│   ├── library.ts                # scanLibrary(): shows/seasons/episodes from the media folder (cached 15s)
│   ├── catalog.ts                # buildCatalog()/buildHome(): show cards and the home page for one viewer
│   ├── activity.ts, activity-rules.ts  # Watch history per show, friends' badges, popularity, My list, recommendations, categories
│   ├── images.ts                 # imageUrl()/imageSrcSet(): URLs for /api/img at the allowed widths
│   ├── viewer.ts                 # requireViewer(): the signed-in user for server-rendered pages (redirects to /login)
│   ├── tracks.ts, media-probe.ts # Audio/subtitle track types and defaults (pure); ffprobe of a file's streams
│   ├── hls-client.ts             # Browser: attachVideoSource() puts an episode into a <video> (hls.js or native), switches audio
│   ├── party-rules.ts            # Watch party rules (pure, tested): the room clock, who may manage, input limits
│   ├── party.ts                  # Watch party rooms, members, guests, chat, snapshots
│   ├── party-hub.ts              # In-memory live connections per room (SSE fan-out, presence)
│   ├── media-access.ts           # requireMediaAccess(): members, or a party guest inside their room's show
│   ├── api-client.ts             # Browser: api() JSON fetch helper for pages
│   ├── auth.ts                   # Sessions: getSession(), requireSession(), createSession(), ensureOwner()
│   ├── db.ts                     # Prisma client singleton (`import { db } from '@/lib/db'`)
│   ├── media-path.ts             # getMediaDir(), resolveMediaPath(): URL segments → path inside the media folder
│   ├── cache.ts                  # Paths in the writable cache (HLS, thumbnails)
│   ├── episode-key.ts            # Episode key = media-relative path; shared by browser and server
│   ├── watch-state.ts            # Server: progress, continue-watching, player settings, legacy import
│   ├── me-client.ts              # Browser: calls /api/me/*; the pages use this, never localStorage
│   ├── users.ts                  # Roles and disabling: the rules (pure, tested) and setRole()/setDisabled()/setPermission()
│   ├── downloads.ts, download-rules.ts  # Downloads: search results, starting and following torrents; the rules (pure, tested)
│   ├── prowlarr.ts, qbittorrent.ts      # Clients for the search service and the torrent client
│   ├── uploads.ts, upload-rules.ts      # Chunked uploads into a season folder; the rules (pure, tested)
│   ├── permissions.ts            # The permissions (pure, tested): hasPermission(), who may change whose
│   ├── rate-limit.ts             # In-memory attempt counters for sign-in/code endpoints (429 + Retry-After)
│   ├── mail.ts                   # sendMail() over a provider (log | resend)
│   └── mail-templates.ts         # invite, verify email, code, new sign-in
├── prisma/
│   ├── schema.prisma             # Database schema (users, sessions, watch_progress, recently_played, settings)
│   └── migrations/               # Applied by docker-entrypoint.sh on container start
├── tools/                        # Utility scripts
│   ├── backup-db.sh              # Nightly pg_dump to the RAID (cron on the server), 14 days kept
│   ├── restore-db.sh             # Restore a dump (defaults to staging's database)
│   ├── convert-srt-to-vtt.py     # Convert SRT subtitles to VTT
│   ├── convert-videos.sh         # Video conversion helper
│   ├── fix-mobile-streaming.py   # Mobile compatibility fixes
│   ├── generate-subtitles.py     # Auto-generate subtitles
│   └── generate-thumbnails.py    # Generate episode thumbnails
├── instrumentation.ts            # Server start: creates the first owner from OWNER_EMAIL
├── middleware.ts                 # First gate: redirects to /login when there is no session cookie
├── server.js                     # Dev server wrapper with timestamps
├── docker-entrypoint.sh          # `prisma migrate deploy`, then starts the app
└── media/                        # Default media directory
```

## Key Features

- **Authentication**: Per-user sessions (opaque token in an HttpOnly cookie, hash in the DB, 30 days sliding). People sign in with a username or email and their own password; the shared `AUTH_PASSWORD` still signs in as the owner account while `LEGACY_PASSWORD_LOGIN` is on
- **Accounts by invitation**: nobody can register on their own. An owner creates an invite at `/admin` (link, optionally emailed and bound to that address); the invitee opens `/invite/<token>` and picks a username, email and password
- **Social**: friends (request/accept by username), ratings out of 10 and comments on shows, seasons and episodes, profile pages. Every member sees every rating and comment; friends' ratings are shown by name
- **Home**: continue watching first, then other things in progress, recently watched, My list, popular with friends, popular, top rated, and a row per category
- **Friends' activity**: under each show, friends who are watching it now, recommend it, or have watched it (`show_activity`, `recommendations`); a Settings switch (`users.share_activity`) hides your watching from friends
- **My list** and **Recommend** per show; **categories** are assigned by owners in Admin (the library has no genre data)
- **Watch parties**: a member opens a room on an episode (`/party/<id>`); everyone's player follows one shared clock, so play, pause and seek by anyone apply to all. Chat, people list, room admins, episode picker. People without an account join as guests with the room's 4-digit code
- **Audio and subtitle tracks**: MKV episodes offer every audio track (sub/dub) and every text subtitle track; in a party the host can fix them for everyone
- **Media Scanning**: Auto-discovers shows/seasons/episodes from folder structure
- **Video Streaming**: MKV files transcoded/remuxed to MP4 on-the-fly via ffmpeg (HEVC/H.265 auto-transcoded to H.264 for browser compatibility)
- **Subtitles**: Embedded MKV subtitles extracted on-the-fly (prefers English), falls back to external SRT files, with position (top/middle/bottom) and sync controls
- **Progress Tracking**: Per user, stored server-side (`watch_progress`, `recently_played`, `settings` tables via `/api/me/*`); resumes on any device
- **Continue Watching**: Tracks recently played shows on home page
- **Auto-play**: Plays next episode when current one ends
- **Mobile Support**: Full support via on-the-fly remuxing

## Expected Media Structure

```
media/
└── Show Name/
    ├── thumbnail.jpg (or .png)   # Show poster
    └── Season 1/                  # Must match "Season X" pattern
        ├── 01 - Episode Name.mkv  # Video file (MKV with embedded subs works!)
        ├── 01 - Episode Name.srt  # Optional: external SRT (takes priority over embedded)
        └── 01 - Episode Name.jpg  # Episode thumbnail (same base name)
```

**Subtitle Priority:**
1. External `.srt` file (if exists, same base name as video)
2. Embedded subtitles in MKV (prefers English track, falls back to first available)

## Environment Variables

Create `.env.local`:
```
AUTH_PASSWORD=your_password_here
OWNER_EMAIL=you@example.com   # First owner account, created at first sign-in
MEDIA_DIR=/path/to/media   # Optional, defaults to ./media
DATABASE_URL=postgresql://streamour:<POSTGRES_PASSWORD>@localhost:5436/streamour
```

For local dev, start the database with `docker compose up -d postgres` (needs
`POSTGRES_PASSWORD` in `.env`). In Docker, compose builds `DATABASE_URL` itself.

Auth (`lib/auth.ts`): `middleware.ts` only checks that a session cookie exists; it
cannot verify it. **Every API route that returns data must start with
`requireSession()`** (returns the session + user, or a 401 response to return as-is).
`LEGACY_PASSWORD_LOGIN` (default on) lets `AUTH_PASSWORD` sign in as the owner;
`COOKIE_INSECURE=true` is only for plain-HTTP environments (staging sets it).

Roles: `OWNER` and `MEMBER`, plus `users.disabled_at` (a disabled account can't sign
in and its sessions are revoked). Owner-only routes call `requireOwner()` from
`lib/auth.ts`; never check `user.role` inline. Role changes and disabling go through
`lib/users.ts`, which refuses to demote or disable the last owner or to disable
yourself.

Permissions (`lib/permissions.ts`): four switches per person, stored as columns on
`users`: `manageUsers`, `download`, `upload` (all off by default) and `createParties`
(on by default). Owners always have all of them. **A route behind a permission starts
with `requirePermission('<key>')`** (`lib/auth.ts`); server pages read
`menu.permissions` from `requireViewer()`, client pages `me.permissions` from `useMe()`.
Never check the columns directly. Permissions are granted on `/users`: nobody changes
their own or an owner's, and only owners grant `manageUsers`.

Other people only ever see a user through `toPublicUser()` (`lib/profile.ts`): never
return a `User` row, or an email address, from a route someone else can call. Passwords
are hashed with scrypt (`lib/password.ts`). Profile pictures are stored in Postgres
(`avatars`), resized by the browser before upload, and type-checked by their bytes.

Watch parties (`lib/party.ts`, rules in `lib/party-rules.ts`): room state is in
Postgres (`parties`, `party_members`, `party_messages`); `lib/party-hub.ts` holds only
the live SSE connections, in memory. The room clock is `(paused, position_s, state_at)`
and browsers compute the current position from it. `/party/*` and `/api/party/*` are
public in `middleware.ts`; **every party route must start with `requirePartyMember()`
or `requirePartyManager()`** (`lib/party-route.ts`), except the join screen's GET and
`join`. Guests are identified by the `party_guest` cookie and have no session.

**Any route that serves media or facts about a media file calls
`requireMediaAccess(segments)`** (`lib/media-access.ts`) instead of `requireSession()`:
it lets members through, and guests only inside the show their room is playing.

Ratings and comments attach to a **target key** (`lib/targets.ts`): the media-relative
path of a show (`Show`), season (`Show/Season 1`) or episode (the episode key). Writes
check that the target exists on disk (`existingTarget()` in `lib/social.ts`).

Email (`lib/mail.ts`): `MAIL_PROVIDER=log` (default; prints to the server log, and
staging is pinned to it) or `resend` (needs `RESEND_API_KEY`, `MAIL_FROM`). `APP_URL`
is the public base URL for links in emails. All outbound email goes through
`sendMail()`; don't call a provider directly.

## Pages, design and performance

The site must stay fast on slow devices and thin connections. Rules that keep it so:

- **Pages that show data are server components** (`app/page.tsx`, `browse`, `list`,
  `show/[id]`, `party`): they call `requireViewer()` and the `lib/` functions directly and
  send finished HTML. Only the interactive bits are client components (`ShowActions`,
  `ShowEpisodes`, the player, the party room). Don't add a client-side fetch for
  something the server could have rendered.
- **Every signed-in page sits in `AppShell`**: a sidebar listing every place on wide
  screens (with search in the header), and on phones a tab bar plus a "More" sheet with
  the same list. **A new page must be added to `navGroups()` in `components/AppShell.tsx`**
  (behind its permission); nothing may be reachable only from the avatar menu. Pages start
  with `PageHeader` (`components/ui.tsx`); dashboards use `StatTile`.
- **Ratings and comments are shown in the page** with `Discussion` (show page: the show or
  the season; watch page: the episode). `DiscussionPanel` (a dialog around it) is only for
  an episode's chip on the show page. Comments are listed newest first.
- **Never put a library image in an `<img>` at full size.** Use `imageUrl()` /
  `imageSrcSet()` from `lib/images.ts` (they point at `/api/img`), give the `<img>` a
  `width`/`height` and a fixed-aspect box so nothing shifts, and `loading="lazy"` unless it
  is at the top of the page.
- **Card links use `prefetch={false}`**; a row of posters must not prefetch a row of pages.
- **Design tokens are in `app/globals.css`**: Tailwind's `gray` and `red` scales are
  replaced with the site's own, plus `canvas` (page background), `live` (watching now) and
  `rec` (recommended). Use those classes; don't introduce other colours, web fonts, blurs
  or large shadows. Icons are inline SVGs in `components/icons.tsx`.
- Rows scroll sideways with CSS (`.row-scroll`), not a carousel script.

## Generated files (cache)

The media folder is read-only in production (`/media`). Never write next to source files:
generated HLS, thumbnails and resized images (`img/<width>/...`) go under `CACHE_DIR` (`/cache` in Docker, `./.cache` in
dev), mirrored by media path (`hls/<Show>/<Season>/<file>.mkv/`,
`thumbnails/<Show>/...`); use the helpers in `lib/cache.ts`. Readers check the cache
first, then fall back to legacy `<file>.mkv.hls/` folders next to the source. Any route
that turns URL segments into a media path must use `resolveMediaPath()`.

**The one exception is `lib/uploads.ts`** (the Upload page): it writes through
`UPLOAD_DIR`, the same folder mounted a second time, writable
(`docker-compose.uploads.yml`, switched on by `COMPOSE_FILE` in the server's `.env`).
A file is assembled in `<UPLOAD_DIR>/.uploads/<id>.part` and hard-linked into
`Show/Season N/` only when complete, so nothing is ever replaced and the library never
shows half a file. No other code may use `UPLOAD_DIR`. Chunks are at most 8 MB; nginx
for streamour.net allows 16 MB bodies.

## Database

Postgres + Prisma. Schema changes: edit `prisma/schema.prisma`, run
`npm run db:migrate -- --name what_changed`, commit the generated migration. Never
edit an applied migration. The container applies pending migrations on start
(`docker-entrypoint.sh`), so deploying a branch with a migration is self-contained.
Production and staging have separate Postgres containers and volumes; staging's is
deleted at teardown.

Backups: cron on the server runs `tools/backup-db.sh` nightly (installed by the
Deploy production workflow); dumps go to `/mnt/storage/backups/streamour`, 14 days
kept. Restore with `tools/restore-db.sh`; runbook on the wiki's Home Server page.

## API Routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/auth/login` | POST | Login with `{ identifier, password }` (or just `{ password }` for the household password) |
| `/api/auth/invite/[token]` | GET/POST | Public: check an invite; accept it with `{ username, email, password }` |
| `/api/admin/invites` | GET/POST, DELETE `/[id]` | Owner: list, create, revoke invites |
| `/api/admin/members` | GET, PATCH `/[id]` | Needs `manageUsers`: list people; change permissions, disable; role changes are owner-only |
| `/api/me` | GET/PATCH | Your account; edit display name, username, email |
| `/api/me/password`, `/api/me/avatar`, `/api/me/sessions` | | Change password, set/remove picture, list/revoke devices |
| `/api/avatar/[userId]` | GET | A profile picture |
| `/api/friends` | GET/POST, DELETE `/[userId]` | Friend lists; send/accept a request; decline, cancel or unfriend |
| `/api/users/search`, `/api/users/[username]` | GET | Find members; a member's profile |
| `/api/social?show=` | GET | Ratings and comment counts for a show and everything in it |
| `/api/ratings` | PUT | `{ targetKey, score }` (1-10, null clears) |
| `/api/comments` | GET/POST, PATCH/DELETE `/[id]` | Comments on a target; owners can delete anyone's |
| `/api/auth/login` | DELETE | Logout (revokes the session, clears cookie) |
| `/api/shows` | GET | List all shows with seasons/episodes |
| `/api/me/progress` | GET/PUT | Position in an episode (`?episode=<key>`); PUT at 95%+ clears it |
| `/api/me/recently-played` | GET | Continue-watching list for the signed-in user |
| `/api/me/settings` | GET/PUT | Volume, subtitle position and sync |
| `/api/me/import-legacy` | POST | One-time import of a browser's old `localStorage` data |
| `/api/health` | GET | Public; 200 when the app is up and can reach the database |
| `/api/media/[...path]` | GET/HEAD | Serve media files (range support) |
| `/api/img/[...path]?w=` | GET | A poster or thumbnail as a JPEG at 160, 320, 480 or 720 wide |
| `/api/me/watchlist`, `/api/me/recommendations` | PUT | `{ showName, saved }` / `{ showName, recommended }` |
| `/api/admin/categories` | GET/PUT | Owner: shows with their categories; replace a show's categories |
| `/api/me/profile` | GET | Your own profile as others see it (works without a username) |
| `/api/downloads/search?q=` | GET | Needs `download`: `{ results, indexers }`; results carry an id, never a link; `indexers` says which answered |
| `/api/downloads/status` | GET | Needs `download`: indexer names, torrent client connection, speed, free space |
| `/api/downloads` | GET/POST, DELETE `/[id]` | Needs `download`: list; start `{ resultId, showName, season }`; cancel or clear |
| `/api/uploads` | POST | Needs `upload`: open an upload `{ showName, season, fileName, size }` |
| `/api/uploads/[id]` | GET/PUT/POST/DELETE | Bytes received; next chunk (`?offset=`, raw body); finish; cancel |
| `/api/hls/[...path]` | GET | `<video>/master.m3u8`, `playlist.m3u8`, `segmentNNN.ts`, `a<N>/...` (audio track N), `progress` |
| `/api/tracks/[...path]` | GET | Audio tracks and subtitles of an episode |
| `/api/party` | GET/POST | Your open rooms; start one with `{ episodeKey }` |
| `/api/party/[id]` | GET/PATCH/DELETE | Room state (or the join screen's info); settings (host/admin); end (host) or leave |
| `/api/party/[id]/join` | POST | Join: nothing for an account, `{ name, code }` for a guest |
| `/api/party/[id]/events` | GET | Server-Sent Events: `state`, `chat`, `ping`, `removed`, `closed` |
| `/api/party/[id]/playback`, `/chat`, `/episode`, `/members/[memberId]` | | Play/pause/seek for all; chat; change episode; promote, demote, remove |

## Video Player Features

- Audio track and subtitle pickers (MKV); the language picked is remembered in the account
- "Watch together" starts a watch party on the episode
- Keyboard shortcuts: Space (play/pause), F (fullscreen), M (mute), C (captions), arrows (seek/volume), comma/period (subtitle sync)
- Subtitle settings: position (top/middle/bottom), sync offset (+/- seconds)
- Volume persistence across sessions
- Progress saved to the account every 10 seconds, on pause and when leaving the player
- Auto-clear progress when video completes (>95%)

## Versioning & Changelog

The site has an updates page at `/updates` driven by `lib/changelog.ts`.

**Whenever you make a user-facing change to the site, before finishing:**
1. Add a new entry to the TOP of the `changelog` array in `lib/changelog.ts` with a bumped
   version, today's date, a short title, and changes categorized as `added`/`changed`/`fixed`.
2. Bump `version` in `package.json` to match.

Version bump rules (semver-ish): bug fixes → patch (x.x.+1), new features → minor (x.+1.0),
major overhauls → major (+1.0.0). Skip the changelog for internal-only changes (refactors,
tooling, docs).

## Deployment

Production (streamour.net) and staging run on the home server `avinhsdell` via two
**manual** GitHub Actions (`workflow_dispatch`, not push-to-main) on a self-hosted
runner: `Deploy production` (→ `~/streamour`, port 3000) and `Deploy staging`
(→ `~/streamour-staging`, port 3005, self-destructs after `ttl_hours`, default 4).
Trigger with `gh workflow run "Deploy production"` or `gh workflow run "Deploy staging" -f ttl_hours=4`
(add `--ref <branch>` to deploy a branch). Pushing to `main` does **not** deploy.
See `.github/workflows/` and `docker-compose.staging.yml`.

**Always ship to production.** Avinh's standing instruction (Dec 2026): work is not
finished until it is live. After a PR is verified and merged, run
`gh workflow run "Deploy production" --ref main` without asking, wait for the run, and
check the live site (`/api/health`, the version on the server). Use staging first for
anything touching playback, auth or migrations, and tear staging down afterwards. Only
ever deploy production from `main`. Say in the final summary what was deployed.

## Downloads (torrents on the server)

A separate compose project on the server, `~/streamour-downloads` (source:
`downloads/docker-compose.yml`; not part of the app deploy): a Gluetun container
connected to Mullvad over WireGuard, with qBittorrent (torrent client, UI on :3006) and
Prowlarr (torrent search, UI on :3007) inside its network. Only those use the VPN, and
they are offline when the tunnel is down. Never install the Mullvad app on the host: it
would route every app on the server through the VPN.

The **Downloads page** (`/downloads`, permission `download`) drives both:
`lib/prowlarr.ts` searches, `lib/qbittorrent.ts` adds the torrent with save path
`/media/<Show>/Season <N>`, and `lib/downloads.ts` "tidies" each torrent once its file
list is known (skips everything that is not video or subtitles, moves nested files up),
because the library only reads files directly in a season folder. The app itself never
writes to the media folder; qBittorrent does. Who asked for what is in the `downloads`
table; the torrent is tagged `streamour-<id>`.

- The app reaches both services as `downloads` on the private Docker network
  `streamour-downloads-link` (`docker-compose.downloads.yml`, switched on by
  `COMPOSE_FILE` in the server's `.env`). qBittorrent skips its login only for
  `172.31.250.8/29` on that network, so the app has a fixed address there.
- Each indexer is searched separately with a 40 s limit (`INDEXER_TIMEOUT_MS`): nginx
  drops a request at 60 s, and one slow indexer must not lose the others' results. Keep
  any server-side wait in a request under 60 s.
- Search results are kept on the server and sent to the browser with an id only:
  Prowlarr's links contain its API key.
- Indexers are added by Avinh in Prowlarr's UI. Don't add indexers yourself (the
  Internet Archive one is there for testing with public-domain files).
- Show names from the browser go through `showFolderError()` before they become a path.

## Commands

```bash
npm run dev    # Start dev server (uses server.js wrapper)
npm run build  # Production build
npm run start  # Production server
npm run lint   # ESLint
npm test       # Vitest unit tests (lib/*.test.ts)
npm run db:migrate -- --name x   # Create + apply a migration after a schema change
npm run db:deploy                # Apply pending migrations
```

## Supported Formats

- **Video**: MKV (remuxed/transcoded to HLS in the cache on first play, then served from there; the first audio track is in the main stream, further ones are separate audio-only renditions). MP4 plays directly, with its default audio
  - H.264/AVC: Remuxed (fast, no quality loss)
  - H.265/HEVC, VP9, AV1: Transcoded to H.264 (slower, enables browser playback)
- **Subtitles**:
  - Embedded in MKV (SRT, ASS, SSA, etc. - extracted and converted to VTT)
  - External SRT files (converted to VTT on-the-fly)

## Requirements

- **ffmpeg/ffprobe**: Required for MKV to MP4 remuxing. Install via:
  ```bash
  # Ubuntu/Debian
  sudo apt install ffmpeg

  # macOS
  brew install ffmpeg
  ```
