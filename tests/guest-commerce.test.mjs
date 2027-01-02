import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('guest checkout sends product identifiers and quantities, never trusts browser prices', async () => {
  const [cart, migration] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../supabase/migrations/20270101184146_managed_commerce_guest_cod_catalogue.sql'),
  ]);
  assert.match(cart, /create_guest_cod_order_with_rewards/);
  assert.match(cart, /listing_id: item\.id/);
  assert.match(cart, /quantity: item\.quantity/);
  assert.doesNotMatch(cart, /p_total_amount|p_unit_price|p_price:/);
  assert.match(migration, /from public\.listings/);
  assert.match(migration, /v_listing\.price/);
  assert.match(migration, /INSUFFICIENT_STOCK/);
});

test('guest order records are private and admin access is guarded', async () => {
  const [migration, orders] = await Promise.all([
    read('../supabase/migrations/20270101184146_managed_commerce_guest_cod_catalogue.sql'),
    read('../app/admin/orders/page.tsx'),
  ]);
  assert.match(migration, /alter table private\.guest_cod_orders enable row level security/i);
  assert.match(migration, /revoke all on private\.guest_cod_orders, private\.guest_cod_order_items/i);
  assert.match(migration, /auth\.uid\(\) is null or not coalesce\(public\.is_admin\(\), false\)/);
  assert.match(orders, /admin_list_guest_cod_orders/);
  assert.match(orders, /admin_update_guest_cod_order/);
  const dashboard = await read('../app/admin/page.tsx');
  assert.match(dashboard, /href="\/admin\/orders"/);
  assert.match(dashboard, /href="\/admin\/catalogue"/);
});

test('checkout calculates original subtotal, discounts and delivery charge from the database', async () => {
  const [cart, migration] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../supabase/migrations/20270101185614_calculate_order_delivery_charge_from_catalogue.sql'),
  ]);
  assert.match(cart, /deliveryFeeEstimate/);
  assert.match(cart, /Total payable|Provisional total/);
  assert.match(migration, /coalesce\(v_listing\.compare_at_price, v_listing\.price\)/);
  assert.match(migration, /v_delivery_fee := greatest\(v_delivery_fee, v_listing\.delivery_fee\)/);
  assert.match(migration, /delivery_fee_pending/);
});

test('customer checkout uses ordinary site sharing instead of referral codes or reward points', async () => {
  const [cart, share, admin, review] = await Promise.all([
    read('../app/cart/page.tsx'),
    read('../components/ShareCampusTrader.tsx'),
    read('../app/admin/orders/page.tsx'),
    read('../app/review/[token]/page.tsx'),
  ]);
  assert.match(cart, /p_referral_code: null/);
  assert.match(cart, /p_reward_code: null/);
  assert.doesNotMatch(cart, /Friend referral code|Reward credit code|order\.share_code/);
  assert.match(cart, /Continue on WhatsApp/);
  assert.match(cart, /wa\.me\/254753092312/);
  assert.match(share, /wa\.me\/\?text=/);
  assert.match(share, /https:\/\/campustrader\.co\.ke/);
  assert.match(review, /ShareCampusTrader/);
  assert.doesNotMatch(admin, /Send KSh 100 reward to referrer|Customer share code/);
});

test('completed and cancelled guest orders update stock transactionally and the admin catalogue shows live counts', async () => {
  const [migration, orders, catalogue] = await Promise.all([
    read('../supabase/migrations/20270101184856_customer_referrals_and_completion_rewards.sql'),
    read('../app/admin/orders/page.tsx'),
    read('../app/admin/catalogue/page.tsx'),
  ]);
  assert.match(migration, /p_status = 'completed' and v_order\.status <> 'completed'/);
  assert.match(migration, /sold_quantity = sold_quantity \+ v_item\.quantity/);
  assert.match(migration, /reserved_quantity = greatest\(0, reserved_quantity - v_item\.quantity\)/);
  assert.match(orders, /Sold quantities have been deducted from stock automatically/);
  assert.match(orders, /Reserved quantities have been released back to available stock/);
  assert.match(catalogue, /Available \{available\} · Reserved \{item\.stock_reserved\} · Sold \{item\.stock_sold\}/);
});

