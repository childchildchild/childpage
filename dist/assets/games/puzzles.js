import {shuffledPieces, nearSlot, puzzleProgress, puzzleShape} from './puzzles-world.mjs?v=20261206-jigsaw1';
import {showGameTutorial} from './game-tutorial.mjs?v=20261206-book1';

const root = document.querySelector('#puzzles-content');
const back = document.querySelector('#puzzles-back');
const announcement = document.querySelector('#puzzles-announcement');
// Some browsers throw even when accessing localStorage, before getItem is called.
let storage;
try { storage = window.localStorage; } catch {}
const progress = puzzleProgress(storage);
let themes = [], theme, picture, screen = 'themes', loadId = 0, drag, game, pageIndex = 0;
const levels = [
  {id:'easy', title:'Легко', cols:2, rows:2},
  {id:'medium', title:'Средне', cols:4, rows:3},
  {id:'hard', title:'Сложно', cols:6, rows:5},
];
let level = levels[0], hintTimer, scrollFrame = 0;
const svgNS = 'http://www.w3.org/2000/svg';
let shapeId = 0;

function pieceArt(index, cols, rows, source, empty = false) {
  const svg = document.createElementNS(svgNS, 'svg');
  svg.classList.add('puzzles-art');
  svg.setAttribute('viewBox', '-30 -30 160 160');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = puzzleShape(index, cols, rows);
  if (empty) {
    const silhouette = document.createElementNS(svgNS, 'path');
    silhouette.setAttribute('d', path);
    silhouette.setAttribute('class', 'puzzles-silhouette');
    svg.append(silhouette);
  } else {
    const id = `puzzles-cut-${++shapeId}`;
    const defs = document.createElementNS(svgNS, 'defs');
    const clip = document.createElementNS(svgNS, 'clipPath');
    clip.id = id;
    const cut = document.createElementNS(svgNS, 'path');
    cut.setAttribute('d', path);
    clip.append(cut); defs.append(clip);
    const art = document.createElementNS(svgNS, 'image');
    art.setAttribute('href', source);
    art.setAttribute('x', String(-100 * (index % cols)));
    art.setAttribute('y', String(-100 * Math.floor(index / cols)));
    art.setAttribute('width', String(100 * cols));
    art.setAttribute('height', String(100 * rows));
    art.setAttribute('preserveAspectRatio', 'none');
    art.setAttribute('clip-path', `url(#${id})`);
    const outline = document.createElementNS(svgNS, 'path');
    outline.setAttribute('d', path);
    outline.setAttribute('class', 'puzzles-cutline');
    svg.append(defs, art, outline);
  }
  return svg;
}

