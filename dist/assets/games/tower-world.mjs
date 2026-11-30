export const towerColors = [
  {front:'#7ca5df',side:'#567fba',top:'#b3cef4'},
  {front:'#efa35d',side:'#cb7d3c',top:'#ffd09c'},
  {front:'#8abb96',side:'#60936f',top:'#bae0c2'},
  {front:'#a38acc',side:'#7f65ac',top:'#d0bde9'},
  {front:'#dc92a9',side:'#b86b86',top:'#f6c0d1'},
  {front:'#e2bc5d',side:'#ba9441',top:'#f8df9b'},
];
export const towerObjects = [
  {kind:'book',height:14,width:120,mass:1.2},
  {kind:'console',height:18,width:112,mass:1.5},
  {kind:'gift',height:30,width:104,mass:.65},
  {kind:'pencilcase',height:18,width:102,mass:.5},
  {kind:'suitcase',height:26,width:118,mass:1.7},
];
export function towerTop(world){const top=world.stack.at(-1);return top?top.y+top.height:0;}
export function rotateTowerPoint(x,y,angle,pivot){
  const dx=x-pivot.x,dy=y-pivot.y,c=Math.cos(angle),s=Math.sin(angle);
  return {x:pivot.x+dx*c+dy*s,y:pivot.y+dy*c-dx*s};
}
export function towerPoint(world,x,y){return rotateTowerPoint(x,y,world.angle+world.tip,world.pivot);}

// A single rigid assembly rests on the edge of the foundation: no layer can slide.
export function towerBalance(stack,angle=0,pivot=null){
  const base=stack[0];
  if(!base||stack.length<2)return {stable:true,stability:1,load:0,direction:1,joint:1,mass:0,inertia:1,left:-60,right:60,y:base?base.y+base.height:0};
  const first=stack[1],left=Math.max(base.x,first.x),right=Math.min(base.x+base.width,first.x+first.width),y=base.y+base.height;
  const centre=(left+right)*.5,half=Math.max(.5,(right-left)*.5);
  const hinge=pivot||{x:angle<0?left:right,y};
  let mass=0,moment=0,inertia=0;
  for(const item of stack.slice(1)){
    const cx=item.x+item.width*.5,cy=item.y+item.height*.5,at=rotateTowerPoint(cx,cy,angle,hinge);
    mass+=item.mass;moment+=at.x*item.mass;
    inertia+=item.mass*((cx-hinge.x)**2+(cy-hinge.y)**2+(item.width**2+item.height**2)/12);
  }
  const load=(moment/mass-centre)/half;
  return {stable:Math.abs(load)<1,stability:Math.max(0,1-Math.abs(load)),load,direction:load<0?-1:1,joint:1,mass,inertia:Math.max(1,Math.min(2.5,Math.sqrt(inertia/(mass*3000)))),left,right,y};
}

