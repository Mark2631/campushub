import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public catalogue navigation is buyer-first and has no seller entry point', async () => {
  const home = await read('../app/page.tsx');
  const card = await read('../components/ListingCard.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.match(home, /Shop by category/);
  assert.match(home, /categoryShelves/);
  assert.match(home, /Campus businesses/);
  assert.match(card, /listing\.condition/);
  assert.match(card, /listing\.description/);
  assert.match(card, /Sponsored/);
  assert.doesNotMatch(nav, /href: '\/sell'/);
  assert.doesNotMatch(nav, /href: '\/messages'/);
  assert.doesNotMatch(nav, /href: '\/profile'/);
  assert.match(nav, /label: 'Browse'/);
  assert.match(nav, /label: 'Orders'/);
  assert.match(nav, /label: 'Community'/);
});

test('management alone controls catalogue records and seller accounts are suspended without deletion', async () => {
  const managed = await read('../supabase/migrations/20261115103000_managed_marketplace_and_conversations.sql');
  const guest = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.match(managed, /CREATE TRIGGER listings_force_management_review/i);
  assert.match(managed, /SET posting_mode = 'admin_only'/);
  assert.match(guest, /UPDATE public\.profiles AS profile[\s\S]*?account_status = 'suspended'/i);
  assert.match(guest, /SELECT listing\.seller_id FROM public\.listings/i);
  assert.match(guest, /CREATE POLICY ct_admin_only_listings_insert[\s\S]*?public\.is_admin\(\)/i);
  assert.match(guest, /CREATE POLICY ct_admin_only_listings_update[\s\S]*?public\.is_admin\(\)/i);
  assert.match(guest, /CREATE POLICY ct_admin_only_businesses_insert[\s\S]*?public\.is_admin\(\)/i);
  assert.match(guest, /'community_posts'[\s\S]*?'community_comments'[\s\S]*?'community_reactions'[\s\S]*?'community_messages'/i);
  assert.doesNotMatch(guest, /DELETE FROM public\.profiles/i);
  assert.doesNotMatch(guest, /DELETE FROM public\.listings/i);
});

test('guest checkout creates a pending cash-on-delivery order and protects tracking with a secret token', async () => {
  const button = await read('../components/BuyOrderButton.tsx');
  const lookup = await read('../app/orders/page.tsx');
  const admin = await read('../components/AdminGuestOrders.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.match(button, /rpc\('create_guest_marketplace_order'/);
  assert.match(button, /p_tracking_token/);
  assert.match(button, /campus_collection/);
  assert.match(button, /delivery_requested/);
  assert.match(button, /Cash on delivery \/ collection/);
  assert.match(button, /No account required/);
  assert.match(lookup, /get_guest_marketplace_order_status/);
  assert.match(lookup, /Private tracking token/);
  assert.match(migration, /tracking_token_hash/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.get_guest_marketplace_order_status/i);
  assert.match(migration, /'pending_confirmation'/);
  assert.match(admin, /from\('guest_orders'\)/);
  assert.match(admin, /order_status/);
  assert.match(admin, /confirmed_total/);
  assert.match(admin, /WhatsApp buyer/);
  assert.match(admin, /Condition confirmed with supplier/);
});

test('supplier onboarding is management-led and buyers do not need profiles or seller dashboards', async () => {
  const supplier = await read('../app/sell/page.tsx');
  const profile = await read('../app/profile/page.tsx');
  const messages = await read('../app/messages/page.tsx');
  const header = await read('../components/Header.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.match(supplier, /Suppliers and service providers/);
  assert.match(supplier, /WhatsAppButton/);
  assert.match(profile, /redirect\('\/orders'\)/);
  assert.match(messages, /redirect\('\/help'\)/);
  assert.match(header, /href="\/wishlist"/);
  assert.match(header, /Admin sign in/);
  assert.doesNotMatch(nav, /Profile|Sell|Messages/);
});

test('public community reading remains available while all community publishing is admin-only', async () => {
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  const original = await read('../supabase/migrations/20261115103000_managed_marketplace_and_conversations.sql');
  const directory = await read('../app/community/page.tsx');
  assert.match(original, /SET posting_mode = 'admin_only'/);
  assert.match(migration, /CREATE POLICY %I ON public\.%I AS RESTRICTIVE FOR INSERT TO authenticated/i);
  assert.match(migration, /CREATE POLICY %I ON public\.%I AS RESTRICTIVE FOR UPDATE TO authenticated/i);
  assert.match(directory, /getCommunities/);
  assert.doesNotMatch(directory, /AuthPromptModal|handleFollow|Follow official/);
  const group = await read('../app/community/[groupId]/page.tsx');
  assert.match(group, /createCommunityPost/);
  assert.match(group, /isAdmin \?/);
  assert.doesNotMatch(group, /addCommunityComment|reactToCommunityPost|handleFollow/);
  assert.doesNotMatch(directory, /Request a community|createCommunityRequest/);
  assert.match(original, /REVOKE ALL ON FUNCTION public\.get_listing_seller_whatsapp/);
  assert.match(original, /GRANT EXECUTE ON FUNCTION public\.get_campustrader_whatsapp\(\) TO anon, authenticated/);
});

test('product pages do not expose seller identities or direct seller conversations', async () => {
  const listing = await read('../app/listing/[id]/page.tsx');
  const messageRoute = await read('../app/messages/[id]/page.tsx');
  assert.match(listing, /BuyOrderButton listingId=\{listing\.id\} listingTitle=\{listing\.title\}/);
  assert.match(listing, /WhatsAppButton listingId=\{listing\.id\} listingTitle=\{listing\.title\} label="Chat with me"/);
  assert.match(listing, /CampusTrader managed listing/);
  assert.doesNotMatch(listing, /MessageSellerButton/);
  assert.doesNotMatch(listing, /listing\.sellerName/);
  assert.match(messageRoute, /redirect\('\/help'\)/);
});

test('wishlist works without an authenticated account', async () => {
  const save = await read('../components/SaveListingButton.tsx');
  const page = await read('../app/wishlist/page.tsx');
  assert.match(save, /campustrader_guest_wishlist/);
  assert.doesNotMatch(save, /useUser|AuthPromptModal|supabase/);
  assert.match(page, /No account is required/);
  assert.match(page, /campustrader_guest_wishlist/);
});
