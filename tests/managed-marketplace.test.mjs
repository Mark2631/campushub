import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public catalogue navigation is buyer-first', async () => {
  const home = await read('../app/page.tsx');
  const card = await read('../components/ListingCard.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.ok(home.includes('Shop by category'));
  assert.ok(home.includes('categoryShelves'));
  assert.ok(home.includes('Campus businesses'));
  assert.ok(card.includes('listing.condition'));
  assert.ok(card.includes('listing.description'));
  assert.ok(card.includes('Sponsored'));
  assert.ok(!nav.includes("href: '/sell'"));
  assert.ok(!nav.includes("href: '/messages'"));
  assert.ok(!nav.includes("href: '/profile'"));
  assert.ok(nav.includes("label: 'Browse'"));
  assert.ok(nav.includes("label: 'Orders'"));
  assert.ok(nav.includes("label: 'Community'"));
});

test('management alone controls catalogue records and seller accounts are suspended without deletion', async () => {
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(migration.includes("account_status = 'suspended'"));
  assert.ok(migration.includes('SELECT COALESCE(listing.seller_id, listing.user_id) FROM public.listings'));
  assert.ok(migration.includes('CREATE POLICY ct_admin_only_listings_insert'));
  assert.ok(migration.includes('CREATE POLICY ct_admin_only_listings_update'));
  assert.ok(migration.includes('CREATE POLICY ct_admin_only_businesses_insert'));
  assert.ok(migration.includes("'community_posts'"));
  assert.ok(migration.includes('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated'));
  assert.ok(!migration.includes('DELETE FROM public.profiles'));
  assert.ok(!migration.includes('DELETE FROM public.listings'));
  assert.ok(migration.includes('ADD COLUMN IF NOT EXISTS reviewed_at'));
});

test('guest checkout creates pending cash-on-delivery requests and protects order tracking', async () => {
  const button = await read('../components/BuyOrderButton.tsx');
  const lookup = await read('../app/orders/page.tsx');
  const admin = await read('../components/AdminGuestOrders.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.ok(button.includes("rpc('create_guest_marketplace_order'"));
  assert.ok(button.includes('p_tracking_token'));
  assert.ok(button.includes('campus_collection'));
  assert.ok(button.includes('delivery_requested'));
  assert.ok(button.includes('Cash on delivery / collection'));
  assert.ok(button.includes('deliveryAvailable'));
  assert.ok(button.includes('No account required'));
  assert.ok(lookup.includes('get_guest_marketplace_order_status'));
  assert.ok(lookup.includes('Private tracking token'));
  assert.ok(lookup.includes('campustrader_guest_orders'));
  assert.ok(migration.includes('tracking_token_hash'));
  assert.ok(migration.includes('CREATE OR REPLACE FUNCTION public.get_guest_marketplace_order_status'));
  assert.ok(migration.includes("'pending_confirmation'"));
  assert.ok(admin.includes(".from('guest_orders')"));
  assert.ok(admin.includes('confirmed_total'));
  assert.ok(admin.includes('WhatsApp buyer'));
  assert.ok(admin.includes('WhatsApp supplier'));
  assert.ok(admin.includes('supplier_contact_phone'));
  assert.ok(admin.includes('Condition confirmed with supplier'));
  assert.ok(admin.includes('Record the supplier contact number and a note confirming that management checked stock and the current price'));
});

test('supplier onboarding is management-led and customer profiles are retired', async () => {
  const supplier = await read('../app/sell/page.tsx');
  const profile = await read('../app/profile/page.tsx');
  const messages = await read('../app/messages/page.tsx');
  const header = await read('../components/Header.tsx');
  const nav = await read('../components/BottomNav.tsx');
  const settings = await read('../components/SettingsPanel.tsx');
  assert.ok(supplier.includes('Suppliers and service providers'));
  assert.ok(supplier.includes('WhatsAppButton'));
  assert.ok(profile.includes("redirect('/orders')"));
  assert.ok(messages.includes("redirect('/help')"));
  assert.ok(header.includes('Admin sign in'));
  assert.ok(nav.includes("label: 'Orders'"));
  assert.ok(!nav.includes('Profile'));
  assert.ok(!nav.includes('Sell'));
  assert.ok(!settings.includes('Manage account'));
  assert.ok(settings.includes('Supply products or advertise a service'));
});

test('community channels remain publicly readable and are read-only for non-admin users', async () => {
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  const directory = await read('../app/community/page.tsx');
  const group = await read('../app/community/[groupId]/page.tsx');
  const communityLib = await read('../lib/community.ts');
  assert.ok(migration.includes("'community_posts'"));
  assert.ok(migration.includes('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR INSERT TO authenticated'));
  assert.ok(directory.includes('getCommunities'));
  assert.ok(!directory.includes('AuthPromptModal'));
  assert.ok(!directory.includes('handleFollow'));
  assert.ok(group.includes('createCommunityPost'));
  assert.ok(group.includes('isAdmin ?'));
  assert.ok(!group.includes('addCommunityComment'));
  assert.ok(!group.includes('reactToCommunityPost'));
  assert.ok(!group.includes('handleFollow'));
  assert.ok(communityLib.includes(".eq('status', 'active')"));
});

test('product pages do not expose seller identities or direct seller conversations', async () => {
  const listing = await read('../app/listing/[id]/page.tsx');
  const messageRoute = await read('../app/messages/[id]/page.tsx');
  assert.ok(listing.includes('BuyOrderButton listingId={listing.id} listingTitle={listing.title}'));
  assert.ok(listing.includes('label="Chat with me"'));
  assert.ok(listing.includes('CampusTrader managed listing'));
  assert.ok(!listing.includes('MessageSellerButton'));
  assert.ok(!listing.includes('listing.sellerName'));
  assert.ok(messageRoute.includes("redirect('/help')"));
});

test('wishlist works without an authenticated account', async () => {
  const save = await read('../components/SaveListingButton.tsx');
  const page = await read('../app/wishlist/page.tsx');
  assert.ok(save.includes('campustrader_guest_wishlist'));
  assert.ok(!save.includes('useUser'));
  assert.ok(!save.includes('AuthPromptModal'));
  assert.ok(!save.includes('supabase'));
  assert.ok(page.includes('No account is required'));
  assert.ok(page.includes('campustrader_guest_wishlist'));
});
