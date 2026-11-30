import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier and service-provider submissions are routed to management, not public business creation', async () => {
  const page = await read('../app/sell/page.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(page.includes('Suppliers and service providers do not publish listings directly'));
  assert.ok(page.includes('review every submission before it appears'));
  assert.ok(page.includes('WhatsAppButton'));
  assert.ok(migration.includes('CREATE POLICY ct_admin_only_businesses_insert'));
  assert.ok(migration.includes('CREATE POLICY ct_admin_only_businesses_update'));
});

test('public listing enrichment retains delivery capability without exposing supplier contact data', async () => {
  const [listings, view] = await Promise.all([
    read('../lib/listings.ts'),
    read('../supabase/migrations/20261027103500_business_delivery_requests_20261027.sql'),
  ]);
  assert.ok(listings.includes('businessDeliveryAvailable: Boolean(business?.delivery_available)'));
  assert.ok(listings.includes("from('marketplace_businesses')"));
  assert.ok(listings.includes('delivery_available'));
  assert.ok(view.includes('COALESCE(delivery_available, false) AS delivery_available'));
});

test('legacy manual delivery requests remain admin-coordinated and are not used for guest checkout', async () => {
  const [sql, button, adminQueue, adminPage, listing] = await Promise.all([
    read('../supabase/migrations/20261027103500_business_delivery_requests_20261027.sql'),
    read('../components/DeliveryRequestButton.tsx'),
    read('../components/ManualDeliveryRequests.tsx'),
    read('../app/admin/page.tsx'),
    read('../app/listing/[id]/page.tsx'),
  ]);
  assert.ok(sql.includes('ALTER TABLE public.delivery_service_requests ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('requester_id = (SELECT auth.uid())'));
  assert.ok(button.includes(".from('delivery_service_requests')"));
  assert.ok(adminQueue.includes('Private coordination notes'));
  assert.ok(adminPage.includes("tab === 'service-delivery'"));
  assert.ok(!listing.includes('DeliveryRequestButton'));
  assert.ok(!button.includes('createMarketplaceOrder'));
});
