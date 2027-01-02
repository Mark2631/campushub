import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier product handoff goes directly to WhatsApp for admin review', async () => {
  const sell = await read('../app/sell/page.tsx');
  assert.match(sell, /Send your product to CampusTrader/);
  assert.match(sell, /campusTraderWhatsAppLink/);
  assert.match(sell, /attach authentic product photos or a short video/);
  assert.doesNotMatch(sell, /supplier_submissions|Sign in to submit an item/);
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

test('product detail supports videos, variations, similar products and verified reviews', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  assert.match(detail, /ListingImageGallery/);
  assert.match(detail, /listing\.video_url/);
  assert.match(detail, /ListingVariantPurchase/);
  assert.match(detail, /Similar products/);
  assert.match(detail, /verifiedReviews/);
  assert.match(detail, /Purchase-verified feedback/);
  assert.match(detail, /Cash on delivery/);
});

test('guest cart calculates discounts and submits COD checkout without authentication', async () => {
  const [cart, button, header, adminOrders, catalogue] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../components/AddToCartButton.tsx'),
    read('../components/Header.tsx'),
    read('../app/admin/orders/page.tsx'),
    read('../app/admin/catalogue/page.tsx'),
  ]);
  assert.match(cart, /create_guest_cod_order_with_rewards/);
  assert.match(cart, /Place cash-on-delivery order/);
  assert.match(cart, /Delivery/);
  assert.doesNotMatch(cart, /Friend referral code|Reward credit code|Your referral code/);
  assert.match(cart, /Continue on WhatsApp/);
  assert.match(button, /writeCart/);
  assert.doesNotMatch(cart, /Sign in or create a free account/);
  assert.match(adminOrders, /Guest COD orders/);
  assert.match(catalogue, /Managed catalogue/);
  assert.ok(header.includes('href="/cart"'));
});

test('onboarding progress widget is removed from the storefront', async () => {
  const home = await read('../app/page.tsx');
  assert.doesNotMatch(home, /GettingStartedChecklist/);
});
