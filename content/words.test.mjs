import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createWords, chooseLetter, nextLetter, advanceWord } from '../dist/assets/games/words-world.mjs';

const entries = JSON.parse(await readFile(new URL('../dist/assets/games/words-data.json', import.meta.url), 'utf8'));

test('editable data has 75 unique simple words, each bank contains its letters and 2–3 extras', () => {
  assert.equal(entries.length, 75);
  const state = createWords(entries, () => .4);
  assert.equal(new Set(state.order.map(entry => entry.word)).size, 75);
  for (let i = 0; i < entries.length; i++) {
    const word = state.current.word;
    assert.match(word, /^[А-ЯЁ]{3,6}$/);
    assert.ok(state.bank.length >= word.length + 2 && state.bank.length <= word.length + 3);
    assert.notEqual(state.bank.slice(0, word.length).map(token => token.letter).join(''), word);
    for (const letter of new Set(word)) assert.equal(state.bank.filter(token => token.letter === letter).length, [...word].filter(char => char === letter).length);
    while (!state.complete) chooseLetter(state, state.bank.find(token => token.letter === nextLetter(state) && !state.used.includes(token.id)).id);
    advanceWord(state);
  }
});

test('wrong letters, hints and repeated taps never consume a letter or advance a cell', () => {
  const state = createWords([{ word: 'КОТ', emoji: '🐱' }]);
  const before = JSON.stringify(state);
  const wrong = state.bank.find(token => token.letter !== 'К');
  assert.equal(chooseLetter(state, wrong.id), 'wrong');
  assert.equal(nextLetter(state), 'К');
  assert.equal(JSON.stringify(state), before);
  assert.equal(advanceWord(state), false);
  const correct = state.bank.find(token => token.letter === 'К');
  assert.equal(chooseLetter(state, correct.id), 'correct');
  assert.equal(chooseLetter(state, correct.id), 'ignored');
  assert.equal(chooseLetter(state, -1), 'ignored');
  assert.deepEqual(state.filled, ['К']);
});

test('repeated letters use distinct tiles and completed words wait for Next', () => {
  const state = createWords([{ word: 'БАНАН', emoji: '🍌' }]);
  for (const letter of 'БАНАН') {
    const token = state.bank.find(token => token.letter === letter && !state.used.includes(token.id));
    assert.ok(token);
    chooseLetter(state, token.id);
  }
  assert.equal(state.complete, true);
  assert.equal(new Set(state.used).size, 5);
  assert.equal(nextLetter(state), null);
  assert.equal(chooseLetter(state, state.bank[0].id), 'ignored');
  assert.equal(advanceWord(state), true);
  assert.equal(state.complete, false);
  assert.deepEqual(state.filled, []);
  assert.deepEqual(state.used, []);
});

test('each round visits all words once, and a new cycle avoids an immediate repeat', () => {
  const state = createWords(entries, () => .5);
  const visited = [];
  for (let i = 0; i < entries.length; i++) {
    visited.push(state.current.word);
    while (!state.complete) chooseLetter(state, state.bank.find(token => token.letter === nextLetter(state) && !state.used.includes(token.id)).id);
    advanceWord(state);
  }
  assert.equal(new Set(visited).size, entries.length);
  assert.equal(state.round, 0);
  assert.notEqual(state.current.word, visited.at(-1));
});

test('editable data accepts lowercase and Ё, rejects unusable entries', () => {
  assert.equal(createWords([{ word: 'ёлка', emoji: '🎄' }]).current.word, 'ЁЛКА');
  for (const data of [[], [{ word: 'CAT', emoji: '🐱' }], [{ word: 'КОТ', emoji: '' }], [{ word: 'КОТ', emoji: '🐱' }, { word: 'кот', emoji: '🐱' }]]) assert.throws(() => createWords(data));
});
