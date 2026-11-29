import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemory, reveal, closeUnmatched } from '../dist/assets/games/memory-world.mjs';

test('a shuffled board has twelve unique cards and exactly six pairs', () => {
  const state = createMemory(() => .4);
  assert.equal(state.cards.length, 12);
  assert.equal(new Set(state.cards.map(card => card.id)).size, 12);
  const keys = new Set(state.cards.map(card => card.key));
  assert.equal(keys.size, 6);
  for (const key of keys) assert.equal(state.cards.filter(card => card.key === key).length, 2);
});

test('same card, invalid cards and a third quick tap cannot count as a pair', () => {
  const state = createMemory();
  assert.equal(reveal(state, -1), 'ignored');
  assert.equal(reveal(state, 0), 'first');
  assert.equal(reveal(state, 0), 'ignored');
  const different = state.cards.findIndex(card => card.key !== state.cards[0].key);
  assert.equal(reveal(state, different), 'miss');
  const before = [...state.open];
  assert.equal(reveal(state, (different + 1) % 12), 'ignored');
  assert.deepEqual(state.open, before);
  closeUnmatched(state);
  assert.deepEqual(state.open, []);
  assert.equal(state.pending, false);
  assert.equal(state.matched.length, 0);
});

test('matching pairs remain open, all six pairs win, and replay starts fresh', () => {
  const state = createMemory();
  const keys = [...new Set(state.cards.map(card => card.key))];
  for (const [number, key] of keys.entries()) {
    const pair = state.cards.flatMap((card, index) => card.key === key ? [index] : []);
    assert.equal(reveal(state, pair[0]), 'first');
    assert.equal(reveal(state, pair[1]), number === 5 ? 'complete' : 'match');
    assert.equal(reveal(state, pair[0]), 'ignored');
    assert.equal(state.matched.length, (number + 1) * 2);
  }
  assert.equal(state.complete, true);
  assert.equal(reveal(state, 0), 'ignored');
  const fresh = createMemory();
  assert.equal(fresh.complete, false);
  assert.deepEqual(fresh.matched, []);
  assert.deepEqual(fresh.open, []);
});
