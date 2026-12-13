import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('routes with the fixed header reserve enough space before page content', async () => {
  const cases = [
    ['../app/page.tsx', 'pt-20 sm:px-5 sm:pt-24'],
    ['../app/request/page.tsx', 'pt-20 sm:px-5 sm:pt-24'],
    ['../app/cart/page.tsx', 'pt-20 sm:px-5 sm:pt-24'],
    ['../app/listing/[id]/page.tsx', 'pt-20 sm:px-5 sm:pt-24'],
    ['../app/help/page.tsx', 'pt-20 pb-28 sm:pt-24'],
    ['../app/explore/page.tsx', 'pt-20 sm:px-6 sm:pt-24'],
    ['../app/saved/page.tsx', 'pt-20 sm:px-5 sm:pt-24'],
    ['../app/profile/page.tsx', 'pt-20 pb-8 sm:px-5 sm:pt-24'],
    ['../app/admin/page.tsx', 'pt-20 pb-6 sm:pt-24 sm:pb-8'],
    ['../app/admin/suppliers/page.tsx', 'pb-10 pt-20 sm:pt-24'],
    ['../app/admin/requests/page.tsx', 'pb-10 pt-20 sm:pt-24'],
    ['../app/admin/enquiries/page.tsx', 'pb-10 pt-20 sm:pt-24'],
  ];

  for (const [path, expectedClass] of cases) {
    const source = await read(path);
    assert.ok(source.includes(expectedClass), `${path} should offset content below the fixed header`);
  }
});
