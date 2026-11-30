import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('managed product pages do not expose individual seller identities', async () => {
  const [card, detail] = await Promise.all([
    read('../components/ListingCard.tsx'),
    read('../app/listing/[id]/page.tsx'),
  ]);
  assert.ok(card.includes('listing.condition'));
  assert.ok(!card.includes('listing.sellerName'));
  assert.ok(detail.includes('CampusTrader managed listing'));
  assert.ok(!detail.includes('listing.sellerName'));
  assert.ok(!detail.includes('MUST community account'));
});

test('admin dashboard waits for authorization and denies non-admin sessions', async () => {
  const [page, auth] = await Promise.all([
    read('../app/admin/page.tsx'),
    read('../lib/admins.ts'),
  ]);
  assert.match(page, /if \(userLoading \|\| adminLoading\)/);
  assert.match(page, /if \(!isAdmin\)/);
  assert.match(auth, /\.from\('admins'\)/);
  assert.match(auth, /\.eq\('email', normalizedEmail\)/);
});

test('buyer and seller order actions use backend-authoritative RPCs', async () => {
  const orders = await read('../lib/orders.ts');
  for (const rpc of [
    'create_marketplace_order',
    'buyer_confirm_order_receipt',
    'seller_accept_marketplace_order',
    'seller_decline_marketplace_order',
    'cancel_marketplace_order',
    'open_order_dispute',
  ]) {
    assert.ok(orders.includes(rpc), `Expected order workflow RPC: ${rpc}`);
  }
  assert.match(orders, /p_idempotency_key: input\.idempotencyKey/);
  assert.match(orders, /p_payment_option: input\.paymentPreference === 'protected' \? 'CAMPUS_TRADER_PROTECTED' : 'DIRECT'/);
});

test('admin escrow controls separate dispute decisions from real money movement', async () => {
  const [desk, orders] = await Promise.all([
    read('../components/AdminTransactionDesk.tsx'),
    read('../lib/orders.ts'),
  ]);
  assert.match(desk, /adminResolveOrderDispute\(dispute\.id, disputeDecision, disputeNote\.trim\(\)\)/);
  assert.match(desk, /does not send a refund or payout/);
  assert.match(desk, /admin_record_manual_payout/);
  assert.match(desk, /adminRecordManualRefund/);
  assert.match(orders, /admin_resolve_order_dispute/);
  assert.match(orders, /admin_record_manual_refund/);
});

test('admin delivery assignment requires rider details and an auditable operator note', async () => {
  const desk = await read('../components/AdminTransactionDesk.tsx');
  assert.match(desk, /if \(!operatorNote\)/);
  assert.match(desk, /if \(requiresRider && \(!riderName \|\| !riderPhone\)\)/);
  assert.match(desk, /normalizeKenyanPhone\(rawRiderPhone\)/);
  assert.match(desk, /adminUpdateManualDelivery\(/);
  assert.match(desk, /deliveryState: draft\.deliveryState/);
});

test('service-delivery requests remain separate from checkout and are institution-scoped', async () => {
  const [button, sql] = await Promise.all([
    read('../components/DeliveryRequestButton.tsx'),
    read('../supabase/migrations/20261027103500_business_delivery_requests_20261027.sql'),
  ]);
  assert.match(button, /\.from\('delivery_service_requests'\)/);
  assert.match(button, /No rider has been booked and no payment has been made/);
  assert.match(sql, /requester_id = \(SELECT auth\.uid\(\)\)/i);
  assert.match(sql, /private\.current_active_institution_id\(\)/i);
  assert.match(sql, /COALESCE\(public\.is_admin\(\), false\)/i);
});
