import { showGameTutorial } from './game-tutorial.mjs?v=20261130-mobile-fit1';
import { createWorld, flap, step } from './bird-world.mjs?v=20261130-heights1';
import { palette, bird, birdUp, cloud, star, sun } from './pixel-art.mjs';
import { createGameAudio } from './game-audio.mjs';
import { createGameRewards } from './game-rewards.mjs?v=20261211-game-sparks';

const canvas = document.querySelector('#flight');
const ctx = canvas.getContext('2d', { alpha: false });
const pauseButton = document.querySelector('#pause');
const overlay = document.querySelector('#overlay');
const startButton = document.querySelector('#start');
const scoreLabel = document.querySelector('#score');
const announcement = document.querySelector('#game-announcement');
const soundButton = document.querySelector('#sound');
const audio = createGameAudio();
const rewards = createGameRewards(canvas.closest('.game-page'));
if (window.childpagePreferences?.get().sound) { soundButton.setAttribute('aria-pressed', 'true'); soundButton.setAttribute('aria-label', 'Выключить звук'); soundButton.firstElementChild.className = 'ph-bold ph-speaker-high'; }
let soundEnabled = window.childpagePreferences?.get().sound === true;
soundButton.addEventListener('click', async () => {
  soundButton.disabled = true;
  soundEnabled = await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
  soundButton.firstElementChild.className = soundEnabled ? 'ph-bold ph-speaker-high' : 'ph-bold ph-speaker-slash';
  soundButton.disabled = false;
  announcement.textContent = soundEnabled ? 'Звук включён' : 'Звук выключен';
  if (soundEnabled) audio.play('star');
});
let world = createWorld();
let running = false;
let started = false;
let frame = 0;
let lastTime = 0;
let accumulator = 0;
let width = 360;
let height = 540;
let ratio = 1;

function updateViewBounds() {
  const scale = Math.min(width / 360, height / 540);
  world.viewLeft = -(width / scale - 360) / 2;
  world.viewRight = 360 - world.viewLeft;
}

function drawSprite(sprite, x, y, pixel) {
  const left = Math.round(x - sprite[0].length * pixel / 2);
  const top = Math.round(y - sprite.length * pixel / 2);
  for (let row = 0; row < sprite.length; row++) {
    for (let col = 0; col < sprite[row].length;) {
      const color = sprite[row][col];
      let end = col + 1;
      while (sprite[row][end] === color) end++;
      if (palette[color]) {
        ctx.fillStyle = palette[color];
        ctx.fillRect(left + col * pixel, top + row * pixel, (end - col) * pixel, pixel);
      }
      col = end;
    }
  }
}

function paint() {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#b7e5ff'; ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / 360, height / 540);
  ctx.translate(Math.round((width - 360 * scale) / 2), Math.round((height - 540 * scale) / 2));
  ctx.scale(scale, scale);
  drawSprite(sun, 305, 68, 6);
  drawSprite(cloud, 60 - (world.distance * .12 % 150), 95, 3);
  drawSprite(cloud, 290 - (world.distance * .08 % 120), 370, 3);
  for (const gate of world.gates) {
    for (let y = gate.center - 112; y > -35; y -= 32) drawSprite(cloud, gate.x, y, 6);
    for (let y = gate.center + 120; y < 530; y += 32) drawSprite(cloud, gate.x, y, 6);
    if (!gate.collected) drawSprite(star, gate.x, gate.center, 4);
  }
  // Cover the entire bottom of tall phone screens, including the space below the world.
  ctx.fillStyle = '#a5dabb'; ctx.fillRect(-500, 510, 1400, Math.max(30, height / scale));
  ctx.fillStyle = '#77ba9a'; ctx.fillRect(-500, 516, 1400, 6);
  const offset = Math.floor(world.distance * .4) % 24;
  for (let x = -24; x < 390; x += 24) {
    ctx.fillStyle = '#d1f1b1'; ctx.fillRect(x - offset, 510, 12, 6);
    ctx.fillStyle = '#77ba9a'; ctx.fillRect(x - offset + 6, 532, 6, 4);
  }
  // Rotate around the bird's centre so flaps lift its beak and falling lowers it.
  ctx.save();
  ctx.translate(world.bird.x, world.bird.y);
  ctx.rotate(Math.max(-.42, Math.min(.38, world.bird.vy / 430)));
  drawSprite(world.bird.vy < -30 ? birdUp : bird, 0, 0, 3);
  ctx.restore();
}