test('reviews are accepted once and only for completed guest purchases', async () => {
  const [reviewPage, migration] = await Promise.all([
    read('../app/review/[token]/page.tsx'),
    read('../supabase/migrations/20270101185032_verified_guest_purchase_reviews.sql'),
  ]);
  assert.match(migration, /o\.status = 'completed'/);
  assert.match(migration, /order_item_id uuid not null unique/);
  assert.match(migration, /REVIEW_ALREADY_SUBMITTED/);
  assert.match(reviewPage, /submit_verified_product_review/);
  assert.match(reviewPage, /Verified purchase review/);
  assert.match(reviewPage, /ShareCampusTrader/);
});

test('admin catalogue supports secure media uploads, variations, similar products and inventory', async () => {
  const [catalogue, migration] = await Promise.all([
    read('../app/admin/catalogue/page.tsx'),
    read('../supabase/migrations/20270101184201_harden_managed_listing_admin_rpc.sql'),
  ]);
  assert.match(catalogue, /uploadPublicFile/);
  assert.match(catalogue, /storageBuckets\.listingMedia/);
  assert.match(catalogue, /uploadProductVideo/);
  assert.match(catalogue, /product_variants/);
  assert.match(catalogue, /toggleSimilarListing/);
  assert.match(catalogue, /Set total stock|Total stock/);
  assert.match(migration, /public\.is_admin\(\)/);
});

test('Meru and Meru University landing pages use the active canonical domain', async () => {
  const [meru, university, sitemap] = await Promise.all([
    read('../app/meru/page.tsx'),
    read('../app/meru-university/page.tsx'),
    read('../app/sitemap.ts'),
  ]);
  assert.match(meru, /canonical: 'https:\/\/campustrader\.co\.ke\/meru'/);
  assert.match(university, /canonical: 'https:\/\/campustrader\.co\.ke\/meru-university'/);
  assert.match(meru, /second-hand and refurbished products/i);
  assert.match(university, /Meru University marketplace/i);
  assert.match(sitemap, /\$\{siteUrl\}\/meru-university/);
});

test('GA4 and Search Console integrations are optional and do not hardcode measurement credentials', async () => {
  const [analytics, layout] = await Promise.all([
    read('../components/GoogleAnalytics.tsx'),
    read('../app/layout.tsx'),
  ]);
  assert.match(analytics, /NEXT_PUBLIC_GA_MEASUREMENT_ID/);
  assert.match(analytics, /G-\[A-Z0-9\]/);
  assert.match(layout, /GoogleAnalytics/);
  assert.match(layout, /NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION/);
  assert.doesNotMatch(analytics, /G-[A-Z0-9]{8,}/);
});

test('public catalogue RLS hides exhausted managed inventory and reveals it again after stock is released', async () => {
  const migration = await read('../supabase/migrations/20270102121515_hide_unavailable_inventory_from_public_catalogue.sql');
  assert.match(migration, /create or replace function private\.listing_has_available_stock/i);
  assert.match(migration, /total_quantity - inventory\.reserved_quantity - inventory\.sold_quantity <= 0/i);
  assert.match(migration, /campustrader_public_active_listings_read[\s\S]*private\.listing_has_available_stock\(id\)/i);
  assert.match(migration, /campustrader_authenticated_listing_read[\s\S]*private\.listing_has_available_stock\(id\)/i);
  assert.match(migration, /to anon/);
  assert.match(migration, /to authenticated/);
  assert.match(migration, /revoke all on function public\.create_whatsapp_order_enquiry\(text, jsonb\) from anon, authenticated/i);
});
