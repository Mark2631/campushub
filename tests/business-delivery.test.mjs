import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier and service-provider submissions are routed to management, not public business creation', async () => {
  const page = await read('../app/sell/page.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.match(page, /Suppliers and service providers do not publish listings directly/);
  assert.match(page, /review every submission before it appears/);
  assert.match(page, /WhatsAppButton/);
  assert.match(migration, /CREATE POLICY ct_admin_only_businesses_insert/);
  assert.match(migration, /CREATE POLICY ct_admin_only_businesses_update/);
});

test('public listing enrichment retains the delivery capability flag without exposing supplier contact data', async () => {
  const [listings, view] = await Promise.all([
    read('../lib/listings.ts'),
    read('../supabase/migrations/20261027103500_business_delivery_requests_20261027.sql'),
  ]);
  assert.match(listings, /businessDeliveryAvailable: Boolean\\(business\\?\\.delivery_available\\)/);
  assert.match(listings, /marketplace_businesses'[\\s\\S]*?delivery_available/);
  assert.match(view, /COALESCE\\(delivery_available, false\\) AS delivery_available/);
});

test('manual delivery requests remain a separately stored admin-coordinated workflow', async () => {
  const [sql, button, adminQueue, adminPage] = await Promise.all([
    read('../supabase/migrations/20261027103500_business_delivery_requests_20261027.sql'),
    read('../components/DeliveryRequestButton.tsx'),
    read('../components/ManualDeliveryRequests.tsx'),
    read('../app/admin/page.tsx'),
  ]);
  assert.match(sql, /ALTER TABLE public\\.delivery_service_requests ENABLE ROW LEVEL SECURITY/i);
  assert.match(sql, /requester_id = \\(SELECT auth\\.uid\\(\\)\\)/i);
  assert.match(button, /\\.from\\('delivery_service_requests'\\)/);
  assert.match(adminQueue, /Private coordination notes/);
  assert.match(adminPage, /tab === 'service-delivery' && <ManualDeliveryRequests \\/>/);
  assert.doesNotMatch(button, /createMarketplaceOrder|submitManualPaymentReference/i);
});
