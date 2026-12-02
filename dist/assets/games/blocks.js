import { showGameTutorial } from './game-tutorial.mjs?v=20261130-mobile-fit1';
import { createBlocks, canPlace, placeBlock } from './blocks-world.mjs?v=20261130-line-score1';
import { createGameAudio } from './game-audio.mjs';

const board = document.querySelector('#blocks-board');
const tray = document.querySelector('#blocks-tray');
const score = document.querySelector('#blocks-score');
const bestLabel = document.querySelector('#blocks-best');
const message = document.querySelector('#blocks-message');
const overlay = document.querySelector('#blocks-overlay');
const action = document.querySelector('#blocks-action');
const pauseButton = document.querySelector('#blocks-pause');
const soundButton = document.querySelector('#blocks-sound');
const announcement = document.querySelector('#blocks-announcement');
const audio = createGameAudio();
if (window.childpagePreferences?.get().sound) { soundButton.setAttribute('aria-pressed', 'true'); soundButton.setAttribute('aria-label', 'Выключить звук'); soundButton.firstElementChild.className = 'ph-bold ph-speaker-high'; }
const recordKey = 'childpage-block-blast-best-v1';
let best = 0;
try { const value = Number(localStorage.getItem(recordKey)); if (Number.isSafeInteger(value) && value > 0) best = value; } catch {}
let state = createBlocks();
let selected = null;
let paused = false;
let busy = false;
let soundEnabled = window.childpagePreferences?.get().sound === true;
let clearing = [];
let timer;
let rewardTimer;
let drag = null;
let previewed = [];

const cells = Array.from({length:64}, (_,index) => {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'blocks-cell';
  button.dataset.cell = String(index); button.tabIndex = index === 0 ? 0 : -1;
  const tile = document.createElement('span'); tile.className = 'block-tile'; tile.setAttribute('aria-hidden','true'); button.append(tile);
  board.append(button); return button;
});
const clearLayer = document.createElement('div'); clearLayer.className = 'blocks-clear-layer'; clearLayer.setAttribute('aria-hidden','true'); board.append(clearLayer);
const rewardLayer = document.createElement('div'); rewardLayer.className = 'blocks-reward-layer'; rewardLayer.setAttribute('aria-hidden','true'); board.append(rewardLayer);
const pieces = Array.from({length:3}, (_,slot) => {
  const button = document.createElement('button'); button.type = 'button'; button.className = 'blocks-piece';
  button.addEventListener('pointerdown', event => beginDrag(event,slot));
  button.addEventListener('pointermove', moveDrag);
  button.addEventListener('pointerup', endDrag);
  button.addEventListener('pointercancel', cancelDrag);
  button.addEventListener('lostpointercapture', () => { if (drag?.button === button) cancelDrag(); });
  button.addEventListener('click', event => { if (event.detail === 0) selectPiece(slot); });
  tray.append(button); return button;
});

function shape(piece) {
  const element = document.createElement('span'); element.className = 'piece-shape'; element.setAttribute('aria-hidden','true');
  element.style.setProperty('--cols',piece.width); element.style.setProperty('--rows',piece.height); element.style.setProperty('--block-color',piece.color);
  const occupied = new Set(piece.cells.map(([x,y])=>y*piece.width+x));
  for (let i=0;i<piece.width*piece.height;i++) {
    const block = document.createElement('span'); block.className = `piece-cell${occupied.has(i)?'':' is-empty'}`; element.append(block);
  }
  return element;
}

function renderTray() {
  pieces.forEach((button,slot) => {
    const piece = state.tray[slot];
    if (button.dataset.piece !== String(piece?.id ?? '')) {
      button.replaceChildren(); if (piece) button.append(shape(piece));
      button.dataset.piece = String(piece?.id ?? '');
    }
    button.disabled = paused || busy || state.ended || !piece;
    button.classList.toggle('is-selected',selected === slot);
    button.setAttribute('aria-pressed',String(selected === slot));
    button.setAttribute('aria-label',piece ? `Фигура ${slot+1}: клеток ${piece.cells.length}, ширина ${piece.width}, высота ${piece.height}. Выбрать` : 'Фигура использована');
  });
}

function render() {
  const fading = new Map(clearing.map(cell=>[cell.index,cell.color]));
  cells.forEach((button,index) => {
    const color = fading.get(index) || state.board[index];
    button.style.setProperty('--block-color',color || 'transparent');
    button.classList.toggle('is-filled',Boolean(color));
    button.classList.toggle('is-clearing',fading.has(index));
    button.style.setProperty('--clear-delay',`${(index%8+Math.floor(index/8))*12}ms`);
    button.disabled = paused || state.ended;
    button.setAttribute('aria-label',`Строка ${Math.floor(index/8)+1}, столбец ${index%8+1}. ${state.board[index]?'Занято':'Свободно'}`);
  });
  score.textContent = String(state.score); bestLabel.textContent = String(best);
  board.setAttribute('aria-busy',String(busy));
  pauseButton.disabled = state.ended;
  renderTray();
}

