import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Supabase clients never silently fall back to production or fake credentials', async () => {
  const [browser, server, config] = await Promise.all([
    read('../lib/supabase.ts'),
    read('../utils/supabase/server.ts'),
    read('../next.config.ts'),
  ]);
  for (const source of [browser, server, config]) {
    assert.ok(!source.includes('https://hnhhednibexcfwfizawy.supabase.co'));
  }
  assert.ok(browser.includes('if (!supabaseUrl || !supabaseAnonKey)'));
  assert.ok(server.includes('if (!url || !key)'));
  assert.ok(config.includes('if (!supabaseUrl || !supabasePublishableKey)'));
});

test('guest wishlist uses local storage and does not require customer authentication', async () => {
  const [save, page] = await Promise.all([
    read('../components/SaveListingButton.tsx'),
    read('../app/wishlist/page.tsx'),
  ]);
  assert.ok(save.includes('campustrader_guest_wishlist'));
  assert.ok(!save.includes('useUser'));
  assert.ok(!save.includes("from ''));
  assert.ok(page.includes('No account is required'));
});

test('guest checkout only accepts priced physical products and uses private order tracking', async () => {
  const [button, migration, listing, orders] = await Promise.all([
    read('../components/BuyOrderButton.tsx'),
    read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql'),
    read('../app/listing/[id]/page.tsx'),
    read('../app/orders/page.tsx'),
  ]);
  assert.ok(button.includes("rpc('create_guest_marketplace_order'"));
  assert.ok(button.includes('Cash on delivery / collection'));
  assert.ok(button.includes('No account required'));
  assert.ok(migration.includes("listing.listing_type = 'PHYSICAL_PRODUCT'"));
  assert.ok(migration.includes('tracking_token_hash'));
  assert.ok(migration.includes('CREATE OR REPLACE FUNCTION public.get_guest_marketplace_order_status'));
  assert.ok(listing.includes("listing.condition !== 'service'"));
  assert.ok(orders.includes('Private tracking token'));
  assert.ok(orders.includes('campustrader_guest_orders'));
});

test('guest order admin desk requires supplier confirmation before progressing an order', async () => {
  const [admin, migration, page] = await Promise.all([
    read('../components/AdminGuestOrders.tsx'),
    read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql'),
    read('../app/admin/page.tsx'),
  ]);
  assert.ok(admin.includes('WhatsApp buyer'));
  assert.ok(admin.includes('Final total payable'));
  assert.ok(admin.includes('Condition confirmed with supplier'));
  assert.ok(admin.includes('Confirmed collection point / delivery details'));
  assert.ok(admin.includes('Before confirming or progressing this order'));
  assert.ok(migration.includes('confirmed_total'));
  assert.ok(migration.includes('confirmed_condition'));
  assert.ok(page.includes("tab === 'guest-orders'"));
});

test('seller accounts are suspended and historical seller data is retained', async () => {
  const sql = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(sql.includes("account_status = 'suspended'"));
  assert.ok(sql.includes('UPDATE public.listings AS listing'));
  assert.ok(sql.includes("status = 'hidden'::public.listing_status"));
  assert.ok(!sql.includes('DELETE FROM public.profiles'));
  assert.ok(!sql.includes('DELETE FROM public.listings'));
});

test('catalogue writes and inventory changes are management-only', async () => {
  const sql = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(sql.includes('CREATE POLICY ct_admin_only_listings_insert'));
  assert.ok(sql.includes('CREATE POLICY ct_admin_only_listings_update'));
  assert.ok(sql.includes('CREATE POLICY ct_admin_only_businesses_insert'));
  assert.ok(sql.includes('CREATE POLICY ct_admin_only_businesses_update'));
  assert.ok(sql.includes('ADMIN_REQUIRED'));
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION public.set_listing_inventory'));
});

test('communities are public to read and management-controlled to publish', async () => {
  const [sql, directory, group] = await Promise.all([
    read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql'),
    read('../app/community/page.tsx'),
    read('../app/community/[groupId]/page.tsx'),
  ]);
  assert.ok(sql.includes("ALTER COLUMN posting_mode SET DEFAULT 'admin_only'"));
  assert.ok(sql.includes("UPDATE public.community_posts AS post"));
  assert.ok(sql.includes("SET status = 'hidden'"));
  assert.ok(sql.includes('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated'));
  assert.ok(directory.includes('Public reading'));
  assert.ok(!directory.includes('AuthPromptModal'));
  assert.ok(!directory.includes('handleFollow'));
  assert.ok(group.includes('createCommunityPost'));
  assert.ok(group.includes('isAdmin ?'));
  assert.ok(!group.includes('addCommunityComment'));
  assert.ok(!group.includes('reactToCommunityPost'));
});

test('services have a public directory and are enquiry-only rather than checkout products', async () => {
  const [services, listing, home] = await Promise.all([
    read('../app/services/page.tsx'),
    read('../app/listing/[id]/page.tsx'),
    read('../app/page.tsx'),
  ]);
  assert.ok(services.includes("SERVICE_ENQUIRY"));
  assert.ok(services.includes('Contact management to confirm provider availability'));
  assert.ok(listing.includes('Enquire about this service'));
  assert.ok(!home.includes("category !== 'Services'") === false || home.includes('Explore campus services'));
  assert.ok(home.includes('href="/services"'));
});

test('supplier onboarding is an enquiry route, not a seller dashboard', async () => {
  const [supplier, profile, messages, nav, settings, header] = await Promise.all([
    read('../app/sell/page.tsx'),
    read('../app/profile/page.tsx'),
    read('../app/messages/page.tsx'),
    read('../components/BottomNav.tsx'),
    read('../components/SettingsPanel.tsx'),
    read('../components/Header.tsx'),
  ]);
  assert.ok(supplier.includes('Suppliers and service providers do not publish listings directly'));
  assert.ok(supplier.includes('WhatsAppButton'));
  assert.ok(profile.includes("redirect('/orders')"));
  assert.ok(messages.includes("redirect('/help')"));
  assert.ok(!nav.includes("href: '/sell'"));
  assert.ok(!nav.includes('Profile'));
  assert.ok(!settings.includes('Manage account'));
  assert.ok(settings.includes('Supply products or advertise a service'));
  assert.ok(header.includes('Admin sign in'));
});

test('public catalogue cards retain condition and a single Sponsored label', async () => {
  const card = await read('../components/ListingCard.tsx');
  assert.ok(card.includes('listing.condition'));
  assert.ok(card.includes('Sponsored'));
  assert.ok(!card.includes('Featured'));
  assert.ok(card.includes('CampusTrader catalogue'));
});

test('listing price display never labels missing or zero prices as free', async () => {
  const [card, detail, listingLib] = await Promise.all([
    read('../components/ListingCard.tsx'),
    read('../app/listing/[id]/page.tsx'),
    read('../lib/listings.ts'),
  ]);
  assert.ok(card.includes('Price on enquiry'));
  assert.ok(detail.includes('Price on enquiry'));
  assert.ok(!card.includes("'Free'"));
  assert.ok(!detail.includes("'Free'"));
  assert.ok(listingLib.includes('const price = parsedPrice === 0 ? null : parsedPrice;'));
});

test('admin suspension is enforced by the existing session provider', async () => {
  const provider = await read('../components/AppProvider.tsx');
  assert.ok(provider.includes("profile.account_status === 'suspended'"));
  assert.ok(provider.includes('supabase.auth.signOut()'));
});

test('site metadata describes the managed marketplace rather than peer-to-peer selling', async () => {
  const layout = await read('../app/layout.tsx');
  assert.ok(layout.includes('A managed campus marketplace in Kenya'));
  assert.ok(!layout.includes('Browse student listings or post a request'));
  const services = await read('../app/services/page.tsx');
  assert.ok(services.includes('Managed services directory'));
});

test('legacy authenticated marketplace checkout is no longer executable', async () => {
  const sql = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(sql.includes("p.proname = 'create_marketplace_order'"));
  assert.ok(sql.includes('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.create_guest_marketplace_order'));
});

test('official CampusTrader brand and PNG favicon remain consistent', async () => {
  const [logo, mark, layout, manifestText, renderer] = await Promise.all([
    read('../components/Logo.tsx'),
    read('../components/BrandMark.tsx'),
    read('../app/layout.tsx'),
    read('../public/manifest.webmanifest'),
    read('../lib/pwaIcon.tsx'),
  ]);
  const manifest = JSON.parse(manifestText);
  assert.ok(logo.includes('BrandMark'));
  assert.ok(mark.includes('campustrader-mark-gradient'));
  assert.ok(layout.includes("url: '/favicon.png'"));
  assert.equal(manifest.icons.find((icon) => icon.sizes === '192x192')?.src, '/pwa-icon/192');
  assert.ok(renderer.includes('ImageResponse'));
});
