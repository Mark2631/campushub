import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('public seller intake is guest-first and sends a complete submission to WhatsApp', async () => {
  const page = await read('../components/PublicSellerSubmission.tsx');
  const nav = await read('../components/BottomNav.tsx');
  assert.ok(page.includes('No account required'));
  assert.ok(page.includes("from('seller-submissions')"));
  assert.ok(page.includes('getPublicUrl'));
  assert.ok(page.includes('https://wa.me/'));
  assert.ok(page.includes('Description:'));
  assert.ok(page.includes('Photos:'));
  assert.ok(page.includes('Video:'));
  assert.ok(page.includes('Submission does not guarantee publication'));
  assert.ok(nav.includes("const isProtected = item.href === '/messages' || item.href === '/profile';"));
});

test('anonymous media uploads are limited to the dedicated seller-submissions bucket', async () => {
  const sql = await read('../supabase/migrations/20261201200000_public_seller_submission_uploads.sql');
  assert.ok(sql.includes("VALUES (\n  'seller-submissions'"));
  assert.ok(sql.includes('TO anon, authenticated'));
  assert.ok(sql.includes("bucket_id = 'seller-submissions'"));
  assert.ok(sql.includes("storage.foldername(name))[1] ~"));
  assert.ok(sql.includes("public = true"));
});
