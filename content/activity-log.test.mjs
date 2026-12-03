import assert from 'node:assert/strict';
import test from 'node:test';
import {materialActions} from './activity-log.mjs';

test('records material lifecycle actions with actor and original title', () => {
  const at='2026-12-03T10:00:00Z';
  const item=(status,title='Article')=>({id:'one',type:'article',title,status});
  const action=(before,after)=>materialActions({items:before},{items:after},'editor',at);
  assert.deepEqual(action([],[item('draft')]).map(entry=>entry.kind),['created']);
  assert.deepEqual(action([item('draft')],[item('published')]).map(entry=>entry.kind),['published']);
  assert.deepEqual(action([item('published')],[item('draft')]).map(entry=>entry.kind),['hidden']);
  assert.deepEqual(action([item('draft')],[item('trashed')]).map(entry=>entry.kind),['deleted']);
  assert.deepEqual(action([item('trashed')],[item('draft')]).map(entry=>entry.kind),['restored']);
  assert.deepEqual(action([item('draft')],[item('draft','Revised')]).map(entry=>entry.kind),['changed']);
  assert.deepEqual(action([item('trashed','Before deletion')],[]),[{at,actor:'editor',kind:'deleted',materialId:'one',materialType:'article',title:'Before deletion'}]);
  assert.deepEqual(materialActions({items:[item('draft')]},{items:[item('draft','Typing')]},'editor',at,{autosave:true}),[]);
});

test('records pin actions and article text before and after editing',()=>{
  const before={id:'article-one',type:'article',status:'published',title:'Статья',pinOrder:0,bodyBlocks:[{type:'paragraph',runs:[{text:'Старый текст'}]}]};
  const after={...before,pinOrder:1,bodyBlocks:[{type:'paragraph',runs:[{text:'Новый текст'}]}]};
  const actions=materialActions({items:[before]},{items:[after]},'editor','2026-12-03T10:00:00Z');
  assert.deepEqual(actions.map(action=>action.kind),['pinned','changed']);
  assert.equal(actions[1].beforeText,'Старый текст');
  assert.equal(actions[1].afterText,'Новый текст');
  assert.deepEqual(materialActions({items:[after]},{items:[{...after,pinOrder:0}]},'editor').map(action=>action.kind),['unpinned']);
  const autosave=materialActions({items:[before]},{items:[{...before,bodyBlocks:after.bodyBlocks}]},'editor',undefined,{autosave:true});
  assert.equal(autosave[0].kind,'changed');
  assert.equal(autosave[0].afterText,'Новый текст');
});
