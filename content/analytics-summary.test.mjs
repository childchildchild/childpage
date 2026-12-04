import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {analyticsMetrics,summarizeMaterials} from '../dist/admin/analytics-summary.js';
import {summarizeInteractions} from '../dist/admin/interaction-stats.js';
const source=readFileSync(new URL('../dist/admin/analytics-chart.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('export function','function');
const context={};runInNewContext(source+';globalThis.series=chartSeries;',context);
const data={days:{
  '2025-12-31':{article:{views:100}},
  '2026-01-01':{article:{views:3,interactions:{poll:{total:2,options:{a:2}}}},deleted:{views:2,videoStarts:1}},
  '2026-01-02':{article:{views:4},story:{storyClicks:5}},
  '2026-01-03':{article:{views:1000,interactions:{poll:{total:99,options:{a:99}}}}},
}};
test('one inclusive period produces the same totals for cards, material rows and every chart grouping',()=>{
  const range={start:'2026-01-01',end:'2026-01-02'},selected=summarizeMaterials(data,range),before=JSON.stringify(data);
  assert.deepEqual(selected.totals,{views:9,videoStarts:1,storyClicks:5});
  assert.equal(selected.counts.get('deleted').views,2);
  for(const metric of analyticsMetrics)for(const group of ['day','week','month']){
    const points=context.series(data,{metric,group},range);
    assert.equal(points.reduce((sum,point)=>sum+point.value,0),selected.totals[metric]);
    assert.equal([...selected.counts.values()].reduce((sum,value)=>sum+value[metric],0),selected.totals[metric]);
  }
  assert.deepEqual(Object.keys(selected.days),['2026-01-01','2026-01-02']);assert.equal(JSON.stringify(data),before);
});
test('answers use the same end date, not just the start date',()=>{
  const selected=summarizeMaterials(data,{start:'2026-01-01',end:'2026-01-02'});
  const items=[{id:'article',type:'article',bodyBlocks:[{id:'poll',type:'poll',question:'Question',options:[{id:'a'}]}]}];
  assert.equal(summarizeInteractions({days:selected.days},items,'2026-01-01')[0].total,2);
});
test('empty periods and invalid periods remain different states',()=>{
  const empty=summarizeMaterials(data,{start:'2026-02-01',end:'2026-02-02'});assert.equal(empty.valid,true);assert.equal(empty.counts.size,0);
  for(const range of [null,{start:'',end:''},{start:'2026-01-03',end:'2026-01-01'},{start:'2026-02-30',end:'2026-03-01'}]){
    const selected=summarizeMaterials(data,range);assert.equal(selected.valid,false);assert.equal(selected.counts.size,0);assert.deepEqual(selected.days,{});
  }
});
test('bad numeric values never make card totals NaN or Infinity',()=>{
  const selected=summarizeMaterials({days:{'2026-01-01':{a:{views:NaN,videoStarts:Infinity,storyClicks:-1}}}},{start:'2026-01-01',end:'2026-01-01'});
  assert.deepEqual(selected.totals,{views:0,videoStarts:0,storyClicks:0});
});
