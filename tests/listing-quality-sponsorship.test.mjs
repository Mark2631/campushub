import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('physical product listings require real photos and useful specifications', async () => {
  const sell = await read('../app/sell/page.tsx');
  assert.match(sell, /Add at least one real photo of the product before publishing/);
  assert.match(sell, /Physical product listings must include at least one successfully uploaded real photo/);
  assert.match(sell, /Add useful product specifications/);
  assert.match(sell, /Description & product specifications/);
  assert.match(sell, /name="deliveryFee"/);
  assert.match(sell, /name="estimatedDelivery"/);
  assert.match(sell, /name="returnPolicy"/);
  assert.match(sell, /Add an estimated delivery time/);
  assert.match(sell, /Confirm that the product is currently available/);
  assert.match(sell, /Confirm that the listed price is current/);
  assert.match(sell, /Supplier confirmation/);
});

test('sponsored shelf follows two-day recent listings and uses an explicit badge', async () => {
  const [home, card, listings] = await Promise.all([
    read('../app/page.tsx'),
    read('../components/ListingCard.tsx'),
    read('../lib/listings.ts'),
  ]);
  assert.match(home, /currentTime - 2 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(home, /sectionBuckets\.sponsored/);
  assert.ok(home.indexOf('title="Recently Posted"') < home.indexOf('title="Featured \/ Sponsored"'));
  assert.match(card, /Sponsored/);
  assert.match(listings, /is_sponsored/);
  assert.match(listings, /sponsored_until/);
});

test('sponsored placements are fixed duration and restricted to administrators', async () => {
  const [migration, manager] = await Promise.all([
    read('../supabase/migrations/20261130120000_marketplace_listing_quality_sponsorship.sql'),
    read('../components/SponsoredListingManager.tsx'),
  ]);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS is_sponsored boolean NOT NULL DEFAULT false/);
  assert.match(migration, /public\.is_admin\(\)/);
  assert.match(migration, /guard_listing_sponsorship_fields/);
  assert.match(migration, /ONLY_ADMINS_CAN_CHANGE_SPONSORED_PLACEMENT/);
  assert.match(migration, /p_duration_days > 30/);
  assert.match(manager, /admin_set_listing_sponsorship/);
  assert.match(manager, /3 days/);
  assert.match(manager, /30 days/);
});

test('listing detail displays delivery terms and stock freshness', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  assert.match(detail, /Delivery, inspection & returns/);
  assert.match(detail, /getCheckoutConfig/);
  assert.match(detail, /stockNeedsConfirmation/);
  assert.match(detail, /SponsoredListingManager/);
});

test('stock save records a freshness confirmation timestamp', async () => {
  const manager = await read('../components/ListingInventoryManager.tsx');
  assert.match(manager, /last_stock_confirmed_at/);
  assert.match(manager, /Stock saved and reconfirmed/);
});
