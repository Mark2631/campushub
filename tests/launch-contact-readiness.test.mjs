import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('admin contact RPC exposes only the intentional CampusTrader WhatsApp endpoint', async () => {
  const sql = await read('../supabase/migrations/20261115060000_campustrader_management_contact.sql');
  const button = await read('../components/WhatsAppButton.tsx');
  assert.match(sql, /security definer/i);
  assert.match(sql, /set search_path to ''/i);
  assert.match(sql, /FROM public\\.admins AS a/i);
  assert.match(sql, /JOIN public\\.profiles AS p/i);
  assert.match(button, /rpc\\('get_campustrader_whatsapp'\\)/);
  assert.doesNotMatch(button, /get_listing_seller_whatsapp/);
});

test('guest checkout submits through the guest-order RPC and never requests advance payment', async () => {
  const buy = await read('../components/BuyOrderButton.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.match(buy, /create_guest_marketplace_order/);
  assert.match(buy, /No account required/);
  assert.match(buy, /Cash on delivery \\/ collection/);
  assert.match(buy, /pending until management verifies availability/);
  assert.match(migration, /tracking_token_hash/);
  assert.match(migration, /cash_on_delivery/);
  assert.doesNotMatch(buy, /sign in to place an order/i);
});

test('guest order lookup uses the private tracking token and reveals no buyer contact details', async () => {
  const page = await read('../app/orders/page.tsx');
  const migration = await read('../supabase/migrations/20261130140000_guest_first_managed_marketplace.sql');
  assert.match(page, /get_guest_marketplace_order_status/);
  assert.match(page, /Private tracking token/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\\.get_guest_marketplace_order_status/i);
  assert.doesNotMatch(migration.slice(migration.indexOf('CREATE OR REPLACE FUNCTION public.get_guest_marketplace_order_status')), /guest_phone|guest_name/);
});
