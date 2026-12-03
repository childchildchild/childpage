import assert from 'node:assert/strict';
import test from 'node:test';
import {summarizeInteractions} from './interaction-stats.js';

test('poll and quiz totals respect the selected statistics period',()=>{
  const poll={type:'poll',id:'poll-one',question:'Pick one',options:[{id:'one',text:'One'},{id:'two',text:'Two'}]};
  const quiz={type:'quiz',id:'quiz-one',question:'Which?',options:[{id:'one',text:'One'},{id:'two',text:'Two'}],correctOptionId:'two'};
  const item={id:'article-one',type:'article',title:'Article',bodyBlocks:[poll,quiz]};
  const data={days:{
    '2026-11-01':{'article-one':{interactions:{'poll-one':{total:3,correct:0,options:{one:3}}}}},
    '2026-12-03':{'article-one':{interactions:{'poll-one':{total:2,correct:0,options:{one:1,two:1}},'quiz-one':{total:2,correct:1,options:{one:1,two:1}}}}},
  }};
  const current=summarizeInteractions(data,[item],'2026-12-01');
  assert.deepEqual(current.map(entry=>[entry.block.id,entry.total,entry.correct]),[['poll-one',2,0],['quiz-one',2,1]]);
  assert.deepEqual(current[0].options,{one:1,two:1});
  assert.equal(summarizeInteractions(data,[item])[0].total,5);
});
