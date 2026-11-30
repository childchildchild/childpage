import {createTower,dropTowerBlock,advanceTower,towerColors,towerSurface,rotateTowerPoint} from './tower-world.mjs?v=20261130-rotation1';
import {createGameAudio} from './game-audio.mjs';

const canvas=document.querySelector('#tower-canvas');
const ctx=canvas.getContext('2d',{alpha:false});
const overlay=document.querySelector('#tower-overlay');
const start=document.querySelector('#tower-start');
const pauseButton=document.querySelector('#tower-pause');
const soundButton=document.querySelector('#tower-sound');
const score=document.querySelector('#tower-score');
const bestLabel=document.querySelector('#tower-best');
const praise=document.querySelector('#tower-praise');
const announcement=document.querySelector('#tower-announcement');
const audio=createGameAudio();
const recordKey='childpage-tower-best-v1';
let best=0;
try{const saved=Number(localStorage.getItem(recordKey));if(Number.isSafeInteger(saved)&&saved>0)best=saved;}catch{}
bestLabel.textContent=String(best);
let world=createTower();
let running=false,started=false,soundEnabled=false;
let frame=0,lastTime=0,accumulator=0,praiseTimer;
let displayedBalance='';
let width=360,height=640,ratio=1,scale=1,originX=180,originY=500,sky;
let renderPose=null;

function project(x,y,z){
  if(renderPose){const at=rotateTowerPoint(x,y,renderPose.angle,renderPose.pivot);x=at.x;y=at.y;}
  return {x:originX+(x-z)*.86*scale,y:originY+(x+z)*.35*scale-y*scale};
}
function polygon(points,color){
  ctx.fillStyle=color;ctx.beginPath();
  points.forEach((point,index)=>{if(index)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);});
  ctx.closePath();ctx.fill();
}
function line(a,b){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();}
const materialTones=new Map();
function tone(hex,amount){
  const key=hex+amount;if(materialTones.has(key))return materialTones.get(key);
  const value='#'+[1,3,5].map(offset=>Math.max(0,Math.min(255,parseInt(hex.slice(offset,offset+2),16)+amount)).toString(16).padStart(2,'0')).join('');
  materialTones.set(key,value);return value;
}
function shaded(color,from,to){
  const fill=ctx.createLinearGradient(from.x,from.y,to.x,to.y);
  fill.addColorStop(0,tone(color,17));fill.addColorStop(.45,color);fill.addColorStop(1,tone(color,-19));return fill;
}

