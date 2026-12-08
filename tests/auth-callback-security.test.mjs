import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Supabase auth callback exchanges PKCE code into cookies and never redirects bearer tokens', async () => {
  const [callback, browser, proxy] = await Promise.all([
    read('../app/auth/callback/route.ts'),
    read('../lib/supabase.ts'),
    read('../proxy.ts'),
  ]);

  assert.match(callback, /createServerClient/);
  assert.match(callback, /request\.cookies\.getAll\(\)/);
  assert.match(callback, /response\.cookies\.set/);
  assert.doesNotMatch(callback, /searchParams\.set\(['"]access_token/);
  assert.doesNotMatch(callback, /searchParams\.set\(['"]refresh_token/);
  assert.match(callback, /Cache-Control/);
  assert.match(browser, /createBrowserClient/);
  assert.doesNotMatch(browser, /createClient\(['"]|persistSession:\s*true/);
  assert.match(proxy, /auth\.getClaims\(\)/);
  assert.match(proxy, /Object\.entries\(headers/);
});

test('client profile synchronization never grants admin privileges based on an email address', async () => {
  const profiles = await read('../lib/profiles.ts');
  assert.doesNotMatch(profiles, /mwanginewton107@gmail\.com/);
  assert.doesNotMatch(profiles, /payload\.role\s*=\s*['"]admin/);
});

test('admin authorization migration binds membership to verified Auth user IDs', async () => {
  const sql = await read('../supabase/migrations/20261208060000_harden_admin_identity_and_authorization.sql');
  assert.match(sql, /user_id uuid REFERENCES auth\.users\(id\)/i);
  assert.match(sql, /a\.user_id = \(SELECT auth\.uid\(\)\)/i);
  assert.match(sql, /u\.email_confirmed_at IS NOT NULL/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.admin_set_user_role/i);
  assert.doesNotMatch(sql, /auth\.jwt\(\)\s*->>\s*'email'/i);
});
