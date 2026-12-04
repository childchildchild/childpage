import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {recordSiteEvent} from './site-analytics.mjs';
const now=new Date('2026-12-03T22:00:00Z');
test('search aggregates queries and zero results without touching material counts',()=>{
  const data={days:{existing:{id:{views:5}}}};
  for(const [query,results]of [['  Кот  ',2],['кот',0],['__proto__',0]])assert(recordSiteEvent(data,{metric:'search',query,results},now));
  assert.deepEqual(data.searches['2026-12-04']['q:кот'],{query:'кот',count:2,empty:1});
  assert.equal(data.searches['2026-12-04']['q:__proto__'].empty,1);
  assert.equal(data.days.existing.id.views,5);
  for(const event of [{metric:'search',query:'a',results:0},{metric:'search',query:'a'.repeat(161),results:0},{metric:'search',query:'кот',results:-1},{metric:'search',query:'кот',results:1.5}])assert.equal(recordSiteEvent(data,event,now),false);
});
test('devices allow only aggregate dimensions and reject arbitrary values',()=>{
  const data={},event={metric:'pageOpen',device:{type:'tablet',os:'iPadOS',browser:'Safari'}};
  assert(recordSiteEvent(data,event,now));assert(recordSiteEvent(data,event,now));
  assert.deepEqual(data.devices['2026-12-04']['tablet:iPadOS:Safari'],{type:'tablet',os:'iPadOS',browser:'Safari',count:2});
  assert.equal(recordSiteEvent(data,{metric:'pageOpen',device:{...event.device,os:'arbitrary'}},now),false);
  assert.equal(recordSiteEvent(data,{metric:'views'},now),false);
});
test('new history remains bounded',()=>{
  const data={};for(let index=0;index<400;index++)recordSiteEvent(data,{metric:'search',query:'test',results:0},new Date(Date.UTC(2025,0,index+1)));
  assert.equal(Object.keys(data.searches).length,366);
});
test('client classifies operating systems without collecting models',()=>{
  const source=readFileSync(new URL('../dist/analytics.js',import.meta.url),'utf8');
  for(const [ua,touch,type,os,browser]of [
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1 Safari/605.1',5,'tablet','iPadOS','Safari'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18) AppleWebKit/605.1 Version/18 Mobile/15 Safari/604.1',1,'mobile','iOS','Safari'],
    ['Mozilla/5.0 (Linux; Android 13; K) Chrome/130 Mobile Safari/537.36',1,'mobile','Android','Chrome'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537 Edg/130',0,'desktop','Windows','Edge'],
  ]){
    const sent=[];runInNewContext(source,{window:{addEventListener(){}},navigator:{userAgent:ua,maxTouchPoints:touch},location:{pathname:'/'},document:{body:{dataset:{}},addEventListener(){}},fetch:(url,options)=>{sent.push(JSON.parse(options.body));return Promise.resolve();}});
    assert.deepEqual(sent[0],{metric:'pageOpen',device:{type,os,browser}});
  }
});
test('search waits for completed input, counts empty results and avoids duplicate rendering events',()=>{
  const source=readFileSync(new URL('../dist/script.js',import.meta.url),'utf8');
  const snippet=source.slice(source.indexOf('let searchAnalyticsTimer='),source.indexOf('function renderSearch()'));
  const timers=new Map(),events=[];let serial=0;
  const context={window:{childpageSearchTrack:(query,results)=>events.push({query,results})},searchScreen:{open:true},searchInput:{value:'ко'},setTimeout:callback=>{timers.set(++serial,callback);return serial;},clearTimeout:id=>timers.delete(id)};
  runInNewContext(snippet+';globalThis.queue=queueSearchAnalytics;globalThis.flush=flushSearchAnalytics;',context);
  context.queue('ко',3);context.searchInput.value='кот';context.queue('кот',0);assert.equal(timers.size,1);
  [...timers.values()][0]();assert.deepEqual(events,[{query:'кот',results:0}]);
  context.queue('кот',0);context.flush();assert.equal(events.length,1);
  context.searchInput.value='сказки';context.queue('сказки',4);context.flush();assert.equal(events[1].query,'сказки');
});
