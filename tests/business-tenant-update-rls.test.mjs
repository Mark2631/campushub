import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('business owners cannot move business records outside their own institution', async () => {
  const migration = await read('../supabase/migrations/20261213130000_harden_business_tenant_updates.sql');
  assert.match(migration, /AS RESTRICTIVE/);
  assert.match(migration, /FOR UPDATE/);
  assert.match(migration, /institution_id = \(SELECT private\.current_active_institution_id\(\)\)/);
  assert.match(migration, /owner_id = \(SELECT auth\.uid\(\)\)/);
  assert.match(migration, /WITH CHECK/);
  assert.match(migration, /COALESCE\(public\.is_admin\(\), false\)/);
});

test('business owners cannot reactivate or terminate a business outside admin moderation', async () => {
  const migration = await read('../supabase/migrations/20261213140000_guard_business_status_changes.sql');
  assert.match(migration, /NEW\.status IS DISTINCT FROM OLD\.status/);
  assert.match(migration, /business status can only be changed by an administrator/);
  assert.match(migration, /COALESCE\(public\.is_admin\(\), false\)/);
});

test('public business cards are hidden when their institution is inactive', async () => {
  const migration = await read('../supabase/migrations/20261213150000_scope_public_businesses_to_active_institutions.sql');
  assert.match(migration, /TO anon/);
  assert.match(migration, /i\.status = 'active'/);
  assert.match(migration, /i\.id = businesses\.institution_id/);
});
