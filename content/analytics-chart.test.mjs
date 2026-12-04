import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {chartDetails,comparisonText,readChartSettings,saveChartSettings} from '../dist/admin/analytics-chart-details.js';
const source=readFileSync(new URL('../dist/admin/analytics-chart.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('export function','function');
const context={};runInNewContext(source+';globalThis.series=chartSeries;',context);
test('comparison aligns periods by days even across partial weeks',()=>{
  const days={};for(let i=1;i<=60;i++)days[new Date(Date.UTC(2026,9,i)).toISOString().slice(0,10)]={a:{views:i}};
  const data={days},range={start:'2026-11-01',end:'2026-11-30'},settings={metric:'views',group:'week',breakdown:'type',compare:true};
  const points=context.series(data,settings,range),model=chartDetails(data,settings,range,points,[{id:'a',type:'article'}]);
  assert.equal(model.compared[0].start,'2026-10-02');assert.equal(model.compared[0].end,'2026-10-02');
  for(let i=0;i<points.length;i++)assert.equal(model.lines[0].previous[i],model.compared[i].value);
});
test('missing history is distinct from a recorded zero; age groups can overlap',()=>{
  const data={days:{'2026-11-01':{a:{views:2}},'2026-11-08':{a:{views:5}}}},settings={metric:'views',group:'day',breakdown:'age',compare:true};
  const range={start:'2026-11-08',end:'2026-11-08'},points=context.series(data,settings,range);
  const model=chartDetails(data,settings,range,points,[{id:'a',ages:['0-3','4-12']}]);
  assert.equal(model.lines.length,2);assert.equal(model.lines[0].previous[0],0);
  const missing=chartDetails(data,settings,{start:'2026-11-01',end:'2026-11-01'},context.series(data,settings,{start:'2026-11-01',end:'2026-11-01'}),[]);
  assert.equal(missing.compared[0].value,null);
  assert(comparisonText(5,0).includes('не рассчитывается'));assert.equal(comparisonText(15,10),'+50 %');
});
test('settings handle blocked storage and reject corrupt choices',()=>{
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}});
  assert.deepEqual(readChartSettings(),{});assert.doesNotThrow(()=>saveChartSettings({}));
  globalThis.localStorage.getItem=()=>JSON.stringify({view:'bogus',group:'month',compare:true,hidden:'invalid'});
  assert.deepEqual(readChartSettings(),{group:'month',compare:true});delete globalThis.localStorage;
});
