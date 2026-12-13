import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('concierge request records the campus that owns its selected active institution', async () => {
  const migration = await read('../supabase/migrations/20261213130000_concierge_requests_use_selected_institution_campus.sql');
  assert.ok(migration.includes("WHEN upper(i.code) = 'MUKIRIA TTI' THEN 'MUKIRIA'"));
  assert.ok(migration.includes("AND i.status = 'active'"));
  assert.ok(migration.includes("RAISE EXCEPTION 'INACTIVE_INSTITUTION'"));
  assert.ok(migration.includes("status, campus, institution_id"));
  assert.ok(migration.includes("v_campus,"));
  assert.ok(!migration.includes("'MUST',\n    p_institution_id"));
});
