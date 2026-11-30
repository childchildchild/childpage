import test from 'node:test';
import assert from 'node:assert/strict';
import {createTower,dropTowerBlock,advanceTower,towerSpeed,towerTop,towerObjects,towerBalance,towerPoint,towerSurface} from '../dist/assets/games/tower-world.mjs';

function land(world,x){
  world.moving.x=x;assert.equal(dropTowerBlock(world),true);
  for(let i=0;i<180&&world.phase==='dropping';i++)advanceTower(world,1/60);
}
function next(world){for(let i=0;i<60&&world.phase==='settling';i++)advanceTower(world,1/60);}
function centre(world){const top=world.stack.at(-1);return top.x+(top.width-world.moving.width)*.5;}

test('centred objects keep their full dimensions, add height and stay balanced',()=>{
  const world=createTower(),width=world.moving.width;land(world,centre(world));
  assert.equal(world.score,1);assert.equal(world.lastPerfect,true);assert.equal(world.stack.at(-1).width,width);
  assert.equal(world.balance,1);assert.equal(world.falling.length,0);assert.equal(world.phase,'settling');
  assert.equal(dropTowerBlock(world),false);next(world);assert.equal(world.moving.width,towerObjects[2].width);
});

test('overhanging objects stay whole and never generate cut-off pieces',()=>{
  for(const x of [-85,-27]){
    const world=createTower(),original={...world.moving};land(world,x);
    assert.equal(world.score,1);assert.equal(world.stack.at(-1).width,original.width);
    assert.equal(world.stack.at(-1).height,original.height);assert.equal(world.stack.at(-1).artOffset,0);
    assert.equal(world.falling.length,0);assert.ok(world.balance>0&&world.balance<1);
    next(world);assert.equal(world.moving.width,towerObjects[2].width);
  }
});

test('the whole tower weight determines the load on its foundation',()=>{
  const object=(x,width,mass,y)=>({x,width,mass,y,height:20});
  const base=object(-60,120,1.2,0),middle=object(-15,120,1,20);
  const light=object(25,100,.2,40),heavy=object(25,100,2,40),counterweight=object(-50,100,2,40);
  assert.equal(towerBalance([base,middle,light]).stable,true);
  const overloaded=towerBalance([base,middle,heavy]);assert.equal(overloaded.stable,false);assert.equal(overloaded.joint,1);assert.equal(overloaded.direction,1);
  assert.equal(towerBalance([base,middle,counterweight]).stable,true);
});

test('uncorrected overload allows another placement before eventually toppling whole objects',()=>{
  const world=createTower(),width=world.moving.width;land(world,-125);
  assert.equal(world.phase,'settling');assert.equal(world.balance,0);assert.equal(world.score,1);assert.equal(world.stack.at(-1).width,width);
  next(world);assert.equal(world.phase,'moving');assert.ok(world.strain<3.6);
  for(let i=0;i<1200&&world.phase!=='tipping';i++)advanceTower(world,1/60);
  assert.equal(world.phase,'tipping');assert.equal(dropTowerBlock(world),false);
  for(let i=0;i<45;i++)advanceTower(world,1/60);
  assert.equal(world.phase,'collapsing');assert.equal(world.stack.length,1);assert.equal(world.falling.length,2);
  assert.equal(world.falling[0].width,width);assert.equal(world.falling[0].kind,'console');
  for(let i=0;i<100;i++)advanceTower(world,1/60);
  assert.equal(world.phase,'ended');const before=JSON.stringify(world);advanceTower(world,20);assert.equal(JSON.stringify(world),before);
});

test('a missed object falls whole without breaking the already balanced tower',()=>{
  const world=createTower(),width=world.moving.width;land(world,100);
  assert.equal(world.phase,'collapsing');assert.equal(world.reason,'miss');assert.equal(world.stack.length,1);
  assert.equal(world.falling.length,1);assert.equal(world.falling[0].width,width);assert.equal(world.score,0);
});

test('each object has its own size, height and mass; camera follows a tall balanced tower',()=>{
  const world=createTower(),seen=new Set();
  for(let i=0;i<100;i++){
    const y=towerTop(world),expected={...world.moving};seen.add(expected.kind);land(world,centre(world));
    const top=world.stack.at(-1);assert.equal(top.y,y);assert.equal(top.height,expected.height);assert.equal(top.width,expected.width);assert.equal(top.mass,expected.mass);next(world);
  }
  assert.equal(seen.size,5);assert.equal(world.score,100);assert.ok(world.camera>0);assert.ok(world.camera<=towerTop(world)-110);
  assert.equal(world.balance,1);assert.equal(world.angle,0);assert.equal(world.falling.length,0);
});

