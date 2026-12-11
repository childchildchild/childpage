import test from 'node:test';
import assert from 'node:assert/strict';
import {tutorials,showGameTutorial} from '../dist/assets/games/game-tutorial.mjs';

class Element {
  constructor(){this.listeners={};this.nodes=new Map();this.textContent='';this.style={setProperty(){}};this.classList={toggle(){},add(){}};}
  setAttribute(){}
  getAttribute(){return null;}
  removeAttribute(){}
  querySelectorAll(){return [];}
  cloneNode(){return new Element();}
  append(){}
  getContext(){return new Proxy({createLinearGradient(){return {addColorStop(){}};}},{get(target,key){return target[key]??(()=>{});}});}
  addEventListener(name,fn){this.listeners[name]=fn;}
  querySelector(selector){if(!this.nodes.has(selector))this.nodes.set(selector,new Element());return this.nodes.get(selector);}
  showModal(){this.open=true;}
  close(){this.open=false;}
  remove(){this.removed=true;}
  focus(){this.focused=true;}
  click(){this.listeners.click();}
}

test('each game waits for its tutorial, supports going back, and starts exactly once',()=>{
  let dialog;
  const original=globalThis.document;
  globalThis.document={createElement(tag){const element=new Element();if(tag==='dialog')dialog=element;return element;},createElementNS(){return new Element();},querySelector(){return new Element();},body:{append(){}}};
  try{
    assert.deepEqual(Object.keys(tutorials).sort(), ['balloons','bird','blocks','memory','puzzles','tower','words']);
    for(const game of Object.keys(tutorials)){
      let starts=0;showGameTutorial(game,()=>starts++);
      const next=dialog.querySelector('.lesson-next'),prev=dialog.querySelector('.lesson-prev');
      assert.equal(dialog.open,true);assert.equal(starts,0);assert.equal(prev.disabled,true);assert.equal(next.focused,true);
      const first=dialog.querySelector('#lesson-title').textContent;
      next.click();assert.notEqual(dialog.querySelector('#lesson-title').textContent,first);assert.equal(starts,0);
      prev.click();assert.equal(dialog.querySelector('#lesson-title').textContent,first);
      next.click();next.click();assert.equal(next.textContent,'Играть');assert.equal(starts,0);
      next.click();assert.equal(starts,1);assert.equal(dialog.open,false);assert.equal(dialog.removed,true);
      dialog.querySelector('.lesson-skip').click();assert.equal(starts,1);
    }
  }finally{globalThis.document=original;}
});

test('skip works from every step in every game, and Escape also starts directly',()=>{
  let dialog;
  const original=globalThis.document;
  globalThis.document={createElement(tag){const element=new Element();if(tag==='dialog')dialog=element;return element;},createElementNS(){return new Element();},querySelector(){return new Element();},body:{append(){}}};
  try{
    for(const game of Object.keys(tutorials)){
      for(let step=0;step<3;step++){
        let starts=0;showGameTutorial(game,()=>starts++);
        for(let i=0;i<step;i++)dialog.querySelector('.lesson-next').click();
        dialog.querySelector('.lesson-skip').click();assert.equal(starts,1);assert.equal(dialog.removed,true);
      }
      let starts=0,prevented=false,stopped=false;showGameTutorial(game,()=>starts++);
      dialog.listeners.keydown({stopPropagation(){stopped=true;}});assert.equal(stopped,true);assert.equal(starts,0);
      dialog.listeners.cancel({preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(starts,1);
    }
  }finally{globalThis.document=original;}
});
