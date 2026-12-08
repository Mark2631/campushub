import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('business profile creation derives institution identity from the authenticated account', async () => {
  const source = await read('../lib/profiles.ts');
  const start = source.indexOf('export async function createBusinessProfile(');
  const end = source.indexOf('export async function getBusinessProfiles(', start);
  assert.ok(start >= 0 && end > start);
  const fn = source.slice(start, end);
  assert.match(fn, /getInstitutionIdForUser\\(userId\\)/);
  assert.match(fn, /institution_id: institutionId/);
  assert.doesNotMatch(fn, /institution_id:\\s*business\\./);
});

test('business creation handles request failures and validates required fields', async () => {
  const profile = await read('../app/profile/page.tsx');
  assert.match(profile, /Business profile request failed/);
  assert.match(profile, /placeholder="Business name" maxLength=\{120\} required/);
  assert.match(profile, /placeholder="Location" maxLength=\{120\} required/);
});

test('signup, sign-in and password recovery show recoverable errors after network failures', async () => {
  const auth = await read('../app/signin/page.tsx');
  assert.match(auth, /Signup request failed/);
  assert.match(auth, /Sign-in request failed/);
  assert.match(auth, /Password reset request failed/);
});

test('manual delivery WhatsApp contact link normalizes the phone number before opening WhatsApp', async () => {
  const queue = await read('../components/ManualDeliveryRequests.tsx');
  assert.ok(queue.includes("import { normalizeKenyanPhone } from '../lib/phoneValidation';"));
  assert.ok(queue.includes('const normalizedContactPhone = normalizeKenyanPhone(request.contact_phone)'));
  assert.ok(queue.includes('https://wa.me/${normalizedContactPhone}?text=${encodeURIComponent(contactMessage)}'));
  assert.ok(!queue.includes('wa.me/${request.contact_phone.replace'));
});
