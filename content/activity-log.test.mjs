import assert from 'node:assert/strict';
import test from 'node:test';
import {materialActions,activityLogLimit,boundedActivityLog} from './activity-log.mjs';
import {activityActorLabel} from '../dist/admin/activity-view.js';

test('caps the journal at 10000 entries and drops the oldest when a batch is added', () => {
  const old = Array.from({length:activityLogLimit}, (_, id) => JSON.stringify({id})).join('\n') + '\n';
  assert.equal(boundedActivityLog(old), old);
  const rows = boundedActivityLog(old, [{id:activityLogLimit}, {id:activityLogLimit+1}]).trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(rows.length, 10000);
  assert.equal(rows[0].id, 2);
  assert.equal(rows.at(-1).id, 10001);
});

test('trims an existing oversized journal and handles an empty or new journal', () => {
  const old = Array.from({length:activityLogLimit+7}, (_, id) => JSON.stringify({id})).join('\r\n') + '\r\n';
  const rows = boundedActivityLog(old).trim().split('\n').map(line=>JSON.parse(line));
  assert.equal(rows.length, 10000);
  assert.equal(rows[0].id, 7);
  assert.equal(boundedActivityLog(''), '');
  assert.equal(boundedActivityLog('', [{actor:'editor',title:'New action'}]), '{"actor":"editor","title":"New action"}\n');
});

test('formats nick and login with middle dots and tolerates legacy and system entries', () => {
  assert.equal(activityActorLabel({actorName:'Сосиска',actor:'editor'}), 'Сосиска · editor');
  assert.equal(activityActorLabel({actor:'old-editor'}), 'old-editor');
  assert.equal(activityActorLabel({actor:'Система'}), 'Система');
});

test('stores the actor display name and login as a historical snapshot', () => {
  const entry = materialActions({items:[]}, {items:[{id:'one',type:'article',title:'Article',status:'draft'}]}, 'editor', '2026-12-05T10:00:00Z', {actorName:'Сосиска',actorId:'user-one'})[0];
  assert.equal(entry.actor, 'editor');
  assert.equal(entry.actorName, 'Сосиска');
  assert.equal(entry.actorId, 'user-one');
  const system = materialActions({items:[]}, {items:[{id:'one',type:'article',title:'Article',status:'draft'}]}, 'Система')[0];
  assert.equal(system.actor, 'Система');
  assert.equal(Object.hasOwn(system,'actorName'), false);
});

test('records material lifecycle actions with actor and original title', () => {
  const at='2026-12-03T10:00:00Z';
  const item=(status,title='Article')=>({id:'one',type:'article',title,status});
  const action=(before,after)=>materialActions({items:before},{items:after},'editor',at);
  assert.deepEqual(action([],[item('draft')]).map(entry=>entry.kind),['created']);
  assert.ok(action([],[item('draft')])[0].changes.some(change=>change.key==='title'&&change.after==='Article'));
  assert.deepEqual(action([item('draft')],[item('published')]).map(entry=>entry.kind),['published']);
  assert.ok(action([item('draft')],[item('published')])[0].changes.some(change=>change.key==='status'&&change.after==='На сайте'));
  assert.deepEqual(action([item('published')],[item('draft')]).map(entry=>entry.kind),['hidden']);
  assert.deepEqual(action([item('draft')],[item('trashed')]).map(entry=>entry.kind),['deleted']);
  assert.deepEqual(action([item('trashed')],[item('draft')]).map(entry=>entry.kind),['restored']);
  assert.deepEqual(action([item('draft')],[item('draft','Revised')]).map(entry=>entry.kind),['changed']);
  const removed=action([item('trashed','Before deletion')],[]);
  assert.equal(removed[0].kind,'deleted');
  assert.ok(removed[0].changes.some(change=>change.key==='title'&&change.before==='Before deletion'));
  assert.deepEqual(materialActions({items:[item('draft')]},{items:[item('draft','Typing')]},'editor',at,{autosave:true}).map(entry=>entry.kind),['changed']);
});

test('records pin actions and article text before and after editing',()=>{
  const before={id:'article-one',type:'article',status:'published',title:'Статья',pinOrder:0,bodyBlocks:[{type:'paragraph',runs:[{text:'Старый текст'}]}]};
  const after={...before,pinOrder:1,bodyBlocks:[{type:'paragraph',runs:[{text:'Новый текст'}]}]};
  const actions=materialActions({items:[before]},{items:[after]},'editor','2026-12-03T10:00:00Z');
  assert.deepEqual(actions.map(action=>action.kind),['pinned','changed']);
  const text=actions[1].changes.find(change=>change.key==='bodyBlocks');
  assert.match(text.before,/Старый текст/);
  assert.match(text.after,/Новый текст/);
  assert.deepEqual(text.beforeRich,before.bodyBlocks);
  assert.deepEqual(text.afterRich,after.bodyBlocks);
  assert.deepEqual(materialActions({items:[after]},{items:[{...after,pinOrder:0}]},'editor').map(action=>action.kind),['unpinned']);
  const autosave=materialActions({items:[before]},{items:[{...before,bodyBlocks:after.bodyBlocks}]},'editor',undefined,{autosave:true});
  assert.equal(autosave[0].kind,'changed');
  assert.match(autosave[0].changes[0].after,/Новый текст/);
});

test('shows every edited field across all material types',()=>{
  const samples=[
    {type:'article',before:{bodyBlocks:[{type:'paragraph',runs:[{text:'До'}]}]},after:{bodyBlocks:[{type:'paragraph',runs:[{text:'После',marks:['bold'],href:'https://example.com'}]}]}},
    {type:'story',before:{image:'assets/old.jpg',linkedId:'article-one'},after:{image:'assets/new.jpg',linkedId:'video-one'}},
    {type:'video',before:{mediaUrl:'assets/old.mp4'},after:{mediaUrl:'assets/new.mp4'}},
    {type:'cartoon',before:{episodes:[{id:'one',title:'Первая',mediaUrl:'assets/old.mp4'}]},after:{episodes:[{id:'one',title:'Новая',mediaUrl:'assets/new.mp4'}]}},
    {type:'playlist',before:{episodeIds:['video-one']},after:{episodeIds:['video-two']}},
    {type:'audio',before:{mediaUrl:'assets/old.mp3'},after:{mediaUrl:'assets/new.mp3'}},
    {type:'game',before:{ages:['4-12'],gameUrl:'assets/games/old'},after:{ages:['0-3','4-12'],gameUrl:'assets/games/new'}},
  ];
  for(const sample of samples){
    const base={id:`test-${sample.type}`,type:sample.type,status:'draft',title:'Материал',...sample.before};
    const updated={...base,...sample.after};
    const [entry]=materialActions({items:[base]},{items:[updated]},'editor');
    assert.equal(entry.kind,'changed');
    assert.deepEqual(entry.changes.map(change=>change.key),Object.keys(sample.after));
    assert.ok(entry.changes.every(change=>change.before!==change.after));
  }
});