function clearPreview() {
  for (const index of previewed) cells[index].classList.remove('is-preview','is-blocked');
  previewed = [];
}

function selectPiece(slot) {
  if (paused || busy || state.ended || !state.tray[slot]) return false;
  selected = slot; renderTray();
  message.textContent = 'Перетащи фигуру или выбери клетку для её верхнего левого угла';
  return true;
}

function beginDrag(event,slot) {
  if (drag || event.button !== 0 || !selectPiece(slot)) return;
  event.preventDefault();
  const button = pieces[slot];
  drag = {slot,button,pointer:event.pointerId,x:event.clientX,y:event.clientY,lift:event.pointerType === 'touch'?64:0,moving:false};
  button.setPointerCapture(event.pointerId);
}

function moveDrag(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  if (!drag.moving && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<6) return;
  event.preventDefault();
  const piece = state.tray[drag.slot];
  if (!piece) { cancelDrag(); return; }
  if (!drag.moving) {
    const first = cells[0].getBoundingClientRect(), second = cells[1].getBoundingClientRect();
    drag.metrics = {left:first.left,top:first.top,size:first.width,step:second.left-first.left};
    drag.moving = true; drag.button.classList.add('is-dragging');
    drag.ghost = document.createElement('div'); drag.ghost.className = 'block-drag'; drag.ghost.setAttribute('aria-hidden','true');
    drag.ghost.append(shape(piece)); document.body.append(drag.ghost);
  }
  const metrics = drag.metrics;
  const width = (piece.width-1)*metrics.step+metrics.size, height = (piece.height-1)*metrics.step+metrics.size;
  const left = event.clientX-width/2, top = event.clientY-drag.lift-height/2;
  const col = Math.round((left-metrics.left)/metrics.step), row = Math.round((top-metrics.top)/metrics.step);
  drag.anchor = {row,col};
  const valid = canPlace(state.board,piece,row,col);
  drag.ghost.style.width = `${width}px`; drag.ghost.style.height = `${height}px`;
  drag.ghost.style.transform = `translate3d(${left}px,${top}px,0)`;
  drag.ghost.firstElementChild.style.gap = `${metrics.step-metrics.size}px`;
  drag.ghost.classList.toggle('is-blocked',!valid);
  clearPreview();
  for (const [x,y] of piece.cells) {
    if (row+y<0||row+y>7||col+x<0||col+x>7) continue;
    const index = (row+y)*8+col+x;
    cells[index].style.setProperty('--preview-color',piece.color);
    cells[index].classList.add(valid?'is-preview':'is-blocked'); previewed.push(index);
  }
}

function cancelDrag() {
  const previous = drag; drag = null;
  previous?.ghost?.remove(); previous?.button.classList.remove('is-dragging'); clearPreview();
  try { if (previous?.button.hasPointerCapture(previous.pointer)) previous.button.releasePointerCapture(previous.pointer); } catch {}
}

function endDrag(event) {
  if (!drag || event.pointerId !== drag.pointer) return;
  if (drag.moving) moveDrag(event);
  const previous = drag;
  if (!previous) return;
  event.preventDefault(); cancelDrag();
  if (previous.moving) tryPlace(previous.slot,previous.anchor.row,previous.anchor.col);
}

function finish() {
  paused = true; cancelDrag();
  document.querySelector('#blocks-title').textContent = 'Хорошая игра!';
  document.querySelector('#blocks-text').textContent = `Ни одна фигура уже не помещается. Твой счёт: ${state.score}. Попробуем ещё?`;
  action.textContent = 'Играть снова'; overlay.hidden = false;
  announcement.textContent = `Игра окончена. Счёт: ${state.score}. Рекорд: ${best}.`;
  audio.play('finish'); render(); action.focus({preventScroll:true});
}

function completeMove() {
  clearTimeout(timer); clearLayer.replaceChildren(); clearing = []; busy = false; render();
  if (state.ended) finish();
}

