import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier submission is persisted privately for administrator review', async () => {
  const [sell, migration] = await Promise.all([
    read('../app/sell/page.tsx'),
    read('../supabase/migrations/20261208055604_secure_supplier_submissions.sql'),
  ]);
  assert.match(sell, /Send an item to CampusTrader/);
  assert.match(sell, /from\('supplier_submissions'\)\.insert/);
  assert.match(sell, /from\('supplier-submissions'\)/);
  assert.match(sell, /Supplier asking price|Your asking price/);
  assert.match(sell, /Submit for review/);
  assert.match(sell, /Sign in to submit an item/);
  assert.doesNotMatch(sell, /navigator\.share|wa\.me\/254745706087/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.supplier_submissions/i);
  assert.match(migration, /public\.is_admin\(\)/i);
  assert.match(migration, /public\s*=\s*false/i);
});

test('sponsored placements appear in one dedicated shelf and are not duplicated in category shelves', async () => {
  const [card, home] = await Promise.all([
    read('../components/ListingCard.tsx'),
    read('../app/page.tsx'),
  ]);
  assert.match(home, /id="sponsored-shelf"/);
  assert.match(home, /Sponsored/);
  assert.match(home, /!isSponsoredPlacementActive\(listing\.is_sponsored, listing\.sponsored_until\)/);
  assert.match(home, /sponsoredListings\.map/);
  assert.match(card, /Sponsored/);
  assert.match(card, /Sponsored/);
  assert.match(card, /conditionLabel\(listing\.condition\)/);
  assert.doesNotMatch(card, /absolute left-2 top-2/);
  assert.doesNotMatch(card, /Verified student|Verified business|Student seller|Business seller/);
});

test('sponsored placements remain admin-controlled and time-limited', async () => {
  const [migration, manager] = await Promise.all([
    read('../supabase/migrations/20261130120536_marketplace_listing_quality_sponsorship_20261130.sql'),
    read('../components/SponsoredListingManager.tsx'),
  ]);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS is_sponsored boolean NOT NULL DEFAULT false/);
  assert.match(migration, /public\.is_admin\(\)/);
  assert.match(migration, /guard_listing_sponsorship_fields/);
  assert.match(migration, /ONLY_ADMINS_CAN_CHANGE_SPONSORED_PLACEMENT/);
  assert.match(migration, /p_duration_days > 30/);
  assert.match(manager, /admin_set_listing_sponsorship/);
  assert.match(manager, /Expired — not currently promoted/);
  assert.match(manager, /sponsoredUntil/);
  const freshness = await read('../lib/listingFreshness.ts');
  assert.match(freshness, /if \(!sponsoredUntil\) return false/);
});

test('product detail uses managed cart flow and does not expose peer seller actions', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  assert.match(detail, /AddToCartButton/);
  assert.match(detail, /ListingImageGallery/);
  assert.doesNotMatch(detail, /Delivery, inspection & returns|Delivery cost|Estimated delivery|Inspection & returns|CampusTrader-managed shopping/);
  assert.doesNotMatch(detail, /MessageSellerButton|WhatsAppButton|DeliveryRequestButton|ListingInventoryManager|Stock confirmation/);
});

test('cart is account-gated and persists cart contents locally', async () => {
  const [cart, button, header, nav] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../components/AddToCartButton.tsx'),
    read('../components/Header.tsx'),
    read('../components/BottomNav.tsx'),
  ]);
  assert.match(cart, /Sign in or create a free account/);
  assert.match(cart, /writeCart/);
  assert.match(button, /campustrader-cart/);
  assert.match(button, /signin\?next=/);
  assert.ok(header.includes('href="/cart"'));
  assert.match(header, /aria-label="Shopping cart"/);
  assert.doesNotMatch(nav, /label: 'Cart'/);
  assert.doesNotMatch(nav, /label: 'Messages'/);
});

test('onboarding progress widget is removed from the storefront', async () => {
  const home = await read('../app/page.tsx');
  assert.doesNotMatch(home, /GettingStartedChecklist/);
});