function tick(time) {
  if (!running) return;
  accumulator += Math.min((time - lastTime) / 1000, .08);
  lastTime = time;
  while (accumulator >= 1 / 60 && !world.ended) { step(world, 1 / 60); accumulator -= 1 / 60; }
  if (scoreLabel.textContent !== String(world.score)) {
    scoreLabel.textContent = String(world.score);
    announcement.textContent = `Звёздочек собрано: ${world.score}`;
    audio.play('star');
    if (!world.ended && (world.score === 1 || world.score % 5 === 0)) {
      const bounds = canvas.getBoundingClientRect();
      const scale = Math.min(width / 360, height / 540);
      const at = {
        x: bounds.left + (width - 360 * scale) / 2 + world.bird.x * scale,
        y: bounds.top + (height - 540 * scale) / 2 + world.bird.y * scale,
      };
      rewards.show(world.score === 1 ? 'Первая звёздочка!' : `На счету ${world.score} звёзд!`, 'star', at);
    }
  }
  paint();
  if (world.ended) { finish(); return; }
  frame = requestAnimationFrame(tick);
}

function finish() {
  running = false;
  rewards.clear();
  audio.play('finish');
  pauseButton.disabled = true;
  document.querySelector('#overlay-title').textContent = 'Попробуем ещё?';
  document.querySelector('#overlay-text').textContent = `Собрано звёздочек: ${world.score}. Нажми «Ещё раз» для нового полёта.`;
  startButton.textContent = 'Ещё раз';
  announcement.textContent = `Полёт окончен. Собрано звёздочек: ${world.score}. Можно сыграть ещё раз.`;
  overlay.hidden = false;
  startButton.focus({ preventScroll: true });
}

function pause() {
  if (!running) return;
  rewards.clear();
  running = false; cancelAnimationFrame(frame);
  pauseButton.setAttribute('aria-pressed', 'true');
  pauseButton.setAttribute('aria-label', 'Продолжить игру');
  pauseButton.firstElementChild.className = 'ph-bold ph-play';
  document.querySelector('#overlay-title').textContent = 'Отдохнём?';
  document.querySelector('#overlay-text').textContent = 'Птичка подождёт. Продолжай, когда захочешь.';
  startButton.textContent = 'Продолжить'; overlay.hidden = false;
}

function resume() {
  if (world.ended) {
    world = createWorld();
    updateViewBounds();
    scoreLabel.textContent = '0';
    announcement.textContent = 'Новый полёт!';
  }
  started = true; running = true; overlay.hidden = true;
  pauseButton.disabled = false;
  pauseButton.setAttribute('aria-pressed', 'false');
  pauseButton.setAttribute('aria-label', 'Пауза');
  pauseButton.firstElementChild.className = 'ph-bold ph-pause';
  accumulator = 0; lastTime = performance.now();
  cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
  canvas.focus({ preventScroll: true });
  if (window.childpagePreferences?.prefersReducedMotion()) pause();
}

function fly() {
  if (!started) resume();
  if (running) { flap(world); audio.play('flap'); }
}

startButton.addEventListener('click', () => { resume(); flap(world); audio.play('flap'); });
pauseButton.addEventListener('click', () => {
  if (!started || world.ended) return;
  if (running) pause(); else { resume(); pauseButton.focus(); }
});
canvas.addEventListener('pointerdown', event => { event.preventDefault(); fly(); });
// Assistive-technology activation does not also emit pointerdown.
canvas.addEventListener('click', event => { if (event.detail === 0) fly(); });
document.addEventListener('keydown', event => {
  if (['Space', 'Enter'].includes(event.code) && !event.repeat && [document.body, canvas].includes(event.target)) { event.preventDefault(); fly(); }
  if (event.key === 'Escape') pause();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', () => { if (running) pause(); });
window.addEventListener('pageshow', () => paint());
new ResizeObserver(() => {
  const rect = canvas.getBoundingClientRect();
  width = rect.width; height = rect.height;
  if (!width || !height) return;
  ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  updateViewBounds();
  paint();
}).observe(canvas);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});

showGameTutorial('bird', () => startButton.click());

document.addEventListener('childpage-preferences-change', event => { if (event.detail.effectiveReduceMotion && running) pause(); });
