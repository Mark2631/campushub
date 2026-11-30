import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public management contact is resolved from the configured active admin profile only', async () => {
  const sql = await read('../supabase/migrations/20261115060000_campustrader_management_contact.sql');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.get_campustrader_whatsapp()'));
  assert.match(sql, /JOIN public\\.profiles\\s+AS p\\s+ON LOWER\\(p\\.email\\) = LOWER\\(a\\.email\\)/i);
  assert.match(sql, /coalesce\\(p\\.account_status, 'active'\\) = 'active'/i);
  assert.match(sql, /set search_path to ''/i);
  assert.match(sql, /grant execute on function public\\.get_campustrader_whatsapp\\(\\) to anon, authenticated/i);
});

test('WhatsApp enquiries always route to management with product context', async () => {
  const button = await read('../components/WhatsAppButton.tsx');
  const listing = await read('../app/listing/[id]/page.tsx');
  const supplier = await read('../app/sell/page.tsx');
  assert.ok(button.includes("supabase.rpc('get_campustrader_whatsapp')"));
  assert.match(button, /window\\.location\\.assign/);
  assert.doesNotMatch(button, /get_listing_seller_whatsapp/);
  assert.match(listing, /label="Chat with me"/);
  assert.match(supplier, /label="Chat with me"/);
});

test('buyer-facing seller creation and profile routes have been retired', async () => {
  const sell = await read('../app/sell/page.tsx');
  const profile = await read('../app/profile/page.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.match(sell, /review every submission before it appears/);
  assert.ok(profile.includes("redirect('/orders')"));
  assert.doesNotMatch(nav, /href: '\/sell'/);
  assert.doesNotMatch(nav, /href: '\/profile'/);
});