function node(tag, className = '', text) {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
function icon(name) {
  const element = node('i', `ph-bold ph-${name}`);
  element.setAttribute('aria-hidden', 'true');
  return element;
}
function button(text, action, primary = false) {
  const element = node('button', `action-button puzzles-button${primary ? ' is-primary' : ''}`, text);
  element.type = 'button'; element.addEventListener('click', action);
  return element;
}
function image(source, alt, className = '') {
  const element = node('img', className);
  element.src = source; element.alt = alt; element.loading = 'lazy'; element.decoding = 'async';
  return element;
}
function pictureName(item) { return item.title || `Картинка ${item.order}`; }
function pictureCaption(item) { return /^\[.+\]$/.test(item.caption?.trim() || '') ? '' : item.caption?.trim() || ''; }
function countLabel(count) {
  const word = count % 10 === 1 && count % 100 !== 11 ? 'картинка'
    : count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14) ? 'картинки' : 'картинок';
  return `${count} ${word}`;
}
function completeCount(item) {
  const ids = progress.completed(item.id);
  return item.pictures.filter(entry => ids.has(entry.id)).length;
}
function begin(next, keepScroll = false) {
  cancelDrag(); loadId++; game = null; screen = next;
  clearTimeout(hintTimer);
  root.classList.remove('puzzles-choice', 'puzzles-win', 'puzzles-book-mode', 'puzzles-playing');
  root.replaceChildren(); root.removeAttribute('aria-busy');
  back.setAttribute('aria-label', next === 'themes' ? 'Назад к играм' : next === 'pictures' ? 'Назад к историям' : 'Назад к книге');
  announcement.textContent = '';
  if (!keepScroll) window.scrollTo({top:0, behavior:'instant'});
}
function heading(text) {
  const title = node('h2', '', text); title.tabIndex = -1; root.append(title);
  title.focus({preventScroll:true});
}
function actions(...items) {
  const row = node('div', 'puzzles-actions'); row.append(...items); root.append(row);
}
function showThemes() {
  begin('themes'); root.classList.add('puzzles-book-mode'); heading('Выбери историю');
  root.append(node('p', 'puzzles-copy puzzles-center', 'Открой книжку и выбери картинку для пазла.'));
  const grid = node('div', 'puzzles-bookshelf');
  for (const item of themes) {
    const card = node('button', 'puzzles-book-cover'); card.type = 'button';
    const art = node('span', 'puzzles-cover-art');
    const cover = image(item.cover, ''); cover.loading = 'eager'; art.append(cover);
    const details = node('span', 'puzzles-cover-details');
    details.append(node('span', 'puzzles-cover-eyebrow', 'Книжка с пазлами'),
      node('strong', '', item.title), node('span', 'puzzles-cover-count', countLabel(item.pictures.length)));
    const count = completeCount(item);
    if (count) details.append(node('span', 'puzzles-cover-progress', `Собрано ${count} из ${item.pictures.length}`));
    details.append(node('span', 'puzzles-cover-open', 'Открыть книгу →'));
    card.append(art, details);
    card.addEventListener('click', () => { theme = item; showPictures(0, 'open'); });
    grid.append(card);
  }
  root.append(grid);
}
function showPictures(index = pageIndex, direction = 'next') {
  pageIndex = Math.max(0, Math.min(theme.pictures.length - 1, index));
  picture = theme.pictures[pageIndex];
  begin('pictures', direction !== 'open'); root.classList.add('puzzles-book-mode');
  const intro = node('div', 'puzzles-book-intro');
  intro.append(node('span', 'puzzles-book-kicker', theme.title), node('h2', '', 'Листай историю'));
  root.append(intro);
  const spread = node('section', `puzzles-book-spread turn-${direction}`);
  spread.setAttribute('aria-label', `Страница ${pageIndex + 1} из ${theme.pictures.length}`);
  const left = node('div', 'puzzles-book-page puzzles-book-page-info');
  const right = node('div', 'puzzles-book-page puzzles-book-page-picture');
  left.append(node('span', 'puzzles-book-number', `Страница ${pageIndex + 1} / ${theme.pictures.length}`),
    node('h3', '', pictureName(picture)));
  if (pictureCaption(picture)) left.append(node('p', 'puzzles-book-caption', pictureCaption(picture)));
  const done = progress.completed(theme.id).has(picture.id);
  left.append(node('span', 'puzzles-book-status', done ? '✓ Пазл собран' : 'Собери картинку по деталям'));
  const pageImage = image(picture.file, pictureName(picture)); pageImage.loading = 'eager';
  right.append(pageImage);
  for (const neighbor of [theme.pictures[pageIndex - 1], theme.pictures[pageIndex + 1]]) {
    if (neighbor) { const preload = new Image(); preload.src = neighbor.file; }
  }
  spread.append(left, right); root.append(spread);
  const navigation = node('div', 'puzzles-book-navigation');
  const previous = button('', () => showPictures(pageIndex - 1, 'previous'));
  previous.classList.add('puzzles-page-arrow'); previous.setAttribute('aria-label', 'Предыдущая страница');
  previous.append(icon('arrow-left')); previous.disabled = pageIndex === 0;
  const next = button('', () => showPictures(pageIndex + 1, 'next'));
  next.classList.add('puzzles-page-arrow'); next.setAttribute('aria-label', 'Следующая страница');
  next.append(icon('arrow-right')); next.disabled = pageIndex === theme.pictures.length - 1;
  navigation.append(previous, node('span', 'puzzles-page-count', `${pageIndex + 1} из ${theme.pictures.length}`), next);
  root.append(navigation);
  const setup = node('div', 'puzzles-book-setup');
  setup.append(node('span', 'puzzles-setup-label', 'Сложность'));
  const choices = node('div', 'puzzles-levels');
  for (const entry of levels) {
    const choice = button('', () => {
      level = entry;
      for (const item of choices.children) { item.classList.toggle('is-selected', item === choice); item.setAttribute('aria-pressed', String(item === choice)); }
    });
    choice.classList.add('puzzles-level'); choice.dataset.level = entry.id;
    choice.setAttribute('aria-pressed', String(level.id === entry.id));
    choice.classList.toggle('is-selected', level.id === entry.id);
    choice.append(node('strong', '', entry.title), node('span', '', `${entry.rows * entry.cols} дет.`));
    choices.append(choice);
  }
  setup.append(choices, button('Собрать пазл', () => startPuzzle(level.id), true));
  root.append(setup);
  intro.querySelector('h2').tabIndex = -1;
  intro.querySelector('h2').focus({preventScroll:true});
  announcement.textContent = `Страница ${pageIndex + 1} из ${theme.pictures.length}. ${pictureName(picture)}.`;
  if (!progress.persistent) root.append(node('p', 'puzzles-copy puzzles-center', 'Прогресс сохранится только до закрытия страницы.'));
  let touchStart = null;
  spread.addEventListener('touchstart', event => { touchStart = event.changedTouches[0]?.clientX ?? null; }, {passive:true});
  spread.addEventListener('touchend', event => {
    if (touchStart === null) return;
    const distance = event.changedTouches[0].clientX - touchStart; touchStart = null;
    if (Math.abs(distance) < 70) return;
    if (distance < 0 && pageIndex < theme.pictures.length - 1) showPictures(pageIndex + 1, 'next');
    if (distance > 0 && pageIndex > 0) showPictures(pageIndex - 1, 'previous');
  }, {passive:true});
  root.onkeydown = event => {
    if (screen !== 'pictures' || event.target.closest('button,a')) return;
    if (event.key === 'ArrowLeft' && pageIndex > 0) { event.preventDefault(); showPictures(pageIndex - 1, 'previous'); }
    if (event.key === 'ArrowRight' && pageIndex < theme.pictures.length - 1) { event.preventDefault(); showPictures(pageIndex + 1, 'next'); }
  };
}
async function startPuzzle(levelId) {
  if (typeof levelId === 'string') level = levels.find(entry => entry.id === levelId) || levels[0];
  begin('loading'); heading(pictureName(picture));
  root.setAttribute('aria-busy', 'true'); root.append(node('p', 'puzzles-copy', 'Готовим картинку…'));
  const request = loadId, selected = picture, asset = new Image();
  try {
    asset.src = selected.file; await asset.decode();
    if (request !== loadId) return;
    if (!asset.naturalWidth || !asset.naturalHeight) throw new Error('Empty image');
    renderPuzzle(asset);
  } catch {
    if (request !== loadId) return;
    root.removeAttribute('aria-busy');
    root.lastElementChild.textContent = 'Картинка не загрузилась. Попробуем ещё раз?';
    actions(button('Попробовать ещё раз', startPuzzle, true), button('К книге', () => showPictures(pageIndex, 'open')));
  }
}
function renderPuzzle(asset) {
  begin('playing'); root.classList.add('puzzles-playing'); heading(pictureName(picture));
  root.append(node('p', 'puzzles-copy', 'Перетащи деталь на её место или сначала нажми на неё, затем на поле.'));
  const count = level.cols * level.rows;
  const status = node('p', 'puzzles-progress', `На месте 0 из ${count}`); status.setAttribute('role', 'status');
  root.append(status);
  const layout = node('div', 'puzzles-layout');
  layout.style.setProperty('--puzzles-ratio', `${asset.naturalWidth} / ${asset.naturalHeight}`);
  layout.style.setProperty('--puzzles-ratio-number', asset.naturalWidth / asset.naturalHeight);
  layout.style.setProperty('--puzzles-cols', level.cols);
  layout.style.setProperty('--puzzles-rows', level.rows);
  layout.style.setProperty('--puzzles-tray-cols', Math.min(4, level.cols));
  const board = node('div', 'puzzles-board'), tray = node('div', 'puzzles-tray');
  board.setAttribute('role', 'group'); board.setAttribute('aria-label', 'Поле для пазла');
  tray.setAttribute('role', 'group'); tray.setAttribute('aria-label', 'Детали пазла');
  const boardPane = node('div', 'puzzles-board-pane');
  boardPane.setAttribute('aria-label', 'Поле пазла');
  boardPane.append(node('span', 'puzzles-surface-label', 'Поле'));
  tray.append(node('span', 'puzzles-surface-label', 'Детали'));
  game = {placed:new Set(), selected:null, slots:[], pieces:[], status, count, boardPane};
  for (let index = 0; index < count; index++) {
    const slot = node('button', 'puzzles-slot'); slot.type = 'button'; slot.dataset.slot = index;
    slot.append(pieceArt(index, level.cols, level.rows, asset.src, true));
    slot.setAttribute('aria-label', `Место ${index + 1}`);
    slot.addEventListener('click', () => { if (game?.selected === index) place(index); });
    game.slots[index] = slot; board.append(slot);
  }
  for (const index of shuffledPieces(count)) {
    const piece = node('button', 'puzzles-piece'); piece.type = 'button'; piece.dataset.piece = index;
    piece.append(pieceArt(index, level.cols, level.rows, asset.src));
    piece.setAttribute('aria-label', `Деталь ${index + 1}`); piece.setAttribute('aria-pressed', 'false');
    piece.addEventListener('pointerdown', event => startDrag(event, index));
    piece.addEventListener('pointermove', moveDrag);
    piece.addEventListener('pointerup', endDrag);
    piece.addEventListener('pointercancel', cancelDrag);
    piece.addEventListener('lostpointercapture', cancelDrag);
    // Pointer releases select directly; native keyboard activation uses detail === 0.
    piece.addEventListener('click', event => { if (event.detail === 0) selectPiece(index); });
    game.pieces[index] = piece; tray.append(piece);
  }
  const hint = image(picture.file, '', 'puzzles-hint'); hint.hidden = true;
  board.append(hint); boardPane.append(board); layout.append(boardPane, tray); root.append(layout);
  const hintButton = button('', () => {
    hint.hidden = false; hintButton.disabled = true;
    hintTimer = setTimeout(() => { hint.hidden = true; hintButton.disabled = false; }, 2000);
  });
  hintButton.append(icon('lightbulb'), node('span', '', 'Подсказка'));
  actions(hintButton, button('Ещё раз', startPuzzle), button('К книге', () => showPictures(pageIndex, 'open')));
}
function selectPiece(index) {
  if (!game || game.placed.has(index)) return;
  game.selected = index;
  for (let i = 0; i < game.count; i++) {
    game.pieces[i].classList.toggle('is-selected', i === index);
    game.pieces[i].setAttribute('aria-pressed', String(i === index));
  }
  announcement.textContent = `Деталь ${index + 1} выбрана. Нажми на её место на поле.`;
}
function startDrag(event, index) {
  if (!game || drag || game.placed.has(index) || !event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const piece = event.currentTarget, rect = piece.getBoundingClientRect();
  drag = {piece, index, pointer:event.pointerId, rect, startX:event.clientX, startY:event.clientY,
    x:event.clientX, y:event.clientY, dx:event.clientX - rect.x, dy:event.clientY - rect.y, moved:false, ghost:null};
  piece.setPointerCapture(event.pointerId);
  document.body.classList.add('puzzles-dragging');
  scrollFrame = requestAnimationFrame(autoScroll);
}
function autoScroll() {
  if (!drag) return;
  if (!drag.moved) { scrollFrame = requestAnimationFrame(autoScroll); return; }
  // Keep the board reachable while dragging a piece from a long tray on a phone.
  const edge = back.getBoundingClientRect().height;
  const y = drag.y < edge ? -edge / 4 : drag.y > innerHeight - edge ? edge / 4 : 0;
  if (y) window.scrollBy(0, y);
  const rect = game.boardPane.getBoundingClientRect();
  if (drag.y >= rect.top && drag.y <= rect.bottom) {
    const x = drag.x < rect.left + edge ? -edge / 4 : drag.x > rect.right - edge ? edge / 4 : 0;
    if (x) game.boardPane.scrollBy(x, 0);
  }
  scrollFrame = requestAnimationFrame(autoScroll);
}
function moveDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  event.preventDefault();
  drag.x = event.clientX; drag.y = event.clientY;
  if (!drag.moved && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 5) return;
  if (!drag.ghost) {
    const ghost = drag.piece.cloneNode(true);
    ghost.className = 'puzzles-piece is-floating'; ghost.removeAttribute('data-piece');
    ghost.removeAttribute('aria-pressed'); ghost.setAttribute('aria-hidden', 'true'); ghost.tabIndex = -1;
    ghost.style.width = `${drag.rect.width}px`; ghost.style.height = `${drag.rect.height}px`;
    document.body.append(ghost); drag.ghost = ghost;
    drag.piece.classList.add('is-dragging');
  }
  drag.moved = true;
  drag.ghost.style.transform = `translate(${drag.x - drag.dx}px,${drag.y - drag.dy}px)`;
}
function endDrag(event) {
  if (!drag || drag.pointer !== event.pointerId) return;
  const current = drag;
  const slot = game.slots[current.index].getBoundingClientRect();
  const center = {x:event.clientX - current.dx + current.rect.width / 2, y:event.clientY - current.dy + current.rect.height / 2};
  cancelDrag();
  if (current.moved && nearSlot(center, slot)) place(current.index);
  else selectPiece(current.index);
}
function cancelDrag() {
  cancelAnimationFrame(scrollFrame);
  const current = drag; drag = null;
  if (current) {
    current.ghost?.remove(); current.piece.classList.remove('is-dragging');
    if (current.piece.hasPointerCapture(current.pointer)) current.piece.releasePointerCapture(current.pointer);
  }
  document.body.classList.remove('puzzles-dragging');
}
function place(index) {
  if (!game || game.placed.has(index)) return;
  game.placed.add(index); game.selected = null;
  const piece = game.pieces[index], slot = game.slots[index];
  piece.style.visibility = 'hidden'; piece.disabled = true;
  piece.classList.remove('is-selected'); piece.setAttribute('aria-pressed', 'false');
  slot.classList.add('is-placed'); slot.setAttribute('aria-label', `Деталь ${index + 1} на месте`);
  slot.replaceChildren(pieceArt(index, level.cols, level.rows, picture.file));
  game.status.textContent = `На месте ${game.placed.size} из ${game.count}`;
  if (game.placed.size === game.count) {
    progress.finish(theme.id, picture.id);
    showWin();
  }
}
function showWin() {
  begin('win'); root.classList.add('puzzles-win');
  const finished = completeCount(theme) === theme.pictures.length;
  heading(finished ? 'Вся история собрана!' : 'Ура! Картинка собрана!');
  root.append(image(picture.file, pictureName(picture), 'puzzles-result'));
  if (pictureCaption(picture)) root.append(node('p', 'puzzles-caption', pictureCaption(picture)));
  const next = theme.pictures[theme.pictures.indexOf(picture) + 1];
  const controls = [];
  if (finished) controls.push(button('Листать книгу', () => showPictures(0, 'open'), true));
  if (next) controls.push(button('Следующая страница', () => showPictures(pageIndex + 1, 'open'), true));
  controls.push(button('Ещё раз', startPuzzle), button('К книге', () => showPictures(pageIndex, 'open')));
  actions(...controls);
  if (!progress.persistent) root.append(node('p', 'puzzles-copy', 'Прогресс сохранён только до закрытия страницы.'));
}
back.addEventListener('click', event => {
  if (screen === 'themes') return;
  event.preventDefault();
  if (screen === 'pictures') showThemes();
  else showPictures(pageIndex, 'open');
});
window.addEventListener('resize', cancelDrag);
window.addEventListener('blur', cancelDrag);
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelDrag(); });

