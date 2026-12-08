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

test('WhatsApp enquiry inserts are column-restricted and server-canonicalized', async () => {
  const sql = await read('../supabase/migrations/20261208061000_secure_order_enquiry_creation.sql');
  const cart = await read('../app/cart/page.tsx');
  assert.match(sql, /GRANT INSERT \(user_id, idempotency_key, items, item_count, displayed_subtotal, currency\)/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION private\.canonicalize_whatsapp_order_enquiry/i);
  assert.match(sql, /NEW\.status := 'new'/i);
  assert.match(sql, /NEW\.admin_note := NULL/i);
  assert.match(sql, /JOIN public\.listings AS l/i);
  assert.match(sql, /l\.status = 'active'/i);
  assert.match(sql, /NEW\.displayed_subtotal := coalesce\(v_subtotal, 0\)/i);
  assert.match(cart, /rpc\('create_whatsapp_order_enquiry'/);
  assert.match(cart, /idempotencyKeyRef/);
  assert.doesNotMatch(cart, /from\('whatsapp_order_enquiries'\)\.insert/);
});

test('supplier submissions are persisted with private, owner/admin-scoped media', async () => {
  const sql = await read('../supabase/migrations/20261208062000_secure_supplier_submissions.sql');
  const form = await read('../app/sell/page.tsx');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.supplier_submissions/i);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /status = 'submitted'/i);
  assert.match(sql, /public\.is_admin\(\)/i);
  assert.match(sql, /VALUES \([\s\S]*'supplier-submissions',[\s\S]*false/i);
  assert.match(sql, /file_size_limit[\s\S]*8388608/i);
  assert.match(form, /from\('supplier-submissions'\)/);
  assert.match(form, /from\('supplier_submissions'\)\.insert/);
  assert.doesNotMatch(form, /navigator\.share/);
});
