import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

function safeNext(value: string | null): string {
  if (
    value &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.startsWith('/login') &&
    !value.startsWith('/auth') &&
    !value.startsWith('/forgot-password')
  ) {
    return value;
  }
  return '/catalog';
}

function isPublicPath(pathname: string): boolean {
  if (
    pathname === '/'
    || pathname === '/manifest.webmanifest'
    || pathname === '/offline.html'
    || pathname === '/sw.js'
  ) {
    return true;
  }
  return (
    pathname === '/login' ||
    pathname.startsWith('/login/') ||
    pathname === '/forgot-password' ||
    pathname.startsWith('/forgot-password/') ||
    pathname === '/reset-password' ||
    pathname.startsWith('/reset-password/') ||
    pathname === '/auth' ||
    pathname.startsWith('/auth/') ||
    pathname === '/dev/sign-in' ||
    pathname.startsWith('/dev/sign-in/')
  );
}

function loginRedirect(request: NextRequest): URL {
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  url.searchParams.set('next', next);
  return url;
}

function withSessionCookies(
  sessionResponse: NextResponse,
  redirectResponse: NextResponse,
): NextResponse {
  for (const cookie of sessionResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }
  return redirectResponse;
}

function hasPkceVerifierCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some((cookie) => cookie.name.includes('-code-verifier'));
}

/**
 * Exchange an auth code (email confirm / recovery) before any browser client starts.
 * The verifier cookie is read from the request and the session is written
 * onto the redirect, so the code is only used once.
 */
export async function exchangeAuthCode(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get('code');
  const failure = new URL('/login', request.url);
  failure.searchParams.set('error', 'auth');

  if (!code) {
    return NextResponse.next({ request });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return NextResponse.redirect(failure);
  }

  const destination = new URL(safeNext(request.nextUrl.searchParams.get('next')), request.url);
  const response = NextResponse.redirect(destination);
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          request.cookies.set(name, value);
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const flowId = request.nextUrl.searchParams.get('sb_flow_id');
  const { error } = await supabase.auth.exchangeCodeForSession(
    code,
    flowId ? { flowId } : undefined,
  );
  if (error) {
    return NextResponse.redirect(failure);
  }
  return response;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const publicPath = isPublicPath(request.nextUrl.pathname);

  // A session refresh that finds a bad cookie clears every PKCE verifier.
  // Leave an in-flight email-confirm flow alone on the public sign-in pages.
  if (publicPath && hasPkceVerifierCookie(request)) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    if (!publicPath) {
      return NextResponse.redirect(loginRedirect(request));
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const user = data.user;

  if (!user && !publicPath) {
    return withSessionCookies(
      supabaseResponse,
      NextResponse.redirect(loginRedirect(request)),
    );
  }

  if (user && request.nextUrl.pathname === '/login') {
    const next = safeNext(request.nextUrl.searchParams.get('next'));
    return withSessionCookies(
      supabaseResponse,
      NextResponse.redirect(new URL(next, request.url)),
    );
  }

  // Signed-in home (incl. installed PWA start_url "/") → Catalog.
  // Signed-out users still get the marketing landing.
  if (user && request.nextUrl.pathname === '/') {
    return withSessionCookies(
      supabaseResponse,
      NextResponse.redirect(new URL('/catalog', request.url)),
    );
  }

  return supabaseResponse;
}