test('lean follows the weight in one direction and never oscillates by itself',()=>{
  const world=createTower();land(world,-100);const width=world.stack.at(-1).width;
  assert.ok(world.load<0);let previous=0;
  for(let i=0;i<1200;i++){
    advanceTower(world,1/60);assert.ok(world.angle<=previous+1e-9);previous=world.angle;
    assert.equal(world.stack[0].x,-60);assert.equal(world.stack.at(-1).width,width);assert.ok(Math.abs(world.angle)<=.28);
  }
  assert.ok(world.angle< -.02);assert.equal(world.phase,'moving');assert.equal(world.score,1);
});

test('an opposite-side counterweight reduces the lean while loading the same side makes it worse',()=>{
  const world=createTower();land(world,-100);next(world);
  const before=Math.abs(world.load),corrected=structuredClone(world),worsened=structuredClone(world);
  land(corrected,-29);land(worsened,-112);
  assert.ok(Math.abs(corrected.load)<before);assert.equal(corrected.recovered,true);
  assert.ok(Math.abs(worsened.load)>before);
  const tilt=Math.abs(corrected.angle);for(let i=0;i<180;i++)advanceTower(corrected,1/60);
  assert.ok(Math.abs(corrected.angle)<tilt);assert.equal(corrected.phase,'moving');
});

test('a real moving counterweight can rescue an overload before it falls',()=>{
  const world=createTower();land(world,-125);next(world);
  while(world.phase==='moving'&&world.moving.x> -20)advanceTower(world,1/60);
  assert.equal(world.phase,'moving');const strain=world.strain;
  assert.equal(dropTowerBlock(world),true);while(world.phase==='dropping')advanceTower(world,1/60);
  assert.equal(world.phase,'settling');assert.equal(world.recovered,true);assert.ok(world.balance>0);assert.equal(world.score,2);
  assert.ok(world.strain<strain);for(let i=0;i<180;i++)advanceTower(world,1/60);
  assert.equal(world.phase,'moving');assert.equal(world.strain,0);assert.equal(world.falling.length,0);
});

test('replay resets balance, and rapid taps or long frame gaps cannot duplicate a drop',()=>{
  const world=createTower(),x=world.moving.x;advanceTower(world,300);assert.ok(Math.abs(world.moving.x-x)<=3);
  assert.equal(dropTowerBlock(world),true);assert.equal(dropTowerBlock(world),false);
  world.score=20;assert.equal(towerSpeed(world),58);world.score=1000;assert.equal(towerSpeed(world),82);
  const fresh=createTower();assert.equal(fresh.balance,1);assert.equal(fresh.angle,0);assert.equal(fresh.tip,0);assert.equal(fresh.score,0);
});

test('lean rotates a rigid assembly about a fixed support without sliding its objects',()=>{
  const world=createTower();land(world,-100);next(world);
  const positions=world.stack.map(({x,y})=>({x,y}));
  for(let i=0;i<240;i++)advanceTower(world,1/60);
  assert.deepEqual(world.stack.map(({x,y})=>({x,y})),positions);
  const hinge=towerPoint(world,world.pivot.x,world.pivot.y);
  assert.ok(Math.abs(hinge.x-world.pivot.x)<1e-9);
  assert.ok(Math.abs(hinge.y-world.pivot.y)<1e-9);
  const top=world.stack.at(-1),a=towerPoint(world,top.x,top.y),b=towerPoint(world,top.x+top.width,top.y);
  assert.ok(Math.abs(Math.hypot(b.x-a.x,b.y-a.y)-top.width)<1e-9);
  assert.ok(Math.abs(b.y-a.y)>1);
});

test('landing uses the same tilted surface as the rendered tower',()=>{
  const world=createTower();land(world,-100);next(world);
  for(let i=0;i<180;i++)advanceTower(world,1/60);
  const top=world.stack.at(-1),y=towerTop(world);
  for(const x of [top.x,top.x+top.width*.5,top.x+top.width]){
    const point=towerPoint(world,x,y),surface=towerSurface(world,point.x);
    assert.ok(Math.abs(surface.localX-x)<1e-9);
    assert.ok(Math.abs(surface.y-point.y)<1e-9);
    assert.ok(point.x>=surface.left-1e-9&&point.x<=surface.right+1e-9);
  }
});
