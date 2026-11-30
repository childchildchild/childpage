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
  assert.ok(world.distance - distance < 2.5);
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

test('passages vary widely, with a visible height change and safe room above the ground',()=>{
  let seed=42;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const world=createWorld(random),centres=[];
  for(let i=0;i<100;i++){
    world.bird.y=240;world.bird.vy=0;world.gates=[];world.nextGate=world.distance;
    step(world,1/60);centres.push(world.gates[0].center);
  }
  assert.ok(Math.min(...centres)<165);assert.ok(Math.max(...centres)>345);
  for(let i=0;i<centres.length;i++){
    assert.ok(centres[i]>=145&&centres[i]<=365);
    if(i)assert.ok(Math.abs(centres[i]-centres[i-1])>=65-1e-9);
  }
});
