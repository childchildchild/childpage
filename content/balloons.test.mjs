import test from 'node:test';
import assert from 'node:assert/strict';
import { createBalloons, advanceBalloons, popBalloon, balloonPace } from '../dist/assets/games/balloons-world.mjs';

test('a balloon counts once, repeat taps cannot increase the score', () => {
  const world = createBalloons();
  const id = world.balloons[0].id;
  assert.ok(popBalloon(world, id));
  assert.equal(world.score, 1);
  assert.equal(popBalloon(world, id), null);
  assert.equal(world.score, 1);
});

test('escaped balloons count once without reducing the number popped', () => {
  const world = createBalloons(() => .5);
  const first = world.balloons[0];
  const y = first.y;
  advanceBalloons(world, 1 / 60);
  assert.ok(first.y < y);
  assert.ok(y - first.y > .0015);
  assert.ok(y - first.y < .0022);
  popBalloon(world, world.balloons[1].id);
  first.y = -.4;
  advanceBalloons(world, 1 / 60);
  assert.ok(!world.balloons.some(balloon => balloon.id === first.id));
  assert.equal(world.score, 1);
  assert.equal(world.missed, 1);
  advanceBalloons(world, 1 / 60);
  assert.equal(world.missed, 1);
});

test('active long play keeps object counts bounded and accelerates to a capped speed', () => {
  const world = createBalloons(() => .5);
  const initialPace = balloonPace(world);
  for (let i = 0; i < 60 * 60 * 10; i++) {
    advanceBalloons(world, 1 / 60);
    assert.ok(world.balloons.length <= 7);
    assert.ok(world.balloons.length > 0);
    for (const balloon of [...world.balloons]) {
      if (balloon.y < .6) popBalloon(world, balloon.id);
    }
  }
  assert.ok(world.nextId > 50);
  assert.ok(world.score > 50);
  assert.ok(world.time > 599);
  assert.equal(world.missed, 0);
  assert.equal(world.ended, false);
  assert.ok(balloonPace(world) > initialPace);
  assert.equal(balloonPace(world), 3);
});

test('ten misses end the game exactly and freeze both movement and scoring', () => {
  const world = createBalloons();
  world.missed = 9; world.score = 12;
  world.balloons[0].y = -.5;
  world.balloons[1].y = -.5;
  advanceBalloons(world, 1 / 60);
  assert.equal(world.missed, 10);
  assert.equal(world.ended, true);
  assert.equal(world.score, 12);
  const snapshot = JSON.stringify(world);
  advanceBalloons(world, 30);
  assert.equal(popBalloon(world, world.balloons[0]?.id), null);
  assert.equal(JSON.stringify(world), snapshot);
  const fresh = createBalloons();
  assert.equal(fresh.missed, 0);
  assert.equal(fresh.score, 0);
  assert.equal(fresh.ended, false);
  assert.equal(balloonPace(fresh), 1);
});

test('difficulty grows with both score and active play time', () => {
  const world = createBalloons();
  const base = balloonPace(world);
  world.score = 20;
  const afterPops = balloonPace(world);
  world.time = 60;
  assert.ok(afterPops > base);
  assert.ok(balloonPace(world) > afterPops);
});

test('empty skies refill and a long frame cannot make balloons jump', () => {
  const world = createBalloons();
  for (const balloon of [...world.balloons]) popBalloon(world, balloon.id);
  assert.equal(world.score, 3);
  advanceBalloons(world, 1 / 60);
  assert.ok(world.balloons.length > 0);
  assert.ok(world.balloons[0].y < 1);
  const before = world.balloons[0].y;
  advanceBalloons(world, 300);
  assert.ok(before - world.balloons[0].y < .01);
});
