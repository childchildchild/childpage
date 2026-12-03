import assert from 'node:assert/strict';
import test from 'node:test';
import {findReferences} from '../dist/admin/material-references.js';
import {recordEvent, interactionResults} from './analytics.mjs';
import {validate} from '../api/admin.js';
import {duplicateMaterial, bulkMaterials} from '../dist/admin/material-actions.js';

test('finds story, playlist, embedded video and exact article URLs, including drafts and trash',()=>{
  const target={id:'video-one',slug:'video-slug',type:'video'};
  const items=[target,
    {id:'story-one',linkedId:target.id},
    {id:'playlist-one',episodeIds:[target.id]},
    {id:'article-one',bodyBlocks:[{type:'video',videoId:target.id}]},
    {id:'article-two',bodyBlocks:[{type:'list',items:[[{text:'Link',href:'https://kidspage.ru/read/video-slug?x=1#video'}]]}]},
    {id:'article-three',body:'[Видео](/read/video-one.html)'},
    {id:'article-draft',status:'draft',bodyBlocks:[{runs:[{href:'/read/video-slug'}]}]},
    {id:'article-trash',status:'trashed',body:'https://kidspage.ru/read/video-slug'},
    {id:'wrong-prefix',body:'https://kidspage.ru/read/video-slug-other'},
    {id:'external',bodyBlocks:[{runs:[{href:'https://other.ru/read/video-slug'}]}]},
  ];
  assert.deepEqual(findReferences(items,target).map(item=>item.id),items.slice(1,8).map(item=>item.id));
});

test('counts only supported events for published materials and groups days in Moscow',()=>{
  const items=[{id:'video-one',type:'video',status:'published'},{id:'draft-one',type:'video',status:'draft'},{id:'story-one',type:'story',status:'published',linkedId:'video-one'}];
  const data={};const now=new Date('2026-12-03T22:00:00Z');
  for(const metric of ['views','videoStarts'])assert.equal(recordEvent(data,items,{id:'video-one',metric},now),true);
  assert.equal(recordEvent(data,items,{id:'story-one',metric:'storyClicks'},now),true);
  for(const event of [null,{id:'draft-one',metric:'views'},{id:'missing',metric:'views'},{id:'video-one',metric:'storyClicks'},{id:'video-one',metric:'other'}])assert.equal(recordEvent(data,items,event,now),false);
  assert.deepEqual(data.days['2026-12-04']['video-one'],{views:1,videoStarts:1,storyClicks:0});
  assert.equal(data.days['2026-12-04']['story-one'].storyClicks,1);
});

test('stores anonymous poll and quiz totals without visitor identity',()=>{
  const poll={type:'poll',id:'poll-one',options:[{id:'a',text:'А'},{id:'b',text:'Б'}]};
  const quiz={type:'quiz',id:'quiz-one',options:[{id:'a',text:'А'},{id:'b',text:'Б'}],correctOptionId:'b'};
  const item={id:'article-one',type:'article',status:'published',bodyBlocks:[poll,quiz]};
  const data={};const now=new Date('2026-12-03T10:00:00Z');
  assert.equal(recordEvent(data,[item],{id:item.id,metric:'pollAnswers',blockId:poll.id,optionId:'a'},now),true);
  assert.equal(recordEvent(data,[item],{id:item.id,metric:'quizAnswers',blockId:quiz.id,optionId:'b'},now),true);
  assert.equal(recordEvent(data,[item],{id:item.id,metric:'quizAnswers',blockId:quiz.id,optionId:'a'},now),true);
  for(const event of [{id:item.id,metric:'pollAnswers',blockId:quiz.id,optionId:'a'},{id:item.id,metric:'quizAnswers',blockId:quiz.id,optionId:'missing'}])assert.equal(recordEvent(data,[item],event,now),false);
  assert.deepEqual(interactionResults(data,item,poll),{total:1,correct:0,options:{a:1,b:0}});
  assert.deepEqual(interactionResults(data,item,quiz),{total:2,correct:1,options:{a:1,b:1}});
  assert.doesNotMatch(JSON.stringify(data),/visitor|session|address|ip/i);
});

test('preserves pin order through validation and clears it on a copy',async()=>{
  const item={id:'article-one',type:'article',status:'draft',pinOrder:2};
  const saved=await validate({version:1,items:[item]});
  assert.equal(saved.items[0].pinOrder,2);
  assert.equal(duplicateMaterial(saved.items[0],'article-copy').pinOrder,0);
  for(const pinOrder of [-1,501,1.5,'1'])assert.equal((await validate({version:1,items:[{...item,pinOrder}]})).items[0].pinOrder,0);
});

test('selection pins and unpins only selected materials without changing publication state',async()=>{
  const content={version:1,items:[
    {id:'draft-one',type:'article',status:'draft',pinOrder:0},
    {id:'scheduled-one',type:'article',status:'scheduled',scheduledAt:'2027-01-01T10:00:00Z',pinOrder:0},
    {id:'other-one',type:'article',status:'draft',pinOrder:0},
    {id:'trash-one',type:'article',status:'trashed',pinOrder:0},
  ]};
  const pinned=bulkMaterials(content,['draft-one','scheduled-one','trash-one'],'pin');
  assert.deepEqual(pinned.items.map(item=>item.pinOrder),[1,1,0,0]);
  assert.deepEqual(pinned.items.map(item=>item.status),content.items.map(item=>item.status));
  assert.equal(pinned.items[1].scheduledAt,content.items[1].scheduledAt);
  assert.deepEqual(content.items.map(item=>item.pinOrder),[0,0,0,0]);
  assert.equal((await validate({version:1,items:[pinned.items[0]]})).items[0].pinOrder,1);
  const unpinned=bulkMaterials(pinned,['draft-one'],'unpin');
  assert.deepEqual(unpinned.items.map(item=>item.pinOrder),[0,1,0,0]);
});
