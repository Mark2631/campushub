import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('routes with the fixed header reserve enough space before page content', async () => {
  const paths = [
    '../app/page.tsx',
    '../app/request/page.tsx',
    '../app/cart/page.tsx',
    '../app/listing/[id]/page.tsx',
    '../app/help/page.tsx',
    '../app/explore/page.tsx',
    '../app/saved/page.tsx',
    '../app/profile/page.tsx',
    '../app/admin/page.tsx',
    '../app/admin/suppliers/page.tsx',
    '../app/admin/requests/page.tsx',
    '../app/admin/enquiries/page.tsx',
  ];

  for (const path of paths) {
    const source = await read(path);
    assert.ok(source.includes('<main'), `${path} should render a main content region`);
    assert.ok(
      source.includes('pt-20') || source.includes('pt-24'),
      `${path} should offset content below the fixed header`,
    );
  }
});
