import { supabase } from './supabase';
import { normalizeKenyanPhone } from './phoneValidation';

export async function signInWithPassword(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email, password });
}

export function getSafeRedirectPath(value?: string | null) {
  if (!value) return undefined;
  const candidate = String(value);
  if (candidate.includes(String.fromCharCode(92))) return undefined;

  try {
    const baseOrigin = 'https://campustrader.invalid';
    const target = new URL(candidate, baseOrigin);
    if (target.origin !== baseOrigin || !target.pathname.startsWith('/') || target.pathname.startsWith('//')) {
      return undefined;
    }
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return undefined;
  }
}

export async function signUpWithPassword(email: string, password: string, fullName: string, phone?: string, next?: string, institution: string = 'MUST') {
  const safeNext = getSafeRedirectPath(next);
  // Always use the origin the user is currently visiting. A stale development
  // redirect URL can make Supabase reject an otherwise valid signup in production.
  const redirectOrigin = typeof window !== 'undefined'
    ? window.location.origin
    : process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL || '';
  const redirectTo = redirectOrigin
    ? `${redirectOrigin}/auth/callback?mode=signin${safeNext ? `&next=${encodeURIComponent(safeNext)}` : ''}`
    : undefined;

  const normalizedPhone = phone?.trim() ? normalizeKenyanPhone(phone) : null;

  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        institution,
        ...(normalizedPhone ? { phone_number: normalizedPhone } : {}),
      },
      emailRedirectTo: redirectTo,
    },
  });
}

export async function signInWithGoogle(next?: string) {
  if (typeof window === 'undefined') {
    return { data: null, error: new Error('Google sign-in is only available in the browser.') };
  }

  const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
  const safeNext = getSafeRedirectPath(next);
  if (safeNext) {
    callbackUrl.searchParams.set('next', safeNext);
  }

  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callbackUrl.toString(),
    },
  });
}

export async function sendPasswordResetEmail(email: string) {
  if (typeof window === 'undefined') {
    return { data: {}, error: new Error('Password recovery is only available in the browser.') };
  }

  const callbackUrl = new URL(`${window.location.origin}/auth/callback`);
  callbackUrl.searchParams.set('next', '/reset-password');

  return supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: callbackUrl.toString(),
  });
}

export async function updatePassword(password: string) {
  return supabase.auth.updateUser({ password });
}

export async function getCurrentUser() {
  return supabase.auth.getUser();
}

export async function signOut() {
  return supabase.auth.signOut();
}
