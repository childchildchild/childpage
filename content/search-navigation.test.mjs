import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source = await readFile(new URL('../dist/script.js', import.meta.url), 'utf8');
const searchSource = source.slice(source.indexOf('const searchScreen ='), source.indexOf('const menuSheet ='));

function searchSession({history = [], storageBlocked = false} = {}) {
  const element = () => ({
    children: [], listeners: {}, value: '', open: false,
    classList: {add() {}, remove() {}, toggle() {}},
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = children; },
    addEventListener(name, handler) { this.listeners[name] = handler; },
    setAttribute() {}, focus() {}, blur() {},
    showModal() { this.open = true; },
    close() { this.open = false; this.listeners.close?.(); },
  });
  const nodes = new Map();
  const query = selector => {
    if (selector === '[data-cartoon]') return null;
    if (!nodes.has(selector)) nodes.set(selector, element());
    return nodes.get(selector);
  };
  const stored = new Map([['childpage-search-history-v2', JSON.stringify(history)]]);
  const destinations = [];
  runInNewContext(searchSource + '\nopenSearch(null);', {
    window: {
      siteContent: [{id: 'sample', status: 'published', type: 'article', title: 'Космос', description: 'О звёздах', url: 'read/space'}],
      childpageCardBadges: {decorate() {}},
      childpageArticleNavigation: {go(url) { destinations.push(url); }},
    },
    document: {querySelector: query, querySelectorAll: () => [], createElement: element, body: element(), documentElement: element()},
    location: {origin: 'http://localhost:4173'}, URL,
    localStorage: {
      getItem: key => stored.get(key),
      removeItem: key => stored.delete(key),
      setItem(key, value) { if (storageBlocked) throw new Error('Storage blocked'); stored.set(key, value); },
    },
  });
  return {query, stored, destinations};
}

for (const fromHistory of [false, true]) {
  for (const storageBlocked of [false, true]) {
    test(`click opens ${fromHistory ? 'history entry' : 'search result'}${storageBlocked ? ' with storage blocked' : ''}`, () => {
      const {query, stored, destinations} = searchSession({history: fromHistory ? ['content:sample'] : [], storageBlocked});
      let button;
      if (fromHistory) {
        button = query('#search-history-list').children[0].children[0];
      } else {
        query('#search-input').value = 'космос';
        query('#search-input').listeners.input();
        button = query('#search-results').children[0];
      }
      button.listeners.click();
      assert.deepEqual(destinations, ['http://localhost:4173/read/space']);
      assert.equal(query('#search-screen').open, true, 'search stays visible while navigation is pending');
      if (!storageBlocked) assert.deepEqual(JSON.parse(stored.get('childpage-search-history-v2')), ['content:sample']);
    });
  }
}
