import { showGameTutorial } from './game-tutorial.mjs?v=20261130-mobile-fit1';
import { createWords, nextLetter, chooseLetter, advanceWord } from './words-world.mjs';
import { createGameAudio } from './game-audio.mjs';
import { createGameRewards } from './game-rewards.mjs?v=20261211-game-sparks';

const bank = document.querySelector('#words-bank');
const slots = document.querySelector('#words-slots');
const picture = document.querySelector('#words-picture');
const progress = document.querySelector('#words-progress');
const message = document.querySelector('#words-message');
const next = document.querySelector('#words-next');
const hintButton = document.querySelector('#words-hint');
const soundButton = document.querySelector('#words-sound');
const announcement = document.querySelector('#words-announcement');
const audio = createGameAudio();
const rewards = createGameRewards(bank.closest('.game-page'));
if (window.childpagePreferences?.get().sound) { soundButton.setAttribute('aria-pressed', 'true'); soundButton.setAttribute('aria-label', 'Выключить звук'); soundButton.firstElementChild.className = 'ph-bold ph-speaker-high'; }
let state;
let hinted = false;
let busy = false;
let soundEnabled = window.childpagePreferences?.get().sound === true;
let timer;
let letterButtons = [];
let cells = [];

function sync() {
  cells.forEach((cell, index) => {
    const filled = state.filled[index];
    const hint = hinted && index === state.filled.length && !state.complete;
    cell.textContent = filled || (hint ? nextLetter(state) : '');
    cell.className = `word-slot${filled ? ' is-filled' : hint ? ' is-hint' : ''}`;
    cell.setAttribute('aria-label', filled ? `Буква ${index + 1}: ${filled}` : hint ? `Подсказка: ${nextLetter(state)}` : `Пустая клетка ${index + 1}`);
  });
  letterButtons.forEach((button, index) => {
    const token = state.bank[index];
    const used = state.used.includes(token.id);
    button.disabled = used || state.complete;
    button.classList.toggle('is-used', used);
    button.classList.toggle('is-hint', hinted && !used && token.letter === nextLetter(state));
  });
  hintButton.disabled = state.complete;
  hintButton.setAttribute('aria-pressed', String(hinted && !state.complete));
}

function choose(id) {
  if (!state || busy) return;
  const result = chooseLetter(state, id);
  if (result === 'ignored') return;
  if (result === 'wrong') {
    busy = true;
    const token = state.bank.find(token => token.id === id);
    const button = letterButtons[state.bank.indexOf(token)];
    const cell = cells[state.filled.length];
    cell.textContent = token.letter;
    cell.classList.add('is-wobbling'); button.classList.add('is-trying');
    message.textContent = 'Попробуй другую букву. Всё получится!';
    announcement.textContent = 'Попробуй другую букву';
    timer = setTimeout(() => {
      busy = false; button.classList.remove('is-trying'); sync();
    }, 380);
    return;
  }
  hinted = false;
  sync();
  if (result === 'complete') {
    message.textContent = state.round === state.words.length - 1 ? 'Все слова собрались! Ты молодец!' : ['Здорово! Слово собралось!', 'Отличная работа!', 'Вот это да! Всё получилось!'][state.round % 3];
    message.classList.add('is-complete');
    next.textContent = state.round === state.words.length - 1 ? 'Играть ещё' : 'Дальше';
    next.hidden = false;
    announcement.textContent = `${state.current.word}. ${message.textContent}`;
    audio.play('star');
    if (state.round + 1 === 3 && state.words.length > 3) rewards.show('Уже три слова!', 'text-aa', slots);
    next.focus({ preventScroll: true });
  } else {
    message.textContent = 'Верно! Какая буква дальше?';
    announcement.textContent = `Верно. ${state.filled.length} из ${state.current.word.length} букв`;
    audio.play('flap');
  }
}

function renderRound() {
  clearTimeout(timer); busy = false; hinted = false;
  rewards.clear();
  next.hidden = true; next.disabled = false;
  picture.textContent = state.current.emoji;
  picture.setAttribute('aria-label', state.current.word.toLocaleLowerCase('ru'));
  progress.textContent = `Слово ${state.round + 1} из ${state.words.length}`;
  message.textContent = 'Нажимай на буквы по порядку';
  message.classList.remove('is-complete');
  slots.replaceChildren(); bank.replaceChildren();
  slots.style.setProperty('--letters', String(state.current.word.length));
  cells = [...state.current.word].map(() => {
    const cell = document.createElement('span'); cell.className = 'word-slot'; slots.append(cell); return cell;
  });
  letterButtons = state.bank.map(token => {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'word-letter';
    button.textContent = token.letter; button.setAttribute('aria-label', `Буква ${token.letter}`);
    button.addEventListener('click', () => choose(token.id));
    bank.append(button); return button;
  });
  sync();
}

async function loadWords() {
  next.disabled = true;
  try {
    const response = await fetch('./words-data.json');
    if (!response.ok) throw new Error('Words unavailable');
    state = createWords(await response.json());
    renderRound();
  } catch {
    progress.textContent = 'Собери слово';
    message.textContent = 'Не получилось открыть слова. Попробуем ещё раз?';
    next.textContent = 'Попробовать ещё'; next.hidden = false; next.disabled = false;
  }
}

hintButton.addEventListener('click', () => {
  if (!state || state.complete || busy) return;
  hinted = true; sync();
  message.textContent = `Ищи букву «${nextLetter(state)}»`;
  announcement.textContent = `Следующая буква: ${nextLetter(state)}`;
});
next.addEventListener('click', () => {
  if (!state) { loadWords(); return; }
  if (advanceWord(state)) { renderRound(); letterButtons[0].focus({ preventScroll: true }); }
});
soundButton.addEventListener('click', async () => {
  soundButton.disabled = true;
  soundEnabled = await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed', String(soundEnabled));
  soundButton.setAttribute('aria-label', soundEnabled ? 'Выключить звук' : 'Включить звук');
  soundButton.firstElementChild.className = soundEnabled ? 'ph-bold ph-speaker-high' : 'ph-bold ph-speaker-slash';
  soundButton.disabled = false;
  if (soundEnabled) audio.play('star');
});
document.addEventListener('keydown', event => {
  if (!state || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return;
  const letter = event.key.toLocaleUpperCase('ru');
  const token = state.bank.find(token => token.letter === letter && !state.used.includes(token.id));
  if (token) { event.preventDefault(); choose(token.id); }
});
window.addEventListener('pagehide', () => {
  clearTimeout(timer);
  if (busy) {
    busy = false;
    letterButtons.forEach(button => button.classList.remove('is-trying'));
    sync();
  }
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(() => {});
await loadWords();

showGameTutorial('words', () => document.querySelector('.word-letter')?.focus({preventScroll:true}),state?.current.word);
