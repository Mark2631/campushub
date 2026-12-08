import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = async (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier submission packages listing details and selected images for WhatsApp handoff', async () => {
  const sell = await read('../app/sell/page.tsx');
  assert.match(sell, /CAMPUS_TRADER_WHATSAPP|wa\.me\/254745706087/);
  assert.match(sell, /navigator\.share/);
  assert.match(sell, /navigator\.canShare/);
  assert.match(sell, /files: images/);
  assert.match(sell, /Supplier asking price/);
  assert.match(sell, /Please review the item/);
  assert.doesNotMatch(sell, /insertListing|updateListing/);
});

test('managed product details replace direct seller messaging with add to cart', async () => {
  const detail = await read('../app/listing/[id]/page.tsx');
  const button = await read('../components/AddToCartButton.tsx');
  assert.match(detail, /<AddToCartButton/);
  assert.doesNotMatch(detail, /MessageSellerButton|WhatsAppButton|DeliveryRequestButton/);
  assert.match(button, /Add to cart/);
  assert.match(button, /signin\?next=/);
});

test('guest users can browse and submit products but cart requires an account', async () => {
  const sell = await read('../app/sell/page.tsx');
  const header = await read('../components/Header.tsx');
  const nav = await read('../components/BottomNav.tsx');
  const cart = await read('../app/cart/page.tsx');
  assert.doesNotMatch(sell, /useUser|Sign in to post|AuthPromptModal/);
  assert.ok(header.includes('href="/cart"'));
  assert.match(header, /aria-label="Shopping cart"/);
  assert.doesNotMatch(nav, /label: 'Cart'/);
  assert.match(cart, /Sign in or create a free account/);
});
test('verification file selection is displayed and not reset on selection', async () => {
  const profile = await read('../app/profile/page.tsx');
  const handler = profile.split('const handleDocumentChange =')[1]?.split('const handleVerificationSubmit =')[0] || '';
  assert.equal(handler.includes("event.currentTarget.value = ''"), false);
  assert.match(profile, /documentFiles\.length > 0/);
});
