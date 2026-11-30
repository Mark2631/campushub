import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('management cannot publish a physical product without a real photo and useful details', async () => {
  const [admin, supplier] = await Promise.all([
    read('../app/admin/page.tsx'),
    read('../app/sell/page.tsx'),
  ]);
  assert.match(admin, /A physical product needs at least one real product photo/);
  assert.match(admin, /Add a useful product description with specifications/);
  assert.match(admin, /Confirm whether the product is new, pre-owned or refurbished/);
  assert.ok(supplier.includes('review every submission before it appears'));
  assert.ok(!supplier.includes('insertListing('));
});

test('active paid placements appear in a clearly labelled Sponsored shelf without a Featured label', async () => {
  const [home, card, listings] = await Promise.all([
    read('../app/page.tsx'),
    read('../components/ListingCard.tsx'),
    read('../lib/listings.ts'),
  ]);
  assert.match(home, /const sponsoredProducts = useMemo/);
  assert.match(home, /listing\.is_sponsored === true/);
  assert.match(home, /<h3 className="text-base font-bold text-slate-950 dark:text-white">Sponsored<\/h3>/);
  assert.match(card, /Sponsored/);
  assert.doesNotMatch(card, /Featured/);
  assert.match(listings, /is_sponsored/);
  assert.match(listings, /sponsored_until/);
  assert.match(listings, /last_stock_confirmed_at/);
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

test('listing detail displays delivery terms, stock freshness, specifications and return guidance', async () => {
  const [detail, listings] = await Promise.all([
    read('../app/listing/[id]/page.tsx'),
    read('../lib/listings.ts'),
  ]);
  assert.match(detail, /Delivery, inspection & returns/);
  assert.match(detail, /businessDeliveryAvailable/);
  assert.match(detail, /stockNeedsConfirmation/);
  assert.match(detail, /last_stock_confirmed_at/);
  assert.match(detail, /Product specifications/);
  assert.match(detail, /Returns & inspection/);
  assert.match(listings, /last_stock_confirmed_at, specifications, delivery_fee, estimated_delivery, return_policy/);
});

test('stock save records a freshness confirmation timestamp', async () => {
  const manager = await read('../components/ListingInventoryManager.tsx');
  assert.match(manager, /last_stock_confirmed_at/);
  assert.match(manager, /Stock saved and reconfirmed/);
});
