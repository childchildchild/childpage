export const colors = [
  { name: 'Розовый', color: '#f59eae', shade: '#d97994' },
  { name: 'Голубой', color: '#8bbcf1', shade: '#638fce' },
  { name: 'Жёлтый', color: '#ffcf71', shade: '#dfa64c' },
  { name: 'Зелёный', color: '#95ceb2', shade: '#64a78f' },
  { name: 'Сиреневый', color: '#b8a5e7', shade: '#8d7ac3' },
  { name: 'Оранжевый', color: '#ffb48b', shade: '#df8a68' },
];

function addBalloon(world, y = 1.04) {
  const id = world.nextId++;
  const color = colors[Math.floor(world.random() * colors.length)];
  world.balloons.push({ id, x: ((id - 1) % 4 + .5) / 4, y, speed: .13 + world.random() * .04, phase: world.random() * Math.PI * 2, ...color });
}

export function createBalloons(random = Math.random) {
  const world = { balloons: [], score: 0, missed: 0, ended: false, time: 0, spawnWait: .45, nextId: 1, exitY: -.2, random };
  addBalloon(world, .45); addBalloon(world, .64); addBalloon(world, .82);
  return world;
}

export function balloonPace(world) {
  return Math.min(3, 1 + world.score * .012 + world.time / 150);
}

export function advanceBalloons(world, seconds) {
  if (world.ended) return;
  const dt = Math.min(Math.max(seconds, 0), .05);
  world.time += dt;
  world.spawnWait -= dt;
  const pace = balloonPace(world);
  for (const balloon of world.balloons) balloon.y -= balloon.speed * pace * dt;
  const remaining = world.balloons.filter(balloon => balloon.y > world.exitY);
  world.missed = Math.min(10, world.missed + world.balloons.length - remaining.length);
  world.balloons = remaining;
  if (world.missed === 10) { world.ended = true; return; }
  if (world.spawnWait <= 0 || world.balloons.length < 3) {
    if (world.balloons.length < 7) addBalloon(world, world.balloons.length < 3 ? .92 : 1.04);
    world.spawnWait = .45 / Math.sqrt(pace);
  }
}

export function popBalloon(world, id) {
  if (world.ended) return null;
  const index = world.balloons.findIndex(balloon => balloon.id === id);
  if (index < 0) return null;
  const [balloon] = world.balloons.splice(index, 1);
  world.score++;
  return balloon;
}
