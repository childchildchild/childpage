export function createWorld(random = Math.random) {
  return { bird: { x: 128, y: 240, vy: 0 }, gates: [], score: 0, distance: 0, ended: false, random, nextGate: 0, viewLeft: 0, viewRight: 360 };
}

export function flap(world) {
  if (world.ended) return;
  world.bird.vy = -172;
}

export function step(world, seconds) {
  if (world.ended) return;
  // Small steps keep collisions reliable even after a slow frame.
  const dt = Math.min(Math.max(seconds, 0), .04);
  const bird = world.bird;
  world.distance += 42 * dt;
  bird.vy = Math.min(145, bird.vy + 380 * dt);
  bird.y += bird.vy * dt;
  if (bird.y >= 494) { bird.y = 494; bird.vy = 0; world.ended = true; return; }
  if (bird.y < 22) { bird.y = 22; bird.vy = 25; }
  if (world.distance >= world.nextGate) {
    world.gates.push({ x: world.viewRight + 80, center: 210 + world.random() * 90, collected: false });
    world.nextGate += 240;
  }
  for (const gate of world.gates) {
    gate.x -= 42 * dt;
    const nearCloud = Math.abs(bird.x - gate.x) < 49;
    if (nearCloud && Math.abs(bird.y - gate.center) > 82) {
      bird.vy = 0;
      world.ended = true;
      return;
    }
    if (!gate.collected && Math.hypot(bird.x - gate.x, bird.y - gate.center) < 34) {
      gate.collected = true;
      world.score++;
    }
  }
  // Keep two extra column spacings outside the actual viewport before unloading.
  world.gates = world.gates.filter(gate => gate.x > world.viewLeft - 80 - 2 * 240);
}