function block(part,details=true){
  const colors=part.kind==='console'?{front:'#647084',side:'#414c60',top:'#8692a5'}:towerColors[part.color%towerColors.length];
  const material=part.age===undefined?shaded:color=>color;
  const left=part.x,right=part.x+part.width,near=part.z,far=part.z+part.depth,bottom=part.y,top=part.y+part.height;
  const bevel=Math.min(2.4,part.width*.12,part.height*.14);
  const a=project(left+bevel,top,near+bevel),b=project(right-bevel,top,near+bevel),c=project(right-bevel,top,far-bevel),d=project(left+bevel,top,far-bevel);
  const outerA=project(left,top-bevel,near),outerB=project(right,top-bevel,near),outerC=project(right,top-bevel,far),outerD=project(left,top-bevel,far);
  const lowerC=project(right,bottom,far),lowerD=project(left,bottom,far),lowerB=project(right,bottom,near);
  polygon([outerD,outerC,lowerC,lowerD],material(colors.front,outerD,lowerC));
  polygon([outerB,outerC,lowerC,lowerB],material(colors.side,outerB,lowerC));
  polygon([outerA,outerB,b,a],tone(colors.top,23));
  polygon([outerB,outerC,c,b],tone(colors.top,-24));
  polygon([outerC,outerD,d,c],tone(colors.front,-5));
  polygon([outerD,outerA,a,d],tone(colors.top,11));
  polygon([a,b,c,d],material(colors.top,a,c));
  polygon([project(left,bottom+1.2,far),project(right,bottom+1.2,far),lowerC,lowerD],tone(colors.front,-22));
  ctx.strokeStyle='#fffdfb70';ctx.lineWidth=.8*scale;
  line(a,b);line(a,d);
  if(part.kind==='book'&&part.width>4){
    polygon([project(left+1,top-3,far+.05),project(right-1,top-3,far+.05),project(right-1,bottom+3,far+.05),project(left+1,bottom+3,far+.05)],material('#f7eed8',project(left,top,far),project(right,bottom,far)));
    ctx.strokeStyle='#d6c8ac';ctx.lineWidth=.65*scale;
    for(const y of [bottom+6,top-5])line(project(left+2,y,far+.1),project(right-2,y,far+.1));
  }
  if(part.kind==='gift'){
    const middle=(left+right)/2,ribbon=Math.min(9,part.width*.16);
    polygon([project(middle-ribbon,top,far+.05),project(middle+ribbon,top,far+.05),project(middle+ribbon,bottom,far+.05),project(middle-ribbon,bottom,far+.05)],'#fff1cd');
  }
  if(part.kind==='suitcase'&&part.width>18){
    for(const portion of [.22,.78]){
      const x=left+part.width*portion;
      polygon([project(x-3,top-5,far+.1),project(x+3,top-5,far+.1),project(x+3,top-12,far+.1),project(x-3,top-12,far+.1)],'#f4d797');
    }
  }
  if(!details||part.width<5)return;
  // Keep raised details inside the object's silhouette.
  const upperA=project(left+bevel,top+10,near+bevel),upperB=project(right-bevel,top+10,near+bevel),upperD=project(left+bevel,top+10,far-bevel);
  ctx.save();ctx.beginPath();[upperA,upperB,b,c,d,upperD].forEach((point,index)=>{if(index)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);});ctx.closePath();ctx.clip();
  const artLeft=left-(part.artOffset||0),artWidth=part.artWidth||part.width;
  const point=(u,v,lift=.15)=>project(artLeft+artWidth*u,top+lift,near+part.depth*v);
  const patch=(u,v,w,h,color,lift=.15)=>polygon([point(u,v,lift),point(u+w,v,lift),point(u+w,v+h,lift),point(u,v+h,lift)],color);
  const oval=(u,v,rx,rz,color,lift=.15)=>polygon(Array.from({length:16},(_,i)=>point(u+Math.cos(i*Math.PI/8)*rx,v+Math.sin(i*Math.PI/8)*rz,lift)),color);
  const raised=(u,v,w,h,rise,color,base=.15)=>{
    const aa=point(u,v,base+rise),bb=point(u+w,v,base+rise),cc=point(u+w,v+h,base+rise),dd=point(u,v+h,base+rise);
    polygon([dd,cc,point(u+w,v+h,base),point(u,v+h,base)],tone(color,-17));
    polygon([bb,cc,point(u+w,v+h,base),point(u+w,v,base)],tone(color,-32));
    polygon([aa,bb,cc,dd],shaded(color,aa,cc));
  };
  if(part.kind==='book'){
    patch(.02,0,.09,1,colors.side);raised(.29,.32,.5,.34,.7,'#fff1d9');
    patch(.36,.4,.34,.025,colors.front,1);patch(.36,.48,.24,.025,colors.front,1);
    raised(.7,.82,.075,.18,1.1,'#e7899e');
    ctx.strokeStyle='#ffffff65';ctx.lineWidth=scale;line(point(.14,.08),point(.14,.91));
  }else if(part.kind==='console'){
    raised(0,.025,.21,.95,1.6,'#efa0b2');raised(.79,.025,.21,.95,1.6,'#9abfe9');
    raised(.245,.15,.51,.7,2,'#34445c');patch(.285,.21,.43,.57,'#a3c8d1',2.2);
    polygon([point(.29,.77,2.4),point(.43,.4,2.4),point(.56,.67,2.4),point(.65,.43,2.4),point(.71,.77,2.4)],'#78a8b2');
    polygon([point(.3,.22,2.5),point(.43,.22,2.5),point(.71,.59,2.5),point(.71,.74,2.5)],'#fffdfb30');
    raised(.075,.44,.07,.12,3,'#4e4865');raised(.095,.36,.03,.28,3,'#4e4865');
    for(const [u,v] of [[.87,.39],[.92,.48],[.87,.57],[.82,.48]]){oval(u,v,.025,.035,'#36455f',1.4);oval(u,v,.022,.032,'#64738e',3.2);oval(u-.004,v-.005,.01,.014,'#aebcd2',3.3);}
  }else if(part.kind==='gift'){
    raised(.43,0,.14,1,1.1,'#fff1cd');raised(0,.43,1,.14,1.1,'#fff1cd');
    oval(.4,.51,.14,.12,tone(colors.top,-23));oval(.62,.51,.14,.12,tone(colors.top,-23));
    oval(.4,.49,.12,.105,'#f4dba5',4);oval(.62,.49,.12,.105,'#f4dba5',4);
    oval(.39,.47,.075,.06,'#fff5d9',4.2);oval(.61,.47,.075,.06,'#fff5d9',4.2);
    raised(.47,.44,.08,.12,6,'#fff1cd');
  }else if(part.kind==='pencilcase'){
    raised(.08,.42,.84,.1,.9,colors.side);patch(.08,.445,.84,.035,'#f6dec1',1.1);
    raised(.73,.4,.075,.23,2.5,'#e8bf67');oval(.77,.64,.055,.06,'#d6a44e',2.6);oval(.77,.64,.027,.03,colors.top,2.8);
    ctx.strokeStyle='#ffffff65';ctx.lineWidth=scale;line(point(.1,.14),point(.89,.14));
  }else if(part.kind==='suitcase'){
    raised(.17,0,.085,1,1.3,colors.side);raised(.75,0,.085,1,1.3,colors.side);
    patch(.33,.17,.35,.22,'#51485f30');
    raised(.34,.2,.06,.14,5,'#65566e');raised(.6,.2,.06,.14,5,'#65566e');raised(.34,.2,.32,.07,3,'#776780',5);
    raised(.4,.68,.2,.14,.8,'#fff0cf');patch(.44,.72,.12,.015,colors.side,1.1);
  }
  ctx.restore();
}

