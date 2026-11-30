import test from 'node:test';
import assert from 'node:assert/strict';
import {formatVideoTime} from '../dist/video-player.js';
test('formats timeline time, including long episodes and unknown duration',()=>{
  for(const [seconds, text] of [[NaN,'0:00'],[Infinity,'0:00'],[-1,'0:00'],[0,'0:00'],[65.9,'1:05'],[3605,'1:00:05'],[7200,'2:00:00']]) assert.equal(formatVideoTime(seconds),text);
});
