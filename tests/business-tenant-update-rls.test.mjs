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
