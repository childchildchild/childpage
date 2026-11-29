import assert from 'node:assert/strict';
import test from 'node:test';
import {assignSlugs, slugify} from './slugs.mjs';

test('creates readable Russian article slugs', () => {
  assert.equal(slugify('Как работает смартфон?'), 'kak-rabotaet-smartfon');
  assert.equal(slugify('Ёжик и чай: 10 фактов'), 'ezhik-i-chay-10-faktov');
});

test('keeps saved slugs stable and resolves duplicate titles', () => {
  const result = assignSlugs([
    {title:'О космосе'},
    {title:'О космосе'},
    {title:'Новое название', slug:'staryy-adres'},
  ]);
  assert.deepEqual(result.map(item => item.slug), ['o-kosmose', 'o-kosmose-2', 'staryy-adres']);
});

test('waits until publication before fixing a draft address', () => {
  assert.equal(assignSlugs([{title:'Черновое название', status:'draft'}])[0].slug, '');
  assert.equal(assignSlugs([{title:'Готовое название', status:'published'}])[0].slug, 'gotovoe-nazvanie');
});