function surfaceShadow(part,support,gap=0){
  const y=support.y+support.height+.05,left=support.x,right=left+support.width,near=support.z,far=near+support.depth;
  const corners=[project(left,y,near),project(right,y,near),project(right,y,far),project(left,y,far)];
  ctx.save();ctx.beginPath();corners.forEach((point,index)=>{if(index)ctx.lineTo(point.x,point.y);else ctx.moveTo(point.x,point.y);});ctx.closePath();ctx.clip();
  ctx.globalAlpha=Math.max(.07,.2-gap/800);ctx.shadowColor='#514b8060';ctx.shadowBlur=(2+gap*.065)*scale;
  const shift=gap*.045,x=part.x+shift,z=part.z+shift;
  polygon([project(x,y,z),project(x+part.width,y,z),project(x+part.width,y,z+part.depth),project(x,y,z+part.depth)],'#4c4568');ctx.restore();
}

function roomFloor(){
  const corner=project(-265,-.5,-215),slope=.35/.86;
  return [corner,{x:0,y:corner.y+corner.x*slope},{x:0,y:height},{x:width,y:height},{x:width,y:corner.y+(width-corner.x)*slope}];
}

function room(){
  // Stable variation keeps decorations in place as the camera moves.
  const noise=(level,side,salt)=>{
    let n=Math.imul(level+1,374761393)^Math.imul(side+1,668265263)^Math.imul(salt+1,1274126177);
    n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;
  };
  const corner=roomFloor()[0],slope=.35/.86;
  const walls=[
    [{x:0,y:0},{x:corner.x,y:0},corner,{x:0,y:corner.y+corner.x*slope}],
    [{x:corner.x,y:0},{x:width,y:0},{x:width,y:corner.y+(width-corner.x)*slope},corner]
  ];
  for(let side=0;side<2;side++){
    ctx.save();
    polygon(walls[side],side?'#e2e6f2':'#efdfdf');ctx.clip();
    const at=(u,y)=>side?project(-265+u,y,-215):project(-265,y,-215+u);
    const rect=(u,y,w,h,color)=>polygon([at(u,y),at(u+w,y),at(u+w,y+h),at(u,y+h)],color);
    const disc=(u,y,r,color)=>polygon(Array.from({length:20},(_,i)=>at(u+Math.cos(i*Math.PI/10)*r,y+Math.sin(i*Math.PI/10)*r)),color);
    // Subtle wallpaper marks continue upward with the camera.
    const low=Math.max(0,Math.floor((world.camera-250)/200)*200),high=world.camera+height/scale+250;
    for(let y=low;y<high;y+=200){
      for(let u=25;u<width/scale+350;u+=64)disc(u,y+35,1.3,side?'#cbd1e1':'#dfc8cc');
    }
    rect(0,0,1800,5,side?'#c2c9dc':'#d1b8c1');
    const first=Math.max(0,Math.floor((world.camera-520)/340));
    for(let level=first;level*340<high;level++){
      if(noise(level,side,0)<.3)continue;
      const y=60+level*340+side*85+noise(level,side,1)*135;
      const u=65+noise(level,side,2)*150;
      const kind=Math.floor(noise(level,side,3)*3);
      const size=.85+noise(level,side,4)*.3,w=(kind===0?100:82)*size,h=(kind===0?100:75)*size;
      // Frames cast a small shadow on the wall.
      rect(u+3,y-4,w,h,'#776b8530');
      rect(u,y,w,h,kind===0?'#f8f0df':kind===1?'#c49a7d':'#b4a0c8');
      rect(u+5,y+5,w-10,h-10,kind===0?'#c5e5ec':'#fff9eb');
      if(kind===0){
        disc(u+w*.7,y+h*.73,10,'#ffe4a2');
        polygon([at(u+6,y+6),at(u+w*.35,y+h*.4),at(u+w*.6,y+h*.16),at(u+w*.8,y+h*.36),at(u+w-6,y+6)],'#a9c9b5');
        rect(u+w*.48,y+4,4,h-8,'#fff8ea');rect(u+4,y+h*.48,w-8,4,'#fff8ea');
        rect(u-5,y-4,w+10,7,'#fff4df');
        polygon([at(u+8,y+h-7),at(u+21,y+h-7),at(u+w-12,y+12),at(u+w-24,y+12)],'#ffffff35');
      }else if(kind===1){
        disc(u+w*.74,y+h*.74,8,'#f2cc7b');
        polygon([at(u+6,y+6),at(u+6,y+h*.32),at(u+w*.32,y+h*.61),at(u+w*.56,y+h*.25),at(u+w*.76,y+h*.5),at(u+w-6,y+h*.2),at(u+w-6,y+6)],'#a2bba7');
        polygon([at(u+6,y+6),at(u+w*.4,y+h*.35),at(u+w*.7,y+h*.18),at(u+w-6,y+h*.3),at(u+w-6,y+6)],'#829ab7');
      }else{
        // A child's flower drawing, fixed with two pieces of paper tape.
        rect(u+w*.48,y+15,2,h*.36,'#8cad8d');
        for(let p=0;p<5;p++)disc(u+w*.5+Math.cos(p*Math.PI*.4)*9,y+h*.57+Math.sin(p*Math.PI*.4)*9,6,'#e9a5b8');
        disc(u+w*.5,y+h*.57,5,'#edcd7c');
        polygon([at(u+w*.5,y+23),at(u+w*.29,y+34),at(u+w*.3,y+23)],'#8cad8d');
        rect(u+8,y+h-3,16,7,'#ead3a9');rect(u+w-24,y+h-3,16,7,'#ead3a9');
      }
      // Smaller pinned sketches beside the main frames vary by height.
      if(noise(level,side,5)<.18){
        const v=u+w+25,sy=y-20+noise(level,side,6)*70;
        rect(v,sy,34,41,'#fff9ed');rect(v+10,sy+38,13,6,'#c4d5c1');
        disc(v+23,sy+29,4,'#eac87d');
        polygon([at(v+5,sy+6),at(v+15,sy+23),at(v+27,sy+6)],'#a9bfd8');
      }
    }
    ctx.restore();
  }
  ctx.strokeStyle='#c5bdce';ctx.lineWidth=1.2*scale;line({x:corner.x,y:0},corner);
}

