import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = async (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier submission hands product details to the primary CampusTrader WhatsApp', async () => {
  const [sell, contact] = await Promise.all([read('../app/sell/page.tsx'), read('../lib/contact.ts')]);
  assert.match(sell, /Send your product to CampusTrader/);
  assert.match(sell, /campusTraderWhatsAppLink/);
  assert.match(sell, /attach authentic product photos or a short video/);
  assert.match(sell, /Nothing goes live automatically/);
  assert.doesNotMatch(sell, /supplier_submissions|Sign in to submit an item/);
  assert.match(contact, /254753092312/);
});

test('product details support options, guest add-to-cart and similar product discovery', async () => {
  const [detail, purchase, button] = await Promise.all([
    read('../app/listing/[id]/page.tsx'),
    read('../components/ListingVariantPurchase.tsx'),
    read('../components/AddToCartButton.tsx'),
  ]);
  assert.match(detail, /ListingVariantPurchase/);
  assert.match(detail, /Similar products/);
  assert.match(detail, /verifiedReviews/);
  assert.match(purchase, /Choose product options/);
  assert.match(button, /Add to cart/);
  assert.doesNotMatch(button, /signin\?next=/);
});

test('customers can submit products, requests and cash-on-delivery orders without registering', async () => {
  const [sell, request, cart, header] = await Promise.all([
    read('../app/sell/page.tsx'),
    read('../app/request/page.tsx'),
    read('../app/cart/page.tsx'),
    read('../components/Header.tsx'),
  ]);
  assert.match(sell, /Send product on WhatsApp/);
  assert.match(request, /Send request on WhatsApp/);
  assert.match(cart, /Place cash-on-delivery order/);
  assert.match(cart, /No account required/);
  assert.doesNotMatch(cart, /Sign in or create a free account/);
  assert.ok(header.includes('href="/cart"'));
  assert.match(header, /aria-label="Shopping cart"/);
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
