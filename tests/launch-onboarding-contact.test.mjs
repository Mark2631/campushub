import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public marketplace profile projection hides supplier phone numbers', async () => {
  const sql = await read('../supabase/migrations/20261208061026_remove_public_seller_phone_projection.sql');
  assert.match(sql, /NULL::text AS phone_number/);
  assert.match(sql, /security_invoker = true/);
});

test('WhatsApp routing normalizes Kenyan numbers and navigates on mobile browsers', async () => {
  const button = await read('../components/WhatsAppButton.tsx');
  assert.match(button, /normalizeKenyanPhone/);
  assert.match(button, /window\.location\.assign/);
  assert.doesNotMatch(button, /window\.open/);
});

test('new visitors can browse without an onboarding progress checklist', async () => {
  const card = await read('../components/ListingCard.tsx');
  const home = await read('../app/page.tsx');
  const [profile, settings] = await Promise.all([read('../app/profile/page.tsx'), read('../app/settings/page.tsx')]);
  assert.match(card, /View listing/);
  assert.doesNotMatch(home, /GettingStartedChecklist|Welcome to CampusTrader/);
  assert.doesNotMatch(profile, /<GettingStartedChecklist \/>/);
  assert.match(settings, /setupAction/);
});

test('verification selection persists in the file picker and displays selected count', async () => {
  const profile = await read('../app/settings/page.tsx');
  const filePickerHandler = profile.split('const handleDocumentChange =')[1]?.split('const handleVerificationSubmit =')[0] || '';
  assert.doesNotMatch(filePickerHandler, /event\.currentTarget\.value = ''/);
  assert.match(profile, /documentFiles\.length} document/);
});

test('order checkout is disabled during launch', async () => {
  const buy = await read('../components/BuyOrderButton.tsx');
  const order = await read('../app/orders/new/page.tsx');
  assert.match(buy, /disabled aria-disabled="true"/);
  assert.match(order, /redirect\('\/cart'\)/);
  assert.doesNotMatch(order, /OrderCheckoutForm/);
});

test('sign-up copy does not promise public exposure of WhatsApp numbers', async () => {
  const source = await read('../app/signin/page.tsx');
  assert.match(source, /CampusTrader uses this number for supplier follow-up/);
  assert.match(source, /It is not shown publicly/);
  assert.doesNotMatch(source, /appears automatically on your profile/);
});