function desk(){
  ctx.save();
  const boundary=roomFloor();ctx.beginPath();boundary.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.clip();
  const prism=(x,z,w,d,bottom,top,color)=>{
    const a=project(x,top,z),b=project(x+w,top,z),c=project(x+w,top,z+d),e=project(x,top,z+d);
    polygon([e,c,project(x+w,bottom,z+d),project(x,bottom,z+d)],shaded(tone(color,-25),e,project(x,bottom,z+d)));
    polygon([b,c,project(x+w,bottom,z+d),project(x+w,bottom,z)],tone(color,-43));
    polygon([a,b,c,e],shaded(color,a,c));
  };
  // The desktop continues beyond every edge of the viewport.
  const wood=ctx.createLinearGradient(0,0,width,height);
  wood.addColorStop(0,'#f8e5c9');wood.addColorStop(.55,'#efd2ae');wood.addColorStop(1,'#dfbb96');
  ctx.fillStyle=wood;ctx.fillRect(0,0,width,height);
  const corners=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>{
    const across=(x-originX)/(.86*scale),along=(y-originY-.5*scale)/(.35*scale);
    return {x:(along+across)*.5,z:(along-across)*.5};
  });
  const left=Math.min(...corners.map(p=>p.x))-30,right=Math.max(...corners.map(p=>p.x))+30;
  const near=Math.floor(Math.min(...corners.map(p=>p.z))/36)*36,far=Math.max(...corners.map(p=>p.z))+36;
  ctx.save();ctx.lineWidth=.65*scale;
  for(let z=near;z<=far;z+=36){
    ctx.strokeStyle='#ac79551b';ctx.beginPath();
    for(let i=0;i<=24;i++){
      const x=left+(right-left)*i/24;
      const p=project(x,-.4,z+Math.sin(x*.025+z)*1.3);
      if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
  // Pencils lie flat on the far side, outside the tower's footprint.
  const pencil=(x,z,length,angle,color)=>{
    const at=(u,v,y)=>project(x+u*Math.cos(angle)-v*Math.sin(angle),y,z+u*Math.sin(angle)+v*Math.cos(angle));
    const face=(points,fill)=>polygon(points.map(([u,v,y])=>at(u,v,y)),fill);
    face([[0,-2,0],[length,-2,0],[length,3,0],[0,3,0]],'#8d674c20');
    face([[0,-2,3],[length,-2,3],[length,2,3],[0,2,3]],color);
    face([[0,2,3],[length,2,3],[length,2,0],[0,2,0]],tone(color,-35));
    face([[0,-2,3],[length,-2,3],[length,0,4],[0,0,4]],tone(color,30));
    face([[length,-2,3],[length+10,0,1],[length,2,3]],'#edc698');
    face([[length+7,-.6,1.7],[length+10,0,1],[length+7,.6,1.7]],'#51485e');
    face([[0,-2,3],[6,-2,3],[6,2,3],[0,2,3]],'#e8a9b5');
  };
  pencil(-108,-81,66,.13,'#82b3a1');
  pencil(-105,-68,60,-.05,'#e7b854');
  pencil(-102,-55,55,.12,'#a28ac6');
  // Two-tone eraser, with a paper sleeve, near the right-hand corner.
  prism(96,-44,24,15,0,8,'#e5a1b2');
  prism(104,-44.15,10,15.3,0,8.2,'#f7efdd');
  // A small ruler on the left edge.
  prism(-126,10,16,68,0,2,'#c3d9df');
  ctx.strokeStyle='#688c9b';ctx.lineWidth=.7*scale;
  for(let i=0;i<12;i++)line(project(-125,2.1,14+i*5),project(-125+(i%2?4:7),2.1,14+i*5));
  ctx.restore();
}

function paint(){
  renderPose=null;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.fillStyle=sky||'#e8e8f8';ctx.fillRect(0,0,width,height);
  scale=Math.min(width/360,height/620)*1.06;
  originX=width*.5;originY=height*.78+world.camera*scale;
  room();
  desk();
  const floor=project(0,-.5,0);
  if(floor.y<height+100){
    ctx.save();ctx.shadowBlur=12*scale;ctx.shadowColor='#514b8030';
    ctx.fillStyle='#514b8018';ctx.beginPath();ctx.ellipse(floor.x,floor.y,94*scale,36*scale,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  for(const [index,part] of world.stack.entries()){
    renderPose=index>0?{angle:world.angle+world.tip,pivot:world.pivot}:null;
    const at=project(part.x+part.width*.5,part.y,0);
    if(at.y> -100&&at.y<height+120){
      if(index>1&&index>=world.stack.length-3)surfaceShadow(part,world.stack[index-1]);
      block(part,index>=world.stack.length-3);
    }
  }
  renderPose=null;
  if(world.moving){
    const moving=world.moving;
    const surface=towerSurface(world,moving.x+moving.width*.5);
    renderPose=world.stack.length>1?{angle:world.angle+world.tip,pivot:world.pivot}:null;
    surfaceShadow({...moving,x:surface.localX-moving.width*.5},world.stack.at(-1),Math.max(0,moving.y-surface.y));
    renderPose=null;block(moving);
  }
  for(const [index,part] of world.falling.entries()){
    const at=project(part.x+part.width*.5,part.y+part.height*.5,part.z+part.depth*.5);
    if(at.y< -120||at.y>height+180)continue;
    ctx.save();ctx.globalAlpha=Math.max(0,1-part.age/1.6);
    renderPose={angle:part.startAngle+part.age*part.spin,pivot:{x:part.x+part.width*.5,y:part.y+part.height*.5}};
    block(part,index>=world.falling.length-8);ctx.restore();
    renderPose=null;
  }
}

function syncBalance(){
  const tipping=world.reason==='balance'&&['tipping','collapsing','ended'].includes(world.phase);
  const direction=world.load>.12?1:world.load<-.12?-1:0;
  const key=`${tipping}:${direction}`;if(displayedBalance===key)return;displayedBalance=key;
  if(tipping){clearTimeout(praiseTimer);praise.hidden=true;announcement.textContent='Башня потеряла равновесие';}
}

function updateScore(){
  score.textContent=String(world.score);
  if(world.score>best){best=world.score;bestLabel.textContent=String(best);try{localStorage.setItem(recordKey,String(best));}catch{}}
  announcement.textContent=`Высота башни: ${world.score}`;
  audio.play(world.lastPerfect||world.recovered?'star':'pop');
  if(world.lastPerfect||world.recovered){clearTimeout(praiseTimer);praise.textContent=world.recovered?'Ровнее!':'Точно!';praise.hidden=false;praiseTimer=setTimeout(()=>praise.hidden=true,700);}
}

function tick(time){
  if(!running)return;
  accumulator+=Math.min((time-lastTime)/1000,.08);lastTime=time;
  const previousScore=world.score;
  while(accumulator>=1/60&&world.phase!=='ended'){advanceTower(world,1/60);accumulator-=1/60;}
  if(world.score!==previousScore)updateScore();
  syncBalance();
  paint();
  if(world.phase==='ended'){finish();return;}
  frame=requestAnimationFrame(tick);
}

function finish(){
  running=false;clearTimeout(praiseTimer);praise.hidden=true;pauseButton.disabled=true;
  document.querySelector('#tower-title').textContent='Построим заново!';
  document.querySelector('#tower-text').textContent=`${world.reason==='balance'?'Перевес оказался слишком сильным.':'Предмет упал мимо.'} Высота: ${world.score}. В следующий раз клади противовес с другой стороны!`;
  start.textContent='Ещё раз';overlay.hidden=false;
  announcement.textContent=`Построим заново! Высота: ${world.score}. Рекорд: ${best}.`;
  audio.play('finish');start.focus({preventScroll:true});
}
function pause(){
  if(!running)return;
  running=false;cancelAnimationFrame(frame);clearTimeout(praiseTimer);praise.hidden=true;
  document.querySelector('#tower-title').textContent='Передохнём?';
  document.querySelector('#tower-text').textContent='Башня подождёт. Продолжай, когда захочешь.';
  start.textContent='Продолжить';overlay.hidden=false;
  pauseButton.setAttribute('aria-pressed','true');pauseButton.setAttribute('aria-label','Продолжить игру');
  pauseButton.firstElementChild.className='ph-bold ph-play';
}
function resume(){
  if(world.phase==='ended'){world=createTower();score.textContent='0';announcement.textContent='Строим новую башню!';}
  started=true;running=true;overlay.hidden=true;pauseButton.disabled=false;
  syncBalance();
  pauseButton.setAttribute('aria-pressed','false');pauseButton.setAttribute('aria-label','Пауза');pauseButton.firstElementChild.className='ph-bold ph-pause';
  accumulator=0;lastTime=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);canvas.focus({preventScroll:true});
}
function drop(){if(running&&dropTowerBlock(world))audio.play('flap');}
start.addEventListener('click',resume);
canvas.addEventListener('pointerdown',event=>{event.preventDefault();drop();});
canvas.addEventListener('click',event=>{if(event.detail===0)drop();});
pauseButton.addEventListener('click',()=>{if(started&&world.phase!=='ended'){if(running)pause();else resume();}});
soundButton.addEventListener('click',async()=>{
  soundButton.disabled=true;soundEnabled=await audio.setEnabled(!soundEnabled);
  soundButton.setAttribute('aria-pressed',String(soundEnabled));soundButton.setAttribute('aria-label',soundEnabled?'Выключить звук':'Включить звук');
  soundButton.firstElementChild.className=soundEnabled?'ph-bold ph-speaker-high':'ph-bold ph-speaker-slash';soundButton.disabled=false;if(soundEnabled)audio.play('star');
});
document.addEventListener('keydown',event=>{
  if(['Space','Enter'].includes(event.code)&&!event.repeat&&[document.body,canvas].includes(event.target)){event.preventDefault();drop();}
  if(event.key==='Escape')pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
window.addEventListener('pagehide',pause);window.addEventListener('pageshow',paint);
syncBalance();
new ResizeObserver(()=>{
  const rect=canvas.getBoundingClientRect();width=rect.width;height=rect.height;if(!width||!height)return;
  ratio=Math.min(window.devicePixelRatio||1,1.5);canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);sky=ctx.createLinearGradient(0,0,0,height);sky.addColorStop(0,'#e5e7f8');sky.addColorStop(.6,'#f4edf8');sky.addColorStop(1,'#fff1e8');paint();
}).observe(canvas);
if('serviceWorker'in navigator)navigator.serviceWorker.register('../../sw.js').catch(()=>{});
