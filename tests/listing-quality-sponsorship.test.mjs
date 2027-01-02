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

test('sponsored label is the only image overlay and condition is in product details', async () => {
  const card = await read('../components/ListingCard.tsx');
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
});

test('product detail uses managed cart flow and does not expose peer seller actions', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  assert.match(detail, /ListingVariantPurchase/);
  assert.match(detail, /ListingImageGallery/);
  assert.match(detail, /delivery_fee|estimated_delivery|return_policy/);
  assert.doesNotMatch(detail, /MessageSellerButton|WhatsAppButton|DeliveryRequestButton|ListingInventoryManager|Stock confirmation/);
});

test('guest cart items persist and checkout can be submitted without an account', async () => {
  const [cart, button, quickAdd, cartHelpers, header, nav] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../components/AddToCartButton.tsx'),
    read('../components/QuickAddButton.tsx'),
    read('../lib/cart.ts'),
    read('../components/Header.tsx'),
    read('../components/BottomNav.tsx'),
  ]);
  assert.match(cart, /create_guest_cod_order_with_rewards/);
  assert.doesNotMatch(cart, /Sign in or create a free account/);
  assert.match(cart, /writeCart/);
  assert.match(cartHelpers, /campustrader-cart/);
  assert.match(button, /readCart\(\)/);
  assert.match(button, /writeCart\(next\)/);
  assert.doesNotMatch(button, /useUser|if \(!user\)/);
  assert.match(button, /Added to cart|Add to cart/);
  assert.match(quickAdd, /readCart\(\)/);
  assert.match(quickAdd, /writeCart\(next\)/);
  assert.doesNotMatch(quickAdd, /useUser|if \(!user\)/);
  assert.ok(header.includes('href="/cart"'));
  assert.match(header, /aria-label="Shopping cart"/);
  assert.doesNotMatch(nav, /label: 'Cart'/);
  assert.doesNotMatch(nav, /label: 'Messages'/);
});

test('onboarding progress widget is removed from the storefront', async () => {
  const home = await read('../app/page.tsx');
  assert.doesNotMatch(home, /GettingStartedChecklist/);
});
