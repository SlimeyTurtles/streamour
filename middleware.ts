import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Log API requests with timestamp
  if (pathname.startsWith('/api/')) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] ${request.method} ${pathname}`);
  }

  // Allow access to login page, auth API, invite links and the health check.
  // Invite pages are public by nature: the token in the URL is the credential.
  if (
    pathname === '/login' ||
    pathname === '/api/health' ||
    pathname.startsWith('/api/auth') ||
    pathname.startsWith('/invite/')
  ) {
    return NextResponse.next();
  }

  // Watch party rooms are reachable by link: the room page and its API decide
  // who gets in (an account, or a guest who knows the room code).
  if (pathname.startsWith('/party/') || pathname.startsWith('/api/party/')) {
    return NextResponse.next();
  }

  // A watch party guest has no session but may load the media of the show
  // their room is playing; the routes check that (lib/media-access.ts).
  // Keep the cookie name in sync with GUEST_COOKIE in lib/party.ts.
  const guestMediaPath = ['/api/media/', '/api/img/', '/api/hls/', '/api/tracks/', '/api/avatar/'].some(prefix =>
    pathname.startsWith(prefix)
  );
  if (guestMediaPath && request.cookies.get('party_guest')?.value) {
    return NextResponse.next();
  }

  // Cheap first gate: no session cookie, no entry. The cookie's value is only
  // verified against the database by lib/auth.ts (getSession/requireSession),
  // which every data-returning route calls; the middleware can't do that.
  // Keep the name in sync with SESSION_COOKIE in lib/auth.ts.
  if (!request.cookies.get('session')?.value) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
