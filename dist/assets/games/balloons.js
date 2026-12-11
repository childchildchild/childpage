import { showGameTutorial } from './game-tutorial.mjs?v=20261130-mobile-fit1';
import { createBalloons, advanceBalloons, popBalloon } from './balloons-world.mjs?v=20261130-speed2';
import { createGameAudio } from './game-audio.mjs';
import { createGameRewards } from './game-rewards.mjs?v=20261211-game-sparks';

const page = document.querySelector('.balloons-page');
const field = document.querySelector('#balloons-field');
const overlay = document.querySelector('#balloons-overlay');
const start = document.querySelector('#balloons-start');
const pauseButton = document.querySelector('#balloons-pause');
const soundButton = document.querySelector('#balloons-sound');
const score = document.querySelector('#balloons-score');
const missed = document.querySelector('#balloons-missed');
const announcement = document.querySelector('#balloons-announcement');
const audio = createGameAudio();
const rewards = createGameRewards(page);
if (window.childpagePreferences?.get().sound) { soundButton.setAttribute('aria-pressed', 'true'); soundButton.setAttribute('aria-label', 'Выключить звук'); soundButton.firstElementChild.className = 'ph-bold ph-speaker-high'; }
let world = createBalloons();
const balloons = new Map();
const effects = new Map();
let running = false;
let started = false;
let soundEnabled = window.childpagePreferences?.get().sound === true;
let frame = 0;
let lastTime = 0;
let width = 360;
let height = 640;
let balloonWidth = 72;
let streak = 0;

function position(balloon) {
  return { x: width * balloon.x + Math.sin(world.time * .85 + balloon.phase) * Math.min(8, width * .014), y: height * balloon.y };
}

function render() {
  if (missed.textContent !== String(world.missed)) {
    streak = 0;
    missed.textContent = String(world.missed);
    if (world.missed) announcement.textContent = `Пропущено шариков: ${world.missed} из 10`;
  }
  const visible = new Set(world.balloons.map(balloon => balloon.id));
  for (const [id, button] of balloons) {
    if (!visible.has(id)) { button.remove(); balloons.delete(id); }
  }
  for (const balloon of world.balloons) {
    let button = balloons.get(balloon.id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button'; button.className = 'balloon';
      button.dataset.balloon = String(balloon.id);
      button.setAttribute('aria-label', `${balloon.name} шарик. Лопнуть`);
      button.style.setProperty('--balloon-color', balloon.color);
      button.style.setProperty('--balloon-shade', balloon.shade);
      const body = document.createElement('span'); body.className = 'balloon-body'; body.setAttribute('aria-hidden', 'true');
      const string = document.createElement('span'); string.className = 'balloon-string'; string.setAttribute('aria-hidden', 'true');
      button.append(body, string); field.append(button); balloons.set(balloon.id, button);
    }
    const at = position(balloon);
    button.style.transform = `translate3d(${at.x - balloonWidth / 2}px,${at.y}px,0) rotate(${Math.sin(world.time * .7 + balloon.phase) * 4}deg)`;
    button.disabled = !running;
    button.tabIndex = at.y < 65 || at.y > height - 40 ? -1 : 0;
  }
  for (const [element, expires] of effects) {
    if (world.time >= expires) { element.remove(); effects.delete(element); }
  }
}

function tick(time) {
  if (!running) return;
  advanceBalloons(world, (time - lastTime) / 1000);
  lastTime = time;
  render();
  if (world.ended) { finish(); return; }
  frame = requestAnimationFrame(tick);
}

function finish() {
  running = false;
  rewards.clear();
  page.classList.add('is-paused');
  pauseButton.disabled = true;
  document.querySelector('#balloons-title').textContent = 'Попробуем ещё?';
  document.querySelector('#balloons-text').textContent = `Лопнуто шариков: ${world.score}. Десять шариков улетели — можно начать новую игру.`;
  start.textContent = 'Ещё раз'; overlay.hidden = false;
  announcement.textContent = `Игра окончена. Лопнуто шариков: ${world.score}. Нажми «Ещё раз».`;
  audio.play('finish');
  render(); start.focus({ preventScroll: true });
}

