import { showGameTutorial } from './game-tutorial.mjs?v=20261130-mobile-fit1';
import { createMemory, reveal, closeUnmatched } from './memory-world.mjs';
import { createGameAudio } from './game-audio.mjs';
import { createGameRewards } from './game-rewards.mjs?v=20261211-game-sparks';

const board = document.querySelector('#memory-board');
const progress = document.querySelector('#memory-progress');
const hint = document.querySelector('#memory-hint');
const win = document.querySelector('#memory-win');
const again = document.querySelector('#memory-again');
const announcement = document.querySelector('#memory-announcement');
const soundButton = document.querySelector('#memory-sound');
const audio = createGameAudio();
const rewards = createGameRewards(board.closest('.game-page'));
if (window.childpagePreferences?.get().sound) { soundButton.setAttribute('aria-pressed', 'true'); soundButton.setAttribute('aria-label', 'Выключить звук'); soundButton.firstElementChild.className = 'ph-bold ph-speaker-high'; }
let soundEnabled = window.childpagePreferences?.get().sound === true;
let state;
let buttons = [];
let timer;
let streak = 0;

function sync() {
  for (const [index, button] of buttons.entries()) {
    const matched = state.matched.includes(index);
    const open = matched || state.open.includes(index);
    button.classList.toggle('is-open', open);
    button.classList.toggle('is-matched', matched);
    button.disabled = matched;
    button.setAttribute('aria-pressed', String(open));
    button.setAttribute('aria-label', open ? `${state.cards[index].name}${matched ? '. Пара найдена' : ''}` : `Карточка ${index + 1}. Открыть`);
  }
  progress.textContent = `Пары: ${state.matched.length / 2} из 6`;
  board.setAttribute('aria-busy', String(state.pending));
}

function choose(index) {
  const result = reveal(state, index);
  if (result === 'ignored') return;
  sync();
  if (result === 'first') {
    hint.textContent = 'А где вторая такая же?';
    audio.play('flap');
  } else if (result === 'miss') {
    streak = 0;
    hint.textContent = 'Запомни картинки и попробуй ещё';
    announcement.textContent = 'Картинки разные. Попробуй ещё.';
    timer = setTimeout(() => {
      closeUnmatched(state); sync();
      hint.textContent = 'Открой две карточки и найди пару';
    }, 1200);
  } else {
    streak++;
    hint.textContent = 'Есть пара! Так держать!';
    announcement.textContent = `Пара найдена. ${progress.textContent}`;
    audio.play('star');
    if (result === 'complete') {
      rewards.clear();
      timer = setTimeout(() => {
        win.hidden = false;
        announcement.textContent = 'Все шесть пар нашлись! Отличная работа!';
        again.focus({ preventScroll: true });
      }, 650);
    } else {
      if (state.matched.length === state.cards.length / 2) rewards.show('Половина пар найдена!', 'cards', buttons[index]);
      else if (streak === 2) rewards.show('Две пары подряд!', 'cards', buttons[index]);
      if (document.activeElement === buttons[index]) buttons.find(button => !button.disabled)?.focus({ preventScroll: true });
    }
  }
}

function restart() {
  clearTimeout(timer);
  rewards.clear();
  streak = 0;
  state = createMemory();
  win.hidden = true;
  hint.textContent = 'Открой две карточки и найди пару';
  board.replaceChildren();
  buttons = state.cards.map((card, index) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'memory-card';
    button.style.setProperty('--card-color', card.color);
    const inner = document.createElement('span'); inner.className = 'memory-card-inner'; inner.setAttribute('aria-hidden', 'true');
    const back = document.createElement('span'); back.className = 'memory-face memory-back';
    const symbol = document.createElement('i'); symbol.className = 'ph-bold ph-sparkle'; back.append(symbol);
    const front = document.createElement('span'); front.className = 'memory-face memory-front';
    const emoji = document.createElement('span'); emoji.className = 'memory-emoji'; emoji.textContent = card.face;
    const mark = document.createElement('i'); mark.className = 'memory-match-mark ph-bold ph-check';
    front.append(emoji, mark); inner.append(back, front); button.append(inner);
    button.addEventListener('click', () => choose(index));
    board.append(button);
    return button;
  });
  sync();
}

soundButton.addEventListener('click', async () => {
  soundButton.disabled = true;
  soundEnabled = await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
  soundButton.firstElementChild.className = soundEnabled ? 'ph-bold ph-speaker-high' : 'ph-bold ph-speaker-slash';
  soundButton.disabled = false;
  if (soundEnabled) audio.play('star');
});
again.addEventListener('click', () => { restart(); buttons[0].focus({ preventScroll: true }); });
document.querySelector('#memory-restart').addEventListener('click', () => { restart(); buttons[0].focus({ preventScroll: true }); });
window.addEventListener('pagehide', () => {
  clearTimeout(timer);
  if (state.pending) { closeUnmatched(state); sync(); }
  if (state.complete) win.hidden = false;
});
restart();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});

showGameTutorial('memory', () => buttons[0]?.focus({preventScroll:true}));
