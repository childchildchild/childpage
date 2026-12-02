import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {validate} from '../api/admin.js';

const window = {};
runInNewContext(await readFile(new URL('../dist/card-badges.js', import.meta.url), 'utf8'), {window});
const {resolveType} = window.childpageCardBadges;

test('automatic card icons match the published format and tale category', () => {
  for (const [type, expected] of [['article','article'], ['video','video'], ['playlist','video'], ['cartoon','video'], ['audio','audio'], ['game','game']]) {
    assert.equal(resolveType({type,cardType:''}), expected);
  }
  assert.equal(resolveType({type:'article',category:'tales'}), 'tale');
  assert.equal(resolveType({type:'article',category:'tales',cardType:'article'}), 'article');
});

test('automatic selection remains automatic after saving and follows category changes', async () => {
  for (const type of ['article','video','cartoon','playlist','audio','game']) {
    const saved = await validate({version:1,items:[{id:`auto-${type}`,type,status:'draft',cardType:''}]});
    assert.equal(saved.items[0].cardType, '');
    const roundtrip = await validate(saved);
    assert.equal(roundtrip.items[0].cardType, '');
  }
  const saved = await validate({version:1,items:[{id:'auto-tale',type:'article',status:'draft',category:'tales',cardType:''}]});
  assert.equal(resolveType(saved.items[0]), 'tale');
  saved.items[0].category = 'for_all';
  assert.equal(resolveType((await validate(saved)).items[0]), 'article');
});
