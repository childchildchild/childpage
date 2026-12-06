import {drawTowerObject} from './tower-art.mjs?v=20261130-art1';
import {towerObjects,rotateTowerPoint} from './tower-world.mjs';
import {palette,bird,birdUp,cloud,star} from './pixel-art.mjs';
import {puzzleShape} from './puzzles-world.mjs?v=20261206-jigsaw1';

function canvasIn(container){
  const canvas=document.createElement('canvas');canvas.width=720;canvas.height=300;
  canvas.className='lesson-game-canvas';container.append(canvas);return canvas.getContext('2d');
}

export function drawTowerLesson(ctx,step){
  const items=step===0?[{type:0,x:-60,y:0},{type:2,x:-40,y:95}]:step===1?
    [{type:0,x:-60,y:0},{type:1,x:-30,y:14},{type:2,x:-10,y:32},{type:0,x:-110,y:105}]:
    [{type:0,x:-60,y:0},{type:1,x:-50,y:14},{type:2,x:-48,y:32},{type:3,x:-55,y:62},{type:4,x:-51,y:80}];
  const parts=items.map((item,index)=>{
    const part={...towerObjects[item.type],x:item.x,y:item.y,z:-42,depth:84,color:item.type};
    const project=(x,y,z)=>{
      if(step===1&&index>0&&index<3){const p=rotateTowerPoint(x,y,.14,{x:35,y:14});x=p.x;y=p.y;}
      return {x:(x-z)*.86,y:(x+z)*.35-y};
    };
    return {part,project};
  });
  // Fit the entire stack, including raised details and the moving object.
  const bounds=parts.flatMap(({part,project})=>[part.x,part.x+part.width].flatMap(x=>
    [part.y,part.y+part.height+10].flatMap(y=>[part.z,part.z+part.depth].map(z=>project(x,y,z)))));
  const left=Math.min(...bounds.map(p=>p.x)),right=Math.max(...bounds.map(p=>p.x));
  const top=Math.min(...bounds.map(p=>p.y)),bottom=Math.max(...bounds.map(p=>p.y));
  const scale=Math.min(660/(right-left),252/(bottom-top));
  for(const {part,project} of parts){
    const at=(x,y,z)=>{const p=project(x,y,z);return {x:360+(p.x-(left+right)/2)*scale,y:150+(p.y-(top+bottom)/2)*scale};};
    drawTowerObject(ctx,part,at,scale);
  }
}

export function drawBirdLesson(ctx,step){
  ctx.fillStyle='#e4ecff';ctx.fillRect(0,0,720,300);
  const sprite=(data,x,y,pixel)=>{
    const left=Math.round(x-data[0].length*pixel/2),top=Math.round(y-data.length*pixel/2);
    for(let row=0;row<data.length;row++)for(let col=0;col<data[row].length;col++){
      const color=palette[data[row][col]];if(color){ctx.fillStyle=color;ctx.fillRect(left+col*pixel,top+row*pixel,pixel,pixel);}
    }
  };
  if(step===0){sprite(bird,235,205,5);sprite(birdUp,430,85,5);ctx.strokeStyle='#a9b9dd';ctx.lineWidth=3;ctx.setLineDash([7,8]);ctx.beginPath();ctx.moveTo(285,190);ctx.quadraticCurveTo(345,175,390,105);ctx.stroke();ctx.setLineDash([]);}
  if(step===1){for(const x of [130,560]){sprite(cloud,x,0,7);sprite(cloud,x,280,7);}sprite(bird,300,145,5);sprite(star,450,145,5);}
  if(step===2){sprite(bird,320,155,5);sprite(star,435,135,4);ctx.fillStyle=palette.G;ctx.fillRect(0,266,720,34);ctx.fillStyle=palette.L;ctx.fillRect(0,266,720,6);for(let x=0;x<720;x+=24)ctx.fillRect(x,286,7,4);}
}

function copy(selector){
  const source=document.querySelector(selector);if(!source)return null;
  const element=source.cloneNode(true);
  element.removeAttribute('id');element.removeAttribute('data-balloon');element.removeAttribute('aria-label');
  for(const child of element.querySelectorAll('[id]'))child.removeAttribute('id');
  element.tabIndex=-1;element.inert=true;return element;
}