function reducedMotion() {
  return Boolean(window.childpagePreferences?.prefersReducedMotion?.() ?? window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function showReward(result,row,col) {
  clearTimeout(rewardTimer); rewardLayer.replaceChildren();
  const reward = document.createElement('div'); reward.className = `blocks-reward tier-${result.tier}`;
  if (result.lines) {
    const label = document.createElement('span'); label.className = 'blocks-reward-combo';
    label.textContent = result.combo>=2 ? `Комбо ×${result.combo}` : result.lines>1 ? `Линий сразу: ${result.lines}` : 'Есть линия!';
    reward.append(label);
  }
  const points = document.createElement('b'); points.textContent = `+${result.points}`; reward.append(points);
  if (result.comboBonus) {
    const bonus = document.createElement('small'); bonus.textContent = `Бонус комбо: +${result.comboBonus}`; reward.append(bonus);
  }
  const bounds = rewardLayer.getBoundingClientRect();
  const indexes = result.cleared.length ? result.cleared.map(cell=>cell.index) : [row*8+col];
  const middle = indexes.reduce((sum,index) => { const rect=cells[index].getBoundingClientRect(); return sum+rect.top+rect.height*.5; },0)/indexes.length;
  reward.style.top = `${Math.max(12,Math.min(bounds.height-110,middle-bounds.top-48))}px`;
  rewardLayer.append(reward);
  rewardTimer = setTimeout(()=>rewardLayer.replaceChildren(),1200);
}

function clearReward() {
  clearTimeout(rewardTimer); rewardLayer.replaceChildren();
}

function clearEffects(result) {
  clearLayer.replaceChildren();
  board.dataset.effect = String(result.tier);
  if (reducedMotion()) return;
  const bounds = clearLayer.getBoundingClientRect();
  const sweepColor = ['','#a9cbff88','#ffdf9988','#d4b7ff99'][result.tier];
  for (const [vertical,lines] of [[false,result.rows],[true,result.cols]]) {
    for (const line of lines) {
      const first = cells[vertical?line:line*8].getBoundingClientRect();
      const last = cells[vertical?56+line:line*8+7].getBoundingClientRect();
      const sweep = document.createElement('span'); sweep.className = `blocks-line-sweep${vertical?' is-vertical':''}`;
      sweep.style.setProperty('--sweep-color',sweepColor);
      sweep.style.left = `${first.left-bounds.left}px`; sweep.style.top = `${first.top-bounds.top}px`;
      sweep.style.width = `${last.right-first.left}px`; sweep.style.height = `${last.bottom-first.top}px`;
      clearLayer.append(sweep);
    }
  }
  // Keep effects bounded on small phones, even when many rows clear together.
  const fragmentsPerCell = Math.max(1,Math.min(result.tier+2,Math.floor(96/result.cleared.length)));
  for (const cell of result.cleared) {
    const rect = cells[cell.index].getBoundingClientRect();
    for (let part=0;part<fragmentsPerCell;part++) {
      const fragment = document.createElement('span'); fragment.className = 'blocks-fragment';
      const direction = part%2 ? 1 : -1;
      const spread = 1 + result.tier*.45 + part*.2;
      const size = Math.max(4,Math.min(12,rect.width*(.2+(part%3)*.055)));
      fragment.style.width = `${size}px`; fragment.style.height = `${size}px`;
      fragment.style.left = `${rect.left-bounds.left+rect.width*(.3+(part%3)*.2)-size*.5}px`;
      fragment.style.top = `${rect.top-bounds.top+rect.height*(.3+(part%2)*.4)-size*.5}px`;
      fragment.style.setProperty('--block-color',cell.color);
      fragment.style.setProperty('--dx',`${direction*rect.width*spread}px`);
      fragment.style.setProperty('--rise',`${-rect.height*(.5+part*.18)}px`);
      fragment.style.setProperty('--fall',`${rect.height*(.7+result.tier*.4)}px`);
      fragment.style.setProperty('--spin',`${direction*(70+part*35)}deg`);
      fragment.style.animationDuration = `${.28+result.tier*.075}s`;
      fragment.style.animationDelay = `${(cell.index%8+Math.floor(cell.index/8))*12+80}ms`;
      clearLayer.append(fragment);
    }
  }
  if (result.tier>=2) {
    const rectangles = result.cleared.map(cell=>cells[cell.index].getBoundingClientRect());
    const x = rectangles.reduce((sum,rect)=>sum+rect.left+rect.width*.5,0)/rectangles.length-bounds.left;
    const y = rectangles.reduce((sum,rect)=>sum+rect.top+rect.height*.5,0)/rectangles.length-bounds.top;
    for(let i=0;i<result.tier-1;i++) {
      const ring = document.createElement('span'); ring.className='blocks-burst-ring';
      ring.style.left=`${x}px`; ring.style.top=`${y}px`; ring.style.setProperty('--ring-size',`${100+result.tier*35}px`);
      ring.style.setProperty('--ring-color',result.cleared[0].color); ring.style.animationDelay=`${80+i*100}ms`;
      clearLayer.append(ring);
    }
    for(let i=0;i<result.tier*2;i++) {
      const angle = i*Math.PI/result.tier;
      const glint=document.createElement('span');glint.className='blocks-glint';
      glint.style.left=`${x}px`;glint.style.top=`${y}px`;
      glint.style.setProperty('--dx',`${Math.cos(angle)*(45+result.tier*16)}px`);
      glint.style.setProperty('--dy',`${Math.sin(angle)*(45+result.tier*16)}px`);
      glint.style.setProperty('--glint-color',result.cleared[i%result.cleared.length].color);
      clearLayer.append(glint);
    }
  }
}

function tryPlace(slot,row,col) {
  if (paused || busy || state.ended) return;
  const result = placeBlock(state,slot,row,col);
  if (!result.ok) { message.textContent = 'Здесь не помещается. Попробуй другое место'; return; }
  selected = null; clearing = result.cleared; busy = clearing.length>0;
  if (state.score>best) {
    best = state.score;
    try { localStorage.setItem(recordKey,String(best)); } catch {}
  }
  message.textContent = result.lines ? `${result.combo>=2?`Комбо ×${result.combo}!`:'Отлично!'} Линий: ${result.lines}. +${result.points}` : 'Фигура на месте. Собери полный ряд или столбец';
  announcement.textContent = `${message.textContent}. Счёт: ${state.score}`;
  audio.play(result.lines?'star':'pop'); render();
  if (result.lines) showReward(result,row,col); else clearReward();
  if (busy) { clearEffects(result); timer = setTimeout(completeMove,reducedMotion()?80:520+result.tier*100); } else if (state.ended) finish();
}

board.addEventListener('click',event => {
  const cell = event.target.closest('[data-cell]');
  if (!cell) return;
  if (selected === null) { message.textContent = 'Сначала выбери фигуру внизу'; return; }
  const index = Number(cell.dataset.cell); tryPlace(selected,Math.floor(index/8),index%8);
});
board.addEventListener('keydown',event => {
  const cell = event.target.closest('[data-cell]');
  if (!cell || !['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  const index = Number(cell.dataset.cell), row = Math.floor(index/8), col = index%8;
  const nextRow = Math.max(0,Math.min(7,row+(event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0)));
  const nextCol = Math.max(0,Math.min(7,col+(event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0)));
  cells.forEach(button=>button.tabIndex=-1); cells[nextRow*8+nextCol].tabIndex=0; cells[nextRow*8+nextCol].focus();
});

function pause() {
  if (paused || state.ended) return;
  if (busy) completeMove();
  paused = true; cancelDrag();
  clearReward();
  document.querySelector('#blocks-title').textContent = 'Передохнём?';
  document.querySelector('#blocks-text').textContent = 'Блоки подождут. Продолжай, когда захочешь.';
  action.textContent = 'Продолжить'; overlay.hidden = false;
  pauseButton.setAttribute('aria-pressed','true'); pauseButton.setAttribute('aria-label','Продолжить игру');
  pauseButton.firstElementChild.className = 'ph-bold ph-play'; render();
}
function resume() {
  if (state.ended) {
    cancelDrag(); clearTimeout(timer); state = createBlocks(); selected = null; clearing = []; busy = false;
    clearLayer.replaceChildren();
    clearReward();
    pieces.forEach(button=>button.dataset.piece='');
    message.textContent = 'Собери полный ряд или столбец';
  }
  paused = false; overlay.hidden = true;
  pauseButton.setAttribute('aria-pressed','false'); pauseButton.setAttribute('aria-label','Пауза');
  pauseButton.firstElementChild.className = 'ph-bold ph-pause'; render();
}
action.addEventListener('click',resume);
pauseButton.addEventListener('click',()=>{if(!state.ended){if(paused)resume();else pause();}});
soundButton.addEventListener('click',async()=>{
  soundButton.disabled=true; soundEnabled=await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed',String(soundEnabled)); soundButton.setAttribute('aria-label',soundEnabled?'Выключить звук':'Включить звук');
  soundButton.firstElementChild.className=soundEnabled?'ph-bold ph-speaker-high':'ph-bold ph-speaker-slash';
  soundButton.disabled=false;if(soundEnabled)audio.play('star');
});
document.addEventListener('keydown',event=>{if(event.key==='Escape')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);
window.addEventListener('resize',cancelDrag);
render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('../../sw.js').catch(()=>{});

showGameTutorial('blocks', () => { resume(); pieces[0]?.focus({preventScroll:true}); });
