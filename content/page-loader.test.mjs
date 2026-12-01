import test from 'node:test';
import assert from 'node:assert/strict';
import {withPageLoader} from './page-loader.mjs';

const page = '<!doctype html><html><head><meta charset="utf-8"><title>Page</title></head><body><main>Content</main></body></html>';

test('loader appears once after repeated builds and resolves from nested pages', () => {
  const first = withPageLoader(page, '../../');
  assert.equal(withPageLoader(first, '../../'), first);
  assert.equal((first.match(/class="site-loader"/g) || []).length, 1);
  assert.ok(first.includes('href="../../page-loader.css?'));
  assert.ok(first.includes('src="../../page-loader.js?'));
  assert.ok(first.indexOf('<meta charset=') < first.indexOf('page-loader:head'));
  assert.ok(first.indexOf('page-loader:body') < first.indexOf('<main>'));
});

test('redirect stubs navigate immediately without installing another loader', () => {
  const redirect = page.replace('<title>', '<meta http-equiv="refresh" content="0;url=/read/story"><title>');
  assert.equal(withPageLoader(redirect), redirect);
});