// Intersect a vertical drop with the same rotated top plane that is drawn on screen.
export function towerSurface(world,worldX){
  const top=world.stack.at(-1),height=top.y+top.height,angle=world.angle+world.tip;
  const c=Math.cos(angle),s=Math.sin(angle),dy=height-world.pivot.y;
  const a=towerPoint(world,top.x,height),b=towerPoint(world,top.x+top.width,height);
  return {left:Math.min(a.x,b.x),right:Math.max(a.x,b.x),localX:world.pivot.x+(worldX-world.pivot.x-dy*s)/c,y:world.pivot.y+dy/c-(worldX-world.pivot.x)*s/c};
}
function topCentre(world){const top=world.stack.at(-1);return towerPoint(world,top.x+top.width*.5,top.y+top.height);}
function nextBlock(world){
  const direction=world.score%2?-1:1,object=towerObjects[(world.score+1)%towerObjects.length],at=topCentre(world);
  world.moving={...object,x:at.x+(direction>0?-165:165-object.width),artWidth:object.width,artOffset:0,y:at.y+90,z:-42,depth:84,color:(world.score+1)%towerColors.length,vy:0,direction};world.phase='moving';
}
export function createTower(){
  const world={stack:[{...towerObjects[0],x:-60,artWidth:120,artOffset:0,y:0,z:-42,depth:84,color:0}],moving:null,falling:[],score:0,time:0,camera:0,angle:0,angularVelocity:0,pivot:{x:0,y:14},balance:1,load:0,strain:0,recovered:false,tip:0,tipDirection:1,phase:'moving',wait:0,collapseTime:0,lastPerfect:false,reason:null};nextBlock(world);return world;
}
export function towerSpeed(world){return 50+Math.min(world.score,80)*.4;}
export function dropTowerBlock(world){if(world.phase!=='moving')return false;world.phase='dropping';world.moving.vy=0;return true;}
function updateBalance(world){
  const result=towerBalance(world.stack,world.angle,world.pivot);world.load=result.load;world.balance=result.stability;return result;
}
function chooseHinge(world,balance){
  if(Math.abs(world.angle)<.00001)world.pivot={x:balance.load<0?balance.left:balance.right,y:balance.y};
}
function fall(world,item,index,attached){
  const angle=attached?world.angle+world.tip:0;
  const centre=attached?towerPoint(world,item.x+item.width*.5,item.y+item.height*.5):{x:item.x+item.width*.5,y:item.y+item.height*.5};
  const direction=attached?world.tipDirection:(centre.x<0?-1:1);
  world.falling.push({...item,x:centre.x-item.width*.5,y:centre.y-item.height*.5,startAngle:angle,vx:direction*(13+index),vy:0,vz:direction*3,spin:direction*(.25+index*.015),age:0});
}
function collapse(world,fromIndex){
  world.stack.slice(fromIndex).forEach((item,index)=>fall(world,item,index,true));
  if(world.moving)fall(world,world.moving,world.stack.length-fromIndex,false);
  world.falling=world.falling.slice(-18);world.stack=world.stack.slice(0,fromIndex);world.moving=null;world.phase='collapsing';world.collapseTime=0;
}
function land(world,surface){
  const item=world.moving,top=world.stack.at(-1),worldCentre=item.x+item.width*.5;
  const overlap=Math.min(item.x+item.width,surface.right)-Math.max(item.x,surface.left);
  if(overlap<=.25){world.reason='miss';collapse(world,world.stack.length);return;}
  const localCentre=surface.localX,difference=localCentre-(top.x+top.width*.5),centred=Math.abs(difference)<=3;
  const x=centred?top.x+(top.width-item.width)*.5:localCentre-item.width*.5;
  const before=Math.abs(world.load);
  world.stack.push({...item,x,y:towerTop(world),vy:0});world.moving=null;
  const balance=updateBalance(world);chooseHinge(world,balance);
  world.recovered=before>.3&&Math.abs(world.load)<before*.7;
  world.lastPerfect=centred&&Math.abs(world.load)<.15;
  if(balance.stable)world.strain=Math.max(0,world.strain-1.5);
  world.score++;world.phase='settling';world.wait=.24;
}
function rotateAssembly(world,dt){
  if(world.stack.length<2||['collapsing','ended','tipping'].includes(world.phase))return;
  let balance=updateBalance(world);chooseHinge(world,balance);
  const before=world.angle,inertia=balance.inertia;
  const acceleration=(balance.load*.9-world.angle*6.5-world.angularVelocity*5.4*Math.sqrt(inertia))/inertia;
  world.angularVelocity=Math.max(-.28,Math.min(.28,world.angularVelocity+acceleration*dt));
  world.angle+=world.angularVelocity*dt;
  // Switch contact edges only while upright; the geometry never jumps sideways.
  if(before*world.angle<0){world.angle=0;chooseHinge(world,balance);}
  balance=updateBalance(world);
  if(Math.abs(balance.load)>1)world.strain+=dt*Math.max(.5,Math.abs(balance.load)-.8);else world.strain=Math.max(0,world.strain-dt*2);
  if((world.strain>=3.6||Math.abs(world.angle)>.28)&&world.phase!=='dropping'){
    world.reason='balance';world.phase='tipping';world.wait=.65;world.tipDirection=world.angle<0?-1:1;
  }
}
export function advanceTower(world,seconds){
  if(world.phase==='ended')return;
  const dt=Math.min(Math.max(seconds,0),.04);world.time+=dt;rotateAssembly(world,dt);
  if(world.phase==='moving'){
    const item=world.moving,centre=topCentre(world).x;item.x+=item.direction*towerSpeed(world)*dt;
    const left=centre-165,right=centre+165-item.width;
    if(item.x>right){item.x=2*right-item.x;item.direction=-1;}
    if(item.x<left){item.x=2*left-item.x;item.direction=1;}
  }else if(world.phase==='dropping'){
    const item=world.moving;item.vy+=480*dt;item.y-=item.vy*dt;
    const surface=towerSurface(world,item.x+item.width*.5);
    if(item.y<=surface.y){item.y=surface.y;land(world,surface);}
  }else if(world.phase==='settling'){
    world.wait-=dt;if(world.wait<=0)nextBlock(world);
  }else if(world.phase==='tipping'){
    world.wait-=dt;world.tip+=world.tipDirection*dt*.19;if(world.wait<=0)collapse(world,1);
  }else if(world.phase==='collapsing'){
    world.collapseTime+=dt;if(world.collapseTime>=1.4)world.phase='ended';
  }
  if(world.stack.length&&!['collapsing','ended'].includes(world.phase)){
    const target=Math.max(0,topCentre(world).y-110);world.camera+=(target-world.camera)*(1-Math.exp(-3*dt));
  }
  for(const item of world.falling){item.age+=dt;item.vy-=270*dt;item.x+=item.vx*dt;item.y+=item.vy*dt;item.z+=item.vz*dt;}
  world.falling=world.falling.filter(item=>item.age<1.7);
}
