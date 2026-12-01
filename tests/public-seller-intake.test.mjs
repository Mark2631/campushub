import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public seller intake is guest-first and routes a complete submission to CampusTrader WhatsApp', async () => {
  const page = await read('../components/PublicSellerSubmission.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.match(page, /No account required/);
  assert.match(page, /seller-submissions\\//);
  assert.match(page, /getPublicUrl/);
  assert.match(page, /https:\/\/wa\.me\/\$\{WA\}\?text=/);
  assert.match(page, /Description:/);
  assert.match(page, /Photos:/);
  assert.match(page, /Video:/);
  assert.match(page, /Submission does not guarantee publication/);
  assert.match(nav, /const isProtected = item\.href === '\/messages' \|\| item\.href === '\/profile';/);
});

test('anonymous media upload policy is restricted to seller-submission folders', async () => {
  const sql = await read('../supabase/migrations/20261201200000_public_seller_submission_uploads.sql');
  assert.match(sql, /TO anon, authenticated/);
  assert.match(sql, /bucket_id = 'listing-media'/);
  assert.match(sql, /storage\.foldername\(name\)\)\[1\] = 'seller-submissions'/);
});
