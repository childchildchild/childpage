import {renderTutorialArt} from './game-tutorial-art.mjs?v=20261206-jigsaw1';

export const tutorials = {
  bird: {title:'Птичка-летунья',steps:[
    ['Нажимай — и взлетай','Нажми на экран, чтобы птичка поднялась. Без нажатий она опускается.'],
    ['Лети между облаками','Направляй птичку в проходы и собирай звёздочки. Каждая звезда — одно очко.'],
    ['Попробуем полететь?','Не касайся облаков и земли. Если заденешь — можно начать снова. Кнопка паузы справа сверху.']
  ]},
  memory: {title:'Найди пару',steps:[
    ['Открой две карточки','Нажми на одну карточку, а потом на другую. Посмотри, какие картинки спрятаны.'],
    ['Ищи одинаковые','Одинаковые картинки остаются открытыми. Разные закроются — запомни их места.'],
    ['Найди все шесть пар','Здесь можно не спешить. Открой все пары, а потом сыграй ещё раз!']
  ]},
  balloons: {title:'Лопай шарики',steps:[
    ['Нажимай на шарики','Коснись шарика одним пальцем, чтобы он лопнул. За каждый шарик получишь очко.'],
    ['Лови, пока не улетели','Шарики летят вверх и понемногу ускоряются. Старайся поймать их до края экрана.'],
    ['Следи за пропусками','Если улетят 10 шариков, начнём заново. Хочешь отдохнуть? Нажми паузу справа сверху.']
  ]},
  words: {title:'Собери слово',steps:[
    ['Что на картинке?','Посмотри на картинку и назови её. Например, это кот!'],
    ['Собери слово по буквам','Нажимай на буквы по порядку: К, О, Т. Внизу есть лишние буквы. Ошибся? Просто попробуй другую.'],
    ['Лампочка поможет','Нажми лампочку справа сверху, чтобы увидеть следующую букву. Соберёшь слово — нажми «Дальше».']
  ]},
  blocks: {title:'Блок Бласт',steps:[
    ['Поставь фигуру на поле','Перетащи фигуру снизу на свободные клетки. Или выбери фигуру и нажми на клетку для её верхнего левого угла.'],
    ['Заполняй линии','Собери полный ряд или столбец — он исчезнет и принесёт очки. Несколько линий сразу дадут больше очков!'],
    ['Оставляй место','Используй все три фигуры, чтобы получить новые. Поворачивать их нельзя. Если ни одна не помещается — сыграем снова!']
  ]},
  tower: {title:'Собирай столб',steps:[
    ['Поймай момент','Предмет движется над башней. Нажми на экран, чтобы опустить его на предмет внизу.'],
    ['Удерживай равновесие','Башня наклонилась вправо? Поставь следующий предмет левее. Наклонилась влево — поставь правее.'],
    ['Построй повыше','У предметов разный вес. Уравновешивай башню и побей свой рекорд! Если она упадёт, можно построить новую.']
  ]},
  puzzles: {title:'Зверо-пазлы',steps:[
    ['Открой книжку','Листай страницы и выбери картинку. Выбери сложность и начни с четырёх деталей.'],
    ['Собери настоящие пазлы','Перетащи деталь на её место. Выступы и выемки помогут найти соседей. Можно также нажать на деталь, затем на место.'],
    ['Загляни в подсказку','Если забыл, как выглядит картинка, нажми лампочку. Собери все детали и открой следующую картинку истории.']
  ]}
};

function demo(game,step){
  const icons={bird:['hand-tap','star','pause'],memory:['hand-tap','check','trophy'],balloons:['hand-tap','arrow-up','pause'],words:['question','hand-tap','lightbulb'],blocks:['hand-tap','sparkle','puzzle-piece'],tower:['arrow-down','arrows-left-right','trophy'],puzzles:['image','hand-tap','lightbulb']};
  return `<div class="lesson-real-art art-${game} art-step-${step}"></div><span class="lesson-real-cue"><i class="ph-bold ph-${icons[game][step]}" aria-hidden="true"></i></span>`;
}

export function showGameTutorial(game,onStart=()=>{},word){
  const lesson=tutorials[game];
  if(!lesson)throw new Error('Unknown game tutorial');
  const dialog=document.createElement('dialog');
  dialog.className='game-tutorial';
  dialog.setAttribute('aria-labelledby','lesson-title');
  dialog.setAttribute('aria-describedby','lesson-text');
  const backHref=game==='puzzles'?'../../catalog?category=games':'../../#latest-title';
  const backLabel=game==='puzzles'?'Назад к играм':'Назад к последним материалам';
  dialog.innerHTML=`<div class="lesson-top"><a class="game-back" href="${backHref}" aria-label="${backLabel}"><i class="ph-bold ph-arrow-left" aria-hidden="true"></i></a><button class="lesson-skip" type="button">Пропустить <i class="ph-bold ph-skip-forward" aria-hidden="true"></i></button></div><p class="lesson-name">${lesson.title}</p><div class="lesson-demo" aria-hidden="true"></div><p class="lesson-step"></p><h2 id="lesson-title"></h2><p id="lesson-text"></p><div class="lesson-actions"><button class="lesson-prev" type="button"><i class="ph-bold ph-arrow-left" aria-hidden="true"></i> Назад</button><button class="game-primary lesson-next" type="button">Дальше</button></div>`;
  document.body.append(dialog);
  const theme=document.querySelector('meta[name="theme-color"]');
  const previousTheme=theme?.getAttribute('content');
  theme?.setAttribute('content','#f7f5ff');
  let step=0,finished=false;
  const next=dialog.querySelector('.lesson-next'),prev=dialog.querySelector('.lesson-prev');
  const finish=()=>{
    if(finished)return;finished=true;
    dialog.close();dialog.remove();
    if(previousTheme!==null&&previousTheme!==undefined)theme.setAttribute('content',previousTheme);
    onStart();
  };
  const render=()=>{
    dialog.querySelector('.lesson-demo').innerHTML=demo(game,step);
    renderTutorialArt(dialog.querySelector('.lesson-real-art'),game,step,word);
    dialog.querySelector('.lesson-step').textContent=`Как играть · ${step+1} из ${lesson.steps.length}`;
    dialog.querySelector('#lesson-title').textContent=lesson.steps[step][0];
    dialog.querySelector('#lesson-text').textContent=lesson.steps[step][1];
    prev.disabled=step===0;next.textContent=step===lesson.steps.length-1?'Играть':'Дальше';
  };
  next.addEventListener('click',()=>{if(step===lesson.steps.length-1)finish();else{step++;render();}});
  prev.addEventListener('click',()=>{if(step>0){step--;render();}});
  dialog.querySelector('.lesson-skip').addEventListener('click',finish);
  dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
  // Game keyboard shortcuts must not run while reading the instructions.
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  render();dialog.showModal();next.focus({preventScroll:true});
}
