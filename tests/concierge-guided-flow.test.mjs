import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('home concierge and supplier actions can be dismissed without removing their destinations', async () => {
  const source = await read('../app/page.tsx');
  assert.match(source, /aria-label="Close quick actions"/);
  assert.match(source, /campustrader-home-actions-dismissed/);
  assert.match(source, /window\.localStorage\.getItem\('campustrader-home-actions-dismissed'\)/);
  assert.match(source, /window\.localStorage\.setItem\('campustrader-home-actions-dismissed', 'yes'\)/);
  assert.doesNotMatch(source, /window\.sessionStorage/);
  assert.match(source, /href="\/request"/);
  assert.match(source, /href="\/sell"/);
});

test('home page explains the three concierge stages beneath the call to action', async () => {
  const source = await read('../app/page.tsx');
  assert.match(source, /Tell us what you need/);
  assert.match(source, /We confirm availability and price/);
  assert.match(source, /We coordinate delivery/);
});

test('concierge request is a guided three-step flow with a review before WhatsApp handoff', async () => {
  const source = await read('../app/request/page.tsx');
  assert.match(source, /Step 1 of 3/);
  assert.match(source, /Step 2 of 3/);
  assert.match(source, /Step 3 of 3/);
  assert.match(source, /validateStep\(\)/);
  assert.match(source, /Review before you send/);
  assert.match(source, /if \(step !== 2\)/);
  assert.match(source, /CAMPUS_TRADER_WHATSAPP_URL/);
  assert.match(source, /window\.location\.assign\(CAMPUS_TRADER_WHATSAPP_URL/);
  assert.match(source, /Sending a request does not reserve stock, book a rider or take payment/);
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
