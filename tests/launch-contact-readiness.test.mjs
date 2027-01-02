import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = async (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier submission stores details and photos privately for review', async () => {
  const sell = await read('../app/sell/page.tsx');
  assert.match(sell, /from\('supplier_submissions'\)\.insert/);
  assert.match(sell, /from\('supplier-submissions'\)/);
  assert.match(sell, /Supplier asking price|Your asking price/);
  assert.match(sell, /contactPhone/);
  assert.match(sell, /review the item and contact you/);
  assert.match(sell, /Sign in to submit an item/);
  assert.doesNotMatch(sell, /navigator\.share|wa\.me\/254745706087/);
});

test('managed product details replace direct seller messaging with add to cart', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  const button = await read('../components/AddToCartButton.tsx');
  assert.match(detail, /<ListingVariantPurchase/);
  assert.doesNotMatch(detail, /MessageSellerButton|WhatsAppButton|DeliveryRequestButton/);
  assert.match(button, /Add to cart/);
  assert.doesNotMatch(button, /signin\?next=/);
});

test('guest users can browse and place cart orders while supplier submissions require an account', async () => {
  const sell = await read('../app/sell/page.tsx');
  const header = await read('../components/Header.tsx');
  const nav = await read('../components/BottomNav.tsx');
  const cart = await read('../app/cart/page.tsx');
  assert.match(sell, /useUser/);
  assert.match(sell, /Sign in to submit an item/);
  assert.ok(header.includes('href="/cart"'));
  assert.match(header, /aria-label="Shopping cart"/);
  assert.doesNotMatch(nav, /label: 'Cart'/);
  assert.match(cart, /create_guest_cod_order_with_rewards/);
  assert.match(cart, /Order received/);
  assert.doesNotMatch(cart, /Sign in or create a free account/);
});
test('personal accounts do not need identity verification while business review remains available', async () => {
  const [profile, admin] = await Promise.all([
    read('../app/settings/page.tsx'),
    read('../app/admin/page.tsx'),
  ]);
  assert.doesNotMatch(profile, /handleDocumentChange|handleVerificationSubmit|Student ID|National ID|edit-profile-verification/);
  assert.match(profile, /Personal accounts do not require verification/);
  assert.match(admin, /Businesses to review/);
});
