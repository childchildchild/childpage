import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, flap, step } from '../dist/assets/games/bird-world.mjs';

test('ground contact ends the flight and freezes the final score and world', () => {
  const world = createWorld(() => .5);
  for (let i = 0; i < 600 && !world.ended; i++) step(world, 1 / 60);
  assert.equal(world.ended, true);
  assert.equal(world.bird.y, 494);
  const snapshot = JSON.stringify(world);
  flap(world); step(world, 1);
  assert.equal(JSON.stringify(world), snapshot);
});

test('cloud contact ends the flight without resetting collected stars', () => {
  const world = createWorld();
  world.score = 3; world.bird.y = 450;
  world.gates.push({x:128, center:210, collected:false});
  step(world, 1 / 60);
  assert.equal(world.ended, true);
  assert.equal(world.bird.vy, 0);
  assert.equal(world.score, 3);
});

test('a clear passage stays playable and a fresh flight resets the score', () => {
  const world = createWorld();
  world.gates.push({x:128, center:240, collected:false});
  step(world, 1 / 60);
  assert.equal(world.ended, false);
  assert.equal(world.score, 1);
  const fresh = createWorld();
  assert.equal(fresh.ended, false);
  assert.equal(fresh.score, 0);
  assert.equal(fresh.gates.length, 0);
  flap(fresh);
  assert.ok(fresh.bird.vy < 0);
});

test('each star is collected only once and long frame gaps are bounded', () => {
  const world = createWorld();
  world.gates.push({x:128, center:240, collected:false});
  step(world, 1 / 60); step(world, 1 / 60);
  assert.equal(world.score, 1);
  const distance = world.distance;
  step(world, 120);
  assert.ok(world.distance - distance < 2);
});

test('columns appear beyond wide screens and unload only after two extra spacings', () => {
  const world = createWorld();
  world.viewLeft = -200; world.viewRight = 560;
  step(world, 1 / 60);
  assert.ok(world.gates[0].x - 36 > world.viewRight);
  world.gates.push({x:-650, center:250, collected:true}, {x:-800, center:250, collected:true});
  step(world, 1 / 60);
  assert.ok(world.gates.some(gate => gate.x < -650 && gate.x > -760));
  assert.ok(!world.gates.some(gate => gate.x < -760));
});
