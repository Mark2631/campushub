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
  const sql = await read('../supabase/migrations/20261208055227_harden_admin_identity_and_authorization.sql');
  assert.match(sql, /user_id uuid REFERENCES auth\.users\(id\)/i);
  assert.match(sql, /a\.user_id = \(SELECT auth\.uid\(\)\)/i);
  assert.match(sql, /u\.email_confirmed_at IS NOT NULL/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.admin_set_user_role/i);
  assert.doesNotMatch(sql, /auth\.jwt\(\)\s*->>\s*'email'/i);
});

test('WhatsApp enquiry inserts are column-restricted and server-canonicalized', async () => {
  const sql = await read('../supabase/migrations/20261208055442_secure_order_enquiry_creation.sql');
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
  const sql = await read('../supabase/migrations/20261208055604_secure_supplier_submissions.sql');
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

test('admin promotions require a confirmed Auth user and use stable user IDs', async () => {
  const [migration, adminHelpers, provider] = await Promise.all([
    read('../supabase/migrations/20261208060527_require_verified_auth_user_for_admin_promotion.sql'),
    read('../lib/admin.ts'),
    read('../components/AppProvider.tsx'),
  ]);
  assert.match(migration, /SECURITY DEFINER/i);
  assert.match(migration, /target_auth_user\.email_confirmed_at IS NULL/i);
  assert.match(migration, /public\.is_admin\(\)/i);
  assert.match(adminHelpers, /rpc\('is_admin'\)/);
  assert.match(adminHelpers, /rpc\('admin_set_user_role'/);
  assert.doesNotMatch(adminHelpers, /admins'\)\.upsert\(\{ email/);
  assert.match(provider, /checkIsAdmin\(\)/);
  assert.doesNotMatch(provider, /searchParams\.get\(['"]access_token/);
});

test('legacy peer-to-peer messaging is inaccessible and routes to enquiries', async () => {
  const [migration, inbox, conversation, orderRoute, requestRoute] = await Promise.all([
    read('../supabase/migrations/20261208060928_disable_legacy_peer_to_peer_messaging.sql'),
    read('../app/messages/page.tsx'),
    read('../app/messages/[id]/page.tsx'),
    read('../app/orders/new/page.tsx'),
    read('../app/requests/[id]/page.tsx'),
  ]);
  assert.match(migration, /REVOKE ALL ON TABLE public\.conversations, public\.messages/i);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.notify_conversation_message/i);
  assert.match(inbox, /redirect\('\/orders'\)/);
  assert.match(conversation, /redirect\('\/orders'\)/);
  assert.match(orderRoute, /redirect\('\/cart'\)/);
  assert.match(requestRoute, /redirect\('\/request'\)/);
});

test('public marketplace profile projection never returns supplier phone numbers', async () => {
  const migration = await read('../supabase/migrations/20261208061026_remove_public_seller_phone_projection.sql');
  assert.match(migration, /NULL::text AS phone_number/i);
  assert.match(migration, /security_invoker = true/i);
});

test('unreleased buyer checkout, seller and rider RPCs are disabled', async () => {
  const [buyer, admin] = await Promise.all([
    read('../supabase/migrations/20261208061720_retire_unreleased_checkout_and_fulfilment_rpcs.sql'),
    read('../supabase/migrations/20261208061759_retire_legacy_admin_payment_and_rider_rpcs.sql'),
  ]);
  assert.match(buyer, /REVOKE ALL ON FUNCTION public\.create_marketplace_order/i);
  assert.match(buyer, /REVOKE ALL ON FUNCTION public\.request_order_payment/i);
  assert.match(buyer, /REVOKE ALL ON FUNCTION public\.seller_accept_marketplace_order/i);
  assert.match(buyer, /REVOKE ALL ON FUNCTION public\.rider_advance_delivery/i);
  assert.match(admin, /REVOKE ALL ON FUNCTION public\.admin_record_manual_payout/i);
  assert.match(admin, /REVOKE ALL ON FUNCTION public\.admin_verify_manual_payment/i);
});

test('admin demotion removes the administrator badge as well as database membership', async () => {
  const sql = await read('../supabase/migrations/20261208062149_clear_admin_badge_on_demotion.sql');
  assert.match(sql, /WHEN badge_type = 'admin'::public\.badge_type THEN 'none'::public\.badge_type/i);
  assert.match(sql, /DELETE FROM public\.admins WHERE user_id = target_user_id/i);
});

test('supplier submissions grant insert only on supplier-controlled columns', async () => {
  const sql = await read('../supabase/migrations/20261208062343_restrict_supplier_submission_insert_columns.sql');
  assert.match(sql, /REVOKE ALL ON TABLE public\.supplier_submissions FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /GRANT INSERT \([\s\S]*media_paths[\s\S]*\)\s+ON/i);
  assert.doesNotMatch(sql, /GRANT INSERT \([\s\S]*status|admin_note|customer_price/i);
});

test('verification documents remain private in a clean migration replay', async () => {
  const sql = await read('../supabase/migrations/20261208063700_secure_verification_media_private_bucket.sql');
  assert.match(sql, /UPDATE storage\.buckets[\s\S]*public = false/i);
  assert.match(sql, /DROP POLICY IF EXISTS "Users can view verification media"/i);
  assert.match(sql, /CREATE POLICY campustrader_verification_media_select_owner_admin/i);
  assert.match(sql, /OR \(SELECT public\.is_admin\(\)\)/i);
  assert.doesNotMatch(sql, /TO public/i);
});
