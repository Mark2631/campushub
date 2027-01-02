import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('homepage removes the old quick-action panel and keeps one compact contact banner', async () => {
  const source = await read('../app/page.tsx');
  const advert = await read('../components/AdvertiseWithUs.tsx');
  assert.match(source, /<AdvertiseWithUs \/>/);
  assert.doesNotMatch(source, /showHomeActions|campustrader-home-actions-dismissed|Close quick actions/);
  assert.match(advert, /Advertise or request anything from CampusTrader/);
  assert.match(advert, /Chat with me/);
});

test('customer request is a short direct WhatsApp handoff rather than a multi-step wizard', async () => {
  const source = await read('../app/request/page.tsx');
  assert.match(source, /What are you looking for/);
  assert.match(source, /Send request on WhatsApp/);
  assert.match(source, /campusTraderWhatsAppLink/);
  assert.match(source, /normalizeKenyanPhone/);
  assert.doesNotMatch(source, /Step 1 of 3|Step 2 of 3|Step 3 of 3|Review before you send/);
});

test('supplier product handoff uses the same primary WhatsApp contact', async () => {
  const [source, contact] = await Promise.all([
    read('../app/sell/page.tsx'),
    read('../lib/contact.ts'),
  ]);
  assert.match(source, /Send product on WhatsApp/);
  assert.match(source, /attach authentic product photos or a short video/);
  assert.match(source, /campusTraderWhatsAppLink/);
  assert.match(contact, /254753092312/);
});

test('personal student identity verification is not part of user onboarding or settings', async () => {
  const [checklist, settings, profile] = await Promise.all([
    read('../components/GettingStartedChecklist.tsx'),
    read('../app/settings/page.tsx'),
    read('../app/profile/page.tsx'),
  ]);
  assert.doesNotMatch(checklist, /Verify your profile|verification_status/);
  assert.doesNotMatch(settings, /Student ID|National ID|submitVerificationRequest|verification-media|edit-profile-verification/);
  assert.doesNotMatch(profile, /verification_status|Verified seller|Account status/);
  assert.match(settings, /Personal accounts do not require verification/);
  const authPrompt = await read('../components/AuthPromptModal.tsx');
  assert.doesNotMatch(authPrompt, /save, verify|verification|verify,/i);
});

test('business verification remains available to administrators and controls the business badge', async () => {
  const [admin, listings, settings] = await Promise.all([
    read('../app/admin/page.tsx'),
    read('../lib/listings.ts'),
    read('../app/settings/page.tsx'),
  ]);
  assert.match(admin, /business\.verification_status === 'unverified'/);
  assert.match(admin, /Businesses to review/);
  assert.doesNotMatch(admin, /StatusPill status=\{user\.verification_status/);
  assert.doesNotMatch(admin, /\['overview', 'users', 'businesses', 'listings', 'verifications'/);
  assert.match(admin, /business_approve/);
  assert.match(admin, /business_revoke/);
  assert.match(listings, /business\?\.verification_status === 'verified'/);
  assert.match(settings, /Business profiles are reviewed separately/);
});
