import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier submission remains private while the admin can edit and publish a public catalogue listing', async () => {
  const [form, admin, migration, intakeMigration] = await Promise.all([
    read('../app/sell/page.tsx'),
    read('../app/admin/suppliers/page.tsx'),
    read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql'),
    read('../supabase/migrations/20261212190000_supplier_upload_completion_and_whatsapp_consent.sql'),
  ]);
  assert.match(form, /from\('supplier_submissions'\)\.insert/);
  assert.match(form, /Description <span[^>]*>\(optional\)/i);
  assert.match(form, /Add at least one clear product photo/);
  assert.match(form, /finalize_supplier_submission/);
  assert.match(form, /media_ready: false/);
  assert.match(form, /whatsapp_opt_in: whatsappOptIn/);
  assert.match(admin, /from\('supplier-submissions'\)\.download/);
  assert.match(admin, /from\('listing-media'\)\.upload/);
  assert.match(admin, /admin_publish_supplier_submission/);
  assert.match(admin, /mediaSelection/);
  assert.match(admin, /Include photo/);
  assert.match(admin, /Public product title/);
  assert.match(admin, /CampusTrader public price/);
  assert.match(admin, /Reason sent to supplier/);
  assert.match(admin, /Open WhatsApp update/);
  assert.match(admin, /row\.whatsapp_opt_in && waNumber/);
  assert.match(admin, /row\.status === 'reviewing'/);
  assert.match(migration, /published_listing_id/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.supplier_submission_admin_notes/i);
  assert.match(migration, /ALTER TABLE public\.supplier_submissions DROP COLUMN IF EXISTS admin_note/i);
  assert.match(admin, /from\('supplier_submission_admin_notes'\)/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.admin_publish_supplier_submission/i);
  assert.match(migration, /CUSTOMER_PRICE_BELOW_SUPPLIER_PRICE/);
  assert.match(migration, /CREATE TRIGGER notify_supplier_submission_intake/);
  assert.match(intakeMigration, /finalize_supplier_submission/);
  assert.match(intakeMigration, /SUPPLIER_PHOTOS_NOT_READY/);
  assert.match(intakeMigration, /media_ready boolean NOT NULL DEFAULT true/);
  assert.match(intakeMigration, /IF NEW\.media_ready IS NOT TRUE/);
  assert.match(intakeMigration, /AFTER UPDATE OF media_ready/);
  assert.match(intakeMigration, /NEW\.status NOT IN \('reviewing','approved','rejected'\)/);
  assert.match(migration, /CREATE TRIGGER notify_supplier_submission_decision/);
  assert.match(migration, /listings_insert_owner_or_admin/);
  assert.match(migration, /NEW\.user_id = auth\.uid\(\)/);
  assert.match(migration, /auth\.uid\(\),\s*v_submission\.supplier_id/);
  assert.match(migration, /campustrader_admin_listing_media_insert/);
});

test('supplier decision notifications are delivered in-app and WhatsApp handoff is explicit', async () => {
  const [migration, intakeMigration, header, admin] = await Promise.all([
    read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql'),
    read('../supabase/migrations/20261212190000_supplier_upload_completion_and_whatsapp_consent.sql'),
    read('../components/Header.tsx'),
    read('../app/admin/suppliers/page.tsx'),
  ]);
  assert.match(migration, /private\.notify_supplier_submission_decision/);
  assert.match(migration, /supplier_submission_decision/);
  assert.match(migration, /Your item is now live on CampusTrader/);
  assert.match(migration, /was not approved/);
  assert.match(intakeMigration, /Your CampusTrader item is being reviewed/);
  assert.match(header, /Review supplier submission/);
  assert.match(admin, /https:\/\/wa\.me\//);
});

test('customer concierge requests are persisted before the WhatsApp handoff', async () => {
  const [form, admin, migration, dashboard] = await Promise.all([
    read('../app/request/page.tsx'),
    read('../app/admin/requests/page.tsx'),
    read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql'),
    read('../app/admin/page.tsx'),
  ]);
  assert.match(form, /rpc\('create_concierge_request'/);
  assert.match(form, /Save request & continue in WhatsApp/);
  assert.match(form, /Request reference:/);
  assert.match(admin, /from\('item_requests'\)/);
  assert.match(admin, /from\('item_request_contacts'\)/);
  assert.match(admin, /Mark contacted/);
  assert.match(admin, /Continue in WhatsApp/);
  assert.match(dashboard, /href="\/admin\/requests"/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.item_request_contacts/i);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.create_concierge_request/i);
  assert.match(migration, /SECURITY INVOKER/);
  assert.match(migration, /item_requests_guest_insert/);
  assert.match(migration, /item_request_contacts_owner_insert/);
  assert.match(migration, /item_requests_status_check[\s\S]*contacted/);
  assert.match(migration, /REQUEST_RATE_LIMITED/);
  assert.match(migration, /private\.enforce_concierge_contact_rate_limit/);
  assert.match(migration, /private\.notify_admins_of_item_request/);
  assert.match(migration, /CREATE TRIGGER notify_admins_of_item_request/);
  assert.match(migration, /CREATE TRIGGER enforce_concierge_contact_rate_limit/);
  assert.match(migration, /admin_item_request/);
});

test('customer contact details are separated from publicly readable request descriptions', async () => {
  const [migration, admin] = await Promise.all([
    read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql'),
    read('../app/admin/requests/page.tsx'),
  ]);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.item_request_admin_notes/i);
  assert.match(migration, /item_request_admin_notes_admin_all/);
  assert.doesNotMatch(migration, /ALTER TABLE public\.item_requests[\s\S]*ADD COLUMN IF NOT EXISTS admin_note/);
  assert.match(admin, /from\('item_request_admin_notes'\)/);
  assert.match(migration, /ALTER TABLE public\.item_request_contacts ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON public\.item_request_contacts FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /user_id = \(SELECT auth\.uid\(\)\) OR COALESCE\(\(SELECT public\.is_admin\(\)\), false\)/);
  assert.match(migration, /contact_phone text NOT NULL CHECK/);
});