function pop(button) {
  if (!running) return;
  const balloon = popBalloon(world, Number(button.dataset.balloon));
  if (!balloon) return;
  const at = position(balloon);
  const rewardAnchor = (streak + 1) % 5 === 0 ? button.getBoundingClientRect() : null;
  const effect = document.createElement('span'); effect.className = 'balloon-pop'; effect.setAttribute('aria-hidden', 'true');
  effect.style.left = `${at.x}px`; effect.style.top = `${at.y + balloonWidth * .5}px`;
  effect.style.setProperty('--balloon-color', balloon.color);
  const plus = document.createElement('span'); plus.textContent = '+1'; effect.append(plus);
  field.append(effect); effects.set(effect, world.time + .45);
  const wasFocused = document.activeElement === button;
  render(); score.textContent = String(world.score);
  streak++;
  if (streak % 5 === 0 && rewardAnchor) rewards.show(`Серия: ${streak} без пропусков!`, 'balloon', {
    x: rewardAnchor.left + rewardAnchor.width / 2,
    y: rewardAnchor.top + rewardAnchor.height / 3,
  });
  announcement.textContent = `Лопнувших шариков: ${world.score}`;
  audio.play('pop');
  if (wasFocused) [...balloons.values()].find(node => !node.disabled && node.tabIndex === 0)?.focus({ preventScroll: true });
}

field.addEventListener('pointerdown', event => {
  const button = event.target.closest('.balloon');
  if (!button) return;
  event.preventDefault(); pop(button);
});
field.addEventListener('click', event => {
  if (event.detail !== 0) return;
  const button = event.target.closest('.balloon');
  if (button) pop(button);
});

function pause() {
  if (!running) return;
  rewards.clear();
  running = false; cancelAnimationFrame(frame); page.classList.add('is-paused');
  pauseButton.setAttribute('aria-pressed', 'true'); pauseButton.setAttribute('aria-label', 'Продолжить игру');
  pauseButton.firstElementChild.className = 'ph-bold ph-play';
  document.querySelector('#balloons-title').textContent = 'Передохнём?';
  document.querySelector('#balloons-text').textContent = 'Шарики подождут. Продолжай, когда захочешь.';
  start.textContent = 'Продолжить'; overlay.hidden = false;
  render();
}

function resume() {
  if (world.ended) {
    for (const button of balloons.values()) button.remove();
    balloons.clear();
    for (const effect of effects.keys()) effect.remove();
    effects.clear();
    world = createBalloons();
    streak = 0;
    world.exitY = -balloonWidth * 1.65 / height;
    score.textContent = '0'; missed.textContent = '0';
    announcement.textContent = 'Новая игра!';
  }
  started = true; running = true; overlay.hidden = true; page.classList.remove('is-paused');
  pauseButton.disabled = false;
  pauseButton.setAttribute('aria-pressed', 'false'); pauseButton.setAttribute('aria-label', 'Пауза');
  pauseButton.firstElementChild.className = 'ph-bold ph-pause';
  lastTime = performance.now(); cancelAnimationFrame(frame); render(); frame = requestAnimationFrame(tick);
  if (window.childpagePreferences?.prefersReducedMotion()) pause();
}

start.addEventListener('click', resume);
pauseButton.addEventListener('click', () => { if (started && !world.ended) { if (running) pause(); else resume(); } });
soundButton.addEventListener('click', async () => {
  soundButton.disabled = true;
  soundEnabled = await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
  soundButton.firstElementChild.className = soundEnabled ? 'ph-bold ph-speaker-high' : 'ph-bold ph-speaker-slash';
  soundButton.disabled = false;
  if (soundEnabled) audio.play('pop');
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', pause);
new ResizeObserver(() => {
  const rect = field.getBoundingClientRect(); width = rect.width; height = rect.height;
  balloonWidth = Math.min(100, Math.max(72, window.innerWidth * .11));
  world.exitY = -balloonWidth * 1.65 / height;
  render();
}).observe(field);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});

showGameTutorial('balloons', resume);

document.addEventListener('childpage-preferences-change', event => { if (event.detail.effectiveReduceMotion && running) pause(); });
