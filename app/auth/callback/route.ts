import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';

function getSafeRedirectPath(value: string | null, origin: string) {
  if (!value) return '/';

  try {
    const target = new URL(value, origin);
    if (value.includes(String.fromCharCode(92)) || target.origin !== origin || !target.pathname.startsWith('/') || target.pathname.startsWith('//')) return '/';
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return '/';
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.SUPABASE_ANON_KEY;

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const origin = requestUrl.origin;
  const code = requestUrl.searchParams.get('code');
  const providerError = requestUrl.searchParams.get('error_description') || requestUrl.searchParams.get('error');
  const nextPath = getSafeRedirectPath(requestUrl.searchParams.get('next'), origin);

  const redirectUrl = new URL(nextPath, origin);
  let response = NextResponse.redirect(redirectUrl);

  if (!code || !supabaseUrl || !supabaseKey) {
    const signInUrl = new URL('/signin', origin);
    signInUrl.searchParams.set(
      'error',
      providerError || (!code ? 'Auth callback did not include a session code.' : 'Authentication is temporarily unavailable.')
    );
    response.headers.set('Location', signInUrl.toString());
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        response = NextResponse.redirect(redirectUrl);
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    console.error('Auth callback exchange failed:', error?.message || 'No session returned.');
    const signInUrl = new URL('/signin', origin);
    signInUrl.searchParams.set('error', 'Sign-in could not be completed. Please try again.');
    response.headers.set('Location', signInUrl.toString());
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  }

  redirectUrl.searchParams.set('auth_callback', 'success');
  response.headers.set('Location', redirectUrl.toString());
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
