import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {shuffledPieces, nearSlot, puzzleProgress, puzzleShape} from '../dist/assets/games/puzzles-world.mjs';
import {validate} from '../api/admin.js';

test('pieces are a permutation and never start already assembled', () => {
  for (const random of [() => 0, () => .999, Math.random]) {
    for (let count of [4,12,30]) {
      const pieces = shuffledPieces(count, random);
      assert.deepEqual([...pieces].sort((a,b) => a-b), Array.from({length:count}, (_,i) => i));
      assert.ok(pieces.some((piece,i) => piece !== i));
    }
  }
});

test('snap tolerance accepts a near miss but does not reach a distant slot', () => {
  const slot = {x:100, y:200, width:100, height:80};
  assert.equal(nearSlot({x:90, y:240}, slot), true);
  assert.equal(nearSlot({x:150, y:290}, slot), true);
  assert.equal(nearSlot({x:40, y:240}, slot), false);
});

test('puzzle pieces have curved tabs and sockets while outside edges remain flat', () => {
  assert.equal(puzzleShape(0, 1, 1), 'M 0 0 L 100 0 L 100 100 L 0 100 L 0 0 Z');
  const topLeft = puzzleShape(0, 2, 2);
  const topRight = puzzleShape(1, 2, 2);
  assert.match(topLeft, / C /);
  assert.match(topLeft, /^M 0 0 L 100 0/);
  assert.match(topRight, /^M 0 0 L 100 0 L 100 100/);
  assert.notEqual(topLeft, topRight);
});

test('progress survives reloads, separates themes and tolerates blocked or damaged storage', () => {
  const values = new Map(), storage = {getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  const first = puzzleProgress(storage);
  first.finish('travel','picture-01'); first.finish('travel','picture-01'); first.finish('other','picture-02');
  assert.deepEqual([...puzzleProgress(storage).completed('travel')], ['picture-01']);
  const blocked = puzzleProgress({getItem(){throw Error();},setItem(){throw Error();}});
  blocked.finish('travel','picture-01'); assert.equal(blocked.persistent,false);
  assert.ok(blocked.completed('travel').has('picture-01'));
  const corrupted = puzzleProgress({getItem:()=>'{broken',setItem(){throw Error();}});
  corrupted.finish('travel','picture-03'); assert.ok(corrupted.completed('travel').has('picture-03'));
  assert.deepEqual([...puzzleProgress({getItem:()=>'{"travel":{}}'}).completed('travel')], []);
});

test('the first theme has 16 ordered local images and the game uses the existing material schema', async () => {
  const {themes} = JSON.parse(await readFile('dist/assets/games/puzzles-data/themes.json','utf8'));
  assert.equal(themes.length,1);
  assert.ok((await stat('dist/assets/games/'+themes[0].cover)).size > 0);
  assert.deepEqual(themes[0].pictures.map(p=>p.order), Array.from({length:16},(_,i)=>i+1));
  for (const picture of themes[0].pictures) {
    for (const file of [picture.file,picture.preview]) assert.ok((await stat('dist/assets/games/'+file)).size > 0);
    assert.equal(picture.title,''); assert.match(picture.caption,/^\[/);
  }
  const source = JSON.parse(await readFile('content/content.json','utf8'));
  const game = source.items.find(item=>item.id==='puzzles');
  assert.equal(game.image, `assets/games/${themes[0].cover}`);
  assert.deepEqual(game.ages,['0-3','4-12','13+']);
  assert.equal((await validate({version:1,items:[game]})).items[0].gameUrl,'assets/games/puzzles');
});