export function renderTutorialArt(container,game,step,word='КОТ'){
  container.innerHTML='';
  if(game==='puzzles'){
    const preview='puzzles-data/travel/01.webp', ns='http://www.w3.org/2000/svg';
    const indices=step===2?[0,1,2,3]:[0,1];
    const scene=document.createElement('div');scene.className=`lesson-puzzle-scene lesson-puzzle-step-${step}`;
    for(const index of indices){
      const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','-30 -30 160 160');svg.setAttribute('preserveAspectRatio','none');
      svg.classList.add('lesson-puzzle-piece');
      const id=`lesson-puzzle-${step}-${index}`;
      const clip=document.createElementNS(ns,'clipPath');clip.id=id;
      const path=document.createElementNS(ns,'path');path.setAttribute('d',puzzleShape(index,2,2));clip.append(path);
      const defs=document.createElementNS(ns,'defs');defs.append(clip);
      const image=document.createElementNS(ns,'image');image.setAttribute('href',preview);
      image.setAttribute('x',String(-100*(index%2)));image.setAttribute('y',String(-100*Math.floor(index/2)));
      image.setAttribute('width','200');image.setAttribute('height','200');image.setAttribute('preserveAspectRatio','none');
      image.setAttribute('clip-path',`url(#${id})`);
      const line=document.createElementNS(ns,'path');line.setAttribute('d',puzzleShape(index,2,2));line.setAttribute('class','puzzles-cutline');
      svg.append(defs,image,line);scene.append(svg);
    }
    container.append(scene);return;
  }
  if(game==='tower'){drawTowerLesson(canvasIn(container),step);return;}
  if(game==='bird'){drawBirdLesson(canvasIn(container),step);return;}
  if(game==='memory'){
    const count=step===2?6:2;
    for(let i=0;i<count;i++){
      const element=copy(`.memory-board .memory-card:nth-child(${step===0?i+1:step===2?Math.floor(i/2)+1:1})`);
      if(!element)continue;
      element.classList.toggle('is-open',step>0||i===1);element.classList.toggle('is-matched',step>0);
      container.append(element);
    }
    return;
  }
  if(game==='balloons'){
    const count=step===0?1:3;
    for(let i=0;i<count;i++){
      const element=copy(`.balloons-field .balloon:nth-child(${i+1})`);if(!element)continue;
      element.style.transform=`translateY(${step===1?[-15,18,-32][i]:0}px) rotate(${i*7-5}deg)`;
      container.append(element);
    }
    return;
  }
  if(game==='words'){
    if(step===0){const picture=copy('.words-picture');if(picture)container.append(picture);return;}
    const row=document.createElement('div');row.className='lesson-real-word';
    for(let i=0;i<word.length;i++){
      const cell=document.createElement('span');cell.className='word-slot';cell.textContent=step===2||i<2?word[i]:'';row.append(cell);
    }
    container.append(row);
    if(step===1){const tile=document.createElement('span');tile.className='word-letter';tile.textContent=word[Math.min(2,word.length-1)];container.append(tile);}
    return;
  }
  const filled=step===0?[8,12,13]:step===1?[4,8,12,13,14,15]:[0,1,5,8,9,10];
  const board=document.createElement('div');board.className='blocks-board lesson-real-board';
  for(let i=0;i<16;i++){
    const cell=document.createElement('span');cell.className=`blocks-cell${filled.includes(i)?' is-filled':''}`;
    cell.style.setProperty('--block-color',i>=12?'#a38acc':'#efa35d');
    const tile=document.createElement('span');tile.className='block-tile';cell.append(tile);board.append(cell);
  }
  container.append(board);
  if(step!==1){
    const tray=document.createElement('div');tray.className='lesson-real-tray';
    for(let i=1;i<=(step===0?1:3);i++){
      const shape=copy(`.blocks-tray .blocks-piece:nth-child(${i}) .piece-shape`);
      if(shape){const slot=document.createElement('div');slot.className='lesson-real-piece';slot.append(shape);tray.append(slot);}
    }
    container.append(tray);
  }
}
