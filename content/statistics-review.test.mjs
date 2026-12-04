import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {collectAnswers} from '../dist/admin/statistics-answers.js';
import {cleanStatisticsState,readStatisticsState,saveStatisticsState} from '../dist/admin/statistics-state.js';
import {chartDetails} from '../dist/admin/analytics-chart-details.js';
const source=readFileSync(new URL('../dist/admin/analytics-chart.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('export function','function');
const context={};runInNewContext(source+';globalThis.series=chartSeries;globalThis.scale=chartScale;',context);
test('one recorded day stays one point; dates outside saved history are not fabricated zeros',()=>{
  const data={days:{'2026-12-04':{a:{views:5}}}},settings={metric:'views',group:'day'};
  const points=context.series(data,settings,{start:'2026-11-05',end:'2026-12-04'});assert.equal(points.length,1);assert.equal(points[0].value,5);
  assert.equal(context.series(data,settings,{start:'2026-11-01',end:'2026-11-02'}).length,0);
  assert.equal(context.series(data,settings,{start:'2026-12-04',end:'2026-12-05'}).length,1);
  assert.equal(context.series(data,settings,{start:'2026-12-05',end:'2026-12-06'}).length,0);
});
test('deleted materials remain in historical totals without a separate breakdown row',()=>{
  const data={days:{'2026-12-03':{gone:{views:5}}}},range={start:'2026-12-03',end:'2026-12-03'},settings={metric:'views',group:'day',breakdown:'type',compare:false};
  const points=context.series(data,settings,range);
  assert.equal(points[0].value,5);
  assert.equal(chartDetails(data,settings,range,points,[]).lines.length,0);
  assert.equal(chartDetails(data,{...settings,breakdown:'none'},range,points,[]).lines[0].values[0],5);
});
test('large series and non-finite numeric input do not break axis calculation',()=>{
  const values=Array.from({length:200000},(_,index)=>10000000+index%7),scale=context.scale(values);assert(scale.min<10000000&&scale.max>=10000006);assert(Number.isFinite(scale.step));
  assert.equal(context.series({days:{'2026-12-04':{a:{views:Infinity}}}},{metric:'views',group:'day'},{start:'2026-12-04',end:'2026-12-04'})[0].value,0);
});
test('answers remain present for draft, trashed and deleted materials and questions',()=>{
  const items=[{id:'draft',status:'draft',bodyBlocks:[{id:'p',type:'poll',question:'Saved question',options:[]}]},{id:'trash',status:'trashed',bodyBlocks:[]}];
  const entries=collectAnswers({'2026-12-04':{draft:{interactions:{p:{total:2,options:{a:2}}}},trash:{interactions:{p:{total:3}}},deleted:{interactions:{p:{total:4},invalid:null}}}},items);
  assert.equal(entries.length,3);assert.equal(entries.reduce((sum,entry)=>sum+entry.total,0),9);assert.equal(entries.find(entry=>entry.materialId==='draft').question,'Saved question');assert.equal(entries.find(entry=>entry.materialId==='deleted').block,undefined);
});
test('page state rejects invalid choices and tolerates blocked storage',()=>{
  assert.equal(cleanStatisticsState({tab:'bad',query:'x'.repeat(1000)}).tab,'overview');assert.equal(cleanStatisticsState({query:'x'.repeat(1000)}).query.length,160);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}});assert.equal(readStatisticsState().tab,'overview');assert.doesNotThrow(()=>saveStatisticsState({tab:'materials'}));delete globalThis.localStorage;
  const saved=cleanStatisticsState({tab:'search',materialPage:3,answerPage:0,reports:{searchPage:5,devicePage:-1}});assert.equal(saved.tab,'overview');assert.equal(saved.materialPage,3);assert.equal(saved.answerPage,1);assert.equal(saved.reports.searchPage,undefined);assert.equal(saved.reports.devicePage,undefined);
});
