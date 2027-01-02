import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('product cards no longer expose seller verification or account badges', async () => {
  const [card, detail] = await Promise.all([
    read('../components/ListingCard.tsx'),
    read('../app/listing/[id]/page.tsx'),
  ]);
  assert.doesNotMatch(card, /Verified student|Verified business|Student seller|Business seller|CampusTrader admin/);
  assert.doesNotMatch(detail, /Verified student|Verified business|Verified seller/);
  assert.ok(!detail.includes('>Admin<'));
});

test('administrator access is checked through the verified Auth user-ID RPC', async () => {
  const [page, auth] = await Promise.all([
    read('../app/admin/page.tsx'),
    read('../lib/admins.ts'),
  ]);
  assert.match(page, /if \(userLoading \|\| adminLoading\)/);
  assert.match(page, /if \(!isAdmin\)/);
  assert.match(auth, /supabase\.rpc\('is_admin'\)/);
  assert.doesNotMatch(auth, /\.from\('admins'\)[\s\S]*?\.eq\('email'/);
});

test('guest cash-on-delivery checkout is enabled while legacy payment and peer messaging remain disabled', async () => {
  const [orderRoute, messages, conversation, cart, sql] = await Promise.all([
    read('../app/orders/new/page.tsx'),
    read('../app/messages/page.tsx'),
    read('../app/messages/[id]/page.tsx'),
    read('../app/cart/page.tsx'),
    read('../supabase/migrations/20261208061720_retire_unreleased_checkout_and_fulfilment_rpcs.sql'),
  ]);
  assert.ok(orderRoute.includes("redirect('/cart')"));
  assert.ok(messages.includes("redirect('/orders')"));
  assert.ok(conversation.includes("redirect('/orders')"));
  assert.match(cart, /create_guest_cod_order_with_rewards/);
  assert.match(cart, /Place cash-on-delivery order/);
  assert.match(cart, /No account required/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.create_marketplace_order/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.request_order_payment/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.seller_accept_marketplace_order/i);
});

test('admin dashboard no longer exposes escrow and rider operations', async () => {
  const [page, sql] = await Promise.all([
    read('../app/admin/page.tsx'),
    read('../supabase/migrations/20261208061759_retire_legacy_admin_payment_and_rider_rpcs.sql'),
  ]);
  assert.match(page, /\['overview', 'users', 'businesses', 'listings', 'reports', 'communities'\]/);
  assert.match(page, /Businesses to review/);
  assert.match(page, /href="\/admin\/enquiries"/);
  assert.match(page, /href="\/admin\/catalogue"/);
  assert.match(page, /href="\/admin\/orders"/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_record_manual_payout/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.admin_verify_manual_payment/i);
});

test('supplier review and customer enquiry queues expose the information needed for manual operations', async () => {
  const [suppliers, enquiries] = await Promise.all([
    read('../app/admin/suppliers/page.tsx'),
    read('../app/admin/enquiries/page.tsx'),
  ]);
  assert.match(suppliers, /contact_phone/);
  assert.match(suppliers, /customerPrice/);
  assert.match(suppliers, /createSignedUrl/);
  assert.match(suppliers, /Approval does not automatically publish/);
  assert.match(enquiries, /profiles/);
  assert.match(enquiries, /phone_number/);
  assert.match(enquiries, /Internal note/);
  assert.match(enquiries, /Mark contacted/);
});
