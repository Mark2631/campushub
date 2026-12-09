import { createBrowserClient } from '@supabase/ssr';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error('CampusTrader configuration error: Supabase URL or public key is missing.');
}

// The browser client stores the PKCE verifier and session in cookies so the
// server callback can exchange the code without placing bearer tokens in URLs.
export const supabase = createBrowserClient(supabaseUrl, supabasePublishableKey);
