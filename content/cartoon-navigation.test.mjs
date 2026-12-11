import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source = await readFile(new URL('../dist/article-navigation.js', import.meta.url), 'utf8');
const origin = 'https://example.test';
const detail = '/read/cartoon';
const player = '/watch/cartoon?episode=2';
const catalog = '/catalog?category=cartoons';

function openPage({path, referrer, previous = referrer, fallback}) {
  const link = {href: origin + fallback, setAttribute() {}, matches: () => true, hasAttribute: () => false};
  const events = new Map();
  let backCalls = 0;
  runInNewContext(source, {
    URL,
    document: {
      readyState: 'complete',
      referrer: referrer ? origin + referrer : '',
      querySelector: selector => selector.startsWith('a.article-back') ? link : null,
      querySelectorAll: () => [],
      addEventListener: (name, handler) => events.set(name, handler),
    },
    location: new URL(path, origin),
    window: {navigation: {currentEntry: {index: 1}, entries: () => [{url: origin + previous}]}},
    history: {back() { backCalls++; }},
    addEventListener() {},
  });
  return {
    link,
    clickBack() {
      events.get('click')({button: 0, target: {closest: () => link}, preventDefault() {}});
      return backCalls;
    },
  };
}

test('playback returns to the existing detail entry, and its arrow goes back to the catalog', () => {
  const watch = openPage({path: player, referrer: detail, fallback: detail});
  assert.equal(watch.clickBack(), 1);
  const card = openPage({path: detail, referrer: catalog, fallback: catalog});
  assert.equal(card.link.href, origin + catalog);
  assert.equal(card.clickBack(), 1);
});

test('a cartoon opened through the playback fallback never points back to its own player', () => {
  const watch = openPage({path: player, referrer: '', previous: '', fallback: detail});
  assert.equal(watch.link.href, origin + detail);
  assert.equal(watch.clickBack(), 0);
  const card = openPage({path: detail, referrer: player, fallback: catalog});
  assert.equal(card.link.href, origin + catalog);
  assert.equal(card.clickBack(), 0);
});

test('the playback arrow opens the detail URL if the previous entry differs', () => {
  const watch = openPage({path: player, referrer: detail, previous: catalog, fallback: detail});
  assert.equal(watch.link.href, origin + detail);
  assert.equal(watch.clickBack(), 0);
});