async function loadThemes() {
  begin('themes'); root.setAttribute('aria-busy', 'true');
  root.append(node('p', 'puzzles-copy', 'Загружаем темы…'));
  try {
    const response = await fetch('./puzzles-data/themes.json?v=20261206-cover1');
    if (!response.ok) throw new Error('Themes unavailable');
    const data = await response.json();
    const localPath = value => typeof value === 'string' && /^puzzles-data\/[a-z0-9-]+\/[a-z0-9-]+\.(?:webp|png)$/.test(value);
    if (!Array.isArray(data.themes) || !data.themes.length) throw new Error('Empty themes');
    const ids = new Set();
    for (const item of data.themes) {
      if (!/^[a-z0-9-]+$/.test(item.id) || ids.has(item.id) || !item.title || !localPath(item.cover) || !Array.isArray(item.pictures) || !item.pictures.length) throw new Error('Invalid theme');
      ids.add(item.id);
      const pictureIds = new Set(), orders = new Set();
      for (const entry of item.pictures) {
        if (!/^[a-z0-9-]+$/.test(entry.id) || pictureIds.has(entry.id) || !Number.isInteger(entry.order) || entry.order < 1 || orders.has(entry.order) || !localPath(entry.file) || !localPath(entry.preview) || typeof entry.caption !== 'string') throw new Error('Invalid picture');
        pictureIds.add(entry.id); orders.add(entry.order);
      }
      item.pictures.sort((a,b) => a.order - b.order);
    }
    themes = data.themes; showThemes();
  } catch {
    begin('themes'); heading('Темы пока не загрузились');
    root.append(node('p', 'puzzles-copy', 'Проверь подключение к интернету и попробуй ещё раз.'));
    actions(button('Попробовать ещё раз', loadThemes, true));
  }
}

loadThemes();
showGameTutorial('puzzles');
