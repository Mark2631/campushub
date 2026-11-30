import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('legacy business creation trigger still validates ownership and institution identity', async () => {
  const sql = await read('../supabase/migrations/20261027150100_business_institution_compatibility_20261027.sql');
  assert.ok(sql.includes('IF NEW.institution_id IS NULL THEN'));
  assert.ok(sql.includes('NEW.institution_id := private.current_active_institution_id()'));
  assert.ok(sql.includes('NEW.owner_id <> auth.uid()'));
  assert.ok(sql.includes("USING ERRCODE = '42501'"));
});

test('public supplier route provides a management enquiry instead of account-based business creation', async () => {
  const page = await read('../app/sell/page.tsx');
  const profile = await read('../app/profile/page.tsx');
  assert.ok(page.includes('Supply products or advertise a service'));
  assert.ok(page.includes('Contact management'));
  assert.ok(profile.includes("redirect('/orders')"));
});

test('authentication is restricted to CampusTrader management and public signup is disabled', async () => {
  const auth = await read('../app/signin/page.tsx');
  assert.ok(auth.includes('Management sign in'));
  assert.ok(auth.includes('Sign in to management'));
  assert.ok(auth.includes('checkIsAdmin'));
  assert.ok(auth.includes("router.replace('/admin')"));
  assert.ok(!auth.includes('signUpWithPassword'));
  assert.ok(!auth.includes('Join CampusTrader'));
  assert.ok(auth.includes('Password recovery does not create a new account'));
});

test('manual delivery WhatsApp contact link normalizes phone numbers before opening WhatsApp', async () => {
  const queue = await read('../components/ManualDeliveryRequests.tsx');
  assert.ok(queue.includes("import { normalizeKenyanPhone } from '../lib/phoneValidation'"));
  assert.ok(queue.includes('normalizeKenyanPhone(request.contact_phone)'));
  assert.ok(queue.includes('https://wa.me/${normalizedContactPhone}?text=${encodeURIComponent(contactMessage)}'));
});
