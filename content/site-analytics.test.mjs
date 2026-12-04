import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {recordSiteEvent} from './site-analytics.mjs';
const now=new Date('2026-12-03T22:00:00Z');
test('devices allow only aggregate dimensions and reject arbitrary values',()=>{
  const data={},event={metric:'pageOpen',device:{type:'tablet',os:'iPadOS',browser:'Safari'}};
  assert(recordSiteEvent(data,event,now));assert(recordSiteEvent(data,event,now));
  assert.deepEqual(data.devices['2026-12-04']['tablet:iPadOS:Safari'],{type:'tablet',os:'iPadOS',browser:'Safari',count:2});
  assert.equal(recordSiteEvent(data,{metric:'pageOpen',device:{...event.device,os:'arbitrary'}},now),false);
  assert.equal(recordSiteEvent(data,{metric:'search',query:'кот',results:1},now),false);
  assert.equal(data.searches,undefined);
  assert.equal(recordSiteEvent(data,{metric:'views'},now),false);
});
test('device history remains bounded',()=>{
  const data={},event={metric:'pageOpen',device:{type:'mobile',os:'Android',browser:'Chrome'}};
  for(let index=0;index<400;index++)recordSiteEvent(data,event,new Date(Date.UTC(2025,0,index+1)));
  assert.equal(Object.keys(data.devices).length,366);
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