test('admin notifications route directly to supplier and customer review queues', async () => {
  const [header, provider, migration] = await Promise.all([
    read('../components/Header.tsx'),
    read('../components/AppProvider.tsx'),
    read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql'),
  ]);
  assert.match(header, /notification\.type === 'admin_supplier_submission'/);
  assert.match(header, /href="\/admin\/suppliers"/);
  assert.match(header, /notification\.type === 'admin_item_request'/);
  assert.match(header, /href="\/admin\/requests"/);
  assert.match(provider, /postgres_changes/);
  assert.match(provider, /table: 'notifications'/);
  assert.match(migration, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.notifications/);
  assert.match(migration, /admin_supplier_submission/);
  assert.match(migration, /admin_item_request/);
});

test('admin routes require a verified Supabase claim and an administrator database check', async () => {
  const [proxy, config] = await Promise.all([
    read('../proxy.ts'),
    read('../next.config.ts'),
  ]);
  assert.match(proxy, /auth\.getClaims\(\)/);
  assert.match(proxy, /supabase\.rpc\('is_admin'\)/);
  assert.match(proxy, /NextResponse\.redirect/);
  assert.match(proxy, /nonce-/);
  assert.match(proxy, /Content-Security-Policy/);
  assert.match(proxy, /object-src 'none'/);
  assert.doesNotMatch(config, /Content-Security-Policy-Report-Only/);
});

test('request read policies are consolidated without removing admin cross-campus access', async () => {
  const migration = await read('../supabase/migrations/20261212170000_ct_supplier_and_request_admin_workflows.sql');
  assert.match(migration, /DROP POLICY IF EXISTS hardening_requests_select_scoped/);
  assert.match(migration, /DROP POLICY IF EXISTS "Admins can view all item requests"/);
  assert.match(migration, /COALESCE\(\(SELECT public\.is_admin\(\)\), false\)/);
  assert.match(migration, /item_requests_update_owner_or_admin/);
  assert.match(migration, /listings_insert_owner_or_admin/);
  assert.match(migration, /profiles_read_owner_or_admin/);
});


test('homepage has no permanent concierge banner while the request workflow remains available', async () => {
  const [home, request] = await Promise.all([
    read('../app/page.tsx'),
    read('../app/request/page.tsx'),
  ]);
  assert.doesNotMatch(home, /Need a hand|CampusTrader concierge|showHomeActions|campustrader-home-actions-dismissed/);
  assert.match(home, /role="dialog"/);
  assert.match(home, /campustrader-concierge-popup-dismissed/);
  assert.match(request, /create_concierge_request/);
});

test('admin listing operations include hidden and sold records and expose sponsorship controls', async () => {
  const [adminLib, adminPage, manager, freshness] = await Promise.all([
    read('../lib/admin.ts'),
    read('../app/admin/page.tsx'),
    read('../components/SponsoredListingManager.tsx'),
    read('../lib/listingFreshness.ts'),
  ]);
  assert.match(adminLib, /is_sponsored, sponsored_until/);
  assert.match(adminLib, /\['active', 'reported', 'hidden', 'sold'\]/);
  assert.match(adminPage, /SponsoredListingManager/);
  assert.match(manager, /sponsoredUntil/);
  assert.match(manager, /Expired — not currently promoted/);
  assert.match(freshness, /if \(!sponsoredUntil\) return false/);
});
