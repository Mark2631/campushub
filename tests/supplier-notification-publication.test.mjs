import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('supplier approval notification is sent only after a public listing is created', async () => {
  const migration = await read('../supabase/migrations/20261213110000_supplier_live_notification_requires_publication.sql');
  assert.match(migration, /NEW\.status = 'approved'/);
  assert.match(migration, /NEW\.published_listing_id IS NULL OR OLD\.published_listing_id IS NOT NULL/);
  assert.match(migration, /Listing reference: ' \|\| NEW\.published_listing_id::text/);
  assert.doesNotMatch(migration, /COALESCE\(NEW\.published_listing_id::text, 'pending'\)/);
});

test('supplier rejection notifications are sent only on the first transition to rejected', async () => {
  const migration = await read('../supabase/migrations/20261213110000_supplier_live_notification_requires_publication.sql');
  assert.match(migration, /NEW\.status = 'rejected'/);
  assert.match(migration, /OLD\.status IS NOT DISTINCT FROM NEW\.status/);
  assert.match(migration, /was not approved\. Reason:/);
});
