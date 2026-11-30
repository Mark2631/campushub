import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public management contact is resolved from the configured active admin profile only', async () => {
  const sql = await read('../supabase/migrations/20261115060000_campustrader_management_contact.sql');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.get_campustrader_whatsapp()'));
  assert.ok(sql.includes('FROM public.admins AS a'));
  assert.ok(sql.includes('JOIN public.profiles AS p'));
  assert.ok(sql.includes("COALESCE(p.account_status, 'active') = 'active'"));
  assert.ok(sql.includes("SET search_path TO ''"));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.get_campustrader_whatsapp() TO anon, authenticated'));
});

test('WhatsApp enquiries always route to management with product context', async () => {
  const button = await read('../components/WhatsAppButton.tsx');
  const listing = await read('../app/listing/[id]/page.tsx');
  const supplier = await read('../app/sell/page.tsx');
  assert.ok(button.includes("rpc('get_campustrader_whatsapp')"));
  assert.ok(button.includes('window.location.assign'));
  assert.ok(!button.includes('get_listing_seller_whatsapp'));
  assert.ok(listing.includes('label="Chat with me"'));
  assert.ok(supplier.includes('label="Chat with me"'));
});

test('buyer-facing seller creation and profile routes have been retired', async () => {
  const sell = await read('../app/sell/page.tsx');
  const profile = await read('../app/profile/page.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.ok(sell.includes('review every submission before it appears'));
  assert.ok(profile.includes("redirect('/orders')"));
  assert.ok(!nav.includes("href: '/sell'"));
  assert.ok(!nav.includes("href: '/profile'"));
});
